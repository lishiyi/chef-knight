/**
 * Pure-function shop, merging, and leftover bounty pool logic for Roguelite mode ("Hearth Trial").
 * All probabilistic helpers accept an injectable `rng` for deterministic unit testing.
 * Zero React dependencies.
 */
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  ROGUELITE_AUTO_MODULES,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_META,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteEquippedModule,
  type RogueliteModuleTier,
  type RogueliteRarity,
  type RogueliteShopOffer,
} from '@/data/roguelite';

export const ROGUELITE_SHOP_SLOT_COUNT = 4;
export const ROGUELITE_BASE_REROLL_COST = 4;
export const ROGUELITE_REROLL_COST_WAVE_STEP = 1;
export const ROGUELITE_REROLL_COST_INCREMENT = 3;
export const ROGUELITE_PRICE_WAVE_SCALING = 0.06;
export const ROGUELITE_SELL_REFUND_RATIO = 0.5;
export const ROGUELITE_LEFTOVER_BOUNTY_BASE_MULT = 1.0;
export const ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT = 1.5;

function clampWave(waveNumber: number): number {
  if (!Number.isFinite(waveNumber)) return 1;
  return Math.max(1, Math.min(ROGUELITE_TOTAL_WAVES, Math.floor(waveNumber)));
}

/**
 * Computes incremental reroll cost for the current shop visit.
 * If `hasFreeFirstReroll` is true and `rerollCountThisShop === 0`, returns 0.
 */
export function computeRerollCost(
  waveNumber: number,
  rerollCountThisShop: number,
  hasFreeFirstReroll = false,
): number {
  const safeRerolls = Math.max(
    0,
    Math.floor(Number.isFinite(rerollCountThisShop) ? rerollCountThisShop : 0),
  );
  if (hasFreeFirstReroll && safeRerolls === 0) {
    return 0;
  }
  const wave = clampWave(waveNumber);
  const baseForWave =
    ROGUELITE_BASE_REROLL_COST + Math.floor((wave - 1) / 2) * ROGUELITE_REROLL_COST_WAVE_STEP;
  return baseForWave + safeRerolls * ROGUELITE_REROLL_COST_INCREMENT;
}

/**
 * Computes final offer price scaled by wave number and discounted by `shopDiscountPct`.
 */
export function computeOfferPrice(
  basePrice: number,
  waveNumber: number,
  shopDiscountPct = 0,
): number {
  const wave = clampWave(waveNumber);
  const waveMult = 1 + (wave - 1) * ROGUELITE_PRICE_WAVE_SCALING;
  const safeDiscount = Number.isFinite(shopDiscountPct)
    ? Math.max(-0.3, Math.min(0.5, shopDiscountPct))
    : 0;
  const raw = basePrice * waveMult * (1 - safeDiscount);
  return Math.max(1, Math.round(raw));
}

/**
 * Computes gold refunded when selling an equipped auto module.
 */
export function computeModuleSellRefund(
  moduleId: RogueliteAutoModuleId,
  tier: RogueliteModuleTier,
  waveNumber: number,
): number {
  const def = getRogueliteAutoModuleDef(moduleId);
  if (!def) return 0;
  const basePrice = def.tiers[tier]?.basePrice ?? 0;
  const marketPrice = computeOfferPrice(basePrice, waveNumber, 0);
  return Math.max(1, Math.floor(marketPrice * ROGUELITE_SELL_REFUND_RATIO));
}

/**
 * Computes rarity weights [common, uncommon, rare, epic] for a given wave and luck value.
 */
export function getShopRarityWeights(
  waveNumber: number,
  luck: number,
): readonly [number, number, number, number] {
  const wave = clampWave(waveNumber);
  const safeLuck = Number.isFinite(luck) ? luck : 0;
  const progress = (wave - 1) / Math.max(1, ROGUELITE_TOTAL_WAVES - 1); // 0..1
  const luckFactor = Math.max(-0.4, Math.min(1.2, safeLuck / 100));

  const epicWeight = Math.max(0.01, Math.min(0.32, 0.01 + progress * 0.16 + luckFactor * 0.14));
  const rareWeight = Math.max(0.04, Math.min(0.38, 0.06 + progress * 0.2 + luckFactor * 0.12));
  const uncommonWeight = Math.max(0.18, Math.min(0.45, 0.22 + progress * 0.14 + luckFactor * 0.08));
  const commonWeight = Math.max(0.1, 1 - epicWeight - rareWeight - uncommonWeight);

  const total = commonWeight + uncommonWeight + rareWeight + epicWeight;
  return [
    commonWeight / total,
    uncommonWeight / total,
    rareWeight / total,
    epicWeight / total,
  ] as const;
}

