/**
 * Pure-function shop, merging, and leftover bounty pool logic for Roguelite mode ("Hearth Trial").
 * All probabilistic helpers accept an injectable `rng` for deterministic unit testing.
 * Zero React dependencies.
 */
import {
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWeaponModsForRun,
  ROGUELITE_AUTO_MODULES,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_META,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteCombatStyle,
  type RogueliteEquippedModule,
  type RogueliteModuleTier,
  type RogueliteRarity,
  type RogueliteShopOffer,
} from '@/data/roguelite';
import type { WeaponId } from '@/data/weapons';
import { ROGUELITE_STAT_CAPS } from './rogueliteStats';

export const ROGUELITE_SHOP_SLOT_COUNT = 4;
export const ROGUELITE_BASE_REROLL_COST = 6;
export const ROGUELITE_REROLL_COST_WAVE_STEP = 1.5;
export const ROGUELITE_REROLL_COST_INCREMENT = 5;
export const ROGUELITE_REROLL_WAVE_INCREMENT_DIVISOR = 4;
export const ROGUELITE_PRICE_WAVE_SCALING = 0.086;
export const ROGUELITE_PRICE_LATE_WAVE_THRESHOLD = 10;
export const ROGUELITE_PRICE_LATE_WAVE_ACCELERATION = 0.024;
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
    ROGUELITE_BASE_REROLL_COST + Math.floor((wave - 1) * ROGUELITE_REROLL_COST_WAVE_STEP);
  const incrementForWave =
    ROGUELITE_REROLL_COST_INCREMENT + Math.floor(wave / ROGUELITE_REROLL_WAVE_INCREMENT_DIVISOR);
  return baseForWave + safeRerolls * incrementForWave;
}

export const ROGUELITE_LEVELUP_REROLL_MIN_COST = 4;
export const ROGUELITE_LEVELUP_REROLL_BASE = 3;
export const ROGUELITE_LEVELUP_REROLL_WAVE_FACTOR = 1.2;
export const ROGUELITE_LEVELUP_REROLL_INCREMENT = 3;

/**
 * Computes incremental Umami Gold cost to reroll the 3-choice level-up cards.
 */
export function computeLevelUpRerollCost(waveNumber: number, rerollCount: number): number {
  const safeRerolls = Math.max(0, Math.floor(Number.isFinite(rerollCount) ? rerollCount : 0));
  const wave = clampWave(waveNumber);
  const base = Math.max(
    ROGUELITE_LEVELUP_REROLL_MIN_COST,
    Math.round(ROGUELITE_LEVELUP_REROLL_BASE + wave * ROGUELITE_LEVELUP_REROLL_WAVE_FACTOR),
  );
  return base + safeRerolls * ROGUELITE_LEVELUP_REROLL_INCREMENT;
}

/**
 * Computes final offer price scaled by wave number (with mild post-wave-10 inflation)
 * and discounted by `shopDiscountPct`.
 */
