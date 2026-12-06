import { describe, expect, it } from 'vitest';
import {
  areAllWeaponsMaxMastered,
  computeWeaponMasteryBonuses,
  getWeaponDef,
  getWeaponMastery,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPON_MASTERY_MAX_TOTAL_STARS,
  WEAPON_MASTERY_THRESHOLDS,
  WEAPONS,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { computeEffectivePlayerCombatStats } from '@/game/systems/combatFormulas';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import { createMemoryStorage, createTestEngine } from '@/test/testHelpers';

describe('Weapon Mastery (1-3★ — Scheme C)', () => {
  it('resolves 0/1/2/3 star thresholds (60 / 200 / 500) and progress ratios cleanly', () => {
    expect(WEAPON_MASTERY_THRESHOLDS).toEqual([60, 200, 500]);
    expect(WEAPON_MASTERY_BOSS_KILL_WEIGHT).toBe(10);

    const zero = getWeaponMastery(0);
    expect(zero.stars).toBe(0);
    expect(zero.frameTone).toBe('none');
    expect(zero.prevThreshold).toBe(0);
    expect(zero.nextThreshold).toBe(60);
    expect(zero.progressRatio).toBe(0);

    const neg = getWeaponMastery(-15);
    expect(neg.kills).toBe(0);
    expect(neg.stars).toBe(0);

    const nanVal = getWeaponMastery(Number.NaN);
    expect(nanVal.kills).toBe(0);
    expect(nanVal.stars).toBe(0);

    const pre1 = getWeaponMastery(59);
    expect(pre1.stars).toBe(0);
    expect(pre1.progressRatio).toBeCloseTo(59 / 60, 5);

    const s1 = getWeaponMastery(60);
    expect(s1.stars).toBe(1);
    expect(s1.frameTone).toBe('bronze');
    expect(s1.prevThreshold).toBe(60);
    expect(s1.nextThreshold).toBe(200);
    expect(s1.progressRatio).toBe(0);

    const pre2 = getWeaponMastery(199);
    expect(pre2.stars).toBe(1);

    const s2 = getWeaponMastery(200);
    expect(s2.stars).toBe(2);
    expect(s2.frameTone).toBe('silver');
    expect(s2.prevThreshold).toBe(200);
    expect(s2.nextThreshold).toBe(500);
    expect(s2.progressRatio).toBe(0);

    const pre3 = getWeaponMastery(499);
    expect(pre3.stars).toBe(2);

    const s3 = getWeaponMastery(500);
    expect(s3.stars).toBe(3);
    expect(s3.frameTone).toBe('gold');
    expect(s3.prevThreshold).toBe(500);
    expect(s3.nextThreshold).toBeNull();
    expect(s3.progressRatio).toBe(1);

    const overflow = getWeaponMastery(9999);
    expect(overflow.stars).toBe(3);
    expect(overflow.progressRatio).toBe(1);
  });

  it('keeps 0-kill bonuses strictly 0 and stacks global resonance up to 18★ (+13.5% dmg, +9% move speed)', () => {
    const empty = computeWeaponMasteryBonuses({});
    expect(empty.totalStars).toBe(0);
    expect(empty.maxStars).toBe(18);
    expect(empty.maxStars).toBe(WEAPON_MASTERY_MAX_TOTAL_STARS);
    expect(empty.masteredWeaponCount).toBe(0);
    expect(empty.damageBonusPct).toBe(0);
    expect(empty.moveSpeedBonusPct).toBe(0);
    expect(empty.rangeBonusPct).toBe(0);

    const undef = computeWeaponMasteryBonuses(undefined);
    expect(undef.damageBonusPct).toBe(0);
    expect(undef.moveSpeedBonusPct).toBe(0);
    expect(undef.rangeBonusPct).toBe(0);

    // Unknown weapon IDs must never inflate global mastery totals
    const partial = computeWeaponMasteryBonuses({
      iron_spatula: 500, // 3★ (+2.25% dmg, +1.5% move speed)
      butcher_cleaver: 200, // 2★ (+1.5% dmg)
      twin_whisks: 60, // 1★ (+0.75% dmg)
      skewer_lance: 59, // 0★
      nonexistent_weapon: 9999,
    });
    expect(partial.totalStars).toBe(6);
    expect(partial.masteredWeaponCount).toBe(1);
    expect(partial.damageBonusPct).toBeCloseTo(0.045, 5);
    expect(partial.moveSpeedBonusPct).toBeCloseTo(0.015, 5);
    expect(partial.rangeBonusPct).toBe(0);

    const fullCounts: Record<string, number> = {};
    for (const weapon of WEAPONS) {
      fullCounts[weapon.id] = 500;
    }
    const full = computeWeaponMasteryBonuses(fullCounts);
    expect(full.totalStars).toBe(18);
    expect(full.masteredWeaponCount).toBe(6);
    expect(full.damageBonusPct).toBeCloseTo(0.135, 5);
    expect(full.moveSpeedBonusPct).toBeCloseTo(0.09, 5);
    expect(full.rangeBonusPct).toBe(0);
  });

  it('keeps combatFormulas strictly unchanged at 0 bonus and applies mastery damage bonus when > 0', () => {
    const baseStats = computeEffectiveStats({ top_sharp_spatula: 10 });
    const weapon = getWeaponDef('iron_spatula');

    const defaultOut = computeEffectivePlayerCombatStats({ stats: baseStats, weapon });
    const explicitZeroOut = computeEffectivePlayerCombatStats({
      stats: baseStats,
      weapon,
      weaponMasteryDamageBonusPct: 0,
    });
    expect(explicitZeroOut.damage).toBe(defaultOut.damage);
    expect(explicitZeroOut.attackRange).toBe(defaultOut.attackRange);
    expect(explicitZeroOut.hitGeometry.range).toBe(defaultOut.hitGeometry.range);

    const maxMasteryOut = computeEffectivePlayerCombatStats({
      stats: baseStats,
      weapon,
      weaponMasteryDamageBonusPct: 0.135,
    });
    expect(maxMasteryOut.damage).toBe(Math.round(baseStats.damage * weapon.damageMult * 1.135));
    expect(maxMasteryOut.attackRange).toBe(defaultOut.attackRange);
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

  it('tracks enemy (+1) & boss (+10) kills, applies damage + moveSpeed bonuses, reuses cached snapshot, and emits notice on tier-up', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('wm_engine_test', storage);
    const seed = createDefaultSaveData();
    seed.weaponKillCounts = { iron_spatula: 58 };
    seed.skillLevels = { top_sharp_spatula: 20 };
    saveManager.save(seed);

    const engine = new GameEngine(saveManager);
    const snap0 = engine.getSnapshot();
    expect(snap0.weaponKillCounts.iron_spatula).toBe(58);
    expect(snap0.weaponMasteryBonuses.totalStars).toBe(0);
    expect(snap0.weaponMasteryBonuses.damageBonusPct).toBe(0);
    expect(snap0.weaponMasteryBonuses.moveSpeedBonusPct).toBe(0);
    const baseDamage = snap0.effectiveStats.damage;
    const baseMoveSpeed = snap0.effectiveStats.moveSpeedMult;

    // Verify low-frequency reference reuse when no mastery star-up occurs
    const refA = engine.getSnapshot().weaponMasteryBonuses;
    const refB = engine.getSnapshot().weaponMasteryBonuses;
    expect(refB).toBe(refA);
    engine.destroy();

    // Seed to 59 kills to test exact 59 -> 60+ 1★ threshold via enemy kills + boss x10 weighting
    const storage2 = createMemoryStorage();
    const sm2 = new SaveManager('wm_engine_tierup', storage2);
    const seed2 = createDefaultSaveData();
    seed2.weaponKillCounts = { iron_spatula: 59 };
    seed2.skillLevels = { top_sharp_spatula: 20 };
    sm2.save(seed2);

    const engine2 = new GameEngine(sm2);
    expect(engine2.getSnapshot().effectiveStats.damage).toBe(baseDamage);
    expect(engine2.getSnapshot().effectiveStats.moveSpeedMult).toBe(baseMoveSpeed);

    // Regular enemy kills cross 59 -> 60+ (1★) and emit mastery notice + stat refresh
    engine2.goToScene('kitchen');
    engine2.enterBiomeDungeon('fungal_foyer');
    engine2.stepSimulationForTest(2.0);
    engine2.clearScreenEnemies();

    const snapAfterTierUp = engine2.getSnapshot();
    const killsAfterEnemies = snapAfterTierUp.weaponKillCounts.iron_spatula ?? 0;
    expect(killsAfterEnemies).toBeGreaterThanOrEqual(60);
    expect(snapAfterTierUp.weaponMasteryBonuses.totalStars).toBe(1);
    expect(snapAfterTierUp.weaponMasteryBonuses.damageBonusPct).toBeCloseTo(0.0075, 5);
    expect(snapAfterTierUp.weaponMasteryBonuses.moveSpeedBonusPct).toBe(0);
    expect(snapAfterTierUp.effectiveStats.damage).toBeGreaterThan(baseDamage);
    expect(snapAfterTierUp.effectiveStats.moveSpeedMult).toBe(baseMoveSpeed);
    expect(snapAfterTierUp.uiNotice?.text).toContain('兵器精通提升');

    // Boss defeats increment weaponKillCounts by +10 (WEAPON_MASTERY_BOSS_KILL_WEIGHT)
    engine2.skipToNextLayer();
    engine2.skipToNextLayer();
    engine2.skipToNextLayer();
    engine2.clearScreenEnemies();
    engine2.spawnDebugBoss();
    const killsBeforeBoss = engine2.getSnapshot().weaponKillCounts.iron_spatula ?? 0;
    engine2.clearScreenEnemies();
    const killsAfterBoss = engine2.getSnapshot().weaponKillCounts.iron_spatula ?? 0;
    expect(killsAfterBoss - killsBeforeBoss).toBeGreaterThanOrEqual(
      WEAPON_MASTERY_BOSS_KILL_WEIGHT,
    );
    engine2.destroy();

    // 3★ mastered weapon applies +1.5% movement speed bonus into effectiveStats.moveSpeedMult
    const storage3 = createMemoryStorage();
    const sm3 = new SaveManager('wm_engine_3star_speed', storage3);
    const seed3 = createDefaultSaveData();
    seed3.weaponKillCounts = { iron_spatula: 500 };
    seed3.skillLevels = { top_sharp_spatula: 20 };
    sm3.save(seed3);

    const engine3 = new GameEngine(sm3);
    const snap3 = engine3.getSnapshot();
    expect(snap3.weaponMasteryBonuses.totalStars).toBe(3);
    expect(snap3.weaponMasteryBonuses.masteredWeaponCount).toBe(1);
    expect(snap3.weaponMasteryBonuses.damageBonusPct).toBeCloseTo(0.0225, 5);
    expect(snap3.weaponMasteryBonuses.moveSpeedBonusPct).toBeCloseTo(0.015, 5);
    expect(snap3.effectiveStats.moveSpeedMult).toBeCloseTo(baseMoveSpeed * 1.015, 4);
    engine3.destroy();
  });

  it('preserves 0-kill baseline effectiveStats identically on a fresh test engine', () => {
    const engine = createTestEngine();
    const snap = engine.getSnapshot();
    const pureStats = computeEffectiveStats({});
    expect(snap.weaponKillCounts).toEqual({});
    expect(snap.weaponMasteryBonuses.totalStars).toBe(0);
    expect(snap.weaponMasteryBonuses.damageBonusPct).toBe(0);
    expect(snap.weaponMasteryBonuses.moveSpeedBonusPct).toBe(0);
    expect(snap.weaponMasteryBonuses.rangeBonusPct).toBe(0);
    expect(snap.effectiveStats.damage).toBe(pureStats.damage);
    expect(snap.effectiveStats.attackRange).toBe(pureStats.attackRange);
    expect(snap.effectiveStats.moveSpeedMult).toBe(pureStats.moveSpeedMult);
    engine.destroy();
  });

  it('evaluates areAllWeaponsMaxMastered and unlocks weapon_mastery_legend both live and retroactively', () => {
    expect(areAllWeaponsMaxMastered({})).toBe(false);

    const almostCounts: Record<string, number> = {};
    for (const weapon of WEAPONS) {
      almostCounts[weapon.id] = 500;
    }
    almostCounts.iron_spatula = 499;
    almostCounts.unknown_weapon = 9999;
    expect(areAllWeaponsMaxMastered(almostCounts)).toBe(false);

    const allMaxCounts: Record<string, number> = { ...almostCounts, iron_spatula: 500 };
    expect(areAllWeaponsMaxMastered(allMaxCounts)).toBe(true);

    // Live unlock when crossing 499 -> 500 on the final unmastered weapon
    const liveSm = new SaveManager('wm_ach_live', createMemoryStorage());
    const liveSeed = createDefaultSaveData();
    liveSeed.equippedWeaponId = 'iron_spatula';
    liveSeed.weaponKillCounts = { ...almostCounts };
    liveSm.save(liveSeed);

    const liveEngine = new GameEngine(liveSm);
    expect(liveEngine.getSnapshot().unlockedAchievements).not.toContain('weapon_mastery_legend');
    liveEngine.goToScene('kitchen');
    liveEngine.enterBiomeDungeon('fungal_foyer');
    liveEngine.stepSimulationForTest(2.0);
    liveEngine.clearScreenEnemies();

    const liveSnap = liveEngine.getSnapshot();
    expect(liveSnap.weaponKillCounts.iron_spatula).toBeGreaterThanOrEqual(500);
    expect(liveSnap.unlockedAchievements).toContain('weapon_mastery_legend');
    liveEngine.destroy();

    // Retroactive unlock on save load when all 6 weapons are already at 3★ (500+ kills)
    const retroSm = new SaveManager('wm_ach_retro', createMemoryStorage());
    const retroSeed = createDefaultSaveData();
    retroSeed.weaponKillCounts = { ...allMaxCounts };
    retroSeed.unlockedAchievements = [];
    retroSm.save(retroSeed);

    const retroEngine = new GameEngine(retroSm);
    expect(retroEngine.getSnapshot().unlockedAchievements).toContain('weapon_mastery_legend');
    retroEngine.destroy();
  });
});
