import { COMPACT_CONE_MAX_DEG, PLAYER_BASE_STATS } from '@/config/constants';
import {
  type AggregatedBlessingModifiers,
  DEFAULT_WEAPON_ID,
  getWeaponDef,
  NEUTRAL_BLESSING_MODIFIERS,
  SIGNATURE_SKILL_TUNING,
  SIGNATURE_SKILLS_BY_ID,
  SKILL_MECHANIC_CONSTANTS,
  type WeaponDef,
} from '@/data';
import type { ComputedStats } from './ProgressionSystem';

export type WeaponHitShapeKind = 'cone' | 'corridor' | 'circle';

/**
 * Canonical melee hitbox geometry shared 1:1 between CombatSystem damage detection
 * and WeaponVfxRenderer ground indicator / slash rendering (WYSIWYG).
 */
export interface WeaponHitGeometry {
  readonly kind: WeaponHitShapeKind;
  readonly range: number;
  readonly arcDeg: number;
  /** Half-width in pixels when kind === 'corridor' (e.g. Skewer Lance thrust lane). */
  readonly corridorHalfWidth: number;
  /** Normalized range ratio where sweet-spot bonus begins (e.g. 0.62 for Skewer Lance). */
  readonly sweetSpotStartRatio?: number;
}

export interface EffectiveCombatNumbers {
  readonly damage: number;
  /** Base damage fed into SignatureSkillSystem (excludes weapon.damageMult, compactCone, Weapon Mastery, Trophy sets, and slash blessings). */
  readonly signatureDamage: number;
  readonly attackCooldownSec: number;
  readonly attackArcDeg: number;
  readonly attackRange: number;
  readonly hitGeometry: WeaponHitGeometry;
}

/**
 * Resolves exact weapon hit geometry from effective stats, equipped weapon, and active blessings.
 */
export function resolveWeaponHitGeometry(options: {
  readonly weapon: WeaponDef;
  readonly effectiveArcDeg: number;
  readonly effectiveRange: number;
  readonly investedArcDeg: number;
  readonly forceFullCircleOverride?: boolean;
  readonly isWeaponRefined?: boolean;
}): WeaponHitGeometry {
  const {
    weapon,
    effectiveArcDeg,
    effectiveRange,
    investedArcDeg,
    forceFullCircleOverride,
    isWeaponRefined = false,
  } = options;

  if (forceFullCircleOverride || weapon.forceFullCircle || effectiveArcDeg >= 355) {
    return {
      kind: 'circle',
      range: effectiveRange,
      arcDeg: 360,
      corridorHalfWidth: 0,
    };
  }

  if (weapon.visual.slashStyle === 'lance_thrust') {
    const extraArcDeg = Math.max(0, investedArcDeg - PLAYER_BASE_STATS.attackArcDeg);
    const refinedWidthBonus = isWeaponRefined ? 5 : 0;
    const corridorHalfWidth = Math.round(26 + refinedWidthBonus + (extraArcDeg / 40) * 7.5);
    return {
      kind: 'corridor',
      range: effectiveRange,
      arcDeg: effectiveArcDeg,
      corridorHalfWidth,
      sweetSpotStartRatio: weapon.sweetSpotBonusPct ? 0.62 : undefined,
    };
  }

  return {
    kind: 'cone',
    range: effectiveRange,
    arcDeg: effectiveArcDeg,
    corridorHalfWidth: 0,
  };
}

/**
 * Single source of truth for testing whether a circular target (enemy, chest, curio)
 * intersects the player's melee WeaponHitGeometry.
 */
export function isCircleInWeaponGeometry(params: {
  readonly targetX: number;
  readonly targetY: number;
  readonly targetRadius: number;
  readonly originX: number;
  readonly originY: number;
  readonly aimAngleRad: number;
  readonly geometry: WeaponHitGeometry;
}): boolean {
  const { targetX, targetY, targetRadius, originX, originY, aimAngleRad, geometry } = params;
  const dx = targetX - originX;
  const dy = targetY - originY;

  if (geometry.kind === 'circle' || geometry.arcDeg >= 355) {
    return Math.hypot(dx, dy) <= geometry.range + targetRadius;
  }

  if (geometry.kind === 'corridor') {
    const ux = Math.cos(aimAngleRad);
    const uy = Math.sin(aimAngleRad);
    const along = dx * ux + dy * uy;
    const perp = Math.abs(-dx * uy + dy * ux);
    const clampedAlong = Math.max(0, Math.min(geometry.range, along));
    const clampedPerp = Math.min(geometry.corridorHalfWidth, perp);
    const distToRect = Math.hypot(along - clampedAlong, perp - clampedPerp);
    return distToRect <= targetRadius;
  }

  // Standard polar sector ('cone')
  const dist = Math.hypot(dx, dy);
  if (dist > geometry.range + targetRadius) return false;
  if (dist <= targetRadius + 2) return true;
  const halfArcRad = (geometry.arcDeg * Math.PI) / 180 / 2;
  const angleToTarget = Math.atan2(dy, dx);
  let diff = angleToTarget - aimAngleRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const radiusAngleSlack = Math.asin(Math.min(1, targetRadius / Math.max(1, dist)));
  return Math.abs(diff) <= halfArcRad + radiusAngleSlack;
}

