import {
  EMBER_CHARCOAL_CONFIG,
  GOBLIN_WAITER_CONFIG,
  HP_PER_HALF_CHEF_HAT,
} from '@/config/constants';
import type { AchievementId, SignatureSkillId, SkillBranch } from './types';

export type UpgradeEffectStat =
  // Top branch: Combat, Weapon Feel, Crit, Boss Slayer & Signature Skills
  | 'attack_damage'
  | 'attack_damage_mult'
  | 'basic_crit_mastery'
  | 'elite_boss_damage_mult'
  | 'attack_speed'
  | 'attack_arc_deg'
  | 'attack_range'
  | 'max_hp'
  | 'unlock_signature_skill'
  | 'signature_skill_power'
  | 'sig_lightning_arcs'
  | 'sig_rolling_turbo'
  | 'sig_hammer_quake'
  | 'sig_spatula_storm'
  // Right branch: Dungeon Timer, Portal Refund, Mob Density, Quota, Chests & Morale
  | 'run_duration_sec'
  | 'portal_time_refund'
  | 'spawn_density_mult'
  | 'chest_spawn_bonus'
  | 'portal_quota_reduction'
  | 'golden_hour_bonus'
  // Left branch: Economy, Seasoning Station, Gems, Harvest, Spice Extraction & VIP Lounge
  | 'dish_price_mult'
  | 'unlock_seasoning_station'
  | 'ingredient_drop_bonus'
  | 'spice_harvest_bonus'
  | 'vip_lounge_mastery'
  | 'green_gem_mult'
  | 'pickup_radius'
  // Bottom branch: Cooking Speed, Movement, Express Cart, Bonus Dish, Pressure Lid, Spice Craft & Goblins
  | 'cook_speed_mult'
  | 'serve_speed_mult'
  | 'move_speed'
  | 'cauldron_bonus_dish_chance'
  | 'goblin_assistant_cook'
  | 'goblin_assistant_serve'
  | 'goblin_waiter_speed'
  | 'master_spice_craft'
  | 'pressure_lid_cook'
  | 'unlock_kitchen_rush'
  | 'harvest_rush_duration'
  | 'ember_charcoal_drop_bonus';

/** Strict 4-tier power-of-2 max level caps across the entire skill tree. */
export type SkillMaxLevelTier = 1 | 4 | 8 | 16;

export const SKILL_MAX_LEVEL_TIERS: readonly SkillMaxLevelTier[] = [1, 4, 8, 16] as const;

/** Smooth total-level achievement milestones across the skill tree. */
export const SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS = {
  masterChef: 100,
  grandGastronomist: 200,
} as const;

/** Shared tunable per-level constants for independent skill mechanics (single source of truth). */
export const SKILL_MECHANIC_CONSTANTS = {
  basicCritChancePerLevel: 0.05,
  basicCritBaseMult: 1.5,
  basicCritMultPerLevel: 0.125,
  eliteBossDamagePerLevel: 0.05,
  portalTimeRefundPerLevelSec: 1,
  goldenHourMoralePerLevel: 0.03,
  spiceKillDropBonusPerLevel: 0,
  spiceFloorBonusPerLevel: 0.05,
  vipSpawnChanceBonusPerLevel: 0.03,
  vipGoldMultBonusPerLevel: 0.25,
  pressureLidBonusPerLevel: 0.15,
  harvestRushCookSpeedBonus: EMBER_CHARCOAL_CONFIG.rushCookingSpeedMult - 1,
  masterSpiceBonusPerLevel: 0.2,
  goblinCookSpeedStep: 0.25,
  swiftServingSpeedBonusPerLevel: GOBLIN_WAITER_CONFIG.swiftServingSpeedBonusPerLevel,
  signatureMasteryPowerPerLevel: 0.08,
  signatureMasteryCooldownPerLevel: 0.06,
} as const;

/**
 * Unified single-curve currency pricing per skill node:
 * - Gold scales smoothly as `round(baseGold * goldGrowth ** lv)` with zero tier cliffs or inversions.
 * - Green Gems scale linearly as `round(baseGreenGems + lv * greenGemPerLevel)` once `lv >= greenGemStartLevel`.
 * - Red Gems apply on `lv === 0` (`unlockRedGems`) and optional periodic milestones (`redGemEveryLevels`).
 */
export interface SkillCostCurve {
  readonly baseGold: number;
  readonly goldGrowth: number;
  readonly baseGreenGems?: number;
  readonly greenGemPerLevel?: number;
  /** 0-based level index where Green Gem cost starts (default 0; root core nodes use 1 so Run 1 Lv1 is pure Gold). */
  readonly greenGemStartLevel?: number;
  readonly unlockRedGems?: number;
  /** Optional +1 Red Gem cost when `lv > 0 && lv % redGemEveryLevels === 0`. */
  readonly redGemEveryLevels?: number;
}