/**
 * Rolls a shop rarity according to wave progression and luck.
 */
export function rollShopRarity(
  waveNumber: number,
  luck: number,
  rng: () => number = Math.random,
): RogueliteRarity {
  const weights = getShopRarityWeights(waveNumber, luck);
  let roll = Math.max(0, Math.min(0.999999, rng()));
  for (let i = 0; i < ROGUELITE_RARITY_ORDER.length; i += 1) {
    roll -= weights[i]!;
    if (roll <= 0) {
      return ROGUELITE_RARITY_ORDER[i]!;
    }
  }
  return 'common';
}

export interface GenerateShopOffersParams {
  readonly waveNumber: number;
  readonly luck: number;
  readonly shopDiscountPct: number;
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly previousOffers?: readonly RogueliteShopOffer[];
  readonly rng?: () => number;
}

function pickFromArray<T>(list: readonly T[], rng: () => number): T | undefined {
  if (list.length === 0) return undefined;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * list.length);
  return list[idx];
}

function rollModuleOffer(
  slotIndex: number,
  waveNumber: number,
  luck: number,
  shopDiscountPct: number,
  rng: () => number,
): RogueliteShopOffer {
  const rarity = rollShopRarity(waveNumber, luck, rng);
  // Early waves (1–3) cap module shop offers at Tier 2 so progression stays smooth
  const maxAllowedTier: RogueliteModuleTier =
    waveNumber <= 3 ? 2 : waveNumber <= 8 ? 3 : ROGUELITE_MAX_MODULE_TIER;
  const rawTier = ROGUELITE_RARITY_META[rarity].tier;
  const tier = Math.min(rawTier, maxAllowedTier) as RogueliteModuleTier;
  const mod = pickFromArray(ROGUELITE_AUTO_MODULES, rng) ?? ROGUELITE_AUTO_MODULES[0]!;
  const spec = mod.tiers[tier];
  return {
    slotIndex,
    offerType: 'module',
    refId: mod.id,
    rarity: spec.rarity,
    tier,
    price: computeOfferPrice(spec.basePrice, waveNumber, shopDiscountPct),
    locked: false,
    purchased: false,
  };
}

function rollItemOffer(
  slotIndex: number,
  waveNumber: number,
  luck: number,
  shopDiscountPct: number,
  ownedItems: Readonly<Record<string, number>>,
  usedItemIds: ReadonlySet<string>,
  rng: () => number,
): RogueliteShopOffer | null {
  const available = ROGUELITE_SHOP_ITEMS.filter((item) => {
    const owned = ownedItems[item.id] ?? 0;
    return owned < item.maxStacks && !usedItemIds.has(item.id);
  });
  if (available.length === 0) return null;

  const targetRarity = rollShopRarity(waveNumber, luck, rng);
  const sameRarity = available.filter((item) => item.rarity === targetRarity);
  const pool = sameRarity.length > 0 ? sameRarity : available;
  const picked = pickFromArray(pool, rng) ?? pool[0]!;

  return {
    slotIndex,
    offerType: 'item',
    refId: picked.id,
    rarity: picked.rarity,
    price: computeOfferPrice(picked.basePrice, waveNumber, shopDiscountPct),
    locked: false,
    purchased: false,
  };
}

/**
 * Generates a 4-slot shop shelf while preserving any locked, unpurchased offers
 * from `previousOffers`. Guarantees at least 1 auto-module slot when unlocked slots allow.
 */
