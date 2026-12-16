/**
 * Standalone 8-weapon roster for Roguelite mode ("Hearth Trial" / 灶火试炼):
 * - 5 Melee weapons: directly mirror mainline `WeaponDef` stats & WebP art.
 * - 3 Ranged weapons: `starlight_ladle` (reuses mainline WebP, converted to homing ranged in roguelite)
 *   plus 2 roguelite-exclusive ranged weapons (`pepper_mill_blaster`, `frost_spit_carbine`) using
 *   zero-404 hand-drawn inline SVG Data URLs ready for 1-line WebP swap.
 *
 * Single source of truth: a weapon's `combatStyle` strictly determines melee vs ranged behavior.
 * Zero React dependencies; mainline `src/data/weapons.ts` remains 100% untouched.
 */
import { getWeaponSpriteUrl } from '../assets';
import type { TranslationKey } from '../i18n';
import { DEFAULT_WEAPON_ID, getWeaponDef, type WeaponId } from '../weapons';
import type {
  RogueliteCombatStyle,
  RogueliteRangedWeaponId,
  RogueliteRangedWeaponProfile,
  RogueliteWeaponDef,
  RogueliteWeaponId,
} from './types';

function encodeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Hand-drawn style inline SVG placeholder for Twin Pepper Blaster (`pepper_mill_blaster`).
 * Copper & walnut twin-barrel pepper mill with cold ice-cyan crystal muzzles.
 * Zero network request (never 404s in E2E).
 */
const PEPPER_MILL_BLASTER_SVG_URL = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="pmWood" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c27a3d"/>
      <stop offset="55%" stop-color="#8b4d22"/>
      <stop offset="100%" stop-color="#5c2f12"/>
    </linearGradient>
    <linearGradient id="pmBrass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde68a"/>
      <stop offset="55%" stop-color="#d97706"/>
      <stop offset="100%" stop-color="#92400e"/>
    </linearGradient>
    <linearGradient id="pmSteel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0f2fe"/>
      <stop offset="50%" stop-color="#64748b"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
  </defs>
  <g transform="rotate(-45 48 48)">
    <!-- Twin frost-blue muzzle aura sparks -->
    <circle cx="80" cy="40" r="6.5" fill="#7dd3fc" opacity="0.4"/>
    <circle cx="80" cy="56" r="6.5" fill="#7dd3fc" opacity="0.4"/>
    <!-- Twin metal barrels -->
    <rect x="46" y="34" width="31" height="10" rx="4" fill="url(#pmSteel)" stroke="#23120a" stroke-width="3.2"/>
    <rect x="46" y="50" width="31" height="10" rx="4" fill="url(#pmSteel)" stroke="#23120a" stroke-width="3.2"/>
    <!-- Cold cyan muzzle rings -->
    <rect x="70" y="33" width="8" height="12" rx="3" fill="#bae6fd" stroke="#23120a" stroke-width="2.6"/>
    <rect x="70" y="49" width="8" height="12" rx="3" fill="#bae6fd" stroke="#23120a" stroke-width="2.6"/>
    <!-- Brass barrel clamp -->
    <rect x="52" y="32" width="9" height="30" rx="3" fill="url(#pmBrass)" stroke="#23120a" stroke-width="2.8"/>
    <!-- Carved walnut pepper mill chamber -->
    <rect x="22" y="31" width="28" height="32" rx="9" fill="url(#pmWood)" stroke="#23120a" stroke-width="3.4"/>
    <!-- Decorative grinder crank knob on rear -->
    <rect x="11" y="42" width="12" height="10" rx="3.5" fill="url(#pmBrass)" stroke="#23120a" stroke-width="2.8"/>
    <circle cx="12" cy="47" r="5" fill="#fef3c7" stroke="#23120a" stroke-width="2.6"/>
    <!-- Peppercorn rivets & grip highlight -->
    <circle cx="31" cy="41" r="2.6" fill="#23120a"/>
    <circle cx="39" cy="47" r="2.6" fill="#23120a"/>
    <circle cx="31" cy="53" r="2.6" fill="#23120a"/>
    <path d="M27 36 H45" stroke="#fcd34d" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
    <!-- Crisp star-blue energy glint -->
    <path d="M84 40 L87 37 L84 34 L81 37 Z" fill="#e0f2fe"/>
    <path d="M84 56 L87 53 L84 50 L81 53 Z" fill="#e0f2fe"/>
  </g>
</svg>
`);

/**
 * Hand-drawn style inline SVG placeholder for Frost-Steel Skewer Carbine (`frost_spit_carbine`).
 * Long frost-steel needle barrel with walnut stock and crystalline ice-cyan conduit.
 * Zero network request (never 404s in E2E).
 */
const FROST_SPIT_CARBINE_SVG_URL = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="fsStock" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#b46936"/>
      <stop offset="100%" stop-color="#5c2d12"/>
    </linearGradient>
    <linearGradient id="fsBarrel" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="48%" stop-color="#e0f2fe"/>
      <stop offset="100%" stop-color="#67e8f9"/>
    </linearGradient>
    <linearGradient id="fsCrystal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ecfeff"/>
      <stop offset="55%" stop-color="#67e8f9"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
  </defs>
  <g transform="rotate(-45 48 48)">
    <!-- Frost needle tip glow -->
    <ellipse cx="83" cy="47" rx="8" ry="5.5" fill="#67e8f9" opacity="0.45"/>
    <!-- Walnut carbine stock -->
    <path d="M8 43 L28 41 L32 54 L13 58 Q8 58 8 52 Z" fill="url(#fsStock)" stroke="#23120a" stroke-width="3.2" stroke-linejoin="round"/>
    <!-- Receiver body -->
    <rect x="26" y="38" width="24" height="17" rx="5" fill="#475569" stroke="#23120a" stroke-width="3.2"/>
    <!-- Frost crystal sight/core -->
    <polygon points="33,39 39,30 45,39 39,44" fill="url(#fsCrystal)" stroke="#23120a" stroke-width="2.4"/>
    <!-- Elongated frost-steel skewer barrel -->
    <rect x="46" y="42" width="32" height="9" rx="3.5" fill="url(#fsBarrel)" stroke="#23120a" stroke-width="3"/>
    <!-- Tapered ice-cyan skewer needle muzzle -->
    <polygon points="75,41 91,46.5 75,52" fill="#cffafe" stroke="#23120a" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Twin frost cooling fins -->
    <rect x="54" y="38" width="4.5" height="17" rx="2" fill="#bae6fd" stroke="#23120a" stroke-width="2.2"/>
    <rect x="64" y="39" width="4.5" height="15" rx="2" fill="#bae6fd" stroke="#23120a" stroke-width="2.2"/>
    <!-- Specular frost line -->
    <path d="M49 45 H74" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity="0.9"/>
  </g>
</svg>
`);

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
    // Replace this single line with `assetUrl('sprites/weapon_pepper_mill_blaster.webp')` once WebP art is added.
    spriteUrl: PEPPER_MILL_BLASTER_SVG_URL,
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
    // Replace this single line with `assetUrl('sprites/weapon_frost_spit_carbine.webp')` once WebP art is added.
    spriteUrl: FROST_SPIT_CARBINE_SVG_URL,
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
