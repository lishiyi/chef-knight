/**
 * Standalone Roguelite ("Hearth Trial" / 灶火试炼) session controller.
 *
 * Parallel to KitchenController and DungeonSessionController, delegated by GameEngine
 * whenever `scene === 'roguelite'`.
 *
 * Isolation guarantees:
 * - 100% of player combat stats come from `rogueliteStats.ts` (never mainline ProgressionSystem,
 *   trophies, skill tree, recipes, weapon mastery, or weapon unlock gates).
 * - Persists exclusively via `RogueliteSaveStore` (`chef_knight_roguelite_v1`);
 *   NEVER mutates mainline `SaveData` or calls mainline `SaveManager.save()`.
 * - Cleans up all temporary combat/summon/VFX entities and restores mainline weapon/stats on exit.
 */
import {
  BIOMES_BY_ID,
  DEFAULT_DUNGEON_DIFFICULTY,
  DEFAULT_WEAPON_ID,
  DUNGEON_DIFFICULTY_CONFIG,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  INGREDIENTS,
  type LayerDef,
  type LayerSpawnEntry,
  NEUTRAL_BLESSING_MODIFIERS,
  pickLocaleText,
  t,
} from '@/data';
import {
  type ChefArchetypeId,
  DEFAULT_CHEF_ARCHETYPE_ID,
  DEFAULT_ROGUELITE_COMBAT_STYLE,
  getRogueliteRangedWeaponProfile,
  getRogueliteShopItemDef,
  getRogueliteWaveConfig,
  getRogueliteWeaponCombatStyle,
  getRogueliteWeaponDef,
  getRogueliteWeaponModsForRun,
  getWeaponModDef,
  getWeaponModsForWeapon,
  isRogueliteWeaponId,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_RANGED_BASE_RANGE_PX,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteCombatStyle,
  type RogueliteDefeatCause,
  type RogueliteEquippedModule,
  type RogueliteLevelUpOption,
  type RogueliteMetaState,
  type RogueliteRarity,
  type RogueliteRunHistoryEntry,
  type RogueliteRunPhase,
  type RogueliteRunState,
  type RogueliteRunStats,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  type RogueliteWaveConfig,
  type RogueliteWeaponId,
  type WeaponModDef,
} from '@/data/roguelite';
import type {
  ActiveTrapEntity,
  EnemyEntity,
  EnemyProjectileEntity,
  LootDropEntity,
} from '@/game/core/DungeonEntities';
import type { EngineControllerContext } from '@/game/core/EngineTypes';
import {
  PLAYER_HURT_HAPTIC_PATTERN,
  SHIELD_BLOCK_HAPTIC_PATTERN,
  triggerGamepadRumble,
  triggerHaptic,
} from '@/game/core/Haptics';
import { getDungeonRoomLayout, type SceneLayout } from '@/game/core/SceneLayout';
import type {
  ActiveBossSnapshot,
  RogueliteColdSnapshot,
  RogueliteHotSnapshot,
} from '@/game/core/Snapshot';
import type { CombatStepCallbacks, RogueliteCombatContext } from '@/game/systems/CombatSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import type { ComputedStats } from '@/game/systems/ProgressionSystem';
import { applyDifficultyToTraps } from '@/game/systems/TrapSystem';
import {
  RogueliteAutoModuleSystem,
  type RogueliteGoblinSummonEntity,
} from './RogueliteAutoModuleSystem';
import {
  createEmptyRogueliteRunStats,
  ROGUELITE_SAVE_SCHEMA_VERSION,
  RogueliteSaveStore,
  sanitizeRogueliteRunStats,
} from './RogueliteSaveStore';
import {
  type BossKillRewardRoll,
  buyShopOffer,
  computeLeftoverBountyPayout,
  computeLevelUpRerollCost,
  computeRerollCost,
  generateShopOffers,
  mergeTwoModules,
  ROGUELITE_LEFTOVER_BOUNTY_BASE_MULT,
  ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT,
  rollBossKillReward,
  rollShopRarity,
  sellEquippedModule,
  toggleShopSlotLock,
} from './rogueliteShopLogic';
import {
  computeRogueliteStats,
  computeRogueliteStatsFromRun,
  ROGUELITE_BASE_STATS,
  ROGUELITE_STAT_CAPS,
  type RogueliteComputedStats,
} from './rogueliteStats';

export const ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS = 0.04;
export const ROGUELITE_LEVEL_WEAPON_DAMAGE_BONUS = 0.09;

export function computeRogueliteLevelWeaponMult(level: number): number {
  return 1 + Math.max(0, level - 1) * ROGUELITE_LEVEL_WEAPON_DAMAGE_BONUS;
}
export const ROGUELITE_NORMAL_WAVE_MISSING_HP_HEAL_RATIO = 1.0;
export const ROGUELITE_BOSS_WAVE_MAX_HP_HEAL_RATIO = 1.0;
export const ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO = 0.2;
export const ROGUELITE_CHRONO_PURGE_SHIELD_RATIO = 0.08;
export const ROGUELITE_BURN_ON_CRIT_CD_SHAVE_BASE_SEC = 0.12;
export const ROGUELITE_BURN_ON_CRIT_CD_SHAVE_STACK_SEC = 0.04;
export const ROGUELITE_LEVELUP_CHOICE_COUNT = 3;
export const ROGUELITE_BOSS_LEVELUP_LUCK_BONUS = 20;
export const ROGUELITE_SPATULA_CLEAR_MAX_GOLD_PER_WAVE = 6;
export const ROGUELITE_TIER_HP_WEIGHT: Readonly<Record<1 | 2 | 3, number>> = {
  1: 0.78,
  2: 1.45,
  3: 2.35,
};
export const ROGUELITE_ELITE_HP_MULT = 2.8;
export const ROGUELITE_TIER_XP_WEIGHT: Readonly<Record<1 | 2 | 3, number>> = {
  1: 0.8,
  2: 1.3,
  3: 1.9,
};
export const ROGUELITE_ELITE_XP_MULT = 2.2;
export const ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT = 0.3;
export const ROGUELITE_TIP_JAR_INTEREST_RATE = 0.08;
export const ROGUELITE_TIP_JAR_INTEREST_CAP_PER_STACK = 20;
export const ROGUELITE_TIER_CONTACT_DAMAGE: Readonly<Record<1 | 2 | 3, number>> = {
  1: 6,
  2: 8,
  3: 10,
};
export const ROGUELITE_ELITE_CONTACT_DAMAGE = 14;
export const ROGUELITE_BOSS_BASE_CONTACT_DAMAGE = 12;

/**
 * Per-wave soft cap on non-boss (normal + elite) kill gold drops.
 * Once reached within a wave, subsequent non-boss gold drops are multiplied by
 * `ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT` (XP drops remain 100% unaffected).
 */
export function computeWaveKillGoldSoftCap(wave: Pick<RogueliteWaveConfig, 'waveNumber'>): number {
  return Math.round(42 + wave.waveNumber * 14.5 + Math.max(0, wave.waveNumber - 10) * 10);
}

/** Computes standalone Roguelite enemy HP decoupled from mainline def.maxHp. */
export function computeRogueliteEnemyHp(
  wave: RogueliteWaveConfig,
  tierInBiome: 1 | 2 | 3,
  isElite: boolean,
): number {
  const tierWeight = ROGUELITE_TIER_HP_WEIGHT[tierInBiome] ?? 1.0;
  return Math.max(
    4,
    Math.round(wave.normalEnemyBaseHp * tierWeight * (isElite ? ROGUELITE_ELITE_HP_MULT : 1)),
  );
}

/** Computes standalone Roguelite enemy XP differentiated by biome tier and calibrated elite multiplier. */
export function computeRogueliteEnemyXp(
  wave: Pick<RogueliteWaveConfig, 'stageIndex'>,
  tierInBiome: 1 | 2 | 3,
  isElite: boolean,
  isBoss = false,
): number {
  if (isBoss) {
    return 30 + wave.stageIndex * 5;
  }
  const baseStageXp = 2.3 + wave.stageIndex * 0.58;
  const normalXp = Math.max(
    2,
    Math.round(baseStageXp * (ROGUELITE_TIER_XP_WEIGHT[tierInBiome] ?? 1.0)),
  );
  if (isElite) {
    return Math.max(normalXp + 2, Math.round(normalXp * ROGUELITE_ELITE_XP_MULT));
  }
  return normalXp;
}

export interface BossSpeedKillBonus {
  readonly bonusGold: number;
  readonly bonusXp: number;
  readonly remainingSec: number;
}

/**
 * Computes extra Umami Gold and XP rewarded for slaying a stage Boss before the wave timer expires.
 * Strongly incentivizes fast Boss execution over stalling to farm normal adds.
 */
export function computeBossSpeedKillBonus(
  wave: RogueliteWaveConfig,
  timeRemainingSec: number,
): BossSpeedKillBonus {
  if (!wave.isBossWave || !Number.isFinite(timeRemainingSec) || timeRemainingSec <= 0) {
    return { bonusGold: 0, bonusXp: 0, remainingSec: 0 };
  }
  const remainRatio = Math.max(0, Math.min(1, timeRemainingSec / Math.max(1, wave.durationSec)));
  const bonusGold = Math.round(wave.bossKillBonusGold * remainRatio * 0.85);
  const bonusXp = Math.round(computeRogueliteEnemyXp(wave, 3, false, true) * remainRatio * 0.7);
  return {
    bonusGold,
    bonusXp,
    remainingSec: Math.round(Math.min(wave.durationSec, timeRemainingSec) * 10) / 10,
  };
}

/**
 * v1.2-C: Passive contact damage is strictly 0 for all Roguelite enemies (normal, split children,
 * elites, and bosses). Only active telegraphed attacks, projectiles, traps, and Boss skills deal damage.
 */
export function computeRogueliteEnemyContactDamage(
  _wave: RogueliteWaveConfig,
  _tierInBiome: 1 | 2 | 3,
  _isElite: boolean,
  _mainlineContactDamage: number,
): number {
  return 0;
}

/**
 * Resolves the biome layer pool for a Roguelite wave:
 * - Floor 1 -> layers[1] (tier 1 + tier 2)
 * - Floor 2 -> layers[2] (tier 1 + tier 2 + tier 3)
 * - Floor 3 -> layers[3] (all 3 tiers, higher mid/high weights)
 */
export function getRogueliteWaveSpawnLayer(wave: RogueliteWaveConfig): LayerDef | undefined {
  const biome = BIOMES_BY_ID.get(wave.biomeId);
  if (!biome) return undefined;
  return biome.layers[Math.min(biome.layers.length - 1, wave.floorIndex)];
}

/** Weighted random draw from a layer spawn pool using `entry.weight`. */
export function pickWeightedSpawnEntry(
  pool: readonly LayerSpawnEntry[],
  rng: () => number = Math.random,
): LayerSpawnEntry | undefined {
  if (pool.length === 0) return undefined;
  let totalWeight = 0;
  for (const entry of pool) {
    totalWeight += Math.max(0, entry.weight);
  }
  if (totalWeight <= 0) {
    return pool[0];
  }
  let roll = Math.max(0, Math.min(0.999999, rng())) * totalWeight;
  for (const entry of pool) {
    roll -= Math.max(0, entry.weight);
    if (roll <= 0) {
      return entry;
    }
  }
  return pool[pool.length - 1];
}

interface MutableRogueliteRunStats {
  totalCombatSec: number;
  eliteKills: number;
  weaponDamage: number;
  moduleDamage: number;
  totalGoldEarned: number;
  totalGoldSpent: number;
  totalHitsTaken: number;
  totalDodges: number;
  totalHealing: number;
  fastestBossKillSec: number | null;
  bossSpeedBonusGold: number;
  defeatCause?: RogueliteDefeatCause;
}

function toMutableRunStats(stats: RogueliteRunStats): MutableRogueliteRunStats {
  return {
    totalCombatSec: stats.totalCombatSec,
    eliteKills: stats.eliteKills,
    weaponDamage: stats.weaponDamage,
    moduleDamage: stats.moduleDamage,
    totalGoldEarned: stats.totalGoldEarned,
    totalGoldSpent: stats.totalGoldSpent,
    totalHitsTaken: stats.totalHitsTaken,
    totalDodges: stats.totalDodges,
    totalHealing: stats.totalHealing,
    fastestBossKillSec: stats.fastestBossKillSec,
    bossSpeedBonusGold: stats.bossSpeedBonusGold,
    ...(stats.defeatCause !== undefined ? { defeatCause: stats.defeatCause } : {}),
  };
}

interface MutableRogueliteRunState {
  runId: string;
  version: number;
  startedAtIso: string;
  updatedAtIso: string;
  archetypeId: ChefArchetypeId;
  weaponId: RogueliteWeaponId;
  combatStyle: RogueliteCombatStyle;
  currentWave: number;
  phase: RogueliteRunPhase;
  level: number;
  xp: number;
  gold: number;
  leftoverBountyPool: number;
  currentHp: number;
  rerollCountThisShop: number;
  levelUpStatDeltas: RogueliteStatDelta[];
  ownedItems: Record<string, number>;
  equippedModules: RogueliteEquippedModule[];
  weaponModIds: string[];
  shopOffers: RogueliteShopOffer[];
  totalKills: number;
  bossesSlain: number;
  score: number;
  bossesSinceLastMythic: number;
  runStats: MutableRogueliteRunStats;
}

interface LevelUpTemplate {
  readonly key: string;
  readonly icon: string;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly buildDelta: (mult: number) => RogueliteStatDelta;
  readonly formatDescZh: (delta: RogueliteStatDelta) => string;
  readonly formatDescEn: (delta: RogueliteStatDelta) => string;
  /** Returns true when this stat has already reached its hard upper cap and further upgrades have no combat effect. */
  readonly isCapped?: (stats: RogueliteComputedStats) => boolean;
}

const STAT_CAP_EPS = 1e-6;

export const RARITY_STAT_MULT: Readonly<Record<RogueliteRarity, number>> = {
  common: 1.0,
  uncommon: 1.3,
  rare: 1.65,
  epic: 2.05,
  mythic: 2.5,
};

const LEVEL_UP_TEMPLATES: readonly LevelUpTemplate[] = [
  {
    key: 'max_hp',
    icon: '❤️',
    titleZh: '强健体魄',
    titleEn: 'Hearty Constitution',
    buildDelta: (m) => ({ maxHp: Math.round(10 * m) }),
    formatDescZh: (d) => `最大生命 +${d.maxHp ?? 0}`,
    formatDescEn: (d) => `Max HP +${d.maxHp ?? 0}`,
  },
  {
    key: 'flat_damage',
    icon: '🗡️',
    titleZh: '精钢利刃',
    titleEn: 'Forged Edge',
    buildDelta: (m) => ({ flatDamage: Math.max(1, Math.round(2 * m)) }),
    formatDescZh: (d) => `基础伤害 +${d.flatDamage ?? 0}`,
    formatDescEn: (d) => `Flat Damage +${d.flatDamage ?? 0}`,
  },
  {
    key: 'damage',
    icon: '🔥',
    titleZh: '旺火增伤',
    titleEn: 'Blazing Force',
    buildDelta: (m) => ({ damagePct: Math.round(8 * m) / 100 }),
    formatDescZh: (d) => `全伤害 +${Math.round((d.damagePct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Damage +${Math.round((d.damagePct ?? 0) * 100)}%`,
  },
  {
    key: 'attack_speed',
    icon: '⚡',
    titleZh: '疾风颠勺',
    titleEn: 'Swift Stir-Fry',
    buildDelta: (m) => ({ attackSpeedPct: Math.round(7 * m) / 100 }),
    formatDescZh: (d) => `攻击速度 +${Math.round((d.attackSpeedPct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Attack Speed +${Math.round((d.attackSpeedPct ?? 0) * 100)}%`,
    isCapped: (s) => s.attackSpeedMult >= ROGUELITE_STAT_CAPS.maxAttackSpeedMult - STAT_CAP_EPS,
  },
  {
    key: 'crit_chance',
    icon: '🎯',
    titleZh: '精准切配',
    titleEn: 'Precision Cut',
    buildDelta: (m) => ({ critChancePct: Math.round(4 * m) / 100 }),
    formatDescZh: (d) => `暴击率 +${Math.round((d.critChancePct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Crit Chance +${Math.round((d.critChancePct ?? 0) * 100)}%`,
    isCapped: (s) => s.critChancePct >= ROGUELITE_STAT_CAPS.maxCritChancePct - STAT_CAP_EPS,
  },
  {
    key: 'crit_damage',
    icon: '💥',
    titleZh: '爆香会心',
    titleEn: 'Searing Crit',
    buildDelta: (m) => ({ critDamagePct: Math.round(12 * m) / 100 }),
    formatDescZh: (d) => `暴击伤害 +${Math.round((d.critDamagePct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Crit Damage +${Math.round((d.critDamagePct ?? 0) * 100)}%`,
    isCapped: (s) => s.critDamageMult >= ROGUELITE_STAT_CAPS.maxCritDamageMult - STAT_CAP_EPS,
  },
  {
    key: 'armor',
    icon: '🛡️',
    titleZh: '铁锅护体',
    titleEn: 'Ironclad Apron',
    buildDelta: (m) => ({ armor: Math.max(1, Math.round(1.3 * m)) }),
    formatDescZh: (d) => `护甲 +${d.armor ?? 0}`,
    formatDescEn: (d) => `Armor +${d.armor ?? 0}`,
    isCapped: (s) => s.armorDamageReduction >= ROGUELITE_STAT_CAPS.maxArmorReduction - STAT_CAP_EPS,
  },
  {
    key: 'dodge',
    icon: '💨',
    titleZh: '灵巧身法',
    titleEn: 'Nimble Footwork',
    buildDelta: (m) => ({ dodgePct: Math.round(3 * m) / 100 }),
    formatDescZh: (d) => `闪避率 +${Math.round((d.dodgePct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Dodge +${Math.round((d.dodgePct ?? 0) * 100)}%`,
    isCapped: (s) => s.dodgePct >= ROGUELITE_STAT_CAPS.maxDodgePct - STAT_CAP_EPS,
  },
  {
    key: 'regen',
    icon: '🍲',
    titleZh: '暖汤回气',
    titleEn: 'Warm Broth Regen',
    buildDelta: (m) => ({ hpRegenPerSec: Math.round(5 * m) / 10 }),
    formatDescZh: (d) => `生命回复 +${d.hpRegenPerSec ?? 0}/秒`,
    formatDescEn: (d) => `HP Regen +${d.hpRegenPerSec ?? 0}/s`,
  },
  {
    key: 'lifesteal',
    icon: '🍷',
    titleZh: '鲜味汲取',
    titleEn: 'Umami Siphon',
    buildDelta: (m) => ({ lifestealPct: Math.round(2 * m) / 100 }),
    formatDescZh: (d) => `攻击吸血 +${Math.round((d.lifestealPct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Lifesteal +${Math.round((d.lifestealPct ?? 0) * 100)}%`,
    isCapped: (s) => s.lifestealPct >= ROGUELITE_STAT_CAPS.maxLifestealPct - STAT_CAP_EPS,
  },
  {
    key: 'move_speed',
    icon: '👟',
    titleZh: '踏风步履',
    titleEn: 'Kitchen Dash',
    buildDelta: (m) => ({ moveSpeedPct: Math.round(5 * m) / 100 }),
    formatDescZh: (d) => `移动速度 +${Math.round((d.moveSpeedPct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Move Speed +${Math.round((d.moveSpeedPct ?? 0) * 100)}%`,
    isCapped: (s) => s.moveSpeedMult >= ROGUELITE_STAT_CAPS.maxMoveSpeedMult - STAT_CAP_EPS,
  },
  {
    key: 'skill_cd',
    icon: '⏱️',
    titleZh: '猛火快灶',
    titleEn: 'Rapid Hearth',
    buildDelta: (m) => ({ skillCooldownPct: Math.round(4 * m) / 100 }),
    formatDescZh: (d) => `模块冷却缩减 +${Math.round((d.skillCooldownPct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Module CDR +${Math.round((d.skillCooldownPct ?? 0) * 100)}%`,
    isCapped: (s) => s.skillCooldownPct >= ROGUELITE_STAT_CAPS.maxSkillCooldownPct - STAT_CAP_EPS,
  },
  {
    key: 'summon_power',
    icon: '📯',
    titleZh: '帮厨特训',
    titleEn: 'Sous-Chef Mastery',
    buildDelta: (m) => ({ summonPowerPct: Math.round(8 * m) / 100 }),
    formatDescZh: (d) => `副手与召唤威力 +${Math.round((d.summonPowerPct ?? 0) * 100)}%`,
    formatDescEn: (d) => `Module & Summon Power +${Math.round((d.summonPowerPct ?? 0) * 100)}%`,
  },
  {
    key: 'luck',
    icon: '🍀',
    titleZh: '吉星高照',
    titleEn: 'Chef Fortune',
    buildDelta: (m) => ({ luck: Math.round(5 * m) }),
    formatDescZh: (d) => `幸运 +${d.luck ?? 0}`,
    formatDescEn: (d) => `Luck +${d.luck ?? 0}`,
  },
];

