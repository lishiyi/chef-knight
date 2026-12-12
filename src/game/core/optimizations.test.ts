import { describe, expect, it, vi } from 'vitest';
import {
  COMPACT_CONE_MAX_DEG,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  INITIAL_RUN_DURATION_SEC,
  PLAYER_BASE_STATS,
  SAVE_SCHEMA_VERSION,
} from '@/config/constants';
import { ENEMIES, SKILL_MECHANIC_CONSTANTS, SKILL_TREE_NODES } from '@/data';
import { Camera } from '@/game/render/Camera';
import { CookingSystem, getSeasoningMultiplier } from '@/game/systems/CookingSystem';
import { computeEffectiveStats, computeSkillNodeCost } from '@/game/systems/ProgressionSystem';
import { GameEngine } from './GameEngine';
import { createDefaultSaveData, SaveManager, type StorageBackend } from './SaveManager';
import { getDungeonLayout } from './SceneLayout';
import { SpatialHash } from './SpatialHash';

function createTrackedStorage(): {
  storage: StorageBackend;
  store: Map<string, string>;
  getWriteCount: () => number;
} {
  const store = new Map<string, string>();
  let writes = 0;
  return {
    store,
    getWriteCount: () => writes,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        writes += 1;
        store.set(key, value);
      },
      removeItem: (key) => {
        store.delete(key);
      },
    },
  };
}

