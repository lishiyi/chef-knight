import type { AchievementId, CurrencyCost, SignatureSkillId, SkillBranch } from './types';

export type UpgradeEffectStat =
  // Top branch: Combat & Signature Skills
  | 'attack_damage'
  | 'attack_damage_mult'
  | 'basic_attack_damage_mult'
  | 'attack_speed'
  | 'attack_arc_deg'
  | 'attack_range'
  | 'max_hp'
  | 'move_speed'
  | 'unlock_signature_skill'
  | 'signature_skill_power'
  | 'sig_lightning_arcs'
  | 'sig_rolling_turbo'
  | 'sig_hammer_quake'
  | 'sig_spatula_storm'
  // Right branch: Dungeon timer, mob density & portal quota
  | 'run_duration_sec'
  | 'spawn_density_mult'
  | 'chest_spawn_bonus'
  | 'portal_quota_reduction'
  | 'golden_hour_bonus'
  // Left branch: Economy, seasoning station & gem drops
  | 'dish_price_mult'
  | 'dish_price_exponential'
  | 'unlock_seasoning_station'
  | 'ingredient_drop_bonus'
  | 'green_gem_mult'
  | 'pickup_radius'
  // Bottom branch: Cooking speed, batch pot, express serve & Goblin Assistants
  | 'cook_speed_mult'
  | 'serve_speed_mult'
  | 'cauldron_batch_size'
  | 'cauldron_bonus_dish_chance'
  | 'goblin_assistant_cook'
  | 'goblin_assistant_serve'
  | 'master_spice_craft'
  | 'astral_wok_mastery'
  | 'pressure_lid_cook'
  | 'auto_bellows_mastery';

/**
 * Optional late-game refinement / inner-ring pricing curve unlocked after clearing Biome 4
 * (unlocking Biome 5 Sizzling Volcano), or Chapter 3 endgame curve unlocked after clearing Biome 6
 * (unlocking Biome 7 Amber Honey Cellar).
 * - For expanded original nodes: `fromLevel` equals the previous chapter's maxLevel.
 * - For chapter-only new nodes: `fromLevel` is 0 (hidden until chapter unlocks), with optional
 *   one-time `unlockGems` on Lv1 to give late-biome chests a rewarding gem sink.
 */
export interface SkillLateTierConfig {
  readonly fromLevel: number;
  readonly baseGold: number;
  readonly growth: number;
  /** Biome clear gate that unlocks this refinement tier. */
  readonly unlockAfterBiomeId?: import('./types').BiomeId;
  readonly unlockGems?: {
    readonly greenGems?: number;
    readonly redGems?: number;
  };
}