export function computeRogueliteXpForNextLevel(level: number): number {
  const safeLv = Math.max(1, Math.floor(level));
  return Math.round(24 + (safeLv - 1) * 21 + (safeLv - 1) ** 1.65 * 6.8);
}

/**
 * Builds a pure, mainline-isolated `ComputedStats` adapter from Roguelite stats.
 * Zero mainline skill tree, trophy, curio, recipe, or signature unlocks leak in.
 */
export function buildRogueliteComputedStats(
  rlStats: RogueliteComputedStats,
  emptyModuleSlots: number,
  level = 1,
  combatStyle: RogueliteCombatStyle = DEFAULT_ROGUELITE_COMBAT_STYLE,
  weaponId: RogueliteWeaponId = DEFAULT_WEAPON_ID,
): ComputedStats {
  const emptyBonusMult =
    1 + Math.max(0, emptyModuleSlots) * ROGUELITE_EMPTY_SLOT_WEAPON_DAMAGE_BONUS;
  const levelWeaponMult = computeRogueliteLevelWeaponMult(level);
  const effectiveDamage = Math.max(
    1,
    Math.round(rlStats.finalDamage * emptyBonusMult * levelWeaponMult),
  );
  const attackCooldownSec = Math.max(0.08, 1 / Math.max(0.2, rlStats.attackSpeed));
  let attackRange = Math.round(rlStats.attackRange);
  if (combatStyle === 'ranged') {
    const profile = getRogueliteRangedWeaponProfile(weaponId);
    const weaponDef = getRogueliteWeaponDef(weaponId);
    const targetRangedRange = Math.round(
      ROGUELITE_RANGED_BASE_RANGE_PX * rlStats.attackRangeMult * profile.rangeMult,
    );
    // Compensate for melee weapon.rangeDeltaPx added inside computeEffectivePlayerCombatStats
    attackRange = Math.max(120, targetRangedRange - weaponDef.rangeDeltaPx);
  }
  return {
    damage: effectiveDamage,
    signatureBaseDamage: Math.max(1, Math.round(rlStats.finalDamage)),
    basicCritChance: rlStats.critChancePct,
    basicCritMult: rlStats.critDamageMult,
    eliteBossDamageMult: 1,
    attackCooldownSec,
    attackArcDeg: ROGUELITE_BASE_STATS.attackArcDeg,
    attackRange,
    maxHp: rlStats.maxHp,
    moveSpeedMult: rlStats.moveSpeedMult,
    runDurationSec: 60,
    portalTimeRefundSec: 0,
    spawnDensityMult: 1,
    chestSpawnBonus: 0,
    portalQuotaMult: 1,
    dishPriceMult: 1,
    seasoningUnlocked: false,
    greenGemMult: 1,
    pickupRadius: Math.round(rlStats.pickupRadius),
    ingredientDropBonus: 0,
    spiceDropChanceBonus: 0,
    floorSpiceChanceBonus: 0,
    vipSpawnChanceBonus: 0,
    vipMaxPerDayBonus: 0,
    vipGoldMultBonus: 0,
    cookSpeedMult: 1,
    serveSpeedMult: 1,
    maxCustomerQueue: 0,
    cauldronBatchSize: 1,
    cauldronBonusDishChance: 0,
    signaturePowerMult: rlStats.summonPowerMult,
    signatureCooldownMult: rlStats.skillCooldownMult,
    signatureMasteryLevel: 0,
    lightningArcsLevel: 0,
    rollingTurboLevel: 0,
    hammerQuakeLevel: 0,
    spatulaStormLevel: 0,
    goldenHourLevel: 0,
    masterSpiceLevel: 0,
    goblinCookCount: 0,
    goblinServerCount: 0,
    goblinServerSpeedMult: 1,
    goblinServerAutoSeason: false,
    goblinServerVipPriority: false,
    pressureLidLevel: 0,
    rushUnlocked: false,
    harvestRushLevel: 0,
    harvestRushDurationSec: 0,
    emberCharcoalDropBonusChance: 0,
    unlockedSignatureSkills: [],
  };
}

/** Builds a wave-scaled difficulty config for traps, elites & boss bullet density without mutating mainline presets. */
function buildWaveDifficultyConfig(
  wave: RogueliteWaveConfig,
  rlStats: RogueliteComputedStats,
): DungeonDifficultyConfig {
  const base = DUNGEON_DIFFICULTY_CONFIG.spicy;
  const trapFreqFactor = Math.max(0.55, Math.min(1.25, 1 / Math.max(0.5, wave.trapDensityMult)));
  return {
    ...base,
    playerIframesMult: 0.6,
    playerIframesMinSec: 0.4,
    eliteAttackEnabled: true,
    eliteAttackDamage: 16,
    eliteShotSpeed: Math.min(365, Math.round(270 + wave.stageIndex * 12)),
    trapCooldownMult: trapFreqFactor,
    trapCooldownMinSec: 0.75,
    trapStaggeredPhase: true,
    trapBurstProjectilesEnabled: false,
    trapBurstDamage: 0,
    trapBurstCountEarly: Math.max(2, Math.round(4 * wave.bulletDensityMult)),
    trapBurstCountLate: Math.max(3, Math.round(6 * wave.bulletDensityMult)),
    trapBurstSewerCount: 3,
    trapBurstSpeedEarly: 215,
    trapBurstSpeedLate: 255,
    trapBurstSewerSpeed: 215,
    trapBurstGlobalCooldownSec: Math.max(0.45, 1.15 - wave.stageIndex * 0.08),
    trapBurstMaxRoomProjectiles: Math.min(58, Math.round(22 + wave.waveNumber * 1.5)),
    bossMoveSpeedMult: Math.min(1.35, 1 + (wave.stageIndex - 1) * 0.04),
    bossCooldownMult: Math.max(0.65, 1 - (wave.stageIndex - 1) * 0.04),
    bossProjectileCountMult: Math.max(1.15, wave.bulletDensityMult * 1.1),
    bossProjectileVolleyCap: Math.min(24, Math.max(10, Math.round(11 + wave.stageIndex * 1.6))),
    bossPhase1ProjectileSpeedMult: 1.15 * rlStats.enemyBulletSpeedMult,
    bossPhase2Enabled: wave.stageIndex >= 3,
    bossPhase2ProjectileSpeedMult: 1.28 * rlStats.enemyBulletSpeedMult,
    bossPhase2ProjectileVolleyCap: Math.min(
      28,
      Math.max(12, Math.round(14 + wave.stageIndex * 1.8)),
    ),
  };
}

export const ROGUELITE_WAVE_CLEAR_SETTLE_SEC = 1.15;
export const ROGUELITE_BOSS_VICTORY_SLOWMO_SEC = 0.65;
export const ROGUELITE_BOSS_VICTORY_CHEST_FORCE_COLLECT_SEC = 1.1;
export const ROGUELITE_BOSS_VICTORY_VACUUM_START_SEC = 0.45;
export const ROGUELITE_BOSS_VICTORY_CHEST_POP_SEC = 0.48;
export const ROGUELITE_BOSS_VICTORY_CHEST_EARLY_PICKUP_SEC = 0.22;
export const ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC = 2.2;
export const ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC = 0.6;
/** Worst-case total ceiling: 1.1s force-collect + 2.2s full reward card hold. */
export const ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC = 3.3;
export const ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD = 25;

export type RogueliteBossRewardChestPhase = 'pop' | 'magnet' | 'collected';

/** Transient celebratory treasure chest dropped when slaying a Roguelite Boss early (never persisted). */
export interface RogueliteBossRewardChest {
  readonly x: number;
  readonly y: number;
  readonly zHeight: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  /** Reward category: standard/mythic item or Mythic weapon modification. */
  readonly rewardKind: 'item' | 'weapon_mod';
  /** Free reward item ID, or null when weaponModId is set or all shop items reached maxStacks. */
  readonly itemId: string | null;
  /** Free Mythic weapon modification ID when rewardKind === 'weapon_mod', else null. */
  readonly weaponModId: string | null;
  /** Fallback Umami Gold granted when both itemId and weaponModId are null. */
  readonly fallbackGold: number;
  readonly rarity: RogueliteRarity;
  readonly phase: RogueliteBossRewardChestPhase;
  readonly ageSec: number;
}

interface MutableRogueliteBossRewardChest {
  x: number;
  y: number;
  zHeight: number;
  vx: number;
  vy: number;
  vz: number;
  readonly rewardKind: 'item' | 'weapon_mod';
  readonly itemId: string | null;
  readonly weaponModId: string | null;
  readonly fallbackGold: number;
  readonly rarity: RogueliteRarity;
  phase: RogueliteBossRewardChestPhase;
  ageSec: number;
}

/** Rarity VFX colors strictly avoiding red/crimson (visual semantic guardrail). */
const BOSS_CHEST_RARITY_VFX_COLOR: Readonly<Record<RogueliteRarity, string>> = {
  common: '#fde68a',
  uncommon: '#34d399',
  rare: '#38bdf8',
  epic: '#fbbf24',
  mythic: '#f0abfc',
};

const DEFAULT_ROGUELITE_STATS: RogueliteComputedStats = computeRogueliteStats({});

export const IDLE_ROGUELITE_HOT_SNAPSHOT: RogueliteHotSnapshot = Object.freeze({
  active: false,
  waveTimeRemainingSec: 0,
  waveDurationSec: 0,
  hp: ROGUELITE_BASE_STATS.maxHp,
  maxHp: ROGUELITE_BASE_STATS.maxHp,
  shieldHp: 0,
  gold: 0,
  leftoverBountyPool: 0,
  level: 1,
  xp: 0,
  xpToNextLevel: computeRogueliteXpForNextLevel(1),
  xpRatio: 0,
  waveKills: 0,
  activeEnemyCount: 0,
  activeBoss: null,
  waveClearActive: false,
  bossVictoryActive: false,
  bossVictoryRewardItemId: null,
  bossVictoryRewardWeaponModId: null,
  bossVictoryRewardCollected: false,
  bossVictoryFallbackGold: 0,
  bossVictoryHoldProgress: 0,
  bossVictorySpeedBonusGold: 0,
  bossVictorySpeedBonusXp: 0,
  bossVictorySpeedBonusSec: 0,
  moduleCooldowns: Object.freeze([]),
});

export interface RogueliteWaveTelemetry {
  readonly enemyBulletsFired: number;
  readonly enemyBulletsParried: number;
  readonly enemyBulletsCleared: number;
  readonly playerHitsTaken: number;
  readonly playerDodges: number;
  readonly hpHealedBySoupAura: number;
  readonly hpHealedByLifesteal: number;
  readonly hpHealedByRegen: number;
  readonly eliteKills: number;
  readonly goldEarnedInCombat: number;
  readonly killGoldDropped: number;
  readonly killGoldCollected: number;
  readonly bountyPoolPayout: number;
  readonly normalEnemyAliveTimeSumSec: number;
  readonly normalEnemyKilledCount: number;
  readonly bossKillElapsedSec: number | null;
  readonly weaponDamage: number;
  readonly moduleDamage: number;
}

interface MutableRogueliteWaveTelemetry {
  enemyBulletsFired: number;
  enemyBulletsParried: number;
  enemyBulletsCleared: number;
  playerHitsTaken: number;
  playerDodges: number;
  hpHealedBySoupAura: number;
  hpHealedByLifesteal: number;
  hpHealedByRegen: number;
  eliteKills: number;
  goldEarnedInCombat: number;
  killGoldDropped: number;
  killGoldCollected: number;
  bountyPoolPayout: number;
  normalEnemyAliveTimeSumSec: number;
  normalEnemyKilledCount: number;
  bossKillElapsedSec: number | null;
  weaponDamage: number;
  moduleDamage: number;
}

function createEmptyWaveTelemetry(): MutableRogueliteWaveTelemetry {
  return {
    enemyBulletsFired: 0,
    enemyBulletsParried: 0,
    enemyBulletsCleared: 0,
    playerHitsTaken: 0,
    playerDodges: 0,
    hpHealedBySoupAura: 0,
    hpHealedByLifesteal: 0,
    hpHealedByRegen: 0,
    eliteKills: 0,
    goldEarnedInCombat: 0,
    killGoldDropped: 0,
    killGoldCollected: 0,
    bountyPoolPayout: 0,
    normalEnemyAliveTimeSumSec: 0,
    normalEnemyKilledCount: 0,
    bossKillElapsedSec: null,
    weaponDamage: 0,
    moduleDamage: 0,
  };
}

export interface RogueliteArenaObservation {
  readonly player: Readonly<PlayerSpatialState>;
  readonly layout: SceneLayout;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: readonly EnemyProjectileEntity[];
  readonly traps: readonly ActiveTrapEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly goblinSummons: readonly RogueliteGoblinSummonEntity[];
  readonly combatStyle: RogueliteCombatStyle;
  readonly attackRange: number;
  readonly moveSpeed: number;
  readonly hp: number;
  readonly maxHp: number;
}

export class RogueliteSessionController {
  readonly autoModuleSystem = new RogueliteAutoModuleSystem();
  readonly saveStore: RogueliteSaveStore;

  private run: MutableRogueliteRunState | null = null;
  private cachedStats: RogueliteComputedStats = DEFAULT_ROGUELITE_STATS;
  private cachedMeta: RogueliteMetaState;
  private cachedHistory: readonly RogueliteRunHistoryEntry[];
  private cachedHasResumableRun = false;

  // Wave-local transient simulation state
  private waveTimeRemainingSec = 0;
  private waveDurationSec = 0;
  private waveElapsedSec = 0;
  private lastParryReflectSfxSec = -1;
  private waveKills = 0;
  private waveSpatulaClearGoldEarned = 0;
  private waveNonBossKillGoldDropped = 0;
  private spawnTimerSec = 0;
  private elitesSpawnedThisWave = 0;
  private shieldHp = 0;
  private reviveUsedThisWave = false;
  private phoenixAegisUsedThisWave = false;
  private regenCarry = 0;
  private bossKilledEarly = false;
  private lastBossRewardItemId: string | null = null;
  private lastLowTimeTickInt = -1;
  private moduleInstanceSeq = 0;

  // Transient wave-clear celebration state (never persisted to RogueliteSaveStore)
  private waveClearSettleActive = false;
  private waveClearSettleTimerSec = 0;
  private waveClearAudioPlayed = false;

  // Transient Boss victory celebration state (never persisted to RogueliteSaveStore)
  private bossVictorySettleActive = false;
  private bossVictoryElapsedSec = 0;
  private bossVictorySettleTimerSec = 0;
  private bossVictoryPostCollectElapsedSec = 0;
  private bossRewardChest: MutableRogueliteBossRewardChest | null = null;
  private bossRewardCollected = false;
  private bossVictoryRevealedItemId: string | null = null;
  private bossVictoryRevealedWeaponModId: string | null = null;
  private bossVictoryFallbackGold = 0;
  private bossVictorySpeedBonusGold = 0;
  private bossVictorySpeedBonusXp = 0;
  private bossVictorySpeedBonusSec = 0;
  private bossVictoryAudioPlayed = false;
  private bossChestTrailTimerSec = 0;
  private bossChestBounced = false;

