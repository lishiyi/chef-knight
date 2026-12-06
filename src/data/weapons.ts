/**
 * Pure data definitions for the 6 equippable Chef Knight weapons ("大厨兵器架").
 * Zero React dependencies.
 *
 * Balance design (verified by headless AI playtest simulation in `weapons.test.ts`):
 * - Weapons 1–5 are distinct playstyle sidegrades calibrated within a tight ±6% effective
 *   clear/DPS envelope (no power creep breaking the pure-additive economy).
 * - Weapon 6 (`starlight_ladle`, unlocked after clearing Biome 8) is a rewarding finale
 *   upgrade (~+14%–18% stronger overall) that shines in Endless Mode & trophy hunting.
 */
import type { BiomeId } from './types';

export type WeaponId =
  | 'iron_spatula'
  | 'butcher_cleaver'
  | 'twin_whisks'
  | 'skewer_lance'
  | 'cast_iron_wok'
  | 'starlight_ladle';

export type WeaponSlashStyle =
  | 'crescent'
  | 'heavy_cleave'
  | 'twin_flurry'
  | 'lance_thrust'
  | 'wok_ring'
  | 'starlight_arc';

export interface WeaponDef {
  readonly id: WeaponId;
  readonly order: number;
  readonly name: string;
  readonly nameZh: string;
  readonly icon: string;
  readonly taglineZh: string;
  readonly passiveNameZh: string;
  readonly passiveDescZh: string;
  /** Biome that must be cleared to unlock this weapon (undefined = starter). */
  readonly unlockByClearingBiome?: BiomeId;
  /** Multiplicative modifier on final slash damage (keeps sidegrade balance tight). */
  readonly damageMult: number;
  /** Multiplicative modifier on attack speed (>1 = faster, <1 = slower). */
  readonly attackSpeedMult: number;
  /** Flat additive attack range delta in pixels. */
  readonly rangeDeltaPx: number;
  /** Flat additive arc delta in degrees (ignored if `forceFullCircle` is true). */
  readonly arcDeltaDeg: number;
  /** If true, weapon always attacks in a full 360° circle around the chef. */
  readonly forceFullCircle?: boolean;
  /** Multiplicative knockback modifier. */
  readonly knockbackMult: number;
  /** Extra Wok Fever combo retention seconds. */
  readonly comboWindowBonusSec?: number;
  /** Reduction to Wok Fever kill threshold (e.g. -3 means 12 kills instead of 15). */
  readonly feverThresholdReduction?: number;
  /** Extra damage bonus % against Elites & Biome Bosses (pure additive). */
  readonly eliteBossBonusPct?: number;
  /** Extra damage bonus % against targets beyond 65% of effective range. */
  readonly sweetSpotBonusPct?: number;
  /** Every Nth slash triggers an extra weapon burst (e.g., cyclone or star wave). */
  readonly procEveryNthSwing?: {
    readonly every: number;
    readonly kind: 'whisk_cyclone' | 'starlight_wave';
    readonly damageMult: number;
    readonly rangeMult: number;
  };
  /** Visual styling for slash trails & UI badges. */
  readonly visual: {
    readonly slashStyle: WeaponSlashStyle;
    readonly primaryColor: string;
    readonly secondaryColor: string;
    readonly glowRgba: string;
    readonly spriteFile: string;
    readonly sfxPitchMult: number;
  };
  /** 1–5 display ratings for the Arsenal comparison card. */
  readonly ratings: {
    readonly power: 1 | 2 | 3 | 4 | 5;
    readonly speed: 1 | 2 | 3 | 4 | 5;
    readonly range: 1 | 2 | 3 | 4 | 5;
    readonly area: 1 | 2 | 3 | 4 | 5;
  };
}