/**
 * Single source of truth for resolving effective player melee damage, signature skill base damage,
 * cooldown, arc, range, and WYSIWYG hit geometry from skill-tree stats, equipped weapon,
 * active blessings, layer morale, compact-cone conversion, and debug multiplier.
 * Shared by CombatSystem.syncPlayerStats() and balance/DPS estimators to prevent drift.
 */
export function computeEffectivePlayerCombatStats(options: {
  readonly stats: ComputedStats;
  readonly weapon?: WeaponDef;
  readonly blessings?: AggregatedBlessingModifiers;
  readonly layerDamageMult?: number;
  readonly compactCone?: boolean;
  readonly damageDebugMult?: number;
  readonly weaponMasteryDamageBonusPct?: number;
  /** Equipped-weapon-specific mastery damage bonus % (basic-attack-only). */
  readonly weaponActiveMasteryDamagePct?: number;
  /** Equipped-weapon-specific mastery range bonus px (basic-attack-only). */
  readonly weaponActiveMasteryRangePx?: number;
  /** Equipped-weapon-specific mastery arc bonus deg (basic-attack-only). */
  readonly weaponActiveMasteryArcDeg?: number;
  /** Whether the equipped weapon has completed Boss-material Refinement awakening. */
  readonly isWeaponRefined?: boolean;
}): EffectiveCombatNumbers {
  const {
    stats,
    weapon = getWeaponDef(DEFAULT_WEAPON_ID),
    blessings = NEUTRAL_BLESSING_MODIFIERS,
    layerDamageMult = 1,
    compactCone = false,
    damageDebugMult = 1,
    weaponMasteryDamageBonusPct = 0,
    weaponActiveMasteryDamagePct = 0,
    weaponActiveMasteryRangePx = 0,
    weaponActiveMasteryArcDeg = 0,
    isWeaponRefined = false,
  } = options;

  const isCorridorWeapon = weapon.visual.slashStyle === 'lance_thrust';
  const investedArc = stats.attackArcDeg + blessings.arcBonusDeg + weaponActiveMasteryArcDeg;

  let effectiveArc = weapon.forceFullCircle
    ? 360
    : Math.max(46, Math.min(360, investedArc + weapon.arcDeltaDeg));
  let compactDmgMult = 1;
  let compactRangeBonus = 0;

  if (
    compactCone &&
    !weapon.forceFullCircle &&
    !isCorridorWeapon &&
    effectiveArc > COMPACT_CONE_MAX_DEG
  ) {
    const excessRatio = (effectiveArc - COMPACT_CONE_MAX_DEG) / 135;
    effectiveArc = COMPACT_CONE_MAX_DEG;
    compactDmgMult = 1 + excessRatio * 0.15;
    compactRangeBonus = Math.round(excessRatio * 10);
  } else if (weapon.forceFullCircle) {
    const extraArcDeg = Math.max(0, investedArc - PLAYER_BASE_STATS.attackArcDeg);
    if (extraArcDeg > 0) {
      const bonusPct = Math.min(0.25, (extraArcDeg / 20) * 0.025);
      compactDmgMult = 1 + bonusPct;
    }
  }

  const minCooldown = 0.08;
  const baseCooldownWithoutBlessing =
    stats.attackCooldownSec / Math.max(0.5, weapon.attackSpeedMult);
  const unblessedCooldown = Math.max(minCooldown, baseCooldownWithoutBlessing);
  const rawBlessedCooldown = baseCooldownWithoutBlessing / Math.max(0.5, blessings.attackSpeedMult);
  const attackCooldownSec = Math.max(minCooldown, rawBlessedCooldown);
  const speedOverflowDamageMult =
    blessings.attackSpeedMult > 1 && rawBlessedCooldown < minCooldown
      ? unblessedCooldown / rawBlessedCooldown
      : 1;

  const masteryDamageMult =
    1 + Math.max(0, weaponMasteryDamageBonusPct) + Math.max(0, weaponActiveMasteryDamagePct);
  const damage = Math.max(
    1,
    Math.round(
      stats.damage *
        weapon.damageMult *
        compactDmgMult *
        masteryDamageMult *
        Math.max(1, layerDamageMult) *
        Math.max(0.5, blessings.damageMult) *
        speedOverflowDamageMult *
        Math.max(0.25, damageDebugMult),
    ),
  );

  // Signature skills scale purely from skill-tree base damage + layer morale + debug multiplier
  // (Basic-attack-only bonuses: Weapon Mastery, Trophy sets, weapon.damageMult, compactCone, slash blessings are excluded).
  const signatureDamage = Math.max(
    1,
    Math.round(
      stats.signatureBaseDamage * Math.max(1, layerDamageMult) * Math.max(0.25, damageDebugMult),
    ),
  );

  const fullCircleArcRangeBonus =
    weapon.forceFullCircle && blessings.arcBonusDeg > 0
      ? Math.round(blessings.arcBonusDeg * 0.25)
      : 0;

  const attackRange = Math.max(
    52,
    stats.attackRange +
      compactRangeBonus +
      blessings.rangeBonusPx +
      fullCircleArcRangeBonus +
      weapon.rangeDeltaPx +
      weaponActiveMasteryRangePx,
  );

  const hitGeometry = resolveWeaponHitGeometry({
    weapon,
    effectiveArcDeg: effectiveArc,
    effectiveRange: attackRange,
    investedArcDeg: investedArc,
    isWeaponRefined,
  });

  return {
    damage,
    signatureDamage,
    attackCooldownSec,
    attackArcDeg: effectiveArc,
    attackRange,
    hitGeometry,
  };
}