  // Wave-local read-only telemetry (never persisted, never bumps coldRevision)
  private waveTelemetry: MutableRogueliteWaveTelemetry = createEmptyWaveTelemetry();
  private waveTelemetryMerged = false;
  private lastDamageSource: RogueliteDefeatCause | undefined = undefined;
  private readonly seenEnemyProjectileIds = new Set<string>();
  private readonly normalEnemySpawnTimeSec = new Map<string, number>();

  // Post-wave pick queues
  private pendingLevelUps = 0;
  private pendingLevelUpChoices: RogueliteLevelUpOption[] = [];
  private levelUpRerollCount = 0;
  private levelUpBossLuckBonus = 0;
  private pendingWeaponModChoices: WeaponModDef[] = [];

  // Cold snapshot caching
  private coldRevision = 1;
  private cachedColdRevision = -1;
  private cachedColdSnapshot: RogueliteColdSnapshot | null = null;
  private shopMusicDelayTimer: ReturnType<typeof setTimeout> | null = null;

  // Routine haptic cooldown timestamps (ms) to prevent continuous buzzing
  private readonly lastRoutineHapticMs: Record<
    'shield_block' | 'hammer' | 'impact' | 'ranged_fire' | 'ranged_hit',
    number
  > = {
    shield_block: -Infinity,
    hammer: -Infinity,
    impact: -Infinity,
    ranged_fire: -Infinity,
    ranged_hit: -Infinity,
  };

  constructor(
    private readonly ctx: EngineControllerContext,
    saveStore: RogueliteSaveStore = new RogueliteSaveStore(),
  ) {
    this.saveStore = saveStore;
    const loaded = this.saveStore.load();
    this.cachedMeta = loaded.meta;
    this.cachedHistory = loaded.history;
    this.cachedHasResumableRun = Boolean(
      loaded.activeRun &&
        loaded.activeRun.phase !== 'victory' &&
        loaded.activeRun.phase !== 'defeat',
    );
  }

  private clearShopMusicDelayTimer(): void {
    if (this.shopMusicDelayTimer !== null) {
      clearTimeout(this.shopMusicDelayTimer);
      this.shopMusicDelayTimer = null;
    }
  }

  private resetRoutineHapticThrottles(): void {
    this.lastRoutineHapticMs.shield_block = -Infinity;
    this.lastRoutineHapticMs.hammer = -Infinity;
    this.lastRoutineHapticMs.impact = -Infinity;
    this.lastRoutineHapticMs.ranged_fire = -Infinity;
    this.lastRoutineHapticMs.ranged_hit = -Infinity;
  }

  private tryConsumeRoutineHaptic(
    channel: 'shield_block' | 'hammer' | 'impact' | 'ranged_fire' | 'ranged_hit',
    cooldownMs: number,
  ): boolean {
    if (!this.ctx.saveData.settings.hapticsEnabled) return false;
    const now = Date.now();
    if (now - this.lastRoutineHapticMs[channel] < cooldownMs) {
      return false;
    }
    this.lastRoutineHapticMs[channel] = now;
    return true;
  }

  private triggerThrottledShieldBlockHaptic(): void {
    if (this.tryConsumeRoutineHaptic('shield_block', 120)) {
      triggerHaptic(SHIELD_BLOCK_HAPTIC_PATTERN, this.ctx.saveData.settings.hapticsEnabled);
    }
  }

  private triggerThrottledImpactHaptic(): void {
    if (this.tryConsumeRoutineHaptic('impact', 180)) {
      triggerGamepadRumble(42, 0.18, 0.38, this.ctx.saveData.settings.hapticsEnabled);
    }
  }

  private triggerThrottledRangedFireHaptic(weaponId: RogueliteWeaponId): void {
    if (!this.tryConsumeRoutineHaptic('ranged_fire', 120)) return;
    const isHeavySniper = weaponId === 'frost_spit_carbine';
    if (isHeavySniper) {
      triggerGamepadRumble(42, 0.14, 0.3, this.ctx.saveData.settings.hapticsEnabled);
    } else {
      triggerGamepadRumble(35, 0.06, 0.22, this.ctx.saveData.settings.hapticsEnabled);
    }
  }

  private triggerThrottledRangedHitHaptic(isCrit: boolean): void {
    if (isCrit) return;
    if (this.tryConsumeRoutineHaptic('ranged_hit', 150)) {
      triggerGamepadRumble(38, 0.1, 0.28, this.ctx.saveData.settings.hapticsEnabled);
    }
  }

  private resetWaveClearState(): void {
    this.waveClearSettleActive = false;
    this.waveClearSettleTimerSec = 0;
    this.waveClearAudioPlayed = false;
  }

  private resetBossVictoryState(): void {
    this.bossVictorySettleActive = false;
    this.bossVictoryElapsedSec = 0;
    this.bossVictorySettleTimerSec = 0;
    this.bossVictoryPostCollectElapsedSec = 0;
    this.bossRewardChest = null;
    this.bossRewardCollected = false;
    this.bossVictoryRevealedItemId = null;
    this.bossVictoryRevealedWeaponModId = null;
    this.bossVictoryFallbackGold = 0;
    this.bossVictorySpeedBonusGold = 0;
    this.bossVictorySpeedBonusXp = 0;
    this.bossVictorySpeedBonusSec = 0;
    this.bossVictoryAudioPlayed = false;
    this.bossChestTrailTimerSec = 0;
    this.bossChestBounced = false;
  }

  /**
   * Allows the player to skip the remaining Boss reward toast hold once the anti-misclick window
   * (`ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC`) has elapsed after chest collection.
   */
  dismissBossRewardToast(): boolean {
    if (!this.isActive() || !this.run || this.run.phase !== 'combat') {
      return false;
    }
    if (!this.bossVictorySettleActive || !this.bossRewardCollected) {
      return false;
    }
    if (this.bossVictoryPostCollectElapsedSec < ROGUELITE_BOSS_VICTORY_DISMISS_MIN_HOLD_SEC) {
      return false;
    }
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    this.bossVictorySettleTimerSec = 0;
    this.completeCurrentWave(wave, true);
    return true;
  }

  dispose(): void {
    this.clearShopMusicDelayTimer();
  }

  isActive(): boolean {
    return this.run !== null && this.ctx.sceneMachine.state === 'roguelite';
  }

  getPhase(): RogueliteRunPhase | null {
    return this.run?.phase ?? null;
  }

  getBossRewardChest(): RogueliteBossRewardChest | null {
    return this.bossRewardChest;
  }

  getLockedWeaponId(): RogueliteWeaponId {
    return this.run?.weaponId ?? DEFAULT_WEAPON_ID;
  }

  getWaveTimeRemainingSec(): number {
    return this.waveTimeRemainingSec;
  }

  getShieldHp(): number {
    return this.shieldHp;
  }

  getComputedStats(): RogueliteComputedStats {
    return this.cachedStats;
  }

  getColdRevision(): number {
    return this.coldRevision;
  }

  hasResumableRun(): boolean {
    return this.cachedHasResumableRun;
  }

  getWaveTelemetry(): RogueliteWaveTelemetry {
    return { ...this.waveTelemetry };
  }

  getArenaObservation(): RogueliteArenaObservation {
    return {
      player: this.ctx.movementSystem.getPlayerState(),
      layout: this.ctx.activeLayout,
      enemies: this.ctx.combatSystem.enemies,
      enemyProjectiles: this.ctx.combatSystem.enemyProjectiles,
      traps: this.ctx.combatSystem.traps,
      lootDrops: this.ctx.combatSystem.lootDrops,
      goblinSummons: this.autoModuleSystem.goblinSummons,
      combatStyle: this.run?.combatStyle ?? DEFAULT_ROGUELITE_COMBAT_STYLE,
      attackRange: this.ctx.combatSystem.playerCombat.attackRange,
      moveSpeed: this.cachedStats.moveSpeed * this.ctx.combatSystem.getPlayerTrapSpeedMult(),
      hp: this.ctx.combatSystem.playerHealth.current,
      maxHp: this.ctx.combatSystem.playerHealth.max,
    };
  }

  private resetWaveTelemetry(): void {
    this.waveElapsedSec = 0;
    this.lastParryReflectSfxSec = -1;
    this.waveTelemetry = createEmptyWaveTelemetry();
    this.waveTelemetryMerged = false;
    this.lastDamageSource = undefined;
    this.seenEnemyProjectileIds.clear();
    this.normalEnemySpawnTimeSec.clear();
  }

  private mergeWaveTelemetryIntoRunStats(): void {
    if (!this.run || this.waveTelemetryMerged) return;
    this.waveTelemetryMerged = true;
    const stats = this.run.runStats;
    const tel = this.waveTelemetry;
    stats.totalCombatSec =
      Math.round((stats.totalCombatSec + Math.max(0, this.waveElapsedSec)) * 10) / 10;
    stats.eliteKills += tel.eliteKills;
    stats.weaponDamage += Math.round(tel.weaponDamage);
    stats.moduleDamage += Math.round(tel.moduleDamage);
    stats.totalGoldEarned += tel.goldEarnedInCombat;
    stats.totalHitsTaken += tel.playerHitsTaken;
    stats.totalDodges += tel.playerDodges;
    stats.totalHealing += Math.round(
      tel.hpHealedBySoupAura + tel.hpHealedByLifesteal + tel.hpHealedByRegen,
    );
    if (tel.bossKillElapsedSec !== null && tel.bossKillElapsedSec >= 0) {
      const killSec = Math.max(0.1, Math.round(tel.bossKillElapsedSec * 10) / 10);
      if (stats.fastestBossKillSec === null || killSec < stats.fastestBossKillSec) {
        stats.fastestBossKillSec = killSec;
      }
    }
  }

  private observeEnemyProjectiles(projectiles: readonly EnemyProjectileEntity[]): void {
    for (let i = 0; i < projectiles.length; i += 1) {
      const proj = projectiles[i]!;
      if (!this.seenEnemyProjectileIds.has(proj.id)) {
        this.seenEnemyProjectileIds.add(proj.id);
        this.waveTelemetry.enemyBulletsFired += 1;
      }
    }
  }

  private trackNormalEnemySpawn(enemy: EnemyEntity | null | undefined): void {
    if (!enemy || enemy.isBoss || enemy.isElite) return;
    if (!this.normalEnemySpawnTimeSec.has(enemy.id)) {
      this.normalEnemySpawnTimeSec.set(enemy.id, this.waveElapsedSec);
    }
  }

  private bumpColdRevision(): void {
    this.coldRevision += 1;
    this.ctx.markSnapshotDirty();
  }

  private recomputeStats(adjustCurrentHp = true): void {
    if (!this.run) {
      this.cachedStats = DEFAULT_ROGUELITE_STATS;
      return;
    }
    const prevMaxHp = this.cachedStats.maxHp;
    this.cachedStats = computeRogueliteStatsFromRun(this.toReadonlyRunState(this.run));
    if (adjustCurrentHp) {
      if (this.cachedStats.maxHp > prevMaxHp) {
        this.run.currentHp = Math.min(
          this.cachedStats.maxHp,
          this.run.currentHp + (this.cachedStats.maxHp - prevMaxHp),
        );
      } else if (this.run.currentHp > this.cachedStats.maxHp) {
        this.run.currentHp = this.cachedStats.maxHp;
      }
    }
    if (this.ctx.sceneMachine.state === 'roguelite') {
      this.syncCombatSystemForRoguelite();
    }
  }

  private toReadonlyRunState(run: MutableRogueliteRunState): RogueliteRunState {
    return {
      runId: run.runId,
      version: run.version,
      startedAtIso: run.startedAtIso,
      updatedAtIso: new Date().toISOString(),
      archetypeId: run.archetypeId,
      weaponId: run.weaponId,
      combatStyle: run.combatStyle,
      currentWave: run.currentWave,
      phase: run.phase,
      level: run.level,
      xp: run.xp,
      gold: run.gold,
      leftoverBountyPool: run.leftoverBountyPool,
      currentHp: Math.max(0, Math.round(run.currentHp)),
      rerollCountThisShop: run.rerollCountThisShop,
      levelUpStatDeltas: [...run.levelUpStatDeltas],
      ownedItems: { ...run.ownedItems },
      equippedModules: run.equippedModules.map((m) => ({ ...m })),
      weaponModIds: [...run.weaponModIds],
      shopOffers: run.shopOffers.map((o) => ({ ...o })),
      totalKills: run.totalKills,
      bossesSlain: run.bossesSlain,
      score: run.score,
      bossesSinceLastMythic: run.bossesSinceLastMythic,
      runStats: { ...run.runStats },
    };
  }

  private persistCheckpoint(): void {
    if (!this.run) return;
    const snap = this.toReadonlyRunState(this.run);
    this.saveStore.saveActiveRun(snap);
    this.cachedHasResumableRun = snap.phase !== 'victory' && snap.phase !== 'defeat';
  }

