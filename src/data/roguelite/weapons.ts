/**
 * Standalone 8-weapon roster for Roguelite mode ("Hearth Trial" / 灶火试炼):
 * - 5 Melee weapons: directly mirror mainline `WeaponDef` stats & WebP art.
 * - 3 Ranged weapons: `starlight_ladle` (reuses mainline WebP, converted to homing ranged in roguelite)
 *   plus 2 roguelite-exclusive ranged weapons (`pepper_mill_blaster`, `frost_spit_carbine`) backed
 *   by hand-painted transparent WebP sprites registered in `src/data/assets.ts`.
 *
 * Single source of truth: a weapon's `combatStyle` strictly determines melee vs ranged behavior.
 * Zero React dependencies; mainline `src/data/weapons.ts` remains 100% untouched.
 */
import { getRogueliteExclusiveWeaponSpriteUrl, getWeaponSpriteUrl } from '../assets';
import type { TranslationKey } from '../i18n';
import { DEFAULT_WEAPON_ID, getWeaponDef, type WeaponId } from '../weapons';
import type {
  RogueliteCombatStyle,
  RogueliteRangedWeaponId,
  RogueliteRangedWeaponProfile,
  RogueliteWeaponDef,
  RogueliteWeaponId,
} from './types';

const MELEE_WEAPON_I18N: Readonly<
  Record<
    Exclude<WeaponId, 'starlight_ladle'>,
    {
      readonly taglineKey: TranslationKey;
      readonly descKey: TranslationKey;
      readonly taglineEn: string;
    }
  >
> = {
  iron_spatula: {
    taglineKey: 'rl_weapon_iron_spatula_tagline',
    descKey: 'rl_weapon_iron_spatula_desc',
    taglineEn: 'Balanced classic chef battle spatula',
  },
  butcher_cleaver: {
    taglineKey: 'rl_weapon_butcher_cleaver_tagline',
    descKey: 'rl_weapon_butcher_cleaver_desc',
    taglineEn: 'Heavy wide blade · Devastating cleaves',
  },
  twin_whisks: {
    taglineKey: 'rl_weapon_twin_whisks_tagline',
    descKey: 'rl_weapon_twin_whisks_desc',
    taglineEn: 'High-speed dual flurries · Cyclone finisher',
  },
  skewer_lance: {
    taglineKey: 'rl_weapon_skewer_lance_tagline',
    descKey: 'rl_weapon_skewer_lance_desc',
    taglineEn: 'Long piercing corridor · Sweet-spot sniping',
  },
  cast_iron_wok: {
    taglineKey: 'rl_weapon_cast_iron_wok_tagline',
    descKey: 'rl_weapon_cast_iron_wok_desc',
    taglineEn: '360° shockwave smash · All-around crowd clear',
  },
};

function makeMainlineMeleeEntry(
  id: Exclude<WeaponId, 'starlight_ladle'>,
  order: number,
): RogueliteWeaponDef {
  const base = getWeaponDef(id);
  const meta = MELEE_WEAPON_I18N[id];
  return {
    id,
    order,
    combatStyle: 'melee',
    name: base.name,
    nameZh: base.nameZh,
    taglineKey: meta.taglineKey,
    descKey: meta.descKey,
    icon: base.icon,
    tagline: meta.taglineEn,
    taglineZh: base.taglineZh,
    passiveDescZh: base.passiveDescZh,
    damageMult: base.damageMult,
    attackSpeedMult: base.attackSpeedMult,
    rangeDeltaPx: base.rangeDeltaPx,
    arcDeltaDeg: base.arcDeltaDeg,
    forceFullCircle: base.forceFullCircle,
    knockbackMult: base.knockbackMult,
    sfxPitchMult: base.visual.sfxPitchMult,
    spriteUrl: getWeaponSpriteUrl(id),
    mainlineWeaponId: id,
  };
}

const STARLIGHT_BASE = getWeaponDef('starlight_ladle');

