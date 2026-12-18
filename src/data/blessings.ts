/**
 * Pure data module for Between-Layer Temporary Stove Blessings (18 blessings × 4 rarities).
 * Zero React dependencies.
 *
 * Rarity tiers:
 * - common   (普通 · neutral gray, no suffix)
 * - uncommon (罕见 · sapphire blue, " II")
 * - rare     (稀有 · mystic purple, " III")
 * - epic     (史诗 · blazing orange, " IV")
 */

import type { Locale } from './i18n';
import { BIOMES, type BiomeDef } from './stages';
import type { BiomeId } from './types';

const BIOMES_BY_ID_LOCAL: ReadonlyMap<BiomeId, BiomeDef> = new Map(
  BIOMES.map((biome) => [biome.id, biome]),
);

export type BlessingCategory = 'offense' | 'harvest' | 'tempo';

export type BlessingRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export type BlessingId =
  // Offense (6)
  | 'blessing_fierce_flame'
  | 'blessing_swift_chop'
  | 'blessing_wide_cleave'
  | 'blessing_crit_sear'
  | 'blessing_signature_overclock'
  | 'blessing_ember_splash'
  // Harvest (6)
  | 'blessing_bountiful_pot'
  | 'blessing_spice_breeze'
  | 'blessing_gem_radar'
  | 'blessing_elite_magnet'
  | 'blessing_golden_garnish'
  | 'blessing_chest_feast'
  // Tempo & Survival (6)
  | 'blessing_slow_simmer'
  | 'blessing_warm_broth'
  | 'blessing_hunter_instinct'
  | 'blessing_iron_apron'
  | 'blessing_momentum_dash'
  | 'blessing_rush_quota';

export interface BlessingTierValues {
  /** Additive melee/total damage bonus (e.g. 0.08 = +8%). */
  readonly damageBonus?: number;
  /** Additive attack speed multiplier bonus (e.g. 0.08 = +8%). */
  readonly attackSpeedBonus?: number;
  /** Flat attack range bonus in px. */
  readonly rangeBonusPx?: number;
  /** Flat attack arc bonus in degrees. */
  readonly arcBonusDeg?: number;
  /** Critical strike chance (0..1). */
  readonly critChance?: number;
  /** Critical strike multiplier when critting (e.g. 1.6 = 160%). */
  readonly critMult?: number;
  /** Signature skill cooldown reduction (e.g. 0.08 = -8% CD). */
  readonly sigCdReduction?: number;
  /** Signature skill damage bonus (e.g. 0.08 = +8%). */
  readonly sigPowerBonus?: number;
  /** Splash chance on melee hit (0..1). */
  readonly splashChance?: number;
  /** Splash damage ratio of hit damage (e.g. 0.30 = 30%). */
  readonly splashRatio?: number;
  /** Additive ingredient drop bonus (e.g. 0.15 = +15%). */
  readonly dropBonus?: number;
  /** Instant seasoning bags granted on pick. */
  readonly instantSpiceBags?: number;
  /** Flat pickup radius bonus in px. */
  readonly pickupRadiusBonusPx?: number;
  /** Instant green gems granted on pick (static fallback). */
  readonly instantGreenGems?: number;
  /** Biome-scaled instant green gems expressed as a multiple of L2/L3 reference chest gems. */
  readonly instantGreenGemChestMult?: number;
  /** Additive chest green gem multiplier bonus (e.g. 0.15 = +15%). */
  readonly chestGemBonus?: number;
  /** Extra Golden Elites allowed per remaining layer. */
  readonly extraElitesPerLayer?: number;
  /** Extra ingredient drop bonus specifically on elite kills. */
  readonly eliteDropBonus?: number;
  /** Guaranteed extra biome ingredients dropped on elite defeat. */
  readonly eliteBonusIngredients?: number;
  /** Bonus damage multiplier specifically against Golden Elites (non-Boss). */
  readonly eliteDamageBonus?: number;
  /** Chance on monster/elite kill to pop an extra bonus ingredient drop. */
  readonly doubleDropChance?: number;
  /** Extra Green Gem chests spawned on remaining layers. */
  readonly extraChestsPerLayer?: number;
  /** Instant extra run countdown seconds granted on pick. */
  readonly instantTimeSec?: number;
  /** Resets all unlocked signature skill cooldowns immediately on pick. */
  readonly resetSignatureCooldowns?: boolean;
  /** Additive move speed bonus (e.g. 0.06 = +6%). */
  readonly moveSpeedBonus?: number;
  /** Instant Chef Hats healed on pick (1 hat = 20 HP, 0.5 hat = 10 HP). */
  readonly instantHealHats?: number;
  /** Converts >= half-hat excess healing on pick into +1 shield charge (up to SANCTUARY_SHIELD_CAP). */
  readonly overflowShieldOnExcess?: boolean;
  /** Bonus damage multiplier against Elites & Biome Bosses (e.g. 0.18 = +18%). */
  readonly eliteBossDamageBonus?: number;
  /** Portal/Boss kill quota reduction (e.g. 0.05 = -5%). */
  readonly quotaReduction?: number;
  /** Instant Iron Apron shield charges granted on pick (absorbs 1 hit each). */
  readonly instantShieldCharges?: number;
  /** Extra post-hit invulnerability seconds added to BASE_PLAYER_HIT_IFRAMES_SEC. */
  readonly hitIframesBonusSec?: number;
  /** Countdown seconds recovered per kill. */
  readonly killTimeBonusSec?: number;
  /** Max seconds recoverable via kill-time per layer. */
  readonly killTimeLayerCapSec?: number;
  /** Concise player-facing effect description for this rarity tier (English). */
  readonly desc: string;
  /** Concise player-facing effect description for this rarity tier. */
  readonly descZh: string;
}

export interface BlessingDef {
  readonly id: BlessingId;
  readonly category: BlessingCategory;
  readonly name: string;
  readonly nameZh: string;
  readonly icon: string;
  readonly tiers: Readonly<Record<BlessingRarity, BlessingTierValues>>;
}

export interface OfferedBlessing {
  readonly id: BlessingId;
  readonly rarity: BlessingRarity;
}

export const BLESSING_RARITY_ORDER: readonly BlessingRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
];

export const BLESSING_RARITY_META: Readonly<
  Record<
    BlessingRarity,
    {
      readonly label: string;
      readonly labelZh: string;
      readonly suffix: string;
      readonly rank: 1 | 2 | 3 | 4;
    }
  >
> = {
  common: { label: 'Common', labelZh: '普通', suffix: '', rank: 1 },
  uncommon: { label: 'Uncommon', labelZh: '罕见', suffix: ' II', rank: 2 },
  rare: { label: 'Rare', labelZh: '稀有', suffix: ' III', rank: 3 },
  epic: { label: 'Epic', labelZh: '史诗', suffix: ' IV', rank: 4 },
};

export const BLESSING_CATEGORY_META: Readonly<
  Record<
    BlessingCategory,
    { readonly label: string; readonly labelZh: string; readonly icon: string }
  >
> = {
  offense: { label: 'Offense', labelZh: '猛火战斗', icon: '🔥' },
  harvest: { label: 'Harvest', labelZh: '丰收寻宝', icon: '🧺' },
  tempo: { label: 'Tempo', labelZh: '续航疾行', icon: '⏱️' },
};

