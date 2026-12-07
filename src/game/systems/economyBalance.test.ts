import { describe, expect, it } from 'vitest';
import {
  BASE_ENEMY_INGREDIENT_DROP_CHANCE,
  BASE_ENEMY_SPICE_DROP_CHANCE,
  BASE_LAYER_FLOOR_SPICE_CHANCE,
  MAX_NORMAL_ENEMY_DROP_CHANCE,
  SAVE_SCHEMA_VERSION,
} from '@/config/constants';
import {
  BIOME_BOSS_BY_BIOME,
  BIOMES,
  type BiomeId,
  type CurrencyType,
  computeUnlockedWeaponIds,
  computeWeaponMasteryBonuses,
  ENEMIES,
  getCriticGreenGemSubsidy,
  getCriticPermanentPriceBonus,
  INGREDIENTS_BY_ID,
  NEUTRAL_BLESSING_MODIFIERS,
  RECIPES,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  type SkillNodeDef,
  TROPHIES,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPONS,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { type ActiveQuestState, SaveManager } from '@/game/core/SaveManager';
import { createMemoryStorageWithStore } from '@/test/testHelpers';
import { CombatSystem } from './CombatSystem';
import { computeEffectivePlayerCombatStats, estimateCampaignDps } from './combatFormulas';
import {
  areAllCelestialSkillsMaxed,
  areAllGrandSkillsMaxed,
  areAllSkillsMaxed,
  arePrerequisitesMet,
  canAffordCost,
  computeEffectiveStats,
  computeSkillNodeCost,
  countAffordableSkills,
  getBaseMaxLevel,
  getEffectiveMaxLevel,
  getGrandMaxLevel,
  isSkillNodeVisible,
  ProgressionSystem,
} from './ProgressionSystem';

const createMemoryStorage = createMemoryStorageWithStore;

describe('Phase 4 Global 1–6 Economy Balance, Late-Tier Gating & v3 Migration', () => {
  it('guarantees brisk Run 1 buyability (>= 2 Lv1 skills affordable from starter Mushroom Soup income)', () => {
    const mushroomSoup = RECIPES.find((r) => r.id === 'mushroom_soup')!;
    // Typical 30s starter Run 1 harvests ~16-24 mushrooms -> 8-12 bowls of Mushroom Soup (40-60 G)
    const conservativeRun1Gold = mushroomSoup.sellPriceGold * 8;
    const solidRun1Gold = mushroomSoup.sellPriceGold * 12;
    expect(conservativeRun1Gold).toBeGreaterThanOrEqual(40);

    const spatulaLv1 =
      computeSkillNodeCost(SKILL_NODES_BY_ID.get('top_sharp_spatula')!, 0).gold ?? 0;
    const heatLv1 = computeSkillNodeCost(SKILL_NODES_BY_ID.get('bottom_high_heat')!, 0).gold ?? 0;
    const pricingLv1 =
      computeSkillNodeCost(SKILL_NODES_BY_ID.get('left_gourmet_pricing')!, 0).gold ?? 0;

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
      expect(sortedRecipes[i]!.sellPriceGold).toBeGreaterThan(sortedRecipes[i - 1]!.sellPriceGold);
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
    // Basic-attack-only cleavers (Obsidian + Starlight) raise basic damage above signatureBaseDamage in Ch2/Ch3
    expect(baseStats.damage).toBe(84);
    expect(baseStats.signatureBaseDamage).toBe(84);
    expect(grandStats.damage).toBe(439);
    expect(grandStats.signatureBaseDamage).toBe(267);
    expect(celestialStats.damage).toBe(1238);
    expect(celestialStats.signatureBaseDamage).toBe(525);
    expect(baseStats.dishPriceMult).toBeCloseTo(4.85, 5);
    expect(grandStats.dishPriceMult).toBeCloseTo(8.2, 5);
    expect(celestialStats.dishPriceMult).toBeCloseTo(13.05, 5);
    expect(grandStats.dishPriceMult).toBeGreaterThan(baseStats.dishPriceMult);
    expect(celestialStats.dishPriceMult).toBeGreaterThan(grandStats.dishPriceMult);
    expect(grandStats.cauldronBatchSize).toBe(1);
    expect(celestialStats.cauldronBatchSize).toBe(1);
    expect(grandStats.cauldronBonusDishChance).toBeCloseTo(0.4, 5);
    expect(baseStats.cauldronBatchSize).toBe(1);

    // Clean M-scale gold sink (10-biome compatible): Ch1 ~4-15M G, Ch2 ~80-500M G
    expect(baseGoldTotal).toBeGreaterThan(3_500_000);
    expect(baseGoldTotal).toBeLessThan(15_000_000);
    expect(grandGoldTotal).toBeGreaterThan(baseGoldTotal * 10);
    expect(grandGoldTotal).toBeLessThan(500_000_000);

    // Combat pacing sanity: Biome 6 T3 & Biome 8 T3 take <= 30 swings under L4 morale (1.75x)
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
    // Once lateUnlocked = true (still Ch2), all 18 Ch2 targets (6 Ch2 nodes + 12 expanded growth nodes) become affordable!
    expect(countAffordableSkills(levels, richCurrencies, true, false)).toBe(18);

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
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle', 'candy_caverns'],
      clearedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle', 'candy_caverns'],
      selectedBiomeId: 'candy_caverns',
      unlockedRecipes: ['mushroom_soup'],
      selectedRecipeId: 'mushroom_soup',
      skillLevels: { top_sharp_spatula: 5 },
      activeQuests: [],
      unlockedAchievements: ['its_pizza_time'],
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
    expect(loaded.unlockedAchievements).toContain('candy_caverns_clear');
    expect(loaded.unlockedAchievements).not.toContain('its_pizza_time');

    const engine = new GameEngine(new SaveManager('test_v2_veteran', storage));
    const snap = engine.getSnapshot();
    expect(snap.unlockedBiomes).toContain('sizzling_volcano');
    expect(snap.unlockedBiomes).not.toContain('frostbite_freezer');
    expect(snap.unlockedAchievements).not.toContain('grand_reunion_feast');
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

  it('maintains B1 ~8.5-run starter pacing and raised B2-B8 ~9.5-10.5-run pacing with real meta progression, 0 zero-buy runs, and high Green Gem utilization', () => {
    // 1) Verify early core Lv2+ and Ch2/Ch3 refinement Green Gem sinks exist
    for (const id of [
      'top_sharp_spatula',
      'right_extra_time',
      'left_gourmet_pricing',
      'bottom_high_heat',
      'top_hearty_apron',
    ]) {
      const node = SKILL_NODES_BY_ID.get(id)!;
      expect(computeSkillNodeCost(node, 0).greenGems ?? 0).toBe(0);
      expect(computeSkillNodeCost(node, 1).greenGems ?? 0).toBeGreaterThan(0);
    }
    const ch2Refined = SKILL_NODES_BY_ID.get('top_sharp_spatula')!;
    expect(
      computeSkillNodeCost(ch2Refined, ch2Refined.lateTier!.fromLevel + 1).greenGems ?? 0,
    ).toBeGreaterThan(0);
    expect(
      computeSkillNodeCost(ch2Refined, ch2Refined.endgameTier!.fromLevel + 1).greenGems ?? 0,
    ).toBeGreaterThan(0);

    // 2) Run deterministic 20-seed 1->8 Biome campaign simulation including natural Weapon Mastery, Trophy sets & Critic reviews
    const mulberry32 = (seed: number): (() => number) => {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    const estimateDps = estimateCampaignDps;
    // Realistic gradual meta progression across B1..B8 (completed 4/4 trophy sets & critic reviews)
    const trophySetCountsByBiome = [0, 0, 1, 1, 2, 3, 4, 5] as const;
    const criticReviewsByBiome = [0, 1, 3, 6, 10, 14, 18, 20] as const;

    const scoreSkill = (
      node: SkillNodeDef,
      cost: Partial<Record<CurrencyType, number>>,
      currencies: Record<CurrencyType, number>,
    ): number => {
      const stat = node.effect.stat;
      let weight = 14;
      if (
        stat === 'attack_damage' ||
        stat === 'attack_damage_mult' ||
        stat === 'basic_attack_damage_mult'
      )
        weight = 34;
      else if (stat === 'attack_speed' || stat === 'attack_arc_deg' || stat === 'attack_range')
        weight = 28;
      else if (stat === 'run_duration_sec' || stat === 'golden_hour_bonus') weight = 30;
      else if (stat === 'unlock_signature_skill') weight = 40;
      else if (stat === 'signature_skill_power' || stat.startsWith('sig_')) weight = 26;
      else if (stat === 'dish_price_mult' || stat === 'dish_price_exponential') weight = 31;
      else if (stat === 'ingredient_drop_bonus') weight = 29;
      else if (stat === 'unlock_seasoning_station' || stat === 'master_spice_craft') weight = 27;
      else if (stat === 'spawn_density_mult' || stat === 'portal_quota_reduction') weight = 24;
      else if (stat === 'chest_spawn_bonus' || stat === 'green_gem_mult') weight = 22;
      else if (stat === 'goblin_assistant_cook' || stat === 'goblin_assistant_serve') weight = 20;
      if ((cost.greenGems ?? 0) > 0 && currencies.greenGems >= (cost.greenGems ?? 0) * 1.4)
        weight *= 1.18;
      return (
        weight *
        (0.7 +
          0.3 *
            Math.min(
              3,
              Math.log10(Math.max(1.2, currencies.gold / Math.max(1, cost.gold ?? 1))) + 1,
            ))
      );
    };

    const seeds = Array.from({ length: 20 }, (_, i) => 101 * (i + 1));
    const perBiome = BIOMES.map(() => ({
      runs: 0,
      zeroBuy: 0,
      boughtTotal: 0,
      maxBought: 0,
      greenEarned: 0,
      greenSpent: 0,
      redEarned: 0,
      redSpent: 0,
      ingredientsEarned: 0,
    }));

    for (const seed of seeds) {
      const rng = mulberry32(seed);
      const questSys = new ProgressionSystem();
      const activeQuests: ActiveQuestState[] = [];
      questSys.refreshQuestsForNewRun(activeQuests, 1, rng);
      const currencies: Record<CurrencyType, number> = { gold: 0, greenGems: 0, redGems: 0 };
      const skillLevels: Record<string, number> = {};
      const inventory: Record<string, number> = {};
      const unlockedRecipes = new Set<string>(['mushroom_soup']);
      const unlockedBiomes = new Set<BiomeId>(['fungal_foyer']);
      const clearedBiomes = new Set<BiomeId>();
      const weaponKillCounts: Record<string, number> = {};
      let spiceBags = 0;
      let totalDays = 0;

      for (let bi = 0; bi < BIOMES.length; bi += 1) {
        const biome = BIOMES[bi]!;
        expect(unlockedBiomes.has(biome.id)).toBe(true);
        const biomeRecipes = RECIPES.filter((r) => r.biomeId === biome.id).sort(
          (a, b) => a.tier - b.tier,
        );
        const collectedTrophyIds: string[] = [];
        const targetSets = trophySetCountsByBiome[bi] ?? 0;
        for (let t = 0; t < targetSets; t += 1) {
          const bId = BIOMES[t]!.id;
          for (const tr of TROPHIES) {
            if (tr.biomeId === bId) collectedTrophyIds.push(tr.id);
          }
        }
        const criticPriceBonus = getCriticPermanentPriceBonus(criticReviewsByBiome[bi] ?? 0);

        let cleared = false;
        let runsInBiome = 0;

        while (!cleared && runsInBiome < 20) {
          runsInBiome += 1;
          totalDays += 1;
          const unlockedWeapons = computeUnlockedWeaponIds([...clearedBiomes]);
          const equippedWeaponId = unlockedWeapons.reduce(
            (best, wid) =>
              (weaponKillCounts[wid] ?? 0) < (weaponKillCounts[best] ?? 0) ? wid : best,
            unlockedWeapons[0]!,
          );
          const masteryBonuses = computeWeaponMasteryBonuses(weaponKillCounts);
          const stats = computeEffectiveStats(skillLevels, collectedTrophyIds);
          let rem = stats.runDurationSec;
          let runKills = 0;
          let runIngredients = 0;
          let runChests = 0;
          let runGreenGems = 0;
          let runLayersCleared = 0;

          for (const layer of biome.layers) {
            if (rem <= 0.5) break;
            const quota = Math.max(5, Math.ceil(layer.clearKillTarget * stats.portalQuotaMult));
            const totalW = layer.spawnPool.reduce((s, e) => s + e.weight, 0);
            const avgHp =
              layer.spawnPool.reduce(
                (s, e) => s + (ENEMIES.find((x) => x.id === e.enemyId)!.maxHp * e.weight) / totalW,
                0,
              ) *
              (1 + 0.12 * 1.1);
            const dps = estimateDps(
              stats,
              layer.layerIndex,
              WEAPONS[0]!,
              masteryBonuses.damageBonusPct,
            );
            const spawnInterval = layer.baseSpawnIntervalSec / stats.spawnDensityMult;
            const combatTime = (quota * avgHp) / Math.max(1, dps);
            // INITIAL_WAVE_COUNT = 8 enemies spawn immediately on layer entry
            const spawnSupplyTime = Math.max(0, (quota - 8) * spawnInterval * 0.78);
            const layerTimeNeeded = Math.max(combatTime, spawnSupplyTime) + 1.8;

            const actualLayerTime = Math.min(rem, layerTimeNeeded);
            const fracCleared = Math.min(1, actualLayerTime / Math.max(0.5, layerTimeNeeded));
            const killsThisLayer = Math.max(1, Math.round(quota * fracCleared));
            rem -= actualLayerTime;
            runKills += killsThisLayer;
            if (fracCleared >= 1) runLayersCleared += 1;

            // Probabilistic single-orb ingredient drops for regular monsters
            for (const p of layer.spawnPool) {
              const eDef = ENEMIES.find((x) => x.id === p.enemyId)!;
              const eKills = killsThisLayer * (p.weight / totalW);
              const effDropChance = Math.min(
                MAX_NORMAL_ENEMY_DROP_CHANCE,
                (eDef.guaranteedDrop.dropChance ?? BASE_ENEMY_INGREDIENT_DROP_CHANCE) +
                  stats.ingredientDropBonus,
              );
              const expectedDrops = eKills * effDropChance;
              let qty = Math.floor(expectedDrops);
              if (rng() < expectedDrops - qty) qty += 1;
              inventory[eDef.guaranteedDrop.ingredientId] =
                (inventory[eDef.guaranteedDrop.ingredientId] ?? 0) + qty;
              runIngredients += qty;
            }

            const chests = layer.chestCount + stats.chestSpawnBonus;
            const openedChests = Math.round(
              chests * (fracCleared >= 1 ? 0.88 : fracCleared * 0.65),
            );
            runChests += openedChests;
            for (let c = 0; c < openedChests; c += 1) {
              const raw =
                layer.greenGemRange[0] + rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
              const gems = Math.max(1, Math.round(raw * stats.greenGemMult));
              currencies.greenGems += gems;
              runGreenGems += gems;
              perBiome[bi]!.greenEarned += gems;
            }

            // Live spice bag sources: occasional floor bag + low per-kill drop
            if (fracCleared >= 0.4 && rng() < BASE_LAYER_FLOOR_SPICE_CHANCE) {
              spiceBags += 1;
            }
            const expectedKillSpice = killsThisLayer * BASE_ENEMY_SPICE_DROP_CHANCE;
            spiceBags += Math.floor(expectedKillSpice);
            if (rng() < expectedKillSpice - Math.floor(expectedKillSpice)) {
              spiceBags += 1;
            }

            // Real-play Golden Elite + occasional side-room exploration (Treasure / Lair / Curio)
            const elitesKilled =
              fracCleared >= 0.75 ? 1 : fracCleared >= 0.4 ? (rng() < 0.5 ? 1 : 0) : 0;
            const eliteGemBonus = biome.order >= 6 ? 2 : 1;
            if (elitesKilled > 0) {
              const eliteGems = elitesKilled * eliteGemBonus;
              currencies.greenGems += eliteGems;
              runGreenGems += eliteGems;
              perBiome[bi]!.greenEarned += eliteGems;
              const highEnemy = ENEMIES.find(
                (x) => x.id === layer.spawnPool[layer.spawnPool.length - 1]!.enemyId,
              )!;
              const eliteIng = 3 * elitesKilled;
              inventory[highEnemy.guaranteedDrop.ingredientId] =
                (inventory[highEnemy.guaranteedDrop.ingredientId] ?? 0) + eliteIng;
              runIngredients += eliteIng;
              spiceBags += elitesKilled;
            }
            if (fracCleared >= 0.9 && rng() < 0.25) {
              const roomRoll = rng();
              if (roomRoll < 0.33) {
                // Treasure room: 2 chests + 1 elite + 2 gem clear bounty
                const raw1 =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const raw2 =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const sideGems =
                  2 +
                  eliteGemBonus +
                  Math.max(1, Math.round(raw1 * stats.greenGemMult)) +
                  Math.max(1, Math.round(raw2 * stats.greenGemMult));
                currencies.greenGems += sideGems;
                runGreenGems += sideGems;
                perBiome[bi]!.greenEarned += sideGems;
                runChests += 2;
              } else if (roomRoll < 0.66) {
                // Lair room: 1 chest + 2 elites + 4 high-tier ingredient bounty
                const raw =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const sideGems =
                  Math.max(1, Math.round(raw * stats.greenGemMult)) + 2 * eliteGemBonus;
                currencies.greenGems += sideGems;
                runGreenGems += sideGems;
                perBiome[bi]!.greenEarned += sideGems;
                runChests += 1;
                const highEnemy = ENEMIES.find(
                  (x) => x.id === layer.spawnPool[layer.spawnPool.length - 1]!.enemyId,
                )!;
                inventory[highEnemy.guaranteedDrop.ingredientId] =
                  (inventory[highEnemy.guaranteedDrop.ingredientId] ?? 0) + 4;
                runIngredients += 4;
              } else {
                // Curio room: 1 elite + 1 spice bag clear bounty
                currencies.greenGems += eliteGemBonus;
                runGreenGems += eliteGemBonus;
                perBiome[bi]!.greenEarned += eliteGemBonus;
                spiceBags += 1;
              }
            }

            const nextLock = biomeRecipes.find(
              (r) =>
                !unlockedRecipes.has(r.id) &&
                r.unlockRule.type === 'scroll' &&
                r.unlockRule.minLayer <= layer.layerIndex,
            );
            const ownsAny = biomeRecipes.some((r) => unlockedRecipes.has(r.id));
            if (nextLock && (!ownsAny || (fracCleared > 0.5 && rng() < layer.scrollDropChance))) {
              unlockedRecipes.add(nextLock.id);
            }

            if (layer.layerIndex === 4 && fracCleared >= 1 && rem > 0.5) {
              const boss = BIOME_BOSS_BY_BIOME.get(biome.id)!;
              const bossTtk = boss.maxHp / Math.max(1, dps * 0.52) + 1.2;
              if (rem >= bossTtk) {
                rem -= bossTtk;
                cleared = true;
                clearedBiomes.add(biome.id);
                weaponKillCounts[equippedWeaponId] =
                  (weaponKillCounts[equippedWeaponId] ?? 0) + WEAPON_MASTERY_BOSS_KILL_WEIGHT;
                const nextB = BIOMES.find((b) => b.unlockByClearingBiome === biome.id);
                if (nextB) unlockedBiomes.add(nextB.id);
                // Live DungeonSessionController awards flat boss.bonusGreenGems + Layer 4 Big Chest
                const bossGems = boss.bonusGreenGems;
                const bigChestGems = Math.max(
                  3,
                  Math.round(layer.greenGemRange[1] * 1.4 * stats.greenGemMult),
                );
                currencies.greenGems += bossGems + bigChestGems;
                runGreenGems += bossGems + bigChestGems;
                perBiome[bi]!.greenEarned += bossGems + bigChestGems;
                spiceBags += boss.bonusSpiceBags;
                const missed = biomeRecipes.find((r) => !unlockedRecipes.has(r.id));
                if (missed) unlockedRecipes.add(missed.id);
              }
            }
          }

          // Gourmet Critic green gem subsidy (~every 6 kitchen days once >= 3 recipes unlocked)
          if (totalDays >= 4 && totalDays % 6 === 0 && unlockedRecipes.size >= 3) {
            const criticGems = getCriticGreenGemSubsidy(biome.order);
            currencies.greenGems += criticGems;
            perBiome[bi]!.greenEarned += criticGems;
          }

          weaponKillCounts[equippedWeaponId] = (weaponKillCounts[equippedWeaponId] ?? 0) + runKills;
          perBiome[bi]!.ingredientsEarned += runIngredients;
          questSys.recordMetric(activeQuests, 'kill_enemies', runKills);
          questSys.recordMetric(activeQuests, 'collect_ingredients', runIngredients);
          questSys.recordMetric(activeQuests, 'open_chests', runChests);
          questSys.recordMetric(activeQuests, 'collect_gems', runGreenGems);
          questSys.recordMetric(activeQuests, 'clear_layers', runLayersCleared);

          let dishesCookedThisRun = 0;
          const cookList = RECIPES.filter((r) => unlockedRecipes.has(r.id)).sort(
            (a, b) => b.tier - a.tier,
          );
          for (const recipe of cookList) {
            let maxB = Infinity;
            for (const req of recipe.ingredients) {
              maxB = Math.min(maxB, Math.floor((inventory[req.ingredientId] ?? 0) / req.quantity));
            }
            if (maxB > 0 && Number.isFinite(maxB)) {
              for (const req of recipe.ingredients) {
                inventory[req.ingredientId] =
                  (inventory[req.ingredientId] ?? 0) - req.quantity * maxB;
              }
              const bonus = Math.round(maxB * stats.cauldronBonusDishChance);
              dishesCookedThisRun += maxB + bonus;
              let gold = 0;
              for (let d = 0; d < maxB + bonus; d += 1) {
                let mult = stats.dishPriceMult * 1.12 * (1 + criticPriceBonus);
                if (stats.seasoningUnlocked && spiceBags > 0) {
                  spiceBags -= 1;
                  mult *= 2 + stats.masterSpiceLevel * 0.25;
                }
                gold += Math.round(recipe.sellPriceGold * mult);
              }
              currencies.gold += gold;
            }
          }

          questSys.recordMetric(activeQuests, 'cook_dishes', dishesCookedThisRun);
          questSys.recordMetric(activeQuests, 'sell_dishes', dishesCookedThisRun);
          // Claim completed quests from the real Quest Board and refresh for next run
          for (const q of [...activeQuests]) {
            if (q.progress >= q.target) {
              const claimed = questSys.claimQuest(activeQuests, q.questId);
              if (claimed) {
                currencies.redGems += claimed.rewardRedGems;
                perBiome[bi]!.redEarned += claimed.rewardRedGems;
              }
            }
          }
          questSys.refreshQuestsForNewRun(activeQuests, unlockedBiomes.size, rng);

          const lateUnlocked = unlockedBiomes.has('sizzling_volcano');
          const endgameUnlocked = unlockedBiomes.has('amber_honey_cellar');
          let bought = 0;
          while (bought < 12) {
            let best: {
              node: SkillNodeDef;
              cost: Partial<Record<CurrencyType, number>>;
              score: number;
            } | null = null;
            for (const node of SKILL_TREE_NODES) {
              const lv = skillLevels[node.id] ?? 0;
              if (lv >= getEffectiveMaxLevel(node, lateUnlocked, endgameUnlocked)) continue;
              if (!arePrerequisitesMet(node, skillLevels)) continue;
              const cost = computeSkillNodeCost(node, lv);
              if (!canAffordCost(cost, currencies)) continue;
              const sc = scoreSkill(node, cost, currencies);
              if (!best || sc > best.score) best = { node, cost, score: sc };
            }
            if (!best) break;
            currencies.gold -= best.cost.gold ?? 0;
            currencies.greenGems -= best.cost.greenGems ?? 0;
            currencies.redGems -= best.cost.redGems ?? 0;
            perBiome[bi]!.greenSpent += best.cost.greenGems ?? 0;
            perBiome[bi]!.redSpent += best.cost.redGems ?? 0;
            skillLevels[best.node.id] = (skillLevels[best.node.id] ?? 0) + 1;
            bought += 1;
          }
          if (bought === 0) perBiome[bi]!.zeroBuy += 1;
          perBiome[bi]!.boughtTotal += bought;
          if (bought > perBiome[bi]!.maxBought) perBiome[bi]!.maxBought = bought;
        }
        expect(cleared, `Seed ${seed} should clear ${biome.id} within 20 runs`).toBe(true);
        perBiome[bi]!.runs += runsInBiome;
      }
    }

    let cumGreenEarned = 0;
    let cumGreenSpent = 0;
    let cumRedEarned = 0;
    let cumRedSpent = 0;
    const biomeSummaries = BIOMES.map((biome, bi) => {
      const avgRuns = perBiome[bi]!.runs / seeds.length;
      const avgUpg = perBiome[bi]!.boughtTotal / Math.max(1, perBiome[bi]!.runs);
      const avgIng = perBiome[bi]!.ingredientsEarned / Math.max(1, perBiome[bi]!.runs);
      const zeroRuns = perBiome[bi]!.zeroBuy;
      cumGreenEarned += perBiome[bi]!.greenEarned;
      cumGreenSpent += perBiome[bi]!.greenSpent;
      cumRedEarned += perBiome[bi]!.redEarned;
      cumRedSpent += perBiome[bi]!.redSpent;
      const spendRate = cumGreenSpent / Math.max(1, cumGreenEarned);
      const redSpendRate = cumRedSpent / Math.max(1, cumRedEarned);
      return {
        bi,
        id: biome.id,
        avgRuns,
        avgUpg,
        avgIng,
        maxBought: perBiome[bi]!.maxBought,
        zeroRuns,
        spendRate,
        redSpendRate,
        redEarnedAvg: cumRedEarned / seeds.length,
        redSpentAvg: cumRedSpent / seeds.length,
      };
    });
    if (process.env['BALANCE_DIAG']) {
      console.log(
        `[CAMPAIGN_1_TO_8 (${seeds.length} seeds)]\n` +
          biomeSummaries
            .map(
              (r) =>
                `B${r.bi + 1} ${r.id}: avgRuns=${r.avgRuns.toFixed(2)}, avgUpg/run=${r.avgUpg.toFixed(2)} (max=${r.maxBought}), zeroBuy=${r.zeroRuns}, avgIng/run=${r.avgIng.toFixed(0)}, greenSpend=${(r.spendRate * 100).toFixed(1)}%, redSpend=${(r.redSpendRate * 100).toFixed(1)}% (${r.redSpentAvg.toFixed(0)}/${r.redEarnedAvg.toFixed(0)})`,
            )
            .join('\n'),
      );
    }
    for (const r of biomeSummaries) {
      if (r.bi === 0) {
        // Biome 1 keeps its easier starter pacing (~7 runs)
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeGreaterThanOrEqual(6.0);
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeLessThanOrEqual(8.8);
      } else if (r.bi === BIOMES.length - 1) {
        // Final biome (Biome 8) takes slightly more runs without Master Spice extra spice drop scaling
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeGreaterThanOrEqual(6.5);
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeLessThanOrEqual(14.5);
      } else {
        // Biomes 2-7 target ~7.5-9 runs with snappier enemy HP & balanced 0.42 base drop rate
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeGreaterThanOrEqual(6.5);
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeLessThanOrEqual(11.0);
      }
      expect(r.zeroRuns, `${r.id} zero-buy runs`).toBe(0);
      expect(
        r.spendRate,
        `${r.id} cumulative Green Gem spend rate=${(r.spendRate * 100).toFixed(1)}%`,
      ).toBeGreaterThanOrEqual(0.75);
    }
    const b2ToB8Avg =
      biomeSummaries.slice(1).reduce((sum, r) => sum + r.avgRuns, 0) / (biomeSummaries.length - 1);
    expect(b2ToB8Avg, `B2-B8 mean avgRuns=${b2ToB8Avg.toFixed(2)}`).toBeGreaterThanOrEqual(7.0);
    expect(b2ToB8Avg, `B2-B8 mean avgRuns=${b2ToB8Avg.toFixed(2)}`).toBeLessThanOrEqual(9.5);
  });

  it('keeps shared combatFormulas in 100% lockstep with live CombatSystem across all 6 weapons, blessings, and compact cone', () => {
    const maxedLevels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      maxedLevels[node.id] = node.maxLevel;
    }
    const stats = computeEffectiveStats(maxedLevels);
    const blessings = {
      ...NEUTRAL_BLESSING_MODIFIERS,
      damageMult: 1.25,
      attackSpeedMult: 1.15,
      arcBonusDeg: 30,
      rangeBonusPx: 14,
    };
    const combat = new CombatSystem();

    for (const weapon of WEAPONS) {
      combat.setEquippedWeapon(weapon.id);
      for (const compactCone of [false, true]) {
        const layerDamageMult = 1.45;
        combat.syncPlayerStats(stats, 1, compactCone, layerDamageMult, blessings);
        const formula = computeEffectivePlayerCombatStats({
          stats,
          weapon,
          blessings,
          layerDamageMult,
          compactCone,
          damageDebugMult: 1,
        });
        expect(combat.playerCombat.damage).toBe(formula.damage);
        expect(combat.getPlayerSignatureBaseDamage()).toBe(formula.signatureDamage);
        expect(combat.playerCombat.attackCooldownSec).toBeCloseTo(formula.attackCooldownSec, 6);
        expect(combat.playerCombat.attackArcDeg).toBe(formula.attackArcDeg);
        expect(combat.playerCombat.attackRange).toBe(formula.attackRange);
      }
    }
  });
});
