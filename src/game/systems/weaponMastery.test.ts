import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  areAllWeaponsMaxMastered,
  computeWeaponMasteryBonuses,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  getDailyFeaturedWeaponId,
  getWeaponActiveMasteryBonus,
  getWeaponDef,
  getWeaponMastery,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPON_MASTERY_DAMAGE_PER_STAR,
  WEAPON_MASTERY_MAX_STARS,
  WEAPON_MASTERY_MAX_TOTAL_STARS,
  WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON,
  WEAPON_MASTERY_THRESHOLDS,
  WEAPONS,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { CombatSystem } from '@/game/systems/CombatSystem';
import { computeEffectivePlayerCombatStats } from '@/game/systems/combatFormulas';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import { createMemoryStorage, createTestEngine, mockMathRandomSeeded } from '@/test/testHelpers';
import { shouldPromptDailyFeaturedWeapon } from '@/ui/BiomeSelectModal';

const [T1, T2, T3] = WEAPON_MASTERY_THRESHOLDS;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Weapon Mastery (1-3★ — Thresholds + Per-Weapon Active Mastery + Daily Featured)', () => {
  it('resolves 0/1/2/3 star thresholds and progress ratios cleanly', () => {
    expect(WEAPON_MASTERY_THRESHOLDS).toHaveLength(WEAPON_MASTERY_MAX_STARS);
    expect(T1).toBeGreaterThan(0);
    expect(T2).toBeGreaterThan(T1);
    expect(T3).toBeGreaterThan(T2);
    expect(WEAPON_MASTERY_BOSS_KILL_WEIGHT).toBeGreaterThan(1);

    const zero = getWeaponMastery(0);
    expect(zero.stars).toBe(0);
    expect(zero.frameTone).toBe('none');
    expect(zero.prevThreshold).toBe(0);
    expect(zero.nextThreshold).toBe(T1);
    expect(zero.progressRatio).toBe(0);

    const neg = getWeaponMastery(-15);
    expect(neg.kills).toBe(0);
    expect(neg.stars).toBe(0);

    const nanVal = getWeaponMastery(Number.NaN);
    expect(nanVal.kills).toBe(0);
    expect(nanVal.stars).toBe(0);

    const pre1 = getWeaponMastery(T1 - 1);
    expect(pre1.stars).toBe(0);
    expect(pre1.progressRatio).toBeCloseTo((T1 - 1) / T1, 5);

    const s1 = getWeaponMastery(T1);
    expect(s1.stars).toBe(1);
    expect(s1.frameTone).toBe('bronze');
    expect(s1.prevThreshold).toBe(T1);
    expect(s1.nextThreshold).toBe(T2);
    expect(s1.progressRatio).toBe(0);

    const pre2 = getWeaponMastery(T2 - 1);
    expect(pre2.stars).toBe(1);

    const s2 = getWeaponMastery(T2);
    expect(s2.stars).toBe(2);
    expect(s2.frameTone).toBe('silver');
    expect(s2.prevThreshold).toBe(T2);
    expect(s2.nextThreshold).toBe(T3);
    expect(s2.progressRatio).toBe(0);

    const pre3 = getWeaponMastery(T3 - 1);
    expect(pre3.stars).toBe(2);

    const s3 = getWeaponMastery(T3);
    expect(s3.stars).toBe(3);
    expect(s3.frameTone).toBe('gold');
    expect(s3.prevThreshold).toBe(T3);
    expect(s3.nextThreshold).toBeNull();
    expect(s3.progressRatio).toBe(1);

    const overflow = getWeaponMastery(T3 + 9999);
    expect(overflow.stars).toBe(3);
    expect(overflow.progressRatio).toBe(1);
  });

  it('keeps 0-kill bonuses strictly 0 and stacks global resonance up to max stars', () => {
    const empty = computeWeaponMasteryBonuses({});
    expect(empty.totalStars).toBe(0);
    expect(empty.maxStars).toBe(WEAPONS.length * WEAPON_MASTERY_MAX_STARS);
    expect(empty.maxStars).toBe(WEAPON_MASTERY_MAX_TOTAL_STARS);
    expect(empty.masteredWeaponCount).toBe(0);
    expect(empty.damageBonusPct).toBe(0);
    expect(empty.moveSpeedBonusPct).toBe(0);

    const undef = computeWeaponMasteryBonuses(undefined);
    expect(undef.damageBonusPct).toBe(0);
    expect(undef.moveSpeedBonusPct).toBe(0);

    // Unknown weapon IDs must never inflate global mastery totals
    const partial = computeWeaponMasteryBonuses({
      iron_spatula: T3, // 3★
      butcher_cleaver: T2, // 2★
      twin_whisks: T1, // 1★
      skewer_lance: T1 - 1, // 0★
      nonexistent_weapon: T3 + 9999,
    });
    expect(partial.totalStars).toBe(6);
    expect(partial.masteredWeaponCount).toBe(1);
    expect(partial.damageBonusPct).toBeCloseTo(6 * WEAPON_MASTERY_DAMAGE_PER_STAR, 5);
    expect(partial.moveSpeedBonusPct).toBeCloseTo(1 * WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON, 5);

    const fullCounts: Record<string, number> = {};
    for (const weapon of WEAPONS) {
      fullCounts[weapon.id] = T3;
    }
    const full = computeWeaponMasteryBonuses(fullCounts);
    expect(full.totalStars).toBe(WEAPON_MASTERY_MAX_TOTAL_STARS);
    expect(full.masteredWeaponCount).toBe(WEAPONS.length);
    expect(full.damageBonusPct).toBeCloseTo(
      WEAPON_MASTERY_MAX_TOTAL_STARS * WEAPON_MASTERY_DAMAGE_PER_STAR,
      5,
    );
    expect(full.moveSpeedBonusPct).toBeCloseTo(
      WEAPONS.length * WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON,
      5,
    );
  });

  it('grants distinct equipped-only active mastery basic-attack bonuses per weapon without inflating signatureDamage', () => {
    const baseStats = computeEffectiveStats({ top_sharp_spatula: 10 });

    // 0★ strictly returns 0 across all weapons
    for (const w of WEAPONS) {
      const zero = getWeaponActiveMasteryBonus(w.id, T1 - 1);
      expect(zero.stars).toBe(0);
      expect(zero.damageBonusPct).toBe(0);
      expect(zero.rangeBonusPx).toBe(0);
      expect(zero.arcBonusDeg).toBe(0);
    }

    // Compare distinct 3★ active bonuses across Butcher Cleaver vs Skewer Lance from data definitions
    const cleaverDef = getWeaponDef('butcher_cleaver');
    const cleaver3 = getWeaponActiveMasteryBonus('butcher_cleaver', T3);
    expect(cleaver3.damageBonusPct).toBeCloseTo(
      (cleaverDef.masteryPerStar.damageBonusPct ?? 0) * WEAPON_MASTERY_MAX_STARS,
      4,
    );
    expect(cleaver3.arcBonusDeg).toBe(
      (cleaverDef.masteryPerStar.arcBonusDeg ?? 0) * WEAPON_MASTERY_MAX_STARS,
    );
    expect(cleaver3.rangeBonusPx).toBe(
      (cleaverDef.masteryPerStar.rangeBonusPx ?? 0) * WEAPON_MASTERY_MAX_STARS,
    );

    const lanceDef = getWeaponDef('skewer_lance');
    const lance3 = getWeaponActiveMasteryBonus('skewer_lance', T3);
    const expectedLanceRange =
      (lanceDef.masteryPerStar.rangeBonusPx ?? 0) * WEAPON_MASTERY_MAX_STARS;
    expect(lance3.rangeBonusPx).toBe(expectedLanceRange);
    expect(lance3.damageBonusPct).toBeCloseTo(
      (lanceDef.masteryPerStar.damageBonusPct ?? 0) * WEAPON_MASTERY_MAX_STARS,
      4,
    );

    // CombatSystem applies active mastery range/damage ONLY to basic attacks, leaving signatureBaseDamage untouched
    const combat = new CombatSystem();
    combat.setEquippedWeapon('skewer_lance', { kills: 0, refined: false });
    combat.syncPlayerStats(baseStats, 1, false, 1);
    const lance0Dmg = combat.playerCombat.damage;
    const lance0Range = combat.playerCombat.attackRange;
    const lance0Sig = combat.getPlayerSignatureBaseDamage();

    combat.setEquippedWeapon('skewer_lance', { kills: T3, refined: false });
    combat.syncPlayerStats(baseStats, 1, false, 1);
    expect(combat.playerCombat.attackRange).toBe(lance0Range + expectedLanceRange);
    expect(combat.playerCombat.damage).toBeGreaterThan(lance0Dmg);
    expect(combat.getPlayerSignatureBaseDamage()).toBe(lance0Sig);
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

    const maxDamageBonusPct = WEAPON_MASTERY_MAX_TOTAL_STARS * WEAPON_MASTERY_DAMAGE_PER_STAR;
    const maxMasteryOut = computeEffectivePlayerCombatStats({
      stats: baseStats,
      weapon,
      weaponMasteryDamageBonusPct: maxDamageBonusPct,
    });
    expect(maxMasteryOut.damage).toBe(
      Math.round(baseStats.damage * weapon.damageMult * (1 + maxDamageBonusPct)),
    );
    expect(maxMasteryOut.signatureDamage).toBe(defaultOut.signatureDamage);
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

  it('tracks enemy (+1) & boss (+weight) kills, applies damage + moveSpeed bonuses, reuses cached snapshot, and emits notice on tier-up', () => {
    mockMathRandomSeeded(5150);
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('wm_engine_test', storage);
    const seed = createDefaultSaveData();
    seed.weaponKillCounts = { iron_spatula: T1 - 2 };
    seed.skillLevels = { top_sharp_spatula: 20 };
    saveManager.save(seed);

    const engine = new GameEngine(saveManager);
    const snap0 = engine.getSnapshot();
    expect(snap0.weaponKillCounts.iron_spatula).toBe(T1 - 2);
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

    // Seed to T1 - 1 kills to test exact (T1 - 1) -> T1+ 1★ threshold via enemy kills + boss weighting
    const storage2 = createMemoryStorage();
    const sm2 = new SaveManager('wm_engine_tierup', storage2);
    const seed2 = createDefaultSaveData();
    seed2.weaponKillCounts = { iron_spatula: T1 - 1 };
    seed2.skillLevels = { top_sharp_spatula: 20 };
    sm2.save(seed2);

    const engine2 = new GameEngine(sm2);
    expect(engine2.getSnapshot().effectiveStats.damage).toBe(baseDamage);
    expect(engine2.getSnapshot().effectiveStats.moveSpeedMult).toBe(baseMoveSpeed);

    // Regular enemy kills cross (T1 - 1) -> T1+ (1★) and emit mastery notice + stat refresh
    engine2.goToScene('kitchen');
    engine2.enterBiomeDungeon('fungal_foyer');
    engine2.stepSimulationForTest(2.0);
    engine2.clearScreenEnemies();

    const spatulaDef = getWeaponDef('iron_spatula');
    const snapAfterTierUp = engine2.getSnapshot();
    const killsAfterEnemies = snapAfterTierUp.weaponKillCounts.iron_spatula ?? 0;
    expect(killsAfterEnemies).toBeGreaterThanOrEqual(T1);
    expect(snapAfterTierUp.weaponMasteryBonuses.totalStars).toBe(1);
    expect(snapAfterTierUp.weaponMasteryBonuses.damageBonusPct).toBeCloseTo(
      WEAPON_MASTERY_DAMAGE_PER_STAR,
      5,
    );
    expect(snapAfterTierUp.weaponMasteryBonuses.moveSpeedBonusPct).toBe(0);
    expect(snapAfterTierUp.activeWeaponMasteryBonus.stars).toBe(1);
    expect(snapAfterTierUp.activeWeaponMasteryBonus.rangeBonusPx).toBe(
      spatulaDef.masteryPerStar.rangeBonusPx ?? 0,
    );
    expect(snapAfterTierUp.effectiveStats.damage).toBeGreaterThan(baseDamage);
    expect(snapAfterTierUp.effectiveStats.signatureBaseDamage).toBe(baseDamage);
    expect(snapAfterTierUp.effectiveStats.moveSpeedMult).toBe(baseMoveSpeed);
    expect(snapAfterTierUp.uiNotice?.text).toContain('兵器精通提升');

    // Boss defeats increment weaponKillCounts by WEAPON_MASTERY_BOSS_KILL_WEIGHT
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

    // 3★ mastered weapon applies WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON into effectiveStats.moveSpeedMult
    const storage3 = createMemoryStorage();
    const sm3 = new SaveManager('wm_engine_3star_speed', storage3);
    const seed3 = createDefaultSaveData();
    seed3.weaponKillCounts = { iron_spatula: T3 };
    seed3.skillLevels = { top_sharp_spatula: 20 };
    sm3.save(seed3);

    const engine3 = new GameEngine(sm3);
    const snap3 = engine3.getSnapshot();
    expect(snap3.weaponMasteryBonuses.totalStars).toBe(WEAPON_MASTERY_MAX_STARS);
    expect(snap3.weaponMasteryBonuses.masteredWeaponCount).toBe(1);
    expect(snap3.weaponMasteryBonuses.damageBonusPct).toBeCloseTo(
      WEAPON_MASTERY_MAX_STARS * WEAPON_MASTERY_DAMAGE_PER_STAR,
      5,
    );
    expect(snap3.weaponMasteryBonuses.moveSpeedBonusPct).toBeCloseTo(
      WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON,
      5,
    );
    expect(snap3.effectiveStats.moveSpeedMult).toBeCloseTo(
      baseMoveSpeed * (1 + WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON),
      4,
    );
    engine3.destroy();
  });

  it('rotates Daily Featured Weapon when >=2 weapons unlocked, grants mastery boost & first-run spice bag', () => {
    mockMathRandomSeeded(8080);
    expect(getDailyFeaturedWeaponId(1, ['iron_spatula'])).toBeNull();
    const unlocked = ['iron_spatula', 'butcher_cleaver', 'twin_whisks'] as const;
    expect(getDailyFeaturedWeaponId(1, unlocked)).toBe('iron_spatula');
    expect(getDailyFeaturedWeaponId(2, unlocked)).toBe('butcher_cleaver');
    expect(getDailyFeaturedWeaponId(3, unlocked)).toBe('twin_whisks');
    expect(getDailyFeaturedWeaponId(4, unlocked)).toBe('iron_spatula');

    const sm = new SaveManager('wm_featured_test', createMemoryStorage());
    const seed = createDefaultSaveData();
    seed.businessDay = 2;
    seed.unlockedWeapons = ['iron_spatula', 'butcher_cleaver'];
    seed.equippedWeaponId = 'butcher_cleaver';
    sm.save(seed);

    const engine = new GameEngine(sm);
    expect(engine.getSnapshot().dailyFeaturedWeaponId).toBe('butcher_cleaver');
    const spiceBefore = engine.getSnapshot().cooking.seasoningBags;
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    const spawnedCount = 10;
    for (let i = 0; i < spawnedCount; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 640, y: 420 });
    }
    engine.clearScreenEnemies();
    const killsAfter = engine.getSnapshot().weaponKillCounts.butcher_cleaver ?? 0;
    expect(killsAfter).toBeGreaterThanOrEqual(
      Math.floor(spawnedCount * DAILY_FEATURED_WEAPON_MASTERY_MULT),
    );

    engine.forceTimeoutSettlement();
    expect(engine.getSnapshot().cooking.seasoningBags).toBeGreaterThanOrEqual(spiceBefore + 1);
    engine.destroy();
  });

  it('preserves 0-kill baseline effectiveStats identically on a fresh test engine', () => {
    const engine = createTestEngine();
    const snap = engine.getSnapshot();
    const pureStats = computeEffectiveStats({});
    expect(snap.weaponKillCounts).toEqual({});
    expect(snap.weaponMasteryBonuses.totalStars).toBe(0);
    expect(snap.weaponMasteryBonuses.damageBonusPct).toBe(0);
    expect(snap.weaponMasteryBonuses.moveSpeedBonusPct).toBe(0);
    expect(snap.effectiveStats.damage).toBe(pureStats.damage);
    expect(snap.effectiveStats.attackRange).toBe(pureStats.attackRange);
    expect(snap.effectiveStats.moveSpeedMult).toBe(pureStats.moveSpeedMult);
    engine.destroy();
  });

  it('evaluates areAllWeaponsMaxMastered and unlocks weapon_mastery_legend both live and retroactively', () => {
    expect(areAllWeaponsMaxMastered({})).toBe(false);

    const almostCounts: Record<string, number> = {};
    for (const weapon of WEAPONS) {
      almostCounts[weapon.id] = T3;
    }
    almostCounts.iron_spatula = T3 - 1;
    almostCounts.unknown_weapon = T3 + 9999;
    expect(areAllWeaponsMaxMastered(almostCounts)).toBe(false);

    const allMaxCounts: Record<string, number> = { ...almostCounts, iron_spatula: T3 };
    expect(areAllWeaponsMaxMastered(allMaxCounts)).toBe(true);

    // Live unlock when crossing (T3 - 1) -> T3 on the final unmastered weapon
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
    expect(liveSnap.weaponKillCounts.iron_spatula).toBeGreaterThanOrEqual(T3);
    expect(liveSnap.unlockedAchievements).toContain('weapon_mastery_legend');
    liveEngine.destroy();

    // Retroactive unlock on save load when all 6 weapons are already at 3★ (T3+ kills)
    const retroSm = new SaveManager('wm_ach_retro', createMemoryStorage());
    const retroSeed = createDefaultSaveData();
    retroSeed.weaponKillCounts = { ...allMaxCounts };
    retroSeed.unlockedAchievements = [];
    retroSm.save(retroSeed);

    const retroEngine = new GameEngine(retroSm);
    expect(retroEngine.getSnapshot().unlockedAchievements).toContain('weapon_mastery_legend');
    retroEngine.destroy();
  });

  it('prompts to switch to Daily Featured Weapon at most once per businessDay and resets on the next businessDay', () => {
    const storage = createMemoryStorage();
    const sm = new SaveManager('wm_featured_prompt_test', storage);
    const seed = createDefaultSaveData();
    seed.businessDay = 2;
    seed.unlockedWeapons = ['iron_spatula', 'butcher_cleaver'];
    seed.equippedWeaponId = 'iron_spatula';
    sm.save(seed);

    const engine = new GameEngine(sm);
    const snapDay2 = engine.getSnapshot();
    expect(snapDay2.dailyFeaturedWeaponId).toBe('butcher_cleaver');
    expect(snapDay2.dailyFeaturedWeaponPrompted).toBe(false);
    expect(shouldPromptDailyFeaturedWeapon(snapDay2)).toBe(true);

    // Marking prompted suppresses further prompts on the same businessDay
    engine.markDailyFeaturedWeaponPrompted();
    const snapAfterMark = engine.getSnapshot();
    expect(snapAfterMark.dailyFeaturedWeaponPrompted).toBe(true);
    expect(shouldPromptDailyFeaturedWeapon(snapAfterMark)).toBe(false);

    // Persists across reload on the same businessDay
    engine.destroy();
    const reloaded = new GameEngine(new SaveManager('wm_featured_prompt_test', storage));
    expect(reloaded.getSnapshot().dailyFeaturedWeaponPrompted).toBe(true);
    expect(shouldPromptDailyFeaturedWeapon(reloaded.getSnapshot())).toBe(false);

    // Entering a dungeon advances businessDay (2 -> 3), rotating featured weapon to iron_spatula
    reloaded.goToScene('kitchen');
    reloaded.equipWeapon('butcher_cleaver');
    reloaded.enterBiomeDungeon('fungal_foyer');
    reloaded.forceTimeoutSettlement();
    reloaded.goToScene('kitchen');

    const snapDay3 = reloaded.getSnapshot();
    expect(snapDay3.businessDay).toBe(3);
    expect(snapDay3.dailyFeaturedWeaponId).toBe('iron_spatula');
    expect(snapDay3.dailyFeaturedWeaponPrompted).toBe(false);
    expect(shouldPromptDailyFeaturedWeapon(snapDay3)).toBe(true);

    // Equipping today's featured weapon immediately suppresses the prompt
    reloaded.equipWeapon('iron_spatula');
    expect(shouldPromptDailyFeaturedWeapon(reloaded.getSnapshot())).toBe(false);

    // Permanently disabling the prompt suppresses it even on future businessDays and across reloads
    reloaded.equipWeapon('butcher_cleaver');
    expect(shouldPromptDailyFeaturedWeapon(reloaded.getSnapshot())).toBe(true);
    reloaded.disableDailyFeaturedWeaponPrompt();
    expect(reloaded.getSnapshot().dailyFeaturedWeaponPromptDisabled).toBe(true);
    expect(shouldPromptDailyFeaturedWeapon(reloaded.getSnapshot())).toBe(false);

    reloaded.enterBiomeDungeon('fungal_foyer');
    reloaded.forceTimeoutSettlement();
    reloaded.goToScene('kitchen');
    reloaded.destroy();

    const afterDisableReload = new GameEngine(new SaveManager('wm_featured_prompt_test', storage));
    const snapDay4 = afterDisableReload.getSnapshot();
    expect(snapDay4.businessDay).toBe(4);
    expect(snapDay4.dailyFeaturedWeaponPromptDisabled).toBe(true);
    expect(shouldPromptDailyFeaturedWeapon(snapDay4)).toBe(false);
    afterDisableReload.destroy();
  });

  it('activates featuredWeaponBonusActive and shows a dungeon-entry notice when entering with today’s featured weapon', () => {
    const sm = new SaveManager('wm_featured_entry_notice', createMemoryStorage());
    const seed = createDefaultSaveData();
    seed.businessDay = 2;
    seed.unlockedWeapons = ['iron_spatula', 'butcher_cleaver'];
    seed.equippedWeaponId = 'butcher_cleaver';
    sm.save(seed);

    const engine = new GameEngine(sm);
    const featuredDef = getWeaponDef('butcher_cleaver');
    const masteryPct = Math.round((DAILY_FEATURED_WEAPON_MASTERY_MULT - 1) * 100);
    expect(engine.getSnapshot().dailyFeaturedWeaponId).toBe('butcher_cleaver');

    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    const activeSnap = engine.getSnapshot();
    expect(activeSnap.run.featuredWeaponBonusActive).toBe(true);
    expect(activeSnap.uiNotice?.text).toContain('今日趁手');
    expect(activeSnap.uiNotice?.text).toContain(featuredDef.nameZh);
    expect(activeSnap.uiNotice?.text).toContain(`+${masteryPct}%`);

    // Next day (businessDay = 3): iron_spatula is featured, butcher_cleaver is still equipped -> no bonus
    engine.forceTimeoutSettlement();
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().dailyFeaturedWeaponId).toBe('iron_spatula');
    engine.enterBiomeDungeon('fungal_foyer');
    const inactiveSnap = engine.getSnapshot();
    expect(inactiveSnap.run.featuredWeaponBonusActive).toBe(false);
    expect(inactiveSnap.uiNotice?.text ?? '').not.toContain('今日趁手');
    engine.destroy();
  });
});