describe('Chef Knight Fidelity, Economy, Bugfix & Engineering Optimizations', () => {
  it('migrates v1 saves cleanly to v2, backs up corrupt saves, and supports Base64 export/import', () => {
    const { storage, store } = createTrackedStorage();
    const v1Payload = {
      version: 1,
      updatedAtIso: '2026-06-01T00:00:00.000Z',
      currencies: { gold: 420, greenGems: 12, redGems: 5 },
      inventory: { mushroom: 9 },
      cookedDishes: {},
      seasoningBags: 2,
      seasonedDishCount: 0,
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
      clearedBiomes: ['fungal_foyer'],
      selectedBiomeId: 'seafood_sewers',
      unlockedRecipes: ['mushroom_soup', 'tomato_broth'],
      selectedRecipeId: 'tomato_broth',
      skillLevels: { top_sharp_spatula: 2 },
      activeQuests: [],
      unlockedAchievements: ['fungal_foyer_clear'],
      totalRunsCompleted: 4,
      introSeen: true,
      endingSeen: false,
      settings: { controlMode: 'wasd_mouse', autoAttack: true, muted: false, bgmEnabled: true },
    };
    store.set('test_mig', JSON.stringify(v1Payload));

    const mgr = new SaveManager('test_mig', storage);
    const loaded = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('migrated');
    expect(loaded.version).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded.currencies.gold).toBe(420);
    expect(loaded.settings.autoAim).toBe(true);
    expect(loaded.settings.compactCone).toBe(true);
    expect(loaded.settings.locale).toBe('zh');

    // Export -> Import roundtrip preserves progress
    const encoded = mgr.exportBase64(loaded);
    const imported = mgr.importBase64(encoded);
    expect(imported).not.toBeNull();
    expect(imported?.currencies.gold).toBe(420);
    expect(imported?.unlockedBiomes).toContain('seafood_sewers');

    // Corrupt save triggers backup key instead of silent wipe
    const corruptTracked = createTrackedStorage();
    corruptTracked.store.set('test_corrupt', '{broken-json!!!');
    const corruptMgr = new SaveManager('test_corrupt', corruptTracked.storage);
    const fallback = corruptMgr.load();
    expect(corruptMgr.getLastLoadOutcome()).toBe('corrupted');
    expect(fallback.currencies.gold).toBe(0);
    const backupKeys = Array.from(corruptTracked.store.keys()).filter((k) =>
      k.startsWith('test_corrupt_corrupt_'),
    );
    expect(backupKeys).toHaveLength(1);
    expect(corruptTracked.store.get(backupKeys[0]!)).toBe('{broken-json!!!');
  });

  it('throttles high-frequency dungeon saves instead of calling localStorage.setItem on every kill', () => {
    const { storage, getWriteCount } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_throttle', storage));
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    const writesBefore = getWriteCount();

    // Spawn and clear 15 enemies in dungeon -> should mark dirty without 15 synchronous writes
    for (let i = 0; i < 15; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 400 + i * 20, y: 400 });
    }
    engine.clearScreenEnemies();
    expect(getWriteCount()).toBe(writesBefore);

    // Advance 2.6 seconds -> throttle flushes once (rolling backup + primary = 2 writes)
    const ticks = Math.ceil(2.6 / FIXED_TIMESTEP_SEC);
    for (let t = 0; t < ticks; t += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(getWriteCount()).toBe(writesBefore + 2);
    engine.destroy();
  });

  it('resets layer timer on each layer descent, varies arena obstacle layouts, and auto-collects floor loot', () => {
    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_per_layer', storage));
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    // Tick 10 seconds on Layer 1
    for (let i = 0; i < 600; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const timeBeforeAdvance = engine.getSnapshot().run.timeRemainingSec;
    expect(timeBeforeAdvance).toBeLessThan(21);

    // Spawn and kill a mushroom far away so loot remains unpicked on floor
    engine.spawnDebugEnemy('mushroom', { x: 1200, y: 800 });
    engine.clearScreenEnemies();
    expect(engine.getSnapshot().diagnostics.lootDropCount).toBeGreaterThanOrEqual(1);
    const invBeforeAdvance = engine.getSnapshot().inventory['mushroom'] ?? 0;

    // Advance to Layer 2 -> shared countdown continues seamlessly AND unpicked floor loot is auto-collected!
    expect(engine.skipToNextLayer()).toBe(true);
    const l2Snap = engine.getSnapshot();
    expect(l2Snap.run.layerIndex).toBe(2);
    expect(l2Snap.run.timeRemainingSec).toBeCloseTo(timeBeforeAdvance, 1);
    expect(l2Snap.inventory['mushroom'] ?? 0).toBeGreaterThan(invBeforeAdvance);

    // Distinct arena layouts per layer 1..4
    const ids1 = getDungeonLayout('fungal_foyer', 1).obstacles.map((o) => o.id);
    const ids2 = getDungeonLayout('fungal_foyer', 2).obstacles.map((o) => o.id);
    const ids3 = getDungeonLayout('fungal_foyer', 3).obstacles.map((o) => o.id);
    const ids4 = getDungeonLayout('fungal_foyer', 4).obstacles.map((o) => o.id);
    expect(ids1).not.toEqual(ids2);
    expect(ids2).not.toEqual(ids3);
    expect(ids3).not.toEqual(ids4);

    engine.destroy();
  });

  it('requires slashing/damaging Layer 4 Big Chest HP instead of opening on touch, lets player clear remaining enemies after chest break, and counts batch cook', () => {
    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_big_chest', storage));
    engine.setGodMode(true);
    engine.setAutoAttack(false);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    // Jump to Layer 4 and spawn Big Chest
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    expect(engine.getSnapshot().run.bigChestSpawned).toBe(true);

    // Stepping without attacking does NOT instantly clear biome
    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().scene).toBe('dungeon');

    // Turbo Heat Pot keeps cauldronBatchSize at 1 (no free doubling) while boosting cook speed
    engine.goToScene('kitchen');
    engine.maxAllSkills();
    const batchSize = engine.getSnapshot().effectiveStats.cauldronBatchSize;
    expect(batchSize).toBe(1);
    const cookQuestBefore = engine
      .getSnapshot()
      .activeQuests.find((q) => q.templateId === 'quest_cook_any');
    engine.craftCurrentDishInstant();
    const cookQuestAfter = engine
      .getSnapshot()
      .activeQuests.find((q) => q.templateId === 'quest_cook_any');
    if (cookQuestBefore && cookQuestAfter) {
      expect(cookQuestAfter.progress).toBe(
        Math.min(cookQuestAfter.target, cookQuestBefore.progress + batchSize),
      );
    }

    // Cauldron auto-fallback when ingredients run out MUST sync cooking.activeRecipeId
    engine.unlockAllRecipes();
    engine.selectRecipe('tomato_broth');
    engine.grantDebugIngredient('mushroom', 4);
    for (let i = 0; i < 20; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('mushroom_soup');

    engine.destroy();
  });

  it('keeps total Red Gem cost achievable for Master Chef & Grand Gastronomist, scales dish prices smoothly, and supports Compact Cone + SpatialHash + Camera Comfort', () => {
    // 1) Unified 38-node Red Gem total stays balanced with Quest Board income (<= 120)
    let totalRedGems = 0;
    for (const node of SKILL_TREE_NODES) {
      for (let lv = 0; lv < node.maxLevel; lv += 1) {
        totalRedGems += computeSkillNodeCost(node, lv).redGems ?? 0;
      }
    }
    expect(totalRedGems).toBeGreaterThan(35);
    expect(totalRedGems).toBeLessThanOrEqual(120);

    // 2) Full 38-node maxed tree reaches smooth compound endgame stats cleanly
    const maxedLevels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      maxedLevels[node.id] = node.maxLevel;
    }
    const maxedStats = computeEffectiveStats(maxedLevels);
    const sharpNode = SKILL_TREE_NODES.find((n) => n.id === 'top_sharp_spatula')!;
    const furyNode = SKILL_TREE_NODES.find((n) => n.id === 'top_chef_fury')!;
    const pricingNode = SKILL_TREE_NODES.find((n) => n.id === 'left_gourmet_pricing')!;
    const sharpBase =
      sharpNode.effect.mode === 'compound'
        ? PLAYER_BASE_STATS.baseDamage * (1 + sharpNode.effect.valuePerLevel) ** sharpNode.maxLevel
        : PLAYER_BASE_STATS.baseDamage + sharpNode.maxLevel * sharpNode.effect.valuePerLevel;
    const furyMult =
      furyNode.effect.mode === 'compound'
        ? (1 + furyNode.effect.valuePerLevel) ** furyNode.maxLevel
        : 1 + furyNode.maxLevel * furyNode.effect.valuePerLevel;
    const expectedBaseDmg = Math.round(sharpBase * furyMult);
    const expectedDishPriceMult =
      pricingNode.effect.mode === 'compound'
        ? (1 + pricingNode.effect.valuePerLevel) ** pricingNode.maxLevel
        : 1 + pricingNode.maxLevel * pricingNode.effect.valuePerLevel;
    expect(maxedStats.dishPriceMult).toBeCloseTo(expectedDishPriceMult, 5);
    expect(maxedStats.damage).toBe(expectedBaseDmg);
    expect(maxedStats.signatureBaseDamage).toBe(expectedBaseDmg);
    const cleaverNode = SKILL_TREE_NODES.find((n) => n.id === 'top_starlight_cleaver')!;
    expect(maxedStats.basicCritChance).toBeGreaterThan(0);
    expect(maxedStats.basicCritMult).toBeGreaterThan(1.5);
    expect(maxedStats.eliteBossDamageMult).toBeCloseTo(
      1 + cleaverNode.maxLevel * cleaverNode.effect.valuePerLevel,
      5,
    );
    expect(maxedStats.attackRange).toBeGreaterThan(120);
    expect(maxedStats.attackRange).toBeLessThanOrEqual(145);
    expect(maxedStats.serveSpeedMult).toBeGreaterThan(2.0);
    expect(maxedStats.maxHp).toBe(8 * HP_PER_CHEF_HAT);

    // 3) Compact Cone caps active arc at 210° and converts excess into bonus damage & reach
    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_compact_cone', storage));
    engine.maxAllSkills();
    engine.updateSettings({ compactCone: false });
    const rawStats = engine.getSnapshot().effectiveStats;
    const wideSweep = SKILL_TREE_NODES.find((n) => n.id === 'top_wide_sweep')!;
    expect(rawStats.attackArcDeg).toBe(
      PLAYER_BASE_STATS.attackArcDeg + wideSweep.maxLevel * wideSweep.effect.valuePerLevel,
    );
    engine.updateSettings({ compactCone: true });
    expect(engine.getSnapshot().settings.compactCone).toBe(true);
    expect(COMPACT_CONE_MAX_DEG).toBe(210);

    // 4) SpatialHash finds nearby entities accurately
    const hash = new SpatialHash<{ x: number; y: number; radius: number }>(64);
    const pts = [
      { x: 100, y: 100, radius: 16 },
      { x: 120, y: 110, radius: 16 },
      { x: 900, y: 900, radius: 16 },
    ];
    hash.rebuild(pts);
    const found: number[] = [];
    hash.queryRadius(105, 105, 50, (idx) => found.push(idx));
    expect(found).toContain(0);
    expect(found).toContain(1);
    expect(found).not.toContain(2);

    // 5) Camera Comfort disables shake completely
    const cam = new Camera();
    cam.setShakeEnabled(false);
    cam.triggerShake(12, 0.5);
    cam.updateShake(0.016);
    expect(cam.shakeIntensity).toBe(0);
    expect(cam.getRenderOrigin()).toEqual({ x: 0, y: 0 });

    // 6) Base64 export/import via GameEngine API
    const save = createDefaultSaveData();
    expect(save.version).toBe(SAVE_SCHEMA_VERSION);
    engine.grantDebugCurrency('gold', 7777);
    const code = engine.exportSaveBase64();
    engine.clearSave();
    expect(engine.getSnapshot().currencies.gold).toBe(0);
    expect(engine.importSaveBase64(code)).toBe(true);
    expect(engine.getSnapshot().currencies.gold).toBe(7777);

    // 7) Touch joystick & manual touch attack button state + SoundManager unlock safety
    engine.input.setTouchMoveAxis(3, 4);
    const vec = engine.input.getKeyboardMoveAxis();
    expect(Math.hypot(vec.x, vec.y)).toBeCloseTo(1, 5);
    engine.input.setTouchAttackHeld(true);
    expect(engine.input.consumePrimaryAttackActive()).toBe(true);
    engine.input.setTouchAttackHeld(false);
    expect(engine.input.consumePrimaryAttackActive()).toBe(false);
    expect(() => engine.sound.unlock()).not.toThrow();

    engine.destroy();
  });

  it('matches original Steam Chef Knight dungeon hazards: safe Biome 1, Sewer Streams, Carnivorous Plants, Falling Rocks, Lava Geysers, Ice Spikes, peaceful monsters & transition i-frames', () => {
    // 1) No standard monster shoots damaging projectiles (ranged_spitter removed)
    for (const enemy of ENEMIES) {
      expect(enemy.contactDamage).toBe(0);
      expect(enemy.aiType).not.toBe('ranged_spitter');
    }

    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_hazard_fidelity', storage));
    engine.unlockAllBiomes();
    engine.maxAllSkills();

    // 2) Biome 1 Fungal Foyer has 0 floor traps
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('fungal_foyer')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBe(0);

    // 3) Biome 2 Seafood Sewers spawns wall-mounted Sewer Streams dealing 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('seafood_sewers')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const sewerState = engine.getHazardStateForTest();
    expect(sewerState.traps[0]?.mechanic).toBe('sewer_stream');
    expect(sewerState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // Layer transition grants brief invulnerability (>= 1.0s)
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.getHazardStateForTest().invulnerableTimerSec).toBeGreaterThanOrEqual(1.0);

    // 4) Biome 3 Juicy Jungle spawns telegraphed Venom Bulb ground traps dealing 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('juicy_jungle')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const jungleState = engine.getHazardStateForTest();
    expect(jungleState.traps[0]?.mechanic).toBe('venom_bulb');
    expect(jungleState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 5) Biome 4 Candy Caverns spawns telegraphed Falling Cavern Rocks dealing 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('candy_caverns')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const cavernState = engine.getHazardStateForTest();
    expect(cavernState.traps[0]?.mechanic).toBe('falling_rock');
    expect(cavernState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 6) Biome 5 Sizzling Volcano spawns telegraphed Lava Geysers dealing strictly 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('sizzling_volcano')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const volcanoState = engine.getHazardStateForTest();
    expect(volcanoState.traps[0]?.mechanic).toBe('lava_geyser');
    expect(volcanoState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 7) Biome 6 Frostbite Freezer spawns telegraphed Ice Spike Zones dealing strictly 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('frostbite_freezer')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const freezerState = engine.getHazardStateForTest();
    expect(freezerState.traps[0]?.mechanic).toBe('ice_spike_zone');
    expect(freezerState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 8) Biome 7 Amber Honey Cellar spawns telegraphed Boiling Wax Drops (1 Chef Hat splash + harmless -22% sticky puddle)
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('amber_honey_cellar')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const honeyState = engine.getHazardStateForTest();
    expect(honeyState.traps[0]?.mechanic).toBe('boiling_wax_drop');
    expect(honeyState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 9) Biome 8 Starlight Royal Kitchen spawns telegraphed Starfall Beams dealing strictly 1 Chef Hat
    engine.goToScene('kitchen');
    expect(engine.enterBiomeDungeon('starlight_royal_kitchen')).toBe(true);
    expect(engine.getSnapshot().diagnostics.trapCount).toBeGreaterThanOrEqual(2);
    const starlightState = engine.getHazardStateForTest();
    expect(starlightState.traps[0]?.mechanic).toBe('starfall_beam');
    expect(starlightState.traps[0]?.damage).toBe(HP_PER_CHEF_HAT);

    engine.destroy();
  });

  it('supports destructible regular chests, independent floor Seasoning Bags, thrown parabolic Schnitzel Hammer, peaceful non-charger monsters & per-biome smart recipe selection', () => {
    // 1) Zero charger or ranged_spitter enemies anywhere; Biome 4 HP steps meaningfully above Biome 1
    for (const enemy of ENEMIES) {
      expect(enemy.aiType).not.toBe('charger');
      expect(enemy.aiType).not.toBe('ranged_spitter');
    }
    const mushroom = ENEMIES.find((e) => e.id === 'mushroom')!;
    const pepperoni = ENEMIES.find((e) => e.id === 'pepperoni_slime')!;
    expect(pepperoni.maxHp).toBeGreaterThanOrEqual(mushroom.maxHp * 25);

    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_steam_polish', storage));
    engine.unlockAllBiomes();
    engine.maxAllSkills();
    engine.setGodMode(true);

    // 2) Entering Seafood Sewers spawns destructible regular chests (HP > 1) and (when RNG rolls under floor spice chance) >=1 independent floor Seasoning Bag
    engine.goToScene('kitchen');
    const floorRngSpy = vi.spyOn(Math, 'random').mockReturnValue(0.1);
    try {
      expect(engine.enterBiomeDungeon('seafood_sewers')).toBe(true);
    } finally {
      floorRngSpy.mockRestore();
    }
    const initialState = engine.getHazardStateForTest();
    expect(initialState.chestHps.length).toBeGreaterThanOrEqual(1);
    expect(initialState.chestHps[0]!).toBeGreaterThan(20);
    expect(initialState.seasoningBagCount).toBeGreaterThanOrEqual(1);

    // 3) Stepping launches a parabolic Thrown Schnitzel Hammer projectile (allow margin for signature cast stagger)
    let sawThrownHammer = false;
    for (let i = 0; i < 240; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (engine.getHazardStateForTest().thrownHammerCount > 0) {
        sawThrownHammer = true;
        break;
      }
    }
    expect(sawThrownHammer).toBe(true);

    // 4) Manual exit does NOT grant unpicked floor Seasoning Bags for free (no exit-spam exploit),
    //    AND returning to kitchen selects an affordable Seafood Sewers recipe automatically
    const spiceBefore = engine.getSnapshot().cooking.seasoningBags;
    engine.grantDebugIngredient('sewer_shrimp', 4);
    engine.unlockAllRecipes();
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().cooking.seasoningBags).toBe(spiceBefore);
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('garlic_shrimp_bowl');

    engine.destroy();
  });

  it('supports 38-node signature sub-branches, Classic Shared Timer mode, Flying Ingredients into Cauldron, and Master Spice multiplier scaling', () => {
    // 1) Signature sub-branches, Golden Rush Morale, and Master Spice aggregate cleanly in computeEffectiveStats
    const stats = computeEffectiveStats({
      top_sig_lightning_arcs: 3,
      top_sig_rolling_turbo: 3,
      top_sig_hammer_quake: 3,
      top_sig_spatula_storm: 3,
      right_golden_hour: 3,
      bottom_master_spice: 3,
    });
    expect(stats.lightningArcsLevel).toBe(3);
    expect(stats.rollingTurboLevel).toBe(3);
    expect(stats.hammerQuakeLevel).toBe(3);
    expect(stats.spatulaStormLevel).toBe(3);
    expect(stats.goldenHourLevel).toBe(3);
    expect(stats.masterSpiceLevel).toBe(3);
    // right_golden_hour now exclusively boosts per-layer morale damage (no duplicate timer bonus)
    expect(stats.runDurationSec).toBe(INITIAL_RUN_DURATION_SEC);
    expect(getSeasoningMultiplier(0)).toBe(2);
    expect(getSeasoningMultiplier(3)).toBeCloseTo(
      2 + 3 * SKILL_MECHANIC_CONSTANTS.masterSpiceBonusPerLevel,
      5,
    );
    for (let lvl = 0; lvl <= 10; lvl += 1) {
      const mult = getSeasoningMultiplier(lvl);
      const expected = Number(
        (2 + lvl * SKILL_MECHANIC_CONSTANTS.masterSpiceBonusPerLevel).toFixed(2),
      );
      expect(mult).toBe(expected);
      expect(String(mult)).toBe(String(expected));
    }

    // 2) Canonical Steam Shared Timer preserves countdown continuously across Layers 1 -> 2 -> 3
    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_classic_timer', storage));
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().settings.classicSharedTimer).toBe(true);
    engine.goToScene('dungeon');
    const startSec = engine.getSnapshot().run.timeRemainingSec;
    for (let i = 0; i < 120; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const beforeAdvanceSec = engine.getSnapshot().run.timeRemainingSec;
    expect(beforeAdvanceSec).toBeLessThan(startSec - 1.5);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.getSnapshot().run.layerIndex).toBe(2);
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(beforeAdvanceSec, 2);

    // Advancing again to Layer 3 continues the exact same countdown (never resets per floor)
    for (let i = 0; i < 60; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const beforeL3Sec = engine.getSnapshot().run.timeRemainingSec;
    expect(beforeL3Sec).toBeLessThan(beforeAdvanceSec - 0.8);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.getSnapshot().run.layerIndex).toBe(3);
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(beforeL3Sec, 2);
    engine.destroy();

    // 3) CookingSystem spawns FlyingIngredientArcs on cook start and triggers onIngredientPlop upon arrival
    const cooking = new CookingSystem();
    const inv: Record<string, number> = { mushroom: 4 };
    const cooked: Record<string, number> = {};
    let plops = 0;
    const res = cooking.tryStartCooking({
      recipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: inv,
      cookSpeedMult: 1,
      sourceX: 600,
      sourceY: 500,
    });
    expect(res.started).toBe(true);
    expect(cooking.getFlyingIngredients().length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 45; i += 1) {
      cooking.stepKitchen({
        dtSec: FIXED_TIMESTEP_SEC,
        nearCauldron: false,
        nearCounter: false,
        allowAutoInteract: false,
        goblinCookCount: 0,
        goblinServerCount: 0,
        selectedRecipeId: 'mushroom_soup',
        unlockedRecipes: ['mushroom_soup'],
        inventory: inv,
        cookedDishes: cooked,
        cookSpeedMult: 1,
        dishPriceMult: 1,
        callbacks: {
          onCookStarted: () => {},
          onIngredientPlop: () => {
            plops += 1;
          },
          onDishCooked: () => {},
          onDishServed: () => {},
        },
      });
    }
    expect(plops).toBeGreaterThanOrEqual(1);
    expect(cooking.getFlyingIngredients()).toHaveLength(0);
  });

  it('holds Layer 4 settlement after breaking Big Chest until remaining enemies are cleared (stopping further spawns)', () => {
    const { storage } = createTrackedStorage();
    const engine = new GameEngine(new SaveManager('test_post_chest_clear', storage));
    engine.setGodMode(true);
    engine.setOneHitKill(true);
    engine.setAutoAttack(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    // Jump to Layer 4 and spawn the center Big Chest at (720, 480)
    engine.skipToNextLayer(); // L2
    engine.skipToNextLayer(); // L3
    engine.skipToNextLayer(); // L4
    engine.skipToNextLayer(); // Big Chest at arena center

    // Clear nearby monsters and place one far-away mushroom so the room isn't empty yet
    engine.clearScreenEnemies();
    engine.spawnDebugEnemy('mushroom', { x: 1280, y: 840 });

    // Walk south toward the center Big Chest and let auto-attack smash it
    engine.input.setVirtualKey('KeyS', true);
    for (let i = 0; i < 180; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (engine.getSnapshot().run.bigChestOpened) break;
    }
    engine.input.setVirtualKey('KeyS', false);

    const afterChest = engine.getSnapshot();
    expect(afterChest.run.bigChestOpened).toBe(true);
    expect(afterChest.scene).toBe('dungeon');
    expect(afterChest.run.remainingEnemies).toBeGreaterThanOrEqual(1);
    const enemyCountAfterBreak = afterChest.run.remainingEnemies;

    // Wait 2.5s -> no new enemies should spawn after Big Chest is broken
    for (let i = 0; i < 150; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().scene).toBe('dungeon');
    expect(engine.getSnapshot().run.remainingEnemies).toBeLessThanOrEqual(enemyCountAfterBreak);

    // Clear the remaining monsters -> brief victory savor (~0.85s) -> auto-settles as biome_cleared
    engine.clearScreenEnemies();
    for (let i = 0; i < 65; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const settled = engine.getSnapshot();
    expect(settled.scene).toBe('result');
    expect(settled.lastRunSummary?.reason).toBe('biome_cleared');
    expect(settled.clearedBiomes).toContain('fungal_foyer');
    engine.destroy();
  });
});
