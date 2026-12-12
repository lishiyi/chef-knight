/**
 * Pure-function combat stat aggregator for Roguelite mode ("Hearth Trial").
 *
 * Strictly isolated from mainline progression:
 * - NEVER reads mainline skill tree, curios, recipes, or weapon mastery.
 * - Aggregates only: Roguelite base stats + archetype + in-run level-ups +
 *   owned shop items + equipped module passives + weapon mods + hearth blessings.
 */
import {
  type ChefArchetypeId,
  getChefArchetypeDef,
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getWeaponModDef,
  type RogueliteEquippedModule,
  type RogueliteHearthBlessingEntry,
  type RogueliteRunState,
  type RogueliteStatDelta,
} from '@/data/roguelite';

export const ROGUELITE_BASE_STATS = {
  maxHp: 80,
  hpRegenPerSec: 0,
  armor: 0,
  dodgePct: 0,
  baseDamage: 18,
  attackSpeed: 1.6,
  critChancePct: 0.05,
  critDamageMult: 1.5,
  lifestealPct: 0,
  moveSpeed: 230,
  attackRange: 96,
  pickupRadius: 110,
  luck: 0,
  skillCooldownPct: 0,
  summonPowerMult: 1.0,
  shopDiscountPct: 0,
  enemyBulletSpeedMult: 1.0,
} as const;

export const ROGUELITE_STAT_CAPS = {
  minMaxHp: 20,
  minHpRegenPerSec: 0,
  minDodgePct: 0,
  /** Hard 50% dodge ceiling to prevent invulnerability exploits. */
  maxDodgePct: 0.5,
  minCritChancePct: 0,
  maxCritChancePct: 0.85,
  minCritDamageMult: 1.25,
  maxCritDamageMult: 4.0,
  minLifestealPct: 0,
  maxLifestealPct: 0.35,
  minSkillCooldownPct: -0.5,
  maxSkillCooldownPct: 0.6,
  minBaseDamage: 4,
  minDamageMult: 0.35,
  minAttackSpeedMult: 0.4,
  maxAttackSpeedMult: 4.0,
  minMoveSpeedMult: 0.55,
  maxMoveSpeedMult: 2.2,
  minAttackRangeMult: 0.6,
  maxAttackRangeMult: 2.5,
  minPickupRadiusMult: 0.6,
  maxPickupRadiusMult: 3.5,
  minSummonPowerMult: 0.4,
  minShopDiscountPct: -0.3,
  maxShopDiscountPct: 0.5,
  minEnemyBulletSpeedMult: 0.45,
  maxEnemyBulletSpeedMult: 1.5,
  /** Armor hyperbolic curve constant K: reduction = armor / (armor + K). */
  armorCurveK: 25,
  minArmorReduction: -0.5,
  maxArmorReduction: 0.6,
} as const;

export interface RogueliteStatAggregationInput {
  readonly archetypeId?: ChefArchetypeId;
  readonly levelUpStatDeltas?: readonly RogueliteStatDelta[];
  readonly ownedItems?: Readonly<Record<string, number>>;
  readonly equippedModules?: readonly RogueliteEquippedModule[];
  readonly weaponModIds?: readonly string[];
  readonly hearthBlessings?: readonly RogueliteHearthBlessingEntry[];
  readonly extraDeltas?: readonly RogueliteStatDelta[];
}

export interface RogueliteRawStatSums {
  readonly maxHp: number;
  readonly hpRegenPerSec: number;
  readonly armor: number;
  readonly dodgePct: number;
  readonly flatDamage: number;
  readonly damagePct: number;
  readonly attackSpeedPct: number;
  readonly critChancePct: number;
  readonly critDamagePct: number;
  readonly lifestealPct: number;
  readonly moveSpeedPct: number;
  readonly attackRangePct: number;
  readonly pickupRadiusPct: number;
  readonly luck: number;
  readonly skillCooldownPct: number;
  readonly summonPowerPct: number;
  readonly shopDiscountPct: number;
  readonly enemyBulletSpeedPct: number;
}

