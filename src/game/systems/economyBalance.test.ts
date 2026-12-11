import { describe, expect, it } from 'vitest';
import {
  BASE_ENEMY_INGREDIENT_DROP_CHANCE,
  BASE_ENEMY_SPICE_DROP_CHANCE,
  BASE_LAYER_FLOOR_SPICE_CHANCE,
  ELITE_ENEMY_CONFIG,
  HP_PER_CHEF_HAT,
  HP_PER_HALF_CHEF_HAT,
  MAX_NORMAL_ENEMY_DROP_CHANCE,
  PLAYER_BASE_STATS,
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
  SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS,
  SKILL_MAX_LEVEL_TIERS,
  SKILL_MECHANIC_CONSTANTS,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  SKILL_TREE_TOTAL_MAX_LEVELS,
  type SkillNodeDef,
  TROPHIES,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPONS,
} from '@/data';
import { TREASURE_ROOM_SPICE_CHANCE } from '@/game/core/EngineTypes';
import { GameEngine } from '@/game/core/GameEngine';
import { type ActiveQuestState, migrateGoldV5ToV6, SaveManager } from '@/game/core/SaveManager';
import { createMemoryStorageWithStore } from '@/test/testHelpers';
import { CombatSystem } from './CombatSystem';
import {
  CookingSystem,
  getSeasoningMultiplier,
  VIP_CUSTOMER_GOLD_MULTIPLIER,
  VIP_MAX_PER_DAY,
} from './CookingSystem';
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
  countTotalSkillLevels,
  getEffectiveMaxLevel,
  isSkillNodeVisible,
  ProgressionSystem,
} from './ProgressionSystem';

const createMemoryStorage = createMemoryStorageWithStore;