/**
 * Shared layer morale damage multiplier used in live GameEngine combat
 * (`basePerLayerStep = 0.10`) and campaign balance estimators.
 */
export function computeLayerMoraleDamageMult(
  layerIndex: number,
  goldenHourLevel: number,
  basePerLayerStep: number = 0.1,
): number {
  const depth = Math.max(0, layerIndex - 1);
  return (
    1 +
    depth *
      (basePerLayerStep +
        Math.max(0, goldenHourLevel) * SKILL_MECHANIC_CONSTANTS.goldenHourMoralePerLevel)
  );
}

export interface ResolvedSignatureCooldown {
  readonly cooldownSec: number;
  readonly overflowPowerMult: number;
}

/**
 * Resolves effective signature skill cooldown with a global CDR floor and optional per-skill
 * cooldown floor, converting any excess CDR past the floor proportionally into power so DPS
 * remains strictly conserved without excessive visual spam.
 */
export function resolveEffectiveSignatureCooldown(options: {
  readonly baseCooldownSec: number;
  readonly rawTotalCooldownMult: number;
  readonly extraSkillCooldownMult?: number;
  readonly minCooldownSec?: number;
}): ResolvedSignatureCooldown {
  const {
    baseCooldownSec,
    rawTotalCooldownMult,
    extraSkillCooldownMult = 1,
    minCooldownSec = 0,
  } = options;
  const safeRawMult = Math.max(0.05, rawTotalCooldownMult);
  const clampedGlobalMult = Math.max(SIGNATURE_SKILL_TUNING.minTotalCooldownMult, safeRawMult);
  const globalOverflowMult = safeRawMult < clampedGlobalMult ? clampedGlobalMult / safeRawMult : 1;
  const safeExtraMult = Math.max(0.1, extraSkillCooldownMult);
  const rawSkillCdSec = baseCooldownSec * clampedGlobalMult * safeExtraMult;
  const cooldownSec = minCooldownSec > 0 ? Math.max(minCooldownSec, rawSkillCdSec) : rawSkillCdSec;
  const skillFloorOverflowMult = rawSkillCdSec < cooldownSec ? cooldownSec / rawSkillCdSec : 1;
  return {
    cooldownSec,
    overflowPowerMult: globalOverflowMult * skillFloorOverflowMult,
  };
}

/**
 * Shared analytical DPS estimator derived directly from live CombatSystem
 * weapon/compact-cone/signature-skill formulas so balance tests cannot silently
 * drift from real combat parameters.
 */
