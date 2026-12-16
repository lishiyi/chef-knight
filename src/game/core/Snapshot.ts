import type { TimeScaleOption } from '@/config/constants';
import type { FeatureFlags } from '@/config/featureFlags';
import type {
  AchievementId,
  BiomeId,
  BlessingId,
  BlessingSynergyId,
  ControlMode,
  CurrencyType,
  DataValidationResult,
  DungeonDifficulty,
  GourmetCriticReward,
  Locale,
  OfferedBlessing,
  SignatureSkillId,
  TrophyBonusTotals,
  WeaponActiveMasteryBonus,
  WeaponId,
  WeaponMasteryBonusTotals,
} from '@/data';
import type { ComputedStats } from '@/game/systems/ProgressionSystem';
import type { GameSceneState, RunEndReason } from './EventBus';
import type { GamepadLayout } from './GamepadProfile';
import type { InputDeviceKind } from './InputManager';
import type {
  ActiveQuestState,
  BiomeBestRecord,
  SavePersistenceStatus,
  SaveSettings,
} from './SaveManager';
import type { DungeonRoomKind, InteractableKind } from './SceneLayout';

export type ActiveModalKind =
  | 'none'
  | 'intro'
  | 'cooking'
  | 'skill_tree'
  | 'quests'
  | 'biomes'
  | 'achievements'
  | 'trophy_cabinet'
  | 'weapon_rack'
  | 'weapon_unlock'
  | 'settings'
  | 'blessing'
  | 'ending'
  | 'roguelite_start';

export interface ActiveBossSnapshot {
  readonly name: string;
  readonly nameZh: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly telegraphing: boolean;
  readonly enraged: boolean;
}

export interface MinimapRoomSnapshot {
  readonly id: string;
  readonly gx: -1 | 0 | 1;
  readonly gy: -1 | 0 | 1;
  readonly kind: DungeonRoomKind;
  readonly visited: boolean;
  readonly current: boolean;
  readonly cleared: boolean;
  readonly sealed: boolean;
  readonly hasPortalOrBoss: boolean;
}

export interface DungeonRoomMapSnapshot {
  readonly currentRoomId: string;
  readonly currentRoomKind: DungeonRoomKind;
  readonly currentRoomNameZh: string;
  readonly roomsExplored: number;
  readonly doorsLocked: boolean;
  readonly rooms: readonly MinimapRoomSnapshot[];
}

export interface PlayerSnapshot {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly attackCooldownRatio: number;
  readonly aimAngleRad: number;
  readonly aimAngleDeg: number;
  readonly isMoving: boolean;
  readonly moveSpeedMult: number;
  /** Monotonic counter incremented only on real player HP loss during dungeon runs (resets to 0 on run reset). */
  readonly hurtSeq: number;
  /** 0..1 screen-edge red damage vignette intensity decaying over ~0.35s on real player HP loss. */
  readonly damageVignetteRatio: number;
}

export interface CameraSnapshot {
  readonly x: number;
  readonly y: number;
}

export interface ArenaSnapshot {
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  readonly titleZh: string;
}

export interface NearbyInteractableSnapshot {
  readonly id: string;
  readonly kind: InteractableKind;
  readonly labelZh: string;
  readonly promptZh: string;
  readonly icon: string;
}

export interface UiNoticeSnapshot {
  readonly id: number;
  readonly text: string;
}

export interface AchievementToastSnapshot {
  readonly id: number;
  readonly achievementId: AchievementId;
  readonly name: string;
  readonly nameZh: string;
}

export interface TrophyToastSnapshot {
  readonly id: number;
  readonly trophyId: string;
  readonly nameZh: string;
  readonly sourceNameZh: string;
  readonly isBoss: boolean;
  readonly isNew: boolean;
  readonly biomeSetCompletedNameZh?: string;
  /** 'refinement' reuses the exact golden trophy celebration banner/flash for Boss refinement materials. */
  readonly kind?: 'trophy' | 'refinement';
  readonly weaponId?: WeaponId;
}

export interface SynergyToastSnapshot {
  readonly id: number;
  readonly synergyId: BlessingSynergyId;
  readonly nameZh: string;
  readonly icon: string;
  readonly pair: readonly [BlessingId, BlessingId];
  readonly shortDescZh: string;
  readonly accentColor: string;
}

