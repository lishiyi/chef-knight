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
import type { BlessingId } from './blessings';
import type { BossId } from './bosses';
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

export type WeaponRefinedProcKind =
  | 'spatula_wave'
  | 'cleaver_fissure'
  | 'whisk_twin_cyclone'
  | 'lance_spark_burst'
  | 'wok_aftershock'
  | 'starlight_cascade';

export interface WeaponActiveMasteryPerStar {
  /** Additive basic-attack damage bonus per mastery ★ while this weapon is equipped. */
  readonly damageBonusPct?: number;
  /** Flat additive basic-attack range bonus (px) per mastery ★ while equipped. */
  readonly rangeBonusPx?: number;
  /** Flat additive basic-attack arc bonus (deg) per mastery ★ while equipped. */
  readonly arcBonusDeg?: number;
  /** Concise per-star description for Arsenal UI (English). */
  readonly perStarDesc: string;
  /** Concise per-star description for Arsenal UI. */
  readonly perStarDescZh: string;
}

export interface WeaponRefinementCost {
  readonly greenGems: number;
  readonly redGems: number;
}

export interface WeaponRefinementDef {
  readonly materialId: string;
  readonly materialName: string;
  readonly materialNameZh: string;
  readonly materialDesc: string;
  readonly materialDescZh: string;
  readonly dropBossId: BossId;
  readonly refinedTitle: string;
  readonly refinedTitleZh: string;
  readonly refinedDesc: string;
  readonly refinedDescZh: string;
  readonly accentColor: string;
  readonly accentRgb: string;
  readonly cost: WeaponRefinementCost;
}

