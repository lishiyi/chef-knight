import { describe, expect, it } from 'vitest';
import {
  computeWeaponMasteryBonuses,
  getWeaponDef,
  getWeaponMastery,
  WEAPON_MASTERY_MAX_TOTAL_STARS,
  WEAPON_MASTERY_THRESHOLDS,
  WEAPONS,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { computeEffectivePlayerCombatStats } from '@/game/systems/combatFormulas';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import { createMemoryStorage, createTestEngine } from '@/test/testHelpers';

describe('Weapon Mastery (1-3★)', () => {
  it('resolves 0/1/2/3 star thresholds (40 / 150 / 360) and progress ratios cleanly', () => {
    expect(WEAPON_MASTERY_THRESHOLDS).toEqual([40, 150, 360]);

    const zero = getWeaponMastery(0);
    expect(zero.stars).toBe(0);
    expect(zero.frameTone).toBe('none');
    expect(zero.prevThreshold).toBe(0);
    expect(zero.nextThreshold).toBe(40);
    expect(zero.progressRatio).toBe(0);

    const neg = getWeaponMastery(-15);
    expect(neg.kills).toBe(0);
    expect(neg.stars).toBe(0);

    const nanVal = getWeaponMastery(Number.NaN);
    expect(nanVal.kills).toBe(0);
    expect(nanVal.stars).toBe(0);

    const pre1 = getWeaponMastery(39);
    expect(pre1.stars).toBe(0);
    expect(pre1.progressRatio).toBeCloseTo(39 / 40, 5);

    const s1 = getWeaponMastery(40);
    expect(s1.stars).toBe(1);
    expect(s1.frameTone).toBe('bronze');
    expect(s1.prevThreshold).toBe(40);
    expect(s1.nextThreshold).toBe(150);
    expect(s1.progressRatio).toBe(0);

    const pre2 = getWeaponMastery(149);
    expect(pre2.stars).toBe(1);

    const s2 = getWeaponMastery(150);
    expect(s2.stars).toBe(2);
    expect(s2.frameTone).toBe('silver');
    expect(s2.prevThreshold).toBe(150);
    expect(s2.nextThreshold).toBe(360);
    expect(s2.progressRatio).toBe(0);

    const s3 = getWeaponMastery(360);
    expect(s3.stars).toBe(3);
    expect(s3.frameTone).toBe('gold');
    expect(s3.prevThreshold).toBe(360);
    expect(s3.nextThreshold).toBeNull();
    expect(s3.progressRatio).toBe(1);

    const overflow = getWeaponMastery(9999);
    expect(overflow.stars).toBe(3);
    expect(overflow.progressRatio).toBe(1);
  });

  it('keeps 0-kill bonuses strictly 0 and stacks global resonance up to 18★ (+18% dmg, +9% range)', () => {
    const empty = computeWeaponMasteryBonuses({});
    expect(empty.totalStars).toBe(0);
    expect(empty.maxStars).toBe(18);
    expect(empty.maxStars).toBe(WEAPON_MASTERY_MAX_TOTAL_STARS);
    expect(empty.masteredWeaponCount).toBe(0);
    expect(empty.damageBonusPct).toBe(0);
    expect(empty.rangeBonusPct).toBe(0);

    const undef = computeWeaponMasteryBonuses(undefined);
    expect(undef.damageBonusPct).toBe(0);
    expect(undef.rangeBonusPct).toBe(0);

    // Unknown weapon IDs must never inflate global mastery totals
    const partial = computeWeaponMasteryBonuses({
      iron_spatula: 360, // 3★ (+3% dmg, +1.5% range)
      butcher_cleaver: 150, // 2★ (+2% dmg)
      twin_whisks: 40, // 1★ (+1% dmg)
      skewer_lance: 39, // 0★
      nonexistent_weapon: 9999,
    });
    expect(partial.totalStars).toBe(6);
    expect(partial.masteredWeaponCount).toBe(1);
    expect(partial.damageBonusPct).toBeCloseTo(0.06, 5);
    expect(partial.rangeBonusPct).toBeCloseTo(0.015, 5);

    const fullCounts: Record<string, number> = {};
    for (const weapon of WEAPONS) {
      fullCounts[weapon.id] = 360;
    }
    const full = computeWeaponMasteryBonuses(fullCounts);
    expect(full.totalStars).toBe(18);
    expect(full.masteredWeaponCount).toBe(6);
    expect(full.damageBonusPct).toBeCloseTo(0.18, 5);
    expect(full.rangeBonusPct).toBeCloseTo(0.09, 5);
  });

  it('keeps combatFormulas strictly unchanged at 0 bonus and applies mastery damage & range when > 0', () => {
    const baseStats = computeEffectiveStats({ top_sharp_spatula: 10 });
    const weapon = getWeaponDef('iron_spatula');

    const defaultOut = computeEffectivePlayerCombatStats({ stats: baseStats, weapon });
    const explicitZeroOut = computeEffectivePlayerCombatStats({
      stats: baseStats,
      weapon,
      weaponMasteryDamageBonusPct: 0,
      weaponMasteryRangeBonusPct: 0,
    });
    expect(explicitZeroOut.damage).toBe(defaultOut.damage);
    expect(explicitZeroOut.attackRange).toBe(defaultOut.attackRange);
    expect(explicitZeroOut.hitGeometry.range).toBe(defaultOut.hitGeometry.range);

    const maxMasteryOut = computeEffectivePlayerCombatStats({
      stats: baseStats,
      weapon,
      weaponMasteryDamageBonusPct: 0.18,
      weaponMasteryRangeBonusPct: 0.09,
    });
    expect(maxMasteryOut.damage).toBe(Math.round(baseStats.damage * weapon.damageMult * 1.18));
    expect(maxMasteryOut.attackRange).toBe(Math.round(defaultOut.attackRange * 1.09));
    expect(maxMasteryOut.hitGeometry.range).toBe(maxMasteryOut.attackRange);
  });

  it('defaults weaponKillCounts to {}, migrates legacy saves safely, and sanitizes invalid counts', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('wm_test_key', storage);

    const fresh = createDefaultSaveData();
    expect(fresh.weaponKillCounts).toEqual({});

    // Legacy save lacking weaponKillCounts entirely
    const legacy = { ...fresh } as Record<string, unknown>;
    delete legacy.weaponKillCounts;
    storage.setItem('wm_test_key', JSON.stringify(legacy));
    const loadedLegacy = saveManager.load();
    expect(loadedLegacy.weaponKillCounts).toEqual({});

    // Dirty values are sanitized to positive integers
    storage.setItem(
      'wm_test_key',
      JSON.stringify({
        ...fresh,
        weaponKillCounts: {
          iron_spatula: 42.9,
          butcher_cleaver: -5,
          twin_whisks: 0,
          skewer_lance: 'bad',
        },
      }),
    );
    const loadedSanitized = saveManager.load();
    expect(loadedSanitized.weaponKillCounts).toEqual({ iron_spatula: 42 });
  });

  it('tracks enemy & boss kills on equippedWeaponId, reuses cached snapshot bonuses, and emits notice + stat refresh on tier-up', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('wm_engine_test', storage);
    const seed = createDefaultSaveData();
    seed.weaponKillCounts = { iron_spatula: 38 };
    seed.skillLevels = { top_sharp_spatula: 10 };
    saveManager.save(seed);

    const engine = new GameEngine(saveManager);
    const snap0 = engine.getSnapshot();
    expect(snap0.weaponKillCounts.iron_spatula).toBe(38);
    expect(snap0.weaponMasteryBonuses.totalStars).toBe(0);
    expect(snap0.weaponMasteryBonuses.damageBonusPct).toBe(0);
    const baseDamage = snap0.effectiveStats.damage;

    // Enter dungeon and score 1 kill (38 -> 39, no star-up yet)
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    engine.clearScreenEnemies();
    const snapAfterClear = engine.getSnapshot();
    const killsAfterClear = snapAfterClear.weaponKillCounts.iron_spatula ?? 0;
    expect(killsAfterClear).toBeGreaterThanOrEqual(38);

    // Verify low-frequency reference reuse when no mastery star-up occurs
    const refA = engine.getSnapshot().weaponMasteryBonuses;
    const refB = engine.getSnapshot().weaponMasteryBonuses;
    expect(refB).toBe(refA);

    // Seed to 39 kills on a clean engine to test exact 39 -> 40 1★ threshold via boss kill
    engine.destroy();

    const storage2 = createMemoryStorage();
    const sm2 = new SaveManager('wm_engine_tierup', storage2);
    const seed2 = createDefaultSaveData();
    seed2.weaponKillCounts = { iron_spatula: 39 };
    seed2.skillLevels = { top_sharp_spatula: 10 };
    sm2.save(seed2);

    const engine2 = new GameEngine(sm2);
    const beforeDamage = engine2.getSnapshot().effectiveStats.damage;
    expect(beforeDamage).toBe(baseDamage);

    // Regular enemy kills cross 39 -> 40+ (1★) and emit mastery notice + stat refresh
    engine2.goToScene('kitchen');
    engine2.enterBiomeDungeon('fungal_foyer');
    engine2.stepSimulationForTest(2.0);
    engine2.clearScreenEnemies();

    const snapAfterTierUp = engine2.getSnapshot();
    const killsAfterEnemies = snapAfterTierUp.weaponKillCounts.iron_spatula ?? 0;
    expect(killsAfterEnemies).toBeGreaterThanOrEqual(40);
    expect(snapAfterTierUp.weaponMasteryBonuses.totalStars).toBe(1);
    expect(snapAfterTierUp.weaponMasteryBonuses.damageBonusPct).toBeCloseTo(0.01, 5);
    expect(snapAfterTierUp.effectiveStats.damage).toBeGreaterThan(beforeDamage);
    expect(snapAfterTierUp.uiNotice?.text).toContain('兵器精通提升');

    // Boss defeats also increment weaponKillCounts for the equipped weapon
    engine2.skipToNextLayer();
    engine2.skipToNextLayer();
    engine2.skipToNextLayer();
    engine2.spawnDebugBoss();
    const killsBeforeBoss = engine2.getSnapshot().weaponKillCounts.iron_spatula ?? 0;
    engine2.clearScreenEnemies();
    expect(engine2.getSnapshot().weaponKillCounts.iron_spatula).toBeGreaterThan(killsBeforeBoss);
    engine2.destroy();
  });

  it('preserves 0-kill baseline effectiveStats identically on a fresh test engine', () => {
    const engine = createTestEngine();
    const snap = engine.getSnapshot();
    const pureStats = computeEffectiveStats({});
    expect(snap.weaponKillCounts).toEqual({});
    expect(snap.weaponMasteryBonuses.totalStars).toBe(0);
    expect(snap.weaponMasteryBonuses.damageBonusPct).toBe(0);
    expect(snap.weaponMasteryBonuses.rangeBonusPct).toBe(0);
    expect(snap.effectiveStats.damage).toBe(pureStats.damage);
    expect(snap.effectiveStats.attackRange).toBe(pureStats.attackRange);
    engine.destroy();
  });
});
