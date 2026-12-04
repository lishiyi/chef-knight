import {
  ELITE_ENEMY_CONFIG,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  MAX_FRAME_DELTA_SEC,
  MOVE_SPEED_MULT_MAX,
  MOVE_SPEED_MULT_MIN,
  type TimeScaleOption,
} from '@/config/constants';
import {
  getFeatureFlags,
  isFeatureEnabled,
  setFeatureFlag,
  subscribeFeatureFlags,
  type FeatureFlagKey,
} from '@/config/featureFlags';
import {
  ACHIEVEMENTS_BY_ID,
  aggregateRunBlessings,
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES_BY_ID,
  BIOMES,
  BIOMES_BY_ID,
  BLESSING_SYNERGIES_BY_ID,
  BLESSINGS_BY_ID,
  canGourmetCriticArrive,
  computeGourmetCriticReward,
  computeTrophyBonuses,
  computeUnlockedWeaponIds,
  CRITIC_COOLDOWN_DAYS,
  CRITIC_REPUTATION_TIP_BONUS,
  ENEMIES_BY_ID,
  formatBlessingTitle,
  getHighestUnlockedBiomeOrder,
  getRecipeMastery,
  getTrophyDropChance,
  getWeaponDef,
  hasIngredientsForRecipe,
  INGREDIENTS,
  INGREDIENTS_BY_ID,
  NEUTRAL_BLESSING_MODIFIERS,
  RECIPES,
  RECIPES_BY_ID,
  rollBlessingChoices,
  rollGourmetCriticOrder,
  SIGNATURE_SKILLS_BY_ID,
  SKILL_TREE_NODES,
  t,
  TROPHIES_BY_ID,
  TROPHY_BY_SOURCE_ID,
  validateGameData,
  WEAPONS,
  type AchievementId,
  type AggregatedBlessingModifiers,
  type BiomeId,
  type BlessingId,
  type BossId,
  type ControlMode,
  type CurrencyType,
  type DataValidationResult,
  type Locale,
  type OfferedBlessing,
  type RecipeDef,
  type SignatureSkillId,
  type WeaponId,
} from '@/data';
import { CanvasRenderer } from '@/game/render';
import {
  canAffordRecipe,
  CombatSystem,
  computeEffectiveStats,
  CookingSystem,
  countAffordableSkills,
  distancePointToRect,
  getBestAffordableRecipeId,
  getHighestUnlockedRecipeId,
  getSeasoningMultiplier,
  getTotalCookedCount,
  MovementSystem,
  pickBestDishToServe,
  ProgressionSystem,
  SpawnSystem,
  WOK_FEVER_MOVE_SPEED_BONUS,
  type ComputedStats,
  type IGameSystem,
} from '@/game/systems';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  DungeonCurioKind,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from './DungeonEntities';
import {
  EventBus,
  type GameSceneState,
  type RunEndReason,
} from './EventBus';
import { triggerHaptic } from './Haptics';
import { InputManager } from './InputManager';
import {
  DEFAULT_KEY_BINDINGS,
  SaveManager,
  type KeyBindings,
  type SaveData,
  type SaveSettings,
} from './SaveManager';
import {
  getDungeonRoomLayout,
  getKitchenLayout,
  getRoomArrivalPoint,
  OPPOSITE_EXIT_DIRECTION,
  ROOM_KIND_META,
  type DungeonRoomKind,
  type InteractableZone,
  type RoomExitDirection,
  type RoomExitDoor,
  type SceneLayout,
} from './SceneLayout';
import type {
  AchievementToastSnapshot,
  ActiveBossSnapshot,
  ActiveModalKind,
  DungeonRoomMapSnapshot,
  GourmetCriticOrderItemSnapshot,
  GourmetCriticSnapshot,
  MinimapRoomSnapshot,
  ReadonlyGameSnapshot,
  ReunionFeastIngredientStatus,
  ReunionFeastSnapshot,
  RunSummarySnapshot,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
  UiNoticeSnapshot,
} from './Snapshot';
import { SoundManager } from './SoundManager';
import { StateMachine } from './StateMachine';

interface DungeonRoomRuntime {
  readonly id: string;
  readonly gx: -1 | 0 | 1;
  readonly gy: -1 | 0 | 1;
  readonly kind: DungeonRoomKind;
  readonly layout: SceneLayout;
  visited: boolean;
  bonusTimeClaimed: boolean;
  populated: boolean;
  sealed: boolean;
  enemies: EnemyEntity[];
  chests: DungeonChestEntity[];
  curios: DungeonCurioEntity[];
  scrolls: RecipeScrollEntity[];
  seasoningBags: SeasoningBagPickupEntity[];
  lootDrops: LootDropEntity[];
  traps: ActiveTrapEntity[];
  descentPortal: LayerPortalEntity | null;
}

const ROOM_FIRST_VISIT_BONUS_SEC = 4;
const ROOM_TRANSITION_FREEZE_SEC = 0.18;
const ROOM_TRANSITION_COOLDOWN_SEC = 0.5;

interface RunRuntimeState {
  active: boolean;
  settled: boolean;
  biomeId: BiomeId;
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
  collectedIngredients: Record<string, number>;
  unlockedRecipeIds: string[];
  seenScrollRecipeIds: Set<string>;
  pendingBlessingChoices: OfferedBlessing[];
  activeBlessings: OfferedBlessing[];
  offeredBlessingIds: Set<BlessingId>;
  shieldCharges: number;
  layerKillTimeRecoveredSec: number;
  layerTreasureVaultSpiceClaimed: boolean;
  activeTimers: Map<string, number>;
  activeBuffs: Map<string, number>;
}

function createCleanRunState(
  biomeId: BiomeId,
  durationSec: number,
): RunRuntimeState {
  return {
    active: false,
    settled: false,
    biomeId,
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
    collectedIngredients: {},
    unlockedRecipeIds: [],
    seenScrollRecipeIds: new Set(),
    pendingBlessingChoices: [],
    activeBlessings: [],
    offeredBlessingIds: new Set(),
    shieldCharges: 0,
    layerKillTimeRecoveredSec: 0,
    layerTreasureVaultSpiceClaimed: false,
    activeTimers: new Map(),
    activeBuffs: new Map(),
  };
}

type SnapshotListener = (snapshot: ReadonlyGameSnapshot) => void;

/**
 * Pure TypeScript simulation kernel (zero React dependencies).
 * Coordinates all 4 biomes, 12 enemies, 16 recipes, 28-node Four-Way Stove Skill Tree,
 * 4 signature skills, Seasoning Station, Goblin Assistants, per-layer timers,
 * per-run refreshing quests, throttled SaveManager with migration, Gamepad & Touch input,
 * Web Audio SFX+BGM with volume sliders, SpatialHash combat, and atomic resetRun()/settleRun().
 */
export class GameEngine {
  readonly eventBus = new EventBus();
  readonly input = new InputManager();
  readonly sound = new SoundManager();
  readonly saveManager: SaveManager;
  readonly sceneMachine: StateMachine<GameSceneState, GameEngine>;

  private readonly movementSystem = new MovementSystem();
  private readonly spawnSystem = new SpawnSystem();
  private readonly combatSystem = new CombatSystem();
  private readonly cookingSystem = new CookingSystem();
  private readonly progressionSystem = new ProgressionSystem();
  private readonly systems: readonly IGameSystem[];
  private readonly renderer = new CanvasRenderer();
  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly dataValidation: DataValidationResult;

  private saveData: SaveData;
  private effectiveStats: ComputedStats;
  private cachedBlessingMods: AggregatedBlessingModifiers = NEUTRAL_BLESSING_MODIFIERS;
  private runState: RunRuntimeState;
  private activeLayout: SceneLayout = getKitchenLayout();
  private layerRooms = new Map<string, DungeonRoomRuntime>();
  private currentRoomId = 'hub';
  private roomTransitionCooldownSec = 0;
  private roomTransitionFreezeSec = 0;
  private lastRunSummary: RunSummarySnapshot | null = null;
  private activeModal: ActiveModalKind = 'none';
  private uiNotice: UiNoticeSnapshot | null = null;
  private uiNoticeTimerSec = 0;
  private uiNoticeSeq = 0;
  private achievementToast: AchievementToastSnapshot | null = null;
  private achievementToastTimerSec = 0;
  private achievementToastSeq = 0;
  private trophyToast: TrophyToastSnapshot | null = null;
  private trophyToastTimerSec = 0;
  private trophyToastSeq = 0;
  private trophyFlashTimerSec = 0;
  private activeWeaponUnlockId: WeaponId | null = null;
  private synergyToast: SynergyToastSnapshot | null = null;
  private synergyToastTimerSec = 0;
  private synergyToastSeq = 0;
  private criticCelebrateTimerSec = 0;
  private layerBanner: UiNoticeSnapshot | null = null;
  private layerBannerTimerSec = 0;
  private layerBannerSeq = 0;
  private cauldronSteamTimerSec = 0;
  private lastLowTimeTickInt = -1;
  private lastGamepadConnected = false;
  private featuredRecipeId: string | null = null;
  private scrollMissStreak = 0;
  private kitchenWalkTarget: {
    readonly x: number;
    readonly y: number;
    readonly zone: InteractableZone | null;
  } | null = null;

  // Cached kitchen-derived render values (recomputed only when inventory/dishes/recipes change)
  private kitchenCacheDirty = true;
  private cachedCanAffordActive = false;
  private cachedHasAlternativeCookable = false;
  private cachedTotalCookedDishes = 0;
  private cachedBestCarriedId: string | null = null;
  private cachedBestCarriedIcon: string | null = null;
  private cachedCarriedDishStack: string[] = [];

  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private autoPausedByTab = false;
  private godMode = false;
  private oneHitKill = false;
  private timerFrozen = false;
  private timeScale: TimeScaleOption = 1;
  private moveSpeedMult = 1;
  private damageDebugMult = 1;
  private dropRateDebugMult = 1;
  private hitStopTimerSec = 0;
  private slowMoTimerSec = 0;
  private elapsedSec = 0;
  private accumulatorSec = 0;
  private lastTimestampMs = 0;
  private fps = 60;
  private fpsFrameCount = 0;
  private fpsWindowMs = 0;
  private runResetCount = 0;
  private snapshotDirty = true;
  private snapshotNotifyTimerSec = 0;
  private footstepTimerSec = 0;
  private heartbeatTimerSec = 0;

  private unsubscribeFlags: (() => void) | null = null;

  constructor(saveManager: SaveManager = new SaveManager()) {
    this.saveManager = saveManager;
    this.dataValidation = validateGameData();
    this.saveData = this.saveManager.load();
    this.ensureValidSaveSelections();
    this.applySettingsToSubsystems();

    this.effectiveStats = computeEffectiveStats(this.saveData.skillLevels);
    this.runState = createCleanRunState(
      this.saveData.selectedBiomeId,
      this.effectiveStats.runDurationSec,
    );

    this.systems = [
      this.movementSystem,
      this.spawnSystem,
      this.combatSystem,
      this.cookingSystem,
      this.progressionSystem,
    ];

    this.sceneMachine = new StateMachine<GameSceneState, GameEngine>({
      initialState: 'title',
      allowedTransitions: {
        title: ['kitchen'],
        kitchen: ['dungeon', 'title'],
        dungeon: ['result', 'kitchen'],
        result: ['kitchen', 'dungeon'],
      },
      onTransition: (from, to) => {
        this.eventBus.emit('scene:changed', { from, to });
        this.markSnapshotDirty();
      },
    });

    this.sceneMachine
      .register('title', {
        onEnter: () => {
          this.activeModal = 'none';
          this.input.clearAll();
          this.sound.setSceneMusic('none');
          this.loadSceneLayout(this.buildKitchenLayout());
        },
      })
      .register('kitchen', {
        onEnter: () => {
          this.activeModal = 'none';
          this.autoPausedByTab = false;
          this.input.clearAll();
          this.sound.setSceneMusic('kitchen');
          this.rollFeaturedRecipe();
          this.syncGourmetCriticVisit();
          const preferredBiome =
            this.lastRunSummary?.biomeId ?? this.saveData.selectedBiomeId;
          const bestInBiome = getBestAffordableRecipeId(
            this.saveData.unlockedRecipes,
            this.saveData.inventory,
            preferredBiome,
          );
          const curRec = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
          const curAffordable = curRec
            ? canAffordRecipe(curRec, this.saveData.inventory)
            : false;
          if (bestInBiome && (!curAffordable || curRec?.biomeId !== preferredBiome)) {
            this.saveData.selectedRecipeId = bestInBiome;
          }
          this.kitchenCacheDirty = true;
          this.slowMoTimerSec = 0;
          this.loadSceneLayout(this.buildKitchenLayout());
          this.renderer.triggerIrisTransition(0.5, 0.5, 0.34);
          if (this.isLateTierUnlocked() && !this.saveData.lateTierNoticeSeen) {
            this.saveData.lateTierNoticeSeen = true;
            this.saveManager.save(this.saveData);
            this.showNotice(
              '✨ 冰火双章与内环高阶精炼已解锁！打开炉灶技能树查看新节点',
            );
          } else if (
            this.isEndgameTierUnlocked() &&
            !this.saveData.endgameTierNoticeSeen
          ) {
            this.saveData.endgameTierNoticeSeen = true;
            this.saveManager.save(this.saveData);
            this.showNotice(
              '🌌 终章双图（酒窖 / 星殿）与 4 枚星辉终章技能已解锁！打开炉灶技能树查看',
            );
          }
        },
      })
      .register('dungeon', {
        onEnter: () => {
          this.activeModal = 'none';
          this.autoPausedByTab = false;
          this.slowMoTimerSec = 0;
          this.input.clearAll();
          this.lastLowTimeTickInt = -1;
          this.combatSystem.setEquippedWeapon(this.saveData.equippedWeaponId);
          this.combatSystem.syncPlayerStats(
            this.effectiveStats,
            this.damageDebugMult,
            this.saveData.settings.compactCone,
            this.getLayerDamageMult(),
          );
          this.combatSystem.healPlayerFull();
          this.initializeCurrentLayerRooms(
            this.runState.biomeId,
            this.runState.layerIndex,
          );
          this.renderer.triggerIrisTransition(0.5, 0.5, 0.36);
          this.sound.setSceneMusic('dungeon', this.runState.biomeId);
          const biome = BIOMES_BY_ID.get(this.runState.biomeId);
          this.showLayerBanner(
            `${biome?.nameZh ?? this.runState.biomeId} · 第 1/4 层`,
          );
          this.eventBus.emit('run:started', {
            biomeId: this.runState.biomeId,
            durationSec: this.runState.durationSec,
          });
        },
      })
      .register('result', {
        onEnter: () => {
          this.input.clearAll();
          this.autoPausedByTab = false;
          this.sound.setSceneMusic('none');
        },
      });

    for (const system of this.systems) {
      system.init(this.eventBus);
    }

    this.combatSystem.setEquippedWeapon(this.saveData.equippedWeaponId);
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
    );
    this.bindGlobalProgressionEvents();
    this.loadSceneLayout(this.buildKitchenLayout());

