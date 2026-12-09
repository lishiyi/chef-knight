import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BASE_LAYER_FLOOR_SPICE_CHANCE,
  ELITE_ENEMY_CONFIG,
  EMBER_CHARCOAL_CONFIG,
  FIXED_TIMESTEP_SEC,
  SAVE_SCHEMA_VERSION,
} from '@/config/constants';
import {
  CHARCOAL_EFFICIENCY_SKILL_ID,
  CHARCOAL_PROSPECTING_SKILL_ID,
  getCharcoalRushDurationSec,
  getEmberCharcoalDropBonusChance,
  isKitchenRushUnlocked,
  RECIPES_BY_ID,
  RUSH_HEARTH_UNLOCK_SKILL_ID,
  SKILL_MECHANIC_CONSTANTS,
  SKILL_NODES_BY_ID,
} from '@/data';
import {
  CombatSystem,
  computeEffectiveStats,
  computeSkillNodeCost,
  MIN_COOK_DURATION_SEC,
  SpawnSystem,
} from '@/game/systems';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EnemyEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from './DungeonEntities';
import { TREASURE_ROOM_SPICE_CHANCE } from './EngineTypes';
import { GameEngine } from './GameEngine';
import { createDefaultSaveData, SaveManager, type StorageBackend } from './SaveManager';
import { getDungeonLayout, getDungeonRoomLayout } from './SceneLayout';

