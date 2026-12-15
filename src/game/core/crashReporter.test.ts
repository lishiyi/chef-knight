import { describe, expect, it, vi } from 'vitest';
import {
  buildFinalCrashPayload,
  buildGitHubIssueUrl,
  CrashReporter,
  type CrashStorageLike,
  computeErrorFingerprint,
  crashReporter,
  extractGameStateSummary,
  isBenignBrowserError,
  isFatalCrashSource,
  KEEPALIVE_MAX_BYTES,
  MAX_SAVE_BASE64_LEN,
  normalizeCrashError,
  sendCrashReport,
} from '@/game/core/CrashReporter';
import type { ReadonlyGameSnapshot } from '@/game/core/Snapshot';
import { ErrorBoundary } from '@/ui/ErrorBoundary';

function createMemoryStorage(): {
  readonly map: Map<string, string>;
  readonly storage: CrashStorageLike;
} {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    },
  };
}

function createMockSnapshot(): ReadonlyGameSnapshot {
  return {
    scene: 'dungeon',
    activeModal: 'none',
    selectedBiomeId: 'fungal_foyer',
    businessDay: 4,
    equippedWeaponId: 'frying_pan',
    controlMode: 'wasd',
    lastInputKind: 'keyboard',
    gamepadConnected: false,
    player: {
      x: 100,
      y: 200,
      vx: 0,
      vy: 0,
      radius: 18,
      hp: 75,
      maxHp: 100,
      attackCooldownRatio: 0,
      aimAngleRad: 0,
      aimAngleDeg: 0,
      isMoving: false,
      moveSpeedMult: 1,
    },
    diagnostics: {
      fps: 60,
      entityCount: 18,
      enemyCount: 7,
    },
    run: {
      active: true,
      biomeId: 'fungal_foyer',
      layerIndex: 2,
      timeRemainingSec: 19.44,
      enemiesDefeated: 12,
      remainingEnemies: 7,
      activeBoss: {
        nameZh: '菌王',
        hp: 420,
        maxHp: 500,
        telegraphing: false,
      },
      activeBlessings: [{ id: 'spicy_dash' }],
      activeSynergyIds: ['wok_inferno'],
      roomMap: {
        currentRoomId: 'r_0_0',
        currentRoomKind: 'boss',
      },
    },
  } as unknown as ReadonlyGameSnapshot;
}

