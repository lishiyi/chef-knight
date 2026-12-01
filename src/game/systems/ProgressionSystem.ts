import {
  INITIAL_RUN_DURATION_SEC,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import {
  QUEST_TEMPLATES_BY_ID,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
  type BiomeId,
  type CurrencyCost,
  type CurrencyType,
  type QuestMetric,
  type SignatureSkillId,
  type SkillNodeDef,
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

export interface ComputedStats {
  readonly damage: number;
  readonly attackCooldownSec: number;
  readonly attackArcDeg: number;
  readonly attackRange: number;
  readonly maxHp: number;
  readonly moveSpeedMult: number;
  readonly runDurationSec: number;
  readonly spawnDensityMult: number;
  readonly chestSpawnBonus: number;
  readonly portalQuotaMult: number;
  readonly dishPriceMult: number;
  readonly seasoningUnlocked: boolean;
  readonly greenGemMult: number;
  readonly pickupRadius: number;
  readonly ingredientDropBonus: number;
  readonly cookSpeedMult: number;
  readonly cauldronBatchSize: number;
  readonly signaturePowerMult: number;
  readonly signatureCooldownMult: number;
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly unlockedSignatureSkills: readonly SignatureSkillId[];
}

export function computeSkillNodeCost(
  node: SkillNodeDef,
  currentLevel: number,
): CurrencyCost {
  const factor = Math.pow(node.costGrowth, Math.max(0, currentLevel));
  const out: Partial<Record<CurrencyType, number>> = {};
  for (const [currency, baseVal] of Object.entries(node.baseCost) as [
    CurrencyType,
    number | undefined,
  ][]) {
    if (baseVal && baseVal > 0) {
      out[currency] = Math.max(1, Math.round(baseVal * factor));
    }
  }
  return out;
}

export function arePrerequisitesMet(
  node: SkillNodeDef,
  skillLevels: Readonly<Record<string, number>>,
): boolean {
  for (const prereqId of node.prerequisites) {
    if ((skillLevels[prereqId] ?? 0) <= 0) {
      return false;
    }
  }
  return true;
}

export function canAffordCost(
  cost: CurrencyCost,
  currencies: Readonly<Record<CurrencyType, number>>,
): boolean {
  for (const [currency, amount] of Object.entries(cost) as [
    CurrencyType,
    number | undefined,
  ][]) {
    if (amount && currencies[currency] < amount) {
      return false;
    }
  }
  return true;
}

export function areAllSkillsMaxed(
  skillLevels: Readonly<Record<string, number>>,
): boolean {
  for (const node of SKILL_TREE_NODES) {
    if ((skillLevels[node.id] ?? 0) < node.maxLevel) {
      return false;
    }
  }
  return SKILL_TREE_NODES.length > 0;
}

/**
 * Pure aggregator converting purchased Stove Burner Skill Tree levels into
 * live runtime combat, dungeon, economy, seasoning, and kitchen stats.
 */
export function computeEffectiveStats(
  skillLevels: Readonly<Record<string, number>>,
): ComputedStats {
  let damage = PLAYER_BASE_STATS.baseDamage;
  let attackSpeedBonus = 0;
  let attackArcDeg = PLAYER_BASE_STATS.attackArcDeg;
  let attackRange = PLAYER_BASE_STATS.attackRange;
  let maxHp = PLAYER_BASE_STATS.maxHp;
  let moveSpeedBonus = 0;
  let runDurationSec = INITIAL_RUN_DURATION_SEC;
  let spawnDensityBonus = 0;
  let chestSpawnBonus = 0;
  let portalQuotaReduction = 0;
  let dishPriceBonus = 0;
  let dishPriceExpMult = 1;
  let seasoningUnlocked = false;
  let greenGemBonus = 0;
  let pickupRadius = PLAYER_BASE_STATS.pickupRadius;
  let ingredientDropBonus = 0;
  let cookSpeedBonus = 0;
  let cauldronBatchSize = 1;
  let signaturePowerBonus = 0;
  let signatureCooldownReduction = 0;
  let goblinCookCount = 0;
  let goblinServerCount = 0;
  const unlockedSignatureSkills: SignatureSkillId[] = [];

  for (const node of SKILL_TREE_NODES) {
    const level = Math.max(0, Math.min(node.maxLevel, skillLevels[node.id] ?? 0));
    if (level <= 0) continue;

    const totalVal = node.effect.valuePerLevel * level;
    switch (node.effect.stat) {
      case 'attack_damage':
        damage += totalVal;
        break;
      case 'attack_speed':
        attackSpeedBonus += totalVal;
        attackRange += level * 6;
        break;
      case 'attack_arc_deg':
        attackArcDeg += totalVal;
        break;
      case 'attack_range':
        attackRange += totalVal;
        break;
      case 'max_hp':
        maxHp += totalVal;
        moveSpeedBonus += level * 0.06;
        break;
      case 'move_speed':
        moveSpeedBonus += totalVal;
        break;
      case 'unlock_signature_skill':
        if (node.effect.signatureSkillId) {
          unlockedSignatureSkills.push(node.effect.signatureSkillId);
        }
        break;
      case 'signature_skill_power':
        signaturePowerBonus += totalVal;
        signatureCooldownReduction += level * 0.12;
        break;
      case 'run_duration_sec':
        runDurationSec += totalVal;
        break;
      case 'spawn_density_mult':
        spawnDensityBonus += totalVal;
        break;
      case 'chest_spawn_bonus':
        chestSpawnBonus += totalVal;
        break;
      case 'portal_quota_reduction':
        portalQuotaReduction += totalVal;
        break;
      case 'dish_price_mult':
        dishPriceBonus += totalVal;
        break;
      case 'dish_price_exponential':
        dishPriceExpMult *= Math.pow(node.effect.valuePerLevel, level);
        break;
      case 'unlock_seasoning_station':
        seasoningUnlocked = true;
        break;
      case 'green_gem_mult':
        greenGemBonus += totalVal;
        break;
      case 'pickup_radius':
        pickupRadius += totalVal;
        ingredientDropBonus += level * 0.15;
        break;
      case 'ingredient_drop_bonus':
        ingredientDropBonus += totalVal;
        break;
      case 'cook_speed_mult':
        cookSpeedBonus += totalVal;
        break;
      case 'cauldron_batch_size':
        cauldronBatchSize += totalVal;
        break;
      case 'goblin_assistant_cook':
        goblinCookCount += totalVal;
        break;
      case 'goblin_assistant_serve':
        goblinServerCount += totalVal;
        break;
      default:
        break;
    }
  }

  return {
    damage,
    attackCooldownSec: Math.max(
      0.16,
      PLAYER_BASE_STATS.attackCooldownSec / (1 + attackSpeedBonus),
    ),
    attackArcDeg: Math.min(350, attackArcDeg),
    attackRange,
    maxHp,
    moveSpeedMult: 1 + moveSpeedBonus,
    runDurationSec,
    spawnDensityMult: 1 + spawnDensityBonus,
    chestSpawnBonus,
    portalQuotaMult: Math.max(0.45, 1 - portalQuotaReduction),
    dishPriceMult: (1 + dishPriceBonus) * dishPriceExpMult,
    seasoningUnlocked,
    greenGemMult: 1 + greenGemBonus,
    pickupRadius,
    ingredientDropBonus,
    cookSpeedMult: 1 + cookSpeedBonus + goblinCookCount * 0.15,
    cauldronBatchSize,
    signaturePowerMult: 1 + signaturePowerBonus,
    signatureCooldownMult: Math.max(0.45, 1 - signatureCooldownReduction),
    goblinCookCount,
    goblinServerCount,
    unlockedSignatureSkills,
  };
}

export interface PurchaseSkillResult {
  readonly ok: boolean;
  readonly reason?: 'unknown' | 'maxed' | 'locked' | 'insufficient_funds';
  readonly newLevel?: number;
  readonly costPaid?: CurrencyCost;
  readonly allMaxedNow?: boolean;
}

/**
 * 100% data-driven progression engine managing Refreshable Red Gem Quests
 * and Four-Way Stove Burner Skill Tree purchases & stat aggregation.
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
    // Persistent quests & skill tree levels survive across dungeon runs.
  }

  dispose(): void {
    // Stateless helper; no external handles.
  }

  /**
   * Atomically validates prerequisites, max level, and 3-currency balance,
   * deducts cost, and increments skill level (Phase 5 #4 anti-double-spend).
   */
  purchaseSkillNode(
    nodeId: string,
    skillLevels: Record<string, number>,
    currencies: Record<CurrencyType, number>,
  ): PurchaseSkillResult {
    const node = SKILL_NODES_BY_ID.get(nodeId);
    if (!node) {
      return { ok: false, reason: 'unknown' };
    }
    const currentLevel = skillLevels[node.id] ?? 0;
    if (currentLevel >= node.maxLevel) {
      return { ok: false, reason: 'maxed' };
    }
    if (!arePrerequisitesMet(node, skillLevels)) {
      return { ok: false, reason: 'locked' };
    }

    const cost = computeSkillNodeCost(node, currentLevel);
    if (!canAffordCost(cost, currencies)) {
      return { ok: false, reason: 'insufficient_funds' };
    }

    // Atomic deduction
    for (const [currency, amount] of Object.entries(cost) as [
      CurrencyType,
      number | undefined,
    ][]) {
      if (amount && amount > 0) {
        currencies[currency] = Math.max(0, currencies[currency] - amount);
      }
    }

    const newLevel = currentLevel + 1;
    skillLevels[node.id] = newLevel;

    return {
      ok: true,
      newLevel,
      costPaid: cost,
      allMaxedNow: areAllSkillsMaxed(skillLevels),
    };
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
