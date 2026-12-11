import { GOBLIN_WAITER_CONFIG } from '@/config/constants';
import {
  type BiomeId,
  getRecipeMastery,
  RECIPES,
  RECIPES_BY_ID,
  type RecipeDef,
  SKILL_MECHANIC_CONSTANTS,
} from '@/data';
import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

/**
 * Computes Goblin Waiter movement speed (px/s) from `bottom_swift_serving` (`goblinServerSpeedMult`)
 * and cart/critic `serveSpeedMult`, using the 0.75× base walk speed rebalance.
 */
export function computeGoblinWaiterWalkSpeed(
  goblinServerSpeedMult: number = 1,
  serveSpeedMult: number = 1,
): number {
  const safeWaiterMult =
    Number.isFinite(goblinServerSpeedMult) && goblinServerSpeedMult > 0 ? goblinServerSpeedMult : 1;
  const safeServeMult =
    Number.isFinite(serveSpeedMult) && serveSpeedMult > 0 ? Math.max(0.85, serveSpeedMult) : 1;
  return Math.min(
    GOBLIN_WAITER_CONFIG.maxWalkSpeedPxPerSec,
    GOBLIN_WAITER_CONFIG.baseWalkSpeedPxPerSec * safeServeMult * safeWaiterMult,
  );
}

export interface ActiveCookJob {
  readonly recipeId: string;
  elapsedSec: number;
  readonly durationSec: number;
}

export const REGULAR_GOBLIN_VARIANT_COUNT = 4;

export interface GoblinCustomer {
  readonly id: string;
  slotIndex: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  happyTimerSec: number;
  readonly isVip?: boolean;
  /** Purely cosmetic regular goblin appearance index (0..3). */
  readonly variant?: number;
}

export interface DepartingGoblin {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly recipeId: string;
  readonly dishIcon: string;
  /** Joyful bowl-catch hop timer before trotting off with the bowl. */
  catchTimerSec: number;
  readonly catchDurationSec: number;
  remainingSec: number;
  readonly isVip?: boolean;
  readonly variant?: number;
}

export interface FlyingDishArc {
  readonly id: string;
  readonly recipeId: string;
  readonly startX: number;
  readonly startY: number;
  readonly targetX: number;
  readonly targetY: number;
  elapsedSec: number;
  readonly durationSec: number;
  readonly seasoned: boolean;
  readonly featured: boolean;
}

export interface FlyingIngredientArc {
  readonly id: string;
  readonly ingredientId: string;
  readonly startX: number;
  readonly startY: number;
  readonly targetX: number;
  readonly targetY: number;
  elapsedSec: number;
  readonly durationSec: number;
  delaySec: number;
}

export type GoblinWaiterPhase = 'idle' | 'to_pickup' | 'picking_up' | 'to_cart' | 'delivering';

export interface GoblinWaiterActor {
  readonly index: number;
  x: number;
  y: number;
  facing: 1 | -1;
  phase: GoblinWaiterPhase;
  carryingDishId: string | null;
  carryingSeasoned: boolean;
  phaseTimerSec: number;
  walkCycleSec: number;
  isMoving: boolean;
  /** Brief celebratory toss animation timer when launching a dish toward a customer. */
  tossTimerSec: number;
}

export interface KitchenStepCallbacks {
  readonly onCookStarted: (recipe: RecipeDef) => void;
  readonly onIngredientPlop?: (x: number, y: number) => void;
  readonly onDishCooked: (recipe: RecipeDef, batchQty: number, bonusProc?: boolean) => void;
  readonly onDishesPickedUp?: (pickedCount: number, topRecipeId: string) => void;
  readonly onDishSeasoned?: (seasonedCount: number, remainingBags: number) => void;
  readonly onDishServed: (
    recipe: RecipeDef,
    goldEarned: number,
    seasoned: boolean,
    featured?: boolean,
    isVip?: boolean,
    vipSpiceGift?: number,
  ) => void;
  readonly onVipArrived?: () => void;
}

const BASE_CUSTOMER_RESPAWN_INTERVAL_SEC = 2.4;
const SERVE_DEBOUNCE_SEC = 0.35;
const SEASON_DEBOUNCE_SEC = 0.28;
const SEASONING_VALUE_MULTIPLIER = 2;
export const MIN_COOK_DURATION_SEC = 0.14;
export const FEATURED_RECIPE_MULTIPLIER = 1.5;
export const VIP_CUSTOMER_SPAWN_CHANCE = 0.12;
export const VIP_CUSTOMER_GOLD_MULTIPLIER = 2.0;
export const VIP_CUSTOMER_SPICE_GIFT_CHANCE = 0.3;
export const VIP_MAX_PER_DAY = 3;
const GOBLIN_SLIDE_SPEED = 220;

export function getSeasoningMultiplier(masterSpiceLevel: number = 0): number {
  const raw =
    SEASONING_VALUE_MULTIPLIER +
    Math.max(0, masterSpiceLevel) * SKILL_MECHANIC_CONSTANTS.masterSpiceBonusPerLevel;
  return Math.round(raw * 100) / 100;
}

/** Queue slots positioned in the lower-left foreground in front of the lowered Red-Roof Food Cart (up to 10 goblins during peak rush). */
const CUSTOMER_QUEUE_SLOTS: readonly { readonly x: number; readonly y: number }[] = [
  { x: 214, y: 594 },
  { x: 166, y: 608 },
  { x: 120, y: 592 },
  { x: 78, y: 612 },
  { x: 44, y: 596 },
  { x: 188, y: 634 },
  { x: 136, y: 636 },
  { x: 88, y: 638 },
  { x: 46, y: 636 },
  { x: 234, y: 628 },
];

/** Pure data-driven check: returns true iff inventory meets every ingredient requirement. */
export function canAffordRecipe(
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

/**
 * Returns the highest-tier unlocked recipe ID (Phase 0 rule: cauldron auto-selects
 * highest unlocked recipe by default).
 */
export function getHighestUnlockedRecipeId(unlockedRecipeIds: readonly string[]): string {
  let best: RecipeDef | null = null;
  for (const id of unlockedRecipeIds) {
    const def = RECIPES_BY_ID.get(id);
    if (!def) continue;
    if (!best || def.tier > best.tier) {
      best = def;
    }
  }
  if (best) {
    return best.id;
  }
  const starter = RECIPES.find((r) => r.unlockRule.type === 'starter') ?? RECIPES[0];
  return starter?.id ?? 'mushroom_soup';
}

/**
 * Returns the highest-tier unlocked recipe the chef can currently afford with
 * their inventory. When `priorityRecipeIds` is provided (e.g., active Gourmet Critic
 * unfulfilled orders), prioritizes the first unlocked affordable priority recipe.
 * Otherwise prioritizes affordable recipes from `preferredBiomeId` first.
 */
export function getBestAffordableRecipeId(
  unlockedRecipeIds: readonly string[],
  inventory: Readonly<Record<string, number>>,
  preferredBiomeId?: BiomeId,
  priorityRecipeIds?: readonly string[],
): string | null {
  if (priorityRecipeIds && priorityRecipeIds.length > 0) {
    for (const id of priorityRecipeIds) {
      if (!unlockedRecipeIds.includes(id)) continue;
      const def = RECIPES_BY_ID.get(id);
      if (def && canAffordRecipe(def, inventory)) {
        return def.id;
      }
    }
  }
  let bestPreferred: RecipeDef | null = null;
  let bestOverall: RecipeDef | null = null;
  for (const id of unlockedRecipeIds) {
    const def = RECIPES_BY_ID.get(id);
    if (!def || !canAffordRecipe(def, inventory)) continue;
    if (preferredBiomeId && def.biomeId === preferredBiomeId) {
      if (!bestPreferred || def.tier > bestPreferred.tier) {
        bestPreferred = def;
      }
    }
    if (!bestOverall || def.tier > bestOverall.tier) {
      bestOverall = def;
    }
  }
  return (bestPreferred ?? bestOverall)?.id ?? null;
}

export function getTotalCookedCount(cookedDishes: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const qty of Object.values(cookedDishes)) {
    if (qty > 0) total += qty;
  }
  return total;
}

