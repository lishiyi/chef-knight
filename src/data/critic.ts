import { getRecipeMastery, RECIPES, type RecipeDef } from './recipes';
import { BIOMES } from './stages';
import type { BiomeId } from './types';

/**
 * Pure data & economy logic for the Kitchen Gourmet Critic periodic specialty order.
 * Zero React dependencies.
 *
 * Lifecycle (v13):
 * - Arrives once player has unlocked >= 3 recipes and businessDay >= 3.
 * - Stays patiently in the kitchen for 3 business days (arrivedDay .. arrivedDay + 2),
 *   so players can freely enter 1–3 dungeons to farm missing earlier-biome ingredients
 *   without the critic vanishing!
 * - Partial delivery progress persists across days in SaveData.
 * - After completion, expiry, or voluntary dismissal, enters a 2-business-day cooldown.
 * - Rewards 0 Red Gems to protect Skill Tree Red Gem scarcity & Quest Board identity.
 */

export const CRITIC_MIN_BUSINESS_DAY = 4;
export const CRITIC_MIN_UNLOCKED_RECIPES = 3;
export const CRITIC_STAY_DAYS = 4;
export const CRITIC_COOLDOWN_DAYS = 4;
export const CRITIC_DISH_REQUIRED_COUNT = 2;
export const CRITIC_GOLD_PRICE_MULTIPLIER = 2.5;
export const CRITIC_REWARD_SPICE_BAGS = 4;
export const CRITIC_REPUTATION_DISHES = 15;
export const CRITIC_REPUTATION_TIP_BONUS = 0.5;
export const CRITIC_PERMANENT_BONUS_PER_REVIEW = 0.01;
export const CRITIC_PERMANENT_BONUS_MAX = 0.2;
export const CRITIC_LEGEND_REQUIRED_REVIEWS = 20;

export interface GourmetCriticOrderItem {
  readonly recipeId: string;
  readonly sourceBiomeId: BiomeId;
  readonly requiredCount: number;
  readonly deliveredCount: number;
}

export interface GourmetCriticSaveState {
  /** Monotonic visit counter for stable UI keys. */
  readonly visitSeq: number;
  /** Active order items (2 distinct dishes, 2 bowls each); empty when absent. */
  readonly items: readonly GourmetCriticOrderItem[];
  /** Business day when the current visit began (0 if none). */
  readonly arrivedDay: number;
  /** Last inclusive business day the critic will wait (arrivedDay + 2). */
  readonly expiresAfterDay: number;
  /** Earliest business day on which the critic may arrive again. */
  readonly nextEligibleDay: number;
  /** Whether the critic is currently visiting with an active order. */
  readonly active: boolean;
}

export interface GourmetCriticReward {
  readonly gold: number;
  readonly spiceBags: number;
  readonly greenGems: number;
  readonly redGems: 0;
  readonly reputationDishes: number;
  readonly reputationTipBonus: number;
}

/** Tiered Green Gem subsidy scaling by highest unlocked biome order (B1-2: 3, B3-4: 8, B5-6: 18, B7-8: 32). */
export function getCriticGreenGemSubsidy(highestBiomeOrder: number): number {
  if (highestBiomeOrder >= 7) return 32;
  if (highestBiomeOrder >= 5) return 18;
  if (highestBiomeOrder >= 3) return 8;
  return 3;
}

/** Tiered Spice Bag reward scaling by highest unlocked biome order (B1-2: 4, B3-4: 5, B5-6: 6, B7-8: 8). */
export function getCriticSpiceBagReward(highestBiomeOrder: number): number {
  if (highestBiomeOrder >= 7) return 8;
  if (highestBiomeOrder >= 5) return 6;
  if (highestBiomeOrder >= 3) return 5;
  return CRITIC_REWARD_SPICE_BAGS;
}

/** Permanent all-dish sell price bonus earned from completed Gourmet Critic reviews (+1%/review, capped at +20%). */
export function getCriticPermanentPriceBonus(reviewsCompleted: number): number {
  const count =
    Number.isFinite(reviewsCompleted) && reviewsCompleted > 0 ? Math.floor(reviewsCompleted) : 0;
  return Math.min(CRITIC_PERMANENT_BONUS_MAX, count * CRITIC_PERMANENT_BONUS_PER_REVIEW);
}

/** Checks if the player's kitchen inventory has enough ingredients to cook at least 1 bowl of a recipe. */
export function hasIngredientsForRecipe(
  recipe: RecipeDef,
  inventory: Readonly<Record<string, number>>,
): boolean {
  for (const req of recipe.ingredients) {
    if ((inventory[req.ingredientId] ?? 0) < req.quantity) {
      return false;
    }
  }
  return true;
}

/** Computes the highest biome order among the player's unlocked biomes (defaults to 1). */
export function getHighestUnlockedBiomeOrder(unlockedBiomes: readonly BiomeId[]): number {
  let highest = 1;
  for (const biome of BIOMES) {
    if (unlockedBiomes.includes(biome.id) && biome.order > highest) {
      highest = biome.order;
    }
  }
  return highest;
}

