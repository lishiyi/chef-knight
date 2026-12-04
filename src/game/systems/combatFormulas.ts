import { COMPACT_CONE_MAX_DEG } from '@/config/constants';
import {
  type AggregatedBlessingModifiers,
  DEFAULT_WEAPON_ID,
  getWeaponDef,
  NEUTRAL_BLESSING_MODIFIERS,
  SIGNATURE_SKILLS_BY_ID,
  type WeaponDef,
} from '@/data';
import type { ComputedStats } from './ProgressionSystem';

export interface EffectiveCombatNumbers {
  readonly damage: number;
  readonly attackCooldownSec: number;
  readonly attackArcDeg: number;
  readonly attackRange: number;
}

/**
 * Single source of truth for resolving effective player melee damage, cooldown,
 * arc, and range from skill-tree stats, equipped weapon, active blessings,
 * layer morale, compact-cone conversion, and debug multiplier.
 * Shared by CombatSystem.syncPlayerStats() and balance/DPS estimators to prevent drift.
 */
export function computeEffectivePlayerCombatStats(options: {
  readonly stats: ComputedStats;
  readonly weapon?: WeaponDef;
  readonly blessings?: AggregatedBlessingModifiers;
  readonly layerDamageMult?: number;
  readonly compactCone?: boolean;
  readonly damageDebugMult?: number;
}): EffectiveCombatNumbers {
  const {
    stats,
    weapon = getWeaponDef(DEFAULT_WEAPON_ID),
    blessings = NEUTRAL_BLESSING_MODIFIERS,
    layerDamageMult = 1,
    compactCone = false,
    damageDebugMult = 1,
  } = options;

  let effectiveArc = weapon.forceFullCircle
    ? 360
    : Math.max(46, Math.min(360, stats.attackArcDeg + blessings.arcBonusDeg + weapon.arcDeltaDeg));
  let compactDmgMult = 1;
  let compactRangeBonus = 0;

  if (compactCone && !weapon.forceFullCircle && effectiveArc > COMPACT_CONE_MAX_DEG) {
    const excessRatio = (effectiveArc - COMPACT_CONE_MAX_DEG) / 135;
    effectiveArc = COMPACT_CONE_MAX_DEG;
    compactDmgMult = 1 + excessRatio * 0.15;
    compactRangeBonus = Math.round(excessRatio * 10);
  } else if (weapon.forceFullCircle) {
    const investedArc = stats.attackArcDeg + blessings.arcBonusDeg;
    if (investedArc > COMPACT_CONE_MAX_DEG) {
      const excessRatio = Math.min(1.2, (investedArc - COMPACT_CONE_MAX_DEG) / 135);
      compactDmgMult = 1 + excessRatio * 0.12;
    }
  }

  const damage = Math.max(
    1,
    Math.round(
      stats.damage *
        weapon.damageMult *
        compactDmgMult *
        Math.max(1, layerDamageMult) *
        Math.max(0.5, blessings.damageMult) *
        Math.max(0.25, damageDebugMult),
    ),
  );

  const attackCooldownSec = Math.max(
    0.08,
    stats.attackCooldownSec /
      (Math.max(0.5, blessings.attackSpeedMult) * Math.max(0.5, weapon.attackSpeedMult)),
  );

  const attackRange = Math.max(
    52,
    stats.attackRange + compactRangeBonus + blessings.rangeBonusPx + weapon.rangeDeltaPx,
  );

  return {
    damage,
    attackCooldownSec,
    attackArcDeg: effectiveArc,
    attackRange,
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
  return 1 + depth * (basePerLayerStep + Math.max(0, goldenHourLevel) * 0.05);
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
): number {
  // Blended per-layer effective output (combines base 10% morale + Fever/crit uptime)
  const morale = computeLayerMoraleDamageMult(layerIndex, stats.goldenHourLevel, 0.25);
  const blessingMult =
    layerIndex === 1 ? 1.0 : layerIndex === 2 ? 1.09 : layerIndex === 3 ? 1.2 : 1.32;

  const combat = computeEffectivePlayerCombatStats({
    stats,
    weapon,
    blessings: { ...NEUTRAL_BLESSING_MODIFIERS, damageMult: blessingMult },
    layerDamageMult: morale,
    compactCone: true,
  });

  const meleeDps = combat.damage / combat.attackCooldownSec;
  const targets = Math.min(
    3.6,
    1.15 +
      (Math.min(COMPACT_CONE_MAX_DEG, stats.attackArcDeg) / 70 - 1) * 0.65 +
      (stats.attackRange / 86 - 1) * 0.8 +
      (stats.spawnDensityMult - 1) * 0.3,
  );

  let sigDps = 0;
  const sigBase = stats.damage * morale * blessingMult * stats.signaturePowerMult;
  const cdMult = Math.max(0.45, stats.signatureCooldownMult);

  for (const sigId of stats.unlockedSignatureSkills) {
    const def = SIGNATURE_SKILLS_BY_ID.get(sigId);
    if (sigId === 'chain_lightning') {
      const baseCd = def?.baseCooldownSec ?? 2.2;
      const mult = def?.damageMultiplier ?? 0.55;
      const jumps = Math.min((def?.params['chainCount'] ?? 5) + stats.lightningArcsLevel * 2, 6);
      sigDps +=
        (sigBase * mult * (1 + stats.lightningArcsLevel * 0.12) * jumps) / (baseCd * cdMult);
    } else if (sigId === 'rolling_pin') {
      const baseCd = def?.baseCooldownSec ?? 4.5;
      const turboCdMult = Math.max(0.6, 1 - stats.rollingTurboLevel * 0.12);
      sigDps += (sigBase * 0.85 * 3.8) / (baseCd * cdMult * turboCdMult);
    } else if (sigId === 'schnitzel_hammer') {
      const baseCd = def?.baseCooldownSec ?? 5.5;
      const mult = def?.damageMultiplier ?? 1.05;
      const throwCount = stats.hammerQuakeLevel >= 3 ? 2 : 1;
      sigDps +=
        (sigBase * mult * (1 + stats.hammerQuakeLevel * 0.12) * 3.2 * throwCount) /
        (baseCd * cdMult);
    } else if (sigId === 'spinning_spatulas') {
      const baseCount = def?.params['spatulaCount'] ?? 2;
      sigDps += sigBase * 0.35 * (baseCount + stats.spatulaStormLevel) * 1.35;
    }
  }

  return meleeDps * targets * 0.78 + sigDps;
}
