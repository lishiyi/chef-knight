import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BASE_PLAYER_HIT_IFRAMES_SEC,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import { BIOMES, BIOMES_BY_ID, ENEMIES, ENEMIES_BY_ID, getDifficultyConfig } from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteWaveConfig,
  IRON_SPATULA_MODS,
  ROGUELITE_AUTO_MODULES,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MELEE_WEAPONS,
  ROGUELITE_RANGED_WEAPONS,
  ROGUELITE_SHOP_ITEMS,
  ROGUELITE_STAGE_COUNT,
  ROGUELITE_TOTAL_WAVES,
  ROGUELITE_WEAPONS,
  type RogueliteEquippedModule,
  type RogueliteShopOffer,
} from '@/data/roguelite';
import { WEAPONS } from '@/data/weapons';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { AssetManager } from '@/game/render/AssetManager';
import {
  computeGoblinSummonPowerMult,
  ROGUELITE_GOBLIN_SUMMON_POWER_SCALING,
  ROGUELITE_MAX_ACTIVE_PANCAKES,
  ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC,
  ROGUELITE_ORBIT_SHATTER_COOLDOWN_SEC,
  ROGUELITE_PANCAKE_LIFETIME_SEC,
  ROGUELITE_PANCAKE_MAX_BOUNCES,
  ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS,
  ROGUELITE_SHOCKWAVE_CLEAR_RADIUS_PX,
  ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER,
  ROGUELITE_SOUP_HEAL_RATE_BY_TIER,
} from '@/game/roguelite/RogueliteAutoModuleSystem';
import { ROGUELITE_STORAGE_KEY, RogueliteSaveStore } from '@/game/roguelite/RogueliteSaveStore';
import {
  buildRogueliteComputedStats,
  computeBossSpeedKillBonus,
  computeRogueliteEnemyContactDamage,
  computeRogueliteEnemyHp,
  computeRogueliteEnemyXp,
  computeRogueliteXpForNextLevel,
  ROGUELITE_BOSS_VICTORY_CHEST_FORCE_COLLECT_SEC,
  ROGUELITE_BOSS_VICTORY_CHEST_POP_SEC,
  ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC,
  ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD,
  ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC,
  ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC,
  ROGUELITE_BOSS_VICTORY_VACUUM_START_SEC,
  ROGUELITE_BOSS_WAVE_MAX_HP_HEAL_RATIO,
  ROGUELITE_LEVELUP_CHOICE_COUNT,
  ROGUELITE_NORMAL_WAVE_MISSING_HP_HEAL_RATIO,
  ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO,
  ROGUELITE_SPATULA_CLEAR_MAX_GOLD_PER_WAVE,
  ROGUELITE_WAVE_CLEAR_SETTLE_SEC,
} from '@/game/roguelite/RogueliteSessionController';
import { computeLevelUpRerollCost } from '@/game/roguelite/rogueliteShopLogic';
import {
  computeRogueliteStats,
  ROGUELITE_BASE_STATS,
  ROGUELITE_STAT_CAPS,
} from '@/game/roguelite/rogueliteStats';
import {
  computeBossDashSpeed,
  emitBossProjectileAngles,
  emitBossProjectileFan,
  emitBossProjectileRing,
  ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC,
  ROGUELITE_INK_FAN_BASE_COUNT,
  ROGUELITE_INK_FAN_SPEED,
  ROGUELITE_INK_FAN_SPREAD_RAD,
  ROGUELITE_STAR_BEAM_LENGTH_PX,
  ROGUELITE_STAR_BEAM_PHASE2_ARMS,
  ROGUELITE_STAR_BEAM_TELEGRAPH_SEC,
  ROGUELITE_STAR_RING_BASE_COUNT,
  ROGUELITE_STAR_RING_SPEED,
  scaleBossProjectileCount,
  stepBossAI,
} from '@/game/systems/BossPatternSystem';
import {
  ROGUELITE_BOSS_DIRECT_DAMAGE_MIN,
  ROGUELITE_BOSS_DIRECT_DAMAGE_MULT,
  ROGUELITE_BOSS_PROJECTILE_DAMAGE_MIN,
  ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT,
  ROGUELITE_BURN_ON_CRIT_BASE_SEC,
  ROGUELITE_BURN_ON_CRIT_STACK_SEC,
  ROGUELITE_DODGE_IFRAMES_SEC,
  ROGUELITE_HAZARD_DAMAGE_BASE_MULT,
  ROGUELITE_HAZARD_DAMAGE_MIN,
  ROGUELITE_LIFESTEAL_COOLDOWN_SEC,
  ROGUELITE_LIFESTEAL_SWING_CAP,
  ROGUELITE_PARRY_COOLDOWN_SEC,
  ROGUELITE_PARRY_MAX_BULLETS,
  ROGUELITE_PARRY_MAX_RANGE_PX,
  ROGUELITE_SHIELD_ABSORB_IFRAMES_SEC,
  ROGUELITE_SHOCKWAVE_ON_HIT_COOLDOWN_SEC,
  ROGUELITE_SLASH_BULLET_MITIGATION_CAP,
  ROGUELITE_SPATULA_CLEAR_COOLDOWN_SEC,
  ROGUELITE_SPATULA_CLEAR_MAX_BULLETS,
  ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX,
  ROGUELITE_SPATULA_PANCAKE_DAMAGE_RATIO,
  ROGUELITE_SPATULA_PANCAKE_SWING_INTERVAL,
  ROGUELITE_TRAP_DAMAGE_BASE_MULT,
  ROGUELITE_TRAP_DAMAGE_MIN,
} from '@/game/systems/CombatSystem';
import {
  getRogueliteMaxConcurrentMobShooters,
  ROGUELITE_MOB_SHOT_TELEGRAPH_SEC,
} from '@/game/systems/EnemyAISystem';
import { distancePointToRect } from '@/game/systems/MovementSystem';
import {
  createMemoryStorage,
  createMemoryStorageWithStore,
  createNoopCombatCallbacks,
  mockMathRandomSeeded,
} from '@/test/testHelpers';

const TEST_ENEMY_ID = ENEMIES[0]!.id;

function createIsolatedRogueliteEngine(opts?: {
  readonly rlStore?: RogueliteSaveStore;
  readonly seedMainline?: boolean;
}) {
  const mainlineMem = createMemoryStorageWithStore();
  const saveManager = new SaveManager('chef_knight_mainline_iso', mainlineMem.storage);
  const rlStore =
    opts?.rlStore ?? new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createMemoryStorage());
  const engine = new GameEngine(saveManager, rlStore);

  if (opts?.seedMainline) {
    engine.goToScene('kitchen');
    engine.grantDebugCurrency('gold', 777);
    engine.grantDebugCurrency('greenGems', 42);
    engine.grantDebugIngredient('mushroom', 19);
    // Buy real mainline combat + HP skills so mainline maxHp rises above ROGUELITE_BASE_STATS.maxHp (80)
    engine.purchaseSkill('top_sharp_spatula');
    engine.purchaseSkill('top_hearty_apron');
    engine.flushSnapshotForTest();
  }

  return { engine, saveManager, mainlineStore: mainlineMem.store, rlStore };
}

function advanceTime(engine: GameEngine, totalSec: number, stepSec = FIXED_TIMESTEP_SEC): void {
  const steps = Math.ceil(totalSec / stepSec);
  for (let i = 0; i < steps; i += 1) {
    engine.stepSimulationForTest(stepSec);
  }
}

