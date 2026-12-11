/**
 * Exclusive Weapon Modifications for Roguelite mode ("Hearth Trial").
 * Awarded at waves 2-3 (wave 6) and 5-3 (wave 15).
 *
 * v1 provides 3 exclusive mods for `iron_spatula` (Forged Iron Spatula).
 * The remaining 5 weapons have empty reserved arrays for v2 expansion.
 * Zero React dependencies.
 */
import type { WeaponId } from '../weapons';
import type { WeaponModDef } from './types';

export const IRON_SPATULA_MODS: readonly WeaponModDef[] = [
  {
    id: 'wmod_spatula_heavy_parry',
    weaponId: 'iron_spatula',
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
    weaponId: 'iron_spatula',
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
    weaponId: 'iron_spatula',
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

export const ALL_WEAPON_MODS: readonly WeaponModDef[] = Object.values(WEAPON_MODS_BY_WEAPON).flat();

export const WEAPON_MODS_BY_ID: ReadonlyMap<string, WeaponModDef> = new Map(
  ALL_WEAPON_MODS.map((mod) => [mod.id, mod]),
);

export function getWeaponModsForWeapon(weaponId: WeaponId): readonly WeaponModDef[] {
  return WEAPON_MODS_BY_WEAPON[weaponId] ?? [];
}

export function getWeaponModDef(id: string | undefined | null): WeaponModDef | undefined {
  if (!id) return undefined;
  return WEAPON_MODS_BY_ID.get(id);
}
