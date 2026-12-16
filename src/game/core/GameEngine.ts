import {
  EMBER_CHARCOAL_CONFIG,
  FIXED_TIMESTEP_SEC,
  MAX_CARRIED_DISH_STACK_DISPLAY,
  MAX_FRAME_DELTA_SEC,
  MOVE_SPEED_MULT_MAX,
  MOVE_SPEED_MULT_MIN,
  type TimeScaleOption,
} from '@/config/constants';
import {
  type FeatureFlagKey,
  isFeatureEnabled,
  setFeatureFlag,
  subscribeFeatureFlags,
} from '@/config/featureFlags';
import {
  ACHIEVEMENTS_BY_ID,
  type AchievementId,
  type AggregatedBlessingModifiers,
  areAllRecipesMaxMastered,
  areAllTrophiesCollected,
  areAllWeaponsMaxMastered,
  areAllWeaponsRefined,
  BIOMES,
  BIOMES_BY_ID,
  type BiomeId,
  type BlessingId,
  type BossId,
  type ControlMode,
  CRITIC_LEGEND_REQUIRED_REVIEWS,
  type CurrencyType,
  computeTrophyBonuses,
  computeUnlockedWeaponIds,
  computeWeaponMasteryBonuses,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  type DataValidationResult,
  DEFAULT_DUNGEON_DIFFICULTY,
  DEFAULT_WEAPON_ID,
  type DungeonDifficulty,
  ENEMIES_BY_ID,
  getCharcoalRushDurationSec,
  getCriticPermanentPriceBonus,
  getDailyFeaturedWeaponId,
  getWeaponDef,
  hasAnyRefinedWeapon,
  INGREDIENTS_BY_ID,
  isKitchenRushUnlocked,
  type Locale,
  NEUTRAL_BLESSING_MODIFIERS,
  RECIPES_BY_ID,
  type RecipeDef,
  RUSH_HEARTH_UNLOCK_SKILL_ID,
  resolveDungeonDifficulty,
  SIGNATURE_SKILLS_BY_ID,
  type SignatureSkillId,
  SKILL_MECHANIC_CONSTANTS,
  type TrophyBonusTotals,
  t,
  validateGameData,
  WEAPONS,
  type WeaponId,
  type WeaponMasteryBonusTotals,
} from '@/data';
import {
  type ChefArchetypeId,
  getRogueliteWeaponDef,
  type RogueliteWeaponId,
} from '@/data/roguelite';
import { isDebugModeEnabled } from '@/debug/debugGate';
import { CanvasRenderer } from '@/game/render';
import type { RogueliteSaveStore } from '@/game/roguelite/RogueliteSaveStore';
import { RogueliteSessionController } from '@/game/roguelite/RogueliteSessionController';
import {
  CombatSystem,
  type ComputedStats,
  CookingSystem,
  canAffordRecipe,
  computeEffectiveStats,
  computeLayerMoraleDamageMult,
  countAffordableSkills,
  distancePointToRect,
  getBestAffordableRecipeId,
  getHighestUnlockedRecipeId,
  getSeasoningMultiplier,
  getTotalCookedCount,
  type IGameSystem,
  MovementSystem,
  PLAYER_DAMAGE_VIGNETTE_SEC,
  ProgressionSystem,
  pickBestDishToServe,
  SpawnSystem,
  WOK_FEVER_MOVE_SPEED_BONUS,
} from '@/game/systems';
import { crashReporter } from './CrashReporter';
import type { DungeonCurioKind, EnemyEntity } from './DungeonEntities';
import { DungeonSessionController } from './DungeonSessionController';
import {
  createCleanRunState,
  type DungeonRoomRuntime,
  type EngineControllerContext,
  type RunRuntimeState,
} from './EngineTypes';
import { EventBus, type GameSceneState, type RunEndReason } from './EventBus';
import type { GameEngineDebugAdapter } from './GameEngineDebugAdapter';
import { GameEngineDebugAdapter as DevGameEngineDebugAdapter } from './GameEngineDebugAdapter';
import { getGamepadGlyphs } from './GamepadProfile';
import { PLAYER_HURT_HAPTIC_PATTERN, SHIELD_BLOCK_HAPTIC_PATTERN, triggerHaptic } from './Haptics';
import { type InputDeviceKind, InputManager } from './InputManager';
import { KitchenController } from './KitchenController';
import {
  DEFAULT_KEY_BINDINGS,
  type KeyBindings,
  type SaveData,
  SaveManager,
  type SaveSettings,
} from './SaveManager';
import {
  getKitchenDungeonReturnSpawn,
  getKitchenLayout,
  type InteractableZone,
  type RoomExitDirection,
  type RoomExitDoor,
  type SceneLayout,
} from './SceneLayout';
import type {
  AchievementToastSnapshot,
  ActiveModalKind,
  ColdGameSnapshot,
  GourmetCriticSnapshot,
  HotGameSnapshot,
  LayeredGameSnapshot,
  ReadonlyGameSnapshot,
  ReunionFeastSnapshot,
  RunSummarySnapshot,
  SnapshotChannel,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
  UiNoticeSnapshot,
} from './Snapshot';
import {
  buildGourmetCriticSnapshot,
  buildReunionFeastSnapshot,
  type SnapshotBuildContext,
  SnapshotCache,
} from './SnapshotBuilder';
import { SoundManager } from './SoundManager';
import { StateMachine } from './StateMachine';