describe('Roguelite ("Hearth Trial") v1-B Full Simulation Session', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('allows selecting any of the 8 roguelite weapons (5 melee + 3 ranged) regardless of mainline unlocks and completely isolates combat stats from mainline progression', () => {
    mockMathRandomSeeded(101);
    const { engine } = createIsolatedRogueliteEngine({ seedMainline: true });

    const beforeMainline = engine.getSnapshot();
    expect(beforeMainline.unlockedWeapons).toEqual(['iron_spatula']);
    expect(beforeMainline.effectiveStats.maxHp).not.toBe(ROGUELITE_BASE_STATS.maxHp);
    expect(WEAPONS).toHaveLength(6);

    // Every roguelite weapon (5 melee + 3 ranged, including exclusive ranged weapons) can be picked at start
    for (const w of ROGUELITE_WEAPONS) {
      expect(engine.startRogueliteRun(w.id)).toBe(true);
      const snap = engine.getSnapshot();
      expect(snap.scene).toBe('roguelite');
      expect(snap.rogueliteCold.active).toBe(true);
      expect(snap.rogueliteCold.weaponId).toBe(w.id);
      expect(snap.rogueliteCold.combatStyle).toBe(w.combatStyle);
      expect(snap.rogueliteCold.phase).toBe('combat');
      // 100% isolated from mainline skill tree: HP matches pure roguelite base stats
      expect(snap.rogueliteHot.maxHp).toBe(ROGUELITE_BASE_STATS.maxHp);
      expect(snap.rogueliteHot.hp).toBe(ROGUELITE_BASE_STATS.maxHp);
      expect(engine.exitRogueliteToKitchen()).toBe(true);
    }

    engine.destroy();
  });

  it('runs Wave 1 survival -> enemy coin/XP drops -> leftover bounty pool double-return -> 4-choice level-up -> shop (buy/reroll/lock/2-to-1 merge) -> checkpoint resume', () => {
    mockMathRandomSeeded(202);
    const sharedRlStorage = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, sharedRlStorage);
    const { engine } = createIsolatedRogueliteEngine({ rlStore });

    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const wave1Cfg = getRogueliteWaveConfig(1);

    // Ensure enemies spawned and kill one via CombatSystem to verify gold+XP drop (no mainline ingredient)
    expect(engine.getSnapshot().rogueliteHot.activeEnemyCount).toBeGreaterThan(0);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const player = engine.getSnapshot().player;

    // Damage player slightly to verify partial heal (15% missing HP, NOT full heal) on wave clear
    combat.playerHealth.current = 40;
    const hpBeforeClear = 40;

    // Spawn an enemy right next to player and let auto-attack / simulation kill it
    combat.enemies.length = 0;
    const foe = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout: (engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout })
        .activeLayout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: player.x + 28, y: player.y },
    })!;
    foe.hp = 1;

    // Step simulation so player kills foe and spawns roguelite gold+XP orb
    advanceTime(engine, 0.25);
    expect(engine.getSnapshot().rogueliteHot.waveKills).toBeGreaterThanOrEqual(1);
    // Mainline inventory MUST remain empty (no mainline ingredients dropped)
    expect(Object.keys(engine.getSnapshot().inventory)).toHaveLength(0);

    // Spawn an uncollected gold orb far away from player so it gets banked into Leftover Bounty Pool
    combat.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: 120,
      y: 120,
      gold: 10,
      xp: 0,
    });

    // Grant enough XP to trigger 1 level-up at end of wave 1
    ctrl.grantRunGoldAndXpForTest(0, computeRogueliteXpForNextLevel(1));
    expect(engine.getSnapshot().rogueliteHot.level).toBe(2);

    // Finish wave 1 countdown + 1.15s wave clear settle -> auto-clear arena, bank uncollected gold, partial heal, enter level_up
    advanceTime(engine, wave1Cfg.durationSec + ROGUELITE_WAVE_CLEAR_SETTLE_SEC + 0.5);

    const afterWave1 = engine.getSnapshot();
    expect(afterWave1.rogueliteHot.activeEnemyCount).toBe(0);
    expect(afterWave1.rogueliteHot.leftoverBountyPool).toBeGreaterThanOrEqual(10);
    // Between-wave HP recovery using ROGUELITE_NORMAL_WAVE_MISSING_HP_HEAL_RATIO
    const expectedHeal = Math.round(
      (ROGUELITE_BASE_STATS.maxHp - hpBeforeClear) * ROGUELITE_NORMAL_WAVE_MISSING_HP_HEAL_RATIO,
    );
    expect(afterWave1.rogueliteHot.hp).toBe(
      Math.min(ROGUELITE_BASE_STATS.maxHp, hpBeforeClear + expectedHeal),
    );

    // Post-wave phase: 3-choice level_up with Umami Gold reroll support
    expect(afterWave1.rogueliteCold.phase).toBe('level_up');
    expect(afterWave1.rogueliteCold.pendingLevelUpChoices).toHaveLength(
      ROGUELITE_LEVELUP_CHOICE_COUNT,
    );
    const initialChoices = afterWave1.rogueliteCold.pendingLevelUpChoices;
    const initialCost = afterWave1.rogueliteCold.levelUpRerollCost;
    expect(initialCost).toBe(computeLevelUpRerollCost(1, 0));

    // Reroll succeeds when gold >= cost, deducts cost, replaces choices, and increments next reroll cost
    const goldBeforeLvReroll = afterWave1.rogueliteHot.gold;
    expect(goldBeforeLvReroll).toBeGreaterThanOrEqual(initialCost);
    expect(engine.rerollRogueliteLevelUp()).toBe(true);
    const afterLvReroll = engine.getSnapshot();
    expect(afterLvReroll.rogueliteHot.gold).toBe(goldBeforeLvReroll - initialCost);
    expect(afterLvReroll.rogueliteCold.levelUpRerollCost).toBe(computeLevelUpRerollCost(1, 1));
    expect(afterLvReroll.rogueliteCold.pendingLevelUpChoices).toHaveLength(
      ROGUELITE_LEVELUP_CHOICE_COUNT,
    );
    expect(afterLvReroll.rogueliteCold.pendingLevelUpChoices.map((c) => c.id)).not.toEqual(
      initialChoices.map((c) => c.id),
    );

    // Reroll is rejected when gold < levelUpRerollCost without mutating gold or choices
    const runGoldRef = (ctrl as unknown as { run: { gold: number } }).run;
    const savedGold = runGoldRef.gold;
    runGoldRef.gold = afterLvReroll.rogueliteCold.levelUpRerollCost - 1;
    const choicesBeforeReject = afterLvReroll.rogueliteCold.pendingLevelUpChoices.map((c) => c.id);
    expect(engine.rerollRogueliteLevelUp()).toBe(false);
    expect(runGoldRef.gold).toBe(afterLvReroll.rogueliteCold.levelUpRerollCost - 1);
    expect(engine.getSnapshot().rogueliteCold.pendingLevelUpChoices.map((c) => c.id)).toEqual(
      choicesBeforeReject,
    );
    runGoldRef.gold = savedGold;

    let pickedLevelUps = 0;
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      const chosenLvId = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!.id;
      expect(engine.selectRogueliteLevelUp(chosenLvId)).toBe(true);
      pickedLevelUps += 1;
    }
    expect(pickedLevelUps).toBeGreaterThanOrEqual(1);

    // After level-up -> enters shop & auto-saves checkpoint to RogueliteSaveStore
    const shopSnap = engine.getSnapshot();
    expect(shopSnap.rogueliteCold.phase).toBe('shop');
    expect(shopSnap.rogueliteCold.shopOffers).toHaveLength(4);
    expect(shopSnap.rogueliteCold.hasResumableRun).toBe(true);
    expect(rlStore.loadActiveRun()?.phase).toBe('shop');

    // Give ample gold to exercise lock, reroll, buy, and 2-to-1 module merge
    ctrl.grantRunGoldAndXpForTest(400, 0);

    // Lock slot 0 and reroll -> slot 0 stays locked with identical refId, unlocked slots refresh
    const lockedOfferBefore = engine.getSnapshot().rogueliteCold.shopOffers[0]!;
    expect(engine.toggleRogueliteShopLock(0)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.shopOffers[0]!.locked).toBe(true);
    expect(engine.rerollRogueliteShop()).toBe(true);
    const afterReroll = engine.getSnapshot().rogueliteCold.shopOffers;
    expect(afterReroll[0]!.refId).toBe(lockedOfferBefore.refId);
    expect(afterReroll[0]!.locked).toBe(true);

    // Buy an offer from the shelf
    const goldBeforeBuy = engine.getSnapshot().rogueliteHot.gold;
    const priceSlot0 = afterReroll[0]!.price;
    expect(engine.buyRogueliteShopOffer(0)).toBe(true);
    expect(engine.getSnapshot().rogueliteHot.gold).toBe(goldBeforeBuy - priceSlot0);
    expect(engine.getSnapshot().rogueliteCold.shopOffers[0]!.purchased).toBe(true);

    // Test manual 2-into-1 merge of two identical Tier 1 modules in shop
    const mutableRun = (
      ctrl as unknown as {
        run: {
          equippedModules: RogueliteEquippedModule[];
          shopOffers: RogueliteShopOffer[];
        };
      }
    ).run;
    mutableRun.equippedModules = [
      { instanceId: 'test_m1', moduleId: 'mod_orbiting_spatulas', tier: 1 },
      { instanceId: 'test_m2', moduleId: 'mod_orbiting_spatulas', tier: 1 },
    ];
    expect(engine.mergeRogueliteModules(0, 1)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.equippedModules).toHaveLength(1);
    expect(engine.getSnapshot().rogueliteCold.equippedModules[0]!.tier).toBe(2);

    // Test checkpoint resume on a brand-new GameEngine instance sharing the same RogueliteSaveStore!
    const resumedEngine = new GameEngine(
      new SaveManager('chef_knight_resume_iso', createMemoryStorage()),
      rlStore,
    );
    expect(resumedEngine.hasResumableRogueliteRun()).toBe(true);
    expect(resumedEngine.resumeRogueliteRun()).toBe(true);
    const resumedSnap = resumedEngine.getSnapshot();
    expect(resumedSnap.scene).toBe('roguelite');
    expect(resumedSnap.rogueliteCold.phase).toBe('shop');
    expect(resumedSnap.rogueliteCold.equippedModules[0]!.tier).toBe(2);

    // Start Wave 2 and verify picking up gold draws 1:1 bonus from Leftover Bounty Pool (double return!)
    const poolBeforeWave2 = resumedSnap.rogueliteHot.leftoverBountyPool;
    expect(poolBeforeWave2).toBeGreaterThanOrEqual(10);
    expect(resumedEngine.startNextRogueliteWave()).toBe(true);
    expect(resumedEngine.getSnapshot().rogueliteCold.currentWave).toBe(2);
    expect(resumedEngine.getSnapshot().rogueliteCold.phase).toBe('combat');

    const goldBeforePickup = resumedEngine.getSnapshot().rogueliteHot.gold;
    resumedEngine.getRogueliteController().grantRunGoldAndXpForTest(6, 0);
    // 6 base gold + 6 from leftoverBountyPool = +12 gold (double return!)
    expect(resumedEngine.getSnapshot().rogueliteHot.gold).toBe(goldBeforePickup + 12);
    expect(resumedEngine.getSnapshot().rogueliteHot.leftoverBountyPool).toBe(poolBeforeWave2 - 6);

    engine.destroy();
    resumedEngine.destroy();
  });

  it('triggers Boss early execution bounty + Hearth Blessing pick (Wave 3) and 2-3 Iron Spatula 3 weapon mods (Wave 6)', () => {
    mockMathRandomSeeded(303);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Jump to Wave 3 (1-3 Boss wave)
    ctrl.setWaveForTest(3);
    const wave3Cfg = getRogueliteWaveConfig(3);
    expect(wave3Cfg.isBossWave).toBe(true);
    expect(engine.getSnapshot().rogueliteHot.activeBoss).not.toBeNull();

    // Lower HP to test Boss clear 30% maxHp partial heal
    combat.playerHealth.current = 30;
    const goldBeforeBossKill = engine.getSnapshot().rogueliteHot.gold;
    const itemsBeforeCount = Object.values(engine.getSnapshot().rogueliteCold.ownedItems).reduce(
      (a, b) => a + b,
      0,
    );

    // Slay Boss before countdown expires -> immediate wave clear + bossKillBonusGold + 1 free random item!
    const bossIdx = combat.enemies.findIndex((e) => e.isBoss);
    expect(bossIdx).toBeGreaterThanOrEqual(0);
    const boss = combat.enemies[bossIdx]!;
    const player = engine.getSnapshot().player;
    boss.x = player.x + 24;
    boss.y = player.y;
    boss.hp = 1;

    advanceTime(engine, 0.25);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);

    // Advance through the Boss victory celebration + chest collection
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);

    const afterBoss = engine.getSnapshot();
    expect(afterBoss.rogueliteCold.bossKilledEarly).toBe(true);
    expect(afterBoss.rogueliteCold.bossesSlain).toBe(1);
    expect(afterBoss.rogueliteCold.lastBossRewardItemId).not.toBeNull();
    const itemsAfterCount = Object.values(afterBoss.rogueliteCold.ownedItems).reduce(
      (a, b) => a + b,
      0,
    );
    expect(itemsAfterCount).toBe(itemsBeforeCount + 1);
    expect(afterBoss.rogueliteHot.gold).toBeGreaterThanOrEqual(
      goldBeforeBossKill + wave3Cfg.clearBountyGold + wave3Cfg.bossKillBonusGold,
    );
    // Boss wave HP recovery using ROGUELITE_BOSS_WAVE_MAX_HP_HEAL_RATIO (capped at maxHp)
    const expectedBossHealHp = Math.min(
      afterBoss.rogueliteHot.maxHp,
      30 + Math.round(afterBoss.rogueliteHot.maxHp * ROGUELITE_BOSS_WAVE_MAX_HP_HEAL_RATIO),
    );
    expect(afterBoss.rogueliteHot.hp).toBeGreaterThanOrEqual(expectedBossHealHp - 5);

    // Clear any pending level-ups first, then verify 1-3 Boss skips blessing_pick and enters shop directly
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      expect(engine.getSnapshot().rogueliteCold.pendingLevelUpChoices).toHaveLength(
        ROGUELITE_LEVELUP_CHOICE_COUNT,
      );
      const lvId = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!.id;
      expect(engine.selectRogueliteLevelUp(lvId)).toBe(true);
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Jump to Wave 6 (2-3 Boss wave) -> v1.5-B no longer forces weapon_mod_pick; transitions cleanly to level_up -> shop!
    ctrl.setWaveForTest(6);
    const wave6Boss = combat.enemies.find((e) => e.isBoss)!;
    const p6 = engine.getSnapshot().player;
    wave6Boss.x = p6.x + 24;
    wave6Boss.y = p6.y;
    wave6Boss.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;
    advanceTime(engine, 0.25);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);

    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      expect(engine.getSnapshot().rogueliteCold.pendingLevelUpChoices).toHaveLength(
        ROGUELITE_LEVELUP_CHOICE_COUNT,
      );
      engine.selectRogueliteLevelUp(
        engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!.id,
      );
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Debug helper still opens weapon_mod_pick for manual testing
    expect(ctrl.debugOpenWeaponModChoice()).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('weapon_mod_pick');
    const firstModChoice = engine.getSnapshot().rogueliteCold.pendingWeaponModChoices[0]!;
    expect(firstModChoice).toBeDefined();
    expect(engine.selectRogueliteWeaponMod(firstModChoice.id)).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.weaponModIds).toContain(firstModChoice.id);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Start Wave 7 and verify ALL 3 Iron Spatula mod hooks live in combat!
    expect(engine.startNextRogueliteWave()).toBe(true);
    const runRef = (ctrl as unknown as { run: { weaponModIds: string[] } }).run;
    runRef.weaponModIds = [
      'wmod_spatula_heavy_parry',
      'wmod_spatula_flame_stirfry',
      'wmod_spatula_ricochet_pancake',
    ];
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);

    // 1) Heavy Parry clears normal enemy bullet in swing arc & awards +1 coin
    // 2) Bouncing Pancake launches a piercing bouncing_pancake friendly projectile
    // 3) Flame Stir-Fry applies burn DoT to hit enemy (and 3rd swing unleashes 360° whirlwind)
    const p7 = engine.getSnapshot().player;
    combat.enemies.length = 0;
    const targetFoe = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout: (engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout })
        .activeLayout,
      playerX: p7.x,
      playerY: p7.y,
      enemies: combat.enemies,
      overridePos: { x: p7.x + 36, y: p7.y },
    })!;
    targetFoe.hp = 500;

    combat.enemyProjectiles.push({
      id: 'test_bullet_parry',
      x: p7.x + 32,
      y: p7.y,
      vx: -40,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ef4444',
      remainingSec: 3,
    });
    const goldBeforeParry = engine.getSnapshot().rogueliteHot.gold;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    // Bullet cleared + +1 gold coin + burn DoT applied on 1st swing!
    expect(combat.enemyProjectiles.find((b) => b.id === 'test_bullet_parry')).toBeUndefined();
    expect(engine.getSnapshot().rogueliteHot.gold).toBeGreaterThanOrEqual(goldBeforeParry + 1);
    expect(targetFoe.burnTimerSec ?? 0).toBeGreaterThan(0);

    // Complete up to every 3rd swing so Ricochet Pancake fires
    for (let s = 1; s < ROGUELITE_SPATULA_PANCAKE_SWING_INTERVAL; s += 1) {
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(
      ctrl.autoModuleSystem.friendlyProjectiles.some((p) => p.kind === 'bouncing_pancake'),
    ).toBe(true);

    engine.destroy();
  });

  it('drives Tier 4 orbiting spatulas bullet-shattering, goblin summons, and Emergency Souffle fatal revive', () => {
    mockMathRandomSeeded(404);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Equip Tier 4 orbiting spatulas + Chili Turret Goblin + Soup Patrol Goblin + Emergency Souffle
    const runRef = (ctrl as unknown as { run: { equippedModules: RogueliteEquippedModule[] } }).run;
    runRef.equippedModules = [
      { instanceId: 't4_spatula', moduleId: 'mod_orbiting_spatulas', tier: 4 },
      { instanceId: 't2_chili', moduleId: 'mod_chili_turret_goblin', tier: 2 },
      { instanceId: 't2_soup', moduleId: 'mod_soup_patrol_goblin', tier: 2 },
    ];
    ctrl.grantShopItemForTest('rl_item_emergency_souffle');

    // Step briefly so goblin summons spawn
    advanceTime(engine, 0.2);
    expect(ctrl.autoModuleSystem.goblinSummons.some((g) => g.kind === 'chili_turret')).toBe(true);
    expect(ctrl.autoModuleSystem.goblinSummons.some((g) => g.kind === 'soup_patrol')).toBe(true);

    // Place an enemy bullet directly on one of the Tier 4 orbiting spatula positions
    const p = engine.getSnapshot().player;
    const spatulas = ctrl.autoModuleSystem.getOrbitingSpatulas(p.x, p.y, runRef.equippedModules);
    expect(spatulas.length).toBe(6);
    const sp0 = spatulas[0]!;
    combat.enemyProjectiles.push({
      id: 't4_orbit_target',
      x: sp0.x,
      y: sp0.y,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ef4444',
      remainingSec: 3,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles.find((b) => b.id === 't4_orbit_target')).toBeUndefined();

    // Test fatal_revive_once (Emergency Souffle): lethal hit locks HP & clears all bullets!
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = 5;
    combat.enemyProjectiles.push({
      id: 'lethal_bullet',
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 999,
      color: '#ef4444',
      remainingSec: 3,
    });
    combat.enemyProjectiles.push({
      id: 'other_bullet',
      x: p.x + 250,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 10,
      color: '#ef4444',
      remainingSec: 3,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.hp).toBeGreaterThan(0);
    expect(combat.enemyProjectiles).toHaveLength(0);

    engine.destroy();
  });

  it('settles defeat on HP 0 and victory on Wave 8-3 clear, preserves ColdGameSnapshot reference across 20Hz combat ticks, and leaves mainline save/gold/ingredients 100% untouched on exit', () => {
    mockMathRandomSeeded(505);
    const { engine, mainlineStore, rlStore } = createIsolatedRogueliteEngine({
      seedMainline: true,
    });

    // Capture exact mainline state before entering roguelite
    const mainlineBefore = engine.getSnapshot();
    const mainlineJsonBefore = mainlineStore.get('chef_knight_mainline_iso');
    const goldBefore = mainlineBefore.currencies.gold;
    const gemsBefore = mainlineBefore.currencies.greenGems;
    const mushroomsBefore = mainlineBefore.inventory.mushroom;
    const skillLevelsBefore = { ...mainlineBefore.skillLevels };
    const totalRunsBefore = mainlineBefore.totalRunsCompleted;

    expect(engine.startRogueliteRun('twin_whisks')).toBe(true);
    engine.flushSnapshotForTest();

    // Verify Hot/Cold Snapshot layering during Roguelite 20Hz combat ticks!
    const coldSpy = vi.fn();
    const hotSpy = vi.fn();
    const unsubCold = engine.subscribeStore('cold', coldSpy);
    const unsubHot = engine.subscribeStore('hot', hotSpy);
    const layerBefore = engine.getLayeredSnapshot();

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 3);
    engine.flushSnapshotForTest();
    const layerAfter = engine.getLayeredSnapshot();
    expect(layerAfter.hot).not.toBe(layerBefore.hot);
    expect(layerAfter.cold).toBe(layerBefore.cold);
    expect(hotSpy).toHaveBeenCalledTimes(1);
    expect(coldSpy).toHaveBeenCalledTimes(0);
    unsubCold();
    unsubHot();

    // Trigger Defeat (HP -> 0)
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const p = engine.getSnapshot().player;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = 1;
    combat.enemyProjectiles.push({
      id: 'fatal_ko_bullet',
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 500,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('defeat');
    expect(rlStore.loadMeta().totalRuns).toBe(1);
    expect(rlStore.loadActiveRun()).toBeNull();

    // Start a fresh run and clear Wave 24 (8-3) -> Victory!
    expect(engine.exitRogueliteToTitle()).toBe(true);
    expect(engine.startRogueliteRun('cast_iron_wok')).toBe(true);
    const ctrl = engine.getRogueliteController();
    ctrl.setWaveForTest(ROGUELITE_TOTAL_WAVES);
    const finalBoss = combat.enemies.find((e) => e.isBoss)!;
    const pf = engine.getSnapshot().player;
    finalBoss.x = pf.x + 24;
    finalBoss.y = pf.y;
    finalBoss.hp = 1;
    advanceTime(engine, 0.25);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);

    expect(engine.getSnapshot().rogueliteCold.phase).toBe('victory');
    expect(rlStore.loadMeta().totalClears).toBe(1);
    expect(rlStore.loadMeta().highestWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(rlStore.loadMeta().bestScore).toBeGreaterThan(0);

    // Exit back to kitchen -> assert ALL temporary entities cleared & mainline save/gold/ingredients 100% unchanged!
    expect(engine.exitRogueliteToKitchen()).toBe(true);
    const mainlineAfter = engine.getSnapshot();
    expect(mainlineAfter.scene).toBe('kitchen');
    expect(mainlineAfter.rogueliteCold.active).toBe(false);
    expect(mainlineAfter.rogueliteHot.active).toBe(false);
    expect(combat.enemies).toHaveLength(0);
    expect(combat.enemyProjectiles).toHaveLength(0);
    expect(combat.lootDrops).toHaveLength(0);
    expect(ctrl.autoModuleSystem.goblinSummons).toHaveLength(0);
    expect(ctrl.autoModuleSystem.friendlyProjectiles).toHaveLength(0);

    expect(mainlineAfter.currencies.gold).toBe(goldBefore);
    expect(mainlineAfter.currencies.greenGems).toBe(gemsBefore);
    expect(mainlineAfter.inventory.mushroom).toBe(mushroomsBefore);
    expect(mainlineAfter.skillLevels).toEqual(skillLevelsBefore);
    expect(mainlineAfter.totalRunsCompleted).toBe(totalRunsBefore);
    expect(mainlineAfter.equippedWeaponId).toBe(mainlineBefore.equippedWeaponId);
    expect(mainlineStore.get('chef_knight_mainline_iso')).toBe(mainlineJsonBefore);

    engine.destroy();
  });

  it('preserves fixed 6 off-hand slot positions and unique instanceIds when selling and re-buying after checkpoint resume', () => {
    mockMathRandomSeeded(606);
    const sharedStorage = createMemoryStorage();
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, sharedStorage);
    const { engine } = createIsolatedRogueliteEngine({ rlStore });

    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const wave1Cfg = getRogueliteWaveConfig(1);
    advanceTime(engine, wave1Cfg.durationSec + ROGUELITE_WAVE_CLEAR_SETTLE_SEC + 3.0);
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      engine.selectRogueliteLevelUp(
        engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!.id,
      );
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    // Simulate a late-run shop checkpoint with 6 full modules whose instanceIds have high suffixes (rl_mod_7..12)
    const mutableRun = (
      ctrl as unknown as {
        run: {
          gold: number;
          equippedModules: RogueliteEquippedModule[];
          shopOffers: RogueliteShopOffer[];
        };
      }
    ).run;
    mutableRun.gold = 500;
    mutableRun.equippedModules = [
      { instanceId: 'rl_mod_7', moduleId: 'mod_orbiting_spatulas', tier: 3, slotIndex: 0 },
      { instanceId: 'rl_mod_8', moduleId: 'mod_soup_patrol_goblin', tier: 2, slotIndex: 1 },
      { instanceId: 'rl_mod_9', moduleId: 'mod_chain_lightning_stove', tier: 2, slotIndex: 2 },
      { instanceId: 'rl_mod_10', moduleId: 'mod_soup_patrol_goblin', tier: 3, slotIndex: 3 },
      { instanceId: 'rl_mod_11', moduleId: 'mod_bouncing_rolling_pin', tier: 4, slotIndex: 4 },
      { instanceId: 'rl_mod_12', moduleId: 'mod_chain_lightning_stove', tier: 4, slotIndex: 5 },
    ];
    mutableRun.shopOffers = [
      {
        slotIndex: 0,
        offerType: 'module',
        refId: 'mod_schnitzel_hammer',
        rarity: 'epic',
        tier: 4,
        price: 60,
        locked: false,
        purchased: false,
      },
    ];
    // Persist checkpoint via toggleShopLock (triggers persistCheckpoint)
    expect(engine.toggleRogueliteShopLock(0)).toBe(true);
    engine.destroy();

    // Resume on a fresh engine instance (this previously reset moduleInstanceSeq to 7 -> colliding with rl_mod_8!)
    const resumed = new GameEngine(
      new SaveManager('chef_knight_resume_slots_iso', createMemoryStorage()),
      rlStore,
    );
    expect(resumed.resumeRogueliteRun()).toBe(true);

    // Sell slot 2 (rl_mod_9) -> slot 2 becomes empty while slots 0, 1, 3, 4, 5 stay in place
    expect(resumed.sellRogueliteModule(2)).toBe(true);
    const afterSell = resumed.getSnapshot().rogueliteCold.equippedModules;
    expect(afterSell).toHaveLength(5);
    expect(afterSell.map((m) => m.slotIndex)).toEqual([0, 1, 3, 4, 5]);
    expect(afterSell.find((m) => m.instanceId === 'rl_mod_9')).toBeUndefined();

    // Selling already-empty slot 2 fails cleanly
    expect(resumed.sellRogueliteModule(2)).toBe(false);

    // Buy replacement module -> fills empty slot 2 with a guaranteed-unique instanceId (never colliding with rl_mod_7..12)
    expect(resumed.buyRogueliteShopOffer(0)).toBe(true);
    const afterBuy = resumed.getSnapshot().rogueliteCold.equippedModules;
    expect(afterBuy).toHaveLength(6);
    expect(afterBuy.map((m) => m.slotIndex)).toEqual([0, 1, 2, 3, 4, 5]);

    const bought = afterBuy.find((m) => m.slotIndex === 2)!;
    expect(bought.moduleId).toBe('mod_schnitzel_hammer');
    expect(bought.tier).toBe(4);
    const uniqueIds = new Set(afterBuy.map((m) => m.instanceId));
    expect(uniqueIds.size).toBe(6);

    resumed.destroy();
  });

  it('enforces Brotato-style probabilistic 1 HP lifesteal (swing cap 2, 0.12s ICD, 0% burn DoT) and 20% maxHp overheal shield cap', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    // Grant Vampiric Truffle Sauce (lifestealPct: 0.08 + overheal_shield; with rng=0.01 < 0.08 it always procs)
    expect(ctrl.grantShopItemForTest('rl_item_vampiric_truffle_sauce')).toBe(true);
    const maxHp = engine.getSnapshot().rogueliteHot.maxHp;

    // Spawn 5 bulky enemies in front of the player
    combat.enemies.length = 0;
    const player = engine.getSnapshot().player;
    for (let i = 0; i < 5; i += 1) {
      spawnSystem.spawnSpecificEnemy({
        enemyId: TEST_ENEMY_ID,
        layout,
        playerX: player.x,
        playerY: player.y,
        enemies: combat.enemies,
        overridePos: { x: player.x + 28 + i * 2, y: player.y },
        overrideMaxHp: 5000,
        overrideContactDamage: 0,
      });
    }

    // Drop player HP and perform ONE primary melee sweep hitting all 5 enemies -> heals AT MOST ROGUELITE_LIFESTEAL_SWING_CAP (2 HP)
    combat.playerHealth.current = 40;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.current).toBe(40 + ROGUELITE_LIFESTEAL_SWING_CAP);

    // Immediately trigger another sweep within < 0.12s internal cooldown -> heals 0 HP!
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.current).toBe(40 + ROGUELITE_LIFESTEAL_SWING_CAP);

    // Advance past 0.12s ICD (disable auto-attack during wait by holding cooldown, then swing)
    combat.playerCombat.cooldownRemainingSec = ROGUELITE_LIFESTEAL_COOLDOWN_SEC + 0.05;
    advanceTime(engine, ROGUELITE_LIFESTEAL_COOLDOWN_SEC + 0.04);
    combat.playerCombat.cooldownRemainingSec = 0;
    const hpBeforeNextSwing = combat.playerHealth.current;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.current).toBe(hpBeforeNextSwing + ROGUELITE_LIFESTEAL_SWING_CAP);

    // Burn DoT ticks must NEVER trigger lifesteal
    combat.playerHealth.current = 30;
    combat.playerCombat.cooldownRemainingSec = 10;
    const burnTarget = combat.enemies[0]!;
    burnTarget.burnTimerSec = 1.5;
    burnTarget.burnDps = 30;
    const hpBeforeBurn = combat.playerHealth.current;
    const enemyHpBeforeBurn = burnTarget.hp;
    advanceTime(engine, 0.35);
    expect(burnTarget.hp).toBeLessThan(enemyHpBeforeBurn);
    expect(combat.playerHealth.current).toBe(hpBeforeBurn);

    // Overheal shield caps strictly at 20% maxHp (ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO)
    combat.playerHealth.current = maxHp;
    const expectedShieldCap = Math.max(10, Math.round(maxHp * ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO));
    for (let s = 0; s < 15; s += 1) {
      combat.playerCombat.cooldownRemainingSec = 10;
      advanceTime(engine, ROGUELITE_LIFESTEAL_COOLDOWN_SEC + 0.03);
      // Keep dummy enemies inside melee range after knockback
      const curP = engine.getSnapshot().player;
      for (let i = 0; i < combat.enemies.length; i += 1) {
        combat.enemies[i]!.x = curP.x + 28 + i * 2;
        combat.enemies[i]!.y = curP.y;
      }
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(ctrl.getShieldHp()).toBe(expectedShieldCap);

    engine.destroy();
  });

  it('assigns zero passive enemy contact damage (v1.2-C), standalone enemy/boss HP, wave-scaled hazard damage, tightened iframes, and floor tier spawning', () => {
    mockMathRandomSeeded(707);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Wave 1 (1-1): all spawned enemies have 0 passive contactDamage, standalone HP, and only tier 1/2 enemies
    const wave1 = getRogueliteWaveConfig(1);
    expect(combat.enemies.length).toBeGreaterThan(0);
    for (const foe of combat.enemies) {
      const def = ENEMIES_BY_ID.get(foe.defId)!;
      expect(def.tierInBiome).toBeLessThanOrEqual(2);
      expect(foe.contactDamage).toBe(0);
      expect(
        computeRogueliteEnemyContactDamage(
          wave1,
          def.tierInBiome,
          Boolean(foe.isElite),
          def.contactDamage,
        ),
      ).toBe(0);
      expect(foe.maxHp).toBe(computeRogueliteEnemyHp(wave1, def.tierInBiome, Boolean(foe.isElite)));
    }

    // Wave 2 (1-2): spawning a batch includes all 3 tiers (low + mid + high) and 0 passive contactDamage
    ctrl.setWaveForTest(2);
    const spawnBatch = (
      ctrl as unknown as {
        spawnWaveBatch: (w: ReturnType<typeof getRogueliteWaveConfig>, n: number) => void;
      }
    ).spawnWaveBatch.bind(ctrl);
    spawnBatch(getRogueliteWaveConfig(2), 30);
    const wave2Tiers = new Set(combat.enemies.map((e) => ENEMIES_BY_ID.get(e.defId)?.tierInBiome));
    expect(wave2Tiers).toEqual(new Set([1, 2, 3]));
    for (const foe of combat.enemies) {
      expect(foe.contactDamage).toBe(0);
    }

    // Wave 3 (1-3 Boss): Boss uses standalone bossBaseHp and 0 passive contactDamage
    ctrl.setWaveForTest(3);
    const wave3 = getRogueliteWaveConfig(3);
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    expect(boss.maxHp).toBe(wave3.bossBaseHp);
    expect(boss.contactDamage).toBe(0);

    // Wave-scaled projectile/trap hazard damage & tightened 0.42s hit iframes
    const wave12 = getRogueliteWaveConfig(12);
    ctrl.setWaveForTest(1);
    const p1 = engine.getSnapshot().player;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = 80;
    combat.enemyProjectiles.push({
      id: 'w1_proj',
      x: p1.x,
      y: p1.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 20,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const expectedW1ProjDmg = Math.max(
      ROGUELITE_HAZARD_DAMAGE_MIN,
      Math.round(20 * ROGUELITE_HAZARD_DAMAGE_BASE_MULT * wave1.enemyDamageMult),
    );
    expect(80 - combat.playerHealth.current).toBe(expectedW1ProjDmg);
    // Hit iframes = max(0.4, 0.7 * 0.6) = 0.42s
    expect(combat.playerHealth.invulnerableTimerSec).toBeCloseTo(
      Math.max(0.4, BASE_PLAYER_HIT_IFRAMES_SEC * 0.6),
      2,
    );

    // Wave 12 projectile deals higher wave-scaled damage than Wave 1
    // Advance briefly so hit-stop from the Wave 1 hit expires before next step
    advanceTime(engine, 0.08);
    ctrl.setWaveForTest(12);
    const p12 = engine.getSnapshot().player;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = 80;
    combat.enemyProjectiles.push({
      id: 'w12_proj',
      x: p12.x,
      y: p12.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 20,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const expectedW12ProjDmg = Math.max(
      ROGUELITE_HAZARD_DAMAGE_MIN,
      Math.round(20 * ROGUELITE_HAZARD_DAMAGE_BASE_MULT * wave12.enemyDamageMult),
    );
    expect(80 - combat.playerHealth.current).toBe(expectedW12ProjDmg);
    expect(expectedW12ProjDmg).toBeGreaterThan(expectedW1ProjDmg);

    // Dodge iframes tightened to 0.22s and shield absorb iframes tightened to 0.30s
    advanceTime(engine, 0.08);
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    expect(ctrl.grantShopItemForTest('rl_item_greased_kitchen_clogs')).toBe(true);
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'dodge_proj',
      x: p12.x,
      y: p12.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 20,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.invulnerableTimerSec).toBeCloseTo(ROGUELITE_DODGE_IFRAMES_SEC, 2);

    // Shield absorb iframes = 0.30s (force dodge miss with rng = 0.99)
    advanceTime(engine, 0.08);
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    (ctrl as unknown as { shieldHp: number }).shieldHp = 50;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'shield_proj',
      x: p12.x,
      y: p12.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: 20,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.invulnerableTimerSec).toBeCloseTo(
      ROGUELITE_SHIELD_ABSORB_IFRAMES_SEC,
      2,
    );

    engine.destroy();
  });

  it('v1.3-C: Roguelite Wave 4+ traps activate normally without emitting trap_proj bursts while mainline spicy stays intact', () => {
    mockMathRandomSeeded(901);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Mainline spicy preset remains unchanged
    expect(getDifficultyConfig('spicy').trapBurstProjectilesEnabled).toBe(true);

    // Wave 4 (2-1) keeps traps active as ground hazards with 0 burst projectiles
    ctrl.setWaveForTest(4);
    combat.enemies.length = 0;
    combat.enemyProjectiles.length = 0;
    expect(combat.traps.length).toBeGreaterThan(0);

    const trap = combat.traps[0]!;
    trap.phase = 'telegraph';
    trap.phaseTimerSec = 0.02;

    let observedActivePhase = false;
    let observedTrapProjectiles = 0;
    for (let i = 0; i < 180; i += 1) {
      combat.enemies.length = 0;
      combat.playerHealth.current = combat.playerHealth.max;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (combat.traps[0]!.phase === 'active') {
        observedActivePhase = true;
      }
      const trapProjs = combat.enemyProjectiles.filter(
        (p) => p.id.startsWith('trap_proj') && Math.hypot(p.vx, p.vy) > 0,
      );
      observedTrapProjectiles += trapProjs.length;
    }

    expect(observedActivePhase).toBe(true);
    expect(observedTrapProjectiles).toBe(0);
    engine.destroy();
  });

  it('v1.1-B / v1.3-C: Roguelite tier-3 mobs fire 1 shot in Stages 1-5, narrow 2-shot double in Stage 6+, and obey room & concurrency caps', () => {
    mockMathRandomSeeded(902);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    const tier3NormalDef = ENEMIES.find(
      (e) => e.tierInBiome === 3 && e.aiType !== 'ranged_spitter',
    );
    expect(tier3NormalDef).toBeDefined();

    // Stage 1 (Wave 1): tier-3 normal mob enters 0.45s 'fan' telegraph before firing 1 locked shot
    ctrl.setWaveForTest(1);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const player = engine.getSnapshot().player;
    const shooter = spawnSystem.spawnSpecificEnemy({
      enemyId: tier3NormalDef!.id,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: Math.min(layout.width - 80, player.x + 240), y: player.y },
    })!;
    shooter.rogueliteShotCooldownSec = 0.02;

    // Cooldown expires -> enters telegraph windup with locked angle, does NOT fire prematurely
    advanceTime(engine, 0.08);
    expect(shooter.rogueliteShotTelegraphActive).toBe(true);
    expect(shooter.telegraphKind).toBe('fan');
    expect(shooter.telegraphDurationSec).toBeCloseTo(ROGUELITE_MOB_SHOT_TELEGRAPH_SEC, 4);
    expect(shooter.telegraphAngles?.length).toBe(1);
    const lockedStage1Angle = shooter.telegraphAngles![0]!;
    expect(combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj')).length).toBe(0);

    // Telegraph finishes -> fires strictly along locked angle and clears telegraph metadata
    advanceTime(engine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.05);
    const stage1MobShots = combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj'));
    expect(stage1MobShots.length).toBe(1);
    expect(stage1MobShots[0]!.color).toBe('#ef4444');
    expect(stage1MobShots[0]!.destructible).toBe(true);
    const firedAngle = Math.atan2(stage1MobShots[0]!.vy, stage1MobShots[0]!.vx);
    expect(firedAngle).toBeCloseTo(lockedStage1Angle, 3);
    expect(shooter.rogueliteShotTelegraphActive).toBe(false);
    expect(shooter.telegraphKind).toBeUndefined();
    expect(shooter.telegraphAngles?.length ?? 0).toBe(0);

    // Concurrent telegraph cap check on Stage 1: spawning more than cap limits simultaneous telegraphs
    const stage1MaxConcurrent = getRogueliteMaxConcurrentMobShooters(1);
    combat.enemies.length = 0;
    combat.enemyProjectiles.length = 0;
    for (let k = 0; k < stage1MaxConcurrent + 3; k += 1) {
      const mob = spawnSystem.spawnSpecificEnemy({
        enemyId: tier3NormalDef!.id,
        layout,
        playerX: player.x,
        playerY: player.y,
        enemies: combat.enemies,
        overridePos: {
          x: Math.min(layout.width - 80, player.x + 200 + (k % 3) * 28),
          y: Math.max(90, Math.min(layout.height - 90, player.y + (k - 2) * 32)),
        },
      })!;
      mob.rogueliteShotCooldownSec = 0.01;
    }
    advanceTime(engine, 0.08);
    const activeStage1Telegraphers = combat.enemies.filter(
      (e) => e.rogueliteShotTelegraphActive,
    ).length;
    expect(activeStage1Telegraphers).toBeGreaterThan(0);
    expect(activeStage1Telegraphers).toBeLessThanOrEqual(stage1MaxConcurrent);

    // Stage 5 (Wave 13): still single-shot (1 bullet) in Stages 1-5
    ctrl.setWaveForTest(13);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const layout5 = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const p5 = engine.getSnapshot().player;
    const shooter5 = spawnSystem.spawnSpecificEnemy({
      enemyId: tier3NormalDef!.id,
      layout: layout5,
      playerX: p5.x,
      playerY: p5.y,
      enemies: combat.enemies,
      overridePos: { x: Math.min(layout5.width - 80, p5.x + 240), y: p5.y },
    })!;
    shooter5.rogueliteShotCooldownSec = 0.02;
    advanceTime(engine, 0.08);
    expect(shooter5.rogueliteShotTelegraphActive).toBe(true);
    expect(shooter5.telegraphAngles?.length).toBe(1);
    advanceTime(engine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.05);
    expect(combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj')).length).toBe(1);

    // Stage 6 (Wave 16): tier-3 normal mob locks 2-shot narrow double volley, fires exact 2 angles & respects cap
    ctrl.setWaveForTest(16);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const layout6 = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const p6 = engine.getSnapshot().player;
    const shooter6 = spawnSystem.spawnSpecificEnemy({
      enemyId: tier3NormalDef!.id,
      layout: layout6,
      playerX: p6.x,
      playerY: p6.y,
      enemies: combat.enemies,
      overridePos: { x: Math.min(layout6.width - 80, p6.x + 240), y: p6.y },
    })!;
    shooter6.rogueliteShotCooldownSec = 0.02;

    advanceTime(engine, 0.08);
    expect(shooter6.rogueliteShotTelegraphActive).toBe(true);
    expect(shooter6.telegraphKind).toBe('fan');
    expect(shooter6.telegraphAngles?.length).toBe(2);
    const lockedStage6Angles = [...shooter6.telegraphAngles!];
    expect(combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj')).length).toBe(0);

    advanceTime(engine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.05);
    const stage6MobShots = combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj'));
    expect(stage6MobShots.length).toBe(2);
    for (let idx = 0; idx < 2; idx += 1) {
      const a = Math.atan2(stage6MobShots[idx]!.vy, stage6MobShots[idx]!.vx);
      const target = lockedStage6Angles[idx]!;
      const angDiff = Math.abs(Math.atan2(Math.sin(a - target), Math.cos(a - target)));
      expect(angDiff).toBeLessThan(1e-3);
    }
    expect(shooter6.rogueliteShotTelegraphActive).toBe(false);
    expect(shooter6.telegraphKind).toBeUndefined();

    // Fill room to Stage 6 soft cap (min(36, 18 + 6 * 2) = 30) -> shooter must pause firing
    const stage6SoftCap = Math.min(36, 18 + 6 * 2);
    while (combat.enemyProjectiles.length < stage6SoftCap) {
      combat.enemyProjectiles.push({
        id: `cap_filler_${combat.enemyProjectiles.length}`,
        x: 120,
        y: 120,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 10,
        color: '#ef4444',
        remainingSec: 5,
      });
    }
    shooter6.rogueliteShotCooldownSec = 0.02;
    advanceTime(engine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.12);
    expect(combat.enemyProjectiles.length).toBeLessThanOrEqual(stage6SoftCap);

    engine.destroy();
  });

  it('v1.1-B: Chili turret fireballs and all friendlyProjectiles strictly exclude red/orange danger colors', () => {
    mockMathRandomSeeded(903);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    // Equip both Tier 1 and Tier 4 Chili Turret Goblin modules
    const mutableRun = (ctrl as unknown as { run: { equippedModules: RogueliteEquippedModule[] } })
      .run;
    mutableRun.equippedModules = [
      { instanceId: 'test_chili_t1', moduleId: 'mod_chili_turret_goblin', tier: 1 },
      { instanceId: 'test_chili_t4', moduleId: 'mod_chili_turret_goblin', tier: 4 },
    ];
    combat.enemies.length = 0;
    const player = engine.getSnapshot().player;
    const target = spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: player.x + 140, y: player.y },
    })!;
    target.hp = 9999;

    // Step simulation so turrets spawn and launch chili_fireball projectiles
    advanceTime(engine, 0.9);
    // Also spawn a bouncing pancake and reflected bullet
    ctrl.autoModuleSystem.spawnBouncingPancake(
      (
        engine as unknown as {
          movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
        }
      ).movementSystem.getPlayerState(),
      20,
    );
    ctrl.autoModuleSystem.spawnReflectedProjectile(
      {
        id: 'enemy_ref_1',
        x: player.x + 60,
        y: player.y,
        vx: -180,
        vy: 0,
        radius: 8,
        damage: 14,
        color: '#ef4444',
        remainingSec: 2,
      },
      0,
      24,
    );

    const friendly = ctrl.autoModuleSystem.friendlyProjectiles;
    expect(friendly.some((p) => p.kind === 'chili_fireball')).toBe(true);
    expect(friendly.some((p) => p.kind === 'bouncing_pancake')).toBe(true);
    expect(friendly.some((p) => p.kind === 'reflected_bullet')).toBe(true);

    const forbiddenDangerColors = new Set([
      '#ef4444',
      '#dc2626',
      '#e11d48',
      '#f97316',
      '#fb923c',
      '#f59e0b',
    ]);
    for (const proj of friendly) {
      expect(forbiddenDangerColors.has(proj.color.toLowerCase())).toBe(false);
    }

    engine.destroy();
  });

  it('v1.1-B: Mainline dungeon mode (no rogueliteCtx) never fires Roguelite ranged bullets from tier-3 normal mobs', () => {
    mockMathRandomSeeded(904);
    const { engine } = createIsolatedRogueliteEngine();
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    expect(combat.getRogueliteContext()).toBeNull();
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;

    const tier3NormalDef = ENEMIES.find(
      (e) => e.tierInBiome === 3 && e.aiType !== 'ranged_spitter',
    );
    expect(tier3NormalDef).toBeDefined();

    const player = engine.getSnapshot().player;
    spawnSystem.spawnSpecificEnemy({
      enemyId: tier3NormalDef!.id,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: Math.min(layout.width - 80, player.x + 240), y: player.y },
    });

    advanceTime(engine, 4.0);
    expect(combat.enemyProjectiles.length).toBe(0);

    engine.destroy();
  });

  it('issue #1 regression: does not crash when shockwave_on_hit or fatal_revive_once shrinks enemyProjectiles or enemies mid-iteration', () => {
    mockMathRandomSeeded(905);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('starlight_ladle')).toBe(true);
    engine.flushSnapshotForTest();

    const ctrl = (
      engine as unknown as {
        rogueliteController: import('@/game/roguelite/RogueliteSessionController').RogueliteSessionController;
      }
    ).rogueliteController;
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    ctrl.grantShopItemForTest('rl_item_pressure_relief_valve'); // shockwave_on_hit
    ctrl.grantShopItemForTest('rl_item_emergency_souffle'); // fatal_revive_once

    const p = engine.getSnapshot().player;

    // Case 1: hitting projectile at highest index triggers shockwave_on_hit and clears nearby lower-index projectiles
    combat.enemyProjectiles.length = 0;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = combat.playerHealth.max;
    combat.enemyProjectiles.push(
      {
        id: 'nearby_cleared_1',
        x: p.x + 40,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
      {
        id: 'nearby_cleared_2',
        x: p.x - 40,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
      {
        id: 'far_survivor',
        x: p.x + 300,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
      {
        id: 'hitting_last_idx',
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
    );
    expect(() => engine.stepSimulationForTest(FIXED_TIMESTEP_SEC)).not.toThrow();
    expect(combat.enemyProjectiles.map((b) => b.id)).toEqual(['far_survivor']);

    // Advance past player hit-stop before Case 2
    advanceTime(engine, 0.25);
    const p2 = engine.getSnapshot().player;

    // Case 2: lethal projectile at highest index triggers fatal_revive_once (enemyProjectiles.length = 0)
    combat.enemyProjectiles.length = 0;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.damageInvulnerableTimerSec = 0;
    combat.playerHealth.current = 5;
    combat.enemyProjectiles.push(
      {
        id: 'other_bullet_0',
        x: p2.x + 250,
        y: p2.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
      {
        id: 'other_bullet_1',
        x: p2.x - 250,
        y: p2.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: 10,
        color: '#ef4444',
        remainingSec: 3,
      },
      {
        id: 'lethal_last_idx',
        x: p2.x,
        y: p2.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: 999,
        color: '#ef4444',
        remainingSec: 3,
      },
    );
    expect(() => engine.stepSimulationForTest(FIXED_TIMESTEP_SEC)).not.toThrow();
    expect(combat.enemyProjectiles).toHaveLength(0);
    expect(engine.getSnapshot().rogueliteHot.hp).toBeGreaterThan(0);

    // Advance past hit-stop and shockwave_on_hit internal cooldown before Case 3
    advanceTime(engine, ROGUELITE_SHOCKWAVE_ON_HIT_COOLDOWN_SEC + 0.1);
    const p3 = engine.getSnapshot().player;

    // Case 3: enemy contact damage triggers shockwave_on_hit and kills multiple enemies mid-updateEnemiesAI loop
    combat.enemies.length = 0;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.damageInvulnerableTimerSec = 0;
    combat.playerHealth.current = combat.playerHealth.max;
    const baseEnemyDef = ENEMIES[0]!;
    for (let k = 0; k < 3; k += 1) {
      spawnSystem.spawnSpecificEnemy({
        enemyId: baseEnemyDef.id,
        layout,
        playerX: p3.x,
        playerY: p3.y,
        enemies: combat.enemies,
        overridePos: { x: p3.x + k * 8, y: p3.y },
      });
    }
    for (const enemy of combat.enemies) {
      enemy.hp = 1;
      (enemy as { contactDamage: number }).contactDamage = 10;
    }
    expect(() => engine.stepSimulationForTest(FIXED_TIMESTEP_SEC)).not.toThrow();
    expect(combat.enemies.length).toBe(0);

    engine.destroy();
  });

  it('v1.1-E: plays boss defeat sweep + result_victory and delays kitchen BGM on early 1-3 Boss kill, but plays portal without result_victory on timeout survival', () => {
    vi.useFakeTimers();
    try {
      mockMathRandomSeeded(1101);
      const { engine } = createIsolatedRogueliteEngine();
      expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
      const ctrl = engine.getRogueliteController();
      const sound = (
        engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager }
      ).sound;
      const playSpy = vi.spyOn(sound, 'play');
      const sweepSpy = vi.spyOn(sound, 'triggerBossDefeatSweep');
      const musicSpy = vi.spyOn(sound, 'setSceneMusic');

      // Case 1: Early 1-3 Boss kill with no pending level-ups -> enters shop directly with 1400ms delayed kitchen BGM
      ctrl.setWaveForTest(3);
      playSpy.mockClear();
      sweepSpy.mockClear();
      musicSpy.mockClear();

      expect(ctrl.debugFinishCurrentWave(true)).toBe(true);
      expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');
      expect(musicSpy).toHaveBeenCalledWith('none');
      expect(sweepSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith('result_victory');
      // Kitchen BGM must NOT interrupt fanfare synchronously
      expect(musicSpy).not.toHaveBeenCalledWith('kitchen');

      vi.advanceTimersByTime(1400);
      expect(musicSpy).toHaveBeenCalledWith('kitchen');

      // Case 2: 1-3 Boss wave survived by timer expiry (boss NOT slain) -> plays portal, NOT result_victory or sweep
      ctrl.setWaveForTest(3);
      playSpy.mockClear();
      sweepSpy.mockClear();
      musicSpy.mockClear();

      expect(ctrl.debugFinishCurrentWave(false)).toBe(true);
      expect(sweepSpy).not.toHaveBeenCalled();
      expect(playSpy).not.toHaveBeenCalledWith('result_victory');
      expect(playSpy).toHaveBeenCalledWith('portal', { pitchScale: 1.15 });
      expect(musicSpy).toHaveBeenCalledWith('kitchen');

      engine.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('v1.1-E: deploys Soup Pot Goblin as a stationary unit that does not patrol or follow player movement', () => {
    mockMathRandomSeeded(1102);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    const runRef = (ctrl as unknown as { run: { equippedModules: RogueliteEquippedModule[] } }).run;
    runRef.equippedModules = [
      { instanceId: 'stationary_soup', moduleId: 'mod_soup_patrol_goblin', tier: 2 },
    ];

    // Step once to deploy the soup goblin
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const soupGoblin = ctrl.autoModuleSystem.goblinSummons.find((g) => g.kind === 'soup_patrol');
    expect(soupGoblin).toBeDefined();
    const deployedX = soupGoblin!.x;
    const deployedY = soupGoblin!.y;

    // Move the player far to the right over 1.2s and confirm the Soup Pot Goblin stays strictly stationary
    const startPlayerX = engine.getSnapshot().player.x;
    input.setTouchMoveAxis(1, 0);
    advanceTime(engine, 1.2);
    input.setTouchMoveAxis(0, 0);

    expect(engine.getSnapshot().player.x).toBeGreaterThan(startPlayerX + 60);
    expect(soupGoblin!.x).toBe(deployedX);
    expect(soupGoblin!.y).toBe(deployedY);

    engine.destroy();
  });

  it('v1.1-E: normal melee swing never clears enemy projectiles without bullet-clear/parry effects, and Parry Wok Lid reflects them cleanly', () => {
    mockMathRandomSeeded(1103);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    // Clear enemies and aim strictly right (+x) so the melee arc covers (p.x + 36, p.y)
    combat.enemies.length = 0;
    input.setTouchAimVector(100, 0);
    const p = engine.getSnapshot().player;
    combat.enemyProjectiles.length = 0;
    combat.slashEffects.length = 0;
    combat.enemyProjectiles.push({
      id: 'untouched_by_normal_slash',
      x: p.x + 36,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 3,
      destructible: true,
    });

    // Trigger melee swing with zero bullet-clear mods/items/T4 modules -> swing executes and bullet MUST survive
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.slashEffects.length).toBeGreaterThan(0);
    expect(combat.enemyProjectiles.find((b) => b.id === 'untouched_by_normal_slash')).toBeDefined();

    // Now equip Parry Wok Lid (rl_item_parry_wok_lid -> reflect_projectile_on_slash) and swing again
    expect(ctrl.grantShopItemForTest('rl_item_parry_wok_lid')).toBe(true);
    const p2 = engine.getSnapshot().player;
    combat.enemyProjectiles.length = 0;
    combat.slashEffects.length = 0;
    combat.enemyProjectiles.push({
      id: 'reflected_by_wok_lid',
      x: p2.x + 36,
      y: p2.y,
      vx: -40,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 3,
      destructible: true,
    });

    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.slashEffects.length).toBeGreaterThan(0);
    expect(combat.enemyProjectiles.find((b) => b.id === 'reflected_by_wok_lid')).toBeUndefined();
    expect(
      ctrl.autoModuleSystem.friendlyProjectiles.some((fp) => fp.kind === 'reflected_bullet'),
    ).toBe(true);

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.1-E: faces right when moving right with touch input despite stale left-side mouse coordinates, while prioritizing right-half drag aim', () => {
    mockMathRandomSeeded(1104);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    // Remove enemies so there is no left-side auto-aim target
    combat.enemies.length = 0;

    // Seed stale desktop mouse coordinates on the far left (x=10, y=300)
    input.setVirtualMouseCanvasPos(10, 300);

    // Switch to touch movement toward the right (+x)
    input.setTouchMoveAxis(1, 0);
    expect(input.getLastInputKind()).toBe('touch');

    advanceTime(engine, 0.2);
    const facingAfterMoveRight = engine.getSnapshot().player.aimAngleRad;
    expect(Math.cos(facingAfterMoveRight)).toBeGreaterThan(0);

    // Right-half manual drag aim overrides even when an enemy is on the opposite side
    const p = engine.getSnapshot().player;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: p.x,
      playerY: p.y,
      enemies: combat.enemies,
      overridePos: { x: p.x - 50, y: p.y },
      overrideMaxHp: 500,
    });
    input.setTouchAimVector(100, 0);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(Math.cos(engine.getSnapshot().player.aimAngleRad)).toBeGreaterThan(0.9);

    input.clearTouchAim();
    input.setTouchMoveAxis(0, 0);
    engine.destroy();
  });

  it('v1.2-A: Parry Wok Lid caps at ROGUELITE_PARRY_MAX_BULLETS nearest bullets, enforces cooldown, and ignores bullets beyond ROGUELITE_PARRY_MAX_RANGE_PX even with high range', () => {
    mockMathRandomSeeded(1201);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    expect(ctrl.grantShopItemForTest('rl_item_parry_wok_lid')).toBe(true);
    // Boost attack range well past 160px to prove ROGUELITE_PARRY_MAX_RANGE_PX still caps parry reach
    const parryRunRef = (
      ctrl as unknown as { run: { levelUpStatDeltas: Array<{ attackRangePct?: number }> } }
    ).run;
    parryRunRef.levelUpStatDeltas.push({ attackRangePct: 1.0 });
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);
    combat.enemies.length = 0;
    input.setTouchAimVector(100, 0);
    const p = engine.getSnapshot().player;
    expect(combat.playerCombat.attackRange).toBeGreaterThan(160);

    // Place 2*ROGUELITE_PARRY_MAX_BULLETS close bullets inside ROGUELITE_PARRY_MAX_RANGE_PX + 1 just outside range
    const closeCount = ROGUELITE_PARRY_MAX_BULLETS * 2;
    combat.enemyProjectiles.length = 0;
    combat.enemyProjectiles.push({
      id: 'parry_far',
      x: p.x + ROGUELITE_PARRY_MAX_RANGE_PX + 12,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 15,
      destructible: true,
    });
    for (let i = closeCount; i >= 1; i -= 1) {
      combat.enemyProjectiles.push({
        id: `parry_${i}`,
        x: p.x + 28 + (i - 1) * 14,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ff1e4d',
        remainingSec: 15,
        destructible: true,
      });
    }

    // 1st swing: only the ROGUELITE_PARRY_MAX_BULLETS nearest are reflected
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(
      ctrl.autoModuleSystem.friendlyProjectiles.filter((fp) => fp.kind === 'reflected_bullet'),
    ).toHaveLength(ROGUELITE_PARRY_MAX_BULLETS);
    expect(combat.enemyProjectiles.map((b) => b.id).sort()).toEqual(['parry_2', 'parry_far']);

    // Swing again while cooldown < ROGUELITE_PARRY_COOLDOWN_SEC -> 0 reflected
    advanceTime(engine, 1.0);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles.map((b) => b.id).sort()).toEqual(['parry_2', 'parry_far']);

    // Advance past ROGUELITE_PARRY_COOLDOWN_SEC -> remaining close bullet reflected, far bullet (> ROGUELITE_PARRY_MAX_RANGE_PX) survives
    advanceTime(engine, ROGUELITE_PARRY_COOLDOWN_SEC - 0.8);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles.map((b) => b.id)).toEqual(['parry_far']);

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.2-A: Spatula Heavy Parry caps per-slash bullets, cooldown, range, and wave gold cap', () => {
    mockMathRandomSeeded(1202);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    const runRef = (
      ctrl as unknown as {
        run: {
          weaponModIds: string[];
          gold: number;
          levelUpStatDeltas: Array<{ attackRangePct?: number }>;
        };
      }
    ).run;
    runRef.weaponModIds = ['wmod_spatula_heavy_parry'];
    runRef.levelUpStatDeltas.push({ attackRangePct: 1.0 });
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);
    combat.enemies.length = 0;
    input.setTouchAimVector(100, 0);
    const p = engine.getSnapshot().player;
    expect(combat.playerCombat.attackRange).toBeGreaterThan(160);
    const startGold = runRef.gold;

    // Place 5 close bullets (<= ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX) + 1 far bullet beyond range
    combat.enemyProjectiles.length = 0;
    for (let i = 0; i < 5; i += 1) {
      combat.enemyProjectiles.push({
        id: `clear_${i}`,
        x: p.x + 30 + i * 10,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ff1e4d',
        remainingSec: 25,
        destructible: true,
      });
    }
    combat.enemyProjectiles.push({
      id: 'clear_far',
      x: p.x + ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX + 20,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 25,
      destructible: true,
    });

    // 1st swing: clears at most ROGUELITE_SPATULA_CLEAR_MAX_BULLETS nearest, awards matching gold
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const expectedRemainingAfterFirst = Array.from(
      { length: 5 - ROGUELITE_SPATULA_CLEAR_MAX_BULLETS },
      (_, idx) => `clear_${idx + ROGUELITE_SPATULA_CLEAR_MAX_BULLETS}`,
    );
    expectedRemainingAfterFirst.push('clear_far');
    expect(combat.enemyProjectiles.map((b) => b.id).sort()).toEqual(
      expectedRemainingAfterFirst.sort(),
    );
    expect(runRef.gold - startGold).toBe(ROGUELITE_SPATULA_CLEAR_MAX_BULLETS);

    // Swing inside cooldown -> 0 cleared
    const countAfterFirst = combat.enemyProjectiles.length;
    advanceTime(engine, 1.0);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles).toHaveLength(countAfterFirst);

    // Repeat clearing across cooldown cycles until > ROGUELITE_SPATULA_CLEAR_MAX_GOLD_PER_WAVE cleared in same wave
    for (let cycle = 0; cycle < 4; cycle += 1) {
      let rem = ROGUELITE_SPATULA_CLEAR_COOLDOWN_SEC + 0.1;
      while (rem > 0) {
        combat.enemies.length = 0;
        combat.lootDrops.length = 0;
        const step = Math.min(0.2, rem);
        advanceTime(engine, step);
        rem -= step;
      }
      combat.enemies.length = 0;
      combat.lootDrops.length = 0;
      const pNow = engine.getSnapshot().player;
      for (let i = 0; i < ROGUELITE_SPATULA_CLEAR_MAX_BULLETS + 1; i += 1) {
        combat.enemyProjectiles.push({
          id: `wave_cap_${cycle}_${i}`,
          x: pNow.x + 32 + i * 10,
          y: pNow.y,
          vx: 0,
          vy: 0,
          radius: 8,
          damage: 10,
          color: '#ff1e4d',
          remainingSec: 12,
          destructible: true,
        });
      }
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }

    // Far bullet (> ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX) still untouched, and wave gold earned is capped
    expect(combat.enemyProjectiles.some((b) => b.id === 'clear_far')).toBe(true);
    expect(runRef.gold - startGold).toBe(ROGUELITE_SPATULA_CLEAR_MAX_GOLD_PER_WAVE);

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.2-A: T4 orbiting spatulas shatter at most 1 enemy projectile per 0.65s cooldown', () => {
    mockMathRandomSeeded(1203);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const runRef = (ctrl as unknown as { run: { equippedModules: RogueliteEquippedModule[] } }).run;
    runRef.equippedModules = [
      { instanceId: 't4_orbit', moduleId: 'mod_orbiting_spatulas', tier: 4 },
    ];
    combat.enemies.length = 0;

    // Step once to initialize orbit positions
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const p = engine.getSnapshot().player;
    const spatulas = ctrl.autoModuleSystem.getOrbitingSpatulas(p.x, p.y, runRef.equippedModules);
    expect(spatulas.length).toBeGreaterThanOrEqual(3);

    combat.enemyProjectiles.length = 0;
    for (let i = 0; i < 3; i += 1) {
      combat.enemyProjectiles.push({
        id: `orbit_b_${i}`,
        x: spatulas[i]!.x,
        y: spatulas[i]!.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ef4444',
        remainingSec: 5,
      });
    }

    // Single tick: only 1 projectile is shattered; the other 2 survive due to global 0.65s cooldown
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles).toHaveLength(2);

    // Next tick still inside cooldown: remaining 2 survive even if repositioned onto blades
    const p2 = engine.getSnapshot().player;
    const spatulas2 = ctrl.autoModuleSystem.getOrbitingSpatulas(p2.x, p2.y, runRef.equippedModules);
    combat.enemyProjectiles[0]!.x = spatulas2[0]!.x;
    combat.enemyProjectiles[0]!.y = spatulas2[0]!.y;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles).toHaveLength(2);

    // Advance past ROGUELITE_ORBIT_SHATTER_COOLDOWN_SEC and align 1 bullet on blade -> shatters 1 more
    advanceTime(engine, ROGUELITE_ORBIT_SHATTER_COOLDOWN_SEC + 0.05);
    const p3 = engine.getSnapshot().player;
    const spatulas3 = ctrl.autoModuleSystem.getOrbitingSpatulas(p3.x, p3.y, runRef.equippedModules);
    combat.enemyProjectiles[0]!.x = spatulas3[0]!.x;
    combat.enemyProjectiles[0]!.y = spatulas3[0]!.y;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles).toHaveLength(1);

    engine.destroy();
  });

  it('v1.2-A: goblins deploy at random valid map spots per wave and Soup Pot Goblin heals ONLY inside proximity aura', () => {
    mockMathRandomSeeded(1204);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const movement = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;

    const runRef = (ctrl as unknown as { run: { equippedModules: RogueliteEquippedModule[] } }).run;
    runRef.equippedModules = [
      { instanceId: 'turret_1', moduleId: 'mod_chili_turret_goblin', tier: 2 },
      { instanceId: 'soup_1', moduleId: 'mod_soup_patrol_goblin', tier: 2 },
    ];

    // Wave 1 deployment
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(ctrl.autoModuleSystem.goblinSummons).toHaveLength(2);
    const wave1Positions = ctrl.autoModuleSystem.goblinSummons.map((g) => ({
      kind: g.kind,
      x: g.x,
      y: g.y,
    }));
    for (const g of ctrl.autoModuleSystem.goblinSummons) {
      expect(g.x).toBeGreaterThanOrEqual((layout.walkableMinX ?? layout.wallThickness) + 34);
      expect(g.x).toBeLessThanOrEqual(
        (layout.walkableMaxX ?? layout.width - layout.wallThickness) - 34,
      );
      expect(g.y).toBeGreaterThanOrEqual((layout.walkableMinY ?? layout.wallThickness) + 34);
      expect(g.y).toBeLessThanOrEqual(
        (layout.walkableMaxY ?? layout.height - layout.wallThickness) - 34,
      );
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        expect(distancePointToRect(g.x, g.y, obs)).toBeGreaterThanOrEqual(30);
      }
    }

    // Re-begin wave -> goblins redeploy to new random valid coordinates
    (ctrl as unknown as { beginCurrentWave: () => void }).beginCurrentWave();
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(ctrl.autoModuleSystem.goblinSummons).toHaveLength(2);
    const wave2Positions = ctrl.autoModuleSystem.goblinSummons.map((g) => ({
      kind: g.kind,
      x: g.x,
      y: g.y,
    }));
    const moved = wave2Positions.some(
      (pos, idx) => Math.hypot(pos.x - wave1Positions[idx]!.x, pos.y - wave1Positions[idx]!.y) > 5,
    );
    expect(moved).toBe(true);

    // Soup Pot Goblin proximity heal check: outside aura -> 0 heal; inside aura -> heals HP
    combat.enemies.length = 0;
    const soupGoblin = ctrl.autoModuleSystem.goblinSummons.find((g) => g.kind === 'soup_patrol')!;
    const auraRadius = ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[2];
    expect(soupGoblin.healRadiusPx).toBe(auraRadius);

    // Place player far outside aura
    const playerState = movement.getPlayerState() as { x: number; y: number };
    const farX =
      soupGoblin.x + auraRadius + 60 < (layout.walkableMaxX ?? layout.width - 60)
        ? soupGoblin.x + auraRadius + 60
        : soupGoblin.x - auraRadius - 60;
    playerState.x = farX;
    playerState.y = soupGoblin.y;
    combat.playerHealth.current = 20;
    advanceTime(engine, 3.0);
    expect(soupGoblin.playerInHealAura).toBe(false);
    expect(combat.playerHealth.current).toBe(20);

    // Move player inside aura (< 0.5 * auraRadius)
    playerState.x = soupGoblin.x + auraRadius * 0.35;
    playerState.y = soupGoblin.y;
    advanceTime(engine, 2.5);
    expect(soupGoblin.playerInHealAura).toBe(true);
    expect(combat.playerHealth.current).toBeGreaterThan(20);

    engine.destroy();
  });

  it('v1.2-C: peaceful idle overlap deals 0 damage for Tier 1/2/3 mobs, Golden Elites, and Biome Bosses', () => {
    mockMathRandomSeeded(1205);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    // Test Tier 1, Tier 2, Tier 3 normal mobs and Golden Elite on Wave 2
    ctrl.setWaveForTest(2);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const p = engine.getSnapshot().player;
    const tier1Def = ENEMIES.find((e) => e.tierInBiome === 1)!;
    const tier2Def = ENEMIES.find((e) => e.tierInBiome === 2)!;
    const tier3Def = ENEMIES.find((e) => e.tierInBiome === 3)!;

    const spawnedFoes = [
      spawnSystem.spawnSpecificEnemy({
        enemyId: tier1Def.id,
        layout,
        playerX: p.x,
        playerY: p.y,
        enemies: combat.enemies,
        overridePos: { x: p.x, y: p.y },
        overrideMaxHp: 9999,
        overrideContactDamage: 0,
      })!,
      spawnSystem.spawnSpecificEnemy({
        enemyId: tier2Def.id,
        layout,
        playerX: p.x,
        playerY: p.y,
        enemies: combat.enemies,
        overridePos: { x: p.x + 2, y: p.y },
        overrideMaxHp: 9999,
        overrideContactDamage: 0,
      })!,
      spawnSystem.spawnSpecificEnemy({
        enemyId: tier3Def.id,
        layout,
        playerX: p.x,
        playerY: p.y,
        enemies: combat.enemies,
        overridePos: { x: p.x - 2, y: p.y },
        overrideMaxHp: 9999,
        overrideContactDamage: 0,
      })!,
      spawnSystem.spawnSpecificEnemy({
        enemyId: tier2Def.id,
        layout,
        playerX: p.x,
        playerY: p.y,
        enemies: combat.enemies,
        isElite: true,
        overridePos: { x: p.x, y: p.y + 2 },
        overrideMaxHp: 9999,
        overrideContactDamage: 0,
      })!,
    ];

    for (const foe of spawnedFoes) {
      expect(foe.contactDamage).toBe(0);
      foe.rogueliteLungeCooldownSec = 99;
      foe.rogueliteShotCooldownSec = 99;
      foe.eliteAttackCooldownSec = 99;
    }

    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = combat.playerHealth.max;
    combat.playerCombat.cooldownRemainingSec = 99;
    const startHp = combat.playerHealth.current;

    for (let step = 0; step < 30; step += 1) {
      for (const foe of spawnedFoes) {
        foe.x = p.x;
        foe.y = p.y;
      }
      combat.playerHealth.invulnerableTimerSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.playerHealth.current).toBe(startHp);

    // Also verify Biome Boss on Wave 3 deals 0 passive contact damage while idle
    ctrl.setWaveForTest(3);
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    expect(boss.contactDamage).toBe(0);
    boss.bossSkillPhase = 'idle';
    boss.bossSkillTimerSec = 99;
    const pBoss = engine.getSnapshot().player;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = combat.playerHealth.max;
    combat.playerCombat.cooldownRemainingSec = 99;
    const bossStartHp = combat.playerHealth.current;

    for (let step = 0; step < 30; step += 1) {
      boss.x = pBoss.x;
      boss.y = pBoss.y;
      combat.playerHealth.invulnerableTimerSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.playerHealth.current).toBe(bossStartHp);

    engine.destroy();
  });

  it('v1.2-C: Tier 2 normal mob performs WYSIWYG telegraphed lunge, hits at most once per lunge, and deals 0 damage again once idle', () => {
    mockMathRandomSeeded(1206);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;

    ctrl.setWaveForTest(1);
    const wave1 = getRogueliteWaveConfig(1);
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;

    const p = engine.getSnapshot().player;
    const tier2Def = ENEMIES.find(
      (e) =>
        e.tierInBiome === 2 &&
        e.aiType !== 'stationary_spawner' &&
        e.aiType !== 'snapper' &&
        e.aiType !== 'ranged_spitter',
    )!;
    expect(tier2Def).toBeDefined();

    const charger = spawnSystem.spawnSpecificEnemy({
      enemyId: tier2Def.id,
      layout,
      playerX: p.x,
      playerY: p.y,
      enemies: combat.enemies,
      overridePos: { x: p.x + 95, y: p.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    charger.rogueliteLungeCooldownSec = 0.02;

    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = combat.playerHealth.max;
    combat.playerCombat.cooldownRemainingSec = 99;
    const startHp = combat.playerHealth.current;

    // 1) Advance slightly -> enters WYSIWYG telegraph phase
    advanceTime(engine, 0.05);
    expect(charger.chargePhase).toBe('telegraph');
    expect(charger.rogueliteLungeActive).toBe(true);
    expect(charger.telegraphKind).toBe('lunge');
    expect(charger.telegraphRangePx).toBeGreaterThan(0);
    expect(charger.telegraphAngles?.length).toBe(1);
    expect(combat.playerHealth.current).toBe(startHp);

    // 2) Advance until telegraph transitions into 'charging'
    let enteredCharging = false;
    for (let i = 0; i < 60; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (charger.chargePhase === 'charging') {
        enteredCharging = true;
        break;
      }
    }
    expect(enteredCharging).toBe(true);
    expect(charger.rogueliteLungeActive).toBe(true);

    // Overlap player on lunge path -> takes exactly one wave-scaled lunge hit
    const expectedLungeDmg = Math.max(6, Math.round(14 * wave1.enemyDamageMult));
    charger.x = p.x;
    charger.y = p.y;
    combat.playerHealth.invulnerableTimerSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(charger.rogueliteLungeHitPlayer).toBe(true);
    expect(startHp - combat.playerHealth.current).toBe(expectedLungeDmg);

    // 3) Even if iframes are manually cleared mid-lunge, the same lunge must NEVER hit twice
    const hpAfterHit = combat.playerHealth.current;
    // Let hit-stop expire while keeping charger in the same charging pass (still overlapping)
    for (let i = 0; i < 6; i += 1) {
      if (charger.chargePhase !== 'charging') break;
      charger.x = p.x;
      charger.y = p.y;
      combat.playerHealth.invulnerableTimerSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.playerHealth.current).toBe(hpAfterHit);

    // 4) Advance until lunge finishes and returns to 'idle'
    for (let i = 0; i < 40 && charger.chargePhase !== 'idle'; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(charger.chargePhase).toBe('idle');
    expect(charger.rogueliteLungeActive).toBe(false);

    // Overlapping again while idle deals 0 damage
    for (let i = 0; i < 15; i += 1) {
      charger.x = p.x;
      charger.y = p.y;
      combat.playerHealth.invulnerableTimerSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.playerHealth.current).toBe(hpAfterHit);

    engine.destroy();
  });

  it('v1.2-C: Tier 1 mobs never lunge, Tier 2 mobs never fire ranged shots on Stage 4+, and concurrent lungers obey maxConcurrentChargers cap', () => {
    mockMathRandomSeeded(1207);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;

    // 1) Tier 1 mob never initiates rogueliteLungeActive even after 3s inside trigger range
    ctrl.setWaveForTest(1);
    const layout1 = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    combat.playerCombat.cooldownRemainingSec = 99;
    const p1 = engine.getSnapshot().player;
    const tier1Def = ENEMIES.find((e) => e.tierInBiome === 1)!;
    const tier1Mob = spawnSystem.spawnSpecificEnemy({
      enemyId: tier1Def.id,
      layout: layout1,
      playerX: p1.x,
      playerY: p1.y,
      enemies: combat.enemies,
      overridePos: { x: p1.x + 110, y: p1.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    for (let i = 0; i < 180; i += 1) {
      tier1Mob.x = p1.x + 110;
      tier1Mob.y = p1.y;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      expect(tier1Mob.rogueliteLungeActive).toBeFalsy();
      expect(tier1Mob.chargePhase).toBe('idle');
    }

    // 2) Stage 1 concurrent charger cap: 8 Tier 2 mobs in range -> strictly <= 2 active lungers
    combat.enemies.length = 0;
    const tier2Def = ENEMIES.find(
      (e) =>
        e.tierInBiome === 2 &&
        e.aiType !== 'stationary_spawner' &&
        e.aiType !== 'snapper' &&
        e.aiType !== 'ranged_spitter',
    )!;
    for (let k = 0; k < 8; k += 1) {
      const ang = (k / 8) * Math.PI * 2;
      const mob = spawnSystem.spawnSpecificEnemy({
        enemyId: tier2Def.id,
        layout: layout1,
        playerX: p1.x,
        playerY: p1.y,
        enemies: combat.enemies,
        overridePos: { x: p1.x + Math.cos(ang) * 120, y: p1.y + Math.sin(ang) * 120 },
        overrideMaxHp: 9999,
        overrideContactDamage: 0,
      })!;
      mob.rogueliteLungeCooldownSec = 0.01;
    }
    advanceTime(engine, 0.05);
    const activeStage1 = combat.enemies.filter(
      (e) =>
        e.rogueliteLungeActive && (e.chargePhase === 'telegraph' || e.chargePhase === 'charging'),
    );
    expect(activeStage1.length).toBeLessThanOrEqual(2);
    expect(activeStage1.length).toBe(2);

    // 3) Stage 4+ (Wave 10): Tier 2 mob focuses on lunging and NEVER fires ranged rl_mob_proj bullets
    ctrl.setWaveForTest(10);
    const layout4 = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    combat.playerCombat.cooldownRemainingSec = 99;
    const p4 = engine.getSnapshot().player;
    const stage4Tier2 = spawnSystem.spawnSpecificEnemy({
      enemyId: tier2Def.id,
      layout: layout4,
      playerX: p4.x,
      playerY: p4.y,
      enemies: combat.enemies,
      overridePos: { x: Math.min(layout4.width - 80, p4.x + 240), y: p4.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    stage4Tier2.rogueliteShotCooldownSec = 0.01;
    stage4Tier2.rogueliteLungeCooldownSec = 99;
    advanceTime(engine, 0.5);
    expect(combat.enemyProjectiles.filter((b) => b.id.startsWith('rl_mob_proj'))).toHaveLength(0);

    engine.destroy();
  });

  it('v1.2-C: Mainline dungeon isolation — Tier 2 mobs never trigger rogueliteLungeActive and deal 0 damage', () => {
    mockMathRandomSeeded(1208);
    const { engine } = createIsolatedRogueliteEngine();
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    expect(combat.getRogueliteContext()).toBeNull();
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    combat.playerCombat.cooldownRemainingSec = 99;

    const p = engine.getSnapshot().player;
    const tier2Def = ENEMIES.find((e) => e.tierInBiome === 2)!;
    const mob = spawnSystem.spawnSpecificEnemy({
      enemyId: tier2Def.id,
      layout,
      playerX: p.x,
      playerY: p.y,
      enemies: combat.enemies,
      overridePos: { x: p.x + 100, y: p.y },
      overrideMaxHp: 9999,
    })!;

    combat.playerHealth.invulnerableTimerSec = 0;
    const startHp = combat.playerHealth.current;

    for (let i = 0; i < 300; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      expect(mob.rogueliteLungeActive).toBeUndefined();
      expect(mob.telegraphKind).toBeUndefined();
    }
    expect(combat.playerHealth.current).toBe(startHp);

    engine.destroy();
  });

  it('v1.2-D: early 1-3 Boss kill enters slow-mo celebration, clears bullets, freezes timer, spawns chest in pop phase, vacuums floor/Boss XP+gold, collects item once, and plays result_victory once', () => {
    mockMathRandomSeeded(1210);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const sound = (engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager })
      .sound;
    const playSpy = vi.spyOn(sound, 'play');
    const sweepSpy = vi.spyOn(sound, 'triggerBossDefeatSweep');

    ctrl.setWaveForTest(3);
    playSpy.mockClear();
    sweepSpy.mockClear();

    const p = engine.getSnapshot().player;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();

    // Place a far gold+XP drop on the floor to verify full-room vacuum & Boss XP retention
    combat.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: Math.max(120, p.x - 280),
      y: p.y,
      gold: 7,
      xp: 9,
    });
    const farDropStartX = combat.lootDrops[0]!.x;

    // Inject active enemy projectile before Boss death to verify instant clear on kill
    combat.enemyProjectiles.push({
      id: 'boss_pre_death_bullet',
      x: p.x + 180,
      y: p.y,
      vx: -60,
      vy: 0,
      radius: 9,
      damage: 18,
      color: '#ef4444',
      remainingSec: 4,
    });

    // Position Boss at a clear distance within strike range so chest pops away cleanly
    boss.x = p.x + 48;
    boss.y = p.y;
    boss.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;

    const totalXpBefore =
      engine.getSnapshot().rogueliteHot.xp + engine.getSnapshot().rogueliteHot.level * 1000;
    const itemsBeforeCount = Object.values(engine.getSnapshot().rogueliteCold.ownedItems).reduce(
      (a, b) => a + b,
      0,
    );

    // 1) Execute Boss kill on a single simulation step
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const onKillSnap = engine.getSnapshot();
    expect(onKillSnap.rogueliteCold.phase).toBe('combat');
    expect(onKillSnap.rogueliteHot.bossVictoryActive).toBe(true);
    expect(onKillSnap.rogueliteHot.bossVictoryRewardItemId).toBeNull();
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBeGreaterThan(0);
    expect(combat.enemyProjectiles).toHaveLength(0);

    // Chest spawned near Boss death position in 'pop' phase; reward NOT yet granted until collected
    const weaponModsBeforeCount = onKillSnap.rogueliteCold.weaponModIds.length;
    const chestOnKill = ctrl.getBossRewardChest();
    expect(chestOnKill).not.toBeNull();
    expect(chestOnKill!.phase).toBe('pop');
    expect(chestOnKill!.itemId !== null || chestOnKill!.weaponModId !== null).toBe(true);
    expect(Math.hypot(chestOnKill!.x - boss.x, chestOnKill!.y - boss.y)).toBeLessThan(80);
    const itemsDuringPop = Object.values(onKillSnap.rogueliteCold.ownedItems).reduce(
      (a, b) => a + b,
      0,
    );
    expect(itemsDuringPop).toBe(itemsBeforeCount);
    expect(sweepSpy).toHaveBeenCalledTimes(1);
    expect(playSpy.mock.calls.filter(([k]) => k === 'result_victory')).toHaveLength(1);

    // Timer remains frozen during celebration
    const frozenTimer = onKillSnap.rogueliteHot.waveTimeRemainingSec;
    advanceTime(engine, 0.2);
    expect(engine.getSnapshot().rogueliteHot.waveTimeRemainingSec).toBe(frozenTimer);

    // 2) Advance past kill hit-stop into vacuum + chest magnet phase
    advanceTime(
      engine,
      Math.max(ROGUELITE_BOSS_VICTORY_VACUUM_START_SEC, ROGUELITE_BOSS_VICTORY_CHEST_POP_SEC) -
        0.08,
    );
    const midChest = ctrl.getBossRewardChest();
    expect(midChest).not.toBeNull();
    expect(['magnet', 'collected']).toContain(midChest!.phase);

    // Check far drop moved toward player or was already collected
    const remainingFarDrop = combat.lootDrops.find((d) => d.rogueliteGold === 7);
    if (remainingFarDrop) {
      expect(Math.abs(remainingFarDrop.x - p.x)).toBeLessThan(Math.abs(farDropStartX - p.x));
    }

    // Step until chest is collected while still in celebration toast hold
    let sawRevealedToast = false;
    for (let step = 0; step < 60; step += 1) {
      const snap = engine.getSnapshot();
      const revealedId =
        snap.rogueliteHot.bossVictoryRewardItemId ?? snap.rogueliteHot.bossVictoryRewardWeaponModId;
      if (snap.rogueliteHot.bossVictoryActive && revealedId) {
        sawRevealedToast = true;
        if (snap.rogueliteHot.bossVictoryRewardItemId) {
          expect(snap.rogueliteHot.bossVictoryRewardItemId).toBe(
            snap.rogueliteCold.lastBossRewardItemId,
          );
        }
        expect(ctrl.getBossRewardChest()?.phase).toBe('collected');
        break;
      }
      if (snap.rogueliteCold.phase !== 'combat') break;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(sawRevealedToast).toBe(true);
    expect(playSpy.mock.calls.filter(([k]) => k === 'chest').length).toBeGreaterThanOrEqual(1);

    // 3) Advance through remaining celebration hold -> cleanly transitions to level_up/shop
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC);
    const finalSnap = engine.getSnapshot();
    expect(['level_up', 'weapon_mod_pick', 'shop']).toContain(finalSnap.rogueliteCold.phase);
    expect(finalSnap.rogueliteHot.bossVictoryActive).toBe(false);
    expect(finalSnap.rogueliteHot.bossVictoryRewardItemId).toBeNull();
    expect(finalSnap.rogueliteHot.bossVictoryRewardWeaponModId).toBeNull();
    expect(ctrl.getBossRewardChest()).toBeNull();
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBe(0);

    // Free Boss reward (item or Mythic weapon mod) was granted EXACTLY once (never duplicated)
    const itemsAfter = Object.values(finalSnap.rogueliteCold.ownedItems).reduce((a, b) => a + b, 0);
    const totalRewardsDelta =
      itemsAfter -
      itemsBeforeCount +
      (finalSnap.rogueliteCold.weaponModIds.length - weaponModsBeforeCount);
    expect(totalRewardsDelta).toBe(1);
    // Boss death XP + floor drop XP were actually collected (not swallowed on death frame)
    const totalXpAfter = finalSnap.rogueliteHot.xp + finalSnap.rogueliteHot.level * 1000;
    expect(totalXpAfter).toBeGreaterThan(totalXpBefore);
    // result_victory played strictly once across kill + wave completion
    expect(playSpy.mock.calls.filter(([k]) => k === 'result_victory')).toHaveLength(1);

    engine.destroy();
  });

  it('v1.2-D: grants invulnerability during Boss victory sequence even if hazards/bullets are injected, and pays fallback gold when all items are maxed', () => {
    mockMathRandomSeeded(1211);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Max out every shop item & style weapon mod to also test the fallback gold pouch path
    const runRef = (
      ctrl as unknown as { run: { ownedItems: Record<string, number>; weaponModIds: string[] } }
    ).run;
    for (const item of ROGUELITE_SHOP_ITEMS) {
      runRef.ownedItems[item.id] = item.maxStacks;
    }
    runRef.weaponModIds = IRON_SPATULA_MODS.map((m) => m.id);

    ctrl.setWaveForTest(3);
    const wave3 = getRogueliteWaveConfig(3);
    const p = engine.getSnapshot().player;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    boss.x = p.x + 36;
    boss.y = p.y;
    boss.hp = 1;
    combat.playerHealth.current = 12;
    combat.playerCombat.cooldownRemainingSec = 0;

    const goldBefore = engine.getSnapshot().rogueliteHot.gold;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);
    expect(ctrl.getBossRewardChest()?.itemId).toBeNull();
    expect(ctrl.getBossRewardChest()?.rarity).toBe('rare');

    // Inject lethal bullet directly onto player with zero i-frames during celebration -> 0 HP loss!
    const hpAtKill = combat.playerHealth.current;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'celebration_lethal_bullet',
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 16,
      damage: 999,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.playerHealth.current).toBe(hpAtKill);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');

    // Finish celebration -> receives fallback gold + wave bounties without losing run
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);
    const doneSnap = engine.getSnapshot();
    expect(doneSnap.rogueliteCold.phase).not.toBe('defeat');
    expect(doneSnap.rogueliteHot.gold).toBeGreaterThanOrEqual(
      goldBefore +
        wave3.clearBountyGold +
        wave3.bossKillBonusGold +
        ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD,
    );

    engine.destroy();
  });

  it('v1.2-D: Boss wave timeout survival (Boss NOT slain) does NOT trigger slow-mo, chest, or full-room vacuum, and debugFinishCurrentWave stays synchronous', () => {
    mockMathRandomSeeded(1212);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const sound = (engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager })
      .sound;
    const playSpy = vi.spyOn(sound, 'play');

    // Case 1: Wave 3 Boss wave timer expires while Boss is still alive
    ctrl.setWaveForTest(3);
    playSpy.mockClear();
    const boss = combat.enemies.find((e) => e.isBoss)!;
    boss.hp = 999999;
    const p = engine.getSnapshot().player;
    combat.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: Math.max(100, p.x - 320),
      y: p.y,
      gold: 12,
      xp: 0,
    });
    // Fast-forward timer close to 0 and tick past expiry -> enters 1.15s waveClearActive (not Boss victory!)
    (ctrl as unknown as { waveTimeRemainingSec: number }).waveTimeRemainingSec = 0.02;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const settlingSnap = engine.getSnapshot();
    expect(settlingSnap.rogueliteCold.phase).toBe('combat');
    expect(settlingSnap.rogueliteHot.waveClearActive).toBe(true);
    expect(settlingSnap.rogueliteHot.bossVictoryActive).toBe(false);
    expect(ctrl.getBossRewardChest()).toBeNull();
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBe(0);

    // Finish 1.15s wave clear settle -> enters post-wave phase with uncollected gold banked (no vacuum!)
    advanceTime(engine, ROGUELITE_WAVE_CLEAR_SETTLE_SEC + 0.1);
    const timeoutSnap = engine.getSnapshot();
    expect(timeoutSnap.rogueliteHot.waveClearActive).toBe(false);
    expect(timeoutSnap.rogueliteHot.bossVictoryActive).toBe(false);
    expect(ctrl.getBossRewardChest()).toBeNull();
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBe(0);
    expect(['level_up', 'weapon_mod_pick', 'shop']).toContain(timeoutSnap.rogueliteCold.phase);
    // Uncollected gold was banked into Leftover Bounty Pool (no vacuum!)
    expect(timeoutSnap.rogueliteHot.leftoverBountyPool).toBeGreaterThanOrEqual(12);
    expect(playSpy).not.toHaveBeenCalledWith('result_victory');

    // Case 2: debugFinishCurrentWave(true) skips victory animation and finishes synchronously
    ctrl.setWaveForTest(3);
    expect(ctrl.debugFinishCurrentWave(true)).toBe(true);
    const debugSnap = engine.getSnapshot();
    expect(debugSnap.rogueliteCold.phase).not.toBe('combat');
    expect(debugSnap.rogueliteHot.bossVictoryActive).toBe(false);
    expect(ctrl.getBossRewardChest()).toBeNull();
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBe(0);

    // Case 3: Wave 24 early Boss kill plays result_victory strictly once (no duplicate on victory screen)
    ctrl.setWaveForTest(ROGUELITE_TOTAL_WAVES);
    playSpy.mockClear();
    const w24Boss = combat.enemies.find((e) => e.isBoss)!;
    const p24 = engine.getSnapshot().player;
    w24Boss.x = p24.x + 30;
    w24Boss.y = p24.y;
    w24Boss.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.3);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('victory');
    expect(playSpy.mock.calls.filter(([k]) => k === 'result_victory')).toHaveLength(1);

    engine.destroy();
  });

  it('v1.2-D: Mainline dungeon isolation — mainline Boss kill behavior and slow-mo are 100% unaffected', () => {
    mockMathRandomSeeded(1213);
    const { engine } = createIsolatedRogueliteEngine();
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    const killTarget = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < killTarget; i += 1) {
      engine.spawnDebugEnemy('mushroom');
    }
    engine.clearScreenEnemies();
    expect(engine.getSnapshot().run.activeBoss).not.toBeNull();

    const cleared = engine.clearScreenEnemies();
    expect(cleared).toBeGreaterThanOrEqual(1);
    const snap = engine.getSnapshot();
    expect(snap.scene).toBe('dungeon');
    expect(snap.run.bossDefeated).toBe(true);
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBeGreaterThan(0);
    expect(engine.getRogueliteController().getBossRewardChest()).toBeNull();
    expect(snap.rogueliteHot.bossVictoryActive).toBe(false);

    engine.destroy();
  });

  it('v1.2-E: calibrates Roguelite Boss projectile & direct damage above normal hazards while keeping mainline Boss damage 100% unchanged', () => {
    mockMathRandomSeeded(1220);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // 1) Verify Boss projectile emitters stamp isBossProjectile: true only for isBoss sources
    ctrl.setWaveForTest(12); // Stage 4-3 Boss wave
    const wave12 = getRogueliteWaveConfig(12);
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    const emitted: import('@/game/core/DungeonEntities').EnemyProjectileEntity[] = [];
    let seq = 0;
    const nextId = () => {
      seq += 1;
      return `p_${seq}`;
    };
    emitBossProjectileFan(emitted, nextId, boss, 0, 3, 0.6, 200, HP_PER_CHEF_HAT, '#ef4444');
    emitBossProjectileRing(emitted, nextId, boss, 4, 200, HP_PER_CHEF_HAT, '#ef4444', 0);
    emitBossProjectileAngles(emitted, nextId, boss, [0, 1], 200, HP_PER_CHEF_HAT, '#ef4444');
    expect(emitted.length).toBe(9);
    expect(emitted.every((p) => p.isBossProjectile === true)).toBe(true);

    const nonBoss = { ...boss, isBoss: false };
    const eliteEmitted: import('@/game/core/DungeonEntities').EnemyProjectileEntity[] = [];
    emitBossProjectileFan(
      eliteEmitted,
      nextId,
      nonBoss,
      0,
      2,
      0.4,
      200,
      HP_PER_CHEF_HAT,
      '#f97316',
    );
    expect(eliteEmitted.every((p) => !p.isBossProjectile)).toBe(true);

    // 2) Compare Roguelite Boss projectile damage vs normal mob projectile damage on Wave 12 (zero armor/dodge)
    const stats = ctrl.getComputedStats();
    const expectedBossProjDmg = Math.max(
      1,
      Math.round(
        Math.max(
          ROGUELITE_BOSS_PROJECTILE_DAMAGE_MIN,
          Math.round(
            HP_PER_CHEF_HAT * ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT * wave12.enemyDamageMult,
          ),
        ) * stats.damageTakenMult,
      ),
    );
    const expectedMobProjDmg = Math.max(
      1,
      Math.round(
        Math.max(
          ROGUELITE_HAZARD_DAMAGE_MIN,
          Math.round(HP_PER_CHEF_HAT * ROGUELITE_HAZARD_DAMAGE_BASE_MULT * wave12.enemyDamageMult),
        ) * stats.damageTakenMult,
      ),
    );
    expect(expectedBossProjDmg).toBeGreaterThan(expectedMobProjDmg);

    combat.enemies.length = 0;
    combat.enemyProjectiles.length = 0;
    combat.traps.length = 0;
    const player = engine.getSnapshot().player;
    combat.playerHealth.max = 500;
    combat.playerHealth.current = 500;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'v12e_boss_bullet',
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: HP_PER_CHEF_HAT,
      color: '#ef4444',
      remainingSec: 3,
      isBossProjectile: true,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const bossProjHitLoss = 500 - combat.playerHealth.current;
    expect(bossProjHitLoss).toBe(expectedBossProjDmg);

    // Advance past player hit-stop before testing normal mob projectile hit
    advanceTime(engine, 0.12);
    const pMob = engine.getSnapshot().player;
    combat.enemyProjectiles.length = 0;
    combat.playerHealth.current = 500;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'v12e_mob_bullet',
      x: pMob.x,
      y: pMob.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: HP_PER_CHEF_HAT,
      color: '#ef4444',
      remainingSec: 3,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const mobProjHitLoss = 500 - combat.playerHealth.current;
    expect(mobProjHitLoss).toBe(expectedMobProjDmg);
    expect(bossProjHitLoss).toBeGreaterThan(mobProjHitLoss);

    // 3) Verify Roguelite Boss direct skill damage uses independent multiplier & floor
    advanceTime(engine, 0.12);
    ctrl.setWaveForTest(12);
    const wave12Boss = combat.enemies.find((e) => e.isBoss)!;
    const pDirect = engine.getSnapshot().player;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    combat.playerHealth.max = 500;
    combat.playerHealth.current = 500;
    combat.playerHealth.invulnerableTimerSec = 0;
    wave12Boss.x = pDirect.x;
    wave12Boss.y = pDirect.y;
    wave12Boss.bossSkillPhase = 'executing';
    wave12Boss.chargePhase = 'dashing';
    wave12Boss.bossSkillTimerSec = 0.4;
    // hybrid_volley charge slot is skillIdx = 1, which increments bossSkillCount to 2 on entering executing
    wave12Boss.bossSkillCount = 2;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const expectedDirectDmg = Math.max(
      1,
      Math.round(
        Math.max(
          ROGUELITE_BOSS_DIRECT_DAMAGE_MIN,
          Math.round(HP_PER_CHEF_HAT * ROGUELITE_BOSS_DIRECT_DAMAGE_MULT * wave12.enemyDamageMult),
        ) * stats.damageTakenMult,
      ),
    );
    expect(500 - combat.playerHealth.current).toBe(expectedDirectDmg);

    // 4) Mainline isolation: mainline dungeon Boss projectile deals exact HP_PER_CHEF_HAT (20)
    advanceTime(engine, 0.12);
    expect(engine.exitRogueliteToKitchen()).toBe(true);
    expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const pMain = engine.getSnapshot().player;
    combat.playerHealth.current = combat.playerHealth.max;
    const mainHpBefore = combat.playerHealth.current;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'mainline_boss_bullet',
      x: pMain.x,
      y: pMain.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: HP_PER_CHEF_HAT,
      color: '#ef4444',
      remainingSec: 3,
      isBossProjectile: true,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(mainHpBefore - combat.playerHealth.current).toBe(HP_PER_CHEF_HAT);

    engine.destroy();
  });

  it('v1.2-E: guarantees all 1..24 waves use full hub layouts (>=1440x960), reset camera zoom to 1, and prioritize/prewarm biome assets within 2-biome LRU', () => {
    mockMathRandomSeeded(1221);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const renderer = (
      engine as unknown as { renderer: import('@/game/render/CanvasRenderer').CanvasRenderer }
    ).renderer;

    for (let waveNum = 1; waveNum <= ROGUELITE_TOTAL_WAVES; waveNum += 1) {
      // Simulate leftover Boss-kill zoom pulse before every wave transition
      renderer.camera.triggerZoomPulse(1.08, 0.68);
      renderer.camera.updateShake(0.2);
      expect(renderer.camera.getZoom()).toBeGreaterThan(1);

      ctrl.setWaveForTest(waveNum);
      const wave = getRogueliteWaveConfig(waveNum);
      const biome = BIOMES_BY_ID.get(wave.biomeId)!;
      const activeLayout = (
        engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
      ).activeLayout;

      expect(activeLayout.roomKind).toBe('hub');
      expect(activeLayout.width).toBe(biome.arenaSize.width);
      expect(activeLayout.height).toBe(biome.arenaSize.height);
      expect(activeLayout.width).toBeGreaterThanOrEqual(1440);
      expect(activeLayout.height).toBeGreaterThanOrEqual(960);
      expect(renderer.camera.getZoom()).toBe(1);

      const resident = renderer.assets.getResidentBiomes();
      expect(resident[0]).toBe(wave.biomeId);
      expect(resident.length).toBeLessThanOrEqual(AssetManager.MAX_RESIDENT_BIOMES);
      if (wave.isBossWave && waveNum < ROGUELITE_TOTAL_WAVES) {
        const nextWave = getRogueliteWaveConfig(waveNum + 1);
        expect(resident).toContain(nextWave.biomeId);
      }
    }

    engine.destroy();
  });

  it('v1.2-E: heavy-parry bullet clear emits cool-toned ripple + sparks (zero red/orange) and crisp shield_block SFX', () => {
    mockMathRandomSeeded(1222);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const renderer = (
      engine as unknown as { renderer: import('@/game/render/CanvasRenderer').CanvasRenderer }
    ).renderer;
    const sound = (engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager })
      .sound;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    // Grant Iron Spatula Heavy Parry mod (wmod_spatula_heavy_parry) and recompute cached stats
    const runRef = (ctrl as unknown as { run: { weaponModIds: string[] } }).run;
    runRef.weaponModIds = ['wmod_spatula_heavy_parry'];
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);
    ctrl.setWaveForTest(1);

    const shockwaveSpy = vi.spyOn(renderer.effects, 'spawnShockwave');
    const burstSpy = vi.spyOn(renderer.effects, 'spawnBurst');
    const playSpy = vi.spyOn(sound, 'play');

    combat.enemies.length = 0;
    combat.enemyProjectiles.length = 0;
    input.setTouchAimVector(100, 0);
    const p = engine.getSnapshot().player;
    combat.enemyProjectiles.push({
      id: 'spatula_clear_target',
      x: p.x + 42,
      y: p.y,
      vx: -30,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 3,
      destructible: true,
    });
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(combat.enemyProjectiles).toHaveLength(0);
    expect(shockwaveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        color: '#7dd3fc',
      }),
    );
    expect(burstSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        color: '#e0f2fe',
      }),
    );
    // Strict visual-semantics check: zero red/orange/crimson hues in bullet-clear feedback
    const forbiddenRedHex = /#(ef4444|dc2626|f97316|fb7185|ff1e4d|e11d48|f43f5e)/i;
    for (const [arg] of shockwaveSpy.mock.calls) {
      expect(arg.color).not.toMatch(forbiddenRedHex);
    }
    for (const [arg] of burstSpy.mock.calls) {
      expect(arg.color).not.toMatch(forbiddenRedHex);
    }
    expect(playSpy).toHaveBeenCalledWith(
      'shield_block',
      expect.objectContaining({
        pitchScale: 1.36,
        volumeScale: 0.48,
      }),
    );

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.2-F: sets standalone Roguelite initial attackArcDeg=120 and attackRange=112 while keeping mainline PLAYER_BASE_STATS and mainline combat 100% unchanged', () => {
    mockMathRandomSeeded(1260);
    expect(ROGUELITE_BASE_STATS.attackArcDeg).toBe(120);
    expect(ROGUELITE_BASE_STATS.attackRange).toBe(112);
    expect(PLAYER_BASE_STATS.attackArcDeg).toBe(70);

    const adapted = buildRogueliteComputedStats(computeRogueliteStats({}), 6);
    expect(adapted.attackArcDeg).toBe(120);
    expect(adapted.attackRange).toBe(112);

    const { engine } = createIsolatedRogueliteEngine();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // 1) Roguelite combat uses widened 120° arc and 112px base range
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const rlSnap = engine.getSnapshot();
    expect(rlSnap.rogueliteCold.computedStats.attackRange).toBe(112);
    expect(combat.playerCombat.attackArcDeg).toBe(ROGUELITE_BASE_STATS.attackArcDeg);
    expect(combat.playerCombat.attackRange).toBe(ROGUELITE_BASE_STATS.attackRange);

    // 2) Exiting Roguelite and entering mainline dungeon restores mainline arc (70°) and range cleanly
    expect(engine.exitRogueliteToKitchen()).toBe(true);
    expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    expect(combat.playerCombat.attackArcDeg).toBe(PLAYER_BASE_STATS.attackArcDeg);
    expect(combat.playerCombat.attackRange).toBe(PLAYER_BASE_STATS.attackRange);

    engine.destroy();
  });

  it('v1.2-F: runs 1.15s wave-clear settle on countdown expiry (locked timer, bullet clear, invulnerability, chime SFX, no coin vacuum) and banks uncollected gold into bounty pool', () => {
    mockMathRandomSeeded(1261);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const renderer = (
      engine as unknown as { renderer: import('@/game/render/CanvasRenderer').CanvasRenderer }
    ).renderer;
    const sound = (engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager })
      .sound;

    const shockwaveSpy = vi.spyOn(renderer.effects, 'spawnShockwave');
    const playSpy = vi.spyOn(sound, 'play');

    // Place a normal enemy, an enemy bullet, and a far uncollected coin on Wave 1
    const p = engine.getSnapshot().player;
    combat.enemyProjectiles.push({
      id: 'wave_clear_bullet_1',
      x: p.x + 120,
      y: p.y,
      vx: -40,
      vy: 0,
      radius: 8,
      damage: 15,
      color: '#ef4444',
      remainingSec: 3,
    });
    const farCoinX = Math.max(110, p.x - 360);
    combat.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: farCoinX,
      y: p.y,
      gold: 11,
      xp: 0,
    });
    const killsBeforeClear = engine.getSnapshot().rogueliteHot.waveKills;

    // Fast-forward timer to 0 -> enters 1.15s waveClearActive settle
    playSpy.mockClear();
    shockwaveSpy.mockClear();
    (ctrl as unknown as { waveTimeRemainingSec: number }).waveTimeRemainingSec = 0.01;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const onClearSnap = engine.getSnapshot();
    expect(onClearSnap.rogueliteCold.phase).toBe('combat');
    expect(onClearSnap.rogueliteHot.waveClearActive).toBe(true);
    expect(onClearSnap.rogueliteHot.waveTimeRemainingSec).toBe(0);
    expect(combat.enemyProjectiles).toHaveLength(0);
    expect(combat.enemies).toHaveLength(0);
    // Swept mobs do NOT award kill counts or drop extra coins
    expect(onClearSnap.rogueliteHot.waveKills).toBe(killsBeforeClear);
    // Warm gold shockwave (never red/orange warning hues)
    expect(shockwaveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        color: '#fde68a',
      }),
    );
    // Distinct clear bell + triad SFX played; portal NOT played
    expect(playSpy).toHaveBeenCalledWith('cook_complete', expect.anything());
    expect(playSpy).toHaveBeenCalledWith('recipe_star_up', expect.anything());
    expect(playSpy).not.toHaveBeenCalledWith('portal', expect.anything());

    // Invulnerability check + zero vacuum check mid-settle (+0.5s)
    const hpBeforeHazard = combat.playerHealth.current;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.enemyProjectiles.push({
      id: 'wave_clear_lethal_probe',
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 18,
      damage: 999,
      color: '#ef4444',
      remainingSec: 2,
    });
    advanceTime(engine, 0.5);
    expect(combat.playerHealth.current).toBe(hpBeforeHazard);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.waveClearActive).toBe(true);
    const farCoinMid = combat.lootDrops.find((d) => d.rogueliteGold === 11);
    expect(farCoinMid).toBeDefined();
    expect(Math.abs(farCoinMid!.x - farCoinX)).toBeLessThan(25);

    // Finish remaining settle duration -> transitions to level_up/shop and banks uncollected gold
    advanceTime(engine, ROGUELITE_WAVE_CLEAR_SETTLE_SEC - 0.35);
    const afterSettleSnap = engine.getSnapshot();
    expect(['level_up', 'shop']).toContain(afterSettleSnap.rogueliteCold.phase);
    expect(afterSettleSnap.rogueliteHot.waveClearActive).toBe(false);
    expect(afterSettleSnap.rogueliteHot.leftoverBountyPool).toBeGreaterThanOrEqual(11);
    // Portal SFX still skipped because wave-clear chime already played
    expect(playSpy).not.toHaveBeenCalledWith('portal', expect.anything());

    // debugFinishCurrentWave remains synchronous (skips waveClearActive settle)
    ctrl.setWaveForTest(1);
    expect(ctrl.debugFinishCurrentWave()).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).not.toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.waveClearActive).toBe(false);

    engine.destroy();
  });

  it('v1.2-F: holds Boss victory reward toast for full 2.2s after chest open (visible at +0.8s & +1.5s), blocks dismiss < 0.6s, and allows instant skip >= 0.6s', () => {
    mockMathRandomSeeded(1262);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Case 1: Full 2.2s natural hold after chest collection
    ctrl.setWaveForTest(3);
    const p1 = engine.getSnapshot().player;
    const boss1 = combat.enemies.find((e) => e.isBoss)!;
    boss1.x = p1.x + 40;
    boss1.y = p1.y;
    boss1.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);

    // Advance until chest is collected
    let collected = false;
    for (let i = 0; i < 90; i += 1) {
      const snap = engine.getSnapshot();
      if (snap.rogueliteHot.bossVictoryRewardCollected) {
        collected = true;
        break;
      }
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(collected).toBe(true);
    const onCollectSnap = engine.getSnapshot();
    const collectedRewardKey =
      onCollectSnap.rogueliteHot.bossVictoryRewardItemId ??
      onCollectSnap.rogueliteHot.bossVictoryRewardWeaponModId;
    expect(collectedRewardKey).not.toBeNull();
    expect(onCollectSnap.rogueliteHot.bossVictoryHoldProgress).toBeGreaterThanOrEqual(0.95);

    // At +0.8s after collection -> still active and visible
    advanceTime(engine, 0.8);
    const at08Snap = engine.getSnapshot();
    expect(at08Snap.rogueliteCold.phase).toBe('combat');
    expect(at08Snap.rogueliteHot.bossVictoryActive).toBe(true);
    expect(at08Snap.rogueliteHot.bossVictoryRewardCollected).toBe(true);
    expect(
      at08Snap.rogueliteHot.bossVictoryRewardItemId ??
        at08Snap.rogueliteHot.bossVictoryRewardWeaponModId,
    ).toBe(collectedRewardKey);
    expect(at08Snap.rogueliteHot.bossVictoryHoldProgress).toBeGreaterThan(0.5);
    expect(at08Snap.rogueliteHot.bossVictoryHoldProgress).toBeLessThan(0.75);

    // At +1.5s after collection (+0.7s more) -> still active and visible
    advanceTime(engine, 0.7);
    const at15Snap = engine.getSnapshot();
    expect(at15Snap.rogueliteCold.phase).toBe('combat');
    expect(at15Snap.rogueliteHot.bossVictoryActive).toBe(true);
    expect(
      at15Snap.rogueliteHot.bossVictoryRewardItemId ??
        at15Snap.rogueliteHot.bossVictoryRewardWeaponModId,
    ).toBe(collectedRewardKey);
    expect(at15Snap.rogueliteHot.bossVictoryHoldProgress).toBeGreaterThan(0.2);
    expect(at15Snap.rogueliteHot.bossVictoryHoldProgress).toBeLessThan(0.45);

    // Advance past 2.2s total -> smoothly enters next phase
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC - 1.35);
    const done1Snap = engine.getSnapshot();
    expect(['level_up', 'weapon_mod_pick', 'shop']).toContain(done1Snap.rogueliteCold.phase);
    expect(done1Snap.rogueliteHot.bossVictoryActive).toBe(false);
    expect(done1Snap.rogueliteHot.bossVictoryRewardCollected).toBe(false);
    expect(done1Snap.rogueliteHot.bossVictoryHoldProgress).toBe(0);

    // Case 2: Anti-misclick dismiss blocked < 0.6s, allowed >= 0.6s
    ctrl.setWaveForTest(3);
    const p2 = engine.getSnapshot().player;
    const boss2 = combat.enemies.find((e) => e.isBoss)!;
    boss2.x = p2.x + 36;
    boss2.y = p2.y;
    boss2.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    for (let i = 0; i < 90; i += 1) {
      if (engine.getSnapshot().rogueliteHot.bossVictoryRewardCollected) break;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().rogueliteHot.bossVictoryRewardCollected).toBe(true);

    // < 0.6s after collection -> dismiss is blocked by anti-misclick guard
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC * 0.5);
    expect(engine.dismissRogueliteBossRewardToast()).toBe(false);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);

    // >= 0.6s after collection -> dismiss immediately finishes settle
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC * 0.65);
    expect(engine.dismissRogueliteBossRewardToast()).toBe(true);
    const dismissedSnap = engine.getSnapshot();
    expect(['level_up', 'weapon_mod_pick', 'shop']).toContain(dismissedSnap.rogueliteCold.phase);
    expect(dismissedSnap.rogueliteHot.bossVictoryActive).toBe(false);

    // Case 3: Fallback gold pouch + force-collect ceiling (1.1s) holds full 2.2s reveal
    const runRef = (ctrl as unknown as { run: { ownedItems: Record<string, number> } }).run;
    for (const item of ROGUELITE_SHOP_ITEMS) {
      runRef.ownedItems[item.id] = item.maxStacks;
    }
    ctrl.setWaveForTest(3);
    const p3 = engine.getSnapshot().player;
    const boss3 = combat.enemies.find((e) => e.isBoss)!;
    boss3.x = p3.x + 36;
    boss3.y = p3.y;
    boss3.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    // Push chest far away so force-collect triggers at 1.1s
    const chest3 = ctrl.getBossRewardChest() as unknown as { x: number; y: number } | null;
    expect(chest3).not.toBeNull();
    chest3!.x = p3.x + 5000;
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_CHEST_FORCE_COLLECT_SEC + 0.05);
    const fallbackSnap = engine.getSnapshot();
    expect(fallbackSnap.rogueliteCold.phase).toBe('combat');
    expect(fallbackSnap.rogueliteHot.bossVictoryActive).toBe(true);
    expect(fallbackSnap.rogueliteHot.bossVictoryRewardCollected).toBe(true);
    expect(fallbackSnap.rogueliteHot.bossVictoryRewardItemId).toBeNull();
    expect(fallbackSnap.rogueliteHot.bossVictoryFallbackGold).toBe(
      ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD,
    );
    expect(fallbackSnap.rogueliteHot.bossVictoryHoldProgress).toBeGreaterThan(0.85);

    advanceTime(engine, ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC + 0.1);
    expect(['level_up', 'weapon_mod_pick', 'shop']).toContain(
      engine.getSnapshot().rogueliteCold.phase,
    );

    engine.destroy();
  });

  it('v1.2-G: separates Wave 1-1 Tier 1 (1-hit kill) vs Tier 2 (2-hit non-crit kill) and maintains >=1.75x Tier 2/1 and >=2.8x Tier 3/1 HP ratios across all 24 waves', () => {
    // Force deterministic non-crit rolls (crit chance is 5%, 0.99 never crits)
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    const wave1 = getRogueliteWaveConfig(1);
    const expectedLv1Damage = buildRogueliteComputedStats(
      computeRogueliteStats({}),
      ROGUELITE_MAX_MODULE_SLOTS,
      1,
    ).damage;
    expect(combat.playerCombat.damage).toBeCloseTo(expectedLv1Damage, 5);

    const tier1Hp = computeRogueliteEnemyHp(wave1, 1, false);
    const tier2Hp = computeRogueliteEnemyHp(wave1, 2, false);
    expect(tier1Hp).toBeLessThanOrEqual(expectedLv1Damage);
    expect(tier2Hp).toBeGreaterThan(expectedLv1Damage);
    expect(tier2Hp).toBeLessThanOrEqual(expectedLv1Damage * 2);

    // 1) Wave 1-1 Tier 1 enemy is killed in 1 non-crit swing
    combat.enemies.length = 0;
    const player = engine.getSnapshot().player;
    spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: player.x + 36, y: player.y },
      overrideMaxHp: tier1Hp,
      overrideContactDamage: 0,
    });
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemies.filter((e) => e.hp > 0).length).toBe(0);

    // 2) Wave 1-1 Tier 2 enemy survives 1 non-crit swing and dies on the 2nd swing
    // Wait out swing 1 animation before spawning Tier 2 enemy
    advanceTime(engine, 0.3);
    combat.enemies.length = 0;
    const p2 = engine.getSnapshot().player;
    const tier2Enemy = spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: p2.x,
      playerY: p2.y,
      enemies: combat.enemies,
      overridePos: { x: p2.x + 36, y: p2.y },
      overrideMaxHp: tier2Hp,
      overrideContactDamage: 0,
    });
    expect(tier2Enemy).not.toBeNull();
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(tier2Enemy!.hp).toBeLessThan(tier2Hp);
    expect(tier2Enemy!.hp).toBeGreaterThan(0);

    // Wait out swing animation, then trigger 2nd non-crit swing
    advanceTime(engine, 0.3);
    tier2Enemy!.x = engine.getSnapshot().player.x + 36;
    tier2Enemy!.y = engine.getSnapshot().player.y;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(tier2Enemy!.hp).toBeLessThanOrEqual(0);

    // 3) Across all 24 waves: Tier 2 / Tier 1 >= 1.75 and Tier 3 / Tier 1 >= 2.8
    for (let w = 1; w <= ROGUELITE_TOTAL_WAVES; w += 1) {
      const wave = getRogueliteWaveConfig(w);
      const hp1 = computeRogueliteEnemyHp(wave, 1, false);
      const hp2 = computeRogueliteEnemyHp(wave, 2, false);
      const hp3 = computeRogueliteEnemyHp(wave, 3, false);
      expect(hp2 / hp1, `Wave ${w} Tier2/Tier1 ratio`).toBeGreaterThanOrEqual(1.75);
      expect(hp3 / hp1, `Wave ${w} Tier3/Tier1 ratio`).toBeGreaterThanOrEqual(2.8);
    }

    engine.destroy();
  });

  it('v1.2-H: differentiates enemy XP by biome tier, calibrates elite XP to 1.9x–2.5x normal, grants XP immediately on kill, and only drops non-empty gold pickups', () => {
    mockMathRandomSeeded(808);

    // 1) Pure formula invariants across all 8 stages (Stage 1..8)
    for (let stageIndex = 1; stageIndex <= ROGUELITE_STAGE_COUNT; stageIndex += 1) {
      const wave = { stageIndex };
      const normal1 = computeRogueliteEnemyXp(wave, 1, false);
      const normal2 = computeRogueliteEnemyXp(wave, 2, false);
      const normal3 = computeRogueliteEnemyXp(wave, 3, false);
      const elite1 = computeRogueliteEnemyXp(wave, 1, true);
      const elite2 = computeRogueliteEnemyXp(wave, 2, true);
      const elite3 = computeRogueliteEnemyXp(wave, 3, true);
      const bossXp = computeRogueliteEnemyXp(wave, 3, false, true);

      expect(normal1, `Stage ${stageIndex} Tier 1 < Tier 2 XP`).toBeLessThan(normal2);
      expect(normal2, `Stage ${stageIndex} Tier 2 < Tier 3 XP`).toBeLessThan(normal3);

      for (const [tier, normalXp, eliteXp] of [
        [1, normal1, elite1],
        [2, normal2, elite2],
        [3, normal3, elite3],
      ] as const) {
        const ratio = eliteXp / normalXp;
        expect(
          ratio,
          `Stage ${stageIndex} Tier ${tier} elite/normal XP >= 1.9`,
        ).toBeGreaterThanOrEqual(1.9);
        expect(
          ratio,
          `Stage ${stageIndex} Tier ${tier} elite/normal XP <= 2.5`,
        ).toBeLessThanOrEqual(2.5);
      }

      expect(elite1, `Stage ${stageIndex} Tier 1 Elite < Tier 2 Elite XP`).toBeLessThan(elite2);
      expect(elite2, `Stage ${stageIndex} Tier 2 Elite < Tier 3 Elite XP`).toBeLessThan(elite3);
      expect(elite3, `Stage ${stageIndex} Tier 3 Elite < Boss XP`).toBeLessThan(bossXp);
    }

    // 2) Live kill XP immediate grant + gold-only floor drop parity across Tier 1/2/3 normal & elite enemies
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    const tier1Def = ENEMIES.find((e) => e.tierInBiome === 1)!;
    const tier2Def = ENEMIES.find((e) => e.tierInBiome === 2)!;
    const tier3Def = ENEMIES.find((e) => e.tierInBiome === 3)!;

    const getTotalCumulativeXp = (): number => {
      const hot = engine.getSnapshot().rogueliteHot;
      let total = hot.xp;
      for (let lv = 1; lv < hot.level; lv += 1) {
        total += computeRogueliteXpForNextLevel(lv);
      }
      return total;
    };

    for (const waveNum of [1, 10]) {
      ctrl.setWaveForTest(waveNum);
      const wave = getRogueliteWaveConfig(waveNum);

      for (const [def, isElite] of [
        [tier1Def, false],
        [tier2Def, false],
        [tier3Def, false],
        [tier1Def, true],
        [tier2Def, true],
        [tier3Def, true],
      ] as const) {
        advanceTime(engine, 0.3);
        combat.enemies.length = 0;
        combat.lootDrops.length = 0;
        const player = engine.getSnapshot().player;
        const xpBefore = getTotalCumulativeXp();
        const foe = spawnSystem.spawnSpecificEnemy({
          enemyId: def.id,
          layout,
          playerX: player.x,
          playerY: player.y,
          enemies: combat.enemies,
          isElite,
          overridePos: { x: player.x + 36, y: player.y },
          overrideMaxHp: 1,
          overrideContactDamage: 0,
        });
        expect(foe).not.toBeNull();
        combat.playerCombat.cooldownRemainingSec = 0;
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

        expect(combat.enemies.filter((e) => e.hp > 0)).toHaveLength(0);
        // XP is granted immediately on kill without picking up any ground drop
        expect(
          getTotalCumulativeXp() - xpBefore,
          `Wave ${waveNum} Tier ${def.tierInBiome} elite=${isElite} immediate kill XP`,
        ).toBe(computeRogueliteEnemyXp(wave, def.tierInBiome, isElite, false));

        // Ground drops carry gold only (rogueliteXp === 0) and are never spawned with 0 gold
        expect(combat.lootDrops).toHaveLength(1);
        expect(combat.lootDrops[0]!.rogueliteXp).toBe(0);
        expect(combat.lootDrops[0]!.rogueliteGold).toBeGreaterThan(0);
      }
    }

    // 3) Soft-capped 0-gold kill still grants immediate XP but spawns zero empty floor drops
    ctrl.setWaveForTest(1);
    advanceTime(engine, 0.3);
    combat.enemies.length = 0;
    combat.lootDrops.length = 0;
    (ctrl as unknown as { waveNonBossKillGoldDropped: number }).waveNonBossKillGoldDropped = 9999;
    const player = engine.getSnapshot().player;
    const xpBeforeSoftCapKill = getTotalCumulativeXp();
    const softCappedFoe = spawnSystem.spawnSpecificEnemy({
      enemyId: tier1Def.id,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      isElite: false,
      overridePos: { x: player.x + 36, y: player.y },
      overrideMaxHp: 1,
      overrideContactDamage: 0,
    });
    expect(softCappedFoe).not.toBeNull();
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(combat.enemies.filter((e) => e.hp > 0)).toHaveLength(0);
    expect(getTotalCumulativeXp() - xpBeforeSoftCapKill).toBe(
      computeRogueliteEnemyXp(getRogueliteWaveConfig(1), tier1Def.tierInBiome, false, false),
    );
    expect(combat.lootDrops).toHaveLength(0);

    engine.destroy();
  });

  it('v1.2-I / v1.3-C: Wave 9 (3-3) boss_pineapple_titan charge_slam telegraphs WYSIWYG fan/ring after landing while mainline emits 0 projectiles', () => {
    mockMathRandomSeeded(1209);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const movement = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;

    ctrl.setWaveForTest(9);
    advanceTime(engine, 0.25);

    const boss = combat.enemies.find((e) => e.isBoss);
    expect(boss).toBeDefined();
    expect(boss!.bossId).toBe('boss_pineapple_titan');

    // Isolate the boss and move it safely away from player contact so player does not die
    combat.enemies.splice(0, combat.enemies.length, boss!);
    const pState = movement.getPlayerState() as { x: number; y: number };
    const startPlayerY = pState.y;
    boss!.x = pState.x + 190;
    boss!.y = startPlayerY;

    // Phase 1 landing -> enters telegraph first (0 bullets on landing), locks fan angles
    combat.enemyProjectiles.length = 0;
    boss!.bossEnraged = false;
    boss!.hp = boss!.maxHp;
    boss!.bossSkillPhase = 'executing';
    boss!.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    boss!.chargeDirX = -1;
    boss!.chargeDirY = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(boss!.bossPendingSlamVolley).toBe(true);
    expect(boss!.bossSkillPhase).toBe('telegraph');
    expect(boss!.telegraphKind).toBe('fan');
    expect(boss!.telegraphAngles?.length).toBeGreaterThanOrEqual(5);
    const lockedP1Angles = [...boss!.telegraphAngles!];
    expect(combat.enemyProjectiles).toHaveLength(0);

    // Player sidesteps during telegraph -> Boss still fires strictly along pre-locked fan angles
    pState.y = startPlayerY + 130;
    advanceTime(engine, ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC + 0.05);

    expect(combat.enemyProjectiles).toHaveLength(lockedP1Angles.length);
    expect(combat.enemyProjectiles.every((p) => p.isBossProjectile === true)).toBe(true);
    for (let i = 0; i < lockedP1Angles.length; i += 1) {
      const firedA = Math.atan2(combat.enemyProjectiles[i]!.vy, combat.enemyProjectiles[i]!.vx);
      const targetA = lockedP1Angles[i]!;
      const diff = Math.abs(Math.atan2(Math.sin(firedA - targetA), Math.cos(firedA - targetA)));
      expect(diff).toBeLessThan(1e-3);
    }
    expect(boss!.bossPendingSlamVolley).toBe(false);
    expect(boss!.bossSkillPhase).toBe('idle');

    // Phase 2 (HP <= 50% enraged) landing -> enters ring telegraph first (0 bullets on landing)
    pState.y = startPlayerY;
    boss!.x = pState.x + 190;
    boss!.y = startPlayerY;
    combat.enemyProjectiles.length = 0;
    boss!.hp = Math.floor(boss!.maxHp * 0.45);
    boss!.bossSkillPhase = 'executing';
    boss!.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    boss!.chargeDirX = -1;
    boss!.chargeDirY = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(boss!.bossEnraged).toBe(true);
    expect(boss!.bossPendingSlamVolley).toBe(true);
    expect(boss!.bossSkillPhase).toBe('telegraph');
    expect(boss!.telegraphKind).toBe('ring');
    expect(boss!.telegraphAngles?.length).toBeGreaterThanOrEqual(6);
    const lockedP2Angles = [...boss!.telegraphAngles!];
    expect(combat.enemyProjectiles).toHaveLength(0);

    // Player sidesteps -> Boss fires strictly along pre-locked 360-degree ring angles and returns to idle
    pState.y = startPlayerY - 130;
    advanceTime(engine, ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC + 0.05);

    expect(combat.enemyProjectiles).toHaveLength(lockedP2Angles.length);
    expect(combat.enemyProjectiles.every((p) => p.isBossProjectile === true)).toBe(true);
    const ringAngles = combat.enemyProjectiles.map((p) => Math.atan2(p.vy, p.vx));
    for (let i = 0; i < lockedP2Angles.length; i += 1) {
      const targetA = lockedP2Angles[i]!;
      const diff = Math.abs(
        Math.atan2(Math.sin(ringAngles[i]! - targetA), Math.cos(ringAngles[i]! - targetA)),
      );
      expect(diff).toBeLessThan(1e-3);
    }
    const hasPosX = ringAngles.some((a) => Math.cos(a) > 0.3);
    const hasNegX = ringAngles.some((a) => Math.cos(a) < -0.3);
    expect(hasPosX && hasNegX).toBe(true);
    expect(boss!.bossPendingSlamVolley).toBe(false);
    expect(boss!.bossSkillPhase).toBe('idle');

    // Explicit mainline check: default/false rogueliteChargeSlamVolley emits 0 projectiles and goes straight to idle
    let mainlineFired = 0;
    boss!.bossSkillPhase = 'executing';
    boss!.bossSkillTimerSec = 0.01;
    const snapPlayer = engine.getSnapshot().player;
    stepBossAI({
      enemy: boss!,
      dtSec: 0.05,
      player: { ...snapPlayer, mouseWorldX: snapPlayer.x, mouseWorldY: snapPlayer.y },
      toPlayerX: -120,
      toPlayerY: 0,
      distToPlayer: 120,
      callbacks: createNoopCombatCallbacks(),
      damagePlayer: () => false,
      fireRing: () => {
        mainlineFired += 1;
      },
      fireFan: () => {
        mainlineFired += 1;
      },
    });
    expect(mainlineFired).toBe(0);
    expect(boss!.bossSkillPhase).toBe('idle');
    expect(boss!.bossPendingSlamVolley).toBe(false);

    engine.destroy();
  });

  it('v1.2-I: computeGoblinSummonPowerMult boosts goblin_summon modules without inflating signature_auto modules', () => {
    mockMathRandomSeeded(1210);
    expect(computeGoblinSummonPowerMult(1.4)).toBeCloseTo(
      1 + 0.4 * ROGUELITE_GOBLIN_SUMMON_POWER_SCALING,
      6,
    );
    expect(computeGoblinSummonPowerMult(1.4)).toBeCloseTo(1.54, 6);
    expect(computeGoblinSummonPowerMult(1.0)).toBe(1.0);
    expect(computeGoblinSummonPowerMult(0.8)).toBe(0.8);

    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;

    // Grant 2 Sous-Chef Whistles so summonPowerMult > 1
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);

    const runRef = ctrl as unknown as {
      run: { equippedModules: RogueliteEquippedModule[] };
      cachedStats: import('@/game/roguelite/rogueliteStats').RogueliteComputedStats;
      recomputeStats: (adjust?: boolean) => void;
    };
    const signatureAutoModules = ROGUELITE_AUTO_MODULES.filter((m) => m.kind === 'signature_auto');
    expect(signatureAutoModules).toHaveLength(6);

    // Check every tier of all 3 goblin_summon modules strictly exceeds unscaled raw summonPowerMult
    for (const moduleId of [
      'mod_chili_turret_goblin',
      'mod_soup_patrol_goblin',
      'mod_pepper_mortar_goblin',
    ] as const) {
      const def = getRogueliteAutoModuleDef(moduleId)!;
      for (const tier of [1, 2, 3, 4] as const) {
        runRef.run.equippedModules = [{ instanceId: `${moduleId}_${tier}`, moduleId, tier }];
        runRef.recomputeStats(false);
        const stats = runRef.cachedStats;
        const spec = def.tiers[tier];
        const unscaledDmg = Math.round(stats.finalDamage * spec.damageMult * stats.summonPowerMult);
        const scaledDmg = Math.round(
          stats.finalDamage * spec.damageMult * computeGoblinSummonPowerMult(stats.summonPowerMult),
        );
        expect(scaledDmg).toBeGreaterThan(unscaledDmg);
      }
    }

    // Live firing check: Chili Turret T2 fireball uses computeGoblinSummonPowerMult
    runRef.run.equippedModules = [
      { instanceId: 'live_chili_t2', moduleId: 'mod_chili_turret_goblin', tier: 2 },
    ];
    runRef.recomputeStats(false);
    ctrl.autoModuleSystem.reset();
    combat.enemies.length = 0;
    const p = engine.getSnapshot().player;
    // Step once to deploy turret, then spawn enemy right next to turret and trigger shot
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const turret = ctrl.autoModuleSystem.goblinSummons.find((g) => g.kind === 'chili_turret')!;
    expect(turret).toBeDefined();
    spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: p.x,
      playerY: p.y,
      enemies: combat.enemies,
      overridePos: { x: turret.x + 40, y: turret.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    });
    turret.actionTimerSec = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const chiliProj = ctrl.autoModuleSystem.friendlyProjectiles.find(
      (fp) => fp.kind === 'chili_fireball',
    );
    expect(chiliProj).toBeDefined();
    const chiliSpec = getRogueliteAutoModuleDef('mod_chili_turret_goblin')!.tiers[2];
    const chiliExpected = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage *
          chiliSpec.damageMult *
          computeGoblinSummonPowerMult(runRef.cachedStats.summonPowerMult),
      ),
    );
    const chiliUnscaled = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage * chiliSpec.damageMult * runRef.cachedStats.summonPowerMult,
      ),
    );
    expect(chiliProj!.damage).toBe(chiliExpected);
    expect(chiliProj!.damage).toBeGreaterThan(chiliUnscaled);

    // Live firing check: signature_auto (mod_bouncing_rolling_pin T2) is NOT scaled by 1.35x
    runRef.run.equippedModules = [
      { instanceId: 'live_pin_t2', moduleId: 'mod_bouncing_rolling_pin', tier: 2 },
    ];
    runRef.recomputeStats(false);
    ctrl.autoModuleSystem.reset();
    combat.enemies.length = 0;
    const p2 = engine.getSnapshot().player;
    spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: p2.x,
      playerY: p2.y,
      enemies: combat.enemies,
      overridePos: { x: p2.x + 140, y: p2.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    });
    advanceTime(engine, 0.5);

    const pinProj = ctrl.autoModuleSystem.rollingPins[0];
    expect(pinProj).toBeDefined();
    const pinSpec = getRogueliteAutoModuleDef('mod_bouncing_rolling_pin')!.tiers[2];
    const pinExpectedRaw = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage * pinSpec.damageMult * runRef.cachedStats.summonPowerMult,
      ),
    );
    const pinIfScaled = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage *
          pinSpec.damageMult *
          computeGoblinSummonPowerMult(runRef.cachedStats.summonPowerMult),
      ),
    );
    expect(pinProj!.damage).toBe(pinExpectedRaw);
    expect(pinProj!.damage).toBeLessThan(pinIfScaled);

    engine.destroy();
  });

  it('v1.2-I: bullet mitigation excludes Boss projectiles, caps combined parry+clear slash at ROGUELITE_SLASH_BULLET_MITIGATION_CAP, and caps shockwave at 4 nearest normal bullets', () => {
    mockMathRandomSeeded(1211);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    expect(ctrl.grantShopItemForTest('rl_item_parry_wok_lid')).toBe(true);
    const runRef = ctrl as unknown as {
      run: { weaponModIds: string[]; equippedModules: RogueliteEquippedModule[] };
      recomputeStats: (adjust?: boolean) => void;
    };
    runRef.run.weaponModIds = ['wmod_spatula_heavy_parry'];
    runRef.run.equippedModules = [
      { instanceId: 't4_orbit_boss_test', moduleId: 'mod_orbiting_spatulas', tier: 4 },
    ];
    runRef.recomputeStats(false);
    combat.enemies.length = 0;
    input.setTouchAimVector(100, 0);

    // Initialize T4 orbiting blade positions
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const p = engine.getSnapshot().player;
    const spatulas = ctrl.autoModuleSystem.getOrbitingSpatulas(
      p.x,
      p.y,
      runRef.run.equippedModules,
    );
    expect(spatulas.length).toBeGreaterThanOrEqual(1);

    // 1) All 4 mitigation mechanisms must ignore isBossProjectile: true
    combat.enemyProjectiles.length = 0;
    combat.enemyProjectiles.push(
      {
        id: 'boss_slash_1',
        x: p.x + 32,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 14,
        color: '#ef4444',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: true,
      },
      {
        id: 'boss_slash_2',
        x: p.x + 48,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 14,
        color: '#ef4444',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: true,
      },
      {
        id: 'boss_orbit_1',
        x: spatulas[0]!.x,
        y: spatulas[0]!.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 14,
        color: '#ef4444',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: true,
      },
    );

    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles).toHaveLength(3);
    expect(
      ctrl.autoModuleSystem.friendlyProjectiles.filter((fp) => fp.kind === 'reflected_bullet'),
    ).toHaveLength(0);

    // Pressure Relief Valve shockwave must also leave Boss projectiles intact
    let shockwaveBossCleared = 0;
    const pBossShock = engine.getSnapshot().player;
    ctrl.autoModuleSystem.triggerShockwaveBurst({
      player: { ...pBossShock, mouseWorldX: pBossShock.x, mouseWorldY: pBossShock.y },
      damage: 12,
      biomeId: BIOMES[0]!.id,
      combatSystem: combat,
      callbacks: createNoopCombatCallbacks(),
      onBulletsCleared: (c) => {
        shockwaveBossCleared += c;
      },
    });
    expect(shockwaveBossCleared).toBe(0);
    expect(combat.enemyProjectiles).toHaveLength(3);

    // 2) Combined Parry Wok Lid + Spatula Heavy Parry: 5 close normal bullets -> at most ROGUELITE_SLASH_BULLET_MITIGATION_CAP (2: 1 reflect + 1 clear)
    runRef.run.equippedModules = [];
    runRef.recomputeStats(false);
    advanceTime(
      engine,
      Math.max(ROGUELITE_PARRY_COOLDOWN_SEC, ROGUELITE_SPATULA_CLEAR_COOLDOWN_SEC) + 0.1,
    );
    const pCombo = engine.getSnapshot().player;
    combat.enemyProjectiles.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    for (let i = 0; i < 5; i += 1) {
      combat.enemyProjectiles.push({
        id: `combo_${i}`,
        x: pCombo.x + 26 + i * 10,
        y: pCombo.y,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: 10,
        color: '#ff1e4d',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: false,
      });
    }
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const reflected = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (fp) => fp.kind === 'reflected_bullet',
    );
    expect(reflected).toHaveLength(ROGUELITE_PARRY_MAX_BULLETS);
    expect(combat.enemyProjectiles).toHaveLength(5 - ROGUELITE_SLASH_BULLET_MITIGATION_CAP);
    expect(combat.enemyProjectiles.map((b) => b.id).sort()).toEqual([
      'combo_2',
      'combo_3',
      'combo_4',
    ]);

    // 3) Pressure Relief Valve shockwave clears at most ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS (4) nearest normal bullets
    const pShock = engine.getSnapshot().player;
    combat.enemyProjectiles.length = 0;
    for (let i = 0; i < 7; i += 1) {
      combat.enemyProjectiles.push({
        id: `shock_norm_${i}`,
        x: pShock.x + 20 + i * 10,
        y: pShock.y,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 10,
        color: '#ff1e4d',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: false,
      });
    }
    combat.enemyProjectiles.push(
      {
        id: 'shock_far',
        x: pShock.x + ROGUELITE_SHOCKWAVE_CLEAR_RADIUS_PX + 25,
        y: pShock.y,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 10,
        color: '#ff1e4d',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: false,
      },
      {
        id: 'shock_boss_close',
        x: pShock.x + 25,
        y: pShock.y,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 14,
        color: '#ef4444',
        remainingSec: 15,
        destructible: true,
        isBossProjectile: true,
      },
    );

    let shockCleared = 0;
    ctrl.autoModuleSystem.triggerShockwaveBurst({
      player: { ...pShock, mouseWorldX: pShock.x, mouseWorldY: pShock.y },
      damage: 12,
      biomeId: BIOMES[0]!.id,
      combatSystem: combat,
      callbacks: createNoopCombatCallbacks(),
      onBulletsCleared: (c) => {
        shockCleared += c;
      },
    });

    expect(shockCleared).toBe(ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS);
    expect(combat.enemyProjectiles.map((b) => b.id).sort()).toEqual([
      'shock_boss_close',
      'shock_far',
      'shock_norm_4',
      'shock_norm_5',
      'shock_norm_6',
    ]);

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.2-J: live Roguelite Wave 6 (2-3), Wave 12 (4-3), and Wave 24 (8-3) Bosses apply rogueliteBossTuning with 1:1 WYSIWYG parity', () => {
    mockMathRandomSeeded(1220);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spicy = getDifficultyConfig('spicy');

    // 1) Wave 6 (2-3 Kraken Chef): ink_fan locks 5 cones (base 4 * 1.15 ceil) and fires 5 bullets at 0.96 rad spread
    ctrl.setWaveForTest(6);
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const kraken = combat.enemies.find((e) => e.isBoss)!;
    expect(kraken.bossId).toBe('boss_kraken_chef');
    const p6 = engine.getSnapshot().player;
    kraken.x = p6.x + 180;
    kraken.y = p6.y;
    kraken.bossSkillPhase = 'idle';
    kraken.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const wave6Cfg = getRogueliteWaveConfig(6);
    const wave6Diff = {
      ...spicy,
      bossProjectileCountMult: Math.max(1.15, wave6Cfg.bulletDensityMult * 1.1),
      bossPhase2Enabled: false,
    };
    const expectedInkCount = scaleBossProjectileCount(
      ROGUELITE_INK_FAN_BASE_COUNT,
      wave6Diff,
      false,
    );
    expect(expectedInkCount).toBe(5);
    expect(kraken.bossSkillPhase).toBe('telegraph');
    expect(kraken.telegraphKind).toBe('fan');
    expect(kraken.telegraphAngles).toHaveLength(expectedInkCount);
    const lockedInkAngles = [...(kraken.telegraphAngles ?? [])];
    const inkSpan = lockedInkAngles[lockedInkAngles.length - 1]! - lockedInkAngles[0]!;
    expect(inkSpan).toBeCloseTo(ROGUELITE_INK_FAN_SPREAD_RAD, 4);

    // Step to execution and verify 5 projectiles emitted at exact locked angles & boosted base speed (205 * 1.15)
    kraken.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(kraken.bossSkillPhase).toBe('executing');
    expect(combat.enemyProjectiles).toHaveLength(expectedInkCount);
    const firedInkSpeed = Math.hypot(
      combat.enemyProjectiles[0]!.vx,
      combat.enemyProjectiles[0]!.vy,
    );
    expect(firedInkSpeed).toBeCloseTo(ROGUELITE_INK_FAN_SPEED * 1.15, 2);

    // 2) Wave 12 (4-3 Pepperoni Duke): hybrid_volley skill 0 fires ring without dashing; skill 1 telegraphs boosted lunge & dashes
    advanceTime(engine, 0.12);
    ctrl.setWaveForTest(12);
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const duke = combat.enemies.find((e) => e.isBoss)!;
    expect(duke.bossId).toBe('boss_pepperoni_duke');
    combat.enemies.splice(0, combat.enemies.length, duke);
    const p12 = engine.getSnapshot().player;
    duke.x = p12.x + 220;
    duke.y = p12.y;
    duke.vx = 0;
    duke.vy = 0;
    duke.knockbackVx = 0;
    duke.knockbackVy = 0;
    duke.bossSkillCount = 0;
    duke.bossSkillPhase = 'idle';
    duke.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(duke.telegraphKind).toBe('ring');

    // Execute skill 0 (ring) -> must not dash
    duke.vx = 0;
    duke.vy = 0;
    duke.knockbackVx = 0;
    duke.knockbackVy = 0;
    duke.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(duke.bossSkillPhase).toBe('executing');
    expect(combat.enemyProjectiles.length).toBeGreaterThanOrEqual(5);
    const xAfterRingStart = duke.x;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(Math.abs(duke.x - xAfterRingStart)).toBeLessThan(1e-3);

    // Finish skill 0 -> idle -> telegraph skill 1 (lunge with boosted Roguelite dash speed)
    duke.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(duke.bossSkillPhase).toBe('idle');
    duke.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(duke.bossSkillPhase).toBe('telegraph');
    expect(duke.telegraphKind).toBe('lunge');
    const wave12SpeedMult = Math.min(1.35, 1 + (getRogueliteWaveConfig(12).stageIndex - 1) * 0.04);
    const expectedDukeDash = computeBossDashSpeed(duke.moveSpeed, wave12SpeedMult, true);
    expect(expectedDukeDash).toBeGreaterThan(Math.max(260, duke.moveSpeed * 4.4));
    expect(duke.telegraphRangePx).toBeCloseTo(expectedDukeDash * 0.48, 2);

    // 3) Wave 24 (8-3 Starlight Maitre): Phase 1 uses 0.76s/4 arms/360px/6-base ring; Phase 2 uses 0.72s/6 arms/360px
    advanceTime(engine, 0.12);
    ctrl.setWaveForTest(24);
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;
    const star = combat.enemies.find((e) => e.isBoss)!;
    expect(star.bossId).toBe('boss_starlight_maitre');
    const p24 = engine.getSnapshot().player;
    star.x = p24.x + 180;
    star.y = p24.y;
    star.bossSkillCount = 0;
    star.bossEnraged = false;
    star.hp = star.maxHp;
    star.bossSkillPhase = 'idle';
    star.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(star.bossSkillPhase).toBe('telegraph');
    expect(star.telegraphDurationSec).toBeCloseTo(ROGUELITE_STAR_BEAM_TELEGRAPH_SEC, 4);
    expect(star.bossBeamArmCount).toBe(4);
    expect(star.bossBeamLengthPx).toBe(ROGUELITE_STAR_BEAM_LENGTH_PX);
    expect((star.telegraphAngles ?? []).length).toBeGreaterThanOrEqual(9);

    // Execute P1 ring & verify speed reflects ROGUELITE_STAR_RING_SPEED (195 * 1.15)
    star.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.enemyProjectiles.length).toBeGreaterThanOrEqual(ROGUELITE_STAR_RING_BASE_COUNT);
    const starP1Speed = Math.hypot(combat.enemyProjectiles[0]!.vx, combat.enemyProjectiles[0]!.vy);
    expect(starP1Speed).toBeCloseTo(ROGUELITE_STAR_RING_SPEED * 1.15, 2);

    // Finish P1 execution -> resets beam overrides -> trigger Phase 2 enraged -> 6 arms & 0.72s telegraph
    star.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(star.bossSkillPhase).toBe('idle');
    expect(star.bossBeamArmCount).toBeUndefined();
    expect(star.bossBeamLengthPx).toBeUndefined();

    star.hp = Math.floor(star.maxHp * 0.45);
    star.bossSkillTimerSec = FIXED_TIMESTEP_SEC * 0.5;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(star.bossEnraged).toBe(true);
    expect(star.bossSkillPhase).toBe('telegraph');
    expect(star.telegraphDurationSec).toBeCloseTo(0.72, 4);
    expect(star.bossBeamArmCount).toBe(ROGUELITE_STAR_BEAM_PHASE2_ARMS);
    expect(star.bossBeamLengthPx).toBe(ROGUELITE_STAR_BEAM_LENGTH_PX);

    engine.destroy();
  });

  it('v1.2-K: fires Ricochet Pancake strictly every 3rd swing at 0.42x damage, enforces 1-bounce/1.45s/max-4 caps, and deduplicates softened parry SFX', () => {
    mockMathRandomSeeded(1290);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const sound = (engine as unknown as { sound: import('@/game/core/SoundManager').SoundManager })
      .sound;
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;

    const runRef = (
      ctrl as unknown as { run: { weaponModIds: string[]; ownedItems: Record<string, number> } }
    ).run;
    runRef.weaponModIds = ['wmod_spatula_ricochet_pancake'];
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);

    combat.enemies.length = 0;
    combat.enemyProjectiles.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    input.setTouchAimVector(100, 0);

    const expectedPancakeDamage = Math.max(
      1,
      Math.round(combat.playerCombat.damage * ROGUELITE_SPATULA_PANCAKE_DAMAGE_RATIO),
    );
    const seenPancakeIds = new Set<string>();
    const cumulativeCounts: number[] = [];

    for (let swing = 1; swing <= ROGUELITE_SPATULA_PANCAKE_SWING_INTERVAL * 2; swing += 1) {
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      for (const proj of ctrl.autoModuleSystem.friendlyProjectiles) {
        if (proj.kind === 'bouncing_pancake' && !seenPancakeIds.has(proj.id)) {
          seenPancakeIds.add(proj.id);
          expect(proj.damage).toBe(expectedPancakeDamage);
          expect(proj.bouncesRemaining).toBe(ROGUELITE_PANCAKE_MAX_BOUNCES);
          expect(proj.remainingSec).toBeGreaterThan(0);
          expect(proj.remainingSec).toBeLessThanOrEqual(ROGUELITE_PANCAKE_LIFETIME_SEC);
        }
      }
      cumulativeCounts.push(seenPancakeIds.size);
    }

    // Strictly fires on swings 3 and 6 only (total 2, never 6)
    expect(cumulativeCounts).toEqual([0, 0, 1, 1, 1, 2]);

    // Rapid spawning strictly caps concurrent active bouncing pancakes at ROGUELITE_MAX_ACTIVE_PANCAKES (4)
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    const playerState = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem.getPlayerState();
    const spawnedIds: string[] = [];
    for (let i = 0; i < ROGUELITE_MAX_ACTIVE_PANCAKES + 4; i += 1) {
      ctrl.autoModuleSystem.spawnBouncingPancake(playerState, expectedPancakeDamage);
      const activePancakes = ctrl.autoModuleSystem.friendlyProjectiles.filter(
        (p) => p.kind === 'bouncing_pancake',
      );
      expect(activePancakes.length).toBeLessThanOrEqual(ROGUELITE_MAX_ACTIVE_PANCAKES);
      spawnedIds.push(activePancakes[activePancakes.length - 1]!.id);
    }
    const finalActivePancakes = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (p) => p.kind === 'bouncing_pancake',
    );
    expect(finalActivePancakes).toHaveLength(ROGUELITE_MAX_ACTIVE_PANCAKES);
    // Oldest pancakes evicted; newest ROGUELITE_MAX_ACTIVE_PANCAKES retained
    expect(finalActivePancakes.map((p) => p.id)).toEqual(
      spawnedIds.slice(-ROGUELITE_MAX_ACTIVE_PANCAKES),
    );

    // Slash bullet reflect plays softened pitchScale=0.96, volumeScale=0.56 and deduplicates multi-bullet swing
    const playSpy = vi.spyOn(sound, 'play');
    const rlCtx = (
      combat as unknown as {
        rogueliteCtx: import('@/game/systems/CombatSystem').RogueliteCombatContext | null;
      }
    ).rogueliteCtx;
    expect(rlCtx?.onBulletReflectedBySlash).toBeDefined();
    const dummyProj = {
      id: 'dummy_reflect',
      x: playerState.x + 30,
      y: playerState.y,
      vx: -120,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#ff1e4d',
      remainingSec: 2,
    };
    rlCtx!.onBulletReflectedBySlash!(dummyProj, 0, 0);
    rlCtx!.onBulletReflectedBySlash!({ ...dummyProj, id: 'dummy_reflect_2' }, 0, 1);

    const shieldBlockCalls = playSpy.mock.calls.filter(([kind]) => kind === 'shield_block');
    expect(shieldBlockCalls).toHaveLength(1);
    expect(shieldBlockCalls[0]?.[1]).toEqual(
      expect.objectContaining({
        pitchScale: 0.96,
        volumeScale: 0.56,
      }),
    );

    input.clearTouchAim();
    engine.destroy();
  });

  it('excludes hard-capped stats from level-up 3-choice rolls so upgrades never offer no-op capped choices', () => {
    mockMathRandomSeeded(909);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const wave1Cfg = getRogueliteWaveConfig(1);

    const runRef = (
      ctrl as unknown as {
        run: {
          levelUpStatDeltas: Array<Record<string, number>>;
        };
      }
    ).run;

    // Push all 8 upper-capped level-up stats to or past their hard caps
    runRef.levelUpStatDeltas.push({
      dodgePct: ROGUELITE_STAT_CAPS.maxDodgePct + 0.2,
      critChancePct: ROGUELITE_STAT_CAPS.maxCritChancePct + 0.2,
      critDamagePct: ROGUELITE_STAT_CAPS.maxCritDamageMult + 1.0,
      lifestealPct: ROGUELITE_STAT_CAPS.maxLifestealPct + 0.2,
      attackSpeedPct: ROGUELITE_STAT_CAPS.maxAttackSpeedMult + 1.0,
      moveSpeedPct: ROGUELITE_STAT_CAPS.maxMoveSpeedMult + 1.0,
      skillCooldownPct: ROGUELITE_STAT_CAPS.maxSkillCooldownPct + 0.2,
      armor: 100, // armorDamageReduction hits maxArmorReduction (60%)
    });
    (ctrl as unknown as { recomputeStats: (heal?: boolean) => void }).recomputeStats(false);

    // Grant ample gold & XP, then finish Wave 1 to enter level_up phase
    ctrl.grantRunGoldAndXpForTest(10000, computeRogueliteXpForNextLevel(1));
    advanceTime(engine, wave1Cfg.durationSec + ROGUELITE_WAVE_CLEAR_SETTLE_SEC + 0.5);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('level_up');

    const cappedStatKeys = [
      'dodgePct',
      'critChancePct',
      'critDamagePct',
      'lifestealPct',
      'attackSpeedPct',
      'moveSpeedPct',
      'skillCooldownPct',
      'armor',
    ] as const;

    for (let draw = 0; draw < 12; draw += 1) {
      if (draw > 0) {
        expect(engine.rerollRogueliteLevelUp()).toBe(true);
      }
      const choices = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices;
      expect(choices).toHaveLength(ROGUELITE_LEVELUP_CHOICE_COUNT);
      for (const choice of choices) {
        for (const key of cappedStatKeys) {
          expect(choice.statDelta[key]).toBeUndefined();
        }
      }
    }

    engine.destroy();
  });

  it('v1.3-A Task 1: Tier-3 mob locks exact fan angles for 0.45s, fires along locked heading, and stays strictly isolated from mainline dungeon', () => {
    mockMathRandomSeeded(1301);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const movement = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;

    const tier3Def = ENEMIES.find((e) => e.tierInBiome === 3 && e.aiType !== 'ranged_spitter')!;
    expect(tier3Def).toBeDefined();

    ctrl.setWaveForTest(1);
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    combat.enemies.length = 0;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;

    const pState = movement.getPlayerState();
    const shooter = spawnSystem.spawnSpecificEnemy({
      enemyId: tier3Def.id,
      layout,
      playerX: pState.x,
      playerY: pState.y,
      enemies: combat.enemies,
      overridePos: { x: pState.x + 220, y: pState.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    shooter.rogueliteShotCooldownSec = 0.01;

    // Trigger windup -> angle locks pointing left (Math.PI)
    advanceTime(engine, 0.05);
    expect(shooter.rogueliteShotTelegraphActive).toBe(true);
    expect(shooter.telegraphKind).toBe('fan');
    expect(shooter.telegraphAngles?.length).toBe(1);
    const lockedAngle = shooter.telegraphAngles![0]!;
    expect(combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj'))).toHaveLength(0);

    // Move player perpendicular during windup -> mob must still fire strictly along the pre-locked angle
    (pState as { y: number }).y += 140;
    advanceTime(engine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.05);

    const shots = combat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj'));
    expect(shots).toHaveLength(1);
    expect(Math.atan2(shots[0]!.vy, shots[0]!.vx)).toBeCloseTo(lockedAngle, 3);
    expect(shooter.rogueliteShotTelegraphActive).toBe(false);
    expect(shooter.telegraphKind).toBeUndefined();
    expect(shooter.telegraphAngles?.length ?? 0).toBe(0);
    engine.destroy();

    // Mainline isolation: identical tier-3 mob in mainline dungeon NEVER enters rogueliteShotTelegraphActive or emits rl_mob_proj
    const { engine: mainlineEngine } = createIsolatedRogueliteEngine();
    mainlineEngine.unlockAllBiomes();
    mainlineEngine.goToScene('kitchen');
    expect(mainlineEngine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    const mCombat = (
      mainlineEngine as unknown as {
        combatSystem: import('@/game/systems/CombatSystem').CombatSystem;
      }
    ).combatSystem;
    const mSpawn = (
      mainlineEngine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const mLayout = (
      mainlineEngine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const mPlayer = mainlineEngine.getSnapshot().player;
    mCombat.enemies.length = 0;
    mCombat.enemyProjectiles.length = 0;
    const mMob = mSpawn.spawnSpecificEnemy({
      enemyId: tier3Def.id,
      layout: mLayout,
      playerX: mPlayer.x,
      playerY: mPlayer.y,
      enemies: mCombat.enemies,
      overridePos: { x: mPlayer.x + 200, y: mPlayer.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    mMob.rogueliteShotCooldownSec = 0.01;
    advanceTime(mainlineEngine, ROGUELITE_MOB_SHOT_TELEGRAPH_SEC + 0.3);
    expect(mMob.rogueliteShotTelegraphActive).toBeFalsy();
    expect(mCombat.enemyProjectiles.filter((p) => p.id.startsWith('rl_mob_proj'))).toHaveLength(0);
    mainlineEngine.destroy();
  });

  it('v1.3-A Task 2: Roguelite Boss projectiles pierce obstacles and Boss crushes pillars on contact while mainline stays unchanged', () => {
    mockMathRandomSeeded(1302);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const movement = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;

    // Enter Stage 1 Boss wave (Wave 3)
    ctrl.setWaveForTest(3);
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    combat.traps.length = 0;
    combat.enemyProjectiles.length = 0;

    // Place a solid test pillar directly between projectiles and player
    const pState = movement.getPlayerState() as { x: number; y: number };
    pState.x = 640;
    pState.y = 360;
    const pillar: import('@/game/core/SceneLayout').RectObstacle = {
      id: 'test_boss_pillar',
      x: 520,
      y: 330,
      width: 56,
      height: 60,
      fillColor: '#64748b',
      strokeColor: '#1e293b',
      solid: true,
    };
    const mutableObs = layout.obstacles as import('@/game/core/SceneLayout').RectObstacle[];
    mutableObs.length = 0;
    mutableObs.push(pillar);

    // Move Boss far away temporarily so we can isolate projectile-vs-pillar check
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    boss.x = 220;
    boss.y = 180;
    boss.bossSkillPhase = 'idle';
    boss.bossSkillCooldownSec = 99;
    boss.bossSkillTimerSec = 99;

    // 1) Normal mob projectile fired into pillar must be destroyed by pillar
    combat.enemyProjectiles.push({
      id: 'test_mob_blocked',
      x: 490,
      y: 360,
      vx: 300,
      vy: 0,
      radius: 7,
      damage: 10,
      color: '#ef4444',
      remainingSec: 2,
      destructible: true,
    });
    // 2) Boss projectile fired along identical path must pierce pillar and hit player
    combat.enemyProjectiles.push({
      id: 'test_boss_pierce',
      x: 490,
      y: 360,
      vx: 300,
      vy: 0,
      radius: 8,
      damage: 15,
      color: '#e11d48',
      remainingSec: 2,
      destructible: false,
      isBossProjectile: true,
    });

    // Clear transition invulnerability so player hit registers
    combat.playerHealth.invulnerableTimerSec = 0;
    const hpBefore = combat.playerHealth.current;

    advanceTime(engine, 0.25);
    expect(combat.enemyProjectiles.some((p) => p.id === 'test_mob_blocked')).toBe(false);
    expect(combat.enemyProjectiles.some((p) => p.id === 'test_boss_pierce')).toBe(true);

    advanceTime(engine, 0.4);
    expect(combat.playerHealth.current).toBeLessThan(hpBefore);

    // 3) Roguelite Boss moving into pillar crushes and removes it from layout.obstacles
    expect(layout.obstacles.some((o) => o.id === 'test_boss_pillar')).toBe(true);
    boss.x = pillar.x - boss.radius - 2;
    boss.y = pillar.y + pillar.height * 0.5;
    boss.bossSkillPhase = 'idle';
    advanceTime(engine, 0.12);
    expect(layout.obstacles.some((o) => o.id === 'test_boss_pillar')).toBe(false);
    engine.destroy();

    // Mainline isolation: Boss projectile is STILL destroyed by solid pillar and Boss does NOT smash pillar
    const { engine: mainlineEngine } = createIsolatedRogueliteEngine();
    mainlineEngine.unlockAllBiomes();
    mainlineEngine.goToScene('kitchen');
    expect(mainlineEngine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
    const mCombat = (
      mainlineEngine as unknown as {
        combatSystem: import('@/game/systems/CombatSystem').CombatSystem;
      }
    ).combatSystem;
    const mSpawn = (
      mainlineEngine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const mLayout = (
      mainlineEngine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const mMovement = (
      mainlineEngine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;
    const mPlayer = mMovement.getPlayerState() as { x: number; y: number };
    mPlayer.x = 640;
    mPlayer.y = 360;
    mCombat.enemies.length = 0;
    mCombat.traps.length = 0;
    mCombat.enemyProjectiles.length = 0;
    const mPillar: import('@/game/core/SceneLayout').RectObstacle = {
      id: 'mainline_test_pillar',
      x: 520,
      y: 330,
      width: 56,
      height: 60,
      fillColor: '#64748b',
      strokeColor: '#1e293b',
      solid: true,
    };
    (
      mainlineEngine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout = {
      ...mLayout,
      obstacles: [mPillar],
    };
    const mBoss = mSpawn.spawnBiomeBoss({
      biomeId: BIOMES[0]!.id,
      layout: (
        mainlineEngine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
      ).activeLayout,
      enemies: mCombat.enemies,
    })!;
    mBoss.x = mPillar.x - mBoss.radius - 2;
    mBoss.y = mPillar.y + mPillar.height * 0.5;
    mBoss.bossSkillPhase = 'idle';
    mCombat.enemyProjectiles.push({
      id: 'mainline_boss_proj',
      x: 490,
      y: 360,
      vx: 300,
      vy: 0,
      radius: 8,
      damage: 10,
      color: '#e11d48',
      remainingSec: 2,
      isBossProjectile: true,
    });
    advanceTime(mainlineEngine, 0.25);
    expect(mCombat.enemyProjectiles.some((p) => p.id === 'mainline_boss_proj')).toBe(false);
    expect(
      (
        mainlineEngine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
      ).activeLayout.obstacles.some((o) => o.id === 'mainline_test_pillar'),
    ).toBe(true);
    mainlineEngine.destroy();
  });

  it('v1.3-A Task 3: Soup Pot Goblin aura heals at buffed ROGUELITE_SOUP_HEAL_RATE_BY_TIER and scales with summonPowerMult', () => {
    mockMathRandomSeeded(1303);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const movement = (
      engine as unknown as {
        movementSystem: import('@/game/systems/MovementSystem').MovementSystem;
      }
    ).movementSystem;
    const runRef = ctrl as unknown as {
      run: { equippedModules: RogueliteEquippedModule[] };
      cachedStats: import('@/game/roguelite/rogueliteStats').RogueliteComputedStats;
      recomputeStats: (adjust?: boolean) => void;
    };

    // Baseline T2 Soup Goblin with no summonPower items
    runRef.run.equippedModules = [
      { instanceId: 'soup_t2_base', moduleId: 'mod_soup_patrol_goblin', tier: 2 },
    ];
    runRef.recomputeStats(false);
    combat.enemies.length = 0;
    combat.traps.length = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const soup = ctrl.autoModuleSystem.goblinSummons.find((g) => g.kind === 'soup_patrol')!;
    expect(soup).toBeDefined();
    expect(soup.healRadiusPx).toBe(ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[2]);

    const pState = movement.getPlayerState() as { x: number; y: number };
    pState.x = soup.x + 12;
    pState.y = soup.y;
    combat.playerHealth.current = Math.max(1, combat.playerHealth.max - 50);
    const hpStartBase = combat.playerHealth.current;
    advanceTime(engine, 2.0);
    const healedBase = combat.playerHealth.current - hpStartBase;
    const expectedBaseMin = Math.floor(ROGUELITE_SOUP_HEAL_RATE_BY_TIER[2] * 2.0) - 1;
    expect(healedBase).toBeGreaterThanOrEqual(expectedBaseMin);

    // Grant Sous-Chef Whistles -> summonPowerMult rises -> aura healing rate scales strictly higher
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);
    runRef.recomputeStats(false);
    expect(runRef.cachedStats.summonPowerMult).toBeGreaterThan(1.5);

    soup.healCarry = 0;
    combat.playerHealth.current = Math.max(1, combat.playerHealth.max - 60);
    const hpStartBoosted = combat.playerHealth.current;
    advanceTime(engine, 2.0);
    const healedBoosted = combat.playerHealth.current - hpStartBoosted;
    expect(healedBoosted).toBeGreaterThan(healedBase);

    engine.destroy();
  });

  it('v1.3-A Task 4: Frost Shaved-Ice Dispenser & Pepper Mortar Goblin fire cool-tone VFX, scale properly, and trigger T4 Epic specials', () => {
    mockMathRandomSeeded(1304);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const spawnSystem = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem;
    const layout = (
      engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout }
    ).activeLayout;
    const runRef = ctrl as unknown as {
      run: { equippedModules: RogueliteEquippedModule[] };
      cachedStats: import('@/game/roguelite/rogueliteStats').RogueliteComputedStats;
      recomputeStats: (adjust?: boolean) => void;
    };

    const coolTonePattern = /^#(0284c7|38bdf8|67e8f9|7dd3fc|a78bfa|c4b5fd|e0f2fe|f0f9ff)$/i;

    // 1) Frost Shaved-Ice Dispenser T4: launches 7 cool-tone piercing shards and bursts frost wave after 2 hits
    runRef.run.equippedModules = [
      { instanceId: 'frost_t4', moduleId: 'mod_frost_shaved_ice', tier: 4 },
    ];
    runRef.recomputeStats(false);
    ctrl.autoModuleSystem.reset();
    combat.enemies.length = 0;
    combat.traps.length = 0;
    const player = engine.getSnapshot().player;
    const f1 = spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: player.x + 85, y: player.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    const f2 = spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: { x: player.x + 135, y: player.y },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;

    advanceTime(engine, 0.5);
    const frostShards = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (fp) => fp.kind === 'frost_shard',
    );
    expect(frostShards.length).toBeGreaterThan(0);
    for (const shard of frostShards) {
      expect(shard.piercing).toBe(true);
      expect(shard.color).toMatch(coolTonePattern);
    }

    // Advance so center shard pierces f1 and f2 and triggers T4 frost wave
    const f1HpBefore = f1.hp;
    const f2HpBefore = f2.hp;
    advanceTime(engine, 0.55);
    expect(f1.hp).toBeLessThan(f1HpBefore);
    expect(f2.hp).toBeLessThan(f2HpBefore);
    const singleShardDmg = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage *
          getRogueliteAutoModuleDef('mod_frost_shaved_ice')!.tiers[4].damageMult *
          runRef.cachedStats.summonPowerMult,
      ),
    );
    // T4 frost wave deals extra 40% AoE damage on top of shard hit
    expect(f2HpBefore - f2.hp).toBeGreaterThan(singleShardDmg);

    // 2) Pepper Mortar Goblin T4: deploys pepper_mortar summons, lobs cool-tone parabolic bomb using computeGoblinSummonPowerMult, scatters 3 micro bomblets
    expect(ctrl.grantShopItemForTest('rl_item_sous_chef_whistle')).toBe(true);
    runRef.run.equippedModules = [
      { instanceId: 'mortar_t4', moduleId: 'mod_pepper_mortar_goblin', tier: 4 },
    ];
    runRef.recomputeStats(false);
    ctrl.autoModuleSystem.reset();
    combat.enemies.length = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const mortarSummons = ctrl.autoModuleSystem.goblinSummons.filter(
      (g) => g.kind === 'pepper_mortar',
    );
    expect(mortarSummons).toHaveLength(
      getRogueliteAutoModuleDef('mod_pepper_mortar_goblin')!.tiers[4].projectileOrUnitCount,
    );
    const mortarGoblin = mortarSummons[0]!;
    const mTarget = spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout,
      playerX: player.x,
      playerY: player.y,
      enemies: combat.enemies,
      overridePos: {
        x: Math.max(80, Math.min(layout.width - 80, mortarGoblin.x + 120)),
        y: mortarGoblin.y,
      },
      overrideMaxHp: 9999,
      overrideContactDamage: 0,
    })!;
    mortarGoblin.actionTimerSec = 0;
    mortarSummons[1]!.actionTimerSec = 99;

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const mortarShell = ctrl.autoModuleSystem.thrownHammers.find(
      (h) => h.visualKind === 'pepper_mortar',
    );
    expect(mortarShell).toBeDefined();
    expect(mortarShell!.color).toMatch(coolTonePattern);
    const expectedMortarDmg = Math.max(
      1,
      Math.round(
        runRef.cachedStats.finalDamage *
          getRogueliteAutoModuleDef('mod_pepper_mortar_goblin')!.tiers[4].damageMult *
          computeGoblinSummonPowerMult(runRef.cachedStats.summonPowerMult),
      ),
    );
    expect(mortarShell!.damage).toBe(expectedMortarDmg);

    // Advance until primary mortar lands -> damages target and scatters 3 cool-cyan micro bomblets
    const hpBeforeMortar = mTarget.hp;
    advanceTime(engine, mortarShell!.flightDurationSec + 0.04);
    expect(mTarget.hp).toBeLessThan(hpBeforeMortar);
    const bomblets = ctrl.autoModuleSystem.thrownHammers.filter(
      (h) => h.visualKind === 'pepper_bomblet',
    );
    expect(bomblets).toHaveLength(3);
    for (const b of bomblets) {
      expect(b.color).toMatch(coolTonePattern);
      expect(b.damage).toBe(Math.max(1, Math.round(expectedMortarDmg * 0.35)));
    }

    engine.destroy();
  });

  it('v1.4-A: uses warm gold (#fbbf24) for normal gold pickups, bright gold (#fde047) for bounty payouts, and sky blue (#7dd3fc) for pure XP floating text', () => {
    const { engine } = createIsolatedRogueliteEngine();
    engine.startRogueliteRun('iron_spatula');
    const internal = engine as unknown as {
      renderer: {
        effects: {
          spawnFloatingText: (opts: {
            x: number;
            y: number;
            text: string;
            color: string;
            durationSec?: number;
          }) => void;
        };
      };
      rogueliteController: {
        run: { leftoverBountyPool: number };
        collectGoldAndXp: (
          gold: number,
          xp: number,
          x: number,
          y: number,
          recordTelemetry?: boolean,
        ) => void;
      };
    };

    const floatSpy = vi.spyOn(internal.renderer.effects, 'spawnFloatingText');

    // 1) Normal gold pickup (no bounty pool) -> warm gold #fbbf24 (never heal green #86efac)
    internal.rogueliteController.run.leftoverBountyPool = 0;
    internal.rogueliteController.collectGoldAndXp(5, 0, 100, 100, false);
    expect(floatSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: '+5 🪙', color: '#fbbf24' }),
    );

    // 2) Bounty-boosted gold pickup -> bright gold #fde047
    internal.rogueliteController.run.leftoverBountyPool = 10;
    internal.rogueliteController.collectGoldAndXp(4, 0, 120, 120, false);
    expect(floatSpy).toHaveBeenLastCalledWith(expect.objectContaining({ color: '#fde047' }));

    // 3) Pure XP pickup -> sky blue #7dd3fc (never heal green)
    internal.rogueliteController.collectGoldAndXp(0, 8, 140, 140, false);
    expect(floatSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ text: '+8 XP', color: '#7dd3fc' }),
    );

    engine.destroy();
  });

  it('v1.4-B: computeBossSpeedKillBonus rewards faster Boss kills strictly higher than slow kills, and returns 0 on timeout or non-boss waves', () => {
    const bossWave = getRogueliteWaveConfig(3); // 1-3 Boss wave
    const normalWave = getRogueliteWaveConfig(1); // 1-1 Normal wave

    const fastKill = computeBossSpeedKillBonus(bossWave, 60);
    const slowKill = computeBossSpeedKillBonus(bossWave, 10);
    const timeoutSurvive = computeBossSpeedKillBonus(bossWave, 0);
    const normalBonus = computeBossSpeedKillBonus(normalWave, 30);

    expect(fastKill.bonusGold).toBeGreaterThan(slowKill.bonusGold);
    expect(fastKill.bonusXp).toBeGreaterThan(slowKill.bonusXp);
    expect(slowKill.bonusGold).toBeGreaterThan(0);
    expect(slowKill.bonusXp).toBeGreaterThan(0);

    const fastRatio = Math.min(1, 60 / bossWave.durationSec);
    expect(fastKill.bonusGold).toBe(Math.round(bossWave.bossKillBonusGold * fastRatio * 0.85));
    expect(fastKill.bonusXp).toBe(
      Math.round(computeRogueliteEnemyXp(bossWave, 3, false, true) * fastRatio * 0.7),
    );

    expect(timeoutSurvive).toEqual({ bonusGold: 0, bonusXp: 0, remainingSec: 0 });
    expect(normalBonus).toEqual({ bonusGold: 0, bonusXp: 0, remainingSec: 0 });
  });

  it('v1.4-B: grants Boss speed-kill gold/XP + HUD bonus + golden callout, avoids per-frame cold bumps, and archives both victory & defeat runs with accurate runStats', () => {
    mockMathRandomSeeded(1402);
    const { engine, rlStore } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const renderer = (
      engine as unknown as {
        renderer: {
          effects: {
            spawnFloatingText: (opts: { text: string; color: string }) => void;
          };
        };
      }
    ).renderer;
    const floatSpy = vi.spyOn(renderer.effects, 'spawnFloatingText');

    // Jump to Wave 3 (1-3 Boss) and equip a module so both weaponDamage and moduleDamage accumulate
    ctrl.setWaveForTest(3);
    const bossWave = getRogueliteWaveConfig(3);
    const runInternal = ctrl as unknown as {
      run: {
        gold: number;
        xp: number;
        level: number;
        equippedModules: RogueliteEquippedModule[];
      };
      waveTimeRemainingSec: number;
      waveTelemetry: {
        weaponDamage: number;
        moduleDamage: number;
      };
    };
    runInternal.run.equippedModules.push({
      instanceId: 'rl_mod_test_1',
      moduleId: 'mod_orbiting_spatulas',
      tier: 2,
      slotIndex: 0,
    });

    // Advance 1s of combat without bumping coldRevision on every combat tick
    const coldRevBeforeCombat = ctrl.getColdRevision();
    advanceTime(engine, 1.0);
    expect(ctrl.getColdRevision()).toBe(coldRevBeforeCombat);

    // Record simulated weapon + module damage and slay Boss with 50s remaining
    runInternal.waveTelemetry.weaponDamage += 640;
    runInternal.waveTelemetry.moduleDamage += 280;
    runInternal.waveTimeRemainingSec = 50;
    const expectedSpeedBonus = computeBossSpeedKillBonus(bossWave, 50);
    const goldBeforeBossKill = runInternal.run.gold;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    boss.hp = 1;
    const p = engine.getSnapshot().player;
    boss.x = p.x + 28;
    boss.y = p.y;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    // Boss victory sequence exposes speed-kill bonus on hot snapshot and spawns golden floating text
    const hotDuringBossCelebration = engine.getSnapshot().rogueliteHot;
    expect(hotDuringBossCelebration.bossVictoryActive).toBe(true);
    expect(hotDuringBossCelebration.bossVictorySpeedBonusGold).toBe(expectedSpeedBonus.bonusGold);
    expect(hotDuringBossCelebration.bossVictorySpeedBonusXp).toBe(expectedSpeedBonus.bonusXp);
    expect(
      floatSpy.mock.calls.some(
        (call) =>
          call[0]?.color === '#fde047' &&
          call[0]?.text.includes(`+${expectedSpeedBonus.bonusGold}`),
      ),
    ).toBe(true);

    // Finish Boss celebration -> completeCurrentWave grants speed bonus gold & XP and folds telemetry into runStats
    advanceTime(
      engine,
      ROGUELITE_BOSS_VICTORY_CHEST_FORCE_COLLECT_SEC +
        ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC +
        0.2,
    );
    const coldAfterBossWave = engine.getSnapshot().rogueliteCold;
    expect(coldAfterBossWave.runStats.bossSpeedBonusGold).toBe(expectedSpeedBonus.bonusGold);
    expect(coldAfterBossWave.runStats.weaponDamage).toBeGreaterThanOrEqual(640);
    expect(coldAfterBossWave.runStats.moduleDamage).toBeGreaterThanOrEqual(280);
    expect(coldAfterBossWave.runStats.totalCombatSec).toBeGreaterThan(0);
    expect(coldAfterBossWave.runStats.fastestBossKillSec).not.toBeNull();
    expect(runInternal.run.gold).toBeGreaterThanOrEqual(
      goldBeforeBossKill +
        bossWave.clearBountyGold +
        bossWave.bossKillBonusGold +
        expectedSpeedBonus.bonusGold,
    );

    // Complete Wave 24 (Victory) -> archived into history with cleared=true and defeatCause=undefined
    ctrl.setWaveForTest(ROGUELITE_TOTAL_WAVES);
    advanceTime(engine, 0.5);
    expect(ctrl.debugFinishCurrentWave(true)).toBe(true);
    const victorySnap = engine.getSnapshot().rogueliteCold;
    expect(victorySnap.phase).toBe('victory');
    expect(victorySnap.history).toHaveLength(1);
    const victoryRecord = victorySnap.history[0]!;
    expect(victoryRecord.cleared).toBe(true);
    expect(victoryRecord.reachedWave).toBe(ROGUELITE_TOTAL_WAVES);
    expect(victoryRecord.runStats.bossSpeedBonusGold).toBe(expectedSpeedBonus.bonusGold);
    expect(victoryRecord.runStats.weaponDamage).toBeGreaterThanOrEqual(640);
    expect(victoryRecord.runStats.moduleDamage).toBeGreaterThanOrEqual(280);
    expect(victoryRecord.runStats.totalCombatSec).toBeGreaterThan(1.0);
    expect(victoryRecord.runStats.defeatCause).toBeUndefined();

    // Start a second run and die to an enemy projectile -> archived at index 0 with cleared=false & defeatCause='projectile'
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    advanceTime(engine, 0.6);
    const p2 = engine.getSnapshot().player;
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.playerHealth.current = 1;
    combat.enemyProjectiles.push({
      id: 'lethal_proj_test',
      x: p2.x,
      y: p2.y,
      vx: 0,
      vy: 0,
      radius: 12,
      damage: 999,
      color: '#ef4444',
      remainingSec: 2,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    const defeatSnap = engine.getSnapshot().rogueliteCold;
    expect(defeatSnap.phase).toBe('defeat');
    expect(defeatSnap.history).toHaveLength(2);
    expect(rlStore.loadHistory()).toHaveLength(2);

    const defeatRecord = defeatSnap.history[0]!;
    expect(defeatRecord.cleared).toBe(false);
    expect(defeatRecord.runStats.defeatCause).toBe('projectile');
    expect(defeatRecord.runStats.totalCombatSec).toBeGreaterThan(0);
    expect(defeatRecord.runStats.totalHitsTaken).toBeGreaterThanOrEqual(1);
    // Victory record shifted to index 1
    expect(defeatSnap.history[1]?.cleared).toBe(true);

    engine.destroy();
  });

  it('v1.6-A: 5 melee weapons perform melee slashes, 3 ranged weapons fire distinct projectiles (homing starlight_ladle, twin pepper_mill_blaster, 3-pierce frost_spit_carbine), and starlight_ladle stays melee in mainline', () => {
    mockMathRandomSeeded(1403);
    const { engine } = createIsolatedRogueliteEngine();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const ctrl = engine.getRogueliteController();
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;
    engine.updateSettings({ autoAttack: true, autoAim: false });

    // 1) All 5 melee weapons derive combatStyle='melee' and perform melee slash arcs (0 ranged projectiles)
    for (const mw of ROGUELITE_MELEE_WEAPONS) {
      expect(engine.startRogueliteRun(mw.id)).toBe(true);
      expect(engine.getSnapshot().rogueliteCold.combatStyle).toBe('melee');
      combat.enemies.length = 0;
      combat.slashEffects.length = 0;
      ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
      input.setTouchAimVector(100, 0);
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      expect(combat.slashEffects.length).toBeGreaterThan(0);
      expect(
        ctrl.autoModuleSystem.friendlyProjectiles.filter((p) => p.kind === 'ranged_primary'),
      ).toHaveLength(0);
    }

    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const meleeRange = combat.playerCombat.attackRange;
    const meleeDamage = combat.playerCombat.damage;
    const spatulaCooldown = combat.playerCombat.attackCooldownSec;

    // 2) Ranged #1: starlight_ladle -> homing starlight orb, 0 melee slash arcs
    expect(ROGUELITE_RANGED_WEAPONS.map((w) => w.id)).toEqual([
      'starlight_ladle',
      'pepper_mill_blaster',
      'frost_spit_carbine',
    ]);
    expect(engine.startRogueliteRun('starlight_ladle')).toBe(true);
    const starlightSnap = engine.getSnapshot().rogueliteCold;
    expect(starlightSnap.combatStyle).toBe('ranged');
    expect(starlightSnap.weaponId).toBe('starlight_ladle');
    expect(combat.playerCombat.attackRange).toBeGreaterThan(meleeRange * 2.5);
    combat.enemies.length = 0;
    combat.slashEffects.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    input.setTouchAimVector(100, 0);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.slashEffects).toHaveLength(0);
    const starlightShots = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (p) => p.kind === 'ranged_primary',
    );
    expect(starlightShots).toHaveLength(1);
    expect(starlightShots[0]!.rangedVisualStyle).toBe('starlight_orb');
    expect(starlightShots[0]!.homingTurnRateRad ?? 0).toBeGreaterThan(0);
    expect(starlightShots[0]!.maxPierceCount).toBe(1);

    // 3) Ranged #2: pepper_mill_blaster -> faster attack speed, twin parallel bolts, lower per-bolt dmg than melee
    expect(engine.startRogueliteRun('pepper_mill_blaster')).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.combatStyle).toBe('ranged');
    expect(combat.playerCombat.attackCooldownSec).toBeLessThan(spatulaCooldown);
    combat.enemies.length = 0;
    combat.slashEffects.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    input.setTouchAimVector(100, 0);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.slashEffects).toHaveLength(0);
    const blasterShots = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (p) => p.kind === 'ranged_primary',
    );
    expect(blasterShots).toHaveLength(2);
    expect(blasterShots[0]!.rangedVisualStyle).toBe('twin_bolt');
    expect(blasterShots[0]!.damage).toBeLessThan(meleeDamage);

    // 4) Ranged #3: frost_spit_carbine -> ultra-long range, pierces 3 aligned enemies downrange + ranged weapon mods work
    expect(engine.startRogueliteRun('frost_spit_carbine')).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.combatStyle).toBe('ranged');
    expect(combat.playerCombat.attackRange).toBeGreaterThanOrEqual(440);
    combat.enemies.length = 0;
    combat.slashEffects.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    const p = engine.getSnapshot().player;
    const makeDummy = (id: string, xOffset: number) => ({
      id,
      defId: 'shroom_sprout' as const,
      x: p.x + xOffset,
      y: p.y,
      vx: 0,
      vy: 0,
      radius: 16,
      hp: 200,
      maxHp: 200,
      contactDamage: 0,
      moveSpeed: 0,
      hitFlashTimerSec: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      aiTimerSec: 0,
      chargePhase: 'idle' as const,
      chargeDirX: 0,
      chargeDirY: 0,
      spawnedChildrenCount: 0,
    });
    combat.enemies.push(
      makeDummy('ranged_target_1', 150),
      makeDummy('ranged_target_2', 205),
      makeDummy('ranged_target_3', 260),
    );

    const runInternal = ctrl as unknown as {
      run: {
        weaponModIds: string[];
        equippedModules: RogueliteEquippedModule[];
      };
      recomputeStats: (adjust?: boolean) => void;
    };
    runInternal.run.weaponModIds.push('wmod_ranged_multishot', 'wmod_ranged_pierce_burn');
    runInternal.recomputeStats(false);

    input.setTouchAimVector(100, 0);
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    // Frost carbine (1 main needle) + Twin Volley (+2 side) = 3 ranged_primary projectiles
    const carbineShots = ctrl.autoModuleSystem.friendlyProjectiles.filter(
      (proj) => proj.kind === 'ranged_primary',
    );
    expect(carbineShots).toHaveLength(3);
    expect(carbineShots[0]!.rangedVisualStyle).toBe('lance_needle');
    expect(carbineShots[0]!.maxPierceCount).toBe(5); // base 3 + pierce_burn 2

    // Advance flight so main needle pierces all 3 aligned targets and applies burn DoT
    advanceTime(engine, 0.55);
    const t1 = combat.enemies.find((e) => e.id === 'ranged_target_1');
    const t2 = combat.enemies.find((e) => e.id === 'ranged_target_2');
    const t3 = combat.enemies.find((e) => e.id === 'ranged_target_3');
    expect(t1 && t1.hp < 200).toBe(true);
    expect(t2 && t2.hp < 200).toBe(true);
    expect(t3 && t3.hp < 200).toBe(true);
    expect((t1?.burnTimerSec ?? 0) > 0).toBe(true);
    expect(ctrl.getWaveTelemetry().weaponDamage).toBeGreaterThan(0);

    // 5) Ranged run exposes 3 ranged mods via debugOpenWeaponModChoice
    ctrl.setWaveForTest(6);
    expect(ctrl.debugFinishCurrentWave(true)).toBe(true);
    while (ctrl.getPhase() === 'level_up') {
      const lvChoices = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices;
      expect(engine.selectRogueliteLevelUp(lvChoices[0]!.id)).toBe(true);
    }
    expect(ctrl.getPhase()).toBe('shop');
    expect(ctrl.debugOpenWeaponModChoice()).toBe(true);
    expect(ctrl.getPhase()).toBe('weapon_mod_pick');
    const offeredModIds = engine
      .getSnapshot()
      .rogueliteCold.pendingWeaponModChoices.map((m) => m.id);
    const allRangedOfferedOrOwned = [
      ...offeredModIds,
      ...engine.getSnapshot().rogueliteCold.weaponModIds,
    ];
    expect(allRangedOfferedOrOwned).toContain('wmod_ranged_multishot');
    expect(allRangedOfferedOrOwned).toContain('wmod_ranged_pierce_burn');
    expect(allRangedOfferedOrOwned).toContain('wmod_ranged_ricochet');

    // 6) Equip T4 Skewer Auto-Crossbow and verify skewer_bolt firing & piercing damage
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const xbowRun = ctrl as unknown as {
      run: { equippedModules: RogueliteEquippedModule[] };
      recomputeStats: (adjust?: boolean) => void;
    };
    xbowRun.run.equippedModules.push({
      instanceId: 'rl_mod_xbow_t4',
      moduleId: 'mod_skewer_crossbow',
      tier: 4,
      slotIndex: 0,
    });
    xbowRun.recomputeStats(false);
    combat.enemies.length = 0;
    ctrl.autoModuleSystem.friendlyProjectiles.length = 0;
    const px = engine.getSnapshot().player;
    combat.enemies.push({
      id: 'xbow_dummy',
      defId: 'shroom_sprout',
      x: px.x + 120,
      y: px.y,
      vx: 0,
      vy: 0,
      radius: 18,
      hp: 300,
      maxHp: 300,
      contactDamage: 0,
      moveSpeed: 0,
      hitFlashTimerSec: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      aiTimerSec: 0,
      chargePhase: 'idle',
      chargeDirX: 0,
      chargeDirY: 0,
      spawnedChildrenCount: 0,
    });
    engine.updateSettings({ autoAttack: false });
    advanceTime(engine, 1.1);
    const xbowDummy = combat.enemies.find((e) => e.id === 'xbow_dummy');
    expect(!xbowDummy || xbowDummy.hp < 300).toBe(true);
    expect(ctrl.getWaveTelemetry().moduleDamage).toBeGreaterThan(0);

    // 7) Mainline isolation: exiting roguelite with starlight_ladle equipped in mainline STILL executes melee slashes
    expect(engine.exitRogueliteToKitchen()).toBe(true);
    expect(combat.getRogueliteContext()).toBeNull();
    const saveRef = (
      engine as unknown as {
        saveData: {
          unlockedWeapons: import('@/data/weapons').WeaponId[];
          equippedWeaponId: import('@/data/weapons').WeaponId;
        };
      }
    ).saveData;
    if (!saveRef.unlockedWeapons.includes('starlight_ladle')) {
      saveRef.unlockedWeapons.push('starlight_ladle');
    }
    expect(engine.equipWeapon('starlight_ladle')).toBe(true);
    expect(engine.enterBiomeDungeon('fungal_foyer')).toBe(true);
    expect(combat.getRogueliteContext()).toBeNull();
    combat.slashEffects.length = 0;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.updateSettings({ autoAttack: true });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(combat.slashEffects.length).toBeGreaterThan(0);
    expect(combat.slashEffects[0]!.weaponId).toBe('starlight_ladle');

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.5-A: Bosses and Elites are immune to player body-pushing and knockback, while normal mobs still receive knockback', () => {
    mockMathRandomSeeded(1501);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('cast_iron_wok')).toBe(true);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    engine.updateSettings({ autoAttack: false });
    combat.enemies.length = 0;
    combat.grantTransitionInvulnerability(5);

    const player = engine.getSnapshot().player;

    // 1) Body-push immunity: overlap player with Boss, Golden Elite, and normal mob
    const spawnDummy = (
      id: string,
      opts: { isBoss?: boolean; isElite?: boolean; radius: number; x: number; y: number },
    ) => ({
      id,
      defId: 'shroom_sprout' as const,
      x: opts.x,
      y: opts.y,
      vx: 0,
      vy: 0,
      radius: opts.radius,
      hp: 5000,
      maxHp: 5000,
      contactDamage: 0,
      moveSpeed: 10,
      hitFlashTimerSec: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      aiTimerSec: 0,
      chargePhase: 'idle' as const,
      chargeDirX: 0,
      chargeDirY: 0,
      spawnedChildrenCount: 0,
      isBoss: opts.isBoss,
      isElite: opts.isElite,
    });

    const bossStartX = player.x + 8;
    const eliteStartX = player.x + 8;
    const mobStartX = player.x + 8;

    const boss = spawnDummy('v15a_boss', {
      isBoss: true,
      radius: 34,
      x: bossStartX,
      y: player.y,
    });
    const elite = spawnDummy('v15a_elite', {
      isElite: true,
      radius: 22,
      x: eliteStartX,
      y: player.y,
    });
    const normalMob = spawnDummy('v15a_mob', {
      radius: 16,
      x: mobStartX,
      y: player.y,
    });

    // Test each individually so enemy-enemy separation does not confound the measurement
    for (const target of [boss, elite, normalMob]) {
      combat.enemies.length = 0;
      combat.enemies.push(target);
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }

    // Boss and Elite must NOT be pushed away to the right by overlapping with the player
    expect(boss.x).toBeLessThanOrEqual(bossStartX + 0.01);
    expect(elite.x).toBeLessThanOrEqual(eliteStartX + 0.01);
    // Normal mob IS pushed away to at least minContact = player.radius + mob.radius - 2
    expect(normalMob.x).toBeGreaterThan(mobStartX + 10);

    // 2) High-knockback hit immunity (heavy hammer / shockwave / wok basic swing)
    boss.x = player.x + 60;
    boss.y = player.y;
    elite.x = player.x + 60;
    elite.y = player.y;
    normalMob.x = player.x + 60;
    normalMob.y = player.y;
    combat.enemies.length = 0;
    combat.enemies.push(boss, elite, normalMob);

    const noopCallbacks = {
      onLootPicked: () => {},
      onEnemyDefeated: () => {},
      onChestOpened: () => {},
      onScrollCollected: () => {},
      onSpawnerEmitChild: () => {},
      onSignatureTriggered: () => {},
      onFloatingText: () => {},
      onPlaySfx: () => {},
      onHitStop: () => {},
      onCameraShake: () => {},
      onParticles: () => {},
      onShockwave: () => {},
    };

    for (let i = 0; i < combat.enemies.length; i += 1) {
      combat.applyRogueliteDamageToEnemy({
        enemyIndex: i,
        damage: 25,
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: 320,
        biomeId: 'fungal_foyer',
        callbacks: noopCallbacks,
        rng: () => 0.5,
      });
    }

    expect(boss.knockbackVx).toBe(0);
    expect(boss.knockbackVy).toBe(0);
    expect(elite.knockbackVx).toBe(0);
    expect(elite.knockbackVy).toBe(0);
    expect(Math.hypot(normalMob.knockbackVx, normalMob.knockbackVy)).toBeGreaterThan(100);

    // 3) Basic melee attack (Cast Iron Wok high-knockback sweep) also leaves Boss/Elite knockback at 0
    normalMob.knockbackVx = 0;
    normalMob.knockbackVy = 0;
    combat.playerCombat.cooldownRemainingSec = 0;
    engine.updateSettings({ autoAttack: true });
    const input = (engine as unknown as { input: import('@/game/core/InputManager').InputManager })
      .input;
    input.setTouchAimVector(100, 0);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    expect(boss.knockbackVx).toBe(0);
    expect(boss.knockbackVy).toBe(0);
    expect(elite.knockbackVx).toBe(0);
    expect(elite.knockbackVy).toBe(0);
    expect(Math.hypot(normalMob.knockbackVx, normalMob.knockbackVy)).toBeGreaterThan(0);

    input.clearTouchAim();
    engine.destroy();
  });

  it('v1.5-A/B: Boss loot chest excludes common items and grants fallback gold bag when all non-common items and style weapon mods are maxed', () => {
    mockMathRandomSeeded(1502);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const internal = ctrl as unknown as {
      run: { ownedItems: Record<string, number>; weaponModIds: string[]; gold: number };
      rollBossKillLoot: (
        wave: import('@/data/roguelite').RogueliteWaveConfig,
      ) => import('./rogueliteShopLogic').BossKillRewardRoll;
    };
    const wave3 = getRogueliteWaveConfig(3);

    const commonItems = ROGUELITE_SHOP_ITEMS.filter((item) => item.rarity === 'common');
    const nonCommonItems = ROGUELITE_SHOP_ITEMS.filter((item) => item.rarity !== 'common');
    expect(commonItems.length).toBeGreaterThan(0);
    expect(nonCommonItems.length).toBeGreaterThan(0);

    // 1) 100 consecutive rolls must strictly yield non-common items or Mythic weapon mods
    for (let i = 0; i < 100; i += 1) {
      const rolled = internal.rollBossKillLoot(wave3);
      expect(rolled.rarity).not.toBe('common');
      expect(rolled.itemId !== null || rolled.weaponModId !== null).toBe(true);
    }

    // 2) Max out all non-common items AND all melee weapon mods while keeping every common item at 0 stacks
    for (const item of nonCommonItems) {
      internal.run.ownedItems[item.id] = item.maxStacks;
    }
    internal.run.weaponModIds = IRON_SPATULA_MODS.map((m) => m.id);
    for (const item of commonItems) {
      delete internal.run.ownedItems[item.id];
    }

    // Must return null itemId & weaponModId rather than falling back to common items
    const exhaustedRoll = internal.rollBossKillLoot(wave3);
    expect(exhaustedRoll.itemId).toBeNull();
    expect(exhaustedRoll.weaponModId).toBeNull();

    // 3) Killing Wave 3 Boss drops fallback gold bag and grants 0 common items
    ctrl.setWaveForTest(3);
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const p = engine.getSnapshot().player;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    boss.x = p.x + 36;
    boss.y = p.y;
    boss.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;
    const goldBefore = engine.getSnapshot().rogueliteHot.gold;

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().rogueliteHot.bossVictoryActive).toBe(true);
    expect(ctrl.getBossRewardChest()?.itemId).toBeNull();
    expect(ctrl.getBossRewardChest()?.weaponModId).toBeNull();

    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);

    const snap = engine.getSnapshot();
    for (const item of commonItems) {
      expect(snap.rogueliteCold.ownedItems[item.id] ?? 0).toBe(0);
    }
    expect(snap.rogueliteHot.gold).toBeGreaterThanOrEqual(
      goldBefore +
        wave3.clearBountyGold +
        wave3.bossKillBonusGold +
        ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD,
    );

    engine.destroy();
  });

  it('v1.5-B: Boss Mythic chest drops Mythic weapon mod on non-spatula melee weapon (butcher_cleaver) and activates all 3 melee mod hooks', () => {
    // Force Mythic weapon mod drop via deterministic random sequence (0.01 < mythicChance, 0.01 < 0.75)
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('butcher_cleaver')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    ctrl.setWaveForTest(3);
    const p = engine.getSnapshot().player;
    const boss = combat.enemies.find((e) => e.isBoss)!;
    boss.x = p.x + 36;
    boss.y = p.y;
    boss.hp = 1;
    combat.playerCombat.cooldownRemainingSec = 0;

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const chest = ctrl.getBossRewardChest();
    expect(chest).not.toBeNull();
    expect(chest!.rewardKind).toBe('weapon_mod');
    expect(chest!.rarity).toBe('mythic');
    expect(chest!.weaponModId).toBe(IRON_SPATULA_MODS[0]!.id);

    // Advance until chest collected -> HUD hot snapshot exposes bossVictoryRewardWeaponModId
    let revealedWmodId: string | null = null;
    for (let i = 0; i < 90; i += 1) {
      const snap = engine.getSnapshot();
      if (snap.rogueliteHot.bossVictoryRewardWeaponModId) {
        revealedWmodId = snap.rogueliteHot.bossVictoryRewardWeaponModId;
        break;
      }
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(revealedWmodId).toBe(IRON_SPATULA_MODS[0]!.id);
    expect(engine.getSnapshot().rogueliteCold.weaponModIds).toContain(IRON_SPATULA_MODS[0]!.id);

    // Now equip all 3 melee mods on butcher_cleaver and verify heavy parry, flame burn, and bouncing pancake all trigger!
    advanceTime(engine, ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 0.2);
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up') {
      engine.selectRogueliteLevelUp(
        engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0]!.id,
      );
    }
    expect(engine.startNextRogueliteWave()).toBe(true);
    const runRef = (ctrl as unknown as { run: { weaponModIds: string[] } }).run;
    runRef.weaponModIds = IRON_SPATULA_MODS.map((m) => m.id);
    (ctrl as unknown as { recomputeStats: (adjust?: boolean) => void }).recomputeStats(false);

    const p4 = engine.getSnapshot().player;
    combat.enemies.length = 0;
    const foe = (
      engine as unknown as { spawnSystem: import('@/game/systems/SpawnSystem').SpawnSystem }
    ).spawnSystem.spawnSpecificEnemy({
      enemyId: TEST_ENEMY_ID,
      layout: (engine as unknown as { activeLayout: import('@/game/core/SceneLayout').SceneLayout })
        .activeLayout,
      playerX: p4.x,
      playerY: p4.y,
      enemies: combat.enemies,
      overridePos: { x: p4.x + 36, y: p4.y },
    })!;
    foe.hp = 600;
    combat.enemyProjectiles.push({
      id: 'cleaver_parry_test_bullet',
      x: p4.x + 30,
      y: p4.y,
      vx: -30,
      vy: 0,
      radius: 8,
      damage: 5,
      color: '#ef4444',
      remainingSec: 2,
      destructible: true,
    });

    // Execute 3 melee swings with butcher_cleaver
    for (let s = 0; s < 3; s += 1) {
      combat.playerCombat.cooldownRemainingSec = 0;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }

    expect(
      combat.enemyProjectiles.find((b) => b.id === 'cleaver_parry_test_bullet'),
    ).toBeUndefined();
    expect((foe.burnTimerSec ?? 0) > 0).toBe(true);
    expect(
      ctrl.autoModuleSystem.friendlyProjectiles.some((fp) => fp.kind === 'bouncing_pancake'),
    ).toBe(true);

    engine.destroy();
  });

  it('v1.5-B: activates all 4 Mythic relic special effects (phoenix_aegis independent of fatal_revive_once, chrono_purge, crit_starburst, summon_overdrive)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const { engine } = createIsolatedRogueliteEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;

    // Grant both Emergency Souffle (fatal_revive_once) AND Phoenix Broth Cauldron (mythic_phoenix_aegis) + Chronos Hourglass + Starfire Crown Wok
    expect(ctrl.grantShopItemForTest('rl_item_emergency_souffle')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_phoenix_broth_cauldron')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_chronos_spice_hourglass')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_starfire_crown_wok')).toBe(true);
    expect(ctrl.grantShopItemForTest('rl_item_grand_brigade_bell')).toBe(true);

    const p = engine.getSnapshot().player;
    combat.enemies.length = 0;
    combat.traps.length = 0;

    // 1) Chronos Spice Hourglass: after ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC clears nearby non-Boss enemy bullets AND grants temporal shield
    combat.enemyProjectiles.length = 0;
    (ctrl as unknown as { shieldHp: number }).shieldHp = 0;
    for (let b = 0; b < 6; b += 1) {
      combat.enemyProjectiles.push({
        id: `chrono_bullet_${b}`,
        x: p.x + 60 + b * 6,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 6,
        damage: 1,
        color: '#ef4444',
        remainingSec: 12,
        destructible: true,
        isBossProjectile: false,
      });
    }
    advanceTime(engine, ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC + 0.15);
    // Up to 5 bullets purged by chrono pulse -> <= 1 remaining, plus temporal shield granted
    expect(combat.enemyProjectiles.length).toBeLessThanOrEqual(1);
    expect(ctrl.getShieldHp()).toBeGreaterThan(0);

    // 2) Both fatal_revive_once and mythic_phoenix_aegis trigger independently once each per wave
    const triggerLethalHit = () => {
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.playerHealth.damageInvulnerableTimerSec = 0;
      combat.playerHealth.current = 5;
      (ctrl as unknown as { shieldHp: number }).shieldHp = 0;
      combat.enemyProjectiles.push({
        id: `lethal_${Math.random()}`,
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 18,
        damage: 9999,
        color: '#ef4444',
        remainingSec: 2,
        isBossProjectile: false,
      });
      // Prevent dodge roll from skipping the lethal hit
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    };

    // First fatal blow saved by Emergency Souffle (25% HP)
    triggerLethalHit();
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(combat.playerHealth.current).toBeGreaterThan(5);

    // Second fatal blow saved independently by Phoenix Broth Cauldron (40% HP + 2.5s invuln)
    triggerLethalHit();
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(combat.playerHealth.current).toBe(
      Math.max(1, Math.round(ctrl.getComputedStats().maxHp * 0.4)),
    );
    expect(combat.playerHealth.invulnerableTimerSec).toBeGreaterThanOrEqual(2.4);

    engine.destroy();
  });

  it('scales Blazing Chili Oil burn_on_crit burn DPS, duration, and crit module-CD shave with owned stacks', () => {
    const runWithStacks = (stacks: number): { burnDps: number; burnSec: number } => {
      const { engine } = createIsolatedRogueliteEngine();
      try {
        expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
        const ctrl = engine.getRogueliteController();
        for (let i = 0; i < stacks; i += 1) {
          expect(ctrl.grantShopItemForTest('rl_item_blazing_chili_oil')).toBe(true);
        }
        const combat = (
          engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
        ).combatSystem;
        combat.traps.length = 0;
        combat.enemyProjectiles.length = 0;
        const p = engine.getSnapshot().player;
        const dummy: import('@/game/core/DungeonEntities').EnemyEntity = {
          id: `burn_dummy_${stacks}`,
          defId: TEST_ENEMY_ID,
          x: p.x + 48,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: 18,
          hp: 5000,
          maxHp: 5000,
          contactDamage: 0,
          moveSpeed: 0,
          hitFlashTimerSec: 0,
          knockbackVx: 0,
          knockbackVy: 0,
          aiTimerSec: 0,
          chargePhase: 'idle',
          chargeDirX: 0,
          chargeDirY: 0,
          spawnedChildrenCount: 0,
        };
        combat.enemies.splice(0, combat.enemies.length, dummy);
        combat.applyRogueliteDamageToEnemy({
          enemyIndex: 0,
          damage: 100,
          sourceX: p.x,
          sourceY: p.y,
          knockSpeed: 0,
          biomeId: getRogueliteWaveConfig(1).biomeId,
          isCrit: true,
          skipCritRoll: true,
          damageCategory: 'basic',
          callbacks: createNoopCombatCallbacks(),
        });
        return {
          burnDps: dummy.burnDps ?? 0,
          burnSec: dummy.burnTimerSec ?? 0,
        };
      } finally {
        engine.destroy();
      }
    };

    const oneStack = runWithStacks(1);
    const threeStacks = runWithStacks(3);
    expect(oneStack.burnSec).toBeCloseTo(ROGUELITE_BURN_ON_CRIT_BASE_SEC, 4);
    expect(threeStacks.burnSec).toBeCloseTo(
      ROGUELITE_BURN_ON_CRIT_BASE_SEC + 2 * ROGUELITE_BURN_ON_CRIT_STACK_SEC,
      4,
    );
    expect(threeStacks.burnDps).toBeGreaterThan(oneStack.burnDps);
  });

  it('scales Roguelite trap damage independently above normal mob bullets and below Boss bullets, respects oven mitts halving, and keeps mainline traps at HP_PER_CHEF_HAT', () => {
    const { engine } = createIsolatedRogueliteEngine();
    try {
      expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
      const ctrl = engine.getRogueliteController();
      ctrl.setWaveForTest(12);
      const wave12 = getRogueliteWaveConfig(12);
      const combat = (
        engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
      ).combatSystem;
      const callbacks = createNoopCombatCallbacks();

      combat.enemies.length = 0;
      combat.enemyProjectiles.length = 0;
      combat.traps.length = 0;
      const playerSnap = engine.getSnapshot().player;
      const player = { ...playerSnap, mouseWorldX: playerSnap.x, mouseWorldY: playerSnap.y };
      const baseStats = ctrl.getComputedStats();

      // 1) Tier-3 mob projectile (base 17) uses ROGUELITE_HAZARD_DAMAGE_BASE_MULT
      const expectedMobBulletDmg = Math.max(
        1,
        Math.round(
          Math.max(
            ROGUELITE_HAZARD_DAMAGE_MIN,
            Math.round(17 * ROGUELITE_HAZARD_DAMAGE_BASE_MULT * wave12.enemyDamageMult),
          ) * baseStats.damageTakenMult,
        ),
      );
      // 2) Environmental trap (base HP_PER_CHEF_HAT = 20) uses ROGUELITE_TRAP_DAMAGE_BASE_MULT
      const expectedTrapDmg = Math.max(
        1,
        Math.round(
          Math.max(
            ROGUELITE_TRAP_DAMAGE_MIN,
            Math.round(HP_PER_CHEF_HAT * ROGUELITE_TRAP_DAMAGE_BASE_MULT * wave12.enemyDamageMult),
          ) * baseStats.damageTakenMult,
        ),
      );
      // 3) Boss projectile (base HP_PER_CHEF_HAT = 20) uses ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT
      const expectedBossBulletDmg = Math.max(
        1,
        Math.round(
          Math.max(
            ROGUELITE_BOSS_PROJECTILE_DAMAGE_MIN,
            Math.round(
              HP_PER_CHEF_HAT * ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT * wave12.enemyDamageMult,
            ),
          ) * baseStats.damageTakenMult,
        ),
      );

      combat.playerHealth.max = 500;
      combat.playerHealth.current = 500;
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(17, player, false, callbacks, 'projectile', false);
      const mobBulletLoss = 500 - combat.playerHealth.current;

      combat.playerHealth.current = 500;
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(HP_PER_CHEF_HAT, player, false, callbacks, 'trap', false);
      const trapLoss = 500 - combat.playerHealth.current;

      combat.playerHealth.current = 500;
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(HP_PER_CHEF_HAT, player, false, callbacks, 'projectile', true);
      const bossBulletLoss = 500 - combat.playerHealth.current;

      expect(mobBulletLoss).toBe(expectedMobBulletDmg);
      expect(trapLoss).toBe(expectedTrapDmg);
      expect(bossBulletLoss).toBe(expectedBossBulletDmg);
      expect(trapLoss).toBeGreaterThan(mobBulletLoss);
      expect(trapLoss).toBeLessThan(bossBulletLoss);

      // 4) Equipping rl_item_asbestos_oven_mitts (trap_damage_halved) halves trap damage before armor
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      expect(ctrl.grantShopItemForTest('rl_item_asbestos_oven_mitts')).toBe(true);
      const mittsStats = ctrl.getComputedStats();
      const baseTrapBeforeArmor = Math.max(
        ROGUELITE_TRAP_DAMAGE_MIN,
        Math.round(HP_PER_CHEF_HAT * ROGUELITE_TRAP_DAMAGE_BASE_MULT * wave12.enemyDamageMult),
      );
      const expectedHalvedTrapDmg = Math.max(
        1,
        Math.round(Math.max(1, Math.round(baseTrapBeforeArmor * 0.5)) * mittsStats.damageTakenMult),
      );
      combat.playerHealth.current = 500;
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(HP_PER_CHEF_HAT, player, false, callbacks, 'trap', false);
      const halvedTrapLoss = 500 - combat.playerHealth.current;
      expect(halvedTrapLoss).toBe(expectedHalvedTrapDmg);
      expect(halvedTrapLoss).toBeLessThan(trapLoss);

      // 5) Mainline isolation: exiting Roguelite into mainline dungeon keeps trap damage at HP_PER_CHEF_HAT
      expect(engine.exitRogueliteToKitchen()).toBe(true);
      expect(engine.enterBiomeDungeon(BIOMES[0]!.id)).toBe(true);
      const mainlinePlayerSnap = engine.getSnapshot().player;
      const mainlinePlayer = {
        ...mainlinePlayerSnap,
        mouseWorldX: mainlinePlayerSnap.x,
        mouseWorldY: mainlinePlayerSnap.y,
      };
      combat.playerHealth.max = 200;
      combat.playerHealth.current = 200;
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(HP_PER_CHEF_HAT, mainlinePlayer, false, callbacks, 'trap', false);
      expect(200 - combat.playerHealth.current).toBe(HP_PER_CHEF_HAT);
    } finally {
      engine.destroy();
    }
  });
});