export interface RogueliteComputedStats {
  readonly maxHp: number;
  readonly hpRegenPerSec: number;
  readonly armor: number;
  /** Fraction of incoming damage mitigated by armor (positive = reduction, negative = vulnerability). */
  readonly armorDamageReduction: number;
  /** Final incoming damage multiplier = 1 - armorDamageReduction. */
  readonly damageTakenMult: number;
  readonly dodgePct: number;
  /** Accumulated flat base damage bonus applied before `damageMult`. */
  readonly flatDamage: number;
  readonly damageMult: number;
  readonly finalDamage: number;
  readonly attackSpeedMult: number;
  readonly attackSpeed: number;
  readonly critChancePct: number;
  readonly critDamageMult: number;
  readonly lifestealPct: number;
  readonly moveSpeedMult: number;
  readonly moveSpeed: number;
  readonly attackRangeMult: number;
  readonly attackRange: number;
  readonly pickupRadiusMult: number;
  readonly pickupRadius: number;
  readonly luck: number;
  readonly skillCooldownPct: number;
  /** Cooldown multiplier = 1 - skillCooldownPct. */
  readonly skillCooldownMult: number;
  readonly summonPowerMult: number;
  readonly shopDiscountPct: number;
  readonly enemyBulletSpeedMult: number;
  readonly activeSpecialEffects: readonly string[];
  readonly rawDeltas: RogueliteRawStatSums;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function finiteOrZero(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Diminishing-returns armor mitigation curve:
 * - For armor >= 0: reduction = armor / (armor + K), clamped to [0, maxArmorReduction].
 * - For armor < 0:  reduction = -(|armor| / (|armor| + K)), clamped to [minArmorReduction, 0].
 */
export function computeArmorDamageReduction(armor: number): number {
  const safeArmor = Number.isFinite(armor) ? armor : 0;
  const k = ROGUELITE_STAT_CAPS.armorCurveK;
  if (safeArmor >= 0) {
    return round4(clamp(safeArmor / (safeArmor + k), 0, ROGUELITE_STAT_CAPS.maxArmorReduction));
  }
  const absArmor = Math.abs(safeArmor);
  return round4(clamp(-(absArmor / (absArmor + k)), ROGUELITE_STAT_CAPS.minArmorReduction, 0));
}

interface MutableStatSums {
  maxHp: number;
  hpRegenPerSec: number;
  armor: number;
  dodgePct: number;
  flatDamage: number;
  damagePct: number;
  attackSpeedPct: number;
  critChancePct: number;
  critDamagePct: number;
  lifestealPct: number;
  moveSpeedPct: number;
  attackRangePct: number;
  pickupRadiusPct: number;
  luck: number;
  skillCooldownPct: number;
  summonPowerPct: number;
  shopDiscountPct: number;
  enemyBulletSpeedPct: number;
}

function createZeroSums(): MutableStatSums {
  return {
    maxHp: 0,
    hpRegenPerSec: 0,
    armor: 0,
    dodgePct: 0,
    flatDamage: 0,
    damagePct: 0,
    attackSpeedPct: 0,
    critChancePct: 0,
    critDamagePct: 0,
    lifestealPct: 0,
    moveSpeedPct: 0,
    attackRangePct: 0,
    pickupRadiusPct: 0,
    luck: 0,
    skillCooldownPct: 0,
    summonPowerPct: 0,
    shopDiscountPct: 0,
    enemyBulletSpeedPct: 0,
  };
}

function applyDelta(sums: MutableStatSums, delta: RogueliteStatDelta | undefined, mult = 1): void {
  if (!delta || mult <= 0) return;
  sums.maxHp += finiteOrZero(delta.maxHp) * mult;
  sums.hpRegenPerSec += finiteOrZero(delta.hpRegenPerSec) * mult;
  sums.armor += finiteOrZero(delta.armor) * mult;
  sums.dodgePct += finiteOrZero(delta.dodgePct) * mult;
  sums.flatDamage += finiteOrZero(delta.flatDamage) * mult;
  sums.damagePct += finiteOrZero(delta.damagePct) * mult;
  sums.attackSpeedPct += finiteOrZero(delta.attackSpeedPct) * mult;
  sums.critChancePct += finiteOrZero(delta.critChancePct) * mult;
  sums.critDamagePct += finiteOrZero(delta.critDamagePct) * mult;
  sums.lifestealPct += finiteOrZero(delta.lifestealPct) * mult;
  sums.moveSpeedPct += finiteOrZero(delta.moveSpeedPct) * mult;
  sums.attackRangePct += finiteOrZero(delta.attackRangePct) * mult;
  sums.pickupRadiusPct += finiteOrZero(delta.pickupRadiusPct) * mult;
  sums.luck += finiteOrZero(delta.luck) * mult;
  sums.skillCooldownPct += finiteOrZero(delta.skillCooldownPct) * mult;
  sums.summonPowerPct += finiteOrZero(delta.summonPowerPct) * mult;
  sums.shopDiscountPct += finiteOrZero(delta.shopDiscountPct) * mult;
  sums.enemyBulletSpeedPct += finiteOrZero(delta.enemyBulletSpeedPct) * mult;
}

/**
 * Pure aggregator computing final clamped combat stats from run-local build sources.
 */
export function computeRogueliteStats(
  input: RogueliteStatAggregationInput,
): RogueliteComputedStats {
  const sums = createZeroSums();
  const specialEffects = new Set<string>();

  // 1. Chef archetype starting delta
  const archetype = getChefArchetypeDef(input.archetypeId);
  applyDelta(sums, archetype.startingStatDelta, 1);

  // 2. In-run level-up deltas
  if (input.levelUpStatDeltas) {
    for (const delta of input.levelUpStatDeltas) {
      applyDelta(sums, delta, 1);
    }
  }

  // 3. Owned run-only shop items
  if (input.ownedItems) {
    for (const [itemId, rawCount] of Object.entries(input.ownedItems)) {
      const def = getRogueliteShopItemDef(itemId);
      if (!def) continue;
      const count = Math.max(0, Math.min(def.maxStacks, Math.floor(finiteOrZero(rawCount))));
      if (count <= 0) continue;
      applyDelta(sums, def.statDelta, count);
      if (def.specialEffectId) {
        specialEffects.add(def.specialEffectId);
      }
    }
  }

  // 4. Equipped off-hand auto module passive deltas
  if (input.equippedModules) {
    for (const mod of input.equippedModules) {
      const def = getRogueliteAutoModuleDef(mod.moduleId);
      if (!def) continue;
      const spec = def.tiers[mod.tier];
      if (spec?.statDelta) {
        applyDelta(sums, spec.statDelta, 1);
      }
    }
  }

  // 5. Exclusive weapon modifications
  if (input.weaponModIds) {
    const seenMods = new Set<string>();
    for (const modId of input.weaponModIds) {
      if (seenMods.has(modId)) continue;
      const mod = getWeaponModDef(modId);
      if (!mod) continue;
      seenMods.add(modId);
      applyDelta(sums, mod.statDelta, 1);
      specialEffects.add(mod.specialEffectId);
    }
  }

  // 6. Hearth Blessings acquired at Boss clear
  if (input.hearthBlessings) {
    for (const blessing of input.hearthBlessings) {
      applyDelta(sums, blessing.statDelta, 1);
    }
  }

  // 7. Optional ad-hoc / temporary deltas
  if (input.extraDeltas) {
    for (const delta of input.extraDeltas) {
      applyDelta(sums, delta, 1);
    }
  }

  const maxHp = Math.max(
    ROGUELITE_STAT_CAPS.minMaxHp,
    Math.round(ROGUELITE_BASE_STATS.maxHp + sums.maxHp),
  );
  const hpRegenPerSec = round4(
    Math.max(
      ROGUELITE_STAT_CAPS.minHpRegenPerSec,
      ROGUELITE_BASE_STATS.hpRegenPerSec + sums.hpRegenPerSec,
    ),
  );
  const armor = round4(ROGUELITE_BASE_STATS.armor + sums.armor);
  const armorDamageReduction = computeArmorDamageReduction(armor);
  const damageTakenMult = round4(1 - armorDamageReduction);

  const dodgePct = round4(
    clamp(
      ROGUELITE_BASE_STATS.dodgePct + sums.dodgePct,
      ROGUELITE_STAT_CAPS.minDodgePct,
      ROGUELITE_STAT_CAPS.maxDodgePct,
    ),
  );

  const flatDamage = round4(sums.flatDamage);
  const effectiveBaseDamage = Math.max(
    ROGUELITE_STAT_CAPS.minBaseDamage,
    ROGUELITE_BASE_STATS.baseDamage + flatDamage,
  );
  const damageMult = round4(Math.max(ROGUELITE_STAT_CAPS.minDamageMult, 1 + sums.damagePct));
  const finalDamage = round4(effectiveBaseDamage * damageMult);

  const attackSpeedMult = round4(
    clamp(
      1 + sums.attackSpeedPct,
      ROGUELITE_STAT_CAPS.minAttackSpeedMult,
      ROGUELITE_STAT_CAPS.maxAttackSpeedMult,
    ),
  );
  const attackSpeed = round4(ROGUELITE_BASE_STATS.attackSpeed * attackSpeedMult);

  const critChancePct = round4(
    clamp(
      ROGUELITE_BASE_STATS.critChancePct + sums.critChancePct,
      ROGUELITE_STAT_CAPS.minCritChancePct,
      ROGUELITE_STAT_CAPS.maxCritChancePct,
    ),
  );
  const critDamageMult = round4(
    clamp(
      ROGUELITE_BASE_STATS.critDamageMult + sums.critDamagePct,
      ROGUELITE_STAT_CAPS.minCritDamageMult,
      ROGUELITE_STAT_CAPS.maxCritDamageMult,
    ),
  );

  const lifestealPct = round4(
    clamp(
      ROGUELITE_BASE_STATS.lifestealPct + sums.lifestealPct,
      ROGUELITE_STAT_CAPS.minLifestealPct,
      ROGUELITE_STAT_CAPS.maxLifestealPct,
    ),
  );

  const moveSpeedMult = round4(
    clamp(
      1 + sums.moveSpeedPct,
      ROGUELITE_STAT_CAPS.minMoveSpeedMult,
      ROGUELITE_STAT_CAPS.maxMoveSpeedMult,
    ),
  );
  const moveSpeed = round4(ROGUELITE_BASE_STATS.moveSpeed * moveSpeedMult);

  const attackRangeMult = round4(
    clamp(
      1 + sums.attackRangePct,
      ROGUELITE_STAT_CAPS.minAttackRangeMult,
      ROGUELITE_STAT_CAPS.maxAttackRangeMult,
    ),
  );
  const attackRange = round4(ROGUELITE_BASE_STATS.attackRange * attackRangeMult);

  const pickupRadiusMult = round4(
    clamp(
      1 + sums.pickupRadiusPct,
      ROGUELITE_STAT_CAPS.minPickupRadiusMult,
      ROGUELITE_STAT_CAPS.maxPickupRadiusMult,
    ),
  );
  const pickupRadius = round4(ROGUELITE_BASE_STATS.pickupRadius * pickupRadiusMult);

  const luck = round4(ROGUELITE_BASE_STATS.luck + sums.luck);

  const skillCooldownPct = round4(
    clamp(
      ROGUELITE_BASE_STATS.skillCooldownPct + sums.skillCooldownPct,
      ROGUELITE_STAT_CAPS.minSkillCooldownPct,
      ROGUELITE_STAT_CAPS.maxSkillCooldownPct,
    ),
  );
  const skillCooldownMult = round4(1 - skillCooldownPct);

  const summonPowerMult = round4(
    Math.max(
      ROGUELITE_STAT_CAPS.minSummonPowerMult,
      ROGUELITE_BASE_STATS.summonPowerMult + sums.summonPowerPct,
    ),
  );

  const shopDiscountPct = round4(
    clamp(
      ROGUELITE_BASE_STATS.shopDiscountPct + sums.shopDiscountPct,
      ROGUELITE_STAT_CAPS.minShopDiscountPct,
      ROGUELITE_STAT_CAPS.maxShopDiscountPct,
    ),
  );

  const enemyBulletSpeedMult = round4(
    clamp(
      ROGUELITE_BASE_STATS.enemyBulletSpeedMult + sums.enemyBulletSpeedPct,
      ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult,
      ROGUELITE_STAT_CAPS.maxEnemyBulletSpeedMult,
    ),
  );

  return {
    maxHp,
    hpRegenPerSec,
    armor,
    armorDamageReduction,
    damageTakenMult,
    dodgePct,
    flatDamage,
    damageMult,
    finalDamage,
    attackSpeedMult,
    attackSpeed,
    critChancePct,
    critDamageMult,
    lifestealPct,
    moveSpeedMult,
    moveSpeed,
    attackRangeMult,
    attackRange,
    pickupRadiusMult,
    pickupRadius,
    luck,
    skillCooldownPct,
    skillCooldownMult,
    summonPowerMult,
    shopDiscountPct,
    enemyBulletSpeedMult,
    activeSpecialEffects: Array.from(specialEffects).sort(),
    rawDeltas: {
      maxHp: round4(sums.maxHp),
      hpRegenPerSec: round4(sums.hpRegenPerSec),
      armor: round4(sums.armor),
      dodgePct: round4(sums.dodgePct),
      flatDamage,
      damagePct: round4(sums.damagePct),
      attackSpeedPct: round4(sums.attackSpeedPct),
      critChancePct: round4(sums.critChancePct),
      critDamagePct: round4(sums.critDamagePct),
      lifestealPct: round4(sums.lifestealPct),
      moveSpeedPct: round4(sums.moveSpeedPct),
      attackRangePct: round4(sums.attackRangePct),
      pickupRadiusPct: round4(sums.pickupRadiusPct),
      luck: round4(sums.luck),
      skillCooldownPct: round4(sums.skillCooldownPct),
      summonPowerPct: round4(sums.summonPowerPct),
      shopDiscountPct: round4(sums.shopDiscountPct),
      enemyBulletSpeedPct: round4(sums.enemyBulletSpeedPct),
    },
  };
}

/** Convenience wrapper that extracts build sources directly from a RogueliteRunState. */
export function computeRogueliteStatsFromRun(run: RogueliteRunState): RogueliteComputedStats {
  return computeRogueliteStats({
    archetypeId: run.archetypeId,
    levelUpStatDeltas: run.levelUpStatDeltas,
    ownedItems: run.ownedItems,
    equippedModules: run.equippedModules,
    weaponModIds: run.weaponModIds,
    hearthBlessings: run.hearthBlessings,
  });
}
