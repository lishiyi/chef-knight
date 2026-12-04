import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import {
  BIOME_BOSSES,
  BIOMES,
  BIOMES_BY_ID,
  computeTrophyBonuses,
  getBiomeCanvasAssetUrls,
  getBiomeFloorUrl,
  getBossSpriteUrl,
  getCoreCanvasAssetUrls,
  TROPHIES,
} from '@/data';
import {
  BOSS_PATTERN_HANDLERS,
  computeEffectiveStats,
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
    // 1) Restrained trophy cooking bonus (+1% cook & +1% serve per item, +2% cook per completed 4/4 biome set)
    const b1Trophies = TROPHIES.filter((t) => t.biomeId === 'fungal_foyer').map((t) => t.id);
    const partialBonus = computeTrophyBonuses(b1Trophies.slice(0, 2));
    expect(partialBonus.cookSpeedBonusPct).toBeCloseTo(0.02, 5);
    expect(partialBonus.serveSpeedBonusPct).toBeCloseTo(0.02, 5);
    const fullB1Bonus = computeTrophyBonuses(b1Trophies);
    expect(fullB1Bonus.cookSpeedBonusPct).toBeCloseTo(0.06, 5); // 4*1% + 2% set
    expect(fullB1Bonus.serveSpeedBonusPct).toBeCloseTo(0.04, 5);

    // 2) Two new mid/late cooking skills match existing skill rates (+25%/lv)
    const baseStats = computeEffectiveStats({});
    const newSkillStats = computeEffectiveStats({
      bottom_pressure_lid: 2,
      bottom_auto_bellows: 2,
    });
    expect(newSkillStats.pressureLidLevel).toBe(2);
    expect(newSkillStats.cookSpeedMult).toBeCloseTo(baseStats.cookSpeedMult + 1.0, 5);
    expect(newSkillStats.serveSpeedMult).toBeCloseTo(baseStats.serveSpeedMult + 0.4, 5);

    // 3) 20s Harvest Rush triggers on returning to kitchen after Boss clear and decays cleanly
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.spawnDebugBoss();
    engine.clearScreenEnemies();
    engine.forceTimeoutSettlement();
    expect(engine.getSnapshot().scene).toBe('result');

    engine.goToScene('kitchen');
    const rushSnap = engine.getSnapshot();
    expect(rushSnap.cooking.harvestRushRemainingSec).toBeCloseTo(20, 1);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 60);
    expect(engine.getSnapshot().cooking.harvestRushRemainingSec).toBeLessThan(19.5);
    engine.destroy();

    // 4) Biome 2 sewer_stream spans the full room wall-to-wall with shortened 1.05s activeSec
    const sewerBiome = BIOMES_BY_ID.get('seafood_sewers')!;
    expect(sewerBiome.trap.activeSec).toBe(1.05);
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
    expect(traps.length).toBe(2);
    for (const trap of traps) {
      expect(trap.mechanic).toBe('sewer_stream');
      expect(trap.activeSec).toBe(1.05);
      expect(trap.length).toBe(trap.dirX !== 0 ? innerW : innerH);
    }

    // 5) SoundManager urgency transitions stay safe across rapid toggles
    const sound = new SoundManager();
    sound.setSceneMusic('dungeon', 'fungal_foyer');
    sound.setUrgency(1);
    expect(sound.getUrgency()).toBe(1);
    sound.setUrgency(0);
    expect(sound.getUrgency()).toBe(0);
    sound.dispose();
  });
});