/**
 * Picks the best cooked dish currently carried by the chef:
 * prioritizes any unfulfilled Gourmet Critic dish first, then highest effective value.
 */
export function pickBestDishToServe(
  cookedDishes: Readonly<Record<string, number>>,
  featuredRecipeId?: string | null,
  recipeCookCounts?: Readonly<Record<string, number>>,
  priorityRecipeIds?: readonly string[],
): RecipeDef | null {
  if (priorityRecipeIds && priorityRecipeIds.length > 0) {
    for (const id of priorityRecipeIds) {
      if ((cookedDishes[id] ?? 0) <= 0) continue;
      const def = RECIPES_BY_ID.get(id);
      if (def) {
        return def;
      }
    }
  }
  let best: RecipeDef | null = null;
  let bestEffectivePrice = -1;
  for (const [recipeId, qty] of Object.entries(cookedDishes)) {
    if (qty <= 0) continue;
    const def = RECIPES_BY_ID.get(recipeId);
    if (!def) continue;
    const masteryMult = getRecipeMastery(recipeCookCounts?.[def.id] ?? 0).priceMult;
    const effPrice =
      def.sellPriceGold *
      masteryMult *
      (featuredRecipeId && def.id === featuredRecipeId ? FEATURED_RECIPE_MULTIPLIER : 1);
    if (
      !best ||
      effPrice > bestEffectivePrice ||
      (effPrice === bestEffectivePrice && def.tier > best.tier)
    ) {
      best = def;
      bestEffectivePrice = effPrice;
    }
  }
  return best;
}

/**
 * 100% data-driven cauldron cooking and goblin counter serving engine.
 * Enforces atomic ingredient deduction and debounce guards against rapid clicks.
 */
export class CookingSystem implements IGameSystem {
  readonly name = 'CookingSystem';

  private eventBus: EventBus | null = null;
  private activeCook: ActiveCookJob | null = null;
  private readonly customers: GoblinCustomer[] = [];
  private readonly departingCustomers: DepartingGoblin[] = [];
  private readonly flyingDishes: FlyingDishArc[] = [];
  private readonly flyingIngredients: FlyingIngredientArc[] = [];
  private readonly waiters: GoblinWaiterActor[] = [];
  private customerSpawnTimerSec = BASE_CUSTOMER_RESPAWN_INTERVAL_SEC;
  private serveCooldownSec = 0;
  private seasonCooldownSec = 0;
  private goblinSeq = 0;
  /** Remaining VIP spawns allowed for the current business day (reset to VIP_MAX_PER_DAY on dungeon return). */
  private vipRemainingThisVisit = 0;

  init(eventBus: EventBus): void {
    this.eventBus = eventBus;
    this.seedInitialCustomers();
  }

  update(_dtSec: number): void {
    // Driven via stepKitchen() while in Kitchen scene.
  }

  resetRun(): void {
    // Dungeon run resets never erase kitchen progression; only clear transient debounces.
    this.serveCooldownSec = 0;
    this.seasonCooldownSec = 0;
    this.flyingDishes.length = 0;
    this.flyingIngredients.length = 0;
  }

  dispose(): void {
    this.activeCook = null;
    this.customers.length = 0;
    this.departingCustomers.length = 0;
    this.flyingDishes.length = 0;
    this.flyingIngredients.length = 0;
    this.waiters.length = 0;
    this.vipRemainingThisVisit = 0;
    this.eventBus = null;
  }

  resetAllForSaveClear(): void {
    this.activeCook = null;
    this.customers.length = 0;
    this.departingCustomers.length = 0;
    this.flyingDishes.length = 0;
    this.flyingIngredients.length = 0;
    this.waiters.length = 0;
    this.serveCooldownSec = 0;
    this.seasonCooldownSec = 0;
    this.vipRemainingThisVisit = 0;
    this.customerSpawnTimerSec = BASE_CUSTOMER_RESPAWN_INTERVAL_SEC;
    this.seedInitialCustomers();
  }

  /** Grants up to VIP_MAX_PER_DAY + skill bonus VIP visits when returning to the kitchen after a dungeon run. */
  markReturnedFromDungeon(vipMaxPerDayBonus: number = 0): void {
    this.vipRemainingThisVisit = VIP_MAX_PER_DAY + Math.max(0, Math.floor(vipMaxPerDayBonus));
  }

  isVipAvailableThisVisit(): boolean {
    return this.vipRemainingThisVisit > 0;
  }

  getVipRemainingThisVisit(): number {
    return this.vipRemainingThisVisit;
  }

  hasVipCustomer(): boolean {
    return this.customers.some((c) => Boolean(c.isVip));
  }

  /** Debug helper: brings a VIP Royal Gourmet Goblin straight to the front of the queue (max 1 in queue). */
  spawnVipCustomerNow(onVipArrived?: () => void): boolean {
    if (this.hasVipCustomer()) {
      return false;
    }
    const frontSlot = CUSTOMER_QUEUE_SLOTS[0]!;
    this.goblinSeq += 1;
    const vip: GoblinCustomer = {
      id: `goblin_vip_${this.goblinSeq}`,
      slotIndex: 0,
      x: Math.max(-24, frontSlot.x - 65),
      y: frontSlot.y + 8,
      targetX: frontSlot.x,
      targetY: frontSlot.y,
      happyTimerSec: 0,
      isVip: true,
    };
    this.customers.unshift(vip);
    if (this.customers.length > CUSTOMER_QUEUE_SLOTS.length) {
      this.customers.pop();
    }
    this.vipRemainingThisVisit = Math.max(0, this.vipRemainingThisVisit - 1);
    this.reassignQueueTargets();
    onVipArrived?.();
    return true;
  }

  getActiveCook(): Readonly<ActiveCookJob> | null {
    return this.activeCook;
  }

