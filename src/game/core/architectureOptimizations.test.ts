import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import {
  BIOME_BOSSES,
  BIOME_SET_COOK_SPEED_BONUS,
  BIOMES,
  BIOMES_BY_ID,
  CORE_SPRITES,
  CRITIC_COOLDOWN_DAYS,
  CRITIC_STAY_DAYS,
  computeTrophyBonuses,
  getBiomeCanvasAssetUrls,
  getBiomeFloorUrl,
  getBossSpriteUrl,
  getCoreCanvasAssetUrls,
  RECIPES_BY_ID,
  SKILL_MECHANIC_CONSTANTS,
  SKILL_NODES_BY_ID,
  TROPHIES,
  TROPHY_COOK_SPEED_PER_ITEM,
  TROPHY_SERVE_SPEED_PER_ITEM,
} from '@/data';
import { AssetManager } from '@/game/render/AssetManager';
import {
  BOSS_PATTERN_HANDLERS,
  CookingSystem,
  computeEffectiveStats,
  computeHarvestRushDurationSec,
  getSeasoningMultiplier,
  MIN_COOK_DURATION_SEC,
  SpawnSystem,
  TRAP_MECHANIC_HANDLERS,
} from '@/game/systems';
import { createTestEngine } from '@/test/testHelpers';
import { getDungeonLayout } from './SceneLayout';
import { SoundManager } from './SoundManager';