export const DEFAULT_WEAPON_ID: WeaponId = 'iron_spatula';

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'iron_spatula',
    order: 1,
    name: 'Forged Iron Spatula',
    nameZh: '精铁大厨铲',
    icon: '🍳',
    taglineZh: '攻守均衡的经典厨师战铲',
    passiveNameZh: '稳健全能',
    passiveDescZh: '手感均衡无短板，灶火连斩保持窗口额外延长 +0.4 秒。',
    damageMult: 1.0,
    attackSpeedMult: 1.0,
    rangeDeltaPx: 0,
    arcDeltaDeg: 0,
    knockbackMult: 1.0,
    comboWindowBonusSec: 0.4,
    visual: {
      slashStyle: 'crescent',
      primaryColor: '#ffffff',
      secondaryColor: '#e2e8f0',
      glowRgba: '241, 245, 249',
      spriteFile: 'weapon_iron_spatula.webp',
      sfxPitchMult: 1.0,
    },
    ratings: { power: 3, speed: 3, range: 3, area: 3 },
  },
  {
    id: 'butcher_cleaver',
    order: 2,
    name: 'Mithril Butcher Cleaver',
    nameZh: '秘银斩骨重刀',
    icon: '🔪',
    taglineZh: '厚重宽刃，劈斩强敌势大力沉',
    passiveNameZh: '重斩破甲',
    passiveDescZh: '击退力度 +45%，对精英怪与生态头领额外造成 +14% 伤害。',
    unlockByClearingBiome: 'fungal_foyer',
    damageMult: 1.14,
    attackSpeedMult: 0.78,
    rangeDeltaPx: 6,
    arcDeltaDeg: 10,
    knockbackMult: 1.45,
    eliteBossBonusPct: 0.14,
    visual: {
      slashStyle: 'heavy_cleave',
      primaryColor: '#fca5a5',
      secondaryColor: '#ef4444',
      glowRgba: '248, 113, 113',
      spriteFile: 'weapon_butcher_cleaver.webp',
      sfxPitchMult: 0.82,
    },
    ratings: { power: 5, speed: 2, range: 3, area: 4 },
  },
  {
    id: 'twin_whisks',
    order: 3,
    name: 'Gale Twin Whisks',
    nameZh: '疾风双打蛋器',
    icon: '🥢',
    taglineZh: '高速双持连打，卷起旋风残影',
    passiveNameZh: '旋风叠斩',
    passiveDescZh: '极高攻速轻松叠满连斩，每第 4 下挥击在身周爆出一圈疾风气旋（0.45× 伤害）。',
    unlockByClearingBiome: 'seafood_sewers',
    damageMult: 0.67,
    attackSpeedMult: 1.44,
    rangeDeltaPx: -6,
    arcDeltaDeg: -6,
    knockbackMult: 0.78,
    procEveryNthSwing: {
      every: 4,
      kind: 'whisk_cyclone',
      damageMult: 0.45,
      rangeMult: 1.15,
    },
    visual: {
      slashStyle: 'twin_flurry',
      primaryColor: '#7dd3fc',
      secondaryColor: '#38bdf8',
      glowRgba: '56, 189, 248',
      spriteFile: 'weapon_twin_whisks.webp',
      sfxPitchMult: 1.24,
    },
    ratings: { power: 2, speed: 5, range: 2, area: 3 },
  },
  {
    id: 'skewer_lance',
    order: 4,
    name: 'Searing Skewer Lance',
    nameZh: '炙烤穿串长签',
    icon: '🍢',
    taglineZh: '超远矩形穿刺廊道，单点爆破与远程风筝利器',
    passiveNameZh: '穿心连串',
    passiveDescZh:
      '超长矩形直线穿刺（广角挥砍转为加宽廊道），命中远端甜点区（>62% 射程）伤害额外 +24%。',
    unlockByClearingBiome: 'juicy_jungle',
    damageMult: 1.19,
    attackSpeedMult: 1.04,
    rangeDeltaPx: 52,
    arcDeltaDeg: -42,
    knockbackMult: 1.12,
    sweetSpotBonusPct: 0.24,
    visual: {
      slashStyle: 'lance_thrust',
      primaryColor: '#fde047',
      secondaryColor: '#f59e0b',
      glowRgba: '250, 204, 21',
      spriteFile: 'weapon_skewer_lance.webp',
      sfxPitchMult: 1.12,
    },
    ratings: { power: 5, speed: 3, range: 5, area: 2 },
  },
  {
    id: 'cast_iron_wok',
    order: 5,
    name: 'Volcanic Cast-Iron Wok',
    nameZh: '火山铸铁炒锅',
    icon: '🥘',
    taglineZh: '360° 全周旋砸，无死角爆炒清场',
    passiveNameZh: '爆炒震波',
    passiveDescZh: '挥击恒为 360° 全方位震荡波，点燃「猛火狂热」所需连斩门槛降低 3 杀。',
    unlockByClearingBiome: 'sizzling_volcano',
    damageMult: 0.95,
    attackSpeedMult: 0.86,
    rangeDeltaPx: -4,
    arcDeltaDeg: 0,
    forceFullCircle: true,
    knockbackMult: 1.35,
    feverThresholdReduction: 3,
    visual: {
      slashStyle: 'wok_ring',
      primaryColor: '#fdba74',
      secondaryColor: '#f97316',
      glowRgba: '251, 146, 60',
      spriteFile: 'weapon_cast_iron_wok.webp',
      sfxPitchMult: 0.78,
    },
    ratings: { power: 4, speed: 2, range: 2, area: 5 },
  },
  {
    id: 'starlight_ladle',
    order: 6,
    name: 'Starlight Imperial Ladle',
    nameZh: '星辉御厨金勺',
    icon: '🌌',
    taglineZh: '通关星辉御膳殿解锁的终极神兵',
    passiveNameZh: '星辉余波',
    passiveDescZh:
      '广域星芒挥洒，每第 3 下挥砍向前方释放一道穿透星辉波（0.38× 伤害），综合战力略胜一筹！',
    unlockByClearingBiome: 'starlight_royal_kitchen',
    damageMult: 0.94,
    attackSpeedMult: 1.02,
    rangeDeltaPx: 14,
    arcDeltaDeg: 14,
    knockbackMult: 1.15,
    comboWindowBonusSec: 0.3,
    procEveryNthSwing: {
      every: 3,
      kind: 'starlight_wave',
      damageMult: 0.38,
      rangeMult: 1.32,
    },
    visual: {
      slashStyle: 'starlight_arc',
      primaryColor: '#e9d5ff',
      secondaryColor: '#facc15',
      glowRgba: '192, 132, 252',
      spriteFile: 'weapon_starlight_ladle.webp',
      sfxPitchMult: 1.08,
    },
    ratings: { power: 5, speed: 4, range: 4, area: 5 },
  },
];