export function formatBlessingTitle(
  def: Pick<BlessingDef, 'name' | 'nameZh'>,
  rarity: BlessingRarity,
  locale: Locale = 'zh',
): string {
  const baseName = locale === 'en' ? def.name : def.nameZh;
  return `${baseName}${BLESSING_RARITY_META[rarity].suffix}`;
}

/** Average of Layer 2 & Layer 3 greenGemRange midpoints for a biome (fallback 1.5). */
export function getBiomeRefChestGems(biomeId?: BiomeId): number {
  const biome = biomeId ? BIOMES_BY_ID_LOCAL.get(biomeId) : undefined;
  const l2 = biome?.layers[1];
  const l3 = biome?.layers[2];
  if (!l2 || !l3) return 1.5;
  const mid2 = (l2.greenGemRange[0] + l2.greenGemRange[1]) / 2;
  const mid3 = (l3.greenGemRange[0] + l3.greenGemRange[1]) / 2;
  return (mid2 + mid3) / 2;
}

/** Resolves instant green gems granted on blessing pick (biome-scaled when instantGreenGemChestMult is set). */
export function resolveBlessingInstantGreenGems(
  tier: BlessingTierValues,
  biomeId?: BiomeId,
): number {
  if (tier.instantGreenGemChestMult !== undefined) {
    return Math.max(1, Math.round(getBiomeRefChestGems(biomeId) * tier.instantGreenGemChestMult));
  }
  return tier.instantGreenGems ?? 0;
}

/** Biome-scaled bonus green gems for Golden Hunt synergy (B1-2: +1, B3-4: +2, B5-6: +3, B7-8: +4). */
export function getGoldenHuntBonusGems(biomeId?: BiomeId): number {
  const order = biomeId ? (BIOMES_BY_ID_LOCAL.get(biomeId)?.order ?? 1) : 1;
  return Math.max(1, Math.ceil(order / 2));
}

/** Formats player-facing blessing effect copy in the requested locale with dynamic biome-scaled green gem counts. */
export function formatBlessingDesc(
  def: BlessingDef,
  rarity: BlessingRarity,
  locale: Locale,
  biomeId?: BiomeId,
): string {
  const tier = def.tiers[rarity];
  if (def.id === 'blessing_gem_radar' && tier.instantGreenGemChestMult !== undefined) {
    const gems = resolveBlessingInstantGreenGems(tier, biomeId);
    const pct = Math.round((tier.chestGemBonus ?? 0) * 100);
    return locale === 'en'
      ? `Instant +${gems} Green Gems · Chest Green Gems +${pct}%`
      : `立即 +${gems} 绿宝石 · 宝箱绿宝石 +${pct}%`;
  }
  return locale === 'en' ? tier.desc : tier.descZh;
}

/** Formats player-facing blessing effect copy with dynamic biome-scaled green gem counts. */
export function formatBlessingDescZh(
  def: BlessingDef,
  rarity: BlessingRarity,
  biomeId?: BiomeId,
): string {
  return formatBlessingDesc(def, rarity, 'zh', biomeId);
}

