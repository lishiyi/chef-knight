/**
 * Exclusive Weapon Modifications & Ranged Combat Style Profiles for Roguelite mode ("Hearth Trial").
 *
 * - Melee weapons (5): access the 3 melee Mythic weapon mods (`IRON_SPATULA_MODS`).
 * - Ranged weapons (3): access the 3 ranged Mythic weapon mods (`RANGED_STYLE_MODS`) and their
 *   dedicated ballistic profiles (`ROGUELITE_RANGED_WEAPON_PROFILES`).
 * Zero React dependencies.
 */
import type {
  RogueliteCombatStyle,
  RogueliteRangedWeaponId,
  RogueliteRangedWeaponProfile,
  RogueliteWeaponId,
  WeaponModDef,
} from './types';
import {
  getRogueliteRangedProfileFromCatalog,
  getRogueliteWeaponCombatStyle,
  ROGUELITE_WEAPONS_BY_ID,
} from './weapons';

/** Base effective range (px) for Roguelite ranged combat style before attackRangeMult & weapon rangeMult. */
export const ROGUELITE_RANGED_BASE_RANGE_PX = 360;
/** Base single-shot damage multiplier for Roguelite ranged combat style (lower per-shot dmg, safer kiting). */
export const ROGUELITE_RANGED_DAMAGE_MULT = 0.66;
/** Ranged primary weapon lifesteal proc chance multiplier (prevents effortless stand-and-tank sustain). */
export const ROGUELITE_RANGED_LIFESTEAL_MULT = 0.65;

export const ROGUELITE_RANGED_WEAPON_PROFILES: Readonly<
  Record<RogueliteRangedWeaponId, RogueliteRangedWeaponProfile>
> = {
  starlight_ladle: ROGUELITE_WEAPONS_BY_ID.get('starlight_ladle')!.rangedProfile!,
  pepper_mill_blaster: ROGUELITE_WEAPONS_BY_ID.get('pepper_mill_blaster')!.rangedProfile!,
  frost_spit_carbine: ROGUELITE_WEAPONS_BY_ID.get('frost_spit_carbine')!.rangedProfile!,
};

export function getRogueliteRangedWeaponProfile(
  weaponId: RogueliteWeaponId,
): RogueliteRangedWeaponProfile {
  return getRogueliteRangedProfileFromCatalog(weaponId);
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

export const WEAPON_MODS_BY_WEAPON: Readonly<Record<RogueliteWeaponId, readonly WeaponModDef[]>> = {
  iron_spatula: IRON_SPATULA_MODS,
  // Reserved for future weapon-specific mod expansion
  butcher_cleaver: [],
  twin_whisks: [],
  skewer_lance: [],
  cast_iron_wok: [],
  starlight_ladle: [],
  pepper_mill_blaster: [],
  frost_spit_carbine: [],
};

export const ALL_WEAPON_MODS: readonly WeaponModDef[] = [
  ...Object.values(WEAPON_MODS_BY_WEAPON).flat(),
  ...RANGED_STYLE_MODS,
];

export const WEAPON_MODS_BY_ID: ReadonlyMap<string, WeaponModDef> = new Map(
  ALL_WEAPON_MODS.map((mod) => [mod.id, mod]),
);

export function getWeaponModsForWeapon(weaponId: RogueliteWeaponId): readonly WeaponModDef[] {
  return WEAPON_MODS_BY_WEAPON[weaponId] ?? [];
}

export function getRogueliteWeaponModsForRun(
  weaponId: RogueliteWeaponId,
  combatStyle: RogueliteCombatStyle = getRogueliteWeaponCombatStyle(weaponId),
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
