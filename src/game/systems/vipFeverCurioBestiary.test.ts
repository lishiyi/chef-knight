import { describe, expect, it } from 'vitest';
import {
  EMBER_CHARCOAL_CONFIG,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  SAVE_SCHEMA_VERSION,
} from '@/config/constants';
import {
  BIOME_BOSS_BY_BIOME,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
  SKILL_MECHANIC_CONSTANTS,
  SKILL_TREE_NODES,
} from '@/data';
import { GameEngine, getDungeonLayout, SaveManager, type StorageBackend } from '@/game/core';
import type { DungeonCurioEntity } from '@/game/core/DungeonEntities';
import {
  CombatSystem,
  CookingSystem,
  computeEffectiveStats,
  DUNGEON_CURIO_KINDS,
  FEATURED_RECIPE_MULTIPLIER,
  getLayerCurioSpawnChance,
  SpawnSystem,
  VIP_CUSTOMER_GOLD_MULTIPLIER,
  VIP_CUSTOMER_SPAWN_CHANCE,
  VIP_CUSTOMER_SPICE_GIFT_CHANCE,
  VIP_MAX_PER_DAY,
  WOK_FEVER_DURATION_SEC,
  WOK_FEVER_FIRST_THRESHOLD,
} from '@/game/systems';

function createMemoryStorage(): {
  storage: StorageBackend;
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
      removeItem: (key) => {
        store.delete(key);
      },
    },
  };
}