export interface SkillNodeDef {
  readonly id: string;
  readonly branch: SkillBranch;
  readonly name: string;
  readonly nameZh: string;
  readonly descriptionZh: string;
  readonly maxLevel: number;
  readonly prerequisites: readonly string[];
  /** Relative grid offset from central stove burner (0, 0) for radial UI layout. */
  readonly stovePos: { readonly x: number; readonly y: number };
  readonly baseCost: CurrencyCost;
  /** Exponential per-level cost growth multiplier (Gold uses full curve; Gems scale gently). */
  readonly costGrowth: number;
  readonly lateTier?: SkillLateTierConfig;
  readonly endgameTier?: SkillLateTierConfig;
  readonly effect: {
    readonly stat: UpgradeEffectStat;
    readonly valuePerLevel: number;
    readonly mode: 'add' | 'multiply' | 'unlock';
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

/** Four locked signature unlockable skills from Phase 0 specification. */
export const SIGNATURE_SKILLS: readonly SignatureSkillDef[] = [
  {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    nameZh: '连锁闪电',
    descriptionZh: '被动周期性自动向周围怪群释放连锁电击，在密集敌人间连续弹射清群。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 2.2,
    damageMultiplier: 0.46,
    params: { chainCount: 5, chainRange: 210, triggerRange: 240 },
    achievementId: 'bolt_of_lightning',
  },
  {
    id: 'rolling_pin',
    name: 'Rolling Pin',
    nameZh: '擀面杖滚压',
    descriptionZh: '定期向瞄准方向滚出巨型擀面杖，沿途碾压并撞墙反弹横扫怪群。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 4.5,
    damageMultiplier: 0.72,
    params: { width: 88, speed: 360, travelDistance: 760 },
    achievementId: 'they_see_me_rollin',
  },
  {
    id: 'schnitzel_hammer',
    name: 'Schnitzel Hammer',
    nameZh: '炸肉排重锤',
    descriptionZh: '周期性向随机附近目标抛射旋转飞锤，落地造成高额范围伤害与击退震屏效果。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 5.5,
    damageMultiplier: 0.88,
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
 * Full 42-node Four-Way Stove Burner Skill Tree:
 * - 34 original base nodes (maxing all 34 to base caps unlocks `Master Chef`)
 * - Chapter 2 Fire & Ice expansions & inner-ring nodes (maxing all 38 unlocks `Grand Gastronomist`)
 * - Chapter 3 Celestial Finale nodes & tiers (maxing all 42 unlocks `Celestial Culinary God`).
 */
export const SKILL_TREE_NODES: readonly SkillNodeDef[] = [
  // === TOP: Combat, Reach, Additive Damage %, 4 Signature Skills & Mastery ===
  {
    id: 'top_sharp_spatula',
    branch: 'top',
    name: 'Sharpened Spatula',
    nameZh: '开刃锅铲',
    descriptionZh: '每级提升基础伤害 +4（同步强化普攻挥砍与招牌技基伤）。',
    maxLevel: 28,
    prerequisites: [],
    stovePos: { x: 0, y: -1 },
    baseCost: { gold: 15 },
    costGrowth: 2.22,
    lateTier: { fromLevel: 7, baseGold: 160_000, growth: 1.32 },
    endgameTier: { fromLevel: 18, baseGold: 7_500_000, growth: 1.32 },
    effect: { stat: 'attack_damage', valuePerLevel: 4, mode: 'add' },
  },
  {
    id: 'top_obsidian_cleaver',
    branch: 'top',
    name: 'Obsidian Cleaver',
    nameZh: '黑曜石锻刃',
    descriptionZh: '【仅对普攻生效】每级提升普攻挥砍伤害 +15%，稳步淬炼近战锋芒！',
    maxLevel: 24,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: -1, y: -1 },
    baseCost: { gold: 300_000 },
    costGrowth: 1.32,
    lateTier: {
      fromLevel: 0,
      baseGold: 300_000,
      growth: 1.32,
      unlockGems: { greenGems: 14, redGems: 2 },
    },
    endgameTier: { fromLevel: 14, baseGold: 9_500_000, growth: 1.32 },
    effect: { stat: 'basic_attack_damage_mult', valuePerLevel: 0.15, mode: 'add' },
  },
  {
    id: 'top_wide_sweep',
    branch: 'top',
    name: 'Wide Sweep',
    nameZh: '广角挥砍',
    descriptionZh:
      '每级扩大攻击范围角度 +20°（穿串长签转化为加宽穿刺廊道；火山铸铁炒锅转化为全周震波伤害加成）。',
    maxLevel: 10,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: -1, y: -2 },
    baseCost: { gold: 95, greenGems: 2 },
    costGrowth: 2.35,
    lateTier: { fromLevel: 7, baseGold: 260_000, growth: 1.45 },
    effect: { stat: 'attack_arc_deg', valuePerLevel: 20, mode: 'add' },
  },
  {
    id: 'top_quick_chop',
    branch: 'top',
    name: 'Quick Chop',
    nameZh: '疾风刀工',
    descriptionZh: '每级提升挥砍攻速 +13%，加快连斩节奏。',
    maxLevel: 8,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: 1, y: -2 },
    baseCost: { gold: 115, greenGems: 2 },
    costGrowth: 2.65,
    lateTier: { fromLevel: 6, baseGold: 320_000, growth: 1.48 },
    effect: { stat: 'attack_speed', valuePerLevel: 0.13, mode: 'multiply' },
  },
  {
    id: 'top_hearty_apron',
    branch: 'top',
    name: 'Hearty Apron',
    nameZh: '铁板围裙',
    descriptionZh: '每级提升最大生命值 +25，并提升移动速度 +6%。',
    maxLevel: 4,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: 0, y: -2 },
    baseCost: { gold: 40 },
    costGrowth: 3.1,
    effect: { stat: 'max_hp', valuePerLevel: 25, mode: 'add' },
  },
  {
    id: 'top_cleaver_reach',
    branch: 'top',
    name: 'Long Cleaver Reach',
    nameZh: '加长斩骨刀',
    descriptionZh: '每级延长挥砍有效射程 +7px，扩大清群范围。',
    maxLevel: 5,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -2, y: -2 },
    baseCost: { gold: 1700, greenGems: 4 },
    costGrowth: 2.55,
    effect: { stat: 'attack_range', valuePerLevel: 7, mode: 'add' },
  },
  {
    id: 'top_chef_fury',
    branch: 'top',
    name: 'Master Chef Fury',
    nameZh: '厨神爆发',
    descriptionZh: '每级提升全伤害 +15%（普攻与招牌技同步受益），稳步击溃深层强敌！',
    maxLevel: 22,
    prerequisites: ['top_quick_chop'],
    stovePos: { x: 2, y: -2 },
    baseCost: { gold: 8500, greenGems: 6, redGems: 1 },
    costGrowth: 1.88,
    lateTier: { fromLevel: 8, baseGold: 340_000, growth: 1.34 },
    endgameTier: { fromLevel: 15, baseGold: 9_000_000, growth: 1.32 },
    effect: { stat: 'attack_damage_mult', valuePerLevel: 0.15, mode: 'add' },
  },
  {
    id: 'top_signature_mastery',
    branch: 'top',
    name: 'Signature Mastery',
    nameZh: '招牌技精通',
    descriptionZh:
      '每级提升 4 大招牌技伤害 +10%、减冷却 -10%（上限 -55%），前 4 级进化形态（闪电增跳、旋铲增至 4 把、擀面杖加宽、3 级起双抛重锤）。',
    maxLevel: 8,
    prerequisites: ['top_hearty_apron'],
    stovePos: { x: 0, y: -3 },
    baseCost: { gold: 7800, greenGems: 6, redGems: 1 },
    costGrowth: 2.25,
    lateTier: { fromLevel: 5, baseGold: 480_000, growth: 1.45 },
    effect: { stat: 'signature_skill_power', valuePerLevel: 0.1, mode: 'multiply' },
  },
  {
    id: 'top_starlight_cleaver',
    branch: 'top',
    name: 'Starlight Imperial Cleaver',
    nameZh: '星辉御厨圣刀',
    descriptionZh: '【仅对普攻生效】终章神兵精炼！每级提升普攻挥砍伤害 +15%，斩破酒窖与星殿强敌！',
    maxLevel: 15,
    prerequisites: ['top_signature_mastery'],
    stovePos: { x: 0, y: -4 },
    baseCost: { gold: 8_500_000 },
    costGrowth: 1.3,
    endgameTier: {
      fromLevel: 0,
      baseGold: 8_500_000,
      growth: 1.3,
      unlockAfterBiomeId: 'frostbite_freezer',
      unlockGems: { greenGems: 20, redGems: 3 },
    },
    effect: { stat: 'basic_attack_damage_mult', valuePerLevel: 0.15, mode: 'add' },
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
    baseCost: { gold: 480, redGems: 3 },
    costGrowth: 1,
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
      '解锁招牌技能「擀面杖滚压」：滚出巨型擀面杖撞墙反弹，并触发 3 秒「肾上腺素加速」（移速 +25%、攻速 +15%）！',
    maxLevel: 1,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -1, y: -3 },
    baseCost: { gold: 1100, redGems: 3 },
    costGrowth: 1,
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
    baseCost: { gold: 2800, redGems: 4 },
    costGrowth: 1,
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
    baseCost: { gold: 6200, redGems: 4 },
    costGrowth: 1,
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
    baseCost: { gold: 8500, greenGems: 6 },
    costGrowth: 2.35,
    effect: { stat: 'sig_lightning_arcs', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_rolling_turbo',
    branch: 'top',
    name: 'Turbo Dough Roller',
    nameZh: '涡轮巨型擀面杖',
    descriptionZh: '每级扩大擀面杖宽度 +22%、缩短冷却 -12%，并延长肾上腺素加速 +0.8 秒！',
    maxLevel: 4,
    prerequisites: ['top_sig_rolling_pin'],
    stovePos: { x: -1, y: -4 },
    baseCost: { gold: 11_000, greenGems: 6 },
    costGrowth: 2.35,
    effect: { stat: 'sig_rolling_turbo', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_hammer_quake',
    branch: 'top',
    name: 'Tenderizer Quake',
    nameZh: '震地肉排重锤',
    descriptionZh: '每级扩大重锤震波半径 +14%、伤害 +8%，3 级起必定双锤齐落！',
    maxLevel: 4,
    prerequisites: ['top_sig_schnitzel_hammer'],
    stovePos: { x: 1, y: -4 },
    baseCost: { gold: 14_500, greenGems: 7 },
    costGrowth: 2.4,
    effect: { stat: 'sig_hammer_quake', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'top_sig_spatula_storm',
    branch: 'top',
    name: 'Whirlwind Spatulas',
    nameZh: '旋风锅铲阵',
    descriptionZh: '每级额外召唤 +1 把环绕锅铲（可与精通叠加至 6 把！）并提升转速 +20%。',
    maxLevel: 4,
    prerequisites: ['top_sig_spinning_spatulas'],
    stovePos: { x: 2, y: -4 },
    baseCost: { gold: 18_500, greenGems: 7 },
    costGrowth: 2.4,
    effect: { stat: 'sig_spatula_storm', valuePerLevel: 1, mode: 'add' },
  },

  // === RIGHT: Dungeon Timer, Mob Density, Swift Portal & Chests ===
  {
    id: 'right_extra_time',
    branch: 'right',
    name: 'Kitchen Timer+',
    nameZh: '探险加时',
    descriptionZh: '每级延长单次出征总时长 +6 秒。',
    maxLevel: 9,
    prerequisites: [],
    stovePos: { x: 1, y: 0 },
    baseCost: { gold: 25 },
    costGrowth: 2.35,
    effect: { stat: 'run_duration_sec', valuePerLevel: 6, mode: 'add' },
  },
  {
    id: 'right_portal_surge',
    branch: 'right',
    name: 'Volcanic Hourglass',
    nameZh: '秘境加时沙漏',
    descriptionZh: '每级额外延长单次出征总时长 +3 秒，从容深入探索！',
    maxLevel: 5,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 1, y: -1 },
    baseCost: { gold: 480_000 },
    costGrowth: 1.44,
    lateTier: {
      fromLevel: 0,
      baseGold: 480_000,
      growth: 1.44,
      unlockGems: { greenGems: 14, redGems: 2 },
    },
    effect: { stat: 'run_duration_sec', valuePerLevel: 3, mode: 'add' },
  },
  {
    id: 'right_mob_density',
    branch: 'right',
    name: 'Dinner Rush',
    nameZh: '怪潮密度提升',
    descriptionZh: '每级提升刷怪速率与同屏怪群上限 +16%。',
    maxLevel: 10,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: -1 },
    baseCost: { gold: 180, greenGems: 3 },
    costGrowth: 2.55,
    lateTier: { fromLevel: 5, baseGold: 290_000, growth: 1.44 },
    endgameTier: { fromLevel: 8, baseGold: 9_500_000, growth: 1.46 },
    effect: { stat: 'spawn_density_mult', valuePerLevel: 0.16, mode: 'multiply' },
  },
  {
    id: 'right_fast_portal',
    branch: 'right',
    name: 'Swift Quota',
    nameZh: '疾速开门',
    descriptionZh: '每级减少开启下一层传送门与第 4 层头领战所需击杀配额 -4%。',
    maxLevel: 5,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: 0 },
    baseCost: { gold: 2400, greenGems: 5 },
    costGrowth: 2.55,
    effect: { stat: 'portal_quota_reduction', valuePerLevel: 0.04, mode: 'add' },
  },
  {
    id: 'right_extra_chests',
    branch: 'right',
    name: 'Hidden Alcoves',
    nameZh: '隐秘藏宝箱',
    descriptionZh: '每级使每层额外多刷出 +1 个绿宝石宝箱（同时产出香料袋）。',
    maxLevel: 2,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: 1 },
    baseCost: { gold: 380, greenGems: 3, redGems: 2 },
    costGrowth: 3.9,
    effect: { stat: 'chest_spawn_bonus', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'right_endless_hourglass',
    branch: 'right',
    name: 'Eternal Starlight Watch',
    nameZh: '永恒星辰怀表',
    descriptionZh: '终章时计珍宝！每级额外延长单次出征总时长 +3 秒（满级最高 129 秒）！',
    maxLevel: 5,
    prerequisites: ['right_extra_chests'],
    stovePos: { x: 3, y: 1 },
    baseCost: { gold: 11_000_000 },
    costGrowth: 1.46,
    endgameTier: {
      fromLevel: 0,
      baseGold: 11_000_000,
      growth: 1.46,
      unlockAfterBiomeId: 'frostbite_freezer',
      unlockGems: { greenGems: 18, redGems: 2 },
    },
    effect: { stat: 'run_duration_sec', valuePerLevel: 3, mode: 'add' },
  },
  {
    id: 'right_golden_hour',
    branch: 'right',
    name: 'Golden Rush Hour',
    nameZh: '黄金冲层加时',
    descriptionZh: '每级额外增加出征总时长 +5 秒，且每次过层后额外叠加 +5% 士气伤害！',
    maxLevel: 3,
    prerequisites: ['right_fast_portal'],
    stovePos: { x: 3, y: 0 },
    baseCost: { gold: 20_000, greenGems: 8 },
    costGrowth: 2.35,
    effect: { stat: 'golden_hour_bonus', valuePerLevel: 1, mode: 'add' },
  },

  // === LEFT: Dish Price (Additive Pool), Seasoning Station (2x), Harvest & Gem Drops ===
  {
    id: 'left_gourmet_pricing',
    branch: 'left',
    name: 'Gourmet Pricing',
    nameZh: '招牌溢价',
    descriptionZh: '每级提升所有料理售卖金币 +15%。',
    maxLevel: 21,
    prerequisites: [],
    stovePos: { x: -1, y: 0 },
    baseCost: { gold: 25 },
    costGrowth: 2.25,
    lateTier: { fromLevel: 7, baseGold: 280_000, growth: 1.38 },
    endgameTier: { fromLevel: 14, baseGold: 8_200_000, growth: 1.38 },
    effect: { stat: 'dish_price_mult', valuePerLevel: 0.15, mode: 'add' },
  },
  {
    id: 'left_royal_tip_jar',
    branch: 'left',
    name: 'Royal Harvest Jar',
    nameZh: '豪客丰收罐',
    descriptionZh: '每级提升普通怪物食材掉落概率 +3%，稳步收获更多稀有食材！',
    maxLevel: 8,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -1, y: 1 },
    baseCost: { gold: 380_000 },
    costGrowth: 1.44,
    lateTier: {
      fromLevel: 0,
      baseGold: 380_000,
      growth: 1.44,
      unlockGems: { greenGems: 14, redGems: 2 },
    },
    effect: { stat: 'ingredient_drop_bonus', valuePerLevel: 0.03, mode: 'add' },
  },
  {
    id: 'left_gem_hunter',
    branch: 'left',
    name: 'Treasure Nose',
    nameZh: '宝箱寻宝术',
    descriptionZh: '每级提升地牢宝箱绿宝石产出 +10%。',
    maxLevel: 6,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: -1 },
    baseCost: { gold: 220, greenGems: 3 },
    costGrowth: 3.0,
    lateTier: { fromLevel: 4, baseGold: 340_000, growth: 1.62 },
    effect: { stat: 'green_gem_mult', valuePerLevel: 0.1, mode: 'multiply' },
  },
  {
    id: 'left_seasoning_station',
    branch: 'left',
    name: 'Seasoning Station',
    nameZh: '秘制调味台',
    descriptionZh:
      '解锁厨房「秘制调味台」：消耗地牢收集的香料袋为成品撒料，使该碗料理售价直接 ×2！',
    maxLevel: 1,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: 0 },
    baseCost: { gold: 170, redGems: 2 },
    costGrowth: 1,
    effect: { stat: 'unlock_seasoning_station', valuePerLevel: 1, mode: 'unlock' },
  },
  {
    id: 'left_bountiful_harvest',
    branch: 'left',
    name: 'Bountiful Harvest',
    nameZh: '丰收解剖术',
    descriptionZh: '每级提升普通怪物食材掉落概率 +3%，更稳定地收割稀有食材！',
    maxLevel: 8,
    prerequisites: ['left_seasoning_station'],
    stovePos: { x: -3, y: 0 },
    baseCost: { gold: 7200, greenGems: 6 },
    costGrowth: 2.35,
    lateTier: { fromLevel: 5, baseGold: 420_000, growth: 1.46 },
    effect: { stat: 'ingredient_drop_bonus', valuePerLevel: 0.03, mode: 'add' },
  },
  {
    id: 'left_royal_banquet_seal',
    branch: 'left',
    name: 'Imperial Banquet Seal',
    nameZh: '御膳金印',
    descriptionZh: '终章王室御用徽印！每级提升所有料理售价 +20%，尽享御膳红利！',
    maxLevel: 12,
    prerequisites: ['left_bountiful_harvest'],
    stovePos: { x: -3, y: -1 },
    baseCost: { gold: 9_500_000 },
    costGrowth: 1.36,
    endgameTier: {
      fromLevel: 0,
      baseGold: 9_500_000,
      growth: 1.36,
      unlockAfterBiomeId: 'frostbite_freezer',
      unlockGems: { greenGems: 20, redGems: 3 },
    },
    effect: { stat: 'dish_price_exponential', valuePerLevel: 0.2, mode: 'add' },
  },
  {
    id: 'left_magnet_apron',
    branch: 'left',
    name: 'Magnet Pocket',
    nameZh: '磁力围裙袋',
    descriptionZh: '每级扩大食材吸附拾取半径 +18px。',
    maxLevel: 4,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: 1 },
    baseCost: { gold: 140, greenGems: 2 },
    costGrowth: 2.55,
    effect: { stat: 'pickup_radius', valuePerLevel: 18, mode: 'add' },
  },
  {
    id: 'left_gourmet_multiplier',
    branch: 'left',
    name: 'Culinary Prestige',
    nameZh: '米其林星级',
    descriptionZh: '每级提升所有料理售价 +15%，稳步迈向顶级美食收益！',
    maxLevel: 14,
    prerequisites: ['left_magnet_apron'],
    stovePos: { x: -2, y: 2 },
    baseCost: { gold: 4000, greenGems: 6, redGems: 1 },
    costGrowth: 1.95,
    lateTier: { fromLevel: 8, baseGold: 420_000, growth: 1.4 },
    effect: { stat: 'dish_price_exponential', valuePerLevel: 0.15, mode: 'add' },
  },
  {
    id: 'left_culinary_empire',
    branch: 'left',
    name: 'Dungeon Food Empire',
    nameZh: '地牢美食帝国',
    descriptionZh: '每级提升所有料理售价 +20%，铸就美食帝国！',
    maxLevel: 22,
    prerequisites: ['left_gourmet_multiplier'],
    stovePos: { x: -3, y: 1 },
    baseCost: { gold: 22_000, greenGems: 8 },
    costGrowth: 1.88,
    lateTier: { fromLevel: 8, baseGold: 520_000, growth: 1.4 },
    endgameTier: { fromLevel: 15, baseGold: 11_000_000, growth: 1.38 },
    effect: { stat: 'dish_price_exponential', valuePerLevel: 0.2, mode: 'add' },
  },

  // === BOTTOM: Cooking Efficiency, Express Counter, Turbo Pot & Goblin Assistants ===
  {
    id: 'bottom_high_heat',
    branch: 'bottom',
    name: 'High Flame Burner',
    nameZh: '猛火炉灶',
    descriptionZh: '每级提升大锅烹煮速度 +15%。',
    maxLevel: 18,
    prerequisites: [],
    stovePos: { x: 0, y: 1 },
    baseCost: { gold: 20 },
    costGrowth: 2.15,
    lateTier: { fromLevel: 8, baseGold: 190_000, growth: 1.38 },
    effect: { stat: 'cook_speed_mult', valuePerLevel: 0.15, mode: 'multiply' },
  },
  {
    id: 'bottom_master_flame',
    branch: 'bottom',
    name: 'Twin Frost-Fire Pot',
    nameZh: '冰火双炉',
    descriptionZh: '每级使烹煮出锅时有 +10% 概率额外多出 1 碗成品，并加速烹煮 +10%！',
    maxLevel: 4,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 1, y: 1 },
    baseCost: { gold: 760_000 },
    costGrowth: 1.46,
    lateTier: {
      fromLevel: 0,
      baseGold: 760_000,
      growth: 1.46,
      unlockGems: { greenGems: 16, redGems: 3 },
    },
    effect: { stat: 'cauldron_bonus_dish_chance', valuePerLevel: 0.1, mode: 'add' },
  },
  {
    id: 'bottom_goblin_cook',
    branch: 'bottom',
    name: 'Goblin Sous-Chef',
    nameZh: '哥布林帮厨',
    descriptionZh: '雇佣哥布林厨师帮手在大锅旁自动持续投料烹煮，并加速烹煮 +25%/级。',
    maxLevel: 2,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: -1, y: 2 },
    baseCost: { gold: 280, redGems: 2 },
    costGrowth: 3.8,
    effect: { stat: 'goblin_assistant_cook', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_swift_boots',
    branch: 'bottom',
    name: 'Kitchen Dash Boots',
    nameZh: '大厨疾行靴',
    descriptionZh: '每级提升主角在厨房与地牢中的基础移速 +8%。',
    maxLevel: 4,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 0, y: 2 },
    baseCost: { gold: 150, greenGems: 2 },
    costGrowth: 2.55,
    effect: { stat: 'move_speed', valuePerLevel: 0.08, mode: 'multiply' },
  },
  {
    id: 'bottom_goblin_server',
    branch: 'bottom',
    name: 'Goblin Waiter',
    nameZh: '哥布林端菜员',
    descriptionZh:
      '每级雇佣 1 名哥布林端菜员（最多 3 名），自动撒料并将出锅料理逐盘端上餐车递给顾客。',
    maxLevel: 3,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 1, y: 2 },
    baseCost: { gold: 280, redGems: 2 },
    costGrowth: 3.8,
    effect: { stat: 'goblin_assistant_serve', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_batch_cauldron',
    branch: 'bottom',
    name: 'Turbo Heat Pot',
    nameZh: '聚热快煮锅',
    descriptionZh: '升级聚热大锅内胆，每级提升大锅烹煮速度 +20%，高速消化库存食材！',
    maxLevel: 3,
    prerequisites: ['bottom_goblin_server'],
    stovePos: { x: 2, y: 2 },
    baseCost: { gold: 16_000, greenGems: 7, redGems: 1 },
    costGrowth: 2.35,
    effect: { stat: 'cook_speed_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },
  {
    id: 'bottom_express_counter',
    branch: 'bottom',
    name: 'Express Food Cart',
    nameZh: '极速出餐餐车',
    descriptionZh:
      '每级提升餐车上菜速度 +25% 并扩大哥布林排队长队容量 +1（上限 10），轻松消化高峰订单潮！',
    maxLevel: 8,
    prerequisites: ['bottom_swift_boots'],
    stovePos: { x: 0, y: 3 },
    baseCost: { gold: 5600, greenGems: 6 },
    costGrowth: 2.25,
    lateTier: { fromLevel: 5, baseGold: 580_000, growth: 1.46 },
    effect: { stat: 'serve_speed_mult', valuePerLevel: 0.25, mode: 'multiply' },
  },
  {
    id: 'bottom_astral_wok',
    branch: 'bottom',
    name: 'Astral Omni-Hearth',
    nameZh: '星火万象炉',
    descriptionZh: '终章星辉灶台！每级提升烹煮速度 +25%、上菜速度 +20%，出餐行云流水！',
    maxLevel: 6,
    prerequisites: ['bottom_express_counter'],
    stovePos: { x: 1, y: 3 },
    baseCost: { gold: 10_500_000 },
    costGrowth: 1.44,
    endgameTier: {
      fromLevel: 0,
      baseGold: 10_500_000,
      growth: 1.44,
      unlockAfterBiomeId: 'frostbite_freezer',
      unlockGems: { greenGems: 18, redGems: 3 },
    },
    effect: { stat: 'astral_wok_mastery', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_master_spice',
    branch: 'bottom',
    name: 'Master Spice Craft',
    nameZh: '大师秘料手艺',
    descriptionZh: '每级使调味料理售价额外提升 +25%。',
    maxLevel: 7,
    prerequisites: ['bottom_express_counter'],
    stovePos: { x: 0, y: 4 },
    baseCost: { gold: 22_000, greenGems: 8 },
    costGrowth: 2.05,
    lateTier: { fromLevel: 4, baseGold: 540_000, growth: 1.44 },
    effect: { stat: 'master_spice_craft', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_pressure_lid',
    branch: 'bottom',
    name: 'Pressure Steam Lid',
    nameZh: '高压焖煮盖',
    descriptionZh:
      '每级提升大锅烹煮速度 +20%；当背包可连续烹煮当前菜谱 ≥5 份时进入压力蓄热，额外加速 +15%/级！',
    maxLevel: 4,
    prerequisites: ['bottom_goblin_cook'],
    stovePos: { x: -1, y: 3 },
    baseCost: { gold: 340_000 },
    costGrowth: 1.48,
    lateTier: {
      fromLevel: 0,
      baseGold: 340_000,
      growth: 1.48,
      unlockGems: { greenGems: 14 },
    },
    effect: { stat: 'pressure_lid_cook', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_auto_bellows',
    branch: 'bottom',
    name: 'Twin Bellows Hearth',
    nameZh: '连环风箱灶',
    descriptionZh: '每级同步提升大锅烹煮速度 +20% 与餐车上菜速度 +15%，轻松消化大批量食材！',
    maxLevel: 4,
    prerequisites: ['bottom_batch_cauldron'],
    stovePos: { x: 2, y: 3 },
    baseCost: { gold: 800_000 },
    costGrowth: 1.5,
    lateTier: {
      fromLevel: 0,
      baseGold: 800_000,
      growth: 1.5,
      unlockGems: { greenGems: 16 },
    },
    effect: { stat: 'auto_bellows_mastery', valuePerLevel: 1, mode: 'add' },
  },
];
