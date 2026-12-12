import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  type AchievementId,
  type AggregatedBlessingModifiers,
  type BiomeId,
  type BlessingId,
  DEFAULT_DUNGEON_DIFFICULTY,
  type DungeonDifficulty,
  type OfferedBlessing,
  type RecipeDef,
} from '@/data';
import type { CanvasRenderer } from '@/game/render';
import type {
  CombatSystem,
  ComputedStats,
  CookingSystem,
  MovementSystem,
  ProgressionSystem,
  SpawnSystem,
} from '@/game/systems';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EmberCharcoalPickupEntity,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from './DungeonEntities';
import type { EventBus, GameSceneState } from './EventBus';
import type { InputManager } from './InputManager';
import type { SaveData, SaveManager } from './SaveManager';
import type { DungeonRoomKind, InteractableZone, SceneLayout } from './SceneLayout';
import type {
  ActiveModalKind,
  ReunionFeastSnapshot,
  RunSummarySnapshot,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
} from './Snapshot';
import type { SoundManager } from './SoundManager';
import type { StateMachine } from './StateMachine';

export const MIN_SIDE_ROOMS_PER_LAYER = 1;
export const MAX_SIDE_ROOMS_PER_LAYER = 4;
/** Cumulative probability thresholds for spawning 1 / 2 / 3 / 4 side rooms per layer (50% / 34% / 11% / 5%). */
export const SIDE_ROOM_COUNT_THRESHOLDS = [0.5, 0.84, 0.95, 1.0] as const;
/** Diminishing per-layer first-visit time bonus (sec) for the 1st / 2nd / 3rd / 4th explored side room. */
export const ROOM_FIRST_VISIT_BONUS_TIERS_SEC = [4, 3, 2, 1] as const;
export const ROOM_FIRST_VISIT_BONUS_SEC = ROOM_FIRST_VISIT_BONUS_TIERS_SEC[0];
/** Probability that a Treasure side chamber spawns a collectible floor Seasoning Bag. */
export const TREASURE_ROOM_SPICE_CHANCE = 0.45;
/** Instant HP restored upon clearing a Warm Soup Sanctuary (2 Chef Hats = 40 HP). */
export const SANCTUARY_HEAL_HP = 2 * HP_PER_CHEF_HAT;
/** Maximum run shield charges attainable from Warm Soup Sanctuary rewards. */
export const SANCTUARY_SHIELD_CAP = 3;
export const ROOM_TRANSITION_FREEZE_SEC = 0.18;
export const ROOM_TRANSITION_COOLDOWN_SEC = 0.5;

export interface DungeonRoomRuntime {
  readonly id: string;
  readonly gx: -1 | 0 | 1;
  readonly gy: -1 | 0 | 1;
  readonly kind: DungeonRoomKind;
  readonly layout: SceneLayout;
  visited: boolean;
  bonusTimeClaimed: boolean;
  sanctuaryRewardClaimed: boolean;
  populated: boolean;
  sealed: boolean;
  enemies: EnemyEntity[];
  chests: DungeonChestEntity[];
  curios: DungeonCurioEntity[];
  scrolls: RecipeScrollEntity[];
  seasoningBags: SeasoningBagPickupEntity[];
  emberCharcoalDrops: EmberCharcoalPickupEntity[];
  lootDrops: LootDropEntity[];
  traps: ActiveTrapEntity[];
  descentPortal: LayerPortalEntity | null;
}

export interface RunRuntimeState {
  active: boolean;
  settled: boolean;
  biomeId: BiomeId;
  difficulty: DungeonDifficulty;
  layerIndex: 1 | 2 | 3 | 4;
  durationSec: number;
  timeRemainingSec: number;
  enemiesDefeated: number;
  elitesDefeated: number;
  layerKills: number;
  roomsExplored: number;
  bossSpawned: boolean;
  bossDefeated: boolean;
  bigChestSpawned: boolean;
  bigChestOpened: boolean;
  victorySettleTimerSec: number;
  greenGemsCollected: number;
  spiceBagsCollected: number;
  emberCharcoalGained: number;
  collectedIngredients: Record<string, number>;
  unlockedRecipeIds: string[];
  seenScrollRecipeIds: Set<string>;
  pendingBlessingChoices: OfferedBlessing[];
  activeBlessings: OfferedBlessing[];
  offeredBlessingIds: Set<BlessingId>;
  shieldCharges: number;
  layerKillTimeRecoveredSec: number;
  layerTreasureVaultSpiceClaimed: boolean;
  /** True when the player entered this run wielding Today's Featured Weapon (+35% mastery & bonus spice). */
  featuredWeaponBonusActive: boolean;
  /** Snapshot of businessDay captured before increment on dungeon entry for daily featured weapon claim. */
  featuredWeaponDay: number;
  /** Sub-integer mastery carry for exact featured weapon + difficulty mastery scaling. */
  masteryCarryFrac: number;
  /** Sub-integer currency carry for exact difficulty currency reward scaling. */
  coinRewardCarryFrac: number;
  activeTimers: Map<string, number>;
  activeBuffs: Map<string, number>;
}