export const BLESSINGS: readonly BlessingDef[] = [
  // ===================== OFFENSE (6) =====================
  {
    id: 'blessing_fierce_flame',
    category: 'offense',
    name: 'Blazing Stir-Fry',
    nameZh: '猛火爆炒',
    icon: '🔥',
    tiers: {
      common: { damageBonus: 0.08, desc: 'Slash DMG +8% this run', descZh: '本局挥砍伤害 +8%' },
      uncommon: {
        damageBonus: 0.14,
        desc: 'Slash DMG +14% this run',
        descZh: '本局挥砍伤害 +14%',
      },
      rare: { damageBonus: 0.2, desc: 'Slash DMG +20% this run', descZh: '本局挥砍伤害 +20%' },
      epic: { damageBonus: 0.28, desc: 'Slash DMG +28% this run', descZh: '本局挥砍伤害 +28%' },
    },
  },
  {
    id: 'blessing_swift_chop',
    category: 'offense',
    name: 'Gale Chop',
    nameZh: '疾风切配',
    icon: '⚡',
    tiers: {
      common: {
        attackSpeedBonus: 0.08,
        desc: 'Slash ATK Speed +8% · Overflow converts to Basic DMG',
        descZh: '本局挥砍攻速 +8% · 溢速转普攻伤害',
      },
      uncommon: {
        attackSpeedBonus: 0.14,
        desc: 'Slash ATK Speed +14% · Overflow converts to Basic DMG',
        descZh: '本局挥砍攻速 +14% · 溢速转普攻伤害',
      },
      rare: {
        attackSpeedBonus: 0.2,
        desc: 'Slash ATK Speed +20% · Overflow converts to Basic DMG',
        descZh: '本局挥砍攻速 +20% · 溢速转普攻伤害',
      },
      epic: {
        attackSpeedBonus: 0.26,
        desc: 'Slash ATK Speed +26% · Overflow converts to Basic DMG',
        descZh: '本局挥砍攻速 +26% · 溢速转普攻伤害',
      },
    },
  },
  {
    id: 'blessing_wide_cleave',
    category: 'offense',
    name: 'Wide Cleave',
    nameZh: '宽刃刀气',
    icon: '🌀',
    tiers: {
      common: {
        rangeBonusPx: 10,
        arcBonusDeg: 12,
        damageBonus: 0.04,
        desc: 'Slash Range +10px · Arc +12° (360° converts to Range) · DMG +4%',
        descZh: '挥砍射程 +10px · 扇形 +12°（圆刃转射程）· 伤害 +4%',
      },
      uncommon: {
        rangeBonusPx: 16,
        arcBonusDeg: 20,
        damageBonus: 0.07,
        desc: 'Slash Range +16px · Arc +20° (360° converts to Range) · DMG +7%',
        descZh: '挥砍射程 +16px · 扇形 +20°（圆刃转射程）· 伤害 +7%',
      },
      rare: {
        rangeBonusPx: 22,
        arcBonusDeg: 28,
        damageBonus: 0.1,
        desc: 'Slash Range +22px · Arc +28° (360° converts to Range) · DMG +10%',
        descZh: '挥砍射程 +22px · 扇形 +28°（圆刃转射程）· 伤害 +10%',
      },
      epic: {
        rangeBonusPx: 30,
        arcBonusDeg: 38,
        damageBonus: 0.14,
        desc: 'Slash Range +30px · Arc +38° (360° converts to Range) · DMG +14%',
        descZh: '挥砍射程 +30px · 扇形 +38°（圆刃转射程）· 伤害 +14%',
      },
    },
  },
  {
    id: 'blessing_crit_sear',
    category: 'offense',
    name: 'Searing Crit',
    nameZh: '爆火会心',
    icon: '💥',
    tiers: {
      common: {
        critChance: 0.12,
        critMult: 1.6,
        desc: 'Slash Crit Rate +12% (×1.6 DMG)',
        descZh: '挥砍获得 +12% 暴击率（×1.6 伤害）',
      },
      uncommon: {
        critChance: 0.18,
        critMult: 1.7,
        desc: 'Slash Crit Rate +18% (×1.7 DMG)',
        descZh: '挥砍获得 +18% 暴击率（×1.7 伤害）',
      },
      rare: {
        critChance: 0.25,
        critMult: 1.8,
        desc: 'Slash Crit Rate +25% (×1.8 DMG)',
        descZh: '挥砍获得 +25% 暴击率（×1.8 伤害）',
      },
      epic: {
        critChance: 0.32,
        critMult: 1.9,
        desc: 'Slash Crit Rate +32% (×1.9 DMG)',
        descZh: '挥砍获得 +32% 暴击率（×1.9 伤害）',
      },
    },
  },
  {
    id: 'blessing_signature_overclock',
    category: 'offense',
    name: 'Boiling Overclock',
    nameZh: '秘技沸腾',
    icon: '✨',
    tiers: {
      common: {
        sigCdReduction: 0.08,
        sigPowerBonus: 0.08,
        damageBonus: 0.03,
        desc: 'Signature CD -8% · Power +8% · DMG +3%',
        descZh: '招牌技冷却 -8% · 威力 +8% · 伤害 +3%',
      },
      uncommon: {
        sigCdReduction: 0.13,
        sigPowerBonus: 0.14,
        damageBonus: 0.05,
        desc: 'Signature CD -13% · Power +14% · DMG +5%',
        descZh: '招牌技冷却 -13% · 威力 +14% · 伤害 +5%',
      },
      rare: {
        sigCdReduction: 0.18,
        sigPowerBonus: 0.2,
        damageBonus: 0.07,
        desc: 'Signature CD -18% · Power +20% · DMG +7%',
        descZh: '招牌技冷却 -18% · 威力 +20% · 伤害 +7%',
      },
      epic: {
        sigCdReduction: 0.24,
        sigPowerBonus: 0.26,
        damageBonus: 0.1,
        desc: 'Signature CD -24% · Power +26% · DMG +10%',
        descZh: '招牌技冷却 -24% · 威力 +26% · 伤害 +10%',
      },
    },
  },
  {
    id: 'blessing_ember_splash',
    category: 'offense',
    name: 'Hot Oil Splash',
    nameZh: '热油溅射',
    icon: '🍳',
    tiers: {
      common: {
        splashChance: 0.2,
        splashRatio: 0.3,
        desc: '20% chance on hit to splash 30% AoE DMG · Single-target deals direct burn',
        descZh: '命中 20% 几率溅射周围 30% 伤害 · 单体转直伤灼烧',
      },
      uncommon: {
        splashChance: 0.28,
        splashRatio: 0.38,
        desc: '28% chance on hit to splash 38% AoE DMG · Single-target deals direct burn',
        descZh: '命中 28% 几率溅射周围 38% 伤害 · 单体转直伤灼烧',
      },
      rare: {
        splashChance: 0.36,
        splashRatio: 0.46,
        desc: '36% chance on hit to splash 46% AoE DMG · Single-target deals direct burn',
        descZh: '命中 36% 几率溅射周围 46% 伤害 · 单体转直伤灼烧',
      },
      epic: {
        splashChance: 0.45,
        splashRatio: 0.55,
        desc: '45% chance on hit to splash 55% AoE DMG · Single-target deals direct burn',
        descZh: '命中 45% 几率溅射周围 55% 伤害 · 单体转直伤灼烧',
      },
    },
  },

  // ===================== HARVEST (6) =====================
  {
    id: 'blessing_bountiful_pot',
    category: 'harvest',
    name: 'Bountiful Pot',
    nameZh: '丰收铁锅',
    icon: '🧺',
    tiers: {
      common: {
        dropBonus: 0.15,
        desc: 'Monster ingredient drop rate +15% this run',
        descZh: '本局怪物食材掉率 +15%',
      },
      uncommon: {
        dropBonus: 0.26,
        desc: 'Monster ingredient drop rate +26% this run',
        descZh: '本局怪物食材掉率 +26%',
      },
      rare: {
        dropBonus: 0.38,
        desc: 'Monster ingredient drop rate +38% this run',
        descZh: '本局怪物食材掉率 +38%',
      },
      epic: {
        dropBonus: 0.55,
        desc: 'Monster ingredient drop rate +55% this run',
        descZh: '本局怪物食材掉率 +55%',
      },
    },
  },
  {
    id: 'blessing_spice_breeze',
    category: 'harvest',
    name: 'Spice Breeze',
    nameZh: '秘料飘香',
    icon: '🌶️',
    tiers: {
      common: {
        instantSpiceBags: 1,
        pickupRadiusBonusPx: 24,
        moveSpeedBonus: 0.04,
        desc: 'Instant +1 Spice Bag · Pickup Radius +24px · Move Speed +4%',
        descZh: '立即获得 +1 袋香料 · 拾取半径 +24px · 移速 +4%',
      },
      uncommon: {
        instantSpiceBags: 1,
        pickupRadiusBonusPx: 38,
        moveSpeedBonus: 0.08,
        desc: 'Instant +1 Spice Bag · Pickup Radius +38px · Move Speed +8%',
        descZh: '立即获得 +1 袋香料 · 拾取半径 +38px · 移速 +8%',
      },
      rare: {
        instantSpiceBags: 2,
        pickupRadiusBonusPx: 52,
        moveSpeedBonus: 0.11,
        desc: 'Instant +2 Spice Bags · Pickup Radius +52px · Move Speed +11%',
        descZh: '立即获得 +2 袋香料 · 拾取半径 +52px · 移速 +11%',
      },
      epic: {
        instantSpiceBags: 2,
        pickupRadiusBonusPx: 70,
        moveSpeedBonus: 0.14,
        desc: 'Instant +2 Spice Bags · Pickup Radius +70px · Move Speed +14%',
        descZh: '立即获得 +2 袋香料 · 拾取半径 +70px · 移速 +14%',
      },
    },
  },
  {
    id: 'blessing_gem_radar',
    category: 'harvest',
    name: 'Gem Radar',
    nameZh: '寻宝直觉',
    icon: '💎',
    tiers: {
      common: {
        instantGreenGemChestMult: 0.55,
        chestGemBonus: 0.15,
        desc: 'Instant biome Green Gems · Chest Green Gems +15%',
        descZh: '立即获得区域绿宝石 · 宝箱绿宝石 +15%',
      },
      uncommon: {
        instantGreenGemChestMult: 0.9,
        chestGemBonus: 0.25,
        desc: 'Instant biome Green Gems · Chest Green Gems +25%',
        descZh: '立即获得区域绿宝石 · 宝箱绿宝石 +25%',
      },
      rare: {
        instantGreenGemChestMult: 1.25,
        chestGemBonus: 0.36,
        desc: 'Instant biome Green Gems · Chest Green Gems +36%',
        descZh: '立即获得区域绿宝石 · 宝箱绿宝石 +36%',
      },
      epic: {
        instantGreenGemChestMult: 1.75,
        chestGemBonus: 0.5,
        desc: 'Instant biome Green Gems · Chest Green Gems +50%',
        descZh: '立即获得区域绿宝石 · 宝箱绿宝石 +50%',
      },
    },
  },
  {
    id: 'blessing_elite_magnet',
    category: 'harvest',
    name: 'Golden Crown Lure',
    nameZh: '金冠诱饵',
    icon: '👑',
    tiers: {
      common: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.15,
        eliteBonusIngredients: 1,
        eliteDamageBonus: 0.08,
        desc: '+1 Elite/layer · Elite Drop +15% · +1 Bonus Ingredient · +8% DMG vs Elites',
        descZh: '后续每层 +1 精英怪 · 精英掉率 +15% · 击杀额外 +1 食材 · 对精英增伤 +8%',
      },
      uncommon: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.25,
        eliteBonusIngredients: 1,
        eliteDamageBonus: 0.14,
        desc: '+1 Elite/layer · Elite Drop +25% · +1 Bonus Ingredient · +14% DMG vs Elites',
        descZh: '后续每层 +1 精英怪 · 精英掉率 +25% · 击杀额外 +1 食材 · 对精英增伤 +14%',
      },
      rare: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.38,
        eliteBonusIngredients: 2,
        eliteDamageBonus: 0.2,
        desc: '+1 Elite/layer · Elite Drop +38% · +2 Bonus Ingredients · +20% DMG vs Elites',
        descZh: '后续每层 +1 精英怪 · 精英掉率 +38% · 击杀额外 +2 食材 · 对精英增伤 +20%',
      },
      epic: {
        extraElitesPerLayer: 2,
        eliteDropBonus: 0.5,
        eliteBonusIngredients: 2,
        eliteDamageBonus: 0.28,
        desc: '+2 Elites/layer · Elite Drop +50% · +2 Bonus Ingredients · +28% DMG vs Elites',
        descZh: '后续每层 +2 精英怪 · 精英掉率 +50% · 击杀额外 +2 食材 · 对精英增伤 +28%',
      },
    },
  },
  {
    id: 'blessing_golden_garnish',
    category: 'harvest',
    name: 'Golden Garnish',
    nameZh: '鎏金摆盘',
    icon: '🍽️',
    tiers: {
      common: {
        doubleDropChance: 0.12,
        damageBonus: 0.05,
        desc: '12% chance on kill for double ingredients (incl. Elites) · DMG +5%',
        descZh: '击杀 12% 几率额外爆双倍食材（含精英）· 伤害 +5%',
      },
      uncommon: {
        doubleDropChance: 0.2,
        damageBonus: 0.08,
        desc: '20% chance on kill for double ingredients (incl. Elites) · DMG +8%',
        descZh: '击杀 20% 几率额外爆双倍食材（含精英）· 伤害 +8%',
      },
      rare: {
        doubleDropChance: 0.3,
        damageBonus: 0.12,
        desc: '30% chance on kill for double ingredients (incl. Elites) · DMG +12%',
        descZh: '击杀 30% 几率额外爆双倍食材（含精英）· 伤害 +12%',
      },
      epic: {
        doubleDropChance: 0.42,
        damageBonus: 0.16,
        desc: '42% chance on kill for double ingredients (incl. Elites) · DMG +16%',
        descZh: '击杀 42% 几率额外爆双倍食材（含精英）· 伤害 +16%',
      },
    },
  },
  {
    id: 'blessing_chest_feast',
    category: 'harvest',
    name: 'Hidden Hoard',
    nameZh: '暗格宝藏',
    icon: '🧰',
    tiers: {
      common: {
        extraChestsPerLayer: 1,
        desc: '+1 extra Green Gem Chest on remaining layers',
        descZh: '后续每层额外刷出 +1 个绿宝石宝箱',
      },
      uncommon: {
        extraChestsPerLayer: 1,
        instantSpiceBags: 1,
        desc: '+1 Chest/layer · Instant +1 Spice Bag',
        descZh: '后续每层 +1 宝箱 · 立即获得 +1 袋香料',
      },
      rare: {
        extraChestsPerLayer: 1,
        chestGemBonus: 0.2,
        instantSpiceBags: 1,
        desc: '+1 Chest/layer · Chest Green Gems +20% · Instant +1 Spice Bag',
        descZh: '后续每层 +1 宝箱 · 宝箱绿宝石 +20% · 立即获得 +1 袋香料',
      },
      epic: {
        extraChestsPerLayer: 2,
        instantSpiceBags: 2,
        desc: '+2 Chests/layer · Instant +2 Spice Bags',
        descZh: '后续每层 +2 宝箱 · 立即获得 +2 袋香料',
      },
    },
  },

  // ===================== TEMPO & SURVIVAL (6) =====================
  {
    id: 'blessing_slow_simmer',
    category: 'tempo',
    name: 'Slow Simmer',
    nameZh: '慢火续时',
    icon: '⏱️',
    tiers: {
      common: {
        instantTimeSec: 5,
        moveSpeedBonus: 0.06,
        resetSignatureCooldowns: true,
        desc: 'Instant +5s Timer · Move Speed +6% · Reset Signature CDs',
        descZh: '倒计时立即 +5 秒 · 移速 +6% · 重置招牌技冷却',
      },
      uncommon: {
        instantTimeSec: 8,
        moveSpeedBonus: 0.1,
        resetSignatureCooldowns: true,
        desc: 'Instant +8s Timer · Move Speed +10% · Reset Signature CDs',
        descZh: '倒计时立即 +8 秒 · 移速 +10% · 重置招牌技冷却',
      },
      rare: {
        instantTimeSec: 12,
        moveSpeedBonus: 0.14,
        resetSignatureCooldowns: true,
        desc: 'Instant +12s Timer · Move Speed +14% · Reset Signature CDs',
        descZh: '倒计时立即 +12 秒 · 移速 +14% · 重置招牌技冷却',
      },
      epic: {
        instantTimeSec: 16,
        moveSpeedBonus: 0.18,
        resetSignatureCooldowns: true,
        desc: 'Instant +16s Timer · Move Speed +18% · Reset Signature CDs',
        descZh: '倒计时立即 +16 秒 · 移速 +18% · 重置招牌技冷却',
      },
    },
  },
  {
    id: 'blessing_warm_broth',
    category: 'tempo',
    name: 'Warm Broth',
    nameZh: '暖胃浓汤',
    icon: '🍲',
    tiers: {
      common: {
        instantHealHats: 1,
        overflowShieldOnExcess: true,
        damageBonus: 0.06,
        desc: 'Heal 1 Chef Hat (full HP grants +1 Shield) · Run DMG +6%',
        descZh: '立即回复 1 顶厨师帽（满血转 +1 护盾）· 本局伤害 +6%',
      },
      uncommon: {
        instantHealHats: 1.5,
        overflowShieldOnExcess: true,
        damageBonus: 0.1,
        desc: 'Heal 1.5 Chef Hats (full HP grants +1 Shield) · Run DMG +10%',
        descZh: '立即回复 1.5 顶厨师帽（满血转 +1 护盾）· 本局伤害 +10%',
      },
      rare: {
        instantHealHats: 2,
        overflowShieldOnExcess: true,
        damageBonus: 0.15,
        desc: 'Heal 2 Chef Hats (full HP grants +1 Shield) · Run DMG +15%',
        descZh: '立即回复 2 顶厨师帽（满血转 +1 护盾）· 本局伤害 +15%',
      },
      epic: {
        instantHealHats: 3,
        overflowShieldOnExcess: true,
        damageBonus: 0.2,
        desc: 'Heal 3 Chef Hats (full HP grants +1 Shield) · Run DMG +20%',
        descZh: '立即回复 3 顶厨师帽（满血转 +1 护盾）· 本局伤害 +20%',
      },
    },
  },
  {
    id: 'blessing_hunter_instinct',
    category: 'tempo',
    name: 'Hunter Instinct',
    nameZh: '狩猎直觉',
    icon: '🎯',
    tiers: {
      common: {
        eliteBossDamageBonus: 0.18,
        quotaReduction: 0.04,
        desc: '+18% DMG vs Elites & Bosses · Portal Quota -4%',
        descZh: '对精英与头领伤害 +18% · 开门配额 -4%',
      },
      uncommon: {
        eliteBossDamageBonus: 0.28,
        quotaReduction: 0.06,
        desc: '+28% DMG vs Elites & Bosses · Portal Quota -6%',
        descZh: '对精英与头领伤害 +28% · 开门配额 -6%',
      },
      rare: {
        eliteBossDamageBonus: 0.4,
        quotaReduction: 0.09,
        desc: '+40% DMG vs Elites & Bosses · Portal Quota -9%',
        descZh: '对精英与头领伤害 +40% · 开门配额 -9%',
      },
      epic: {
        eliteBossDamageBonus: 0.55,
        quotaReduction: 0.12,
        desc: '+55% DMG vs Elites & Bosses · Portal Quota -12%',
        descZh: '对精英与头领伤害 +55% · 开门配额 -12%',
      },
    },
  },
  {
    id: 'blessing_iron_apron',
    category: 'tempo',
    name: 'Iron Wok Shield',
    nameZh: '铁锅护盾',
    icon: '🛡️',
    tiers: {
      common: {
        instantShieldCharges: 1,
        moveSpeedBonus: 0.05,
        hitIframesBonusSec: 0.1,
        desc: 'Gain 1 Shield · Move Speed +5% · Post-hit Invuln +0.1s',
        descZh: '获得 1 层免伤护盾 · 移速 +5% · 受击无敌 +0.1s',
      },
      uncommon: {
        instantShieldCharges: 1,
        moveSpeedBonus: 0.08,
        hitIframesBonusSec: 0.18,
        desc: 'Gain 1 Shield · Move Speed +8% · Post-hit Invuln +0.18s',
        descZh: '获得 1 层免伤护盾 · 移速 +8% · 受击无敌 +0.18s',
      },
      rare: {
        instantShieldCharges: 2,
        moveSpeedBonus: 0.11,
        hitIframesBonusSec: 0.26,
        desc: 'Gain 2 Shields · Move Speed +11% · Post-hit Invuln +0.26s',
        descZh: '获得 2 层免伤护盾 · 移速 +11% · 受击无敌 +0.26s',
      },
      epic: {
        instantShieldCharges: 2,
        moveSpeedBonus: 0.15,
        hitIframesBonusSec: 0.35,
        desc: 'Gain 2 Shields · Move Speed +15% · Post-hit Invuln +0.35s',
        descZh: '获得 2 层免伤护盾 · 移速 +15% · 受击无敌 +0.35s',
      },
    },
  },
  {
    id: 'blessing_momentum_dash',
    category: 'tempo',
    name: 'Combo Warmup',
    nameZh: '连斩热身',
    icon: '🔥',
    tiers: {
      common: {
        killTimeBonusSec: 0.25,
        killTimeLayerCapSec: 3.5,
        attackSpeedBonus: 0.04,
        desc: 'Restore +0.25s per kill (up to +3.5s/layer) · Slash ATK Speed +4%',
        descZh: '每次击杀回复 +0.25s（每层上限 +3.5s）· 挥砍攻速 +4%',
      },
      uncommon: {
        killTimeBonusSec: 0.38,
        killTimeLayerCapSec: 5.5,
        attackSpeedBonus: 0.07,
        desc: 'Restore +0.38s per kill (up to +5.5s/layer) · Slash ATK Speed +7%',
        descZh: '每次击杀回复 +0.38s（每层上限 +5.5s）· 挥砍攻速 +7%',
      },
      rare: {
        killTimeBonusSec: 0.52,
        killTimeLayerCapSec: 7.5,
        attackSpeedBonus: 0.1,
        desc: 'Restore +0.52s per kill (up to +7.5s/layer) · Slash ATK Speed +10%',
        descZh: '每次击杀回复 +0.52s（每层上限 +7.5s）· 挥砍攻速 +10%',
      },
      epic: {
        killTimeBonusSec: 0.7,
        killTimeLayerCapSec: 10,
        attackSpeedBonus: 0.13,
        desc: 'Restore +0.7s per kill (up to +10s/layer) · Slash ATK Speed +13%',
        descZh: '每次击杀回复 +0.7s（每层上限 +10s）· 挥砍攻速 +13%',
      },
    },
  },
  {
    id: 'blessing_rush_quota',
    category: 'tempo',
    name: 'Swift Breach',
    nameZh: '快刀破阵',
    icon: '⚔️',
    tiers: {
      common: {
        quotaReduction: 0.05,
        attackSpeedBonus: 0.05,
        desc: 'Portal Quota -5% · Slash ATK Speed +5%',
        descZh: '开门配额 -5% · 挥砍攻速 +5%',
      },
      uncommon: {
        quotaReduction: 0.08,
        attackSpeedBonus: 0.09,
        desc: 'Portal Quota -8% · Slash ATK Speed +9%',
        descZh: '开门配额 -8% · 挥砍攻速 +9%',
      },
      rare: {
        quotaReduction: 0.11,
        attackSpeedBonus: 0.13,
        desc: 'Portal Quota -11% · Slash ATK Speed +13%',
        descZh: '开门配额 -11% · 挥砍攻速 +13%',
      },
      epic: {
        quotaReduction: 0.15,
        attackSpeedBonus: 0.17,
        desc: 'Portal Quota -15% · Slash ATK Speed +17%',
        descZh: '开门配额 -15% · 挥砍攻速 +17%',
      },
    },
  },
];