export function computeOfferPrice(
  basePrice: number,
  waveNumber: number,
  shopDiscountPct = 0,
): number {
  const wave = clampWave(waveNumber);
  const waveMult =
    1 +
    (wave - 1) * ROGUELITE_PRICE_WAVE_SCALING +
    Math.max(0, wave - ROGUELITE_PRICE_LATE_WAVE_THRESHOLD) *
      ROGUELITE_PRICE_LATE_WAVE_ACCELERATION;
  const safeDiscount = Number.isFinite(shopDiscountPct)
    ? Math.max(
        ROGUELITE_STAT_CAPS.minShopDiscountPct,
        Math.min(ROGUELITE_STAT_CAPS.maxShopDiscountPct, shopDiscountPct),
      )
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

/** First wave at which Mythic offers may appear in the Roguelite shop. */
export const ROGUELITE_SHOP_MYTHIC_MIN_WAVE = 8;

/** Soft-cap decay multipliers applied to Mythic shop odds by owned Mythic count (0, 1, 2, 3+). */
export const ROGUELITE_MYTHIC_SHOP_SOFT_CAP: readonly [number, number, number, number] = [
  1.0, 0.38, 0.1, 0.02,
] as const;

/**
 * Counts all Mythic assets currently owned in a Roguelite run:
 * - Mythic shop/Boss relics (sum of stacks)
 * - Mythic weapon modifications
 * - Tier 5 Mythic off-hand auto modules
 */
export function countOwnedMythics(
  ownedItems: Readonly<Record<string, number>>,
  equippedModules: readonly RogueliteEquippedModule[],
  weaponModIds: readonly string[],
): number {
  let total = 0;
  for (const [itemId, count] of Object.entries(ownedItems)) {
    if (!Number.isFinite(count) || count <= 0) continue;
    const def = getRogueliteShopItemDef(itemId);
    if (def?.rarity === 'mythic') {
      total += Math.floor(count);
    }
  }
  for (const mod of equippedModules) {
    if (mod.tier >= 5) {
      total += 1;
    }
  }
  total += weaponModIds.length;
  return total;
}

/**
 * Returns the soft-cap decay multiplier for Mythic shop rolls given `ownedMythicCount`.
 */
export function getMythicShopSoftCapMult(ownedMythicCount: number): number {
  const safeCount = Math.max(
    0,
    Math.floor(Number.isFinite(ownedMythicCount) ? ownedMythicCount : 0),
  );
  if (safeCount === 0) return ROGUELITE_MYTHIC_SHOP_SOFT_CAP[0];
  if (safeCount === 1) return ROGUELITE_MYTHIC_SHOP_SOFT_CAP[1];
  if (safeCount === 2) return ROGUELITE_MYTHIC_SHOP_SOFT_CAP[2];
  return ROGUELITE_MYTHIC_SHOP_SOFT_CAP[3];
}

/**
 * Computes rarity weights [common, uncommon, rare, epic, mythic] for a given wave, luck,
 * and owned Mythic count (with soft-cap decay to keep expected Mythics/run <= 2).
 */
export function getShopRarityWeights(
  waveNumber: number,
  luck: number,
  ownedMythicCount = 0,
  allowMythic = true,
): readonly [number, number, number, number, number] {
  const wave = clampWave(waveNumber);
  const safeLuck = Number.isFinite(luck) ? luck : 0;
  const progress = (wave - 1) / Math.max(1, ROGUELITE_TOTAL_WAVES - 1); // 0..1
  const luckFactor = Math.max(-0.4, Math.min(1.2, safeLuck / 100));

  let mythicWeight = 0;
  if (allowMythic && wave >= ROGUELITE_SHOP_MYTHIC_MIN_WAVE) {
    const lateProgress =
      (wave - ROGUELITE_SHOP_MYTHIC_MIN_WAVE) /
      Math.max(1, ROGUELITE_TOTAL_WAVES - ROGUELITE_SHOP_MYTHIC_MIN_WAVE);
    const baseMythic = Math.max(
      0.005,
      Math.min(0.032, 0.005 + lateProgress * 0.016 + Math.max(0, luckFactor) * 0.008),
    );
    mythicWeight = baseMythic * getMythicShopSoftCapMult(ownedMythicCount);
  }

  const epicWeight = Math.max(0.01, Math.min(0.32, 0.01 + progress * 0.16 + luckFactor * 0.14));
  const rareWeight = Math.max(0.04, Math.min(0.38, 0.06 + progress * 0.2 + luckFactor * 0.12));
  const uncommonWeight = Math.max(0.18, Math.min(0.45, 0.22 + progress * 0.14 + luckFactor * 0.08));
  const commonWeight = Math.max(0.1, 1 - mythicWeight - epicWeight - rareWeight - uncommonWeight);

  const total = commonWeight + uncommonWeight + rareWeight + epicWeight + mythicWeight;
  return [
    commonWeight / total,
    uncommonWeight / total,
    rareWeight / total,
    epicWeight / total,
    mythicWeight / total,
  ] as const;
}

/**
 * Rolls a shop rarity according to wave progression, luck, and owned Mythic soft-cap.
 */
export function rollShopRarity(
  waveNumber: number,
  luck: number,
  rng: () => number = Math.random,
  ownedMythicCount = 0,
  allowMythic = true,
): RogueliteRarity {
  const weights = getShopRarityWeights(waveNumber, luck, ownedMythicCount, allowMythic);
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
  readonly weaponModIds?: readonly string[];
  readonly ownedMythicCount?: number;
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
  ownedMythicCount: number,
  allowMythic: boolean,
  rng: () => number,
): RogueliteShopOffer {
  const rarity = rollShopRarity(waveNumber, luck, rng, ownedMythicCount, allowMythic);
  // Early/mid waves cap module shop offers so progression stays smooth (T5 shop offers unlock at wave 13+)
  const maxAllowedTier: RogueliteModuleTier =
    waveNumber <= 3 ? 2 : waveNumber <= 8 ? 3 : waveNumber <= 12 ? 4 : ROGUELITE_MAX_MODULE_TIER;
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
  ownedMythicCount: number,
  allowMythic: boolean,
  rng: () => number,
): RogueliteShopOffer | null {
  const available = ROGUELITE_SHOP_ITEMS.filter((item) => {
    const owned = ownedItems[item.id] ?? 0;
    if (owned >= item.maxStacks || usedItemIds.has(item.id)) return false;
    if (!allowMythic && item.rarity === 'mythic') return false;
    return true;
  });
  if (available.length === 0) return null;

  const targetRarity = rollShopRarity(waveNumber, luck, rng, ownedMythicCount, allowMythic);
  const sameRarity = available.filter((item) => item.rarity === targetRarity);
  const nonMythicFallback = available.filter((item) => item.rarity !== 'mythic');
  const pool =
    sameRarity.length > 0
      ? sameRarity
      : targetRarity !== 'mythic' && nonMythicFallback.length > 0
        ? nonMythicFallback
        : available;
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
 * from `previousOffers`. Guarantees at least 1 auto-module slot when unlocked slots allow,
 * and caps Mythic offers at most 1 per shelf generation.
 */
export function generateShopOffers(params: GenerateShopOffersParams): RogueliteShopOffer[] {
  const rng = params.rng ?? Math.random;
  const ownedMythicCount =
    params.ownedMythicCount ??
    countOwnedMythics(params.ownedItems, params.equippedModules, params.weaponModIds ?? []);
  const result: Array<RogueliteShopOffer | null> = Array.from(
    { length: ROGUELITE_SHOP_SLOT_COUNT },
    () => null,
  );
  const usedItemIds = new Set<string>();
  let hasModuleOffer = false;
  let hasMythicOnShelf = false;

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
        if (prev.rarity === 'mythic') {
          hasMythicOnShelf = true;
        }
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
    const allowMythic = !hasMythicOnShelf;

    if (shouldOfferModule) {
      const offer = rollModuleOffer(
        slotIndex,
        params.waveNumber,
        params.luck,
        params.shopDiscountPct,
        ownedMythicCount,
        allowMythic,
        rng,
      );
      result[slotIndex] = offer;
      hasModuleOffer = true;
      if (offer.rarity === 'mythic') hasMythicOnShelf = true;
    } else {
      const itemOffer = rollItemOffer(
        slotIndex,
        params.waveNumber,
        params.luck,
        params.shopDiscountPct,
        params.ownedItems,
        usedItemIds,
        ownedMythicCount,
        allowMythic,
        rng,
      );
      if (itemOffer) {
        usedItemIds.add(itemOffer.refId);
        result[slotIndex] = itemOffer;
        if (itemOffer.rarity === 'mythic') hasMythicOnShelf = true;
      } else {
        const modOffer = rollModuleOffer(
          slotIndex,
          params.waveNumber,
          params.luck,
          params.shopDiscountPct,
          ownedMythicCount,
          allowMythic,
          rng,
        );
        result[slotIndex] = modOffer;
        hasModuleOffer = true;
        if (modOffer.rarity === 'mythic') hasMythicOnShelf = true;
      }
    }
  }

  return result as RogueliteShopOffer[];
}

export interface BossKillRewardRoll {
  readonly rewardKind: 'item' | 'weapon_mod';
  readonly itemId: string | null;
  readonly weaponModId: string | null;
  readonly rarity: RogueliteRarity;
  readonly isMythicDrop: boolean;
}

/**
 * Computes the probability that a Boss kill chest upgrades into a Mythic drop,
 * incorporating progressive pity when the player still has 0 Mythics and strong
 * soft-cap suppression once the player reaches 2+ Mythics.
 */
export function computeBossMythicDropChance(
  stageIndex: number,
  ownedMythicCount: number,
  bossesSinceLastMythic: number,
): number {
  const safeOwned = Math.max(0, Math.floor(ownedMythicCount));
  const safePity = Math.max(0, Math.floor(bossesSinceLastMythic));
  const safeStage = Math.max(1, Math.min(8, Math.floor(stageIndex)));
  if (safeOwned === 0) {
    return Math.min(1, 0.18 + safePity * 0.24);
  }
  if (safeOwned === 1) {
    return Math.min(0.18, 0.11 + Math.max(0, safeStage - 3) * 0.014);
  }
  if (safeOwned === 2) {
    return 0.03;
  }
  return 0.008;
}

/**
 * Dual-track Boss loot chest roll (never drops `common`):
 * - Track A (Mythic): rolled with pity + soft-cap. Prioritizes unowned style-matching Mythic
 *   Weapon Mods (75% on 1st Mythic, 50% on subsequent) and otherwise rolls unowned Mythic relics.
 * - Track B (Standard): weighted across `uncommon` / `rare` / `epic` scaling up with `stageIndex`.
 */
export function rollBossKillReward(params: {
  readonly stageIndex: number;
  readonly weaponId: WeaponId;
  readonly combatStyle: RogueliteCombatStyle;
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly weaponModIds: readonly string[];
  readonly bossesSinceLastMythic: number;
  readonly rng?: () => number;
}): BossKillRewardRoll {
  const rng = params.rng ?? Math.random;
  const ownedMythicCount = countOwnedMythics(
    params.ownedItems,
    params.equippedModules,
    params.weaponModIds,
  );
  const mythicChance = computeBossMythicDropChance(
    params.stageIndex,
    ownedMythicCount,
    params.bossesSinceLastMythic,
  );

  const unownedWeaponMods = getRogueliteWeaponModsForRun(
    params.weaponId,
    params.combatStyle,
  ).filter((mod) => !params.weaponModIds.includes(mod.id));
  const unownedMythicItems = ROGUELITE_SHOP_ITEMS.filter(
    (item) => item.rarity === 'mythic' && (params.ownedItems[item.id] ?? 0) < item.maxStacks,
  );

  if ((unownedWeaponMods.length > 0 || unownedMythicItems.length > 0) && rng() < mythicChance) {
    const preferWeaponModChance = ownedMythicCount === 0 ? 0.75 : 0.5;
    const pickWeaponMod =
      unownedWeaponMods.length > 0 &&
      (unownedMythicItems.length === 0 || rng() < preferWeaponModChance);
    if (pickWeaponMod) {
      const mod = pickFromArray(unownedWeaponMods, rng) ?? unownedWeaponMods[0]!;
      return {
        rewardKind: 'weapon_mod',
        itemId: null,
        weaponModId: mod.id,
        rarity: mod.rarity,
        isMythicDrop: true,
      };
    }
    const item = pickFromArray(unownedMythicItems, rng) ?? unownedMythicItems[0]!;
    return {
      rewardKind: 'item',
      itemId: item.id,
      weaponModId: null,
      rarity: item.rarity,
      isMythicDrop: true,
    };
  }

  // Standard Boss loot track: strictly uncommon / rare / epic (never common)
  const standardEligible = ROGUELITE_SHOP_ITEMS.filter(
    (item) =>
      item.rarity !== 'common' &&
      item.rarity !== 'mythic' &&
      (params.ownedItems[item.id] ?? 0) < item.maxStacks,
  );
  if (standardEligible.length === 0) {
    return {
      rewardKind: 'item',
      itemId: null,
      weaponModId: null,
      rarity: 'rare',
      isMythicDrop: false,
    };
  }

  const stage = Math.max(1, Math.min(8, Math.floor(params.stageIndex)));
  const epicProb = stage <= 2 ? 0.12 : stage <= 5 ? 0.24 : 0.4;
  const rareProb = stage <= 2 ? 0.36 : stage <= 5 ? 0.46 : 0.44;
  const r = rng();
  const targetRarity: RogueliteRarity =
    r < epicProb ? 'epic' : r < epicProb + rareProb ? 'rare' : 'uncommon';
  const sameRarity = standardEligible.filter((item) => item.rarity === targetRarity);
  const pool = sameRarity.length > 0 ? sameRarity : standardEligible;
  const picked = pickFromArray(pool, rng) ?? pool[0]!;
  return {
    rewardKind: 'item',
    itemId: picked.id,
    weaponModId: null,
    rarity: picked.rarity,
    isMythicDrop: false,
  };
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
 * Resolves equipped modules into a fixed-length array of `ROGUELITE_MAX_MODULE_SLOTS` (6) slots.
 * Modules with valid, unoccupied `slotIndex` values keep their exact fixed positions;
 * legacy entries without `slotIndex` (or colliding indices) fill the earliest free slots.
 */
export function resolveEquippedModuleSlots(
  modules: readonly RogueliteEquippedModule[],
): Array<RogueliteEquippedModule | null> {
  const slots: Array<RogueliteEquippedModule | null> = Array.from(
    { length: ROGUELITE_MAX_MODULE_SLOTS },
    () => null,
  );
  const placedInputIndices = new Set<number>();

  // Pass 1: honor explicit valid slotIndex assignments
  for (let i = 0; i < modules.length; i += 1) {
    const mod = modules[i]!;
    const idx = mod.slotIndex;
    if (
      typeof idx === 'number' &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < ROGUELITE_MAX_MODULE_SLOTS &&
      slots[idx] === null
    ) {
      slots[idx] = { ...mod, slotIndex: idx };
      placedInputIndices.add(i);
    }
  }

  // Pass 2: place any legacy / unindexed entries into earliest remaining empty slots
  for (let i = 0; i < modules.length; i += 1) {
    if (placedInputIndices.has(i)) continue;
    const emptySlot = slots.findIndex((s) => s === null);
    if (emptySlot === -1) break;
    slots[emptySlot] = { ...modules[i]!, slotIndex: emptySlot };
  }

  return slots;
}

function compactSlotsToModules(
  slots: readonly (RogueliteEquippedModule | null)[],
): RogueliteEquippedModule[] {
  const result: RogueliteEquippedModule[] = [];
  for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
    const mod = slots[slotIndex];
    if (mod) {
      result.push({ ...mod, slotIndex });
    }
  }
  return result;
}

function allocateUniqueInstanceId(
  existing: readonly RogueliteEquippedModule[],
  moduleId: RogueliteAutoModuleId,
  tier: RogueliteModuleTier,
  generator?: () => string,
): string {
  const used = new Set(existing.map((m) => m.instanceId));
  if (generator) {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const candidate = generator();
      if (candidate && !used.has(candidate)) {
        return candidate;
      }
    }
  }
  let seq = existing.length + 1;
  let candidate = `${moduleId}_${tier}_${seq}`;
  while (used.has(candidate)) {
    seq += 1;
    candidate = `${moduleId}_${tier}_${seq}`;
  }
  return candidate;
}