export function generateShopOffers(params: GenerateShopOffersParams): RogueliteShopOffer[] {
  const rng = params.rng ?? Math.random;
  const result: Array<RogueliteShopOffer | null> = Array.from(
    { length: ROGUELITE_SHOP_SLOT_COUNT },
    () => null,
  );
  const usedItemIds = new Set<string>();
  let hasModuleOffer = false;

  // Preserve locked & unpurchased slots from previous shelf
  if (params.previousOffers) {
    for (const prev of params.previousOffers) {
      if (
        prev.slotIndex >= 0 &&
        prev.slotIndex < ROGUELITE_SHOP_SLOT_COUNT &&
        prev.locked &&
        !prev.purchased
      ) {
        result[prev.slotIndex] = { ...prev };
        if (prev.offerType === 'item') {
          usedItemIds.add(prev.refId);
        } else {
          hasModuleOffer = true;
        }
      }
    }
  }

  for (let slotIndex = 0; slotIndex < ROGUELITE_SHOP_SLOT_COUNT; slotIndex += 1) {
    if (result[slotIndex] !== null) continue;

    // Ensure at least 1 module appears in slot 0 (or first unlocked slot) if none locked
    const shouldOfferModule = !hasModuleOffer ? true : rng() < 0.35;

    if (shouldOfferModule) {
      result[slotIndex] = rollModuleOffer(
        slotIndex,
        params.waveNumber,
        params.luck,
        params.shopDiscountPct,
        rng,
      );
      hasModuleOffer = true;
    } else {
      const itemOffer = rollItemOffer(
        slotIndex,
        params.waveNumber,
        params.luck,
        params.shopDiscountPct,
        params.ownedItems,
        usedItemIds,
        rng,
      );
      if (itemOffer) {
        usedItemIds.add(itemOffer.refId);
        result[slotIndex] = itemOffer;
      } else {
        result[slotIndex] = rollModuleOffer(
          slotIndex,
          params.waveNumber,
          params.luck,
          params.shopDiscountPct,
          rng,
        );
        hasModuleOffer = true;
      }
    }
  }

  return result as RogueliteShopOffer[];
}

/**
 * Toggles the `locked` flag on a single unpurchased shop slot.
 */
export function toggleShopSlotLock(
  offers: readonly RogueliteShopOffer[],
  slotIndex: number,
): RogueliteShopOffer[] {
  return offers.map((offer) => {
    if (offer.slotIndex !== slotIndex || offer.purchased) return offer;
    return { ...offer, locked: !offer.locked };
  });
}

/**
 * Finds the first pair of equipped modules matching `moduleId` and `tier` (< max tier).
 */
export function findMergeableModulePair(
  modules: readonly RogueliteEquippedModule[],
  moduleId: RogueliteAutoModuleId,
  tier: RogueliteModuleTier,
): [number, number] | null {
  if (tier >= ROGUELITE_MAX_MODULE_TIER) return null;
  let firstIdx = -1;
  for (let i = 0; i < modules.length; i += 1) {
    const mod = modules[i]!;
    if (mod.moduleId === moduleId && mod.tier === tier) {
      if (firstIdx === -1) {
        firstIdx = i;
      } else {
        return [firstIdx, i];
      }
    }
  }
  return null;
}

export interface MergeModulesResult {
  readonly ok: boolean;
  readonly reason?: 'invalid_index' | 'same_index' | 'mismatch' | 'max_tier';
  readonly modules: RogueliteEquippedModule[];
  readonly mergedModule?: RogueliteEquippedModule;
}

/**
 * Manually merges two equipped modules of the same ID and same tier (< 4) into one tier+1 module.
 */
export function mergeTwoModules(
  modules: readonly RogueliteEquippedModule[],
  indexA: number,
  indexB: number,
): MergeModulesResult {
  if (indexA === indexB) {
    return { ok: false, reason: 'same_index', modules: [...modules] };
  }
  if (indexA < 0 || indexB < 0 || indexA >= modules.length || indexB >= modules.length) {
    return { ok: false, reason: 'invalid_index', modules: [...modules] };
  }
  const modA = modules[indexA]!;
  const modB = modules[indexB]!;
  if (modA.moduleId !== modB.moduleId || modA.tier !== modB.tier) {
    return { ok: false, reason: 'mismatch', modules: [...modules] };
  }
  if (modA.tier >= ROGUELITE_MAX_MODULE_TIER) {
    return { ok: false, reason: 'max_tier', modules: [...modules] };
  }

  const keepIdx = Math.min(indexA, indexB);
  const removeIdx = Math.max(indexA, indexB);
  const upgraded: RogueliteEquippedModule = {
    instanceId: modA.instanceId,
    moduleId: modA.moduleId,
    tier: (modA.tier + 1) as RogueliteModuleTier,
  };

  const next = modules.filter((_, idx) => idx !== removeIdx);
  next[keepIdx] = upgraded;

  return {
    ok: true,
    modules: next,
    mergedModule: upgraded,
  };
}