export const WEAPONS_BY_ID: ReadonlyMap<WeaponId, WeaponDef> = new Map(
  WEAPONS.map((w) => [w.id, w]),
);

export function getWeaponDef(id: string | undefined | null): WeaponDef {
  if (id && WEAPONS_BY_ID.has(id as WeaponId)) {
    return WEAPONS_BY_ID.get(id as WeaponId)!;
  }
  return WEAPONS[0]!;
}

/** Computes all weapons unlocked by starter + cleared biomes (plus any explicitly stored IDs). */
export function computeUnlockedWeaponIds(
  clearedBiomes: readonly BiomeId[],
  storedUnlocked: readonly WeaponId[] = [],
): WeaponId[] {
  const clearedSet = new Set<BiomeId>(clearedBiomes);
  const unlockedSet = new Set<WeaponId>(storedUnlocked);
  for (const weapon of WEAPONS) {
    if (!weapon.unlockByClearingBiome || clearedSet.has(weapon.unlockByClearingBiome)) {
      unlockedSet.add(weapon.id);
    }
  }
  return WEAPONS.filter((w) => unlockedSet.has(w.id)).map((w) => w.id);
}

export const WEAPON_MASTERY_THRESHOLDS = [60, 200, 500] as const;
export const WEAPON_MASTERY_BOSS_KILL_WEIGHT = 10;
export const WEAPON_MASTERY_MAX_STARS = 3;
export const WEAPON_MASTERY_MAX_TOTAL_STARS = WEAPONS.length * WEAPON_MASTERY_MAX_STARS;
export const WEAPON_MASTERY_DAMAGE_PER_STAR = 0.0075;
export const WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON = 0.015;

export interface WeaponMasteryTierDef {
  readonly stars: 1 | 2 | 3;
  readonly threshold: number;
  readonly labelZh: string;
  readonly frameTone: 'bronze' | 'silver' | 'gold';
}