    const loadOutcome = this.saveManager.getLastLoadOutcome();
    if (loadOutcome === 'corrupted') {
      this.showNotice(t(this.saveData.settings.locale, 'save_corrupt_notice'));
    } else if (loadOutcome === 'migrated') {
      this.showNotice(t(this.saveData.settings.locale, 'save_migrated_notice'));
    }
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.renderer.attach(canvas);
    this.input.attach(canvas);
    this.renderFrame();
  }

  /** Synchronizes logical viewport width/height for full-bleed ultrawide mobile & 4:3 tablet screens. */
  setViewportSize(width: number, height: number): void {
    this.renderer.resizeViewport(width, height);
    this.input.setViewportSize(
      this.renderer.camera.getViewportWidth(),
      this.renderer.camera.getViewportHeight(),
    );
    const player = this.movementSystem.getPlayerState();
    this.renderer.camera.snapTo(
      player.x,
      player.y,
      this.activeLayout.width,
      this.activeLayout.height,
    );
    this.renderFrame();
  }

  detachCanvas(): void {
    this.input.detach();
    this.renderer.detach();
  }

  start(): void {
    if (!this.unsubscribeFlags) {
      this.unsubscribeFlags = subscribeFeatureFlags(() => {
        this.markSnapshotDirty();
        this.flushSnapshotNow();
      });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
    }
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTimestampMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageHide);
    }
    this.saveManager.flushNow(this.saveData);
    this.unsubscribeFlags?.();
    this.unsubscribeFlags = null;
  }

  destroy(): void {
    this.stop();
    this.saveManager.flushNow(this.saveData);
    this.resetRun();
    for (const system of this.systems) {
      system.dispose();
    }
    this.sound.dispose();
    this.input.detach();
    this.eventBus.clearAll();
    this.snapshotListeners.clear();
    this.renderer.detach();
  }

  /**
   * Single canonical reset entry point (Section 3 Architecture Rule).
   * Thoroughly clears enemies, projectiles, traps, drops, chests, scrolls,
   * signature skill artifacts, hit-stop, camera shake, timers, buffs, and `run` listeners.
   */
  resetRun(nextBiomeId: BiomeId = this.saveData.selectedBiomeId): void {
    this.runState.activeTimers.clear();
    this.runState.activeBuffs.clear();
    this.runState.seenScrollRecipeIds.clear();
    this.runState.offeredBlessingIds.clear();
    this.layerRooms.clear();
    this.currentRoomId = 'hub';
    this.roomTransitionCooldownSec = 0;
    this.roomTransitionFreezeSec = 0;
    this.cachedBlessingMods = NEUTRAL_BLESSING_MODIFIERS;
    this.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);
    this.eventBus.clearScope('run');
    this.renderer.effects.clear();
    this.renderer.camera.reset();
    this.hitStopTimerSec = 0;

    this.recomputeStats();
    for (const system of this.systems) {
      system.resetRun();
    }

    const inDungeon = this.sceneMachine.state === 'dungeon';
    this.runState = createCleanRunState(
      nextBiomeId,
      this.effectiveStats.runDurationSec,
    );
    this.runState.active = inDungeon;
    this.activeModal = 'none';
    this.uiNotice = null;
    this.uiNoticeTimerSec = 0;
    this.layerBanner = null;
    this.layerBannerTimerSec = 0;
    this.cauldronSteamTimerSec = 0;
    this.lastLowTimeTickInt = -1;
    this.accumulatorSec = 0;
    this.runResetCount += 1;

    if (inDungeon) {
      this.initializeCurrentLayerRooms(nextBiomeId, this.runState.layerIndex);
    } else {
      this.loadSceneLayout(this.buildKitchenLayout());
    }

    this.eventBus.emit('run:reset', { runCount: this.runResetCount });
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  // --- Scene, Biome & Progression Command API ---

  goToScene(target: GameSceneState): boolean {
    const prevScene = this.sceneMachine.state;
    if (target === 'dungeon') {
      this.resetRun(this.saveData.selectedBiomeId);
      this.runState.active = true;
    } else if (this.sceneMachine.state === 'dungeon' && target === 'kitchen') {
      if (this.runState.bigChestOpened && !this.runState.settled) {
        return this.settleRun('biome_cleared');
      }
      this.collectAllRoomsRemainingLoot();
      this.layerRooms.clear();
      this.currentRoomId = 'hub';
      this.saveManager.flushNow(this.saveData);
      this.runState.active = false;
      this.runState.pendingBlessingChoices = [];
      this.runState.activeBlessings = [];
      this.runState.offeredBlessingIds.clear();
      this.runState.shieldCharges = 0;
      this.cachedBlessingMods = NEUTRAL_BLESSING_MODIFIERS;
      this.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);
      this.combatSystem.resetRun();
      this.spawnSystem.resetRun();
      this.renderer.effects.clear();
    }

    const transitioned = this.sceneMachine.transition(target, this);
    if (transitioned) {
      if (target === 'dungeon') {
        this.saveData.businessDay = Math.max(1, this.saveData.businessDay) + 1;
        this.saveManager.markDirty();
      }
      if (
        target === 'kitchen' &&
        (prevScene === 'dungeon' || prevScene === 'result')
      ) {
        this.cookingSystem.markReturnedFromDungeon();
        const feast = this.getReunionFeastSnapshot();
        if (feast.unlocked && !this.saveData.endingSeen) {
          this.showNotice(
            feast.canHost
              ? '🍕 全区奇珍齐备！点击厨房右上角【烹制终极团圆宴】开启团圆结局！'
              : `🍕 已征服全部 ${BIOMES.length} 大生态区！集齐各区奇珍食材 (${feast.readyCount}/${feast.totalCount}) 即可在厨房烹制【终极团圆宴】！`,
          );
        }
        if (
          this.activeModal === 'none' &&
          this.saveData.pendingWeaponUnlocks.length > 0
        ) {
          this.presentNextPendingWeaponUnlock();
        }
      }
      this.saveManager.flushNow(this.saveData);
      this.flushSnapshotNow();
    }
    return transitioned;
  }

  /**
   * Computes current status of the Kitchen "Grand Family Reunion Feast" ending ritual.
   * Dynamically scales with `BIOMES` (6 → 8 → 10 biomes) by requiring 1 rare T3 ingredient
   * from each biome's Boss / T3 loot pool once all available biomes are cleared.
   */
  getReunionFeastSnapshot(): ReunionFeastSnapshot {
    const unlocked = BIOMES.every((b) =>
      this.saveData.clearedBiomes.includes(b.id),
    );
    const requirements: ReunionFeastIngredientStatus[] = [];
    for (const biome of BIOMES) {
      const boss = BIOME_BOSS_BY_BIOME.get(biome.id);
      const lootEnemy = boss ? ENEMIES_BY_ID.get(boss.lootEnemyId) : undefined;
      const ingredientId = lootEnemy?.guaranteedDrop.ingredientId;
      const ingredient = ingredientId
        ? INGREDIENTS_BY_ID.get(ingredientId)
        : undefined;
      if (!ingredientId || !ingredient) continue;
      requirements.push({
        biomeId: biome.id,
        biomeNameZh: biome.nameZh,
        ingredientId,
        ingredientNameZh: ingredient.nameZh,
        owned: Math.max(
          0,
          Math.floor(this.saveData.inventory[ingredientId] ?? 0),
        ),
        required: 1,
      });
    }
    const readyCount = requirements.filter((r) => r.owned >= r.required).length;
    const totalCount = requirements.length;
    const canHost = unlocked && totalCount > 0 && readyCount === totalCount;
    return {
      unlocked,
      canHost,
      alreadyHosted: this.saveData.endingSeen,
      readyCount,
      totalCount,
      requirements,
    };
  }

  /**
   * Hosts the Kitchen "Grand Family Reunion Feast" to trigger the Family Reunion Ending.
   * First hosting consumes 1 rare T3 ingredient from each biome; subsequent calls replay for free.
   */
  hostReunionFeast(): boolean {
    const feast = this.getReunionFeastSnapshot();
    if (!feast.unlocked) {
      this.showNotice(
        `🔒 需先通关全部 ${BIOMES.length} 大生态区域，方可开启团圆宴！`,
      );
      return false;
    }
    if (this.saveData.endingSeen) {
      this.activeModal = 'ending';
      this.sound.play('ui_open');
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return true;
    }
    if (!feast.canHost) {
      const missing = feast.requirements
        .filter((r) => r.owned < r.required)
        .map((r) => r.ingredientNameZh);
      this.showNotice(
        `🍕 筹备团圆宴还缺奇珍食材（各需 1 份）：${missing.join('、')}`,
      );
      return false;
    }
    for (const req of feast.requirements) {
      const current = this.saveData.inventory[req.ingredientId] ?? 0;
      const next = Math.max(0, current - req.required);
      if (next === 0) {
        delete this.saveData.inventory[req.ingredientId];
      } else {
        this.saveData.inventory[req.ingredientId] = next;
      }
    }
    this.kitchenCacheDirty = true;
    this.saveData.endingSeen = true;
    this.activeModal = 'ending';
    this.sound.play('result_victory');
    this.saveManager.flushNow(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /**
   * Title-screen entry helper: enters Kitchen and displays the 4-panel wordless
   * intro comic once on a fresh save (leaving direct `goToScene('kitchen')` unobstructed).
   */
  startAdventureFromTitle(): void {
    this.goToScene('kitchen');
    if (!this.saveData.introSeen) {
      this.openModal('intro');
    }
  }

  dismissIntroComic(): void {
    if (!this.saveData.introSeen) {
      this.saveData.introSeen = true;
      this.saveManager.save(this.saveData);
    }
    if (this.activeModal === 'intro') {
      this.openModal('none');
    } else {
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    }
  }

  selectBiome(biomeId: BiomeId): boolean {
    if (
      !BIOMES_BY_ID.has(biomeId) ||
      !this.saveData.unlockedBiomes.includes(biomeId)
    ) {
      return false;
    }
    this.saveData.selectedBiomeId = biomeId;
    this.saveManager.save(this.saveData);
    if (this.sceneMachine.state === 'kitchen') {
      this.activeLayout = this.buildKitchenLayout();
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  enterBiomeDungeon(biomeId: BiomeId): boolean {
    if (!this.selectBiome(biomeId)) {
      return false;
    }
    return this.goToScene('dungeon');
  }

  openModal(modal: ActiveModalKind): void {
    if (this.activeModal === modal) {
      return;
    }
    if (this.activeModal === 'intro' && modal === 'none' && !this.saveData.introSeen) {
      this.saveData.introSeen = true;
      this.saveManager.save(this.saveData);
    }
    this.activeModal = modal;
    if (modal !== 'none') {
      this.kitchenWalkTarget = null;
      this.input.clearAll();
      this.sound.play('ui_open');
    } else {
      this.sound.play('ui_close');
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private isLateTierUnlocked(): boolean {
    return this.saveData.unlockedBiomes.includes('sizzling_volcano');
  }

  private isEndgameTierUnlocked(): boolean {
    return this.saveData.unlockedBiomes.includes('amber_honey_cellar');
  }

  /** Equips an unlocked weapon from the Chef Arsenal and refreshes combat stats immediately. */
  equipWeapon(weaponId: WeaponId): boolean {
    if (!this.saveData.unlockedWeapons.includes(weaponId)) {
      return false;
    }
    const weapon = getWeaponDef(weaponId);
    if (this.saveData.equippedWeaponId === weapon.id) {
      return true;
    }
    this.saveData.equippedWeaponId = weapon.id;
    this.combatSystem.setEquippedWeapon(weapon.id);
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
    );
    this.saveManager.save(this.saveData);
    this.sound.play('upgrade');
    triggerHaptic(12, this.saveData.settings.hapticsEnabled);
    this.showNotice(`${weapon.icon} 已装备兵器「${weapon.nameZh}」！`);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Presents the next queued weapon unlock celebration modal in the Kitchen. */
  private presentNextPendingWeaponUnlock(): boolean {
    if (this.saveData.pendingWeaponUnlocks.length === 0) {
      this.activeWeaponUnlockId = null;
      return false;
    }
    const nextId = this.saveData.pendingWeaponUnlocks.shift()!;
    this.activeWeaponUnlockId = nextId;
    this.saveManager.save(this.saveData);
    this.sound.play('result_victory');
    this.sound.play('upgrade');
    triggerHaptic([18, 28, 42], this.saveData.settings.hapticsEnabled);
    this.openModal('weapon_unlock');
    return true;
  }

  /** Closes the weapon unlock celebration modal, optionally equipping the newly unlocked weapon. */
  dismissWeaponUnlockModal(equipNow: boolean = false): void {
    const weaponId = this.activeWeaponUnlockId;
    this.activeWeaponUnlockId = null;
    if (equipNow && weaponId && this.saveData.unlockedWeapons.includes(weaponId)) {
      this.equipWeapon(weaponId);
    }
    if (this.saveData.pendingWeaponUnlocks.length > 0 && this.sceneMachine.state === 'kitchen') {
      this.presentNextPendingWeaponUnlock();
      return;
    }
    if (this.activeModal === 'weapon_unlock') {
      this.openModal('none');
    } else {
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    }
  }

  /** Syncs unlocked weapons from cleared biomes; queues Kitchen unlock celebration when new weapons unlock. */
  private syncUnlockedWeapons(announceNew: boolean = false): WeaponId[] {
    const prevSet = new Set<WeaponId>(this.saveData.unlockedWeapons);
    const nextList = computeUnlockedWeaponIds(
      this.saveData.clearedBiomes,
      this.saveData.unlockedWeapons,
    );
    const newlyUnlocked = nextList.filter((id) => !prevSet.has(id));
    if (newlyUnlocked.length > 0) {
      this.saveData.unlockedWeapons = nextList;
      if (announceNew) {
        for (const id of newlyUnlocked) {
          if (!this.saveData.pendingWeaponUnlocks.includes(id)) {
            this.saveData.pendingWeaponUnlocks.push(id);
          }
        }
        // If already in the Kitchen with no modal open, celebrate immediately;
        // if inside a dungeon/result, wait until returning to the Kitchen!
        if (this.sceneMachine.state === 'kitchen' && this.activeModal === 'none') {
          this.presentNextPendingWeaponUnlock();
        }
      }
    }
    if (this.saveData.unlockedWeapons.length >= WEAPONS.length) {
      this.unlockAchievement('arsenal_master');
    }
    return newlyUnlocked;
  }

  /** Atomic skill tree node purchase (Phase 5 #4 anti-double-spend). */
  purchaseSkill(nodeId: string): boolean {
    const res = this.progressionSystem.purchaseSkillNode(
      nodeId,
      this.saveData.skillLevels,
      this.saveData.currencies,
      this.isLateTierUnlocked(),
      this.isEndgameTierUnlocked(),
    );
    if (!res.ok || res.newLevel === undefined) {
      return false;
    }

    this.recomputeStats();
    if (this.sceneMachine.state === 'kitchen') {
      this.activeLayout = this.buildKitchenLayout();
    }
    this.saveManager.save(this.saveData);
    this.sound.play('upgrade');
    triggerHaptic(15, this.saveData.settings.hapticsEnabled);
    this.eventBus.emit('upgrade:purchased', {
      nodeId,
      newLevel: res.newLevel,
    });

    if (res.allMaxedNow) {
      this.unlockAchievement('master_chef');
    }
    if (res.allGrandMaxedNow) {
      this.unlockAchievement('grand_gastronomist');
    }
    if (res.allCelestialMaxedNow) {
      this.unlockAchievement('celestial_culinary_god');
    }

    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  selectRecipe(recipeId: string): boolean {
    if (
      !RECIPES_BY_ID.has(recipeId) ||
      !this.saveData.unlockedRecipes.includes(recipeId)
    ) {
      return false;
    }
    if (this.saveData.selectedRecipeId === recipeId) {
      return true;
    }
    this.saveData.selectedRecipeId = recipeId;
    this.kitchenCacheDirty = true;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  unlockRecipe(recipeId: string): boolean {
    const def = RECIPES_BY_ID.get(recipeId);
    if (!def) {
      return false;
    }
    if (!this.saveData.unlockedRecipes.includes(recipeId)) {
      this.saveData.unlockedRecipes.push(recipeId);
      const current = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
      if (!current || def.tier > current.tier) {
        this.saveData.selectedRecipeId = def.id;
      }
      this.kitchenCacheDirty = true;
      this.saveManager.save(this.saveData);
      this.eventBus.emit('scroll:unlocked', { recipeId: def.id });
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return true;
    }
    return false;
  }

  claimQuest(questId: string): boolean {
    const claimed = this.progressionSystem.claimQuest(
      this.saveData.activeQuests,
      questId,
    );
    if (!claimed) {
      return false;
    }

    this.saveData.currencies.redGems += claimed.rewardRedGems;
    this.saveManager.save(this.saveData);
    this.sound.play('coin');
    this.eventBus.emit('quest:completed', {
      questId: claimed.claimedQuestId,
      redGemsEarned: claimed.rewardRedGems,
    });
    this.eventBus.emit('currency:changed', {
      currency: 'redGems',
      delta: claimed.rewardRedGems,
      total: this.saveData.currencies.redGems,
    });
    this.showNotice(`♦️ 任务完成！获得 +${claimed.rewardRedGems} 红宝石，已刷新新任务`);
    return true;
  }

  triggerCookNow(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const player = this.movementSystem.getPlayerState();
    const result = this.cookingSystem.tryStartCooking({
      recipeId: this.saveData.selectedRecipeId,
      unlockedRecipes: this.saveData.unlockedRecipes,
      inventory: this.saveData.inventory,
      cookSpeedMult: this.effectiveStats.cookSpeedMult,
      sourceX: player.x,
      sourceY: player.y,
      onCookStarted: (recipe) => this.handleCookStarted(recipe),
    });
    if (result.started) {
      this.saveManager.flushNow(this.saveData);
      this.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'missing_ingredients') {
      const recipe = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
      this.showNotice(
        `🧺 缺少烹煮「${recipe?.nameZh ?? this.saveData.selectedRecipeId}」的食材，可点菜谱书切换或下地牢狩猎`,
      );
    } else if (result.reason === 'busy') {
      const pct = Math.round(this.cookingSystem.getProgressRatio() * 100);
      this.showNotice(`🔥 大锅正在滚煮中（${pct}%）…`);
    }
    return false;
  }

  triggerSeasonNow(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const result = this.cookingSystem.trySeasonOne({
      seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
      cookedDishes: this.saveData.cookedDishes,
      seasoningState: this.saveData,
      onDishSeasoned: (seasonedCount, remainingBags) =>
        this.handleDishSeasoned(seasonedCount, remainingBags),
    });
    if (result.seasoned) {
      this.saveManager.flushNow(this.saveData);
      this.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'locked') {
      this.showNotice('🔒 秘制调味台需先在【四向炉灶技能树 · 左侧】解锁！');
      this.openModal('skill_tree');
    } else if (result.reason === 'no_bags') {
      this.showNotice('🌶️ 香料袋不足！在地牢开启宝箱或击败怪物可掉落香料袋');
    } else if (result.reason === 'no_unseasoned_dishes') {
      this.showNotice('✨ 当前没有未调味的料理，请先靠近大锅烹煮！');
    }
    return false;
  }

  triggerServeNow(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const player = this.movementSystem.getPlayerState();
    const counterZone = this.activeLayout.interactables.find(
      (z) => z.kind === 'serving_counter',
    );
    const nearCounter = counterZone
      ? distancePointToRect(player.x, player.y, counterZone) <=
        counterZone.interactRadius
      : false;
    const visibleStack = Math.min(13, Math.max(1, this.cachedTotalCookedDishes));
    const sourceX = nearCounter
      ? player.x
      : counterZone
        ? counterZone.x + counterZone.width * 0.54
        : 216;
    const sourceY = nearCounter
      ? player.y - player.radius - 52 - (visibleStack - 1) * 10
      : counterZone
        ? counterZone.y + counterZone.height * 0.68
        : 440;
    const result = this.cookingSystem.tryServeOne({
      cookedDishes: this.saveData.cookedDishes,
      recipeCookCounts: this.saveData.recipeCookCounts,
      dishPriceMult: this.effectiveStats.dishPriceMult,
      serveSpeedMult: this.effectiveStats.serveSpeedMult,
      masterSpiceLevel: this.effectiveStats.masterSpiceLevel,
      featuredRecipeId: this.featuredRecipeId,
      seasoningState: this.saveData,
      sourceX,
      sourceY,
      onDishServed: (recipe, gold, seasoned, featured, isVip, vipSpiceGift) =>
        this.handleDishServed(
          recipe,
          gold,
          seasoned,
          featured,
          isVip,
          vipSpiceGift,
        ),
    });
    if (result.served) {
      this.saveManager.flushNow(this.saveData);
      this.flushSnapshotNow();
      return true;
    }
    if (result.reason === 'no_dishes') {
      this.showNotice('🍽️ 暂无已出锅料理，请先靠近大锅烹煮！');
    } else if (result.reason === 'no_customers') {
      this.showNotice('⏳ 哥布林顾客正在赶来排队…');
    }
    return false;
  }

  /** Immediately flushes any pending throttled save state to persistent storage. */
  flushSaveNow(): void {
    this.saveManager.flushNow(this.saveData);
  }

  // --- Full Phase 3 Debug & Test Commands ---

  setTimeScale(scale: TimeScaleOption): void {
    this.timeScale = scale;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setMoveSpeedMultiplier(mult: number): void {
    const clamped = Math.max(
      MOVE_SPEED_MULT_MIN,
      Math.min(MOVE_SPEED_MULT_MAX, Number.isFinite(mult) ? mult : 1),
    );
    this.moveSpeedMult = Math.round(clamped * 10) / 10;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setDamageMultiplier(mult: number): void {
    this.damageDebugMult = Math.max(
      0.5,
      Math.min(10, Number.isFinite(mult) ? Math.round(mult * 2) / 2 : 1),
    );
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
    );
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setDropRateMultiplier(mult: number): void {
    this.dropRateDebugMult = Math.max(
      1,
      Math.min(5, Number.isFinite(mult) ? Math.round(mult * 2) / 2 : 1),
    );
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.autoPausedByTab = false;
      this.sound.resume();
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  resumeFromPause(): void {
    this.setPaused(false);
  }

  setGodMode(enabled: boolean): void {
    this.godMode = enabled;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setOneHitKill(enabled: boolean): void {
    this.oneHitKill = enabled;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setTimerFrozen(frozen: boolean): void {
    this.timerFrozen = frozen;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  addRunTime(deltaSec: number): void {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return;
    }
    this.runState.timeRemainingSec = Math.max(
      0,
      this.runState.timeRemainingSec + deltaSec,
    );
    if (this.runState.timeRemainingSec > this.runState.durationSec) {
      this.runState.durationSec = this.runState.timeRemainingSec;
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  forceTimeoutSettlement(): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    this.runState.timeRemainingSec = 0;
    return this.handleRunTimeout();
  }

  /** Selects one of the 3 pending between-layer temporary stove blessings and resumes the run. */
  selectBlessing(blessingId: BlessingId): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    const offered = this.runState.pendingBlessingChoices.find(
      (choice) => choice.id === blessingId,
    );
    if (!offered) {
      return false;
    }
    const def = BLESSINGS_BY_ID.get(offered.id);
    if (!def) {
      return false;
    }
    const tier = def.tiers[offered.rarity];

    this.runState.activeBlessings.push(offered);
    this.runState.pendingBlessingChoices = [];
    this.activeModal = 'none';

    // Apply instant pickup effects immediately
    if (tier.instantTimeSec && tier.instantTimeSec > 0) {
      this.runState.timeRemainingSec += tier.instantTimeSec;
      if (this.runState.timeRemainingSec > this.runState.durationSec) {
        this.runState.durationSec = this.runState.timeRemainingSec;
      }
    }
    if (tier.instantHealHats && tier.instantHealHats > 0) {
      this.combatSystem.healPlayerAmount(tier.instantHealHats * HP_PER_CHEF_HAT);
    }
    if (tier.instantSpiceBags && tier.instantSpiceBags > 0) {
      this.creditSpiceBags(tier.instantSpiceBags);
    }
    if (tier.instantGreenGems && tier.instantGreenGems > 0) {
      this.creditGreenGems(tier.instantGreenGems);
    }
    if (tier.instantShieldCharges && tier.instantShieldCharges > 0) {
      this.runState.shieldCharges += tier.instantShieldCharges;
    }

    const prevSynergies = new Set(this.cachedBlessingMods.activeSynergyIds);
    this.cachedBlessingMods = aggregateRunBlessings(this.runState.activeBlessings);
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
      this.cachedBlessingMods,
    );
    this.combatSystem.grantTransitionInvulnerability(0.6);

    const title = formatBlessingTitle(def, offered.rarity);
    const player = this.movementSystem.getPlayerState();
    const newlyUnlockedSynId = this.cachedBlessingMods.activeSynergyIds.find(
      (id) => !prevSynergies.has(id),
    );
    const newlyUnlockedSyn = newlyUnlockedSynId
      ? BLESSING_SYNERGIES_BY_ID.get(newlyUnlockedSynId)
      : undefined;

    if (newlyUnlockedSyn) {
      this.synergyToastSeq += 1;
      this.synergyToast = {
        id: this.synergyToastSeq,
        synergyId: newlyUnlockedSyn.id,
        nameZh: newlyUnlockedSyn.nameZh,
        icon: newlyUnlockedSyn.icon,
        pair: newlyUnlockedSyn.pair,
        shortDescZh: newlyUnlockedSyn.shortDescZh,
        accentColor: newlyUnlockedSyn.accentColor,
      };
      this.synergyToastTimerSec = 2.8;
      this.sound.play('result_victory');
      triggerHaptic([24, 24, 48], this.saveData.settings.hapticsEnabled);
      this.renderer.effects.spawnShockwave({
        x: player.x,
        y: player.y,
        radius: 96,
        color: newlyUnlockedSyn.accentColor,
        durationSec: 0.42,
      });
      this.renderer.effects.spawnShockwave({
        x: player.x,
        y: player.y,
        radius: 158,
        color: '#fde047',
        durationSec: 0.56,
      });
      this.renderer.effects.spawnBurst({
        x: player.x,
        y: player.y,
        color: newlyUnlockedSyn.accentColor,
        count: 28,
        speed: 190,
        size: 5.5,
        lifeSec: 0.68,
        shape: 'spark',
      });
      this.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - player.radius - 34,
        text: `✨ 羁绊觉醒：${newlyUnlockedSyn.icon} ${newlyUnlockedSyn.nameZh}！`,
        color: '#fde047',
        isCrit: true,
        durationSec: 1.5,
      });
      this.showNotice(
        `✨ 灶火羁绊觉醒「${newlyUnlockedSyn.icon} ${newlyUnlockedSyn.nameZh}」：${newlyUnlockedSyn.descZh}`,
      );
    } else {
      this.sound.play('upgrade');
      triggerHaptic(16, this.saveData.settings.hapticsEnabled);
      this.renderer.effects.spawnBurst({
        x: player.x,
        y: player.y,
        color:
          offered.rarity === 'epic'
            ? '#fb923c'
            : offered.rarity === 'rare'
              ? '#c084fc'
              : offered.rarity === 'uncommon'
                ? '#60a5fa'
                : '#fde047',
        count: offered.rarity === 'epic' ? 22 : 14,
        speed: 145,
        size: 5,
        lifeSec: 0.55,
        shape: 'spark',
      });
      this.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - player.radius - 26,
        text: `${def.icon} ${title}`,
        color:
          offered.rarity === 'epic'
            ? '#fb923c'
            : offered.rarity === 'rare'
              ? '#d8b4fe'
              : offered.rarity === 'uncommon'
                ? '#93c5fd'
                : '#fef08a',
        isCrit: offered.rarity === 'rare' || offered.rarity === 'epic',
      });
      this.showNotice(`${def.icon} 获得灶火祝福「${title}」：${tier.descZh}`);
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Debug helper: immediately opens a 3-choice between-layer blessing modal in the dungeon. */
  openDebugBlessingChoice(): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    const nextLayer = Math.min(4, Math.max(2, this.runState.layerIndex + 1)) as
      | 2
      | 3
      | 4;
    const hp = this.combatSystem.playerHealth;
    const hpRatio = hp.max > 0 ? hp.current / hp.max : 1;
    const choices = rollBlessingChoices({
      nextLayer,
      offeredIdsThisRun: this.runState.offeredBlessingIds,
      activeBlessingIds: new Set(this.runState.activeBlessings.map((b) => b.id)),
      hpRatio,
    });
    for (const c of choices) {
      this.runState.offeredBlessingIds.add(c.id);
    }
    this.runState.pendingBlessingChoices = choices;
    this.activeModal = 'blessing';
    this.input.clearAll();
    this.sound.play('ui_open');
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Debug helper: ensures player holds 1st half of Blazing Whirlwind and offers its synergy partner in BlessingModal. */
  openDebugSynergyOffer(): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    if (
      !this.runState.activeBlessings.some(
        (b) => b.id === 'blessing_fierce_flame',
      )
    ) {
      this.runState.activeBlessings.push({
        id: 'blessing_fierce_flame',
        rarity: 'rare',
      });
      this.runState.offeredBlessingIds.add('blessing_fierce_flame');
      this.cachedBlessingMods = aggregateRunBlessings(
        this.runState.activeBlessings,
      );
      this.combatSystem.syncPlayerStats(
        this.effectiveStats,
        this.damageDebugMult,
        this.saveData.settings.compactCone,
        this.getLayerDamageMult(),
        this.cachedBlessingMods,
      );
    }
    const choices: OfferedBlessing[] = [
      { id: 'blessing_swift_chop', rarity: 'epic' },
      { id: 'blessing_bountiful_pot', rarity: 'rare' },
      { id: 'blessing_momentum_dash', rarity: 'uncommon' },
    ];
    for (const c of choices) {
      this.runState.offeredBlessingIds.add(c.id);
    }
    this.runState.pendingBlessingChoices = choices;
    this.activeModal = 'blessing';
    this.input.clearAll();
    this.sound.play('ui_open');
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Voluntarily dismisses the visiting Gourmet Critic with zero penalty (enters 2-day cooldown). */
  dismissGourmetCritic(): boolean {
    const critic = this.saveData.gourmetCritic;
    if (!critic || !critic.active) {
      return false;
    }
    const day = Math.max(1, this.saveData.businessDay);
    this.saveData.gourmetCritic = {
      ...critic,
      active: false,
      nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
    };
    this.saveManager.markDirty();
    this.sound.play('ui_click');
    this.showNotice('🎩 美食评论家礼貌致意离场，2 个营业日后再携新特单来访');
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Switches active cauldron recipe directly from the Gourmet Critic order card. */
  selectRecipeFromCritic(recipeId: string): boolean {
    if (this.sceneMachine.state !== 'kitchen') return false;
    const recipe = RECIPES_BY_ID.get(recipeId);
    if (!recipe || !this.saveData.unlockedRecipes.includes(recipeId)) {
      return false;
    }
    this.saveData.selectedRecipeId = recipeId;
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();
    this.sound.play('ui_click');
    if (hasIngredientsForRecipe(recipe, this.saveData.inventory)) {
      this.showNotice(`🍲 已切至「${recipe.nameZh}」，前往大锅烹煮并上菜即可交付评论家！`);
    } else {
      const biome = BIOMES_BY_ID.get(recipe.biomeId);
      this.showNotice(
        `📦 「${recipe.nameZh}」食材不足，可前往「${biome?.nameZh ?? recipe.biomeId}」采集！`,
      );
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Switches the selected dungeon biome directly from the Gourmet Critic order card for ingredient farming. */
  selectBiomeFromCritic(biomeId: BiomeId): boolean {
    if (this.sceneMachine.state !== 'kitchen') return false;
    if (!this.saveData.unlockedBiomes.includes(biomeId)) {
      return false;
    }
    this.saveData.selectedBiomeId = biomeId;
    this.saveManager.markDirty();
    this.sound.play('ui_click');
    const biome = BIOMES_BY_ID.get(biomeId);
    this.showNotice(
      `📍 已切换出征地牢至「${biome?.nameZh ?? biomeId}」，前往右侧石门出征寻材！`,
    );
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Debug helper: ensures >= 3 unlocked recipes and summons a fresh 3-day Gourmet Critic visit immediately. */
  triggerDebugCriticVisit(): boolean {
    if (this.saveData.unlockedRecipes.length < 3) {
      for (const r of RECIPES) {
        if (!this.saveData.unlockedRecipes.includes(r.id)) {
          this.saveData.unlockedRecipes.push(r.id);
        }
        if (this.saveData.unlockedRecipes.length >= 3) break;
      }
    }
    if (this.saveData.businessDay < 3) {
      this.saveData.businessDay = 3;
    }
    const prevSeq = this.saveData.gourmetCritic?.visitSeq ?? 0;
    const rolled = rollGourmetCriticOrder({
      visitSeq: prevSeq + 1,
      businessDay: Math.max(3, this.saveData.businessDay),
      unlockedRecipes: this.saveData.unlockedRecipes,
      unlockedBiomes: this.saveData.unlockedBiomes,
      inventory: this.saveData.inventory,
    });
    if (!rolled) return false;
    this.saveData.gourmetCritic = rolled;
    this.criticCelebrateTimerSec = 0;
    this.saveManager.markDirty();
    this.showNotice('🎩 美食评论家驾到！带来 3 个营业日有效的双菜品鉴特单');
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Debug helper: immediately summons the current biome's Layer 4 Mini-Boss near the center. */
  spawnDebugBoss(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    return this.spawnLayer4Boss(overridePos);
  }

  skipToNextLayer(): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    if (this.runState.layerIndex < 4) {
      this.advanceToNextLayer(false);
      return true;
    }
    if (!this.runState.bigChestSpawned) {
      this.spawnLayer4BigChest();
      return true;
    }
    return false;
  }

  clearScreenEnemies(): number {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return 0;
    }
    const count = this.combatSystem.clearAllEnemies({
      biomeId: this.runState.biomeId,
      dropRateMult:
        this.dropRateDebugMult +
        this.effectiveStats.ingredientDropBonus +
        this.cachedBlessingMods.dropBonus,
      callbacks: {
        onEnemyDefeated: (enemyDefId, meta) => {
          this.handleEnemyDefeatedMeta(enemyDefId, meta);
        },
        onFloatingText: (x, y, text, color) => {
          this.renderer.effects.spawnFloatingText({ x, y, text, color });
        },
      },
    });
    if (count > 0) {
      this.checkLayerObjectiveProgress();
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    }
    return count;
  }

  grantDebugCurrency(currency: CurrencyType, amount: number): void {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    this.saveData.currencies[currency] += Math.floor(amount);
    this.saveManager.save(this.saveData);
    this.eventBus.emit('currency:changed', {
      currency,
      delta: Math.floor(amount),
      total: this.saveData.currencies[currency],
    });
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  grantDebugSpiceBags(amount: number): void {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    this.saveData.seasoningBags += Math.floor(amount);
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  grantDebugTrophy(trophyId: string): boolean {
    const trophy = TROPHIES_BY_ID.get(trophyId);
    if (!trophy) return false;
    const prevCompleted = new Set(
      computeTrophyBonuses(Object.keys(this.saveData.collectedTrophies))
        .completedBiomeIds,
    );
    const isNew = (this.saveData.collectedTrophies[trophy.id] ?? 0) === 0;
    this.saveData.collectedTrophies[trophy.id] = 1;
    this.saveData.trophyPityCounts[trophy.id] = 0;
    const nextCompleted = computeTrophyBonuses(
      Object.keys(this.saveData.collectedTrophies),
    ).completedBiomeIds;
    const newlyCompletedBiomeId = nextCompleted.find((b) => !prevCompleted.has(b));
    const biomeSetCompletedNameZh = newlyCompletedBiomeId
      ? BIOMES_BY_ID.get(newlyCompletedBiomeId)?.nameZh
      : undefined;
    this.recomputeStats();
    this.trophyToastSeq += 1;
    this.trophyToast = {
      id: this.trophyToastSeq,
      trophyId: trophy.id,
      nameZh: trophy.nameZh,
      sourceNameZh: trophy.sourceNameZh,
      isBoss: trophy.sourceKind === 'boss',
      isNew,
      ...(biomeSetCompletedNameZh ? { biomeSetCompletedNameZh } : {}),
    };
    this.trophyToastTimerSec = 4.6;
    this.trophyFlashTimerSec = 0.9;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  setDebugRecipeCookCount(recipeId: string, count: number): boolean {
    if (!RECIPES_BY_ID.has(recipeId) || !Number.isFinite(count) || count < 0) {
      return false;
    }
    const safe = Math.floor(count);
    if (safe === 0) {
      delete this.saveData.recipeCookCounts[recipeId];
    } else {
      this.saveData.recipeCookCounts[recipeId] = safe;
    }
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  healPlayerFull(): void {
    this.combatSystem.healPlayerFull();
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  spawnDebugVipCustomer(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const spawned = this.cookingSystem.spawnVipCustomerNow();
    if (spawned) {
      this.showNotice('👑 VIP 贵宾哥布林光临餐车！');
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    }
    return spawned;
  }

  spawnDebugCurio(
    kind?: DungeonCurioKind,
    overridePos?: { readonly x: number; readonly y: number },
  ): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    const player = this.movementSystem.getPlayerState();
    const defaultPos = overridePos ?? {
      x: Math.min(
        this.activeLayout.width - this.activeLayout.wallThickness - 60,
        player.x + 128,
      ),
      y: Math.min(
        this.activeLayout.height - this.activeLayout.wallThickness - 60,
        player.y + 42,
      ),
    };
    const curio = this.spawnSystem.spawnRandomCurio({
      layout: this.activeLayout,
      playerX: player.x,
      playerY: player.y,
      curios: this.combatSystem.curios,
      kind,
      overridePos: defaultPos,
    });
    this.renderer.effects.spawnShockwave({
      x: curio.x,
      y: curio.y,
      radius: 56,
      color: '#fde047',
      durationSec: 0.32,
    });
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  spawnDebugEnemy(
    enemyId: string,
    overridePos?: { readonly x: number; readonly y: number },
    options?: { readonly isElite?: boolean },
  ): boolean {
    if (this.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const player = this.movementSystem.getPlayerState();
    const spawned = this.spawnSystem.spawnSpecificEnemy({
      enemyId,
      layout: this.activeLayout,
      playerX: player.x,
      playerY: player.y,
      enemies: this.combatSystem.enemies,
      overridePos,
      isElite: options?.isElite,
    });
    if (spawned) {
      if (spawned.isElite) {
        this.handleEliteSpawnedEffect(spawned);
      }
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return true;
    }
    return false;
  }

  spawnDebugEliteEnemy(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (this.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    const layer = biome?.layers[this.runState.layerIndex - 1];
    const enemyId =
      (layer
        ? this.spawnSystem.pickEliteCandidateEnemyId(layer.spawnPool, Math.random)
        : null) ?? 'mushroom';
    const player = this.movementSystem.getPlayerState();
    const minX = (this.activeLayout.walkableMinX ?? this.activeLayout.wallThickness) + 48;
    const maxX =
      (this.activeLayout.walkableMaxX ??
        this.activeLayout.width - this.activeLayout.wallThickness) - 48;
    const minY = (this.activeLayout.walkableMinY ?? this.activeLayout.wallThickness) + 48;
    const maxY =
      (this.activeLayout.walkableMaxY ??
        this.activeLayout.height - this.activeLayout.wallThickness) - 48;
    const targetPos = overridePos ?? {
      x: Math.max(minX, Math.min(maxX, player.x + 145)),
      y: Math.max(minY, Math.min(maxY, player.y + 48)),
    };
    return this.spawnDebugEnemy(enemyId, targetPos, { isElite: true });
  }

  grantDebugIngredient(ingredientId: string, quantity: number): boolean {
    if (!INGREDIENTS_BY_ID.has(ingredientId) || quantity <= 0) {
      return false;
    }
    this.creditIngredient(ingredientId, quantity);
    this.saveManager.flushNow(this.saveData);
    this.flushSnapshotNow();
    return true;
  }

  craftCurrentDishInstant(): boolean {
    const recipe = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
    if (!recipe) return false;
    const batchQty = Math.max(1, Math.round(this.effectiveStats.cauldronBatchSize));
    this.saveData.cookedDishes[recipe.id] =
      (this.saveData.cookedDishes[recipe.id] ?? 0) + batchQty;
    this.kitchenCacheDirty = true;
    this.saveManager.save(this.saveData);
    this.eventBus.emit('cooking:completed', {
      recipeId: recipe.id,
      quantity: batchQty,
    });
    this.handleDishCooked(recipe, batchQty);
    this.flushSnapshotNow();
    return true;
  }

  unlockAllBiomes(): void {
    for (const biome of BIOMES) {
      if (!this.saveData.unlockedBiomes.includes(biome.id)) {
        this.saveData.unlockedBiomes.push(biome.id);
      }
    }
    this.saveManager.save(this.saveData);
    this.showNotice(`🗺️ 已解锁全部 ${BIOMES.length} 大生态区域！`);
  }

  unlockAllWeapons(): void {
    this.saveData.unlockedWeapons = WEAPONS.map((w) => w.id);
    this.unlockAchievement('arsenal_master');
    this.saveManager.save(this.saveData);
    this.showNotice(`⚔️ 已解锁全部 ${WEAPONS.length} 把大厨兵器！`);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  unlockAllRecipes(): void {
    for (const recipe of RECIPES) {
      this.unlockRecipe(recipe.id);
    }
    this.showNotice(`📖 已解锁全部 ${RECIPES.length} 道料理！`);
  }

  unlockAllBiome1Recipes(): void {
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') {
        this.unlockRecipe(recipe.id);
      }
    }
    this.showNotice('📖 已解锁菌菇前厅全部菜谱，大锅已自动切换至最高阶配方！');
  }

  maxAllSkills(): void {
    for (const node of SKILL_TREE_NODES) {
      this.saveData.skillLevels[node.id] = node.maxLevel;
    }
    this.recomputeStats();
    if (this.sceneMachine.state === 'kitchen') {
      this.activeLayout = this.buildKitchenLayout();
    }
    this.saveManager.save(this.saveData);
    this.unlockAchievement('master_chef');
    this.unlockAchievement('grand_gastronomist');
    this.unlockAchievement('celestial_culinary_god');
    this.showNotice('🔥 四向炉灶全部 42 枚技能已点满！（Master Chef / 冰火食神 / 传奇星辉食神 解锁）');
  }

  setControlMode(mode: ControlMode): void {
    this.updateSettings({ controlMode: mode });
  }

  setAutoAttack(enabled: boolean): void {
    this.updateSettings({ autoAttack: enabled });
  }

  setMuted(muted: boolean): void {
    this.updateSettings({ muted });
  }

  setBgmEnabled(enabled: boolean): void {
    this.updateSettings({ bgmEnabled: enabled });
  }

  setLocale(locale: Locale): void {
    this.updateSettings({ locale });
  }

  updateSettings(patch: Partial<SaveSettings>): void {
    this.saveData.settings = {
      ...this.saveData.settings,
      ...patch,
      keyBindings: patch.keyBindings
        ? { ...this.saveData.settings.keyBindings, ...patch.keyBindings }
        : this.saveData.settings.keyBindings,
    };
    this.applySettingsToSubsystems();
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
    );
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setKeyBinding(action: keyof KeyBindings, code: string): void {
    if (!code) return;
    this.updateSettings({
      keyBindings: {
        ...this.saveData.settings.keyBindings,
        [action]: code,
      },
    });
  }

  resetKeyBindings(): void {
    this.updateSettings({
      keyBindings: { ...DEFAULT_KEY_BINDINGS },
    });
  }

  exportSaveBase64(): string {
    this.saveManager.flushNow(this.saveData);
    return this.saveManager.exportBase64(this.saveData);
  }

  importSaveBase64(encoded: string): boolean {
    const imported = this.saveManager.importBase64(encoded);
    if (!imported) {
      return false;
    }
    this.cookingSystem.resetAllForSaveClear();
    this.saveData = imported;
    this.ensureValidSaveSelections();
    this.applySettingsToSubsystems();
    this.kitchenCacheDirty = true;
    this.recomputeStats();
    this.saveManager.save(this.saveData);
    if (this.sceneMachine.state === 'dungeon') {
      this.goToScene('kitchen');
    } else if (this.sceneMachine.state === 'kitchen') {
      this.activeLayout = this.buildKitchenLayout();
    }
    this.showNotice(t(this.saveData.settings.locale, 'settings_import_ok'));
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  toggleFeatureFlag(key: FeatureFlagKey, enabled: boolean): void {
    setFeatureFlag(key, enabled);
  }

  clearSave(): void {
    this.cookingSystem.resetAllForSaveClear();
    this.saveData = this.saveManager.clear();
    this.ensureValidSaveSelections();
    this.applySettingsToSubsystems();
    this.kitchenCacheDirty = true;
    this.recomputeStats();
    this.resetRun('fungal_foyer');
    this.lastRunSummary = null;
    this.achievementToast = null;
    this.achievementToastTimerSec = 0;
    this.trophyToast = null;
    this.trophyToastTimerSec = 0;
    this.trophyFlashTimerSec = 0;
    this.synergyToast = null;
    this.synergyToastTimerSec = 0;
    this.criticCelebrateTimerSec = 0;
    if (this.sceneMachine.state !== 'title') {
      if (
        this.sceneMachine.state === 'dungeon' ||
        this.sceneMachine.state === 'result'
      ) {
        this.sceneMachine.transition('kitchen', this);
      }
      this.sceneMachine.transition('title', this);
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  stepSimulationForTest(dtSec: number): void {
    this.fixedUpdate(dtSec);
  }

  resolveConcurrentSettlementForTest(flags: {
    openedBigChest: boolean;
    timedOut: boolean;
    playerDefeated: boolean;
  }): boolean {
    if (flags.openedBigChest) {
      return this.settleRun('biome_cleared');
    }
    if (flags.timedOut) {
      return this.settleRun('timeout');
    }
    if (flags.playerDefeated) {
      return this.settleRun('player_ko');
    }
    return false;
  }

  getHazardStateForTest(): {
    readonly traps: ReadonlyArray<{ readonly mechanic: string; readonly damage: number }>;
    readonly enemyDefIds: readonly string[];
    readonly invulnerableTimerSec: number;
    readonly seasoningBagCount: number;
    readonly chestHps: readonly number[];
    readonly thrownHammerCount: number;
  } {
    return {
      traps: this.combatSystem.traps.map((t) => ({
        mechanic: t.mechanic,
        damage: t.damage,
      })),
      enemyDefIds: this.combatSystem.enemies.map((e) => e.defId),
      invulnerableTimerSec: this.combatSystem.playerHealth.invulnerableTimerSec,
      seasoningBagCount: this.combatSystem.seasoningBags.length,
      chestHps: this.combatSystem.chests.map((c) => c.hp),
      thrownHammerCount: this.combatSystem.thrownHammers.length,
    };
  }

  // --- Snapshot Subscription ---

  subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  getSnapshot(): ReadonlyGameSnapshot {
    this.refreshKitchenCacheIfDirty();
    const player = this.movementSystem.getPlayerState();
    const nearby = this.movementSystem.getNearbyInteractable();
    const hp = this.combatSystem.playerHealth;
    const combat = this.combatSystem.playerCombat;
    const activeCook = this.cookingSystem.getActiveCook();

    const aimDeg = Math.round(((player.aimAngleRad * 180) / Math.PI + 360) % 360);
    const cooldownRatio =
      combat.attackCooldownSec > 0
        ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
        : 0;

    const totalCookedDishes = this.cachedTotalCookedDishes;
    const clampedSeasoned = Math.min(
      totalCookedDishes,
      Math.max(0, this.saveData.seasonedDishCount),
    );

    const hasExistingSaveProgress =
      this.saveData.totalRunsCompleted > 0 ||
      this.saveData.currencies.gold > 0 ||
      this.saveData.currencies.greenGems > 0 ||
      this.saveData.currencies.redGems > 0 ||
      Object.values(this.saveData.inventory).some((q) => q > 0) ||
      totalCookedDishes > 0 ||
      Object.values(this.saveData.skillLevels).some((lvl) => lvl > 0);

    return {
      scene: this.sceneMachine.state,
      activeModal: this.activeModal,
      selectedBiomeId: this.saveData.selectedBiomeId,
      introSeen: this.saveData.introSeen,
      endingSeen: this.saveData.endingSeen,
      reunionFeast: this.getReunionFeastSnapshot(),
      gourmetCritic: this.getGourmetCriticSnapshot(),
      effectiveStats: this.effectiveStats,
      player: {
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        vx: Math.round(player.vx),
        vy: Math.round(player.vy),
        radius: player.radius,
        hp: Math.ceil(hp.current),
        maxHp: hp.max,
        attackCooldownRatio: cooldownRatio,
        aimAngleRad: player.aimAngleRad,
        aimAngleDeg: aimDeg,
        isMoving: player.isMoving,
        moveSpeedMult: this.moveSpeedMult,
      },
      camera: {
        x: Math.round(this.renderer.camera.x),
        y: Math.round(this.renderer.camera.y),
      },
      arena: {
        width: this.activeLayout.width,
        height: this.activeLayout.height,
        wallThickness: this.activeLayout.wallThickness,
        titleZh: this.activeLayout.titleZh,
      },
      nearbyInteractable: nearby
        ? {
            id: nearby.id,
            kind: nearby.kind,
            labelZh: nearby.labelZh,
            promptZh: nearby.promptZh,
            icon: nearby.icon,
          }
        : null,
      uiNotice: this.uiNotice ? { ...this.uiNotice } : null,
      achievementToast: this.achievementToast ? { ...this.achievementToast } : null,
      trophyToast: this.trophyToast ? { ...this.trophyToast } : null,
      synergyToast: this.synergyToast ? { ...this.synergyToast } : null,
      trophyFlashRatio: Math.max(0, Math.min(1, this.trophyFlashTimerSec / 0.9)),
      layerBanner: this.layerBanner ? { ...this.layerBanner } : null,
      onboardingHint: this.computeOnboardingHint(),
      currencies: { ...this.saveData.currencies },
      inventory: { ...this.saveData.inventory },
      cookedDishes: { ...this.saveData.cookedDishes },
      unlockedBiomes: [...this.saveData.unlockedBiomes],
      clearedBiomes: [...this.saveData.clearedBiomes],
      unlockedRecipes: [...this.saveData.unlockedRecipes],
      unlockedSignatureSkills: [...this.effectiveStats.unlockedSignatureSkills],
      skillLevels: { ...this.saveData.skillLevels },
      lateTierUnlocked: this.isLateTierUnlocked(),
      endgameTierUnlocked: this.isEndgameTierUnlocked(),
      equippedWeaponId: this.saveData.equippedWeaponId,
      unlockedWeapons: [...this.saveData.unlockedWeapons],
      pendingWeaponUnlocks: [...this.saveData.pendingWeaponUnlocks],
      activeWeaponUnlockId: this.activeWeaponUnlockId,
      activeQuests: this.saveData.activeQuests.map((q) => ({ ...q })),
      claimableQuestCount: this.progressionSystem.countClaimable(
        this.saveData.activeQuests,
      ),
      affordableSkillCount: countAffordableSkills(
        this.saveData.skillLevels,
        this.saveData.currencies,
        this.isLateTierUnlocked(),
        this.isEndgameTierUnlocked(),
      ),
      hasExistingSaveProgress,
      totalRunsCompleted: this.saveData.totalRunsCompleted,
      businessDay: Math.max(1, this.saveData.businessDay),
      unlockedAchievements: [...this.saveData.unlockedAchievements],
      enemyKillCounts: { ...this.saveData.enemyKillCounts },
      bossKillCounts: { ...this.saveData.bossKillCounts },
      biomeBestRecords: { ...this.saveData.biomeBestRecords },
      collectedTrophies: { ...this.saveData.collectedTrophies },
      trophyPityCounts: { ...this.saveData.trophyPityCounts },
      trophyBonuses: computeTrophyBonuses(
        Object.keys(this.saveData.collectedTrophies),
      ),
      recipeCookCounts: { ...this.saveData.recipeCookCounts },
      controlMode: this.saveData.settings.controlMode,
      autoAttack: this.saveData.settings.autoAttack,
      gamepadConnected: this.input.isGamepadConnected(),
      muted: this.saveData.settings.muted,
      bgmEnabled: this.saveData.settings.bgmEnabled,
      locale: this.saveData.settings.locale,
      settings: {
        ...this.saveData.settings,
        keyBindings: { ...this.saveData.settings.keyBindings },
      },
      run: {
        active: this.runState.active,
        biomeId: this.runState.biomeId,
        layerIndex: this.runState.layerIndex,
        timeRemainingSec: Math.max(0, this.runState.timeRemainingSec),
        durationSec: this.runState.durationSec,
        playerHp: Math.ceil(hp.current),
        playerMaxHp: hp.max,
        enemiesDefeated: this.runState.enemiesDefeated,
        elitesDefeated: this.runState.elitesDefeated,
        layerKills: this.runState.layerKills,
        layerKillTarget: this.getLayerKillTarget(),
        layerPortalOpen:
          this.combatSystem.descentPortal !== null ||
          (this.layerRooms.get('hub')?.descentPortal ?? null) !== null,
        bigChestSpawned: this.runState.bigChestSpawned,
        bigChestOpened: this.runState.bigChestOpened,
        remainingEnemies: this.combatSystem.enemies.length,
        greenGemsCollected: this.runState.greenGemsCollected,
        spiceBagsCollected: this.runState.spiceBagsCollected,
        collectedIngredients: { ...this.runState.collectedIngredients },
        unlockedRecipeIds: [...this.runState.unlockedRecipeIds],
        signatureCooldowns: this.combatSystem.getSignatureCooldownRatios(
          this.effectiveStats.unlockedSignatureSkills,
          this.effectiveStats.signatureCooldownMult * this.cachedBlessingMods.sigCdMult,
          this.effectiveStats.rollingTurboLevel,
        ),
        adrenalineRemainingSec: this.combatSystem.getAdrenalineRemainingSec(),
        comboCount: this.combatSystem.getComboCount(),
        feverRemainingSec: this.combatSystem.getFeverRemainingSec(),
        layerDamageMult: this.getLayerDamageMult(),
        pendingBlessingChoices: [...this.runState.pendingBlessingChoices],
        activeBlessings: [...this.runState.activeBlessings],
        activeSynergyIds: [...this.cachedBlessingMods.activeSynergyIds],
        shieldCharges: this.runState.shieldCharges,
        activeBoss: this.getActiveBossSnapshot(),
        roomMap: this.getDungeonRoomMapSnapshot(),
      },
      lastRunSummary: this.lastRunSummary,
      cooking: {
        activeRecipeId: this.saveData.selectedRecipeId,
        featuredRecipeId: this.featuredRecipeId,
        cookingRecipeId: activeCook?.recipeId ?? null,
        isCooking: activeCook !== null,
        progressRatio: this.cookingSystem.getProgressRatio(),
        canAffordActiveRecipe: this.cachedCanAffordActive,
        hasAlternativeCookableRecipe: this.cachedHasAlternativeCookable,
        totalCookedDishes,
        seasoningBags: this.saveData.seasoningBags,
        seasonedDishCount: clampedSeasoned,
        seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
        goblinCookCount: this.effectiveStats.goblinCookCount,
        goblinServerCount: this.effectiveStats.goblinServerCount,
        queuedCustomers: this.cookingSystem.getCustomers().length,
        hasVipCustomer: this.cookingSystem.hasVipCustomer(),
      },
      featureFlags: getFeatureFlags(),
      diagnostics: {
        fps: this.fps,
        timeScale: this.timeScale,
        paused: this.paused,
        autoPausedByTab: this.autoPausedByTab,
        godMode: this.godMode,
        oneHitKill: this.oneHitKill,
        timerFrozen: this.timerFrozen,
        damageMult: this.damageDebugMult,
        dropRateMult: this.dropRateDebugMult,
        entityCount:
          1 +
          this.combatSystem.enemies.length +
          this.combatSystem.lootDrops.length +
          this.combatSystem.chests.length +
          this.combatSystem.scrolls.length +
          this.combatSystem.traps.length +
          this.combatSystem.enemyProjectiles.length +
          (this.sceneMachine.state === 'kitchen'
            ? this.cookingSystem.getCustomers().length
            : 0),
        enemyCount: this.combatSystem.enemies.length,
        lootDropCount: this.combatSystem.lootDrops.length,
        chestCount: this.combatSystem.chests.filter((c) => !c.opened).length,
        scrollCount: this.combatSystem.scrolls.length,
        trapCount: this.combatSystem.traps.length,
        projectileCount: this.combatSystem.enemyProjectiles.length,
        particleCount: this.renderer.effects.activeParticleCount,
        runListenerCount: this.eventBus.listenerCount(undefined, 'run'),
        runResetCount: this.runResetCount,
        dataValidation: this.dataValidation,
      },
    };
  }

  // --- Fixed-Timestep Simulation Loop ---

  private readonly loop = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    const rawDeltaMs = Math.max(0, timestampMs - this.lastTimestampMs);
    this.lastTimestampMs = timestampMs;
    if (rawDeltaMs > 0) {
      this.renderer.recordFrameTimeMs(rawDeltaMs);
    }

    this.fpsFrameCount += 1;
    this.fpsWindowMs += rawDeltaMs;
    if (this.fpsWindowMs >= 500) {
      this.fps = Math.round((this.fpsFrameCount * 1000) / this.fpsWindowMs);
      this.fpsFrameCount = 0;
      this.fpsWindowMs = 0;
      this.markSnapshotDirty();
    }

    const clampedDeltaSec = Math.min(rawDeltaMs / 1000, MAX_FRAME_DELTA_SEC);
    if (!this.paused) {
      let slowMult = 1;
      if (this.slowMoTimerSec > 0) {
        this.slowMoTimerSec = Math.max(0, this.slowMoTimerSec - clampedDeltaSec);
        slowMult = 0.38;
      }
      this.accumulatorSec += clampedDeltaSec * this.timeScale * slowMult;
      while (this.accumulatorSec >= FIXED_TIMESTEP_SEC) {
        this.fixedUpdate(FIXED_TIMESTEP_SEC);
        this.accumulatorSec -= FIXED_TIMESTEP_SEC;
      }
    }

    this.renderFrame();

    this.snapshotNotifyTimerSec += clampedDeltaSec;
    if (this.snapshotDirty && this.snapshotNotifyTimerSec >= 0.05) {
      this.flushSnapshotNow();
      this.snapshotNotifyTimerSec = 0;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private fixedUpdate(dtSec: number): void {
    this.elapsedSec += dtSec;
    this.saveManager.tickThrottle(dtSec, this.saveData);
    this.input.pollGamepad();
    const gpNow = this.input.isGamepadConnected();
    if (gpNow !== this.lastGamepadConnected) {
      this.lastGamepadConnected = gpNow;
      this.markSnapshotDirty();
    }
    if (this.input.consumeCancelPressed() && this.activeModal !== 'none') {
      if (this.activeModal === 'intro') {
        this.dismissIntroComic();
      } else if (this.activeModal !== 'blessing') {
        this.openModal('none');
      }
    }

    this.renderer.updateTransition(dtSec);
    this.renderer.camera.updateShake(dtSec);
    this.renderer.effects.update(dtSec);

    if (this.uiNoticeTimerSec > 0) {
      this.uiNoticeTimerSec -= dtSec;
      if (this.uiNoticeTimerSec <= 0) {
        this.uiNotice = null;
        this.uiNoticeTimerSec = 0;
        this.markSnapshotDirty();
      }
    }

    if (this.achievementToastTimerSec > 0) {
      this.achievementToastTimerSec -= dtSec;
      if (this.achievementToastTimerSec <= 0) {
        this.achievementToast = null;
        this.achievementToastTimerSec = 0;
        this.markSnapshotDirty();
      }
    }

    if (this.trophyToastTimerSec > 0) {
      this.trophyToastTimerSec -= dtSec;
      if (this.trophyToastTimerSec <= 0) {
        this.trophyToast = null;
        this.trophyToastTimerSec = 0;
        this.markSnapshotDirty();
      }
    }

    if (this.trophyFlashTimerSec > 0) {
      this.trophyFlashTimerSec = Math.max(0, this.trophyFlashTimerSec - dtSec);
      this.markSnapshotDirty();
    }

    if (this.synergyToastTimerSec > 0) {
      this.synergyToastTimerSec -= dtSec;
      if (this.synergyToastTimerSec <= 0) {
        this.synergyToast = null;
        this.synergyToastTimerSec = 0;
        this.markSnapshotDirty();
      }
    }

    if (this.criticCelebrateTimerSec > 0) {
      this.criticCelebrateTimerSec = Math.max(
        0,
        this.criticCelebrateTimerSec - dtSec,
      );
      if (this.criticCelebrateTimerSec === 0) {
        this.markSnapshotDirty();
      }
    }

    if (this.layerBannerTimerSec > 0) {
      this.layerBannerTimerSec -= dtSec;
      if (this.layerBannerTimerSec <= 0) {
        this.layerBanner = null;
        this.layerBannerTimerSec = 0;
        this.markSnapshotDirty();
      }
    }

    // Subtle hit-stop freeze frame (30–45ms) on kills/heavy hammer impacts
    if (this.hitStopTimerSec > 0) {
      this.hitStopTimerSec = Math.max(0, this.hitStopTimerSec - dtSec);
      return;
    }

    this.sceneMachine.update(this, dtSec);

    const scene = this.sceneMachine.state;
    if ((scene === 'kitchen' || scene === 'dungeon') && this.activeModal === 'none') {
      const prevPlayer = this.movementSystem.getPlayerState();
      const prevX = prevPlayer.x;
      const prevY = prevPlayer.y;
      const prevAim = prevPlayer.aimAngleRad;
      const prevNearbyId = this.movementSystem.getNearbyInteractable()?.id ?? null;
      const prevEnemyCount = this.combatSystem.enemies.length;
      const prevDropCount = this.combatSystem.lootDrops.length;
      const prevHp = this.combatSystem.playerHealth.current;

      // Kitchen Tap-to-Walk: cancel immediately if player provides manual movement input
      const manualAxis = this.input.getKeyboardMoveAxis();
      if (Math.hypot(manualAxis.x, manualAxis.y) > 0.08) {
        this.kitchenWalkTarget = null;
      }

      let kitchenOverrideAxis: { readonly x: number; readonly y: number } | null = null;
      if (scene === 'kitchen' && this.kitchenWalkTarget) {
        const target = this.kitchenWalkTarget;
        if (
          target.zone &&
          distancePointToRect(prevX, prevY, target.zone) <= target.zone.interactRadius
        ) {
          this.kitchenWalkTarget = null;
          this.triggerInteractable(target.zone);
        } else {
          const dx = target.x - prevX;
          const dy = target.y - prevY;
          const dist = Math.hypot(dx, dy);
          if (dist <= 12) {
            this.kitchenWalkTarget = null;
            if (target.zone) {
              this.triggerInteractable(target.zone);
            }
          } else {
            kitchenOverrideAxis = { x: dx / dist, y: dy / dist };
          }
        }
      }

      const adrenalineSpeedMult =
        scene === 'dungeon' && this.combatSystem.getAdrenalineRemainingSec() > 0
          ? 1.25
          : 1;
      const feverSpeedMult =
        scene === 'dungeon' && this.combatSystem.getFeverRemainingSec() > 0
          ? 1 + WOK_FEVER_MOVE_SPEED_BONUS
          : 1;
      const blessingSpeedMult =
        scene === 'dungeon' ? this.cachedBlessingMods.moveSpeedMult : 1;
      const trapSlowMult =
        scene === 'dungeon' ? this.combatSystem.getPlayerTrapSpeedMult() : 1;
      this.movementSystem.stepMovement({
        dtSec,
        layout: this.activeLayout,
        input: this.input,
        camera: this.renderer.camera,
        controlMode: this.saveData.settings.controlMode,
        moveSpeedMult:
          this.moveSpeedMult *
          this.effectiveStats.moveSpeedMult *
          adrenalineSpeedMult *
          feverSpeedMult *
          blessingSpeedMult *
          trapSlowMult,
        overrideMoveAxis: kitchenOverrideAxis,
      });

      const currPlayer = this.movementSystem.getPlayerState();
      if (scene === 'kitchen' && this.kitchenWalkTarget?.zone) {
        const targetZone = this.kitchenWalkTarget.zone;
        if (
          distancePointToRect(currPlayer.x, currPlayer.y, targetZone) <=
          targetZone.interactRadius
        ) {
          this.kitchenWalkTarget = null;
          this.triggerInteractable(targetZone);
        }
      }

      if (scene === 'dungeon') {
        const moveMag = Math.hypot(currPlayer.vx, currPlayer.vy);
        const dirX =
          moveMag > 15
            ? currPlayer.vx / moveMag
            : Math.cos(currPlayer.aimAngleRad);
        const dirY =
          moveMag > 15
            ? currPlayer.vy / moveMag
            : Math.sin(currPlayer.aimAngleRad);
        this.renderer.camera.setLookAhead(dirX * 30, dirY * 22);
      } else {
        this.renderer.camera.setLookAhead(0, 0);
      }

      this.renderer.camera.follow(
        currPlayer.x,
        currPlayer.y,
        this.activeLayout.width,
        this.activeLayout.height,
        dtSec,
      );

      const nextNearby = this.movementSystem.getNearbyInteractable();

      let clickedHotspot = false;
      if (this.input.consumeInteractPressed() && nextNearby) {
        this.kitchenWalkTarget = null;
        this.triggerInteractable(nextNearby);
        clickedHotspot = true;
      }

      const click = this.input.consumeCanvasClick();
      if (!clickedHotspot && click) {
        const clickWorld = this.renderer.camera.screenToWorld(click.x, click.y);
        const clickedZone = this.movementSystem.findClickedInteractable(
          clickWorld.x,
          clickWorld.y,
          this.activeLayout,
        );
        if (clickedZone) {
          const distToZone = distancePointToRect(
            currPlayer.x,
            currPlayer.y,
            clickedZone,
          );
          if (
            scene === 'kitchen' &&
            clickedZone.kind !== 'weapon_rack' &&
            this.input.getLastInputKind() === 'touch' &&
            distToZone > clickedZone.interactRadius
          ) {
            const minY =
              this.activeLayout.walkableMinY ?? this.activeLayout.wallThickness + 24;
            const maxY =
              this.activeLayout.walkableMaxY ??
              this.activeLayout.height - this.activeLayout.wallThickness - 24;
            this.kitchenWalkTarget = {
              x: clickedZone.x + clickedZone.width / 2,
              y: Math.max(
                minY,
                Math.min(maxY, clickedZone.y + clickedZone.height + 16),
              ),
              zone: clickedZone,
            };
          } else {
            this.kitchenWalkTarget = null;
            this.triggerInteractable(clickedZone);
          }
          clickedHotspot = true;
        } else if (scene === 'kitchen') {
          const r = currPlayer.radius;
          const minX = this.activeLayout.wallThickness + r;
          const maxX = this.activeLayout.width - this.activeLayout.wallThickness - r;
          const minY = Math.max(
            this.activeLayout.wallThickness + r,
            this.activeLayout.walkableMinY ?? this.activeLayout.wallThickness + r,
          );
          const maxY = Math.min(
            this.activeLayout.height - this.activeLayout.wallThickness - r,
            this.activeLayout.walkableMaxY ??
              this.activeLayout.height - this.activeLayout.wallThickness - r,
          );
          this.kitchenWalkTarget = {
            x: Math.max(minX, Math.min(maxX, clickWorld.x)),
            y: Math.max(minY, Math.min(maxY, clickWorld.y)),
            zone: null,
          };
          clickedHotspot = true;
        }
      }

      const primaryAttackInput = this.input.consumePrimaryAttackActive();
      if (
        !clickedHotspot &&
        this.sceneMachine.state === 'dungeon' &&
        !this.runState.settled
      ) {
        // Touch right-side drag-to-aim takes priority while active; otherwise Smart Auto-Aim
        const touchAimAngle = this.input.getTouchAimAngle();
        const gpAim = this.input.getGamepadAimAxis();
        const hasRightStick = Math.hypot(gpAim.x, gpAim.y) > 0.25;
        if (touchAimAngle !== null) {
          this.movementSystem.setAimAngleRad(touchAimAngle);
        } else if (
          this.saveData.settings.autoAim &&
          !hasRightStick &&
          (this.saveData.settings.autoAttack ||
            this.saveData.settings.controlMode === 'keyboard_only')
        ) {
          const nearestAngle = this.combatSystem.findNearestTargetAngle(
            currPlayer.x,
            currPlayer.y,
            this.combatSystem.playerCombat.attackRange * 2.4,
          );
          if (nearestAngle !== null) {
            this.movementSystem.setAimAngleRad(nearestAngle);
          }
        }

        if (this.roomTransitionCooldownSec > 0) {
          this.roomTransitionCooldownSec = Math.max(
            0,
            this.roomTransitionCooldownSec - dtSec,
          );
        }
        const roomTransitionPaused = this.roomTransitionFreezeSec > 0;
        if (roomTransitionPaused) {
          this.roomTransitionFreezeSec = Math.max(
            0,
            this.roomTransitionFreezeSec - dtSec,
          );
        }

        let timedOut = false;
        if (!this.timerFrozen && !roomTransitionPaused) {
          this.runState.timeRemainingSec = Math.max(
            0,
            this.runState.timeRemainingSec - dtSec,
          );
          const rem = this.runState.timeRemainingSec;
          this.sound.setUrgency(
            rem > 0 && rem <= 10 && !this.runState.bigChestOpened
              ? (10 - rem) / 10
              : 0,
          );
          const ceilSec = Math.ceil(rem);
          if (ceilSec > 0 && ceilSec <= 5 && ceilSec !== this.lastLowTimeTickInt) {
            this.lastLowTimeTickInt = ceilSec;
            this.sound.play('timer_tick', {
              pitchScale: 1 + (5 - ceilSec) * 0.08,
            });
          }
          this.markSnapshotDirty();
          if (this.runState.timeRemainingSec <= 0) {
            timedOut = true;
          }
        } else {
          this.sound.setUrgency(0);
        }

        // Low-HP rhythmic heartbeat warning (1 Chef Hat or less remaining)
        const hpRatio =
          this.combatSystem.playerHealth.max > 0
            ? this.combatSystem.playerHealth.current /
              this.combatSystem.playerHealth.max
            : 1;
        if (hpRatio > 0 && hpRatio <= 0.28) {
          this.heartbeatTimerSec -= dtSec;
          if (this.heartbeatTimerSec <= 0) {
            this.sound.play('heartbeat');
            this.heartbeatTimerSec = 0.88;
          }
        } else {
          this.heartbeatTimerSec = 0;
        }

        if (
          this.currentRoomId === 'hub' &&
          !this.runState.bigChestOpened &&
          !this.runState.bossSpawned
        ) {
          this.spawnSystem.stepSpawning({
            dtSec,
            biomeId: this.runState.biomeId,
            layerIndex: this.runState.layerIndex,
            layout: this.activeLayout,
            playerX: currPlayer.x,
            playerY: currPlayer.y,
            spawnDensityMult: this.effectiveStats.spawnDensityMult,
            extraElitesPerLayer: this.cachedBlessingMods.extraElitesPerLayer,
            enemies: this.combatSystem.enemies,
            onEliteSpawned: (elite) => {
              this.handleEliteSpawnedEffect(elite);
            },
          });
        }

        const attackRequested =
          primaryAttackInput || this.saveData.settings.autoAttack;

        const stepResult = this.combatSystem.stepCombat({
          dtSec,
          layout: this.activeLayout,
          player: currPlayer,
          stats: this.effectiveStats,
          blessings: this.cachedBlessingMods,
          attackRequested,
          biomeId: this.runState.biomeId,
          godMode: this.godMode,
          oneHitKill: this.oneHitKill,
          dropRateMult: this.dropRateDebugMult,
          callbacks: {
            onEnemyDefeated: (enemyDefId, meta) => {
              this.handleEnemyDefeatedMeta(enemyDefId, meta);
              this.checkLayerObjectiveProgress();
            },
            onTryConsumeShield: () => {
              if (this.runState.shieldCharges > 0) {
                this.runState.shieldCharges -= 1;
                this.markSnapshotDirty();
                return true;
              }
              return false;
            },
            onLootPicked: (ingredientId, quantity) => {
              this.creditIngredient(ingredientId, quantity);
            },
            onChestOpened: (chest) => {
              this.creditGreenGems(chest.greenGems);
              if (this.cachedBlessingMods.treasureVaultChestTimeSec > 0) {
                const addSec = this.cachedBlessingMods.treasureVaultChestTimeSec;
                this.runState.timeRemainingSec += addSec;
                if (this.runState.timeRemainingSec > this.runState.durationSec) {
                  this.runState.durationSec = this.runState.timeRemainingSec;
                }
                this.renderer.effects.spawnFloatingText({
                  x: chest.x,
                  y: chest.y - chest.radius - 28,
                  text: `🧰 满载宝库 +${addSec}s`,
                  color: '#34d399',
                  isCrit: true,
                });
              }
              if (
                this.cachedBlessingMods.treasureVaultFirstChestSpice > 0 &&
                !this.runState.layerTreasureVaultSpiceClaimed
              ) {
                this.runState.layerTreasureVaultSpiceClaimed = true;
                this.creditSpiceBags(
                  this.cachedBlessingMods.treasureVaultFirstChestSpice,
                );
                this.renderer.effects.spawnFloatingText({
                  x: chest.x,
                  y: chest.y - chest.radius - 48,
                  text: `🧰 首箱赠 +${this.cachedBlessingMods.treasureVaultFirstChestSpice} 🌶️ 香料`,
                  color: '#d8b4fe',
                  isCrit: true,
                });
              }
              triggerHaptic(
                chest.isBigChest ? [25, 25, 45] : 26,
                this.saveData.settings.hapticsEnabled,
              );
            },
            onCurioOpened: (curio) => {
              if (curio.kind === 'time_hourglass') {
                this.runState.timeRemainingSec += 5;
                if (this.runState.timeRemainingSec > this.runState.durationSec) {
                  this.runState.durationSec = this.runState.timeRemainingSec;
                }
              }
              triggerHaptic(22, this.saveData.settings.hapticsEnabled);
              this.markSnapshotDirty();
            },
            onSpiceBagCollected: (qty) => {
              this.creditSpiceBags(qty);
            },
            onScrollCollected: (recipeId) => {
              if (this.unlockRecipe(recipeId)) {
                this.runState.unlockedRecipeIds.push(recipeId);
              }
            },
            onSpawnerEmitChild: (parent) => {
              if (this.runState.bigChestOpened || this.runState.bossSpawned) {
                return;
              }
              const layer = BIOMES_BY_ID.get(this.runState.biomeId)?.layers[
                this.runState.layerIndex - 1
              ];
              const parentDef = ENEMIES_BY_ID.get(parent.defId);
              const childEnemyId =
                parentDef?.spawnChildEnemyId ?? layer?.spawnPool[0]?.enemyId;
              if (
                layer &&
                childEnemyId &&
                this.combatSystem.enemies.length <
                  Math.round(
                    layer.maxConcurrentEnemies *
                      this.effectiveStats.spawnDensityMult,
                  )
              ) {
                this.spawnSystem.spawnSpecificEnemy({
                  enemyId: childEnemyId,
                  layout: this.activeLayout,
                  playerX: currPlayer.x,
                  playerY: currPlayer.y,
                  enemies: this.combatSystem.enemies,
                  overridePos: {
                    x: parent.x + 28,
                    y: parent.y + 18,
                  },
                });
              }
            },
            onSignatureTriggered: (skillId) => {
              this.handleSignatureTriggered(skillId);
            },
            onWokFeverTriggered: (durationSec) => {
              this.showNotice(
                `🔥 猛火狂热激活（${Math.round(durationSec)}秒）：攻速 +10%，移速 +6%！`,
              );
              this.markSnapshotDirty();
            },
            onPlaySfx: (kind, worldX) => {
              const pan = this.computeStereoPan(worldX);
              this.sound.play(kind, { pan });
              if (kind === 'hurt') {
                triggerHaptic(
                  [32, 24, 48],
                  this.saveData.settings.hapticsEnabled,
                );
              } else if (kind === 'hammer') {
                triggerHaptic(22, this.saveData.settings.hapticsEnabled);
              }
            },
            onHitStop: (sec) => {
              if (this.saveData.settings.hitFlashEnabled) {
                this.hitStopTimerSec = Math.max(this.hitStopTimerSec, sec);
              }
            },
            onCameraShake: (intensity, sec) => {
              this.renderer.camera.triggerShake(intensity, sec);
            },
            onDirectionalKick: (dx, dy, mag) => {
              this.renderer.camera.triggerDirectionalKick(dx, dy, mag);
            },
            onSlashTrail: (opts) => {
              this.renderer.effects.spawnSlashTrail(opts);
            },
            onDecal: (opts) => {
              this.renderer.effects.spawnDecal(opts);
            },
            onShockwave: (opts) => {
              this.renderer.effects.spawnShockwave(opts);
            },
            onTrapPushPlayer: (dx, dy) => {
              this.movementSystem.applyExternalPush(dx, dy, this.activeLayout);
            },
            onParticles: (opts) => {
              this.renderer.effects.spawnBurst(opts);
            },
            onFloatingText: (x, y, text, color, meta) => {
              this.renderer.effects.spawnFloatingText({
                x,
                y,
                text,
                color,
                ...meta,
              });
            },
          },
        });

        if (stepResult.changed) {
          this.markSnapshotDirty();
        }

        if (stepResult.openedBigChest && !this.runState.bigChestOpened) {
          this.runState.bigChestOpened = true;
          this.slowMoTimerSec = 0.35;
          this.renderer.camera.triggerZoomPulse(1.075, 0.48);
          this.renderer.camera.triggerShake(8.5, 0.28);
          this.sound.play('portal');
          this.renderer.effects.spawnBurst({
            x: currPlayer.x,
            y: currPlayer.y,
            color: '#facc15',
            count: 28,
            speed: 230,
            size: 6,
            lifeSec: 0.78,
            shape: 'confetti',
          });
          const left = this.combatSystem.enemies.length;
          if (left > 0) {
            this.showLayerBanner(`👑 黄金大宝箱已击破 · 清扫剩余 ${left} 只怪物凯旋！`);
            this.showNotice(
              `👑 大宝箱已击破！已锁定本区通关资格，消灭全场剩余 ${left} 只怪物（或随时撤离）即可凯旋！`,
            );
          } else {
            this.runState.victorySettleTimerSec = 0.85;
            this.combatSystem.grantTransitionInvulnerability(1.2);
            this.showLayerBanner('👑 黄金大宝箱已击破 · 全场清空！');
            this.showNotice('🏆 全场清空！凯旋结算中…');
          }
          this.markSnapshotDirty();
        }

        if (this.runState.bigChestOpened) {
          if (this.combatSystem.enemies.length === 0) {
            if (this.runState.victorySettleTimerSec <= 0) {
              this.runState.victorySettleTimerSec = 0.85;
              this.combatSystem.grantTransitionInvulnerability(1.2);
              this.showNotice('🏆 全场清空！凯旋结算中…');
              this.markSnapshotDirty();
            } else {
              this.runState.victorySettleTimerSec -= dtSec;
              if (this.runState.victorySettleTimerSec <= 0) {
                this.settleRun('biome_cleared');
              }
            }
          } else if (timedOut || stepResult.playerDefeated) {
            // Breaking the Layer 4 Big Chest permanently secures biome_cleared for this run
            this.settleRun('biome_cleared');
          }
        } else if (timedOut) {
          this.handleRunTimeout();
        } else if (stepResult.playerDefeated) {
          this.settleRun('player_ko');
        } else if (stepResult.enteredDescentPortal) {
          this.advanceToNextLayer(true);
        } else if (
          this.roomTransitionCooldownSec <= 0 &&
          !this.areRoomDoorsLocked() &&
          this.activeLayout.roomExits &&
          this.activeLayout.roomExits.length > 0
        ) {
          for (const door of this.activeLayout.roomExits) {
            if (this.layerRooms.get(door.targetRoomId)?.sealed) {
              continue;
            }
            if (
              distancePointToRect(currPlayer.x, currPlayer.y, door) <=
              currPlayer.radius * 0.72
            ) {
              this.transitionToRoom(door);
              break;
            }
          }
        }
      }

      // Synced footstep foley & ground dust puffs while Chef Knight walks
      if (currPlayer.isMoving && this.activeModal === 'none') {
        this.footstepTimerSec -= dtSec;
        if (this.footstepTimerSec <= 0) {
          this.footstepTimerSec = 0.27;
          this.sound.play('footstep', {
            pan: this.computeStereoPan(currPlayer.x),
          });
          this.renderer.effects.spawnFootstepDust(
            currPlayer.x,
            currPlayer.y + currPlayer.radius * 0.9,
          );
        }
      } else {
        this.footstepTimerSec = Math.min(this.footstepTimerSec, 0.08);
      }

      if (
        Math.abs(currPlayer.x - prevX) > 0.05 ||
        Math.abs(currPlayer.y - prevY) > 0.05 ||
        Math.abs(currPlayer.aimAngleRad - prevAim) > 0.005 ||
        (nextNearby?.id ?? null) !== prevNearbyId ||
        this.combatSystem.enemies.length !== prevEnemyCount ||
        this.combatSystem.lootDrops.length !== prevDropCount ||
        this.combatSystem.playerHealth.current !== prevHp
      ) {
        this.markSnapshotDirty();
      }
    } else {
      this.input.consumeInteractPressed();
      this.input.consumeCanvasClick();
      this.input.consumePrimaryAttackActive();
    }

    if (this.sceneMachine.state === 'kitchen') {
      const player = this.movementSystem.getPlayerState();
      const cauldronZone = this.activeLayout.interactables.find(
        (z) => z.kind === 'cauldron',
      );
      const counterZone = this.activeLayout.interactables.find(
        (z) => z.kind === 'serving_counter',
      );
      const seasoningZone = this.activeLayout.interactables.find(
        (z) => z.kind === 'seasoning_station',
      );
      const nearCauldron = cauldronZone
        ? distancePointToRect(player.x, player.y, cauldronZone) <=
          cauldronZone.interactRadius
        : false;
      const nearCounter = counterZone
        ? distancePointToRect(player.x, player.y, counterZone) <=
          counterZone.interactRadius
        : false;
      const nearSeasoning = seasoningZone
        ? distancePointToRect(player.x, player.y, seasoningZone) <=
          seasoningZone.interactRadius
        : false;

      const visibleStack = Math.min(13, Math.max(1, this.cachedTotalCookedDishes));
      const serveSourceX = nearCounter
        ? player.x
        : counterZone
          ? counterZone.x + counterZone.width * 0.54
          : 216;
      const serveSourceY = nearCounter
        ? player.y - player.radius - 76 - (visibleStack - 1) * 14
        : counterZone
          ? counterZone.y + counterZone.height * 0.68
          : 488;
      const kitchenChanged = this.cookingSystem.stepKitchen({
        dtSec,
        nearCauldron,
        nearCounter,
        nearSeasoning,
        allowAutoInteract: this.activeModal === 'none',
        cookSourceX: player.x,
        cookSourceY: player.y,
        serveSourceX,
        serveSourceY,
        goblinCookCount: this.effectiveStats.goblinCookCount,
        goblinServerCount: this.effectiveStats.goblinServerCount,
        unlockedBiomeCount: this.saveData.unlockedBiomes.length,
        maxCustomerQueue: this.effectiveStats.maxCustomerQueue,
        serveSpeedMult: this.effectiveStats.serveSpeedMult,
        masterSpiceLevel: this.effectiveStats.masterSpiceLevel,
        selectedRecipeId: this.saveData.selectedRecipeId,
        featuredRecipeId: this.featuredRecipeId,
        preferredBiomeId:
          this.lastRunSummary?.biomeId ?? this.saveData.selectedBiomeId,
        unlockedRecipes: this.saveData.unlockedRecipes,
        inventory: this.saveData.inventory,
        cookedDishes: this.saveData.cookedDishes,
        recipeCookCounts: this.saveData.recipeCookCounts,
        cookSpeedMult: this.effectiveStats.cookSpeedMult,
        cauldronBatchSize: this.effectiveStats.cauldronBatchSize,
        cauldronBonusDishChance: this.effectiveStats.cauldronBonusDishChance,
        dishPriceMult: this.effectiveStats.dishPriceMult,
        seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
        seasoningState: this.saveData,
        onAutoFallbackRecipe: (fallbackId) => {
          if (
            fallbackId &&
            this.saveData.selectedRecipeId !== fallbackId &&
            this.saveData.unlockedRecipes.includes(fallbackId)
          ) {
            this.saveData.selectedRecipeId = fallbackId;
            this.saveManager.markDirty();
            const fallbackDef = RECIPES_BY_ID.get(fallbackId);
            if (fallbackDef) {
              this.showNotice(
                `🍲 原菜食材已用尽，大锅已自动切至「${fallbackDef.nameZh}」`,
              );
            }
          }
          this.kitchenCacheDirty = true;
          this.markSnapshotDirty();
        },
        callbacks: {
          onCookStarted: (recipe) => this.handleCookStarted(recipe),
          onIngredientPlop: (x, y) => {
            this.sound.play('ingredient_plop');
            this.renderer.effects.spawnBurst({
              x,
              y,
              color: '#fef08a',
              count: 6,
              speed: 72,
              size: 3.6,
              lifeSec: 0.28,
              shape: 'circle',
            });
          },
          onDishCooked: (recipe, batchQty, bonusProc) =>
            this.handleDishCooked(recipe, batchQty, bonusProc),
          onDishSeasoned: (seasonedCount, remainingBags) =>
            this.handleDishSeasoned(seasonedCount, remainingBags),
          onDishServed: (recipe, gold, seasoned, featured, isVip, vipSpiceGift) =>
            this.handleDishServed(
              recipe,
              gold,
              seasoned,
              featured,
              isVip,
              vipSpiceGift,
            ),
        },
      });
      if (kitchenChanged) {
        this.markSnapshotDirty();
      }

      // Rising warm steam bubbles while cauldron is actively boiling
      if (this.cookingSystem.getActiveCook() !== null) {
        this.cauldronSteamTimerSec -= dtSec;
        if (this.cauldronSteamTimerSec <= 0) {
          this.cauldronSteamTimerSec = 0.22;
          const cauldron = this.activeLayout.obstacles.find(
            (o) => o.id === 'station_cauldron',
          );
          if (cauldron) {
            this.renderer.effects.spawnSteamPuff(
              cauldron.x + cauldron.width / 2,
              cauldron.y + 18,
            );
          }
        }
      }
    }

    for (const system of this.systems) {
      system.update(dtSec);
    }
  }

  private recomputeStats(): void {
    this.effectiveStats = computeEffectiveStats(
      this.saveData.skillLevels,
      Object.keys(this.saveData.collectedTrophies),
    );
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
      this.cachedBlessingMods,
    );
  }

  private computeStereoPan(worldX?: number): number {
    if (typeof worldX !== 'number' || !Number.isFinite(worldX)) {
      return 0;
    }
    const camCenterX =
      this.renderer.camera.x + this.renderer.camera.getViewportWidth() * 0.5;
    const halfView = Math.max(1, this.renderer.camera.getViewportWidth() * 0.5);
    return Math.max(-0.82, Math.min(0.82, (worldX - camCenterX) / halfView));
  }

  private applySettingsToSubsystems(): void {
    const s = this.saveData.settings;
    this.sound.setMuted(s.muted);
    this.sound.setBgmEnabled(s.bgmEnabled);
    this.sound.setVolumes({
      master: s.masterVolume,
      sfx: s.sfxVolume,
      bgm: s.bgmVolume,
    });
    this.renderer.camera.setShakeEnabled(s.screenShakeEnabled);
    this.renderer.setGraphicsQuality(s.graphicsQuality);
    this.combatSystem.setHitFlashEnabled(s.hitFlashEnabled);
    this.input.setKeyBindings(s.keyBindings);
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.saveManager.flushNow(this.saveData);
      this.sound.suspend();
      if (this.sceneMachine.state === 'dungeon' && !this.paused && !this.runState.settled) {
        this.paused = true;
        this.autoPausedByTab = true;
        this.markSnapshotDirty();
        this.flushSnapshotNow();
      }
    } else {
      this.sound.resume();
    }
  };

  private readonly handlePageHide = (): void => {
    this.saveManager.flushNow(this.saveData);
  };

  private handleSignatureTriggered(skillId: SignatureSkillId): void {
    this.eventBus.emit('signature:triggered', { skillId });
    const def = SIGNATURE_SKILLS_BY_ID.get(skillId);
    if (def) {
      this.unlockAchievement(def.achievementId);
    }
  }

  private unlockAchievement(achievementId: AchievementId): boolean {
    if (this.saveData.unlockedAchievements.includes(achievementId)) {
      return false;
    }
    this.saveData.unlockedAchievements.push(achievementId);
    this.saveManager.save(this.saveData);
    this.sound.play('achievement');
    triggerHaptic([18, 24, 28], this.saveData.settings.hapticsEnabled);
    this.eventBus.emit('achievement:unlocked', { achievementId });
    const def = ACHIEVEMENTS_BY_ID.get(achievementId);
    if (def) {
      this.achievementToastSeq += 1;
      this.achievementToast = {
        id: this.achievementToastSeq,
        achievementId: def.id,
        name: def.name,
        nameZh: def.nameZh,
      };
      this.achievementToastTimerSec = 3.8;
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    }
    return true;
  }

  private bindGlobalProgressionEvents(): void {
    this.eventBus.on(
      'enemy:killed',
      (e) => {
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'kill_enemies',
            1,
            { biomeId: e.biomeId, enemyId: e.enemyId },
          )
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'loot:picked',
      (e) => {
        if (
          e.quantity > 0 &&
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'collect_ingredients',
            e.quantity,
          )
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'cooking:completed',
      (e) => {
        const qty = Math.max(1, e.quantity ?? 1);
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'cook_dishes',
            qty,
            { recipeId: e.recipeId },
          )
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'dish:served',
      (e) => {
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'sell_dishes',
            1,
            { recipeId: e.recipeId },
          )
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'chest:opened',
      (e) => {
        let changed = this.progressionSystem.recordMetric(
          this.saveData.activeQuests,
          'open_chests',
          1,
        );
        if (e.greenGems > 0) {
          changed =
            this.progressionSystem.recordMetric(
              this.saveData.activeQuests,
              'collect_gems',
              e.greenGems,
            ) || changed;
        }
        if (changed) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'layer:advanced',
      (e) => {
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'clear_layers',
            1,
            { biomeId: e.biomeId },
          )
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );
  }

  /** Returns current room's 4-directional exit doors (empty in kitchen). */
  getCurrentRoomExits(): readonly RoomExitDoor[] {
    return this.activeLayout.roomExits ?? [];
  }

  /** Public helper to enter an adjacent dungeon room in the given cardinal direction. */
  enterAdjacentRoom(direction: RoomExitDirection): boolean {
    if (
      this.sceneMachine.state !== 'dungeon' ||
      this.runState.settled ||
      this.areRoomDoorsLocked()
    ) {
      return false;
    }
    const door = this.activeLayout.roomExits?.find(
      (d) => d.direction === direction,
    );
    if (!door) return false;
    if (this.layerRooms.get(door.targetRoomId)?.sealed) {
      return false;
    }
    this.transitionToRoom(door);
    return true;
  }

  private areRoomDoorsLocked(): boolean {
    if (this.runState.bossSpawned) {
      return true;
    }
    if (this.currentRoomId !== 'hub' && this.combatSystem.enemies.length > 0) {
      return true;
    }
    return false;
  }

  private getSealedRoomIds(): readonly string[] {
    const sealed: string[] = [];
    for (const room of this.layerRooms.values()) {
      if (room.sealed) sealed.push(room.id);
    }
    return sealed;
  }

  private initializeCurrentLayerRooms(
    biomeId: BiomeId,
    layerIndex: 1 | 2 | 3 | 4,
  ): void {
    this.layerRooms.clear();
    this.currentRoomId = 'hub';
    this.roomTransitionCooldownSec = 0.45;
    this.roomTransitionFreezeSec = 0;

    // Randomly spawn 0, 1, or 2 side chambers per layer (0: 25%, 1: 45%, 2: 30%),
    // strictly on the West and/or East walls so the thin bottom wall never gets doors.
    const countRoll = Math.random();
    const sideCount = countRoll < 0.25 ? 0 : countRoll < 0.7 ? 1 : 2;
    const chosenDirs: RoomExitDirection[] =
      sideCount === 0
        ? []
        : sideCount === 1
          ? [Math.random() < 0.5 ? 'west' : 'east']
          : Math.random() < 0.5
            ? ['west', 'east']
            : ['east', 'west'];

    // Pick distinct side room themes (L1 favors Treasure/Curio; L2-L4 mix Treasure, Curio & Lair)
    const sidePool: ('treasure' | 'curio' | 'lair')[] = (() => {
      const all: ('treasure' | 'curio' | 'lair')[] =
        layerIndex === 1
          ? ['treasure', 'curio']
          : ['treasure', 'curio', 'lair'];
      for (let i = all.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = all[i]!;
        all[i] = all[j]!;
        all[j] = tmp;
      }
      return all.slice(0, sideCount);
    })();

    const dirToGrid: Record<RoomExitDirection, readonly [-1 | 0 | 1, -1 | 0 | 1]> = {
      north: [0, -1],
      south: [0, 1],
      west: [-1, 0],
      east: [1, 0],
    };

    const hubExitSpecs = chosenDirs.map((direction, idx) => ({
      direction,
      targetRoomId: direction,
      targetKind: sidePool[idx]!,
    }));
    const hubLayout = getDungeonRoomLayout({
      biomeId,
      layerIndex,
      roomKind: 'hub',
      exitSpecs: hubExitSpecs,
    });

    this.layerRooms.set('hub', {
      id: 'hub',
      gx: 0,
      gy: 0,
      kind: 'hub',
      layout: hubLayout,
      visited: true,
      bonusTimeClaimed: true,
      populated: true,
      sealed: false,
      enemies: [],
      chests: [],
      curios: [],
      scrolls: [],
      seasoningBags: [],
      lootDrops: [],
      traps: [],
      descentPortal: null,
    });

    for (let i = 0; i < chosenDirs.length; i += 1) {
      const dir = chosenDirs[i]!;
      const kind = sidePool[i]!;
      const [gx, gy] = dirToGrid[dir];
      const sideLayout = getDungeonRoomLayout({
        biomeId,
        layerIndex,
        roomKind: kind,
        exitSpecs: [
          {
            direction: OPPOSITE_EXIT_DIRECTION[dir],
            targetRoomId: 'hub',
            targetKind: 'hub',
          },
        ],
      });
      this.layerRooms.set(dir, {
        id: dir,
        gx,
        gy,
        kind,
        layout: sideLayout,
        visited: false,
        bonusTimeClaimed: false,
        populated: false,
        sealed: false,
        enemies: [],
        chests: [],
        curios: [],
        scrolls: [],
        seasoningBags: [],
        lootDrops: [],
        traps: [],
        descentPortal: null,
      });
    }

    this.loadSceneLayout(hubLayout);
    this.populateCurrentLayerObjects();
  }

  private saveCurrentRoomEntities(): void {
    const room = this.layerRooms.get(this.currentRoomId);
    if (!room) return;
    room.enemies = [...this.combatSystem.enemies];
    room.chests = [...this.combatSystem.chests];
    room.curios = [...this.combatSystem.curios];
    room.scrolls = [...this.combatSystem.scrolls];
    room.seasoningBags = [...this.combatSystem.seasoningBags];
    room.lootDrops = [...this.combatSystem.lootDrops];
    room.traps = [...this.combatSystem.traps];
    room.descentPortal = this.combatSystem.descentPortal;
  }

  private restoreRoomEntities(room: DungeonRoomRuntime): void {
    this.combatSystem.clearLayerEntities();
    this.combatSystem.enemies.push(...room.enemies);
    this.combatSystem.chests.push(...room.chests);
    this.combatSystem.curios.push(...room.curios);
    this.combatSystem.scrolls.push(...room.scrolls);
    this.combatSystem.seasoningBags.push(...room.seasoningBags);
    this.combatSystem.lootDrops.push(...room.lootDrops);
    this.combatSystem.traps.push(...room.traps);
    this.combatSystem.descentPortal = room.descentPortal;
  }

  private transitionToRoom(door: RoomExitDoor): void {
    const targetRoom = this.layerRooms.get(door.targetRoomId);
    if (!targetRoom || targetRoom.sealed) return;

    const prevRoom = this.layerRooms.get(this.currentRoomId);
    this.saveCurrentRoomEntities();

    // Returning from a cleared side room to the hub permanently seals that side room's door
    let sealedPrevNameZh: string | null = null;
    if (prevRoom && prevRoom.kind !== 'hub' && targetRoom.kind === 'hub') {
      prevRoom.sealed = true;
      sealedPrevNameZh = ROOM_KIND_META[prevRoom.kind].nameZh;
    }

    this.currentRoomId = targetRoom.id;
    targetRoom.visited = true;

    this.activeLayout = targetRoom.layout;
    this.kitchenWalkTarget = null;
    const arrival = getRoomArrivalPoint(targetRoom.layout, door.direction);
    this.movementSystem.placeAtPoint(arrival.x, arrival.y, targetRoom.layout);
    const player = this.movementSystem.getPlayerState();
    this.renderer.camera.snapTo(
      player.x,
      player.y,
      targetRoom.layout.width,
      targetRoom.layout.height,
    );

    if (!targetRoom.populated && targetRoom.kind !== 'hub') {
      targetRoom.populated = true;
      this.combatSystem.clearLayerEntities();
      this.spawnSystem.populateSideRoomObjects({
        roomKind: targetRoom.kind,
        biomeId: this.runState.biomeId,
        layerIndex: this.runState.layerIndex,
        layout: targetRoom.layout,
        playerX: player.x,
        playerY: player.y,
        greenGemMult:
          this.effectiveStats.greenGemMult +
          this.cachedBlessingMods.chestGemMultBonus,
        enemies: this.combatSystem.enemies,
        chests: this.combatSystem.chests,
        curios: this.combatSystem.curios,
        seasoningBags: this.combatSystem.seasoningBags,
        onEliteSpawned: (elite) => {
          this.handleEliteSpawnedEffect(elite);
        },
      });
      this.saveCurrentRoomEntities();
    } else {
      this.restoreRoomEntities(targetRoom);
    }

    this.roomTransitionCooldownSec = ROOM_TRANSITION_COOLDOWN_SEC;
    this.roomTransitionFreezeSec = ROOM_TRANSITION_FREEZE_SEC;
    this.combatSystem.grantTransitionInvulnerability(0.55);
    this.renderer.triggerIrisTransition(0.5, 0.5, 0.22);
    this.sound.play('portal', { pitchScale: 1.25, volumeScale: 0.65 });

    if (!targetRoom.bonusTimeClaimed && targetRoom.kind !== 'hub') {
      targetRoom.bonusTimeClaimed = true;
      this.runState.timeRemainingSec += ROOM_FIRST_VISIT_BONUS_SEC;
      this.runState.durationSec = Math.max(
        this.runState.durationSec,
        this.runState.timeRemainingSec,
      );
      this.runState.roomsExplored += 1;
      const meta = ROOM_KIND_META[targetRoom.kind];
      this.renderer.effects.spawnFloatingText({
        x: player.x,
        y: player.y - 36,
        text: `+${ROOM_FIRST_VISIT_BONUS_SEC}s 探索${meta.nameZh}！`,
        color: '#fde047',
        durationSec: 1.35,
      });
      this.showNotice(
        `${meta.icon} 发现${meta.nameZh}！探索续时 +${ROOM_FIRST_VISIT_BONUS_SEC}s · 击败室内怪物开启返回门`,
      );
    } else if (sealedPrevNameZh) {
      this.showNotice(`✓ 「${sealedPrevNameZh}」已探索封门，继续征战主厅！`);
    }

    // Returning to Hub on Layer 4 after completing kill quota spawns the Boss immediately
    if (
      targetRoom.kind === 'hub' &&
      this.runState.layerIndex === 4 &&
      this.runState.layerKills >= this.getLayerKillTarget() &&
      !this.runState.bossSpawned &&
      !this.runState.bigChestSpawned
    ) {
      this.spawnLayer4Boss();
    }

    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private collectAllRoomsRemainingLoot(): void {
    this.combatSystem.collectAllRemainingLoot((id, qty) =>
      this.creditIngredient(id, qty),
    );
    for (const [roomId, room] of this.layerRooms) {
      if (roomId === this.currentRoomId) continue;
      for (const drop of room.lootDrops) {
        if (drop.quantity > 0) {
          this.creditIngredient(drop.ingredientId, drop.quantity);
        }
      }
      room.lootDrops.length = 0;
    }
  }

  private getDungeonRoomMapSnapshot(): DungeonRoomMapSnapshot {
    const activeRoom = this.layerRooms.get(this.currentRoomId);
    const activeKind: DungeonRoomKind = activeRoom?.kind ?? 'hub';
    const rooms: MinimapRoomSnapshot[] = [];
    for (const room of this.layerRooms.values()) {
      const isCurrent = room.id === this.currentRoomId;
      const enemiesLeft = isCurrent
        ? this.combatSystem.enemies.length
        : room.enemies.length;
      const chestsLeft = isCurrent
        ? this.combatSystem.chests.filter((c) => !c.opened).length
        : room.chests.filter((c) => !c.opened).length;
      const curiosLeft = isCurrent
        ? this.combatSystem.curios.filter((c) => !c.opened).length
        : room.curios.filter((c) => !c.opened).length;
      const hasPortalOrBoss =
        room.kind === 'hub' &&
        (isCurrent
          ? this.combatSystem.descentPortal !== null ||
            this.runState.bossSpawned ||
            this.runState.bigChestSpawned
          : room.descentPortal !== null ||
            (this.runState.layerIndex === 4 &&
              this.runState.layerKills >= this.getLayerKillTarget()));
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
      currentRoomId: this.currentRoomId,
      currentRoomKind: activeKind,
      currentRoomNameZh: ROOM_KIND_META[activeKind].nameZh,
      roomsExplored: this.runState.roomsExplored,
      doorsLocked: this.areRoomDoorsLocked(),
      rooms,
    };
  }

  private populateCurrentLayerObjects(): void {
    const player = this.movementSystem.getPlayerState();
    this.spawnSystem.populateLayerObjects({
      biomeId: this.runState.biomeId,
      layerIndex: this.runState.layerIndex,
      layout: this.activeLayout,
      playerX: player.x,
      playerY: player.y,
      unlockedRecipes: this.saveData.unlockedRecipes,
      excludedScrollRecipeIds: this.runState.seenScrollRecipeIds,
      scrollPityBonus: this.scrollMissStreak * 0.2,
      onScrollSpawned: (recipeId) => {
        this.runState.seenScrollRecipeIds.add(recipeId);
      },
      onScrollOutcome: (spawned) => {
        this.scrollMissStreak = spawned ? 0 : this.scrollMissStreak + 1;
      },
      chestSpawnBonus:
        this.effectiveStats.chestSpawnBonus +
        this.cachedBlessingMods.extraChestsPerLayer,
      greenGemMult:
        this.effectiveStats.greenGemMult +
        this.cachedBlessingMods.chestGemMultBonus,
      chests: this.combatSystem.chests,
      scrolls: this.combatSystem.scrolls,
      traps: this.combatSystem.traps,
      seasoningBags: this.combatSystem.seasoningBags,
      curios: this.combatSystem.curios,
    });

    // Biome 3 (Juicy Jungle): Carnivorous Plants ARE the environmental hazard — seed 2–3 rooted plants immediately
    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    if (biome?.trap.mechanic === 'carnivorous_ambush') {
      const ambushCount = this.runState.layerIndex >= 3 ? 3 : 2;
      for (let i = 0; i < ambushCount; i += 1) {
        this.spawnSystem.spawnSpecificEnemy({
          enemyId: 'carnivorous_plant',
          layout: this.activeLayout,
          playerX: player.x,
          playerY: player.y,
          enemies: this.combatSystem.enemies,
        });
      }
    }
  }

  private getLayerKillTarget(): number {
    const layer = BIOMES_BY_ID.get(this.runState.biomeId)?.layers[
      this.runState.layerIndex - 1
    ];
    const base = layer?.clearKillTarget ?? 10;
    return Math.max(
      4,
      Math.round(
        base *
          this.effectiveStats.portalQuotaMult *
          this.cachedBlessingMods.quotaMult,
      ),
    );
  }

  private checkLayerObjectiveProgress(): void {
    const target = this.getLayerKillTarget();
    if (this.runState.layerKills < target) {
      return;
    }

    if (this.runState.layerIndex < 4) {
      const nextLayer = (this.runState.layerIndex + 1) as 2 | 3 | 4;
      if (this.currentRoomId === 'hub') {
        if (!this.combatSystem.descentPortal) {
          this.combatSystem.descentPortal = this.spawnSystem.createDescentPortal({
            layout: this.activeLayout,
            targetLayer: nextLayer,
          });
          this.sound.play('portal');
          this.showNotice(
            `🌀 击杀达标！中央传送门已开启，站定 0.45s 进入第 ${nextLayer} 层`,
          );
        }
      } else {
        const hubRoom = this.layerRooms.get('hub');
        if (hubRoom && !hubRoom.descentPortal) {
          hubRoom.descentPortal = this.spawnSystem.createDescentPortal({
            layout: hubRoom.layout,
            targetLayer: nextLayer,
          });
          this.sound.play('portal');
          this.showNotice(
            `🌀 击杀达标！主厅中央传送门已开启，返回主厅进入第 ${nextLayer} 层`,
          );
        }
      }
    } else if (!this.runState.bossSpawned && !this.runState.bigChestSpawned) {
      if (this.currentRoomId === 'hub') {
        this.spawnLayer4Boss();
      } else {
        this.showNotice('👑 击杀达标！生态头领已在主战厅现身，返回主厅迎战！');
      }
    }
  }

  private spawnLayer4Boss(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (this.combatSystem.enemies.some((e) => e.isBoss)) {
      return false;
    }
    const boss = this.spawnSystem.spawnBiomeBoss({
      biomeId: this.runState.biomeId,
      layout: this.activeLayout,
      enemies: this.combatSystem.enemies,
      overridePos,
    });
    if (!boss) {
      this.spawnLayer4BigChest();
      return false;
    }
    this.runState.bossSpawned = true;
    this.sound.play('hammer');
    this.sound.play('portal');
    this.renderer.camera.triggerShake(6.5, 0.28);
    this.renderer.effects.spawnShockwave({
      x: boss.x,
      y: boss.y,
      radius: Math.max(82, boss.radius * 2.3),
      color: '#ef4444',
      durationSec: 0.55,
    });
    this.renderer.effects.spawnBurst({
      x: boss.x,
      y: boss.y,
      color: '#facc15',
      count: 22,
      speed: 185,
      size: 5.5,
      lifeSec: 0.62,
      shape: 'spark',
    });
    const bossName = boss.bossNameZh ?? '生态头领';
    this.showLayerBanner(`👑 ${bossName} 现身！`);
    this.showNotice(`👑 ${bossName} 守护着黄金大宝箱！击败头领一刀开箱通关`);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  private spawnLayer4BigChest(
    overrideHp?: number,
    overridePos?: { readonly x: number; readonly y: number },
  ): void {
    this.runState.bigChestSpawned = true;
    this.spawnSystem.spawnBigChest({
      biomeId: this.runState.biomeId,
      layerIndex: this.runState.layerIndex,
      layout: this.activeLayout,
      greenGemMult:
        this.effectiveStats.greenGemMult +
        this.cachedBlessingMods.chestGemMultBonus,
      chests: this.combatSystem.chests,
      overrideHp,
      overridePos,
    });
    this.sound.play('portal');
    this.showNotice(
      overrideHp === 1
        ? '👑 头领已击败！一刀击破黄金大宝箱通关（时间到也会自动爆开）'
        : '👑 第 4 层黄金大宝箱已出现！击破宝箱并清扫剩余怪物即可通关',
    );
  }

  private getActiveBossSnapshot(): ActiveBossSnapshot | null {
    const boss = this.combatSystem.enemies.find((e) => e.isBoss);
    if (!boss) return null;
    return {
      nameZh: boss.bossNameZh ?? '生态头领',
      hp: Math.max(0, Math.ceil(boss.hp)),
      maxHp: boss.maxHp,
      telegraphing: boss.bossSkillPhase === 'telegraph',
    };
  }

  private handleRunTimeout(): boolean {
    // Anti-frustration: if Boss is already defeated and the 1-HP Big Chest is waiting on the floor,
    // automatically burst it open, credit all gems/spice bags, and settle as biome_cleared!
    if (
      this.runState.bossDefeated &&
      this.runState.bigChestSpawned &&
      !this.runState.bigChestOpened
    ) {
      this.combatSystem.forceOpenUnopenedBigChest({
        onChestOpened: (chest) => {
          this.creditGreenGems(chest.greenGems);
        },
        onSpiceBagCollected: (qty) => {
          this.creditSpiceBags(qty);
        },
        onPlaySfx: (kind, worldX) => {
          this.sound.play(kind, { pan: this.computeStereoPan(worldX) });
        },
        onCameraShake: (intensity, sec) => {
          this.renderer.camera.triggerShake(intensity, sec);
        },
        onParticles: (opts) => {
          this.renderer.effects.spawnBurst(opts);
        },
        onFloatingText: (x, y, text, color, meta) => {
          this.renderer.effects.spawnFloatingText({ x, y, text, color, ...meta });
        },
      });
      this.runState.bigChestOpened = true;
      return this.settleRun('biome_cleared');
    }
    return this.settleRun('timeout');
  }

  private advanceToNextLayer(offerBlessing: boolean = false): void {
    if (this.runState.layerIndex >= 4) return;
    // Auto-collect any remaining floor loot drops across all rooms before clearing layer entities
    this.collectAllRoomsRemainingLoot();

    const nextLayer = (this.runState.layerIndex + 1) as 2 | 3 | 4;
    this.runState.layerIndex = nextLayer;
    this.runState.layerKills = 0;
    this.runState.layerKillTimeRecoveredSec = 0;
    this.runState.layerTreasureVaultSpiceClaimed = false;

    // Tempest Breach synergy: restore +4s countdown & 1 chef hat on layer descent
    if (this.cachedBlessingMods.tempestDescentTimeSec > 0) {
      this.runState.timeRemainingSec +=
        this.cachedBlessingMods.tempestDescentTimeSec;
      if (this.runState.timeRemainingSec > this.runState.durationSec) {
        this.runState.durationSec = this.runState.timeRemainingSec;
      }
    }
    if (this.cachedBlessingMods.tempestDescentHealHats > 0) {
      this.combatSystem.healPlayerAmount(
        this.cachedBlessingMods.tempestDescentHealHats * HP_PER_CHEF_HAT,
      );
    }

    // Canonical Steam Chef Knight rule: Layers 1–4 share one continuous countdown timer.
    this.combatSystem.clearLayerEntities();
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
      this.cachedBlessingMods,
    );
    this.combatSystem.grantTransitionInvulnerability();
    this.spawnSystem.resetForNextLayer();
    this.initializeCurrentLayerRooms(this.runState.biomeId, nextLayer);
    this.renderer.triggerIrisTransition(0.5, 0.5, 0.32);
    this.sound.play('portal');

    if (
      this.cachedBlessingMods.tempestDescentTimeSec > 0 ||
      this.cachedBlessingMods.tempestDescentHealHats > 0
    ) {
      const p = this.movementSystem.getPlayerState();
      this.renderer.effects.spawnFloatingText({
        x: p.x,
        y: p.y - p.radius - 28,
        text: `⏱️ 疾风破阵 +${this.cachedBlessingMods.tempestDescentTimeSec}s · +${this.cachedBlessingMods.tempestDescentHealHats}帽`,
        color: '#d8b4fe',
        isCrit: true,
      });
    }

    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    const bonusPct = Math.round((this.getLayerDamageMult() - 1) * 100);
    this.showLayerBanner(
      `${biome?.nameZh ?? this.runState.biomeId} · 第 ${nextLayer}/4 层 · 过门增伤 +${bonusPct}%`,
    );

    this.eventBus.emit('layer:advanced', {
      biomeId: this.runState.biomeId,
      layerIndex: nextLayer,
    });
    this.showNotice(
      `⬇️ 已进入第 ${nextLayer}/4 层！总倒计时延续 · 过门增伤 +${bonusPct}%`,
    );

    if (offerBlessing) {
      const hp = this.combatSystem.playerHealth;
      const hpRatio = hp.max > 0 ? hp.current / hp.max : 1;
      const choices = rollBlessingChoices({
        nextLayer,
        offeredIdsThisRun: this.runState.offeredBlessingIds,
        activeBlessingIds: new Set(this.runState.activeBlessings.map((b) => b.id)),
        hpRatio,
      });
      for (const c of choices) {
        this.runState.offeredBlessingIds.add(c.id);
      }
      this.runState.pendingBlessingChoices = choices;
      this.activeModal = 'blessing';
      this.input.clearAll();
      this.sound.play('ui_open');
    }

    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private settleRun(reason: RunEndReason): boolean {
    if (this.runState.settled || this.sceneMachine.state !== 'dungeon') {
      return false;
    }
    const finalReason: RunEndReason = this.runState.bigChestOpened
      ? 'biome_cleared'
      : reason;
    this.runState.settled = true;
    this.runState.active = false;
    this.runState.pendingBlessingChoices = [];
    this.runState.activeBlessings = [];
    this.runState.offeredBlessingIds.clear();
    this.runState.shieldCharges = 0;
    this.cachedBlessingMods = NEUTRAL_BLESSING_MODIFIERS;
    this.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);

    // Auto-collect all unpicked floor loot drops across all rooms before resetting the dungeon
    this.collectAllRoomsRemainingLoot();
    this.layerRooms.clear();
    this.currentRoomId = 'hub';

    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    const triggeredEnding = false;
    let newlyUnlockedBiomeId: BiomeId | null = null;

    if (finalReason === 'biome_cleared' && biome) {
      // Layer 4 clear counts toward clear_layers quests as well
      this.progressionSystem.recordMetric(
        this.saveData.activeQuests,
        'clear_layers',
        1,
        { biomeId: biome.id },
      );

      if (!this.saveData.clearedBiomes.includes(biome.id)) {
        this.saveData.clearedBiomes.push(biome.id);
      }
      const nextBiome = BIOMES.find(
        (b) => b.unlockByClearingBiome === biome.id,
      );
      if (nextBiome && !this.saveData.unlockedBiomes.includes(nextBiome.id)) {
        this.saveData.unlockedBiomes.push(nextBiome.id);
        this.saveData.selectedBiomeId = nextBiome.id;
        newlyUnlockedBiomeId = nextBiome.id;
      }
      this.unlockAchievement(biome.clearAchievementId);
      this.syncUnlockedWeapons(true);
    }

    // Per-run quest refresh: rotate incomplete quests while preserving completed claimable ones
    this.progressionSystem.refreshQuestsForNewRun(
      this.saveData.activeQuests,
      this.saveData.unlockedBiomes.length,
    );

    // Personal Best Records per biome (best clear remaining time & best single-run kills)
    const runBiomeId = this.runState.biomeId;
    const prevRec = this.saveData.biomeBestRecords[runBiomeId];
    const clearRemSec =
      finalReason === 'biome_cleared'
        ? Math.max(0, Math.round(this.runState.timeRemainingSec * 10) / 10)
        : undefined;
    const newKillsRecord =
      this.runState.enemiesDefeated > 0 &&
      this.runState.enemiesDefeated > (prevRec?.bestRunKills ?? 0);
    const newClearTimeRecord =
      clearRemSec !== undefined &&
      (prevRec?.bestClearRemainingSec === undefined ||
        clearRemSec > prevRec.bestClearRemainingSec);
    if (
      this.runState.enemiesDefeated > 0 ||
      clearRemSec !== undefined
    ) {
      const nextBestKills = Math.max(
        prevRec?.bestRunKills ?? 0,
        this.runState.enemiesDefeated,
      );
      const nextBestClear =
        clearRemSec !== undefined
          ? Math.max(prevRec?.bestClearRemainingSec ?? -1, clearRemSec)
          : prevRec?.bestClearRemainingSec;
      this.saveData.biomeBestRecords[runBiomeId] =
        nextBestClear !== undefined
          ? { bestRunKills: nextBestKills, bestClearRemainingSec: nextBestClear }
          : { bestRunKills: nextBestKills };
    }

    this.saveData.totalRunsCompleted += 1;
    this.saveManager.save(this.saveData);

    this.lastRunSummary = {
      biomeId: this.runState.biomeId,
      reachedLayer: this.runState.layerIndex,
      reason: finalReason,
      enemiesDefeated: this.runState.enemiesDefeated,
      elitesDefeated: this.runState.elitesDefeated,
      greenGemsCollected: this.runState.greenGemsCollected,
      spiceBagsCollected: this.runState.spiceBagsCollected,
      collectedIngredients: { ...this.runState.collectedIngredients },
      unlockedRecipeIds: [...this.runState.unlockedRecipeIds],
      newlyUnlockedBiomeId,
      triggeredEnding,
      ...(clearRemSec !== undefined ? { clearRemainingSec: clearRemSec } : {}),
      ...(newClearTimeRecord ? { newClearTimeRecord: true } : {}),
      ...(newKillsRecord ? { newKillsRecord: true } : {}),
    };

    this.eventBus.emit('run:ended', {
      biomeId: this.runState.biomeId,
      reason: finalReason,
      reachedLayer: this.runState.layerIndex,
    });

    this.combatSystem.resetRun();
    this.spawnSystem.resetRun();
    this.renderer.effects.clear();
    this.eventBus.clearScope('run');

    this.sceneMachine.transition('result', this);
    this.sound.play(
      finalReason === 'biome_cleared' ? 'result_victory' : 'result_return',
    );
    if (triggeredEnding) {
      this.activeModal = 'ending';
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  private handleEliteSpawnedEffect(elite: EnemyEntity): void {
    const pan = this.computeStereoPan(elite.x);
    this.sound.play('crit', { pan, pitchScale: 1.25, volumeScale: 0.78 });
    this.renderer.effects.spawnShockwave({
      x: elite.x,
      y: elite.y,
      radius: Math.max(48, elite.radius * 2.2),
      color: '#facc15',
      durationSec: 0.42,
    });
    this.renderer.effects.spawnBurst({
      x: elite.x,
      y: elite.y,
      color: '#fde047',
      count: 14,
      speed: 145,
      size: 5,
      lifeSec: 0.5,
      shape: 'spark',
    });
    this.renderer.effects.spawnFloatingText({
      x: elite.x,
      y: elite.y - elite.radius - 26,
      text: '👑 精英食材怪！',
      color: '#fde047',
      isCrit: true,
    });
  }

  private handleEnemyDefeatedMeta(
    enemyDefId: string,
    meta?: {
      readonly isElite: boolean;
      readonly isBoss?: boolean;
      readonly bossId?: BossId;
      readonly x: number;
      readonly y: number;
    },
  ): void {
    this.runState.enemiesDefeated += 1;

    // Bestiary persistent kill counters
    if (meta?.isBoss) {
      const resolvedBossId =
        meta.bossId ?? BIOME_BOSS_BY_BIOME.get(this.runState.biomeId)?.id;
      if (resolvedBossId) {
        this.saveData.bossKillCounts[resolvedBossId] =
          (this.saveData.bossKillCounts[resolvedBossId] ?? 0) + 1;
        this.saveManager.markDirty();
      }
    } else if (enemyDefId && ENEMIES_BY_ID.has(enemyDefId)) {
      this.saveData.enemyKillCounts[enemyDefId] =
        (this.saveData.enemyKillCounts[enemyDefId] ?? 0) + 1;
      this.saveManager.markDirty();
    }

    // Momentum Dash blessing: recover countdown time per kill up to per-layer cap
    const killBonusSec = this.cachedBlessingMods.killTimeBonusSec;
    const killCapSec = this.cachedBlessingMods.killTimeLayerCapSec;
    if (
      killBonusSec > 0 &&
      killCapSec > 0 &&
      this.runState.layerKillTimeRecoveredSec < killCapSec
    ) {
      const grant = Math.min(
        killBonusSec,
        killCapSec - this.runState.layerKillTimeRecoveredSec,
      );
      if (grant > 0) {
        this.runState.layerKillTimeRecoveredSec += grant;
        this.runState.timeRemainingSec += grant;
        if (this.runState.timeRemainingSec > this.runState.durationSec) {
          this.runState.durationSec = this.runState.timeRemainingSec;
        }
      }
    }

    if (meta?.isBoss) {
      this.runState.bossDefeated = true;
      for (const room of this.layerRooms.values()) {
        if (room.id !== 'hub') {
          room.sealed = true;
        }
      }
      const bossDef = meta.bossId
        ? BIOME_BOSSES_BY_ID.get(meta.bossId)
        : BIOME_BOSS_BY_BIOME.get(this.runState.biomeId);
      const bonusGems = bossDef?.bonusGreenGems ?? 2;
      this.creditGreenGems(bonusGems);
      this.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 54,
        text: `+${bonusGems} 💎`,
        color: '#4ade80',
        isCrit: true,
      });
      triggerHaptic(
        [28, 24, 52],
        this.saveData.settings.hapticsEnabled,
      );
      if (!this.runState.bigChestSpawned) {
        this.spawnLayer4BigChest(1, { x: meta.x, y: meta.y });
      }
      this.markSnapshotDirty();
    } else if (meta?.isElite) {
      this.runState.elitesDefeated += 1;
      this.runState.layerKills += ELITE_ENEMY_CONFIG.killQuotaValue;
      const biomeOrder = BIOMES_BY_ID.get(this.runState.biomeId)?.order ?? 1;
      const bonusGems = biomeOrder >= 4 ? 2 : 1;
      this.creditGreenGems(bonusGems);
      this.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 44,
        text: `+${bonusGems} 💎`,
        color: '#4ade80',
      });
      triggerHaptic(
        [18, 22, 38],
        this.saveData.settings.hapticsEnabled,
      );
    } else {
      this.runState.layerKills += 1;
    }

    // Golden Hunt synergy: Elites & Biome Bosses burst +2 extra ingredients & +1 Green Gem
    if (
      (meta?.isBoss || meta?.isElite) &&
      (this.cachedBlessingMods.goldenHuntExtraIngredients > 0 ||
        this.cachedBlessingMods.goldenHuntExtraGems > 0)
    ) {
      const enemyDef = ENEMIES_BY_ID.get(enemyDefId);
      const biomeIngredients = INGREDIENTS.filter(
        (ing) => ing.biomeId === this.runState.biomeId,
      );
      const bonusIngId =
        enemyDef?.guaranteedDrop.ingredientId ??
        biomeIngredients[biomeIngredients.length - 1]?.id ??
        'mushroom';
      if (this.cachedBlessingMods.goldenHuntExtraIngredients > 0) {
        this.creditIngredient(
          bonusIngId,
          this.cachedBlessingMods.goldenHuntExtraIngredients,
        );
      }
      if (this.cachedBlessingMods.goldenHuntExtraGems > 0) {
        this.creditGreenGems(this.cachedBlessingMods.goldenHuntExtraGems);
      }
      this.renderer.effects.spawnBurst({
        x: meta.x,
        y: meta.y,
        color: '#fbbf24',
        count: 16,
        speed: 170,
        size: 4.5,
        lifeSec: 0.48,
        shape: 'confetti',
      });
      this.renderer.effects.spawnFloatingText({
        x: meta.x,
        y: meta.y - 68,
        text: `👑 黄金猎宴 +${this.cachedBlessingMods.goldenHuntExtraIngredients}食材 +${this.cachedBlessingMods.goldenHuntExtraGems}💚`,
        color: '#fde047',
        isCrit: true,
      });
    }

    // Rare Monster/Boss Trophy Drop with hidden bad-luck protection (35th elite / 14th boss guaranteed)
    if (meta?.isBoss || meta?.isElite) {
      const sourceId = meta.isBoss
        ? (meta.bossId ?? BIOME_BOSS_BY_BIOME.get(this.runState.biomeId)?.id)
        : enemyDefId;
      const trophy = sourceId ? TROPHY_BY_SOURCE_ID.get(sourceId) : undefined;
      if (trophy && (this.saveData.collectedTrophies[trophy.id] ?? 0) === 0) {
        const currentMiss = this.saveData.trophyPityCounts[trophy.id] ?? 0;
        const dropChance = getTrophyDropChance(trophy.sourceKind, currentMiss);
        if (Math.random() < dropChance) {
          const prevCompleted = new Set(
            computeTrophyBonuses(Object.keys(this.saveData.collectedTrophies))
              .completedBiomeIds,
          );
          const isNew = true;
          this.saveData.collectedTrophies[trophy.id] = 1;
          this.saveData.trophyPityCounts[trophy.id] = 0;
          this.saveManager.markDirty();
          const nextCompleted = computeTrophyBonuses(
            Object.keys(this.saveData.collectedTrophies),
          ).completedBiomeIds;
          const newlyCompletedBiomeId = nextCompleted.find(
            (b) => !prevCompleted.has(b),
          );
          const biomeSetCompletedNameZh = newlyCompletedBiomeId
            ? BIOMES_BY_ID.get(newlyCompletedBiomeId)?.nameZh
            : undefined;
          if (newlyCompletedBiomeId) {
            this.recomputeStats();
          }
          this.trophyToastSeq += 1;
          this.trophyToast = {
            id: this.trophyToastSeq,
            trophyId: trophy.id,
            nameZh: trophy.nameZh,
            sourceNameZh: trophy.sourceNameZh,
            isBoss: trophy.sourceKind === 'boss',
            isNew,
            ...(biomeSetCompletedNameZh ? { biomeSetCompletedNameZh } : {}),
          };
          this.trophyToastTimerSec = 4.6;
          this.trophyFlashTimerSec = 0.9;
          this.sound.play('result_victory');
          this.sound.play('upgrade');
          this.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 135,
            color: '#fef08a',
            durationSec: 0.45,
          });
          this.renderer.effects.spawnShockwave({
            x: meta.x,
            y: meta.y,
            radius: 210,
            color: '#f59e0b',
            durationSec: 0.72,
          });
          this.renderer.effects.spawnBurst({
            x: meta.x,
            y: meta.y - 16,
            color: '#fde047',
            count: 36,
            speed: 230,
            size: 5.5,
            lifeSec: 0.85,
            shape: 'spark',
          });
          this.renderer.effects.spawnFloatingText({
            x: meta.x,
            y: meta.y - 76,
            text: biomeSetCompletedNameZh
              ? `👑 稀世奇珍「${trophy.nameZh}」· 全区套装激活！`
              : `✨ 稀世奇珍「${trophy.nameZh}」！`,
            color: '#fef08a',
            isCrit: true,
            durationSec: 1.85,
          });
          this.showNotice(
            biomeSetCompletedNameZh
              ? `👑 集齐「${biomeSetCompletedNameZh}」全 4 件奇珍！套装祝福已激活`
              : isNew
                ? `✨ 获得新奇珍「${trophy.nameZh}」！已陈列至厨房展示柜`
                : `✨ 再次获得奇珍「${trophy.nameZh}」！`,
          );
          this.markSnapshotDirty();
        } else {
          this.saveData.trophyPityCounts[trophy.id] = currentMiss + 1;
          this.saveManager.markDirty();
        }
      }
    }

    // Side-room clear check: unlock return door to Hub once all monsters in the side room are defeated
    if (this.currentRoomId !== 'hub') {
      const aliveInRoom = this.combatSystem.enemies.some((e) => e.hp > 0);
      if (!aliveInRoom) {
        this.sound.play('portal', { pitchScale: 1.35, volumeScale: 0.72 });
        const player = this.movementSystem.getPlayerState();
        this.renderer.effects.spawnFloatingText({
          x: player.x,
          y: player.y - 44,
          text: '🔓 返回主厅之门已开启！',
          color: '#fde047',
          isCrit: true,
          durationSec: 1.35,
        });
        this.showNotice('🔓 室内怪物已清剿！返回主厅之门已解锁');
        this.markSnapshotDirty();
      }
    }
  }

  private creditGreenGems(amount: number): void {
    if (amount <= 0) return;
    this.saveData.currencies.greenGems += amount;
    this.runState.greenGemsCollected += amount;
    this.saveManager.markDirty();
    this.eventBus.emit('currency:changed', {
      currency: 'greenGems',
      delta: amount,
      total: this.saveData.currencies.greenGems,
    });
    this.markSnapshotDirty();
  }

  private creditSpiceBags(amount: number): void {
    if (amount <= 0) return;
    this.saveData.seasoningBags += amount;
    this.runState.spiceBagsCollected += amount;
    this.saveManager.markDirty();
    this.markSnapshotDirty();
  }

  private handleCookStarted(recipe: RecipeDef): void {
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();
    const cauldron = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_cauldron',
    );
    if (cauldron) {
      this.renderer.effects.spawnFloatingText({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y - 12,
        text: `🔥 ${recipe.nameZh}`,
        color: '#fdba74',
        durationSec: 0.7,
      });
    }
    this.markSnapshotDirty();
  }

  private handleDishCooked(
    recipe: RecipeDef,
    batchQty: number = 1,
    bonusProc: boolean = false,
  ): void {
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();

    // Track permanent Recipe Mastery bowls cooked & announce star rank-ups (+5% / +10% / +15%)
    const prevCount = this.saveData.recipeCookCounts[recipe.id] ?? 0;
    const prevMastery = getRecipeMastery(prevCount);
    const nextCount = prevCount + Math.max(1, Math.floor(batchQty));
    this.saveData.recipeCookCounts[recipe.id] = nextCount;
    const nextMastery = getRecipeMastery(nextCount);
    if (nextMastery.stars > prevMastery.stars) {
      this.sound.play('upgrade');
      this.showNotice(
        `⭐ 「${recipe.nameZh}」晋升 ${nextMastery.tierLabelZh}！基础售价永久 +${Math.round(nextMastery.bonusPct * 100)}%`,
      );
    }

    this.sound.play('cook_complete');
    triggerHaptic(12, this.saveData.settings.hapticsEnabled);
    const cauldron = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_cauldron',
    );
    if (cauldron) {
      this.renderer.effects.spawnBurst({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y + 18,
        color: bonusProc ? '#fb923c' : '#fef08a',
        count: bonusProc ? 16 : 10,
        speed: bonusProc ? 150 : 120,
        size: bonusProc ? 4.8 : 4,
        lifeSec: 0.5,
        shape: 'spark',
      });
      this.renderer.effects.spawnFloatingText({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y - 18,
        text: bonusProc
          ? `🔥 冰火加锅 +1（共 ${batchQty} 碗）${recipe.visual.icon}！`
          : `+${batchQty} ${recipe.visual.icon} ${recipe.nameZh}`,
        color: bonusProc ? '#fb923c' : '#fef08a',
        isCrit: bonusProc,
        durationSec: bonusProc ? 1.15 : 0.9,
      });
    }
    this.markSnapshotDirty();
  }

  private handleDishSeasoned(
    _seasonedCount: number,
    _remainingBags: number,
  ): void {
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();
    this.sound.play('season');
    const station = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_seasoning',
    );
    if (station) {
      this.renderer.effects.spawnBurst({
        x: station.x + station.width / 2,
        y: station.y + 16,
        color: '#fbbf24',
        count: 12,
        speed: 135,
        size: 4.5,
        lifeSec: 0.48,
        shape: 'spark',
      });
      const spiceMult = getSeasoningMultiplier(this.effectiveStats.masterSpiceLevel);
      this.renderer.effects.spawnFloatingText({
        x: station.x + station.width / 2,
        y: station.y - 16,
        text: `✨ 撒秘制香料 · ${spiceMult}×售价！`,
        color: '#fde047',
        durationSec: 0.95,
      });
    }
    this.markSnapshotDirty();
  }

  private handleDishServed(
    recipe: RecipeDef,
    goldEarned: number,
    seasoned: boolean = false,
    featured: boolean = false,
    isVip: boolean = false,
    vipSpiceGift: number = 0,
  ): void {
    this.saveData.currencies.gold += goldEarned;
    if (vipSpiceGift > 0) {
      this.saveData.seasoningBags += vipSpiceGift;
    }
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();
    this.sound.play('coin', isVip ? { pitchScale: 1.24 } : undefined);
    if (isVip) {
      this.sound.play('chest', { pitchScale: 1.18, volumeScale: 0.7 });
    }
    this.eventBus.emit('currency:changed', {
      currency: 'gold',
      delta: goldEarned,
      total: this.saveData.currencies.gold,
    });
    const counter = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_serving_counter',
    );
    if (counter) {
      const special = seasoned || featured || isVip;
      this.renderer.effects.spawnBurst({
        x: counter.x + counter.width / 2,
        y: counter.y + 8,
        color: isVip
          ? '#facc15'
          : seasoned
            ? '#fbbf24'
            : featured
              ? '#fb923c'
              : '#fde047',
        count: isVip ? 26 : seasoned && featured ? 22 : special ? 16 : 10,
        speed: isVip ? 195 : special ? 165 : 135,
        size: isVip ? 5.5 : special ? 5 : 4,
        lifeSec: isVip ? 0.62 : 0.48,
        shape: isVip ? 'confetti' : 'spark',
      });
      const spiceMult = getSeasoningMultiplier(this.effectiveStats.masterSpiceLevel);
      const comboMult = Math.round(spiceMult * 1.5 * 10) / 10;
      const basePrefix =
        seasoned && featured
          ? `✨${comboMult}× `
          : seasoned
            ? `✨${spiceMult}× `
            : featured
              ? '🔥热门×1.5 '
              : '';
      const prefix = isVip ? `👑VIP×2 ${basePrefix}` : basePrefix;
      this.renderer.effects.spawnFloatingText({
        x: counter.x + counter.width / 2,
        y: counter.y - 16,
        text: `${prefix}+${goldEarned} 🪙 (${recipe.visual.icon})`,
        color: isVip
          ? '#fde047'
          : seasoned
            ? '#fbbf24'
            : featured
              ? '#fdba74'
              : '#fde047',
        durationSec: isVip ? 1.35 : special ? 1.15 : 1.0,
        isCrit: isVip,
      });
      if (vipSpiceGift > 0) {
        this.renderer.effects.spawnFloatingText({
          x: counter.x + counter.width / 2,
          y: counter.y - 42,
          text: `👑 贵宾回赠 +${vipSpiceGift} 🌶️ 香料袋！`,
          color: '#d8b4fe',
          durationSec: 1.4,
        });
      }
    }

    // Apply existing 3-star Gourmet Critic reputation tip (+30% gold on next 3 served dishes)
    if (this.saveData.criticReputationDishesRemaining > 0) {
      const repTip = Math.max(
        1,
        Math.round(goldEarned * CRITIC_REPUTATION_TIP_BONUS),
      );
      this.saveData.currencies.gold += repTip;
      this.saveData.criticReputationDishesRemaining = Math.max(
        0,
        this.saveData.criticReputationDishesRemaining - 1,
      );
      this.saveManager.markDirty();
      this.eventBus.emit('currency:changed', {
        currency: 'gold',
        delta: repTip,
        total: this.saveData.currencies.gold,
      });
      if (counter) {
        this.renderer.effects.spawnFloatingText({
          x: counter.x + counter.width / 2 + 24,
          y: counter.y - 54,
          text: `⭐ 三星口碑 +${repTip} 🪙`,
          color: '#fde047',
          durationSec: 1.25,
        });
      }
    }

    // Progress visiting Gourmet Critic specialty order if this dish matches
    this.progressGourmetCriticOrder(recipe, counter);

    this.markSnapshotDirty();
  }

  private progressGourmetCriticOrder(
    recipe: RecipeDef,
    counter?: { readonly x: number; readonly y: number; readonly width: number },
  ): void {
    const critic = this.saveData.gourmetCritic;
    if (!critic || !critic.active || critic.items.length === 0) return;

    const matchIdx = critic.items.findIndex(
      (item) =>
        item.recipeId === recipe.id && item.deliveredCount < item.requiredCount,
    );
    if (matchIdx === -1) return;

    const updatedItems = critic.items.map((item, idx) =>
      idx === matchIdx
        ? {
            ...item,
            deliveredCount: Math.min(item.requiredCount, item.deliveredCount + 1),
          }
        : item,
    );
    const updatedItem = updatedItems[matchIdx]!;
    const allComplete = updatedItems.every(
      (item) => item.deliveredCount >= item.requiredCount,
    );

    const fxX = counter ? counter.x + counter.width + 44 : 420;
    const fxY = counter ? counter.y + 4 : 430;

    if (!allComplete) {
      this.saveData.gourmetCritic = {
        ...critic,
        items: updatedItems,
      };
      this.saveManager.markDirty();
      this.renderer.effects.spawnFloatingText({
        x: fxX,
        y: fxY - 26,
        text: `🎩 评鉴 ${recipe.nameZh} ${updatedItem.deliveredCount}/${updatedItem.requiredCount}`,
        color: '#fde68a',
        durationSec: 1.35,
      });
      return;
    }

    // 3-Star Gourmet Critic Review Completed! (Strictly 0 Red Gems to protect Skill Tree economy)
    const highestOrder = getHighestUnlockedBiomeOrder(
      this.saveData.unlockedBiomes,
    );
    const reward = computeGourmetCriticReward({
      items: updatedItems,
      dishPriceMult: this.effectiveStats.dishPriceMult,
      recipeCookCounts: this.saveData.recipeCookCounts,
      highestBiomeOrder: highestOrder,
    });

    this.saveData.currencies.gold += reward.gold;
    this.saveData.currencies.greenGems += reward.greenGems;
    this.saveData.seasoningBags += reward.spiceBags;
    this.saveData.criticReputationDishesRemaining = reward.reputationDishes;
    this.saveData.criticReviewsCompleted += 1;

    const day = Math.max(1, this.saveData.businessDay);
    this.saveData.gourmetCritic = {
      ...critic,
      active: false,
      items: updatedItems,
      nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
    };
    this.criticCelebrateTimerSec = 6.0;
    this.kitchenCacheDirty = true;
    this.saveManager.markDirty();

    this.eventBus.emit('currency:changed', {
      currency: 'gold',
      delta: reward.gold,
      total: this.saveData.currencies.gold,
    });
    this.eventBus.emit('currency:changed', {
      currency: 'greenGems',
      delta: reward.greenGems,
      total: this.saveData.currencies.greenGems,
    });

    this.sound.play('result_victory');
    triggerHaptic([24, 24, 52], this.saveData.settings.hapticsEnabled);
    this.renderer.effects.spawnShockwave({
      x: fxX,
      y: fxY,
      radius: 120,
      color: '#fbbf24',
      durationSec: 0.55,
    });
    this.renderer.effects.spawnBurst({
      x: fxX,
      y: fxY,
      color: '#fde047',
      count: 34,
      speed: 210,
      size: 5.5,
      lifeSec: 0.78,
      shape: 'confetti',
    });
    this.renderer.effects.spawnFloatingText({
      x: fxX,
      y: fxY - 40,
      text: `⭐⭐⭐ 满星评鉴！+${reward.gold}🪙 +${reward.spiceBags}🌶️ +${reward.greenGems}💚`,
      color: '#fde047',
      isCrit: true,
      durationSec: 2.1,
    });
    this.showNotice(
      `🎩 美食评论家满星评鉴！获 +${reward.gold} 金币 · +${reward.spiceBags} 秘制香料 · +${reward.greenGems} 绿宝石 · 接下来 ${reward.reputationDishes} 碗享 +30% 三星口碑小费！`,
    );
  }

  private syncGourmetCriticVisit(): void {
    const day = Math.max(1, this.saveData.businessDay);
    const existing = this.saveData.gourmetCritic;

    if (existing?.active) {
      // Stays patiently across 3 full business days (arrivedDay .. expiresAfterDay)
      if (day <= existing.expiresAfterDay) {
        return;
      }
      // Expired naturally after 3 business days -> zero penalty, 2-day cooldown
      this.saveData.gourmetCritic = {
        ...existing,
        active: false,
        nextEligibleDay: day + CRITIC_COOLDOWN_DAYS,
      };
      this.saveManager.markDirty();
      return;
    }

    const nextEligibleDay = existing?.nextEligibleDay ?? 0;
    if (
      canGourmetCriticArrive({
        businessDay: day,
        unlockedRecipeCount: this.saveData.unlockedRecipes.length,
        nextEligibleDay,
      })
    ) {
      const rolled = rollGourmetCriticOrder({
        visitSeq: (existing?.visitSeq ?? 0) + 1,
        businessDay: day,
        unlockedRecipes: this.saveData.unlockedRecipes,
        unlockedBiomes: this.saveData.unlockedBiomes,
        inventory: this.saveData.inventory,
      });
      if (rolled) {
        this.saveData.gourmetCritic = rolled;
        this.saveManager.markDirty();
        this.showNotice(
          '🎩 美食评论家到访厨房！本次停留 3 个营业日，完成双菜品鉴可获丰厚赏金与三星口碑',
        );
      }
    }
  }

  private getGourmetCriticSnapshot(): GourmetCriticSnapshot {
    const critic = this.saveData.gourmetCritic;
    const day = Math.max(1, this.saveData.businessDay);
    const active = Boolean(critic?.active && critic.items.length > 0);
    const celebrating = !active && this.criticCelebrateTimerSec > 0;
    const items: GourmetCriticOrderItemSnapshot[] = (critic?.items ?? []).map(
      (item) => {
        const recipe = RECIPES_BY_ID.get(item.recipeId);
        const biome = BIOMES_BY_ID.get(item.sourceBiomeId);
        const canCookNow = recipe
          ? hasIngredientsForRecipe(recipe, this.saveData.inventory)
          : false;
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
      },
    );

    const highestOrder = getHighestUnlockedBiomeOrder(
      this.saveData.unlockedBiomes,
    );
    const rewardPreview =
      active && critic
        ? computeGourmetCriticReward({
            items: critic.items,
            dishPriceMult: this.effectiveStats.dishPriceMult,
            recipeCookCounts: this.saveData.recipeCookCounts,
            highestBiomeOrder: highestOrder,
          })
        : null;

    return {
      active,
      celebrating,
      visitSeq: critic?.visitSeq ?? 0,
      daysRemaining:
        active && critic
          ? Math.max(1, critic.expiresAfterDay - day + 1)
          : 0,
      items,
      rewardPreview,
      reputationDishesRemaining: this.saveData.criticReputationDishesRemaining,
      reviewsCompleted: this.saveData.criticReviewsCompleted,
    };
  }

  private getLayerDamageMult(): number {
    const perLayerStep =
      0.1 + Math.max(0, this.effectiveStats?.goldenHourLevel ?? 0) * 0.05;
    return 1 + Math.max(0, (this.runState?.layerIndex ?? 1) - 1) * perLayerStep;
  }

  private rollFeaturedRecipe(): void {
    const unlocked = this.saveData.unlockedRecipes.filter((id) =>
      RECIPES_BY_ID.has(id),
    );
    // Activate "Today's Featured Dish" once the menu has at least 2 recipes so players make an actual choice
    if (unlocked.length < 2) {
      this.featuredRecipeId = null;
      return;
    }
    const preferredBiome =
      this.lastRunSummary?.biomeId ?? this.saveData.selectedBiomeId;
    const sameBiome = unlocked.filter(
      (id) => RECIPES_BY_ID.get(id)?.biomeId === preferredBiome,
    );
    const pool = sameBiome.length > 0 ? sameBiome : unlocked;
    const nonRepeat = pool.filter((id) => id !== this.featuredRecipeId);
    const candidates = nonRepeat.length > 0 ? nonRepeat : pool;
    const pickIndex = Math.floor(Math.random() * candidates.length);
    this.featuredRecipeId = candidates[pickIndex] ?? candidates[0] ?? null;
  }

  private ensureValidSaveSelections(): void {
    let unlocksChanged = false;
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const biome of BIOMES) {
        if (
          biome.unlockByClearingBiome &&
          this.saveData.clearedBiomes.includes(biome.unlockByClearingBiome) &&
          !this.saveData.unlockedBiomes.includes(biome.id)
        ) {
          this.saveData.unlockedBiomes.push(biome.id);
          unlocksChanged = true;
          progressed = true;
        }
      }
    }
    if (unlocksChanged) {
      this.saveManager.save(this.saveData);
    }

    if (
      !RECIPES_BY_ID.has(this.saveData.selectedRecipeId) ||
      !this.saveData.unlockedRecipes.includes(this.saveData.selectedRecipeId)
    ) {
      this.saveData.selectedRecipeId = getHighestUnlockedRecipeId(
        this.saveData.unlockedRecipes,
      );
    }
    if (
      !BIOMES_BY_ID.has(this.saveData.selectedBiomeId) ||
      !this.saveData.unlockedBiomes.includes(this.saveData.selectedBiomeId)
    ) {
      this.saveData.selectedBiomeId =
        this.saveData.unlockedBiomes[0] ?? 'fungal_foyer';
    }
    const totalCooked = getTotalCookedCount(this.saveData.cookedDishes);
    if (this.saveData.seasonedDishCount > totalCooked) {
      this.saveData.seasonedDishCount = totalCooked;
    }
    if (
      !this.featuredRecipeId ||
      !this.saveData.unlockedRecipes.includes(this.featuredRecipeId)
    ) {
      this.rollFeaturedRecipe();
    }
    this.kitchenCacheDirty = true;
  }

  private refreshKitchenCacheIfDirty(): void {
    if (!this.kitchenCacheDirty) return;
    this.kitchenCacheDirty = false;
    const selectedRecipe = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
    this.cachedCanAffordActive = selectedRecipe
      ? canAffordRecipe(selectedRecipe, this.saveData.inventory)
      : false;
    this.cachedHasAlternativeCookable =
      !this.cachedCanAffordActive &&
      this.saveData.unlockedRecipes.some((rid) => {
        if (rid === this.saveData.selectedRecipeId) return false;
        const r = RECIPES_BY_ID.get(rid);
        return r ? canAffordRecipe(r, this.saveData.inventory) : false;
      });
    this.cachedTotalCookedDishes = getTotalCookedCount(this.saveData.cookedDishes);
    const bestCarried = pickBestDishToServe(
      this.saveData.cookedDishes,
      this.featuredRecipeId,
    );
    this.cachedBestCarriedId = bestCarried?.id ?? null;
    this.cachedBestCarriedIcon = bestCarried?.visual.icon ?? null;
    const stack: string[] = [];
    for (const [rid, qty] of Object.entries(this.saveData.cookedDishes)) {
      const n = Math.min(15 - stack.length, Math.max(0, qty));
      for (let i = 0; i < n; i += 1) {
        stack.push(rid);
      }
      if (stack.length >= 15) break;
    }
    this.cachedCarriedDishStack = stack;
  }

  private computeOnboardingHint(): string | null {
    const anySkillPurchased = Object.values(this.saveData.skillLevels).some(
      (lvl) => lvl > 0,
    );
    if (anySkillPurchased || this.saveData.clearedBiomes.length > 0) {
      return null;
    }

    const isTouch = this.input.isTouchDevice();
    const scene = this.sceneMachine.state;
    if (scene === 'dungeon') {
      return isTouch
        ? '🧭 新手引导 2/4：前期小怪很温和！拖动左侧摇杆聚怪自动挥砍，击杀达标即可开启传送门（1~4 层共享倒计时）'
        : '🧭 新手引导 2/4：前期小怪很温和！用 WASD 走位聚怪横扫，击杀达标即可开启传送门（1~4 层共享倒计时）';
    }
    if (scene !== 'kitchen') {
      return null;
    }

    if (this.saveData.currencies.gold >= 15) {
      return '🧭 新手引导 4/4：赚够启动资金啦！点击右侧【技能树工作台】或顶部按钮展开羊皮卷购买首个升级';
    }
    const hasIngredients = Object.values(this.saveData.inventory).some(
      (q) => q > 0,
    );
    const hasDishes = this.cachedTotalCookedDishes > 0;
    if (hasIngredients || hasDishes) {
      return '🧭 新手引导 3/4：靠近中央【烹饪大锅】煮出料理，再端到左侧【哥布林售卖餐车】赚取金币';
    }
    return isTouch
      ? '🧭 新手引导 1/4：直接点击右侧【地牢石门】进入「菌菇前厅」狩猎首批食材'
      : '🧭 新手引导 1/4：走向右侧【地牢石门】按 E 或点击进入「菌菇前厅」狩猎首批食材';
  }

  private creditIngredient(ingredientId: string, quantity: number): void {
    const def = INGREDIENTS_BY_ID.get(ingredientId);
    const maxStack = def?.maxStack ?? 999;
    const prevOwned = this.saveData.inventory[ingredientId] ?? 0;
    const clampedNext = Math.min(maxStack, prevOwned + Math.max(0, quantity));
    const actualDelta = clampedNext - prevOwned;

    if (actualDelta > 0) {
      this.saveData.inventory[ingredientId] = clampedNext;
      this.runState.collectedIngredients[ingredientId] =
        (this.runState.collectedIngredients[ingredientId] ?? 0) + actualDelta;
      this.kitchenCacheDirty = true;
      this.saveManager.markDirty();
    }

    this.eventBus.emit('loot:picked', {
      ingredientId,
      quantity: actualDelta,
    });
    this.markSnapshotDirty();
  }

  private triggerInteractable(zone: InteractableZone): void {
    this.eventBus.emit('interact:triggered', {
      zoneId: zone.id,
      kind: zone.kind,
      labelZh: zone.labelZh,
    });

    switch (zone.kind) {
      case 'dungeon_portal':
        if (this.saveData.unlockedBiomes.length > 1) {
          this.openModal('biomes');
        } else {
          this.goToScene('dungeon');
        }
        break;
      case 'kitchen_exit':
        this.settleRun('manual_exit');
        break;
      case 'recipe_book':
        this.openModal('cooking');
        break;
      case 'skill_tree':
        this.openModal('skill_tree');
        break;
      case 'quest_board':
        this.openModal('quests');
        break;
      case 'cauldron':
        this.triggerCookNow();
        break;
      case 'seasoning_station':
        this.triggerSeasonNow();
        break;
      case 'trophy_cabinet':
        this.openModal('trophy_cabinet');
        break;
      case 'weapon_rack':
        this.openModal('weapon_rack');
        break;
      case 'serving_counter':
        this.triggerServeNow();
        break;
    }
  }

  private buildKitchenLayout(): SceneLayout {
    return getKitchenLayout(
      this.saveData.selectedBiomeId,
      this.saveData.unlockedBiomes.length,
      this.effectiveStats.seasoningUnlocked,
    );
  }

  private showLayerBanner(text: string): void {
    this.layerBannerSeq += 1;
    this.layerBanner = { id: this.layerBannerSeq, text };
    this.layerBannerTimerSec = 2.0;
    this.markSnapshotDirty();
  }

  private showNotice(text: string): void {
    this.uiNoticeSeq += 1;
    this.uiNotice = { id: this.uiNoticeSeq, text };
    this.uiNoticeTimerSec = 2.8;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private loadSceneLayout(layout: SceneLayout): void {
    this.activeLayout = layout;
    this.kitchenWalkTarget = null;
    this.movementSystem.placeAtSpawn(layout);
    const player = this.movementSystem.getPlayerState();
    this.renderer.camera.snapTo(
      player.x,
      player.y,
      layout.width,
      layout.height,
    );
  }

  private renderFrame(): void {
    this.refreshKitchenCacheIfDirty();
    const combat = this.combatSystem.playerCombat;
    const hp = this.combatSystem.playerHealth;
    const cooldownRatio =
      combat.attackCooldownSec > 0
        ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
        : 0;
    const hpRatio = hp.max > 0 ? Math.max(0, Math.min(1, hp.current / hp.max)) : 0;

    const activeCook = this.cookingSystem.getActiveCook();
    const totalCookedDishes = this.cachedTotalCookedDishes;
    const player = this.movementSystem.getPlayerState();
    const showCursorReticle =
      this.input.getLastInputKind() === 'mouse' && this.input.hasMouseMoved();

    const cleaverTier: 0 | 1 | 2 | 3 =
      this.effectiveStats.damage >= 90
        ? 3
        : this.effectiveStats.damage >= 45
          ? 2
          : this.effectiveStats.damage >= 22
            ? 1
            : 0;

    this.renderer.render({
      scene: this.sceneMachine.state,
      layout: this.activeLayout,
      player,
      attackArcDeg: combat.attackArcDeg,
      attackRange: combat.attackRange,
      playerHpRatio: hpRatio,
      timeRemainingSec: this.runState.timeRemainingSec,
      playerInvulnerableSec: hp.invulnerableTimerSec,
      playerHitFlashSec: hp.hitFlashTimerSec,
      playerShieldCharges: this.runState.shieldCharges,
      adrenalineRemainingSec: this.combatSystem.getAdrenalineRemainingSec(),
      feverRemainingSec: this.combatSystem.getFeverRemainingSec(),
      attackCooldownRatio: cooldownRatio,
      cleaverTier,
      equippedWeaponId: this.saveData.equippedWeaponId,
      enemies: this.combatSystem.enemies,
      enemyProjectiles: this.combatSystem.enemyProjectiles,
      traps: this.combatSystem.traps,
      lootDrops: this.combatSystem.lootDrops,
      chests: this.combatSystem.chests,
      curios: this.combatSystem.curios,
      scrolls: this.combatSystem.scrolls,
      seasoningBags: this.combatSystem.seasoningBags,
      descentPortal: this.combatSystem.descentPortal,
      doorsLocked: this.areRoomDoorsLocked(),
      sealedRoomIds: this.getSealedRoomIds(),
      roomLockRemainingEnemies:
        this.currentRoomId !== 'hub' ? this.combatSystem.enemies.length : 0,
      slashEffects: this.combatSystem.slashEffects,
      rollingPins: this.combatSystem.rollingPins,
      lightningBolts: this.combatSystem.lightningBolts,
      thrownHammers: this.combatSystem.thrownHammers,
      hammerSlams: this.combatSystem.hammerSlams,
      orbitingSpatulas: this.combatSystem.getOrbitingSpatulas(
        player.x,
        player.y,
        this.effectiveStats.unlockedSignatureSkills,
        this.effectiveStats.signatureMasteryLevel,
        this.effectiveStats.spatulaStormLevel,
      ),
      kitchenState: {
        activeRecipeId: this.saveData.selectedRecipeId,
        featuredRecipeId: this.featuredRecipeId,
        cookingRecipeId: activeCook?.recipeId ?? null,
        isCooking: activeCook !== null,
        progressRatio: this.cookingSystem.getProgressRatio(),
        canAffordActiveRecipe: this.cachedCanAffordActive,
        hasAlternativeCookableRecipe: this.cachedHasAlternativeCookable,
        inventory: this.saveData.inventory,
        totalCookedDishes,
        seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
        seasoningBags: this.saveData.seasoningBags,
        seasonedDishCount: Math.min(
          totalCookedDishes,
          Math.max(0, this.saveData.seasonedDishCount),
        ),
        seasoningMult: getSeasoningMultiplier(
          this.effectiveStats.masterSpiceLevel,
        ),
        carriedDishId: this.cachedBestCarriedId,
        carriedDishIcon: this.cachedBestCarriedIcon,
        carriedDishStack: this.cachedCarriedDishStack,
        goblinCookCount: this.effectiveStats.goblinCookCount,
        goblinServerCount: this.effectiveStats.goblinServerCount,
        claimableQuestCount: this.progressionSystem.countClaimable(
          this.saveData.activeQuests,
        ),
        collectedTrophyIds: Object.keys(this.saveData.collectedTrophies),
        gourmetCritic: this.getGourmetCriticSnapshot(),
        customers: this.cookingSystem.getCustomers(),
        departingCustomers: this.cookingSystem.getDepartingCustomers(),
        flyingDishes: this.cookingSystem.getFlyingDishes(),
        flyingIngredients: this.cookingSystem.getFlyingIngredients(),
        waiters: this.cookingSystem.getWaiters(),
      },
      nearbyInteractable: this.movementSystem.getNearbyInteractable(),
      walkTarget: this.kitchenWalkTarget
        ? { x: this.kitchenWalkTarget.x, y: this.kitchenWalkTarget.y }
        : null,
      showCursorReticle,
      isTouchDevice: this.input.isTouchDevice(),
      highContrastOverlay:
        this.saveData.settings.highContrastOverlay ||
        isFeatureEnabled('highContrastOverlay'),
      elapsedSec: this.elapsedSec,
    });
  }

  private markSnapshotDirty(): void {
    this.snapshotDirty = true;
  }

  private flushSnapshotNow(): void {
    this.snapshotDirty = false;
    if (this.snapshotListeners.size === 0) {
      return;
    }
    const snapshot = this.getSnapshot();
    this.snapshotListeners.forEach((listener) => listener(snapshot));
  }
}
