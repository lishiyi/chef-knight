import { INITIAL_RUN_DURATION_SEC, MAX_ACTIVE_QUESTS, PLAYER_BASE_STATS } from '@/config/constants';
import {
  type BiomeId,
  type CurrencyCost,
  type CurrencyType,
  computeTrophyBonuses,
  getCharcoalRushDurationSec,
  getEmberCharcoalDropBonusChance,
  getGoblinWaiterSpeedMult,
  QUEST_TEMPLATES,
  QUEST_TEMPLATES_BY_ID,
  type QuestMetric,
  type SignatureSkillId,
  SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS,
  SKILL_MECHANIC_CONSTANTS,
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
  /** Pure skill-tree base damage for Signature Skills (excludes basic-attack-only Trophy, Crit & Weapon Mastery bonuses). */
  readonly signatureBaseDamage: number;
  readonly basicCritChance: number;
  readonly basicCritMult: number;
  readonly eliteBossDamageMult: number;
  readonly attackCooldownSec: number;
  readonly attackArcDeg: number;
  readonly attackRange: number;
  readonly maxHp: number;
  readonly moveSpeedMult: number;
  readonly runDurationSec: number;
  readonly portalTimeRefundSec: number;
  readonly spawnDensityMult: number;
  readonly chestSpawnBonus: number;
  readonly portalQuotaMult: number;
  readonly dishPriceMult: number;
  readonly seasoningUnlocked: boolean;
  readonly greenGemMult: number;
  readonly pickupRadius: number;
  readonly ingredientDropBonus: number;
  readonly spiceDropChanceBonus: number;
  readonly floorSpiceChanceBonus: number;
  readonly vipSpawnChanceBonus: number;
  readonly vipMaxPerDayBonus: number;
  readonly vipGoldMultBonus: number;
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
  readonly goblinServerSpeedMult: number;
  readonly goblinServerAutoSeason: boolean;
  readonly goblinServerVipPriority: boolean;
  readonly pressureLidLevel: number;
  readonly rushUnlocked: boolean;
  readonly harvestRushLevel: number;
  readonly harvestRushDurationSec: number;
  readonly emberCharcoalDropBonusChance: number;
  readonly unlockedSignatureSkills: readonly SignatureSkillId[];
}

/** Computes Rush duration per Ember Charcoal for the given `bottom_harvest_rush` skill level. */
export function computeHarvestRushDurationSec(level: number): number {
  return getCharcoalRushDurationSec(level);
}

/** Returns the effective max level for a skill node (unified single-tree model; zero chapter hard-locks). */
export function getEffectiveMaxLevel(
  node: SkillNodeDef,
  _lateUnlocked: boolean = true,
  _endgameUnlocked: boolean = true,
): number {
  return node.maxLevel;
}

/** All 39 skill tree nodes are visible from the start (no hidden B4/B6 chapter walls). */
export function isSkillNodeVisible(
  node: SkillNodeDef,
  _lateUnlocked: boolean = true,
  _endgameUnlocked: boolean = true,
): boolean {
  return node.maxLevel > 0;
}

/** Sums invested skill levels clamped to each node's maxLevel across the active 39-node tree. */
export function countTotalSkillLevels(skillLevels: Readonly<Record<string, number>>): number {
  let total = 0;
  for (const node of SKILL_TREE_NODES) {
    const lv = Math.max(0, Math.min(node.maxLevel, Math.floor(skillLevels[node.id] ?? 0)));
    total += lv;
  }
  return total;
}