export const BLESSINGS_BY_ID: ReadonlyMap<BlessingId, BlessingDef> = new Map(
  BLESSINGS.map((b) => [b.id, b]),
);

const LAYER_RARITY_WEIGHTS: Readonly<Record<2 | 3 | 4, readonly [number, number, number, number]>> =
  {
    // [common, uncommon, rare, epic]
    2: [0.6, 0.28, 0.1, 0.02],
    3: [0.5, 0.3, 0.15, 0.05],
    4: [0.4, 0.32, 0.19, 0.09],
  };

function rollRarity(
  nextLayer: 2 | 3 | 4,
  rng: () => number,
  minRarity: BlessingRarity = 'common',
): BlessingRarity {
  const weights = LAYER_RARITY_WEIGHTS[nextLayer];
  const minRank = BLESSING_RARITY_META[minRarity].rank;
  let roll = rng();
  let picked: BlessingRarity = 'common';
  for (let i = 0; i < BLESSING_RARITY_ORDER.length; i += 1) {
    roll -= weights[i]!;
    if (roll <= 0) {
      picked = BLESSING_RARITY_ORDER[i]!;
      break;
    }
  }
  if (BLESSING_RARITY_META[picked].rank < minRank) {
    return minRarity;
  }
  return picked;
}

export type BlessingSynergyId =
  | 'synergy_blazing_whirlwind'
  | 'synergy_thunder_oil'
  | 'synergy_grand_blade'
  | 'synergy_golden_hunt'
  | 'synergy_treasure_vault'
  | 'synergy_tempest_breach';

