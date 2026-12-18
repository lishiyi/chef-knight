import type { TimeScaleOption } from '@/config/constants';
import { type FeatureFlags, getFeatureFlags } from '@/config/featureFlags';
import {
  type AchievementId,
  type AggregatedBlessingModifiers,
  BIOME_BOSS_BY_BIOME,
  BIOMES,
  BIOMES_BY_ID,
  type BiomeId,
  type BlessingSynergyId,
  type CurrencyType,
  computeGourmetCriticReward,
  computeTrophyBonuses,
  computeWeaponMasteryBonuses,
  type DataValidationResult,
  ENEMIES_BY_ID,
  getCharcoalRushDurationSec,
  getDailyFeaturedWeaponId,
  getHighestUnlockedBiomeOrder,
  getWeaponActiveMasteryBonus,
  hasIngredientsForRecipe,
  INGREDIENTS_BY_ID,
  isKitchenRushUnlocked,
  type Locale,
  type OfferedBlessing,
  RECIPES_BY_ID,
  resolveDungeonDifficulty,
  type SignatureSkillId,
  type TrophyBonusTotals,
  t,
  type WeaponActiveMasteryBonus,
  type WeaponId,
  type WeaponMasteryBonusTotals,
} from '@/data';
import type { RogueliteRunHistoryEntry } from '@/data/roguelite';
import type { CanvasRenderer } from '@/game/render';
import {
  type CombatSystem,
  type ComputedStats,
  type CookingSystem,
  countAffordableSkills,
  type MovementSystem,
  PLAYER_DAMAGE_VIGNETTE_SEC,
  type ProgressionSystem,
} from '@/game/systems';
import type { EnemyEntity } from './DungeonEntities';
import type { DungeonRoomRuntime, RunRuntimeState } from './EngineTypes';
import type { EventBus, GameSceneState } from './EventBus';
import type { InputManager } from './InputManager';
import type {
  ActiveQuestState,
  BiomeBestRecord,
  SaveData,
  SavePersistenceStatus,
  SaveSettings,
} from './SaveManager';
import { type DungeonRoomKind, ROOM_KIND_META, type SceneLayout } from './SceneLayout';
import type {
  AchievementToastSnapshot,
  ActiveBossSnapshot,
  ActiveModalKind,
  ArenaSnapshot,
  CameraSnapshot,
  ColdGameSnapshot,
  CookingStationSnapshot,
  DungeonRoomMapSnapshot,
  EngineDiagnosticsSnapshot,
  GourmetCriticOrderItemSnapshot,
  GourmetCriticSnapshot,
  HotGameSnapshot,
  LayeredGameSnapshot,
  MinimapRoomSnapshot,
  NearbyInteractableSnapshot,
  PlayerSnapshot,
  ReadonlyGameSnapshot,
  ReunionFeastIngredientStatus,
  ReunionFeastSnapshot,
  RogueliteColdSnapshot,
  RogueliteHotSnapshot,
  RunDamageBreakdown,
  RunLiveSnapshot,
  RunSummarySnapshot,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
  UiNoticeSnapshot,
} from './Snapshot';

export interface SnapshotBuildContext {
  readonly scene: GameSceneState;
  readonly activeModal: ActiveModalKind;
  readonly saveData: SaveData;
  readonly saveStatus: SavePersistenceStatus;
  readonly effectiveStats: ComputedStats;
  readonly cachedBlessingMods: AggregatedBlessingModifiers;
  readonly runState: RunRuntimeState;
  readonly activeLayout: SceneLayout;
  readonly layerRooms: ReadonlyMap<string, DungeonRoomRuntime>;
  readonly currentRoomId: string;
  readonly areRoomDoorsLocked: boolean;
  readonly layerKillTarget: number;
  readonly layerDamageMult: number;
  readonly lastRunSummary: RunSummarySnapshot | null;
  readonly movementSystem: MovementSystem;
  readonly combatSystem: CombatSystem;
  readonly cookingSystem: CookingSystem;
  readonly progressionSystem: ProgressionSystem;
  readonly renderer: CanvasRenderer;
  readonly input: InputManager;
  readonly eventBus: EventBus;
  readonly uiNotice: UiNoticeSnapshot | null;
  readonly achievementToast: AchievementToastSnapshot | null;
  readonly trophyToast: TrophyToastSnapshot | null;
  readonly synergyToast: SynergyToastSnapshot | null;
  readonly trophyFlashTimerSec: number;
  readonly playerHurtSeq: number;
  readonly playerDamageVignetteTimerSec: number;
  readonly activeWeaponUnlockId: WeaponId | null;
  readonly criticCelebrateTimerSec: number;
  readonly harvestRushRemainingSec: number;
  readonly rushDisplayMaxSec: number;
  readonly rushStokeNonce: number;
  readonly pressureLidActive: boolean;
  readonly layerBanner: UiNoticeSnapshot | null;
  readonly featuredRecipeId: string | null;
  readonly cachedCanAffordActive: boolean;
  readonly cachedHasAlternativeCookable: boolean;
  readonly cachedTotalCookedDishes: number;
  readonly cachedAffordableSkillCount?: number;
  readonly cachedTrophyBonuses?: TrophyBonusTotals;
  readonly cachedWeaponMasteryBonuses?: WeaponMasteryBonusTotals;
  readonly cachedReunionFeast?: ReunionFeastSnapshot;
  readonly cachedGourmetCritic?: GourmetCriticSnapshot;
  readonly lateTierUnlocked: boolean;
  readonly endgameTierUnlocked: boolean;
  readonly moveSpeedMult: number;
  readonly fps: number;
  readonly timeScale: TimeScaleOption;
  readonly paused: boolean;
  readonly autoPausedByTab: boolean;
  readonly godMode: boolean;
  readonly oneHitKill: boolean;
  readonly timerFrozen: boolean;
  readonly damageDebugMult: number;
  readonly dropRateDebugMult: number;
  readonly runResetCount: number;
  readonly dataValidation: DataValidationResult;
  readonly rogueliteHot?: RogueliteHotSnapshot;
  readonly rogueliteCold?: RogueliteColdSnapshot;
}

const EMPTY_NUMBER_RECORD: Readonly<Record<string, number>> = Object.freeze({});