describe('VIP Royal Goblin, Wok Fever, 6 Dungeon Curios & Bestiary/Records', () => {
  it('spawns VIP Goblin only after returning from dungeon (12% chance, max 3 per day) and pays 2x Gold + 30% +1 Spice Bag while Featured is 1.5x', () => {
    expect(VIP_CUSTOMER_SPAWN_CHANCE).toBe(0.12);
    expect(VIP_CUSTOMER_GOLD_MULTIPLIER).toBe(2.0);
    expect(VIP_CUSTOMER_SPICE_GIFT_CHANCE).toBe(0.3);
    expect(VIP_MAX_PER_DAY).toBe(3);
    expect(FEATURED_RECIPE_MULTIPLIER).toBe(1.5);

    const cooking = new CookingSystem();
    cooking.init({ emit: () => {} } as never);

    // Before first dungeon run, VIP quota is 0 even with low RNG roll
    expect(cooking.isVipAvailableThisVisit()).toBe(false);
    expect(cooking.getVipRemainingThisVisit()).toBe(0);
    cooking.stepKitchen({
      dtSec: 3.0,
      nearCauldron: false,
      nearCounter: false,
      allowAutoInteract: false,
      goblinCookCount: 0,
      goblinServerCount: 0,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes: {},
      cookSpeedMult: 1,
      dishPriceMult: 1,
      rng: () => 0.01,
      callbacks: {
        onCookStarted: () => {},
        onDishCooked: () => {},
        onDishServed: () => {},
      },
    });
    expect(cooking.hasVipCustomer()).toBe(false);

    // Returning from dungeon unlocks up to 3 VIP visits for the day
    cooking.markReturnedFromDungeon();
    expect(cooking.isVipAvailableThisVisit()).toBe(true);
    expect(cooking.getVipRemainingThisVisit()).toBe(3);

    // Roll >= 12% does NOT consume any VIP quota
    cooking.stepKitchen({
      dtSec: 3.0,
      nearCauldron: false,
      nearCounter: false,
      allowAutoInteract: false,
      goblinCookCount: 0,
      goblinServerCount: 0,
      maxCustomerQueue: 6,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes: {},
      cookSpeedMult: 1,
      dishPriceMult: 1,
      rng: () => 0.5,
      callbacks: {
        onCookStarted: () => {},
        onDishCooked: () => {},
        onDishServed: () => {},
      },
    });
    expect(cooking.hasVipCustomer()).toBe(false);
    expect(cooking.getVipRemainingThisVisit()).toBe(3);

    // Roll < 12% spawns 1st VIP and decrements daily quota 3 -> 2
    cooking.stepKitchen({
      dtSec: 3.0,
      nearCauldron: false,
      nearCounter: false,
      allowAutoInteract: false,
      goblinCookCount: 0,
      goblinServerCount: 0,
      maxCustomerQueue: 8,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes: {},
      cookSpeedMult: 1,
      dishPriceMult: 1,
      rng: () => 0.05,
      callbacks: {
        onCookStarted: () => {},
        onDishCooked: () => {},
        onDishServed: () => {},
      },
    });
    expect(cooking.hasVipCustomer()).toBe(true);
    expect(cooking.getVipRemainingThisVisit()).toBe(2);

    // Serving a VIP pays 2x Gold and grants +1 Spice Bag when roll < 0.30, and allows up to 3 VIPs per day
    const cooking2 = new CookingSystem();
    cooking2.init({ emit: () => {} } as never);
    cooking2.markReturnedFromDungeon();
    expect(cooking2.spawnVipCustomerNow()).toBe(true);
    expect(cooking2.getVipRemainingThisVisit()).toBe(2);
    expect(cooking2.spawnVipCustomerNow()).toBe(false); // max 1 VIP in queue at a time

    const mushroomSoup = RECIPES_BY_ID.get('mushroom_soup')!;
    let earnedGold = 0;
    let servedVip = false;
    let spiceGift = 0;
    const res = cooking2.tryServeOne({
      cookedDishes: { mushroom_soup: 1 },
      dishPriceMult: 1,
      rng: () => 0.1,
      onDishServed: (_recipe, gold, _seasoned, _featured, isVip, gift) => {
        earnedGold = gold;
        servedVip = Boolean(isVip);
        spiceGift = gift ?? 0;
      },
    });
    expect(res.served).toBe(true);
    expect(servedVip).toBe(true);
    expect(earnedGold).toBe(Math.round(mushroomSoup.sellPriceGold * 2));
    expect(spiceGift).toBe(1);
    expect(cooking2.getDepartingCustomers()[0]?.isVip).toBe(true);

    // Can spawn 2nd and 3rd VIP after serving previous VIP, then daily quota hits 0
    expect(cooking2.spawnVipCustomerNow()).toBe(true);
    expect(cooking2.getVipRemainingThisVisit()).toBe(1);
    cooking2.stepKitchen({
      dtSec: 0.5,
      nearCauldron: false,
      nearCounter: true,
      allowAutoInteract: true,
      goblinCookCount: 0,
      goblinServerCount: 0,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes: { mushroom_soup: 1 },
      cookSpeedMult: 1,
      dishPriceMult: 1,
      callbacks: {
        onCookStarted: () => {},
        onDishCooked: () => {},
        onDishServed: () => {},
      },
    });
    expect(cooking2.spawnVipCustomerNow()).toBe(true);
    expect(cooking2.getVipRemainingThisVisit()).toBe(0);
    expect(cooking2.isVipAvailableThisVisit()).toBe(false);
  });

  it('tracks Wok Fever kill combo, ignites 5s Fever at 15 kills, persists across layer clears, and decays after 3.2s', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('fungal_foyer', 1);
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    const makeNoopCallbacks = () => ({
      onLootPicked: () => {},
      onEnemyDefeated: () => {},
      onChestOpened: () => {},
      onScrollCollected: () => {},
      onSpawnerEmitChild: () => {},
      onSignatureTriggered: () => {},
      onPlaySfx: () => {},
      onHitStop: () => {},
      onCameraShake: () => {},
      onFloatingText: () => {},
    });

    // Place 15 weak mushrooms right in front of the player
    for (let i = 0; i < WOK_FEVER_FIRST_THRESHOLD; i += 1) {
      combat.enemies.push({
        id: `m_${i}`,
        defId: 'mushroom',
        x: 640,
        y: 360,
        vx: 0,
        vy: 0,
        knockbackVx: 0,
        knockbackVy: 0,
        radius: 16,
        hp: 1,
        maxHp: 1,
        contactDamage: 0,
        moveSpeed: 0,
        hitFlashTimerSec: 0,
        aiTimerSec: 0,
        spawnedChildrenCount: 0,
        chargePhase: 'idle',
        chargeDirX: 0,
        chargeDirY: 0,
      });
    }

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: {
        x: 620,
        y: 360,
        vx: 0,
        vy: 0,
        radius: 18,
        aimAngleRad: 0,
        isMoving: false,
        mouseWorldX: 640,
        mouseWorldY: 360,
      },
      stats,
      attackRequested: true,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: true,
      dropRateMult: 1,
      callbacks: makeNoopCallbacks(),
      rng: () => 0.9,
    });

    expect(combat.getComboCount()).toBe(15);
    expect(combat.getFeverRemainingSec()).toBeCloseTo(WOK_FEVER_DURATION_SEC, 1);

    // Layer transitions clear entities but preserve combo & Fever
    combat.clearLayerEntities();
    expect(combat.getComboCount()).toBe(15);
    expect(combat.getFeverRemainingSec()).toBeGreaterThan(4.5);

    // Combo decays back to 0 after 3.2s without kills
    combat.stepCombat({
      dtSec: combat.getComboWindowSec() + 0.2,
      layout,
      player: {
        x: 620,
        y: 360,
        vx: 0,
        vy: 0,
        radius: 18,
        aimAngleRad: 0,
        isMoving: false,
        mouseWorldX: 640,
        mouseWorldY: 360,
      },
      stats,
      attackRequested: false,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: makeNoopCallbacks(),
    });
    expect(combat.getComboCount()).toBe(0);

    // resetRun clears everything cleanly
    combat.resetRun();
    expect(combat.getComboCount()).toBe(0);
    expect(combat.getFeverRemainingSec()).toBe(0);
  });

  it('spawns progressive per-layer curios (15%/20%/25%/30%) and resolves all 7 curio effects in one slash', () => {
    expect(DUNGEON_CURIO_KINDS).toHaveLength(7);
    expect(getLayerCurioSpawnChance(1)).toBe(0.15);
    expect(getLayerCurioSpawnChance(2)).toBe(0.2);
    expect(getLayerCurioSpawnChance(3)).toBe(0.25);
    expect(getLayerCurioSpawnChance(4)).toBe(0.3);

    // Verify per-layer boundary roll
    const spawner = new SpawnSystem();
    const curios: DungeonCurioEntity[] = [];
    spawner.populateLayerObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: getDungeonLayout('fungal_foyer', 1),
      playerX: 600,
      playerY: 400,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: [],
      scrolls: [],
      traps: [],
      curios,
      rng: () => 0.14,
    });
    expect(curios).toHaveLength(1);
    const curiosMiss: DungeonCurioEntity[] = [];
    spawner.populateLayerObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: getDungeonLayout('fungal_foyer', 1),
      playerX: 600,
      playerY: 400,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: [],
      scrolls: [],
      traps: [],
      curios: curiosMiss,
      rng: () => 0.16,
    });
    expect(curiosMiss).toHaveLength(0);

    // Verify all 7 curio rewards
    const combat = new CombatSystem();
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    let spiceCollected = 0;
    let charcoalCollected = 0;
    let lootPickedCount = 0;
    const openedKinds: string[] = [];
    const callbacks = {
      onLootPicked: (_id: string, qty: number) => {
        lootPickedCount += qty;
      },
      onEnemyDefeated: () => {},
      onChestOpened: () => {},
      onCurioOpened: (c: DungeonCurioEntity) => {
        openedKinds.push(c.kind);
      },
      onSpiceBagCollected: (qty: number) => {
        spiceCollected += qty;
      },
      onEmberCharcoalCollected: (qty: number) => {
        charcoalCollected += qty;
      },
      onScrollCollected: () => {},
      onSpawnerEmitChild: () => {},
      onSignatureTriggered: () => {},
      onPlaySfx: () => {},
      onHitStop: () => {},
      onCameraShake: () => {},
      onFloatingText: () => {},
    };

    const makeCurio = (kind: DungeonCurioEntity['kind']): DungeonCurioEntity => ({
      id: `c_${kind}`,
      kind,
      x: 500,
      y: 400,
      radius: 24,
      hp: 1,
      maxHp: 1,
      hitFlashTimerSec: 0,
      opened: false,
    });

    // 1) ingredient_pot -> +4 biome ingredients on floor
    combat.smashCurio(makeCurio('ingredient_pot'), 'fungal_foyer', 1, callbacks, () => 0.2);
    expect(combat.lootDrops).toHaveLength(4);
    for (const drop of combat.lootDrops) {
      expect(INGREDIENTS_BY_ID.get(drop.ingredientId)?.biomeId).toBe('fungal_foyer');
    }

    // 2) magnet_brazier -> immediately collects all floor loot + spice bags AND gently pulls enemies toward player
    combat.seasoningBags.push({
      id: 'bag_1',
      x: 100,
      y: 100,
      radius: 16,
      quantity: 1,
      ageSec: 0,
      magnetized: false,
      collected: false,
    });
    combat.enemies.push({
      id: 'mag_enemy_far',
      defId: 'mushroom_slime',
      x: 680,
      y: 300,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: 18,
      hp: 30,
      maxHp: 30,
      contactDamage: 0,
      moveSpeed: 60,
      hitFlashTimerSec: 0,
      aiTimerSec: 0,
      spawnedChildrenCount: 0,
      chargePhase: 'idle',
      chargeDirX: 0,
      chargeDirY: 0,
    });
    combat.smashCurio(makeCurio('magnet_brazier'), 'fungal_foyer', 1, callbacks, () => 0.5, {
      x: 300,
      y: 300,
      radius: 20,
    });
    expect(combat.lootDrops).toHaveLength(0);
    expect(lootPickedCount).toBe(4);
    expect(spiceCollected).toBe(1);
    // Smooth animated pull: enemy does not teleport on frame 0, instead schedules a 0.36s pull of 240px toward player
    const pulledEnemy = combat.enemies[0]!;
    expect(pulledEnemy.x).toBe(680);
    expect(pulledEnemy.magnetPullTimerSec).toBeCloseTo(0.36, 4);
    expect(pulledEnemy.magnetPullTargetX).toBeCloseTo(440, 2);
    combat.enemies.length = 0;

    // 3) spice_barrel -> scatters 2 spice bags onto the floor (zero immediate credit, zero extra ingredients)
    const spiceBagsBeforeBarrel = combat.seasoningBags.filter((b) => !b.collected).length;
    combat.smashCurio(makeCurio('spice_barrel'), 'fungal_foyer', 1, callbacks, () => 0.5);
    expect(spiceCollected).toBe(1);
    const activeSpiceBags = combat.seasoningBags.filter((b) => !b.collected);
    expect(activeSpiceBags).toHaveLength(spiceBagsBeforeBarrel + 2);
    for (const bag of activeSpiceBags) {
      expect(Math.hypot(bag.vx ?? 0, bag.vy ?? 0)).toBeGreaterThan(0);
      expect(bag.pickupDelaySec ?? 0).toBeGreaterThan(0);
    }
    expect(combat.lootDrops).toHaveLength(0);

    // 3b) charcoal_kiln -> scatters EMBER_CHARCOAL_CONFIG.curioDrop ember charcoal onto the floor (zero immediate credit)
    combat.smashCurio(makeCurio('charcoal_kiln'), 'fungal_foyer', 1, callbacks, () => 0.5);
    expect(charcoalCollected).toBe(0);
    const activeCharcoalDrops = combat.emberCharcoalDrops.filter((d) => !d.collected);
    expect(activeCharcoalDrops).toHaveLength(EMBER_CHARCOAL_CONFIG.curioDrop);
    for (const drop of activeCharcoalDrops) {
      expect(Math.hypot(drop.vx ?? 0, drop.vy ?? 0)).toBeGreaterThan(0);
      expect(drop.pickupDelaySec ?? 0).toBeGreaterThan(0);
    }
    expect(combat.lootDrops).toHaveLength(0);

    // 4) healing_soup_pot -> heals +1 Chef Hat (20 HP) when injured, or drops +3 biome ingredients at full HP
    combat.playerHealth.current = combat.playerHealth.max - HP_PER_CHEF_HAT;
    combat.smashCurio(makeCurio('healing_soup_pot'), 'fungal_foyer', 1, callbacks, () => 0.5);
    expect(combat.playerHealth.current).toBe(combat.playerHealth.max);
    expect(combat.lootDrops).toHaveLength(0);

    combat.smashCurio(makeCurio('healing_soup_pot'), 'fungal_foyer', 1, callbacks, () => 0.5);
    expect(combat.lootDrops).toHaveLength(3);

    // 5) chili_jar -> damages nearby enemies & ignites 5s Wok Fever
    combat.enemies.push({
      id: 'near_mob',
      defId: 'mushroom',
      x: 540,
      y: 400,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: 16,
      hp: 10,
      maxHp: 10,
      contactDamage: 0,
      moveSpeed: 0,
      hitFlashTimerSec: 0,
      aiTimerSec: 0,
      spawnedChildrenCount: 0,
      chargePhase: 'idle',
      chargeDirX: 0,
      chargeDirY: 0,
    });
    combat.smashCurio(makeCurio('chili_jar'), 'fungal_foyer', 1, callbacks, () => 0.9);
    expect(combat.enemies).toHaveLength(0);
    expect(combat.getFeverRemainingSec()).toBeCloseTo(WOK_FEVER_DURATION_SEC, 1);

    // 6) time_hourglass -> adds +5s inside GameEngine
    const engine = new GameEngine(
      new SaveManager('test_curio_hourglass', createMemoryStorage().storage),
    );
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    const beforeTime = engine.getSnapshot().run.timeRemainingSec;
    const p = engine.getSnapshot().player;
    engine.spawnDebugCurio('time_hourglass', { x: p.x + 28, y: p.y });
    engine.setAutoAttack(true);
    for (let i = 0; i < 6; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().run.timeRemainingSec).toBeGreaterThan(beforeTime + 3.5);
    engine.destroy();

    expect(openedKinds).toEqual([
      'ingredient_pot',
      'magnet_brazier',
      'spice_barrel',
      'charcoal_kiln',
      'healing_soup_pot',
      'healing_soup_pot',
      'chili_jar',
    ]);
  });

  it('persists Bestiary kill counts, updates Personal Best records, and safely hydrates legacy v3 saves', () => {
    const { storage, store } = createMemoryStorage();
    // Simulate a legacy v3 save with clearedBiomes but without new bestiary/record fields
    const legacyV3 = {
      version: SAVE_SCHEMA_VERSION,
      updatedAtIso: new Date().toISOString(),
      currencies: { gold: 500, greenGems: 5, redGems: 2 },
      inventory: {},
      cookedDishes: {},
      seasoningBags: 1,
      seasonedDishCount: 0,
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
      clearedBiomes: ['fungal_foyer'],
      selectedBiomeId: 'fungal_foyer',
      unlockedRecipes: ['mushroom_soup'],
      selectedRecipeId: 'mushroom_soup',
      skillLevels: {},
      activeQuests: [],
      unlockedAchievements: [],
      totalRunsCompleted: 2,
      introSeen: true,
      endingSeen: false,
      lateTierNoticeSeen: false,
      settings: {},
    };
    store.set('test_bestiary_legacy', JSON.stringify(legacyV3));

    const saveManager = new SaveManager('test_bestiary_legacy', storage);
    const loaded = saveManager.load();
    expect(saveManager.getLastLoadOutcome()).toBe('loaded');
    const b1Boss = BIOME_BOSS_BY_BIOME.get('fungal_foyer')!;
    expect(loaded.bossKillCounts[b1Boss.id]).toBe(1);
    expect(loaded.enemyKillCounts).toEqual({});
    expect(loaded.biomeBestRecords).toEqual({});
    // Legacy save with totalRunsCompleted=2 safely hydrates businessDay to 3
    expect(loaded.businessDay).toBe(3);

    // Run a dungeon session in GameEngine, kill monsters, settle, and verify records + Day increment + VIP return reset
    const engine = new GameEngine(saveManager);
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().businessDay).toBe(3);
    engine.goToScene('dungeon');
    expect(engine.getSnapshot().businessDay).toBe(4);
    engine.spawnDebugEnemy('mushroom');
    engine.spawnDebugEnemy('tomato');
    engine.clearScreenEnemies();

    const snapDuring = engine.getSnapshot();
    expect(snapDuring.enemyKillCounts['mushroom']).toBeGreaterThanOrEqual(1);
    expect(snapDuring.enemyKillCounts['tomato']).toBeGreaterThanOrEqual(1);

    engine.forceTimeoutSettlement();
    const resultSnap = engine.getSnapshot();
    expect(resultSnap.lastRunSummary?.newKillsRecord).toBe(true);
    expect(resultSnap.biomeBestRecords['fungal_foyer']?.bestRunKills).toBeGreaterThanOrEqual(2);

    // Returning from result screen to kitchen activates the VIP quota
    engine.goToScene('kitchen');
    expect(engine.spawnDebugVipCustomer()).toBe(true);
    expect(engine.getSnapshot().cooking.hasVipCustomer).toBe(true);
    engine.destroy();
  });

  it('applies discrete 4-tier Goblin Sous-Chef & Waiter, 16-level High Flame Burner, removed dungeon exit, and explicit Wok Fever notice', () => {
    const lv0 = computeEffectiveStats({});
    const lv1Cook = computeEffectiveStats({ bottom_goblin_cook: 1 });
    const lv2Cook = computeEffectiveStats({ bottom_goblin_cook: 2 });
    const lv3Cook = computeEffectiveStats({ bottom_goblin_cook: 3 });
    const lv4Cook = computeEffectiveStats({ bottom_goblin_cook: 4 });
    expect(lv1Cook.goblinCookCount).toBe(1);
    expect(lv1Cook.cookSpeedMult - lv0.cookSpeedMult).toBeCloseTo(0, 5);
    expect(lv2Cook.cookSpeedMult - lv0.cookSpeedMult).toBeCloseTo(
      SKILL_MECHANIC_CONSTANTS.goblinCookSpeedStep,
      5,
    );
    expect(lv3Cook.goblinCookCount).toBe(2);
    expect(lv4Cook.cookSpeedMult - lv0.cookSpeedMult).toBeCloseTo(
      SKILL_MECHANIC_CONSTANTS.goblinCookSpeedStep * 2,
      5,
    );

    const lv3Waiter = computeEffectiveStats({ bottom_goblin_server: 3 });
    const lv4Waiter = computeEffectiveStats({ bottom_goblin_server: 4 });
    expect(lv3Waiter.goblinServerCount).toBe(3);
    expect(lv4Waiter.goblinServerCount).toBe(3);
    expect(lv4Waiter.serveSpeedMult).toBeCloseTo(
      1 + SKILL_MECHANIC_CONSTANTS.goblinServerSpeedMaxBonus,
      5,
    );

    const highHeatNode = SKILL_TREE_NODES.find((n) => n.id === 'bottom_high_heat')!;
    const lv9Heat = computeEffectiveStats({ bottom_high_heat: 9 });
    expect(lv9Heat.cookSpeedMult).toBeCloseTo(1 + 9 * highHeatNode.effect.valuePerLevel, 5);

    // Dungeon layouts no longer render or expose the 撤离入口 interactable
    expect(getDungeonLayout('fungal_foyer', 1).interactables).toHaveLength(0);
    expect(getDungeonLayout('juicy_jungle', 2).interactables).toHaveLength(0);

    const engine = new GameEngine(
      new SaveManager('test_fever_notice', createMemoryStorage().storage),
    );
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    const p = engine.getSnapshot().player;
    engine.spawnDebugCurio('chili_jar', { x: p.x + 28, y: p.y });
    engine.setAutoAttack(true);
    for (let i = 0; i < 6; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const snap = engine.getSnapshot();
    expect(snap.run.feverRemainingSec).toBeGreaterThan(0);
    expect(snap.uiNotice?.text).toContain('攻速 +10%');
    expect(snap.uiNotice?.text).toContain('移速 +6%');
    engine.destroy();
  });
});
