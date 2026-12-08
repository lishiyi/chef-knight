import { describe, expect, it } from 'vitest';
import {
  BIOME_BOSSES,
  BIOME_SET_DAMAGE_BONUS,
  BIOME_SET_PRICE_BONUS,
  BIOME_SET_TIME_BONUS_SEC,
  BIOMES,
  BOSS_TROPHY_BASE_CHANCE,
  BOSS_TROPHY_PITY_GUARANTEE,
  BOSS_TROPHY_PITY_STEP,
  computeTrophyBonuses,
  ELITE_TROPHY_BASE_CHANCE,
  ELITE_TROPHY_PITY_GUARANTEE,
  ELITE_TROPHY_PITY_STEP,
  ENEMIES,
  getRecipeMastery,
  getTrophyDropChance,
  RECIPE_MASTERY_TIERS,
  RECIPES_BY_ID,
  TROPHIES,
  TROPHY_BY_SOURCE_ID,
} from '@/data';
import { createDefaultSaveData, GameEngine, getKitchenLayout, SaveManager } from '@/game/core';
import { CookingSystem, computeEffectiveStats } from '@/game/systems';
import { createMemoryStorage } from '@/test/testHelpers';

describe('Collectible Trophies & Recipe Mastery (Phase 2B)', () => {
  it('maps all 32 hand-painted trophies 1-to-1 to all 24 biome enemies and 8 biome bosses', () => {
    expect(TROPHIES.length).toBe(BIOMES.length * 4);
    expect(TROPHY_BY_SOURCE_ID.size).toBe(TROPHIES.length);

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

  it('enforces bad-luck protection guarantees with base rates and pity steps', () => {
    expect(getTrophyDropChance('elite', 0)).toBeCloseTo(ELITE_TROPHY_BASE_CHANCE, 6);
    expect(getTrophyDropChance('elite', 10)).toBeCloseTo(
      Math.min(1, ELITE_TROPHY_BASE_CHANCE + 10 * ELITE_TROPHY_PITY_STEP),
      6,
    );
    expect(getTrophyDropChance('elite', ELITE_TROPHY_PITY_GUARANTEE - 1)).toBe(1);
    expect(getTrophyDropChance('elite', 99)).toBe(1);

    expect(getTrophyDropChance('boss', 0)).toBeCloseTo(BOSS_TROPHY_BASE_CHANCE, 6);
    expect(getTrophyDropChance('boss', 5)).toBeCloseTo(
      Math.min(1, BOSS_TROPHY_BASE_CHANCE + 5 * BOSS_TROPHY_PITY_STEP),
      6,
    );
    expect(getTrophyDropChance('boss', BOSS_TROPHY_PITY_GUARANTEE - 1)).toBe(1);
    expect(getTrophyDropChance('boss', 50)).toBe(1);
  });

  it('activates micro-bonuses ONLY when all 4 trophies of a biome are collected', () => {
    // 3 of 4 fungal_foyer trophies -> pure collection, ZERO global stat bonus yet!
    const partial = computeTrophyBonuses([
      'trophy_mushroom',
      'trophy_tomato',
      'trophy_spider_eggs',
    ]);
    expect(partial.collectedCount).toBe(3);
    expect(partial.completedBiomeCount).toBe(0);
    expect(partial.damageBonusPct).toBe(0);
    expect(partial.dishPriceBonusPct).toBe(0);
    expect(partial.runDurationBonusSec).toBe(0);

    // 4 of 4 fungal_foyer trophies + 1 stray boss trophy from another biome -> exactly 1 completed set!
    const oneSetPlusStray = computeTrophyBonuses([
      'trophy_mushroom',
      'trophy_tomato',
      'trophy_spider_eggs',
      'trophy_boss_mushroom_king',
      'trophy_boss_kraken_chef',
    ]);
    expect(oneSetPlusStray.collectedCount).toBe(5);
    expect(oneSetPlusStray.completedBiomeCount).toBe(1);
    expect(oneSetPlusStray.damageBonusPct).toBeCloseTo(BIOME_SET_DAMAGE_BONUS, 6);
    expect(oneSetPlusStray.dishPriceBonusPct).toBeCloseTo(BIOME_SET_PRICE_BONUS, 6);
    expect(oneSetPlusStray.runDurationBonusSec).toBe(BIOME_SET_TIME_BONUS_SEC);

    // Full collection (all biome sets completed)
    const allIds = TROPHIES.map((t) => t.id);
    const full = computeTrophyBonuses(allIds);
    expect(full.collectedCount).toBe(TROPHIES.length);
    expect(full.completedBiomeCount).toBe(BIOMES.length);
    expect(full.totalBiomeCount).toBe(BIOMES.length);
    expect(full.damageBonusPct).toBeCloseTo(BIOMES.length * BIOME_SET_DAMAGE_BONUS, 6);
    expect(full.dishPriceBonusPct).toBeCloseTo(BIOMES.length * BIOME_SET_PRICE_BONUS, 6);
    expect(full.runDurationBonusSec).toBe(BIOMES.length * BIOME_SET_TIME_BONUS_SEC);
    expect(full.completedBiomeIds.length).toBe(BIOMES.length);

    const baseStats = computeEffectiveStats({ top_sharp_spatula: 5 });
    const withPartial = computeEffectiveStats({ top_sharp_spatula: 5 }, [
      'trophy_boss_mushroom_king',
    ]);
    expect(withPartial.dishPriceMult).toBeCloseTo(baseStats.dishPriceMult, 6);
    expect(withPartial.runDurationSec).toBe(baseStats.runDurationSec);

    const withTrophies = computeEffectiveStats({ top_sharp_spatula: 5 }, allIds);
    expect(withTrophies.dishPriceMult).toBeCloseTo(
      baseStats.dishPriceMult + BIOMES.length * BIOME_SET_PRICE_BONUS,
      6,
    );
    expect(withTrophies.runDurationSec).toBe(
      baseStats.runDurationSec + BIOMES.length * BIOME_SET_TIME_BONUS_SEC,
    );
    expect(withTrophies.damage).toBeGreaterThan(baseStats.damage);
    // Trophy biome set damage applies ONLY to basic attacks, never Signature Skills
    expect(withTrophies.signatureBaseDamage).toBe(baseStats.signatureBaseDamage);
  });

  it('computes 3-star Recipe Mastery tiers from RECIPE_MASTERY_TIERS', () => {
    const [t1, t2, t3] = RECIPE_MASTERY_TIERS;
    expect(t1 && t2 && t3).toBeTruthy();

    const m0 = getRecipeMastery(0);
    expect(m0.stars).toBe(0);
    expect(m0.priceMult).toBe(1);
    expect(m0.nextThreshold).toBe(t1!.threshold);

    expect(getRecipeMastery(t1!.threshold - 1).stars).toBe(0);

    const m1 = getRecipeMastery(t1!.threshold);
    expect(m1.stars).toBe(1);
    expect(m1.bonusPct).toBeCloseTo(t1!.bonusPct, 6);
    expect(m1.priceMult).toBeCloseTo(1 + t1!.bonusPct, 6);
    expect(m1.frameTone).toBe('bronze');
    expect(m1.nextThreshold).toBe(t2!.threshold);

    const m2 = getRecipeMastery(t2!.threshold);
    expect(m2.stars).toBe(2);
    expect(m2.bonusPct).toBeCloseTo(t2!.bonusPct, 6);
    expect(m2.priceMult).toBeCloseTo(1 + t2!.bonusPct, 6);
    expect(m2.frameTone).toBe('silver');
    expect(m2.nextThreshold).toBe(t3!.threshold);

    const m3 = getRecipeMastery(t3!.threshold);
    expect(m3.stars).toBe(3);
    expect(m3.bonusPct).toBeCloseTo(t3!.bonusPct, 6);
    expect(m3.priceMult).toBeCloseTo(1 + t3!.bonusPct, 6);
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
      recipeCookCounts: { [recipe.id]: 600 },
      dishPriceMult: 1,
      bypassCooldown: true,
      onDishServed: (_r, gold) => {
        earnedMastered = gold;
      },
    });

    expect(earnedBase).toBe(recipe.sellPriceGold);
    expect(earnedMastered).toBe(Math.round(recipe.sellPriceGold * 1.15));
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

  it('keeps legacy v3 saves backwards compatible, triggers golden flash on trophy drop, and activates set bonus on 4th biome trophy', () => {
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
    expect(engine.grantDebugTrophy('trophy_mushroom')).toBe(true);
    expect(engine.grantDebugTrophy('trophy_tomato')).toBe(true);
    expect(engine.grantDebugTrophy('trophy_spider_eggs')).toBe(true);
    expect(engine.getSnapshot().trophyBonuses.completedBiomeCount).toBe(0);
    expect(engine.getSnapshot().trophyBonuses.runDurationBonusSec).toBe(0);

    // 4th trophy completes Fungal Foyer -> activates set bonus & golden flash!
    expect(engine.grantDebugTrophy('trophy_boss_mushroom_king')).toBe(true);
    expect(engine.setDebugRecipeCookCount('mushroom_soup', 200)).toBe(true);

    const snap = engine.getSnapshot();
    expect(snap.trophyBonuses.completedBiomeCount).toBe(1);
    expect(snap.trophyBonuses.runDurationBonusSec).toBe(1);
    expect(snap.trophyFlashRatio).toBeGreaterThan(0.8);
    expect(snap.trophyToast?.trophyId).toBe('trophy_boss_mushroom_king');
    expect(snap.trophyToast?.biomeSetCompletedNameZh).toBe('菌菇前厅');
    expect(snap.recipeCookCounts.mushroom_soup).toBe(200);

    engine.openModal('trophy_cabinet');
    expect(engine.getSnapshot().activeModal).toBe('trophy_cabinet');
    engine.destroy();
  });

  it('deduplicates legacy trophy counts to 1 on load and prevents owned trophies from dropping again', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    const mgr = new SaveManager('test_unique_trophy_v4', storage);
    const seed = createDefaultSaveData();
    seed.collectedTrophies = { trophy_mushroom: 4, trophy_boss_mushroom_king: 2 };
    store.set('test_unique_trophy_v4', JSON.stringify(seed));

    const loaded = mgr.load();
    expect(loaded.collectedTrophies.trophy_mushroom).toBe(1);
    expect(loaded.collectedTrophies.trophy_boss_mushroom_king).toBe(1);

    // Granting again via debug or combat keeps count strictly at 1
    const engine = new GameEngine(new SaveManager('test_unique_trophy_v4', storage));
    engine.grantDebugTrophy('trophy_mushroom');
    expect(engine.getSnapshot().collectedTrophies.trophy_mushroom).toBe(1);

    // Even when pity is maxed, an already-owned trophy must NOT drop or increment pity again
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    const prevToastId = engine.getSnapshot().trophyToast?.id ?? 0;
    for (let i = 0; i < ELITE_TROPHY_PITY_GUARANTEE; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 640, y: 420 }, { isElite: true });
    }
    engine.clearScreenEnemies();
    expect(engine.getSnapshot().collectedTrophies.trophy_mushroom).toBe(1);
    expect(engine.getSnapshot().trophyPityCounts.trophy_mushroom ?? 0).toBe(0);
    expect(engine.getSnapshot().trophyToast?.id ?? 0).toBe(prevToastId);
    engine.destroy();
  });
});
