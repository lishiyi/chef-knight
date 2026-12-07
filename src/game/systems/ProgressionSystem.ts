import { INITIAL_RUN_DURATION_SEC, MAX_ACTIVE_QUESTS, PLAYER_BASE_STATS } from '@/config/constants';
import {
  type BiomeId,
  type CurrencyCost,
  type CurrencyType,
  computeTrophyBonuses,
  QUEST_TEMPLATES,
  QUEST_TEMPLATES_BY_ID,
  type QuestMetric,
  type SignatureSkillId,
  SKILL_NODES_BY_ID,
  SKILL_TREE_NODES,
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
  /** Pure skill-tree base damage for Signature Skills (excludes basic-attack-only Trophy & Weapon Mastery bonuses). */
  readonly signatureBaseDamage: number;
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
  readonly serveSpeedMult: number;
  readonly maxCustomerQueue: number;
  readonly cauldronBatchSize: number;
  readonly cauldronBonusDishChance: number;
  readonly signaturePowerMult: number;
  readonly signatureCooldownMult: number;
  readonly signatureMasteryLevel: number;
  readonly lightningArcsLevel: number;
  readonly rollingTurboLevel: number;
  readonly hammerQuakeLevel: number;
  readonly spatulaStormLevel: number;
  readonly goldenHourLevel: number;
  readonly masterSpiceLevel: number;
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly pressureLidLevel: number;
  readonly unlockedSignatureSkills: readonly SignatureSkillId[];
}

/** Returns the original pre-Biome-5 max level for a node (0 for Ch2/Ch3 new nodes). */
export function getBaseMaxLevel(node: SkillNodeDef): number {
  if (node.lateTier) return node.lateTier.fromLevel;
  if (node.endgameTier) return node.endgameTier.fromLevel;
  return node.maxLevel;
}

/** Returns the Chapter 2 (Fire & Ice, 38-node) max level for a node (0 for Ch3 new nodes). */
export function getGrandMaxLevel(node: SkillNodeDef): number {
  return node.endgameTier ? node.endgameTier.fromLevel : node.maxLevel;
}

/** Returns the currently purchasable max level respecting Chapter 2 (Biome 5) and Chapter 3 (Biome 7) gates. */
export function getEffectiveMaxLevel(
  node: SkillNodeDef,
  lateUnlocked: boolean,
  endgameUnlocked: boolean = false,
): number {
  if (endgameUnlocked) return node.maxLevel;
  if (lateUnlocked) return getGrandMaxLevel(node);
  return getBaseMaxLevel(node);
}

/** Chapter 2 & 3 nodes stay hidden until their respective biome chapters unlock. */
export function isSkillNodeVisible(
  node: SkillNodeDef,
  lateUnlocked: boolean,
  endgameUnlocked: boolean = false,
): boolean {
  return getEffectiveMaxLevel(node, lateUnlocked, endgameUnlocked) > 0;
}

/** Counts how many skill tree nodes the player can currently unlock or upgrade right now. */
export function countAffordableSkills(
  skillLevels: Readonly<Record<string, number>>,
  currencies: Readonly<Record<CurrencyType, number>>,
  lateUnlocked: boolean = false,
  endgameUnlocked: boolean = false,
): number {
  let count = 0;
  for (const node of SKILL_TREE_NODES) {
    const cap = getEffectiveMaxLevel(node, lateUnlocked, endgameUnlocked);
    const level = skillLevels[node.id] ?? 0;
    if (level >= cap) continue;
    if (!arePrerequisitesMet(node, skillLevels)) continue;
    const cost = computeSkillNodeCost(node, level);
    if (canAffordCost(cost, currencies)) {
      count += 1;
    }
  }
  return count;
}

const EARLY_GREEN_GEM_SINK_NODE_IDS = new Set<string>([
  'top_sharp_spatula',
  'right_extra_time',
  'left_gourmet_pricing',
  'bottom_high_heat',
  'top_hearty_apron',
]);

/**
 * Computes currency costs for a skill node level.
 * - Levels at or above `endgameTier.fromLevel` use the Chapter 3 gold/gem curve with continuous Green Gem sinks.
 * - Levels at or above `lateTier.fromLevel` use the Chapter 2 Fire & Ice gold/gem curve with continuous Green Gem sinks.
 * - Earlier levels use the smoothed baseCost × costGrowth curve with gentle Lv2+ Green Gem sinks on core roots.
 */