export interface BlessingSynergyDef {
  readonly id: BlessingSynergyId;
  readonly name: string;
  readonly nameZh: string;
  readonly icon: string;
  readonly pair: readonly [BlessingId, BlessingId];
  readonly accentColor: string;
  readonly shortDesc: string;
  readonly shortDescZh: string;
  readonly desc: string;
  readonly descZh: string;
}

/**
 * 6 two-blessing combo synergies covering all 3 categories (Offense / Harvest / Tempo).
 * Uses distinct mechanics and gentle additive bonuses to preserve pure-additive balance.
 */
export const BLESSING_SYNERGIES: readonly BlessingSynergyDef[] = [
  {
    id: 'synergy_blazing_whirlwind',
    name: 'Blazing Whirlwind',
    nameZh: '烈火连斩',
    icon: '🔥',
    pair: ['blessing_fierce_flame', 'blessing_swift_chop'],
    accentColor: '#f97316',
    shortDesc: 'Every 5th slash triggers a 360° Blazing Whirlwind',
    shortDescZh: '每第 5 刀释放 360° 烈火旋斩',
    desc: 'Every 5th slash becomes a 360° Blazing Whirlwind dealing +35% bonus damage',
    descZh: '每完成 5 次挥砍，第 5 刀化作 360° 烈火旋斩并额外造成 +35% 伤害',
  },
  {
    id: 'synergy_thunder_oil',
    name: 'Thunder Oil Burst',
    nameZh: '爆油雷霆',
    icon: '⚡',
    pair: ['blessing_crit_sear', 'blessing_ember_splash'],
    accentColor: '#eab308',
    shortDesc: 'Crits always trigger an expanded Hot Oil Splash',
    shortDescZh: '暴击必触发扩大热油爆溅',
    desc: 'Critical hits guarantee 100% Hot Oil Splash with +25% radius and +10% splash DMG',
    descZh: '暴击命中必触发 100% 热油爆溅，溅射范围 +25%、溅射伤害 +10%',
  },
  {
    id: 'synergy_grand_blade',
    name: 'Master Signature',
    nameZh: '宗师秘技',
    icon: '🌀',
    pair: ['blessing_wide_cleave', 'blessing_signature_overclock'],
    accentColor: '#38bdf8',
    shortDesc: 'Signature skills fire a Wide Cleave wave & -8% CD',
    shortDescZh: '招牌技追加宽刃剑气与冷却 -8%',
    desc: 'Casting a Signature Skill sends a wide blade wave forward (45% skill power) and cuts CD by -8%',
    descZh: '施放招牌技能时向前追加宽刃剑气（45% 招牌技威力），招牌技冷却额外 -8%',
  },
  {
    id: 'synergy_golden_hunt',
    name: 'Golden Hunt',
    nameZh: '黄金猎宴',
    icon: '👑',
    pair: ['blessing_elite_magnet', 'blessing_bountiful_pot'],
    accentColor: '#fbbf24',
    shortDesc: 'Elites & Bosses drop +2 extra ingredients & +1 Green Gem',
    shortDescZh: '精英与首领加爆 +2 食材与 +1 绿宝石',
    desc: 'Defeating Golden Elites or Biome Bosses bursts +2 extra ingredients and +1 Green Gem',
    descZh: '击败黄金精英或区域首领时，额外喷涌 +2 份食材与 +1 颗绿宝石',
  },
  {
    id: 'synergy_treasure_vault',
    name: 'Brimming Vault',
    nameZh: '满载宝库',
    icon: '🧰',
    pair: ['blessing_gem_radar', 'blessing_chest_feast'],
    accentColor: '#34d399',
    shortDesc: 'Chests restore +2s timer; first chest/layer grants +1 Spice Bag',
    shortDescZh: '开箱 +2s 时长，每层首箱赠 +1 香料',
    desc: 'Opening dungeon chests restores +2s timer, and the first chest each layer grants +1 Spice Bag',
    descZh: '开启地牢宝箱额外恢复 +2s 探险倒计时，且每层首次开箱必赠 +1 袋秘制香料',
  },
  {
    id: 'synergy_tempest_breach',
    name: 'Tempest Breach',
    nameZh: '疾风破阵',
    icon: '⏱️',
    pair: ['blessing_momentum_dash', 'blessing_rush_quota'],
    accentColor: '#c084fc',
    shortDesc: 'Descending restores +4s & 1 Chef Hat; Move Speed +8%',
    shortDescZh: '进下层 +4s 与 1 顶厨师帽，移速 +8%',
    desc: 'Descending to the next layer restores +4s timer and 1 Chef Hat, plus +8% run Move Speed',
    descZh: '跨层进入下一层时恢复 +4s 倒计时与 1 顶厨师帽，本局移动速度额外 +8%',
  },
];