export interface GourmetCriticOrderItemSnapshot {
  readonly recipeId: string;
  readonly nameZh: string;
  readonly sourceBiomeId: BiomeId;
  readonly sourceBiomeNameZh: string;
  readonly requiredCount: number;
  readonly deliveredCount: number;
  readonly canCookNow: boolean;
  readonly completed: boolean;
}

export interface GourmetCriticSnapshot {
  readonly active: boolean;
  readonly celebrating: boolean;
  readonly visitSeq: number;
  readonly daysRemaining: number;
  readonly items: readonly GourmetCriticOrderItemSnapshot[];
  readonly rewardPreview: GourmetCriticReward | null;
  readonly reputationDishesRemaining: number;
  readonly reviewsCompleted: number;
}

export type DamageSourceCategory = 'basic' | 'signature' | 'blessing' | 'other';

export interface RunDamageBreakdown {
  readonly basic: number;
  readonly signature: number;
  readonly blessing: number;
  readonly other: number;
  readonly total: number;
}

export interface RunSummarySnapshot {
  readonly biomeId: BiomeId;
  readonly difficulty: DungeonDifficulty;
  readonly reachedLayer: 1 | 2 | 3 | 4;
  readonly reason: RunEndReason;
  readonly enemiesDefeated: number;
  readonly elitesDefeated: number;
  readonly greenGemsCollected: number;
  readonly spiceBagsCollected: number;
  readonly emberCharcoalGained: number;
  readonly collectedIngredients: Readonly<Record<string, number>>;
  readonly unlockedRecipeIds: readonly string[];
  readonly newlyUnlockedBiomeId: BiomeId | null;
  readonly triggeredEnding: boolean;
  readonly damageBreakdown: RunDamageBreakdown;
  readonly clearRemainingSec?: number;
  readonly newClearTimeRecord?: boolean;
  readonly newKillsRecord?: boolean;
}

export interface RunLiveSnapshot {
  readonly active: boolean;
  readonly biomeId: BiomeId;
  readonly difficulty: DungeonDifficulty;
  readonly layerIndex: 1 | 2 | 3 | 4;
  readonly timeRemainingSec: number;
  readonly durationSec: number;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly enemiesDefeated: number;
  readonly elitesDefeated: number;
  readonly layerKills: number;
  readonly layerKillTarget: number;
  readonly layerPortalOpen: boolean;
  readonly bossDefeated: boolean;
  readonly bigChestSpawned: boolean;
  readonly bigChestOpened: boolean;
  readonly remainingEnemies: number;
  readonly greenGemsCollected: number;
  readonly spiceBagsCollected: number;
  readonly emberCharcoalGained: number;
  readonly collectedIngredients: Readonly<Record<string, number>>;
  readonly unlockedRecipeIds: readonly string[];
  /** Live per-run damage totals split across basic, signature, blessing, and other sources. */
  readonly damageBreakdown: RunDamageBreakdown;
  /** 0 = ready / passive, 0..1 = remaining cooldown ratio for signature skills. */
  readonly signatureCooldowns: Readonly<Record<SignatureSkillId, number>>;
  /** Remaining seconds of Rolling Pin Adrenaline Boost (move +25%, attack speed +15%). */
  readonly adrenalineRemainingSec: number;
  /** Current Wok Fever kill combo count (decays after 3.2s without kills). */
  readonly comboCount: number;
  /** Remaining seconds of Wok Fever (+10% attack speed, +6% move speed). */
  readonly feverRemainingSec: number;
  /** Over-the-door per-layer damage multiplier (1.0x L1 -> 1.6x L4). */
  readonly layerDamageMult: number;
  /** Pending 3-choice between-layer blessings waiting for selection. */
  readonly pendingBlessingChoices: readonly OfferedBlessing[];
  /** Temporary blessings selected during the current run. */
  readonly activeBlessings: readonly OfferedBlessing[];
  /** Activated two-blessing combo synergy IDs for the current run. */
  readonly activeSynergyIds: readonly BlessingSynergyId[];
  /** Remaining Iron Apron shield charges absorbing 1 hit each. */
  readonly shieldCharges: number;
  /** Active Layer 4 Biome Mini-Boss guarding the Big Chest, or null. */
  readonly activeBoss: ActiveBossSnapshot | null;
  /** Current layer's multi-room star-grid minimap state. */
  readonly roomMap: DungeonRoomMapSnapshot;
  /** True when the current run was entered with today's featured weapon equipped. */
  readonly featuredWeaponBonusActive: boolean;
}