export interface SkillNodeDef {
  readonly id: string;
  readonly branch: SkillBranch;
  readonly name: string;
  readonly nameZh: string;
  readonly descriptionZh: string;
  readonly maxLevel: SkillMaxLevelTier;
  readonly prerequisites: readonly string[];
  /** Relative grid offset from central stove burner (0, 0) for radial UI layout. */
  readonly stovePos: { readonly x: number; readonly y: number };
  readonly costCurve: SkillCostCurve;
  readonly effect: {
    readonly stat: UpgradeEffectStat;
    readonly valuePerLevel: number;
    readonly mode: 'add' | 'multiply' | 'compound' | 'unlock';
    readonly signatureSkillId?: SignatureSkillId;
  };
}

export interface SignatureSkillDef {
  readonly id: SignatureSkillId;
  readonly name: string;
  readonly nameZh: string;
  readonly descriptionZh: string;
  readonly trigger: 'on_attack_proc' | 'cooldown_auto' | 'orbit_passive';
  readonly baseCooldownSec?: number;
  readonly procChance?: number;
  readonly damageMultiplier: number;
  readonly params: Readonly<Record<string, number>>;
  readonly achievementId: AchievementId;
}

/** Centralized tuning constants for signature skill CDR floor, overflow conversion, and cast stagger. */
export const SIGNATURE_SKILL_TUNING = {
  /** Minimum combined (skill tree × blessing) cooldown multiplier (-60% CDR cap; excess converts to power). */
  minTotalCooldownMult: 0.4,
  /** Minimum per-skill cooldown floor in seconds for Rolling Pin (excess converts to power). */
  rollingPinMinCooldownSec: 2.0,
  /** Minimum interval in seconds between consecutive active signature skill casts to prevent same-frame bursts. */
  castStaggerSec: 0.35,
} as const;

/** Four locked signature unlockable skills from Phase 0 specification. */
export const SIGNATURE_SKILLS: readonly SignatureSkillDef[] = [
  {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    nameZh: '连锁闪电',
    descriptionZh: '被动周期性自动向周围怪群释放连锁电击，在密集敌人间连续弹射清群。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 3.0,
    damageMultiplier: 0.627,
    params: { chainCount: 5, chainRange: 210, triggerRange: 240 },
    achievementId: 'bolt_of_lightning',
  },
  {
    id: 'rolling_pin',
    name: 'Rolling Pin',
    nameZh: '擀面杖滚压',
    descriptionZh: '定期向瞄准方向滚出巨型擀面杖，沿途碾压并撞墙反弹横扫怪群。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 6.5,
    damageMultiplier: 1.04,
    params: { width: 88, speed: 360, travelDistance: 760 },
    achievementId: 'they_see_me_rollin',
  },
  {
    id: 'schnitzel_hammer',
    name: 'Schnitzel Hammer',
    nameZh: '炸肉排重锤',
    descriptionZh: '周期性向随机附近目标抛射旋转飞锤，落地造成高额范围伤害与击退震屏效果。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 7.5,
    damageMultiplier: 1.2,
    params: { radius: 135, knockbackForce: 320, forwardOffset: 85 },
    achievementId: 'hammer_down',
  },
  {
    id: 'spinning_spatulas',
    name: 'Spinning Spatulas',
    nameZh: '旋转锅铲',
    descriptionZh: '召唤环绕大厨持续旋转的锅铲护体，自动切割贴脸靠近的怪群。',
    trigger: 'orbit_passive',
    damageMultiplier: 0.29,
    params: { spatulaCount: 2, orbitRadius: 72, angularSpeedRad: 3.8, hitCooldownSec: 0.42 },
    achievementId: 'horizontally_spinning_chef',
  },
];

/**
 * Unified 39-node Four-Way Stove Burner Skill Tree (293 total levels):
 * - Zero chapter hard-locks (all 39 nodes visible from start; gated smoothly by prerequisites & unified cost curve)
 * - Strict power-of-2 cap tiers: 1 (Unlock ×5) | 4 (Discrete ×8) | 8 (Continuous/Mechanics ×20) | 16 (Core ×6)
 * - Zero duplicate stat clones: every single node owns a distinct gameplay stat or independent mechanic.
 */
