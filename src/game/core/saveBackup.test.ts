import { describe, expect, it } from 'vitest';
import { DEFAULT_BGM_VOLUME, DEFAULT_SFX_VOLUME } from '@/config/constants';
import { createDefaultSaveData, SaveManager, type StorageBackend } from '@/game/core/SaveManager';

function createMemoryStorage(): {
  readonly store: Map<string, string>;
  readonly storage: StorageBackend;
} {
  const store = new Map<string, string>();
  const storage: StorageBackend = {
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

    // Case 2: Primary schema validation failure -> recovers from backup
    store.set('ck_recover', JSON.stringify({ version: 999, currencies: null }));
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
});