export interface AutoMergeResult {
  readonly modules: RogueliteEquippedModule[];
  readonly mergeCount: number;
}

/**
 * Repeatedly merges any pair of identical moduleId + tier (< 4) modules until no merge pairs remain.
 */
export function autoMergeModules(modules: readonly RogueliteEquippedModule[]): AutoMergeResult {
  let current = [...modules];
  let mergeCount = 0;

  let mergedInPass = true;
  while (mergedInPass) {
    mergedInPass = false;
    for (let i = 0; i < current.length; i += 1) {
      const mod = current[i]!;
      const pair = findMergeableModulePair(current, mod.moduleId, mod.tier);
      if (pair) {
        const res = mergeTwoModules(current, pair[0], pair[1]);
        if (res.ok) {
          current = res.modules;
          mergeCount += 1;
          mergedInPass = true;
          break;
        }
      }
    }
  }

  return { modules: current, mergeCount };
}

export interface BuyShopOfferParams {
  readonly offers: readonly RogueliteShopOffer[];
  readonly slotIndex: number;
  readonly gold: number;
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  /** When true (default), buying a module automatically triggers cascading 2-into-1 merges. */
  readonly autoMerge?: boolean;
  /** Optional custom instanceId generator for newly acquired modules. */
  readonly nextInstanceId?: () => string;
}

export interface BuyShopOfferResult {
  readonly ok: boolean;
  readonly reason?:
    | 'invalid_slot'
    | 'already_purchased'
    | 'insufficient_gold'
    | 'max_stacks'
    | 'module_slots_full'
    | 'invalid_offer';
  readonly gold: number;
  readonly offers: RogueliteShopOffer[];
  readonly ownedItems: Record<string, number>;
  readonly equippedModules: RogueliteEquippedModule[];
  readonly mergeCount: number;
}

/**
 * Purchases a single shop offer (item or module), applying gold deduction,
 * stack cap validation, module slot capacity, and optional 2-into-1 auto-merging.
 */
export function buyShopOffer(params: BuyShopOfferParams): BuyShopOfferResult {
  const baseFail = (reason: NonNullable<BuyShopOfferResult['reason']>): BuyShopOfferResult => ({
    ok: false,
    reason,
    gold: params.gold,
    offers: [...params.offers],
    ownedItems: { ...params.ownedItems },
    equippedModules: [...params.equippedModules],
    mergeCount: 0,
  });

  const offer = params.offers.find((o) => o.slotIndex === params.slotIndex);
  if (!offer) return baseFail('invalid_slot');
  if (offer.purchased) return baseFail('already_purchased');
  if (params.gold < offer.price) return baseFail('insufficient_gold');

  const nextOwnedItems: Record<string, number> = { ...params.ownedItems };
  let nextModules: RogueliteEquippedModule[] = [...params.equippedModules];
  let mergeCount = 0;

  if (offer.offerType === 'item') {
    const def = getRogueliteShopItemDef(offer.refId);
    if (!def) return baseFail('invalid_offer');
    const currentStacks = nextOwnedItems[def.id] ?? 0;
    if (currentStacks >= def.maxStacks) return baseFail('max_stacks');
    nextOwnedItems[def.id] = currentStacks + 1;
  } else {
    const def = getRogueliteAutoModuleDef(offer.refId);
    if (!def) return baseFail('invalid_offer');
    const tier: RogueliteModuleTier = offer.tier ?? 1;
    const shouldAutoMerge = params.autoMerge ?? true;

    const canMergeWithExisting =
      tier < ROGUELITE_MAX_MODULE_TIER &&
      nextModules.some((m) => m.moduleId === def.id && m.tier === tier);

    if (
      nextModules.length >= ROGUELITE_MAX_MODULE_SLOTS &&
      !(shouldAutoMerge && canMergeWithExisting)
    ) {
      return baseFail('module_slots_full');
    }

    const instanceId = params.nextInstanceId
      ? params.nextInstanceId()
      : `${def.id}_${tier}_${nextModules.length + 1}`;
    nextModules.push({
      instanceId,
      moduleId: def.id,
      tier,
    });

    if (shouldAutoMerge) {
      const merged = autoMergeModules(nextModules);
      nextModules = merged.modules;
      mergeCount = merged.mergeCount;
    }
  }

  const nextOffers = params.offers.map((o) =>
    o.slotIndex === params.slotIndex ? { ...o, purchased: true, locked: false } : o,
  );

  return {
    ok: true,
    gold: params.gold - offer.price,
    offers: nextOffers,
    ownedItems: nextOwnedItems,
    equippedModules: nextModules,
    mergeCount,
  };
}