/**
 * Finds the first pair of equipped module slot indices (0..5) matching `moduleId` and `tier` (< max tier).
 */
export function findMergeableModulePair(
  modules: readonly RogueliteEquippedModule[],
  moduleId: RogueliteAutoModuleId,
  tier: RogueliteModuleTier,
): [number, number] | null {
  if (tier >= ROGUELITE_MAX_MODULE_TIER) return null;
  const slots = resolveEquippedModuleSlots(modules);
  let firstSlot = -1;
  for (let slotIdx = 0; slotIdx < slots.length; slotIdx += 1) {
    const mod = slots[slotIdx];
    if (mod && mod.moduleId === moduleId && mod.tier === tier) {
      if (firstSlot === -1) {
        firstSlot = slotIdx;
      } else {
        return [firstSlot, slotIdx];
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
 * Manually merges two equipped modules at fixed slot indices `indexA` and `indexB`
 * of the same ID and same tier (< 4) into one tier+1 module at `Math.min(indexA, indexB)`,
 * leaving the other slot empty without shifting other modules.
 */
export function mergeTwoModules(
  modules: readonly RogueliteEquippedModule[],
  indexA: number,
  indexB: number,
): MergeModulesResult {
  if (indexA === indexB) {
    return { ok: false, reason: 'same_index', modules: [...modules] };
  }
  if (
    indexA < 0 ||
    indexB < 0 ||
    indexA >= ROGUELITE_MAX_MODULE_SLOTS ||
    indexB >= ROGUELITE_MAX_MODULE_SLOTS
  ) {
    return { ok: false, reason: 'invalid_index', modules: [...modules] };
  }
  const slots = resolveEquippedModuleSlots(modules);
  const modA = slots[indexA];
  const modB = slots[indexB];
  if (!modA || !modB) {
    return { ok: false, reason: 'invalid_index', modules: [...modules] };
  }
  if (modA.moduleId !== modB.moduleId || modA.tier !== modB.tier) {
    return { ok: false, reason: 'mismatch', modules: [...modules] };
  }
  if (modA.tier >= ROGUELITE_MAX_MODULE_TIER) {
    return { ok: false, reason: 'max_tier', modules: [...modules] };
  }

  const keepSlot = Math.min(indexA, indexB);
  const removeSlot = Math.max(indexA, indexB);
  const keepMod = slots[keepSlot]!;
  const upgraded: RogueliteEquippedModule = {
    instanceId: keepMod.instanceId,
    moduleId: keepMod.moduleId,
    tier: (keepMod.tier + 1) as RogueliteModuleTier,
    slotIndex: keepSlot,
  };

  slots[keepSlot] = upgraded;
  slots[removeSlot] = null;

  return {
    ok: true,
    modules: compactSlotsToModules(slots),
    mergedModule: upgraded,
  };
}

export interface AutoMergeResult {
  readonly modules: RogueliteEquippedModule[];
  readonly mergeCount: number;
}

/**
 * Repeatedly merges any pair of identical moduleId + tier (< 4) modules until no merge pairs remain,
 * preserving fixed slot positions of all surviving modules.
 */
export function autoMergeModules(modules: readonly RogueliteEquippedModule[]): AutoMergeResult {
  let current = compactSlotsToModules(resolveEquippedModuleSlots(modules));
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
 * stack cap validation, fixed 6-slot module placement, and optional 2-into-1 auto-merging.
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
    const slots = resolveEquippedModuleSlots(params.equippedModules);

    const matchSlot =
      shouldAutoMerge && tier < ROGUELITE_MAX_MODULE_TIER
        ? slots.findIndex((m) => m !== null && m.moduleId === def.id && m.tier === tier)
        : -1;

    if (matchSlot >= 0) {
      // Upgrade the matching module in-place at its fixed slot, then cascade any further merges
      const existing = slots[matchSlot]!;
      slots[matchSlot] = {
        ...existing,
        tier: (existing.tier + 1) as RogueliteModuleTier,
        slotIndex: matchSlot,
      };
      const cascaded = autoMergeModules(compactSlotsToModules(slots));
      nextModules = cascaded.modules;
      mergeCount = 1 + cascaded.mergeCount;
    } else {
      const emptySlot = slots.findIndex((m) => m === null);
      if (emptySlot === -1) {
        return baseFail('module_slots_full');
      }
      const existingList = compactSlotsToModules(slots);
      const instanceId = allocateUniqueInstanceId(
        existingList,
        def.id,
        tier,
        params.nextInstanceId,
      );
      slots[emptySlot] = {
        instanceId,
        moduleId: def.id,
        tier,
        slotIndex: emptySlot,
      };
      nextModules = compactSlotsToModules(slots);
      if (shouldAutoMerge) {
        const merged = autoMergeModules(nextModules);
        nextModules = merged.modules;
        mergeCount = merged.mergeCount;
      }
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
  /** Fixed off-hand slot index (0..ROGUELITE_MAX_MODULE_SLOTS - 1) to sell. */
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
 * Sells the equipped auto module at fixed slot `moduleIndex` for 50% of its wave-adjusted
 * market price, vacating that slot without shifting any other equipped modules.
 */
export function sellEquippedModule(params: SellModuleParams): SellModuleResult {
  if (params.moduleIndex < 0 || params.moduleIndex >= ROGUELITE_MAX_MODULE_SLOTS) {
    return {
      ok: false,
      reason: 'invalid_index',
      gold: params.gold,
      refundGold: 0,
      equippedModules: [...params.equippedModules],
    };
  }
  const slots = resolveEquippedModuleSlots(params.equippedModules);
  const target = slots[params.moduleIndex];
  if (!target) {
    return {
      ok: false,
      reason: 'invalid_index',
      gold: params.gold,
      refundGold: 0,
      equippedModules: [...params.equippedModules],
    };
  }
  const refundGold = computeModuleSellRefund(target.moduleId, target.tier, params.waveNumber);
  slots[params.moduleIndex] = null;
  return {
    ok: true,
    gold: params.gold + refundGold,
    refundGold,
    equippedModules: compactSlotsToModules(slots),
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