export interface CookingStationSnapshot {
  readonly activeRecipeId: string;
  readonly featuredRecipeId: string | null;
  readonly cookingRecipeId: string | null;
  readonly isCooking: boolean;
  readonly progressRatio: number;
  readonly canAffordActiveRecipe: boolean;
  /** True when active recipe lacks ingredients but another unlocked recipe can be cooked now. */
  readonly hasAlternativeCookableRecipe: boolean;
  readonly totalCookedDishes: number;
  /** Dishes cooked in the cauldron waiting at the pot to be picked up by player or goblin waiter. */
  readonly potDishCount: number;
  /** Dishes currently stacked on the chef's head ready to season or serve at the counter. */
  readonly carriedDishCount: number;
  readonly seasoningBags: number;
  readonly seasonedDishCount: number;
  readonly seasoningUnlocked: boolean;
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly queuedCustomers: number;
  readonly hasVipCustomer: boolean;
  /** True when Kitchen Rush is unlocked via the 1-level Blazing Rush Hearth skill. */
  readonly rushUnlocked: boolean;
  /** Current Ember Charcoal fuel stock in saveData. */
  readonly emberCharcoal: number;
  /** Rush duration seconds granted per Ember Charcoal at current Ember Charcoal Mastery level. */
  readonly charcoalRushDurationSec: number;
  /** Peak/initial remaining duration of the current Rush burn for progress bar display. */
  readonly rushDisplayMaxSec: number;
  /** Monotonic counter incremented on each stoke while Rush is active (for VFX/SFX). */
  readonly rushStokeNonce: number;
  /** True when Rush is unlocked and at least 1 Ember Charcoal is available to ignite or stoke. */
  readonly harvestRushReady: boolean;
  /** Remaining seconds of active Rush cauldron boost (2x cook speed). */
  readonly harvestRushRemainingSec: number;
  /** True when Pressure Steam Lid is actively accelerating bulk cooking (>= 5 servings in stock). */
  readonly pressureLidActive: boolean;
}

export interface ReunionFeastIngredientStatus {
  readonly biomeId: BiomeId;
  readonly biomeNameZh: string;
  readonly ingredientId: string;
  readonly ingredientNameZh: string;
  readonly owned: number;
  readonly required: number;
}

export interface ReunionFeastSnapshot {
  /** Unlocked once every available biome in BIOMES has been cleared at least once. */
  readonly unlocked: boolean;
  /** True when unlocked and the player owns >= required of every biome's rare T3 ingredient. */
  readonly canHost: boolean;
  /** True once the player has already hosted the Grand Family Reunion Feast (replayable for free). */
  readonly alreadyHosted: boolean;
  readonly readyCount: number;
  readonly totalCount: number;
  readonly requirements: readonly ReunionFeastIngredientStatus[];
}

export interface EngineDiagnosticsSnapshot {
  readonly fps: number;
  readonly timeScale: TimeScaleOption;
  readonly paused: boolean;
  readonly autoPausedByTab: boolean;
  readonly godMode: boolean;
  readonly oneHitKill: boolean;
  readonly timerFrozen: boolean;
  readonly damageMult: number;
  readonly dropRateMult: number;
  readonly entityCount: number;
  readonly enemyCount: number;
  readonly lootDropCount: number;
  readonly chestCount: number;
  readonly scrollCount: number;
  readonly trapCount: number;
  readonly projectileCount: number;
  readonly particleCount: number;
  readonly runListenerCount: number;
  readonly runResetCount: number;
  readonly dataValidation: DataValidationResult;
}