type SnapshotListener = (snapshot: ReadonlyGameSnapshot) => void;
type StoreChangeListener = () => void;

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
  private readonly controllerCtx: EngineControllerContext;
  private readonly kitchenController: KitchenController;
  private readonly dungeonController: DungeonSessionController;
  private readonly rogueliteController: RogueliteSessionController;
  private debugAdapter: GameEngineDebugAdapter | null = null;
  private debugAdapterLoadPromise: Promise<GameEngineDebugAdapter | null> | null = null;
  private readonly snapshotListeners = new Set<SnapshotListener>();
  private readonly storeListeners: Record<SnapshotChannel, Set<StoreChangeListener>> = {
    any: new Set(),
    hot: new Set(),
    cold: new Set(),
  };
  private readonly snapshotCache = new SnapshotCache();
  private publishedLayeredSnapshot: LayeredGameSnapshot | null = null;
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
  private playerHurtSeq = 0;
  private playerDamageVignetteTimerSec = 0;
  private activeWeaponUnlockId: WeaponId | null = null;
  private synergyToast: SynergyToastSnapshot | null = null;
  private synergyToastTimerSec = 0;
  private synergyToastSeq = 0;
  private criticCelebrateTimerSec = 0;
  private harvestRushRemainingSec = 0;
  private harvestRushDisplayMaxSec = 0;
  private harvestRushStokeNonce = 0;
  private harvestRushSurgeSec = 0;
  private harvestRushEmberTimerSec = 0;
  private pendingRushUnlockHint = false;
  private layerBanner: UiNoticeSnapshot | null = null;
  private layerBannerTimerSec = 0;
  private layerBannerSeq = 0;
  private cauldronSteamTimerSec = 0;
  private lastLowTimeTickInt = -1;
  private lastGamepadConnected = false;
  private lastInputKindSeen: InputDeviceKind = 'mouse';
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
  private cachedTotalPotDishes = 0;
  private cachedPotDishStack: string[] = [];
  private cachedTotalCarriedDishes = 0;
  private cachedBestCarriedId: string | null = null;
  private cachedBestCarriedIcon: string | null = null;
  private cachedCarriedDishStack: string[] = [];

  // Dirty-flag caches for low-frequency snapshot derivations (reused by reference on 20Hz dungeon ticks)
  private affordableSkillCountDirty = true;
  private cachedAffordableSkillCount = 0;
  private trophyBonusesDirty = true;
  private cachedTrophyBonuses: TrophyBonusTotals | null = null;
  private weaponMasteryBonusesDirty = true;
  private cachedWeaponMasteryBonuses: WeaponMasteryBonusTotals | null = null;
  private lastKnownWeaponMasteryStars = -1;
  private reunionFeastDirty = true;
  private cachedReunionFeast: ReunionFeastSnapshot | null = null;
  private gourmetCriticDirty = true;
  private cachedGourmetCritic: GourmetCriticSnapshot | null = null;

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
  private lastSfxPreviewAtMs = 0;

  private unsubscribeFlags: (() => void) | null = null;

  constructor(
    saveManager: SaveManager = new SaveManager(),
    rogueliteSaveStore?: RogueliteSaveStore,
  ) {
    this.saveManager = saveManager;
    this.dataValidation = validateGameData();
    this.saveData = this.saveManager.load();

    const self = this;
    this.controllerCtx = {
      eventBus: this.eventBus,
      input: this.input,
      sound: this.sound,
      saveManager: this.saveManager,
      get sceneMachine() {
        return self.sceneMachine as unknown as StateMachine<GameSceneState, unknown>;
      },
      movementSystem: this.movementSystem,
      spawnSystem: this.spawnSystem,
      combatSystem: this.combatSystem,
      cookingSystem: this.cookingSystem,
      progressionSystem: this.progressionSystem,
      renderer: this.renderer,
      layerRooms: this.layerRooms,
      get saveData() {
        return self.saveData;
      },
      set saveData(v) {
        self.saveData = v;
      },
      get effectiveStats() {
        return self.effectiveStats;
      },
      set effectiveStats(v) {
        self.effectiveStats = v;
      },
      get cachedBlessingMods() {
        return self.cachedBlessingMods;
      },
      set cachedBlessingMods(v) {
        self.cachedBlessingMods = v;
      },
      get runState() {
        return self.runState;
      },
      set runState(v) {
        self.runState = v;
      },
      get activeLayout() {
        return self.activeLayout;
      },
      set activeLayout(v) {
        self.activeLayout = v;
      },
      get currentRoomId() {
        return self.currentRoomId;
      },
      set currentRoomId(v) {
        self.currentRoomId = v;
      },
      get roomTransitionCooldownSec() {
        return self.roomTransitionCooldownSec;
      },
      set roomTransitionCooldownSec(v) {
        self.roomTransitionCooldownSec = v;
      },
      get roomTransitionFreezeSec() {
        return self.roomTransitionFreezeSec;
      },
      set roomTransitionFreezeSec(v) {
        self.roomTransitionFreezeSec = v;
      },
      get lastRunSummary() {
        return self.lastRunSummary;
      },
      set lastRunSummary(v) {
        self.lastRunSummary = v;
      },
      get activeModal() {
        return self.activeModal;
      },
      set activeModal(v) {
        self.activeModal = v;
      },
      get trophyToast() {
        return self.trophyToast;
      },
      set trophyToast(v) {
        self.trophyToast = v;
        if (v !== null && v.kind !== 'refinement') {
          self.sound.playCurioUnlock();
        }
      },
      get trophyToastTimerSec() {
        return self.trophyToastTimerSec;
      },
      set trophyToastTimerSec(v) {
        self.trophyToastTimerSec = v;
      },
      get trophyToastSeq() {
        return self.trophyToastSeq;
      },
      set trophyToastSeq(v) {
        self.trophyToastSeq = v;
      },
      get trophyFlashTimerSec() {
        return self.trophyFlashTimerSec;
      },
      set trophyFlashTimerSec(v) {
        self.trophyFlashTimerSec = v;
      },
      get synergyToast() {
        return self.synergyToast;
      },
      set synergyToast(v) {
        self.synergyToast = v;
      },
      get synergyToastTimerSec() {
        return self.synergyToastTimerSec;
      },
      set synergyToastTimerSec(v) {
        self.synergyToastTimerSec = v;
      },
      get synergyToastSeq() {
        return self.synergyToastSeq;
      },
      set synergyToastSeq(v) {
        self.synergyToastSeq = v;
      },
      get criticCelebrateTimerSec() {
        return self.criticCelebrateTimerSec;
      },
      set criticCelebrateTimerSec(v) {
        self.criticCelebrateTimerSec = v;
      },
      get featuredRecipeId() {
        return self.featuredRecipeId;
      },
      set featuredRecipeId(v) {
        self.featuredRecipeId = v;
      },
      get scrollMissStreak() {
        return self.scrollMissStreak;
      },
      set scrollMissStreak(v) {
        self.scrollMissStreak = v;
      },
      get kitchenWalkTarget() {
        return self.kitchenWalkTarget;
      },
      set kitchenWalkTarget(v) {
        self.kitchenWalkTarget = v;
      },
      get kitchenCacheDirty() {
        return self.kitchenCacheDirty;
      },
      set kitchenCacheDirty(v) {
        self.kitchenCacheDirty = v;
      },
      get cachedTotalCookedDishes() {
        return self.cachedTotalCookedDishes;
      },
      set cachedTotalCookedDishes(v) {
        self.cachedTotalCookedDishes = v;
      },
      get godMode() {
        return self.godMode;
      },
      get oneHitKill() {
        return self.oneHitKill;
      },
      get timerFrozen() {
        return self.timerFrozen;
      },
      get damageDebugMult() {
        return self.damageDebugMult;
      },
      set damageDebugMult(v) {
        self.damageDebugMult = v;
      },
      get dropRateDebugMult() {
        return self.dropRateDebugMult;
      },
      set dropRateDebugMult(v) {
        self.dropRateDebugMult = v;
      },
      openModal: (m) => self.openModal(m),
      recomputeStats: () => self.recomputeStats(),
      computeStereoPan: (wx) => self.computeStereoPan(wx),
      unlockAchievement: (id) => self.unlockAchievement(id),
      unlockRecipe: (id) => self.unlockRecipe(id),
      syncUnlockedWeapons: (silent) => self.syncUnlockedWeapons(silent),
      creditGreenGems: (amt) => self.creditGreenGems(amt),
      creditSpiceBags: (amt) => self.creditSpiceBags(amt),
      creditEmberCharcoal: (amt) => self.creditEmberCharcoal(amt),
      creditIngredient: (id, qty) => self.creditIngredient(id, qty),
      getLayerDamageMult: () => self.getLayerDamageMult(),
      getEffectiveKitchenSpeeds: (recipeId) => self.getEffectiveKitchenSpeeds(recipeId),
      activateHarvestRush: () => self.activateHarvestRush(),
      stokeKitchenRush: () => self.stokeKitchenRush(),
      invalidateDerivedCaches: (scope) => self.invalidateDerivedCaches(scope),
      getReunionFeastSnapshot: () => self.getReunionFeastSnapshot(),
      buildKitchenLayout: () => self.buildKitchenLayout(),
      loadSceneLayout: (l) => self.loadSceneLayout(l),
      showLayerBanner: (txt) => self.showLayerBanner(txt),
      showNotice: (txt) => self.showNotice(txt),
      triggerSlowMo: (sec) => {
        self.slowMoTimerSec = Math.max(self.slowMoTimerSec, Math.max(0, sec));
      },
      clearSlowMo: () => {
        self.slowMoTimerSec = 0;
      },
      triggerHitStop: (sec) => {
        if (self.saveData.settings.hitFlashEnabled) {
          self.hitStopTimerSec = Math.max(self.hitStopTimerSec, Math.max(0, sec));
        }
      },
      triggerPlayerDamagedFeedback: () => {
        self.playerHurtSeq += 1;
        if (self.saveData.settings.hitFlashEnabled) {
          self.playerDamageVignetteTimerSec = PLAYER_DAMAGE_VIGNETTE_SEC;
        }
        self.markSnapshotDirty();
      },
      settlePlayerKo: () => {
        self.settleRun('player_ko');
      },
      markSnapshotDirty: () => self.markSnapshotDirty(),
      flushSnapshotNow: () => self.flushSnapshotNow(),
      handleDishCooked: (r, b, p) => self.kitchenController.handleDishCooked(r, b, p),
      handleEliteSpawnedEffect: (e) => self.dungeonController.handleEliteSpawnedEffect(e),
      handleEnemyDefeatedMeta: (id, meta) =>
        self.dungeonController.handleEnemyDefeatedMeta(id, meta),
      advanceToNextLayer: (bypass) => self.dungeonController.advanceToNextLayer(bypass),
      checkLayerObjectiveProgress: () => self.dungeonController.checkLayerObjectiveProgress(),
      spawnLayer4Boss: (pos) => self.dungeonController.spawnLayer4Boss(pos),
      spawnLayer4BigChest: (hp, pos) => self.dungeonController.spawnLayer4BigChest(hp, pos),
    };
    this.kitchenController = new KitchenController(this.controllerCtx);
    this.dungeonController = new DungeonSessionController(this.controllerCtx);
    this.rogueliteController = new RogueliteSessionController(
      this.controllerCtx,
      rogueliteSaveStore,
    );
    if (import.meta.env.DEV) {
      this.debugAdapter = new DevGameEngineDebugAdapter(
        this.controllerCtx,
        this.rogueliteController,
      );
    } else if (isDebugModeEnabled()) {
      void this.loadDebugAdapter();
    }

    this.ensureValidSaveSelections();
    this.applySettingsToSubsystems();

    this.effectiveStats = this.computeEffectiveStatsWithMastery();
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
        title: ['kitchen', 'roguelite'],
        kitchen: ['dungeon', 'title', 'roguelite'],
        dungeon: ['result', 'kitchen'],
        result: ['kitchen', 'dungeon', 'roguelite'],
        roguelite: ['title', 'kitchen'],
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
          this.sound.setBgmMuffled(false);
          this.sound.setRoomAcoustics('hub');
          this.sound.setSceneMusic('title');
          this.loadSceneLayout(this.buildKitchenLayout());
        },
      })
      .register('kitchen', {
        onEnter: (_ctx, from) => {
          this.activeModal = 'none';
          this.autoPausedByTab = false;
          this.input.clearAll();
          this.sound.setRoomAcoustics('hub');
          this.sound.setSceneMusic('kitchen');
          this.sound.preloadBiomeBgm(this.saveData.selectedBiomeId);
          this.syncBgmMuffleState();
          this.rollFeaturedRecipe();
          this.syncGourmetCriticVisit();
          const preferredBiome = this.lastRunSummary?.biomeId ?? this.saveData.selectedBiomeId;
          const criticPriorityIds = this.kitchenController.getPriorityCriticCookRecipeIds();
          const bestRecipe = getBestAffordableRecipeId(
            this.saveData.unlockedRecipes,
            this.saveData.inventory,
            preferredBiome,
            criticPriorityIds,
          );
          const isCriticPick = Boolean(bestRecipe && criticPriorityIds.includes(bestRecipe));
          const curRec = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
          const curAffordable = curRec ? canAffordRecipe(curRec, this.saveData.inventory) : false;
          if (
            bestRecipe &&
            (isCriticPick || !curAffordable || curRec?.biomeId !== preferredBiome)
          ) {
            this.saveData.selectedRecipeId = bestRecipe;
          }
          this.kitchenCacheDirty = true;
          this.slowMoTimerSec = 0;
          const kitchenLayout = this.buildKitchenLayout();
          const returningFromDungeon = from === 'dungeon' || from === 'result';
          this.loadSceneLayout(
            kitchenLayout,
            returningFromDungeon ? getKitchenDungeonReturnSpawn(kitchenLayout) : undefined,
          );
          this.renderer.triggerIrisTransition(0.5, 0.5, 0.34);
          if (this.isLateTierUnlocked() && !this.saveData.lateTierNoticeSeen) {
            this.saveData.lateTierNoticeSeen = true;
            this.saveManager.save(this.saveData);
            this.showNotice('✨ 冰火双章生态区已解锁！前往关卡地图开启熔岩与极寒探险');
          } else if (this.isEndgameTierUnlocked() && !this.saveData.endgameTierNoticeSeen) {
            this.saveData.endgameTierNoticeSeen = true;
            this.saveManager.save(this.saveData);
            this.showNotice('🌌 终章双图（酒窖 / 星殿）已解锁！前往关卡地图挑战星辉御膳殿');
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
          this.combatSystem.resetDamageBreakdown();
          this.syncEquippedWeaponToCombat();
          this.combatSystem.syncPlayerStats(
            this.effectiveStats,
            this.damageDebugMult,
            this.saveData.settings.compactCone,
            this.getLayerDamageMult(),
          );
          this.combatSystem.healPlayerFull();
          this.initializeCurrentLayerRooms(this.runState.biomeId, this.runState.layerIndex);
          this.renderer.triggerIrisTransition(0.5, 0.5, 0.36);
          this.sound.setSceneMusic('dungeon', this.runState.biomeId);
          this.syncBgmMuffleState();
          const biome = BIOMES_BY_ID.get(this.runState.biomeId);
          this.showLayerBanner(`${biome?.nameZh ?? this.runState.biomeId} · 第 1/4 层`);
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
          this.sound.setBgmMuffled(false);
          this.sound.setRoomAcoustics('hub');
          this.sound.setSceneMusic('result');
        },
      })
      .register('roguelite', {
        onEnter: () => {
          this.activeModal = 'none';
          this.autoPausedByTab = false;
          this.slowMoTimerSec = 0;
          this.input.clearAll();
          this.sound.setBgmMuffled(false);
          this.sound.setRoomAcoustics('hub');
        },
      });

    for (const system of this.systems) {
      system.init(this.eventBus);
    }

    this.syncEquippedWeaponToCombat();
    this.combatSystem.syncPlayerStats(
      this.effectiveStats,
      this.damageDebugMult,
      this.saveData.settings.compactCone,
      this.getLayerDamageMult(),
    );
    this.bindGlobalProgressionEvents();
    this.loadSceneLayout(this.buildKitchenLayout());
    this.sound.setSceneMusic('title');

    this.eventBus.setErrorHandler((event, err) => {
      const msg = err instanceof Error ? err.message : String(err);
      crashReporter.addBreadcrumb('system', `EventBus[${event}] error: ${msg}`);
    });

    const loadOutcome = this.saveManager.getLastLoadOutcome();
    if (loadOutcome === 'future_version') {
      this.showNotice(t(this.saveData.settings.locale, 'save_future_version_notice'), 8.0);
    } else if (loadOutcome === 'corrupted') {
      this.showNotice(t(this.saveData.settings.locale, 'save_corrupt_notice'));
    } else if (loadOutcome === 'migrated') {
      this.showNotice(t(this.saveData.settings.locale, 'save_migrated_notice'));
    }

    this.saveManager.setStatusChangeListener((status) => {
      if (status.writeFailureCount > 0) {
        const noticeKey = status.retryExhausted
          ? 'save_write_failed_exhausted'
          : 'save_write_failed_title';
        this.showNotice(t(this.saveData.settings.locale, noticeKey), 5.0);
        return;
      }
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    });
    this.saveManager.setConflictListener(() => {
      this.showNotice(t(this.saveData.settings.locale, 'save_cross_tab_conflict_notice'), 8.0);
      this.markSnapshotDirty();
      this.flushSnapshotNow();
    });
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.renderer.attach(canvas, this.saveData.selectedBiomeId, this.saveData.unlockedBiomes);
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
      this.saveManager.startCrossTabMonitoring(window);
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
      this.saveManager.stopCrossTabMonitoring();
    }
    this.saveManager.flushNow(this.saveData);
    this.unsubscribeFlags?.();
    this.unsubscribeFlags = null;
  }

  destroy(): void {
    this.stop();
    this.saveManager.stopCrossTabMonitoring();
    this.saveManager.flushNow(this.saveData);
    this.saveManager.setStatusChangeListener(null);
    this.saveManager.setConflictListener(null);
    this.resetRun();
    this.rogueliteController.dispose();
    for (const system of this.systems) {
      system.dispose();
    }
    this.sound.dispose();
    this.input.detach();
    this.eventBus.setErrorHandler(null);
    this.eventBus.clearAll();
    this.snapshotListeners.clear();
    this.storeListeners.any.clear();
    this.storeListeners.hot.clear();
    this.storeListeners.cold.clear();
    this.renderer.detach();
  }

  /**
   * Single canonical reset entry point (Section 3 Architecture Rule).
   * Thoroughly clears enemies, projectiles, traps, drops, chests, scrolls,
   * signature skill artifacts, hit-stop, camera shake, timers, buffs, and `run` listeners.
   */
  resetRun(
    nextBiomeId: BiomeId = this.saveData.selectedBiomeId,
    difficulty: DungeonDifficulty = DEFAULT_DUNGEON_DIFFICULTY,
  ): void {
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
    this.playerHurtSeq = 0;
    this.playerDamageVignetteTimerSec = 0;

    this.recomputeStats();
    for (const system of this.systems) {
      system.resetRun();
    }
    this.combatSystem.setDifficulty(difficulty);

    const inDungeon = this.sceneMachine.state === 'dungeon';
    this.runState = createCleanRunState(
      nextBiomeId,
      this.effectiveStats.runDurationSec,
      difficulty,
    );
    this.runState.active = inDungeon;
    this.activeModal = 'none';
    this.uiNotice = null;
    this.uiNoticeTimerSec = 0;
    this.layerBanner = null;
    this.layerBannerTimerSec = 0;
    this.harvestRushRemainingSec = 0;
    this.harvestRushDisplayMaxSec = 0;
    this.harvestRushSurgeSec = 0;
    this.harvestRushEmberTimerSec = 0;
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

  goToScene(target: GameSceneState, difficulty?: DungeonDifficulty): boolean {
    const prevScene = this.sceneMachine.state;
    if (!this.sceneMachine.canTransition(target)) {
      return false;
    }
    if (target === 'dungeon') {
      const resolvedDifficulty =
        difficulty ?? resolveDungeonDifficulty(this.saveData.preferredDifficulty);
      this.resetRun(this.saveData.selectedBiomeId, resolvedDifficulty);
      this.runState.active = true;
    } else if (this.sceneMachine.state === 'dungeon' && target === 'kitchen') {
      if ((this.runState.bigChestOpened || this.runState.bossDefeated) && !this.runState.settled) {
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
      this.playerHurtSeq = 0;
      this.playerDamageVignetteTimerSec = 0;
      this.cachedBlessingMods = NEUTRAL_BLESSING_MODIFIERS;
      this.combatSystem.setActiveBlessings(NEUTRAL_BLESSING_MODIFIERS);
      this.combatSystem.setDifficulty(DEFAULT_DUNGEON_DIFFICULTY);
      this.combatSystem.resetRun();
      this.spawnSystem.resetRun();
      this.renderer.effects.clear();
    }

    const transitioned = this.sceneMachine.transition(target, this);
    if (transitioned) {
      this.input.flushActionQueues();
      if (target === 'dungeon') {
        const entryDay = Math.max(1, this.saveData.businessDay);
        const featuredId = getDailyFeaturedWeaponId(entryDay, this.saveData.unlockedWeapons);
        this.runState.featuredWeaponDay = entryDay;
        this.runState.featuredWeaponBonusActive =
          featuredId !== null && featuredId === this.saveData.equippedWeaponId;
        this.runState.masteryCarryFrac = 0;
        if (this.runState.featuredWeaponBonusActive && featuredId) {
          const featuredDef = getWeaponDef(featuredId);
          const masteryPct = Math.round((DAILY_FEATURED_WEAPON_MASTERY_MULT - 1) * 100);
          const bountyClaimed = this.saveData.dailyFeaturedWeaponClaimedDay === entryDay;
          this.showNotice(
            bountyClaimed
              ? `🔥 今日趁手「${featuredDef.nameZh}」加持：本局精通获取 +${masteryPct}%！`
              : `🔥 今日趁手「${featuredDef.nameZh}」加持：精通获取 +${masteryPct}%，满 10 杀或通关 +1 🌶️ 香料袋！`,
          );
        }
        this.saveData.businessDay = entryDay + 1;
        this.invalidateDerivedCaches({ critic: true });
        this.saveManager.markDirty();
      }
      if (target === 'title') {
        this.harvestRushRemainingSec = 0;
        this.harvestRushDisplayMaxSec = 0;
        this.harvestRushSurgeSec = 0;
        this.harvestRushEmberTimerSec = 0;
      }
      if (target === 'kitchen' && (prevScene === 'dungeon' || prevScene === 'result')) {
        this.cookingSystem.markReturnedFromDungeon(this.effectiveStats.vipMaxPerDayBonus);
        this.harvestRushRemainingSec = 0;
        this.harvestRushDisplayMaxSec = 0;
        this.harvestRushSurgeSec = 0;
        this.harvestRushEmberTimerSec = 0;
        const feast = this.getReunionFeastSnapshot();
        if (feast.unlocked && !this.saveData.endingSeen) {
          this.showNotice(
            feast.canHost
              ? '🍽️ 全区奇珍齐备！点击厨房右上角【烹制终极团圆宴】开启团圆结局！'
              : `🍽️ 已征服全部 ${BIOMES.length} 大生态区！集齐各区奇珍食材 (${feast.readyCount}/${feast.totalCount}) 即可在厨房烹制【终极团圆宴】！`,
          );
        }
        if (this.activeModal === 'none' && this.saveData.pendingWeaponUnlocks.length > 0) {
          this.presentNextPendingWeaponUnlock();
        }
      }
      this.saveManager.flushNow(this.saveData);
      this.flushSnapshotNow();
    }
    return transitioned;
  }

  // --- Roguelite ("Hearth Trial") Session Command API (strictly isolated from mainline save) ---

  startRogueliteRun(weaponId?: RogueliteWeaponId, archetypeId?: ChefArchetypeId): boolean {
    return this.rogueliteController.startRun(weaponId, archetypeId);
  }

  resumeRogueliteRun(): boolean {
    return this.rogueliteController.resumeRun();
  }

  exitRogueliteToTitle(): boolean {
    return this.rogueliteController.exitToTitle();
  }

  exitRogueliteToKitchen(): boolean {
    return this.rogueliteController.exitToKitchen();
  }

  selectRogueliteLevelUp(choiceId: string): boolean {
    return this.rogueliteController.selectLevelUp(choiceId);
  }

  rerollRogueliteLevelUp(): boolean {
    return this.rogueliteController.rerollLevelUpChoices();
  }

  selectRogueliteWeaponMod(modId: string): boolean {
    return this.rogueliteController.selectWeaponMod(modId);
  }

  buyRogueliteShopOffer(slotIndex: number): boolean {
    return this.rogueliteController.buyOffer(slotIndex);
  }

  rerollRogueliteShop(): boolean {
    return this.rogueliteController.rerollShop();
  }

  toggleRogueliteShopLock(slotIndex: number): boolean {
    return this.rogueliteController.toggleShopLock(slotIndex);
  }

  mergeRogueliteModules(indexA: number, indexB: number): boolean {
    return this.rogueliteController.mergeModules(indexA, indexB);
  }

  sellRogueliteModule(moduleIndex: number): boolean {
    return this.rogueliteController.sellModule(moduleIndex);
  }

  startNextRogueliteWave(): boolean {
    return this.rogueliteController.startNextWave();
  }

  dismissRogueliteBossRewardToast(): boolean {
    return this.rogueliteController.dismissBossRewardToast();
  }

  hasResumableRogueliteRun(): boolean {
    return this.rogueliteController.hasResumableRun();
  }

  getRogueliteController(): RogueliteSessionController {
    return this.rogueliteController;
  }

  /** Attaches a pre-loaded GameEngineDebugAdapter constructor (used by LazyDebugPanel in ?debug=1 prod). */
  attachDebugAdapter(
    AdapterCtor: new (
      ctx: EngineControllerContext,
      rogueliteController?: RogueliteSessionController,
    ) => GameEngineDebugAdapter,
  ): boolean {
    if (!isDebugModeEnabled()) {
      return false;
    }
    if (!this.debugAdapter) {
      this.debugAdapter = new AdapterCtor(this.controllerCtx, this.rogueliteController);
    }
    return true;
  }

  /** Lazily loads GameEngineDebugAdapter in production when `?debug=1` is active. */
  loadDebugAdapter(): Promise<GameEngineDebugAdapter | null> {
    if (!isDebugModeEnabled()) {
      return Promise.resolve(null);
    }
    if (this.debugAdapter) {
      return Promise.resolve(this.debugAdapter);
    }
    if (!this.debugAdapterLoadPromise) {
      this.debugAdapterLoadPromise = import('./GameEngineDebugAdapter')
        .then(({ GameEngineDebugAdapter: AdapterCtor }) => {
          if (!this.debugAdapter && isDebugModeEnabled()) {
            this.debugAdapter = new AdapterCtor(this.controllerCtx, this.rogueliteController);
          }
          return this.debugAdapter;
        })
        .catch(() => null);
    }
    return this.debugAdapterLoadPromise;
  }

  grantDebugRogueliteGold(amount: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugRogueliteGold(amount) ?? false;
  }

  grantDebugRogueliteLevelUp(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugRogueliteLevelUp() ?? false;
  }

  finishDebugRogueliteWave(killBoss = true): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.finishDebugRogueliteWave(killBoss) ?? false;
  }

  jumpDebugRogueliteWave(waveNumber: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.jumpDebugRogueliteWave(waveNumber) ?? false;
  }

  openDebugRogueliteWeaponMod(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.openDebugRogueliteWeaponMod() ?? false;
  }

  invalidateDerivedCaches(
    scope:
      | 'all'
      | {
          skills?: boolean;
          trophies?: boolean;
          feast?: boolean;
          critic?: boolean;
          weaponMastery?: boolean;
        } = 'all',
  ): void {
    if (scope === 'all') {
      this.affordableSkillCountDirty = true;
      this.trophyBonusesDirty = true;
      this.weaponMasteryBonusesDirty = true;
      this.reunionFeastDirty = true;
      this.gourmetCriticDirty = true;
      return;
    }
    if (scope.skills) this.affordableSkillCountDirty = true;
    if (scope.trophies) this.trophyBonusesDirty = true;
    if (scope.weaponMastery) this.weaponMasteryBonusesDirty = true;
    if (scope.feast) this.reunionFeastDirty = true;
    if (scope.critic) this.gourmetCriticDirty = true;
  }

  private getAffordableSkillCount(): number {
    if (this.affordableSkillCountDirty) {
      this.affordableSkillCountDirty = false;
      this.cachedAffordableSkillCount = countAffordableSkills(
        this.saveData.skillLevels,
        this.saveData.currencies,
        this.isLateTierUnlocked(),
        this.isEndgameTierUnlocked(),
      );
    }
    return this.cachedAffordableSkillCount;
  }

  private getTrophyBonuses(): TrophyBonusTotals {
    if (this.trophyBonusesDirty || !this.cachedTrophyBonuses) {
      this.trophyBonusesDirty = false;
      this.cachedTrophyBonuses = computeTrophyBonuses(Object.keys(this.saveData.collectedTrophies));
    }
    return this.cachedTrophyBonuses;
  }

  private getWeaponMasteryBonuses(): WeaponMasteryBonusTotals {
    if (this.weaponMasteryBonusesDirty || !this.cachedWeaponMasteryBonuses) {
      this.weaponMasteryBonusesDirty = false;
      this.cachedWeaponMasteryBonuses = computeWeaponMasteryBonuses(this.saveData.weaponKillCounts);
    }
    return this.cachedWeaponMasteryBonuses;
  }

  getReunionFeastSnapshot(): ReunionFeastSnapshot {
    if (this.kitchenCacheDirty) {
      this.refreshKitchenCacheIfDirty();
    }
    if (this.reunionFeastDirty || !this.cachedReunionFeast) {
      this.reunionFeastDirty = false;
      this.cachedReunionFeast = buildReunionFeastSnapshot(this.saveData);
    }
    return this.cachedReunionFeast;
  }

  hostReunionFeast(): boolean {
    return this.kitchenController.hostReunionFeast();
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
    if (!BIOMES_BY_ID.has(biomeId) || !this.saveData.unlockedBiomes.includes(biomeId)) {
      return false;
    }
    this.saveData.selectedBiomeId = biomeId;
    this.renderer.assets.prioritizeBiome(biomeId);
    this.sound.preloadBiomeBgm(biomeId);
    this.saveManager.save(this.saveData);
    if (this.sceneMachine.state === 'kitchen') {
      this.activeLayout = this.buildKitchenLayout();
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  enterBiomeDungeon(biomeId: BiomeId, difficulty?: DungeonDifficulty): boolean {
    if (!this.selectBiome(biomeId)) {
      return false;
    }
    if (this.sceneMachine.state === 'dungeon') {
      const resolvedDifficulty =
        difficulty ?? resolveDungeonDifficulty(this.saveData.preferredDifficulty);
      this.resetRun(biomeId, resolvedDifficulty);
      return true;
    }
    return this.goToScene('dungeon', difficulty);
  }

  /** Persists the player's preferred dungeon difficulty and flushes snapshot immediately. */
  setPreferredDifficulty(difficulty: DungeonDifficulty): void {
    if (this.saveData.preferredDifficulty === difficulty) {
      return;
    }
    this.saveData.preferredDifficulty = difficulty;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  /** Records that the daily featured weapon switch prompt has been shown on the current businessDay. */
  markDailyFeaturedWeaponPrompted(): void {
    const today = Math.max(1, this.saveData.businessDay);
    if (this.saveData.dailyFeaturedWeaponPromptedDay === today) {
      return;
    }
    this.saveData.dailyFeaturedWeaponPromptedDay = today;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  /** Permanently disables the expedition-map daily featured weapon switch reminder. */
  disableDailyFeaturedWeaponPrompt(): void {
    if (this.saveData.dailyFeaturedWeaponPromptDisabled) {
      return;
    }
    this.saveData.dailyFeaturedWeaponPromptDisabled = true;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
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
    this.syncBgmMuffleState();
    if (modal !== 'none') {
      this.kitchenWalkTarget = null;
      this.input.clearAll();
      this.sound.play('ui_open');
    } else {
      this.input.flushActionQueues();
      this.sound.play('ui_close');
      if (this.pendingRushUnlockHint && this.sceneMachine.state === 'kitchen') {
        this.pendingRushUnlockHint = false;
        this.showRushUnlockGuidanceNotice();
        return;
      }
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private showRushUnlockGuidanceNotice(): void {
    const inputKind = this.input.getLastInputKind();
    let msg: string;
    if (inputKind === 'gamepad') {
      const confirmGlyph = getGamepadGlyphs(this.input.getGamepadLayout()).confirm;
      msg = `🔥 「旺火模式」已解锁！靠近大锅按 [${confirmGlyph}] 消耗炽焰炭晶开启旺火与添炭！`;
    } else if (this.input.isTouchDevice() || inputKind === 'touch') {
      msg = '🔥 「旺火模式」已解锁！靠近大锅点交互键或直接点击大锅，消耗炽焰炭晶开启旺火与添炭！';
    } else {
      msg =
        '🔥 「旺火模式」已解锁！靠近大锅按 [E]（或直接点击大锅 / 按 [R]）消耗炽焰炭晶开启旺火与添炭！';
    }
    this.showNotice(msg, 5.5);
  }

  private isLateTierUnlocked(): boolean {
    return this.saveData.unlockedBiomes.includes('sizzling_volcano');
  }

  private isEndgameTierUnlocked(): boolean {
    return this.saveData.unlockedBiomes.includes('amber_honey_cellar');
  }

  private syncEquippedWeaponToCombat(): void {
    const weaponId = this.saveData.equippedWeaponId;
    this.combatSystem.setEquippedWeapon(weaponId, {
      kills: this.saveData.weaponKillCounts[weaponId] ?? 0,
      refined: (this.saveData.refinedWeapons[weaponId] ?? 0) > 0,
    });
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
    this.syncEquippedWeaponToCombat();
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

  /** Refines an unlocked weapon using its exclusive Boss material plus Green & Red Gems. */
  refineWeapon(weaponId: WeaponId): boolean {
    if (!this.saveData.unlockedWeapons.includes(weaponId)) {
      return false;
    }
    if ((this.saveData.refinedWeapons[weaponId] ?? 0) > 0) {
      return false;
    }
    if ((this.saveData.weaponRefinementMaterials[weaponId] ?? 0) <= 0) {
      return false;
    }
    const weapon = getWeaponDef(weaponId);
    const { greenGems, redGems } = weapon.refinement.cost;
    if (
      this.saveData.currencies.greenGems < greenGems ||
      this.saveData.currencies.redGems < redGems
    ) {
      this.sound.play('hit', { pitchScale: 0.72, volumeScale: 0.45 });
      this.showNotice(
        `💎 精炼「${weapon.nameZh}」需消耗 ${greenGems} 绿宝石 + ${redGems} 红宝石，当前宝石不足`,
      );
      return false;
    }

    this.saveData.currencies.greenGems -= greenGems;
    this.saveData.currencies.redGems -= redGems;
    delete this.saveData.weaponRefinementMaterials[weapon.id];
    this.saveData.refinedWeapons[weapon.id] = 1;
    this.invalidateDerivedCaches({ skills: true });

    if (this.saveData.equippedWeaponId === weapon.id) {
      this.syncEquippedWeaponToCombat();
      this.combatSystem.syncPlayerStats(
        this.effectiveStats,
        this.damageDebugMult,
        this.saveData.settings.compactCone,
        this.getLayerDamageMult(),
        this.cachedBlessingMods,
      );
    }

    if (hasAnyRefinedWeapon(this.saveData.refinedWeapons)) {
      this.unlockAchievement('weapon_refinement_first');
    }
    if (areAllWeaponsRefined(this.saveData.refinedWeapons)) {
      this.unlockAchievement('weapon_refinement_legend');
    }

    this.saveManager.save(this.saveData);
    this.sound.play('result_victory');
    this.sound.playWeaponMasteryStarUp();
    triggerHaptic([20, 20, 42], this.saveData.settings.hapticsEnabled);
    this.showNotice(
      `⚒️ 精炼觉醒成功！「${weapon.nameZh}」蜕变为「${weapon.refinement.refinedTitleZh}」！`,
    );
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
    this.sound.playSkillUpgrade();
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

    if (nodeId === RUSH_HEARTH_UNLOCK_SKILL_ID) {
      if (this.sceneMachine.state === 'kitchen' && this.activeModal === 'none') {
        this.showRushUnlockGuidanceNotice();
      } else {
        this.pendingRushUnlockHint = true;
      }
    }

    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  selectRecipe(recipeId: string): boolean {
    if (!RECIPES_BY_ID.has(recipeId) || !this.saveData.unlockedRecipes.includes(recipeId)) {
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
    const claimed = this.progressionSystem.claimQuest(this.saveData.activeQuests, questId);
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
    return this.kitchenController.triggerCookNow();
  }

  /**
   * Stokes an active Kitchen Rush (or ignites it if inactive) by consuming 1 Ember Charcoal.
   */
  stokeKitchenRush(): boolean {
    return this.activateHarvestRush();
  }

  /**
   * Consumes 1 Ember Charcoal to ignite Kitchen Rush (2x cook speed) when inactive,
   * or stokes active Rush with zero cooldown by adding `getCharcoalRushDurationSec(skillLevel)`.
   */
  activateHarvestRush(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    if (!isKitchenRushUnlocked(this.saveData.skillLevels)) {
      return false;
    }
    if (this.saveData.emberCharcoal < 1) {
      return false;
    }

    const addDurationSec = getCharcoalRushDurationSec(this.effectiveStats.harvestRushLevel);
    const fmtAddSec = Number(addDurationSec.toFixed(2));
    this.saveData.emberCharcoal -= 1;
    const wasActive = this.harvestRushRemainingSec > 0;
    if (wasActive) {
      this.harvestRushRemainingSec += addDurationSec;
      this.harvestRushDisplayMaxSec = Math.max(
        this.harvestRushDisplayMaxSec,
        this.harvestRushRemainingSec,
      );
      this.harvestRushStokeNonce += 1;
    } else {
      this.harvestRushRemainingSec = addDurationSec;
      this.harvestRushDisplayMaxSec = this.harvestRushRemainingSec;
    }
    const prevSurgeSec = this.harvestRushSurgeSec;
    this.harvestRushSurgeSec = wasActive ? 0.48 : 0.68;
    this.harvestRushEmberTimerSec = 0.2;
    if (wasActive) {
      this.sound.play('ember_stoke');
    } else {
      this.sound.play('upgrade');
      this.sound.play('ember_stoke', { pitchScale: 0.92 });
    }
    // Skip redundant camera shake & burst particles when rapidly stoking within ~0.24s
    const spawnBurstVfx = !wasActive || prevSurgeSec <= 0.24;
    if (spawnBurstVfx) {
      this.renderer.camera.triggerShake(wasActive ? 2.6 : 3.6, 0.2);
    }
    this.showNotice(
      wasActive
        ? `🔥 添炭成功！旺火延长 +${fmtAddSec}s（剩余 ${this.harvestRushRemainingSec.toFixed(1)}s）`
        : `🔥 旺火模式开启 (+${fmtAddSec}s)！大锅烹煮 ×${EMBER_CHARCOAL_CONFIG.rushCookingSpeedMult}`,
    );

    const cauldron = this.activeLayout.obstacles.find((o) => o.id === 'station_cauldron');
    if (cauldron) {
      const cx = cauldron.x + cauldron.width / 2;
      const hearthY = cauldron.y + cauldron.height - 20;
      if (spawnBurstVfx) {
        this.renderer.effects.spawnBurst({
          x: cx,
          y: hearthY,
          color: '#f97316',
          size: wasActive ? 54 : 72,
          lifeSec: wasActive ? 0.26 : 0.34,
          shape: 'ring',
          additive: true,
        });
        this.renderer.effects.spawnBurst({
          x: cx,
          y: hearthY,
          color: '#f97316',
          count: wasActive ? 8 : 14,
          speed: wasActive ? 135 : 160,
          size: 4.8,
          lifeSec: 0.54,
          gravity: -215,
          shape: 'spark',
          additive: true,
        });
        this.renderer.effects.spawnBurst({
          x: cx,
          y: hearthY - 4,
          color: '#fef08a',
          count: wasActive ? 4 : 6,
          speed: wasActive ? 105 : 125,
          size: 3.4,
          lifeSec: 0.44,
          gravity: -245,
          shape: 'spark',
          additive: true,
        });
      }
      this.renderer.effects.spawnFloatingText({
        x: cx,
        y: cauldron.y - 16,
        text: wasActive ? `🔥 添炭 +${addDurationSec}s` : `🔥 旺火开启 (${addDurationSec}s)`,
        color: '#fde047',
        durationSec: 1.05,
      });
    }

    this.saveManager.markDirty();
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  pickupPotDishes(): number {
    return this.kitchenController.pickupPotDishes();
  }

  triggerSeasonNow(): boolean {
    return this.kitchenController.triggerSeasonNow();
  }

  triggerServeNow(): boolean {
    return this.kitchenController.triggerServeNow();
  }

  /** Immediately flushes any pending throttled save state to persistent storage. */
  flushSaveNow(): void {
    this.saveManager.flushNow(this.saveData);
  }

  /** Manually retries saving the current saveData (e.g., after a storage quota failure). */
  retrySave(): boolean {
    const ok = this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return ok;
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

  private syncBgmMuffleState(): void {
    this.sound.setBgmMuffled(this.paused || this.activeModal !== 'none');
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.flushActionQueues();
    this.syncBgmMuffleState();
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
    this.runState.timeRemainingSec = Math.max(0, this.runState.timeRemainingSec + deltaSec);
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

  selectBlessing(blessingId: BlessingId): boolean {
    return this.dungeonController.selectBlessing(blessingId);
  }

  openDebugBlessingChoice(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.openDebugBlessingChoice() ?? false;
  }

  openDebugSynergyOffer(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.openDebugSynergyOffer() ?? false;
  }

  dismissGourmetCritic(): boolean {
    return this.kitchenController.dismissGourmetCritic();
  }

  selectRecipeFromCritic(recipeId: string): boolean {
    return this.kitchenController.selectRecipeFromCritic(recipeId);
  }

  selectBiomeFromCritic(biomeId: BiomeId): boolean {
    return this.kitchenController.selectBiomeFromCritic(biomeId);
  }

  triggerDebugCriticVisit(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.triggerDebugCriticVisit() ?? false;
  }

  spawnDebugBoss(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.spawnDebugBoss(overridePos) ?? false;
  }

  skipToNextLayer(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.skipToNextLayer() ?? false;
  }

  clearScreenEnemies(): number {
    if (!isDebugModeEnabled()) return 0;
    return this.debugAdapter?.clearScreenEnemies() ?? 0;
  }

  grantDebugCurrency(currency: CurrencyType, amount: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugCurrency(currency, amount) ?? false;
  }

  grantDebugSpiceBags(amount: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugSpiceBags(amount) ?? false;
  }

  grantDebugEmberCharcoal(amount: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugEmberCharcoal(amount) ?? false;
  }

  grantDebugTrophy(trophyId: string): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugTrophy(trophyId) ?? false;
  }

  grantDebugRefinementMaterial(weaponId: WeaponId): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugRefinementMaterial(weaponId) ?? false;
  }

  setDebugRecipeCookCount(recipeId: string, count: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.setDebugRecipeCookCount(recipeId, count) ?? false;
  }

  healPlayerFull(): void {
    this.combatSystem.healPlayerFull();
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  damageDebugPlayer(amount?: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.damageDebugPlayer(amount) ?? false;
  }

  grantDebugShield(charges?: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugShield(charges) ?? false;
  }

  spawnDebugVipCustomer(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.spawnDebugVipCustomer() ?? false;
  }

  spawnDebugCurio(
    kind?: DungeonCurioKind,
    overridePos?: { readonly x: number; readonly y: number },
  ): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.spawnDebugCurio(kind, overridePos) ?? false;
  }

  spawnDebugEnemy(
    enemyId: string,
    overridePos?: { readonly x: number; readonly y: number },
    options?: { readonly isElite?: boolean },
  ): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.spawnDebugEnemy(enemyId, overridePos, options) ?? false;
  }

  spawnDebugEliteEnemy(overridePos?: { readonly x: number; readonly y: number }): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.spawnDebugEliteEnemy(overridePos) ?? false;
  }

  grantDebugIngredient(ingredientId: string, quantity: number): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.grantDebugIngredient(ingredientId, quantity) ?? false;
  }

  craftCurrentDishInstant(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.craftCurrentDishInstant() ?? false;
  }

  unlockAllBiomes(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.unlockAllBiomes() ?? false;
  }

  unlockAllWeapons(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.unlockAllWeapons() ?? false;
  }

  unlockAllRecipes(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.unlockAllRecipes() ?? false;
  }

  unlockAllBiome1Recipes(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.unlockAllBiome1Recipes() ?? false;
  }

  maxAllSkills(): boolean {
    if (!isDebugModeEnabled()) return false;
    return this.debugAdapter?.maxAllSkills() ?? false;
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

  setBgmVolume(volume: number): void {
    const clamped = Number.isFinite(volume)
      ? Math.max(0, Math.min(1, volume))
      : this.saveData.settings.bgmVolume;
    this.updateSettings({ bgmVolume: clamped });
  }

  setSfxVolume(volume: number): void {
    const clamped = Number.isFinite(volume)
      ? Math.max(0, Math.min(1, volume))
      : this.saveData.settings.sfxVolume;
    this.updateSettings({ sfxVolume: clamped });
  }

  setSoftCombatSfx(enabled: boolean): void {
    this.updateSettings({ softCombatSfx: Boolean(enabled) });
  }

  setLocale(locale: Locale): void {
    this.updateSettings({ locale });
  }

  updateSettings(patch: Partial<SaveSettings>): void {
    const prevSfxVolume = this.saveData.settings.sfxVolume;
    const clampUnitPatch = (value: number | undefined, fallback: number): number =>
      typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, Math.min(1, value))
        : fallback;

    const normalizedPatch: Partial<SaveSettings> = { ...patch };
    if (patch.masterVolume !== undefined) {
      normalizedPatch.masterVolume = clampUnitPatch(
        patch.masterVolume,
        this.saveData.settings.masterVolume,
      );
    }
    if (patch.bgmVolume !== undefined) {
      normalizedPatch.bgmVolume = clampUnitPatch(patch.bgmVolume, this.saveData.settings.bgmVolume);
    }
    if (patch.sfxVolume !== undefined) {
      normalizedPatch.sfxVolume = clampUnitPatch(patch.sfxVolume, this.saveData.settings.sfxVolume);
    }
    if (patch.softCombatSfx !== undefined) {
      normalizedPatch.softCombatSfx = Boolean(patch.softCombatSfx);
    }

    this.saveData.settings = {
      ...this.saveData.settings,
      ...normalizedPatch,
      keyBindings: patch.keyBindings
        ? { ...this.saveData.settings.keyBindings, ...patch.keyBindings }
        : this.saveData.settings.keyBindings,
    };
    this.applySettingsToSubsystems();
    if (
      normalizedPatch.sfxVolume !== undefined &&
      normalizedPatch.sfxVolume > 0 &&
      Math.abs(normalizedPatch.sfxVolume - prevSfxVolume) > 0.0001
    ) {
      const nowMs = Date.now();
      if (nowMs - this.lastSfxPreviewAtMs >= 150) {
        this.lastSfxPreviewAtMs = nowMs;
        this.sound.play('ui_click', { volumeScale: 0.72 });
      }
    }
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
    if (this.saveManager.isReadOnlyFutureVersion()) {
      this.showNotice(t(this.saveData.settings.locale, 'save_future_version_notice'), 6.0);
      return false;
    }
    if (this.saveManager.isReadOnlyCrossTabConflict()) {
      this.showNotice(t(this.saveData.settings.locale, 'save_cross_tab_conflict_notice'), 8.0);
      return false;
    }
    const imported = this.saveManager.importBase64(encoded);
    if (!imported) {
      return false;
    }
    const prevSaveData = this.saveData;
    const prevFeaturedRecipeId = this.featuredRecipeId;
    this.saveData = imported;
    this.ensureValidSaveSelections(false);
    const saved = this.saveManager.save(this.saveData, { preservePreImportBackup: true });
    if (!saved) {
      this.saveData = prevSaveData;
      this.featuredRecipeId = prevFeaturedRecipeId;
      this.kitchenCacheDirty = true;
      this.invalidateDerivedCaches('all');
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return false;
    }

    if (this.sceneMachine.state === 'roguelite') {
      this.rogueliteController.exitToTitle();
    }
    this.cookingSystem.resetAllForSaveClear();
    this.applySettingsToSubsystems();
    this.kitchenCacheDirty = true;
    this.lastKnownWeaponMasteryStars = -1;
    this.recomputeStats();
    this.clearTransientUiAndRunFeedback();
    if (this.sceneMachine.state === 'dungeon' || this.sceneMachine.state === 'result') {
      this.sceneMachine.transition('kitchen', this);
    }
    this.resetRun(this.saveData.selectedBiomeId);
    this.showNotice(t(this.saveData.settings.locale, 'settings_import_ok'));
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  toggleFeatureFlag(key: FeatureFlagKey, enabled: boolean): void {
    setFeatureFlag(key, enabled);
  }

  clearSave(): void {
    if (this.saveManager.isReadOnlyFutureVersion()) {
      this.showNotice(t(this.saveData.settings.locale, 'save_future_version_notice'), 6.0);
      return;
    }
    if (this.saveManager.isReadOnlyCrossTabConflict()) {
      this.showNotice(t(this.saveData.settings.locale, 'save_cross_tab_conflict_notice'), 8.0);
      return;
    }
    if (this.sceneMachine.state === 'roguelite') {
      this.rogueliteController.exitToTitle();
    }
    this.cookingSystem.resetAllForSaveClear();
    this.saveData = this.saveManager.clear();
    this.ensureValidSaveSelections();
    this.applySettingsToSubsystems();
    this.kitchenCacheDirty = true;
    this.lastKnownWeaponMasteryStars = -1;
    this.recomputeStats();
    this.clearTransientUiAndRunFeedback();
    if (this.sceneMachine.state !== 'title') {
      if (this.sceneMachine.state === 'dungeon' || this.sceneMachine.state === 'result') {
        this.sceneMachine.transition('kitchen', this);
      }
      this.sceneMachine.transition('title', this);
    }
    this.resetRun('fungal_foyer');
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private clearTransientUiAndRunFeedback(): void {
    this.lastRunSummary = null;
    this.achievementToast = null;
    this.achievementToastTimerSec = 0;
    this.trophyToast = null;
    this.trophyToastTimerSec = 0;
    this.trophyFlashTimerSec = 0;
    this.playerHurtSeq = 0;
    this.playerDamageVignetteTimerSec = 0;
    this.synergyToast = null;
    this.synergyToastTimerSec = 0;
    this.criticCelebrateTimerSec = 0;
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
    readonly damageInvulnerableTimerSec: number;
    readonly hitFlashTimerSec: number;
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
      damageInvulnerableTimerSec: this.combatSystem.playerHealth.damageInvulnerableTimerSec,
      hitFlashTimerSec: this.combatSystem.playerHealth.hitFlashTimerSec,
      seasoningBagCount: this.combatSystem.seasoningBags.length,
      chestHps: this.combatSystem.chests.map((c) => c.hp),
      thrownHammerCount: this.combatSystem.thrownHammers.length,
    };
  }

  // --- Snapshot Subscription ---

  subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    const layered = this.getLayeredSnapshot();
    this.publishedLayeredSnapshot = layered;
    listener(layered.full);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  /**
   * Channel-aware external store subscription for React 19 `useSyncExternalStore`.
   * - `'cold'` listeners fire ONLY when the low-frequency ColdGameSnapshot reference changes.
   * - `'hot'` listeners fire ONLY when the high-frequency HotGameSnapshot reference changes.
   * - `'any'` listeners fire when either hot or cold changes.
   */
  subscribeStore(channel: SnapshotChannel, listener: StoreChangeListener): () => void {
    if (this.publishedLayeredSnapshot === null) {
      this.publishedLayeredSnapshot = this.getLayeredSnapshot();
    }
    const bucket = this.storeListeners[channel];
    bucket.add(listener);
    return () => {
      bucket.delete(listener);
    };
  }

  /**
   * Returns the latest published layered snapshot with guaranteed reference stability
   * between store notifications (safe for React 19 `useSyncExternalStore` tearing checks).
   */
  getPublishedLayeredSnapshot(): LayeredGameSnapshot {
    if (this.publishedLayeredSnapshot === null) {
      this.publishedLayeredSnapshot = this.getLayeredSnapshot();
    }
    return this.publishedLayeredSnapshot;
  }

  getPublishedSnapshot(): ReadonlyGameSnapshot {
    return this.getPublishedLayeredSnapshot().full;
  }

  getHotSnapshot(): HotGameSnapshot {
    return this.getPublishedLayeredSnapshot().hot;
  }

  getColdSnapshot(): ColdGameSnapshot {
    return this.getPublishedLayeredSnapshot().cold;
  }

  getLayeredSnapshot(): LayeredGameSnapshot {
    return this.snapshotCache.build(this.createSnapshotBuildContext());
  }

  getSnapshot(): ReadonlyGameSnapshot {
    return this.getLayeredSnapshot().full;
  }

  private createSnapshotBuildContext(): SnapshotBuildContext {
    this.refreshKitchenCacheIfDirty();
    return {
      scene: this.sceneMachine.state,
      activeModal: this.activeModal,
      saveData: this.saveData,
      saveStatus: this.saveManager.getPersistenceStatus(),
      effectiveStats: this.effectiveStats,
      cachedBlessingMods: this.cachedBlessingMods,
      runState: this.runState,
      activeLayout: this.activeLayout,
      layerRooms: this.layerRooms,
      currentRoomId: this.currentRoomId,
      areRoomDoorsLocked: this.areRoomDoorsLocked(),
      layerKillTarget: this.getLayerKillTarget(),
      layerDamageMult: this.getLayerDamageMult(),
      lastRunSummary: this.lastRunSummary,
      movementSystem: this.movementSystem,
      combatSystem: this.combatSystem,
      cookingSystem: this.cookingSystem,
      progressionSystem: this.progressionSystem,
      renderer: this.renderer,
      input: this.input,
      eventBus: this.eventBus,
      uiNotice: this.uiNotice,
      achievementToast: this.achievementToast,
      trophyToast: this.trophyToast,
      synergyToast: this.synergyToast,
      trophyFlashTimerSec: this.trophyFlashTimerSec,
      playerHurtSeq: this.playerHurtSeq,
      playerDamageVignetteTimerSec: this.playerDamageVignetteTimerSec,
      activeWeaponUnlockId: this.activeWeaponUnlockId,
      criticCelebrateTimerSec: this.criticCelebrateTimerSec,
      harvestRushRemainingSec: this.harvestRushRemainingSec,
      rushDisplayMaxSec: this.harvestRushDisplayMaxSec,
      rushStokeNonce: this.harvestRushStokeNonce,
      pressureLidActive: this.isPressureLidActive(),
      layerBanner: this.layerBanner,
      featuredRecipeId: this.featuredRecipeId,
      cachedCanAffordActive: this.cachedCanAffordActive,
      cachedHasAlternativeCookable: this.cachedHasAlternativeCookable,
      cachedTotalCookedDishes: this.cachedTotalCookedDishes,
      cachedAffordableSkillCount: this.getAffordableSkillCount(),
      cachedTrophyBonuses: this.getTrophyBonuses(),
      cachedWeaponMasteryBonuses: this.getWeaponMasteryBonuses(),
      cachedReunionFeast: this.getReunionFeastSnapshot(),
      cachedGourmetCritic: this.getGourmetCriticSnapshot(),
      lateTierUnlocked: this.isLateTierUnlocked(),
      endgameTierUnlocked: this.isEndgameTierUnlocked(),
      moveSpeedMult: this.moveSpeedMult,
      fps: this.fps,
      timeScale: this.timeScale,
      paused: this.paused,
      autoPausedByTab: this.autoPausedByTab,
      godMode: this.godMode,
      oneHitKill: this.oneHitKill,
      timerFrozen: this.timerFrozen,
      damageDebugMult: this.damageDebugMult,
      dropRateDebugMult: this.dropRateDebugMult,
      runResetCount: this.runResetCount,
      dataValidation: this.dataValidation,
      rogueliteHot: this.rogueliteController.buildHotSnapshot(),
      rogueliteCold: this.rogueliteController.buildColdSnapshot(),
    };
  }

  // --- Fixed-Timestep Simulation Loop ---

  private readonly loop = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    try {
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
          if (this.sceneMachine.state === 'roguelite') {
            slowMult = this.rogueliteController.getPhase() === 'combat' ? 0.3 : 1;
          } else {
            slowMult = 0.38;
          }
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
    } catch (err) {
      this.stop();
      crashReporter.captureError(err, 'engine_loop');
    }
  };

  private fixedUpdate(dtSec: number): void {
    this.elapsedSec += dtSec;
    this.saveManager.tickThrottle(dtSec, this.saveData);
    this.input.pollGamepad();
    const gpNow = this.input.isGamepadConnected();
    const inputKindNow = this.input.getLastInputKind();
    if (gpNow !== this.lastGamepadConnected || inputKindNow !== this.lastInputKindSeen) {
      this.lastGamepadConnected = gpNow;
      this.lastInputKindSeen = inputKindNow;
      this.markSnapshotDirty();
    }

    const currentScene = this.sceneMachine.state;
    const isRogueliteCombat =
      currentScene === 'roguelite' && this.rogueliteController.getPhase() === 'combat';
    const isRogueliteModalPhase = currentScene === 'roguelite' && !isRogueliteCombat;

    // Auto-pause dungeon or roguelite combat if the active gamepad disconnects mid-run
    if (
      this.input.consumeGamepadDisconnected() &&
      !this.paused &&
      ((currentScene === 'dungeon' && !this.runState.settled) || isRogueliteCombat)
    ) {
      this.setPaused(true);
      this.showNotice(
        isRogueliteCombat ? '🎮 手柄已断开，试炼已自动暂停' : '🎮 手柄已断开，地牢已自动暂停',
      );
      return;
    }

    if (
      this.activeModal !== 'none' ||
      currentScene === 'title' ||
      currentScene === 'result' ||
      isRogueliteModalPhase
    ) {
      // Modals and full-screen UI scenes (Title / Result / Roguelite non-combat phases) handle
      // gamepad navigation/cancel via useGamepadNavigation (with mount-latch safety). Flush world
      // action queues so button presses never bleed into gameplay.
      this.input.flushActionQueues();
    } else {
      if (this.input.consumePausePressed()) {
        if (currentScene === 'dungeon' && !this.runState.settled) {
          this.setPaused(true);
          return;
        }
        if (isRogueliteCombat) {
          this.setPaused(true);
          return;
        }
        if (currentScene === 'kitchen') {
          this.openModal('settings');
        }
      } else if (currentScene === 'kitchen') {
        if (this.input.consumeTertiaryPressed()) {
          this.openModal('skill_tree');
        } else if (this.input.consumeSecondaryPressed()) {
          this.openModal('cooking');
        } else if (this.input.consumeSelectPressed()) {
          this.openModal('quests');
        } else {
          const lb = this.input.consumeLbPressed();
          const rb = this.input.consumeRbPressed();
          if (lb || rb) {
            const unlocked = this.saveData.unlockedWeapons;
            if (unlocked.length > 1) {
              const idx = unlocked.indexOf(this.saveData.equippedWeaponId);
              const nextIdx =
                ((idx >= 0 ? idx : 0) + (rb ? 1 : -1) + unlocked.length) % unlocked.length;
              const nextId = unlocked[nextIdx];
              if (nextId) {
                this.equipWeapon(nextId);
              }
            } else {
              this.openModal('weapon_rack');
            }
          }
        }
      } else if ((currentScene === 'dungeon' && !this.runState.settled) || isRogueliteCombat) {
        if (this.input.consumeTertiaryPressed()) {
          const nextAuto = !this.saveData.settings.autoAttack;
          this.setAutoAttack(nextAuto);
          this.showNotice(nextAuto ? '⚔️ 自动攻击已开启' : '⚔️ 自动攻击已关闭');
        }
        // Drain unused kitchen-only queues in dungeon / roguelite combat
        this.input.consumeSelectPressed();
        this.input.consumeSecondaryPressed();
        this.input.consumeLbPressed();
        this.input.consumeRbPressed();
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

    if (this.playerDamageVignetteTimerSec > 0) {
      this.playerDamageVignetteTimerSec = Math.max(0, this.playerDamageVignetteTimerSec - dtSec);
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
      this.criticCelebrateTimerSec = Math.max(0, this.criticCelebrateTimerSec - dtSec);
      if (this.criticCelebrateTimerSec === 0) {
        this.invalidateDerivedCaches({ critic: true });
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
    if (scene === 'roguelite' && this.activeModal === 'none') {
      if (this.rogueliteController.getPhase() === 'combat') {
        const rlStats = this.rogueliteController.getComputedStats();
        const trapSlowMult = this.combatSystem.getPlayerTrapSpeedMult();
        this.movementSystem.stepMovement({
          dtSec,
          layout: this.activeLayout,
          input: this.input,
          camera: this.renderer.camera,
          controlMode: this.saveData.settings.controlMode,
          moveSpeedMult: this.moveSpeedMult * rlStats.moveSpeedMult * trapSlowMult,
          overrideMoveAxis: null,
        });
        const currPlayer = this.movementSystem.getPlayerState();
        const moveMag = Math.hypot(currPlayer.vx, currPlayer.vy);
        const dirX = moveMag > 15 ? currPlayer.vx / moveMag : Math.cos(currPlayer.aimAngleRad);
        const dirY = moveMag > 15 ? currPlayer.vy / moveMag : Math.sin(currPlayer.aimAngleRad);
        this.renderer.camera.setLookAhead(dirX * 30, dirY * 22);
        this.renderer.camera.follow(
          currPlayer.x,
          currPlayer.y,
          this.activeLayout.width,
          this.activeLayout.height,
          dtSec,
        );

        const touchAimAngle = this.input.getTouchAimAngle();
        if (touchAimAngle !== null) {
          this.movementSystem.setAimAngleRad(touchAimAngle);
        }
        const primaryAttackInput = this.input.consumePrimaryAttackActive();
        this.rogueliteController.stepSimulation(dtSec, primaryAttackInput);
      }
    } else if ((scene === 'kitchen' || scene === 'dungeon') && this.activeModal === 'none') {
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
        scene === 'dungeon' && this.combatSystem.getAdrenalineRemainingSec() > 0 ? 1.25 : 1;
      const feverSpeedMult =
        scene === 'dungeon' && this.combatSystem.getFeverRemainingSec() > 0
          ? 1 + WOK_FEVER_MOVE_SPEED_BONUS
          : 1;
      const blessingSpeedMult = scene === 'dungeon' ? this.cachedBlessingMods.moveSpeedMult : 1;
      const trapSlowMult = scene === 'dungeon' ? this.combatSystem.getPlayerTrapSpeedMult() : 1;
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
          distancePointToRect(currPlayer.x, currPlayer.y, targetZone) <= targetZone.interactRadius
        ) {
          this.kitchenWalkTarget = null;
          this.triggerInteractable(targetZone);
        }
      }

      if (scene === 'dungeon') {
        const moveMag = Math.hypot(currPlayer.vx, currPlayer.vy);
        const dirX = moveMag > 15 ? currPlayer.vx / moveMag : Math.cos(currPlayer.aimAngleRad);
        const dirY = moveMag > 15 ? currPlayer.vy / moveMag : Math.sin(currPlayer.aimAngleRad);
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
          const distToZone = distancePointToRect(currPlayer.x, currPlayer.y, clickedZone);
          if (
            scene === 'kitchen' &&
            clickedZone.kind !== 'weapon_rack' &&
            this.input.getLastInputKind() === 'touch' &&
            distToZone > clickedZone.interactRadius
          ) {
            const minY = this.activeLayout.walkableMinY ?? this.activeLayout.wallThickness + 24;
            const maxY =
              this.activeLayout.walkableMaxY ??
              this.activeLayout.height - this.activeLayout.wallThickness - 24;
            this.kitchenWalkTarget = {
              x: clickedZone.x + clickedZone.width / 2,
              y: Math.max(minY, Math.min(maxY, clickedZone.y + clickedZone.height + 16)),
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
      if (!clickedHotspot && this.sceneMachine.state === 'dungeon' && !this.runState.settled) {
        // Touch right-side drag-to-aim takes priority while active; otherwise Smart Auto-Aim
        const touchAimAngle = this.input.getTouchAimAngle();
        const gpAim = this.input.getGamepadAimAxis();
        const hasRightStick = Math.hypot(gpAim.x, gpAim.y) > 0.2;
        if (touchAimAngle !== null) {
          this.movementSystem.setAimAngleRad(touchAimAngle);
        } else if (
          this.saveData.settings.autoAim &&
          !hasRightStick &&
          (this.saveData.settings.autoAttack ||
            this.saveData.settings.controlMode === 'keyboard_only' ||
            this.input.getLastInputKind() === 'gamepad')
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
          this.roomTransitionCooldownSec = Math.max(0, this.roomTransitionCooldownSec - dtSec);
        }
        const roomTransitionPaused = this.roomTransitionFreezeSec > 0;
        if (roomTransitionPaused) {
          this.roomTransitionFreezeSec = Math.max(0, this.roomTransitionFreezeSec - dtSec);
        }

        if (!this.runState.bossDefeated) {
          const activeBoss = this.combatSystem.enemies.find((e) => e.isBoss && e.hp > 0);
          this.sound.setBossActive(Boolean(activeBoss));
        }

        let timedOut = false;
        if (!this.timerFrozen && !roomTransitionPaused && !this.runState.bossDefeated) {
          this.runState.timeRemainingSec = Math.max(0, this.runState.timeRemainingSec - dtSec);
          const rem = this.runState.timeRemainingSec;
          this.sound.setUrgency(
            rem > 0 && rem <= 10 && !this.runState.bigChestOpened ? (10 - rem) / 10 : 0,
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
            ? this.combatSystem.playerHealth.current / this.combatSystem.playerHealth.max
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

        const attackRequested = primaryAttackInput || this.saveData.settings.autoAttack;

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
          difficulty: this.runState.difficulty,
          victoryLootVacuum: this.runState.bossDefeated,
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
            onPlayerDamaged: () => {
              this.playerHurtSeq += 1;
              if (this.saveData.settings.hitFlashEnabled) {
                this.playerDamageVignetteTimerSec = PLAYER_DAMAGE_VIGNETTE_SEC;
              }
              this.markSnapshotDirty();
            },
            onLootPicked: (ingredientId, quantity) => {
              this.creditIngredient(ingredientId, quantity);
            },
            onChestOpened: (chest) => {
              if (chest.chestKind === 'ember_charcoal_chest') {
                triggerHaptic(26, this.saveData.settings.hapticsEnabled);
                return;
              }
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
                this.combatSystem.spawnScatteredSpiceBags(
                  chest.x,
                  chest.y,
                  this.cachedBlessingMods.treasureVaultFirstChestSpice,
                );
                this.renderer.effects.spawnFloatingText({
                  x: chest.x,
                  y: chest.y - chest.radius - 48,
                  text: `🧰 首箱掉落 ×${this.cachedBlessingMods.treasureVaultFirstChestSpice} 🌶️ 香料`,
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
            onEmberCharcoalCollected: (qty) => {
              this.creditEmberCharcoal(qty);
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
              const childEnemyId = parentDef?.spawnChildEnemyId ?? layer?.spawnPool[0]?.enemyId;
              if (
                layer &&
                childEnemyId &&
                this.combatSystem.enemies.length <
                  Math.round(layer.maxConcurrentEnemies * this.effectiveStats.spawnDensityMult)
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
                triggerHaptic(PLAYER_HURT_HAPTIC_PATTERN, this.saveData.settings.hapticsEnabled);
              } else if (kind === 'shield_block') {
                triggerHaptic(SHIELD_BLOCK_HAPTIC_PATTERN, this.saveData.settings.hapticsEnabled);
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

        if (this.runState.bossDefeated) {
          if (this.runState.victorySettleTimerSec <= 0) {
            this.settleRun('biome_cleared');
          } else {
            this.runState.victorySettleTimerSec -= dtSec;
            if (this.runState.victorySettleTimerSec <= 0) {
              this.settleRun('biome_cleared');
            }
          }
        } else if (this.runState.bigChestOpened) {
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
            if (distancePointToRect(currPlayer.x, currPlayer.y, door) <= currPlayer.radius * 0.72) {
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
      const cauldronZone = this.activeLayout.interactables.find((z) => z.kind === 'cauldron');
      const counterZone = this.activeLayout.interactables.find((z) => z.kind === 'serving_counter');
      const seasoningZone = this.activeLayout.interactables.find(
        (z) => z.kind === 'seasoning_station',
      );
      const nearCauldron = cauldronZone
        ? distancePointToRect(player.x, player.y, cauldronZone) <= cauldronZone.interactRadius
        : false;
      const nearCounter = counterZone
        ? distancePointToRect(player.x, player.y, counterZone) <= counterZone.interactRadius
        : false;
      const nearSeasoning = seasoningZone
        ? distancePointToRect(player.x, player.y, seasoningZone) <= seasoningZone.interactRadius
        : false;

      const visibleStack = Math.min(13, Math.max(1, this.cachedTotalCarriedDishes));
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
      if (this.harvestRushSurgeSec > 0) {
        this.harvestRushSurgeSec = Math.max(0, this.harvestRushSurgeSec - dtSec);
      }
      if (this.harvestRushRemainingSec > 0) {
        const prevWhole = Math.ceil(this.harvestRushRemainingSec);
        this.harvestRushRemainingSec = Math.max(0, this.harvestRushRemainingSec - dtSec);
        if (this.harvestRushRemainingSec <= 0) {
          this.harvestRushDisplayMaxSec = 0;
          this.markSnapshotDirty();
        } else if (Math.ceil(this.harvestRushRemainingSec) !== prevWhole) {
          this.markSnapshotDirty();
        }
        this.harvestRushEmberTimerSec -= dtSec;
        if (this.harvestRushEmberTimerSec <= 0) {
          this.harvestRushEmberTimerSec = 0.26;
          const cauldron = this.activeLayout.obstacles.find((o) => o.id === 'station_cauldron');
          if (cauldron) {
            const spreadX = (Math.random() - 0.5) * cauldron.width * 0.72;
            this.renderer.effects.spawnBurst({
              x: cauldron.x + cauldron.width * 0.5 + spreadX,
              y: cauldron.y + cauldron.height - 18,
              color: Math.random() < 0.45 ? '#fef08a' : '#f97316',
              count: 1,
              speed: 52,
              size: 3.0,
              lifeSec: 0.46,
              gravity: -185,
              shape: 'spark',
              additive: false,
            });
          }
        }
      }

      const kitchenSpeeds = this.getEffectiveKitchenSpeeds();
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
        goblinServerSpeedMult: this.effectiveStats.goblinServerSpeedMult,
        goblinServerAutoSeason: this.effectiveStats.goblinServerAutoSeason,
        goblinServerVipPriority: this.effectiveStats.goblinServerVipPriority,
        unlockedBiomeCount: this.saveData.unlockedBiomes.length,
        maxCustomerQueue: this.effectiveStats.maxCustomerQueue,
        serveSpeedMult: kitchenSpeeds.serveSpeedMult,
        masterSpiceLevel: this.effectiveStats.masterSpiceLevel,
        vipSpawnChanceBonus: this.effectiveStats.vipSpawnChanceBonus,
        vipGoldMultBonus: this.effectiveStats.vipGoldMultBonus,
        selectedRecipeId: this.saveData.selectedRecipeId,
        featuredRecipeId: this.featuredRecipeId,
        preferredBiomeId: this.lastRunSummary?.biomeId ?? this.saveData.selectedBiomeId,
        priorityCookRecipeIds: this.kitchenController.getPriorityCriticCookRecipeIds(),
        priorityServeRecipeIds: this.kitchenController.getPriorityCriticServeRecipeIds(),
        unlockedRecipes: this.saveData.unlockedRecipes,
        inventory: this.saveData.inventory,
        cookedDishes: this.saveData.cookedDishes,
        carriedDishes: this.saveData.carriedDishes,
        recipeCookCounts: this.saveData.recipeCookCounts,
        cookSpeedMult: kitchenSpeeds.cookSpeedMult,
        cauldronBatchSize: this.effectiveStats.cauldronBatchSize,
        cauldronBonusDishChance: this.effectiveStats.cauldronBonusDishChance,
        dishPriceMult:
          this.effectiveStats.dishPriceMult *
          (1 + getCriticPermanentPriceBonus(this.saveData.criticReviewsCompleted)),
        seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
        seasoningState: this.saveData,
        onAutoFallbackRecipe: (fallbackId, reason) => {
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
                reason === 'critic'
                  ? `🎩 优先烹煮评论家特单「${fallbackDef.nameZh}」`
                  : `🍲 原菜食材已用尽，大锅已自动切至「${fallbackDef.nameZh}」`,
              );
            }
          }
          this.kitchenCacheDirty = true;
          this.markSnapshotDirty();
        },
        onBeforePlayerCookStart: (recipeId) => {
          return this.getEffectiveKitchenSpeeds(recipeId).cookSpeedMult;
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
          onDishesPickedUp: (pickedCount, topRecipeId) =>
            this.kitchenController.handleDishesPickedUp(pickedCount, topRecipeId),
          onDishSeasoned: (seasonedCount, remainingBags) =>
            this.handleDishSeasoned(seasonedCount, remainingBags),
          onDishServed: (recipe, gold, seasoned, featured, isVip, vipSpiceGift) =>
            this.handleDishServed(recipe, gold, seasoned, featured, isVip, vipSpiceGift),
          onVipArrived: () => this.sound.playVipArrive(),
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
          const cauldron = this.activeLayout.obstacles.find((o) => o.id === 'station_cauldron');
          if (cauldron) {
            this.renderer.effects.spawnSteamPuff(cauldron.x + cauldron.width / 2, cauldron.y + 18);
          }
        }
      }
    }

    for (const system of this.systems) {
      system.update(dtSec);
    }
  }

  private computeEffectiveStatsWithMastery(): ComputedStats {
    const baseStats = computeEffectiveStats(
      this.saveData.skillLevels,
      Object.keys(this.saveData.collectedTrophies),
    );
    const masteryBonuses = this.getWeaponMasteryBonuses();
    if (masteryBonuses.damageBonusPct <= 0 && masteryBonuses.moveSpeedBonusPct <= 0) {
      return baseStats;
    }
    return {
      ...baseStats,
      damage:
        masteryBonuses.damageBonusPct > 0
          ? Math.max(1, Math.round(baseStats.damage * (1 + masteryBonuses.damageBonusPct)))
          : baseStats.damage,
      signatureBaseDamage: baseStats.signatureBaseDamage,
      moveSpeedMult:
        masteryBonuses.moveSpeedBonusPct > 0
          ? Number((baseStats.moveSpeedMult * (1 + masteryBonuses.moveSpeedBonusPct)).toFixed(4))
          : baseStats.moveSpeedMult,
    };
  }

  private recomputeStats(): void {
    this.invalidateDerivedCaches({
      skills: true,
      trophies: true,
      critic: true,
      weaponMastery: true,
    });
    this.effectiveStats = this.computeEffectiveStatsWithMastery();
    const currentWeaponStars = this.getWeaponMasteryBonuses().totalStars;
    if (
      this.lastKnownWeaponMasteryStars >= 0 &&
      currentWeaponStars > this.lastKnownWeaponMasteryStars
    ) {
      this.sound.playWeaponMasteryStarUp();
    }
    this.lastKnownWeaponMasteryStars = currentWeaponStars;
    this.syncEquippedWeaponToCombat();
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
    const camCenterX = this.renderer.camera.x + this.renderer.camera.getViewportWidth() * 0.5;
    const halfView = Math.max(1, this.renderer.camera.getViewportWidth() * 0.5);
    return Math.max(-0.82, Math.min(0.82, (worldX - camCenterX) / halfView));
  }

  private applySettingsToSubsystems(): void {
    const s = this.saveData.settings;
    this.sound.setMuted(s.muted);
    this.sound.setBgmEnabled(s.bgmEnabled);
    this.sound.setVolumes({
      master: s.masterVolume,
    });
    this.sound.setBgmVolume(s.bgmVolume);
    this.sound.setSfxVolume(s.sfxVolume);
    this.sound.setSoftCombatSfx(s.softCombatSfx);
    this.renderer.camera.setShakeEnabled(s.screenShakeEnabled);
    this.renderer.setGraphicsQuality(s.graphicsQuality);
    this.combatSystem.setHitFlashEnabled(s.hitFlashEnabled);
    this.combatSystem.setLocale(s.locale);
    if (!s.hitFlashEnabled) {
      this.playerDamageVignetteTimerSec = 0;
    }
    this.input.setKeyBindings(s.keyBindings);
    this.input.setGamepadDeadzone(s.gamepadDeadzone);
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
        if (this.sceneMachine.state === 'roguelite') return;
        if (
          this.progressionSystem.recordMetric(this.saveData.activeQuests, 'kill_enemies', 1, {
            biomeId: e.biomeId,
            enemyId: e.enemyId,
          })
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
        if (this.sceneMachine.state === 'roguelite') return;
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
          this.progressionSystem.recordMetric(this.saveData.activeQuests, 'cook_dishes', qty, {
            recipeId: e.recipeId,
          })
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
          this.progressionSystem.recordMetric(this.saveData.activeQuests, 'sell_dishes', 1, {
            recipeId: e.recipeId,
          })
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
          this.progressionSystem.recordMetric(this.saveData.activeQuests, 'clear_layers', 1, {
            biomeId: e.biomeId,
          })
        ) {
          this.saveManager.markDirty();
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'currency:changed',
      () => {
        this.invalidateDerivedCaches({ skills: true });
      },
      'global',
    );
  }

  getCurrentRoomExits(): readonly RoomExitDoor[] {
    return this.dungeonController.getCurrentRoomExits();
  }

  enterRoomById(targetRoomId: string): boolean {
    return this.dungeonController.enterRoomById(targetRoomId);
  }

  enterAdjacentRoom(direction: RoomExitDirection): boolean {
    return this.dungeonController.enterAdjacentRoom(direction);
  }

  private areRoomDoorsLocked(): boolean {
    return this.dungeonController.areRoomDoorsLocked();
  }

  private getSealedRoomIds(): readonly string[] {
    return this.dungeonController.getSealedRoomIds();
  }

  private initializeCurrentLayerRooms(biomeId: BiomeId, layerIndex: 1 | 2 | 3 | 4): void {
    this.dungeonController.initializeCurrentLayerRooms(biomeId, layerIndex);
  }

  private transitionToRoom(door: RoomExitDoor): void {
    this.dungeonController.transitionToRoom(door);
  }

  private collectAllRoomsRemainingLoot(): void {
    this.dungeonController.collectAllRoomsRemainingLoot();
  }

  private getLayerKillTarget(): number {
    return this.dungeonController.getLayerKillTarget();
  }

  private checkLayerObjectiveProgress(): void {
    this.dungeonController.checkLayerObjectiveProgress();
  }

  private handleRunTimeout(): boolean {
    return this.dungeonController.handleRunTimeout();
  }

  private advanceToNextLayer(offerBlessing: boolean = false): void {
    this.dungeonController.advanceToNextLayer(offerBlessing);
  }

  private settleRun(reason: RunEndReason): boolean {
    return this.dungeonController.settleRun(reason);
  }

  private handleEliteSpawnedEffect(elite: EnemyEntity): void {
    this.dungeonController.handleEliteSpawnedEffect(elite);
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
    this.dungeonController.handleEnemyDefeatedMeta(enemyDefId, meta);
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

  private creditEmberCharcoal(amount: number): void {
    if (amount <= 0) return;
    this.saveData.emberCharcoal += amount;
    this.runState.emberCharcoalGained += amount;
    this.saveManager.markDirty();
    this.markSnapshotDirty();
  }

  private handleCookStarted(recipe: RecipeDef): void {
    this.kitchenController.handleCookStarted(recipe);
  }

  private handleDishCooked(
    recipe: RecipeDef,
    batchQty: number = 1,
    bonusProc: boolean = false,
  ): void {
    this.kitchenController.handleDishCooked(recipe, batchQty, bonusProc);
  }

  private handleDishSeasoned(_seasonedCount: number, _remainingBags: number): void {
    this.kitchenController.handleDishSeasoned(_seasonedCount, _remainingBags);
  }

  private handleDishServed(
    recipe: RecipeDef,
    goldEarned: number,
    seasoned: boolean = false,
    featured: boolean = false,
    isVip: boolean = false,
    vipSpiceGift: number = 0,
  ): void {
    this.kitchenController.handleDishServed(
      recipe,
      goldEarned,
      seasoned,
      featured,
      isVip,
      vipSpiceGift,
    );
  }

  private syncGourmetCriticVisit(): void {
    this.kitchenController.syncGourmetCriticVisit();
  }

  private getGourmetCriticSnapshot(): GourmetCriticSnapshot {
    if (this.kitchenCacheDirty) {
      this.refreshKitchenCacheIfDirty();
    }
    if (this.gourmetCriticDirty || !this.cachedGourmetCritic) {
      this.gourmetCriticDirty = false;
      this.cachedGourmetCritic = buildGourmetCriticSnapshot(
        this.saveData,
        this.effectiveStats.dishPriceMult,
        this.criticCelebrateTimerSec,
      );
    }
    return this.cachedGourmetCritic;
  }

  private getLayerDamageMult(): number {
    return computeLayerMoraleDamageMult(
      this.runState?.layerIndex ?? 1,
      this.effectiveStats?.goldenHourLevel ?? 0,
    );
  }

  private rollFeaturedRecipe(): void {
    this.kitchenController.rollFeaturedRecipe();
  }

  private ensureValidSaveSelections(persistChanges = true): void {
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
    const milestoneChecks: readonly [AchievementId, boolean][] = [
      [
        'grand_reunion_feast',
        this.saveData.endingSeen && BIOMES.every((b) => this.saveData.clearedBiomes.includes(b.id)),
      ],
      [
        'curio_grand_curator',
        areAllTrophiesCollected(Object.keys(this.saveData.collectedTrophies)),
      ],
      ['culinary_mastery_legend', areAllRecipesMaxMastered(this.saveData.recipeCookCounts)],
      ['critic_legend', this.saveData.criticReviewsCompleted >= CRITIC_LEGEND_REQUIRED_REVIEWS],
      ['weapon_mastery_legend', areAllWeaponsMaxMastered(this.saveData.weaponKillCounts)],
      ['weapon_refinement_first', hasAnyRefinedWeapon(this.saveData.refinedWeapons)],
      ['weapon_refinement_legend', areAllWeaponsRefined(this.saveData.refinedWeapons)],
    ];
    for (const [achId, earned] of milestoneChecks) {
      if (earned && !this.saveData.unlockedAchievements.includes(achId)) {
        this.saveData.unlockedAchievements.push(achId);
        unlocksChanged = true;
      }
    }
    if (unlocksChanged && persistChanges) {
      this.saveManager.save(this.saveData);
    }

    if (
      !RECIPES_BY_ID.has(this.saveData.selectedRecipeId) ||
      !this.saveData.unlockedRecipes.includes(this.saveData.selectedRecipeId)
    ) {
      this.saveData.selectedRecipeId = getHighestUnlockedRecipeId(this.saveData.unlockedRecipes);
    }
    if (
      !BIOMES_BY_ID.has(this.saveData.selectedBiomeId) ||
      !this.saveData.unlockedBiomes.includes(this.saveData.selectedBiomeId)
    ) {
      this.saveData.selectedBiomeId = this.saveData.unlockedBiomes[0] ?? 'fungal_foyer';
    }
    const totalCarried = getTotalCookedCount(this.saveData.carriedDishes);
    if (this.saveData.seasonedDishCount > totalCarried) {
      this.saveData.seasonedDishCount = totalCarried;
    }
    if (!this.featuredRecipeId || !this.saveData.unlockedRecipes.includes(this.featuredRecipeId)) {
      this.rollFeaturedRecipe();
    }
    this.kitchenCacheDirty = true;
    this.invalidateDerivedCaches('all');
  }

  private refreshKitchenCacheIfDirty(): void {
    if (!this.kitchenCacheDirty) return;
    this.kitchenCacheDirty = false;
    this.reunionFeastDirty = true;
    this.gourmetCriticDirty = true;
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
    this.cachedTotalPotDishes = getTotalCookedCount(this.saveData.cookedDishes);
    this.cachedTotalCarriedDishes = getTotalCookedCount(this.saveData.carriedDishes);
    this.cachedTotalCookedDishes = this.cachedTotalPotDishes + this.cachedTotalCarriedDishes;
    const potStack: string[] = [];
    for (const [rid, qty] of Object.entries(this.saveData.cookedDishes)) {
      const n = Math.min(6 - potStack.length, Math.max(0, qty));
      for (let i = 0; i < n; i += 1) {
        potStack.push(rid);
      }
      if (potStack.length >= 6) break;
    }
    this.cachedPotDishStack = potStack;

    const bestCarried = pickBestDishToServe(this.saveData.carriedDishes, this.featuredRecipeId);
    this.cachedBestCarriedId = bestCarried?.id ?? null;
    this.cachedBestCarriedIcon = bestCarried?.visual.icon ?? null;
    const stack: string[] = [];
    for (const [rid, qty] of Object.entries(this.saveData.carriedDishes)) {
      const n = Math.min(MAX_CARRIED_DISH_STACK_DISPLAY - stack.length, Math.max(0, qty));
      for (let i = 0; i < n; i += 1) {
        stack.push(rid);
      }
      if (stack.length >= MAX_CARRIED_DISH_STACK_DISPLAY) break;
    }
    this.cachedCarriedDishStack = stack;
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
        if (!isKitchenRushUnlocked(this.saveData.skillLevels)) {
          this.showNotice('🔒 在技能树下方解锁「烈焰旺火灶」后，即可在大锅处开启旺火与添炭！');
          break;
        }
        if (!this.activateHarvestRush()) {
          this.sound.play('ui_click', { pitchScale: 0.85 });
          this.showNotice('🔥 炽焰炭晶不足！前往地牢击败精英或开启炭晶宝箱获取');
        }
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
      isKitchenRushUnlocked(this.saveData.skillLevels),
    );
  }

  private showLayerBanner(text: string): void {
    this.layerBannerSeq += 1;
    this.layerBanner = { id: this.layerBannerSeq, text };
    this.layerBannerTimerSec = 2.0;
    this.markSnapshotDirty();
  }

  private showNotice(text: string, durationSec: number = 2.8): void {
    this.uiNoticeSeq += 1;
    this.uiNotice = { id: this.uiNoticeSeq, text };
    this.uiNoticeTimerSec = durationSec;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private loadSceneLayout(
    layout: SceneLayout,
    spawnOverride?: { readonly x: number; readonly y: number },
  ): void {
    this.activeLayout = layout;
    this.kitchenWalkTarget = null;
    this.movementSystem.placeAtSpawn(layout, spawnOverride);
    const player = this.movementSystem.getPlayerState();
    this.renderer.camera.snapTo(player.x, player.y, layout.width, layout.height);
  }

  private isPressureLidActive(recipeId: string = this.saveData.selectedRecipeId): boolean {
    if (this.effectiveStats.pressureLidLevel <= 0) return false;
    const recipe = RECIPES_BY_ID.get(recipeId);
    if (!recipe || recipe.ingredients.length === 0) return false;
    let maxServings = Number.POSITIVE_INFINITY;
    for (const req of recipe.ingredients) {
      if (req.quantity <= 0) continue;
      const owned = this.saveData.inventory[req.ingredientId] ?? 0;
      maxServings = Math.min(maxServings, Math.floor(owned / req.quantity));
    }
    return Number.isFinite(maxServings) && maxServings >= 5;
  }

  private getEffectiveKitchenSpeeds(recipeId?: string): {
    cookSpeedMult: number;
    serveSpeedMult: number;
  } {
    let cookBonus = 0;
    let serveBonus = 0;
    if (this.isPressureLidActive(recipeId)) {
      cookBonus +=
        this.effectiveStats.pressureLidLevel * SKILL_MECHANIC_CONSTANTS.pressureLidBonusPerLevel;
    }
    if (this.saveData.criticReputationDishesRemaining > 0) {
      cookBonus += 0.3;
      serveBonus += 0.3;
    }
    const baseCookSpeedMult = this.effectiveStats.cookSpeedMult + cookBonus;
    const cookSpeedMult =
      this.harvestRushRemainingSec > 0
        ? baseCookSpeedMult * EMBER_CHARCOAL_CONFIG.rushCookingSpeedMult
        : baseCookSpeedMult;
    return {
      cookSpeedMult,
      serveSpeedMult: this.effectiveStats.serveSpeedMult + serveBonus,
    };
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

    const isRoguelite = this.sceneMachine.state === 'roguelite';
    const rlAuto = this.rogueliteController.autoModuleSystem;
    const renderDamage = isRoguelite
      ? this.rogueliteController.getComputedStats().finalDamage
      : this.effectiveStats.damage;
    const cleaverTier: 0 | 1 | 2 | 3 =
      renderDamage >= 90 ? 3 : renderDamage >= 45 ? 2 : renderDamage >= 22 ? 1 : 0;

    this.renderer.render({
      scene: this.sceneMachine.state,
      layout: this.activeLayout,
      player,
      attackArcDeg: combat.attackArcDeg,
      attackRange: combat.attackRange,
      weaponHitGeometry: this.combatSystem.playerHitGeometry,
      playerHpRatio: hpRatio,
      timeRemainingSec: isRoguelite
        ? this.rogueliteController.getWaveTimeRemainingSec()
        : this.runState.timeRemainingSec,
      playerInvulnerableSec: hp.invulnerableTimerSec,
      playerDamageInvulnerableSec: hp.damageInvulnerableTimerSec,
      playerHitFlashSec: hp.hitFlashTimerSec,
      playerShieldCharges: isRoguelite
        ? this.rogueliteController.getShieldHp() > 0
          ? 1
          : 0
        : this.runState.shieldCharges,
      adrenalineRemainingSec: isRoguelite ? 0 : this.combatSystem.getAdrenalineRemainingSec(),
      feverRemainingSec: isRoguelite ? 0 : this.combatSystem.getFeverRemainingSec(),
      attackCooldownRatio: cooldownRatio,
      cleaverTier,
      equippedWeaponId: isRoguelite
        ? (getRogueliteWeaponDef(this.rogueliteController.getLockedWeaponId()).mainlineWeaponId ??
          DEFAULT_WEAPON_ID)
        : this.saveData.equippedWeaponId,
      rogueliteWeaponId: isRoguelite ? this.rogueliteController.getLockedWeaponId() : undefined,
      equippedWeaponRefined: isRoguelite
        ? false
        : (this.saveData.refinedWeapons[this.saveData.equippedWeaponId] ?? 0) > 0,
      enemies: this.combatSystem.enemies,
      enemyProjectiles: this.combatSystem.enemyProjectiles,
      traps: this.combatSystem.traps,
      lootDrops: this.combatSystem.lootDrops,
      chests: this.combatSystem.chests,
      curios: this.combatSystem.curios,
      scrolls: this.combatSystem.scrolls,
      seasoningBags: this.combatSystem.seasoningBags,
      emberCharcoalDrops: this.combatSystem.emberCharcoalDrops,
      descentPortal: this.combatSystem.descentPortal,
      doorsLocked: isRoguelite ? false : this.areRoomDoorsLocked(),
      sealedRoomIds: isRoguelite ? [] : this.getSealedRoomIds(),
      roomLockRemainingEnemies:
        !isRoguelite && this.currentRoomId !== 'hub' ? this.combatSystem.enemies.length : 0,
      slashEffects: this.combatSystem.slashEffects,
      rollingPins: isRoguelite ? rlAuto.rollingPins : this.combatSystem.rollingPins,
      lightningBolts: isRoguelite ? rlAuto.lightningBolts : this.combatSystem.lightningBolts,
      thrownHammers: isRoguelite ? rlAuto.thrownHammers : this.combatSystem.thrownHammers,
      hammerSlams: isRoguelite ? rlAuto.hammerSlams : this.combatSystem.hammerSlams,
      orbitingSpatulas: isRoguelite
        ? rlAuto.getOrbitingSpatulas(
            player.x,
            player.y,
            this.rogueliteController.getEquippedModules(),
          )
        : this.combatSystem.getOrbitingSpatulas(
            player.x,
            player.y,
            this.effectiveStats.unlockedSignatureSkills,
            this.effectiveStats.signatureMasteryLevel,
            this.effectiveStats.spatulaStormLevel,
          ),
      rogueliteHighContrastBullets: isRoguelite,
      rogueliteSummons: isRoguelite ? rlAuto.goblinSummons : undefined,
      rogueliteProjectiles: isRoguelite ? rlAuto.friendlyProjectiles : undefined,
      rogueliteBossRewardChest: isRoguelite ? this.rogueliteController.getBossRewardChest() : null,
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
        potDishCount: this.cachedTotalPotDishes,
        potDishStack: this.cachedPotDishStack,
        carriedDishCount: this.cachedTotalCarriedDishes,
        seasoningUnlocked: this.effectiveStats.seasoningUnlocked,
        seasoningBags: this.saveData.seasoningBags,
        seasonedDishCount: Math.min(
          this.cachedTotalCarriedDishes,
          Math.max(0, this.saveData.seasonedDishCount),
        ),
        seasoningMult: getSeasoningMultiplier(this.effectiveStats.masterSpiceLevel),
        carriedDishId: this.cachedBestCarriedId,
        carriedDishIcon: this.cachedBestCarriedIcon,
        carriedDishStack: this.cachedCarriedDishStack,
        goblinCookCount: this.effectiveStats.goblinCookCount,
        goblinServerCount: this.effectiveStats.goblinServerCount,
        claimableQuestCount: this.progressionSystem.countClaimable(this.saveData.activeQuests),
        collectedTrophyIds: Object.keys(this.saveData.collectedTrophies),
        gourmetCritic: this.getGourmetCriticSnapshot(),
        customers: this.cookingSystem.getCustomers(),
        departingCustomers: this.cookingSystem.getDepartingCustomers(),
        flyingDishes: this.cookingSystem.getFlyingDishes(),
        flyingIngredients: this.cookingSystem.getFlyingIngredients(),
        waiters: this.cookingSystem.getWaiters(),
        harvestRushActive: this.harvestRushRemainingSec > 0,
        harvestRushSurge:
          this.harvestRushSurgeSec > 0 ? Math.min(1, this.harvestRushSurgeSec / 0.75) : 0,
        rushUnlocked: isKitchenRushUnlocked(this.saveData.skillLevels),
        emberCharcoal: this.saveData.emberCharcoal,
      },
      nearbyInteractable: this.movementSystem.getNearbyInteractable(),
      walkTarget: this.kitchenWalkTarget
        ? { x: this.kitchenWalkTarget.x, y: this.kitchenWalkTarget.y }
        : null,
      showCursorReticle,
      isTouchDevice: this.input.isTouchDevice(),
      interactPromptLabel: (() => {
        const nearby = this.movementSystem.getNearbyInteractable();
        const isGamepad = this.input.getLastInputKind() === 'gamepad';
        const isTouch = this.input.isTouchDevice();
        if (nearby?.kind === 'cauldron' && isKitchenRushUnlocked(this.saveData.skillLevels)) {
          const actionText =
            this.saveData.emberCharcoal <= 0
              ? '需炭晶'
              : this.harvestRushRemainingSec > 0
                ? '添炭'
                : '开启旺火';
          if (isGamepad) {
            return `[${getGamepadGlyphs(this.input.getGamepadLayout()).confirm}] ${actionText}`;
          }
          if (isTouch) {
            return this.saveData.emberCharcoal <= 0 ? '🔥 需炭晶' : `👆 点击${actionText}`;
          }
          return `[E] ${actionText}`;
        }
        return isGamepad
          ? `[${getGamepadGlyphs(this.input.getGamepadLayout()).confirm}] 交互`
          : undefined;
      })(),
      highContrastOverlay:
        this.saveData.settings.highContrastOverlay || isFeatureEnabled('highContrastOverlay'),
      hitFlashEnabled: this.saveData.settings.hitFlashEnabled,
      reducedPlayerVfx: this.saveData.settings.reducedPlayerVfx,
      compactDamageNumbers: this.saveData.settings.compactDamageNumbers,
      elapsedSec: this.elapsedSec,
    });
  }

  private markSnapshotDirty(): void {
    this.snapshotDirty = true;
  }

  /** Flushes dirty snapshot state synchronously for unit tests asserting store notifications. */
  flushSnapshotForTest(): void {
    this.flushSnapshotNow();
  }

  private flushSnapshotNow(): void {
    this.snapshotDirty = false;
    const hasSubscribers =
      this.snapshotListeners.size > 0 ||
      this.storeListeners.any.size > 0 ||
      this.storeListeners.hot.size > 0 ||
      this.storeListeners.cold.size > 0;
    if (!hasSubscribers) {
      this.publishedLayeredSnapshot = null;
      return;
    }

    const prev = this.publishedLayeredSnapshot;
    const next = this.getLayeredSnapshot();
    this.publishedLayeredSnapshot = next;

    const hotChanged = prev === null || next.hot !== prev.hot;
    const coldChanged = prev === null || next.cold !== prev.cold;
    if (!hotChanged && !coldChanged) {
      return;
    }

    if (hotChanged) {
      for (const listener of this.storeListeners.hot) {
        listener();
      }
    }
    if (coldChanged) {
      for (const listener of this.storeListeners.cold) {
        listener();
      }
    }
    for (const listener of this.storeListeners.any) {
      listener();
    }
    for (const listener of this.snapshotListeners) {
      listener(next.full);
    }
  }
}
