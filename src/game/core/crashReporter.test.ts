import { describe, expect, it, vi } from 'vitest';
import {
  buildFinalCrashPayload,
  buildGitHubIssueUrl,
  CrashReporter,
  type CrashStorageLike,
  computeErrorFingerprint,
  extractGameStateSummary,
  isBenignBrowserError,
  normalizeCrashError,
  sendCrashReport,
} from '@/game/core/CrashReporter';
import type { ReadonlyGameSnapshot } from '@/game/core/Snapshot';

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
});