function createMemoryStorage(): StorageBackend {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function createTestEngine(storage: StorageBackend = createMemoryStorage()): GameEngine {
  return new GameEngine(new SaveManager('test_ember_charcoal_rush', storage));
}

function makeRngQueue(values: readonly number[], fallback = 0.99): () => number {
  let idx = 0;
  return () => {
    const val = idx < values.length ? values[idx]! : fallback;
    idx += 1;
    return val;
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Ember Charcoal & Kitchen Rush Refactor (Session 1)', () => {
  it('configures 1-level rush_hearth_unlock matching Seasoning Station cost and bottom-left bottom_harvest_rush child', () => {
    const seasoningNode = SKILL_NODES_BY_ID.get('left_seasoning_station')!;
    const rushUnlockNode = SKILL_NODES_BY_ID.get(RUSH_HEARTH_UNLOCK_SKILL_ID)!;
    const charcoalNode = SKILL_NODES_BY_ID.get(CHARCOAL_EFFICIENCY_SKILL_ID)!;

    expect(rushUnlockNode).toBeDefined();
    expect(rushUnlockNode.maxLevel).toBe(1);
    expect(rushUnlockNode.prerequisites).toEqual(['bottom_high_heat']);
    expect(rushUnlockNode.stovePos).toEqual({ x: -1, y: 1 });
    expect(computeSkillNodeCost(rushUnlockNode, 0)).toEqual(computeSkillNodeCost(seasoningNode, 0));

    expect(charcoalNode).toBeDefined();
    expect(charcoalNode.maxLevel).toBe(8);
    expect(charcoalNode.prerequisites).toEqual([RUSH_HEARTH_UNLOCK_SKILL_ID]);
    expect(charcoalNode.stovePos).toEqual({ x: -2, y: 2 });

    expect(isKitchenRushUnlocked({})).toBe(false);
    expect(isKitchenRushUnlocked({ [RUSH_HEARTH_UNLOCK_SKILL_ID]: 1 })).toBe(true);

    // Pure duration formula: 1.0s at Lv0, +0.25s per level, exact 3.0s at Lv8
    const base = EMBER_CHARCOAL_CONFIG.baseDurationPerCharcoalSec;
    const step = EMBER_CHARCOAL_CONFIG.durationBonusPerSkillLevel;
    expect(getCharcoalRushDurationSec(0)).toBeCloseTo(base, 5);
    expect(getCharcoalRushDurationSec(1)).toBeCloseTo(base * (1 + step), 5);
    expect(getCharcoalRushDurationSec(4)).toBeCloseTo(base * (1 + 4 * step), 5);
    expect(getCharcoalRushDurationSec(charcoalNode.maxLevel)).toBeCloseTo(
      base * (1 + charcoalNode.maxLevel * step),
      5,
    );
    expect(getCharcoalRushDurationSec(charcoalNode.maxLevel)).toBe(3.0);
    expect(getCharcoalRushDurationSec(99)).toBe(3.0);
    expect(getCharcoalRushDurationSec(-3)).toBe(base);
  });

  it('blocks Rush activation when locked even with Ember Charcoal, and never auto-triggers Rush on cooking', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    (engine as unknown as { saveData: { emberCharcoal: number } }).saveData.emberCharcoal = 5;
    engine.grantDebugIngredient('mushroom', 4);

    expect(engine.getSnapshot().cooking.rushUnlocked).toBe(false);
    expect(engine.activateHarvestRush()).toBe(false);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(5);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);

    // Cooking while locked does not trigger Rush
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(5);

    // Finish cook, unlock rush_hearth_unlock, verify cooking still does NOT auto-trigger Rush
    engine.stepSimulationForTest(3.0);
    engine.grantDebugCurrency('gold', 5_000);
    engine.grantDebugCurrency('redGems', 10);
    expect(engine.purchaseSkill('bottom_high_heat')).toBe(true);
    expect(engine.purchaseSkill(RUSH_HEARTH_UNLOCK_SKILL_ID)).toBe(true);
    expect(engine.getSnapshot().cooking.rushUnlocked).toBe(true);

    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(5);
    engine.destroy();
  });

  it('ignites with 1 charcoal, applies strict 2.0x cook speed, supports zero-cooldown stoking, and stops cleanly at 0 stock', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');

    engine.grantDebugCurrency('gold', 50_000);
    engine.grantDebugCurrency('greenGems', 200);
    engine.grantDebugCurrency('redGems', 20);
    expect(engine.purchaseSkill('bottom_high_heat')).toBe(true);
    expect(engine.purchaseSkill(RUSH_HEARTH_UNLOCK_SKILL_ID)).toBe(true);
    expect(engine.purchaseSkill(CHARCOAL_EFFICIENCY_SKILL_ID)).toBe(true);
    expect(engine.purchaseSkill(CHARCOAL_EFFICIENCY_SKILL_ID)).toBe(true);

    const lv2Duration = getCharcoalRushDurationSec(2);
    expect(engine.getSnapshot().cooking.charcoalRushDurationSec).toBe(lv2Duration);

    // Baseline cook speed (regular)
    const mushroomSoup = RECIPES_BY_ID.get('mushroom_soup')!;
    const regularCookSpeed = engine.getSnapshot().effectiveStats.cookSpeedMult;
    engine.grantDebugIngredient('mushroom', 4);
    let regularDuration = 0;
    const unsub1 = engine.eventBus.on('cooking:started', (e) => {
      regularDuration = e.durationSec;
    });
    expect(engine.triggerCookNow()).toBe(true);
    unsub1();
    expect(regularDuration).toBeCloseTo(
      Math.max(MIN_COOK_DURATION_SEC, mushroomSoup.cookTimeSec / regularCookSpeed),
      4,
    );
    engine.stepSimulationForTest(regularDuration + 0.1);

    // 0 charcoal -> safe reject
    expect(engine.activateHarvestRush()).toBe(false);

    // Grant 3 charcoal -> ignite + 2 rapid zero-cooldown stokes -> 4th rejected safely
    (engine as unknown as { saveData: { emberCharcoal: number } }).saveData.emberCharcoal = 3;
    expect(engine.activateHarvestRush()).toBe(true);
    let snap = engine.getSnapshot();
    expect(snap.cooking.emberCharcoal).toBe(2);
    expect(snap.cooking.harvestRushRemainingSec).toBeCloseTo(lv2Duration, 2);
    expect(snap.cooking.rushDisplayMaxSec).toBeCloseTo(lv2Duration, 2);
    expect(snap.cooking.rushStokeNonce).toBe(0);

    // Immediate rapid stoke #1 (zero cooldown)
    expect(engine.activateHarvestRush()).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.cooking.emberCharcoal).toBe(1);
    expect(snap.cooking.harvestRushRemainingSec).toBeCloseTo(lv2Duration * 2, 2);
    expect(snap.cooking.rushDisplayMaxSec).toBeCloseTo(lv2Duration * 2, 2);
    expect(snap.cooking.rushStokeNonce).toBe(1);

    // Decay 0.5s, then stoke #2 -> displayMaxSec remains max(previousMax, newRemaining)
    engine.stepSimulationForTest(0.5);
    expect(engine.activateHarvestRush()).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.cooking.emberCharcoal).toBe(0);
    expect(snap.cooking.harvestRushRemainingSec).toBeCloseTo(lv2Duration * 3 - 0.5, 1);
    expect(snap.cooking.rushDisplayMaxSec).toBeCloseTo(lv2Duration * 3 - 0.5, 1);
    expect(snap.cooking.rushStokeNonce).toBe(2);

    // Stock exhausted -> safe reject
    expect(engine.activateHarvestRush()).toBe(false);
    expect(engine.getSnapshot().cooking.rushStokeNonce).toBe(2);

    // Cook during Rush -> strictly 2.0x regular cooking speed
    let rushCookDuration = 0;
    const unsub2 = engine.eventBus.on('cooking:started', (e) => {
      rushCookDuration = e.durationSec;
    });
    expect(engine.triggerCookNow()).toBe(true);
    unsub2();
    expect(rushCookDuration).toBeCloseTo(
      Math.max(
        MIN_COOK_DURATION_SEC,
        mushroomSoup.cookTimeSec / (regularCookSpeed * EMBER_CHARCOAL_CONFIG.rushCookingSpeedMult),
      ),
      4,
    );

    // Let Rush expire -> rushDisplayMaxSec resets to 0
    engine.stepSimulationForTest(lv2Duration * 3 + 0.5);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.getSnapshot().cooking.rushDisplayMaxSec).toBe(0);
    engine.destroy();
  });

  it('enforces strict Spice vs Ember Charcoal mutual exclusion for Golden Elites, Hub floors, and Treasure rooms', () => {
    // 1) Golden Elite mutual exclusion via CombatSystem.spawnEliteLootBurst
    const combat = new CombatSystem();
    const spawnSys = new SpawnSystem();
    const hubLayout = getDungeonLayout('fungal_foyer', 1);
    const makeElite = (): EnemyEntity => {
      const list: EnemyEntity[] = [];
      return spawnSys.spawnSpecificEnemy({
        enemyId: 'mushroom',
        layout: hubLayout,
        playerX: 100,
        playerY: 100,
        enemies: list,
        overridePos: { x: 400, y: 300 },
        isElite: true,
      })!;
    };
    const invokeEliteBurst = (rng: () => number) => {
      combat.clearLayerEntities();
      (
        combat as unknown as {
          spawnEliteLootBurst: (e: EnemyEntity, mult: number, r: () => number) => void;
        }
      ).spawnEliteLootBurst(makeElite(), 1, rng);
    };

    // RNG calls in spawnEliteLootBurst: baseAngle + 2*(fanAngle, popSpeed, qtyRoll) = 7 prefix calls
    const prefix7 = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

    // Case A: Spice roll succeeds (< bonusSpiceChance) -> 1 spice, 0 charcoal (never both)
    invokeEliteBurst(makeRngQueue([...prefix7, ELITE_ENEMY_CONFIG.bonusSpiceChance - 0.05], 0.01));
    expect(combat.seasoningBags).toHaveLength(ELITE_ENEMY_CONFIG.bonusSpiceBags);
    expect(combat.emberCharcoalDrops).toHaveLength(0);

    // Case B: Spice roll fails (>= bonusSpiceChance), charcoal fallback succeeds (< eliteFallbackChance) -> 0 spice, 1 charcoal
    invokeEliteBurst(
      makeRngQueue([
        ...prefix7,
        ELITE_ENEMY_CONFIG.bonusSpiceChance + 0.05,
        EMBER_CHARCOAL_CONFIG.eliteFallbackChance - 0.05,
      ]),
    );
    expect(combat.seasoningBags).toHaveLength(0);
    expect(combat.emberCharcoalDrops).toHaveLength(1);
    expect(combat.emberCharcoalDrops[0]!.kind).toBe('ember_charcoal');
    expect(combat.emberCharcoalDrops[0]!.quantity).toBe(1);

    // Case C: Both rolls fail -> 0 spice, 0 charcoal
    invokeEliteBurst(
      makeRngQueue([
        ...prefix7,
        ELITE_ENEMY_CONFIG.bonusSpiceChance + 0.05,
        EMBER_CHARCOAL_CONFIG.eliteFallbackChance + 0.05,
      ]),
    );
    expect(combat.seasoningBags).toHaveLength(0);
    expect(combat.emberCharcoalDrops).toHaveLength(0);

    // 2) Hub floor mutual exclusion via SpawnSystem.populateLayerObjects
    // Case A: Floor spice succeeds (low rng < BASE_LAYER_FLOOR_SPICE_CHANCE) -> spice spawns, 0 charcoal chests
    const hubChestsSpice: DungeonChestEntity[] = [];
    const hubBagsSpice: SeasoningBagPickupEntity[] = [];
    spawnSys.populateLayerObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: hubLayout,
      playerX: hubLayout.width * 0.5,
      playerY: hubLayout.height * 0.5,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: hubChestsSpice,
      scrolls: [] as RecipeScrollEntity[],
      traps: [] as ActiveTrapEntity[],
      seasoningBags: hubBagsSpice,
      rng: () => Math.max(0.01, BASE_LAYER_FLOOR_SPICE_CHANCE - 0.1),
    });
    expect(hubBagsSpice).toHaveLength(1);
    expect(hubChestsSpice.filter((c) => c.chestKind === 'ember_charcoal_chest')).toHaveLength(0);

    // Case B: Floor spice fails (0.40 >= 0.35) & charcoal chest fallback succeeds (0.40 < 0.45) -> 0 spice, 1 charcoal chest (1–2 drop)
    const hubChestsCharcoal: DungeonChestEntity[] = [];
    const hubBagsCharcoal: SeasoningBagPickupEntity[] = [];
    spawnSys.populateLayerObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: hubLayout,
      playerX: hubLayout.width * 0.5,
      playerY: hubLayout.height * 0.5,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: hubChestsCharcoal,
      scrolls: [] as RecipeScrollEntity[],
      traps: [] as ActiveTrapEntity[],
      seasoningBags: hubBagsCharcoal,
      rng: () => (BASE_LAYER_FLOOR_SPICE_CHANCE + EMBER_CHARCOAL_CONFIG.hubChestFallbackChance) / 2,
    });
    expect(hubBagsCharcoal).toHaveLength(0);
    const spawnedHubCharcoalChests = hubChestsCharcoal.filter(
      (c) => c.chestKind === 'ember_charcoal_chest',
    );
    expect(spawnedHubCharcoalChests).toHaveLength(1);
    expect(spawnedHubCharcoalChests[0]!.greenGems).toBe(0);
    expect(spawnedHubCharcoalChests[0]!.emberCharcoalDrop).toBeGreaterThanOrEqual(
      EMBER_CHARCOAL_CONFIG.hubChestMinDrop,
    );
    expect(spawnedHubCharcoalChests[0]!.emberCharcoalDrop).toBeLessThanOrEqual(
      EMBER_CHARCOAL_CONFIG.hubChestMaxDrop,
    );

    // 3) Treasure room mutual exclusion via SpawnSystem.populateSideRoomObjects
    const treasureLayout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'treasure',
      exitSpecs: [
        { direction: 'south', wallSlot: 'center', targetRoomId: 'hub', targetKind: 'hub' },
      ],
    });

    // Case A: Treasure spice succeeds -> 1 spice, 0 charcoal chests
    const trChestsSpice: DungeonChestEntity[] = [];
    const trBagsSpice: SeasoningBagPickupEntity[] = [];
    spawnSys.populateSideRoomObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'treasure',
      layout: treasureLayout,
      playerX: treasureLayout.width * 0.5,
      playerY: treasureLayout.height * 0.5,
      greenGemMult: 1,
      chests: trChestsSpice,
      curios: [] as DungeonCurioEntity[],
      seasoningBags: trBagsSpice,
      enemies: [] as EnemyEntity[],
      rng: () => Math.max(0.01, TREASURE_ROOM_SPICE_CHANCE - 0.1),
    });
    expect(trBagsSpice).toHaveLength(1);
    expect(trChestsSpice.filter((c) => c.chestKind === 'ember_charcoal_chest')).toHaveLength(0);

    // Case B: Treasure spice fails (>= TREASURE_ROOM_SPICE_CHANCE) & charcoal chest succeeds (< treasureChestFallbackChance) -> 0 spice, 1 charcoal chest (drop = 1)
    const trChestsCharcoal: DungeonChestEntity[] = [];
    const trBagsCharcoal: SeasoningBagPickupEntity[] = [];
    spawnSys.populateSideRoomObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'treasure',
      layout: treasureLayout,
      playerX: treasureLayout.width * 0.5,
      playerY: treasureLayout.height * 0.5,
      greenGemMult: 1,
      chests: trChestsCharcoal,
      curios: [] as DungeonCurioEntity[],
      seasoningBags: trBagsCharcoal,
      enemies: [] as EnemyEntity[],
      rng: makeRngQueue(
        [
          0.85,
          0.85,
          0.5, // chest 1: findValidPoint (x,y) + baseGems
          0.15,
          0.15,
          0.5, // chest 2: findValidPoint (x,y) + baseGems
          Math.min(0.99, TREASURE_ROOM_SPICE_CHANCE + 0.1), // spice roll fails
          Math.max(0.01, EMBER_CHARCOAL_CONFIG.treasureChestFallbackChance - 0.1), // charcoal chest succeeds
        ],
        0.5,
      ),
    });
    expect(trBagsCharcoal).toHaveLength(0);
    const spawnedTrCharcoalChests = trChestsCharcoal.filter(
      (c) => c.chestKind === 'ember_charcoal_chest',
    );
    expect(spawnedTrCharcoalChests).toHaveLength(1);
    expect(spawnedTrCharcoalChests[0]!.emberCharcoalDrop).toBe(
      EMBER_CHARCOAL_CONFIG.treasureChestDrop,
    );
  });

  it('collects Ember Charcoal pickups in dungeon (even before Rush unlock) and reports emberCharcoalGained in lastRunSummary', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    expect(engine.getSnapshot().cooking.rushUnlocked).toBe(false);

    // Inject an Ember Charcoal pickup right on the player and step simulation
    const player = engine.getSnapshot().player;
    const combat = (engine as unknown as { combatSystem: CombatSystem }).combatSystem;
    combat.emberCharcoalDrops.push({
      id: 'charcoal_test_1',
      kind: 'ember_charcoal',
      x: player.x,
      y: player.y,
      radius: 16,
      quantity: 2,
      ageSec: 0,
      magnetized: false,
      collected: false,
    });
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 2);

    expect(engine.getSnapshot().run.emberCharcoalGained).toBe(2);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(2);

    engine.forceTimeoutSettlement();
    const summary = engine.getSnapshot().lastRunSummary;
    expect(summary?.emberCharcoalGained).toBe(2);
    engine.destroy();
  });

  it('persists emberCharcoal in SaveManager and backfills rush_hearth_unlock for legacy saves with bottom_harvest_rush >= 1', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('test_ember_save_compat', storage);

    // 1) Round-trip positive integer & sanitize invalid negative/float values
    const save = createDefaultSaveData();
    save.emberCharcoal = 7;
    saveManager.save(save);
    const loaded = saveManager.load();
    expect(loaded.emberCharcoal).toBe(7);

    // Negative / NaN normalization
    storage.setItem(
      'test_ember_save_compat',
      JSON.stringify({ ...save, version: SAVE_SCHEMA_VERSION, emberCharcoal: -5 }),
    );
    expect(saveManager.load().emberCharcoal).toBe(0);

    storage.setItem(
      'test_ember_save_compat',
      JSON.stringify({ ...save, version: SAVE_SCHEMA_VERSION, emberCharcoal: 3.9 }),
    );
    expect(saveManager.load().emberCharcoal).toBe(3);

    // 2) Legacy save compatibility: has bottom_harvest_rush >= 1 without rush_hearth_unlock -> auto-backfills rush_hearth_unlock = 1
    const legacySave = createDefaultSaveData();
    legacySave.skillLevels = {
      bottom_high_heat: 2,
      [CHARCOAL_EFFICIENCY_SKILL_ID]: 4,
    };
    storage.setItem(
      'test_ember_save_compat',
      JSON.stringify({ ...legacySave, version: SAVE_SCHEMA_VERSION }),
    );
    const migrated = saveManager.load();
    expect(migrated.skillLevels[CHARCOAL_EFFICIENCY_SKILL_ID]).toBe(4);
    expect(migrated.skillLevels[RUSH_HEARTH_UNLOCK_SKILL_ID]).toBe(1);
    expect(isKitchenRushUnlocked(migrated.skillLevels)).toBe(true);
  });

  it('grants emberCharcoal via grantDebugEmberCharcoal and ignores invalid amounts', () => {
    const engine = createTestEngine();
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(0);

    engine.grantDebugEmberCharcoal(10);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(10);

    engine.grantDebugEmberCharcoal(2.9);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(12);

    engine.grantDebugEmberCharcoal(0);
    engine.grantDebugEmberCharcoal(-5);
    engine.grantDebugEmberCharcoal(Number.NaN);
    engine.grantDebugEmberCharcoal(Number.POSITIVE_INFINITY);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(12);

    engine.destroy();
  });

  it('scatters Ember Charcoal and Spice Bags from chests and curios onto the floor before player pickup', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    const combat = (engine as unknown as { combatSystem: CombatSystem }).combatSystem;
    const player = engine.getSnapshot().player;

    // Clear existing floor objects so assertions are isolated
    combat.chests.length = 0;
    combat.curios.length = 0;
    combat.seasoningBags.length = 0;
    combat.emberCharcoalDrops.length = 0;

    // 1) Ember Charcoal Chest: breaking it scatters drops onto the ground instead of immediate pickup
    combat.chests.push({
      id: 'test_charcoal_chest',
      x: player.x + 28,
      y: player.y,
      radius: 24,
      greenGems: 0,
      isBigChest: false,
      chestKind: 'ember_charcoal_chest',
      emberCharcoalDrop: EMBER_CHARCOAL_CONFIG.hubChestMaxDrop,
      hp: 1,
      maxHp: 1,
      hitFlashTimerSec: 0,
      opened: false,
    });
    // 2) Spice Barrel & Charcoal Kiln curios right beside player
    combat.curios.push(
      {
        id: 'test_spice_barrel',
        kind: 'spice_barrel',
        x: player.x + 28,
        y: player.y + 8,
        radius: 24,
        hp: 1,
        maxHp: 1,
        hitFlashTimerSec: 0,
        opened: false,
      },
      {
        id: 'test_charcoal_kiln',
        kind: 'charcoal_kiln',
        x: player.x + 28,
        y: player.y - 8,
        radius: 24,
        hp: 1,
        maxHp: 1,
        hitFlashTimerSec: 0,
        opened: false,
      },
    );

    const expectedCharcoal =
      EMBER_CHARCOAL_CONFIG.hubChestMaxDrop + EMBER_CHARCOAL_CONFIG.curioDrop;
    const expectedSpice = 2;

    // Step briefly so auto-attack smashes chest + curios, but still within pickupDelaySec (~0.36s)
    for (let i = 0; i < 6; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.chests.every((c) => c.opened)).toBe(true);
    expect(combat.curios.every((c) => c.opened)).toBe(true);
    // Drops must still be scattering on the ground, NOT immediately credited to inventory
    expect(combat.emberCharcoalDrops).toHaveLength(expectedCharcoal);
    expect(combat.seasoningBags).toHaveLength(expectedSpice);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(0);
    expect(engine.getSnapshot().cooking.seasoningBags).toBe(0);

    // After settle delay + magnet pull (~1.2s total), player picks up all scattered drops
    for (let i = 0; i < 72; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(combat.emberCharcoalDrops).toHaveLength(0);
    expect(combat.seasoningBags).toHaveLength(0);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(expectedCharcoal);
    expect(engine.getSnapshot().cooking.seasoningBags).toBe(expectedSpice);

    engine.destroy();
  });

  it('keeps cauldron non-interactive before rush_hearth_unlock, then repurposes cauldron interact to Ignite/Stoke Rush with unlock guidance', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');

    // Walk chef right in front of the cauldron (x=706, y=580)
    const movement = (
      engine as unknown as {
        movementSystem: {
          setPositionForTest?: (x: number, y: number) => void;
          getPlayerState: () => { x: number; y: number };
        };
      }
    ).movementSystem;
    const player = movement.getPlayerState();
    player.x = 706;
    player.y = 580;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);

    // Before unlocking rush_hearth_unlock: cauldron is not claimed as nearbyInteractable
    expect(engine.getSnapshot().nearbyInteractable?.kind).not.toBe('cauldron');

    // Unlock rush_hearth_unlock while skill_tree modal is open -> guidance defers until returning to kitchen
    engine.grantDebugCurrency('gold', 5_000);
    engine.grantDebugCurrency('redGems', 10);
    engine.openModal('skill_tree');
    expect(engine.purchaseSkill('bottom_high_heat')).toBe(true);
    expect(engine.purchaseSkill(RUSH_HEARTH_UNLOCK_SKILL_ID)).toBe(true);
    engine.openModal('none');

    const afterUnlockSnap = engine.getSnapshot();
    expect(afterUnlockSnap.uiNotice?.text).toContain('旺火模式');
    expect(afterUnlockSnap.uiNotice?.text).toContain('大锅');

    // Step simulation near cauldron -> now nearbyInteractable is cauldron with 0-charcoal hint
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const nearNoFuel = engine.getSnapshot().nearbyInteractable;
    expect(nearNoFuel?.kind).toBe('cauldron');
    expect(nearNoFuel?.labelZh).toBe('开启旺火');
    expect(nearNoFuel?.promptZh).toContain('炽焰炭晶不足');

    // Interacting with 0 charcoal shows out-of-charcoal notice and does not activate Rush
    engine.input.queueVirtualInteract();
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.getSnapshot().uiNotice?.text).toContain('炽焰炭晶不足');

    // Grant 2 Ember Charcoal -> interact ignites Rush, 2nd interact stokes Rush
    engine.grantDebugEmberCharcoal(2);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().nearbyInteractable?.promptZh).toContain('开启旺火');

    engine.input.queueVirtualInteract();
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const ignitedSnap = engine.getSnapshot();
    expect(ignitedSnap.cooking.emberCharcoal).toBe(1);
    expect(ignitedSnap.cooking.harvestRushRemainingSec).toBeGreaterThan(0);
    expect(ignitedSnap.nearbyInteractable?.labelZh).toBe('添炭');
    expect(ignitedSnap.nearbyInteractable?.promptZh).toContain('添炭');

    const remBeforeStoke = ignitedSnap.cooking.harvestRushRemainingSec;
    engine.input.queueVirtualInteract();
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const stokedSnap = engine.getSnapshot();
    expect(stokedSnap.cooking.emberCharcoal).toBe(0);
    expect(stokedSnap.cooking.harvestRushRemainingSec).toBeGreaterThan(remBeforeStoke);
    expect(stokedSnap.nearbyInteractable?.promptZh).toContain('炽焰炭晶不足');

    engine.destroy();
  });

  it('configures 8-level bottom_ember_prospecting directly below bottom_harvest_rush and scales drop bonus smoothly', () => {
    const efficiencyNode = SKILL_NODES_BY_ID.get(CHARCOAL_EFFICIENCY_SKILL_ID)!;
    const prospectingNode = SKILL_NODES_BY_ID.get(CHARCOAL_PROSPECTING_SKILL_ID)!;
    expect(prospectingNode).toBeDefined();
    expect(prospectingNode.branch).toBe('bottom');
    expect(prospectingNode.maxLevel).toBe(8);
    expect(prospectingNode.prerequisites).toEqual([CHARCOAL_EFFICIENCY_SKILL_ID]);
    expect(prospectingNode.stovePos).toEqual({
      x: efficiencyNode.stovePos.x,
      y: efficiencyNode.stovePos.y + 1,
    });

    // Gold + Green Gems only (no Red Gems), matching peer Tier-3 8-level skills
    for (let lv = 0; lv < prospectingNode.maxLevel; lv += 1) {
      const cost = computeSkillNodeCost(prospectingNode, lv);
      expect(cost.gold).toBeGreaterThan(0);
      expect(cost.greenGems).toBeGreaterThan(0);
      expect(cost.redGems ?? 0).toBe(0);
    }

    // Bonus drop chance scales linearly from Lv0 -> Lv8 and clamps out-of-range inputs
    expect(getEmberCharcoalDropBonusChance(0)).toBe(0);
    expect(getEmberCharcoalDropBonusChance(-2)).toBe(0);
    expect(getEmberCharcoalDropBonusChance(1)).toBeCloseTo(
      EMBER_CHARCOAL_CONFIG.dropBonusChancePerSkillLevel,
      4,
    );
    expect(getEmberCharcoalDropBonusChance(prospectingNode.maxLevel)).toBeCloseTo(
      prospectingNode.maxLevel * EMBER_CHARCOAL_CONFIG.dropBonusChancePerSkillLevel,
      4,
    );
    expect(getEmberCharcoalDropBonusChance(99)).toBeCloseTo(
      prospectingNode.maxLevel * EMBER_CHARCOAL_CONFIG.dropBonusChancePerSkillLevel,
      4,
    );

    const maxedStats = computeEffectiveStats({
      [CHARCOAL_PROSPECTING_SKILL_ID]: prospectingNode.maxLevel,
    });
    expect(maxedStats.emberCharcoalDropBonusChance).toBeCloseTo(
      prospectingNode.maxLevel * EMBER_CHARCOAL_CONFIG.dropBonusChancePerSkillLevel,
      4,
    );
  });

  it('applies independent Ember Prospecting bonus rolls to Elites, Layer 4 Bosses, and Hub layers without disturbing Lv0', () => {
    const prospectingNode = SKILL_NODES_BY_ID.get(CHARCOAL_PROSPECTING_SKILL_ID)!;
    const maxBonus = getEmberCharcoalDropBonusChance(prospectingNode.maxLevel);
    const combat = new CombatSystem();
    const spawnSys = new SpawnSystem();
    const hubLayout = getDungeonLayout('fungal_foyer', 1);

    combat.syncPlayerStats(
      computeEffectiveStats({ [CHARCOAL_PROSPECTING_SKILL_ID]: prospectingNode.maxLevel }),
    );

    // 1) Golden Elite: even when spice bag drops, independent bonus roll can still drop +1 Ember Charcoal
    const makeElite = (): EnemyEntity => {
      const list: EnemyEntity[] = [];
      return spawnSys.spawnSpecificEnemy({
        enemyId: 'mushroom',
        layout: hubLayout,
        playerX: 100,
        playerY: 100,
        enemies: list,
        overridePos: { x: 400, y: 300 },
        isElite: true,
      })!;
    };
    const prefix7 = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    combat.clearLayerEntities();
    (
      combat as unknown as {
        spawnEliteLootBurst: (e: EnemyEntity, mult: number, r: () => number) => void;
      }
    ).spawnEliteLootBurst(
      makeElite(),
      1,
      makeRngQueue([
        ...prefix7,
        ELITE_ENEMY_CONFIG.bonusSpiceChance - 0.05, // spice succeeds
        Math.max(0.01, maxBonus - 0.05), // independent bonus charcoal succeeds
      ]),
    );
    expect(combat.seasoningBags).toHaveLength(ELITE_ENEMY_CONFIG.bonusSpiceBags);
    expect(combat.emberCharcoalDrops).toHaveLength(1);
    expect(combat.emberCharcoalDrops[0]!.quantity).toBe(1);

    // 2) Layer 4 Boss: independent bossBonusDropRolls rolls scatter bonus Ember Charcoal
    const bossEntity: EnemyEntity = {
      ...makeElite(),
      isElite: false,
      isBoss: true,
      bossId: 'boss_mushroom_king',
    };
    combat.clearLayerEntities();
    // All rng values 0.01 -> every bonus roll < maxBonus succeeds
    (
      combat as unknown as {
        spawnBossLootBurst: (e: EnemyEntity, mult: number, r: () => number) => void;
      }
    ).spawnBossLootBurst(bossEntity, 1, () => 0.01);
    expect(combat.emberCharcoalDrops).toHaveLength(EMBER_CHARCOAL_CONFIG.bossBonusDropRolls);

    // 3) Hub floor: even when floor spice bag spawns, independent rescue roll spawns a hubBonusChestDrop charcoal chest
    const hubChests: DungeonChestEntity[] = [];
    const hubBags: SeasoningBagPickupEntity[] = [];
    spawnSys.populateLayerObjects({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: hubLayout,
      playerX: 100,
      playerY: 100,
      unlockedRecipes: [],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      emberCharcoalDropBonusChance: maxBonus,
      chests: hubChests,
      scrolls: [] as RecipeScrollEntity[],
      traps: [] as ActiveTrapEntity[],
      seasoningBags: hubBags,
      rng: () => 0.01, // < BASE_LAYER_FLOOR_SPICE_CHANCE and < maxBonus
    });
    expect(hubBags).toHaveLength(1);
    const rescueChests = hubChests.filter((c) => c.chestKind === 'ember_charcoal_chest');
    expect(rescueChests).toHaveLength(1);
    expect(rescueChests[0]!.emberCharcoalDrop).toBe(EMBER_CHARCOAL_CONFIG.hubBonusChestDrop);

    // 4) Analytical 4-layer run expectation at Lv8 stays in the target 10..12 window across mid/late Spice levels
    const avgFallbackHubDrop =
      (EMBER_CHARCOAL_CONFIG.hubChestMinDrop + EMBER_CHARCOAL_CONFIG.hubChestMaxDrop) / 2;
    const expectedRunCharcoal = (spiceSkillLv: number): number => {
      const floorSpiceChance = Math.min(
        0.95,
        BASE_LAYER_FLOOR_SPICE_CHANCE +
          spiceSkillLv * SKILL_MECHANIC_CONSTANTS.spiceFloorBonusPerLevel,
      );
      const fallbackHubChance =
        (1 - floorSpiceChance) * EMBER_CHARCOAL_CONFIG.hubChestFallbackChance;
      const hubExpected =
        4 *
        (fallbackHubChance * avgFallbackHubDrop +
          (1 - fallbackHubChance) * maxBonus * EMBER_CHARCOAL_CONFIG.hubBonusChestDrop);
      const elitesPerRun = 5.8;
      const eliteBaseChance =
        (1 - ELITE_ENEMY_CONFIG.bonusSpiceChance) * EMBER_CHARCOAL_CONFIG.eliteFallbackChance;
      const eliteExpected = elitesPerRun * (eliteBaseChance + maxBonus);
      const bossExpected = EMBER_CHARCOAL_CONFIG.bossBonusDropRolls * maxBonus;
      const treasureAndCurioExpected =
        0.35 *
          (1 - TREASURE_ROOM_SPICE_CHANCE) *
          EMBER_CHARCOAL_CONFIG.treasureChestFallbackChance *
          EMBER_CHARCOAL_CONFIG.treasureChestDrop +
        (0.9 / 7 + 0.3 * (2 / 7)) * EMBER_CHARCOAL_CONFIG.curioDrop;
      return hubExpected + eliteExpected + bossExpected + treasureAndCurioExpected;
    };

    const lateGameExpected = expectedRunCharcoal(8);
    const midGameExpected = expectedRunCharcoal(4);
    expect(lateGameExpected).toBeGreaterThanOrEqual(10);
    expect(lateGameExpected).toBeLessThanOrEqual(12);
    expect(midGameExpected).toBeGreaterThanOrEqual(10);
    expect(midGameExpected).toBeLessThanOrEqual(12);
  });
});