export const ROGUELITE_WEAPONS: readonly RogueliteWeaponDef[] = [
  // ===================== 5 MELEE WEAPONS =====================
  makeMainlineMeleeEntry('iron_spatula', 1),
  makeMainlineMeleeEntry('butcher_cleaver', 2),
  makeMainlineMeleeEntry('twin_whisks', 3),
  makeMainlineMeleeEntry('skewer_lance', 4),
  makeMainlineMeleeEntry('cast_iron_wok', 5),

  // ===================== 3 RANGED WEAPONS =====================
  {
    id: 'starlight_ladle',
    order: 6,
    combatStyle: 'ranged',
    name: STARLIGHT_BASE.name,
    nameZh: '星辉御膳天勺',
    nameKey: 'rl_weapon_starlight_ladle_name',
    taglineKey: 'rl_weapon_starlight_ladle_tagline',
    descKey: 'rl_ranged_trait_starlight_ladle',
    icon: STARLIGHT_BASE.icon,
    tagline: 'Homing starlight staff-ladle · Agile kiting',
    taglineZh: '星辉追踪法杖勺 · 灵动风筝',
    damageMult: STARLIGHT_BASE.damageMult,
    attackSpeedMult: STARLIGHT_BASE.attackSpeedMult,
    rangeDeltaPx: 0,
    arcDeltaDeg: 0,
    knockbackMult: STARLIGHT_BASE.knockbackMult,
    sfxPitchMult: STARLIGHT_BASE.visual.sfxPitchMult,
    spriteUrl: getWeaponSpriteUrl('starlight_ladle'),
    mainlineWeaponId: 'starlight_ladle',
    rangedProfile: {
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
  },
  {
    id: 'pepper_mill_blaster',
    order: 7,
    combatStyle: 'ranged',
    name: 'Twin Pepper Blaster',
    nameZh: '黑椒双管研磨铳',
    nameKey: 'rl_weapon_pepper_mill_blaster_name',
    taglineKey: 'rl_weapon_pepper_mill_blaster_tagline',
    descKey: 'rl_ranged_trait_pepper_mill_blaster',
    icon: '🔫',
    tagline: 'Twin-barrel pepper mill · Rapid crit proc',
    taglineZh: '双管连射研磨铳 · 高频叠暴',
    damageMult: 0.74,
    attackSpeedMult: 1.42,
    rangeDeltaPx: 0,
    arcDeltaDeg: 0,
    knockbackMult: 0.78,
    sfxPitchMult: 1.28,
    spriteUrl: getRogueliteExclusiveWeaponSpriteUrl('pepper_mill_blaster'),
    rangedProfile: {
      weaponId: 'pepper_mill_blaster',
      damageMult: 0.55,
      rangeMult: 0.96,
      projectileSpeed: 680,
      projectileRadius: 7,
      projectileCount: 2,
      parallelOffsetPx: 9,
      pierceCount: 0,
      knockSpeed: 65,
      visualStyle: 'twin_bolt',
      color: '#7dd3fc',
      descKey: 'rl_ranged_trait_pepper_mill_blaster',
    },
  },
  {
    id: 'frost_spit_carbine',
    order: 8,
    combatStyle: 'ranged',
    name: 'Frost-Steel Skewer Carbine',
    nameZh: '霜钢穿刺烤签铳',
    nameKey: 'rl_weapon_frost_spit_carbine_name',
    taglineKey: 'rl_weapon_frost_spit_carbine_tagline',
    descKey: 'rl_ranged_trait_frost_spit_carbine',
    icon: '❄️',
    tagline: 'Long-range frost needle rifle · Line pierce',
    taglineZh: '超远穿刺冰钢铳 · 直线狙杀',
    damageMult: 1.12,
    attackSpeedMult: 0.92,
    rangeDeltaPx: 0,
    arcDeltaDeg: 0,
    knockbackMult: 1.12,
    sfxPitchMult: 0.94,
    spriteUrl: getRogueliteExclusiveWeaponSpriteUrl('frost_spit_carbine'),
    rangedProfile: {
      weaponId: 'frost_spit_carbine',
      damageMult: 1.04,
      rangeMult: 1.25,
      projectileSpeed: 760,
      projectileRadius: 7,
      projectileCount: 1,
      pierceCount: 3,
      knockSpeed: 95,
      visualStyle: 'lance_needle',
      color: '#67e8f9',
      descKey: 'rl_ranged_trait_frost_spit_carbine',
    },
  },
] as const;

export const ROGUELITE_MELEE_WEAPONS: readonly RogueliteWeaponDef[] = ROGUELITE_WEAPONS.filter(
  (w) => w.combatStyle === 'melee',
);

export const ROGUELITE_RANGED_WEAPONS: readonly RogueliteWeaponDef[] = ROGUELITE_WEAPONS.filter(
  (w) => w.combatStyle === 'ranged',
);

export const ROGUELITE_WEAPONS_BY_ID: ReadonlyMap<RogueliteWeaponId, RogueliteWeaponDef> = new Map(
  ROGUELITE_WEAPONS.map((w) => [w.id, w]),
);

export function isRogueliteWeaponId(id: string): id is RogueliteWeaponId {
  return ROGUELITE_WEAPONS_BY_ID.has(id as RogueliteWeaponId);
}

export function getRogueliteWeaponDef(
  id: RogueliteWeaponId | string | undefined | null,
): RogueliteWeaponDef {
  if (typeof id === 'string' && isRogueliteWeaponId(id)) {
    return ROGUELITE_WEAPONS_BY_ID.get(id)!;
  }
  return ROGUELITE_WEAPONS_BY_ID.get(DEFAULT_WEAPON_ID)!;
}

export function getRogueliteWeaponCombatStyle(
  id: RogueliteWeaponId | string | undefined | null,
): RogueliteCombatStyle {
  return getRogueliteWeaponDef(id).combatStyle;
}

export function getRogueliteWeaponSpriteUrl(id: RogueliteWeaponId): string {
  return getRogueliteWeaponDef(id).spriteUrl;
}

export function getRogueliteRangedProfileFromCatalog(
  id: RogueliteWeaponId,
): RogueliteRangedWeaponProfile {
  const def = getRogueliteWeaponDef(id);
  if (def.rangedProfile) return def.rangedProfile;
  return ROGUELITE_WEAPONS_BY_ID.get('starlight_ladle' as RogueliteRangedWeaponId)!.rangedProfile!;
}
