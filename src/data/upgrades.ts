import type {
  AchievementId,
  CurrencyCost,
  SignatureSkillId,
  SkillBranch,
} from './types';

export type UpgradeEffectStat =
  // Top branch: Combat & Signature Skills
  | 'attack_damage'
  | 'attack_speed'
  | 'attack_arc_deg'
  | 'attack_range'
  | 'max_hp'
  | 'move_speed'
  | 'unlock_signature_skill'
  | 'signature_skill_power'
  // Right branch: Dungeon timer & mob density
  | 'run_duration_sec'
  | 'spawn_density_mult'
  | 'chest_spawn_bonus'
  // Left branch: Economy & gem drops
  | 'dish_price_mult'
  | 'ingredient_drop_bonus'
  | 'green_gem_mult'
  | 'pickup_radius'
  // Bottom branch: Cooking speed & Goblin Assistants
  | 'cook_speed_mult'
  | 'cauldron_batch_size'
  | 'goblin_assistant_cook'
  | 'goblin_assistant_serve';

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
  /** Exponential per-level cost growth multiplier. */
  readonly costGrowth: number;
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
    descriptionZh: '挥砍命中时有概率在附近怪群间弹射连锁电击，大幅提升清群效率。',
    trigger: 'on_attack_proc',
    procChance: 0.35,
    damageMultiplier: 0.85,
    params: { chainCount: 4, chainRange: 170 },
    achievementId: 'bolt_of_lightning',
  },
  {
    id: 'rolling_pin',
    name: 'Rolling Pin',
    nameZh: '擀面杖滚压',
    descriptionZh: '定期向瞄准方向滚出巨型擀面杖，沿直线碾压成排怪物。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 5.0,
    damageMultiplier: 1.5,
    params: { width: 88, speed: 340, travelDistance: 420 },
    achievementId: 'they_see_me_rollin',
  },
  {
    id: 'schnitzel_hammer',
    name: 'Schnitzel Hammer',
    nameZh: '炸肉排重锤',
    descriptionZh: '周期性重砸前方地面，造成高额范围伤害与击退震屏效果。',
    trigger: 'cooldown_auto',
    baseCooldownSec: 6.5,
    damageMultiplier: 2.4,
    params: { radius: 130, knockbackForce: 260 },
    achievementId: 'hammer_down',
  },
  {
    id: 'spinning_spatulas',
    name: 'Spinning Spatulas',
    nameZh: '旋转锅铲',
    descriptionZh: '召唤环绕大厨持续旋转的锅铲护体，自动切割贴脸靠近的怪群。',
    trigger: 'orbit_passive',
    damageMultiplier: 0.65,
    params: { spatulaCount: 2, orbitRadius: 72, angularSpeedRad: 3.6 },
    achievementId: 'horizontally_spinning_chef',
  },
];

/**
 * Phase 1 seed nodes for the four-way Stove Burner Skill Tree.
 * Covers all 4 directions + 3 currencies (Gold / Green Gems / Red Gems) + 4 signature skills.
 * Phase 3 expands each branch with deeper multi-tier nodes.
 */
