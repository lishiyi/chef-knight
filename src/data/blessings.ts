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
  /** Additive attack speed multiplier bonus (e.g. 0.06 = +6%). */
  readonly attackSpeedBonus?: number;
  /** Flat attack range bonus in px. */
  readonly rangeBonusPx?: number;
  /** Flat attack arc bonus in degrees. */
  readonly arcBonusDeg?: number;
  /** Critical strike chance (0..1). */
  readonly critChance?: number;
  /** Critical strike multiplier when critting (e.g. 1.5 = 150%). */
  readonly critMult?: number;
  /** Signature skill cooldown reduction (e.g. 0.10 = -10% CD). */
  readonly sigCdReduction?: number;
  /** Signature skill damage bonus (e.g. 0.08 = +8%). */
  readonly sigPowerBonus?: number;
  /** Splash chance on melee hit (0..1). */
  readonly splashChance?: number;
  /** Splash damage ratio of hit damage (e.g. 0.25 = 25%). */
  readonly splashRatio?: number;
  /** Additive ingredient drop bonus (e.g. 0.12 = +12%). */
  readonly dropBonus?: number;
  /** Instant seasoning bags granted on pick. */
  readonly instantSpiceBags?: number;
  /** Flat pickup radius bonus in px. */
  readonly pickupRadiusBonusPx?: number;
  /** Instant green gems granted on pick. */
  readonly instantGreenGems?: number;
  /** Additive chest green gem multiplier bonus (e.g. 0.12 = +12%). */
  readonly chestGemBonus?: number;
  /** Extra Golden Elites allowed per remaining layer. */
  readonly extraElitesPerLayer?: number;
  /** Extra ingredient drop bonus specifically on elite kills. */
  readonly eliteDropBonus?: number;
  /** Chance on monster kill to pop an extra bonus ingredient drop. */
  readonly doubleDropChance?: number;
  /** Extra Green Gem chests spawned on remaining layers. */
  readonly extraChestsPerLayer?: number;
  /** Instant extra run countdown seconds granted on pick. */
  readonly instantTimeSec?: number;
  /** Additive move speed bonus (e.g. 0.04 = +4%). */
  readonly moveSpeedBonus?: number;
  /** Instant Chef Hats healed on pick (1 hat = 20 HP). */
  readonly instantHealHats?: number;
  /** Bonus damage multiplier against Elites & Biome Bosses (e.g. 0.12 = +12%). */
  readonly eliteBossDamageBonus?: number;
  /** Portal/Boss kill quota reduction (e.g. 0.07 = -7%). */
  readonly quotaReduction?: number;
  /** Instant Iron Apron shield charges granted on pick (absorbs 1 hit each). */
  readonly instantShieldCharges?: number;
  /** Countdown seconds recovered per kill. */
  readonly killTimeBonusSec?: number;
  /** Max seconds recoverable via kill-time per layer. */
  readonly killTimeLayerCapSec?: number;
  /** Concise player-facing effect description for this rarity tier. */
  readonly descZh: string;
}

export interface BlessingDef {
  readonly id: BlessingId;
  readonly category: BlessingCategory;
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
      readonly labelZh: string;
      readonly suffix: string;
      readonly rank: 1 | 2 | 3 | 4;
    }
  >
> = {
  common: { labelZh: '普通', suffix: '', rank: 1 },
  uncommon: { labelZh: '罕见', suffix: ' II', rank: 2 },
  rare: { labelZh: '稀有', suffix: ' III', rank: 3 },
  epic: { labelZh: '史诗', suffix: ' IV', rank: 4 },
};

export const BLESSING_CATEGORY_META: Readonly<
  Record<BlessingCategory, { readonly labelZh: string; readonly icon: string }>
> = {
  offense: { labelZh: '猛火战斗', icon: '🔥' },
  harvest: { labelZh: '丰收寻宝', icon: '🧺' },
  tempo: { labelZh: '续航疾行', icon: '⏱️' },
};