export const SKILL_TREE_NODES: readonly SkillNodeDef[] = [
  // === TOP: Combat, Weapon Feel, Crit, Boss Slayer & 4 Signature Skills (17 nodes) ===
  {
    id: 'top_sharp_spatula',
    branch: 'top',
    name: 'Sharpened Spatula',
    nameZh: '开刃锅铲',
    descriptionZh: '每级提升基础伤害 +5（普攻挥砍与 4 大招牌技同步受益）。',
    maxLevel: 16,
    prerequisites: [],
    stovePos: { x: 0, y: -1 },
    costCurve: {
      baseGold: 15,
      goldGrowth: 1.84,
      baseGreenGems: 2,
      greenGemPerLevel: 1.7,
      greenGemStartLevel: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'attack_damage', valuePerLevel: 5, mode: 'add' },
  },
  {
    id: 'top_obsidian_cleaver',
    branch: 'top',
    name: 'Critical Cleaver',
    nameZh: '会心锻刃',
    descriptionZh: '【仅对普攻生效】每级赋予普攻挥砍 +5% 暴击率与 +0.125× 暴击倍率，刀刀烈火。',
    maxLevel: 8,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: -1, y: -1 },
    costCurve: {
      baseGold: 3200,
      goldGrowth: 1.85,
      baseGreenGems: 4,
      greenGemPerLevel: 2.0,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'basic_crit_mastery', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_wide_sweep',
    branch: 'top',
    name: 'Wide Sweep',
    nameZh: '广角挥砍',
    descriptionZh:
      '每级扩大攻击范围角度 +25°（穿串长签转化为加宽穿刺廊道；火山铸铁炒锅转化为全周震波增伤）。',
    maxLevel: 8,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: -1, y: -2 },
    costCurve: {
      baseGold: 110,
      goldGrowth: 2.15,
      baseGreenGems: 3,
      greenGemPerLevel: 1.9,
    },
    effect: { stat: 'attack_arc_deg', valuePerLevel: 25, mode: 'add' },
  },
  {
    id: 'top_quick_chop',
    branch: 'top',
    name: 'Quick Chop',
    nameZh: '疾风刀工',
    descriptionZh: '每级提升挥砍攻速 +12.5%，加快连斩节奏。',
    maxLevel: 8,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: 1, y: -2 },
    costCurve: {
      baseGold: 130,
      goldGrowth: 2.18,
      baseGreenGems: 3,
      greenGemPerLevel: 1.9,
    },
    effect: { stat: 'attack_speed', valuePerLevel: 0.125, mode: 'multiply' },
  },
  {
    id: 'top_hearty_apron',
    branch: 'top',
    name: 'Hearty Apron',
    nameZh: '铁板围裙',
    descriptionZh: '每级提升最大生命值 +10（+0.5 顶厨师帽）。',
    maxLevel: 8,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: 0, y: -2 },
    costCurve: {
      baseGold: 80,
      goldGrowth: 1.78,
      baseGreenGems: 2,
      greenGemPerLevel: 1.6,
      greenGemStartLevel: 1,
    },
    effect: { stat: 'max_hp', valuePerLevel: HP_PER_HALF_CHEF_HAT, mode: 'add' },
  },
  {
    id: 'top_cleaver_reach',
    branch: 'top',
    name: 'Long Cleaver Reach',
    nameZh: '加长斩骨刀',
    descriptionZh: '每级延长挥砍有效射程 +5px，拓宽清群距离。',
    maxLevel: 8,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -2, y: -2 },
    costCurve: {
      baseGold: 850,
      goldGrowth: 2.02,
      baseGreenGems: 3,
      greenGemPerLevel: 1.9,
    },
    effect: { stat: 'attack_range', valuePerLevel: 5, mode: 'add' },
  },
  {
    id: 'top_chef_fury',
    branch: 'top',
    name: 'Master Chef Fury',
    nameZh: '厨神爆发',
    descriptionZh: '每级提升全伤害 +20%（普攻与招牌技同步受益），贯穿深层关卡。',
    maxLevel: 16,
    prerequisites: ['top_quick_chop'],
    stovePos: { x: 2, y: -2 },
    costCurve: {
      baseGold: 3600,
      goldGrowth: 1.427,
      baseGreenGems: 4,
      greenGemPerLevel: 1.5,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'attack_damage_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },
  {
    id: 'top_signature_mastery',
    branch: 'top',
    name: 'Signature Mastery',
    nameZh: '招牌技精通',
    descriptionZh:
      '每级提升 4 大招牌技伤害 +8%、减冷却 -6%；每 2 级进化 1 阶形态（闪电增跳、旋铲增至 4 把、擀面杖加宽、双抛重锤）。',
    maxLevel: 8,
    prerequisites: ['top_hearty_apron'],
    stovePos: { x: 0, y: -3 },
    costCurve: {
      baseGold: 2600,
      goldGrowth: 1.85,
      baseGreenGems: 4,
      greenGemPerLevel: 2.2,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'signature_skill_power', valuePerLevel: 0.08, mode: 'multiply' },
  },
  {
    id: 'top_starlight_cleaver',
    branch: 'top',
    name: 'Boss-Slayer Cleaver',
    nameZh: '镇岳斩首刀',
    descriptionZh: '每级对黄金精英怪与第 4 层头领 Boss 额外造成 +5% 破甲伤害，专克强敌。',
    maxLevel: 8,
    prerequisites: ['top_signature_mastery'],
    stovePos: { x: 0, y: -4 },
    costCurve: {
      baseGold: 5200,
      goldGrowth: 1.9,
      baseGreenGems: 5,
      greenGemPerLevel: 2.4,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'elite_boss_damage_mult', valuePerLevel: 0.05, mode: 'add' },
  },
  {
    id: 'top_sig_chain_lightning',
    branch: 'top',
    name: 'Chain Lightning',
    nameZh: '招牌技：连锁闪电',
    descriptionZh: '解锁被动招牌技能「连锁闪电」，自动电击并弹射周围怪群。',
    maxLevel: 1,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -2, y: -3 },
    costCurve: { baseGold: 280, goldGrowth: 1, unlockRedGems: 3 },
    effect: {
      stat: 'unlock_signature_skill',
      valuePerLevel: 1,
      mode: 'unlock',
      signatureSkillId: 'chain_lightning',
    },
  },
  {
    id: 'top_sig_rolling_pin',
    branch: 'top',
    name: 'Rolling Pin',
    nameZh: '招牌技：擀面杖滚压',
    descriptionZh:
      '解锁招牌技能「擀面杖滚压」：滚出巨型擀面杖撞墙反弹，并触发 3 秒「肾上腺素加速」（移速 +25%、攻速 +15%）。',
    maxLevel: 1,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -1, y: -3 },
    costCurve: { baseGold: 900, goldGrowth: 1, unlockRedGems: 3 },
    effect: {
      stat: 'unlock_signature_skill',
      valuePerLevel: 1,
      mode: 'unlock',
      signatureSkillId: 'rolling_pin',
    },
  },
  {
    id: 'top_sig_schnitzel_hammer',
    branch: 'top',
    name: 'Schnitzel Hammer',
    nameZh: '招牌技：炸肉排重锤',
    descriptionZh: '解锁招牌技能「炸肉排重锤」。',
    maxLevel: 1,
    prerequisites: ['top_quick_chop'],
    stovePos: { x: 1, y: -3 },
    costCurve: { baseGold: 2600, goldGrowth: 1, unlockRedGems: 4 },
    effect: {
      stat: 'unlock_signature_skill',
      valuePerLevel: 1,
      mode: 'unlock',
      signatureSkillId: 'schnitzel_hammer',
    },
  },
  {
    id: 'top_sig_spinning_spatulas',
    branch: 'top',
    name: 'Spinning Spatulas',
    nameZh: '招牌技：旋转锅铲',
    descriptionZh: '解锁招牌技能「旋转锅铲」。',
    maxLevel: 1,
    prerequisites: ['top_quick_chop'],
    stovePos: { x: 2, y: -3 },
    costCurve: { baseGold: 6000, goldGrowth: 1, unlockRedGems: 4 },
    effect: {
      stat: 'unlock_signature_skill',
      valuePerLevel: 1,
      mode: 'unlock',
      signatureSkillId: 'spinning_spatulas',
    },
  },
  {
    id: 'top_sig_lightning_arcs',
    branch: 'top',
    name: 'High-Voltage Arcs',
    nameZh: '高压连锁增压',
    descriptionZh: '每级增加连锁闪电 +1 次弹射目标（上限 9 跳），并提升雷电额外伤害 +8%。',
    maxLevel: 4,
    prerequisites: ['top_sig_chain_lightning'],
    stovePos: { x: -2, y: -4 },
    costCurve: {
      baseGold: 2400,
      goldGrowth: 2.75,
      baseGreenGems: 4,
      greenGemPerLevel: 4,
    },
    effect: { stat: 'sig_lightning_arcs', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_rolling_turbo',
    branch: 'top',
    name: 'Turbo Dough Roller',
    nameZh: '涡轮巨型擀面杖',
    descriptionZh: '每级扩大擀面杖宽度 +22%、缩短冷却 -12%，并延长肾上腺素加速 +0.8 秒。',
    maxLevel: 4,
    prerequisites: ['top_sig_rolling_pin'],
    stovePos: { x: -1, y: -4 },
    costCurve: {
      baseGold: 4200,
      goldGrowth: 2.75,
      baseGreenGems: 5,
      greenGemPerLevel: 4,
    },
    effect: { stat: 'sig_rolling_turbo', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_hammer_quake',
    branch: 'top',
    name: 'Tenderizer Quake',
    nameZh: '震地肉排重锤',
    descriptionZh: '每级扩大重锤震波半径 +14%、伤害 +8%，3 级起必定双锤齐落。',
    maxLevel: 4,
    prerequisites: ['top_sig_schnitzel_hammer'],
    stovePos: { x: 1, y: -4 },
    costCurve: {
      baseGold: 6800,
      goldGrowth: 2.75,
      baseGreenGems: 6,
      greenGemPerLevel: 4,
    },
    effect: { stat: 'sig_hammer_quake', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_spatula_storm',
    branch: 'top',
    name: 'Whirlwind Spatulas',
    nameZh: '旋风锅铲阵',
    descriptionZh: '每级额外召唤 +1 把环绕锅铲（可与精通叠加至 6 把）并提升转速 +20%。',
    maxLevel: 4,
    prerequisites: ['top_sig_spinning_spatulas'],
    stovePos: { x: 2, y: -4 },
    costCurve: {
      baseGold: 10_500,
      goldGrowth: 2.75,
      baseGreenGems: 7,
      greenGemPerLevel: 4,
    },
    effect: { stat: 'sig_spatula_storm', valuePerLevel: 1, mode: 'add' },
  },

  // === RIGHT: Dungeon Timer, Portal Time Refund, Mob Density, Swift Quota, Chests & Morale (6 nodes) ===
  {
    id: 'right_extra_time',
    branch: 'right',
    name: 'Kitchen Timer+',
    nameZh: '探险加时',
    descriptionZh: '每级延长单次出征基础总时长 +4 秒。',
    maxLevel: 16,
    prerequisites: [],
    stovePos: { x: 1, y: 0 },
    costCurve: {
      baseGold: 25,
      goldGrowth: 1.76,
      baseGreenGems: 2,
      greenGemPerLevel: 1.7,
      greenGemStartLevel: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'run_duration_sec', valuePerLevel: 4, mode: 'add' },
  },
  {
    id: 'right_portal_surge',
    branch: 'right',
    name: 'Chrono Warp Gate',
    nameZh: '时空折跃门',
    descriptionZh: '每次穿过传送门进入下一层时，立即回复 +1 秒/级 探险倒计时。',
    maxLevel: 8,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 1, y: -1 },
    costCurve: {
      baseGold: 3200,
      goldGrowth: 1.82,
      baseGreenGems: 4,
      greenGemPerLevel: 2.2,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'portal_time_refund', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'right_mob_density',
    branch: 'right',
    name: 'Dinner Rush',
    nameZh: '怪潮密度提升',
    descriptionZh: '每级提升刷怪速率与同屏怪群上限 +10%。',
    maxLevel: 16,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: -1 },
    costCurve: {
      baseGold: 140,
      goldGrowth: 1.62,
      baseGreenGems: 4,
      greenGemPerLevel: 1.6,
      redGemEveryLevels: 5,
    },
    effect: { stat: 'spawn_density_mult', valuePerLevel: 0.1, mode: 'multiply' },
  },
  {
    id: 'right_fast_portal',
    branch: 'right',
    name: 'Swift Quota',
    nameZh: '疾速开门',
    descriptionZh: '每级减少开启下一层传送门与第 4 层头领战所需击杀配额 -2%。',
    maxLevel: 8,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: 0 },
    costCurve: {
      baseGold: 950,
      goldGrowth: 1.96,
      baseGreenGems: 4,
      greenGemPerLevel: 2.0,
    },
    effect: { stat: 'portal_quota_reduction', valuePerLevel: 0.02, mode: 'add' },
  },
  {
    id: 'right_extra_chests',
    branch: 'right',
    name: 'Hidden Alcoves',
    nameZh: '隐秘藏宝箱',
    descriptionZh: '每级使每层额外刷出绿宝石宝箱 +0.5 个，每 2 级保底多出 1 个。',
    maxLevel: 4,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: 1 },
    costCurve: {
      baseGold: 420,
      goldGrowth: 3.2,
      baseGreenGems: 3,
      greenGemPerLevel: 4,
      unlockRedGems: 2,
      redGemEveryLevels: 2,
    },
    effect: { stat: 'chest_spawn_bonus', valuePerLevel: 0.5, mode: 'add' },
  },
  {
    id: 'right_golden_hour',
    branch: 'right',
    name: 'Golden Rush Morale',
    nameZh: '黄金冲层士气',
    descriptionZh: '每次过层后额外叠加 +3%/级 士气伤害，深入第 4 层越战越勇。',
    maxLevel: 8,
    prerequisites: ['right_fast_portal'],
    stovePos: { x: 3, y: 0 },
    costCurve: {
      baseGold: 3000,
      goldGrowth: 1.82,
      baseGreenGems: 4,
      greenGemPerLevel: 2.2,
    },
    effect: { stat: 'golden_hour_bonus', valuePerLevel: 1, mode: 'add' },
  },

  // === LEFT: Dish Pricing, Seasoning Station, Gems, Harvest, Spice Extraction & VIP Lounge (7 nodes) ===
  {
    id: 'left_gourmet_pricing',
    branch: 'left',
    name: 'Gourmet Pricing',
    nameZh: '招牌溢价',
    descriptionZh: '每级提升所有料理售卖金币 +15%。',
    maxLevel: 16,
    prerequisites: [],
    stovePos: { x: -1, y: 0 },
    costCurve: {
      baseGold: 25,
      goldGrowth: 1.72,
      baseGreenGems: 2,
      greenGemPerLevel: 1.7,
      greenGemStartLevel: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'dish_price_mult', valuePerLevel: 0.15, mode: 'multiply' },
  },
  {
    id: 'left_gem_hunter',
    branch: 'left',
    name: 'Treasure Nose',
    nameZh: '宝箱寻宝术',
    descriptionZh: '每级提升地牢宝箱绿宝石产出 +8%。',
    maxLevel: 8,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: -1 },
    costCurve: {
      baseGold: 180,
      goldGrowth: 2.02,
      baseGreenGems: 3,
      greenGemPerLevel: 1.9,
    },
    effect: { stat: 'green_gem_mult', valuePerLevel: 0.08, mode: 'multiply' },
  },
  {
    id: 'left_seasoning_station',
    branch: 'left',
    name: 'Seasoning Station',
    nameZh: '秘制调味台',
    descriptionZh:
      '解锁厨房「秘制调味台」：消耗地牢收集的香料袋为成品撒料，使该碗料理售价直接 ×2。',
    maxLevel: 1,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: 0 },
    costCurve: { baseGold: 240, goldGrowth: 1, unlockRedGems: 3 },
    effect: { stat: 'unlock_seasoning_station', valuePerLevel: 1, mode: 'unlock' },
  },
  {
    id: 'left_magnet_apron',
    branch: 'left',
    name: 'Magnet Pocket',
    nameZh: '磁力围裙袋',
    descriptionZh: '每级扩大食材吸附拾取半径 +10px。',
    maxLevel: 8,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: 1 },
    costCurve: {
      baseGold: 110,
      goldGrowth: 2.0,
      baseGreenGems: 3,
      greenGemPerLevel: 2.0,
    },
    effect: { stat: 'pickup_radius', valuePerLevel: 10, mode: 'add' },
  },
  {
    id: 'left_royal_tip_jar',
    branch: 'left',
    name: 'Spice Extraction Jar',
    nameZh: '秘料萃取罐',
    descriptionZh: '每级提升每层地面额外刷新香料袋概率 +5%。',
    maxLevel: 8,
    prerequisites: ['left_seasoning_station'],
    stovePos: { x: -3, y: -1 },
    costCurve: {
      baseGold: 1400,
      goldGrowth: 1.9,
      baseGreenGems: 4,
      greenGemPerLevel: 2.1,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'spice_harvest_bonus', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'left_bountiful_harvest',
    branch: 'left',
    name: 'Bountiful Harvest',
    nameZh: '丰收解剖术',
    descriptionZh: '每级提升普通怪物食材掉落概率 +4%。',
    maxLevel: 8,
    prerequisites: ['left_seasoning_station'],
    stovePos: { x: -3, y: 0 },
    costCurve: {
      baseGold: 700,
      goldGrowth: 1.98,
      baseGreenGems: 4,
      greenGemPerLevel: 2.1,
    },
    effect: { stat: 'ingredient_drop_bonus', valuePerLevel: 0.04, mode: 'add' },
  },
  {
    id: 'left_culinary_empire',
    branch: 'left',
    name: 'VIP Gourmet Lounge',
    nameZh: '豪客贵宾厅',
    descriptionZh:
      '每级提升厨房 VIP 贵宾出现率 +3%、赏金倍率 +0.25×，且每 2 级增加每日 VIP 上限 +1 位。',
    maxLevel: 8,
    prerequisites: ['left_magnet_apron'],
    stovePos: { x: -3, y: 1 },
    costCurve: {
      baseGold: 1200,
      goldGrowth: 1.9,
      baseGreenGems: 4,
      greenGemPerLevel: 2.1,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'vip_lounge_mastery', valuePerLevel: 1, mode: 'add' },
  },

  // === BOTTOM: Cooking Efficiency, Harvest Rush, Express Counter, Bonus Pot, Pressure Lid, Spice Craft & Goblins (9 nodes) ===
  {
    id: 'bottom_high_heat',
    branch: 'bottom',
    name: 'High Flame Burner',
    nameZh: '猛火炉灶',
    descriptionZh: '每级提升大锅烹煮速度 +20%。',
    maxLevel: 16,
    prerequisites: [],
    stovePos: { x: 0, y: 1 },
    costCurve: {
      baseGold: 20,
      goldGrowth: 1.68,
      baseGreenGems: 2,
      greenGemPerLevel: 2.0,
      greenGemStartLevel: 1,
      redGemEveryLevels: 5,
    },
    effect: { stat: 'cook_speed_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },
  {
    id: 'rush_hearth_unlock',
    branch: 'bottom',
    name: 'Blazing Rush Hearth',
    nameZh: '烈焰旺火灶',
    descriptionZh:
      '解锁厨房「旺火模式」：在大锅处交互（靠近按 E/手柄确认键，或直接点击大锅 / 按 R）消耗「炽焰炭晶」开启并添炭续火，期间厨房烹饪速度 ×2。',
    maxLevel: 1,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: -1, y: 1 },
    costCurve: { baseGold: 240, goldGrowth: 1, unlockRedGems: 3 },
    effect: { stat: 'unlock_kitchen_rush', valuePerLevel: 1, mode: 'unlock' },
  },
  {
    id: 'bottom_harvest_rush',
    branch: 'bottom',
    name: 'Ember Efficiency',
    nameZh: '精燃炭艺',
    descriptionZh: '每级使单块「炽焰炭晶」提供的旺火持续时间 +25%，满级单块可持续 3 秒。',
    maxLevel: 8,
    prerequisites: ['rush_hearth_unlock'],
    stovePos: { x: -2, y: 2 },
    costCurve: {
      baseGold: 160,
      goldGrowth: 1.95,
      baseGreenGems: 2,
      greenGemPerLevel: 1.8,
    },
    effect: { stat: 'harvest_rush_duration', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_ember_prospecting',
    branch: 'bottom',
    name: 'Ember Prospecting',
    nameZh: '炭晶寻踪',
    descriptionZh: '每级使精英、第 4 层头领与每层大厅额外产出「炽焰炭晶」的概率 +8%。',
    maxLevel: 8,
    prerequisites: ['bottom_harvest_rush'],
    stovePos: { x: -2, y: 3 },
    costCurve: {
      baseGold: 320,
      goldGrowth: 1.94,
      baseGreenGems: 3,
      greenGemPerLevel: 2.0,
    },
    effect: { stat: 'ember_charcoal_drop_bonus', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_master_flame',
    branch: 'bottom',
    name: 'Twin Frost-Fire Pot',
    nameZh: '冰火双炉',
    descriptionZh: '每级使烹煮出锅时有 +5% 概率额外多出 1 碗免费成品。',
    maxLevel: 8,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 1, y: 1 },
    costCurve: {
      baseGold: 1800,
      goldGrowth: 1.88,
      baseGreenGems: 4,
      greenGemPerLevel: 2.2,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'cauldron_bonus_dish_chance', valuePerLevel: 0.05, mode: 'add' },
  },
  {
    id: 'bottom_goblin_cook',
    branch: 'bottom',
    name: 'Goblin Sous-Chef',
    nameZh: '哥布林帮厨',
    descriptionZh:
      'Lv1/Lv3 各雇佣 1 名哥布林帮厨自动投料烹煮（共 2 名），Lv2/Lv4 各提升协作烹煮效率 +25%。',
    maxLevel: 4,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: -1, y: 2 },
    costCurve: {
      baseGold: 220,
      goldGrowth: 3.1,
      baseGreenGems: 2,
      greenGemPerLevel: 4,
      unlockRedGems: 2,
      redGemEveryLevels: 2,
    },
    effect: { stat: 'goblin_assistant_cook', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_swift_boots',
    branch: 'bottom',
    name: 'Kitchen Dash Boots',
    nameZh: '大厨疾行靴',
    descriptionZh: '每级提升主角在厨房与地牢中的基础移速 +7%。',
    maxLevel: 8,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 0, y: 2 },
    costCurve: {
      baseGold: 130,
      goldGrowth: 2.0,
      baseGreenGems: 2,
      greenGemPerLevel: 1.8,
    },
    effect: { stat: 'move_speed', valuePerLevel: 0.07, mode: 'multiply' },
  },
  {
    id: 'bottom_goblin_server',
    branch: 'bottom',
    name: 'Goblin Waiter',
    nameZh: '哥布林端菜员',
    descriptionZh:
      'Lv1/Lv3 各雇佣 1 名哥布林端菜员自动端菜（共 2 名），Lv2 解锁自动撒料，Lv4 解锁 VIP 优先传菜。',
    maxLevel: 4,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 1, y: 2 },
    costCurve: {
      baseGold: 220,
      goldGrowth: 3.1,
      baseGreenGems: 2,
      greenGemPerLevel: 4,
      unlockRedGems: 2,
      redGemEveryLevels: 2,
    },
    effect: { stat: 'goblin_assistant_serve', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_swift_serving',
    branch: 'bottom',
    name: 'Swift Serving',
    nameZh: '疾风传菜',
    descriptionZh: '每级提升哥布林端菜员移动与传菜速度 +10%。',
    maxLevel: 8,
    prerequisites: ['bottom_goblin_server'],
    stovePos: { x: 1, y: 3 },
    costCurve: {
      baseGold: 320,
      goldGrowth: 1.94,
      baseGreenGems: 3,
      greenGemPerLevel: 2.0,
    },
    effect: {
      stat: 'goblin_waiter_speed',
      valuePerLevel: GOBLIN_WAITER_CONFIG.swiftServingSpeedBonusPerLevel,
      mode: 'add',
    },
  },
  {
    id: 'bottom_pressure_lid',
    branch: 'bottom',
    name: 'Pressure Steam Lid',
    nameZh: '高压焖煮盖',
    descriptionZh: '当背包可连续烹煮当前菜谱 ≥5 份时触发压力蓄热，烹煮速度额外提升 +15%/级。',
    maxLevel: 8,
    prerequisites: ['bottom_goblin_cook'],
    stovePos: { x: -1, y: 3 },
    costCurve: {
      baseGold: 950,
      goldGrowth: 1.96,
      baseGreenGems: 4,
      greenGemPerLevel: 2.0,
    },
    effect: { stat: 'pressure_lid_cook', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_express_counter',
    branch: 'bottom',
    name: 'Express Food Cart',
    nameZh: '极速出餐餐车',
    descriptionZh: '每级提升餐车上菜速度 +18%，并逐步扩大哥布林排队长队容量至 10 人。',
    maxLevel: 8,
    prerequisites: ['bottom_swift_boots'],
    stovePos: { x: 0, y: 3 },
    costCurve: {
      baseGold: 750,
      goldGrowth: 1.96,
      baseGreenGems: 4,
      greenGemPerLevel: 2.1,
    },
    effect: { stat: 'serve_speed_mult', valuePerLevel: 0.18, mode: 'multiply' },
  },
  {
    id: 'bottom_master_spice',
    branch: 'bottom',
    name: 'Master Spice Craft',
    nameZh: '大师秘料手艺',
    descriptionZh: '每级使调味台料理售价倍率额外提升 +0.2×。',
    maxLevel: 8,
    prerequisites: ['bottom_express_counter'],
    stovePos: { x: 0, y: 4 },
    costCurve: {
      baseGold: 1600,
      goldGrowth: 1.88,
      baseGreenGems: 4,
      greenGemPerLevel: 2.2,
      unlockRedGems: 1,
      redGemEveryLevels: 4,
    },
    effect: { stat: 'master_spice_craft', valuePerLevel: 1, mode: 'add' },
  },
];

export const SKILL_TREE_TOTAL_MAX_LEVELS: number = SKILL_TREE_NODES.reduce(
  (sum, node) => sum + node.maxLevel,
  0,
);

export const RUSH_HEARTH_UNLOCK_SKILL_ID = 'rush_hearth_unlock' as const;
export const CHARCOAL_EFFICIENCY_SKILL_ID = 'bottom_harvest_rush' as const;
export const CHARCOAL_PROSPECTING_SKILL_ID = 'bottom_ember_prospecting' as const;
export const SWIFT_SERVING_SKILL_ID = 'bottom_swift_serving' as const;
const CHARCOAL_EFFICIENCY_MAX_LEVEL = 8;
const CHARCOAL_PROSPECTING_MAX_LEVEL = 8;
const SWIFT_SERVING_MAX_LEVEL = 8;

/** Returns true when the 1-level Blazing Rush Hearth unlock skill has been purchased. */
export function isKitchenRushUnlocked(upgrades: Readonly<Record<string, number>>): boolean {
  return (upgrades[RUSH_HEARTH_UNLOCK_SKILL_ID] ?? 0) >= 1;
}

/**
 * Returns Rush duration granted per Ember Charcoal for the given `bottom_harvest_rush` level:
 * Lv0 -> 1.0s, +0.25s per level, Lv8 (max) -> 3.0s.
 */
export function getCharcoalRushDurationSec(skillLevel: number): number {
  const safeLevel = Number.isFinite(skillLevel) ? Math.floor(skillLevel) : 0;
  const clampedLevel = Math.max(0, Math.min(CHARCOAL_EFFICIENCY_MAX_LEVEL, safeLevel));
  return Number(
    (
      EMBER_CHARCOAL_CONFIG.baseDurationPerCharcoalSec *
      (1 + clampedLevel * EMBER_CHARCOAL_CONFIG.durationBonusPerSkillLevel)
    ).toFixed(4),
  );
}

/**
 * Returns independent bonus Ember Charcoal drop probability for the given `bottom_ember_prospecting` level:
 * Lv0 -> 0, +8% per level, Lv8 (max) -> 64%.
 */
export function getEmberCharcoalDropBonusChance(skillLevel: number): number {
  const safeLevel = Number.isFinite(skillLevel) ? Math.floor(skillLevel) : 0;
  const clampedLevel = Math.max(0, Math.min(CHARCOAL_PROSPECTING_MAX_LEVEL, safeLevel));
  return Number((clampedLevel * EMBER_CHARCOAL_CONFIG.dropBonusChancePerSkillLevel).toFixed(4));
}

/**
 * Returns Goblin Waiter movement & serving speed multiplier for the given `bottom_swift_serving` level:
 * Lv0 -> 1.0, +10% per level, Lv8 (max) -> 1.8.
 */
export function getGoblinWaiterSpeedMult(skillLevel: number): number {
  const safeLevel = Number.isFinite(skillLevel) ? Math.floor(skillLevel) : 0;
  const clampedLevel = Math.max(0, Math.min(SWIFT_SERVING_MAX_LEVEL, safeLevel));
  return Number(
    (1 + clampedLevel * GOBLIN_WAITER_CONFIG.swiftServingSpeedBonusPerLevel).toFixed(4),
  );
}
