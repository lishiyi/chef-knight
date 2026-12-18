/**
 * Shared domain primitives and canonical ID unions for Chef Knight data tables.
 * Strictly aligned with Phase 0 original gameplay specification.
 */

export type BiomeId =
  | 'fungal_foyer'
  | 'seafood_sewers'
  | 'juicy_jungle'
  | 'candy_caverns'
  | 'sizzling_volcano'
  | 'frostbite_freezer'
  | 'amber_honey_cellar'
  | 'starlight_royal_kitchen';

export type CurrencyType = 'gold' | 'greenGems' | 'redGems';

export type CurrencyCost = Readonly<Partial<Record<CurrencyType, number>>>;

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic';

/**
 * Four-way stove burner skill tree directions:
 * - top:    Combat & 4 signature skills
 * - right:  Dungeon timer & mob spawn density
 * - left:   Dish sell price & gem drops
 * - bottom: Cooking efficiency & Goblin Assistants
 */
export type SkillBranch = 'top' | 'right' | 'left' | 'bottom';

export type ControlMode = 'wasd_mouse' | 'mouse_only' | 'keyboard_only';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type SignatureSkillId =
  | 'chain_lightning'
  | 'rolling_pin'
  | 'schnitzel_hammer'
  | 'spinning_spatulas';

export type AchievementId =
  | 'fungal_foyer_clear'
  | 'seafood_sewers_clear'
  | 'juicy_jungle_clear'
  | 'candy_caverns_clear'
  | 'sizzling_volcano_clear'
  | 'frostbite_freezer_clear'
  | 'amber_honey_cellar_clear'
  | 'starlight_royal_kitchen_clear'
  | 'grand_reunion_feast'
  | 'master_chef'
  | 'grand_gastronomist'
  | 'celestial_culinary_god'
  | 'arsenal_master'
  | 'bolt_of_lightning'
  | 'they_see_me_rollin'
  | 'hammer_down'
  | 'horizontally_spinning_chef'
  | 'curio_grand_curator'
  | 'culinary_mastery_legend'
  | 'critic_legend'
  | 'weapon_mastery_legend'
  | 'weapon_refinement_first'
  | 'weapon_refinement_legend';

export interface AchievementDef {
  readonly id: AchievementId;
  readonly name: string;
  readonly nameZh: string;
  readonly condition: string;
  readonly conditionZh: string;
}