export function formatBlessingTitle(
  def: Pick<BlessingDef, 'nameZh'>,
  rarity: BlessingRarity,
): string {
  return `${def.nameZh}${BLESSING_RARITY_META[rarity].suffix}`;
}

export const BLESSINGS: readonly BlessingDef[] = [
  // ===================== OFFENSE (6) =====================
  {
    id: 'blessing_fierce_flame',
    category: 'offense',
    nameZh: '猛火爆炒',
    icon: '🔥',
    tiers: {
      common: { damageBonus: 0.08, descZh: '本局挥砍伤害 +8%' },
      uncommon: { damageBonus: 0.14, descZh: '本局挥砍伤害 +14%' },
      rare: { damageBonus: 0.2, descZh: '本局挥砍伤害 +20%' },
      epic: { damageBonus: 0.28, descZh: '本局挥砍伤害 +28%' },
    },
  },
  {
    id: 'blessing_swift_chop',
    category: 'offense',
    nameZh: '疾风切配',
    icon: '⚡',
    tiers: {
      common: { attackSpeedBonus: 0.06, descZh: '本局挥砍攻速 +6%' },
      uncommon: { attackSpeedBonus: 0.11, descZh: '本局挥砍攻速 +11%' },
      rare: { attackSpeedBonus: 0.16, descZh: '本局挥砍攻速 +16%' },
      epic: { attackSpeedBonus: 0.22, descZh: '本局挥砍攻速 +22%' },
    },
  },
  {
    id: 'blessing_wide_cleave',
    category: 'offense',
    nameZh: '宽刃刀气',
    icon: '🌀',
    tiers: {
      common: {
        rangeBonusPx: 8,
        arcBonusDeg: 12,
        descZh: '挥砍射程 +8px · 扇形 +12°',
      },
      uncommon: {
        rangeBonusPx: 13,
        arcBonusDeg: 20,
        descZh: '挥砍射程 +13px · 扇形 +20°',
      },
      rare: {
        rangeBonusPx: 18,
        arcBonusDeg: 28,
        descZh: '挥砍射程 +18px · 扇形 +28°',
      },
      epic: {
        rangeBonusPx: 24,
        arcBonusDeg: 38,
        descZh: '挥砍射程 +24px · 扇形 +38°',
      },
    },
  },
  {
    id: 'blessing_crit_sear',
    category: 'offense',
    nameZh: '爆火会心',
    icon: '💥',
    tiers: {
      common: {
        critChance: 0.07,
        critMult: 1.5,
        descZh: '挥砍获得 +7% 暴击率（×1.5 伤害）',
      },
      uncommon: {
        critChance: 0.12,
        critMult: 1.6,
        descZh: '挥砍获得 +12% 暴击率（×1.6 伤害）',
      },
      rare: {
        critChance: 0.17,
        critMult: 1.7,
        descZh: '挥砍获得 +17% 暴击率（×1.7 伤害）',
      },
      epic: {
        critChance: 0.24,
        critMult: 1.85,
        descZh: '挥砍获得 +24% 暴击率（×1.85 伤害）',
      },
    },
  },
  {
    id: 'blessing_signature_overclock',
    category: 'offense',
    nameZh: '秘技沸腾',
    icon: '✨',
    tiers: {
      common: {
        sigCdReduction: 0.1,
        sigPowerBonus: 0.08,
        damageBonus: 0.05,
        descZh: '招牌技冷却 -10% · 威力 +8% · 伤害 +5%',
      },
      uncommon: {
        sigCdReduction: 0.16,
        sigPowerBonus: 0.14,
        damageBonus: 0.08,
        descZh: '招牌技冷却 -16% · 威力 +14% · 伤害 +8%',
      },
      rare: {
        sigCdReduction: 0.22,
        sigPowerBonus: 0.2,
        damageBonus: 0.12,
        descZh: '招牌技冷却 -22% · 威力 +20% · 伤害 +12%',
      },
      epic: {
        sigCdReduction: 0.3,
        sigPowerBonus: 0.28,
        damageBonus: 0.16,
        descZh: '招牌技冷却 -30% · 威力 +28% · 伤害 +16%',
      },
    },
  },
  {
    id: 'blessing_ember_splash',
    category: 'offense',
    nameZh: '热油溅射',
    icon: '🍳',
    tiers: {
      common: {
        splashChance: 0.15,
        splashRatio: 0.25,
        descZh: '命中 15% 几率溅射周围 25% 范围伤害',
      },
      uncommon: {
        splashChance: 0.22,
        splashRatio: 0.32,
        descZh: '命中 22% 几率溅射周围 32% 范围伤害',
      },
      rare: {
        splashChance: 0.3,
        splashRatio: 0.4,
        descZh: '命中 30% 几率溅射周围 40% 范围伤害',
      },
      epic: {
        splashChance: 0.4,
        splashRatio: 0.5,
        descZh: '命中 40% 几率溅射周围 50% 范围伤害',
      },
    },
  },

  // ===================== HARVEST (6) =====================
  {
    id: 'blessing_bountiful_pot',
    category: 'harvest',
    nameZh: '丰收铁锅',
    icon: '🧺',
    tiers: {
      common: { dropBonus: 0.15, descZh: '本局怪物食材掉率 +15%' },
      uncommon: { dropBonus: 0.26, descZh: '本局怪物食材掉率 +26%' },
      rare: { dropBonus: 0.38, descZh: '本局怪物食材掉率 +38%' },
      epic: { dropBonus: 0.55, descZh: '本局怪物食材掉率 +55%' },
    },
  },
  {
    id: 'blessing_spice_breeze',
    category: 'harvest',
    nameZh: '秘料飘香',
    icon: '🌶️',
    tiers: {
      common: {
        instantSpiceBags: 1,
        pickupRadiusBonusPx: 20,
        descZh: '立即获得 +1 袋香料 · 拾取半径 +20px',
      },
      uncommon: {
        instantSpiceBags: 1,
        pickupRadiusBonusPx: 32,
        descZh: '立即获得 +1 袋香料 · 拾取半径 +32px',
      },
      rare: {
        instantSpiceBags: 2,
        pickupRadiusBonusPx: 44,
        descZh: '立即获得 +2 袋香料 · 拾取半径 +44px',
      },
      epic: {
        instantSpiceBags: 3,
        pickupRadiusBonusPx: 60,
        descZh: '立即获得 +3 袋香料 · 拾取半径 +60px',
      },
    },
  },
  {
    id: 'blessing_gem_radar',
    category: 'harvest',
    nameZh: '寻宝直觉',
    icon: '💎',
    tiers: {
      common: {
        instantGreenGems: 1,
        chestGemBonus: 0.15,
        descZh: '立即 +1 绿宝石 · 宝箱绿宝石 +15%',
      },
      uncommon: {
        instantGreenGems: 2,
        chestGemBonus: 0.28,
        descZh: '立即 +2 绿宝石 · 宝箱绿宝石 +28%',
      },
      rare: {
        instantGreenGems: 3,
        chestGemBonus: 0.42,
        descZh: '立即 +3 绿宝石 · 宝箱绿宝石 +42%',
      },
      epic: {
        instantGreenGems: 4,
        chestGemBonus: 0.6,
        descZh: '立即 +4 绿宝石 · 宝箱绿宝石 +60%',
      },
    },
  },
  {
    id: 'blessing_elite_magnet',
    category: 'harvest',
    nameZh: '金冠诱饵',
    icon: '👑',
    tiers: {
      common: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.1,
        descZh: '后续每层 +1 只精英怪 · 精英掉率 +10%',
      },
      uncommon: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.2,
        descZh: '后续每层 +1 只精英怪 · 精英掉率 +20%',
      },
      rare: {
        extraElitesPerLayer: 1,
        eliteDropBonus: 0.32,
        descZh: '后续每层 +1 只精英怪 · 精英掉率 +32%',
      },
      epic: {
        extraElitesPerLayer: 2,
        eliteDropBonus: 0.45,
        descZh: '后续每层 +2 只精英怪 · 精英掉率 +45%',
      },
    },
  },
  {
    id: 'blessing_golden_garnish',
    category: 'harvest',
    nameZh: '鎏金摆盘',
    icon: '🍽️',
    tiers: {
      common: {
        doubleDropChance: 0.08,
        descZh: '击杀怪物 8% 几率额外爆出双倍食材',
      },
      uncommon: {
        doubleDropChance: 0.14,
        descZh: '击杀怪物 14% 几率额外爆出双倍食材',
      },
      rare: {
        doubleDropChance: 0.21,
        descZh: '击杀怪物 21% 几率额外爆出双倍食材',
      },
      epic: {
        doubleDropChance: 0.3,
        descZh: '击杀怪物 30% 几率额外爆出双倍食材',
      },
    },
  },
  {
    id: 'blessing_chest_feast',
    category: 'harvest',
    nameZh: '暗格宝藏',
    icon: '🧰',
    tiers: {
      common: {
        extraChestsPerLayer: 1,
        descZh: '后续每层额外刷出 +1 个绿宝石宝箱',
      },
      uncommon: {
        extraChestsPerLayer: 1,
        instantSpiceBags: 1,
        descZh: '后续每层 +1 宝箱 · 立即获得 +1 袋香料',
      },
      rare: {
        extraChestsPerLayer: 2,
        instantSpiceBags: 1,
        descZh: '后续每层 +2 宝箱 · 立即获得 +1 袋香料',
      },
      epic: {
        extraChestsPerLayer: 2,
        instantSpiceBags: 2,
        descZh: '后续每层 +2 宝箱 · 立即获得 +2 袋香料',
      },
    },
  },

  // ===================== TEMPO & SURVIVAL (6) =====================
  {
    id: 'blessing_slow_simmer',
    category: 'tempo',
    nameZh: '慢火续时',
    icon: '⏱️',
    tiers: {
      common: {
        instantTimeSec: 3,
        moveSpeedBonus: 0.04,
        descZh: '倒计时立即 +3 秒 · 移动速度 +4%',
      },
      uncommon: {
        instantTimeSec: 5,
        moveSpeedBonus: 0.07,
        descZh: '倒计时立即 +5 秒 · 移动速度 +7%',
      },
      rare: {
        instantTimeSec: 8,
        moveSpeedBonus: 0.1,
        descZh: '倒计时立即 +8 秒 · 移动速度 +10%',
      },
      epic: {
        instantTimeSec: 11,
        moveSpeedBonus: 0.14,
        descZh: '倒计时立即 +11 秒 · 移动速度 +14%',
      },
    },
  },
  {
    id: 'blessing_warm_broth',
    category: 'tempo',
    nameZh: '暖胃浓汤',
    icon: '🍲',
    tiers: {
      common: {
        instantHealHats: 1,
        damageBonus: 0.05,
        descZh: '立即回复 1 顶厨师帽 · 本局伤害 +5%',
      },
      uncommon: {
        instantHealHats: 1,
        damageBonus: 0.1,
        descZh: '立即回复 1 顶厨师帽 · 本局伤害 +10%',
      },
      rare: {
        instantHealHats: 2,
        damageBonus: 0.15,
        descZh: '立即回复 2 顶厨师帽 · 本局伤害 +15%',
      },
      epic: {
        instantHealHats: 3,
        damageBonus: 0.22,
        descZh: '立即回复 3 顶厨师帽 · 本局伤害 +22%',
      },
    },
  },
  {
    id: 'blessing_hunter_instinct',
    category: 'tempo',
    nameZh: '狩猎直觉',
    icon: '🎯',
    tiers: {
      common: {
        eliteBossDamageBonus: 0.12,
        descZh: '对精英怪与头领伤害 +12%',
      },
      uncommon: {
        eliteBossDamageBonus: 0.2,
        quotaReduction: 0.04,
        descZh: '对精英与头领伤害 +20% · 开门配额 -4%',
      },
      rare: {
        eliteBossDamageBonus: 0.3,
        quotaReduction: 0.06,
        descZh: '对精英与头领伤害 +30% · 开门配额 -6%',
      },
      epic: {
        eliteBossDamageBonus: 0.42,
        quotaReduction: 0.09,
        descZh: '对精英与头领伤害 +42% · 开门配额 -9%',
      },
    },
  },
  {
    id: 'blessing_iron_apron',
    category: 'tempo',
    nameZh: '铁锅护盾',
    icon: '🛡️',
    tiers: {
      common: {
        instantShieldCharges: 1,
        moveSpeedBonus: 0.04,
        descZh: '获得 1 层免伤护盾 · 移动速度 +4%',
      },
      uncommon: {
        instantShieldCharges: 1,
        moveSpeedBonus: 0.07,
        damageBonus: 0.06,
        descZh: '获得 1 层护盾 · 移速 +7% · 伤害 +6%',
      },
      rare: {
        instantShieldCharges: 2,
        moveSpeedBonus: 0.1,
        damageBonus: 0.1,
        descZh: '获得 2 层护盾 · 移速 +10% · 伤害 +10%',
      },
      epic: {
        instantShieldCharges: 2,
        moveSpeedBonus: 0.13,
        damageBonus: 0.16,
        descZh: '获得 2 层护盾 · 移速 +13% · 伤害 +16%',
      },
    },
  },
  {
    id: 'blessing_momentum_dash',
    category: 'tempo',
    nameZh: '连斩热身',
    icon: '🔥',
    tiers: {
      common: {
        killTimeBonusSec: 0.3,
        killTimeLayerCapSec: 5,
        attackSpeedBonus: 0.05,
        descZh: '每次击杀回复 +0.3s（每层上限 +5s）· 挥砍攻速 +5%',
      },
      uncommon: {
        killTimeBonusSec: 0.45,
        killTimeLayerCapSec: 7.5,
        attackSpeedBonus: 0.09,
        descZh: '每次击杀回复 +0.45s（每层上限 +7.5s）· 挥砍攻速 +9%',
      },
      rare: {
        killTimeBonusSec: 0.6,
        killTimeLayerCapSec: 10,
        attackSpeedBonus: 0.13,
        descZh: '每次击杀回复 +0.6s（每层上限 +10s）· 挥砍攻速 +13%',
      },
      epic: {
        killTimeBonusSec: 0.85,
        killTimeLayerCapSec: 14,
        attackSpeedBonus: 0.18,
        descZh: '每次击杀回复 +0.85s（每层上限 +14s）· 挥砍攻速 +18%',
      },
    },
  },
  {
    id: 'blessing_rush_quota',
    category: 'tempo',
    nameZh: '快刀破阵',
    icon: '⚔️',
    tiers: {
      common: {
        quotaReduction: 0.04,
        attackSpeedBonus: 0.04,
        descZh: '开门配额 -4% · 挥砍攻速 +4%',
      },
      uncommon: {
        quotaReduction: 0.07,
        attackSpeedBonus: 0.08,
        descZh: '开门配额 -7% · 挥砍攻速 +8%',
      },
      rare: {
        quotaReduction: 0.1,
        attackSpeedBonus: 0.12,
        descZh: '开门配额 -10% · 挥砍攻速 +12%',
      },
      epic: {
        quotaReduction: 0.13,
        attackSpeedBonus: 0.16,
        descZh: '开门配额 -13% · 挥砍攻速 +16%',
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
  readonly nameZh: string;
  readonly icon: string;
  readonly pair: readonly [BlessingId, BlessingId];
  readonly accentColor: string;
  readonly shortDescZh: string;
  readonly descZh: string;
}

/**
 * 6 two-blessing combo synergies covering all 3 categories (Offense / Harvest / Tempo).
 * Uses distinct mechanics and gentle additive bonuses to preserve pure-additive balance.
 */
export const BLESSING_SYNERGIES: readonly BlessingSynergyDef[] = [
  {
    id: 'synergy_blazing_whirlwind',
    nameZh: '烈火连斩',
    icon: '🔥',
    pair: ['blessing_fierce_flame', 'blessing_swift_chop'],
    accentColor: '#f97316',
    shortDescZh: '每第 5 刀释放 360° 烈火旋斩',
    descZh: '每完成 5 次挥砍，第 5 刀化作 360° 烈火旋斩并额外造成 +35% 伤害',
  },
  {
    id: 'synergy_thunder_oil',
    nameZh: '爆油雷霆',
    icon: '⚡',
    pair: ['blessing_crit_sear', 'blessing_ember_splash'],
    accentColor: '#eab308',
    shortDescZh: '暴击必触发扩大热油爆溅',
    descZh: '暴击命中必触发 100% 热油爆溅，溅射范围 +25%、溅射伤害 +10%',
  },
  {
    id: 'synergy_grand_blade',
    nameZh: '宗师秘技',
    icon: '🌀',
    pair: ['blessing_wide_cleave', 'blessing_signature_overclock'],
    accentColor: '#38bdf8',
    shortDescZh: '招牌技追加宽刃剑气与冷却 -8%',
    descZh: '施放招牌技能时向前追加宽刃剑气（45% 招牌技威力），招牌技冷却额外 -8%',
  },
  {
    id: 'synergy_golden_hunt',
    nameZh: '黄金猎宴',
    icon: '👑',
    pair: ['blessing_elite_magnet', 'blessing_bountiful_pot'],
    accentColor: '#fbbf24',
    shortDescZh: '精英与首领加爆 +2 食材与 +1 绿宝石',
    descZh: '击败黄金精英或区域首领时，额外喷涌 +2 份食材与 +1 颗绿宝石',
  },
  {
    id: 'synergy_treasure_vault',
    nameZh: '满载宝库',
    icon: '🧰',
    pair: ['blessing_gem_radar', 'blessing_chest_feast'],
    accentColor: '#34d399',
    shortDescZh: '开箱 +2s 时长，每层首箱赠 +1 香料',
    descZh: '开启地牢宝箱额外恢复 +2s 探险倒计时，且每层首次开箱必赠 +1 袋秘制香料',
  },
  {
    id: 'synergy_tempest_breach',
    nameZh: '疾风破阵',
    icon: '⏱️',
    pair: ['blessing_momentum_dash', 'blessing_rush_quota'],
    accentColor: '#c084fc',
    shortDescZh: '进下层 +4s 与 1 顶厨师帽，移速 +8%',
    descZh: '跨层进入下一层时恢复 +4s 倒计时与 1 顶厨师帽，本局移动速度额外 +8%',
  },
];

export const BLESSING_SYNERGIES_BY_ID: ReadonlyMap<BlessingSynergyId, BlessingSynergyDef> = new Map(
  BLESSING_SYNERGIES.map((syn) => [syn.id, syn]),
);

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

    // Slight survival weighting when HP < 75%, gentle weapon affinity (1.45x), plus synergy partner weighting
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
  readonly doubleDropChance: number;
  readonly extraChestsPerLayer: number;
  readonly moveSpeedMult: number;
  readonly eliteBossDamageMult: number;
  readonly quotaMult: number;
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
  doubleDropChance: 0,
  extraChestsPerLayer: 0,
  moveSpeedMult: 1,
  eliteBossDamageMult: 1,
  quotaMult: 1,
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
  let doubleDropChance = 0;
  let extraChestsPerLayer = 0;
  let moveSpeedBonus = 0;
  let eliteBossDamageBonus = 0;
  let quotaReduction = 0;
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
    doubleDropChance = Math.min(0.75, doubleDropChance + (tier.doubleDropChance ?? 0));
    extraChestsPerLayer += tier.extraChestsPerLayer ?? 0;
    moveSpeedBonus += tier.moveSpeedBonus ?? 0;
    eliteBossDamageBonus += tier.eliteBossDamageBonus ?? 0;
    quotaReduction += tier.quotaReduction ?? 0;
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
    doubleDropChance,
    extraChestsPerLayer,
    moveSpeedMult: 1 + moveSpeedBonus,
    eliteBossDamageMult: 1 + eliteBossDamageBonus,
    quotaMult: Math.max(0.8, 1 - quotaReduction),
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