  getProgressRatio(): number {
    if (!this.activeCook || this.activeCook.durationSec <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(1, this.activeCook.elapsedSec / this.activeCook.durationSec));
  }

  getCustomers(): readonly GoblinCustomer[] {
    return this.customers;
  }

  getDepartingCustomers(): readonly DepartingGoblin[] {
    return this.departingCustomers;
  }

  getFlyingDishes(): readonly FlyingDishArc[] {
    return this.flyingDishes;
  }

  getFlyingIngredients(): readonly FlyingIngredientArc[] {
    return this.flyingIngredients;
  }

  getWaiters(): readonly GoblinWaiterActor[] {
    return this.waiters;
  }

  /**
   * Atomically validates and deducts all recipe ingredients to start a cook job.
   * Rejects duplicate calls while a dish is already boiling (Phase 5 #4 debounce).
   */
  tryStartCooking(options: {
    recipeId: string;
    unlockedRecipes: readonly string[];
    inventory: Record<string, number>;
    cookSpeedMult: number;
    sourceX?: number;
    sourceY?: number;
    onCookStarted?: (recipe: RecipeDef) => void;
  }): { started: boolean; reason?: 'busy' | 'locked' | 'missing_ingredients' } {
    if (this.activeCook !== null) {
      return { started: false, reason: 'busy' };
    }

    const recipe = RECIPES_BY_ID.get(options.recipeId);
    if (!recipe || !options.unlockedRecipes.includes(recipe.id)) {
      return { started: false, reason: 'locked' };
    }

    if (!canAffordRecipe(recipe, options.inventory)) {
      return { started: false, reason: 'missing_ingredients' };
    }

    // Atomic deduction
    for (const req of recipe.ingredients) {
      const remaining = (options.inventory[req.ingredientId] ?? 0) - req.quantity;
      if (remaining <= 0) {
        delete options.inventory[req.ingredientId];
      } else {
        options.inventory[req.ingredientId] = remaining;
      }
    }

    const speed =
      Number.isFinite(options.cookSpeedMult) && options.cookSpeedMult > 0
        ? options.cookSpeedMult
        : 1;
    const durationSec = Math.max(MIN_COOK_DURATION_SEC, recipe.cookTimeSec / speed);

    this.activeCook = {
      recipeId: recipe.id,
      elapsedSec: 0,
      durationSec,
    };

    // Spawn cheerful parabolic flying ingredients arcing from Chef / Sous-Chef into the Cauldron mouth!
    const srcX = options.sourceX ?? 624;
    const srcY = options.sourceY ?? 538;
    const cauldronMouthX = 706;
    const cauldronMouthY = 442;
    const spawnedList: string[] = [];
    for (const req of recipe.ingredients) {
      const visualCopies = Math.min(2, Math.max(1, req.quantity));
      for (let c = 0; c < visualCopies && spawnedList.length < 4; c += 1) {
        spawnedList.push(req.ingredientId);
      }
    }
    for (let idx = 0; idx < spawnedList.length; idx += 1) {
      this.goblinSeq += 1;
      const spreadX = (idx - (spawnedList.length - 1) / 2) * 14;
      this.flyingIngredients.push({
        id: `ing_fly_${this.goblinSeq}`,
        ingredientId: spawnedList[idx]!,
        startX: srcX + spreadX * 0.5,
        startY: srcY - 22,
        targetX: cauldronMouthX + spreadX * 0.45,
        targetY: cauldronMouthY,
        elapsedSec: 0,
        durationSec: 0.34,
        delaySec: idx * 0.065,
      });
    }
    if (this.flyingIngredients.length > 12) {
      this.flyingIngredients.splice(0, this.flyingIngredients.length - 12);
    }

    this.eventBus?.emit('cooking:started', {
      recipeId: recipe.id,
      durationSec,
    });
    options.onCookStarted?.(recipe);
    return { started: true };
  }

  /**
   * Atomically sprinkles 1 dungeon Spice Bag onto 1 carried unseasoned dish,
   * upgrading its sell value by 3× when served to goblin customers.
   */
  trySeasonOne(options: {
    seasoningUnlocked: boolean;
    cookedDishes: Readonly<Record<string, number>>;
    seasoningState: { seasoningBags: number; seasonedDishCount: number };
    onDishSeasoned?: (seasonedCount: number, remainingBags: number) => void;
  }): {
    seasoned: boolean;
    reason?: 'locked' | 'cooldown' | 'no_bags' | 'no_unseasoned_dishes';
  } {
    if (!options.seasoningUnlocked) {
      return { seasoned: false, reason: 'locked' };
    }
    if (this.seasonCooldownSec > 0) {
      return { seasoned: false, reason: 'cooldown' };
    }
    const totalDishes = getTotalCookedCount(options.cookedDishes);
    if (options.seasoningState.seasonedDishCount > totalDishes) {
      options.seasoningState.seasonedDishCount = totalDishes;
    }
    if (totalDishes <= 0 || options.seasoningState.seasonedDishCount >= totalDishes) {
      return { seasoned: false, reason: 'no_unseasoned_dishes' };
    }
    if (options.seasoningState.seasoningBags <= 0) {
      return { seasoned: false, reason: 'no_bags' };
    }

    options.seasoningState.seasoningBags -= 1;
    options.seasoningState.seasonedDishCount += 1;
    this.seasonCooldownSec = SEASON_DEBOUNCE_SEC;
    options.onDishSeasoned?.(
      options.seasoningState.seasonedDishCount,
      options.seasoningState.seasoningBags,
    );
    return { seasoned: true };
  }

  /**
   * Transfers unclaimed ready dishes sitting at the cauldron (`cookedDishes`) onto the
   * chef's head (`carriedDishes`), supporting unlimited stacking while leaving dishes already
   * claimed by Goblin Waiters in transit untouched.
   * When `reserveForFreeWaiters` is true (passive standing auto-pickup near cauldron), also
   * leaves 1 dish per idle/en-route Goblin Waiter so hired waiters always get first pick.
   */
  pickupAllPotDishes(
    cookedDishes: Record<string, number>,
    carriedDishes: Record<string, number>,
    reserveForFreeWaiters: boolean = false,
  ): { pickedCount: number; topRecipeId: string | null } {
    if (cookedDishes === carriedDishes) {
      return { pickedCount: 0, topRecipeId: null };
    }
    // Reserve dishes currently being carried by Goblin Waiters from cauldron to cart
    const reservedByRecipe: Record<string, number> = {};
    let freeWaiterReserve = 0;
    for (const waiter of this.waiters) {
      if (waiter.carryingDishId) {
        reservedByRecipe[waiter.carryingDishId] =
          (reservedByRecipe[waiter.carryingDishId] ?? 0) + 1;
      } else if (reserveForFreeWaiters) {
        freeWaiterReserve += 1;
      }
    }
    let pickedCount = 0;
    let topRecipeId: string | null = null;
    let topTier = -1;
    for (const [rid, qty] of Object.entries(cookedDishes)) {
      if (qty <= 0) continue;
      const reserved = reservedByRecipe[rid] ?? 0;
      let available = Math.max(0, qty - reserved);
      if (available <= 0) continue;
      if (freeWaiterReserve > 0) {
        const keepForWaiters = Math.min(available, freeWaiterReserve);
        available -= keepForWaiters;
        freeWaiterReserve -= keepForWaiters;
      }
      if (available <= 0) continue;
      const remain = qty - available;
      if (remain <= 0) {
        delete cookedDishes[rid];
      } else {
        cookedDishes[rid] = remain;
      }
      carriedDishes[rid] = (carriedDishes[rid] ?? 0) + available;
      pickedCount += available;
      const def = RECIPES_BY_ID.get(rid);
      const tier = def?.tier ?? 0;
      if (topRecipeId === null || tier > topTier) {
        topRecipeId = rid;
        topTier = tier;
      }
    }
    return { pickedCount, topRecipeId };
  }