/** 8 biome clears + 1 8-biome Reunion Ending + 3 Stove Tree tiers + 1 Arsenal + 4 Signature Skills + 6 Milestone achievements (23 total). */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'fungal_foyer_clear',
    name: 'Fungal Foyer Clear',
    nameZh: '菌菇前厅通关',
    condition: 'Clear Layer 4 of Fungal Foyer and open the Big Chest.',
    conditionZh: '打通菌菇前厅第 4 层并开启大宝箱。',
  },
  {
    id: 'seafood_sewers_clear',
    name: 'Seafood Sewers Clear',
    nameZh: '海鲜下水道通关',
    condition: 'Clear Layer 4 of Seafood Sewers and open the Big Chest.',
    conditionZh: '打通海鲜下水道第 4 层并开启大宝箱。',
  },
  {
    id: 'juicy_jungle_clear',
    name: 'Juicy Jungle Clear',
    nameZh: '多汁丛林通关',
    condition: 'Clear Layer 4 of Juicy Jungle and open the Big Chest.',
    conditionZh: '打通多汁丛林第 4 层并开启大宝箱。',
  },
  {
    id: 'candy_caverns_clear',
    name: 'Candy Caverns Clear',
    nameZh: '糖果洞窟通关',
    condition: 'Clear Layer 4 of Candy Caverns and open the Big Chest.',
    conditionZh: '打通糖果洞窟第 4 层并开启大宝箱。',
  },
  {
    id: 'sizzling_volcano_clear',
    name: 'Sizzling Volcano Clear',
    nameZh: '炽焰铁板征服者',
    condition: 'Clear Layer 4 of Sizzling Volcano and shatter the Golden Big Chest.',
    conditionZh: '打通炽焰铁板熔炉第 4 层并击破黄金大宝箱。',
  },
  {
    id: 'frostbite_freezer_clear',
    name: 'Frostbite Freezer Clear',
    nameZh: '极地冰厨传奇',
    condition: 'Clear Layer 4 of Frostbite Freezer and shatter the Golden Big Chest.',
    conditionZh: '打通霜雪冰窖第 4 层并击破黄金大宝箱。',
  },
  {
    id: 'amber_honey_cellar_clear',
    name: 'Amber Honey Cellar Clear',
    nameZh: '琥珀酒窖征服者',
    condition: 'Clear Layer 4 of Amber Honey Cellar and shatter the Golden Big Chest.',
    conditionZh: '打通琥珀蜂巢酒窖第 4 层并击破黄金大宝箱。',
  },
  {
    id: 'starlight_royal_kitchen_clear',
    name: 'Starlight Royal Kitchen Clear',
    nameZh: '星辉御膳宗师',
    condition: 'Clear Layer 4 of Starlight Royal Kitchen and shatter the Golden Big Chest.',
    conditionZh: '打通星辉御膳殿第 4 层并击破黄金大宝箱。',
  },
  {
    id: 'grand_reunion_feast',
    name: 'Grand Reunion Feast',
    nameZh: '八境团圆盛宴',
    condition:
      'Clear all 8 biomes, gather every rare biome ingredient, and cook the Grand Reunion Feast to unlock the ending.',
    conditionZh: '通关全部 8 大生态区，集齐各区奇珍食材并在厨房烹制终极团圆宴，解锁团圆结局。',
  },
  {
    id: 'master_chef',
    name: 'Master Chef',
    nameZh: '地牢大厨大师',
    condition: 'Reach 100 total upgrade levels in the Stove Skill Tree.',
    conditionZh: '炉灶技能树累计升级达到 100 级。',
  },
  {
    id: 'grand_gastronomist',
    name: 'Grand Gastronomist',
    nameZh: '冰火食神',
    condition: 'Reach 200 total upgrade levels in the Stove Skill Tree.',
    conditionZh: '炉灶技能树累计升级达到 200 级。',
  },
  {
    id: 'celestial_culinary_god',
    name: 'Celestial Culinary God',
    nameZh: '传奇星辉食神',
    condition: 'Max out all 39 skills in the Stove Skill Tree.',
    conditionZh: '升级满炉灶技能树中的全部 39 项技能。',
  },
  {
    id: 'arsenal_master',
    name: 'Arsenal Master',
    nameZh: '全能兵器宗师',
    condition: "Unlock all 6 signature culinary weapons in the Chef's Arsenal.",
    conditionZh: '解锁大厨兵器架中的全部 6 把特色厨具武器。',
  },
  {
    id: 'bolt_of_lightning',
    name: 'Bolt of Lightning!',
    nameZh: '雷霆一击！',
    condition: 'Unlock and trigger Signature Skill: Chain Lightning.',
    conditionZh: '解锁并触发招牌技能：连锁闪电。',
  },
  {
    id: 'they_see_me_rollin',
    name: 'They see me rollin`',
    nameZh: '滚压全场',
    condition: 'Unlock and trigger Signature Skill: Rolling Pin.',
    conditionZh: '解锁并触发招牌技能：擀面杖滚压。',
  },
  {
    id: 'hammer_down',
    name: 'Hammer Down!',
    nameZh: '重锤落地！',
    condition: 'Unlock and trigger Signature Skill: Schnitzel Hammer.',
    conditionZh: '解锁并触发招牌技能：炸肉排重锤。',
  },
  {
    id: 'horizontally_spinning_chef',
    name: 'Horizontally Spinning Chef',
    nameZh: '水平旋转大厨',
    condition: 'Unlock and trigger Signature Skill: Spinning Spatulas.',
    conditionZh: '解锁并触发招牌技能：旋转锅铲。',
  },
  {
    id: 'curio_grand_curator',
    name: 'Grand Curio Curator',
    nameZh: '稀世奇珍收藏家',
    condition: 'Collect and display all 32 rare curios in the Trophy Cabinet.',
    conditionZh: '收集并陈列奇珍展示柜中的全部 32 件稀有奇珍。',
  },
  {
    id: 'culinary_mastery_legend',
    name: 'Culinary Mastery Legend',
    nameZh: '百味满星宗师',
    condition: 'Raise every recipe in the Cookbook to max mastery (3★).',
    conditionZh: '将食谱中全部料理的熟练度均提升至满星（3★）。',
  },
  {
    id: 'critic_legend',
    name: "Critic's Legend",
    nameZh: '食评家至臻星厨',
    condition: "Complete 20 of the Gourmet Critic's tasting orders.",
    conditionZh: '累计完成 20 次美食评论家的试菜任务。',
  },
  {
    id: 'weapon_mastery_legend',
    name: 'Weapon Mastery Legend',
    nameZh: '六兵满星宗师',
    condition: "Raise all 6 weapons in the Chef's Arsenal to max mastery (3★).",
    conditionZh: '将兵器架中全部 6 把厨具兵器的精通均提升至满星（3★）。',
  },
  {
    id: 'weapon_refinement_first',
    name: 'Master Forger',
    nameZh: '百炼神兵',
    condition: "Awaken any 1 weapon via refinement in the Chef's Arsenal.",
    conditionZh: '在厨房兵器架完成任意 1 把大厨兵器的精炼觉醒。',
  },
  {
    id: 'weapon_refinement_legend',
    name: 'Grand Arsenal Alchemist',
    nameZh: '六器圆满',
    condition: "Awaken all 6 weapons via refinement in the Chef's Arsenal.",
    conditionZh: '将兵器架中全部 6 把大厨兵器均完成精炼觉醒。',
  },
];