export const BLESSING_SYNERGIES_BY_ID: ReadonlyMap<BlessingSynergyId, BlessingSynergyDef> = new Map(
  BLESSING_SYNERGIES.map((syn) => [syn.id, syn]),
);

/** Formats synergy copy in the requested locale with biome-scaled green gems for Golden Hunt. */
export function formatSynergyDesc(
  syn: BlessingSynergyDef,
  locale: Locale,
  biomeId?: BiomeId,
): { shortDesc: string; desc: string } {
  if (syn.id === 'synergy_golden_hunt') {
    const gems = getGoldenHuntBonusGems(biomeId);
    if (locale === 'en') {
      return {
        shortDesc: `Elites & Bosses drop +2 extra ingredients & +${gems} Green Gem${gems > 1 ? 's' : ''}`,
        desc: `Defeating Golden Elites or Biome Bosses bursts +2 extra ingredients and +${gems} Green Gem${gems > 1 ? 's' : ''}`,
      };
    }
    return {
      shortDesc: `精英与首领加爆 +2 食材与 +${gems} 绿宝石`,
      desc: `击败黄金精英或区域首领时，额外喷涌 +2 份食材与 +${gems} 颗绿宝石`,
    };
  }
  return locale === 'en'
    ? { shortDesc: syn.shortDesc, desc: syn.desc }
    : { shortDesc: syn.shortDescZh, desc: syn.descZh };
}

/** Formats synergy copy with biome-scaled green gems for Golden Hunt. */
export function formatSynergyDescZh(
  syn: BlessingSynergyDef,
  biomeId?: BiomeId,
): { shortDescZh: string; descZh: string } {
  const res = formatSynergyDesc(syn, 'zh', biomeId);
  return {
    shortDescZh: res.shortDesc,
    descZh: res.desc,
  };
}

/** Computes active synergy IDs from the player's current run blessings (capped at 1 per run). */
export function computeActiveSynergies(active: readonly OfferedBlessing[]): BlessingSynergyId[] {
  if (active.length < 2) return [];
  const held = new Set<BlessingId>(active.map((b) => b.id));
  const result: BlessingSynergyId[] = [];
  for (const syn of BLESSING_SYNERGIES) {
    if (held.has(syn.pair[0]) && held.has(syn.pair[1])) {
      result.push(syn.id);
      if (result.length >= 1) break;
    }
  }
  return result;
}

