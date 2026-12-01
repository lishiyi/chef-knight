import {
  RECIPES,
  RECIPES_BY_ID,
  type RecipeDef,
} from '@/data';
import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

export interface ActiveCookJob {
  readonly recipeId: string;
  elapsedSec: number;
  readonly durationSec: number;
}

export interface GoblinCustomer {
  readonly id: string;
  slotIndex: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  happyTimerSec: number;
}

export interface DepartingGoblin {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly recipeId: string;
  readonly dishIcon: string;
  remainingSec: number;
}

export interface KitchenStepCallbacks {
  readonly onCookStarted: (recipe: RecipeDef) => void;
  readonly onDishCooked: (recipe: RecipeDef, batchQty: number) => void;
  readonly onDishSeasoned?: (seasonedCount: number, remainingBags: number) => void;
  readonly onDishServed: (
    recipe: RecipeDef,
    goldEarned: number,
    seasoned: boolean,
  ) => void;
}

const MAX_QUEUED_CUSTOMERS = 4;
const CUSTOMER_RESPAWN_INTERVAL_SEC = 3.0;
const SERVE_DEBOUNCE_SEC = 0.35;
const SEASON_DEBOUNCE_SEC = 0.28;
const SEASONING_VALUE_MULTIPLIER = 3;
const GOBLIN_SLIDE_SPEED = 200;