  /**
   * Atomically serves one dish to the front-of-line goblin customer with debounce protection.
   * Consumes one seasoned charge if available for 3× gold payout.
   */
  tryServeOne(options: {
    cookedDishes: Record<string, number>;
    recipeCookCounts?: Readonly<Record<string, number>>;
    dishPriceMult: number;
    serveSpeedMult?: number;
    masterSpiceLevel?: number;
    vipGoldMultBonus?: number;
    featuredRecipeId?: string | null;
    preferredRecipeId?: string | null;
    priorityRecipeIds?: readonly string[];
    /** When true (Goblin Waiter Lv4), serves VIP Royal Goblin customers ahead of regular customers. */
    prioritizeVipCustomer?: boolean;
    skipFlyingArc?: boolean;
    bypassCooldown?: boolean;
    /** When true, marks this served dish as seasoned without consuming player's seasonedDishCount (used by Goblin Waiters). */
    forceSeasoned?: boolean;
    seasoningState?: { seasonedDishCount: number };
    sourceX?: number;
    sourceY?: number;
    rng?: () => number;
    onDishServed: (
      recipe: RecipeDef,
      goldEarned: number,
      seasoned: boolean,
      featured?: boolean,
      isVip?: boolean,
      vipSpiceGift?: number,
    ) => void;
  }): { served: boolean; reason?: 'cooldown' | 'no_customers' | 'no_dishes' } {
    if (!options.bypassCooldown && this.serveCooldownSec > 0) {
      return { served: false, reason: 'cooldown' };
    }
    if (this.customers.length === 0) {
      return { served: false, reason: 'no_customers' };
    }

    const preferredDef =
      options.preferredRecipeId && (options.cookedDishes[options.preferredRecipeId] ?? 0) > 0
        ? (RECIPES_BY_ID.get(options.preferredRecipeId) ?? null)
        : null;
    const recipe =
      preferredDef ??
      pickBestDishToServe(
        options.cookedDishes,
        options.featuredRecipeId,
        options.recipeCookCounts,
        options.priorityRecipeIds,
      );
    if (!recipe) {
      return { served: false, reason: 'no_dishes' };
    }

    // Atomic dish deduction
    const nextQty = (options.cookedDishes[recipe.id] ?? 0) - 1;
    if (nextQty <= 0) {
      delete options.cookedDishes[recipe.id];
    } else {
      options.cookedDishes[recipe.id] = nextQty;
    }

    let seasoned = Boolean(options.forceSeasoned);
    if (!seasoned && options.seasoningState && options.seasoningState.seasonedDishCount > 0) {
      options.seasoningState.seasonedDishCount -= 1;
      seasoned = true;
    }
    if (options.seasoningState && !options.forceSeasoned) {
      const remainingTotal = getTotalCookedCount(options.cookedDishes);
      if (options.seasoningState.seasonedDishCount > remainingTotal) {
        options.seasoningState.seasonedDishCount = remainingTotal;
      }
    }

    // Pop target goblin into cheerful bowl-catch hop then walk-off state.
    // When Lv4 VIP priority is active, serve VIP Royal Goblins ahead of regular customers.
    let targetIdx = 0;
    if (options.prioritizeVipCustomer) {
      const vipIdx = this.customers.findIndex((c) => Boolean(c.isVip));
      if (vipIdx >= 0) {
        targetIdx = vipIdx;
      }
    }
    const servedGoblin =
      targetIdx === 0 ? this.customers.shift()! : this.customers.splice(targetIdx, 1)[0]!;
    const isVip = Boolean(servedGoblin.isVip);
    const rng = options.rng ?? Math.random;

    const featured = Boolean(options.featuredRecipeId && recipe.id === options.featuredRecipeId);
    const mult =
      Number.isFinite(options.dishPriceMult) && options.dishPriceMult > 0
        ? options.dishPriceMult
        : 1;
    const masteryMult = getRecipeMastery(options.recipeCookCounts?.[recipe.id] ?? 0).priceMult;
    const featuredMult = featured ? FEATURED_RECIPE_MULTIPLIER : 1;
    const vipMult = isVip
      ? VIP_CUSTOMER_GOLD_MULTIPLIER + Math.max(0, options.vipGoldMultBonus ?? 0)
      : 1;
    const baseGold = Math.max(
      1,
      Math.round(recipe.sellPriceGold * mult * masteryMult * featuredMult * vipMult),
    );
    const seasoningMult = getSeasoningMultiplier(options.masterSpiceLevel ?? 0);
    const goldEarned = seasoned ? Math.round(baseGold * seasoningMult) : baseGold;
    const vipSpiceGift = isVip && rng() < VIP_CUSTOMER_SPICE_GIFT_CHANCE ? 1 : 0;

    this.departingCustomers.push({
      id: servedGoblin.id,
      x: servedGoblin.x,
      y: servedGoblin.y,
      vx: -95,
      vy: 18,
      recipeId: recipe.id,
      dishIcon: recipe.visual.icon,
      catchTimerSec: isVip ? 0.52 : 0.42,
      catchDurationSec: isVip ? 0.52 : 0.42,
      remainingSec: isVip ? 1.55 : 1.32,
      isVip,
      ...(servedGoblin.variant !== undefined ? { variant: servedGoblin.variant } : {}),
    });

    if (!options.skipFlyingArc) {
      // Parabolic tossed-bowl visual arc from Chef Knight's head dish stack -> waiting Goblin customer
      this.goblinSeq += 1;
      this.flyingDishes.push({
        id: `fly_${this.goblinSeq}`,
        recipeId: recipe.id,
        startX: options.sourceX ?? (seasoned ? 434 : 558),
        startY: options.sourceY ?? (seasoned ? 420 : 426),
        targetX: servedGoblin.x + 12,
        targetY: servedGoblin.y - 36,
        elapsedSec: 0,
        durationSec: 0.34,
        seasoned,
        featured,
      });
      if (this.flyingDishes.length > 10) {
        this.flyingDishes.shift();
      }
    }

    this.reassignQueueTargets();

    if (!options.bypassCooldown) {
      const serveSpeed =
        options.serveSpeedMult &&
        Number.isFinite(options.serveSpeedMult) &&
        options.serveSpeedMult > 0
          ? options.serveSpeedMult
          : 1;
      this.serveCooldownSec = Math.max(0.05, SERVE_DEBOUNCE_SEC / serveSpeed);
    }
    this.eventBus?.emit('dish:served', {
      recipeId: recipe.id,
      goldEarned,
    });
    options.onDishServed(recipe, goldEarned, seasoned, featured, isVip, vipSpiceGift);
    return { served: true };
  }