export function estimateCampaignDps(
  stats: ComputedStats,
  layerIndex: number,
  weapon: WeaponDef = getWeaponDef(DEFAULT_WEAPON_ID),
  weaponMasteryDamageBonusPct: number = 0,
): number {
  // Blended per-layer effective output (combines base 10% morale + Fever/crit uptime)
  const morale = computeLayerMoraleDamageMult(layerIndex, stats.goldenHourLevel, 0.25);
  const blessingMult =
    layerIndex === 1 ? 1.0 : layerIndex === 2 ? 1.09 : layerIndex === 3 ? 1.2 : 1.32;
  // Signature skills only benefit from dedicated signature blessings (e.g. Signature Overclock), not melee slash blessings
  const sigBlessingMult =
    layerIndex === 1 ? 1.0 : layerIndex === 2 ? 1.02 : layerIndex === 3 ? 1.05 : 1.08;

  const combat = computeEffectivePlayerCombatStats({
    stats,
    weapon,
    blessings: { ...NEUTRAL_BLESSING_MODIFIERS, damageMult: blessingMult },
    layerDamageMult: morale,
    compactCone: true,
    weaponMasteryDamageBonusPct,
  });

  const basicCritEvMult =
    stats.basicCritChance > 0 && stats.basicCritMult > 1
      ? 1 + stats.basicCritChance * (stats.basicCritMult - 1)
      : 1;
  const meleeDps = (combat.damage * basicCritEvMult) / combat.attackCooldownSec;
  const targets = Math.min(
    4.5,
    (1.15 +
      (Math.min(COMPACT_CONE_MAX_DEG, stats.attackArcDeg) / 70 - 1) * 0.65 +
      (stats.attackRange / 86 - 1) * 0.8 +
      (stats.spawnDensityMult - 1) * 0.3) *
      1.24,
  );

  let sigDps = 0;
  const sigBase = combat.signatureDamage * sigBlessingMult * stats.signaturePowerMult;
  const rawCdMult = stats.signatureCooldownMult;

  for (const sigId of stats.unlockedSignatureSkills) {
    const def = SIGNATURE_SKILLS_BY_ID.get(sigId);
    if (sigId === 'chain_lightning') {
      const baseCd = def?.baseCooldownSec ?? 3.0;
      const mult = def?.damageMultiplier ?? 0.627;
      const resolved = resolveEffectiveSignatureCooldown({
        baseCooldownSec: baseCd,
        rawTotalCooldownMult: rawCdMult,
      });
      const jumps = Math.min((def?.params['chainCount'] ?? 5) + stats.lightningArcsLevel, 6);
      sigDps +=
        (sigBase *
          mult *
          resolved.overflowPowerMult *
          (1 + stats.lightningArcsLevel * 0.08) *
          jumps) /
        resolved.cooldownSec;
    } else if (sigId === 'rolling_pin') {
      const baseCd = def?.baseCooldownSec ?? 6.5;
      const mult = def?.damageMultiplier ?? 1.04;
      const turboCdMult = Math.max(0.6, 1 - stats.rollingTurboLevel * 0.12);
      const resolved = resolveEffectiveSignatureCooldown({
        baseCooldownSec: baseCd,
        rawTotalCooldownMult: rawCdMult,
        extraSkillCooldownMult: turboCdMult,
        minCooldownSec: SIGNATURE_SKILL_TUNING.rollingPinMinCooldownSec,
      });
      sigDps += (sigBase * mult * resolved.overflowPowerMult * 3.8) / resolved.cooldownSec;
    } else if (sigId === 'schnitzel_hammer') {
      const baseCd = def?.baseCooldownSec ?? 7.5;
      const mult = def?.damageMultiplier ?? 1.2;
      const resolved = resolveEffectiveSignatureCooldown({
        baseCooldownSec: baseCd,
        rawTotalCooldownMult: rawCdMult,
      });
      const throwCount = stats.hammerQuakeLevel >= 3 ? 2 : 1;
      sigDps +=
        (sigBase *
          mult *
          resolved.overflowPowerMult *
          (1 + stats.hammerQuakeLevel * 0.08) *
          3.2 *
          throwCount) /
        resolved.cooldownSec;
    } else if (sigId === 'spinning_spatulas') {
      const baseCount = def?.params['spatulaCount'] ?? 2;
      const mult = def?.damageMultiplier ?? 0.29;
      sigDps += sigBase * mult * (baseCount + stats.spatulaStormLevel) * 1.35;
    }
  }

  return meleeDps * targets * 0.78 + sigDps;
}
