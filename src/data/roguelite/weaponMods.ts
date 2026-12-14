/**
 * Exclusive Weapon Modifications & Ranged Combat Style Profiles for Roguelite mode ("Hearth Trial").
 * Awarded at waves 2-3 (wave 6) and 5-3 (wave 15).
 *
 * - Melee style: 3 exclusive mods for `iron_spatula` (Forged Iron Spatula); remaining 5 weapons keep
 *   reserved empty arrays in `WEAPON_MODS_BY_WEAPON` for backward-compatible catalog checks.
 * - Ranged style: 3 universal ranged mods (`RANGED_STYLE_MODS`) available to all 6 kitchen weapons,
 *   plus 6 distinct ranged projectile ballistic profiles (`ROGUELITE_RANGED_WEAPON_PROFILES`).
 * Zero React dependencies.
 */
import { DEFAULT_WEAPON_ID, type WeaponId } from '../weapons';
import type { RogueliteCombatStyle, RogueliteRangedWeaponProfile, WeaponModDef } from './types';

/** Base effective range (px) for Roguelite ranged combat style before attackRangeMult & weapon rangeMult. */
export const ROGUELITE_RANGED_BASE_RANGE_PX = 360;
/** Base single-shot damage multiplier for Roguelite ranged combat style (lower per-shot dmg, safer kiting). */
export const ROGUELITE_RANGED_DAMAGE_MULT = 0.66;
/** Ranged primary weapon lifesteal proc chance multiplier (prevents effortless stand-and-tank sustain). */
export const ROGUELITE_RANGED_LIFESTEAL_MULT = 0.65;

export const ROGUELITE_RANGED_WEAPON_PROFILES: Readonly<
  Record<WeaponId, RogueliteRangedWeaponProfile>
> = {
  iron_spatula: {
    weaponId: 'iron_spatula',
    damageMult: 1.0,
    rangeMult: 1.0,
    projectileSpeed: 620,
    projectileRadius: 10,
    projectileCount: 1,
    pierceCount: 1,
    knockSpeed: 105,
    visualStyle: 'blade',
    color: '#38bdf8',
    descKey: 'rl_ranged_trait_iron_spatula',
  },
  butcher_cleaver: {
    weaponId: 'butcher_cleaver',
    damageMult: 1.15,
    rangeMult: 1.0,
    projectileSpeed: 465,
    projectileRadius: 18,
    projectileCount: 1,
    pierceCount: 2,
    knockSpeed: 135,
    visualStyle: 'crescent',
    color: '#22d3ee',
    descKey: 'rl_ranged_trait_butcher_cleaver',
  },
  twin_whisks: {
    weaponId: 'twin_whisks',
    damageMult: 0.55,
    rangeMult: 1.0,
    projectileSpeed: 680,
    projectileRadius: 7,
    projectileCount: 2,
    parallelOffsetPx: 9,
    pierceCount: 0,
    knockSpeed: 65,
    visualStyle: 'twin_bolt',
    color: '#7dd3fc',
    descKey: 'rl_ranged_trait_twin_whisks',
  },
  skewer_lance: {
    weaponId: 'skewer_lance',
    damageMult: 1.0,
    rangeMult: 1.25,
    projectileSpeed: 760,
    projectileRadius: 7,
    projectileCount: 1,
    pierceCount: 3,
    knockSpeed: 95,
    visualStyle: 'lance_needle',
    color: '#67e8f9',
    descKey: 'rl_ranged_trait_skewer_lance',
  },
  cast_iron_wok: {
    weaponId: 'cast_iron_wok',
    damageMult: 1.0,
    rangeMult: 0.82,
    projectileSpeed: 430,
    projectileRadius: 24,
    projectileCount: 1,
    pierceCount: 4,
    knockSpeed: 175,
    visualStyle: 'wok_wave',
    color: '#38bdf8',
    descKey: 'rl_ranged_trait_cast_iron_wok',
  },
  starlight_ladle: {
    weaponId: 'starlight_ladle',
    damageMult: 1.0,
    rangeMult: 1.04,
    projectileSpeed: 540,
    projectileRadius: 11,
    projectileCount: 1,
    pierceCount: 1,
    knockSpeed: 90,
    homingTurnRateRad: 3.4,
    visualStyle: 'starlight_orb',
    color: '#93c5fd',
    descKey: 'rl_ranged_trait_starlight_ladle',
  },
};

export function getRogueliteRangedWeaponProfile(weaponId: WeaponId): RogueliteRangedWeaponProfile {
  return (
    ROGUELITE_RANGED_WEAPON_PROFILES[weaponId] ??
    ROGUELITE_RANGED_WEAPON_PROFILES[DEFAULT_WEAPON_ID]
  );
}

