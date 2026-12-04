import type { BiomeId } from './types';

export type QuestMetric =
  | 'kill_enemies'
  | 'cook_dishes'
  | 'sell_dishes'
  | 'collect_ingredients'
  | 'collect_gems'
  | 'open_chests'
  | 'clear_layers';

export interface QuestTemplateDef {
  readonly id: string;
  readonly metric: QuestMetric;
  /** Display template with `{target}` placeholder. */
  readonly titleTemplateZh: string;
  readonly titleTemplateEn: string;
  readonly filter?: {
    readonly biomeId?: BiomeId;
    readonly enemyId?: string;
    readonly recipeId?: string;
  };
  readonly baseTarget: number;
  /** Gentle growth factor applied when a quest refreshes after claim (capped so Master Chef stays achievable). */
  readonly targetGrowth: number;
  /** Red Gems awarded upon claiming (scales gently with refresh tier). */
  readonly rewardRedGems: number;
  readonly minBiomeOrder: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
}

/**
 * Per-run refreshing Red Gem quest templates (100% data-driven).
 * Covers all 7 metrics including Green Gem collection, ingredient harvesting, and layer clears.
 */
export const QUEST_TEMPLATES: readonly QuestTemplateDef[] = [
  {
    id: 'quest_kill_any',
    metric: 'kill_enemies',
    titleTemplateZh: '在地牢中击败 {target} 只怪物',
    titleTemplateEn: 'Defeat {target} dungeon monsters',
    baseTarget: 22,
    targetGrowth: 1.25,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_cook_any',
    metric: 'cook_dishes',
    titleTemplateZh: '在厨房烹煮 {target} 份料理',
    titleTemplateEn: 'Cook {target} dishes in the kitchen',
    baseTarget: 5,
    targetGrowth: 1.3,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_sell_any',
    metric: 'sell_dishes',
    titleTemplateZh: '向哥布林顾客售出 {target} 份料理',
    titleTemplateEn: 'Serve {target} dishes to goblin customers',
    baseTarget: 5,
    targetGrowth: 1.3,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_open_chests',
    metric: 'open_chests',
    titleTemplateZh: '开启 {target} 个地牢宝箱',
    titleTemplateEn: 'Open {target} dungeon chests',
    baseTarget: 3,
    targetGrowth: 1.25,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_collect_gems',
    metric: 'collect_gems',
    titleTemplateZh: '从地牢收集 {target} 颗绿宝石',
    titleTemplateEn: 'Collect {target} Green Gems in dungeons',
    baseTarget: 6,
    targetGrowth: 1.3,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_collect_ingredients',
    metric: 'collect_ingredients',
    titleTemplateZh: '采集 {target} 份怪物食材',
    titleTemplateEn: 'Harvest {target} monster ingredients',
    baseTarget: 20,
    targetGrowth: 1.25,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_clear_layers',
    metric: 'clear_layers',
    titleTemplateZh: '突破 {target} 层地牢关卡',
    titleTemplateEn: 'Clear {target} dungeon layers',
    baseTarget: 3,
    targetGrowth: 1.25,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
];