describe('Architecture & Performance Optimization Guards', () => {
  it('registers exhaustive TrapSystem and BossPatternSystem handlers for all 8 biomes', () => {
    for (const biome of BIOMES) {
      expect(
        TRAP_MECHANIC_HANDLERS[biome.trap.mechanic],
        `Missing trap handler for ${biome.id} (${biome.trap.mechanic})`,
      ).toBeDefined();
    }
    for (const boss of BIOME_BOSSES) {
      expect(
        BOSS_PATTERN_HANDLERS[boss.pattern],
        `Missing boss pattern handler for ${boss.id} (${boss.pattern})`,
      ).toBeDefined();
    }
  });

  it('splits Canvas asset preloading into Core + per-Biome tiers without eagerly loading unrelated biomes', () => {
    const core = new Set(getCoreCanvasAssetUrls());
    expect(core.size).toBeGreaterThan(20);
    // Core boot tier must NOT eagerly pull Biome 8 floor or boss textures
    expect(core.has(getBiomeFloorUrl('starlight_royal_kitchen'))).toBe(false);
    expect(core.has(getBossSpriteUrl('boss_starlight_maitre'))).toBe(false);

    for (const biome of BIOMES) {
      const biomeUrls = new Set(getBiomeCanvasAssetUrls(biome.id));
      expect(biomeUrls.has(getBiomeFloorUrl(biome.id))).toBe(true);
      const otherBiome = BIOMES.find((b) => b.id !== biome.id)!;
      expect(biomeUrls.has(getBiomeFloorUrl(otherBiome.id))).toBe(false);
    }
  });

  it('applies Phase 3B.7 restrained trophy cooking bonuses, new cooking skills, 20s Harvest Rush, full-span shorter sewer stream, and BGM urgency transitions', () => {
    // 1) Restrained trophy cooking bonus (derived from collectibles constants)
    const b1Trophies = TROPHIES.filter((t) => t.biomeId === 'fungal_foyer').map((t) => t.id);
    const partialBonus = computeTrophyBonuses(b1Trophies.slice(0, 2));
    expect(partialBonus.cookSpeedBonusPct).toBeCloseTo(2 * TROPHY_COOK_SPEED_PER_ITEM, 5);
    expect(partialBonus.serveSpeedBonusPct).toBeCloseTo(2 * TROPHY_SERVE_SPEED_PER_ITEM, 5);
    const fullB1Bonus = computeTrophyBonuses(b1Trophies);
    expect(fullB1Bonus.cookSpeedBonusPct).toBeCloseTo(
      b1Trophies.length * TROPHY_COOK_SPEED_PER_ITEM + BIOME_SET_COOK_SPEED_BONUS,
      5,
    );
    expect(fullB1Bonus.serveSpeedBonusPct).toBeCloseTo(
      b1Trophies.length * TROPHY_SERVE_SPEED_PER_ITEM,
      5,
    );

    // 2) Pressure Steam Lid grants conditional batch speed without duplicating passive cookSpeedMult; Express Cart scales serveSpeedMult
    const expressCounterNode = SKILL_NODES_BY_ID.get('bottom_express_counter')!;
    const baseStats = computeEffectiveStats({});
    const newSkillStats = computeEffectiveStats({
      bottom_pressure_lid: 2,
      bottom_express_counter: 2,
    });
    expect(newSkillStats.pressureLidLevel).toBe(2);
    expect(newSkillStats.cookSpeedMult).toBeCloseTo(baseStats.cookSpeedMult, 5);
    expect(newSkillStats.serveSpeedMult).toBeCloseTo(
      baseStats.serveSpeedMult + 2 * expressCounterNode.effect.valuePerLevel,
      5,
    );

    // 3) Blazing Rush Hearth (1-level unlock) + Ember Charcoal Mastery (bottom-left child) + pure-fuel Rush
    const rushUnlockNode = SKILL_NODES_BY_ID.get('rush_hearth_unlock')!;
    const harvestRushNode = SKILL_NODES_BY_ID.get('bottom_harvest_rush')!;
    expect(rushUnlockNode.maxLevel).toBe(1);
    expect(rushUnlockNode.stovePos).toEqual({ x: -1, y: 1 });
    expect(rushUnlockNode.prerequisites).toEqual(['bottom_high_heat']);
    expect(harvestRushNode.stovePos).toEqual({ x: -2, y: 2 });
    expect(harvestRushNode.prerequisites).toEqual(['rush_hearth_unlock']);
    expect(computeEffectiveStats({}).harvestRushDurationSec).toBe(0);
    expect(
      computeEffectiveStats({ rush_hearth_unlock: 1, bottom_harvest_rush: 1 })
        .harvestRushDurationSec,
    ).toBe(computeHarvestRushDurationSec(1));
    expect(
      computeEffectiveStats({
        rush_hearth_unlock: 1,
        bottom_harvest_rush: harvestRushNode.maxLevel,
      }).harvestRushDurationSec,
    ).toBe(computeHarvestRushDurationSec(harvestRushNode.maxLevel));

    const engine = createTestEngine();
    engine.goToScene('kitchen');

    // Without unlocking rush_hearth_unlock, returning from dungeon neither arms nor activates Rush
    engine.enterBiomeDungeon('fungal_foyer');
    engine.forceTimeoutSettlement();
    expect(engine.getSnapshot().scene).toBe('result');
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().cooking.rushUnlocked).toBe(false);
    expect(engine.getSnapshot().cooking.harvestRushReady).toBe(false);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.activateHarvestRush()).toBe(false);

    // Unlock bottom_high_heat + rush_hearth_unlock + bottom_harvest_rush Lv3 -> still requires charcoal fuel
    engine.grantDebugCurrency('gold', 50_000);
    engine.grantDebugCurrency('greenGems', 200);
    engine.grantDebugCurrency('redGems', 20);
    expect(engine.purchaseSkill('bottom_high_heat')).toBe(true);
    expect(engine.purchaseSkill('rush_hearth_unlock')).toBe(true);
    expect(engine.purchaseSkill('bottom_harvest_rush')).toBe(true);
    expect(engine.purchaseSkill('bottom_harvest_rush')).toBe(true);
    expect(engine.purchaseSkill('bottom_harvest_rush')).toBe(true);
    const expectedLv3Duration = computeHarvestRushDurationSec(3);
    expect(engine.getSnapshot().effectiveStats.harvestRushDurationSec).toBe(expectedLv3Duration);

    // Returning from dungeon no longer grants a free Rush charge
    engine.enterBiomeDungeon('fungal_foyer');
    engine.forceTimeoutSettlement();
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(0);
    expect(engine.getSnapshot().cooking.harvestRushReady).toBe(false);
    expect(engine.activateHarvestRush()).toBe(false);

    // Grant 1 Ember Charcoal -> manual activation ignites Rush for Lv3 duration and decays cleanly
    (engine as unknown as { saveData: { emberCharcoal: number } }).saveData.emberCharcoal = 1;
    expect(engine.activateHarvestRush()).toBe(true);
    expect(engine.activateHarvestRush()).toBe(false); // 0 charcoal left
    const rushSnap = engine.getSnapshot();
    expect(rushSnap.cooking.emberCharcoal).toBe(0);
    expect(rushSnap.cooking.harvestRushReady).toBe(false);
    expect(rushSnap.cooking.harvestRushRemainingSec).toBeCloseTo(expectedLv3Duration, 2);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 60);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBeLessThan(
      expectedLv3Duration - 0.5,
    );

    // Leaving kitchen clears active Rush state
    engine.enterBiomeDungeon('fungal_foyer');
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    engine.destroy();

    // 4) Biome 2 sewer_stream spans the full room wall-to-wall with biome-configured activeSec
    const sewerBiome = BIOMES_BY_ID.get('seafood_sewers')!;
    expect(sewerBiome.trap.activeSec).toBeGreaterThan(0);
    const layout = getDungeonLayout('seafood_sewers', 2);
    const spawnSys = new SpawnSystem();
    const traps: import('./DungeonEntities').ActiveTrapEntity[] = [];
    spawnSys.populateLayerObjects({
      biomeId: 'seafood_sewers',
      layerIndex: 2,
      layout,
      playerX: layout.width * 0.5,
      playerY: layout.height * 0.5,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: [],
      scrolls: [],
      traps,
      seasoningBags: [],
    });
    const innerW = Math.round(
      (layout.walkableMaxX ?? layout.width - layout.wallThickness) -
        (layout.walkableMinX ?? layout.wallThickness),
    );
    const innerH = Math.round(
      (layout.walkableMaxY ?? layout.height - layout.wallThickness) -
        (layout.walkableMinY ?? layout.wallThickness),
    );
    expect(traps.length).toBeGreaterThanOrEqual(1);
    for (const trap of traps) {
      expect(trap.mechanic).toBe('sewer_stream');
      expect(trap.activeSec).toBe(sewerBiome.trap.activeSec);
      expect(trap.length).toBe(trap.dirX !== 0 ? innerW : innerH);
    }

    // 5) SoundManager urgency & Boss BGM transitions stay safe across rapid toggles and scene changes
    const sound = new SoundManager();
    sound.setSceneMusic('dungeon', 'fungal_foyer');
    sound.setUrgency(1);
    expect(sound.getUrgency()).toBe(1);
    sound.setBossActive(true);
    expect(sound.isBossActive()).toBe(true);
    expect(sound.getDiagnostics().bossActive).toBe(true);
    sound.setUrgency(0);
    expect(sound.getUrgency()).toBe(0);
    expect(sound.isBossActive()).toBe(true);
    sound.setBossActive(false);
    expect(sound.isBossActive()).toBe(false);
    sound.setBossActive(true);
    sound.setSceneMusic('kitchen');
    expect(sound.isBossActive()).toBe(false);
    sound.dispose();
  });

  it('requires manual Ember Charcoal activation (no auto-ignite on cook) and applies strict 2.0x cook speed with zero serve boost', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');

    // Unlock bottom_high_heat Lv1 + rush_hearth_unlock Lv1 + bottom_harvest_rush Lv1
    engine.grantDebugCurrency('gold', 10_000);
    engine.grantDebugCurrency('greenGems', 50);
    engine.grantDebugCurrency('redGems', 10);
    expect(engine.purchaseSkill('bottom_high_heat')).toBe(true);
    expect(engine.purchaseSkill('rush_hearth_unlock')).toBe(true);
    expect(engine.purchaseSkill('bottom_harvest_rush')).toBe(true);
    const baseCookSpeed = engine.getSnapshot().effectiveStats.cookSpeedMult;
    const expectedLv1Duration = computeHarvestRushDurationSec(1);

    // Grant Ember Charcoal + ingredients -> cooking alone MUST NOT auto-ignite Rush
    (engine as unknown as { saveData: { emberCharcoal: number } }).saveData.emberCharcoal = 2;
    const mushroomSoup = RECIPES_BY_ID.get('mushroom_soup')!;
    engine.grantDebugIngredient('mushroom', 4);
    let baselineDuration = 0;
    const unsub1 = engine.eventBus.on('cooking:started', (e) => {
      baselineDuration = e.durationSec;
    });
    expect(engine.triggerCookNow()).toBe(true);
    unsub1();
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBe(0);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(2);
    expect(baselineDuration).toBeCloseTo(
      Math.max(MIN_COOK_DURATION_SEC, mushroomSoup.cookTimeSec / baseCookSpeed),
      4,
    );

    // Finish baseline cook
    engine.stepSimulationForTest(baselineDuration + 0.1);

    // Manual charcoal ignition activates Rush for Lv1 duration and applies strict 2.0x cook speed
    expect(engine.activateHarvestRush()).toBe(true);
    expect(engine.getSnapshot().cooking.emberCharcoal).toBe(1);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBeCloseTo(
      expectedLv1Duration,
      2,
    );

    let rushDuration = 0;
    const unsub2 = engine.eventBus.on('cooking:started', (e) => {
      rushDuration = e.durationSec;
    });
    expect(engine.triggerCookNow()).toBe(true);
    unsub2();
    expect(rushDuration).toBeLessThan(baselineDuration);
    expect(rushDuration).toBeCloseTo(
      Math.max(MIN_COOK_DURATION_SEC, mushroomSoup.cookTimeSec / (baseCookSpeed * 2)),
      4,
    );

    // Serve speed is NOT boosted by Rush (baseline 0.35s debounce still applies)
    engine.craftCurrentDishInstant();
    engine.craftCurrentDishInstant();
    expect(engine.triggerServeNow()).toBe(true);
    engine.stepSimulationForTest(0.28);
    expect(engine.triggerServeNow()).toBe(false);
    engine.stepSimulationForTest(0.1);
    expect(engine.triggerServeNow()).toBe(true);

    // Goblin Sous-Chef auto-cooking while player is away from cauldron does NOT invoke onBeforePlayerCookStart;
    // player standing near cauldron DOES invoke it and applies returned cookSpeedMult immediately.
    const cooking = new CookingSystem();
    const inv: Record<string, number> = { mushroom: 6 };
    const pot: Record<string, number> = {};
    const onBeforePlayerCook = vi.fn(() => 1 + SKILL_MECHANIC_CONSTANTS.harvestRushCookSpeedBonus);
    const noopCallbacks = {
      onCookStarted: () => {},
      onDishCooked: () => {},
      onDishServed: () => {},
    };
    cooking.stepKitchen({
      dtSec: 0.05,
      nearCauldron: false,
      nearCounter: false,
      allowAutoInteract: true,
      goblinCookCount: 1,
      goblinServerCount: 0,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: inv,
      cookedDishes: pot,
      cookSpeedMult: 1,
      dishPriceMult: 1,
      onBeforePlayerCookStart: onBeforePlayerCook,
      callbacks: noopCallbacks,
    });
    expect(cooking.getActiveCook()).not.toBeNull();
    expect(onBeforePlayerCook).not.toHaveBeenCalled();

    // Finish Goblin Sous-Chef's dish, then player stands near cauldron -> triggers player auto-cook hook
    cooking.stepKitchen({
      dtSec: mushroomSoup.cookTimeSec + 0.1,
      nearCauldron: false,
      nearCounter: false,
      allowAutoInteract: true,
      goblinCookCount: 0,
      goblinServerCount: 0,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: inv,
      cookedDishes: pot,
      cookSpeedMult: 1,
      dishPriceMult: 1,
      onBeforePlayerCookStart: onBeforePlayerCook,
      callbacks: noopCallbacks,
    });
    expect(cooking.getActiveCook()).toBeNull();

    cooking.stepKitchen({
      dtSec: 0.05,
      nearCauldron: true,
      nearCounter: false,
      allowAutoInteract: true,
      goblinCookCount: 1,
      goblinServerCount: 0,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: inv,
      cookedDishes: pot,
      cookSpeedMult: 1,
      dishPriceMult: 1,
      onBeforePlayerCookStart: onBeforePlayerCook,
      callbacks: noopCallbacks,
    });
    expect(onBeforePlayerCook).toHaveBeenCalledTimes(1);
    expect(cooking.getActiveCook()?.durationSec).toBeCloseTo(
      Math.max(
        MIN_COOK_DURATION_SEC,
        mushroomSoup.cookTimeSec / (1 + SKILL_MECHANIC_CONSTANTS.harvestRushCookSpeedBonus),
      ),
      4,
    );

    expect(getSeasoningMultiplier(0)).toBeGreaterThan(1);
    expect(MIN_COOK_DURATION_SEC).toBeGreaterThan(0);
    expect(MIN_COOK_DURATION_SEC).toBeLessThan(1);
    engine.destroy();
  });

  it('evicts non-resident biome ImageBitmaps via LRU (Core + active + 1 recent) and calls bmp.close()', () => {
    const assets = new AssetManager();
    const makeMockBitmap = () => ({
      width: 64,
      height: 64,
      close: vi.fn(),
    });

    const coreBmp = makeMockBitmap();
    const b1Bmp = makeMockBitmap();
    const b2Bmp = makeMockBitmap();
    const b3Bmp = makeMockBitmap();

    const coreUrl = CORE_SPRITES.chefKnight;
    const b1Url = getBiomeFloorUrl('fungal_foyer');
    const b2Url = getBiomeFloorUrl('seafood_sewers');
    const b3Url = getBiomeFloorUrl('juicy_jungle');

    assets.prioritizeBiome('fungal_foyer');
    expect(assets.registerDecodedBitmap(coreUrl, coreBmp as unknown as ImageBitmap)).toBe(true);
    expect(assets.registerDecodedBitmap(b1Url, b1Bmp as unknown as ImageBitmap)).toBe(true);

    assets.prioritizeBiome('seafood_sewers');
    expect(assets.registerDecodedBitmap(b2Url, b2Bmp as unknown as ImageBitmap)).toBe(true);
    expect(assets.getResidentBiomes()).toEqual(['seafood_sewers', 'fungal_foyer']);
    expect(assets.hasBitmap(coreUrl)).toBe(true);
    expect(assets.hasBitmap(b1Url)).toBe(true);
    expect(assets.hasBitmap(b2Url)).toBe(true);
    expect(b1Bmp.close).not.toHaveBeenCalled();

    // Switching to a 3rd biome evicts the oldest biome (fungal_foyer) and calls close()
    assets.prioritizeBiome('juicy_jungle');
    expect(assets.getResidentBiomes()).toEqual(['juicy_jungle', 'seafood_sewers']);
    expect(assets.hasBitmap(coreUrl)).toBe(true);
    expect(assets.hasBitmap(b2Url)).toBe(true);
    expect(assets.hasBitmap(b1Url)).toBe(false);
    expect(b1Bmp.close).toHaveBeenCalledTimes(1);
    expect(coreBmp.close).not.toHaveBeenCalled();
    expect(b2Bmp.close).not.toHaveBeenCalled();

    expect(assets.registerDecodedBitmap(b3Url, b3Bmp as unknown as ImageBitmap)).toBe(true);
    expect(assets.getBitmapCacheSize()).toBe(3);

    // Late-arriving decode for an already evicted biome is immediately closed & rejected
    const staleBmp = makeMockBitmap();
    expect(assets.registerDecodedBitmap(b1Url, staleBmp as unknown as ImageBitmap)).toBe(false);
    expect(staleBmp.close).toHaveBeenCalledTimes(1);

    assets.disposeBitmaps();
    expect(coreBmp.close).toHaveBeenCalledTimes(1);
    expect(b2Bmp.close).toHaveBeenCalledTimes(1);
    expect(b3Bmp.close).toHaveBeenCalledTimes(1);
  });

  it('caps SoundManager decodedBgmBuffers to kitchen + urgent + 2 most recent biomes via LRU', () => {
    const sound = new SoundManager();
    const mockBuf = { duration: 16, numberOfChannels: 2, sampleRate: 44100 } as AudioBuffer;

    sound.storeDecodedBgmBuffer('kitchen', mockBuf);
    sound.storeDecodedBgmBuffer('urgent', mockBuf);
    sound.storeDecodedBgmBuffer('fungal', mockBuf);
    sound.storeDecodedBgmBuffer('seafood', mockBuf);
    expect(sound.getDecodedBgmCount()).toBe(4);

    // Adding a 3rd biome track evicts 'fungal' while retaining kitchen + urgent + seafood + jungle
    sound.storeDecodedBgmBuffer('jungle', mockBuf);
    expect(sound.getDecodedBgmCount()).toBe(4);
    expect(sound.getDecodedBgmKeys()).toContain('kitchen');
    expect(sound.getDecodedBgmKeys()).toContain('urgent');
    expect(sound.getDecodedBgmKeys()).toContain('seafood');
    expect(sound.getDecodedBgmKeys()).toContain('jungle');
    expect(sound.getDecodedBgmKeys()).not.toContain('fungal');

    // Adding a 4th biome track evicts 'seafood'
    sound.storeDecodedBgmBuffer('volcano', mockBuf);
    expect(sound.getDecodedBgmCount()).toBe(4);
    expect(sound.getDecodedBgmKeys()).toContain('kitchen');
    expect(sound.getDecodedBgmKeys()).toContain('urgent');
    expect(sound.getDecodedBgmKeys()).toContain('jungle');
    expect(sound.getDecodedBgmKeys()).toContain('volcano');
    expect(sound.getDecodedBgmKeys()).not.toContain('seafood');

    // Boss track is also permanently retained alongside kitchen + urgent
    sound.storeDecodedBgmBuffer('boss', mockBuf);
    expect(sound.getDecodedBgmCount()).toBe(5);
    expect(sound.getDecodedBgmKeys()).toContain('boss');
    sound.storeDecodedBgmBuffer('freezer', mockBuf);
    expect(sound.getDecodedBgmCount()).toBe(5);
    expect(sound.getDecodedBgmKeys()).toContain('kitchen');
    expect(sound.getDecodedBgmKeys()).toContain('urgent');
    expect(sound.getDecodedBgmKeys()).toContain('boss');
    expect(sound.getDecodedBgmKeys()).toContain('volcano');
    expect(sound.getDecodedBgmKeys()).toContain('freezer');
    expect(sound.getDecodedBgmKeys()).not.toContain('jungle');

    sound.dispose();
    expect(sound.getDecodedBgmCount()).toBe(0);
  });

  it('reuses low-frequency derived snapshot references across 20Hz dungeon frames and invalidates on state change', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');

    const snap1 = engine.getSnapshot();
    // Simulate several dungeon movement/timer frames with no inventory/trophy/currency mutation
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    const snap2 = engine.getSnapshot();

    expect(snap2.trophyBonuses).toBe(snap1.trophyBonuses);
    expect(snap2.reunionFeast).toBe(snap1.reunionFeast);
    expect(snap2.gourmetCritic).toBe(snap1.gourmetCritic);
    expect(snap2.affordableSkillCount).toBe(snap1.affordableSkillCount);

    // Mutating currency invalidates affordableSkillCount
    engine.grantDebugCurrency('gold', 5000);
    const snap3 = engine.getSnapshot();
    expect(snap3.affordableSkillCount).toBeGreaterThan(snap1.affordableSkillCount);
    // Unrelated caches stay reused
    expect(snap3.trophyBonuses).toBe(snap1.trophyBonuses);
    expect(snap3.reunionFeast).toBe(snap1.reunionFeast);

    // Granting a trophy invalidates trophyBonuses
    expect(engine.grantDebugTrophy('trophy_mushroom')).toBe(true);
    const snap4 = engine.getSnapshot();
    expect(snap4.trophyBonuses).not.toBe(snap1.trophyBonuses);
    expect(snap4.trophyBonuses.collectedCount).toBe(1);

    // Granting a rare T3 ingredient invalidates reunionFeast and gourmetCritic
    expect(engine.grantDebugIngredient('spider_egg', 1)).toBe(true);
    const snap5 = engine.getSnapshot();
    expect(snap5.reunionFeast).not.toBe(snap1.reunionFeast);
    expect(snap5.gourmetCritic).not.toBe(snap1.gourmetCritic);

    engine.destroy();
  });

  it('keeps Gourmet Critic arrival and dismissal notices strictly aligned with CRITIC_STAY_DAYS and CRITIC_COOLDOWN_DAYS', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');

    expect(engine.triggerDebugCriticVisit()).toBe(true);
    expect(engine.getSnapshot().uiNotice?.text).toContain(`${CRITIC_STAY_DAYS} 个营业日`);

    expect(engine.dismissGourmetCritic()).toBe(true);
    expect(engine.getSnapshot().uiNotice?.text).toContain(`${CRITIC_COOLDOWN_DAYS} 个营业日`);

    engine.destroy();
  });
});
