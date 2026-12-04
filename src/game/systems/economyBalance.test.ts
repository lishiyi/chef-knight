import { describe, expect, it } from 'vitest';
import { SAVE_SCHEMA_VERSION } from '@/config/constants';
import {
  ENEMIES,
  INGREDIENTS_BY_ID,
  RECIPES,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  type CurrencyType,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';
import {
  areAllCelestialSkillsMaxed,
  areAllGrandSkillsMaxed,
  areAllSkillsMaxed,
  computeEffectiveStats,
  computeSkillNodeCost,
  countAffordableSkills,
  getBaseMaxLevel,
  getEffectiveMaxLevel,
  getGrandMaxLevel,
  isSkillNodeVisible,
  ProgressionSystem,
} from './ProgressionSystem';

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

describe('Phase 4 Global 1–6 Economy Balance, Late-Tier Gating & v3 Migration', () => {
  it('guarantees brisk Run 1 buyability (>= 2 Lv1 skills affordable from starter Mushroom Soup income)', () => {
    const mushroomSoup = RECIPES.find((r) => r.id === 'mushroom_soup')!;
    // Typical 30s starter Run 1 harvests ~16-24 mushrooms -> 8-12 bowls of Mushroom Soup (40-60 G)
    const conservativeRun1Gold = mushroomSoup.sellPriceGold * 8;
    const solidRun1Gold = mushroomSoup.sellPriceGold * 12;
    expect(conservativeRun1Gold).toBeGreaterThanOrEqual(40);

    const spatulaLv1 = computeSkillNodeCost(SKILL_NODES_BY_ID.get('top_sharp_spatula')!, 0).gold ?? 0;
    const heatLv1 = computeSkillNodeCost(SKILL_NODES_BY_ID.get('bottom_high_heat')!, 0).gold ?? 0;
    const pricingLv1 = computeSkillNodeCost(SKILL_NODES_BY_ID.get('left_gourmet_pricing')!, 0).gold ?? 0;

    // Even a conservative Run 1 (40 G) buys >= 2 Lv1 skills immediately; a solid Run 1 (60 G) buys 3!
    expect(spatulaLv1 + heatLv1).toBeLessThanOrEqual(conservativeRun1Gold);
    expect(spatulaLv1 + heatLv1 + pricingLv1).toBeLessThanOrEqual(solidRun1Gold);
  });

  it('requires Gold on every skill node (no free 0-Gold bursts) while keeping Run 2-5 Green & Red Gem sinks smoothly reachable', () => {
    // Every single skill node MUST require Gold so the kitchen cooking/selling loop always matters
    for (const node of SKILL_TREE_NODES) {
      const lv1Cost = computeSkillNodeCost(node, 0);
      expect(lv1Cost.gold ?? 0, `${node.id} must require Gold`).toBeGreaterThan(0);
    }

    // Simulated Run 2 wallet (0 Gold spent yet? Even with 100G + 10gr + 5r after unlocking all 4 Ring-1 roots,
    // player can afford at most 1 Ring-2 gem node, NEVER 3-4 free unlocks in a burst!)
    const ring2GemNodes = [
      'top_wide_sweep',
      'top_quick_chop',
      'left_magnet_apron',
      'bottom_swift_boots',
      'left_seasoning_station',
      'right_mob_density',
      'left_gem_hunter',
      'bottom_goblin_cook',
      'bottom_goblin_server',
      'right_extra_chests',
    ];
    const sortedRing2Gold = ring2GemNodes
      .map((id) => computeSkillNodeCost(SKILL_NODES_BY_ID.get(id)!, 0).gold ?? 0)
      .sort((a, b) => a - b);
    // Cheapest two Ring-2 gem nodes together exceed a typical Run 2 payout (~120G) -> max 1 Ring-2 buy on Run 2
    expect(sortedRing2Gold[0]!).toBeGreaterThanOrEqual(80);
    expect(sortedRing2Gold[0]! + sortedRing2Gold[1]!).toBeGreaterThanOrEqual(190);

    // Yet within Runs 2-5 (<= 500 Gold per step), Green & Red Gems have healthy reachable sinks
    let earlyGreenCapacity = 0;
    let earlyRedCapacity = 0;
    for (const node of SKILL_TREE_NODES) {
      const cap = getBaseMaxLevel(node);
      for (let lv = 0; lv < cap; lv += 1) {
        const c = computeSkillNodeCost(node, lv);
        if ((c.gold ?? 0) <= 500) {
          earlyGreenCapacity += c.greenGems ?? 0;
          earlyRedCapacity += c.redGems ?? 0;
        }
      }
    }
    expect(earlyGreenCapacity).toBeGreaterThanOrEqual(20);
    expect(earlyRedCapacity).toBeGreaterThanOrEqual(10);
  });

  it('enforces dual-path (34-base vs 38-grand) stat caps, monotonic dish tiers, zero cross-biome bottlenecks, and 8-hat HP invariant', () => {
    // 1) All 24 recipes across Biomes 2-6 are strictly biome self-contained
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') continue;
      for (const req of recipe.ingredients) {
        const ing = INGREDIENTS_BY_ID.get(req.ingredientId);
        expect(ing?.biomeId, `${recipe.id} should only use ${recipe.biomeId} ingredients`).toBe(
          recipe.biomeId,
        );
      }
    }

    // 2) Recipe sellPriceGold strictly increases across tiers T1..T24
    const sortedRecipes = [...RECIPES].sort((a, b) => a.tier - b.tier);
    for (let i = 1; i < sortedRecipes.length; i += 1) {
      expect(sortedRecipes[i]!.sellPriceGold).toBeGreaterThan(
        sortedRecipes[i - 1]!.sellPriceGold,
      );
    }

    // 3) 34-node Ch1 base vs 38-node Ch2 grand vs 42-node Ch3 celestial cap stats
    const baseMaxLevels: Record<string, number> = {};
    const grandMaxLevels: Record<string, number> = {};
    const celestialMaxLevels: Record<string, number> = {};
    let baseGoldTotal = 0;
    let grandGoldTotal = 0;

    for (const node of SKILL_TREE_NODES) {
      const baseCap = getBaseMaxLevel(node);
      const grandCap = getGrandMaxLevel(node);
      if (baseCap > 0) baseMaxLevels[node.id] = baseCap;
      if (grandCap > 0) grandMaxLevels[node.id] = grandCap;
      celestialMaxLevels[node.id] = node.maxLevel;

      for (let lv = 0; lv < grandCap; lv += 1) {
        const g = computeSkillNodeCost(node, lv).gold ?? 0;
        grandGoldTotal += g;
        if (lv < baseCap) {
          baseGoldTotal += g;
        }
      }
    }

    const baseStats = computeEffectiveStats(baseMaxLevels);
    const grandStats = computeEffectiveStats(grandMaxLevels);
    const celestialStats = computeEffectiveStats(celestialMaxLevels);

    // 8 Chef Hats HP invariant (HUD clamps at 8 hats -> maxHp MUST be 200 across all chapters)
    expect(SKILL_NODES_BY_ID.get('top_hearty_apron')!.maxLevel).toBe(4);
    expect(baseStats.maxHp).toBe(200);
    expect(grandStats.maxHp).toBe(200);
    expect(celestialStats.maxHp).toBe(200);

    // Run duration capped at 99s (Ch1), 114s (Ch2), and 129s (Ch3)
    expect(baseStats.runDurationSec).toBe(99);
    expect(grandStats.runDurationSec).toBe(114);
    expect(celestialStats.runDurationSec).toBe(129);

    // Pure additive damage & dishPriceMult pools (zero exponential explosion!)
    expect(baseStats.damage).toBe(79);
    expect(grandStats.damage).toBe(357);
    expect(celestialStats.damage).toBe(970);
    expect(baseStats.dishPriceMult).toBeCloseTo(7.0, 5);
    expect(grandStats.dishPriceMult).toBeCloseTo(11.0, 5);
    expect(celestialStats.dishPriceMult).toBeCloseTo(18.7, 5);
    expect(grandStats.dishPriceMult).toBeGreaterThan(baseStats.dishPriceMult);
    expect(celestialStats.dishPriceMult).toBeGreaterThan(grandStats.dishPriceMult);
    expect(grandStats.cauldronBatchSize).toBe(1);
    expect(celestialStats.cauldronBatchSize).toBe(1);
    expect(grandStats.cauldronBonusDishChance).toBeCloseTo(0.4, 5);
    expect(baseStats.cauldronBatchSize).toBe(1);

    // Clean M-scale gold sink (10-biome compatible): Ch1 ~7.71M G, Ch2 ~112M G (zero B-scale in B1-B6)
    expect(baseGoldTotal).toBeGreaterThan(5_000_000);
    expect(baseGoldTotal).toBeLessThan(15_000_000);
    expect(grandGoldTotal).toBeGreaterThan(baseGoldTotal * 10);
    expect(grandGoldTotal).toBeLessThan(500_000_000);

    // Combat pacing sanity: Biome 6 T3 (17,500 HP) & Biome 8 T3 (50,000 HP) take <= 30 swings under L4 morale (1.75x)
    const b6T3 = ENEMIES.find((e) => e.id === 'frost_salmon')!;
    expect(Math.ceil(b6T3.maxHp / (grandStats.damage * 1.75))).toBeLessThanOrEqual(30);
    const b8T3 = ENEMIES.find((e) => e.id === 'celestial_phoenix_chick')!;
    expect(Math.ceil(b8T3.maxHp / (celestialStats.damage * 1.75))).toBeLessThanOrEqual(30);

    // All 6 Fire & Ice monsters carry opt-in procedural anim config and peaceful wander AI
    const fireIceEnemies = ENEMIES.filter(
      (e) => e.biomeId === 'sizzling_volcano' || e.biomeId === 'frostbite_freezer',
    );
    expect(fireIceEnemies).toHaveLength(6);
    for (const enemy of fireIceEnemies) {
      expect(enemy.anim).toBeDefined();
      expect(enemy.contactDamage).toBe(0);
      expect(enemy.aiType).toBe('wander');
    }
  });

  it('strictly gates Ch2 & Ch3 tiers behind sizzling_volcano / frostbite_freezer and splits Master (34) vs Grand (38) vs Celestial (42)', () => {
    const progression = new ProgressionSystem();
    const richCurrencies: Record<CurrencyType, number> = {
      gold: 1_000_000_000_000_000,
      greenGems: 100_000,
      redGems: 10_000,
    };

    const innerRingIds = [
      'top_obsidian_cleaver',
      'right_portal_surge',
      'left_royal_tip_jar',
      'bottom_master_flame',
    ];
    const refinedOldIds = [
      'top_sharp_spatula',
      'top_chef_fury',
      'top_signature_mastery',
      'right_mob_density',
      'left_gourmet_pricing',
      'left_gem_hunter',
      'left_bountiful_harvest',
      'left_gourmet_multiplier',
      'left_culinary_empire',
      'bottom_high_heat',
      'bottom_express_counter',
      'bottom_master_spice',
    ];

    // Before Biome 5 unlock: inner-ring nodes are hidden and return late_locked
    for (const id of innerRingIds) {
      const node = SKILL_NODES_BY_ID.get(id)!;
      expect(isSkillNodeVisible(node, false, false)).toBe(false);
      expect(getEffectiveMaxLevel(node, false, false)).toBe(0);
      expect(isSkillNodeVisible(node, true, false)).toBe(true);
      expect(getEffectiveMaxLevel(node, true, false)).toBe(getGrandMaxLevel(node));
      expect(getEffectiveMaxLevel(node, true, true)).toBe(node.maxLevel);
    }

    // Buy all 34 base nodes up to base cap while lateUnlocked = false
    const levels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      const baseCap = getBaseMaxLevel(node);
      if (baseCap > 0) {
        levels[node.id] = baseCap;
      }
    }

    // Master Chef is achieved at 34 base nodes, Grand Gastronomist & Celestial are NOT yet achieved
    expect(areAllSkillsMaxed(levels)).toBe(true);
    expect(areAllGrandSkillsMaxed(levels)).toBe(false);
    expect(areAllCelestialSkillsMaxed(levels)).toBe(false);

    // countAffordableSkills(levels, rich, false, false) MUST be 0 (no ghost badge for hidden/late-locked tiers!)
    expect(countAffordableSkills(levels, richCurrencies, false, false)).toBe(0);
    // Once lateUnlocked = true (still Ch2), all 16 Ch2 targets (4 inner-ring + 12 expanded growth nodes) become affordable!
    expect(countAffordableSkills(levels, richCurrencies, true, false)).toBe(16);

    // Attempting to buy any inner-ring node or old refinement while lateUnlocked = false returns 'late_locked'
    for (const id of [...innerRingIds, ...refinedOldIds]) {
      const res = progression.purchaseSkillNode(id, levels, { ...richCurrencies }, false, false);
      expect(res.ok).toBe(false);
      expect(res.reason).toBe('late_locked');
    }

    // Unlocking lateUnlocked = true permits purchasing every Ch2 level up to Grand Gastronomist
    for (const node of SKILL_TREE_NODES) {
      const grandCap = getGrandMaxLevel(node);
      while ((levels[node.id] ?? 0) < grandCap) {
        const res = progression.purchaseSkillNode(node.id, levels, richCurrencies, true, false);
        expect(res.ok, `Failed to purchase Ch2 tier of ${node.id}: ${res.reason}`).toBe(true);
      }
    }
    expect(areAllGrandSkillsMaxed(levels)).toBe(true);
    expect(areAllCelestialSkillsMaxed(levels)).toBe(false);
    expect(countAffordableSkills(levels, richCurrencies, true, false)).toBe(0);

    // Unlocking endgameUnlocked = true permits purchasing every remaining Ch3 level up to Celestial Culinary God
    for (const node of SKILL_TREE_NODES) {
      while ((levels[node.id] ?? 0) < node.maxLevel) {
        const res = progression.purchaseSkillNode(node.id, levels, richCurrencies, true, true);
        expect(res.ok, `Failed to purchase Ch3 tier of ${node.id}: ${res.reason}`).toBe(true);
      }
    }
    expect(areAllCelestialSkillsMaxed(levels)).toBe(true);
    expect(countAffordableSkills(levels, richCurrencies, true, true)).toBe(0);

    // Express Food Cart Lv6 boosts late-game customer queue to 10 and serve speed > 3.5x
    const fullStats = computeEffectiveStats(levels);
    expect(fullStats.maxCustomerQueue).toBe(10);
    expect(fullStats.serveSpeedMult).toBeGreaterThanOrEqual(3.5);
  });

  it('migrates v2 saves cleanly to v4 and backfills Biome 5 / Biome 6 unlocks for veteran clears + fires one-time kitchen toast', () => {
    // Case A: Veteran cleared Candy Caverns (Biome 4) on v2 -> migrates to v4 & unlocks sizzling_volcano
    const { storage, store } = createMemoryStorage();
    const v2VeteranCandy = {
      version: 2,
      updatedAtIso: '2026-11-01T00:00:00.000Z',
      currencies: { gold: 9_999_999, greenGems: 250, redGems: 40 },
      inventory: { sugar_dough: 12 },
      cookedDishes: {},
      seasoningBags: 5,
      seasonedDishCount: 0,
      unlockedBiomes: [
        'fungal_foyer',
        'seafood_sewers',
        'juicy_jungle',
        'candy_caverns',
      ],
      clearedBiomes: [
        'fungal_foyer',
        'seafood_sewers',
        'juicy_jungle',
        'candy_caverns',
      ],
      selectedBiomeId: 'candy_caverns',
      unlockedRecipes: ['mushroom_soup'],
      selectedRecipeId: 'mushroom_soup',
      skillLevels: { top_sharp_spatula: 5 },
      activeQuests: [],
      unlockedAchievements: ['candy_caverns_clear'],
      totalRunsCompleted: 28,
      introSeen: true,
      endingSeen: true,
      settings: { locale: 'zh', autoAttack: true },
    };
    store.set('test_v2_veteran', JSON.stringify(v2VeteranCandy));

    const saveMgr = new SaveManager('test_v2_veteran', storage);
    const loaded = saveMgr.load();
    expect(saveMgr.getLastLoadOutcome()).toBe('migrated');
    expect(loaded.version).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded.lateTierNoticeSeen).toBe(false);

    const engine = new GameEngine(new SaveManager('test_v2_veteran', storage));
    const snap = engine.getSnapshot();
    expect(snap.unlockedBiomes).toContain('sizzling_volcano');
    expect(snap.unlockedBiomes).not.toContain('frostbite_freezer');
    expect(snap.lateTierUnlocked).toBe(true);

    // Entering kitchen shows one-time late-tier unlock toast & marks lateTierNoticeSeen persisted
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().uiNotice?.text).toContain('冰火双章');
    engine.destroy();

    // Case B: Veteran cleared both Candy Caverns and Sizzling Volcano -> chained backfill unlocks Frostbite Freezer too!
    const { storage: storageB, store: storeB } = createMemoryStorage();
    storeB.set(
      'test_v2_chain',
      JSON.stringify({
        ...v2VeteranCandy,
        clearedBiomes: [
          'fungal_foyer',
          'seafood_sewers',
          'juicy_jungle',
          'candy_caverns',
          'sizzling_volcano',
        ],
      }),
    );
    const engineB = new GameEngine(new SaveManager('test_v2_chain', storageB));
    expect(engineB.getSnapshot().unlockedBiomes).toHaveLength(6);
    expect(engineB.getSnapshot().unlockedBiomes).toContain('sizzling_volcano');
    expect(engineB.getSnapshot().unlockedBiomes).toContain('frostbite_freezer');
    engineB.destroy();
  });
});