export const WEAPON_MASTERY_TIERS: readonly WeaponMasteryTierDef[] = [
  { stars: 1, threshold: WEAPON_MASTERY_THRESHOLDS[0], labelZh: '1★ 熟手', frameTone: 'bronze' },
  { stars: 2, threshold: WEAPON_MASTERY_THRESHOLDS[1], labelZh: '2★ 精练', frameTone: 'silver' },
  { stars: 3, threshold: WEAPON_MASTERY_THRESHOLDS[2], labelZh: '3★ 宗师', frameTone: 'gold' },
] as const;

export interface WeaponMasteryInfo {
  readonly kills: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly tierLabelZh: string;
  readonly frameTone: 'none' | 'bronze' | 'silver' | 'gold';
  readonly nextThreshold: number | null;
  readonly prevThreshold: number;
  readonly progressRatio: number;
}

export interface WeaponMasteryBonusTotals {
  readonly totalStars: number;
  readonly maxStars: number;
  readonly masteredWeaponCount: number;
  /** Global additive attack damage bonus (+0.75% per ★ across all 6 weapons, max +13.5%). */
  readonly damageBonusPct: number;
  /** Global additive movement speed bonus (+1.5% per 3★ mastered weapon, max +9%). */
  readonly moveSpeedBonusPct: number;
  /** @deprecated Scheme C moved 3★ resonance to moveSpeedBonusPct; kept at 0 until Session 1B UI sync. */
  readonly rangeBonusPct: number;
}

/**
 * Computes permanent 1–3★ Weapon Mastery tier & progress for a single weapon
 * based on weighted kill count while equipped (enemy = +1, boss = +10; thresholds 60 / 200 / 500).
 */
export function getWeaponMastery(kills: number): WeaponMasteryInfo {
  const safeKills = Math.max(0, Math.floor(Number.isFinite(kills) ? kills : 0));
  let matched: WeaponMasteryTierDef | null = null;
  let nextTier: WeaponMasteryTierDef | null = null;

  for (const tier of WEAPON_MASTERY_TIERS) {
    if (safeKills >= tier.threshold) {
      matched = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  const stars: 0 | 1 | 2 | 3 = matched ? matched.stars : 0;
  const prevThreshold = matched ? matched.threshold : 0;
  const nextThreshold = nextTier ? nextTier.threshold : null;
  const progressRatio =
    nextThreshold === null
      ? 1
      : Math.max(
          0,
          Math.min(1, (safeKills - prevThreshold) / Math.max(1, nextThreshold - prevThreshold)),
        );

  return {
    kills: safeKills,
    stars,
    tierLabelZh: matched ? matched.labelZh : '初学',
    frameTone: matched ? matched.frameTone : 'none',
    nextThreshold,
    prevThreshold,
    progressRatio,
  };
}

/**
 * Aggregates global passive Weapon Mastery resonance across all 6 canonical weapons.
 * Strictly returns 0 bonuses when `weaponKillCounts` is empty or below 1★.
 */
export function computeWeaponMasteryBonuses(
  weaponKillCounts?: Readonly<Record<string, number>>,
): WeaponMasteryBonusTotals {
  let totalStars = 0;
  let masteredWeaponCount = 0;

  if (weaponKillCounts) {
    for (const weapon of WEAPONS) {
      const { stars } = getWeaponMastery(weaponKillCounts[weapon.id] ?? 0);
      totalStars += stars;
      if (stars >= WEAPON_MASTERY_MAX_STARS) {
        masteredWeaponCount += 1;
      }
    }
  }

  return {
    totalStars,
    maxStars: WEAPON_MASTERY_MAX_TOTAL_STARS,
    masteredWeaponCount,
    damageBonusPct:
      totalStars > 0 ? Number((totalStars * WEAPON_MASTERY_DAMAGE_PER_STAR).toFixed(4)) : 0,
    moveSpeedBonusPct:
      masteredWeaponCount > 0
        ? Number((masteredWeaponCount * WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON).toFixed(4))
        : 0,
    rangeBonusPct: 0,
  };
}

export function areAllWeaponsMaxMastered(
  weaponKillCounts: Readonly<Record<string, number>>,
): boolean {
  if (WEAPONS.length === 0) return false;
  for (const weapon of WEAPONS) {
    if (getWeaponMastery(weaponKillCounts[weapon.id] ?? 0).stars < WEAPON_MASTERY_MAX_STARS) {
      return false;
    }
  }
  return true;
}
