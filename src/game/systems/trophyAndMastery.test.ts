import { describe, expect, it } from 'vitest';
import {
  BIOME_BOSSES,
  BIOMES,
  BOSS_TROPHY_PITY_GUARANTEE,
  computeTrophyBonuses,
  ELITE_TROPHY_PITY_GUARANTEE,
  ENEMIES,
  getRecipeMastery,
  getTrophyDropChance,
  RECIPES_BY_ID,
  TROPHIES,
  TROPHY_BY_SOURCE_ID,
} from '@/data';
import {
  createDefaultSaveData,
  GameEngine,
  getKitchenLayout,
  SaveManager,
} from '@/game/core';
import { computeEffectiveStats, CookingSystem } from '@/game/systems';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe('Collectible Trophies & Recipe Mastery (Phase 2B)', () => {
  it('maps all 24 hand-painted trophies 1-to-1 to all 18 biome enemies and 6 biome bosses', () => {
    expect(TROPHIES.length).toBe(24);
    expect(TROPHY_BY_SOURCE_ID.size).toBe(24);

    // Every biome has exactly 3 elite trophies + 1 boss trophy
    for (const biome of BIOMES) {
      const biomeTrophies = TROPHIES.filter((t) => t.biomeId === biome.id);
      expect(biomeTrophies.length).toBe(4);
      expect(biomeTrophies.filter((t) => t.sourceKind === 'elite').length).toBe(3);
      expect(biomeTrophies.filter((t) => t.sourceKind === 'boss').length).toBe(1);
    }

    // Every enemy and every boss resolves cleanly via TROPHY_BY_SOURCE_ID
    for (const enemy of ENEMIES) {
      const trophy = TROPHY_BY_SOURCE_ID.get(enemy.id);
      expect(trophy, `Missing elite trophy for enemy ${enemy.id}`).toBeDefined();
      expect(trophy?.sourceKind).toBe('elite');
    }
    for (const boss of BIOME_BOSSES) {
      const trophy = TROPHY_BY_SOURCE_ID.get(boss.id);
      expect(trophy, `Missing boss trophy for boss ${boss.id}`).toBeDefined();
      expect(trophy?.sourceKind).toBe('boss');
    }
  });

  it('enforces bad-luck protection guarantees (25th elite, 10th boss)', () => {
    expect(getTrophyDropChance('elite', 0)).toBeCloseTo(0.04, 6);
    expect(getTrophyDropChance('elite', 10)).toBeCloseTo(0.14, 6);
    expect(getTrophyDropChance('elite', ELITE_TROPHY_PITY_GUARANTEE - 1)).toBe(1);
    expect(getTrophyDropChance('elite', 99)).toBe(1);

    expect(getTrophyDropChance('boss', 0)).toBeCloseTo(0.12, 6);
    expect(getTrophyDropChance('boss', 5)).toBeCloseTo(0.32, 6);
    expect(getTrophyDropChance('boss', BOSS_TROPHY_PITY_GUARANTEE - 1)).toBe(1);
    expect(getTrophyDropChance('boss', 50)).toBe(1);
  });

  it('aggregates restrained pure-additive trophy micro-bonuses and feeds into computeEffectiveStats', () => {
    // Full 24/24 collection: 18 elites (+9% dmg) + 6 bosses (+6% dish price, +6s duration)
    const allIds = TROPHIES.map((t) => t.id);
    const full = computeTrophyBonuses(allIds);
    expect(full.collectedCount).toBe(24);
    expect(full.eliteCollectedCount).toBe(18);
    expect(full.bossCollectedCount).toBe(6);
    expect(full.damageBonusPct).toBeCloseTo(0.09, 6);
    expect(full.dishPriceBonusPct).toBeCloseTo(0.06, 6);
    expect(full.runDurationBonusSec).toBe(6);
    expect(full.completedBiomeIds.length).toBe(6);

    const baseStats = computeEffectiveStats({});
    const withTrophies = computeEffectiveStats({}, allIds);
    expect(withTrophies.dishPriceMult).toBeCloseTo(baseStats.dishPriceMult + 0.06, 6);
    expect(withTrophies.runDurationSec).toBe(baseStats.runDurationSec + 6);
    expect(withTrophies.damage).toBeGreaterThanOrEqual(baseStats.damage);
  });

  it('computes rebalanced 3-star Recipe Mastery tiers (+5% / +10% / +15% at 15 / 60 / 180 bowls)', () => {
    const m0 = getRecipeMastery(0);
    expect(m0.stars).toBe(0);
    expect(m0.priceMult).toBe(1);
    expect(m0.nextThreshold).toBe(15);

    const m1 = getRecipeMastery(15);
    expect(m1.stars).toBe(1);
    expect(m1.bonusPct).toBeCloseTo(0.05, 6);
    expect(m1.priceMult).toBeCloseTo(1.05, 6);
    expect(m1.frameTone).toBe('bronze');
    expect(m1.nextThreshold).toBe(60);

    const m2 = getRecipeMastery(60);
    expect(m2.stars).toBe(2);
    expect(m2.bonusPct).toBeCloseTo(0.1, 6);
    expect(m2.priceMult).toBeCloseTo(1.1, 6);
    expect(m2.frameTone).toBe('silver');
    expect(m2.nextThreshold).toBe(180);

    const m3 = getRecipeMastery(180);
    expect(m3.stars).toBe(3);
    expect(m3.bonusPct).toBeCloseTo(0.15, 6);
    expect(m3.priceMult).toBeCloseTo(1.15, 6);
    expect(m3.frameTone).toBe('gold');
    expect(m3.nextThreshold).toBeNull();
    expect(m3.progressRatio).toBe(1);
  });

  it('applies Recipe Mastery +15% payout when serving dishes via CookingSystem', () => {
    const cooking = new CookingSystem();
    cooking.resetAllForSaveClear();

    const recipe = RECIPES_BY_ID.get('dungeon_feast_pizza')!;
    let earnedBase = 0;
    cooking.tryServeOne({
      cookedDishes: { [recipe.id]: 1 },
      recipeCookCounts: { [recipe.id]: 0 },
      dishPriceMult: 1,
      bypassCooldown: true,
      onDishServed: (_r, gold) => {
        earnedBase = gold;
      },
    });

    let earnedMastered = 0;
    cooking.tryServeOne({
      cookedDishes: { [recipe.id]: 1 },
      recipeCookCounts: { [recipe.id]: 180 },
      dishPriceMult: 1,
      bypassCooldown: true,
      onDishServed: (_r, gold) => {
        earnedMastered = gold;
      },
    });

    expect(earnedBase).toBe(1000);
    expect(earnedMastered).toBe(1150);
  });

  it('places station_trophy_cabinet in kitchen without overlapping neighbors and opens trophy_cabinet modal', () => {
    const layout = getKitchenLayout('fungal_foyer', 1, true);
    const cabinet = layout.obstacles.find((o) => o.id === 'station_trophy_cabinet');
    const seasoning = layout.obstacles.find((o) => o.id === 'station_seasoning');
    const cauldron = layout.obstacles.find((o) => o.id === 'station_cauldron');

    expect(cabinet).toBeDefined();
    expect(seasoning).toBeDefined();
    expect(cauldron).toBeDefined();
    expect(cabinet!.x).toBeGreaterThan(seasoning!.x + seasoning!.width);
    expect(cabinet!.x + cabinet!.width).toBeLessThan(cauldron!.x);

    const zone = layout.interactables.find((z) => z.kind === 'trophy_cabinet');
    expect(zone).toBeDefined();
  });

  it('keeps legacy v3 saves backwards compatible and persists trophies & cook counts cleanly', () => {
    const storage = createMemoryStorage();
    const mgr = new SaveManager('test_trophy_v3', storage);
    const legacy = createDefaultSaveData();
    const rawLegacy = { ...legacy } as Record<string, unknown>;
    delete rawLegacy.collectedTrophies;
    delete rawLegacy.trophyPityCounts;
    delete rawLegacy.recipeCookCounts;
    storage.setItem('test_trophy_v3', JSON.stringify(rawLegacy));

    const loaded = mgr.load();
    expect(mgr.getLastLoadOutcome()).toBe('loaded');
    expect(loaded.collectedTrophies).toEqual({});
    expect(loaded.trophyPityCounts).toEqual({});
    expect(loaded.recipeCookCounts).toEqual({});

    const engine = new GameEngine();
    engine.goToScene('kitchen');
    expect(engine.grantDebugTrophy('trophy_boss_mushroom_king')).toBe(true);
    expect(engine.setDebugRecipeCookCount('mushroom_soup', 60)).toBe(true);

    const snap = engine.getSnapshot();
    expect(snap.trophyBonuses.bossCollectedCount).toBe(1);
    expect(snap.trophyBonuses.runDurationBonusSec).toBe(1);
    expect(snap.trophyToast?.trophyId).toBe('trophy_boss_mushroom_king');
    expect(snap.recipeCookCounts.mushroom_soup).toBe(60);

    engine.openModal('trophy_cabinet');
    expect(engine.getSnapshot().activeModal).toBe('trophy_cabinet');
    engine.destroy();
  });
});