/** Checks whether the Gourmet Critic is eligible to start a new visit on `businessDay`. */
export function canGourmetCriticArrive(options: {
  readonly businessDay: number;
  readonly unlockedRecipeCount: number;
  readonly nextEligibleDay: number;
}): boolean {
  return (
    options.unlockedRecipeCount >= CRITIC_MIN_UNLOCKED_RECIPES &&
    options.businessDay >= CRITIC_MIN_BUSINESS_DAY &&
    options.businessDay >= options.nextEligibleDay
  );
}

function pickRandom<T>(pool: readonly T[], rng: () => number): T | null {
  if (pool.length === 0) return null;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  return pool[idx] ?? pool[0] ?? null;
}

/**
 * Generates a balanced 2-dish Gourmet Critic order:
 * - Dish A: prefers an unlocked recipe the player can already cook (or from the highest unlocked biome)
 *           for immediate engagement.
 * - Dish B: prefers a distinct unlocked recipe from a different biome (encouraging purposeful return
 *           farming trips alongside trophies & 3-star mastery).
 */
export function rollGourmetCriticOrder(options: {
  readonly visitSeq: number;
  readonly businessDay: number;
  readonly unlockedRecipes: readonly string[];
  readonly unlockedBiomes: readonly BiomeId[];
  readonly inventory: Readonly<Record<string, number>>;
  readonly rng?: () => number;
}): GourmetCriticSaveState | null {
  const {
    visitSeq,
    businessDay,
    unlockedRecipes,
    unlockedBiomes,
    inventory,
    rng = Math.random,
  } = options;

  const unlockedSet = new Set(unlockedRecipes);
  const available = RECIPES.filter((r) => unlockedSet.has(r.id));
  if (available.length < 2) {
    return null;
  }

  const highestOrder = getHighestUnlockedBiomeOrder(unlockedBiomes);
  const highestBiomeIds = new Set<BiomeId>(
    BIOMES.filter((b) => b.order >= Math.max(1, highestOrder - 1)).map((b) => b.id),
  );

  // Dish A pool: prefer cookable-right-now recipes, then latest-biome recipes, then all unlocked
  const cookableNow = available.filter((r) => hasIngredientsForRecipe(r, inventory));
  const latestRecipes = available.filter((r) => highestBiomeIds.has(r.biomeId));
  const poolA =
    cookableNow.length > 0 ? cookableNow : latestRecipes.length > 0 ? latestRecipes : available;
  const dishA = pickRandom(poolA, rng);
  if (!dishA) return null;

  // Dish B pool: prefer a distinct recipe from another biome
  const otherBiomePool = available.filter((r) => r.id !== dishA.id && r.biomeId !== dishA.biomeId);
  const fallbackPoolB = available.filter((r) => r.id !== dishA.id);
  const dishB = pickRandom(otherBiomePool.length > 0 ? otherBiomePool : fallbackPoolB, rng);
  if (!dishB) return null;

  return {
    visitSeq,
    active: true,
    arrivedDay: businessDay,
    expiresAfterDay: businessDay + CRITIC_STAY_DAYS - 1,
    nextEligibleDay: businessDay + CRITIC_STAY_DAYS + CRITIC_COOLDOWN_DAYS - 1,
    items: [
      {
        recipeId: dishA.id,
        sourceBiomeId: dishA.biomeId,
        requiredCount: CRITIC_DISH_REQUIRED_COUNT,
        deliveredCount: 0,
      },
      {
        recipeId: dishB.id,
        sourceBiomeId: dishB.biomeId,
        requiredCount: CRITIC_DISH_REQUIRED_COUNT,
        deliveredCount: 0,
      },
    ],
  };
}

/**
 * Calculates the 3-star Gourmet Critic completion reward.
 * Strictly 0 Red Gems to protect Skill Tree Red Gem pacing!
 */
export function computeGourmetCriticReward(options: {
  readonly items: readonly GourmetCriticOrderItem[];
  readonly dishPriceMult: number;
  readonly recipeCookCounts: Readonly<Record<string, number>>;
  readonly highestBiomeOrder: number;
}): GourmetCriticReward {
  const recipeById = new Map(RECIPES.map((r) => [r.id, r]));
  let combinedPrice = 0;
  for (const item of options.items) {
    const def = recipeById.get(item.recipeId);
    if (!def) continue;
    const masteryMult = getRecipeMastery(options.recipeCookCounts[def.id] ?? 0).priceMult;
    combinedPrice += def.sellPriceGold * options.dishPriceMult * masteryMult;
  }
  const gold = Math.max(40, Math.round(combinedPrice * CRITIC_GOLD_PRICE_MULTIPLIER));
  return {
    gold,
    spiceBags: getCriticSpiceBagReward(options.highestBiomeOrder),
    greenGems: getCriticGreenGemSubsidy(options.highestBiomeOrder),
    redGems: 0,
    reputationDishes: CRITIC_REPUTATION_DISHES,
    reputationTipBonus: CRITIC_REPUTATION_TIP_BONUS,
  };
}
