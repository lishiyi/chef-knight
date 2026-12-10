import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BGM_VOLUME,
  DEFAULT_SFX_VOLUME,
  MAX_CORRUPT_SAVE_BACKUPS,
  SAVE_MAX_RETRY_ATTEMPTS,
  SAVE_RETRY_BASE_DELAY_SEC,
  SAVE_RETRY_MAX_DELAY_SEC,
  SAVE_SCHEMA_VERSION,
} from '@/config/constants';
import { DEFAULT_WEAPON_ID, SKILL_NODES_BY_ID, t } from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager, type StorageBackend } from '@/game/core/SaveManager';

function createMemoryStorage(): {
  readonly store: Map<string, string>;
  readonly storage: StorageBackend;
} {
  const store = new Map<string, string>();
  const storage: StorageBackend = {
    get length() {
      return store.size;
    },
    key: (index) => Array.from(store.keys())[index] ?? null,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
  return { store, storage };
}

describe('SaveManager rolling backup & export/import', () => {
  it('rotates previous valid primary payload to <primaryKey>:backup on each save', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_test_slot', storage);
    expect(mgr.getBackupKey()).toBe('ck_test_slot:backup');

    const save1 = createDefaultSaveData();
    save1.currencies.gold = 100;
    expect(mgr.save(save1)).toBe(true);
    expect(store.has('ck_test_slot')).toBe(true);
    expect(store.has('ck_test_slot:backup')).toBe(false);

    const save2 = createDefaultSaveData();
    save2.currencies.gold = 250;
    expect(mgr.save(save2)).toBe(true);
    expect(JSON.parse(store.get('ck_test_slot')!).currencies.gold).toBe(250);
    expect(JSON.parse(store.get('ck_test_slot:backup')!).currencies.gold).toBe(100);

    const save3 = createDefaultSaveData();
    save3.currencies.gold = 500;
    expect(mgr.save(save3)).toBe(true);
    expect(JSON.parse(store.get('ck_test_slot')!).currencies.gold).toBe(500);
    expect(JSON.parse(store.get('ck_test_slot:backup')!).currencies.gold).toBe(250);
  });

  it('does not overwrite a valid backup slot when primary is corrupt before saving', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_no_clobber', storage);

    const save1 = createDefaultSaveData();
    save1.currencies.gold = 111;
    mgr.save(save1);

    const save2 = createDefaultSaveData();
    save2.currencies.gold = 222;
    mgr.save(save2);

    // Corrupt primary slot directly, then write a new save -> backup must stay at 111
    store.set('ck_no_clobber', '{corrupted');
    const save3 = createDefaultSaveData();
    save3.currencies.gold = 333;
    mgr.save(save3);

    expect(JSON.parse(store.get('ck_no_clobber')!).currencies.gold).toBe(333);
    expect(JSON.parse(store.get('ck_no_clobber:backup')!).currencies.gold).toBe(111);
  });

  it('transparently recovers from backup when primary fails JSON parse or schema validation', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_recover', storage);

    const save1 = createDefaultSaveData();
    save1.currencies.gold = 777;
    save1.unlockedBiomes = ['fungal_foyer', 'seafood_sewers'];
    mgr.save(save1);

    const save2 = createDefaultSaveData();
    save2.currencies.gold = 999;
    mgr.save(save2);

    // Case 1: Primary JSON parse error -> recovers save1 from backup
    store.set('ck_recover', '{broken-json!!!');
    const recovered1 = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('recovered');
    expect(recovered1.currencies.gold).toBe(777);
    expect(recovered1.unlockedBiomes).toContain('seafood_sewers');
    expect(JSON.parse(store.get('ck_recover')!).currencies.gold).toBe(777);

    // Case 2: Primary schema validation failure (supported version, invalid shape) -> recovers from backup
    store.set('ck_recover', JSON.stringify({ version: SAVE_SCHEMA_VERSION, currencies: null }));
    const recovered2 = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('recovered');
    expect(recovered2.currencies.gold).toBe(777);

    // Case 3: Primary deleted while backup exists -> recovers from backup
    store.delete('ck_recover');
    const recovered3 = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('recovered');
    expect(recovered3.currencies.gold).toBe(777);
  });

  it('falls back to default save as corrupted when both primary and backup are invalid, and clear wipes both slots', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_both_bad', storage);

    store.set('ck_both_bad', '{bad-primary');
    store.set('ck_both_bad:backup', '{bad-backup');
    const fallback = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('corrupted');
    expect(fallback.currencies.gold).toBe(0);

    const valid = createDefaultSaveData();
    valid.currencies.gold = 42;
    mgr.save(valid);
    mgr.save({ ...valid, currencies: { ...valid.currencies, gold: 84 } });
    expect(store.has('ck_both_bad')).toBe(true);
    expect(store.has('ck_both_bad:backup')).toBe(true);

    mgr.clear();
    expect(store.has('ck_both_bad')).toBe(false);
    expect(store.has('ck_both_bad:backup')).toBe(false);
    const fresh = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('fresh');
    expect(fresh.currencies.gold).toBe(0);
  });

  it('exports a pure checksummed envelope and imports cleanly while rotating previous primary to backup', () => {
    const { store, storage } = createMemoryStorage();
    const sourceMgr = new SaveManager('ck_source', storage);

    const original = createDefaultSaveData();
    original.currencies.gold = 1234;
    original.currencies.redGems = 56;
    original.businessDay = 9;
    sourceMgr.save(original);

    const snapshotBeforeExport = new Map(store);
    const exported = sourceMgr.exportSaveString();
    expect(exported.length).toBeGreaterThan(20);
    // Pure export must not mutate storage
    expect(Array.from(store.entries())).toEqual(Array.from(snapshotBeforeExport.entries()));

    // Verify envelope structure & checksum
    const decodedEnvelope = JSON.parse(Buffer.from(exported, 'base64').toString('utf-8')) as {
      format: string;
      schemaVersion: number;
      checksum: string;
      payload: string;
    };
    expect(decodedEnvelope.format).toBe('ck_save_v1');
    expect(typeof decodedEnvelope.checksum).toBe('string');
    expect(decodedEnvelope.checksum).toHaveLength(8);

    // Import into a target SaveManager that already has an existing save
    const target = createMemoryStorage();
    const targetMgr = new SaveManager('ck_target', target.storage);
    const existing = createDefaultSaveData();
    existing.currencies.gold = 55;
    targetMgr.save(existing);

    const res = targetMgr.importSaveString(exported);
    expect(res).toEqual({ ok: true });

    const loaded = targetMgr.load();
    expect(loaded.currencies.gold).toBe(1234);
    expect(loaded.currencies.redGems).toBe(56);
    expect(loaded.businessDay).toBe(9);
    // Previous valid primary was rotated to backup on import
    expect(JSON.parse(target.store.get('ck_target:backup')!).currencies.gold).toBe(55);
  });

  it('rejects empty, malformed, schema-invalid, or checksum-tampered strings without corrupting existing slots', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_guard', storage);

    const save1 = createDefaultSaveData();
    save1.currencies.gold = 300;
    mgr.save(save1);
    const save2 = createDefaultSaveData();
    save2.currencies.gold = 600;
    mgr.save(save2);

    const primaryBefore = store.get('ck_guard');
    const backupBefore = store.get('ck_guard:backup');

    expect(mgr.importSaveString('   ').ok).toBe(false);
    expect(mgr.importSaveString('not-valid-base64!!!').ok).toBe(false);
    expect(
      mgr.importSaveString(
        Buffer.from(JSON.stringify({ version: 999 }), 'utf-8').toString('base64'),
      ).ok,
    ).toBe(false);

    // Tamper with payload inside a valid envelope -> checksum mismatch
    const exported = mgr.exportSaveString();
    const envelope = JSON.parse(Buffer.from(exported, 'base64').toString('utf-8')) as {
      format: string;
      schemaVersion: number;
      checksum: string;
      payload: string;
    };
    const tampered = Buffer.from(
      JSON.stringify({
        ...envelope,
        payload: envelope.payload.replace('600', '999999'),
      }),
      'utf-8',
    ).toString('base64');

    const tamperedResult = mgr.importSaveString(tampered);
    expect(tamperedResult.ok).toBe(false);
    expect(tamperedResult.error).toBe('checksum_mismatch');

    // Primary and backup slots must remain completely untouched
    expect(store.get('ck_guard')).toBe(primaryBefore);
    expect(store.get('ck_guard:backup')).toBe(backupBefore);
  });

  it('remains backwards-compatible with legacy raw Base64 SaveData strings', () => {
    const { storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_legacy', storage);

    const legacySave = createDefaultSaveData();
    legacySave.currencies.gold = 888;
    const legacyEncoded = Buffer.from(JSON.stringify(legacySave), 'utf-8').toString('base64');

    const res = mgr.importSaveString(legacyEncoded);
    expect(res).toEqual({ ok: true });
    expect(mgr.load().currencies.gold).toBe(888);
  });

  it('preserves preferredDifficulty and spicyClearedBiomes across backup round-trip and sanitizes invalid values', () => {
    const { storage } = createMemoryStorage();
    const sourceMgr = new SaveManager('ck_diff_src', storage);
    const save = createDefaultSaveData();
    save.preferredDifficulty = 'spicy';
    save.spicyClearedBiomes = ['fungal_foyer', 'seafood_sewers'];
    sourceMgr.save(save);

    const exported = sourceMgr.exportSaveString();
    const target = createMemoryStorage();
    const targetMgr = new SaveManager('ck_diff_dst', target.storage);
    expect(targetMgr.importSaveString(exported)).toEqual({ ok: true });

    const loaded = targetMgr.load();
    expect(loaded.preferredDifficulty).toBe('spicy');
    expect(loaded.spicyClearedBiomes).toEqual(['fungal_foyer', 'seafood_sewers']);

    // Invalid preferredDifficulty falls back to null; unknown/duplicate biomes are filtered & deduplicated
    const dirty = {
      ...createDefaultSaveData(),
      preferredDifficulty: 'nightmare',
      spicyClearedBiomes: ['fungal_foyer', 'unknown_biome', 'fungal_foyer', 123],
    };
    target.store.set('ck_diff_dst', JSON.stringify(dirty));
    const sanitized = targetMgr.load();
    expect(sanitized.preferredDifficulty).toBeNull();
    expect(sanitized.spicyClearedBiomes).toEqual(['fungal_foyer']);
  });

  it('defaults reducedPlayerVfx and compactDamageNumbers to false on legacy saves and persists toggles across round-trips', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_vfx_settings', storage);

    // Legacy save lacking both fields
    const legacy = createDefaultSaveData();
    const {
      reducedPlayerVfx: _omitVfx,
      compactDamageNumbers: _omitDmg,
      ...legacySettings
    } = legacy.settings;
    store.set(
      'ck_vfx_settings',
      JSON.stringify({
        ...legacy,
        settings: legacySettings,
      }),
    );

    const migrated = mgr.load();
    expect(migrated.settings.reducedPlayerVfx).toBe(false);
    expect(migrated.settings.compactDamageNumbers).toBe(false);

    // Toggle both to true and verify save/load + export/import persistence
    migrated.settings.reducedPlayerVfx = true;
    migrated.settings.compactDamageNumbers = true;
    expect(mgr.save(migrated)).toBe(true);

    const reloaded = mgr.load();
    expect(reloaded.settings.reducedPlayerVfx).toBe(true);
    expect(reloaded.settings.compactDamageNumbers).toBe(true);

    const exported = mgr.exportSaveString();
    const target = createMemoryStorage();
    const targetMgr = new SaveManager('ck_vfx_target', target.storage);
    expect(targetMgr.importSaveString(exported)).toEqual({ ok: true });
    const imported = targetMgr.load();
    expect(imported.settings.reducedPlayerVfx).toBe(true);
    expect(imported.settings.compactDamageNumbers).toBe(true);

    // Invalid non-boolean values fall back to false
    target.store.set(
      'ck_vfx_target',
      JSON.stringify({
        ...createDefaultSaveData(),
        settings: {
          ...createDefaultSaveData().settings,
          reducedPlayerVfx: 'yes',
          compactDamageNumbers: 1,
        },
      }),
    );
    const sanitized = targetMgr.load();
    expect(sanitized.settings.reducedPlayerVfx).toBe(false);
    expect(sanitized.settings.compactDamageNumbers).toBe(false);
  });

  it('migrates legacy saves missing bgmVolume, sfxVolume, and softCombatSfx, clamps out-of-range values, and persists updates', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_audio_settings', storage);

    // 1. Legacy save missing bgmVolume, sfxVolume, and softCombatSfx
    const legacy = createDefaultSaveData();
    const {
      bgmVolume: _omitBgm,
      sfxVolume: _omitSfx,
      softCombatSfx: _omitSoft,
      ...legacySettings
    } = legacy.settings;
    store.set(
      'ck_audio_settings',
      JSON.stringify({
        ...legacy,
        settings: legacySettings,
      }),
    );

    const migrated = mgr.load();
    expect(migrated.settings.bgmVolume).toBe(DEFAULT_BGM_VOLUME);
    expect(migrated.settings.sfxVolume).toBe(DEFAULT_SFX_VOLUME);
    expect(migrated.settings.softCombatSfx).toBe(false);

    // 2. Out-of-range values (-0.5, 2.5) clamp to [0, 1]; NaN / invalid types fall back safely
    store.set(
      'ck_audio_settings',
      JSON.stringify({
        ...legacy,
        settings: {
          ...legacy.settings,
          bgmVolume: -0.5,
          sfxVolume: 2.5,
          softCombatSfx: 'invalid',
        },
      }),
    );
    const clamped = mgr.load();
    expect(clamped.settings.bgmVolume).toBe(0);
    expect(clamped.settings.sfxVolume).toBe(1);
    expect(clamped.settings.softCombatSfx).toBe(false);

    // NaN serializes to null in JSON; also verify migrateAndNormalize via direct invalid value
    store.set(
      'ck_audio_settings',
      JSON.stringify({
        ...legacy,
        settings: {
          ...legacy.settings,
          bgmVolume: Number.NaN,
          sfxVolume: Number.POSITIVE_INFINITY,
        },
      }),
    );
    const nanFallback = mgr.load();
    expect(nanFallback.settings.bgmVolume).toBe(DEFAULT_BGM_VOLUME);
    expect(nanFallback.settings.sfxVolume).toBe(DEFAULT_SFX_VOLUME);

    // 3. Persist modified values and verify reload & export/import round-trip
    nanFallback.settings.bgmVolume = 0.45;
    nanFallback.settings.sfxVolume = 0.85;
    nanFallback.settings.softCombatSfx = true;
    expect(mgr.save(nanFallback)).toBe(true);

    const reloaded = mgr.load();
    expect(reloaded.settings.bgmVolume).toBeCloseTo(0.45, 5);
    expect(reloaded.settings.sfxVolume).toBeCloseTo(0.85, 5);
    expect(reloaded.settings.softCombatSfx).toBe(true);

    const exported = mgr.exportSaveString();
    const target = createMemoryStorage();
    const targetMgr = new SaveManager('ck_audio_target', target.storage);
    expect(targetMgr.importSaveString(exported)).toEqual({ ok: true });
    const imported = targetMgr.load();
    expect(imported.settings.bgmVolume).toBeCloseTo(0.45, 5);
    expect(imported.settings.sfxVolume).toBeCloseTo(0.85, 5);
    expect(imported.settings.softCombatSfx).toBe(true);
  });

  it('S1: enters future_version read-only mode without overwriting or backing up as corrupt when save version exceeds supported schema', () => {
    const { store, storage } = createMemoryStorage();
    const futureVersion = SAVE_SCHEMA_VERSION + 2;
    const futureRaw = JSON.stringify({
      version: futureVersion,
      futureExclusiveField: { tier: 99 },
      currencies: { gold: 999_999 },
    });
    const existingBackupRaw = JSON.stringify({
      ...createDefaultSaveData(),
      currencies: { gold: 50, greenGems: 0, redGems: 0 },
    });
    store.set('ck_future', futureRaw);
    store.set('ck_future:backup', existingBackupRaw);

    const mgr = new SaveManager('ck_future', storage);
    const loaded = mgr.load();

    expect(mgr.getLastLoadOutcome()).toBe('future_version');
    expect(mgr.isReadOnlyFutureVersion()).toBe(true);
    expect(mgr.getDetectedFutureVersion()).toBe(futureVersion);
    expect(loaded.version).toBe(SAVE_SCHEMA_VERSION);

    // Original primary & backup must remain byte-for-byte untouched and no _corrupt_* key created
    expect(store.get('ck_future')).toBe(futureRaw);
    expect(store.get('ck_future:backup')).toBe(existingBackupRaw);
    const corruptKeys = Array.from(store.keys()).filter((k) => k.startsWith('ck_future_corrupt_'));
    expect(corruptKeys).toHaveLength(0);

    // All subsequent automatic and manual writes must be blocked
    const modified = createDefaultSaveData();
    modified.currencies.gold = 12345;
    mgr.markDirty();
    expect(mgr.isDirty()).toBe(false);
    expect(mgr.tickThrottle(10, modified)).toBe(false);
    expect(mgr.flushNow(modified)).toBe(false);
    expect(mgr.save(modified)).toBe(false);
    expect(mgr.getConsecutiveWriteFailures()).toBe(0);

    const importRes = mgr.importSaveString(mgr.exportSaveString(modified));
    expect(importRes).toEqual({ ok: false, error: 'read_only_future_version' });

    mgr.clear();
    expect(mgr.isReadOnlyFutureVersion()).toBe(true);
    expect(mgr.getLastLoadOutcome()).toBe('future_version');
    expect(store.get('ck_future')).toBe(futureRaw);
    expect(store.get('ck_future:backup')).toBe(existingBackupRaw);

    // GameEngine surfaces read-only status & localized notice and blocks import/clear
    const engine = new GameEngine(new SaveManager('ck_future', storage));
    const snap = engine.getSnapshot();
    expect(snap.saveStatus.loadOutcome).toBe('future_version');
    expect(snap.saveStatus.readOnlyFutureVersion).toBe(true);
    expect(snap.saveStatus.detectedFutureVersion).toBe(futureVersion);
    expect(snap.uiNotice?.text).toBe(t('zh', 'save_future_version_notice'));
    expect(t('en', 'save_future_version_notice').length).toBeGreaterThan(10);

    expect(engine.importSaveBase64(mgr.exportBase64(modified))).toBe(false);
    engine.clearSave();
    engine.flushSaveNow();
    expect(store.get('ck_future')).toBe(futureRaw);
    engine.destroy();
  });

  it('S1: also protects a future-version backup slot when primary is missing', () => {
    const { store, storage } = createMemoryStorage();
    const futureVersion = SAVE_SCHEMA_VERSION + 1;
    const futureBackupRaw = JSON.stringify({ version: futureVersion, currencies: { gold: 500 } });
    store.set('ck_future_backup:backup', futureBackupRaw);

    const mgr = new SaveManager('ck_future_backup', storage);
    mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('future_version');
    expect(mgr.isReadOnlyFutureVersion()).toBe(true);
    expect(store.has('ck_future_backup')).toBe(false);
    expect(store.get('ck_future_backup:backup')).toBe(futureBackupRaw);
  });

  it('S2: preserves dirty flag on setItem QuotaExceededError, retries with exponential backoff up to cap, and notifies UI', () => {
    const { store, storage } = createMemoryStorage();
    let shouldFailPrimaryWrite = true;
    let primaryWriteAttempts = 0;

    const flakyStorage: StorageBackend = {
      get length() {
        return store.size;
      },
      key: (i) => storage.key?.(i) ?? null,
      getItem: (k) => storage.getItem(k),
      removeItem: (k) => storage.removeItem(k),
      setItem: (k, v) => {
        if (k === 'ck_quota') {
          primaryWriteAttempts += 1;
          if (shouldFailPrimaryWrite) {
            const err = new Error('Storage quota exceeded');
            err.name = 'QuotaExceededError';
            throw err;
          }
        }
        storage.setItem(k, v);
      },
    };

    const mgr = new SaveManager('ck_quota', flakyStorage);
    const statusEvents: Array<{ writeFailureCount: number; retryExhausted: boolean }> = [];
    mgr.setStatusChangeListener((status) => {
      statusEvents.push({
        writeFailureCount: status.writeFailureCount,
        retryExhausted: status.retryExhausted,
      });
    });

    const data = createDefaultSaveData();
    data.currencies.gold = 420;

    // Initial write fails -> dirty must remain true and failure state recorded
    expect(mgr.save(data)).toBe(false);
    expect(mgr.isDirty()).toBe(true);
    expect(mgr.getConsecutiveWriteFailures()).toBe(1);
    expect(mgr.getLastWriteError()).toBe('QuotaExceededError');
    expect(mgr.isRetryExhausted()).toBe(false);
    expect(primaryWriteAttempts).toBe(1);
    expect(statusEvents).toHaveLength(1);
    expect(statusEvents[0]).toEqual({ writeFailureCount: 1, retryExhausted: false });

    // Verify exponential backoff retries up to SAVE_MAX_RETRY_ATTEMPTS
    for (let attempt = 1; attempt <= SAVE_MAX_RETRY_ATTEMPTS; attempt += 1) {
      const expectedDelay = Math.min(
        SAVE_RETRY_MAX_DELAY_SEC,
        SAVE_RETRY_BASE_DELAY_SEC * 2 ** (attempt - 1),
      );
      const before = primaryWriteAttempts;
      // Just before backoff delay elapses -> no retry yet
      expect(mgr.tickThrottle(expectedDelay - 0.1, data)).toBe(false);
      expect(primaryWriteAttempts).toBe(before);
      // Crossing backoff delay -> fires retry and fails again
      expect(mgr.tickThrottle(0.2, data)).toBe(false);
      expect(primaryWriteAttempts).toBe(before + 1);
      expect(mgr.isDirty()).toBe(true);
    }

    // Retries are now exhausted -> tickThrottle stops hammering failing storage, dirty stays true
    expect(mgr.isRetryExhausted()).toBe(true);
    expect(mgr.isDirty()).toBe(true);
    const attemptsAtExhaustion = primaryWriteAttempts;
    expect(mgr.tickThrottle(SAVE_RETRY_MAX_DELAY_SEC * 2, data)).toBe(false);
    expect(primaryWriteAttempts).toBe(attemptsAtExhaustion);

    // Once storage recovers, manual retry succeeds and clears dirty + failure state
    shouldFailPrimaryWrite = false;
    expect(mgr.save(data)).toBe(true);
    expect(mgr.isDirty()).toBe(false);
    expect(mgr.getConsecutiveWriteFailures()).toBe(0);
    expect(mgr.isRetryExhausted()).toBe(false);
    expect(mgr.getLastWriteError()).toBeNull();
    expect(JSON.parse(store.get('ck_quota')!).currencies.gold).toBe(420);

    // GameEngine integration: write failure triggers non-blocking UI notice & snapshot status, clears on retrySave()
    shouldFailPrimaryWrite = true;
    const engine = new GameEngine(new SaveManager('ck_quota', flakyStorage));
    engine.saveManager.markDirty();
    engine.flushSaveNow();
    const failSnap = engine.getSnapshot();
    expect(failSnap.saveStatus.writeFailureCount).toBe(1);
    expect(failSnap.uiNotice?.text).toBe(t(failSnap.locale, 'save_write_failed_title'));

    shouldFailPrimaryWrite = false;
    expect(engine.retrySave()).toBe(true);
    expect(engine.getSnapshot().saveStatus.writeFailureCount).toBe(0);
    engine.destroy();
  });

  it('S2: caps _corrupt_* backup keys to MAX_CORRUPT_SAVE_BACKUPS and prunes oldest timestamps first', () => {
    const { store, storage } = createMemoryStorage();
    const prefix = 'ck_corrupt_cap_corrupt_';
    // Seed pre-existing old corrupt backups from earlier sessions
    store.set(`${prefix}1000`, '{old-1');
    store.set(`${prefix}2000`, '{old-2');
    store.set(`${prefix}3000`, '{old-3');
    store.set(`${prefix}4000`, '{old-4');

    const mgr = new SaveManager('ck_corrupt_cap', storage);
    for (let i = 0; i < 4; i += 1) {
      store.set('ck_corrupt_cap', `{corrupt-payload-${i}`);
      mgr.load();
      expect(mgr.getLastLoadOutcome()).toBe('corrupted');

      const corruptKeys = Array.from(store.keys()).filter((k) => k.startsWith(prefix));
      expect(corruptKeys.length).toBeLessThanOrEqual(MAX_CORRUPT_SAVE_BACKUPS);
    }

    const finalKeys = Array.from(store.keys())
      .filter((k) => k.startsWith(prefix))
      .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)));
    expect(finalKeys).toHaveLength(MAX_CORRUPT_SAVE_BACKUPS);
    // All four legacy oldest keys (1000..4000) must have been evicted
    expect(store.has(`${prefix}1000`)).toBe(false);
    expect(store.has(`${prefix}2000`)).toBe(false);
    expect(store.has(`${prefix}3000`)).toBe(false);
    expect(store.has(`${prefix}4000`)).toBe(false);
    // Most recent corrupt payload is preserved
    expect(store.get(finalKeys[finalKeys.length - 1]!)).toBe('{corrupt-payload-3');
  });

  it('sanitizes untrusted/corrupted fields on import & load: strips unknown keys, invalid numbers, and unknown config IDs', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_sanitize', storage);

    const sharpSpatulaNode = SKILL_NODES_BY_ID.get('top_sharp_spatula')!;
    const hostilePayload = {
      version: SAVE_SCHEMA_VERSION,
      injectedTopLevel: 'should-be-dropped',
      anotherUnknownKey: { nested: 123 },
      currencies: {
        gold: -500,
        greenGems: Number.NaN,
        redGems: Number.POSITIVE_INFINITY,
        extraCurrency: 9999,
      },
      inventory: {
        mushroom: 7.9,
        unknown_ingredient: 50,
        tomato: -3,
      },
      cookedDishes: {
        mushroom_soup: 4.2,
        fake_dish: 10,
      },
      carriedDishes: {
        mushroom_soup: 2,
        bogus_carried: 5,
      },
      seasoningBags: -10,
      seasonedDishCount: 99,
      emberCharcoal: Number.NaN,
      unlockedBiomes: ['fungal_foyer', 'nonexistent_biome', 'seafood_sewers', 'fungal_foyer'],
      clearedBiomes: ['fungal_foyer', 'ghost_biome'],
      selectedBiomeId: 'nonexistent_biome',
      unlockedRecipes: ['mushroom_soup', 'fake_recipe_999'],
      selectedRecipeId: 'fake_recipe_999',
      skillLevels: {
        top_sharp_spatula: sharpSpatulaNode.maxLevel + 50,
        unknown_skill_node: 99,
      },
      activeQuests: [
        {
          questId: 'q1',
          templateId: 'quest_cook_any',
          target: -5,
          progress: -2,
          refreshTier: -1,
          rewardRedGems: 0,
        },
        {
          questId: 'bad_q',
          templateId: 'unknown_quest_tpl',
          target: 5,
          progress: 1,
          refreshTier: 0,
          rewardRedGems: 1,
        },
      ],
      unlockedAchievements: ['its_pizza_time', 'unknown_achievement', 'fungal_foyer_clear'],
      totalRunsCompleted: -7,
      businessDay: -3,
      introSeen: 'yes',
      equippedWeaponId: 'fake_laser_sword',
      unlockedWeapons: [DEFAULT_WEAPON_ID, 'fake_laser_sword'],
      enemyKillCounts: { mushroom: 12, fake_enemy: 99 },
      bossKillCounts: { boss_mushroom_king: 3, fake_boss: 99 },
      biomeBestRecords: {
        fungal_foyer: { bestRunKills: -5, bestClearRemainingSec: -10 },
        fake_biome: { bestRunKills: 50, bestClearRemainingSec: 12 },
      },
      collectedTrophies: { trophy_mushroom: 5, fake_trophy: 1 },
      trophyPityCounts: { trophy_mushroom: 8, fake_trophy: 15 },
      recipeCookCounts: { mushroom_soup: 6, fake_recipe: 20 },
      weaponKillCounts: { [DEFAULT_WEAPON_ID]: 30, fake_weapon: 100 },
      gourmetCritic: {
        visitSeq: -1,
        active: true,
        arrivedDay: -2,
        expiresAfterDay: 5,
        nextEligibleDay: 8,
        items: [
          {
            recipeId: 'mushroom_soup',
            sourceBiomeId: 'fake_biome',
            requiredCount: 3,
            deliveredCount: 99,
          },
          {
            recipeId: 'fake_recipe',
            sourceBiomeId: 'fungal_foyer',
            requiredCount: 2,
            deliveredCount: 1,
          },
        ],
      },
      settings: {
        controlMode: 'brainwave',
        autoAttack: 'nope',
        masterVolume: 5,
        locale: 'fr',
        injectedSetting: 'drop-me',
        keyBindings: {
          moveUp: 'KeyI',
          moveDown: '',
          extraBinding: 'KeyZ',
        },
      },
    };

    const rawBase64 = Buffer.from(JSON.stringify(hostilePayload), 'utf-8').toString('base64');
    const importRes = mgr.importSaveString(rawBase64);
    expect(importRes).toEqual({ ok: true });

    const clean = mgr.load();
    const cleanRecord = clean as unknown as Record<string, unknown>;
    // Zero unknown top-level / settings / keyBindings fields passed through
    expect('injectedTopLevel' in cleanRecord).toBe(false);
    expect('anotherUnknownKey' in cleanRecord).toBe(false);
    expect('extraCurrency' in (clean.currencies as Record<string, unknown>)).toBe(false);
    expect('injectedSetting' in (clean.settings as unknown as Record<string, unknown>)).toBe(false);
    expect(
      'extraBinding' in (clean.settings.keyBindings as unknown as Record<string, unknown>),
    ).toBe(false);

    // Numeric fields filtered/clamped safely
    expect(clean.currencies).toEqual({ gold: 0, greenGems: 0, redGems: 0 });
    expect(clean.seasoningBags).toBe(0);
    expect(clean.seasonedDishCount).toBe(2); // clamped to total carriedDishes (2)
    expect(clean.emberCharcoal).toBe(0);
    expect(clean.totalRunsCompleted).toBe(0);
    expect(clean.businessDay).toBe(1);
    expect(clean.introSeen).toBe(false);

    // Config IDs filtered against tables
    expect(clean.inventory).toEqual({ mushroom: 7 });
    expect(clean.cookedDishes).toEqual({ mushroom_soup: 4 });
    expect(clean.carriedDishes).toEqual({ mushroom_soup: 2 });
    expect(clean.unlockedBiomes).toEqual(['fungal_foyer', 'seafood_sewers']);
    expect(clean.clearedBiomes).toEqual(['fungal_foyer']);
    expect(clean.selectedBiomeId).toBe('fungal_foyer');
    expect(clean.unlockedRecipes).toEqual(['mushroom_soup']);
    expect(clean.selectedRecipeId).toBe('mushroom_soup');
    expect(clean.skillLevels).toEqual({ top_sharp_spatula: sharpSpatulaNode.maxLevel });
    expect(clean.activeQuests).toHaveLength(1);
    expect(clean.activeQuests[0]!.templateId).toBe('quest_cook_any');
    expect(clean.activeQuests[0]!.target).toBeGreaterThan(0);
    expect(clean.activeQuests[0]!.progress).toBe(0);
    expect(clean.activeQuests[0]!.rewardRedGems).toBeGreaterThan(0);
    expect(clean.unlockedAchievements).toEqual(['candy_caverns_clear', 'fungal_foyer_clear']);
    expect(clean.equippedWeaponId).toBe(DEFAULT_WEAPON_ID);
    expect(clean.enemyKillCounts).toEqual({ mushroom: 12 });
    expect(clean.bossKillCounts).toEqual({ boss_mushroom_king: 3 });
    expect(clean.biomeBestRecords).toEqual({ fungal_foyer: { bestRunKills: 0 } });
    expect(clean.collectedTrophies).toEqual({ trophy_mushroom: 1 });
    expect(clean.trophyPityCounts).toEqual({ trophy_mushroom: 8 });
    expect(clean.recipeCookCounts).toEqual({ mushroom_soup: 6 });
    expect(clean.weaponKillCounts).toEqual({ [DEFAULT_WEAPON_ID]: 30 });

    // Critic items sanitized
    expect(clean.gourmetCritic?.items).toEqual([
      {
        recipeId: 'mushroom_soup',
        sourceBiomeId: 'fungal_foyer',
        requiredCount: 3,
        deliveredCount: 3,
      },
    ]);

    // Settings sanitized
    expect(clean.settings.controlMode).toBe('wasd_mouse');
    expect(clean.settings.autoAttack).toBe(true);
    expect(clean.settings.masterVolume).toBe(1);
    expect(clean.settings.locale).toBe('zh');
    expect(clean.settings.keyBindings.moveUp).toBe('KeyI');
    expect(clean.settings.keyBindings.moveDown).toBe('KeyS');

    // Direct load from storage with NaN/Infinity (JSON null) also sanitizes cleanly
    store.set('ck_sanitize', JSON.stringify(hostilePayload));
    const directLoaded = mgr.load();
    expect(directLoaded.currencies).toEqual({ gold: 0, greenGems: 0, redGems: 0 });
    expect(directLoaded.skillLevels).toEqual({ top_sharp_spatula: sharpSpatulaNode.maxLevel });
  });

  it('skips redundant JSON.parse/migrate during steady-state save() backup rotations while still detecting external corruption', () => {
    const { store, storage } = createMemoryStorage();
    const mgr = new SaveManager('ck_cache', storage);

    const save1 = createDefaultSaveData();
    save1.currencies.gold = 100;
    expect(mgr.save(save1)).toBe(true);

    const parseSpy = vi.spyOn(JSON, 'parse');
    const save2 = createDefaultSaveData();
    save2.currencies.gold = 200;
    expect(mgr.save(save2)).toBe(true);

    const save3 = createDefaultSaveData();
    save3.currencies.gold = 300;
    expect(mgr.save(save3)).toBe(true);

    // Steady-state consecutive saves must hit the verified-primary cache with zero JSON.parse calls
    expect(parseSpy).not.toHaveBeenCalled();
    expect(JSON.parse(store.get('ck_cache:backup')!).currencies.gold).toBe(200);

    // External corruption breaks cache match -> falls back to parse validation and preserves valid backup
    parseSpy.mockClear();
    store.set('ck_cache', '{externally-corrupted');
    const save4 = createDefaultSaveData();
    save4.currencies.gold = 400;
    expect(mgr.save(save4)).toBe(true);
    expect(parseSpy).toHaveBeenCalledTimes(1);
    parseSpy.mockRestore();

    expect(JSON.parse(store.get('ck_cache:backup')!).currencies.gold).toBe(200);
    expect(JSON.parse(store.get('ck_cache')!).currencies.gold).toBe(400);
  });
});