export function createCleanRunState(
  biomeId: BiomeId,
  durationSec: number,
  difficulty: DungeonDifficulty = DEFAULT_DUNGEON_DIFFICULTY,
): RunRuntimeState {
  return {
    active: false,
    settled: false,
    biomeId,
    difficulty,
    layerIndex: 1,
    durationSec,
    timeRemainingSec: durationSec,
    enemiesDefeated: 0,
    elitesDefeated: 0,
    layerKills: 0,
    roomsExplored: 0,
    bossSpawned: false,
    bossDefeated: false,
    bigChestSpawned: false,
    bigChestOpened: false,
    victorySettleTimerSec: 0,
    greenGemsCollected: 0,
    spiceBagsCollected: 0,
    emberCharcoalGained: 0,
    collectedIngredients: {},
    unlockedRecipeIds: [],
    seenScrollRecipeIds: new Set(),
    pendingBlessingChoices: [],
    activeBlessings: [],
    offeredBlessingIds: new Set(),
    shieldCharges: 0,
    layerKillTimeRecoveredSec: 0,
    layerTreasureVaultSpiceClaimed: false,
    featuredWeaponBonusActive: false,
    featuredWeaponDay: 1,
    masteryCarryFrac: 0,
    coinRewardCarryFrac: 0,
    activeTimers: new Map(),
    activeBuffs: new Map(),
  };
}

/**
 * Strongly-typed bridge exposing GameEngine subsystems & shared runtime state to
 * KitchenController, DungeonSessionController, and GameEngineDebugAdapter without
 * circular module dependencies.
 */
export interface EngineControllerContext {
  readonly eventBus: EventBus;
  readonly input: InputManager;
  readonly sound: SoundManager;
  readonly saveManager: SaveManager;
  readonly sceneMachine: StateMachine<GameSceneState, unknown>;
  readonly movementSystem: MovementSystem;
  readonly spawnSystem: SpawnSystem;
  readonly combatSystem: CombatSystem;
  readonly cookingSystem: CookingSystem;
  readonly progressionSystem: ProgressionSystem;
  readonly renderer: CanvasRenderer;
  readonly layerRooms: Map<string, DungeonRoomRuntime>;

  saveData: SaveData;
  effectiveStats: ComputedStats;
  cachedBlessingMods: AggregatedBlessingModifiers;
  runState: RunRuntimeState;
  activeLayout: SceneLayout;
  currentRoomId: string;
  roomTransitionCooldownSec: number;
  roomTransitionFreezeSec: number;
  lastRunSummary: RunSummarySnapshot | null;
  activeModal: ActiveModalKind;
  trophyToast: TrophyToastSnapshot | null;
  trophyToastTimerSec: number;
  trophyToastSeq: number;
  trophyFlashTimerSec: number;
  synergyToast: SynergyToastSnapshot | null;
  synergyToastTimerSec: number;
  synergyToastSeq: number;
  criticCelebrateTimerSec: number;
  featuredRecipeId: string | null;
  scrollMissStreak: number;
  kitchenWalkTarget: {
    readonly x: number;
    readonly y: number;
    readonly zone: InteractableZone | null;
  } | null;
  kitchenCacheDirty: boolean;
  cachedTotalCookedDishes: number;
  readonly godMode: boolean;
  readonly oneHitKill: boolean;
  readonly timerFrozen: boolean;
  damageDebugMult: number;
  dropRateDebugMult: number;

  openModal(modal: ActiveModalKind): void;
  recomputeStats(): void;
  computeStereoPan(worldX?: number): number;
  unlockAchievement(id: AchievementId): void;
  unlockRecipe(recipeId: string): boolean;
  syncUnlockedWeapons(silent?: boolean): void;
  creditGreenGems(amount: number): void;
  creditSpiceBags(amount: number): void;
  creditEmberCharcoal(amount: number): void;
  creditIngredient(ingredientId: string, quantity: number): void;
  getLayerDamageMult(): number;
  getEffectiveKitchenSpeeds(recipeId?: string): {
    readonly cookSpeedMult: number;
    readonly serveSpeedMult: number;
  };
  activateHarvestRush(): boolean;
  stokeKitchenRush(): boolean;
  invalidateDerivedCaches(
    scope?: 'all' | { skills?: boolean; trophies?: boolean; feast?: boolean; critic?: boolean },
  ): void;
  getReunionFeastSnapshot(): ReunionFeastSnapshot;
  buildKitchenLayout(): SceneLayout;
  loadSceneLayout(layout: SceneLayout): void;
  showLayerBanner(text: string): void;
  showNotice(text: string): void;
  triggerSlowMo(durationSec: number): void;
  clearSlowMo(): void;
  triggerHitStop(durationSec: number): void;
  triggerPlayerDamagedFeedback(): void;
  settlePlayerKo(): void;
  markSnapshotDirty(): void;
  flushSnapshotNow(): void;
  // Cross-controller delegates used by DebugAdapter
  handleDishCooked(recipe: RecipeDef, batchQty?: number, bonusProc?: boolean): void;
  handleEliteSpawnedEffect(elite: EnemyEntity): void;
  handleEnemyDefeatedMeta(
    enemyDefId: string,
    meta?: {
      readonly isElite: boolean;
      readonly isBoss?: boolean;
      readonly bossId?: import('@/data').BossId;
      readonly x: number;
      readonly y: number;
    },
  ): void;
  advanceToNextLayer(bypassBlessingModal?: boolean): void;
  checkLayerObjectiveProgress(): void;
  spawnLayer4Boss(overridePos?: { readonly x: number; readonly y: number }): boolean;
  spawnLayer4BigChest(
    overrideHp?: number,
    overridePos?: { readonly x: number; readonly y: number },
  ): void;
}