const FALLBACK_ROGUELITE_HOT: RogueliteHotSnapshot = Object.freeze({
  active: false,
  waveTimeRemainingSec: 0,
  waveDurationSec: 0,
  hp: 80,
  maxHp: 80,
  shieldHp: 0,
  gold: 0,
  leftoverBountyPool: 0,
  level: 1,
  xp: 0,
  xpToNextLevel: 14,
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

const FALLBACK_ROGUELITE_COLD: RogueliteColdSnapshot = Object.freeze({
  active: false,
  runId: null,
  phase: 'combat',
  currentWave: 1,
  totalWaves: 24,
  stageIndex: 1,
  floorIndex: 1,
  biomeId: 'fungal_foyer',
  isBossWave: false,
  weaponId: 'iron_spatula',
  combatStyle: 'melee',
  archetypeId: 'default_chef',
  level: 1,
  ownedItems: EMPTY_NUMBER_RECORD,
  equippedModules: Object.freeze([]),
  weaponModIds: Object.freeze([]),
  shopOffers: Object.freeze([]),
  rerollCost: 6,
  rerollCountThisShop: 0,
  levelUpRerollCost: 4,
  pendingLevelUps: 0,
  pendingLevelUpChoices: Object.freeze([]),
  pendingWeaponModChoices: Object.freeze([]),
  computedStats: Object.freeze({
    maxHp: 80,
    hpRegenPerSec: 0,
    armor: 0,
    armorDamageReduction: 0,
    damageTakenMult: 1,
    dodgePct: 0,
    flatDamage: 0,
    damageMult: 1,
    finalDamage: 18,
    attackSpeedMult: 1,
    attackSpeed: 1.6,
    critChancePct: 0.05,
    critDamageMult: 1.5,
    lifestealPct: 0,
    moveSpeedMult: 1,
    moveSpeed: 230,
    attackRangeMult: 1,
    attackRange: 112,
    pickupRadiusMult: 1,
    pickupRadius: 110,
    luck: 0,
    skillCooldownPct: 0,
    skillCooldownMult: 1,
    summonPowerMult: 1,
    shopDiscountPct: 0,
    enemyBulletSpeedMult: 1,
    activeSpecialEffects: Object.freeze([]),
    rawDeltas: Object.freeze({
      maxHp: 0,
      hpRegenPerSec: 0,
      armor: 0,
      dodgePct: 0,
      flatDamage: 0,
      damagePct: 0,
      attackSpeedPct: 0,
      critChancePct: 0,
      critDamagePct: 0,
      lifestealPct: 0,
      moveSpeedPct: 0,
      attackRangePct: 0,
      pickupRadiusPct: 0,
      luck: 0,
      skillCooldownPct: 0,
      summonPowerPct: 0,
      shopDiscountPct: 0,
      enemyBulletSpeedPct: 0,
    }),
  }),
  totalKills: 0,
  bossesSlain: 0,
  score: 0,
  bossKilledEarly: false,
  lastBossRewardItemId: null,
  hasResumableRun: false,
  runStats: Object.freeze({
    totalCombatSec: 0,
    eliteKills: 0,
    weaponDamage: 0,
    moduleDamage: 0,
    totalGoldEarned: 0,
    totalGoldSpent: 0,
    totalHitsTaken: 0,
    totalDodges: 0,
    totalHealing: 0,
    fastestBossKillSec: null,
    bossSpeedBonusGold: 0,
  }),
  meta: Object.freeze({
    version: 1,
    updatedAtIso: '',
    bestScore: 0,
    highestWave: 0,
    totalClears: 0,
    totalRuns: 0,
  }),
  history: Object.freeze([]),
});

function reuseRogueliteHot(
  prev: RogueliteHotSnapshot | null,
  next: RogueliteHotSnapshot,
): RogueliteHotSnapshot {
  const nextFrozen = next === FALLBACK_ROGUELITE_HOT || Object.isFrozen(next);
  if (nextFrozen && prev === next) return prev;
  if (
    prev !== null &&
    prev.active === next.active &&
    prev.waveTimeRemainingSec === next.waveTimeRemainingSec &&
    prev.waveDurationSec === next.waveDurationSec &&
    prev.hp === next.hp &&
    prev.maxHp === next.maxHp &&
    prev.shieldHp === next.shieldHp &&
    prev.gold === next.gold &&
    prev.leftoverBountyPool === next.leftoverBountyPool &&
    prev.level === next.level &&
    prev.xp === next.xp &&
    prev.xpToNextLevel === next.xpToNextLevel &&
    prev.xpRatio === next.xpRatio &&
    prev.waveKills === next.waveKills &&
    prev.activeEnemyCount === next.activeEnemyCount &&
    prev.waveClearActive === next.waveClearActive &&
    prev.bossVictoryActive === next.bossVictoryActive &&
    prev.bossVictoryRewardItemId === next.bossVictoryRewardItemId &&
    prev.bossVictoryRewardWeaponModId === next.bossVictoryRewardWeaponModId &&
    prev.bossVictoryRewardCollected === next.bossVictoryRewardCollected &&
    prev.bossVictoryFallbackGold === next.bossVictoryFallbackGold &&
    prev.bossVictoryHoldProgress === next.bossVictoryHoldProgress &&
    prev.bossVictorySpeedBonusGold === next.bossVictorySpeedBonusGold &&
    prev.bossVictorySpeedBonusXp === next.bossVictorySpeedBonusXp &&
    prev.bossVictorySpeedBonusSec === next.bossVictorySpeedBonusSec &&
    ((prev.activeBoss === null && next.activeBoss === null) ||
      (prev.activeBoss !== null &&
        next.activeBoss !== null &&
        prev.activeBoss.name === next.activeBoss.name &&
        prev.activeBoss.nameZh === next.activeBoss.nameZh &&
        prev.activeBoss.hp === next.activeBoss.hp &&
        prev.activeBoss.maxHp === next.activeBoss.maxHp &&
        prev.activeBoss.telegraphing === next.activeBoss.telegraphing &&
        prev.activeBoss.enraged === next.activeBoss.enraged)) &&
    prev.moduleCooldowns.length === next.moduleCooldowns.length &&
    prev.moduleCooldowns.every(
      (m, i) =>
        m.instanceId === next.moduleCooldowns[i]!.instanceId &&
        m.moduleId === next.moduleCooldowns[i]!.moduleId &&
        m.tier === next.moduleCooldowns[i]!.tier &&
        m.cooldownRatio === next.moduleCooldowns[i]!.cooldownRatio,
    )
  ) {
    return prev;
  }
  if (nextFrozen) {
    return next;
  }
  return {
    ...next,
    activeBoss: next.activeBoss ? { ...next.activeBoss } : null,
    moduleCooldowns: next.moduleCooldowns.map((m) => ({ ...m })),
  };
}

export function buildReunionFeastSnapshot(saveData: SaveData): ReunionFeastSnapshot {
  const unlocked = BIOMES.every((b) => saveData.clearedBiomes.includes(b.id));
  const requirements: ReunionFeastIngredientStatus[] = [];
  for (const biome of BIOMES) {
    const boss = BIOME_BOSS_BY_BIOME.get(biome.id);
    const lootEnemy = boss ? ENEMIES_BY_ID.get(boss.lootEnemyId) : undefined;
    const ingredientId = lootEnemy?.guaranteedDrop.ingredientId;
    const ingredient = ingredientId ? INGREDIENTS_BY_ID.get(ingredientId) : undefined;
    if (!ingredientId || !ingredient) continue;
    requirements.push({
      biomeId: biome.id,
      biomeNameZh: biome.nameZh,
      ingredientId,
      ingredientNameZh: ingredient.nameZh,
      owned: Math.max(0, Math.floor(saveData.inventory[ingredientId] ?? 0)),
      required: 1,
    });
  }
  const readyCount = requirements.filter((r) => r.owned >= r.required).length;
  const totalCount = requirements.length;
  const canHost = unlocked && totalCount > 0 && readyCount === totalCount;
  return {
    unlocked,
    canHost,
    alreadyHosted: saveData.endingSeen,
    readyCount,
    totalCount,
    requirements,
  };
}

export function buildGourmetCriticSnapshot(
  saveData: SaveData,
  dishPriceMult: number,
  criticCelebrateTimerSec: number,
): GourmetCriticSnapshot {
  const critic = saveData.gourmetCritic;
  const day = Math.max(1, saveData.businessDay);
  const active = Boolean(critic?.active && critic.items.length > 0);
  const celebrating = !active && criticCelebrateTimerSec > 0;
  const items: GourmetCriticOrderItemSnapshot[] = (critic?.items ?? []).map((item) => {
    const recipe = RECIPES_BY_ID.get(item.recipeId);
    const biome = BIOMES_BY_ID.get(item.sourceBiomeId);
    const canCookNow = recipe ? hasIngredientsForRecipe(recipe, saveData.inventory) : false;
    return {
      recipeId: item.recipeId,
      nameZh: recipe?.nameZh ?? item.recipeId,
      sourceBiomeId: item.sourceBiomeId,
      sourceBiomeNameZh: biome?.nameZh ?? item.sourceBiomeId,
      requiredCount: item.requiredCount,
      deliveredCount: item.deliveredCount,
      canCookNow,
      completed: item.deliveredCount >= item.requiredCount,
    };
  });

  const highestOrder = getHighestUnlockedBiomeOrder(saveData.unlockedBiomes);
  const rewardPreview =
    active && critic
      ? computeGourmetCriticReward({
          items: critic.items,
          dishPriceMult,
          recipeCookCounts: saveData.recipeCookCounts,
          highestBiomeOrder: highestOrder,
        })
      : null;

  return {
    active,
    celebrating,
    visitSeq: critic?.visitSeq ?? 0,
    daysRemaining: active && critic ? Math.max(1, critic.expiresAfterDay - day + 1) : 0,
    items,
    rewardPreview,
    reputationDishesRemaining: saveData.criticReputationDishesRemaining,
    reviewsCompleted: saveData.criticReviewsCompleted,
  };
}

export function buildActiveBossSnapshot(
  enemies: readonly EnemyEntity[],
): ActiveBossSnapshot | null {
  const boss = enemies.find((e) => e.isBoss);
  if (!boss) return null;
  return {
    name: boss.bossName ?? boss.bossNameZh ?? 'Biome Boss',
    nameZh: boss.bossNameZh ?? '生态头领',
    hp: Math.max(0, Math.ceil(boss.hp)),
    maxHp: boss.maxHp,
    telegraphing: boss.bossSkillPhase === 'telegraph',
    enraged: Boolean(boss.bossEnraged),
  };
}

export function buildDungeonRoomMapSnapshot(options: {
  readonly layerRooms: ReadonlyMap<string, DungeonRoomRuntime>;
  readonly currentRoomId: string;
  readonly combatSystem: CombatSystem;
  readonly runState: RunRuntimeState;
  readonly layerKillTarget: number;
  readonly doorsLocked: boolean;
}): DungeonRoomMapSnapshot {
  const { layerRooms, currentRoomId, combatSystem, runState, layerKillTarget, doorsLocked } =
    options;
  const activeRoom = layerRooms.get(currentRoomId);
  const activeKind: DungeonRoomKind = activeRoom?.kind ?? 'hub';
  const rooms: MinimapRoomSnapshot[] = [];
  for (const room of layerRooms.values()) {
    const isCurrent = room.id === currentRoomId;
    const enemiesLeft = isCurrent ? combatSystem.enemies.length : room.enemies.length;
    let chestsLeft = 0;
    const chests = isCurrent ? combatSystem.chests : room.chests;
    for (let i = 0; i < chests.length; i += 1) {
      if (!chests[i]!.opened) chestsLeft += 1;
    }
    let curiosLeft = 0;
    const curios = isCurrent ? combatSystem.curios : room.curios;
    for (let i = 0; i < curios.length; i += 1) {
      if (!curios[i]!.opened) curiosLeft += 1;
    }
    const hasPortalOrBoss =
      room.kind === 'hub' &&
      (isCurrent
        ? combatSystem.descentPortal !== null || runState.bossSpawned || runState.bigChestSpawned
        : room.descentPortal !== null ||
          (runState.layerIndex === 4 && runState.layerKills >= layerKillTarget));
    rooms.push({
      id: room.id,
      gx: room.gx,
      gy: room.gy,
      kind: room.kind,
      visited: room.visited,
      current: isCurrent,
      cleared:
        room.sealed ||
        (room.visited &&
          room.kind !== 'hub' &&
          enemiesLeft === 0 &&
          chestsLeft === 0 &&
          curiosLeft === 0),
      sealed: room.sealed,
      hasPortalOrBoss,
    });
  }
  return {
    currentRoomId,
    currentRoomKind: activeKind,
    currentRoomNameZh: ROOM_KIND_META[activeKind].nameZh,
    roomsExplored: runState.roomsExplored,
    doorsLocked,
    rooms,
  };
}

export function computeOnboardingHint(options: {
  readonly saveData: SaveData;
  readonly scene: GameSceneState;
  readonly isTouchDevice: boolean;
  readonly cachedTotalCookedDishes: number;
  readonly locale?: Locale;
}): string | null {
  const {
    saveData,
    scene,
    isTouchDevice,
    cachedTotalCookedDishes,
    locale = saveData.settings.locale,
  } = options;
  let anySkillPurchased = false;
  for (const key in saveData.skillLevels) {
    if ((saveData.skillLevels[key] ?? 0) > 0) {
      anySkillPurchased = true;
      break;
    }
  }
  if (anySkillPurchased || saveData.clearedBiomes.length > 0) {
    return null;
  }

  if (scene === 'dungeon') {
    return isTouchDevice
      ? t(locale, 'onboarding_step_2_touch')
      : t(locale, 'onboarding_step_2_desktop');
  }
  if (scene !== 'kitchen') {
    return null;
  }

  if (saveData.currencies.gold >= 15) {
    return t(locale, 'onboarding_step_4');
  }
  let hasIngredients = false;
  for (const key in saveData.inventory) {
    if ((saveData.inventory[key] ?? 0) > 0) {
      hasIngredients = true;
      break;
    }
  }
  const hasDishes = cachedTotalCookedDishes > 0;
  if (hasIngredients || hasDishes) {
    return t(locale, 'onboarding_step_3');
  }
  return isTouchDevice
    ? t(locale, 'onboarding_step_1_touch')
    : t(locale, 'onboarding_step_1_desktop');
}

// --- Zero-allocation structural reuse helpers ---

function reuseNumberRecord<K extends string>(
  prev: Readonly<Record<K, number>> | null,
  src: Readonly<Record<K, number>>,
): Readonly<Record<K, number>> {
  if (prev !== null) {
    let equal = true;
    let prevCount = 0;
    for (const key in prev) {
      prevCount += 1;
      if (prev[key] !== src[key]) {
        equal = false;
        break;
      }
    }
    if (equal) {
      let srcCount = 0;
      for (const _key in src) {
        srcCount += 1;
      }
      if (srcCount === prevCount) {
        return prev;
      }
    }
  }
  return { ...src };
}

function reuseStringArray<T extends string>(
  prev: readonly T[] | null,
  src: readonly T[],
): readonly T[] {
  if (prev !== null && prev.length === src.length) {
    let equal = true;
    for (let i = 0; i < src.length; i += 1) {
      if (prev[i] !== src[i]) {
        equal = false;
        break;
      }
    }
    if (equal) {
      return prev;
    }
  }
  return [...src];
}

function reuseMergedCookedDishes(
  prev: Readonly<Record<string, number>> | null,
  cooked: Readonly<Record<string, number>>,
  carried: Readonly<Record<string, number>> | undefined,
): Readonly<Record<string, number>> {
  const safeCarried = carried ?? EMPTY_NUMBER_RECORD;
  if (prev !== null) {
    let equal = true;
    for (const key in prev) {
      const c = cooked[key];
      const h = safeCarried[key];
      const inCooked = c !== undefined;
      const hasCarried = h !== undefined && h > 0;
      if (!inCooked && !hasCarried) {
        equal = false;
        break;
      }
      const expected = (c ?? 0) + (hasCarried ? h : 0);
      if (prev[key] !== expected) {
        equal = false;
        break;
      }
    }
    if (equal) {
      for (const key in cooked) {
        if (prev[key] === undefined) {
          equal = false;
          break;
        }
      }
    }
    if (equal) {
      for (const key in safeCarried) {
        const qty = safeCarried[key];
        if (qty !== undefined && qty > 0 && prev[key] === undefined) {
          equal = false;
          break;
        }
      }
    }
    if (equal) {
      return prev;
    }
  }
  const merged: Record<string, number> = { ...cooked };
  for (const key in safeCarried) {
    const qty = safeCarried[key];
    if (qty !== undefined && qty > 0) {
      merged[key] = (merged[key] ?? 0) + qty;
    }
  }
  return merged;
}

function reuseActiveQuests(
  prev: readonly ActiveQuestState[] | null,
  src: readonly ActiveQuestState[],
): readonly ActiveQuestState[] {
  if (prev !== null && prev.length === src.length) {
    let equal = true;
    for (let i = 0; i < src.length; i += 1) {
      const a = prev[i]!;
      const b = src[i]!;
      if (
        a.questId !== b.questId ||
        a.templateId !== b.templateId ||
        a.target !== b.target ||
        a.progress !== b.progress ||
        a.refreshTier !== b.refreshTier ||
        a.rewardRedGems !== b.rewardRedGems
      ) {
        equal = false;
        break;
      }
    }
    if (equal) {
      return prev;
    }
  }
  return src.map((q) => ({ ...q }));
}

function reuseBiomeBestRecords(
  prev: Readonly<Partial<Record<BiomeId, BiomeBestRecord>>> | null,
  src: Readonly<Partial<Record<BiomeId, BiomeBestRecord>>>,
): Readonly<Partial<Record<BiomeId, BiomeBestRecord>>> {
  if (prev !== null) {
    let equal = true;
    let prevCount = 0;
    for (const key in prev) {
      prevCount += 1;
      const k = key as BiomeId;
      const a = prev[k];
      const b = src[k];
      if (!a || !b) {
        if (a !== b) {
          equal = false;
          break;
        }
      } else if (
        a.bestRunKills !== b.bestRunKills ||
        a.bestClearRemainingSec !== b.bestClearRemainingSec
      ) {
        equal = false;
        break;
      }
    }
    if (equal) {
      let srcCount = 0;
      for (const _key in src) {
        srcCount += 1;
      }
      if (srcCount === prevCount) {
        return prev;
      }
    }
  }
  const next: Partial<Record<BiomeId, BiomeBestRecord>> = {};
  for (const key in src) {
    const k = key as BiomeId;
    const rec = src[k];
    if (rec) {
      next[k] = { ...rec };
    }
  }
  return next;
}

function reuseSettings(
  prev: Readonly<SaveSettings> | null,
  src: Readonly<SaveSettings>,
): Readonly<SaveSettings> {
  if (
    prev !== null &&
    prev.controlMode === src.controlMode &&
    prev.autoAttack === src.autoAttack &&
    prev.autoAim === src.autoAim &&
    prev.compactCone === src.compactCone &&
    prev.classicSharedTimer === src.classicSharedTimer &&
    prev.muted === src.muted &&
    prev.bgmEnabled === src.bgmEnabled &&
    prev.masterVolume === src.masterVolume &&
    prev.sfxVolume === src.sfxVolume &&
    prev.bgmVolume === src.bgmVolume &&
    prev.softCombatSfx === src.softCombatSfx &&
    prev.screenShakeEnabled === src.screenShakeEnabled &&
    prev.hitFlashEnabled === src.hitFlashEnabled &&
    prev.highContrastOverlay === src.highContrastOverlay &&
    prev.reducedPlayerVfx === src.reducedPlayerVfx &&
    prev.compactDamageNumbers === src.compactDamageNumbers &&
    prev.graphicsQuality === src.graphicsQuality &&
    prev.hapticsEnabled === src.hapticsEnabled &&
    prev.touchLeftHanded === src.touchLeftHanded &&
    prev.touchShowIdleGuide === src.touchShowIdleGuide &&
    prev.touchJoystickScale === src.touchJoystickScale &&
    prev.gamepadDeadzone === src.gamepadDeadzone &&
    prev.locale === src.locale &&
    prev.keyBindings.moveUp === src.keyBindings.moveUp &&
    prev.keyBindings.moveDown === src.keyBindings.moveDown &&
    prev.keyBindings.moveLeft === src.keyBindings.moveLeft &&
    prev.keyBindings.moveRight === src.keyBindings.moveRight &&
    prev.keyBindings.attack === src.keyBindings.attack &&
    prev.keyBindings.interact === src.keyBindings.interact
  ) {
    return prev;
  }
  return {
    ...src,
    keyBindings: { ...src.keyBindings },
  };
}

function reuseSaveStatus(
  prev: SavePersistenceStatus | null,
  src: SavePersistenceStatus,
): SavePersistenceStatus {
  if (
    prev !== null &&
    prev.loadOutcome === src.loadOutcome &&
    prev.readOnlyFutureVersion === src.readOnlyFutureVersion &&
    prev.detectedFutureVersion === src.detectedFutureVersion &&
    prev.readOnlyCrossTabConflict === src.readOnlyCrossTabConflict &&
    prev.writeFailureCount === src.writeFailureCount &&
    prev.retryExhausted === src.retryExhausted &&
    prev.lastWriteError === src.lastWriteError &&
    prev.writeFailureNoticeSeq === src.writeFailureNoticeSeq
  ) {
    return prev;
  }
  return { ...src };
}

function reuseFeatureFlags(
  prev: Readonly<FeatureFlags> | null,
  src: Readonly<FeatureFlags>,
): Readonly<FeatureFlags> {
  if (prev !== null) {
    let equal = true;
    for (const key in src) {
      const k = key as keyof FeatureFlags;
      if (prev[k] !== src[k]) {
        equal = false;
        break;
      }
    }
    if (equal) {
      return prev;
    }
  }
  return { ...src };
}

function reuseBlessingList(
  prev: readonly OfferedBlessing[] | null,
  src: readonly OfferedBlessing[],
): readonly OfferedBlessing[] {
  if (prev !== null && prev.length === src.length) {
    let equal = true;
    for (let i = 0; i < src.length; i += 1) {
      if (prev[i]!.id !== src[i]!.id || prev[i]!.rarity !== src[i]!.rarity) {
        equal = false;
        break;
      }
    }
    if (equal) {
      return prev;
    }
  }
  return src.map((b) => ({ id: b.id, rarity: b.rarity }));
}

function cloneComputedStats(src: ComputedStats): ComputedStats {
  return {
    ...src,
    unlockedSignatureSkills: [...src.unlockedSignatureSkills],
  };
}

function cloneTrophyBonuses(src: TrophyBonusTotals): TrophyBonusTotals {
  return {
    ...src,
    completedBiomeIds: [...src.completedBiomeIds],
  };
}

function cloneWeaponMasteryBonuses(src: WeaponMasteryBonusTotals): WeaponMasteryBonusTotals {
  return { ...src };
}

function cloneReunionFeastSnapshot(src: ReunionFeastSnapshot): ReunionFeastSnapshot {
  return {
    ...src,
    requirements: src.requirements.map((r) => ({ ...r })),
  };
}

function cloneGourmetCriticSnapshot(src: GourmetCriticSnapshot): GourmetCriticSnapshot {
  return {
    ...src,
    items: src.items.map((item) => ({ ...item })),
    rewardPreview: src.rewardPreview ? { ...src.rewardPreview } : null,
  };
}

function cloneRunSummarySnapshot(src: RunSummarySnapshot): RunSummarySnapshot {
  return {
    ...src,
    collectedIngredients: { ...src.collectedIngredients },
    unlockedRecipeIds: [...src.unlockedRecipeIds],
    damageBreakdown: { ...src.damageBreakdown },
  };
}

function cloneRogueliteHistoryEntry(h: RogueliteRunHistoryEntry): RogueliteRunHistoryEntry {
  return {
    ...h,
    equippedModules: h.equippedModules.map((m) => ({ ...m })),
    weaponModIds: [...h.weaponModIds],
    ownedItems: { ...h.ownedItems },
    runStats: { ...h.runStats },
    finalStats: {
      ...h.finalStats,
      activeSpecialEffects: [...h.finalStats.activeSpecialEffects],
      rawDeltas: { ...h.finalStats.rawDeltas },
    },
  };
}

function cloneRogueliteColdSnapshot(
  src: RogueliteColdSnapshot,
  clonedHistory: readonly RogueliteRunHistoryEntry[],
): RogueliteColdSnapshot {
  return {
    ...src,
    ownedItems: { ...src.ownedItems },
    equippedModules: src.equippedModules.map((m) => ({ ...m })),
    weaponModIds: [...src.weaponModIds],
    shopOffers: src.shopOffers.map((o) => ({ ...o })),
    pendingLevelUpChoices: src.pendingLevelUpChoices.map((c) => ({
      ...c,
      statDelta: { ...c.statDelta },
    })),
    pendingWeaponModChoices: src.pendingWeaponModChoices.map((m) => ({
      ...m,
      statDelta: { ...m.statDelta },
    })),
    computedStats: {
      ...src.computedStats,
      activeSpecialEffects: [...src.computedStats.activeSpecialEffects],
      rawDeltas: { ...src.computedStats.rawDeltas },
    },
    runStats: { ...src.runStats },
    meta: { ...src.meta },
    history: clonedHistory,
  };
}

function reuseActiveBossSnapshot(
  prev: ActiveBossSnapshot | null,
  enemies: readonly EnemyEntity[],
): ActiveBossSnapshot | null {
  let boss: EnemyEntity | undefined;
  for (let i = 0; i < enemies.length; i += 1) {
    if (enemies[i]!.isBoss) {
      boss = enemies[i];
      break;
    }
  }
  if (!boss) return null;
  const name = boss.bossName ?? boss.bossNameZh ?? 'Biome Boss';
  const nameZh = boss.bossNameZh ?? '生态头领';
  const hp = Math.max(0, Math.ceil(boss.hp));
  const maxHp = boss.maxHp;
  const telegraphing = boss.bossSkillPhase === 'telegraph';
  const enraged = Boolean(boss.bossEnraged);
  if (
    prev !== null &&
    prev.name === name &&
    prev.nameZh === nameZh &&
    prev.hp === hp &&
    prev.maxHp === maxHp &&
    prev.telegraphing === telegraphing &&
    prev.enraged === enraged
  ) {
    return prev;
  }
  return { name, nameZh, hp, maxHp, telegraphing, enraged };
}

function reuseDungeonRoomMapSnapshot(
  prev: DungeonRoomMapSnapshot | null,
  options: {
    readonly layerRooms: ReadonlyMap<string, DungeonRoomRuntime>;
    readonly currentRoomId: string;
    readonly combatSystem: CombatSystem;
    readonly runState: RunRuntimeState;
    readonly layerKillTarget: number;
    readonly doorsLocked: boolean;
  },
): DungeonRoomMapSnapshot {
  const { layerRooms, currentRoomId, combatSystem, runState, layerKillTarget, doorsLocked } =
    options;
  if (
    prev !== null &&
    prev.currentRoomId === currentRoomId &&
    prev.roomsExplored === runState.roomsExplored &&
    prev.doorsLocked === doorsLocked &&
    prev.rooms.length === layerRooms.size
  ) {
    let idx = 0;
    let equal = true;
    for (const room of layerRooms.values()) {
      const prevRoom = prev.rooms[idx];
      idx += 1;
      if (!prevRoom) {
        equal = false;
        break;
      }
      const isCurrent = room.id === currentRoomId;
      const enemiesLeft = isCurrent ? combatSystem.enemies.length : room.enemies.length;
      let chestsLeft = 0;
      const chests = isCurrent ? combatSystem.chests : room.chests;
      for (let i = 0; i < chests.length; i += 1) {
        if (!chests[i]!.opened) chestsLeft += 1;
      }
      let curiosLeft = 0;
      const curios = isCurrent ? combatSystem.curios : room.curios;
      for (let i = 0; i < curios.length; i += 1) {
        if (!curios[i]!.opened) curiosLeft += 1;
      }
      const hasPortalOrBoss =
        room.kind === 'hub' &&
        (isCurrent
          ? combatSystem.descentPortal !== null || runState.bossSpawned || runState.bigChestSpawned
          : room.descentPortal !== null ||
            (runState.layerIndex === 4 && runState.layerKills >= layerKillTarget));
      const cleared =
        room.sealed ||
        (room.visited &&
          room.kind !== 'hub' &&
          enemiesLeft === 0 &&
          chestsLeft === 0 &&
          curiosLeft === 0);
      if (
        prevRoom.id !== room.id ||
        prevRoom.gx !== room.gx ||
        prevRoom.gy !== room.gy ||
        prevRoom.kind !== room.kind ||
        prevRoom.visited !== room.visited ||
        prevRoom.current !== isCurrent ||
        prevRoom.cleared !== cleared ||
        prevRoom.sealed !== room.sealed ||
        prevRoom.hasPortalOrBoss !== hasPortalOrBoss
      ) {
        equal = false;
        break;
      }
    }
    if (equal) {
      return prev;
    }
  }
  return buildDungeonRoomMapSnapshot(options);
}

function reuseUiNotice(
  prev: UiNoticeSnapshot | null,
  src: UiNoticeSnapshot | null,
): UiNoticeSnapshot | null {
  if (!src) return null;
  if (prev !== null && prev.id === src.id && prev.text === src.text) {
    return prev;
  }
  return { ...src };
}

function reuseAchievementToast(
  prev: AchievementToastSnapshot | null,
  src: AchievementToastSnapshot | null,
): AchievementToastSnapshot | null {
  if (!src) return null;
  if (
    prev !== null &&
    prev.id === src.id &&
    prev.achievementId === src.achievementId &&
    prev.name === src.name &&
    prev.nameZh === src.nameZh
  ) {
    return prev;
  }
  return { ...src };
}

function reuseTrophyToast(
  prev: TrophyToastSnapshot | null,
  src: TrophyToastSnapshot | null,
): TrophyToastSnapshot | null {
  if (!src) return null;
  if (
    prev !== null &&
    prev.id === src.id &&
    prev.trophyId === src.trophyId &&
    prev.nameZh === src.nameZh &&
    prev.sourceNameZh === src.sourceNameZh &&
    prev.isBoss === src.isBoss &&
    prev.isNew === src.isNew &&
    prev.biomeSetCompletedNameZh === src.biomeSetCompletedNameZh &&
    prev.kind === src.kind &&
    prev.weaponId === src.weaponId
  ) {
    return prev;
  }
  return { ...src };
}

function reuseSynergyToast(
  prev: SynergyToastSnapshot | null,
  src: SynergyToastSnapshot | null,
): SynergyToastSnapshot | null {
  if (!src) return null;
  if (
    prev !== null &&
    prev.id === src.id &&
    prev.synergyId === src.synergyId &&
    prev.nameZh === src.nameZh &&
    prev.icon === src.icon &&
    prev.pair[0] === src.pair[0] &&
    prev.pair[1] === src.pair[1] &&
    prev.shortDescZh === src.shortDescZh &&
    prev.accentColor === src.accentColor
  ) {
    return prev;
  }
  return { ...src };
}

function reuseActiveWeaponMasteryBonus(
  prev: WeaponActiveMasteryBonus | null,
  next: WeaponActiveMasteryBonus,
): WeaponActiveMasteryBonus {
  if (
    prev !== null &&
    prev.weaponId === next.weaponId &&
    prev.stars === next.stars &&
    prev.damageBonusPct === next.damageBonusPct &&
    prev.rangeBonusPx === next.rangeBonusPx &&
    prev.arcBonusDeg === next.arcBonusDeg
  ) {
    return prev;
  }
  return next;
}

function reuseDamageBreakdown(
  prev: RunDamageBreakdown | null,
  next: RunDamageBreakdown,
): RunDamageBreakdown {
  if (
    prev !== null &&
    prev.basic === next.basic &&
    prev.signature === next.signature &&
    prev.blessing === next.blessing &&
    prev.other === next.other &&
    prev.total === next.total
  ) {
    return prev;
  }
  return next;
}

function reuseSignatureCooldowns(
  prev: Readonly<Record<SignatureSkillId, number>> | null,
  next: Readonly<Record<SignatureSkillId, number>>,
): Readonly<Record<SignatureSkillId, number>> {
  if (
    prev !== null &&
    prev.chain_lightning === next.chain_lightning &&
    prev.rolling_pin === next.rolling_pin &&
    prev.schnitzel_hammer === next.schnitzel_hammer &&
    prev.spinning_spatulas === next.spinning_spatulas
  ) {
    return prev;
  }
  return next;
}

/**
 * Stateful structural-sharing assembler for hot/cold layered snapshots.
 * Guarantees zero redundant collection clones on 20Hz dungeon ticks and preserves
 * stable object references for React 19 `useSyncExternalStore` selectors.
 */
export class SnapshotCache {
  // Cold collection & object caches
  private prevArena: ArenaSnapshot | null = null;
  private prevUiNotice: UiNoticeSnapshot | null = null;
  private prevAchievementToast: AchievementToastSnapshot | null = null;
  private prevTrophyToast: TrophyToastSnapshot | null = null;
  private prevSynergyToast: SynergyToastSnapshot | null = null;
  private prevLayerBanner: UiNoticeSnapshot | null = null;
  private prevCurrencies: Readonly<Record<CurrencyType, number>> | null = null;
  private prevInventory: Readonly<Record<string, number>> | null = null;
  private prevCookedDishes: Readonly<Record<string, number>> | null = null;
  private prevUnlockedBiomes: readonly BiomeId[] | null = null;
  private prevClearedBiomes: readonly BiomeId[] | null = null;
  private prevSpicyClearedBiomes: readonly BiomeId[] | null = null;
  private prevUnlockedRecipes: readonly string[] | null = null;
  private prevUnlockedSignatureSkills: readonly SignatureSkillId[] | null = null;
  private prevSkillLevels: Readonly<Record<string, number>> | null = null;
  private prevUnlockedWeapons: readonly WeaponId[] | null = null;
  private prevPendingWeaponUnlocks: readonly WeaponId[] | null = null;
  private prevActiveQuests: readonly ActiveQuestState[] | null = null;
  private prevUnlockedAchievements: readonly AchievementId[] | null = null;
  private prevEnemyKillCounts: Readonly<Record<string, number>> | null = null;
  private prevBossKillCounts: Readonly<Record<string, number>> | null = null;
  private prevBiomeBestRecords: Readonly<Partial<Record<BiomeId, BiomeBestRecord>>> | null = null;
  private prevCollectedTrophies: Readonly<Record<string, number>> | null = null;
  private prevTrophyPityCounts: Readonly<Record<string, number>> | null = null;
  private prevRecipeCookCounts: Readonly<Record<string, number>> | null = null;
  private prevWeaponKillCounts: Readonly<Record<string, number>> | null = null;
  private prevActiveWeaponMasteryBonus: WeaponActiveMasteryBonus | null = null;
  private prevWeaponRefinementMaterials: Readonly<Record<string, number>> | null = null;
  private prevWeaponRefinementPityCounts: Readonly<Record<string, number>> | null = null;
  private prevRefinedWeapons: Readonly<Record<string, number>> | null = null;
  private prevSettings: Readonly<SaveSettings> | null = null;
  private prevSaveStatus: SavePersistenceStatus | null = null;
  private prevFeatureFlags: Readonly<FeatureFlags> | null = null;

  // Cold defensive-copy & fallback-memoization caches
  private prevEffectiveStatsSrc: ComputedStats | null = null;
  private prevEffectiveStats: ComputedStats | null = null;
  private prevTrophyBonusesSrc: TrophyBonusTotals | null = null;
  private prevFallbackTrophyRef: Readonly<Record<string, number>> | null = null;
  private prevTrophyBonuses: TrophyBonusTotals | null = null;
  private prevWeaponMasteryBonusesSrc: WeaponMasteryBonusTotals | null = null;
  private prevFallbackWeaponKillsRef: Readonly<Record<string, number>> | null = null;
  private prevWeaponMasteryBonuses: WeaponMasteryBonusTotals | null = null;
  private prevReunionFeastSrc: ReunionFeastSnapshot | null = null;
  private prevFallbackReunionClearedRef: readonly BiomeId[] | null = null;
  private prevFallbackReunionInventoryRef: Readonly<Record<string, number>> | null = null;
  private prevFallbackReunionEndingSeen = false;
  private prevReunionFeast: ReunionFeastSnapshot | null = null;
  private prevGourmetCriticSrc: GourmetCriticSnapshot | null = null;
  private prevFallbackCriticDay = -1;
  private prevFallbackCriticInventoryRef: Readonly<Record<string, number>> | null = null;
  private prevFallbackCriticUnlockedBiomesRef: readonly BiomeId[] | null = null;
  private prevFallbackCriticCookCountsRef: Readonly<Record<string, number>> | null = null;
  private prevFallbackCriticRepRemaining = -1;
  private prevFallbackCriticReviewsCompleted = -1;
  private prevFallbackCriticDishPriceMult = Number.NaN;
  private prevFallbackCriticCelebrating = false;
  private prevFallbackCriticActive = false;
  private prevFallbackCriticVisitSeq = -1;
  private prevFallbackCriticExpiresAfterDay = -1;
  private prevFallbackCriticItems:
    | readonly {
        readonly recipeId: string;
        readonly sourceBiomeId: BiomeId;
        readonly requiredCount: number;
        readonly deliveredCount: number;
      }[]
    | null = null;
  private prevGourmetCritic: GourmetCriticSnapshot | null = null;
  private prevLastRunSummarySrc: RunSummarySnapshot | null = null;
  private prevLastRunSummary: RunSummarySnapshot | null = null;
  private prevRogueliteColdSrc: RogueliteColdSnapshot | null = null;
  private prevRogueliteCold: RogueliteColdSnapshot | null = null;
  private prevRogueliteHistorySrc: readonly RogueliteRunHistoryEntry[] | null = null;
  private prevRogueliteHistory: readonly RogueliteRunHistoryEntry[] | null = null;

  // Hot sub-slice caches
  private prevPlayer: PlayerSnapshot | null = null;
  private prevCamera: CameraSnapshot | null = null;
  private prevNearbyInteractable: NearbyInteractableSnapshot | null = null;
  private prevRunCollectedIngredients: Readonly<Record<string, number>> | null = null;
  private prevRunUnlockedRecipeIds: readonly string[] | null = null;
  private prevRunDamageBreakdown: RunDamageBreakdown | null = null;
  private prevRunSignatureCooldowns: Readonly<Record<SignatureSkillId, number>> | null = null;
  private prevRunPendingBlessingChoices: readonly OfferedBlessing[] | null = null;
  private prevRunActiveBlessings: readonly OfferedBlessing[] | null = null;
  private prevRunActiveSynergyIds: readonly BlessingSynergyId[] | null = null;
  private prevRunActiveBoss: ActiveBossSnapshot | null = null;
  private prevRunRoomMap: DungeonRoomMapSnapshot | null = null;
  private prevRun: RunLiveSnapshot | null = null;
  private prevCooking: CookingStationSnapshot | null = null;
  private prevRogueliteHot: RogueliteHotSnapshot | null = null;
  private prevDiagnostics: EngineDiagnosticsSnapshot | null = null;

  // Layered root caches
  private prevCold: ColdGameSnapshot | null = null;
  private prevHot: HotGameSnapshot | null = null;
  private prevFull: ReadonlyGameSnapshot | null = null;
  private prevLayered: LayeredGameSnapshot | null = null;

  build(ctx: SnapshotBuildContext): LayeredGameSnapshot {
    const {
      scene,
      activeModal,
      saveData,
      effectiveStats,
      cachedBlessingMods,
      runState,
      activeLayout,
      layerRooms,
      currentRoomId,
      areRoomDoorsLocked,
      layerKillTarget,
      layerDamageMult,
      lastRunSummary,
      movementSystem,
      combatSystem,
      cookingSystem,
      progressionSystem,
      renderer,
      input,
      eventBus,
      uiNotice,
      achievementToast,
      trophyToast,
      synergyToast,
      trophyFlashTimerSec,
      playerHurtSeq,
      playerDamageVignetteTimerSec,
      activeWeaponUnlockId,
      criticCelebrateTimerSec,
      layerBanner,
      featuredRecipeId,
      cachedCanAffordActive,
      cachedHasAlternativeCookable,
      cachedTotalCookedDishes,
      lateTierUnlocked,
      endgameTierUnlocked,
      moveSpeedMult,
      fps,
      timeScale,
      paused,
      autoPausedByTab,
      godMode,
      oneHitKill,
      timerFrozen,
      damageDebugMult,
      dropRateDebugMult,
      runResetCount,
      dataValidation,
    } = ctx;

    // --- 1. Assemble COLD slice with zero-allocation structural reuse ---
    const arena: ArenaSnapshot =
      this.prevArena !== null &&
      this.prevArena.width === activeLayout.width &&
      this.prevArena.height === activeLayout.height &&
      this.prevArena.wallThickness === activeLayout.wallThickness &&
      this.prevArena.titleZh === activeLayout.titleZh
        ? this.prevArena
        : {
            width: activeLayout.width,
            height: activeLayout.height,
            wallThickness: activeLayout.wallThickness,
            titleZh: activeLayout.titleZh,
          };
    this.prevArena = arena;

    const nextUiNotice = reuseUiNotice(this.prevUiNotice, uiNotice);
    this.prevUiNotice = nextUiNotice;
    const nextAchievementToast = reuseAchievementToast(this.prevAchievementToast, achievementToast);
    this.prevAchievementToast = nextAchievementToast;
    const nextTrophyToast = reuseTrophyToast(this.prevTrophyToast, trophyToast);
    this.prevTrophyToast = nextTrophyToast;
    const nextSynergyToast = reuseSynergyToast(this.prevSynergyToast, synergyToast);
    this.prevSynergyToast = nextSynergyToast;
    const nextLayerBanner = reuseUiNotice(this.prevLayerBanner, layerBanner);
    this.prevLayerBanner = nextLayerBanner;

    const currencies = reuseNumberRecord(this.prevCurrencies, saveData.currencies);
    this.prevCurrencies = currencies;
    const inventory = reuseNumberRecord(this.prevInventory, saveData.inventory);
    this.prevInventory = inventory;
    const cookedDishes = reuseMergedCookedDishes(
      this.prevCookedDishes,
      saveData.cookedDishes,
      saveData.carriedDishes,
    );
    this.prevCookedDishes = cookedDishes;

    const unlockedBiomes = reuseStringArray(this.prevUnlockedBiomes, saveData.unlockedBiomes);
    this.prevUnlockedBiomes = unlockedBiomes;
    const clearedBiomes = reuseStringArray(this.prevClearedBiomes, saveData.clearedBiomes);
    this.prevClearedBiomes = clearedBiomes;
    const preferredDifficulty = resolveDungeonDifficulty(saveData.preferredDifficulty);
    const spicyClearedBiomes = reuseStringArray(
      this.prevSpicyClearedBiomes,
      saveData.spicyClearedBiomes,
    );
    this.prevSpicyClearedBiomes = spicyClearedBiomes;
    const unlockedRecipes = reuseStringArray(this.prevUnlockedRecipes, saveData.unlockedRecipes);
    this.prevUnlockedRecipes = unlockedRecipes;
    const unlockedSignatureSkills = reuseStringArray(
      this.prevUnlockedSignatureSkills,
      effectiveStats.unlockedSignatureSkills,
    );
    this.prevUnlockedSignatureSkills = unlockedSignatureSkills;
    const skillLevels = reuseNumberRecord(this.prevSkillLevels, saveData.skillLevels);
    this.prevSkillLevels = skillLevels;

    const unlockedWeapons = reuseStringArray(this.prevUnlockedWeapons, saveData.unlockedWeapons);
    this.prevUnlockedWeapons = unlockedWeapons;
    const pendingWeaponUnlocks = reuseStringArray(
      this.prevPendingWeaponUnlocks,
      saveData.pendingWeaponUnlocks,
    );
    this.prevPendingWeaponUnlocks = pendingWeaponUnlocks;

    const activeQuests = reuseActiveQuests(this.prevActiveQuests, saveData.activeQuests);
    this.prevActiveQuests = activeQuests;
    const claimableQuestCount = progressionSystem.countClaimable(saveData.activeQuests);
    const affordableSkillCount =
      ctx.cachedAffordableSkillCount ??
      countAffordableSkills(
        saveData.skillLevels,
        saveData.currencies,
        lateTierUnlocked,
        endgameTierUnlocked,
      );

    let hasPositiveInv = false;
    for (const key in saveData.inventory) {
      if ((saveData.inventory[key] ?? 0) > 0) {
        hasPositiveInv = true;
        break;
      }
    }
    let hasPurchasedSkill = false;
    for (const key in saveData.skillLevels) {
      if ((saveData.skillLevels[key] ?? 0) > 0) {
        hasPurchasedSkill = true;
        break;
      }
    }
    const hasExistingSaveProgress =
      saveData.totalRunsCompleted > 0 ||
      saveData.currencies.gold > 0 ||
      saveData.currencies.greenGems > 0 ||
      saveData.currencies.redGems > 0 ||
      hasPositiveInv ||
      cachedTotalCookedDishes > 0 ||
      hasPurchasedSkill;

    const businessDay = Math.max(1, saveData.businessDay);
    const unlockedAchievements = reuseStringArray(
      this.prevUnlockedAchievements,
      saveData.unlockedAchievements,
    );
    this.prevUnlockedAchievements = unlockedAchievements;
    const enemyKillCounts = reuseNumberRecord(this.prevEnemyKillCounts, saveData.enemyKillCounts);
    this.prevEnemyKillCounts = enemyKillCounts;
    const bossKillCounts = reuseNumberRecord(this.prevBossKillCounts, saveData.bossKillCounts);
    this.prevBossKillCounts = bossKillCounts;
    const biomeBestRecords = reuseBiomeBestRecords(
      this.prevBiomeBestRecords,
      saveData.biomeBestRecords,
    );
    this.prevBiomeBestRecords = biomeBestRecords;
    const collectedTrophies = reuseNumberRecord(
      this.prevCollectedTrophies,
      saveData.collectedTrophies,
    );
    this.prevCollectedTrophies = collectedTrophies;
    const trophyPityCounts = reuseNumberRecord(
      this.prevTrophyPityCounts,
      saveData.trophyPityCounts,
    );
    this.prevTrophyPityCounts = trophyPityCounts;
    let trophyBonuses: TrophyBonusTotals;
    if (ctx.cachedTrophyBonuses !== undefined) {
      if (
        ctx.cachedTrophyBonuses === this.prevTrophyBonusesSrc &&
        this.prevTrophyBonuses !== null
      ) {
        trophyBonuses = this.prevTrophyBonuses;
      } else {
        trophyBonuses = cloneTrophyBonuses(ctx.cachedTrophyBonuses);
        this.prevTrophyBonusesSrc = ctx.cachedTrophyBonuses;
        this.prevFallbackTrophyRef = null;
        this.prevTrophyBonuses = trophyBonuses;
      }
    } else if (
      this.prevTrophyBonusesSrc === null &&
      this.prevFallbackTrophyRef === collectedTrophies &&
      this.prevTrophyBonuses !== null
    ) {
      trophyBonuses = this.prevTrophyBonuses;
    } else {
      trophyBonuses = cloneTrophyBonuses(computeTrophyBonuses(Object.keys(collectedTrophies)));
      this.prevTrophyBonusesSrc = null;
      this.prevFallbackTrophyRef = collectedTrophies;
      this.prevTrophyBonuses = trophyBonuses;
    }
    const recipeCookCounts = reuseNumberRecord(
      this.prevRecipeCookCounts,
      saveData.recipeCookCounts,
    );
    this.prevRecipeCookCounts = recipeCookCounts;
    const weaponKillCounts = reuseNumberRecord(
      this.prevWeaponKillCounts,
      saveData.weaponKillCounts,
    );
    this.prevWeaponKillCounts = weaponKillCounts;
    let weaponMasteryBonuses: WeaponMasteryBonusTotals;
    if (ctx.cachedWeaponMasteryBonuses !== undefined) {
      if (
        ctx.cachedWeaponMasteryBonuses === this.prevWeaponMasteryBonusesSrc &&
        this.prevWeaponMasteryBonuses !== null
      ) {
        weaponMasteryBonuses = this.prevWeaponMasteryBonuses;
      } else {
        weaponMasteryBonuses = cloneWeaponMasteryBonuses(ctx.cachedWeaponMasteryBonuses);
        this.prevWeaponMasteryBonusesSrc = ctx.cachedWeaponMasteryBonuses;
        this.prevFallbackWeaponKillsRef = null;
        this.prevWeaponMasteryBonuses = weaponMasteryBonuses;
      }
    } else if (
      this.prevWeaponMasteryBonusesSrc === null &&
      this.prevFallbackWeaponKillsRef === weaponKillCounts &&
      this.prevWeaponMasteryBonuses !== null
    ) {
      weaponMasteryBonuses = this.prevWeaponMasteryBonuses;
    } else {
      weaponMasteryBonuses = cloneWeaponMasteryBonuses(
        computeWeaponMasteryBonuses(weaponKillCounts),
      );
      this.prevWeaponMasteryBonusesSrc = null;
      this.prevFallbackWeaponKillsRef = weaponKillCounts;
      this.prevWeaponMasteryBonuses = weaponMasteryBonuses;
    }
    const activeWeaponMasteryBonus = reuseActiveWeaponMasteryBonus(
      this.prevActiveWeaponMasteryBonus,
      getWeaponActiveMasteryBonus(
        saveData.equippedWeaponId,
        saveData.weaponKillCounts[saveData.equippedWeaponId] ?? 0,
      ),
    );
    this.prevActiveWeaponMasteryBonus = activeWeaponMasteryBonus;

    const weaponRefinementMaterials = reuseNumberRecord(
      this.prevWeaponRefinementMaterials,
      saveData.weaponRefinementMaterials,
    );
    this.prevWeaponRefinementMaterials = weaponRefinementMaterials;
    const weaponRefinementPityCounts = reuseNumberRecord(
      this.prevWeaponRefinementPityCounts,
      saveData.weaponRefinementPityCounts,
    );
    this.prevWeaponRefinementPityCounts = weaponRefinementPityCounts;
    const refinedWeapons = reuseNumberRecord(this.prevRefinedWeapons, saveData.refinedWeapons);
    this.prevRefinedWeapons = refinedWeapons;

    const dailyFeaturedWeaponId = getDailyFeaturedWeaponId(businessDay, saveData.unlockedWeapons);
    const dailyFeaturedWeaponClaimed = saveData.dailyFeaturedWeaponClaimedDay === businessDay;
    const dailyFeaturedWeaponPrompted = saveData.dailyFeaturedWeaponPromptedDay === businessDay;
    const dailyFeaturedWeaponPromptDisabled = saveData.dailyFeaturedWeaponPromptDisabled;

    const lastInputKind = input.getLastInputKind();
    const gamepadConnected = input.isGamepadConnected();
    const gamepadLayout = input.getGamepadLayout();
    const gamepadName = input.getGamepadName();

    const settings = reuseSettings(this.prevSettings, saveData.settings);
    this.prevSettings = settings;
    const saveStatus = reuseSaveStatus(this.prevSaveStatus, ctx.saveStatus);
    this.prevSaveStatus = saveStatus;
    const featureFlags = reuseFeatureFlags(this.prevFeatureFlags, getFeatureFlags());
    this.prevFeatureFlags = featureFlags;

    let safeEffectiveStats: ComputedStats;
    if (effectiveStats === this.prevEffectiveStatsSrc && this.prevEffectiveStats !== null) {
      safeEffectiveStats = this.prevEffectiveStats;
    } else {
      safeEffectiveStats = cloneComputedStats(effectiveStats);
      this.prevEffectiveStatsSrc = effectiveStats;
      this.prevEffectiveStats = safeEffectiveStats;
    }

    let reunionFeast: ReunionFeastSnapshot;
    if (ctx.cachedReunionFeast !== undefined) {
      if (ctx.cachedReunionFeast === this.prevReunionFeastSrc && this.prevReunionFeast !== null) {
        reunionFeast = this.prevReunionFeast;
      } else {
        reunionFeast = cloneReunionFeastSnapshot(ctx.cachedReunionFeast);
        this.prevReunionFeastSrc = ctx.cachedReunionFeast;
        this.prevFallbackReunionClearedRef = null;
        this.prevFallbackReunionInventoryRef = null;
        this.prevReunionFeast = reunionFeast;
      }
    } else if (
      this.prevReunionFeastSrc === null &&
      this.prevFallbackReunionClearedRef === clearedBiomes &&
      this.prevFallbackReunionInventoryRef === inventory &&
      this.prevFallbackReunionEndingSeen === saveData.endingSeen &&
      this.prevReunionFeast !== null
    ) {
      reunionFeast = this.prevReunionFeast;
    } else {
      reunionFeast = buildReunionFeastSnapshot(saveData);
      this.prevReunionFeastSrc = null;
      this.prevFallbackReunionClearedRef = clearedBiomes;
      this.prevFallbackReunionInventoryRef = inventory;
      this.prevFallbackReunionEndingSeen = saveData.endingSeen;
      this.prevReunionFeast = reunionFeast;
    }

    let gourmetCritic: GourmetCriticSnapshot;
    if (ctx.cachedGourmetCritic !== undefined) {
      if (
        ctx.cachedGourmetCritic === this.prevGourmetCriticSrc &&
        this.prevGourmetCritic !== null
      ) {
        gourmetCritic = this.prevGourmetCritic;
      } else {
        gourmetCritic = cloneGourmetCriticSnapshot(ctx.cachedGourmetCritic);
        this.prevGourmetCriticSrc = ctx.cachedGourmetCritic;
        this.prevFallbackCriticItems = null;
        this.prevGourmetCritic = gourmetCritic;
      }
    } else {
      const rawCritic = saveData.gourmetCritic;
      const criticActive = Boolean(rawCritic?.active && rawCritic.items.length > 0);
      const criticCelebrating = !criticActive && criticCelebrateTimerSec > 0;
      const criticVisitSeq = rawCritic?.visitSeq ?? 0;
      const criticExpiresAfterDay = rawCritic?.expiresAfterDay ?? 0;
      const rawCriticItems = rawCritic?.items;
      let criticItemsEqual = false;
      if (this.prevFallbackCriticItems !== null) {
        const len = rawCriticItems?.length ?? 0;
        if (this.prevFallbackCriticItems.length === len) {
          criticItemsEqual = true;
          for (let i = 0; i < len; i += 1) {
            const a = this.prevFallbackCriticItems[i]!;
            const b = rawCriticItems![i]!;
            if (
              a.recipeId !== b.recipeId ||
              a.sourceBiomeId !== b.sourceBiomeId ||
              a.requiredCount !== b.requiredCount ||
              a.deliveredCount !== b.deliveredCount
            ) {
              criticItemsEqual = false;
              break;
            }
          }
        }
      }
      if (
        this.prevGourmetCriticSrc === null &&
        this.prevGourmetCritic !== null &&
        criticItemsEqual &&
        this.prevFallbackCriticDay === businessDay &&
        this.prevFallbackCriticInventoryRef === inventory &&
        this.prevFallbackCriticUnlockedBiomesRef === unlockedBiomes &&
        this.prevFallbackCriticCookCountsRef === recipeCookCounts &&
        this.prevFallbackCriticRepRemaining === saveData.criticReputationDishesRemaining &&
        this.prevFallbackCriticReviewsCompleted === saveData.criticReviewsCompleted &&
        this.prevFallbackCriticDishPriceMult === effectiveStats.dishPriceMult &&
        this.prevFallbackCriticCelebrating === criticCelebrating &&
        this.prevFallbackCriticActive === criticActive &&
        this.prevFallbackCriticVisitSeq === criticVisitSeq &&
        this.prevFallbackCriticExpiresAfterDay === criticExpiresAfterDay
      ) {
        gourmetCritic = this.prevGourmetCritic;
      } else {
        gourmetCritic = buildGourmetCriticSnapshot(
          saveData,
          effectiveStats.dishPriceMult,
          criticCelebrateTimerSec,
        );
        this.prevGourmetCriticSrc = null;
        this.prevFallbackCriticDay = businessDay;
        this.prevFallbackCriticInventoryRef = inventory;
        this.prevFallbackCriticUnlockedBiomesRef = unlockedBiomes;
        this.prevFallbackCriticCookCountsRef = recipeCookCounts;
        this.prevFallbackCriticRepRemaining = saveData.criticReputationDishesRemaining;
        this.prevFallbackCriticReviewsCompleted = saveData.criticReviewsCompleted;
        this.prevFallbackCriticDishPriceMult = effectiveStats.dishPriceMult;
        this.prevFallbackCriticCelebrating = criticCelebrating;
        this.prevFallbackCriticActive = criticActive;
        this.prevFallbackCriticVisitSeq = criticVisitSeq;
        this.prevFallbackCriticExpiresAfterDay = criticExpiresAfterDay;
        this.prevFallbackCriticItems = (rawCriticItems ?? []).map((item) => ({
          recipeId: item.recipeId,
          sourceBiomeId: item.sourceBiomeId,
          requiredCount: item.requiredCount,
          deliveredCount: item.deliveredCount,
        }));
        this.prevGourmetCritic = gourmetCritic;
      }
    }

    const onboardingHint = computeOnboardingHint({
      saveData,
      scene,
      isTouchDevice: input.isTouchDevice(),
      cachedTotalCookedDishes,
    });

    let safeLastRunSummary: RunSummarySnapshot | null;
    if (lastRunSummary === null) {
      safeLastRunSummary = null;
      this.prevLastRunSummarySrc = null;
      this.prevLastRunSummary = null;
    } else if (lastRunSummary === this.prevLastRunSummarySrc && this.prevLastRunSummary !== null) {
      safeLastRunSummary = this.prevLastRunSummary;
    } else {
      safeLastRunSummary = cloneRunSummarySnapshot(lastRunSummary);
      this.prevLastRunSummarySrc = lastRunSummary;
      this.prevLastRunSummary = safeLastRunSummary;
    }

    const rawRogueliteCold = ctx.rogueliteCold ?? FALLBACK_ROGUELITE_COLD;
    let rogueliteCold: RogueliteColdSnapshot;
    if (rawRogueliteCold === FALLBACK_ROGUELITE_COLD) {
      rogueliteCold = FALLBACK_ROGUELITE_COLD;
      this.prevRogueliteColdSrc = FALLBACK_ROGUELITE_COLD;
      this.prevRogueliteCold = FALLBACK_ROGUELITE_COLD;
    } else if (rawRogueliteCold === this.prevRogueliteColdSrc && this.prevRogueliteCold !== null) {
      rogueliteCold = this.prevRogueliteCold;
    } else {
      let clonedHistory: readonly RogueliteRunHistoryEntry[];
      if (
        rawRogueliteCold.history === this.prevRogueliteHistorySrc &&
        this.prevRogueliteHistory !== null
      ) {
        clonedHistory = this.prevRogueliteHistory;
      } else {
        clonedHistory = rawRogueliteCold.history.map(cloneRogueliteHistoryEntry);
        this.prevRogueliteHistorySrc = rawRogueliteCold.history;
        this.prevRogueliteHistory = clonedHistory;
      }
      rogueliteCold = cloneRogueliteColdSnapshot(rawRogueliteCold, clonedHistory);
      this.prevRogueliteColdSrc = rawRogueliteCold;
      this.prevRogueliteCold = rogueliteCold;
    }
    const prevC = this.prevCold;
    const cold: ColdGameSnapshot =
      prevC !== null &&
      prevC.scene === scene &&
      prevC.activeModal === activeModal &&
      prevC.selectedBiomeId === saveData.selectedBiomeId &&
      prevC.introSeen === saveData.introSeen &&
      prevC.endingSeen === saveData.endingSeen &&
      prevC.reunionFeast === reunionFeast &&
      prevC.gourmetCritic === gourmetCritic &&
      prevC.effectiveStats === safeEffectiveStats &&
      prevC.arena === arena &&
      prevC.uiNotice === nextUiNotice &&
      prevC.achievementToast === nextAchievementToast &&
      prevC.trophyToast === nextTrophyToast &&
      prevC.synergyToast === nextSynergyToast &&
      prevC.layerBanner === nextLayerBanner &&
      prevC.onboardingHint === onboardingHint &&
      prevC.currencies === currencies &&
      prevC.inventory === inventory &&
      prevC.cookedDishes === cookedDishes &&
      prevC.unlockedBiomes === unlockedBiomes &&
      prevC.clearedBiomes === clearedBiomes &&
      prevC.preferredDifficulty === preferredDifficulty &&
      prevC.spicyClearedBiomes === spicyClearedBiomes &&
      prevC.unlockedRecipes === unlockedRecipes &&
      prevC.unlockedSignatureSkills === unlockedSignatureSkills &&
      prevC.skillLevels === skillLevels &&
      prevC.lateTierUnlocked === lateTierUnlocked &&
      prevC.endgameTierUnlocked === endgameTierUnlocked &&
      prevC.equippedWeaponId === saveData.equippedWeaponId &&
      prevC.unlockedWeapons === unlockedWeapons &&
      prevC.pendingWeaponUnlocks === pendingWeaponUnlocks &&
      prevC.activeWeaponUnlockId === activeWeaponUnlockId &&
      prevC.affordableSkillCount === affordableSkillCount &&
      prevC.activeQuests === activeQuests &&
      prevC.claimableQuestCount === claimableQuestCount &&
      prevC.hasExistingSaveProgress === hasExistingSaveProgress &&
      prevC.totalRunsCompleted === saveData.totalRunsCompleted &&
      prevC.businessDay === businessDay &&
      prevC.unlockedAchievements === unlockedAchievements &&
      prevC.enemyKillCounts === enemyKillCounts &&
      prevC.bossKillCounts === bossKillCounts &&
      prevC.biomeBestRecords === biomeBestRecords &&
      prevC.collectedTrophies === collectedTrophies &&
      prevC.trophyPityCounts === trophyPityCounts &&
      prevC.trophyBonuses === trophyBonuses &&
      prevC.recipeCookCounts === recipeCookCounts &&
      prevC.weaponKillCounts === weaponKillCounts &&
      prevC.weaponMasteryBonuses === weaponMasteryBonuses &&
      prevC.activeWeaponMasteryBonus === activeWeaponMasteryBonus &&
      prevC.weaponRefinementMaterials === weaponRefinementMaterials &&
      prevC.weaponRefinementPityCounts === weaponRefinementPityCounts &&
      prevC.refinedWeapons === refinedWeapons &&
      prevC.dailyFeaturedWeaponId === dailyFeaturedWeaponId &&
      prevC.dailyFeaturedWeaponClaimed === dailyFeaturedWeaponClaimed &&
      prevC.dailyFeaturedWeaponPrompted === dailyFeaturedWeaponPrompted &&
      prevC.dailyFeaturedWeaponPromptDisabled === dailyFeaturedWeaponPromptDisabled &&
      prevC.controlMode === saveData.settings.controlMode &&
      prevC.autoAttack === saveData.settings.autoAttack &&
      prevC.lastInputKind === lastInputKind &&
      prevC.gamepadConnected === gamepadConnected &&
      prevC.gamepadLayout === gamepadLayout &&
      prevC.gamepadName === gamepadName &&
      prevC.muted === saveData.settings.muted &&
      prevC.bgmEnabled === saveData.settings.bgmEnabled &&
      prevC.bgmVolume === saveData.settings.bgmVolume &&
      prevC.sfxVolume === saveData.settings.sfxVolume &&
      prevC.softCombatSfx === saveData.settings.softCombatSfx &&
      prevC.locale === saveData.settings.locale &&
      prevC.settings === settings &&
      prevC.saveStatus === saveStatus &&
      prevC.lastRunSummary === safeLastRunSummary &&
      prevC.rogueliteCold === rogueliteCold &&
      prevC.featureFlags === featureFlags
        ? prevC
        : {
            scene,
            activeModal,
            selectedBiomeId: saveData.selectedBiomeId,
            introSeen: saveData.introSeen,
            endingSeen: saveData.endingSeen,
            reunionFeast,
            gourmetCritic,
            effectiveStats: safeEffectiveStats,
            arena,
            uiNotice: nextUiNotice,
            achievementToast: nextAchievementToast,
            trophyToast: nextTrophyToast,
            synergyToast: nextSynergyToast,
            layerBanner: nextLayerBanner,
            onboardingHint,
            currencies,
            inventory,
            cookedDishes,
            unlockedBiomes,
            clearedBiomes,
            preferredDifficulty,
            spicyClearedBiomes,
            unlockedRecipes,
            unlockedSignatureSkills,
            skillLevels,
            lateTierUnlocked,
            endgameTierUnlocked,
            equippedWeaponId: saveData.equippedWeaponId,
            unlockedWeapons,
            pendingWeaponUnlocks,
            activeWeaponUnlockId,
            affordableSkillCount,
            activeQuests,
            claimableQuestCount,
            hasExistingSaveProgress,
            totalRunsCompleted: saveData.totalRunsCompleted,
            businessDay,
            unlockedAchievements,
            enemyKillCounts,
            bossKillCounts,
            biomeBestRecords,
            collectedTrophies,
            trophyPityCounts,
            trophyBonuses,
            recipeCookCounts,
            weaponKillCounts,
            weaponMasteryBonuses,
            activeWeaponMasteryBonus,
            weaponRefinementMaterials,
            weaponRefinementPityCounts,
            refinedWeapons,
            dailyFeaturedWeaponId,
            dailyFeaturedWeaponClaimed,
            dailyFeaturedWeaponPrompted,
            dailyFeaturedWeaponPromptDisabled,
            controlMode: saveData.settings.controlMode,
            autoAttack: saveData.settings.autoAttack,
            lastInputKind,
            gamepadConnected,
            gamepadLayout,
            gamepadName,
            muted: saveData.settings.muted,
            bgmEnabled: saveData.settings.bgmEnabled,
            bgmVolume: saveData.settings.bgmVolume,
            sfxVolume: saveData.settings.sfxVolume,
            softCombatSfx: saveData.settings.softCombatSfx,
            locale: saveData.settings.locale,
            settings,
            saveStatus,
            lastRunSummary: safeLastRunSummary,
            rogueliteCold,
            featureFlags,
          };
    this.prevCold = cold;

    // --- 2. Assemble HOT slice with granular sub-slice structural reuse ---
    const rawPlayer = movementSystem.getPlayerState();
    const nearby = movementSystem.getNearbyInteractable();
    const hp = combatSystem.playerHealth;
    const combat = combatSystem.playerCombat;
    const activeCook = cookingSystem.getActiveCook();

    const px = Math.round(rawPlayer.x * 10) / 10;
    const py = Math.round(rawPlayer.y * 10) / 10;
    const pvx = Math.round(rawPlayer.vx);
    const pvy = Math.round(rawPlayer.vy);
    const php = Math.ceil(hp.current);
    const aimDeg = Math.round(((rawPlayer.aimAngleRad * 180) / Math.PI + 360) % 360);
    const cooldownRatio =
      combat.attackCooldownSec > 0
        ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
        : 0;
    const damageVignetteRatio =
      scene === 'dungeon' && saveData.settings.hitFlashEnabled && PLAYER_DAMAGE_VIGNETTE_SEC > 0
        ? Math.max(0, Math.min(1, playerDamageVignetteTimerSec / PLAYER_DAMAGE_VIGNETTE_SEC))
        : 0;

    const prevP = this.prevPlayer;
    const player: PlayerSnapshot =
      prevP !== null &&
      prevP.x === px &&
      prevP.y === py &&
      prevP.vx === pvx &&
      prevP.vy === pvy &&
      prevP.radius === rawPlayer.radius &&
      prevP.hp === php &&
      prevP.maxHp === hp.max &&
      prevP.attackCooldownRatio === cooldownRatio &&
      prevP.aimAngleRad === rawPlayer.aimAngleRad &&
      prevP.aimAngleDeg === aimDeg &&
      prevP.isMoving === rawPlayer.isMoving &&
      prevP.moveSpeedMult === moveSpeedMult &&
      prevP.hurtSeq === playerHurtSeq &&
      prevP.damageVignetteRatio === damageVignetteRatio
        ? prevP
        : {
            x: px,
            y: py,
            vx: pvx,
            vy: pvy,
            radius: rawPlayer.radius,
            hp: php,
            maxHp: hp.max,
            attackCooldownRatio: cooldownRatio,
            aimAngleRad: rawPlayer.aimAngleRad,
            aimAngleDeg: aimDeg,
            isMoving: rawPlayer.isMoving,
            moveSpeedMult,
            hurtSeq: playerHurtSeq,
            damageVignetteRatio,
          };
    this.prevPlayer = player;

    const camX = Math.round(renderer.camera.x);
    const camY = Math.round(renderer.camera.y);
    const camera: CameraSnapshot =
      this.prevCamera !== null && this.prevCamera.x === camX && this.prevCamera.y === camY
        ? this.prevCamera
        : { x: camX, y: camY };
    this.prevCamera = camera;

    let nearbyInteractable: NearbyInteractableSnapshot | null = null;
    if (nearby) {
      let labelZh = nearby.labelZh;
      let promptZh = nearby.promptZh;
      let icon = nearby.icon;
      if (nearby.kind === 'cauldron') {
        const rushUnlocked = isKitchenRushUnlocked(saveData.skillLevels);
        if (rushUnlocked) {
          const fmtCharcoalSec = Number(
            getCharcoalRushDurationSec(effectiveStats.harvestRushLevel).toFixed(2),
          );
          const isRushActive = ctx.harvestRushRemainingSec > 0;
          const hasCharcoal = saveData.emberCharcoal > 0;
          const locale = saveData.settings.locale;
          labelZh = isRushActive ? t(locale, 'rush_stoke_btn') : t(locale, 'rush_ignite_btn');
          promptZh = !hasCharcoal
            ? t(locale, 'cauldron_rush_no_charcoal_prompt')
            : isRushActive
              ? t(locale, 'cauldron_rush_stoke_prompt', { sec: fmtCharcoalSec })
              : t(locale, 'cauldron_rush_ignite_prompt', { sec: fmtCharcoalSec });
          icon = '🔥';
        }
      }
      const prevN = this.prevNearbyInteractable;
      nearbyInteractable =
        prevN !== null &&
        prevN.id === nearby.id &&
        prevN.kind === nearby.kind &&
        prevN.labelZh === labelZh &&
        prevN.promptZh === promptZh &&
        prevN.icon === icon
          ? prevN
          : {
              id: nearby.id,
              kind: nearby.kind,
              labelZh,
              promptZh,
              icon,
            };
    }
    this.prevNearbyInteractable = nearbyInteractable;

    const trophyFlashRatio = Math.max(0, Math.min(1, trophyFlashTimerSec / 0.9));

    // Hot: Run sub-slice
    const runTimeRemainingSec = Math.max(0, runState.timeRemainingSec);
    const layerPortalOpen =
      combatSystem.descentPortal !== null ||
      (layerRooms.get('hub')?.descentPortal ?? null) !== null;
    const remainingEnemies = combatSystem.enemies.length;
    const runCollectedIngredients = reuseNumberRecord(
      this.prevRunCollectedIngredients,
      runState.collectedIngredients,
    );
    this.prevRunCollectedIngredients = runCollectedIngredients;
    const runUnlockedRecipeIds = reuseStringArray(
      this.prevRunUnlockedRecipeIds,
      runState.unlockedRecipeIds,
    );
    this.prevRunUnlockedRecipeIds = runUnlockedRecipeIds;
    const runDamageBreakdown = reuseDamageBreakdown(
      this.prevRunDamageBreakdown,
      combatSystem.getDamageBreakdown(),
    );
    this.prevRunDamageBreakdown = runDamageBreakdown;
    const runSignatureCooldowns = reuseSignatureCooldowns(
      this.prevRunSignatureCooldowns,
      combatSystem.getSignatureCooldownRatios(
        effectiveStats.unlockedSignatureSkills,
        effectiveStats.signatureCooldownMult * cachedBlessingMods.sigCdMult,
        effectiveStats.rollingTurboLevel,
      ),
    );
    this.prevRunSignatureCooldowns = runSignatureCooldowns;
    const adrenalineRemainingSec = combatSystem.getAdrenalineRemainingSec();
    const comboCount = combatSystem.getComboCount();
    const feverRemainingSec = combatSystem.getFeverRemainingSec();
    const pendingBlessingChoices = reuseBlessingList(
      this.prevRunPendingBlessingChoices,
      runState.pendingBlessingChoices,
    );
    this.prevRunPendingBlessingChoices = pendingBlessingChoices;
    const activeBlessings = reuseBlessingList(
      this.prevRunActiveBlessings,
      runState.activeBlessings,
    );
    this.prevRunActiveBlessings = activeBlessings;
    const activeSynergyIds = reuseStringArray(
      this.prevRunActiveSynergyIds,
      cachedBlessingMods.activeSynergyIds,
    );
    this.prevRunActiveSynergyIds = activeSynergyIds;
    const activeBoss = reuseActiveBossSnapshot(this.prevRunActiveBoss, combatSystem.enemies);
    this.prevRunActiveBoss = activeBoss;
    const roomMap = reuseDungeonRoomMapSnapshot(this.prevRunRoomMap, {
      layerRooms,
      currentRoomId,
      combatSystem,
      runState,
      layerKillTarget,
      doorsLocked: areRoomDoorsLocked,
    });
    this.prevRunRoomMap = roomMap;

    const prevR = this.prevRun;
    const run: RunLiveSnapshot =
      prevR !== null &&
      prevR.active === runState.active &&
      prevR.biomeId === runState.biomeId &&
      prevR.difficulty === runState.difficulty &&
      prevR.layerIndex === runState.layerIndex &&
      prevR.timeRemainingSec === runTimeRemainingSec &&
      prevR.durationSec === runState.durationSec &&
      prevR.playerHp === php &&
      prevR.playerMaxHp === hp.max &&
      prevR.enemiesDefeated === runState.enemiesDefeated &&
      prevR.elitesDefeated === runState.elitesDefeated &&
      prevR.layerKills === runState.layerKills &&
      prevR.layerKillTarget === layerKillTarget &&
      prevR.layerPortalOpen === layerPortalOpen &&
      prevR.bossDefeated === runState.bossDefeated &&
      prevR.bigChestSpawned === runState.bigChestSpawned &&
      prevR.bigChestOpened === runState.bigChestOpened &&
      prevR.remainingEnemies === remainingEnemies &&
      prevR.greenGemsCollected === runState.greenGemsCollected &&
      prevR.spiceBagsCollected === runState.spiceBagsCollected &&
      prevR.emberCharcoalGained === runState.emberCharcoalGained &&
      prevR.collectedIngredients === runCollectedIngredients &&
      prevR.unlockedRecipeIds === runUnlockedRecipeIds &&
      prevR.damageBreakdown === runDamageBreakdown &&
      prevR.signatureCooldowns === runSignatureCooldowns &&
      prevR.adrenalineRemainingSec === adrenalineRemainingSec &&
      prevR.comboCount === comboCount &&
      prevR.feverRemainingSec === feverRemainingSec &&
      prevR.layerDamageMult === layerDamageMult &&
      prevR.pendingBlessingChoices === pendingBlessingChoices &&
      prevR.activeBlessings === activeBlessings &&
      prevR.activeSynergyIds === activeSynergyIds &&
      prevR.shieldCharges === runState.shieldCharges &&
      prevR.activeBoss === activeBoss &&
      prevR.roomMap === roomMap &&
      prevR.featuredWeaponBonusActive === runState.featuredWeaponBonusActive
        ? prevR
        : {
            active: runState.active,
            biomeId: runState.biomeId,
            difficulty: runState.difficulty,
            layerIndex: runState.layerIndex,
            timeRemainingSec: runTimeRemainingSec,
            durationSec: runState.durationSec,
            playerHp: php,
            playerMaxHp: hp.max,
            enemiesDefeated: runState.enemiesDefeated,
            elitesDefeated: runState.elitesDefeated,
            layerKills: runState.layerKills,
            layerKillTarget,
            layerPortalOpen,
            bossDefeated: runState.bossDefeated,
            bigChestSpawned: runState.bigChestSpawned,
            bigChestOpened: runState.bigChestOpened,
            remainingEnemies,
            greenGemsCollected: runState.greenGemsCollected,
            spiceBagsCollected: runState.spiceBagsCollected,
            emberCharcoalGained: runState.emberCharcoalGained,
            collectedIngredients: runCollectedIngredients,
            unlockedRecipeIds: runUnlockedRecipeIds,
            damageBreakdown: runDamageBreakdown,
            signatureCooldowns: runSignatureCooldowns,
            adrenalineRemainingSec,
            comboCount,
            feverRemainingSec,
            layerDamageMult,
            pendingBlessingChoices,
            activeBlessings,
            activeSynergyIds,
            shieldCharges: runState.shieldCharges,
            activeBoss,
            roomMap,
            featuredWeaponBonusActive: runState.featuredWeaponBonusActive,
          };
    this.prevRun = run;

    // Hot: Cooking sub-slice
    let totalPotDishes = 0;
    for (const key in saveData.cookedDishes) {
      const q = saveData.cookedDishes[key] ?? 0;
      if (q > 0) totalPotDishes += q;
    }
    let totalCarriedDishes = 0;
    const carriedMap = saveData.carriedDishes;
    if (carriedMap) {
      for (const key in carriedMap) {
        const q = carriedMap[key] ?? 0;
        if (q > 0) totalCarriedDishes += q;
      }
    }
    const clampedSeasoned = Math.min(totalCarriedDishes, Math.max(0, saveData.seasonedDishCount));
    const cookingRecipeId = activeCook?.recipeId ?? null;
    const isCooking = activeCook !== null;
    const progressRatio = cookingSystem.getProgressRatio();
    const queuedCustomers = cookingSystem.getCustomers().length;
    const hasVipCustomer = cookingSystem.hasVipCustomer();
    const rushUnlocked = isKitchenRushUnlocked(saveData.skillLevels);
    const charcoalRushDurationSec = getCharcoalRushDurationSec(effectiveStats.harvestRushLevel);
    const rushDisplayMaxSec = Math.max(0, Number(ctx.rushDisplayMaxSec.toFixed(2)));
    const harvestRushReady = rushUnlocked && saveData.emberCharcoal >= 1;
    const harvestRushRemainingSec = Math.max(0, Number(ctx.harvestRushRemainingSec.toFixed(2)));

    const prevCk = this.prevCooking;
    const cooking: CookingStationSnapshot =
      prevCk !== null &&
      prevCk.activeRecipeId === saveData.selectedRecipeId &&
      prevCk.featuredRecipeId === featuredRecipeId &&
      prevCk.cookingRecipeId === cookingRecipeId &&
      prevCk.isCooking === isCooking &&
      prevCk.progressRatio === progressRatio &&
      prevCk.canAffordActiveRecipe === cachedCanAffordActive &&
      prevCk.hasAlternativeCookableRecipe === cachedHasAlternativeCookable &&
      prevCk.totalCookedDishes === cachedTotalCookedDishes &&
      prevCk.potDishCount === totalPotDishes &&
      prevCk.carriedDishCount === totalCarriedDishes &&
      prevCk.seasoningBags === saveData.seasoningBags &&
      prevCk.seasonedDishCount === clampedSeasoned &&
      prevCk.seasoningUnlocked === effectiveStats.seasoningUnlocked &&
      prevCk.goblinCookCount === effectiveStats.goblinCookCount &&
      prevCk.goblinServerCount === effectiveStats.goblinServerCount &&
      prevCk.queuedCustomers === queuedCustomers &&
      prevCk.hasVipCustomer === hasVipCustomer &&
      prevCk.rushUnlocked === rushUnlocked &&
      prevCk.emberCharcoal === saveData.emberCharcoal &&
      prevCk.charcoalRushDurationSec === charcoalRushDurationSec &&
      prevCk.rushDisplayMaxSec === rushDisplayMaxSec &&
      prevCk.rushStokeNonce === ctx.rushStokeNonce &&
      prevCk.harvestRushReady === harvestRushReady &&
      prevCk.harvestRushRemainingSec === harvestRushRemainingSec &&
      prevCk.pressureLidActive === ctx.pressureLidActive
        ? prevCk
        : {
            activeRecipeId: saveData.selectedRecipeId,
            featuredRecipeId,
            cookingRecipeId,
            isCooking,
            progressRatio,
            canAffordActiveRecipe: cachedCanAffordActive,
            hasAlternativeCookableRecipe: cachedHasAlternativeCookable,
            totalCookedDishes: cachedTotalCookedDishes,
            potDishCount: totalPotDishes,
            carriedDishCount: totalCarriedDishes,
            seasoningBags: saveData.seasoningBags,
            seasonedDishCount: clampedSeasoned,
            seasoningUnlocked: effectiveStats.seasoningUnlocked,
            goblinCookCount: effectiveStats.goblinCookCount,
            goblinServerCount: effectiveStats.goblinServerCount,
            queuedCustomers,
            hasVipCustomer,
            rushUnlocked,
            emberCharcoal: saveData.emberCharcoal,
            charcoalRushDurationSec,
            rushDisplayMaxSec,
            rushStokeNonce: ctx.rushStokeNonce,
            harvestRushReady,
            harvestRushRemainingSec,
            pressureLidActive: ctx.pressureLidActive,
          };
    this.prevCooking = cooking;

    // Hot: Diagnostics sub-slice
    let unopenedChests = 0;
    for (let i = 0; i < combatSystem.chests.length; i += 1) {
      if (!combatSystem.chests[i]!.opened) unopenedChests += 1;
    }
    const entityCount =
      1 +
      combatSystem.enemies.length +
      combatSystem.lootDrops.length +
      combatSystem.chests.length +
      combatSystem.scrolls.length +
      combatSystem.traps.length +
      combatSystem.enemyProjectiles.length +
      (scene === 'kitchen' ? queuedCustomers : 0);
    const particleCount = renderer.effects.activeParticleCount;
    const runListenerCount = eventBus.listenerCount(undefined, 'run');

    const prevD = this.prevDiagnostics;
    const diagnostics: EngineDiagnosticsSnapshot =
      prevD !== null &&
      prevD.fps === fps &&
      prevD.timeScale === timeScale &&
      prevD.paused === paused &&
      prevD.autoPausedByTab === autoPausedByTab &&
      prevD.godMode === godMode &&
      prevD.oneHitKill === oneHitKill &&
      prevD.timerFrozen === timerFrozen &&
      prevD.damageMult === damageDebugMult &&
      prevD.dropRateMult === dropRateDebugMult &&
      prevD.entityCount === entityCount &&
      prevD.enemyCount === combatSystem.enemies.length &&
      prevD.lootDropCount === combatSystem.lootDrops.length &&
      prevD.chestCount === unopenedChests &&
      prevD.scrollCount === combatSystem.scrolls.length &&
      prevD.trapCount === combatSystem.traps.length &&
      prevD.projectileCount === combatSystem.enemyProjectiles.length &&
      prevD.particleCount === particleCount &&
      prevD.runListenerCount === runListenerCount &&
      prevD.runResetCount === runResetCount &&
      prevD.dataValidation === dataValidation
        ? prevD
        : {
            fps,
            timeScale,
            paused,
            autoPausedByTab,
            godMode,
            oneHitKill,
            timerFrozen,
            damageMult: damageDebugMult,
            dropRateMult: dropRateDebugMult,
            entityCount,
            enemyCount: combatSystem.enemies.length,
            lootDropCount: combatSystem.lootDrops.length,
            chestCount: unopenedChests,
            scrollCount: combatSystem.scrolls.length,
            trapCount: combatSystem.traps.length,
            projectileCount: combatSystem.enemyProjectiles.length,
            particleCount,
            runListenerCount,
            runResetCount,
            dataValidation,
          };
    this.prevDiagnostics = diagnostics;

    const rogueliteHot = reuseRogueliteHot(
      this.prevRogueliteHot,
      ctx.rogueliteHot ?? FALLBACK_ROGUELITE_HOT,
    );
    this.prevRogueliteHot = rogueliteHot;

    const prevH = this.prevHot;
    const hot: HotGameSnapshot =
      prevH !== null &&
      prevH.player === player &&
      prevH.camera === camera &&
      prevH.nearbyInteractable === nearbyInteractable &&
      prevH.trophyFlashRatio === trophyFlashRatio &&
      prevH.run === run &&
      prevH.cooking === cooking &&
      prevH.rogueliteHot === rogueliteHot &&
      prevH.diagnostics === diagnostics
        ? prevH
        : {
            player,
            camera,
            nearbyInteractable,
            trophyFlashRatio,
            run,
            cooking,
            rogueliteHot,
            diagnostics,
          };
    this.prevHot = hot;

    if (this.prevLayered !== null && this.prevFull !== null && hot === prevH && cold === prevC) {
      return this.prevLayered;
    }

    const full: ReadonlyGameSnapshot = {
      ...cold,
      ...hot,
    };
    const layered: LayeredGameSnapshot = { full, hot, cold };
    this.prevFull = full;
    this.prevLayered = layered;
    return layered;
  }
}

/** Pure builder assembling the immutable ReadonlyGameSnapshot consumed by React UI. */
export function buildGameSnapshot(
  ctx: SnapshotBuildContext,
  cache?: SnapshotCache,
): ReadonlyGameSnapshot {
  return (cache ?? new SnapshotCache()).build(ctx).full;
}