  stepKitchen(options: {
    dtSec: number;
    nearCauldron: boolean;
    nearCounter: boolean;
    nearSeasoning?: boolean;
    allowAutoInteract: boolean;
    cookSourceX?: number;
    cookSourceY?: number;
    serveSourceX?: number;
    serveSourceY?: number;
    goblinCookCount: number;
    goblinServerCount: number;
    goblinServerSpeedMult?: number;
    goblinServerAutoSeason?: boolean;
    goblinServerVipPriority?: boolean;
    unlockedBiomeCount?: number;
    maxCustomerQueue?: number;
    serveSpeedMult?: number;
    masterSpiceLevel?: number;
    vipSpawnChanceBonus?: number;
    vipGoldMultBonus?: number;
    selectedRecipeId: string;
    featuredRecipeId?: string | null;
    preferredBiomeId?: BiomeId;
    priorityCookRecipeIds?: readonly string[];
    priorityServeRecipeIds?: readonly string[];
    unlockedRecipes: readonly string[];
    inventory: Record<string, number>;
    /** Dishes ready at the cauldron waiting to be picked up by player or Goblin Waiters. */
    cookedDishes: Record<string, number>;
    /** Dishes stacked on the chef's head (unlimited stack). Defaults to `cookedDishes` if omitted. */
    carriedDishes?: Record<string, number>;
    recipeCookCounts?: Readonly<Record<string, number>>;
    cookSpeedMult: number;
    cauldronBatchSize?: number;
    cauldronBonusDishChance?: number;
    dishPriceMult: number;
    seasoningUnlocked?: boolean;
    seasoningState?: { seasoningBags: number; seasonedDishCount: number };
    onAutoFallbackRecipe?: (recipeId: string, reason?: 'critic' | 'fallback') => void;
    onBeforePlayerCookStart?: (recipeId: string) => number | undefined;
    rng?: () => number;
    callbacks: KitchenStepCallbacks;
  }): boolean {
    const {
      dtSec,
      nearCauldron,
      nearCounter,
      nearSeasoning = false,
      allowAutoInteract,
      cookSourceX,
      cookSourceY,
      serveSourceX,
      serveSourceY,
      goblinCookCount,
      goblinServerCount,
      goblinServerSpeedMult = 1,
      goblinServerAutoSeason = false,
      goblinServerVipPriority = false,
      unlockedBiomeCount = 1,
      maxCustomerQueue = 4,
      serveSpeedMult = 1,
      masterSpiceLevel = 0,
      vipSpawnChanceBonus = 0,
      vipGoldMultBonus = 0,
      selectedRecipeId,
      featuredRecipeId = null,
      preferredBiomeId,
      priorityCookRecipeIds,
      priorityServeRecipeIds,
      unlockedRecipes,
      inventory,
      cookedDishes,
      carriedDishes,
      recipeCookCounts,
      cookSpeedMult,
      cauldronBatchSize = 1,
      cauldronBonusDishChance = 0,
      dishPriceMult,
      seasoningUnlocked = false,
      seasoningState,
      onAutoFallbackRecipe,
      onBeforePlayerCookStart,
      rng = Math.random,
      callbacks,
    } = options;
    const carriedPool = carriedDishes ?? cookedDishes;
    const separatedPools = carriedPool !== cookedDishes;

    let changed = false;

    if (this.serveCooldownSec > 0) {
      this.serveCooldownSec = Math.max(0, this.serveCooldownSec - dtSec);
    }
    if (this.seasonCooldownSec > 0) {
      this.seasonCooldownSec = Math.max(0, this.seasonCooldownSec - dtSec);
    }

    // Advance flying dish bowl arcs
    for (let i = this.flyingDishes.length - 1; i >= 0; i -= 1) {
      const arc = this.flyingDishes[i]!;
      arc.elapsedSec += dtSec;
      if (arc.elapsedSec >= arc.durationSec) {
        this.flyingDishes.splice(i, 1);
      }
    }

    // Advance flying ingredient arcs into cauldron with plop splash callback
    for (let i = this.flyingIngredients.length - 1; i >= 0; i -= 1) {
      const ing = this.flyingIngredients[i]!;
      if (ing.delaySec > 0) {
        ing.delaySec = Math.max(0, ing.delaySec - dtSec);
        continue;
      }
      ing.elapsedSec += dtSec;
      if (ing.elapsedSec >= ing.durationSec) {
        this.flyingIngredients.splice(i, 1);
        callbacks.onIngredientPlop?.(ing.targetX, ing.targetY);
      }
    }

    // 1) Refill goblin queue dynamically: customer rush scales with unlocked biomes & upgrades
    // so late-game orders arrive faster than manual serving, making Goblin Assistants essential!
    const effectiveMaxCustomers = Math.min(
      CUSTOMER_QUEUE_SLOTS.length,
      Math.max(4, maxCustomerQueue + Math.max(0, unlockedBiomeCount - 1)),
    );
    if (this.customers.length < effectiveMaxCustomers) {
      const rushFactor =
        1 +
        Math.max(0, unlockedBiomeCount - 1) * 0.55 +
        goblinServerCount * 0.5 +
        Math.max(0, serveSpeedMult - 1) * 0.75;
      const effectiveInterval = Math.max(0.22, BASE_CUSTOMER_RESPAWN_INTERVAL_SEC / rushFactor);
      this.customerSpawnTimerSec -= dtSec;
      if (this.customerSpawnTimerSec <= 0) {
        this.customerSpawnTimerSec = effectiveInterval;
        this.spawnCustomerAtBack(rng, vipSpawnChanceBonus, callbacks.onVipArrived);
        changed = true;
      }
    }

    // 2) Smoothly slide queued goblins into slot targets
    for (const goblin of this.customers) {
      const dx = goblin.targetX - goblin.x;
      const dy = goblin.targetY - goblin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) {
        const step = Math.min(dist, GOBLIN_SLIDE_SPEED * dtSec);
        goblin.x += (dx / dist) * step;
        goblin.y += (dy / dist) * step;
      } else {
        goblin.x = goblin.targetX;
        goblin.y = goblin.targetY;
      }
    }