export interface RogueliteHotSnapshot {
  readonly active: boolean;
  readonly waveTimeRemainingSec: number;
  readonly waveDurationSec: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shieldHp: number;
  readonly gold: number;
  readonly leftoverBountyPool: number;
  readonly level: number;
  readonly xp: number;
  readonly xpToNextLevel: number;
  readonly xpRatio: number;
  readonly waveKills: number;
  readonly activeEnemyCount: number;
  readonly activeBoss: ActiveBossSnapshot | null;
  readonly waveClearActive: boolean;
  readonly bossVictoryActive: boolean;
  readonly bossVictoryRewardItemId: string | null;
  readonly bossVictoryRewardWeaponModId: string | null;
  readonly bossVictoryRewardCollected: boolean;
  readonly bossVictoryFallbackGold: number;
  readonly bossVictoryHoldProgress: number;
  readonly bossVictorySpeedBonusGold: number;
  readonly bossVictorySpeedBonusXp: number;
  readonly bossVictorySpeedBonusSec: number;
  readonly moduleCooldowns: readonly import('@/data/roguelite').RogueliteModuleCooldownSnapshot[];
}

export interface RogueliteColdSnapshot {
  readonly active: boolean;
  readonly runId: string | null;
  readonly phase: import('@/data/roguelite').RogueliteRunPhase;
  readonly currentWave: number;
  readonly totalWaves: number;
  readonly stageIndex: number;
  readonly floorIndex: 1 | 2 | 3;
  readonly biomeId: BiomeId;
  readonly isBossWave: boolean;
  readonly weaponId: import('@/data/roguelite').RogueliteWeaponId;
  readonly combatStyle: import('@/data/roguelite').RogueliteCombatStyle;
  readonly archetypeId: import('@/data/roguelite').ChefArchetypeId;
  readonly level: number;
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly equippedModules: readonly import('@/data/roguelite').RogueliteEquippedModule[];
  readonly weaponModIds: readonly string[];
  readonly shopOffers: readonly import('@/data/roguelite').RogueliteShopOffer[];
  readonly rerollCost: number;
  readonly rerollCountThisShop: number;
  readonly levelUpRerollCost: number;
  readonly pendingLevelUps: number;
  readonly pendingLevelUpChoices: readonly import('@/data/roguelite').RogueliteLevelUpOption[];
  readonly pendingWeaponModChoices: readonly import('@/data/roguelite').WeaponModDef[];
  readonly computedStats: import('@/game/roguelite/rogueliteStats').RogueliteComputedStats;
  readonly totalKills: number;
  readonly bossesSlain: number;
  readonly score: number;
  readonly bossKilledEarly: boolean;
  readonly lastBossRewardItemId: string | null;
  readonly hasResumableRun: boolean;
  readonly runStats: import('@/data/roguelite').RogueliteRunStats;
  readonly meta: import('@/data/roguelite').RogueliteMetaState;
  readonly history: readonly import('@/data/roguelite').RogueliteRunHistoryEntry[];
}

export type SnapshotChannel = 'any' | 'hot' | 'cold';

/**
 * High-frequency runtime combat/kitchen telemetry slice that may update at up to 20Hz.
 * Sub-objects (player, run, cooking, activeBoss, roomMap, diagnostics, rogueliteHot) are structurally
 * reused by SnapshotCache so unchanged sub-slices keep stable references.
 */
export interface HotGameSnapshot {
  readonly player: PlayerSnapshot;
  readonly camera: CameraSnapshot;
  readonly nearbyInteractable: NearbyInteractableSnapshot | null;
  /** 0..1 golden radiance flash intensity triggered when a rare trophy drops. */
  readonly trophyFlashRatio: number;
  readonly run: RunLiveSnapshot;
  readonly cooking: CookingStationSnapshot;
  readonly rogueliteHot: RogueliteHotSnapshot;
  readonly diagnostics: EngineDiagnosticsSnapshot;
}

/**
 * Low-frequency meta-progression, inventory, modal, settings, and statistics slice.
 * Its reference stays identical across 20Hz dungeon ticks unless a cold field actually changes.
 */