export interface WeaponDef {
  readonly id: WeaponId;
  readonly order: number;
  readonly name: string;
  readonly nameZh: string;
  readonly icon: string;
  readonly tagline: string;
  readonly taglineZh: string;
  readonly passiveName: string;
  readonly passiveNameZh: string;
  readonly passiveDesc: string;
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
  /** Equipped-only mastery scaling per star (distinct per weapon; basic-attack-only). */
  readonly masteryPerStar: WeaponActiveMasteryPerStar;
  /** Boss-dropped exclusive refinement material & awakened basic-attack identity. */
  readonly refinement: WeaponRefinementDef;
  /** Gently weighted between-layer blessings that complement this weapon's combat style. */
  readonly preferredBlessings: readonly BlessingId[];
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
    tagline: 'Balanced classic chef battle spatula for offense and defense',
    taglineZh: '攻守均衡的经典厨师战铲',
    passiveName: 'Steady All-Rounder',
    passiveNameZh: '稳健全能',
    passiveDesc:
      'Balanced handling with no weaknesses; extends Wok Fever combo retention by +0.4s.',
    passiveDescZh: '手感均衡无短板，灶火连斩保持窗口额外延长 +0.4 秒。',
    damageMult: 1.0,
    attackSpeedMult: 1.0,
    rangeDeltaPx: 0,
    arcDeltaDeg: 0,
    knockbackMult: 1.0,
    comboWindowBonusSec: 0.4,
    masteryPerStar: {
      damageBonusPct: 0.02,
      rangeBonusPx: 4,
      perStarDesc: 'Basic ATK +2% · Range +4px / ★',
      perStarDescZh: '普攻伤害 +2% · 射程 +4px / ★',
    },
    refinement: {
      materialId: 'refine_iron_spatula',
      materialName: 'Ancient Spore Iron Core',
      materialNameZh: '古菌锻铁芯',
      materialDesc:
        'A supple dark-iron core tempered beneath the Mushroom King’s cap, letting the spatula unleash blazing stir-fry shockwaves.',
      materialDescZh: '菌菇王伞冠下淬炼百年的柔韧玄铁芯，可令大厨铲挥出炽焰翻炒气刃。',
      dropBossId: 'boss_mushroom_king',
      refinedTitle: 'Blazing Stir-Fry Spatula',
      refinedTitleZh: '炽焰翻炒铲',
      refinedDesc:
        'Basic slashes evolve into dual-layer golden flame crescents; every 3rd swing launches a forward heatwave blade (0.26× DMG, +28px range).',
      refinedDescZh:
        '普攻进化为金白双层烈焰月牙；每第 3 下挥砍向前推射一道延伸热浪气刃（0.26× 伤害，射程 +28px）。',
      accentColor: '#fbbf24',
      accentRgb: '251, 191, 36',
      cost: { greenGems: 25, redGems: 3 },
    },
    preferredBlessings: [
      'blessing_fierce_flame',
      'blessing_momentum_dash',
      'blessing_bountiful_pot',
    ],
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
    tagline: 'Heavy broad blade built for crushing mighty foes',
    taglineZh: '厚重宽刃，劈斩强敌势大力沉',
    passiveName: 'Armor-Shattering Cleave',
    passiveNameZh: '重斩破甲',
    passiveDesc: '+45% knockback force and +14% bonus damage against Elites and Biome Bosses.',
    passiveDescZh: '击退力度 +45%，对精英怪与生态头领额外造成 +14% 伤害。',
    unlockByClearingBiome: 'fungal_foyer',
    damageMult: 1.14,
    attackSpeedMult: 0.84,
    rangeDeltaPx: 6,
    arcDeltaDeg: 10,
    knockbackMult: 1.45,
    eliteBossBonusPct: 0.14,
    masteryPerStar: {
      damageBonusPct: 0.03,
      arcBonusDeg: 4,
      perStarDesc: 'Basic ATK +3% · Arc +4° / ★',
      perStarDescZh: '普攻伤害 +3% · 扇角 +4° / ★',
    },
    refinement: {
      materialId: 'refine_butcher_cleaver',
      materialName: 'Permafrost Mithril Whetstone',
      materialNameZh: '霜晶秘银砥石',
      materialDesc:
        'An eternal-frost whetstone treasured by the Frost Yeti King; once honed, every heavy cleave splits the earth in sparks.',
      materialDescZh: '极寒雪怪王珍藏的永冻磨刀晶石，开刃后重刀每斩皆可裂地迸火。',
      dropBossId: 'boss_frost_yeti_king',
      refinedTitle: 'Earthsplitter Crimson Cleaver',
      refinedTitleZh: '裂地赤刃刀',
      refinedDesc:
        'Basic slashes evolve into crimson-gold serrated cleaves, sending a molten ground fissure forward on every swing (+34px, +0.14× shockwave DMG).',
      refinedDescZh:
        '普攻进化为赤金双层重锯刃，每次劈砍沿中轴线向前劈出延伸熔裂地痕（+34px，额外造成 0.14× 震荡伤害）。',
      accentColor: '#fb7185',
      accentRgb: '251, 113, 133',
      cost: { greenGems: 55, redGems: 5 },
    },
    preferredBlessings: [
      'blessing_fierce_flame',
      'blessing_hunter_instinct',
      'blessing_ember_splash',
    ],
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
    tagline: 'Blistering dual-wield flurries whipping up cyclone afterimages',
    taglineZh: '高速双持连打，卷起旋风残影',
    passiveName: 'Cyclone Flurry',
    passiveNameZh: '旋风叠斩',
    passiveDesc:
      'Ultra-fast attack speed builds combos effortlessly; every 4th swing bursts a gale cyclone around you (0.45× DMG).',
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
    masteryPerStar: {
      damageBonusPct: 0.015,
      rangeBonusPx: 6,
      perStarDesc: 'Range +6px · Basic ATK +1.5% / ★',
      perStarDescZh: '普攻射程 +6px · 伤害 +1.5% / ★',
    },
    refinement: {
      materialId: 'refine_twin_whisks',
      materialName: 'Queen’s Gale Crystal Coil',
      materialNameZh: '蜂皇疾风晶簧',
      materialDesc:
        'A golden wind-coil condensed from the Honey Queen’s rapid wingbeats, empowering the twin whisks with dual-ring tornadoes.',
      materialDescZh: '蜂巢女皇高频振翅凝成的黄金风簧，令双打蛋器卷起双环龙卷气旋。',
      dropBossId: 'boss_honey_queen',
      refinedTitle: 'Twin Tempest Whisks',
      refinedTitleZh: '双飓连舞器',
      refinedDesc:
        'Basic swings upgrade to triple cyan-white crosswinds; every 4th hit unleashes a dual-ring tornado (+6% radius, 0.56× DMG) that gently pulls outer foes inward.',
      refinedDescZh:
        '普攻升级为三道青白交叉风丝弧；第 4 击进化为内外双环龙卷气旋（范围 +6%、倍率 0.56×）并轻微旋拢外围小怪。',
      accentColor: '#38bdf8',
      accentRgb: '56, 189, 248',
      cost: { greenGems: 65, redGems: 6 },
    },
    preferredBlessings: ['blessing_swift_chop', 'blessing_crit_sear', 'blessing_momentum_dash'],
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
    tagline: 'Long-reach piercing corridor ideal for sniping and kiting',
    taglineZh: '超远矩形穿刺廊道，单点爆破与远程风筝利器',
    passiveName: 'Skewer Pierce',
    passiveNameZh: '穿心连串',
    passiveDesc:
      'Long rectangular piercing thrust (arc bonuses widen the corridor); hitting the sweet spot (>62% range) deals +15% bonus damage.',
    passiveDescZh:
      '超长矩形直线穿刺（广角挥砍转为加宽廊道），命中远端甜点区（>62% 射程）伤害额外 +15%。',
    unlockByClearingBiome: 'juicy_jungle',
    damageMult: 1.19,
    attackSpeedMult: 1.04,
    rangeDeltaPx: 52,
    arcDeltaDeg: -42,
    knockbackMult: 1.12,
    sweetSpotBonusPct: 0.15,
    masteryPerStar: {
      damageBonusPct: 0.015,
      rangeBonusPx: 8,
      perStarDesc: 'Range +8px · Basic ATK +1.5% / ★',
      perStarDescZh: '普攻射程 +8px · 伤害 +1.5% / ★',
    },
    refinement: {
      materialId: 'refine_skewer_lance',
      materialName: 'Sizzling Skewer Flame Core',
      materialNameZh: '炙油炽签炎核',
      materialDesc:
        'A blazing grill core forged inside the Pepperoni Duke, splitting the piercing lance into a trident of searing fire.',
      materialDescZh: '炙油香肠王体内凝练的高温烧烤炎核，可令穿刺光枪化出三叉炙焰。',
      dropBossId: 'boss_pepperoni_duke',
      refinedTitle: 'Trident Flame Skewer',
      refinedTitleZh: '三叉炙焰签',
      refinedDesc:
        'Thrusts evolve into a triple-flame corridor (+5px half-width); sweet-spot hits burst an 8-point spark splash (0.24× DMG).',
      refinedDescZh:
        '穿刺光束进化为三叉炽焰廊道（廊道半宽 +5px），命中远端甜点区时绽放八芒星火花溅射（0.24× 伤害）。',
      accentColor: '#facc15',
      accentRgb: '250, 204, 21',
      cost: { greenGems: 35, redGems: 4 },
    },
    preferredBlessings: ['blessing_crit_sear', 'blessing_wide_cleave', 'blessing_hunter_instinct'],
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
    tagline: 'Full 360° spinning smash for zero-blindspot crowd clearing',
    taglineZh: '360° 全周旋砸，无死角爆炒清场',
    passiveName: 'Wok Shockwave',
    passiveNameZh: '爆炒震波',
    passiveDesc:
      'Every swing is a full 360° shockwave; reduces the kill combo needed to ignite Wok Fever by 3 kills.',
    passiveDescZh: '挥击恒为 360° 全方位震荡波，点燃「猛火狂热」所需连斩门槛降低 3 杀。',
    unlockByClearingBiome: 'sizzling_volcano',
    damageMult: 0.95,
    attackSpeedMult: 0.86,
    rangeDeltaPx: -4,
    arcDeltaDeg: 0,
    forceFullCircle: true,
    knockbackMult: 1.35,
    feverThresholdReduction: 3,
    masteryPerStar: {
      damageBonusPct: 0.015,
      rangeBonusPx: 6,
      perStarDesc: '360° Radius +6px · Basic ATK +1.5% / ★',
      perStarDescZh: '360° 半径 +6px · 伤害 +1.5% / ★',
    },
    refinement: {
      materialId: 'refine_cast_iron_wok',
      materialName: 'Ember Wyrm Iron Soul',
      materialNameZh: '赤焰龙炉铁魄',
      materialDesc:
        'Volcanic iron tempered by the Ember Wyrm’s dragonfire, bestowing twin magma rings and four-way wok flames.',
      materialDescZh: '赤焰龙王龙息熔炼的火山玄铁心魄，赋予炒锅熔岩双环与四向锅气火舌。',
      dropBossId: 'boss_ember_wyrm',
      refinedTitle: 'Twin-Magma Ring Wok',
      refinedTitleZh: '熔岩双环锅',
      refinedDesc:
        '360° shockwave upgrades into a white-hot inner ring, spinning magma outer ring & 4-way flame tongues; every 3rd slam triggers an expanding aftershock (+22px, 0.40× DMG).',
      refinedDescZh:
        '360° 震波升级为白热内环与旋转熔岩外环 + 四向火舌；每第 3 下爆炒额外释放一圈外扩余震环（+22px，0.40× 伤害）。',
      accentColor: '#fb923c',
      accentRgb: '251, 146, 60',
      cost: { greenGems: 45, redGems: 5 },
    },
    preferredBlessings: ['blessing_wide_cleave', 'blessing_ember_splash', 'blessing_rush_quota'],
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
    tagline: 'Ultimate culinary relic unlocked by clearing Starlight Royal Kitchen',
    taglineZh: '通关星辉御膳殿解锁的终极神兵',
    passiveName: 'Starlight Afterwave',
    passiveNameZh: '星辉余波',
    passiveDesc:
      'Sweeping starlight arcs; every 3rd swing unleashes a piercing starlight wave forward (0.38× DMG) with superior all-around power!',
    passiveDescZh:
      '广域星芒挥洒，每第 3 下挥砍向前方释放一道穿透星辉波（0.38× 伤害），综合战力略胜一筹！',
    unlockByClearingBiome: 'starlight_royal_kitchen',
    damageMult: 1.0,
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
    masteryPerStar: {
      damageBonusPct: 0.02,
      rangeBonusPx: 5,
      arcBonusDeg: 3,
      perStarDesc: 'Basic ATK +2% · Range +5px · Arc +3° / ★',
      perStarDescZh: '普攻伤害 +2% · 射程 +5px · 扇角 +3° / ★',
    },
    refinement: {
      materialId: 'refine_starlight_ladle',
      materialName: 'Astral Core Gilded Crystal',
      materialNameZh: '星核鎏金辉晶',
      materialDesc:
        'A galactic core crystal housed in the Starlight Maitre’s chest, awakening the ladle’s dormant twin star-cascade waves.',
      materialDescZh: '星辉大厨魔像胸口蕴藏的银河星核，可唤醒金勺沉睡的星瀑双波。',
      dropBossId: 'boss_starlight_maitre',
      refinedTitle: 'Galactic Star-Cascade Ladle',
      refinedTitleZh: '银河星瀑勺',
      refinedDesc:
        'Slashes transform into violet-gold galactic ribbons with stardust trails; every 3rd swing fires a dual staggered star-cascade wave (0.54× DMG, +12% width & range).',
      refinedDescZh:
        '挥砍化作紫金双色银河星带与流光星屑；第 3 击进化为双层交错星瀑宽波（倍率 0.54×、波幅与射程 +12%）。',
      accentColor: '#c084fc',
      accentRgb: '192, 132, 252',
      cost: { greenGems: 80, redGems: 7 },
    },
    preferredBlessings: [
      'blessing_signature_overclock',
      'blessing_wide_cleave',
      'blessing_crit_sear',
    ],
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

export const WEAPON_BY_REFINEMENT_BOSS_ID: ReadonlyMap<BossId, WeaponDef> = new Map(
  WEAPONS.map((w) => [w.refinement.dropBossId, w]),
);

export function getWeaponDef(id: string | undefined | null): WeaponDef {
  if (id && WEAPONS_BY_ID.has(id as WeaponId)) {
    return WEAPONS_BY_ID.get(id as WeaponId)!;
  }
  return WEAPONS[0]!;
}

export function getWeaponByRefinementBossId(
  bossId: BossId | undefined | null,
): WeaponDef | undefined {
  if (!bossId) return undefined;
  return WEAPON_BY_REFINEMENT_BOSS_ID.get(bossId);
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

export const WEAPON_MASTERY_THRESHOLDS = [1000, 3000, 7500] as const;
export const WEAPON_MASTERY_BOSS_KILL_WEIGHT = 10;
export const WEAPON_MASTERY_MAX_STARS = 3;
export const WEAPON_MASTERY_MAX_TOTAL_STARS = WEAPONS.length * WEAPON_MASTERY_MAX_STARS;
export const WEAPON_MASTERY_DAMAGE_PER_STAR = 0.0075;
export const WEAPON_MASTERY_MOVE_SPEED_PER_MAX_WEAPON = 0.015;

export const WEAPON_REFINEMENT_BASE_CHANCE = 0.03;
export const WEAPON_REFINEMENT_PITY_STEP = 0.0075;
export const WEAPON_REFINEMENT_PITY_GUARANTEE = 35;

export const DAILY_FEATURED_WEAPON_MASTERY_MULT = 1.35;

export interface WeaponMasteryTierDef {
  readonly stars: 1 | 2 | 3;
  readonly threshold: number;
  readonly label: string;
  readonly labelZh: string;
  readonly frameTone: 'bronze' | 'silver' | 'gold';
}

export const WEAPON_MASTERY_TIERS: readonly WeaponMasteryTierDef[] = [
  {
    stars: 1,
    threshold: WEAPON_MASTERY_THRESHOLDS[0],
    label: '1★ Adept',
    labelZh: '1★ 熟手',
    frameTone: 'bronze',
  },
  {
    stars: 2,
    threshold: WEAPON_MASTERY_THRESHOLDS[1],
    label: '2★ Veteran',
    labelZh: '2★ 精练',
    frameTone: 'silver',
  },
  {
    stars: 3,
    threshold: WEAPON_MASTERY_THRESHOLDS[2],
    label: '3★ Master',
    labelZh: '3★ 宗师',
    frameTone: 'gold',
  },
] as const;

export interface WeaponMasteryInfo {
  readonly kills: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly tierLabel: string;
  readonly tierLabelZh: string;
  readonly frameTone: 'none' | 'bronze' | 'silver' | 'gold';
  readonly nextThreshold: number | null;
  readonly prevThreshold: number;
  readonly progressRatio: number;
}

export interface WeaponActiveMasteryBonus {
  readonly weaponId: WeaponId;
  readonly stars: 0 | 1 | 2 | 3;
  /** Additive basic-attack damage bonus applied only while this weapon is equipped. */
  readonly damageBonusPct: number;
  /** Additive basic-attack range bonus (px) applied only while this weapon is equipped. */
  readonly rangeBonusPx: number;
  /** Additive basic-attack arc bonus (deg) applied only while this weapon is equipped. */
  readonly arcBonusDeg: number;
}

export interface WeaponMasteryBonusTotals {
  readonly totalStars: number;
  readonly maxStars: number;
  readonly masteredWeaponCount: number;
  /** Additive basic-attack damage bonus (+0.75% per ★ across all 6 weapons, max +13.5%). */
  readonly damageBonusPct: number;
  /** Global additive movement speed bonus (+1.5% per 3★ mastered weapon, max +9%). */
  readonly moveSpeedBonusPct: number;
}

/**
 * Computes effective drop chance for an exclusive Boss weapon refinement material
 * with hidden bad-luck protection (3% base + 0.75% per miss, guaranteed on 35th defeat).
 */
export function getWeaponRefinementDropChance(missCount: number): number {
  const safeMiss = Math.max(0, Math.floor(Number.isFinite(missCount) ? missCount : 0));
  if (safeMiss + 1 >= WEAPON_REFINEMENT_PITY_GUARANTEE) return 1;
  return Math.min(1, WEAPON_REFINEMENT_BASE_CHANCE + safeMiss * WEAPON_REFINEMENT_PITY_STEP);
}

/**
 * Computes permanent 1–3★ Weapon Mastery tier & progress for a single weapon
 * based on weighted kill count while equipped (enemy = +1, boss = +10; thresholds 1000 / 3000 / 7500).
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
    tierLabel: matched ? matched.label : 'Novice',
    tierLabelZh: matched ? matched.labelZh : '初学',
    frameTone: matched ? matched.frameTone : 'none',
    nextThreshold,
    prevThreshold,
    progressRatio,
  };
}

/**
 * Computes weapon-specific basic-attack bonuses granted only while `weaponId` is equipped.
 * Strictly returns 0 bonuses at 0★ so early-game / baseline behavior stays untouched.
 */
export function getWeaponActiveMasteryBonus(
  weaponId: WeaponId,
  kills: number,
): WeaponActiveMasteryBonus {
  const weapon = getWeaponDef(weaponId);
  const { stars } = getWeaponMastery(kills);
  if (stars <= 0) {
    return {
      weaponId: weapon.id,
      stars: 0,
      damageBonusPct: 0,
      rangeBonusPx: 0,
      arcBonusDeg: 0,
    };
  }
  const per = weapon.masteryPerStar;
  return {
    weaponId: weapon.id,
    stars,
    damageBonusPct: per.damageBonusPct ? Number((per.damageBonusPct * stars).toFixed(4)) : 0,
    rangeBonusPx: per.rangeBonusPx ? per.rangeBonusPx * stars : 0,
    arcBonusDeg: per.arcBonusDeg ? per.arcBonusDeg * stars : 0,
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

export function hasAnyRefinedWeapon(refinedWeapons: Readonly<Record<string, number>>): boolean {
  for (const weapon of WEAPONS) {
    if ((refinedWeapons[weapon.id] ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

export function areAllWeaponsRefined(refinedWeapons: Readonly<Record<string, number>>): boolean {
  if (WEAPONS.length === 0) return false;
  for (const weapon of WEAPONS) {
    if ((refinedWeapons[weapon.id] ?? 0) <= 0) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministically rotates 1 unlocked weapon as the "Today's Featured Weapon" ("今日趁手神兵")
 * based on `businessDay` once at least 2 weapons are unlocked, encouraging Arsenal rotation.
 */
export function getDailyFeaturedWeaponId(
  businessDay: number,
  unlockedWeapons: readonly WeaponId[],
): WeaponId | null {
  const validUnlocked = WEAPONS.filter((w) => unlockedWeapons.includes(w.id));
  if (validUnlocked.length < 2) return null;
  const safeDay = Math.max(1, Math.floor(Number.isFinite(businessDay) ? businessDay : 1));
  const idx = (safeDay - 1) % validUnlocked.length;
  return validUnlocked[idx]!.id;
}
