import {
  QUEST_TEMPLATES_BY_ID,
  type BiomeId,
  type QuestMetric,
} from '@/data';
import type { EventBus } from '@/game/core/EventBus';
import type { ActiveQuestState } from '@/game/core/SaveManager';
import type { IGameSystem } from './types';

export interface QuestProgressContext {
  readonly biomeId?: BiomeId;
  readonly enemyId?: string;
  readonly recipeId?: string;
}

export interface ClaimQuestResult {
  readonly claimedQuestId: string;
  readonly rewardRedGems: number;
  readonly refreshedQuest: ActiveQuestState;
}

/**
 * 100% data-driven refreshable Red Gem quest tracker (src/data/quests.ts).
 * Atomically replaces claimed quests with scaled next-tier targets to prevent double-claiming.
 */
export class ProgressionSystem implements IGameSystem {
  readonly name = 'ProgressionSystem';

  private refreshSeq = 0;

  init(_eventBus: EventBus): void {
    // Event bindings are coordinated by GameEngine against persisted SaveData.
  }

  update(_dtSec: number): void {
    // Progression is purely event-driven.
  }

  resetRun(): void {
    // Persistent quest progress survives across dungeon runs.
  }

  dispose(): void {
    // Stateless helper; no external handles.
  }

  recordMetric(
    activeQuests: ActiveQuestState[],
    metric: QuestMetric,
    delta: number = 1,
    ctx?: QuestProgressContext,
  ): boolean {
    if (delta <= 0) return false;
    let changed = false;

    for (let i = 0; i < activeQuests.length; i += 1) {
      const quest = activeQuests[i]!;
      const tpl = QUEST_TEMPLATES_BY_ID.get(quest.templateId);
      if (!tpl || tpl.metric !== metric) continue;

      if (tpl.filter?.biomeId && tpl.filter.biomeId !== ctx?.biomeId) continue;
      if (tpl.filter?.enemyId && tpl.filter.enemyId !== ctx?.enemyId) continue;
      if (tpl.filter?.recipeId && tpl.filter.recipeId !== ctx?.recipeId) continue;

      if (quest.progress < quest.target) {
        activeQuests[i] = {
          ...quest,
          progress: Math.min(quest.target, quest.progress + delta),
        };
        changed = true;
      }
    }

    return changed;
  }

  /**
   * Atomically validates completion, awards Red Gems, and refreshes the quest slot
   * with a new unique questId so repeated clicks cannot double-claim.
   */
  claimQuest(
    activeQuests: ActiveQuestState[],
    questId: string,
  ): ClaimQuestResult | null {
    const idx = activeQuests.findIndex((q) => q.questId === questId);
    if (idx === -1) {
      return null;
    }

    const quest = activeQuests[idx]!;
    if (quest.progress < quest.target) {
      return null;
    }

    const tpl = QUEST_TEMPLATES_BY_ID.get(quest.templateId);
    const nextTier = quest.refreshTier + 1;
    this.refreshSeq += 1;

    const nextTarget = tpl
      ? Math.max(
          quest.target + 1,
          Math.ceil(tpl.baseTarget * Math.pow(tpl.targetGrowth, nextTier)),
        )
      : Math.ceil(quest.target * 1.5);

    const refreshedQuest: ActiveQuestState = {
      questId: `${quest.templateId}_${nextTier}_${this.refreshSeq}`,
      templateId: quest.templateId,
      target: nextTarget,
      progress: 0,
      refreshTier: nextTier,
      rewardRedGems: tpl?.rewardRedGems ?? quest.rewardRedGems,
    };

    activeQuests[idx] = refreshedQuest;

    return {
      claimedQuestId: quest.questId,
      rewardRedGems: quest.rewardRedGems,
      refreshedQuest,
    };
  }

  countClaimable(activeQuests: readonly ActiveQuestState[]): number {
    let count = 0;
    for (const q of activeQuests) {
      if (q.progress >= q.target) count += 1;
    }
    return count;
  }
}