    // 3) Advance departing goblins (happy bowl-catch hop first, then trot away)
    for (let i = this.departingCustomers.length - 1; i >= 0; i -= 1) {
      const dep = this.departingCustomers[i]!;
      if (dep.catchTimerSec > 0) {
        dep.catchTimerSec = Math.max(0, dep.catchTimerSec - dtSec);
      } else {
        dep.x += dep.vx * dtSec;
        dep.y += dep.vy * dtSec;
      }
      dep.remainingSec -= dtSec;
      if (dep.remainingSec <= 0) {
        const last = this.departingCustomers.pop()!;
        if (i < this.departingCustomers.length) {
          this.departingCustomers[i] = last;
        }
      }
    }

    // 4) Advance cauldron cook progress (cooked dishes rest at cauldron until picked up)
    if (this.activeCook !== null) {
      this.activeCook.elapsedSec += dtSec;
      changed = true;
      if (this.activeCook.elapsedSec >= this.activeCook.durationSec) {
        const finishedId = this.activeCook.recipeId;
        this.activeCook = null;
        const finishedRecipe = RECIPES_BY_ID.get(finishedId);
        if (finishedRecipe) {
          const bonusProc = cauldronBonusDishChance > 0 && rng() < cauldronBonusDishChance;
          const batchQty = Math.max(1, Math.round(cauldronBatchSize)) + (bonusProc ? 1 : 0);
          cookedDishes[finishedRecipe.id] = (cookedDishes[finishedRecipe.id] ?? 0) + batchQty;
          this.eventBus?.emit('cooking:completed', {
            recipeId: finishedRecipe.id,
            quantity: batchQty,
          });
          callbacks.onDishCooked(finishedRecipe, batchQty, bonusProc);
        }
      }
    }

    // 5) Auto-deposit at cauldron when player stands nearby OR Goblin Sous-Chef is hired
    const playerAutoCook = allowAutoInteract && nearCauldron;
    const canCookAuto = playerAutoCook || goblinCookCount > 0;
    if (canCookAuto && this.activeCook === null) {
      const srcX = nearCauldron ? cookSourceX : 608;
      const srcY = nearCauldron ? cookSourceY : 552;
      // Prioritize any cookable Gourmet Critic order dish before normal selectedRecipeId
      let priorityTargetId: string | null = null;
      if (priorityCookRecipeIds && priorityCookRecipeIds.length > 0) {
        for (const cid of priorityCookRecipeIds) {
          if (!unlockedRecipes.includes(cid)) continue;
          const def = RECIPES_BY_ID.get(cid);
          if (def && canAffordRecipe(def, inventory)) {
            priorityTargetId = cid;
            break;
          }
        }
      }
      const primaryRecipeId = priorityTargetId ?? selectedRecipeId;
      const primaryDef = RECIPES_BY_ID.get(primaryRecipeId);
      const canCookPrimary =
        !!primaryDef &&
        unlockedRecipes.includes(primaryRecipeId) &&
        canAffordRecipe(primaryDef, inventory);
      let effectiveCookSpeed = cookSpeedMult;
      if (playerAutoCook && canCookPrimary && onBeforePlayerCookStart) {
        const updatedSpeed = onBeforePlayerCookStart(primaryRecipeId);
        if (typeof updatedSpeed === 'number' && Number.isFinite(updatedSpeed) && updatedSpeed > 0) {
          effectiveCookSpeed = updatedSpeed;
        }
      }
      let res = this.tryStartCooking({
        recipeId: primaryRecipeId,
        unlockedRecipes,
        inventory,
        cookSpeedMult: effectiveCookSpeed,
        sourceX: srcX,
        sourceY: srcY,
        onCookStarted: callbacks.onCookStarted,
      });
      if (res.started && priorityTargetId && priorityTargetId !== selectedRecipeId) {
        onAutoFallbackRecipe?.(priorityTargetId, 'critic');
      }
      // If selected recipe ran out of ingredients mid-batch, automatically cook the next best affordable recipe
      if (!res.started && res.reason === 'missing_ingredients') {
        const fallbackId = getBestAffordableRecipeId(
          unlockedRecipes,
          inventory,
          preferredBiomeId,
          priorityCookRecipeIds,
        );
        if (fallbackId && fallbackId !== selectedRecipeId) {
          if (playerAutoCook && onBeforePlayerCookStart) {
            const updatedSpeed = onBeforePlayerCookStart(fallbackId);
            if (
              typeof updatedSpeed === 'number' &&
              Number.isFinite(updatedSpeed) &&
              updatedSpeed > 0
            ) {
              effectiveCookSpeed = updatedSpeed;
            }
          }
          res = this.tryStartCooking({
            recipeId: fallbackId,
            unlockedRecipes,
            inventory,
            cookSpeedMult: effectiveCookSpeed,
            sourceX: srcX,
            sourceY: srcY,
            onCookStarted: callbacks.onCookStarted,
          });
          if (res.started) {
            onAutoFallbackRecipe?.(fallbackId, 'fallback');
          }
        }
      }
      if (res.started) {
        changed = true;
      }
    }

    // 6) Advance Goblin Waiters FIRST so hired waiters always get priority picking up ready pot dishes
    // Each waiter carries 1 dish per trip from the cauldron and hands it directly across the counter.
    if (
      this.stepWaiters({
        dtSec,
        goblinServerCount,
        goblinServerSpeedMult,
        goblinServerAutoSeason,
        goblinServerVipPriority,
        cookedDishes,
        separatedPools,
        seasoningUnlocked,
        recipeCookCounts,
        dishPriceMult,
        serveSpeedMult,
        masterSpiceLevel,
        vipGoldMultBonus,
        featuredRecipeId,
        priorityServeRecipeIds,
        seasoningState,
        rng,
        onDishSeasoned: callbacks.onDishSeasoned,
        onDishServed: callbacks.onDishServed,
      })
    ) {
      changed = true;
    }

    // 7) Player picks up overflow ready dishes from cauldron onto head (unlimited stack!),
    // reserving 1 dish per free Goblin Waiter so waiters always stay busy delivering to customers.
    if (separatedPools && allowAutoInteract && nearCauldron) {
      const picked = this.pickupAllPotDishes(cookedDishes, carriedPool, true);
      if (picked.pickedCount > 0 && picked.topRecipeId) {
        callbacks.onDishesPickedUp?.(picked.pickedCount, picked.topRecipeId);
        changed = true;
      }
    }

    // 7.5) Auto-season dishes carried by player at Seasoning Station (waiters season their own tray on pickup at Lv2+)
    const canSeasonAuto =
      seasoningUnlocked &&
      seasoningState !== undefined &&
      ((allowAutoInteract && nearSeasoning) ||
        (!separatedPools && goblinServerCount > 0 && goblinServerAutoSeason));
    if (canSeasonAuto && this.seasonCooldownSec <= 0 && seasoningState) {
      const res = this.trySeasonOne({
        seasoningUnlocked,
        cookedDishes: carriedPool,
        seasoningState,
        onDishSeasoned: callbacks.onDishSeasoned,
      });
      if (res.seasoned) {
        changed = true;
      }
    }