/** Queue slots positioned in the lower-left foreground in front of the red-roofed Food Cart (matching official 2.5D kitchen). */
const CUSTOMER_QUEUE_SLOTS: readonly { readonly x: number; readonly y: number }[] = [
  { x: 204, y: 548 },
  { x: 148, y: 562 },
  { x: 94, y: 546 },
  { x: 46, y: 566 },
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
export function getHighestUnlockedRecipeId(
  unlockedRecipeIds: readonly string[],
): string {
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
 * their inventory, or null if no unlocked recipe has enough ingredients.
 */
export function getBestAffordableRecipeId(
  unlockedRecipeIds: readonly string[],
  inventory: Readonly<Record<string, number>>,
): string | null {
  let best: RecipeDef | null = null;
  for (const id of unlockedRecipeIds) {
    const def = RECIPES_BY_ID.get(id);
    if (!def || !canAffordRecipe(def, inventory)) continue;
    if (!best || def.tier > best.tier) {
      best = def;
    }
  }
  return best?.id ?? null;
}

export function getTotalCookedCount(
  cookedDishes: Readonly<Record<string, number>>,
): number {
  let total = 0;
  for (const qty of Object.values(cookedDishes)) {
    if (qty > 0) total += qty;
  }
  return total;
}

/** Picks the highest-value cooked dish currently carried by the chef. */
export function pickBestDishToServe(
  cookedDishes: Readonly<Record<string, number>>,
): RecipeDef | null {
  let best: RecipeDef | null = null;
  for (const [recipeId, qty] of Object.entries(cookedDishes)) {
    if (qty <= 0) continue;
    const def = RECIPES_BY_ID.get(recipeId);
    if (!def) continue;
    if (
      !best ||
      def.sellPriceGold > best.sellPriceGold ||
      (def.sellPriceGold === best.sellPriceGold && def.tier > best.tier)
    ) {
      best = def;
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
  private customerSpawnTimerSec = CUSTOMER_RESPAWN_INTERVAL_SEC;
  private serveCooldownSec = 0;
  private seasonCooldownSec = 0;
  private goblinSeq = 0;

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
  }

  dispose(): void {
    this.activeCook = null;
    this.customers.length = 0;
    this.departingCustomers.length = 0;
    this.eventBus = null;
  }

  resetAllForSaveClear(): void {
    this.activeCook = null;
    this.customers.length = 0;
    this.departingCustomers.length = 0;
    this.serveCooldownSec = 0;
    this.seasonCooldownSec = 0;
    this.customerSpawnTimerSec = CUSTOMER_RESPAWN_INTERVAL_SEC;
    this.seedInitialCustomers();
  }

  getActiveCook(): Readonly<ActiveCookJob> | null {
    return this.activeCook;
  }

  getProgressRatio(): number {
    if (!this.activeCook || this.activeCook.durationSec <= 0) {
      return 0;
    }
    return Math.max(
      0,
      Math.min(1, this.activeCook.elapsedSec / this.activeCook.durationSec),
    );
  }

  getCustomers(): readonly GoblinCustomer[] {
    return this.customers;
  }

  getDepartingCustomers(): readonly DepartingGoblin[] {
    return this.departingCustomers;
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
    const durationSec = Math.max(0.25, recipe.cookTimeSec / speed);

    this.activeCook = {
      recipeId: recipe.id,
      elapsedSec: 0,
      durationSec,
    };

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
   * Atomically serves one dish to the front-of-line goblin customer with debounce protection.
   * Consumes one seasoned charge if available for 3× gold payout.
   */
  tryServeOne(options: {
    cookedDishes: Record<string, number>;
    dishPriceMult: number;
    seasoningState?: { seasonedDishCount: number };
    onDishServed: (
      recipe: RecipeDef,
      goldEarned: number,
      seasoned: boolean,
    ) => void;
  }): { served: boolean; reason?: 'cooldown' | 'no_customers' | 'no_dishes' } {
    if (this.serveCooldownSec > 0) {
      return { served: false, reason: 'cooldown' };
    }
    if (this.customers.length === 0) {
      return { served: false, reason: 'no_customers' };
    }

    const recipe = pickBestDishToServe(options.cookedDishes);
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

    let seasoned = false;
    if (options.seasoningState && options.seasoningState.seasonedDishCount > 0) {
      options.seasoningState.seasonedDishCount -= 1;
      seasoned = true;
    }
    if (options.seasoningState) {
      const remainingTotal = getTotalCookedCount(options.cookedDishes);
      if (options.seasoningState.seasonedDishCount > remainingTotal) {
        options.seasoningState.seasonedDishCount = remainingTotal;
      }
    }

    const mult =
      Number.isFinite(options.dishPriceMult) && options.dishPriceMult > 0
        ? options.dishPriceMult
        : 1;
    const baseGold = Math.max(1, Math.round(recipe.sellPriceGold * mult));
    const goldEarned = seasoned
      ? baseGold * SEASONING_VALUE_MULTIPLIER
      : baseGold;

    // Pop front goblin into cheerful walk-off state (exiting left carrying dish) and advance queue slots
    const servedGoblin = this.customers.shift()!;
    this.departingCustomers.push({
      id: servedGoblin.id,
      x: servedGoblin.x,
      y: servedGoblin.y,
      vx: -95,
      vy: 18,
      recipeId: recipe.id,
      dishIcon: recipe.visual.icon,
      remainingSec: 0.9,
    });
    this.reassignQueueTargets();

    this.serveCooldownSec = SERVE_DEBOUNCE_SEC;
    this.eventBus?.emit('dish:served', {
      recipeId: recipe.id,
      goldEarned,
    });
    options.onDishServed(recipe, goldEarned, seasoned);
    return { served: true };
  }

  stepKitchen(options: {
    dtSec: number;
    nearCauldron: boolean;
    nearCounter: boolean;
    nearSeasoning?: boolean;
    allowAutoInteract: boolean;
    goblinCookCount: number;
    goblinServerCount: number;
    selectedRecipeId: string;
    unlockedRecipes: readonly string[];
    inventory: Record<string, number>;
    cookedDishes: Record<string, number>;
    cookSpeedMult: number;
    cauldronBatchSize?: number;
    dishPriceMult: number;
    seasoningUnlocked?: boolean;
    seasoningState?: { seasoningBags: number; seasonedDishCount: number };
    callbacks: KitchenStepCallbacks;
  }): boolean {
    const {
      dtSec,
      nearCauldron,
      nearCounter,
      nearSeasoning = false,
      allowAutoInteract,
      goblinCookCount,
      goblinServerCount,
      selectedRecipeId,
      unlockedRecipes,
      inventory,
      cookedDishes,
      cookSpeedMult,
      cauldronBatchSize = 1,
      dishPriceMult,
      seasoningUnlocked = false,
      seasoningState,
      callbacks,
    } = options;

    let changed = false;

    if (this.serveCooldownSec > 0) {
      this.serveCooldownSec = Math.max(0, this.serveCooldownSec - dtSec);
    }
    if (this.seasonCooldownSec > 0) {
      this.seasonCooldownSec = Math.max(0, this.seasonCooldownSec - dtSec);
    }

    // 1) Refill goblin queue up to MAX_QUEUED_CUSTOMERS (faster refill when Goblin Waiters are hired)
    if (this.customers.length < MAX_QUEUED_CUSTOMERS) {
      const customerRate = 1 + goblinServerCount * 0.35;
      this.customerSpawnTimerSec -= dtSec * customerRate;
      if (this.customerSpawnTimerSec <= 0) {
        this.customerSpawnTimerSec = CUSTOMER_RESPAWN_INTERVAL_SEC;
        this.spawnCustomerAtBack();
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

    // 3) Advance departing goblins
    for (let i = this.departingCustomers.length - 1; i >= 0; i -= 1) {
      const dep = this.departingCustomers[i]!;
      dep.x += dep.vx * dtSec;
      dep.y += dep.vy * dtSec;
      dep.remainingSec -= dtSec;
      if (dep.remainingSec <= 0) {
        this.departingCustomers.splice(i, 1);
      }
    }

    // 4) Advance cauldron cook progress
    if (this.activeCook !== null) {
      this.activeCook.elapsedSec += dtSec;
      changed = true;
      if (this.activeCook.elapsedSec >= this.activeCook.durationSec) {
        const finishedId = this.activeCook.recipeId;
        this.activeCook = null;
        const finishedRecipe = RECIPES_BY_ID.get(finishedId);
        if (finishedRecipe) {
          const batchQty = Math.max(1, Math.round(cauldronBatchSize));
          cookedDishes[finishedRecipe.id] =
            (cookedDishes[finishedRecipe.id] ?? 0) + batchQty;
          this.eventBus?.emit('cooking:completed', {
            recipeId: finishedRecipe.id,
          });
          callbacks.onDishCooked(finishedRecipe, batchQty);
        }
      }
    }

    // 5) Auto-deposit at cauldron when player stands nearby OR Goblin Sous-Chef is hired
    const canCookAuto =
      (allowAutoInteract && nearCauldron) || goblinCookCount > 0;
    if (canCookAuto && this.activeCook === null) {
      const res = this.tryStartCooking({
        recipeId: selectedRecipeId,
        unlockedRecipes,
        inventory,
        cookSpeedMult,
        onCookStarted: callbacks.onCookStarted,
      });
      if (res.started) {
        changed = true;
      }
    }

    // 6) Auto-season dishes at Seasoning Station (near station OR Goblin Waiter sprinkles spice)
    const canSeasonAuto =
      seasoningUnlocked &&
      seasoningState !== undefined &&
      ((allowAutoInteract && nearSeasoning) || goblinServerCount > 0);
    if (canSeasonAuto && this.seasonCooldownSec <= 0 && seasoningState) {
      const res = this.trySeasonOne({
        seasoningUnlocked,
        cookedDishes,
        seasoningState,
        onDishSeasoned: callbacks.onDishSeasoned,
      });
      if (res.seasoned) {
        changed = true;
      }
    }

    // 7) Auto-serve at counter when player is nearby OR Goblin Waiter is hired
    const canServeAuto =
      (allowAutoInteract && nearCounter) || goblinServerCount > 0;
    if (canServeAuto && this.serveCooldownSec <= 0) {
      const res = this.tryServeOne({
        cookedDishes,
        dishPriceMult,
        seasoningState,
        onDishServed: callbacks.onDishServed,
      });
      if (res.served) {
        changed = true;
      }
    }

    return changed;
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
      });
    }
  }

  private spawnCustomerAtBack(): void {
    const slotIndex = Math.min(
      this.customers.length,
      CUSTOMER_QUEUE_SLOTS.length - 1,
    );
    const slot = CUSTOMER_QUEUE_SLOTS[slotIndex]!;
    this.goblinSeq += 1;
    this.customers.push({
      id: `goblin_${this.goblinSeq}`,
      slotIndex,
      x: Math.max(-24, slot.x - 95),
      y: slot.y + 10,
      targetX: slot.x,
      targetY: slot.y,
      happyTimerSec: 0,
    });
    this.reassignQueueTargets();
  }

  private reassignQueueTargets(): void {
    for (let i = 0; i < this.customers.length; i += 1) {
      const goblin = this.customers[i]!;
      const slot =
        CUSTOMER_QUEUE_SLOTS[Math.min(i, CUSTOMER_QUEUE_SLOTS.length - 1)]!;
      goblin.slotIndex = i;
      goblin.targetX = slot.x;
      goblin.targetY = slot.y;
    }
  }
}