/** Counts how many skill tree nodes the player can currently unlock or upgrade right now. */
export function countAffordableSkills(
  skillLevels: Readonly<Record<string, number>>,
  currencies: Readonly<Record<CurrencyType, number>>,
  _lateUnlocked: boolean = true,
  _endgameUnlocked: boolean = true,
): number {
  let count = 0;
  for (const node of SKILL_TREE_NODES) {
    const level = skillLevels[node.id] ?? 0;
    if (level >= node.maxLevel) continue;
    if (!arePrerequisitesMet(node, skillLevels)) continue;
    const cost = computeSkillNodeCost(node, level);
    if (canAffordCost(cost, currencies)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Computes currency costs for a skill node level using a single continuous curve:
 * - Gold: `round(baseGold * goldGrowth ** lv)` (strictly monotonic, zero tier cliffs or inversions)
 * - Green Gems: `round(baseGreenGems + lv * greenGemPerLevel)` starting at `greenGemStartLevel`
 * - Red Gems: `unlockRedGems` on Lv1, plus optional periodic +1 Red Gem sink every `redGemEveryLevels`.
 */
export function computeSkillNodeCost(node: SkillNodeDef, currentLevel: number): CurrencyCost {
  const lv = Math.max(0, Math.floor(currentLevel));
  const curve = node.costCurve;
  const out: Partial<Record<CurrencyType, number>> = {
    gold: Math.max(1, Math.round(curve.baseGold * curve.goldGrowth ** lv)),
  };

  const greenStart = curve.greenGemStartLevel ?? 0;
  const baseGreen = curve.baseGreenGems ?? 0;
  const greenPerLv = curve.greenGemPerLevel ?? 0;
  if (lv >= greenStart && (baseGreen > 0 || greenPerLv > 0)) {
    const greenVal = Math.round(baseGreen + lv * greenPerLv);
    if (greenVal > 0) {
      out.greenGems = greenVal;
    }
  }

  if (lv === 0 && curve.unlockRedGems && curve.unlockRedGems > 0) {
    out.redGems = curve.unlockRedGems;
  } else if (
    curve.redGemEveryLevels &&
    curve.redGemEveryLevels > 0 &&
    lv > 0 &&
    lv % curve.redGemEveryLevels === 0
  ) {
    out.redGems = 1;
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

/** `Master Chef` achievement milestone: total invested skill levels >= 100. */
export function areAllSkillsMaxed(skillLevels: Readonly<Record<string, number>>): boolean {
  return countTotalSkillLevels(skillLevels) >= SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS.masterChef;
}

/** `Grand Gastronomist` achievement milestone: total invested skill levels >= 200. */
export function areAllGrandSkillsMaxed(skillLevels: Readonly<Record<string, number>>): boolean {
  return countTotalSkillLevels(skillLevels) >= SKILL_ACHIEVEMENT_LEVEL_THRESHOLDS.grandGastronomist;
}

/** `Celestial Culinary God` achievement: every single node in the 39-node skill tree maxed (293/293). */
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
  let allDamageCompoundMult = 1;
  let basicCritLevel = 0;
  let eliteBossDamageBonus = 0;
  let attackSpeedBonus = 0;
  let attackArcDeg = PLAYER_BASE_STATS.attackArcDeg;
  let attackRange = PLAYER_BASE_STATS.attackRange;
  let maxHp = PLAYER_BASE_STATS.maxHp;
  let moveSpeedBonus = 0;
  let runDurationSec = INITIAL_RUN_DURATION_SEC + trophyBonuses.runDurationBonusSec;
  let portalTimeRefundSec = 0;
  let spawnDensityBonus = 0;
  let chestSpawnBonus = 0;
  let portalQuotaReduction = 0;
  let dishPriceCompoundMult = 1;
  let seasoningUnlocked = false;
  let greenGemBonus = 0;
  let pickupRadius = PLAYER_BASE_STATS.pickupRadius;
  let ingredientDropBonus = 0;
  let spiceHarvestLevel = 0;
  let vipLoungeLevel = 0;
  let cookSpeedBonus = trophyBonuses.cookSpeedBonusPct;
  let serveSpeedBonus = trophyBonuses.serveSpeedBonusPct;
  let expressCartLevel = 0;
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
  let goblinCookLevel = 0;
  let goblinServerLevel = 0;
  let goblinWaiterSpeedLevel = 0;
  let pressureLidLevel = 0;
  let rushUnlocked = false;
  let harvestRushLevel = 0;
  let emberProspectingLevel = 0;
  const unlockedSignatureSkills: SignatureSkillId[] = [];

  for (const node of SKILL_TREE_NODES) {
    const level = Math.max(0, Math.min(node.maxLevel, Math.floor(skillLevels[node.id] ?? 0)));
    if (level <= 0) continue;

    const totalVal = node.effect.valuePerLevel * level;
    switch (node.effect.stat) {
      case 'attack_damage':
        if (node.effect.mode === 'compound') {
          damageBase *= (1 + node.effect.valuePerLevel) ** level;
        } else {
          damageBase += totalVal;
        }
        break;
      case 'attack_damage_mult':
        if (node.effect.mode === 'compound') {
          allDamageCompoundMult *= (1 + node.effect.valuePerLevel) ** level;
        } else {
          allDamageCompoundMult += totalVal;
        }
        break;
      case 'basic_crit_mastery':
        basicCritLevel += level;
        break;
      case 'elite_boss_damage_mult':
        eliteBossDamageBonus += totalVal;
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
        signaturePowerBonus += level * SKILL_MECHANIC_CONSTANTS.signatureMasteryPowerPerLevel;
        signatureCooldownReduction += Math.min(
          0.55,
          level * SKILL_MECHANIC_CONSTANTS.signatureMasteryCooldownPerLevel,
        );
        signatureMasteryLevel += Math.min(4, Math.floor(level / 2));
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
      case 'portal_time_refund':
        portalTimeRefundSec += level * SKILL_MECHANIC_CONSTANTS.portalTimeRefundPerLevelSec;
        break;
      case 'golden_hour_bonus':
        goldenHourLevel += level;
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
        if (node.effect.mode === 'compound') {
          dishPriceCompoundMult *= (1 + node.effect.valuePerLevel) ** level;
        } else {
          dishPriceCompoundMult += totalVal;
        }
        break;
      case 'unlock_seasoning_station':
        seasoningUnlocked = true;
        break;
      case 'green_gem_mult':
        greenGemBonus += totalVal;
        break;
      case 'pickup_radius':
        pickupRadius += totalVal;
        break;
      case 'ingredient_drop_bonus':
        ingredientDropBonus += totalVal;
        break;
      case 'spice_harvest_bonus':
        spiceHarvestLevel += level;
        break;
      case 'vip_lounge_mastery':
        vipLoungeLevel += level;
        break;
      case 'cook_speed_mult':
        cookSpeedBonus += totalVal;
        break;
      case 'serve_speed_mult':
        serveSpeedBonus += totalVal;
        expressCartLevel += level;
        break;
      case 'cauldron_bonus_dish_chance':
        cauldronBonusDishChance += totalVal;
        break;
      case 'goblin_assistant_cook':
        goblinCookLevel += level;
        break;
      case 'goblin_assistant_serve':
        goblinServerLevel += level;
        break;
      case 'goblin_waiter_speed':
        goblinWaiterSpeedLevel += level;
        break;
      case 'master_spice_craft':
        masterSpiceLevel += level;
        break;
      case 'pressure_lid_cook':
        pressureLidLevel += level;
        break;
      case 'unlock_kitchen_rush':
        rushUnlocked = true;
        break;
      case 'harvest_rush_duration':
        harvestRushLevel += level;
        break;
      case 'ember_charcoal_drop_bonus':
        emberProspectingLevel += level;
        break;
      default:
        break;
    }
  }

  // Discrete Goblin Assistant tiers:
  // - Goblin Cook (4 levels): Lv1/Lv3 hire Cook #1/#2; Lv2/Lv4 each grant +25% cook speed.
  // - Goblin Waiter (4 levels): Lv1/Lv3 hire Waiter #1/#2; Lv2 unlocks auto-seasoning; Lv4 unlocks VIP priority serving.
  const goblinCookCount = Math.min(2, Math.ceil(goblinCookLevel / 2));
  const goblinCookSpeedBonus =
    Math.floor(goblinCookLevel / 2) * SKILL_MECHANIC_CONSTANTS.goblinCookSpeedStep;
  const goblinServerCount = Math.min(2, Math.ceil(goblinServerLevel / 2));
  const goblinServerAutoSeason = goblinServerLevel >= 2;
  const goblinServerVipPriority = goblinServerLevel >= 4;
  const goblinServerSpeedMult = getGoblinWaiterSpeedMult(goblinWaiterSpeedLevel);

  const basicCritChance = Math.min(
    0.75,
    basicCritLevel * SKILL_MECHANIC_CONSTANTS.basicCritChancePerLevel,
  );
  const basicCritMult =
    basicCritLevel > 0
      ? SKILL_MECHANIC_CONSTANTS.basicCritBaseMult +
        basicCritLevel * SKILL_MECHANIC_CONSTANTS.basicCritMultPerLevel
      : 1;

  const signatureBaseDamage = Math.max(1, Math.round(damageBase * allDamageCompoundMult));
  const damage = Math.max(
    1,
    Math.round(damageBase * allDamageCompoundMult * (1 + trophyBonuses.damageBonusPct)),
  );

  return {
    damage,
    signatureBaseDamage,
    basicCritChance,
    basicCritMult,
    eliteBossDamageMult: 1 + eliteBossDamageBonus,
    attackCooldownSec: Math.max(0.16, PLAYER_BASE_STATS.attackCooldownSec / (1 + attackSpeedBonus)),
    attackArcDeg: Math.min(350, attackArcDeg),
    attackRange,
    maxHp,
    moveSpeedMult: 1 + moveSpeedBonus,
    runDurationSec: Math.min(155, runDurationSec),
    portalTimeRefundSec,
    spawnDensityMult: 1 + Math.min(1.8, spawnDensityBonus),
    chestSpawnBonus,
    portalQuotaMult: Math.max(0.75, 1 - portalQuotaReduction),
    dishPriceMult: dishPriceCompoundMult * (1 + trophyBonuses.dishPriceBonusPct),
    seasoningUnlocked,
    greenGemMult: 1 + greenGemBonus,
    pickupRadius,
    ingredientDropBonus,
    spiceDropChanceBonus: spiceHarvestLevel * SKILL_MECHANIC_CONSTANTS.spiceKillDropBonusPerLevel,
    floorSpiceChanceBonus: spiceHarvestLevel * SKILL_MECHANIC_CONSTANTS.spiceFloorBonusPerLevel,
    vipSpawnChanceBonus: vipLoungeLevel * SKILL_MECHANIC_CONSTANTS.vipSpawnChanceBonusPerLevel,
    vipMaxPerDayBonus: Math.floor(vipLoungeLevel / 2),
    vipGoldMultBonus: vipLoungeLevel * SKILL_MECHANIC_CONSTANTS.vipGoldMultBonusPerLevel,
    cookSpeedMult: 1 + cookSpeedBonus + goblinCookSpeedBonus,
    serveSpeedMult: 1 + serveSpeedBonus,
    maxCustomerQueue: Math.min(10, 4 + Math.round(expressCartLevel * 0.75)),
    cauldronBatchSize: 1,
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
    goblinServerSpeedMult,
    goblinServerAutoSeason,
    goblinServerVipPriority,
    pressureLidLevel,
    rushUnlocked,
    harvestRushLevel,
    harvestRushDurationSec: rushUnlocked ? getCharcoalRushDurationSec(harvestRushLevel) : 0,
    emberCharcoalDropBonusChance: getEmberCharcoalDropBonusChance(emberProspectingLevel),
    unlockedSignatureSkills,
  };
}

export interface PurchaseSkillResult {
  readonly ok: boolean;
  readonly reason?: 'unknown' | 'maxed' | 'locked' | 'insufficient_funds';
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
   * Atomically validates prerequisites, max level, and 3-currency balance,
   * deducts cost, and increments skill level (anti-double-spend).
   */
  purchaseSkillNode(
    nodeId: string,
    skillLevels: Record<string, number>,
    currencies: Record<CurrencyType, number>,
    _lateUnlocked: boolean = true,
    _endgameUnlocked: boolean = true,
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