    // 8) Auto-serve at counter when the player personally stands near the Ramen Cart (from player's head stack!)
    if (allowAutoInteract && nearCounter && this.serveCooldownSec <= 0) {
      const res = this.tryServeOne({
        cookedDishes: carriedPool,
        recipeCookCounts,
        dishPriceMult,
        serveSpeedMult,
        masterSpiceLevel,
        vipGoldMultBonus,
        featuredRecipeId,
        priorityRecipeIds: priorityServeRecipeIds,
        prioritizeVipCustomer: goblinServerVipPriority,
        seasoningState,
        sourceX: serveSourceX,
        sourceY: serveSourceY,
        rng,
        onDishServed: callbacks.onDishServed,
      });
      if (res.served) {
        changed = true;
      }
    }

    return changed;
  }

  private stepWaiters(options: {
    dtSec: number;
    goblinServerCount: number;
    goblinServerSpeedMult: number;
    goblinServerAutoSeason: boolean;
    goblinServerVipPriority: boolean;
    cookedDishes: Record<string, number>;
    separatedPools: boolean;
    seasoningUnlocked: boolean;
    recipeCookCounts?: Readonly<Record<string, number>>;
    dishPriceMult: number;
    serveSpeedMult: number;
    masterSpiceLevel: number;
    vipGoldMultBonus: number;
    featuredRecipeId: string | null;
    priorityServeRecipeIds?: readonly string[];
    seasoningState?: { seasoningBags: number; seasonedDishCount: number };
    rng: () => number;
    onDishSeasoned?: KitchenStepCallbacks['onDishSeasoned'];
    onDishServed: KitchenStepCallbacks['onDishServed'];
  }): boolean {
    const {
      dtSec,
      goblinServerCount,
      goblinServerSpeedMult,
      goblinServerAutoSeason,
      goblinServerVipPriority,
      cookedDishes,
      separatedPools,
      seasoningUnlocked,
      recipeCookCounts,
      dishPriceMult,
      serveSpeedMult,
      masterSpiceLevel,
      vipGoldMultBonus,
      featuredRecipeId,
      priorityServeRecipeIds,
      seasoningState,
      rng,
      onDishSeasoned,
      onDishServed,
    } = options;

    // Sync waiter roster size (supports 1..2 Goblin Waiters)
    while (this.waiters.length > goblinServerCount) {
      this.waiters.pop();
    }
    while (this.waiters.length < goblinServerCount) {
      const idx = this.waiters.length;
      this.waiters.push({
        index: idx,
        x: 336 + idx * 26,
        y: 582 + idx * 13,
        facing: 1,
        phase: 'idle',
        carryingDishId: null,
        carryingSeasoned: false,
        phaseTimerSec: 0,
        walkCycleSec: idx * 0.7,
        isMoving: false,
        tossTimerSec: 0,
      });
    }
    if (this.waiters.length === 0) return false;

    let servedAny = false;
    const safeWaiterSpeedMult =
      Number.isFinite(goblinServerSpeedMult) && goblinServerSpeedMult > 0
        ? goblinServerSpeedMult
        : 1;
    const walkSpeed = computeGoblinWaiterWalkSpeed(safeWaiterSpeedMult, serveSpeedMult);
    const pickupDelaySec = GOBLIN_WAITER_CONFIG.basePickupDelaySec / safeWaiterSpeedMult;
    const waitCookDelaySec = GOBLIN_WAITER_CONFIG.baseWaitCookDelaySec / safeWaiterSpeedMult;
    const deliverDelaySec = GOBLIN_WAITER_CONFIG.baseDeliverDelaySec / safeWaiterSpeedMult;
    const holdAtCartDelaySec = GOBLIN_WAITER_CONFIG.baseHoldAtCartDelaySec / safeWaiterSpeedMult;

    const countOtherCarriers = (excludeIndex: number): number => {
      let count = 0;
      for (const other of this.waiters) {
        if (other.index !== excludeIndex && other.carryingDishId !== null) {
          count += 1;
        }
      }
      return count;
    };

    const tryHandDeliverDish = (waiter: GoblinWaiterActor): boolean => {
      if (this.customers.length === 0 || getTotalCookedCount(cookedDishes) <= 0) {
        return false;
      }
      const res = this.tryServeOne({
        cookedDishes,
        recipeCookCounts,
        dishPriceMult,
        serveSpeedMult,
        masterSpiceLevel,
        vipGoldMultBonus,
        featuredRecipeId,
        preferredRecipeId: waiter.carryingDishId,
        priorityRecipeIds: priorityServeRecipeIds,
        prioritizeVipCustomer: goblinServerVipPriority,
        skipFlyingArc: true,
        bypassCooldown: true,
        forceSeasoned: separatedPools ? waiter.carryingSeasoned : undefined,
        seasoningState: separatedPools ? undefined : seasoningState,
        rng,
        onDishServed,
      });
      if (res.served) {
        waiter.carryingDishId = null;
        waiter.carryingSeasoned = false;
        waiter.facing = -1;
        waiter.tossTimerSec = 0;
        servedAny = true;
        return true;
      }
      return false;
    };

    for (const waiter of this.waiters) {
      waiter.tossTimerSec = 0;
      const laneOffsetY = waiter.index * 13;
      const pickupX = 562 + waiter.index * 20;
      const pickupY = 574 + laneOffsetY;
      const deliverX = 250 + waiter.index * 18;
      const deliverY = 570 + laneOffsetY;
      const standbyX = 336 + waiter.index * 26;
      const standbyY = 582 + laneOffsetY;

      const totalCooked = getTotalCookedCount(cookedDishes);
      const otherCarriers = countOtherCarriers(waiter.index);
      const availableUnclaimed = Math.max(0, totalCooked - otherCarriers);
      const hasWork = availableUnclaimed > 0 || this.activeCook !== null;
      const bestDish =
        availableUnclaimed > 0
          ? pickBestDishToServe(
              cookedDishes,
              featuredRecipeId,
              recipeCookCounts,
              priorityServeRecipeIds,
            )
          : null;
      const seasonedDishCount = seasoningState?.seasonedDishCount ?? 0;

      const moveToward = (tx: number, ty: number, curveDepthY: number): boolean => {
        const dx = tx - waiter.x;
        const dy = ty - waiter.y;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dx) > 2) {
          waiter.facing = dx >= 0 ? 1 : -1;
        }
        if (dist <= 3) {
          waiter.x = tx;
          waiter.y = ty;
          waiter.isMoving = false;
          return true;
        }
        const step = Math.min(dist, walkSpeed * dtSec);
        waiter.x += (dx / dist) * step;
        // Gently bow the walkway trajectory into a natural 2.5D tavern service arc
        const span = Math.max(1, Math.abs(pickupX - deliverX));
        const normX = Math.max(0, Math.min(1, (waiter.x - deliverX) / span));
        const arcY = Math.sin(normX * Math.PI) * curveDepthY;
        const targetCurvedY = ty + arcY;
        waiter.y += (targetCurvedY - waiter.y) * Math.min(1, dtSec * 8);
        waiter.walkCycleSec += dtSec * (walkSpeed / 150);
        waiter.isMoving = true;
        return false;
      };

      switch (waiter.phase) {
        case 'idle': {
          waiter.carryingDishId = null;
          waiter.carryingSeasoned = false;
          if (hasWork) {
            waiter.phase = 'to_pickup';
          } else {
            const arrived = moveToward(standbyX, standbyY, 0);
            if (arrived) {
              waiter.facing = 1;
            }
          }
          break;
        }
        case 'to_pickup': {
          waiter.carryingDishId = null;
          waiter.carryingSeasoned = false;
          if (!hasWork) {
            waiter.phase = 'idle';
            break;
          }
          // Outbound to Prep Table/Cauldron walks slightly back toward the stations
          if (moveToward(pickupX, pickupY, 8)) {
            waiter.phase = 'picking_up';
            waiter.phaseTimerSec = pickupDelaySec;
            waiter.facing = 1;
            waiter.isMoving = false;
          }
          break;
        }
        case 'picking_up': {
          waiter.isMoving = false;
          waiter.phaseTimerSec -= dtSec;
          if (waiter.phaseTimerSec <= 0) {
            if (bestDish) {
              waiter.carryingDishId = bestDish.id;
              if (separatedPools) {
                if (
                  goblinServerAutoSeason &&
                  seasoningUnlocked &&
                  seasoningState &&
                  seasoningState.seasoningBags > 0
                ) {
                  seasoningState.seasoningBags -= 1;
                  waiter.carryingSeasoned = true;
                  onDishSeasoned?.(seasoningState.seasonedDishCount, seasoningState.seasoningBags);
                } else {
                  waiter.carryingSeasoned = false;
                }
              } else {
                waiter.carryingSeasoned = seasonedDishCount > otherCarriers;
              }
              waiter.phase = 'to_cart';
              waiter.facing = -1;
            } else if (this.activeCook !== null) {
              // Wait briefly by the cauldron for the batch currently cooking
              waiter.phaseTimerSec = waitCookDelaySec;
            } else {
              waiter.phase = 'idle';
            }
          }
          break;
        }
        case 'to_cart': {
          if (totalCooked <= 0) {
            waiter.carryingDishId = null;
            waiter.carryingSeasoned = false;
            waiter.phase = this.activeCook !== null ? 'to_pickup' : 'idle';
            break;
          }
          if (!waiter.carryingDishId) {
            const fallbackDish = pickBestDishToServe(cookedDishes, featuredRecipeId);
            if (fallbackDish) {
              waiter.carryingDishId = fallbackDish.id;
            }
          }
          // Return trip carrying 1 hot dish curves slightly forward along the walkway to the Cart window
          if (moveToward(deliverX, deliverY, 22)) {
            waiter.phase = 'delivering';
            waiter.facing = -1;
            waiter.isMoving = false;
            if (tryHandDeliverDish(waiter)) {
              waiter.phaseTimerSec = deliverDelaySec;
            } else {
              // Hold the plate briefly at the window until a customer steps up
              waiter.phaseTimerSec = holdAtCartDelaySec;
            }
          }
          break;
        }
        case 'delivering': {
          waiter.isMoving = false;
          if (waiter.carryingDishId !== null) {
            if (totalCooked <= 0) {
              waiter.carryingDishId = null;
              waiter.carryingSeasoned = false;
              waiter.phase = this.activeCook !== null ? 'to_pickup' : 'idle';
              break;
            }
            if (tryHandDeliverDish(waiter)) {
              waiter.phaseTimerSec = deliverDelaySec;
            }
            break;
          }
          waiter.phaseTimerSec -= dtSec;
          if (waiter.phaseTimerSec <= 0) {
            const remainingUnclaimed = Math.max(
              0,
              getTotalCookedCount(cookedDishes) - countOtherCarriers(waiter.index),
            );
            waiter.phase =
              remainingUnclaimed > 0 || this.activeCook !== null ? 'to_pickup' : 'idle';
          }
          break;
        }
      }
    }

    return servedAny;
  }

  private seedInitialCustomers(): void {
    this.customers.length = 0;
    for (let i = 0; i < 3; i += 1) {
      const slot = CUSTOMER_QUEUE_SLOTS[i]!;
      this.goblinSeq += 1;
      this.customers.push({
        id: `goblin_${this.goblinSeq}`,
        slotIndex: i,
        x: slot.x,
        y: slot.y,
        targetX: slot.x,
        targetY: slot.y,
        happyTimerSec: 0,
        variant: i % REGULAR_GOBLIN_VARIANT_COUNT,
      });
    }
  }

  private spawnCustomerAtBack(
    rng: () => number = Math.random,
    vipSpawnChanceBonus: number = 0,
    onVipArrived?: () => void,
  ): void {
    const slotIndex = Math.min(this.customers.length, CUSTOMER_QUEUE_SLOTS.length - 1);
    const slot = CUSTOMER_QUEUE_SLOTS[slotIndex]!;
    this.goblinSeq += 1;
    const effectiveVipChance = Math.min(
      0.65,
      VIP_CUSTOMER_SPAWN_CHANCE + Math.max(0, vipSpawnChanceBonus),
    );
    const shouldBeVip =
      this.vipRemainingThisVisit > 0 && !this.hasVipCustomer() && rng() < effectiveVipChance;
    if (shouldBeVip) {
      this.vipRemainingThisVisit -= 1;
    }
    let variant: number | undefined;
    if (!shouldBeVip) {
      const prevRegular = [...this.customers].reverse().find((c) => !c.isVip);
      const picked = Math.floor(rng() * REGULAR_GOBLIN_VARIANT_COUNT);
      variant =
        prevRegular !== undefined && prevRegular.variant === picked
          ? (picked + 1 + Math.floor(rng() * (REGULAR_GOBLIN_VARIANT_COUNT - 1))) %
            REGULAR_GOBLIN_VARIANT_COUNT
          : picked;
    }
    this.customers.push({
      id: shouldBeVip ? `goblin_vip_${this.goblinSeq}` : `goblin_${this.goblinSeq}`,
      slotIndex,
      x: Math.max(-24, slot.x - 95),
      y: slot.y + 10,
      targetX: slot.x,
      targetY: slot.y,
      happyTimerSec: 0,
      ...(shouldBeVip ? { isVip: true } : { variant }),
    });
    this.reassignQueueTargets();
    if (shouldBeVip) {
      onVipArrived?.();
    }
  }

  private reassignQueueTargets(): void {
    for (let i = 0; i < this.customers.length; i += 1) {
      const goblin = this.customers[i]!;
      const slot = CUSTOMER_QUEUE_SLOTS[Math.min(i, CUSTOMER_QUEUE_SLOTS.length - 1)]!;
      goblin.slotIndex = i;
      goblin.targetX = slot.x;
      goblin.targetY = slot.y;
    }
  }
}