export interface SellModuleParams {
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly moduleIndex: number;
  readonly gold: number;
  readonly waveNumber: number;
}

export interface SellModuleResult {
  readonly ok: boolean;
  readonly reason?: 'invalid_index';
  readonly gold: number;
  readonly refundGold: number;
  readonly equippedModules: RogueliteEquippedModule[];
}

/**
 * Sells an equipped auto module at `moduleIndex` for 50% of its wave-adjusted market price.
 */
export function sellEquippedModule(params: SellModuleParams): SellModuleResult {
  if (params.moduleIndex < 0 || params.moduleIndex >= params.equippedModules.length) {
    return {
      ok: false,
      reason: 'invalid_index',
      gold: params.gold,
      refundGold: 0,
      equippedModules: [...params.equippedModules],
    };
  }
  const target = params.equippedModules[params.moduleIndex]!;
  const refundGold = computeModuleSellRefund(target.moduleId, target.tier, params.waveNumber);
  const nextModules = params.equippedModules.filter((_, idx) => idx !== params.moduleIndex);
  return {
    ok: true,
    gold: params.gold + refundGold,
    refundGold,
    equippedModules: nextModules,
  };
}

export interface LeftoverBountyResult {
  /** Extra bonus gold paid out on this wave from the existing bounty pool. */
  readonly payoutGold: number;
  /** Remaining bounty pool carried into the next wave (existing remainder + newly banked scraps). */
  readonly nextPool: number;
  /** Newly banked uncollected gold added to the pool for the next wave. */
  readonly newlyBanked: number;
}

/**
 * Leftover Bounty Pool ("残羹赏金池"):
 * - Uncollected coins left on the arena floor when a wave ends are banked into `nextPool`.
 * - Gold collected during the current wave draws 1:1 (or 1.5x with `bounty_pool_boost`) bonus payout
 *   from the `existingPool` banked in previous waves, up to `existingPool`.
 */
export function computeLeftoverBountyPayout(params: {
  readonly collectedGoldThisWave: number;
  readonly uncollectedGoldThisWave: number;
  readonly existingPool: number;
  readonly hasBountyBoost?: boolean;
}): LeftoverBountyResult {
  const collected = Math.max(
    0,
    Math.floor(Number.isFinite(params.collectedGoldThisWave) ? params.collectedGoldThisWave : 0),
  );
  const uncollected = Math.max(
    0,
    Math.floor(
      Number.isFinite(params.uncollectedGoldThisWave) ? params.uncollectedGoldThisWave : 0,
    ),
  );
  const pool = Math.max(
    0,
    Math.floor(Number.isFinite(params.existingPool) ? params.existingPool : 0),
  );

  const drawnFromPool = Math.min(pool, collected);
  const mult = params.hasBountyBoost
    ? ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT
    : ROGUELITE_LEFTOVER_BOUNTY_BASE_MULT;
  const payoutGold = Math.round(drawnFromPool * mult);
  const remainingOldPool = pool - drawnFromPool;

  const newlyBanked = Math.round(uncollected * mult);
  const nextPool = remainingOldPool + newlyBanked;

  return {
    payoutGold,
    nextPool,
    newlyBanked,
  };
}