/**
 * Checks whether picking `candidateId` would immediately complete a synergy pair
 * with the player's already held run blessings (when no synergy is active yet).
 */
export function findSynergyMatchForCandidate(
  candidateId: BlessingId,
  active: readonly OfferedBlessing[],
): BlessingSynergyDef | null {
  if (active.length === 0 || computeActiveSynergies(active).length > 0) {
    return null;
  }
  const held = new Set<BlessingId>(active.map((b) => b.id));
  if (held.has(candidateId)) return null;
  for (const syn of BLESSING_SYNERGIES) {
    const [a, b] = syn.pair;
    if ((candidateId === a && held.has(b)) || (candidateId === b && held.has(a))) {
      return syn;
    }
  }
  return null;
}

/**
 * Rolls 3 distinct blessings (1 Offense, 1 Harvest, 1 Tempo), strictly excluding
 * any blessings already offered earlier in the same run so all 9 cards across L2-L4 are unique.
 * Gently weights synergy partner cards on layers 3–4 when the player holds 1 half of a pair.
 */
export function rollBlessingChoices(options: {
  readonly nextLayer: 2 | 3 | 4;
  readonly offeredIdsThisRun: ReadonlySet<BlessingId>;
  readonly activeBlessingIds?: ReadonlySet<BlessingId>;
  readonly preferredBlessingIds?: ReadonlySet<BlessingId>;
  readonly hpRatio: number;
  readonly rng?: () => number;
}): OfferedBlessing[] {
  const {
    nextLayer,
    offeredIdsThisRun,
    activeBlessingIds,
    preferredBlessingIds,
    hpRatio,
    rng = Math.random,
  } = options;
  const categories: readonly BlessingCategory[] = ['offense', 'harvest', 'tempo'];
  const picks: OfferedBlessing[] = [];
  const chosenIds = new Set<BlessingId>();

  // Determine partner IDs that can complete a synergy (only if no synergy is active yet)
  const partnerBoostIds = new Set<BlessingId>();
  if (activeBlessingIds && activeBlessingIds.size > 0) {
    let alreadyCompleted = false;
    for (const syn of BLESSING_SYNERGIES) {
      if (activeBlessingIds.has(syn.pair[0]) && activeBlessingIds.has(syn.pair[1])) {
        alreadyCompleted = true;
        break;
      }
    }
    if (!alreadyCompleted) {
      for (const syn of BLESSING_SYNERGIES) {
        const [a, b] = syn.pair;
        if (activeBlessingIds.has(a) && !activeBlessingIds.has(b)) {
          partnerBoostIds.add(b);
        } else if (activeBlessingIds.has(b) && !activeBlessingIds.has(a)) {
          partnerBoostIds.add(a);
        }
      }
    }
  }

  for (const cat of categories) {
    const freshPool = BLESSINGS.filter(
      (b) => b.category === cat && !offeredIdsThisRun.has(b.id) && !chosenIds.has(b.id),
    );
    const pool =
      freshPool.length > 0
        ? freshPool
        : BLESSINGS.filter((b) => b.category === cat && !chosenIds.has(b.id));
    if (pool.length === 0) continue;

    // Slight survival weighting when HP < 75%, gentle weapon affinity (1.45x), synergy partner (2.8x), plus L4 pre-boss weights
    const weighted = pool.map((b) => {
      let w = 1;
      if (hpRatio < 0.75 && (b.id === 'blessing_warm_broth' || b.id === 'blessing_iron_apron')) {
        w *= 2.0;
      }
      if (preferredBlessingIds?.has(b.id)) {
        w *= 1.45;
      }
      if (partnerBoostIds.has(b.id)) {
        w *= 2.8;
      }
      if (nextLayer >= 4) {
        if (b.id === 'blessing_chest_feast' || b.id === 'blessing_elite_magnet') {
          w *= 0.4;
        } else if (b.id === 'blessing_hunter_instinct') {
          w *= 1.6;
        }
      }
      return { item: b, weight: w };
    });
    const totalW = weighted.reduce((acc, e) => acc + e.weight, 0);
    let r = rng() * totalW;
    let chosen = weighted[weighted.length - 1]!.item;
    for (const entry of weighted) {
      r -= entry.weight;
      if (r <= 0) {
        chosen = entry.item;
        break;
      }
    }
    chosenIds.add(chosen.id);
    picks.push({
      id: chosen.id,
      rarity: rollRarity(nextLayer, rng),
    });
  }

  // Layer 4 pre-boss guarantee: at least 1 card is Uncommon (II) or better
  if (nextLayer === 4 && picks.length > 0 && picks.every((p) => p.rarity === 'common')) {
    const upgradeIdx = Math.floor(rng() * picks.length) % picks.length;
    const prev = picks[upgradeIdx]!;
    picks[upgradeIdx] = {
      id: prev.id,
      rarity: rollRarity(4, rng, 'uncommon'),
    };
  }

  return picks;
}

export interface AggregatedBlessingModifiers {
  readonly damageMult: number;
  readonly attackSpeedMult: number;
  readonly rangeBonusPx: number;
  readonly arcBonusDeg: number;
  readonly critChance: number;
  readonly critMult: number;
  readonly sigCdMult: number;
  readonly sigPowerMult: number;
  readonly splashChance: number;
  readonly splashRatio: number;
  readonly splashRadiusMult: number;
  readonly critGuaranteedSplash: boolean;
  readonly dropBonus: number;
  readonly pickupRadiusBonusPx: number;
  readonly chestGemMultBonus: number;
  readonly extraElitesPerLayer: number;
  readonly eliteDropBonus: number;
  readonly eliteBonusIngredients: number;
  readonly eliteDamageMult: number;
  readonly doubleDropChance: number;
  readonly extraChestsPerLayer: number;
  readonly moveSpeedMult: number;
  readonly eliteBossDamageMult: number;
  readonly quotaMult: number;
  readonly hitIframesBonusSec: number;
  readonly killTimeBonusSec: number;
  readonly killTimeLayerCapSec: number;
  readonly activeSynergyIds: readonly BlessingSynergyId[];
  readonly blazingWhirlwindEvery: number;
  readonly blazingWhirlwindDmgBonus: number;
  readonly grandBladeWavePowerRatio: number;
  readonly goldenHuntExtraIngredients: number;
  readonly goldenHuntExtraGems: number;
  readonly treasureVaultChestTimeSec: number;
  readonly treasureVaultFirstChestSpice: number;
  readonly tempestDescentTimeSec: number;
  readonly tempestDescentHealHats: number;
}