  private computeModuleSeqFloor(modules: readonly RogueliteEquippedModule[]): number {
    let maxSeq = modules.length;
    for (const mod of modules) {
      const match = /(\d+)$/.exec(mod.instanceId);
      if (match) {
        const parsed = Number.parseInt(match[1]!, 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    return maxSeq;
  }

  // ===================== SESSION ENTRY / EXIT =====================

  startRun(
    weaponId: RogueliteWeaponId = DEFAULT_WEAPON_ID,
    archetypeId: ChefArchetypeId = DEFAULT_CHEF_ARCHETYPE_ID,
  ): boolean {
    const resolvedWeaponId: RogueliteWeaponId = isRogueliteWeaponId(weaponId)
      ? weaponId
      : DEFAULT_WEAPON_ID;
    const resolvedCombatStyle: RogueliteCombatStyle =
      getRogueliteWeaponCombatStyle(resolvedWeaponId);
    const nowIso = new Date().toISOString();
    const initialStats = computeRogueliteStats({ archetypeId });

    this.clearTransientCombatEntities();
    this.resetRoutineHapticThrottles();
    this.moduleInstanceSeq = 0;
    this.pendingLevelUps = 0;
    this.pendingLevelUpChoices = [];
    this.levelUpRerollCount = 0;
    this.levelUpBossLuckBonus = 0;
    this.pendingWeaponModChoices = [];
    this.bossKilledEarly = false;
    this.lastBossRewardItemId = null;

    this.run = {
      runId: `rl_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      startedAtIso: nowIso,
      updatedAtIso: nowIso,
      archetypeId,
      weaponId: resolvedWeaponId,
      combatStyle: resolvedCombatStyle,
      currentWave: 1,
      phase: 'combat',
      level: 1,
      xp: 0,
      gold: 0,
      leftoverBountyPool: 0,
      currentHp: initialStats.maxHp,
      rerollCountThisShop: 0,
      levelUpStatDeltas: [],
      ownedItems: {},
      equippedModules: [],
      weaponModIds: [],
      shopOffers: [],
      totalKills: 0,
      bossesSlain: 0,
      score: 0,
      bossesSinceLastMythic: 0,
      runStats: toMutableRunStats(createEmptyRogueliteRunStats()),
    };
    this.cachedStats = initialStats;

    if (this.ctx.sceneMachine.state !== 'roguelite') {
      const transitioned = this.ctx.sceneMachine.transition('roguelite', this);
      if (!transitioned) {
        this.run = null;
        return false;
      }
    }

    this.beginCurrentWave();
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  resumeRun(): boolean {
    const saved = this.saveStore.loadActiveRun();
    if (!saved || saved.phase === 'victory' || saved.phase === 'defeat') {
      this.cachedHasResumableRun = false;
      this.bumpColdRevision();
      return false;
    }

    this.clearTransientCombatEntities();
    this.resetRoutineHapticThrottles();
    this.pendingLevelUps = 0;
    this.pendingLevelUpChoices = [];
    this.levelUpRerollCount = 0;
    this.levelUpBossLuckBonus = 0;
    this.pendingWeaponModChoices = [];
    this.bossKilledEarly = false;
    this.lastBossRewardItemId = null;
    this.moduleInstanceSeq = this.computeModuleSeqFloor(saved.equippedModules);

    this.run = {
      runId: saved.runId,
      version: saved.version,
      startedAtIso: saved.startedAtIso,
      updatedAtIso: saved.updatedAtIso,
      archetypeId: saved.archetypeId,
      weaponId: saved.weaponId,
      combatStyle: getRogueliteWeaponCombatStyle(saved.weaponId),
      currentWave: saved.currentWave,
      phase: saved.phase === 'shop' ? 'shop' : 'combat',
      level: saved.level,
      xp: saved.xp,
      gold: saved.gold,
      leftoverBountyPool: saved.leftoverBountyPool,
      currentHp: Math.max(1, saved.currentHp),
      rerollCountThisShop: saved.rerollCountThisShop,
      levelUpStatDeltas: [...saved.levelUpStatDeltas],
      ownedItems: { ...saved.ownedItems },
      equippedModules: saved.equippedModules.map((m) => ({ ...m })),
      weaponModIds: [...saved.weaponModIds],
      shopOffers: saved.shopOffers.map((o) => ({ ...o })),
      totalKills: saved.totalKills,
      bossesSlain: saved.bossesSlain,
      score: saved.score,
      bossesSinceLastMythic: saved.bossesSinceLastMythic ?? 0,
      runStats: toMutableRunStats(sanitizeRogueliteRunStats(saved.runStats)),
    };

    this.cachedStats = computeRogueliteStatsFromRun(saved);
    this.run.currentHp = Math.min(this.cachedStats.maxHp, Math.max(1, this.run.currentHp));

    if (this.ctx.sceneMachine.state !== 'roguelite') {
      const transitioned = this.ctx.sceneMachine.transition('roguelite', this);
      if (!transitioned) {
        this.run = null;
        return false;
      }
    }

    if (this.run.phase === 'shop') {
      const wave = getRogueliteWaveConfig(this.run.currentWave);
      this.ctx.renderer.camera.reset();
      this.ctx.renderer.assets.prioritizeBiome(wave.biomeId);
      if (wave.isBossWave && wave.waveNumber < ROGUELITE_TOTAL_WAVES) {
        const nextWave = getRogueliteWaveConfig(wave.waveNumber + 1);
        if (nextWave.biomeId !== wave.biomeId) {
          this.ctx.renderer.assets.warmSecondaryBiomeFloor(nextWave.biomeId);
        }
      }
      const layout = getDungeonRoomLayout({
        biomeId: wave.biomeId,
        layerIndex: wave.floorIndex,
        roomKind: 'hub',
        exitSpecs: [],
      });
      this.ctx.loadSceneLayout(layout);
      this.syncCombatSystemForRoguelite();
      if (this.run.shopOffers.length === 0) {
        this.run.shopOffers = generateShopOffers({
          waveNumber: this.run.currentWave,
          luck: this.cachedStats.luck,
          shopDiscountPct: this.cachedStats.shopDiscountPct,
          ownedItems: this.run.ownedItems,
          equippedModules: this.run.equippedModules,
          weaponModIds: this.run.weaponModIds,
        });
      }
      this.ctx.sound.setBossActive(false);
      this.ctx.sound.setUrgency(0);
      this.ctx.sound.setSceneMusic('kitchen');
    } else {
      this.beginCurrentWave();
    }

    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  exitToTitle(): boolean {
    if (this.ctx.sceneMachine.state !== 'roguelite') return false;
    this.cleanupAndRestoreMainline();
    const ok = this.ctx.sceneMachine.transition('title', this);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return ok;
  }

  exitToKitchen(): boolean {
    if (this.ctx.sceneMachine.state !== 'roguelite') return false;
    this.cleanupAndRestoreMainline();
    const ok = this.ctx.sceneMachine.transition('kitchen', this);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return ok;
  }

  private clearTransientCombatEntities(): void {
    this.clearShopMusicDelayTimer();
    this.resetWaveClearState();
    this.resetBossVictoryState();
    this.ctx.clearSlowMo();
    this.ctx.combatSystem.resetRun();
    this.ctx.spawnSystem.resetRun();
    this.autoModuleSystem.reset();
    this.ctx.renderer.effects.clear();
    this.ctx.renderer.camera.reset();
    this.ctx.eventBus.clearScope('run');
    this.ctx.sound.setBossActive(false);
    this.ctx.sound.setUrgency(0);
  }

  private cleanupAndRestoreMainline(): void {
    this.ctx.combatSystem.setRogueliteContext(null);
    this.clearTransientCombatEntities();
    this.run = null;
    this.pendingLevelUps = 0;
    this.pendingLevelUpChoices = [];
    this.levelUpRerollCount = 0;
    this.levelUpBossLuckBonus = 0;
    this.pendingWeaponModChoices = [];
    this.shieldHp = 0;
    this.waveTimeRemainingSec = 0;
    this.waveDurationSec = 0;
    this.waveKills = 0;
    this.waveSpatulaClearGoldEarned = 0;
    this.waveNonBossKillGoldDropped = 0;
    this.resetWaveTelemetry();

    // Restore mainline weapon, difficulty, and stats without touching mainline SaveData
    this.ctx.combatSystem.setDifficulty(DEFAULT_DUNGEON_DIFFICULTY);
    const mainlineWeapon = this.ctx.saveData.equippedWeaponId;
    const mainlineKills = this.ctx.saveData.weaponKillCounts[mainlineWeapon] ?? 0;
    const mainlineRefined = (this.ctx.saveData.refinedWeapons[mainlineWeapon] ?? 0) > 0;
    this.ctx.combatSystem.setEquippedWeapon(mainlineWeapon, {
      kills: mainlineKills,
      refined: mainlineRefined,
    });
    this.ctx.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);
    this.ctx.recomputeStats();
    this.ctx.combatSystem.syncPlayerStats(
      this.ctx.effectiveStats,
      this.ctx.damageDebugMult,
      this.ctx.saveData.settings.compactCone,
      1,
      NEUTRAL_BLESSING_MODIFIERS,
    );
    this.ctx.combatSystem.healPlayerFull();
  }

  // ===================== WAVE START & COMBAT SETUP =====================

  private beginCurrentWave(): void {
    if (!this.run) return;
    this.clearShopMusicDelayTimer();
    this.resetWaveClearState();
    this.resetBossVictoryState();
    this.ctx.clearSlowMo();
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    this.run.phase = 'combat';
    this.waveDurationSec = wave.durationSec;
    this.waveTimeRemainingSec = wave.durationSec;
    this.waveKills = 0;
    this.waveSpatulaClearGoldEarned = 0;
    this.waveNonBossKillGoldDropped = 0;
    this.elitesSpawnedThisWave = 0;
    this.spawnTimerSec = 0.25;
    this.shieldHp = 0;
    this.reviveUsedThisWave = false;
    this.phoenixAegisUsedThisWave = false;
    this.regenCarry = 0;
    this.bossKilledEarly = false;
    this.lastBossRewardItemId = null;
    this.lastLowTimeTickInt = -1;
    this.resetWaveTelemetry();

    this.ctx.combatSystem.clearLayerEntities();
    this.ctx.spawnSystem.resetRun();
    this.autoModuleSystem.clearWaveEntities();
    this.ctx.renderer.effects.clear();
    this.ctx.renderer.camera.reset();
    this.ctx.renderer.assets.prioritizeBiome(wave.biomeId);
    if (wave.isBossWave && wave.waveNumber < ROGUELITE_TOTAL_WAVES) {
      const nextWave = getRogueliteWaveConfig(wave.waveNumber + 1);
      if (nextWave.biomeId !== wave.biomeId) {
        this.ctx.renderer.assets.warmSecondaryBiomeFloor(nextWave.biomeId);
      }
    }
    this.ctx.input.clearAll();

    // Single-room arena reusing biome floor/obstacles/atmosphere with zero side-room doors
    const baseLayout = getDungeonRoomLayout({
      biomeId: wave.biomeId,
      layerIndex: wave.floorIndex,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const layout = wave.isBossWave
      ? { ...baseLayout, obstacles: [...baseLayout.obstacles] }
      : baseLayout;
    this.ctx.loadSceneLayout(layout);
    this.syncCombatSystemForRoguelite();
    this.ctx.combatSystem.playerHealth.current = Math.max(
      1,
      Math.min(this.cachedStats.maxHp, Math.round(this.run.currentHp)),
    );
    this.ctx.combatSystem.playerCombat.cooldownRemainingSec = 0;
    this.ctx.combatSystem.grantTransitionInvulnerability(0.8);

    const player = this.ctx.movementSystem.getPlayerState();
    const waveDiff = buildWaveDifficultyConfig(wave, this.cachedStats);
    this.ctx.spawnSystem.populateRogueliteTraps({
      biomeId: wave.biomeId,
      layout,
      playerX: player.x,
      playerY: player.y,
      trapDensityMult: wave.trapDensityMult,
      difficultyConfig: waveDiff,
      traps: this.ctx.combatSystem.traps,
    });
    applyDifficultyToTraps(this.ctx.combatSystem.traps, waveDiff);

    if (wave.isBossWave) {
      const boss = this.ctx.spawnSystem.spawnBiomeBoss({
        biomeId: wave.biomeId,
        layout,
        enemies: this.ctx.combatSystem.enemies,
        overrideMaxHp: wave.bossBaseHp,
        overrideContactDamage: 0,
        damageMult: wave.enemyDamageMult,
      });
      this.ctx.sound.setSceneMusic('dungeon', wave.biomeId);
      this.ctx.sound.setBossActive(Boolean(boss));
      const locale = this.ctx.saveData.settings.locale;
      const bossName = pickLocaleText(
        locale,
        boss?.bossNameZh ?? '生态头领',
        boss?.bossName ?? boss?.bossNameZh ?? 'Stage Boss',
      );
      this.ctx.showLayerBanner(
        t(locale, 'rl_banner_boss_wave_start', {
          stage: wave.stageIndex,
          floor: wave.floorIndex,
          boss: bossName,
        }),
      );
    } else {
      this.spawnWaveBatch(
        wave,
        Math.min(8, Math.max(4, Math.floor(wave.maxConcurrentEnemies * 0.35))),
      );
      this.ctx.sound.setBossActive(false);
      this.ctx.sound.setSceneMusic('dungeon', wave.biomeId);
      this.ctx.showLayerBanner(
        t(this.ctx.saveData.settings.locale, 'rl_banner_wave_start', {
          stage: wave.stageIndex,
          floor: wave.floorIndex,
        }),
      );
    }

    this.ctx.renderer.triggerIrisTransition(0.5, 0.5, 0.28);
    this.bumpColdRevision();
  }

  private syncCombatSystemForRoguelite(): void {
    if (!this.run) return;
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const emptySlots = Math.max(0, ROGUELITE_MAX_MODULE_SLOTS - this.run.equippedModules.length);
    const adaptedStats = buildRogueliteComputedStats(
      this.cachedStats,
      emptySlots,
      this.run.level,
      this.run.combatStyle,
      this.run.weaponId,
    );
    const waveDiff = buildWaveDifficultyConfig(wave, this.cachedStats);
    const rlWeaponDef = getRogueliteWeaponDef(this.run.weaponId);

    this.ctx.combatSystem.setEquippedWeapon(rlWeaponDef.mainlineWeaponId ?? DEFAULT_WEAPON_ID, {
      kills: 0,
      refined: false,
    });
    this.ctx.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);
    this.ctx.combatSystem.setRogueliteContext(this.buildCombatContext(wave, waveDiff));
    this.ctx.combatSystem.syncPlayerStats(
      adaptedStats,
      this.ctx.damageDebugMult,
      this.ctx.saveData.settings.compactCone,
      1,
      NEUTRAL_BLESSING_MODIFIERS,
    );
  }

  private buildCombatContext(
    wave: RogueliteWaveConfig,
    waveDiff: DungeonDifficultyConfig,
  ): RogueliteCombatContext {
    const activeEffects = new Set<string>(this.cachedStats.activeSpecialEffects);
    const rogueliteWeaponId = this.run?.weaponId ?? DEFAULT_WEAPON_ID;
    const rlWeaponDef = getRogueliteWeaponDef(rogueliteWeaponId);
    const combatStyle = this.run?.combatStyle ?? rlWeaponDef.combatStyle;
    const burnMaxStacks = getRogueliteShopItemDef('rl_item_blazing_chili_oil')?.maxStacks ?? 3;
    const burnOnCritStacks = Math.min(
      burnMaxStacks,
      Math.max(0, this.run?.ownedItems['rl_item_blazing_chili_oil'] ?? 0),
    );
    return {
      combatStyle,
      rogueliteWeaponId,
      weaponDamageMult: rlWeaponDef.damageMult,
      weaponAttackSpeedMult: rlWeaponDef.attackSpeedMult,
      weaponSfxPitchMult: rlWeaponDef.sfxPitchMult,
      stageIndex: wave.stageIndex,
      damageTakenMult: this.cachedStats.damageTakenMult,
      dodgePct: this.cachedStats.dodgePct,
      lifestealPct: this.cachedStats.lifestealPct,
      enemyBulletSpeedMult: this.cachedStats.enemyBulletSpeedMult,
      enemyDamageMult: wave.enemyDamageMult,
      activeEffects,
      burnOnCritStacks,
      difficultyConfigOverride: waveDiff,
      onRangedPrimaryFired: (
        player,
        weaponId,
        baseDamage,
        critChance,
        critMult,
        effectiveRange,
      ) => {
        this.autoModuleSystem.spawnRangedPrimaryShots({
          player,
          weaponId,
          baseDamage,
          critChance,
          critMult,
          effectiveRange,
          activeEffects,
        });
        const spawnX = player.x + Math.cos(player.aimAngleRad) * (player.radius + 10);
        const spawnY = player.y + Math.sin(player.aimAngleRad) * (player.radius + 10);
        this.ctx.renderer.effects.spawnBurst({
          x: spawnX,
          y: spawnY,
          color: '#bae6fd',
          count: 3,
          speed: 115,
          size: 2.6,
          lifeSec: 0.14,
          shape: 'spark',
        });
        this.triggerThrottledRangedFireHaptic(weaponId);
      },
      onRangedPrimaryHit: (_enemy, _damage, isCrit) => {
        this.triggerThrottledRangedHitHaptic(isCrit);
      },
      onCritHit: () => {
        if (activeEffects.has('burn_on_crit')) {
          // Burn-on-crit nudges active auto-module cooldowns forward (diminishing per extra stack)
          const stacks = Math.max(1, burnOnCritStacks);
          const shaveSec =
            ROGUELITE_BURN_ON_CRIT_CD_SHAVE_BASE_SEC +
            (stacks - 1) * ROGUELITE_BURN_ON_CRIT_CD_SHAVE_STACK_SEC;
          this.autoModuleSystem.reduceAllCooldowns(shaveSec);
        }
        this.triggerThrottledImpactHaptic();
      },
      onMythicCritStarburst: (enemy, appliedDamage) => {
        if (!this.run) return;
        const activeWave = getRogueliteWaveConfig(this.run.currentWave);
        this.autoModuleSystem.triggerMythicCritStarburst({
          targetX: enemy.x,
          targetY: enemy.y,
          damage: appliedDamage,
          biomeId: activeWave.biomeId,
          combatSystem: this.ctx.combatSystem,
          callbacks: this.createStepCallbacks(activeWave),
        });
      },
      onDamageDealt: (category, dealtDamage) => {
        if (category === 'basic') {
          this.waveTelemetry.weaponDamage += dealtDamage;
        } else if (category === 'signature') {
          this.waveTelemetry.moduleDamage += dealtDamage;
        }
      },
      onLifestealHeal: (rawHealAmount) => {
        this.applyLifestealHeal(rawHealAmount);
      },
      onEnemyKilledSpawnDrop: (enemy, rng) => {
        this.spawnEnemyCoinXpDrop(enemy, rng);
      },
      onRogueliteLootPicked: (gold, xp, x, y) => {
        this.collectGoldAndXp(gold, xp, x, y, true);
      },
      onBulletClearedBySpatula: (x, y) => {
        if (!this.run) return;
        this.waveTelemetry.enemyBulletsCleared += 1;
        const canEarnGold =
          this.waveSpatulaClearGoldEarned < ROGUELITE_SPATULA_CLEAR_MAX_GOLD_PER_WAVE;
        if (canEarnGold) {
          this.waveSpatulaClearGoldEarned += 1;
          this.waveTelemetry.goldEarnedInCombat += 1;
          this.run.gold += 1;
          this.run.score += 5;
        }
        this.ctx.renderer.effects.spawnShockwave({
          x,
          y,
          radius: 28,
          color: '#7dd3fc',
          durationSec: 0.16,
        });
        this.ctx.renderer.effects.spawnBurst({
          x,
          y,
          color: '#e0f2fe',
          count: 5,
          speed: 135,
          size: 3,
          lifeSec: 0.2,
          shape: 'spark',
        });
        if (canEarnGold) {
          this.ctx.renderer.effects.spawnFloatingText({
            x,
            y: y - 10,
            text: '+1 🪙',
            color: '#fde047',
            durationSec: 0.65,
          });
        }
        this.ctx.sound.play('shield_block', {
          pitchScale: 1.36,
          volumeScale: 0.48,
          pan: this.ctx.computeStereoPan(x),
        });
        this.triggerThrottledShieldBlockHaptic();
      },
      onBulletReflectedBySlash: (proj, aimAngleRad, bulletIndexInSwing = 0) => {
        this.waveTelemetry.enemyBulletsParried += 1;
        const dmg = Math.max(6, Math.round(this.cachedStats.finalDamage * 0.85));
        this.autoModuleSystem.spawnReflectedProjectile(proj, aimAngleRad, dmg);
        this.ctx.renderer.effects.spawnShockwave({
          x: proj.x,
          y: proj.y,
          radius: 32,
          color: '#7dd3fc',
          durationSec: 0.18,
        });
        this.ctx.renderer.effects.spawnBurst({
          x: proj.x,
          y: proj.y,
          color: '#7dd3fc',
          count: 6,
          speed: 165,
          size: 3.5,
          lifeSec: 0.22,
          shape: 'spark',
        });
        this.ctx.renderer.effects.spawnFloatingText({
          x: proj.x,
          y: proj.y - 12,
          text: t(this.ctx.saveData.settings.locale, 'rl_parry_reflect_float'),
          color: '#7dd3fc',
          durationSec: 0.72,
        });
        if (bulletIndexInSwing === 0 && this.waveElapsedSec - this.lastParryReflectSfxSec >= 0.06) {
          this.lastParryReflectSfxSec = this.waveElapsedSec;
          this.ctx.sound.play('shield_block', {
            pitchScale: 0.96,
            volumeScale: 0.56,
            pan: this.ctx.computeStereoPan(proj.x),
          });
        }
        this.triggerThrottledShieldBlockHaptic();
      },
      onSpatulaPancakeFired: (player, damage) => {
        this.autoModuleSystem.spawnBouncingPancake(player, damage);
        const spawnX = player.x + Math.cos(player.aimAngleRad) * (player.radius + 14);
        const spawnY = player.y + Math.sin(player.aimAngleRad) * (player.radius + 14);
        this.ctx.renderer.effects.spawnBurst({
          x: spawnX,
          y: spawnY,
          color: '#7dd3fc',
          count: 5,
          speed: 145,
          size: 3.2,
          lifeSec: 0.22,
          shape: 'spark',
        });
      },
      onPlayerDodged: () => {
        this.waveTelemetry.playerDodges += 1;
      },
      onObserveEnemyProjectiles: (projectiles) => {
        this.observeEnemyProjectiles(projectiles);
      },
      onPlayerDodgedOrHitShockwave: (player) => {
        if (!this.run) return;
        const activeWave = getRogueliteWaveConfig(this.run.currentWave);
        const shockDmg = Math.max(8, Math.round(this.cachedStats.finalDamage * 0.9));
        this.autoModuleSystem.triggerShockwaveBurst({
          player,
          damage: shockDmg,
          biomeId: activeWave.biomeId,
          combatSystem: this.ctx.combatSystem,
          callbacks: this.createStepCallbacks(activeWave),
          onBulletsCleared: (count) => {
            this.waveTelemetry.enemyBulletsCleared += count;
          },
        });
      },
      onTryAbsorbShieldHp: (incomingAmount) => {
        if (this.shieldHp <= 0) return incomingAmount;
        const absorbed = Math.min(this.shieldHp, incomingAmount);
        this.shieldHp = Math.max(0, this.shieldHp - absorbed);
        const remaining = Math.max(0, incomingAmount - absorbed);
        if (incomingAmount > 0 && remaining <= 0) {
          this.waveTelemetry.playerHitsTaken += 1;
        }
        return remaining;
      },
      onTryFatalRevive: () => {
        if (!this.run || this.reviveUsedThisWave) return false;
        this.reviveUsedThisWave = true;
        this.waveTelemetry.playerHitsTaken += 1;
        this.waveTelemetry.enemyBulletsCleared += this.ctx.combatSystem.enemyProjectiles.length;
        const revivedHp = Math.max(1, Math.round(this.cachedStats.maxHp * 0.25));
        this.ctx.combatSystem.playerHealth.current = revivedHp;
        this.run.currentHp = revivedHp;
        triggerHaptic([40, 28, 62], this.ctx.saveData.settings.hapticsEnabled);
        return true;
      },
      onTryMythicPhoenixAegis: (_player, clearedBulletCount) => {
        if (!this.run || this.phoenixAegisUsedThisWave) return false;
        this.phoenixAegisUsedThisWave = true;
        this.waveTelemetry.playerHitsTaken += 1;
        this.waveTelemetry.enemyBulletsCleared += Math.max(0, clearedBulletCount);
        const revivedHp = Math.max(1, Math.round(this.cachedStats.maxHp * 0.4));
        this.ctx.combatSystem.playerHealth.current = revivedHp;
        this.run.currentHp = revivedHp;
        const aegisShield = Math.max(12, Math.round(this.cachedStats.maxHp * 0.2));
        this.shieldHp = Math.max(this.shieldHp, aegisShield);
        triggerHaptic([44, 24, 68], this.ctx.saveData.settings.hapticsEnabled);
        return true;
      },
    };
  }

  private applyLifestealHeal(healHp: number): void {
    if (!this.run || healHp <= 0) return;
    const whole = Math.floor(healHp);
    if (whole <= 0) return;
    const res = this.healPlayerInCombat(
      whole,
      this.cachedStats.activeSpecialEffects.includes('overheal_shield'),
    );
    this.waveTelemetry.hpHealedByLifesteal += res.healedHp + res.shieldAdded;
  }

  private healPlayerInCombat(
    amount: number,
    allowOverhealShield = false,
  ): { readonly healedHp: number; readonly shieldAdded: number } {
    if (!this.run || amount <= 0) return { healedHp: 0, shieldAdded: 0 };
    const hp = this.ctx.combatSystem.playerHealth;
    const missing = Math.max(0, hp.max - hp.current);
    const appliedHeal = Math.min(missing, amount);
    if (appliedHeal > 0) {
      hp.current += appliedHeal;
      this.run.currentHp = hp.current;
    }
    let shieldAdded = 0;
    const overflow = amount - appliedHeal;
    if (allowOverhealShield && overflow > 0) {
      const shieldCap = Math.max(10, Math.round(hp.max * ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO));
      const prevShield = this.shieldHp;
      this.shieldHp = Math.min(shieldCap, this.shieldHp + overflow);
      shieldAdded = Math.max(0, this.shieldHp - prevShield);
    }
    return { healedHp: appliedHeal, shieldAdded };
  }

  private grantRogueliteXp(xp: number, x: number, y: number): void {
    if (!this.run || xp <= 0) return;
    this.run.xp += xp;
    let needed = computeRogueliteXpForNextLevel(this.run.level);
    let leveledUp = false;
    while (this.run.xp >= needed) {
      this.run.xp -= needed;
      this.run.level += 1;
      this.pendingLevelUps += 1;
      this.run.score += 35;
      leveledUp = true;
      needed = computeRogueliteXpForNextLevel(this.run.level);
      this.ctx.sound.play('upgrade', { pitchScale: 1.1 });
      this.ctx.renderer.effects.spawnFloatingText({
        x,
        y: y - 34,
        text: `⬆️ Lv.${this.run.level}！`,
        color: '#fde047',
        isCrit: true,
        durationSec: 1.1,
      });
    }
    if (leveledUp) {
      triggerGamepadRumble(70, 0.25, 0.55, this.ctx.saveData.settings.hapticsEnabled);
    }
  }

  private spawnEnemyCoinXpDrop(enemy: EnemyEntity, rng: () => number): void {
    if (!this.run) return;
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const enemyDef = ENEMIES_BY_ID.get(enemy.defId);
    const biomeIngredients = INGREDIENTS.filter((i) => i.biomeId === wave.biomeId);
    const visualIngredientId =
      enemyDef?.guaranteedDrop.ingredientId ?? biomeIngredients[0]?.id ?? 'mushroom';

    const luckBonusMult = 1 + Math.max(0, this.cachedStats.luck) * 0.004;
    let baseGold: number;
    if (enemy.isBoss) {
      baseGold = Math.max(8, Math.round((12 + wave.stageIndex * 2.5) * luckBonusMult));
    } else if (enemy.isElite) {
      baseGold = Math.max(2, Math.round((4 + wave.stageIndex * 0.9) * luckBonusMult));
    } else {
      const rawNormalGold = (0.92 + wave.stageIndex * 0.26) * luckBonusMult;
      baseGold = Math.floor(rawNormalGold) + (rng() < rawNormalGold % 1 ? 1 : 0);
    }

    if (!enemy.isBoss) {
      const softCap = computeWaveKillGoldSoftCap(wave);
      if (this.waveNonBossKillGoldDropped >= softCap) {
        baseGold = Math.floor(baseGold * ROGUELITE_WAVE_KILL_GOLD_SOFT_CAP_MULT);
      }
      this.waveNonBossKillGoldDropped += baseGold;
    }

    const tierInBiome = enemyDef?.tierInBiome ?? 1;
    const baseXp = computeRogueliteEnemyXp(
      wave,
      tierInBiome,
      Boolean(enemy.isElite),
      Boolean(enemy.isBoss),
    );
    this.grantRogueliteXp(baseXp, enemy.x, enemy.y);

    this.waveTelemetry.killGoldDropped += baseGold;
    if (baseGold > 0) {
      this.ctx.combatSystem.spawnRogueliteLootDrop({
        ingredientId: visualIngredientId,
        x: enemy.x,
        y: enemy.y,
        gold: baseGold,
        xp: 0,
        rng,
      });
    }
  }

  private collectGoldAndXp(
    gold: number,
    xp: number,
    x: number,
    y: number,
    recordTelemetry = true,
  ): void {
    if (!this.run) return;
    const basePickedGold = Math.max(0, gold);
    let totalGold = basePickedGold;
    let bountyBonus = 0;

    // Live double-return from previous waves' Leftover Bounty Pool during combat pickups (1:1 or 1.5x with bounty_pool_boost)
    if (this.run.phase === 'combat' && totalGold > 0 && this.run.leftoverBountyPool > 0) {
      const drawn = Math.min(this.run.leftoverBountyPool, totalGold);
      const hasBoost = this.cachedStats.activeSpecialEffects.includes('bounty_pool_boost');
      const mult = hasBoost
        ? ROGUELITE_LEFTOVER_BOUNTY_BOOST_MULT
        : ROGUELITE_LEFTOVER_BOUNTY_BASE_MULT;
      bountyBonus = Math.round(drawn * mult);
      this.run.leftoverBountyPool = Math.max(0, this.run.leftoverBountyPool - drawn);
      totalGold += bountyBonus;
    }

    if (recordTelemetry && this.run.phase === 'combat') {
      if (basePickedGold > 0) {
        this.waveTelemetry.killGoldCollected += basePickedGold;
      }
      if (bountyBonus > 0) {
        this.waveTelemetry.bountyPoolPayout += bountyBonus;
      }
    }

    if (totalGold > 0) {
      this.run.gold += totalGold;
      this.run.score += totalGold * 2;
      if (this.run.phase === 'combat') {
        this.waveTelemetry.goldEarnedInCombat += totalGold;
      } else {
        this.run.runStats.totalGoldEarned += totalGold;
      }
    }

    const grantedXp = Math.max(0, xp);
    if (grantedXp > 0) {
      this.grantRogueliteXp(grantedXp, x, y);
    }

    if (totalGold <= 0 && grantedXp <= 0) {
      return;
    }

    const bountyTag = t(this.ctx.saveData.settings.locale, 'rl_bounty_float_tag');
    const label =
      totalGold > 0 && grantedXp > 0
        ? bountyBonus > 0
          ? `+${totalGold} 🪙(${bountyTag}) +${grantedXp} XP`
          : `+${totalGold} 🪙 +${grantedXp} XP`
        : totalGold > 0
          ? bountyBonus > 0
            ? `+${totalGold} 🪙(${bountyTag})`
            : `+${totalGold} 🪙`
          : `+${grantedXp} XP`;
    const color = totalGold > 0 ? (bountyBonus > 0 ? '#fde047' : '#fbbf24') : '#7dd3fc';
    this.ctx.renderer.effects.spawnFloatingText({
      x,
      y: y - 16,
      text: label,
      color,
      durationSec: 0.75,
    });
  }

  private spawnWaveBatch(wave: RogueliteWaveConfig, count: number): void {
    const layer = getRogueliteWaveSpawnLayer(wave);
    if (!layer || layer.spawnPool.length === 0) return;
    const player = this.ctx.movementSystem.getPlayerState();

    const maxConcurrentElites = wave.waveNumber >= 16 ? 3 : wave.waveNumber >= 7 ? 2 : 1;
    const maxElitesThisWave = maxConcurrentElites * 2 + 1;
    const eliteSpawnChance = 0.16 + Math.min(0.06, (wave.stageIndex - 1) * 0.0085);

    for (let i = 0; i < count; i += 1) {
      const activeElites = this.ctx.combatSystem.enemies.reduce(
        (acc, e) => acc + (e.isElite && !e.isBoss ? 1 : 0),
        0,
      );
      const canElite =
        !wave.isBossWave &&
        wave.waveNumber >= 2 &&
        this.elitesSpawnedThisWave < maxElitesThisWave &&
        activeElites < maxConcurrentElites &&
        Math.random() < eliteSpawnChance;
      const picked = pickWeightedSpawnEntry(layer.spawnPool);
      if (!picked) continue;
      const enemyDef = ENEMIES_BY_ID.get(picked.enemyId);
      const tierInBiome = enemyDef?.tierInBiome ?? 1;
      const overrideMaxHp = computeRogueliteEnemyHp(wave, tierInBiome, canElite);
      const spawned = this.ctx.spawnSystem.spawnSpecificEnemy({
        enemyId: picked.enemyId,
        layout: this.ctx.activeLayout,
        playerX: player.x,
        playerY: player.y,
        enemies: this.ctx.combatSystem.enemies,
        isElite: canElite,
        hpMult: wave.enemyHpMult,
        damageMult: wave.enemyDamageMult,
        overrideMaxHp,
        overrideContactDamage: 0,
      });
      if (spawned) {
        if (canElite) {
          this.elitesSpawnedThisWave += 1;
        } else {
          this.trackNormalEnemySpawn(spawned);
        }
      }
    }
  }

  private createStepCallbacks(wave: RogueliteWaveConfig): CombatStepCallbacks {
    return {
      onEnemyDefeated: (_enemyDefId, meta) => {
        if (!this.run) return;
        this.waveKills += 1;
        this.run.totalKills += 1;
        this.run.score += meta?.isBoss ? 500 : meta?.isElite ? 60 : 12;
        if (meta?.isBoss) {
          const isFirstBossKill = !this.bossKilledEarly;
          this.bossKilledEarly = true;
          this.run.bossesSlain += 1;
          if (this.waveTelemetry.bossKillElapsedSec === null) {
            this.waveTelemetry.bossKillElapsedSec = this.waveElapsedSec;
          }
          if (wave.isBossWave && isFirstBossKill && !this.bossVictorySettleActive) {
            this.beginBossVictorySequence(meta.x, meta.y);
          }
        } else if (meta?.isElite) {
          this.waveTelemetry.eliteKills += 1;
          this.triggerThrottledImpactHaptic();
        } else if (meta?.enemyId) {
          const spawnAt = this.normalEnemySpawnTimeSec.get(meta.enemyId);
          if (spawnAt !== undefined) {
            this.normalEnemySpawnTimeSec.delete(meta.enemyId);
            this.waveTelemetry.normalEnemyAliveTimeSumSec += Math.max(
              0,
              this.waveElapsedSec - spawnAt,
            );
            this.waveTelemetry.normalEnemyKilledCount += 1;
          }
        }
      },
      onPlayerDamaged: (_amount, remainingHp, source) => {
        this.waveTelemetry.playerHitsTaken += 1;
        if (source) {
          this.lastDamageSource = source;
        }
        if (this.run) {
          this.run.currentHp = remainingHp;
        }
        this.ctx.triggerPlayerDamagedFeedback();
      },
      onLootPicked: () => {
        // Unused in roguelite mode; pickups route through onRogueliteLootPicked.
      },
      onChestOpened: () => {},
      onScrollCollected: () => {},
      onSpawnerEmitChild: (parent) => {
        if (
          !this.run ||
          this.bossVictorySettleActive ||
          this.ctx.combatSystem.enemies.length >= wave.maxConcurrentEnemies
        ) {
          return;
        }
        const parentDef = ENEMIES_BY_ID.get(parent.defId);
        const childId = parentDef?.spawnChildEnemyId;
        if (!childId) return;
        const childDef = ENEMIES_BY_ID.get(childId);
        const childTier = childDef?.tierInBiome ?? 1;
        const player = this.ctx.movementSystem.getPlayerState();
        const spawnedChild = this.ctx.spawnSystem.spawnSpecificEnemy({
          enemyId: childId,
          layout: this.ctx.activeLayout,
          playerX: player.x,
          playerY: player.y,
          enemies: this.ctx.combatSystem.enemies,
          overridePos: { x: parent.x + 24, y: parent.y + 12 },
          hpMult: wave.enemyHpMult,
          damageMult: wave.enemyDamageMult,
          overrideMaxHp: computeRogueliteEnemyHp(wave, childTier, false),
          overrideContactDamage: 0,
        });
        this.trackNormalEnemySpawn(spawnedChild);
      },
      onSignatureTriggered: () => {},
      onPlaySfx: (kind, worldX, options) => {
        this.ctx.sound.play(kind, { ...options, pan: this.ctx.computeStereoPan(worldX) });
        const hapticsEnabled = this.ctx.saveData.settings.hapticsEnabled;
        if (!hapticsEnabled) return;
        if (kind === 'hurt') {
          triggerHaptic(PLAYER_HURT_HAPTIC_PATTERN, hapticsEnabled);
        } else if (kind === 'shield_block') {
          this.triggerThrottledShieldBlockHaptic();
        } else if (kind === 'hammer' && (options?.volumeScale ?? 1) >= 0.45) {
          if (this.tryConsumeRoutineHaptic('hammer', 220)) {
            triggerHaptic(20, hapticsEnabled);
          }
        }
      },
      onHitStop: (sec) => {
        this.ctx.triggerHitStop(sec);
      },
      onCameraShake: (intensity, sec) => {
        this.ctx.renderer.camera.triggerShake(intensity, sec);
      },
      onDirectionalKick: (dx, dy, mag) => {
        this.ctx.renderer.camera.triggerDirectionalKick(dx, dy, mag);
      },
      onSlashTrail: (opts) => {
        this.ctx.renderer.effects.spawnSlashTrail(opts);
      },
      onDecal: (opts) => {
        this.ctx.renderer.effects.spawnDecal(opts);
      },
      onShockwave: (opts) => {
        this.ctx.renderer.effects.spawnShockwave(opts);
      },
      onTrapPushPlayer: (dx, dy) => {
        const p = this.ctx.movementSystem.getPlayerState();
        this.ctx.movementSystem.placeAtPoint(p.x + dx, p.y + dy, this.ctx.activeLayout);
      },
      onParticles: (opts) => {
        this.ctx.renderer.effects.spawnBurst(opts);
      },
      onFloatingText: (x, y, text, color, meta) => {
        this.ctx.renderer.effects.spawnFloatingText({ x, y, text, color, ...meta });
      },
    };
  }

  // ===================== BOSS VICTORY CELEBRATION & CHEST =====================

  private rollBossKillLoot(wave: RogueliteWaveConfig): BossKillRewardRoll {
    if (!this.run) {
      return {
        rewardKind: 'item',
        itemId: null,
        weaponModId: null,
        rarity: 'rare',
        isMythicDrop: false,
      };
    }
    const rolled = rollBossKillReward({
      stageIndex: wave.stageIndex,
      weaponId: this.run.weaponId,
      combatStyle: this.run.combatStyle,
      ownedItems: this.run.ownedItems,
      equippedModules: this.run.equippedModules,
      weaponModIds: this.run.weaponModIds,
      bossesSinceLastMythic: this.run.bossesSinceLastMythic,
    });
    if (rolled.isMythicDrop) {
      this.run.bossesSinceLastMythic = 0;
    } else {
      this.run.bossesSinceLastMythic += 1;
    }
    return rolled;
  }

  private beginWaveClearSequence(wave: RogueliteWaveConfig): void {
    if (!this.run || this.waveClearSettleActive) return;
    this.waveClearSettleActive = true;
    this.waveClearSettleTimerSec = ROGUELITE_WAVE_CLEAR_SETTLE_SEC;
    this.waveTimeRemainingSec = 0;

    // 1) Silence urgency, clear enemy projectiles, and pacify/sweep remaining foes
    this.ctx.sound.setUrgency(0);
    this.ctx.combatSystem.enemyProjectiles.length = 0;

    const remainingBosses: EnemyEntity[] = [];
    let sweepBurstCount = 0;
    for (let i = 0; i < this.ctx.combatSystem.enemies.length; i += 1) {
      const foe = this.ctx.combatSystem.enemies[i]!;
      foe.telegraphKind = undefined;
      foe.telegraphAngles = undefined;
      foe.telegraphRangePx = undefined;
      foe.telegraphDurationSec = undefined;
      foe.chargePhase = 'idle';
      foe.bossSkillPhase = 'idle';
      foe.bossPendingSlamVolley = false;
      foe.rogueliteLungeActive = false;
      foe.vx = 0;
      foe.vy = 0;
      if (foe.isBoss) {
        remainingBosses.push(foe);
      } else if (sweepBurstCount < 24) {
        sweepBurstCount += 1;
        this.ctx.renderer.effects.spawnBurst({
          x: foe.x,
          y: foe.y,
          color: sweepBurstCount % 2 === 0 ? '#6ee7b7' : '#fde68a',
          count: 5,
          speed: 115,
          size: 3.5,
          lifeSec: 0.42,
          shape: 'spark',
        });
      }
    }
    this.ctx.combatSystem.enemies.length = 0;
    for (let i = 0; i < remainingBosses.length; i += 1) {
      this.ctx.combatSystem.enemies.push(remainingBosses[i]!);
    }

    // 2) Grant invulnerability across the transition (never vacuum ground coins)
    this.ctx.combatSystem.grantTransitionInvulnerability(ROGUELITE_WAVE_CLEAR_SETTLE_SEC + 0.5);

    // 3) Warm gold shockwave + celebratory confetti + light haptic
    const player = this.ctx.movementSystem.getPlayerState();
    this.ctx.renderer.effects.spawnShockwave({
      x: player.x,
      y: player.y,
      radius: 195,
      color: '#fde68a',
      durationSec: 0.45,
    });
    this.ctx.renderer.effects.spawnBurst({
      x: player.x,
      y: player.y,
      color: '#fde68a',
      count: 14,
      speed: 170,
      size: 4,
      lifeSec: 0.55,
      shape: 'confetti',
    });
    this.ctx.renderer.effects.spawnBurst({
      x: player.x,
      y: player.y,
      color: '#6ee7b7',
      count: 10,
      speed: 145,
      size: 3.5,
      lifeSec: 0.5,
      shape: 'confetti',
    });
    triggerHaptic([18, 22, 32], this.ctx.saveData.settings.hapticsEnabled);

    // 4) Distinct wave clear bell + celebratory triad chord (skips portal SFX on completion)
    this.ctx.sound.play('cook_complete', { volumeScale: 0.95 });
    this.ctx.sound.play('recipe_star_up', { volumeScale: 0.85, pitchScale: 1.05 });
    this.waveClearAudioPlayed = true;

    // 5) Show celebratory wave clear banner
    this.ctx.showLayerBanner(
      t(
        this.ctx.saveData.settings.locale,
        wave.isBossWave ? 'rl_banner_boss_wave_survived' : 'rl_banner_wave_cleared',
        { stage: wave.stageIndex, floor: wave.floorIndex },
      ),
    );
    this.ctx.markSnapshotDirty();
  }

  private stepWaveClearSequence(dtSec: number, wave: RogueliteWaveConfig): void {
    this.waveTimeRemainingSec = 0;
    this.waveClearSettleTimerSec -= dtSec;
    if (this.waveClearSettleTimerSec <= 0) {
      this.completeCurrentWave(wave, false);
    }
  }

  private beginBossVictorySequence(bossX: number, bossY: number): void {
    if (!this.run) return;
    this.bossVictorySettleActive = true;
    this.bossVictoryElapsedSec = 0;
    this.bossVictorySettleTimerSec = ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC;
    this.bossVictoryPostCollectElapsedSec = 0;
    this.bossRewardCollected = false;
    this.bossVictoryRevealedItemId = null;
    this.bossVictoryRevealedWeaponModId = null;
    this.bossVictoryFallbackGold = 0;
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const speedBonus = computeBossSpeedKillBonus(wave, this.waveTimeRemainingSec);
    this.bossVictorySpeedBonusGold = speedBonus.bonusGold;
    this.bossVictorySpeedBonusXp = speedBonus.bonusXp;
    this.bossVictorySpeedBonusSec = speedBonus.remainingSec;
    this.bossChestTrailTimerSec = 0;
    this.bossChestBounced = false;

    // 1) Cinematic slow-mo, zoom pulse, camera shake, and heavy Boss victory rumble
    this.ctx.triggerSlowMo(ROGUELITE_BOSS_VICTORY_SLOWMO_SEC);
    this.ctx.renderer.camera.triggerZoomPulse(1.08, 0.68);
    this.ctx.renderer.camera.triggerShake(9, 0.32);
    triggerGamepadRumble(220, 0.85, 0.95, this.ctx.saveData.settings.hapticsEnabled);

    // 2) Stop Boss BGM and fire Boss defeat sweep + victory fanfare once
    this.ctx.sound.setSceneMusic('none');
    this.ctx.sound.setUrgency(0);
    this.ctx.sound.triggerBossDefeatSweep({ pan: this.ctx.computeStereoPan(bossX) });
    this.ctx.sound.play('result_victory');
    this.bossVictoryAudioPlayed = true;

    // 3) Clear active enemy bullets, cancel remaining telegraphs/charges, grant invulnerability
    this.ctx.combatSystem.enemyProjectiles.length = 0;
    for (let i = 0; i < this.ctx.combatSystem.enemies.length; i += 1) {
      const foe = this.ctx.combatSystem.enemies[i]!;
      foe.telegraphKind = undefined;
      foe.telegraphAngles = undefined;
      foe.telegraphRangePx = undefined;
      foe.telegraphDurationSec = undefined;
      foe.chargePhase = 'idle';
      foe.bossSkillPhase = 'idle';
      foe.bossPendingSlamVolley = false;
      foe.rogueliteLungeActive = false;
      foe.vx = 0;
      foe.vy = 0;
    }
    this.ctx.combatSystem.grantTransitionInvulnerability(
      ROGUELITE_BOSS_VICTORY_SETTLE_SIM_SEC + 1.2,
    );

    // 4) Pre-roll Boss free reward (Mythic weapon mod / Mythic relic / non-common item; deferred until collected)
    const rolledReward = this.rollBossKillLoot(wave);
    const rarity: RogueliteRarity = rolledReward.rarity;
    const isFallbackGold = rolledReward.itemId === null && rolledReward.weaponModId === null;
    const layout = this.ctx.activeLayout;
    const pad = layout.wallThickness + 44;
    const spawnX = Math.max(pad, Math.min(layout.width - pad, bossX));
    const spawnY = Math.max(pad, Math.min(layout.height - pad, bossY));

    const player = this.ctx.movementSystem.getPlayerState();
    const centerX = layout.width * 0.5;
    const centerY = layout.height * 0.5;
    let awayX = spawnX - player.x;
    let awayY = spawnY - player.y;
    if (Math.hypot(awayX, awayY) < 16) {
      awayX = centerX - spawnX;
      awayY = centerY - spawnY;
    }
    const awayLen = Math.hypot(awayX, awayY) || 1;
    const toCenterX = centerX - spawnX;
    const toCenterY = centerY - spawnY;
    const toCenterLen = Math.hypot(toCenterX, toCenterY) || 1;
    const mixX = (awayX / awayLen) * 0.65 + (toCenterX / toCenterLen) * 0.35;
    const mixY = (awayY / awayLen) * 0.65 + (toCenterY / toCenterLen) * 0.35;
    const mixLen = Math.hypot(mixX, mixY) || 1;
    const popSpeed = 135;

    this.bossRewardChest = {
      x: spawnX,
      y: spawnY,
      zHeight: 12,
      vx: (mixX / mixLen) * popSpeed,
      vy: (mixY / mixLen) * popSpeed,
      vz: 270,
      rewardKind: rolledReward.rewardKind,
      itemId: rolledReward.itemId,
      weaponModId: rolledReward.weaponModId,
      fallbackGold: isFallbackGold ? ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD : 0,
      rarity,
      phase: 'pop',
      ageSec: 0,
    };

    // Warm gold + rarity celebration particles (strictly no red/crimson)
    const rarityColor = BOSS_CHEST_RARITY_VFX_COLOR[rarity];
    this.ctx.renderer.effects.spawnBurst({
      x: spawnX,
      y: spawnY,
      color: '#fde68a',
      count: 18,
      speed: 210,
      size: 5,
      lifeSec: 0.62,
      shape: 'spark',
    });
    this.ctx.renderer.effects.spawnBurst({
      x: spawnX,
      y: spawnY,
      color: rarityColor,
      count: 12,
      speed: 175,
      size: 4.5,
      lifeSec: 0.58,
      shape: 'confetti',
    });

    // 5) Show celebratory banner + golden speed-kill floating callout
    if (speedBonus.bonusGold > 0 || speedBonus.bonusXp > 0) {
      this.ctx.renderer.effects.spawnFloatingText({
        x: spawnX,
        y: spawnY - 52,
        text: t(this.ctx.saveData.settings.locale, 'rl_boss_speed_kill_float', {
          gold: speedBonus.bonusGold,
          xp: speedBonus.bonusXp,
        }),
        color: '#fde047',
        isCrit: true,
        durationSec: 1.45,
      });
    }
    this.ctx.showLayerBanner(t(this.ctx.saveData.settings.locale, 'rl_banner_boss_slain_chest'));
    this.ctx.markSnapshotDirty();
  }

  private collectBossRewardChest(): void {
    if (!this.run || !this.bossRewardChest || this.bossRewardCollected) return;
    const chest = this.bossRewardChest;
    chest.phase = 'collected';
    this.bossRewardCollected = true;
    this.bossVictoryPostCollectElapsedSec = 0;

    const player = this.ctx.movementSystem.getPlayerState();
    const rarityColor = BOSS_CHEST_RARITY_VFX_COLOR[chest.rarity];

    if (chest.rewardKind === 'weapon_mod' && chest.weaponModId !== null) {
      if (!this.run.weaponModIds.includes(chest.weaponModId)) {
        this.run.weaponModIds.push(chest.weaponModId);
      }
      this.lastBossRewardItemId = null;
      this.bossVictoryRevealedItemId = null;
      this.bossVictoryRevealedWeaponModId = chest.weaponModId;
      this.bossVictoryFallbackGold = 0;
      this.recomputeStats(true);
      this.ctx.combatSystem.playerHealth.current = Math.max(
        1,
        Math.min(this.cachedStats.maxHp, Math.round(this.run.currentHp)),
      );
      const modDef = getWeaponModDef(chest.weaponModId);
      const modLabel = modDef
        ? t(this.ctx.saveData.settings.locale, modDef.nameKey)
        : chest.weaponModId;
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - 44,
        text: `✨ +${modLabel}`,
        color: rarityColor,
        isCrit: true,
        durationSec: 1.25,
      });
    } else if (chest.itemId !== null) {
      this.run.ownedItems[chest.itemId] = (this.run.ownedItems[chest.itemId] ?? 0) + 1;
      this.lastBossRewardItemId = chest.itemId;
      this.bossVictoryRevealedItemId = chest.itemId;
      this.bossVictoryRevealedWeaponModId = null;
      this.bossVictoryFallbackGold = 0;
      this.recomputeStats(true);
      this.ctx.combatSystem.playerHealth.current = Math.max(
        1,
        Math.min(this.cachedStats.maxHp, Math.round(this.run.currentHp)),
      );
      const itemDef = getRogueliteShopItemDef(chest.itemId);
      const itemLabel = itemDef
        ? t(this.ctx.saveData.settings.locale, itemDef.nameKey)
        : chest.itemId;
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - 44,
        text: `🎁 +${itemLabel}`,
        color: rarityColor,
        isCrit: true,
        durationSec: 1.15,
      });
    } else {
      const bonus = chest.fallbackGold || ROGUELITE_BOSS_VICTORY_FALLBACK_GOLD;
      this.run.gold += bonus;
      this.run.score += bonus * 2;
      this.waveTelemetry.goldEarnedInCombat += bonus;
      this.lastBossRewardItemId = null;
      this.bossVictoryRevealedItemId = null;
      this.bossVictoryRevealedWeaponModId = null;
      this.bossVictoryFallbackGold = bonus;
      this.ctx.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - 44,
        text: `🎁 +${bonus} 🪙`,
        color: '#fde047',
        isCrit: true,
        durationSec: 1.1,
      });
    }

    this.ctx.sound.play('chest', {
      pitchScale: 1.08,
      volumeScale: 0.95,
      pan: this.ctx.computeStereoPan(player.x),
    });
    triggerHaptic([16, 20, 28], this.ctx.saveData.settings.hapticsEnabled);
    this.ctx.renderer.effects.spawnBurst({
      x: player.x,
      y: player.y,
      color: rarityColor,
      count: 16,
      speed: 200,
      size: 4.5,
      lifeSec: 0.55,
      shape: 'spark',
    });
    this.ctx.renderer.effects.spawnBurst({
      x: player.x,
      y: player.y,
      color: '#fde68a',
      count: 12,
      speed: 165,
      size: 4,
      lifeSec: 0.5,
      shape: 'confetti',
    });

    // Guarantee a full 2.2s reveal window after chest collection (skippable after 0.6s)
    this.bossVictorySettleTimerSec = ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC;
    this.bumpColdRevision();
    this.ctx.markSnapshotDirty();
  }

  private stepBossVictorySequence(dtSec: number, wave: RogueliteWaveConfig): void {
    this.bossVictoryElapsedSec += dtSec;
    if (this.bossRewardCollected) {
      this.bossVictoryPostCollectElapsedSec += dtSec;
    }
    this.bossVictorySettleTimerSec -= dtSec;

    const chest = this.bossRewardChest;
    if (chest && chest.phase !== 'collected') {
      chest.ageSec += dtSec;
      const player = this.ctx.movementSystem.getPlayerState();
      const layout = this.ctx.activeLayout;
      const pad = layout.wallThickness + 28;
      const pickupDist = player.radius + 26;

      if (chest.phase === 'pop') {
        const drag = Math.exp(-3.4 * dtSec);
        chest.vx *= drag;
        chest.vy *= drag;
        chest.x = Math.max(pad, Math.min(layout.width - pad, chest.x + chest.vx * dtSec));
        chest.y = Math.max(pad, Math.min(layout.height - pad, chest.y + chest.vy * dtSec));

        chest.vz -= 1650 * dtSec;
        chest.zHeight += chest.vz * dtSec;
        if (chest.zHeight <= 0) {
          chest.zHeight = 0;
          if (!this.bossChestBounced) {
            this.bossChestBounced = true;
            chest.vz = 115;
            this.ctx.renderer.effects.spawnBurst({
              x: chest.x,
              y: chest.y,
              color: '#fde68a',
              count: 6,
              speed: 95,
              size: 3,
              lifeSec: 0.28,
              shape: 'spark',
            });
          } else {
            chest.vz = 0;
          }
        }

        const dist = Math.hypot(player.x - chest.x, player.y - chest.y);
        if (chest.ageSec >= ROGUELITE_BOSS_VICTORY_CHEST_EARLY_PICKUP_SEC && dist <= pickupDist) {
          this.collectBossRewardChest();
        } else if (chest.ageSec >= ROGUELITE_BOSS_VICTORY_CHEST_POP_SEC) {
          chest.phase = 'magnet';
        }
      } else if (chest.phase === 'magnet') {
        chest.zHeight += (10 - chest.zHeight) * Math.min(1, dtSec * 12);
        const magnetAge = Math.max(0, chest.ageSec - ROGUELITE_BOSS_VICTORY_CHEST_POP_SEC);
        const speed = Math.min(1150, 880 + magnetAge * 900);
        const dx = player.x - chest.x;
        const dy = player.y - chest.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= pickupDist || dist <= speed * dtSec) {
          chest.x = player.x;
          chest.y = player.y;
          this.collectBossRewardChest();
        } else {
          chest.vx = (dx / dist) * speed;
          chest.vy = (dy / dist) * speed;
          chest.x += chest.vx * dtSec;
          chest.y += chest.vy * dtSec;
          this.bossChestTrailTimerSec += dtSec;
          if (this.bossChestTrailTimerSec >= 0.045) {
            this.bossChestTrailTimerSec = 0;
            this.ctx.renderer.effects.spawnBurst({
              x: chest.x,
              y: chest.y - chest.zHeight,
              color: '#fde68a',
              count: 2,
              speed: 55,
              size: 3,
              lifeSec: 0.24,
              shape: 'spark',
            });
          }
        }
      }

      // Force-collect chest if it has not reached the player within 1.1s, then hold the full 2.2s reveal
      if (
        !this.bossRewardCollected &&
        this.bossVictoryElapsedSec >= ROGUELITE_BOSS_VICTORY_CHEST_FORCE_COLLECT_SEC
      ) {
        chest.x = player.x;
        chest.y = player.y;
        this.collectBossRewardChest();
      }
    }

    if (this.bossVictorySettleTimerSec <= 0) {
      if (!this.bossRewardCollected && this.bossRewardChest) {
        this.collectBossRewardChest();
      }
      this.completeCurrentWave(wave, true);
    }
  }

  // ===================== MAIN SIMULATION TICK =====================

  stepSimulation(dtSec: number, primaryAttackInput: boolean): void {
    if (!this.run || this.run.phase !== 'combat') {
      return;
    }

    const wasVictorySettling = this.bossVictorySettleActive;
    const wasWaveClearSettling = this.waveClearSettleActive;
    const isSettling = wasVictorySettling || wasWaveClearSettling;
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const player = this.ctx.movementSystem.getPlayerState();

    if (!isSettling) {
      this.waveElapsedSec += dtSec;

      // Passive HP regeneration
      if (this.cachedStats.hpRegenPerSec > 0) {
        this.regenCarry += this.cachedStats.hpRegenPerSec * dtSec;
        const healWhole = Math.floor(this.regenCarry);
        if (healWhole > 0) {
          this.regenCarry -= healWhole;
          const res = this.healPlayerInCombat(healWhole, false);
          this.waveTelemetry.hpHealedByRegen += res.healedHp;
        }
      }

      // Countdown timer
      if (!this.ctx.timerFrozen) {
        this.waveTimeRemainingSec = Math.max(0, this.waveTimeRemainingSec - dtSec);
      }
      const ceilSec = Math.ceil(this.waveTimeRemainingSec);
      if (ceilSec > 0 && ceilSec <= 5 && ceilSec !== this.lastLowTimeTickInt) {
        this.lastLowTimeTickInt = ceilSec;
        this.ctx.sound.play('timer_tick', { pitchScale: 1 + (5 - ceilSec) * 0.08 });
      }
      this.ctx.sound.setUrgency(
        this.waveTimeRemainingSec > 0 && this.waveTimeRemainingSec <= 8
          ? (8 - this.waveTimeRemainingSec) / 8
          : 0,
      );

      // Dynamic reinforcement spawning (faster when active enemy count is low to reward high DPS)
      const maxAllowed = wave.isBossWave
        ? Math.min(8, Math.max(4, Math.floor(wave.maxConcurrentEnemies * 0.25)))
        : wave.maxConcurrentEnemies;
      const nonBossCount = this.ctx.combatSystem.enemies.filter((e) => !e.isBoss).length;
      const lowFieldBoost = nonBossCount < maxAllowed * 0.35 ? 0.6 : 1.0;
      const baseInterval = (wave.isBossWave ? 3.0 : 1.28) * wave.spawnIntervalMult * lowFieldBoost;
      this.spawnTimerSec -= dtSec;
      if (this.spawnTimerSec <= 0 && nonBossCount < maxAllowed) {
        this.spawnTimerSec = Math.max(0.32, baseInterval);
        const batchSize = !wave.isBossWave && nonBossCount < maxAllowed * 0.28 ? 2 : 1;
        this.spawnWaveBatch(wave, Math.min(batchSize, maxAllowed - nonBossCount));
      }
    } else {
      this.ctx.sound.setUrgency(0);
    }

    // Observe any pre-existing projectiles/enemies (including test-injected entities) before combat step
    this.observeEnemyProjectiles(this.ctx.combatSystem.enemyProjectiles);
    for (let i = 0; i < this.ctx.combatSystem.enemies.length; i += 1) {
      this.trackNormalEnemySpawn(this.ctx.combatSystem.enemies[i]);
    }

    // Aim priority: touch right-half drag-to-aim > gamepad right stick > auto-aim (when enabled & enemy in range) > MovementSystem facing
    const touchAimAngle = this.ctx.input.getTouchAimAngle();
    const gpAim = this.ctx.input.getGamepadAimAxis();
    const hasRightStick = Math.hypot(gpAim.x, gpAim.y) > 0.2;
    if (touchAimAngle !== null) {
      this.ctx.movementSystem.setAimAngleRad(touchAimAngle);
    } else if (
      this.ctx.saveData.settings.autoAim &&
      !hasRightStick &&
      (this.ctx.saveData.settings.autoAttack ||
        this.ctx.saveData.settings.controlMode === 'keyboard_only' ||
        this.ctx.input.getLastInputKind() === 'gamepad' ||
        this.ctx.input.getLastInputKind() === 'touch')
    ) {
      const autoAimRange =
        this.run.combatStyle === 'ranged'
          ? Math.max(460, this.ctx.combatSystem.playerCombat.attackRange * 1.15)
          : this.ctx.combatSystem.playerCombat.attackRange * 2.4;
      const nearestAngle = this.ctx.combatSystem.findNearestTargetAngle(
        player.x,
        player.y,
        autoAimRange,
      );
      if (nearestAngle !== null) {
        this.ctx.movementSystem.setAimAngleRad(nearestAngle);
      }
    }

    const emptySlots = Math.max(0, ROGUELITE_MAX_MODULE_SLOTS - this.run.equippedModules.length);
    const adaptedStats = buildRogueliteComputedStats(
      this.cachedStats,
      emptySlots,
      this.run.level,
      this.run.combatStyle,
      this.run.weaponId,
    );
    const callbacks = this.createStepCallbacks(wave);
    const attackRequested = isSettling
      ? false
      : primaryAttackInput || this.ctx.saveData.settings.autoAttack;
    const victoryLootVacuum =
      wasVictorySettling &&
      (this.bossVictoryElapsedSec >= ROGUELITE_BOSS_VICTORY_VACUUM_START_SEC ||
        this.bossRewardCollected);

    const stepResult = this.ctx.combatSystem.stepCombat({
      dtSec,
      layout: this.ctx.activeLayout,
      player: this.ctx.movementSystem.getPlayerState(),
      stats: adaptedStats,
      blessings: NEUTRAL_BLESSING_MODIFIERS,
      attackRequested,
      biomeId: wave.biomeId,
      godMode: this.ctx.godMode || this.bossVictorySettleActive || this.waveClearSettleActive,
      oneHitKill: this.ctx.oneHitKill,
      dropRateMult: 1,
      victoryLootVacuum,
      callbacks,
    });

    // Sync HP back from combatSystem
    this.run.currentHp = this.ctx.combatSystem.playerHealth.current;

    // Step off-hand auto modules, goblin summons, and friendly projectiles
    if (
      !stepResult.playerDefeated &&
      !this.bossKilledEarly &&
      !this.bossVictorySettleActive &&
      !this.waveClearSettleActive
    ) {
      this.autoModuleSystem.step({
        dtSec,
        layout: this.ctx.activeLayout,
        player: this.ctx.movementSystem.getPlayerState(),
        biomeId: wave.biomeId,
        equippedModules: this.run.equippedModules,
        stats: this.cachedStats,
        combatSystem: this.ctx.combatSystem,
        callbacks,
        onHealPlayer: (amt) => {
          const res = this.healPlayerInCombat(amt, false);
          this.waveTelemetry.hpHealedBySoupAura += res.healedHp;
        },
        onBulletsCleared: (count) => {
          this.waveTelemetry.enemyBulletsCleared += count;
        },
        onChronoPurgePulse: () => {
          const maxHp = Math.max(1, this.cachedStats.maxHp);
          const shieldCap = Math.max(10, Math.round(maxHp * ROGUELITE_OVERHEAL_SHIELD_MAX_RATIO));
          const pulseShield = Math.max(8, Math.round(maxHp * ROGUELITE_CHRONO_PURGE_SHIELD_RATIO));
          this.shieldHp = Math.min(shieldCap, this.shieldHp + pulseShield);
        },
      });
    }

    if (this.bossVictorySettleActive || this.waveClearSettleActive) {
      // Keep arena visually clean of enemy bullets (and pacify surviving Boss) during celebration
      this.ctx.combatSystem.enemyProjectiles.length = 0;
      if (this.waveClearSettleActive) {
        for (let i = 0; i < this.ctx.combatSystem.enemies.length; i += 1) {
          const foe = this.ctx.combatSystem.enemies[i]!;
          foe.telegraphKind = undefined;
          foe.telegraphAngles = undefined;
          foe.telegraphRangePx = undefined;
          foe.telegraphDurationSec = undefined;
          foe.chargePhase = 'idle';
          foe.bossSkillPhase = 'idle';
          foe.rogueliteLungeActive = false;
          foe.vx = 0;
          foe.vy = 0;
        }
      }
    } else {
      this.observeEnemyProjectiles(this.ctx.combatSystem.enemyProjectiles);
    }

    this.ctx.markSnapshotDirty();

    // Check defeat first (never trigger defeat during invulnerable victory/wave-clear celebration)
    if (
      !this.bossVictorySettleActive &&
      !this.waveClearSettleActive &&
      (stepResult.playerDefeated || this.ctx.combatSystem.playerHealth.current <= 0)
    ) {
      this.finishRun(false);
      return;
    }

    // Advance Boss victory celebration state machine when active
    if (this.bossVictorySettleActive) {
      if (wasVictorySettling) {
        this.stepBossVictorySequence(dtSec, wave);
      }
      return;
    }

    // Advance wave-clear celebration state machine when active
    if (this.waveClearSettleActive) {
      if (wasWaveClearSettling) {
        this.stepWaveClearSequence(dtSec, wave);
      }
      return;
    }

    // Check early Boss execution (fallback) or countdown completion -> 1.15s wave-clear settle
    if (this.bossKilledEarly) {
      this.completeCurrentWave(wave, true);
      return;
    }
    if (this.waveTimeRemainingSec <= 0) {
      this.beginWaveClearSequence(wave);
    }
  }

  // ===================== WAVE COMPLETION & POST-WAVE FLOW =====================

  private completeCurrentWave(wave: RogueliteWaveConfig, bossSlainEarly: boolean): void {
    if (!this.run) return;

    // 0) Fold wave-local combat telemetry into cumulative runStats (zero per-frame cold bumps)
    this.mergeWaveTelemetryIntoRunStats();

    // 1) Sum uncollected gold orbs on floor and bank them into Leftover Bounty Pool
    let uncollectedGold = 0;
    for (const drop of this.ctx.combatSystem.lootDrops) {
      uncollectedGold += drop.rogueliteGold ?? 0;
    }
    const hasBountyBoost = this.cachedStats.activeSpecialEffects.includes('bounty_pool_boost');
    const bountySettlement = computeLeftoverBountyPayout({
      collectedGoldThisWave: 0,
      uncollectedGoldThisWave: uncollectedGold,
      existingPool: this.run.leftoverBountyPool,
      hasBountyBoost,
    });
    this.run.leftoverBountyPool = bountySettlement.nextPool;

    // 2) Clear arena enemies, projectiles, traps, and pickups
    this.ctx.combatSystem.clearLayerEntities();
    this.autoModuleSystem.clearWaveEntities();
    this.ctx.sound.setBossActive(false);
    this.ctx.sound.setUrgency(0);

    // 3) Grant wave clear bounty + wave_clear_interest + Boss early execution bounty
    let earnedGold = wave.clearBountyGold;
    const tipJarStacks = this.run.ownedItems['rl_item_golden_tip_jar'] ?? 0;
    if (tipJarStacks > 0) {
      const interest = Math.min(
        ROGUELITE_TIP_JAR_INTEREST_CAP_PER_STACK * tipJarStacks,
        Math.floor(this.run.gold * ROGUELITE_TIP_JAR_INTEREST_RATE * tipJarStacks),
      );
      earnedGold += interest;
    }
    const isEarlyBossKill = bossSlainEarly && wave.isBossWave;
    const alreadyPlayedBossAudio = this.bossVictoryAudioPlayed;
    const alreadyPlayedWaveClearAudio = this.waveClearAudioPlayed;
    if (isEarlyBossKill) {
      const speedBonus = computeBossSpeedKillBonus(wave, this.waveTimeRemainingSec);
      earnedGold += wave.bossKillBonusGold + speedBonus.bonusGold;
      this.run.runStats.bossSpeedBonusGold += speedBonus.bonusGold;
      if (speedBonus.bonusXp > 0) {
        const player = this.ctx.movementSystem.getPlayerState();
        this.grantRogueliteXp(speedBonus.bonusXp, player.x, player.y);
      }
      if (!alreadyPlayedBossAudio && (speedBonus.bonusGold > 0 || speedBonus.bonusXp > 0)) {
        const player = this.ctx.movementSystem.getPlayerState();
        this.ctx.renderer.effects.spawnFloatingText({
          x: player.x,
          y: player.y - 52,
          text: t(this.ctx.saveData.settings.locale, 'rl_boss_speed_kill_float', {
            gold: speedBonus.bonusGold,
            xp: speedBonus.bonusXp,
          }),
          color: '#fde047',
          isCrit: true,
          durationSec: 1.45,
        });
      }
      this.run.score += 350 + Math.round(this.waveTimeRemainingSec * 10);
      if (!this.bossRewardCollected) {
        this.lastBossRewardItemId = this.grantRandomBossKillReward(wave);
      }
      if (!alreadyPlayedBossAudio) {
        this.ctx.sound.setSceneMusic('none');
        this.ctx.sound.triggerBossDefeatSweep();
        if (this.run.currentWave < ROGUELITE_TOTAL_WAVES) {
          this.ctx.sound.play('result_victory');
        }
      }
    } else if (!alreadyPlayedWaveClearAudio) {
      this.ctx.sound.play('portal', { pitchScale: 1.15 });
    }
    this.run.gold += earnedGold;
    this.run.runStats.totalGoldEarned += earnedGold;
    this.run.score += wave.waveNumber * 50;

    // 4) Between-wave HP recovery (full recovery under Brotato pacing)
    const maxHp = this.cachedStats.maxHp;
    const healAmt = wave.isBossWave
      ? Math.round(maxHp * ROGUELITE_BOSS_WAVE_MAX_HP_HEAL_RATIO)
      : Math.round(
          Math.max(0, maxHp - this.run.currentHp) * ROGUELITE_NORMAL_WAVE_MISSING_HP_HEAL_RATIO,
        );
    this.run.currentHp = Math.min(maxHp, Math.max(1, Math.round(this.run.currentHp + healAmt)));
    this.ctx.combatSystem.playerHealth.current = this.run.currentHp;

    // 5) Final wave 8-3 (wave 24) clear -> Victory!
    if (this.run.currentWave >= ROGUELITE_TOTAL_WAVES) {
      this.finishRun(true);
      return;
    }

    // Clear transient wave-clear & Boss victory celebration & slow-mo before opening post-wave modals
    this.resetWaveClearState();
    this.resetBossVictoryState();
    this.ctx.clearSlowMo();

    // 6) Prepare post-wave progression pipeline:
    //    level_up (3-choice) -> weapon_mod_pick (Waves 2-3 & 5-3) -> shop
    this.levelUpBossLuckBonus = wave.isBossWave ? ROGUELITE_BOSS_LEVELUP_LUCK_BONUS : 0;

    if (wave.grantsWeaponMod) {
      this.pendingWeaponModChoices = getRogueliteWeaponModsForRun(
        this.run.weaponId,
        this.run.combatStyle,
      ).filter((m) => !this.run!.weaponModIds.includes(m.id));
    } else {
      this.pendingWeaponModChoices = [];
    }

    this.advancePostWavePhase(isEarlyBossKill, alreadyPlayedBossAudio);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
  }

  private grantRandomBossKillReward(wave: RogueliteWaveConfig): string | null {
    if (!this.run) return null;
    const rolled = this.rollBossKillLoot(wave);
    if (rolled.rewardKind === 'weapon_mod' && rolled.weaponModId) {
      if (!this.run.weaponModIds.includes(rolled.weaponModId)) {
        this.run.weaponModIds.push(rolled.weaponModId);
      }
      this.recomputeStats(true);
      return null;
    }
    if (!rolled.itemId) return null;
    this.run.ownedItems[rolled.itemId] = (this.run.ownedItems[rolled.itemId] ?? 0) + 1;
    this.recomputeStats(true);
    return rolled.itemId;
  }

  private advancePostWavePhase(delayShopMusic = false, audioAlreadyElapsed = false): void {
    if (!this.run) return;
    if (this.pendingLevelUps > 0) {
      this.run.phase = 'level_up';
      this.levelUpRerollCount = 0;
      this.pendingLevelUpChoices = this.rollLevelUpChoices();
      return;
    }
    this.levelUpRerollCount = 0;
    this.levelUpBossLuckBonus = 0;
    if (this.pendingWeaponModChoices.length > 0) {
      this.run.phase = 'weapon_mod_pick';
      return;
    }
    this.enterShopPhase(delayShopMusic, audioAlreadyElapsed);
  }

  private enterShopPhase(delayMusic = false, audioAlreadyElapsed = false): void {
    if (!this.run) return;
    this.run.phase = 'shop';
    this.run.rerollCountThisShop = 0;
    this.run.shopOffers = generateShopOffers({
      waveNumber: this.run.currentWave,
      luck: this.cachedStats.luck,
      shopDiscountPct: this.cachedStats.shopDiscountPct,
      ownedItems: this.run.ownedItems,
      equippedModules: this.run.equippedModules,
      weaponModIds: this.run.weaponModIds,
      previousOffers: this.run.shopOffers,
    });
    this.clearShopMusicDelayTimer();
    if (delayMusic) {
      const delayMs = audioAlreadyElapsed ? 1100 : 1400;
      this.shopMusicDelayTimer = setTimeout(() => {
        this.shopMusicDelayTimer = null;
        if (this.isActive() && this.run?.phase === 'shop') {
          this.ctx.sound.setSceneMusic('kitchen');
        }
      }, delayMs);
    } else {
      this.ctx.sound.setSceneMusic('kitchen');
    }
    // Auto-save checkpoint every time the player enters the shop!
    this.persistCheckpoint();
  }

  private finishRun(cleared: boolean): void {
    if (!this.run) return;
    // Merge any unmerged active-wave telemetry (e.g. mid-wave defeat)
    this.mergeWaveTelemetryIntoRunStats();
    this.run.runStats.defeatCause = cleared ? undefined : (this.lastDamageSource ?? 'enemy');

    const skipVictoryFanfare = cleared && this.bossVictoryAudioPlayed;
    this.clearShopMusicDelayTimer();
    this.resetWaveClearState();
    this.resetBossVictoryState();
    this.ctx.clearSlowMo();
    this.ctx.combatSystem.clearLayerEntities();
    this.autoModuleSystem.clearWaveEntities();
    this.ctx.sound.setBossActive(false);
    this.ctx.sound.setUrgency(0);

    this.run.phase = cleared ? 'victory' : 'defeat';
    if (cleared) {
      this.run.score += 2000;
    }

    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const historyEntry: RogueliteRunHistoryEntry = {
      runId: this.run.runId,
      finishedAtIso: new Date().toISOString(),
      cleared,
      reachedWave: this.run.currentWave,
      stageIndex: wave.stageIndex,
      floorIndex: wave.floorIndex,
      biomeId: wave.biomeId,
      weaponId: this.run.weaponId,
      combatStyle: this.run.combatStyle,
      level: this.run.level,
      score: this.run.score,
      totalKills: this.run.totalKills,
      bossesSlain: this.run.bossesSlain,
      equippedModules: this.run.equippedModules.map((m) => ({ ...m })),
      weaponModIds: [...this.run.weaponModIds],
      ownedItems: { ...this.run.ownedItems },
      runStats: { ...this.run.runStats },
      finalStats: {
        ...this.cachedStats,
        activeSpecialEffects: [...this.cachedStats.activeSpecialEffects],
        rawDeltas: { ...this.cachedStats.rawDeltas },
      },
    };
    const finishResult = this.saveStore.recordRunFinished({
      score: this.run.score,
      highestWave: this.run.currentWave,
      cleared,
      historyEntry,
    });
    this.cachedMeta = finishResult.meta;
    if (finishResult.saved || finishResult.activeRunCleared) {
      this.cachedHistory = this.saveStore.loadHistory();
    }
    this.cachedHasResumableRun = false;
    if (!finishResult.saved) {
      this.ctx.showNotice(t(this.ctx.saveData.settings.locale, 'rl_save_write_failed_notice'));
    }

    if (!skipVictoryFanfare) {
      this.ctx.sound.play(cleared ? 'result_victory' : 'result_return');
    }
    this.ctx.sound.setSceneMusic('result');
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
  }

  // ===================== LEVEL-UP / WEAPON MOD PICKS =====================

  private getCurrentLevelUpRerollCost(): number {
    if (!this.run) return 0;
    return computeLevelUpRerollCost(this.run.currentWave, this.levelUpRerollCount);
  }

  private rollLevelUpChoices(): RogueliteLevelUpOption[] {
    if (!this.run) return [];
    const eligible = LEVEL_UP_TEMPLATES.filter((tpl) => !tpl.isCapped?.(this.cachedStats));
    const pool =
      eligible.length >= ROGUELITE_LEVELUP_CHOICE_COUNT ? [...eligible] : [...LEVEL_UP_TEMPLATES];
    const choices: RogueliteLevelUpOption[] = [];
    const effectiveLuck = this.cachedStats.luck + this.levelUpBossLuckBonus;
    for (let i = 0; i < ROGUELITE_LEVELUP_CHOICE_COUNT && pool.length > 0; i += 1) {
      const idx = Math.floor(Math.random() * pool.length);
      const tpl = pool.splice(idx, 1)[0]!;
      // Level-up stat picks stay in common..epic, reserving mythic for relics, weapon mods & T5 modules
      const rarity = rollShopRarity(this.run.currentWave, effectiveLuck, Math.random, 0, false);
      const mult = RARITY_STAT_MULT[rarity];
      const statDelta = tpl.buildDelta(mult);
      choices.push({
        id: `lv_${this.run.level}_r${this.levelUpRerollCount}_${tpl.key}_${i}`,
        rarity,
        titleZh: tpl.titleZh,
        titleEn: tpl.titleEn,
        descZh: tpl.formatDescZh(statDelta),
        descEn: tpl.formatDescEn(statDelta),
        icon: tpl.icon,
        statDelta,
      });
    }
    return choices;
  }

  rerollLevelUpChoices(): boolean {
    if (!this.run || this.run.phase !== 'level_up') return false;
    const cost = this.getCurrentLevelUpRerollCost();
    if (this.run.gold < cost) return false;

    this.run.gold -= cost;
    this.run.runStats.totalGoldSpent += cost;
    this.levelUpRerollCount += 1;
    this.pendingLevelUpChoices = this.rollLevelUpChoices();
    this.ctx.sound.play('ui_click');
    triggerGamepadRumble(30, 0.12, 0.28, this.ctx.saveData.settings.hapticsEnabled);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  selectLevelUp(choiceId: string): boolean {
    if (!this.run || this.run.phase !== 'level_up') return false;
    const picked = this.pendingLevelUpChoices.find((c) => c.id === choiceId);
    if (!picked) return false;

    this.run.levelUpStatDeltas.push(picked.statDelta);
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    this.pendingLevelUpChoices = [];
    this.recomputeStats(true);
    this.ctx.sound.play('upgrade');
    this.advancePostWavePhase();
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  selectWeaponMod(modId: string): boolean {
    if (!this.run || this.run.phase !== 'weapon_mod_pick') return false;
    const picked = this.pendingWeaponModChoices.find((m) => m.id === modId);
    if (!picked) return false;

    if (!this.run.weaponModIds.includes(picked.id)) {
      this.run.weaponModIds.push(picked.id);
    }
    this.pendingWeaponModChoices = [];
    this.recomputeStats(true);
    this.ctx.sound.play('upgrade', { pitchScale: 1.18 });
    triggerHaptic([20, 20, 36], this.ctx.saveData.settings.hapticsEnabled);
    this.advancePostWavePhase();
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  // ===================== SHOP COMMANDS =====================

  private getCurrentRerollCost(): number {
    if (!this.run) return 0;
    const hasFreeFirst = this.cachedStats.activeSpecialEffects.includes('free_first_reroll');
    return computeRerollCost(this.run.currentWave, this.run.rerollCountThisShop, hasFreeFirst);
  }

  buyOffer(slotIndex: number): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    const res = buyShopOffer({
      offers: this.run.shopOffers,
      slotIndex,
      gold: this.run.gold,
      ownedItems: this.run.ownedItems,
      equippedModules: this.run.equippedModules,
      autoMerge: true,
      nextInstanceId: () => {
        this.moduleInstanceSeq += 1;
        return `rl_mod_${this.moduleInstanceSeq}`;
      },
    });
    if (!res.ok) return false;

    const prevGold = this.run.gold;
    this.run.gold = res.gold;
    this.run.runStats.totalGoldSpent += Math.max(0, prevGold - res.gold);
    this.run.shopOffers = res.offers;
    this.run.ownedItems = res.ownedItems;
    this.run.equippedModules = res.equippedModules;
    this.recomputeStats(true);
    this.persistCheckpoint();
    this.ctx.sound.play(res.mergeCount > 0 ? 'upgrade' : 'pickup');
    if (res.mergeCount > 0) {
      triggerHaptic([16, 18, 28], this.ctx.saveData.settings.hapticsEnabled);
    } else {
      triggerGamepadRumble(30, 0.12, 0.28, this.ctx.saveData.settings.hapticsEnabled);
    }
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  rerollShop(): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    const cost = this.getCurrentRerollCost();
    if (this.run.gold < cost) return false;

    this.run.gold -= cost;
    this.run.runStats.totalGoldSpent += cost;
    this.run.rerollCountThisShop += 1;
    this.run.shopOffers = generateShopOffers({
      waveNumber: this.run.currentWave,
      luck: this.cachedStats.luck,
      shopDiscountPct: this.cachedStats.shopDiscountPct,
      ownedItems: this.run.ownedItems,
      equippedModules: this.run.equippedModules,
      weaponModIds: this.run.weaponModIds,
      previousOffers: this.run.shopOffers,
    });
    this.persistCheckpoint();
    this.ctx.sound.play('ui_click');
    triggerGamepadRumble(30, 0.12, 0.28, this.ctx.saveData.settings.hapticsEnabled);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  toggleShopLock(slotIndex: number): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    const before = this.run.shopOffers.find((o) => o.slotIndex === slotIndex);
    if (!before || before.purchased) return false;
    this.run.shopOffers = toggleShopSlotLock(this.run.shopOffers, slotIndex);
    this.persistCheckpoint();
    this.ctx.sound.play('ui_click');
    triggerGamepadRumble(30, 0.12, 0.28, this.ctx.saveData.settings.hapticsEnabled);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  mergeModules(indexA: number, indexB: number): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    const res = mergeTwoModules(this.run.equippedModules, indexA, indexB);
    if (!res.ok) return false;
    this.run.equippedModules = res.modules;
    this.recomputeStats(true);
    this.persistCheckpoint();
    this.ctx.sound.play('upgrade', { pitchScale: 1.15 });
    triggerHaptic([16, 18, 28], this.ctx.saveData.settings.hapticsEnabled);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  sellModule(moduleIndex: number): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    const res = sellEquippedModule({
      equippedModules: this.run.equippedModules,
      moduleIndex,
      gold: this.run.gold,
      waveNumber: this.run.currentWave,
    });
    if (!res.ok) return false;
    const prevGold = this.run.gold;
    this.run.gold = res.gold;
    this.run.runStats.totalGoldEarned += Math.max(0, res.gold - prevGold);
    this.run.equippedModules = res.equippedModules;
    this.recomputeStats(true);
    this.persistCheckpoint();
    this.ctx.sound.play('pickup');
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  startNextWave(): boolean {
    if (!this.run || this.run.phase !== 'shop') return false;
    if (this.run.currentWave >= ROGUELITE_TOTAL_WAVES) {
      this.finishRun(true);
      return true;
    }
    this.run.currentWave += 1;
    this.beginCurrentWave();
    this.ctx.flushSnapshotNow();
    return true;
  }

  // ===================== TEST / DEBUG HELPERS =====================

  /** Headless helper for deterministic wave testing (advances wave timer or injects wave index). */
  setWaveForTest(waveNumber: number): void {
    if (!this.run) return;
    this.run.currentWave = Math.max(1, Math.min(ROGUELITE_TOTAL_WAVES, Math.floor(waveNumber)));
    this.beginCurrentWave();
    this.ctx.flushSnapshotNow();
  }

  grantRunGoldAndXpForTest(gold: number, xp: number): void {
    if (!this.run) return;
    const player = this.ctx.movementSystem.getPlayerState();
    this.collectGoldAndXp(gold, xp, player.x, player.y, false);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
  }

  grantShopItemForTest(itemId: string): boolean {
    if (!this.run) return false;
    const def = getRogueliteShopItemDef(itemId);
    if (!def) return false;
    const cur = this.run.ownedItems[itemId] ?? 0;
    if (cur >= def.maxStacks) return false;
    this.run.ownedItems[itemId] = cur + 1;
    this.recomputeStats(true);
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: grants run-local Umami Gold without mutating mainline save. */
  debugGrantGold(amount: number): boolean {
    if (!this.isActive() || !this.run || !Number.isFinite(amount) || amount <= 0) {
      return false;
    }
    this.run.gold += Math.floor(amount);
    if (this.run.phase === 'shop') {
      this.persistCheckpoint();
    }
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: immediately finishes the active combat wave (slaying Boss if on a Boss wave). */
  debugFinishCurrentWave(killBoss = true): boolean {
    if (!this.isActive() || !this.run || this.run.phase !== 'combat') {
      return false;
    }
    this.resetWaveClearState();
    this.resetBossVictoryState();
    const wave = getRogueliteWaveConfig(this.run.currentWave);
    const slainBoss = wave.isBossWave && killBoss;
    this.waveTimeRemainingSec = 0;
    if (slainBoss && !this.bossKilledEarly) {
      this.bossKilledEarly = true;
      this.run.bossesSlain += 1;
      this.waveKills += 1;
      this.run.totalKills += 1;
      this.run.score += 500;
    }
    this.completeCurrentWave(wave, slainBoss);
    return true;
  }

  /** Debug helper: grants +1 pending level-up (resolved on wave completion). */
  debugGrantLevelUp(): boolean {
    if (!this.isActive() || !this.run) {
      return false;
    }
    this.run.level += 1;
    this.pendingLevelUps += 1;
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: jumps directly to any wave (1..24), resetting transient post-wave pick queues. */
  debugJumpToWave(waveNumber: number): boolean {
    if (!this.isActive() || !this.run || !Number.isFinite(waveNumber)) {
      return false;
    }
    this.pendingLevelUps = 0;
    this.pendingLevelUpChoices = [];
    this.levelUpRerollCount = 0;
    this.levelUpBossLuckBonus = 0;
    this.pendingWeaponModChoices = [];
    this.run.currentWave = Math.max(1, Math.min(ROGUELITE_TOTAL_WAVES, Math.floor(waveNumber)));
    this.beginCurrentWave();
    this.ctx.flushSnapshotNow();
    return true;
  }

  /** Debug helper: opens the 3-choice exclusive weapon modification modal (defaults to Iron Spatula mods). */
  debugOpenWeaponModChoice(): boolean {
    if (!this.isActive() || !this.run) {
      return false;
    }
    const currentMods = getRogueliteWeaponModsForRun(this.run.weaponId, this.run.combatStyle);
    const unownedCurrent = currentMods.filter((m) => !this.run!.weaponModIds.includes(m.id));
    const spatulaMods = getWeaponModsForWeapon(DEFAULT_WEAPON_ID);
    const unownedSpatula = spatulaMods.filter((m) => !this.run!.weaponModIds.includes(m.id));
    const choices =
      unownedCurrent.length > 0
        ? unownedCurrent
        : currentMods.length > 0
          ? currentMods
          : unownedSpatula.length > 0
            ? unownedSpatula
            : spatulaMods;
    if (choices.length === 0) return false;
    this.pendingWeaponModChoices = [...choices];
    this.run.phase = 'weapon_mod_pick';
    this.ctx.input.clearAll();
    this.ctx.sound.play('ui_open');
    this.bumpColdRevision();
    this.ctx.flushSnapshotNow();
    return true;
  }

  // ===================== SNAPSHOT BUILDERS =====================

  buildHotSnapshot(): RogueliteHotSnapshot {
    if (!this.run || this.ctx.sceneMachine.state !== 'roguelite') {
      return IDLE_ROGUELITE_HOT_SNAPSHOT;
    }
    const xpToNext = computeRogueliteXpForNextLevel(this.run.level);
    const bossEnemy = this.ctx.combatSystem.enemies.find((e) => e.isBoss && e.hp > 0);
    const activeBoss: ActiveBossSnapshot | null = bossEnemy
      ? {
          name: bossEnemy.bossName ?? bossEnemy.bossNameZh ?? 'Stage Boss',
          nameZh: bossEnemy.bossNameZh ?? '生态头领',
          hp: Math.max(0, Math.ceil(bossEnemy.hp)),
          maxHp: bossEnemy.maxHp,
          telegraphing: bossEnemy.bossSkillPhase === 'telegraph',
          enraged: Boolean(bossEnemy.bossEnraged),
        }
      : null;
    const bossVictoryHoldProgress =
      this.bossVictorySettleActive && this.bossRewardCollected
        ? Math.round(
            Math.max(
              0,
              Math.min(
                1,
                this.bossVictorySettleTimerSec / ROGUELITE_BOSS_VICTORY_POST_COLLECT_HOLD_SEC,
              ),
            ) * 100,
          ) / 100
        : 0;

    return {
      active: true,
      waveTimeRemainingSec: Math.round(this.waveTimeRemainingSec * 10) / 10,
      waveDurationSec: this.waveDurationSec,
      hp: Math.max(0, Math.round(this.ctx.combatSystem.playerHealth.current)),
      maxHp: this.cachedStats.maxHp,
      shieldHp: Math.max(0, Math.round(this.shieldHp)),
      gold: this.run.gold,
      leftoverBountyPool: this.run.leftoverBountyPool,
      level: this.run.level,
      xp: this.run.xp,
      xpToNextLevel: xpToNext,
      xpRatio: xpToNext > 0 ? Math.min(1, Math.round((this.run.xp / xpToNext) * 1000) / 1000) : 0,
      waveKills: this.waveKills,
      activeEnemyCount: this.ctx.combatSystem.enemies.length,
      activeBoss,
      waveClearActive: this.waveClearSettleActive,
      bossVictoryActive: this.bossVictorySettleActive,
      bossVictoryRewardItemId: this.bossVictoryRevealedItemId,
      bossVictoryRewardWeaponModId: this.bossVictoryRevealedWeaponModId,
      bossVictoryRewardCollected: this.bossVictorySettleActive && this.bossRewardCollected,
      bossVictoryFallbackGold: this.bossVictorySettleActive ? this.bossVictoryFallbackGold : 0,
      bossVictoryHoldProgress,
      bossVictorySpeedBonusGold: this.bossVictorySettleActive ? this.bossVictorySpeedBonusGold : 0,
      bossVictorySpeedBonusXp: this.bossVictorySettleActive ? this.bossVictorySpeedBonusXp : 0,
      bossVictorySpeedBonusSec: this.bossVictorySettleActive ? this.bossVictorySpeedBonusSec : 0,
      moduleCooldowns: this.autoModuleSystem.getCooldownSnapshots(this.run.equippedModules),
    };
  }

  buildColdSnapshot(): RogueliteColdSnapshot {
    if (this.cachedColdSnapshot !== null && this.cachedColdRevision === this.coldRevision) {
      return this.cachedColdSnapshot;
    }
    this.cachedColdRevision = this.coldRevision;
    const isActive = this.run !== null && this.ctx.sceneMachine.state === 'roguelite';
    const wave = getRogueliteWaveConfig(this.run?.currentWave ?? 1);
    const snap: RogueliteColdSnapshot = {
      active: isActive,
      runId: this.run?.runId ?? null,
      phase: this.run?.phase ?? 'combat',
      currentWave: wave.waveNumber,
      totalWaves: ROGUELITE_TOTAL_WAVES,
      stageIndex: wave.stageIndex,
      floorIndex: wave.floorIndex,
      biomeId: wave.biomeId,
      isBossWave: wave.isBossWave,
      weaponId: this.run?.weaponId ?? DEFAULT_WEAPON_ID,
      combatStyle: this.run?.combatStyle ?? DEFAULT_ROGUELITE_COMBAT_STYLE,
      archetypeId: this.run?.archetypeId ?? DEFAULT_CHEF_ARCHETYPE_ID,
      level: this.run?.level ?? 1,
      ownedItems: this.run ? { ...this.run.ownedItems } : {},
      equippedModules: this.run ? this.run.equippedModules.map((m) => ({ ...m })) : [],
      weaponModIds: this.run ? [...this.run.weaponModIds] : [],
      shopOffers: this.run ? this.run.shopOffers.map((o) => ({ ...o })) : [],
      rerollCost: this.run ? this.getCurrentRerollCost() : 0,
      rerollCountThisShop: this.run?.rerollCountThisShop ?? 0,
      levelUpRerollCost: this.run ? this.getCurrentLevelUpRerollCost() : 0,
      pendingLevelUps: this.pendingLevelUps,
      pendingLevelUpChoices: [...this.pendingLevelUpChoices],
      pendingWeaponModChoices: [...this.pendingWeaponModChoices],
      computedStats: this.cachedStats,
      totalKills: this.run?.totalKills ?? 0,
      bossesSlain: this.run?.bossesSlain ?? 0,
      score: this.run?.score ?? 0,
      bossKilledEarly: this.bossKilledEarly,
      lastBossRewardItemId: this.lastBossRewardItemId,
      hasResumableRun: this.cachedHasResumableRun,
      runStats: this.run ? { ...this.run.runStats } : createEmptyRogueliteRunStats(),
      meta: { ...this.cachedMeta },
      history: this.cachedHistory,
    };
    this.cachedColdSnapshot = snap;
    return snap;
  }

  getEquippedModules(): readonly RogueliteEquippedModule[] {
    return this.run?.equippedModules ?? [];
  }

  getLockedWeaponDef() {
    return getRogueliteWeaponDef(this.getLockedWeaponId());
  }
}