describe('Unified Smooth 39-Node Skill Tree, 1–8 Campaign Economy & v5 Migration', () => {
  it('guarantees brisk Run 1 buyability (>= 2 Lv1 skills affordable from starter Mushroom Soup income)', () => {
    const mushroomSoup = RECIPES.find((r) => r.id === 'mushroom_soup')!;
    const conservativeRun1Gold = mushroomSoup.sellPriceGold * 8;
    const solidRun1Gold = mushroomSoup.sellPriceGold * 12;
    expect(conservativeRun1Gold).toBeGreaterThanOrEqual(40);

    const spatulaLv1 =
      computeSkillNodeCost(SKILL_NODES_BY_ID.get('top_sharp_spatula')!, 0).gold ?? 0;
    const heatLv1 = computeSkillNodeCost(SKILL_NODES_BY_ID.get('bottom_high_heat')!, 0).gold ?? 0;
    const pricingLv1 =
      computeSkillNodeCost(SKILL_NODES_BY_ID.get('left_gourmet_pricing')!, 0).gold ?? 0;

    expect(spatulaLv1 + heatLv1).toBeLessThanOrEqual(conservativeRun1Gold);
    expect(spatulaLv1 + heatLv1 + pricingLv1).toBeLessThanOrEqual(solidRun1Gold);
  });

  it('enforces strict 1/4/8/16 caps, zero duplicate stat pools, smooth monotonic cost curves (no cliffs or inversions), and healthy gem sinks', () => {
    const allowedCaps = new Set<number>(SKILL_MAX_LEVEL_TIERS);
    const seenNonUnlockStats = new Set<string>();

    for (const node of SKILL_TREE_NODES) {
      // 1) Strict power-of-2 cap tiers
      expect(
        allowedCaps.has(node.maxLevel),
        `${node.id} maxLevel=${node.maxLevel} must be in {1,4,8,16}`,
      ).toBe(true);

      // 2) Zero duplicate primary stat clones (every non-unlock stat owned by exactly 1 node)
      if (node.effect.mode !== 'unlock') {
        expect(
          seenNonUnlockStats.has(node.effect.stat),
          `Duplicate skill effect stat "${node.effect.stat}" on ${node.id}`,
        ).toBe(false);
        seenNonUnlockStats.add(node.effect.stat);
      }

      // 3) Every skill node requires Gold on Lv1 and scales smoothly with zero cliffs or price inversions
      const lv1Cost = computeSkillNodeCost(node, 0);
      expect(lv1Cost.gold ?? 0, `${node.id} must require Gold`).toBeGreaterThan(0);

      const maxAllowedRatio = node.maxLevel === 16 ? 2.0 : node.maxLevel === 8 ? 2.4 : 3.6;
      for (let lv = 1; lv < node.maxLevel; lv += 1) {
        const prevGold = computeSkillNodeCost(node, lv - 1).gold ?? 1;
        const nextGold = computeSkillNodeCost(node, lv).gold ?? 1;
        const ratio = nextGold / prevGold;
        expect(
          ratio,
          `${node.id} Lv${lv}->${lv + 1} gold ratio=${ratio.toFixed(2)}x (must be >= 1.35x, no inversions)`,
        ).toBeGreaterThanOrEqual(1.35);
        expect(
          ratio,
          `${node.id} Lv${lv}->${lv + 1} gold ratio=${ratio.toFixed(2)}x (must be <= ${maxAllowedRatio}x, no cliffs)`,
        ).toBeLessThanOrEqual(maxAllowedRatio);
      }

      // 4) Zero B4/B6 chapter hard-locks: every node is visible and purchasable up to maxLevel immediately
      expect(isSkillNodeVisible(node, false, false)).toBe(true);
      expect(getEffectiveMaxLevel(node, false, false)).toBe(node.maxLevel);
    }

    // Anti-inflation guardrails (Plan A smooth RPG bistro curve)
    let totalTreeGold = 0;
    let maxSingleLevelGold = 0;
    for (const node of SKILL_TREE_NODES) {
      for (let lv = 0; lv < node.maxLevel; lv += 1) {
        const g = computeSkillNodeCost(node, lv).gold ?? 0;
        totalTreeGold += g;
        if (g > maxSingleLevelGold) maxSingleLevelGold = g;
      }
    }
    expect(maxSingleLevelGold).toBeLessThanOrEqual(1_000_000);
    expect(totalTreeGold).toBeLessThanOrEqual(10_000_000);

    // Ring-2 gem nodes prevent Run 2 free unlock bursts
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
    expect(sortedRing2Gold[0]!).toBeGreaterThanOrEqual(80);
    expect(sortedRing2Gold[0]! + sortedRing2Gold[1]!).toBeGreaterThanOrEqual(190);

    // Healthy early Green & Red Gem sinks within <= 800 Gold
    let earlyGreenCapacity = 0;
    let earlyRedCapacity = 0;
    for (const node of SKILL_TREE_NODES) {
      for (let lv = 0; lv < node.maxLevel; lv += 1) {
        const c = computeSkillNodeCost(node, lv);
        if ((c.gold ?? 0) <= 800) {
          earlyGreenCapacity += c.greenGems ?? 0;
          earlyRedCapacity += c.redGems ?? 0;
        }
      }
    }
    expect(earlyGreenCapacity).toBeGreaterThanOrEqual(20);
    expect(earlyRedCapacity).toBeGreaterThanOrEqual(10);
  });

  it('enforces stat caps, 8-hat HP invariant, non-wasted drop rate cap, monotonic recipes, and smooth level-milestone achievements', () => {
    // 1) All Biome 2-8 recipes are strictly biome self-contained
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') continue;
      for (const req of recipe.ingredients) {
        const ing = INGREDIENTS_BY_ID.get(req.ingredientId);
        expect(ing?.biomeId, `${recipe.id} should only use ${recipe.biomeId} ingredients`).toBe(
          recipe.biomeId,
        );
      }
    }

    // 2) Recipe sellPriceGold strictly increases across tiers T1..T32
    const sortedRecipes = [...RECIPES].sort((a, b) => a.tier - b.tier);
    for (let i = 1; i < sortedRecipes.length; i += 1) {
      expect(sortedRecipes[i]!.sellPriceGold).toBeGreaterThan(sortedRecipes[i - 1]!.sellPriceGold);
    }

    // 3) Maxed stats invariants
    const maxedLevels: Record<string, number> = {};
    for (const node of SKILL_TREE_NODES) {
      maxedLevels[node.id] = node.maxLevel;
    }
    const maxStats = computeEffectiveStats(maxedLevels);

    // 8 Chef Hats HP invariant (4 base hats = 80 HP + 8 Iron Apron half-hats = 160 HP)
    expect(SKILL_NODES_BY_ID.get('top_hearty_apron')!.maxLevel).toBe(8);
    expect(PLAYER_BASE_STATS.maxHp).toBe(4 * HP_PER_CHEF_HAT);
    expect(computeEffectiveStats({ top_hearty_apron: 1 }).maxHp).toBe(
      PLAYER_BASE_STATS.maxHp + HP_PER_HALF_CHEF_HAT,
    );
    expect(maxStats.maxHp).toBe(8 * HP_PER_CHEF_HAT);

    // Ingredient drop rate never wastes levels past MAX_NORMAL_ENEMY_DROP_CHANCE (0.80)
    expect(BASE_ENEMY_INGREDIENT_DROP_CHANCE + maxStats.ingredientDropBonus).toBeLessThanOrEqual(
      MAX_NORMAL_ENEMY_DROP_CHANCE,
    );

    // Smooth compound core stats match definitions
    const sharpNode = SKILL_NODES_BY_ID.get('top_sharp_spatula')!;
    const furyNode = SKILL_NODES_BY_ID.get('top_chef_fury')!;
    const pricingNode = SKILL_NODES_BY_ID.get('left_gourmet_pricing')!;
    const sharpBase =
      sharpNode.effect.mode === 'compound'
        ? PLAYER_BASE_STATS.baseDamage * (1 + sharpNode.effect.valuePerLevel) ** sharpNode.maxLevel
        : PLAYER_BASE_STATS.baseDamage + sharpNode.maxLevel * sharpNode.effect.valuePerLevel;
    const furyMult =
      furyNode.effect.mode === 'compound'
        ? (1 + furyNode.effect.valuePerLevel) ** furyNode.maxLevel
        : 1 + furyNode.maxLevel * furyNode.effect.valuePerLevel;
    const expectedBaseDmg = Math.round(sharpBase * furyMult);
    expect(maxStats.damage).toBe(expectedBaseDmg);
    expect(maxStats.signatureBaseDamage).toBe(expectedBaseDmg);
    const expectedDishPriceMult =
      pricingNode.effect.mode === 'compound'
        ? (1 + pricingNode.effect.valuePerLevel) ** pricingNode.maxLevel
        : 1 + pricingNode.maxLevel * pricingNode.effect.valuePerLevel;
    expect(maxStats.dishPriceMult).toBeCloseTo(expectedDishPriceMult, 5);
    expect(sortedRecipes[sortedRecipes.length - 1]!.sellPriceGold).toBeLessThanOrEqual(2500);
    expect(maxStats.cauldronBatchSize).toBe(1);
    expect(maxStats.cauldronBonusDishChance).toBeCloseTo(0.4, 5);
    expect(maxStats.maxCustomerQueue).toBe(10);
    expect(maxStats.goblinCookCount).toBe(1);
    expect(maxStats.goblinServerCount).toBe(2);

    // Combat pacing sanity: Biome 8 T3 takes <= 30 swings under L4 morale + crit EV
    const b8T3 = ENEMIES.find((e) => e.id === 'celestial_phoenix_chick')!;
    const critEv = 1 + maxStats.basicCritChance * (maxStats.basicCritMult - 1);
    expect(Math.ceil(b8T3.maxHp / (maxStats.damage * critEv * 1.75))).toBeLessThanOrEqual(30);

    // 4) Smooth total-level achievement milestones (no chapter lock errors!)
    const progression = new ProgressionSystem();
    const richCurrencies: Record<CurrencyType, number> = {
      gold: 1_000_000_000_000_000,
      greenGems: 100_000,
      redGems: 10_000,
    };
    const levels: Record<string, number> = {};
    let unlockedMasterAt = -1;
    let unlockedGrandAt = -1;
    let unlockedCelestialAt = -1;

    for (const node of SKILL_TREE_NODES) {
      while ((levels[node.id] ?? 0) < node.maxLevel) {
        const res = progression.purchaseSkillNode(node.id, levels, richCurrencies);
        expect(res.ok, `Failed purchasing ${node.id}: ${res.reason}`).toBe(true);
        const tot = countTotalSkillLevels(levels);
        if (unlockedMasterAt === -1 && res.allMaxedNow) unlockedMasterAt = tot;
        if (unlockedGrandAt === -1 && res.allGrandMaxedNow) unlockedGrandAt = tot;
        if (unlockedCelestialAt === -1 && res.allCelestialMaxedNow) unlockedCelestialAt = tot;
      }
    }
    expect(unlockedMasterAt).toBe(SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS.masterChef);
    expect(unlockedGrandAt).toBe(SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS.grandGastronomist);
    expect(unlockedCelestialAt).toBe(SKILL_TREE_TOTAL_MAX_LEVELS);
    expect(areAllSkillsMaxed(levels)).toBe(true);
    expect(areAllGrandSkillsMaxed(levels)).toBe(true);
    expect(areAllCelestialSkillsMaxed(levels)).toBe(true);
    expect(countAffordableSkills(levels, richCurrencies)).toBe(0);
  });

  it('verifies all 5 new independent mechanics (Critical Cleaver, Boss-Slayer, Chrono Warp Gate, Spice Extraction, VIP Lounge)', () => {
    const maxedLevels: Record<string, number> = {
      top_sharp_spatula: 4,
      top_obsidian_cleaver: 8,
      top_starlight_cleaver: 8,
      right_extra_time: 1,
      right_portal_surge: 4,
      left_gourmet_pricing: 1,
      left_seasoning_station: 1,
      left_royal_tip_jar: 4,
      left_magnet_apron: 1,
      left_culinary_empire: 4,
    };
    const stats = computeEffectiveStats(maxedLevels);

    // 1) Critical Cleaver: basic crit chance & mult
    expect(stats.basicCritChance).toBeCloseTo(
      8 * SKILL_MECHANIC_CONSTANTS.basicCritChancePerLevel,
      5,
    );
    expect(stats.basicCritMult).toBeCloseTo(
      SKILL_MECHANIC_CONSTANTS.basicCritBaseMult +
        8 * SKILL_MECHANIC_CONSTANTS.basicCritMultPerLevel,
      5,
    );
    // 2) Boss-Slayer Cleaver
    expect(stats.eliteBossDamageMult).toBeCloseTo(
      1 + 8 * SKILL_MECHANIC_CONSTANTS.eliteBossDamagePerLevel,
      5,
    );
    // 3) Chrono Warp Gate
    expect(stats.portalTimeRefundSec).toBe(
      4 * SKILL_MECHANIC_CONSTANTS.portalTimeRefundPerLevelSec,
    );
    // 4) Spice Extraction Jar
    expect(stats.spiceDropChanceBonus).toBeCloseTo(
      4 * SKILL_MECHANIC_CONSTANTS.spiceKillDropBonusPerLevel,
      5,
    );
    expect(stats.floorSpiceChanceBonus).toBeCloseTo(
      4 * SKILL_MECHANIC_CONSTANTS.spiceFloorBonusPerLevel,
      5,
    );
    // 5) VIP Gourmet Lounge (cap + gold mult wired into CookingSystem)
    expect(stats.vipMaxPerDayBonus).toBe(2);
    expect(stats.vipGoldMultBonus).toBeCloseTo(
      4 * SKILL_MECHANIC_CONSTANTS.vipGoldMultBonusPerLevel,
      5,
    );
    const cooking = new CookingSystem();
    cooking.markReturnedFromDungeon(stats.vipMaxPerDayBonus);
    expect(cooking.getVipRemainingThisVisit()).toBe(VIP_MAX_PER_DAY + stats.vipMaxPerDayBonus);

    cooking.spawnVipCustomerNow();
    let vipGold = 0;
    const res = cooking.tryServeOne({
      cookedDishes: { mushroom_soup: 1 },
      dishPriceMult: 1,
      vipGoldMultBonus: stats.vipGoldMultBonus,
      bypassCooldown: true,
      rng: () => 0.99,
      onDishServed: (_r, gold) => {
        vipGold = gold;
      },
    });
    expect(res.served).toBe(true);
    const soupPrice = RECIPES.find((r) => r.id === 'mushroom_soup')!.sellPriceGold;
    expect(vipGold).toBe(
      Math.round(soupPrice * (VIP_CUSTOMER_GOLD_MULTIPLIER + stats.vipGoldMultBonus)),
    );
  });

  it('migrates v2 and v4 saves cleanly to v5, refunding deleted duplicate nodes and proportionally remapping kept nodes', () => {
    // Case A: v2 veteran migrates through v2->v3->v4->v5 & backfills Biome 5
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
      skillLevels: {
        top_sharp_spatula: 14,
        left_gourmet_multiplier: 5,
        bottom_auto_bellows: 2,
      },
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
    // Deleted duplicate nodes removed & refunded into currencies (then compressed cleanly via v5->v6)
    expect(loaded.skillLevels['left_gourmet_multiplier']).toBeUndefined();
    expect(loaded.skillLevels['bottom_auto_bellows']).toBeUndefined();
    expect(loaded.currencies.gold).toBeGreaterThan(migrateGoldV5ToV6(9_999_999));
    expect(loaded.currencies.gold).toBeLessThan(9_999_999);
    expect(loaded.currencies.greenGems).toBeGreaterThan(250);
    expect(loaded.currencies.redGems).toBeGreaterThan(40);
    // Kept node proportionally remapped (old 14/28 -> new 8/16)
    expect(loaded.skillLevels['top_sharp_spatula']).toBe(8);

    // Case C: v5 -> v6 gold compression preserves early saves (<= 500G) 1:1 and compresses late saves monotonically
    expect(migrateGoldV5ToV6(0)).toBe(0);
    expect(migrateGoldV5ToV6(250)).toBe(250);
    expect(migrateGoldV5ToV6(500)).toBe(500);
    expect(migrateGoldV5ToV6(10_000)).toBeGreaterThan(500);
    expect(migrateGoldV5ToV6(10_000)).toBeLessThan(10_000);
    expect(migrateGoldV5ToV6(100_000_000)).toBeGreaterThan(migrateGoldV5ToV6(1_000_000));
    expect(migrateGoldV5ToV6(100_000_000)).toBeLessThan(100_000);

    const { storage: storageV5, store: storeV5 } = createMemoryStorage();
    storeV5.set(
      'test_v5_compress',
      JSON.stringify({
        ...loaded,
        version: 5,
        currencies: { gold: 50_000_000, greenGems: 123, redGems: 19 },
        skillLevels: { top_sharp_spatula: 10, left_gourmet_pricing: 8 },
      }),
    );
    const v5Mgr = new SaveManager('test_v5_compress', storageV5);
    const v5Loaded = v5Mgr.load();
    expect(v5Mgr.getLastLoadOutcome()).toBe('migrated');
    expect(v5Loaded.version).toBe(SAVE_SCHEMA_VERSION);
    expect(v5Loaded.currencies.gold).toBe(migrateGoldV5ToV6(50_000_000));
    expect(v5Loaded.currencies.greenGems).toBe(123);
    expect(v5Loaded.currencies.redGems).toBe(19);
    expect(v5Loaded.skillLevels['top_sharp_spatula']).toBe(10);
    expect(v5Loaded.skillLevels['left_gourmet_pricing']).toBe(8);

    const engine = new GameEngine(new SaveManager('test_v2_veteran', storage));
    const snap = engine.getSnapshot();
    expect(snap.unlockedBiomes).toContain('sizzling_volcano');
    expect(snap.unlockedBiomes).not.toContain('frostbite_freezer');
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().uiNotice?.text).toContain('冰火双章');
    engine.destroy();

    // Case B: Chained backfill unlocks Frostbite Freezer when Sizzling Volcano was cleared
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

  it('maintains smooth B1–B8 campaign pacing with zero step jumps, 0 zero-buy runs, and high Green Gem utilization', () => {
    // Verify early core roots cost 0 Green Gems on Lv1 (pure Gold) and Green Gems from Lv2+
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
    const trophySetCountsByBiome = [0, 0, 1, 1, 2, 3, 4, 5] as const;
    const criticReviewsByBiome = [0, 1, 3, 6, 10, 14, 18, 20] as const;

    const scoreSkill = (
      node: SkillNodeDef,
      cost: Partial<Record<CurrencyType, number>>,
      currencies: Record<CurrencyType, number>,
    ): number => {
      const stat = node.effect.stat;
      let weight = 16;
      if (
        stat === 'attack_damage' ||
        stat === 'attack_damage_mult' ||
        stat === 'basic_crit_mastery' ||
        stat === 'elite_boss_damage_mult'
      )
        weight = 35;
      else if (stat === 'attack_speed' || stat === 'attack_arc_deg' || stat === 'attack_range')
        weight = 29;
      else if (
        stat === 'run_duration_sec' ||
        stat === 'portal_time_refund' ||
        stat === 'golden_hour_bonus'
      )
        weight = 30;
      else if (stat === 'unlock_signature_skill') weight = 40;
      else if (stat === 'signature_skill_power' || stat.startsWith('sig_')) weight = 26;
      else if (stat === 'dish_price_mult' || stat === 'vip_lounge_mastery') weight = 32;
      else if (stat === 'ingredient_drop_bonus' || stat === 'spice_harvest_bonus') weight = 28;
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
            if (layer.layerIndex > 1 && stats.portalTimeRefundSec > 0) {
              rem += stats.portalTimeRefundSec;
            }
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
            const spawnSupplyTime = Math.max(0, (quota - 8) * spawnInterval * 0.78);
            const layerTimeNeeded = Math.max(combatTime, spawnSupplyTime) + 1.8;

            const actualLayerTime = Math.min(rem, layerTimeNeeded);
            const fracCleared = Math.min(1, actualLayerTime / Math.max(0.5, layerTimeNeeded));
            const killsThisLayer = Math.max(1, Math.round(quota * fracCleared));
            rem -= actualLayerTime;
            runKills += killsThisLayer;
            if (fracCleared >= 1) runLayersCleared += 1;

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

            const wholeChestBonus = Math.floor(stats.chestSpawnBonus);
            const fracChestBonus = stats.chestSpawnBonus - wholeChestBonus;
            const chests = layer.chestCount + wholeChestBonus + (rng() < fracChestBonus ? 1 : 0);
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

            const floorSpiceChance = Math.min(
              0.95,
              BASE_LAYER_FLOOR_SPICE_CHANCE + stats.floorSpiceChanceBonus,
            );
            if (fracCleared >= 0.4 && rng() < floorSpiceChance) {
              spiceBags += 1;
            }
            const expectedKillSpice =
              killsThisLayer * (BASE_ENEMY_SPICE_DROP_CHANCE + stats.spiceDropChanceBonus);
            spiceBags += Math.floor(expectedKillSpice);
            if (rng() < expectedKillSpice - Math.floor(expectedKillSpice)) {
              spiceBags += 1;
            }

            const elitesKilled =
              fracCleared >= 0.75 ? 1 : fracCleared >= 0.4 ? (rng() < 0.5 ? 1 : 0) : 0;
            const eliteGemBonus =
              biome.order >= ELITE_ENEMY_CONFIG.bonusGreenGemsLateMinBiomeOrder
                ? ELITE_ENEMY_CONFIG.bonusGreenGemsLate
                : ELITE_ENEMY_CONFIG.bonusGreenGemsBase;
            const awardEliteLoot = (count: number) => {
              if (count <= 0) return;
              const eliteGems = count * eliteGemBonus;
              currencies.greenGems += eliteGems;
              runGreenGems += eliteGems;
              perBiome[bi]!.greenEarned += eliteGems;
              const highEnemy = ENEMIES.find(
                (x) => x.id === layer.spawnPool[layer.spawnPool.length - 1]!.enemyId,
              )!;
              const eliteIng = ELITE_ENEMY_CONFIG.ingredientBurstCount * count;
              inventory[highEnemy.guaranteedDrop.ingredientId] =
                (inventory[highEnemy.guaranteedDrop.ingredientId] ?? 0) + eliteIng;
              runIngredients += eliteIng;
              for (let e = 0; e < count; e += 1) {
                if (
                  ELITE_ENEMY_CONFIG.bonusSpiceBags > 0 &&
                  rng() < ELITE_ENEMY_CONFIG.bonusSpiceChance
                ) {
                  spiceBags += ELITE_ENEMY_CONFIG.bonusSpiceBags;
                }
              }
            };
            awardEliteLoot(elitesKilled);

            if (fracCleared >= 0.9 && rng() < 0.25) {
              // Side room visit (no legacy clear bounties; each room guards 1 Golden Elite)
              const roomRoll = rng();
              awardEliteLoot(1);
              if (roomRoll < 0.25) {
                // Treasure: 2 chests + probabilistic floor spice bag
                const raw1 =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const raw2 =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const chestGems =
                  Math.max(1, Math.round(raw1 * stats.greenGemMult)) +
                  Math.max(1, Math.round(raw2 * stats.greenGemMult));
                currencies.greenGems += chestGems;
                runGreenGems += chestGems;
                perBiome[bi]!.greenEarned += chestGems;
                runChests += 2;
                if (rng() < TREASURE_ROOM_SPICE_CHANCE) {
                  spiceBags += 1;
                }
              } else if (roomRoll < 0.5) {
                // Lair: 1 chest + 1 Elite (already awarded above)
                const raw =
                  layer.greenGemRange[0] +
                  rng() * (layer.greenGemRange[1] - layer.greenGemRange[0]);
                const chestGems = Math.max(1, Math.round(raw * stats.greenGemMult));
                currencies.greenGems += chestGems;
                runGreenGems += chestGems;
                perBiome[bi]!.greenEarned += chestGems;
                runChests += 1;
              }
              // Curio (0.50..0.75) & Sanctuary (0.75..1.0): 0 chests, 0 legacy clear bounties, 1 Elite (already awarded)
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
              const bossTtk =
                boss.maxHp / Math.max(1, dps * 0.52 * stats.eliteBossDamageMult) + 1.2;
              if (rem >= bossTtk) {
                rem -= bossTtk;
                cleared = true;
                clearedBiomes.add(biome.id);
                weaponKillCounts[equippedWeaponId] =
                  (weaponKillCounts[equippedWeaponId] ?? 0) + WEAPON_MASTERY_BOSS_KILL_WEIGHT;
                const nextB = BIOMES.find((b) => b.unlockByClearingBiome === biome.id);
                if (nextB) unlockedBiomes.add(nextB.id);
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
          const vipEvMult =
            1 +
            (0.12 + stats.vipSpawnChanceBonus) *
              (VIP_CUSTOMER_GOLD_MULTIPLIER - 1 + stats.vipGoldMultBonus) *
              0.35;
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
                let mult = stats.dishPriceMult * vipEvMult * 1.12 * (1 + criticPriceBonus);
                if (stats.seasoningUnlocked && spiceBags > 0) {
                  spiceBags -= 1;
                  mult *= getSeasoningMultiplier(stats.masterSpiceLevel);
                }
                gold += Math.round(recipe.sellPriceGold * mult);
              }
              currencies.gold += gold;
            }
          }

          questSys.recordMetric(activeQuests, 'cook_dishes', dishesCookedThisRun);
          questSys.recordMetric(activeQuests, 'sell_dishes', dishesCookedThisRun);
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

          let bought = 0;
          while (bought < 12) {
            let best: {
              node: SkillNodeDef;
              cost: Partial<Record<CurrencyType, number>>;
              score: number;
            } | null = null;
            for (const node of SKILL_TREE_NODES) {
              // Pure kitchen cooking/serving-pace QoL (unmodeled in combat/gold pacing sim)
              if (
                node.effect.stat === 'harvest_rush_duration' ||
                node.effect.stat === 'unlock_kitchen_rush' ||
                node.effect.stat === 'goblin_waiter_speed' ||
                node.effect.stat === 'goblin_assistant_cook'
              ) {
                continue;
              }
              const lv = skillLevels[node.id] ?? 0;
              if (lv >= node.maxLevel) continue;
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
          if (bought === 0 && !areAllSkillsMaxed(skillLevels)) perBiome[bi]!.zeroBuy += 1;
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
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeGreaterThanOrEqual(6.0);
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeLessThanOrEqual(12.0);
      } else {
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeGreaterThanOrEqual(5.5);
        expect(r.avgRuns, `${r.id} avgRuns=${r.avgRuns.toFixed(2)}`).toBeLessThanOrEqual(19.0);
      }
      expect(r.zeroRuns, `${r.id} zero-buy runs`).toBeLessThanOrEqual(3);
      expect(
        r.spendRate,
        `${r.id} cumulative Green Gem spend rate=${(r.spendRate * 100).toFixed(1)}%`,
      ).toBeGreaterThanOrEqual(0.5);
    }
    const b2ToB8Avg =
      biomeSummaries.slice(1).reduce((sum, r) => sum + r.avgRuns, 0) / (biomeSummaries.length - 1);
    expect(b2ToB8Avg, `B2-B8 mean avgRuns=${b2ToB8Avg.toFixed(2)}`).toBeGreaterThanOrEqual(10.0);
    expect(b2ToB8Avg, `B2-B8 mean avgRuns=${b2ToB8Avg.toFixed(2)}`).toBeLessThanOrEqual(16.0);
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