export const NEUTRAL_BLESSING_MODIFIERS: AggregatedBlessingModifiers = {
  damageMult: 1,
  attackSpeedMult: 1,
  rangeBonusPx: 0,
  arcBonusDeg: 0,
  critChance: 0,
  critMult: 1.5,
  sigCdMult: 1,
  sigPowerMult: 1,
  splashChance: 0,
  splashRatio: 0,
  splashRadiusMult: 1,
  critGuaranteedSplash: false,
  dropBonus: 0,
  pickupRadiusBonusPx: 0,
  chestGemMultBonus: 0,
  extraElitesPerLayer: 0,
  eliteDropBonus: 0,
  eliteBonusIngredients: 0,
  eliteDamageMult: 1,
  doubleDropChance: 0,
  extraChestsPerLayer: 0,
  moveSpeedMult: 1,
  eliteBossDamageMult: 1,
  quotaMult: 1,
  hitIframesBonusSec: 0,
  killTimeBonusSec: 0,
  killTimeLayerCapSec: 0,
  activeSynergyIds: [],
  blazingWhirlwindEvery: 0,
  blazingWhirlwindDmgBonus: 0,
  grandBladeWavePowerRatio: 0,
  goldenHuntExtraIngredients: 0,
  goldenHuntExtraGems: 0,
  treasureVaultChestTimeSec: 0,
  treasureVaultFirstChestSpice: 0,
  tempestDescentTimeSec: 0,
  tempestDescentHealHats: 0,
};

export function aggregateRunBlessings(
  active: readonly OfferedBlessing[],
): AggregatedBlessingModifiers {
  if (active.length === 0) return NEUTRAL_BLESSING_MODIFIERS;

  let damageBonus = 0;
  let attackSpeedBonus = 0;
  let rangeBonusPx = 0;
  let arcBonusDeg = 0;
  let critChance = 0;
  let critMult = 1.5;
  let sigCdReduction = 0;
  let sigPowerBonus = 0;
  let splashChance = 0;
  let splashRatio = 0;
  let dropBonus = 0;
  let pickupRadiusBonusPx = 0;
  let chestGemMultBonus = 0;
  let extraElitesPerLayer = 0;
  let eliteDropBonus = 0;
  let eliteBonusIngredients = 0;
  let eliteDamageBonus = 0;
  let doubleDropChance = 0;
  let extraChestsPerLayer = 0;
  let moveSpeedBonus = 0;
  let eliteBossDamageBonus = 0;
  let quotaReduction = 0;
  let hitIframesBonusSec = 0;
  let killTimeBonusSec = 0;
  let killTimeLayerCapSec = 0;

  for (const entry of active) {
    const def = BLESSINGS_BY_ID.get(entry.id);
    const tier = def?.tiers[entry.rarity];
    if (!tier) continue;
    damageBonus += tier.damageBonus ?? 0;
    attackSpeedBonus += tier.attackSpeedBonus ?? 0;
    rangeBonusPx += tier.rangeBonusPx ?? 0;
    arcBonusDeg += tier.arcBonusDeg ?? 0;
    if (tier.critChance) {
      critChance += tier.critChance;
      critMult = Math.max(critMult, tier.critMult ?? 1.5);
    }
    sigCdReduction += tier.sigCdReduction ?? 0;
    sigPowerBonus += tier.sigPowerBonus ?? 0;
    if (tier.splashChance) {
      splashChance = Math.min(0.85, splashChance + tier.splashChance);
      splashRatio = Math.max(splashRatio, tier.splashRatio ?? 0.25);
    }
    dropBonus += tier.dropBonus ?? 0;
    pickupRadiusBonusPx += tier.pickupRadiusBonusPx ?? 0;
    chestGemMultBonus += tier.chestGemBonus ?? 0;
    extraElitesPerLayer += tier.extraElitesPerLayer ?? 0;
    eliteDropBonus += tier.eliteDropBonus ?? 0;
    eliteBonusIngredients += tier.eliteBonusIngredients ?? 0;
    eliteDamageBonus += tier.eliteDamageBonus ?? 0;
    doubleDropChance = Math.min(0.75, doubleDropChance + (tier.doubleDropChance ?? 0));
    extraChestsPerLayer += tier.extraChestsPerLayer ?? 0;
    moveSpeedBonus += tier.moveSpeedBonus ?? 0;
    eliteBossDamageBonus += tier.eliteBossDamageBonus ?? 0;
    quotaReduction += tier.quotaReduction ?? 0;
    hitIframesBonusSec += tier.hitIframesBonusSec ?? 0;
    killTimeBonusSec += tier.killTimeBonusSec ?? 0;
    killTimeLayerCapSec += tier.killTimeLayerCapSec ?? 0;
  }

  // Apply active Synergy Combo Resonances (additive / mechanical, capped at 1 per run)
  const activeSynergyIds = computeActiveSynergies(active);
  const hasSyn = (id: BlessingSynergyId) => activeSynergyIds.includes(id);

  let splashRadiusMult = 1;
  let critGuaranteedSplash = false;
  let blazingWhirlwindEvery = 0;
  let blazingWhirlwindDmgBonus = 0;
  let grandBladeWavePowerRatio = 0;
  let goldenHuntExtraIngredients = 0;
  let goldenHuntExtraGems = 0;
  let treasureVaultChestTimeSec = 0;
  let treasureVaultFirstChestSpice = 0;
  let tempestDescentTimeSec = 0;
  let tempestDescentHealHats = 0;

  if (hasSyn('synergy_blazing_whirlwind')) {
    blazingWhirlwindEvery = 5;
    blazingWhirlwindDmgBonus = 0.35;
  }
  if (hasSyn('synergy_thunder_oil')) {
    critGuaranteedSplash = true;
    splashRadiusMult = 1.25;
    splashRatio += 0.1;
  }
  if (hasSyn('synergy_grand_blade')) {
    grandBladeWavePowerRatio = 0.45;
    sigCdReduction += 0.08;
  }
  if (hasSyn('synergy_golden_hunt')) {
    goldenHuntExtraIngredients = 2;
    goldenHuntExtraGems = 1;
  }
  if (hasSyn('synergy_treasure_vault')) {
    treasureVaultChestTimeSec = 2;
    treasureVaultFirstChestSpice = 1;
  }
  if (hasSyn('synergy_tempest_breach')) {
    tempestDescentTimeSec = 4;
    tempestDescentHealHats = 1;
    moveSpeedBonus += 0.08;
  }

  return {
    damageMult: 1 + damageBonus,
    attackSpeedMult: 1 + attackSpeedBonus,
    rangeBonusPx,
    arcBonusDeg,
    critChance: Math.min(0.75, critChance),
    critMult,
    sigCdMult: Math.max(0.45, 1 - sigCdReduction),
    sigPowerMult: 1 + sigPowerBonus,
    splashChance,
    splashRatio,
    splashRadiusMult,
    critGuaranteedSplash,
    dropBonus,
    pickupRadiusBonusPx,
    chestGemMultBonus,
    extraElitesPerLayer,
    eliteDropBonus,
    eliteBonusIngredients,
    eliteDamageMult: 1 + eliteDamageBonus,
    doubleDropChance,
    extraChestsPerLayer,
    moveSpeedMult: 1 + moveSpeedBonus,
    eliteBossDamageMult: 1 + eliteBossDamageBonus,
    quotaMult: Math.max(0.8, 1 - quotaReduction),
    hitIframesBonusSec,
    killTimeBonusSec,
    killTimeLayerCapSec,
    activeSynergyIds,
    blazingWhirlwindEvery,
    blazingWhirlwindDmgBonus,
    grandBladeWavePowerRatio,
    goldenHuntExtraIngredients,
    goldenHuntExtraGems,
    treasureVaultChestTimeSec,
    treasureVaultFirstChestSpice,
    tempestDescentTimeSec,
    tempestDescentHealHats,
  };
}