export function computeSkillNodeCost(node: SkillNodeDef, currentLevel: number): CurrencyCost {
  const lv = Math.max(0, currentLevel);
  if (node.endgameTier && lv >= node.endgameTier.fromLevel) {
    const step = lv - node.endgameTier.fromLevel;
    const baseGold = Math.round(node.endgameTier.baseGold * 0.92);
    const growth = Math.max(1.2, node.endgameTier.growth - 0.01);
    const out: Partial<Record<CurrencyType, number>> = {
      gold: Math.max(1, Math.round(baseGold * growth ** step)),
      greenGems:
        step === 0 &&
        node.endgameTier.unlockGems?.greenGems &&
        node.endgameTier.unlockGems.greenGems > 0
          ? Math.round(node.endgameTier.unlockGems.greenGems * 1.05)
          : Math.round(8 + step * 2.0),
    };
    if (
      step === 0 &&
      node.endgameTier.unlockGems?.redGems &&
      node.endgameTier.unlockGems.redGems > 0
    ) {
      out.redGems = node.endgameTier.unlockGems.redGems;
    } else if (step > 0 && step % 4 === 2) {
      out.redGems = 1;
    }
    return out;
  }

  if (node.lateTier && lv >= node.lateTier.fromLevel) {
    const step = lv - node.lateTier.fromLevel;
    const baseGold = Math.round(node.lateTier.baseGold * 0.66);
    const growth = Math.max(1.2, node.lateTier.growth - 0.02);
    const out: Partial<Record<CurrencyType, number>> = {
      gold: Math.max(1, Math.round(baseGold * growth ** step)),
      greenGems:
        step === 0 && node.lateTier.unlockGems?.greenGems && node.lateTier.unlockGems.greenGems > 0
          ? Math.round(node.lateTier.unlockGems.greenGems * 1.05)
          : Math.round(5 + step * 1.8),
    };
    if (step === 0 && node.lateTier.unlockGems?.redGems && node.lateTier.unlockGems.redGems > 0) {
      out.redGems = node.lateTier.unlockGems.redGems;
    } else if (step > 0 && step % 3 === 1) {
      out.redGems = 2;
    }
    return out;
  }

  const smoothGoldGrowth = 1 + (node.costGrowth - 1) * 0.9;
  const goldFactor = smoothGoldGrowth ** lv;
  const greenFactor = (1 + Math.min(0.68, (node.costGrowth - 1) * 0.34)) ** lv;
  const redFactor = (1 + Math.min(0.32, (node.costGrowth - 1) * 0.1)) ** lv;

  const out: Partial<Record<CurrencyType, number>> = {};
  for (const [currency, baseVal] of Object.entries(node.baseCost) as [
    CurrencyType,
    number | undefined,
  ][]) {
    if (baseVal && baseVal > 0) {
      if (currency === 'gold') {
        out.gold = Math.max(1, Math.round(baseVal * goldFactor));
      } else if (currency === 'greenGems') {
        out.greenGems = Math.max(1, Math.round(baseVal * greenFactor));
      } else {
        out.redGems = Math.max(1, Math.round(baseVal * redFactor));
      }
    }
  }

  // Gentle Lv2+ Green Gem sink on early core roots so B1-B4 Green Gems are actively invested
  if (!out.greenGems && lv >= 1 && EARLY_GREEN_GEM_SINK_NODE_IDS.has(node.id)) {
    out.greenGems = Math.round(1 + lv * 1.6);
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
  for (const [currency, amount] of Object.entries(cost) as [CurrencyType, number | undefined][]) {
    if (amount && currencies[currency] < amount) {
      return false;
    }
  }
  return true;
}

/** Original `Master Chef` achievement: all 34 base skill nodes reached their original base cap. */
export function areAllSkillsMaxed(skillLevels: Readonly<Record<string, number>>): boolean {
  let checked = 0;
  for (const node of SKILL_TREE_NODES) {
    const baseCap = getBaseMaxLevel(node);
    if (baseCap <= 0) continue;
    checked += 1;
    if ((skillLevels[node.id] ?? 0) < baseCap) {
      return false;
    }
  }
  return checked > 0;
}

/** Expansion `Grand Gastronomist` achievement: all 38 Fire & Ice skill nodes reached Chapter 2 cap. */
export function areAllGrandSkillsMaxed(skillLevels: Readonly<Record<string, number>>): boolean {
  let checked = 0;
  for (const node of SKILL_TREE_NODES) {
    const grandCap = getGrandMaxLevel(node);
    if (grandCap <= 0) continue;
    checked += 1;
    if ((skillLevels[node.id] ?? 0) < grandCap) {
      return false;
    }
  }
  return checked > 0;
}

/** Finale `Celestial Culinary God` achievement: all 42 skill nodes maxed including Chapter 3 endgame tiers. */
export function areAllCelestialSkillsMaxed(skillLevels: Readonly<Record<string, number>>): boolean {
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
  collectedTrophyIds: readonly string[] = [],
): ComputedStats {
  const trophyBonuses = computeTrophyBonuses(collectedTrophyIds);
  let damageBase = PLAYER_BASE_STATS.baseDamage;
  let skillDamagePctBonus = 0;
  let basicAttackDamagePctBonus = 0;
  let attackSpeedBonus = 0;
  let attackArcDeg = PLAYER_BASE_STATS.attackArcDeg;
  let attackRange = PLAYER_BASE_STATS.attackRange;
  let maxHp = PLAYER_BASE_STATS.maxHp;
  let moveSpeedBonus = 0;
  let runDurationSec = INITIAL_RUN_DURATION_SEC + trophyBonuses.runDurationBonusSec;
  let spawnDensityBonus = 0;
  let chestSpawnBonus = 0;
  let portalQuotaReduction = 0;
  let dishPriceBonus = trophyBonuses.dishPriceBonusPct;
  let seasoningUnlocked = false;
  let greenGemBonus = 0;
  let pickupRadius = PLAYER_BASE_STATS.pickupRadius;
  let ingredientDropBonus = 0;
  let cookSpeedBonus = trophyBonuses.cookSpeedBonusPct;
  let serveSpeedBonus = trophyBonuses.serveSpeedBonusPct;
  let extraCustomerSlots = 0;
  let cauldronBatchSize = 1;
  let cauldronBonusDishChance = 0;
  let signaturePowerBonus = 0;
  let signatureCooldownReduction = 0;
  let signatureMasteryLevel = 0;
  let lightningArcsLevel = 0;
  let rollingTurboLevel = 0;
  let hammerQuakeLevel = 0;
  let spatulaStormLevel = 0;
  let goldenHourLevel = 0;
  let masterSpiceLevel = 0;
  let goblinCookCount = 0;
  let goblinServerCount = 0;
  let pressureLidLevel = 0;
  const unlockedSignatureSkills: SignatureSkillId[] = [];

  for (const node of SKILL_TREE_NODES) {
    const level = Math.max(0, Math.min(node.maxLevel, skillLevels[node.id] ?? 0));
    if (level <= 0) continue;

    const totalVal = node.effect.valuePerLevel * level;
    switch (node.effect.stat) {
      case 'attack_damage':
        damageBase += totalVal;
        break;
      case 'attack_damage_mult':
        skillDamagePctBonus += totalVal;
        break;
      case 'basic_attack_damage_mult':
        basicAttackDamagePctBonus += totalVal;
        break;
      case 'attack_speed':
        attackSpeedBonus += totalVal;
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
        signatureCooldownReduction += Math.min(0.55, level * 0.1);
        signatureMasteryLevel += Math.min(4, level);
        break;
      case 'sig_lightning_arcs':
        lightningArcsLevel += level;
        break;
      case 'sig_rolling_turbo':
        rollingTurboLevel += level;
        break;
      case 'sig_hammer_quake':
        hammerQuakeLevel += level;
        break;
      case 'sig_spatula_storm':
        spatulaStormLevel += level;
        break;
      case 'run_duration_sec':
        runDurationSec += totalVal;
        break;
      case 'golden_hour_bonus':
        goldenHourLevel += level;
        runDurationSec += level * 5;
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
      case 'dish_price_exponential':
        dishPriceBonus += totalVal;
        break;
      case 'unlock_seasoning_station':
        seasoningUnlocked = true;
        break;
      case 'green_gem_mult':
        greenGemBonus += totalVal;
        break;
      case 'pickup_radius':
        pickupRadius += totalVal;
        ingredientDropBonus += level * 0.03;
        break;
      case 'ingredient_drop_bonus':
        ingredientDropBonus += totalVal;
        break;
      case 'cook_speed_mult':
        cookSpeedBonus += totalVal;
        break;
      case 'serve_speed_mult':
        serveSpeedBonus += totalVal;
        extraCustomerSlots += level;
        break;
      case 'cauldron_batch_size':
        cauldronBatchSize += totalVal;
        break;
      case 'cauldron_bonus_dish_chance':
        cauldronBonusDishChance += totalVal;
        cookSpeedBonus += level * 0.1;
        break;
      case 'goblin_assistant_cook':
        goblinCookCount += totalVal;
        break;
      case 'goblin_assistant_serve':
        goblinServerCount += totalVal;
        break;
      case 'master_spice_craft':
        masterSpiceLevel += level;
        break;
      case 'astral_wok_mastery':
        cookSpeedBonus += level * 0.25;
        serveSpeedBonus += level * 0.2;
        break;
      case 'pressure_lid_cook':
        pressureLidLevel += level;
        cookSpeedBonus += level * 0.2;
        break;
      case 'auto_bellows_mastery':
        cookSpeedBonus += level * 0.2;
        serveSpeedBonus += level * 0.15;
        break;
      default:
        break;
    }
  }

  return {
    damage: Math.max(
      1,
      Math.round(
        damageBase *
          (1 + skillDamagePctBonus + basicAttackDamagePctBonus + trophyBonuses.damageBonusPct),
      ),
    ),
    signatureBaseDamage: Math.max(1, Math.round(damageBase * (1 + skillDamagePctBonus))),
    attackCooldownSec: Math.max(0.16, PLAYER_BASE_STATS.attackCooldownSec / (1 + attackSpeedBonus)),
    attackArcDeg: Math.min(350, attackArcDeg),
    attackRange,
    maxHp,
    moveSpeedMult: 1 + moveSpeedBonus,
    runDurationSec: Math.min(155, runDurationSec),
    spawnDensityMult: 1 + Math.min(1.8, spawnDensityBonus),
    chestSpawnBonus,
    portalQuotaMult: Math.max(0.75, 1 - portalQuotaReduction),
    dishPriceMult: 1 + dishPriceBonus,
    seasoningUnlocked,
    greenGemMult: 1 + greenGemBonus,
    pickupRadius,
    ingredientDropBonus,
    cookSpeedMult: 1 + cookSpeedBonus + goblinCookCount * 0.25,
    serveSpeedMult: 1 + serveSpeedBonus + goblinServerCount * 0.25,
    maxCustomerQueue: Math.min(10, 4 + extraCustomerSlots),
    cauldronBatchSize,
    cauldronBonusDishChance: Math.min(0.6, cauldronBonusDishChance),
    signaturePowerMult: 1 + signaturePowerBonus,
    signatureCooldownMult: Math.max(0.45, 1 - signatureCooldownReduction),
    signatureMasteryLevel,
    lightningArcsLevel,
    rollingTurboLevel,
    hammerQuakeLevel,
    spatulaStormLevel,
    goldenHourLevel,
    masterSpiceLevel,
    goblinCookCount,
    goblinServerCount,
    pressureLidLevel,
    unlockedSignatureSkills,
  };
}

export interface PurchaseSkillResult {
  readonly ok: boolean;
  readonly reason?: 'unknown' | 'maxed' | 'locked' | 'late_locked' | 'insufficient_funds';
  readonly newLevel?: number;
  readonly costPaid?: CurrencyCost;
  readonly allMaxedNow?: boolean;
  readonly allGrandMaxedNow?: boolean;
  readonly allCelestialMaxedNow?: boolean;
}

/**
 * 100% data-driven progression engine managing Per-Run Refreshing Red Gem Quests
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
   * Atomically validates prerequisites, max level (including Chapter 2 & Chapter 3 gates),
   * and 3-currency balance, deducts cost, and increments skill level (anti-double-spend).
   */
  purchaseSkillNode(
    nodeId: string,
    skillLevels: Record<string, number>,
    currencies: Record<CurrencyType, number>,
    lateUnlocked: boolean = false,
    endgameUnlocked: boolean = false,
  ): PurchaseSkillResult {
    const node = SKILL_NODES_BY_ID.get(nodeId);
    if (!node) {
      return { ok: false, reason: 'unknown' };
    }
    const currentLevel = skillLevels[node.id] ?? 0;
    if (currentLevel >= node.maxLevel) {
      return { ok: false, reason: 'maxed' };
    }
    const effectiveMax = getEffectiveMaxLevel(node, lateUnlocked, endgameUnlocked);
    if (currentLevel >= effectiveMax) {
      return { ok: false, reason: 'late_locked' };
    }
    if (!arePrerequisitesMet(node, skillLevels)) {
      return { ok: false, reason: 'locked' };
    }

    const cost = computeSkillNodeCost(node, currentLevel);
    if (!canAffordCost(cost, currencies)) {
      return { ok: false, reason: 'insufficient_funds' };
    }

    // Atomic deduction
    for (const [currency, amount] of Object.entries(cost) as [CurrencyType, number | undefined][]) {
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
      allGrandMaxedNow: areAllGrandSkillsMaxed(skillLevels),
      allCelestialMaxedNow: areAllCelestialSkillsMaxed(skillLevels),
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

  claimQuest(activeQuests: ActiveQuestState[], questId: string): ClaimQuestResult | null {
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

    // Gentle bounded target progression (caps at 3.5x baseTarget so quests stay fun & completable)
    const effectiveTier = Math.min(nextTier, 5);
    const nextTarget = tpl
      ? Math.min(
          Math.ceil(tpl.baseTarget * 3.5),
          Math.max(quest.target + 1, Math.ceil(tpl.baseTarget * tpl.targetGrowth ** effectiveTier)),
        )
      : Math.ceil(quest.target * 1.25);

    const baseReward = tpl?.rewardRedGems ?? quest.rewardRedGems;
    const nextReward = Math.min(baseReward + 2, baseReward + Math.floor(nextTier / 2));

    const refreshedQuest: ActiveQuestState = {
      questId: `${quest.templateId}_${nextTier}_${this.refreshSeq}`,
      templateId: quest.templateId,
      target: nextTarget,
      progress: 0,
      refreshTier: nextTier,
      rewardRedGems: nextReward,
    };

    activeQuests[idx] = refreshedQuest;

    return {
      claimedQuestId: quest.questId,
      rewardRedGems: quest.rewardRedGems,
      refreshedQuest,
    };
  }

  /**
   * Original Chef Knight fidelity: refreshes incomplete quests after a dungeon run
   * with fresh objectives drawn across all quest metrics (keeping ready-to-claim quests intact).
   */
  refreshQuestsForNewRun(
    activeQuests: ActiveQuestState[],
    unlockedBiomeCount: number,
    rng: () => number = Math.random,
  ): boolean {
    const eligible = QUEST_TEMPLATES.filter(
      (tpl) => tpl.minBiomeOrder <= Math.max(1, unlockedBiomeCount),
    );
    if (eligible.length === 0) return false;

    const keptTemplateIds = new Set<string>();
    for (const q of activeQuests) {
      if (q.progress >= q.target) {
        keptTemplateIds.add(q.templateId);
      }
    }

    let changed = false;
    const count = Math.max(MAX_ACTIVE_QUESTS, activeQuests.length);
    for (let i = 0; i < count; i += 1) {
      const existing = activeQuests[i];
      if (existing && existing.progress >= existing.target) {
        // Never wipe a completed quest waiting to be claimed!
        continue;
      }

      const pool = eligible.filter(
        (tpl) => !keptTemplateIds.has(tpl.id) && tpl.id !== existing?.templateId,
      );
      const fallbackPool = eligible.filter((tpl) => !keptTemplateIds.has(tpl.id));
      const candidates = pool.length > 0 ? pool : fallbackPool.length > 0 ? fallbackPool : eligible;
      const picked = candidates[Math.floor(rng() * candidates.length)]!;
      keptTemplateIds.add(picked.id);
      this.refreshSeq += 1;

      const scale = 1 + Math.max(0, unlockedBiomeCount - 1) * 0.55;
      const target = Math.max(1, Math.round(picked.baseTarget * scale));
      const rewardRedGems = picked.rewardRedGems;

      activeQuests[i] = {
        questId: `${picked.id}_run_${this.refreshSeq}`,
        templateId: picked.id,
        target,
        progress: 0,
        refreshTier: 0,
        rewardRedGems,
      };
      changed = true;
    }

    return changed;
  }

  countClaimable(activeQuests: readonly ActiveQuestState[]): number {
    let count = 0;
    for (const q of activeQuests) {
      if (q.progress >= q.target) count += 1;
    }
    return count;
  }
}
