/**
 * Barrel exports for Roguelite mode ("Hearth Trial" / 灶火试炼) pure data tables.
 * Zero React dependencies.
 */
import { DEFAULT_WEAPON_ID } from '../weapons';
import type { ChefArchetypeDef, ChefArchetypeId } from './types';

export * from './modules';
export * from './shopItems';
export * from './types';
export * from './waves';
export * from './weaponMods';
export * from './weapons';

export const DEFAULT_CHEF_ARCHETYPE_ID: ChefArchetypeId = 'default_chef';

/**
 * Chef Archetype registry (reserved for v3 expansion; v1 provides only `default_chef`).
 */
export const CHEF_ARCHETYPES: readonly ChefArchetypeDef[] = [
  {
    id: 'default_chef',
    nameKey: 'roguelite_archetype_default_name',
    descKey: 'roguelite_archetype_default_desc',
    icon: '👨‍🍳',
    startingWeaponId: DEFAULT_WEAPON_ID,
    startingStatDelta: {},
  },
];

export const CHEF_ARCHETYPES_BY_ID: ReadonlyMap<ChefArchetypeId, ChefArchetypeDef> = new Map(
  CHEF_ARCHETYPES.map((a) => [a.id, a]),
);

export function getChefArchetypeDef(id: string | undefined | null): ChefArchetypeDef {
  if (id && CHEF_ARCHETYPES_BY_ID.has(id as ChefArchetypeId)) {
    return CHEF_ARCHETYPES_BY_ID.get(id as ChefArchetypeId)!;
  }
  return CHEF_ARCHETYPES[0]!;
}