describe('CrashReporter', () => {
  it('maintains a bounded breadcrumb ring buffer with relative timestamps', () => {
    let nowMs = 1_000_000;
    const reporter = new CrashReporter({
      maxBreadcrumbs: 3,
      storage: null,
      now: () => nowMs,
    });

    reporter.addBreadcrumb('scene', 'boot');
    nowMs += 1500;
    reporter.addBreadcrumb('modal', 'open cooking');
    nowMs += 2500;
    reporter.addBreadcrumb('dungeon', 'enter L1');
    nowMs += 1000;
    reporter.addBreadcrumb('action', 'equip wok');

    const crumbs = reporter.getBreadcrumbs();
    expect(crumbs).toHaveLength(3);
    expect(crumbs[0]).toEqual({ tSec: 1.5, cat: 'modal', msg: 'open cooking' });
    expect(crumbs[2]).toEqual({ tSec: 5, cat: 'action', msg: 'equip wok' });
  });

  it('captures structured report with game state, deduplicates within window, and caps per session', () => {
    let nowMs = 2_000_000;
    const { storage } = createMemoryStorage();
    const reporter = new CrashReporter({
      dedupeWindowMs: 30_000,
      maxSessionReports: 2,
      storage,
      now: () => nowMs,
    });
    reporter.setSnapshotProvider(() => createMockSnapshot());
    reporter.addBreadcrumb('scene', 'kitchen -> dungeon');

    const listener = vi.fn();
    reporter.subscribeCrash(listener);

    const err1 = new TypeError('Cannot read properties of undefined (reading hp)');
    const report1 = reporter.captureError(err1, 'engine_loop');
    expect(report1).not.toBeNull();
    expect(report1?.source).toBe('engine_loop');
    expect(report1?.error.name).toBe('TypeError');
    expect(report1?.gameState?.scene).toBe('dungeon');
    expect(report1?.gameState?.run?.activeBossName).toBe('菌王');
    expect(report1?.breadcrumbs).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);

    // Same error within dedupe window -> suppressed
    nowMs += 5_000;
    expect(reporter.captureError(err1, 'engine_loop')).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    // Different error -> captured (#2)
    const report2 = reporter.captureError(new RangeError('NaN velocity'), 'window_error');
    expect(report2).not.toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    // Third distinct error exceeds maxSessionReports -> suppressed
    expect(reporter.captureError(new Error('Third error'), 'react')).toBeNull();

    // Persisted report matches latest captured report
    const restored = reporter.readLastCrashReport();
    expect(restored?.reportId).toBe(report2?.reportId);
    reporter.clearLastCrashReport();
    expect(reporter.readLastCrashReport()).toBeNull();
  });

  it('normalizes non-Error values and computes deterministic fingerprints', () => {
    const info = normalizeCrashError({ name: 'CustomErr', message: 'boom' });
    expect(info.name).toBe('CustomErr');
    expect(info.message).toBe('boom');
    expect(computeErrorFingerprint(info)).toContain('CustomErr|boom|');

    const strInfo = normalizeCrashError('plain string failure');
    expect(strInfo.name).toBe('Error');
    expect(strInfo.message).toBe('plain string failure');
  });

  it('extracts compact summary from ReadonlyGameSnapshot', () => {
    const summary = extractGameStateSummary(createMockSnapshot());
    expect(summary).toMatchObject({
      scene: 'dungeon',
      equippedWeaponId: 'frying_pan',
      playerHp: 75,
      playerMaxHp: 100,
      fps: 60,
      run: {
        biomeId: 'fungal_foyer',
        layerIndex: 2,
        roomKind: 'boss',
        activeBossName: '菌王',
        activeBlessingIds: ['spicy_dash'],
        activeSynergyIds: ['wok_inferno'],
      },
    });
  });

  it('sends crash report via webhook with optional userNote and opt-in saveBase64', async () => {
    const reporter = new CrashReporter({ storage: null });
    const report = reporter.captureError(new Error('Render crash'), 'react')!;

    // Unconfigured webhook returns notConfigured: true
    const unconfigured = await sendCrashReport(report, { webhookUrl: '' });
    expect(unconfigured.ok).toBe(false);
    expect(unconfigured.notConfigured).toBe(true);

    // Configured webhook sends POST JSON with opt-in save & note
    const fetchMock = vi.fn(async () => new Response('ok', { status: 200 }));
    const res = await sendCrashReport(report, {
      webhookUrl: 'https://example.invalid/crash-hook',
      includeSave: true,
      saveBase64: 'eyJ2ZXJzaW9uIjo0fQ==',
      userNote: 'Opened cooking modal',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(res).toEqual({ ok: true, status: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.userNote).toBe('Opened cooking modal');
    expect(sentBody.saveBase64).toBe('eyJ2ZXJzaW9uIjo0fQ==');

    // When includeSave is false, saveBase64 is omitted
    const withoutSave = buildFinalCrashPayload(report, {
      includeSave: false,
      saveBase64: 'SHOULD_NOT_APPEAR',
    });
    expect(withoutSave.saveBase64).toBeUndefined();

    // Non-2xx response reports failure cleanly
    const failFetch = vi.fn(async () => new Response('err', { status: 502 }));
    const failRes = await sendCrashReport(report, {
      webhookUrl: 'https://example.invalid/crash-hook',
      fetchImpl: failFetch as unknown as typeof fetch,
    });
    expect(failRes.ok).toBe(false);
    expect(failRes.status).toBe(502);

    // Google Apps Script URLs use CORS-simple text/plain to avoid OPTIONS preflight
    const gasFetch = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    const gasRes = await sendCrashReport(report, {
      webhookUrl: 'https://script.google.com/macros/s/AKfycb_test/exec',
      fetchImpl: gasFetch as unknown as typeof fetch,
    });
    expect(gasRes).toEqual({ ok: true, status: 200 });
    const [, gasInit] = gasFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect((gasInit.headers as Record<string, string>)['Content-Type']).toBe(
      'text/plain;charset=utf-8',
    );
  });

  it('builds a bounded GitHub Issue URL with title, diagnostics, and labels', () => {
    const reporter = new CrashReporter({ storage: null });
    reporter.setSnapshotProvider(() => createMockSnapshot());
    reporter.addBreadcrumb('dungeon', 'entered boss room');
    const report = reporter.captureError(new Error('Boss telegraph crash'), 'engine_loop')!;

    const url = buildGitHubIssueUrl(report, {
      repo: 'lishiyi/chef-knight',
      userNote: 'Boss was charging',
    });
    expect(url.startsWith('https://github.com/lishiyi/chef-knight/issues/new?')).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get('title')).toContain('[Crash][engine_loop]');
    expect(parsed.searchParams.get('labels')).toBe('bug,crash');
    const body = parsed.searchParams.get('body') ?? '';
    expect(body).toContain(report.reportId);
    expect(body).toContain('Boss was charging');
    expect(body).toContain('entered boss room');
    expect(body.length).toBeLessThanOrEqual(3_250);
  });

  it('ignores benign ResizeObserver loop window errors without notifying listeners or consuming quota', () => {
    expect(
      isBenignBrowserError(
        'ResizeObserver loop completed with undelivered notifications. (https://lishiyi.github.io/chef-knight/:0:0)',
      ),
    ).toBe(true);
    expect(isBenignBrowserError('ResizeObserver loop limit exceeded')).toBe(true);
    expect(isBenignBrowserError('TypeError: Cannot read properties of null')).toBe(false);

    const reporter = new CrashReporter({ maxSessionReports: 1, storage: null });
    const listener = vi.fn();
    reporter.subscribeCrash(listener);

    expect(
      reporter.captureError(
        new Error(
          'ResizeObserver loop completed with undelivered notifications. (https://lishiyi.github.io/chef-knight/:0:0)',
        ),
        'window_error',
      ),
    ).toBeNull();
    expect(reporter.captureError('ResizeObserver loop limit exceeded', 'window_error')).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    expect(reporter.getLatestReport()).toBeNull();

    // Real errors are still captured because benign ones did not consume quota
    const realReport = reporter.captureError(new Error('Real crash'), 'window_error');
    expect(realReport).not.toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('extracts roguelite summary, entity counts, and caps ownedItems while keeping mainline roguelite null', () => {
    const mainlineSnap = createMockSnapshot();
    const mainlineSummary = extractGameStateSummary(mainlineSnap);
    expect(mainlineSummary?.roguelite).toBeNull();
    expect(mainlineSummary?.projectileCount).toBe(0);
    expect(mainlineSummary?.trapCount).toBe(0);

    const ownedItems: Record<string, number> = {
      rl_item_zero_count: 0,
      rl_item_emergency_souffle: 1,
      rl_item_chili_oil: 3,
    };
    for (let i = 1; i <= 26; i += 1) {
      ownedItems[`rl_item_extra_${i}`] = i;
    }

    const rlSnap = {
      ...createMockSnapshot(),
      scene: 'roguelite',
      equippedWeaponId: 'frying_pan',
      diagnostics: {
        fps: 58,
        entityCount: 64,
        enemyCount: 22,
        projectileCount: 19,
        trapCount: 4,
      },
      run: {
        ...createMockSnapshot().run,
        active: false,
      },
      rogueliteCold: {
        active: true,
        runId: 'rl-run-42',
        phase: 'combat',
        currentWave: 9,
        totalWaves: 15,
        stageIndex: 3,
        floorIndex: 3,
        biomeId: 'lava_cellar',
        isBossWave: true,
        weaponId: 'cleaver',
        archetypeId: 'berserker_chef',
        weaponModIds: ['wmod_cleaver_bleed', 'wmod_cleaver_wide'],
        equippedModules: [
          { instanceId: 'm1', moduleId: 'mod_orbiting_spatulas', tier: 4 },
          { instanceId: 'm2', moduleId: 'mod_garlic_mortar', tier: 2 },
        ],
        computedStats: {
          activeSpecialEffects: ['overheal_shield', 'reflect_projectile_on_slash'],
        },
        ownedItems,
      },
      rogueliteHot: {
        active: true,
        hp: 84.6,
        maxHp: 120,
        shieldHp: 25.2,
        gold: 185,
        level: 11,
        waveTimeRemainingSec: 32.46,
        waveKills: 47,
        activeBoss: {
          nameZh: '熔岩烤炉王',
          hp: 900,
          maxHp: 1200,
          telegraphing: true,
        },
      },
    } as unknown as ReadonlyGameSnapshot;

    const summary = extractGameStateSummary(rlSnap);
    expect(summary).not.toBeNull();
    expect(summary?.scene).toBe('roguelite');
    expect(summary?.projectileCount).toBe(19);
    expect(summary?.trapCount).toBe(4);
    expect(summary?.run).toBeNull();
    expect(summary?.roguelite).toMatchObject({
      currentWave: 9,
      stageIndex: 3,
      floorIndex: 3,
      biomeId: 'lava_cellar',
      isBossWave: true,
      phase: 'combat',
      weaponId: 'cleaver',
      archetypeId: 'berserker_chef',
      hp: 85,
      maxHp: 120,
      shieldHp: 25,
      gold: 185,
      level: 11,
      waveTimeRemainingSec: 32.5,
      waveKills: 47,
      activeBossName: '熔岩烤炉王',
      weaponModIds: ['wmod_cleaver_bleed', 'wmod_cleaver_wide'],
      equippedModules: ['mod_orbiting_spatulas@T4', 'mod_garlic_mortar@T2'],
      activeSpecialEffects: ['overheal_shield', 'reflect_projectile_on_slash'],
    });
    expect(summary?.roguelite?.ownedItems).toHaveLength(24);
    expect(summary?.roguelite?.ownedItems[0]).toBe('rl_item_emergency_souffle×1');
    expect(summary?.roguelite?.ownedItems[1]).toBe('rl_item_chili_oil×3');
    expect(summary?.roguelite?.ownedItems.some((s) => s.includes('rl_item_zero_count'))).toBe(
      false,
    );
  });

  it('builds roguelite GitHub Issue URL with [roguelite] title prefix, build state, breadcrumbs, and <= 3200 chars body', () => {
    const ownedItems: Record<string, number> = {};
    for (let i = 1; i <= 24; i += 1) {
      ownedItems[`rl_item_long_diagnostic_fixture_${i}`] = i;
    }

    const rlSnap = {
      ...createMockSnapshot(),
      scene: 'roguelite',
      diagnostics: {
        fps: 55,
        entityCount: 80,
        enemyCount: 30,
        projectileCount: 24,
        trapCount: 5,
      },
      run: {
        ...createMockSnapshot().run,
        active: false,
      },
      rogueliteCold: {
        active: true,
        runId: 'rl-run-99',
        phase: 'combat',
        currentWave: 12,
        totalWaves: 15,
        stageIndex: 4,
        floorIndex: 3,
        biomeId: 'frost_pantry',
        isBossWave: true,
        weaponId: 'skewer_lance',
        archetypeId: 'alchemy_chef',
        weaponModIds: ['wmod_lance_pierce'],
        equippedModules: [{ instanceId: 'm1', moduleId: 'mod_orbiting_spatulas', tier: 4 }],
        computedStats: {
          activeSpecialEffects: ['spatula_flame_dot'],
        },
        ownedItems,
      },
      rogueliteHot: {
        active: true,
        hp: 60,
        maxHp: 110,
        shieldHp: 15,
        gold: 210,
        level: 14,
        waveTimeRemainingSec: 18.2,
        waveKills: 61,
        activeBoss: {
          nameZh: '寒霜主厨',
          hp: 800,
          maxHp: 1500,
          telegraphing: false,
        },
      },
    } as unknown as ReadonlyGameSnapshot;

    const reporter = new CrashReporter({ storage: null });
    reporter.setSnapshotProvider(() => rlSnap);
    reporter.addBreadcrumb('roguelite', 'wave 4-3 (boss) frost_pantry w=skewer_lance');
    reporter.addBreadcrumb('roguelite', 'phase shop -> combat');
    reporter.addBreadcrumb('roguelite', 'mods 1: mod_orbiting_spatulas@T4');
    reporter.addBreadcrumb('roguelite', 'boss=寒霜主厨');

    const longErr = new Error('Special effect hook failed');
    longErr.stack = `Error: Special effect hook failed\n${'    at CombatSystem.tick (src/game/systems/CombatSystem.ts:1234:56)\n'.repeat(40)}`;

    const report = reporter.captureError(longErr, 'engine_loop')!;
    const url = buildGitHubIssueUrl(report, {
      repo: 'lishiyi/chef-knight',
      userNote: 'Crashed during boss phase',
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get('title')).toMatch(/^\[Crash\]\[roguelite\]\[engine_loop\]/);

    const body = parsed.searchParams.get('body') ?? '';
    expect(body.length).toBeLessThanOrEqual(3_200);
    expect(body).toContain('skewer_lance');
    expect(body).toContain('mod_orbiting_spatulas@T4');
    expect(body).toContain('spatula_flame_dot');
    expect(body).toContain('[roguelite] wave 4-3 (boss) frost_pantry w=skewer_lance');
    expect(body).toContain('[roguelite] boss=寒霜主厨');
  });

  it('attaches saveKind alongside saveBase64 in buildFinalCrashPayload and sendCrashReport', async () => {
    const reporter = new CrashReporter({ storage: null });
    const report = reporter.captureError(new Error('Roguelite shop crash'), 'react')!;

    const withRogueliteSave = buildFinalCrashPayload(report, {
      includeSave: true,
      saveBase64: 'eyJyb2d1ZWxpdGUiOnRydWV9',
      saveKind: 'roguelite',
    });
    expect(withRogueliteSave.saveBase64).toBe('eyJyb2d1ZWxpdGUiOnRydWV9');
    expect(withRogueliteSave.saveKind).toBe('roguelite');

    const withoutSave = buildFinalCrashPayload(report, {
      includeSave: false,
      saveBase64: 'eyJyb2d1ZWxpdGUiOnRydWV9',
      saveKind: 'roguelite',
    });
    expect(withoutSave.saveBase64).toBeUndefined();
    expect(withoutSave.saveKind).toBeUndefined();

    const fetchMock = vi.fn(async () => new Response('ok', { status: 200 }));
    const res = await sendCrashReport(report, {
      webhookUrl: 'https://example.invalid/crash-hook',
      includeSave: true,
      saveBase64: 'eyJyb2d1ZWxpdGUiOnRydWV9',
      saveKind: 'roguelite',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(res).toEqual({ ok: true, status: 200 });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.saveBase64).toBe('eyJyb2d1ZWxpdGUiOnRydWV9');
    expect(sentBody.saveKind).toBe('roguelite');
  });

  it('filters benign AbortError rejections, keeps ErrorBoundary limited to fatal sources, and reserves quota for fatal crashes', () => {
    expect(isBenignBrowserError('The operation was aborted.', 'AbortError')).toBe(true);
    expect(isBenignBrowserError('The play() request was interrupted by a call to pause()')).toBe(
      true,
    );
    expect(isFatalCrashSource('react')).toBe(true);
    expect(isFatalCrashSource('engine_loop')).toBe(true);
    expect(isFatalCrashSource('unhandled_rejection')).toBe(false);
    expect(isFatalCrashSource('window_error')).toBe(false);

    // 1. Mount real ErrorBoundary on shared crashReporter and verify AbortError / non-fatal rejections do not hijack UI
    const boundary = new ErrorBoundary({ children: null });
    boundary.setState = vi.fn((patch) => {
      const next = typeof patch === 'function' ? patch(boundary.state, boundary.props) : patch;
      if (next) {
        boundary.state = { ...boundary.state, ...next };
      }
    }) as typeof boundary.setState;
    boundary.componentDidMount();
    try {
      const abortErr = new Error('The user aborted a request.');
      abortErr.name = 'AbortError';
      expect(crashReporter.captureError(abortErr, 'unhandled_rejection')).toBeNull();
      expect(boundary.state.error).toBeNull();

      // Even a real unhandled_rejection is recorded silently without taking over ErrorBoundary
      const silentReport = crashReporter.captureError(
        new Error('Background analytics fetch failed'),
        'unhandled_rejection',
      );
      expect(silentReport).not.toBeNull();
      expect(boundary.state.error).toBeNull();

      // Fatal engine_loop crash DOES take over ErrorBoundary
      const fatalReport = crashReporter.captureError(
        new Error('Fatal RAF loop failure'),
        'engine_loop',
      );
      expect(fatalReport).not.toBeNull();
      expect(boundary.state.error).not.toBeNull();
      expect(boundary.state.report?.source).toBe('engine_loop');
    } finally {
      boundary.componentWillUnmount();
      crashReporter.clearLastCrashReport();
    }

    // 2. Five non-fatal noise errors do NOT exhaust quota for a subsequent fatal react crash
    const reporter = new CrashReporter({ maxSessionReports: 5, storage: null });
    for (let i = 1; i <= 5; i += 1) {
      const noise = reporter.captureError(
        new Error(`Noise rejection #${i}`),
        'unhandled_rejection',
      );
      expect(noise).not.toBeNull();
    }
    // 6th non-fatal error is dropped by quota
    expect(
      reporter.captureError(new Error('Noise rejection #6'), 'unhandled_rejection'),
    ).toBeNull();
    // Fatal react crash is STILL captured and reported
    const reactCrash = reporter.captureError(new Error('Fatal React render crash'), 'react');
    expect(reactCrash).not.toBeNull();
    expect(reactCrash?.source).toBe('react');
  });

  it('omits oversized saveBase64 with metadata instead of truncating, and disables keepalive above 60KiB', async () => {
    const reporter = new CrashReporter({ storage: null });
    const report = reporter.captureError(new Error('Oversized save test'), 'react')!;

    // Oversized saveBase64 is omitted cleanly with saveOmitted + saveOriginalLength
    const oversizedSave = 'A'.repeat(MAX_SAVE_BASE64_LEN + 250);
    const oversizedPayload = buildFinalCrashPayload(report, {
      includeSave: true,
      saveBase64: oversizedSave,
      saveKind: 'mainline',
    });
    expect(oversizedPayload.saveBase64).toBeUndefined();
    expect(oversizedPayload.saveOmitted).toBe(true);
    expect(oversizedPayload.saveOriginalLength).toBe(oversizedSave.length);
    expect(oversizedPayload.saveKind).toBe('mainline');

    // Within-limit saveBase64 is attached intact without truncation
    const validSave = 'B'.repeat(MAX_SAVE_BASE64_LEN);
    const validPayload = buildFinalCrashPayload(report, {
      includeSave: true,
      saveBase64: validSave,
      saveKind: 'mainline',
    });
    expect(validPayload.saveBase64).toBe(validSave);
    expect(validPayload.saveOmitted).toBeUndefined();
    expect(validPayload.saveOriginalLength).toBeUndefined();

    // Small payload keeps keepalive: true
    const smallFetch = vi.fn(async () => new Response('ok', { status: 200 }));
    await sendCrashReport(report, {
      webhookUrl: 'https://example.invalid/crash-hook',
      fetchImpl: smallFetch as unknown as typeof fetch,
    });
    const [, smallInit] = smallFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(smallInit.keepalive).toBe(true);

    // Payload exceeding KEEPALIVE_MAX_BYTES disables keepalive so browser does not reject >64KiB
    const bigReport = {
      ...report,
      breadcrumbs: Array.from({ length: 120 }, (_, i) => ({
        tSec: i,
        cat: 'action' as const,
        msg: 'x'.repeat(160),
      })),
    };
    const bigSave = 'C'.repeat(MAX_SAVE_BASE64_LEN);
    const serializedBytes = new TextEncoder().encode(
      JSON.stringify(buildFinalCrashPayload(bigReport, { includeSave: true, saveBase64: bigSave })),
    ).byteLength;
    expect(serializedBytes).toBeGreaterThan(KEEPALIVE_MAX_BYTES);

    const bigFetch = vi.fn(async () => new Response('ok', { status: 200 }));
    await sendCrashReport(bigReport, {
      webhookUrl: 'https://example.invalid/crash-hook',
      includeSave: true,
      saveBase64: bigSave,
      fetchImpl: bigFetch as unknown as typeof fetch,
    });
    const [, bigInit] = bigFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(bigInit.keepalive).toBeUndefined();
  });
});