export interface ColdGameSnapshot {
  readonly scene: GameSceneState;
  readonly activeModal: ActiveModalKind;
  readonly selectedBiomeId: BiomeId;
  readonly introSeen: boolean;
  readonly endingSeen: boolean;
  readonly reunionFeast: ReunionFeastSnapshot;
  readonly gourmetCritic: GourmetCriticSnapshot;
  readonly effectiveStats: ComputedStats;
  readonly arena: ArenaSnapshot;
  readonly uiNotice: UiNoticeSnapshot | null;
  readonly achievementToast: AchievementToastSnapshot | null;
  readonly trophyToast: TrophyToastSnapshot | null;
  readonly synergyToast: SynergyToastSnapshot | null;
  readonly layerBanner: UiNoticeSnapshot | null;
  /** Contextual first-run onboarding guide banner (auto-hides once player buys first skill). */
  readonly onboardingHint: string | null;
  readonly currencies: Readonly<Record<CurrencyType, number>>;
  readonly inventory: Readonly<Record<string, number>>;
  readonly cookedDishes: Readonly<Record<string, number>>;
  readonly unlockedBiomes: readonly BiomeId[];
  readonly clearedBiomes: readonly BiomeId[];
  readonly preferredDifficulty: DungeonDifficulty;
  readonly spicyClearedBiomes: readonly BiomeId[];
  readonly unlockedRecipes: readonly string[];
  readonly unlockedSignatureSkills: readonly SignatureSkillId[];
  readonly skillLevels: Readonly<Record<string, number>>;
  readonly lateTierUnlocked: boolean;
  readonly endgameTierUnlocked: boolean;
  readonly equippedWeaponId: WeaponId;
  readonly unlockedWeapons: readonly WeaponId[];
  readonly pendingWeaponUnlocks: readonly WeaponId[];
  readonly activeWeaponUnlockId: WeaponId | null;
  readonly affordableSkillCount: number;
  readonly activeQuests: readonly ActiveQuestState[];
  readonly claimableQuestCount: number;
  readonly hasExistingSaveProgress: boolean;
  readonly totalRunsCompleted: number;
  readonly businessDay: number;
  readonly unlockedAchievements: readonly AchievementId[];
  readonly enemyKillCounts: Readonly<Record<string, number>>;
  readonly bossKillCounts: Readonly<Record<string, number>>;
  readonly biomeBestRecords: Readonly<Partial<Record<BiomeId, BiomeBestRecord>>>;
  readonly collectedTrophies: Readonly<Record<string, number>>;
  readonly trophyPityCounts: Readonly<Record<string, number>>;
  readonly trophyBonuses: TrophyBonusTotals;
  readonly recipeCookCounts: Readonly<Record<string, number>>;
  readonly weaponKillCounts: Readonly<Record<string, number>>;
  readonly weaponMasteryBonuses: WeaponMasteryBonusTotals;
  readonly activeWeaponMasteryBonus: WeaponActiveMasteryBonus;
  readonly weaponRefinementMaterials: Readonly<Record<string, number>>;
  readonly weaponRefinementPityCounts: Readonly<Record<string, number>>;
  readonly refinedWeapons: Readonly<Record<string, number>>;
  readonly dailyFeaturedWeaponId: WeaponId | null;
  readonly dailyFeaturedWeaponClaimed: boolean;
  readonly dailyFeaturedWeaponPrompted: boolean;
  readonly dailyFeaturedWeaponPromptDisabled: boolean;
  readonly controlMode: ControlMode;
  readonly autoAttack: boolean;
  readonly lastInputKind: InputDeviceKind;
  readonly gamepadConnected: boolean;
  readonly gamepadLayout: GamepadLayout;
  readonly gamepadName: string;
  readonly muted: boolean;
  readonly bgmEnabled: boolean;
  readonly bgmVolume: number;
  readonly sfxVolume: number;
  readonly softCombatSfx: boolean;
  readonly locale: Locale;
  readonly settings: Readonly<SaveSettings>;
  readonly saveStatus: SavePersistenceStatus;
  readonly lastRunSummary: RunSummarySnapshot | null;
  readonly rogueliteCold: RogueliteColdSnapshot;
  readonly featureFlags: Readonly<FeatureFlags>;
}

/**
 * Immutable UI-facing state snapshot pushed from GameEngine to React UI/Debug layers.
 * Guarantees one-way read-only state flow (Engineering Iron Law #4).
 */
export interface ReadonlyGameSnapshot extends ColdGameSnapshot, HotGameSnapshot {}

export interface LayeredGameSnapshot {
  readonly full: ReadonlyGameSnapshot;
  readonly hot: HotGameSnapshot;
  readonly cold: ColdGameSnapshot;
}