export const SKILL_TREE_NODES: readonly SkillNodeDef[] = [
  // === TOP: Combat & Signature Skills ===
  {
    id: 'top_sharp_spatula',
    branch: 'top',
    name: 'Sharpened Spatula',
    nameZh: '开刃锅铲',
    descriptionZh: '每级提升基础挥砍伤害 +3。',
    maxLevel: 5,
    prerequisites: [],
    stovePos: { x: 0, y: -1 },
    baseCost: { gold: 15 },
    costGrowth: 1.55,
    effect: { stat: 'attack_damage', valuePerLevel: 3, mode: 'add' },
  },
  {
    id: 'top_wide_sweep',
    branch: 'top',
    name: 'Wide Sweep',
    nameZh: '广角挥砍',
    descriptionZh: '每级扩大扇形攻击角度 +25°（满级近乎全周覆盖）。',
    maxLevel: 5,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: -1, y: -2 },
    baseCost: { gold: 25, greenGems: 1 },
    costGrowth: 1.65,
    effect: { stat: 'attack_arc_deg', valuePerLevel: 25, mode: 'add' },
  },
  {
    id: 'top_quick_chop',
    branch: 'top',
    name: 'Quick Chop',
    nameZh: '疾风刀工',
    descriptionZh: '每级提升挥砍攻速 +12%。',
    maxLevel: 5,
    prerequisites: ['top_sharp_spatula'],
    stovePos: { x: 1, y: -2 },
    baseCost: { gold: 30, greenGems: 1 },
    costGrowth: 1.65,
    effect: { stat: 'attack_speed', valuePerLevel: 0.12, mode: 'multiply' },
  },
  {
    id: 'top_sig_chain_lightning',
    branch: 'top',
    name: 'Chain Lightning',
    nameZh: '招牌技：连锁闪电',
    descriptionZh: '解锁招牌技能「连锁闪电」。',
    maxLevel: 1,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -2, y: -3 },
    baseCost: { gold: 80, redGems: 2 },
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
    descriptionZh: '解锁招牌技能「擀面杖滚压」。',
    maxLevel: 1,
    prerequisites: ['top_wide_sweep'],
    stovePos: { x: -1, y: -3 },
    baseCost: { gold: 90, redGems: 2 },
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
    baseCost: { gold: 100, redGems: 3 },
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
    baseCost: { gold: 110, redGems: 3 },
    costGrowth: 1,
    effect: {
      stat: 'unlock_signature_skill',
      valuePerLevel: 1,
      mode: 'unlock',
      signatureSkillId: 'spinning_spatulas',
    },
  },

  // === RIGHT: Dungeon Timer & Mob Density ===
  {
    id: 'right_extra_time',
    branch: 'right',
    name: 'Kitchen Timer+',
    nameZh: '探险加时',
    descriptionZh: '每级延长单局地牢探险时间 +10 秒。',
    maxLevel: 6,
    prerequisites: [],
    stovePos: { x: 1, y: 0 },
    baseCost: { gold: 20 },
    costGrowth: 1.6,
    effect: { stat: 'run_duration_sec', valuePerLevel: 10, mode: 'add' },
  },
  {
    id: 'right_mob_density',
    branch: 'right',
    name: 'Dinner Rush',
    nameZh: '怪潮密度提升',
    descriptionZh: '每级提升刷怪速率与同屏怪群上限 +20%。',
    maxLevel: 5,
    prerequisites: ['right_extra_time'],
    stovePos: { x: 2, y: 0 },
    baseCost: { gold: 35, greenGems: 2 },
    costGrowth: 1.7,
    effect: { stat: 'spawn_density_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },

  // === LEFT: Dish Price & Gem Drops ===
  {
    id: 'left_gourmet_pricing',
    branch: 'left',
    name: 'Gourmet Pricing',
    nameZh: '招牌溢价',
    descriptionZh: '每级提升所有料理售卖金币 +20%。',
    maxLevel: 5,
    prerequisites: [],
    stovePos: { x: -1, y: 0 },
    baseCost: { gold: 20 },
    costGrowth: 1.6,
    effect: { stat: 'dish_price_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },
  {
    id: 'left_gem_hunter',
    branch: 'left',
    name: 'Treasure Nose',
    nameZh: '宝箱寻宝术',
    descriptionZh: '每级提升地牢宝箱绿宝石产出 +25%。',
    maxLevel: 4,
    prerequisites: ['left_gourmet_pricing'],
    stovePos: { x: -2, y: 0 },
    baseCost: { gold: 40, greenGems: 2 },
    costGrowth: 1.75,
    effect: { stat: 'green_gem_mult', valuePerLevel: 0.25, mode: 'multiply' },
  },

  // === BOTTOM: Cooking Efficiency & Goblin Assistants ===
  {
    id: 'bottom_high_heat',
    branch: 'bottom',
    name: 'High Flame Burner',
    nameZh: '猛火炉灶',
    descriptionZh: '每级提升大锅烹煮速度 +20%。',
    maxLevel: 5,
    prerequisites: [],
    stovePos: { x: 0, y: 1 },
    baseCost: { gold: 18 },
    costGrowth: 1.55,
    effect: { stat: 'cook_speed_mult', valuePerLevel: 0.2, mode: 'multiply' },
  },
  {
    id: 'bottom_goblin_cook',
    branch: 'bottom',
    name: 'Goblin Sous-Chef',
    nameZh: '哥布林帮厨',
    descriptionZh: '雇佣哥布林帮手在厨房自动投料烹煮。',
    maxLevel: 2,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: -1, y: 2 },
    baseCost: { gold: 60, redGems: 1 },
    costGrowth: 2.0,
    effect: { stat: 'goblin_assistant_cook', valuePerLevel: 1, mode: 'add' },
  },
  {
    id: 'bottom_goblin_server',
    branch: 'bottom',
    name: 'Goblin Waiter',
    nameZh: '哥布林端菜员',
    descriptionZh: '雇佣哥布林帮手将出锅料理自动端上柜台售卖。',
    maxLevel: 2,
    prerequisites: ['bottom_high_heat'],
    stovePos: { x: 1, y: 2 },
    baseCost: { gold: 60, redGems: 1 },
    costGrowth: 2.0,
    effect: { stat: 'goblin_assistant_serve', valuePerLevel: 1, mode: 'add' },
  },
];