export const RANGED_STYLE_MODS: readonly WeaponModDef[] = [
  {
    id: 'wmod_ranged_multishot',
    weaponId: 'any',
    combatStyle: 'ranged',
    rarity: 'mythic',
    nameKey: 'rl_wmod_ranged_multishot_name',
    descKey: 'rl_wmod_ranged_multishot_desc',
    icon: '✨',
    statDelta: {
      attackSpeedPct: 0.08,
    },
    specialEffectId: 'ranged_multishot',
  },
  {
    id: 'wmod_ranged_pierce_burn',
    weaponId: 'any',
    combatStyle: 'ranged',
    rarity: 'mythic',
    nameKey: 'rl_wmod_ranged_pierce_burn_name',
    descKey: 'rl_wmod_ranged_pierce_burn_desc',
    icon: '☄️',
    statDelta: {
      damagePct: 0.12,
      attackRangePct: 0.1,
    },
    specialEffectId: 'ranged_pierce_burn',
  },
  {
    id: 'wmod_ranged_ricochet',
    weaponId: 'any',
    combatStyle: 'ranged',
    rarity: 'mythic',
    nameKey: 'rl_wmod_ranged_ricochet_name',
    descKey: 'rl_wmod_ranged_ricochet_desc',
    icon: '💫',
    statDelta: {
      critChancePct: 0.1,
      critDamagePct: 0.2,
    },
    specialEffectId: 'ranged_ricochet',
  },
];

export const IRON_SPATULA_MODS: readonly WeaponModDef[] = [
  {
    id: 'wmod_spatula_heavy_parry',
    weaponId: 'any',
    combatStyle: 'melee',
    rarity: 'mythic',
    nameKey: 'rl_wmod_spatula_heavy_parry_name',
    descKey: 'rl_wmod_spatula_heavy_parry_desc',
    icon: '🛡️',
    statDelta: {
      attackRangePct: 0.12,
      armor: 2,
    },
    specialEffectId: 'spatula_clear_bullets',
  },
  {
    id: 'wmod_spatula_flame_stirfry',
    weaponId: 'any',
    combatStyle: 'melee',
    rarity: 'mythic',
    nameKey: 'rl_wmod_spatula_flame_stirfry_name',
    descKey: 'rl_wmod_spatula_flame_stirfry_desc',
    icon: '🔥',
    statDelta: {
      damagePct: 0.18,
      attackSpeedPct: 0.1,
    },
    specialEffectId: 'spatula_flame_dot',
  },
  {
    id: 'wmod_spatula_ricochet_pancake',
    weaponId: 'any',
    combatStyle: 'melee',
    rarity: 'mythic',
    nameKey: 'rl_wmod_spatula_ricochet_pancake_name',
    descKey: 'rl_wmod_spatula_ricochet_pancake_desc',
    icon: '🥞',
    statDelta: {
      critChancePct: 0.1,
      attackRangePct: 0.08,
    },
    specialEffectId: 'spatula_bouncing_pancake',
  },
];

export const WEAPON_MODS_BY_WEAPON: Readonly<Record<WeaponId, readonly WeaponModDef[]>> = {
  iron_spatula: IRON_SPATULA_MODS,
  // Reserved for v2 expansion
  butcher_cleaver: [],
  twin_whisks: [],
  skewer_lance: [],
  cast_iron_wok: [],
  starlight_ladle: [],
};

export const ALL_WEAPON_MODS: readonly WeaponModDef[] = [
  ...Object.values(WEAPON_MODS_BY_WEAPON).flat(),
  ...RANGED_STYLE_MODS,
];

export const WEAPON_MODS_BY_ID: ReadonlyMap<string, WeaponModDef> = new Map(
  ALL_WEAPON_MODS.map((mod) => [mod.id, mod]),
);

export function getWeaponModsForWeapon(weaponId: WeaponId): readonly WeaponModDef[] {
  return WEAPON_MODS_BY_WEAPON[weaponId] ?? [];
}

export function getRogueliteWeaponModsForRun(
  _weaponId: WeaponId,
  combatStyle: RogueliteCombatStyle = 'melee',
): readonly WeaponModDef[] {
  if (combatStyle === 'ranged') {
    return RANGED_STYLE_MODS;
  }
  return IRON_SPATULA_MODS;
}

export function getWeaponModDef(id: string | undefined | null): WeaponModDef | undefined {
  if (!id) return undefined;
  return WEAPON_MODS_BY_ID.get(id);
}
