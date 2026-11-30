import type { BiomeId } from './types';

export type QuestMetric =
  | 'kill_enemies'
  | 'cook_dishes'
  | 'sell_dishes'
  | 'collect_ingredients'
  | 'open_chests'
  | 'clear_layers';

export interface QuestTemplateDef {
  readonly id: string;
  readonly metric: QuestMetric;
  /** Display template with `{target}` placeholder. */
  readonly titleTemplateZh: string;
  readonly filter?: {
    readonly biomeId?: BiomeId;
    readonly enemyId?: string;
    readonly recipeId?: string;
  };
  readonly baseTarget: number;
  /** Growth factor applied each time this quest template refreshes after claim. */
  readonly targetGrowth: number;
  /** Red Gems awarded upon claiming (Phase 0 baseline: 1–2 Red Gems starter). */
  readonly rewardRedGems: number;
  readonly minBiomeOrder: 1 | 2 | 3 | 4;
}

/**
 * Refreshable Red Gem quest templates (100% data-driven).
 * Phase 0 baseline: starter quests like "Kill 15 monsters", "Cook 3 dishes" granting 1–2 Red Gems.
 */
export const QUEST_TEMPLATES: readonly QuestTemplateDef[] = [
  {
    id: 'quest_kill_any',
    metric: 'kill_enemies',
    titleTemplateZh: '在地牢中击败 {target} 只怪物',
    baseTarget: 15,
    targetGrowth: 1.45,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_cook_any',
    metric: 'cook_dishes',
    titleTemplateZh: '在厨房烹煮 {target} 份料理',
    baseTarget: 3,
    targetGrowth: 1.5,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_sell_any',
    metric: 'sell_dishes',
    titleTemplateZh: '向哥布林顾客售出 {target} 份料理',
    baseTarget: 3,
    targetGrowth: 1.5,
    rewardRedGems: 1,
    minBiomeOrder: 1,
  },
  {
    id: 'quest_open_chests',
    metric: 'open_chests',
    titleTemplateZh: '开启 {target} 个地牢宝箱',
    baseTarget: 2,
    targetGrowth: 1.5,
    rewardRedGems: 2,
    minBiomeOrder: 1,
  },
];
