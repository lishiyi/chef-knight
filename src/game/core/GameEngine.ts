import {
  FIXED_TIMESTEP_SEC,
  INITIAL_RUN_DURATION_SEC,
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
  BIOMES,
  BIOMES_BY_ID,
  INGREDIENTS_BY_ID,
  RECIPES,
  RECIPES_BY_ID,
  SKILL_NODES_BY_ID,
  validateGameData,
  type BiomeId,
  type ControlMode,
  type CurrencyType,
  type DataValidationResult,
  type RecipeDef,
  type SignatureSkillId,
} from '@/data';
import { CanvasRenderer } from '@/game/render';
import {
  canAffordRecipe,
  CombatSystem,
  CookingSystem,
  distancePointToRect,
  getHighestUnlockedRecipeId,
  getTotalCookedCount,
  MovementSystem,
  pickBestDishToServe,
  ProgressionSystem,
  SpawnSystem,
  type IGameSystem,
} from '@/game/systems';
import {
  EventBus,
  type GameSceneState,
  type RunEndReason,
} from './EventBus';
import { InputManager } from './InputManager';
import { SaveManager, type SaveData } from './SaveManager';
import {
  getDungeonLayout,
  getKitchenLayout,
  type InteractableZone,
  type SceneLayout,
} from './SceneLayout';
import type {
  ActiveModalKind,
  ReadonlyGameSnapshot,
  RunSummarySnapshot,
  UiNoticeSnapshot,
} from './Snapshot';
import { StateMachine } from './StateMachine';

interface RunRuntimeState {
  active: boolean;
  settled: boolean;
  biomeId: BiomeId;
  layerIndex: 1 | 2 | 3 | 4;
  durationSec: number;
  timeRemainingSec: number;
  enemiesDefeated: number;
  layerKills: number;
  bigChestSpawned: boolean;
  greenGemsCollected: number;
  collectedIngredients: Record<string, number>;
  unlockedRecipeIds: string[];
  activeTimers: Map<string, number>;
  activeBuffs: Map<string, number>;
}

function createCleanRunState(biomeId: BiomeId = 'fungal_foyer'): RunRuntimeState {
  return {
    active: false,
    settled: false,
    biomeId,
    layerIndex: 1,
    durationSec: INITIAL_RUN_DURATION_SEC,
    timeRemainingSec: INITIAL_RUN_DURATION_SEC,
    enemiesDefeated: 0,
    layerKills: 0,
    bigChestSpawned: false,
    greenGemsCollected: 0,
    collectedIngredients: {},
    unlockedRecipeIds: [],
    activeTimers: new Map(),
    activeBuffs: new Map(),
  };
}

type SnapshotListener = (snapshot: ReadonlyGameSnapshot) => void;

/**
 * Pure TypeScript simulation kernel (zero React dependencies).
 * Owns the fixed-timestep loop, timeScale, InputManager, EventBus, scene StateMachine,
 * SaveManager, CombatSystem, SpawnSystem, CookingSystem, ProgressionSystem,
 * concurrency-safe `settleRun()`, and single reset entry `resetRun()`.
 */
export class GameEngine {
  readonly eventBus = new EventBus();
  readonly input = new InputManager();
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
  private runState: RunRuntimeState = createCleanRunState();
  private activeLayout: SceneLayout = getKitchenLayout();
  private lastRunSummary: RunSummarySnapshot | null = null;
  private activeModal: ActiveModalKind = 'none';
  private uiNotice: UiNoticeSnapshot | null = null;
  private uiNoticeTimerSec = 0;
  private uiNoticeSeq = 0;

  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private godMode = false;
  private oneHitKill = false;
  private timerFrozen = false;
  private timeScale: TimeScaleOption = 1;
  private moveSpeedMult = 1;
  private elapsedSec = 0;
  private accumulatorSec = 0;
  private lastTimestampMs = 0;
  private fps = 60;
  private fpsFrameCount = 0;
  private fpsWindowMs = 0;
  private runResetCount = 0;
  private snapshotDirty = true;
  private snapshotNotifyTimerSec = 0;

  private unsubscribeFlags: (() => void) | null = null;

  constructor(saveManager: SaveManager = new SaveManager()) {
    this.saveManager = saveManager;
    this.dataValidation = validateGameData();
    this.saveData = this.saveManager.load();
    this.ensureValidSelectedRecipe();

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
          this.loadSceneLayout(getKitchenLayout());
        },
      })
      .register('kitchen', {
        onEnter: () => {
          this.activeModal = 'none';
          this.input.clearAll();
          this.loadSceneLayout(getKitchenLayout());
        },
      })
      .register('dungeon', {
        onEnter: () => {
          this.activeModal = 'none';
          this.input.clearAll();
          this.loadSceneLayout(getDungeonLayout(this.runState.biomeId));
          this.populateCurrentLayerObjects();
          this.eventBus.emit('run:started', {
            biomeId: this.runState.biomeId,
            durationSec: this.runState.durationSec,
          });
        },
      })
      .register('result', {
        onEnter: () => {
          this.activeModal = 'none';
          this.input.clearAll();
        },
      });

    for (const system of this.systems) {
      system.init(this.eventBus);
    }

    this.bindGlobalProgressionEvents();
    this.loadSceneLayout(getKitchenLayout());
  }

  attachCanvas(canvas: HTMLCanvasElement): void {
    this.renderer.attach(canvas);
    this.input.attach(canvas);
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
    this.unsubscribeFlags?.();
    this.unsubscribeFlags = null;
  }

  destroy(): void {
    this.stop();
    this.resetRun();
    for (const system of this.systems) {
      system.dispose();
    }
    this.input.detach();
    this.eventBus.clearAll();
    this.snapshotListeners.clear();
    this.renderer.detach();
  }

  /**
   * Single canonical reset entry point (Section 3 Architecture Rule).
   * Thoroughly clears enemies, loot drops, chests, scrolls, descent portals,
   * slash arcs, floating text, timers, buffs, and run-scoped EventBus listeners.
   */
  resetRun(nextBiomeId: BiomeId = this.runState.biomeId): void {
    this.runState.activeTimers.clear();
    this.runState.activeBuffs.clear();
    this.eventBus.clearScope('run');
    this.renderer.effects.clear();

    for (const system of this.systems) {
      system.resetRun();
    }

    const inDungeon = this.sceneMachine.state === 'dungeon';
    this.runState = createCleanRunState(nextBiomeId);
    this.runState.active = inDungeon;
    this.activeModal = 'none';
    this.uiNotice = null;
    this.uiNoticeTimerSec = 0;
    this.accumulatorSec = 0;
    this.runResetCount += 1;

    const layout = inDungeon
      ? getDungeonLayout(nextBiomeId)
      : getKitchenLayout();
    this.loadSceneLayout(layout);
    if (inDungeon) {
      this.populateCurrentLayerObjects();
    }

    this.eventBus.emit('run:reset', { runCount: this.runResetCount });
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  // --- Scene & Command API (used by React UI & DebugPanel) ---

  goToScene(target: GameSceneState): boolean {
    if (target === 'dungeon') {
      this.resetRun(this.runState.biomeId);
      this.runState.active = true;
    } else if (this.sceneMachine.state === 'dungeon' && target === 'kitchen') {
      this.runState.active = false;
      this.combatSystem.resetRun();
      this.spawnSystem.resetRun();
      this.renderer.effects.clear();
    }

    const transitioned = this.sceneMachine.transition(target, this);
    if (transitioned) {
      this.flushSnapshotNow();
    }
    return transitioned;
  }

  openModal(modal: ActiveModalKind): void {
    if (this.activeModal === modal) {
      return;
    }
    this.activeModal = modal;
    if (modal !== 'none') {
      this.input.clearAll();
    }
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  /** Selects an unlocked recipe for the cauldron (never cancels an in-progress boil). */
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
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  /** Unlocks a recipe and auto-selects it if its tier exceeds the currently selected recipe. */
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
      this.saveManager.save(this.saveData);
      this.eventBus.emit('scroll:unlocked', { recipeId: def.id });
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return true;
    }
    return false;
  }

  /** Atomically claims a completed Red Gem quest and refreshes its slot. */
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
    const result = this.cookingSystem.tryStartCooking({
      recipeId: this.saveData.selectedRecipeId,
      unlockedRecipes: this.saveData.unlockedRecipes,
      inventory: this.saveData.inventory,
      cookSpeedMult: 1,
      onCookStarted: (recipe) => this.handleCookStarted(recipe),
    });
    if (result.started) {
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

  triggerServeNow(): boolean {
    if (this.sceneMachine.state !== 'kitchen') {
      return false;
    }
    const result = this.cookingSystem.tryServeOne({
      cookedDishes: this.saveData.cookedDishes,
      dishPriceMult: 1,
      onDishServed: (recipe, gold) => this.handleDishServed(recipe, gold),
    });
    if (result.served) {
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

  // --- Debug & Test Commands ---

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

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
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
    return this.settleRun('timeout');
  }

  skipToNextLayer(): boolean {
    if (this.sceneMachine.state !== 'dungeon' || this.runState.settled) {
      return false;
    }
    if (this.runState.layerIndex < 4) {
      this.advanceToNextLayer();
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
      callbacks: {
        onEnemyDefeated: () => {
          this.runState.enemiesDefeated += 1;
          this.runState.layerKills += 1;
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

  healPlayerFull(): void {
    this.combatSystem.healPlayerFull();
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  spawnDebugEnemy(
    enemyId: string,
    overridePos?: { readonly x: number; readonly y: number },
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
    });
    if (spawned) {
      this.markSnapshotDirty();
      this.flushSnapshotNow();
      return true;
    }
    return false;
  }

  grantDebugIngredient(ingredientId: string, quantity: number): boolean {
    if (!INGREDIENTS_BY_ID.has(ingredientId) || quantity <= 0) {
      return false;
    }
    this.creditIngredient(ingredientId, quantity);
    this.flushSnapshotNow();
    return true;
  }

  unlockAllBiome1Recipes(): void {
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') {
        this.unlockRecipe(recipe.id);
      }
    }
    this.showNotice('📖 已解锁菌菇前厅全部菜谱，大锅已自动切换至最高阶配方！');
  }

  setControlMode(mode: ControlMode): void {
    this.saveData.settings.controlMode = mode;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setAutoAttack(enabled: boolean): void {
    this.saveData.settings.autoAttack = enabled;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  setMuted(muted: boolean): void {
    this.saveData.settings.muted = muted;
    this.saveManager.save(this.saveData);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  toggleFeatureFlag(key: FeatureFlagKey, enabled: boolean): void {
    setFeatureFlag(key, enabled);
  }

  clearSave(): void {
    this.resetRun('fungal_foyer');
    this.cookingSystem.resetAllForSaveClear();
    this.saveData = this.saveManager.clear();
    this.ensureValidSelectedRecipe();
    this.lastRunSummary = null;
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

  /** Deterministic single-tick step exposed for automated tests. */
  stepSimulationForTest(dtSec: number): void {
    this.fixedUpdate(dtSec);
  }

  /**
   * Test hook for Phase 5 #3: verifies exact settlement priority
   * (`biome_cleared > timeout > player_ko`) when multiple end conditions co-occur on one frame.
   */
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

  // --- Snapshot Subscription ---

  subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  getSnapshot(): ReadonlyGameSnapshot {
    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    const layer = biome?.layers[this.runState.layerIndex - 1];
    const player = this.movementSystem.getPlayerState();
    const nearby = this.movementSystem.getNearbyInteractable();
    const hp = this.combatSystem.playerHealth;
    const combat = this.combatSystem.playerCombat;
    const activeCook = this.cookingSystem.getActiveCook();
    const selectedRecipe = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);

    const unlockedSignatureSkills: SignatureSkillId[] = [];
    for (const [nodeId, level] of Object.entries(this.saveData.skillLevels)) {
      if (level <= 0) continue;
      const node = SKILL_NODES_BY_ID.get(nodeId);
      if (
        node?.effect.stat === 'unlock_signature_skill' &&
        node.effect.signatureSkillId
      ) {
        unlockedSignatureSkills.push(node.effect.signatureSkillId);
      }
    }

    const aimDeg = Math.round(((player.aimAngleRad * 180) / Math.PI + 360) % 360);
    const cooldownRatio =
      combat.attackCooldownSec > 0
        ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
        : 0;

    const hasExistingSaveProgress =
      this.saveData.totalRunsCompleted > 0 ||
      this.saveData.currencies.gold > 0 ||
      this.saveData.currencies.greenGems > 0 ||
      this.saveData.currencies.redGems > 0 ||
      Object.values(this.saveData.inventory).some((q) => q > 0) ||
      Object.values(this.saveData.cookedDishes).some((q) => q > 0);

    return {
      scene: this.sceneMachine.state,
      activeModal: this.activeModal,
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
      currencies: { ...this.saveData.currencies },
      inventory: { ...this.saveData.inventory },
      cookedDishes: { ...this.saveData.cookedDishes },
      unlockedBiomes: [...this.saveData.unlockedBiomes],
      clearedBiomes: [...this.saveData.clearedBiomes],
      unlockedRecipes: [...this.saveData.unlockedRecipes],
      unlockedSignatureSkills,
      skillLevels: { ...this.saveData.skillLevels },
      activeQuests: this.saveData.activeQuests.map((q) => ({ ...q })),
      claimableQuestCount: this.progressionSystem.countClaimable(
        this.saveData.activeQuests,
      ),
      hasExistingSaveProgress,
      totalRunsCompleted: this.saveData.totalRunsCompleted,
      unlockedAchievements: [...this.saveData.unlockedAchievements],
      controlMode: this.saveData.settings.controlMode,
      autoAttack: this.saveData.settings.autoAttack,
      muted: this.saveData.settings.muted,
      run: {
        active: this.runState.active,
        biomeId: this.runState.biomeId,
        layerIndex: this.runState.layerIndex,
        timeRemainingSec: Math.max(0, this.runState.timeRemainingSec),
        durationSec: this.runState.durationSec,
        playerHp: Math.ceil(hp.current),
        playerMaxHp: hp.max,
        enemiesDefeated: this.runState.enemiesDefeated,
        layerKills: this.runState.layerKills,
        layerKillTarget: layer?.clearKillTarget ?? 10,
        layerPortalOpen: this.combatSystem.descentPortal !== null,
        bigChestSpawned: this.runState.bigChestSpawned,
        greenGemsCollected: this.runState.greenGemsCollected,
        collectedIngredients: { ...this.runState.collectedIngredients },
        unlockedRecipeIds: [...this.runState.unlockedRecipeIds],
      },
      lastRunSummary: this.lastRunSummary,
      cooking: {
        activeRecipeId: this.saveData.selectedRecipeId,
        cookingRecipeId: activeCook?.recipeId ?? null,
        isCooking: activeCook !== null,
        progressRatio: this.cookingSystem.getProgressRatio(),
        canAffordActiveRecipe: selectedRecipe
          ? canAffordRecipe(selectedRecipe, this.saveData.inventory)
          : false,
        totalCookedDishes: getTotalCookedCount(this.saveData.cookedDishes),
        goblinCookCount: this.saveData.skillLevels['bottom_goblin_cook'] ?? 0,
        goblinServerCount: this.saveData.skillLevels['bottom_goblin_server'] ?? 0,
        queuedCustomers: this.cookingSystem.getCustomers().length,
      },
      featureFlags: getFeatureFlags(),
      diagnostics: {
        fps: this.fps,
        timeScale: this.timeScale,
        paused: this.paused,
        godMode: this.godMode,
        oneHitKill: this.oneHitKill,
        timerFrozen: this.timerFrozen,
        entityCount:
          1 +
          this.combatSystem.enemies.length +
          this.combatSystem.lootDrops.length +
          this.combatSystem.chests.length +
          this.combatSystem.scrolls.length +
          (this.sceneMachine.state === 'kitchen'
            ? this.cookingSystem.getCustomers().length
            : 0),
        enemyCount: this.combatSystem.enemies.length,
        lootDropCount: this.combatSystem.lootDrops.length,
        chestCount: this.combatSystem.chests.filter((c) => !c.opened).length,
        scrollCount: this.combatSystem.scrolls.length,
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
      this.accumulatorSec += clampedDeltaSec * this.timeScale;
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
    this.renderer.effects.update(dtSec);

    if (this.uiNoticeTimerSec > 0) {
      this.uiNoticeTimerSec -= dtSec;
      if (this.uiNoticeTimerSec <= 0) {
        this.uiNotice = null;
        this.uiNoticeTimerSec = 0;
        this.markSnapshotDirty();
      }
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

      this.movementSystem.stepMovement({
        dtSec,
        layout: this.activeLayout,
        input: this.input,
        camera: this.renderer.camera,
        controlMode: this.saveData.settings.controlMode,
        moveSpeedMult: this.moveSpeedMult,
      });

      const currPlayer = this.movementSystem.getPlayerState();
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
          this.triggerInteractable(clickedZone);
          clickedHotspot = true;
        }
      }

      const primaryAttackInput = this.input.consumePrimaryAttackActive();
      if (
        !clickedHotspot &&
        this.sceneMachine.state === 'dungeon' &&
        !this.runState.settled
      ) {
        // 1) Tick 30s countdown timer
        let timedOut = false;
        if (!this.timerFrozen) {
          this.runState.timeRemainingSec = Math.max(
            0,
            this.runState.timeRemainingSec - dtSec,
          );
          this.markSnapshotDirty();
          if (this.runState.timeRemainingSec <= 0) {
            timedOut = true;
          }
        }

        // 2) Enemy spawning
        this.spawnSystem.stepSpawning({
          dtSec,
          biomeId: this.runState.biomeId,
          layerIndex: this.runState.layerIndex,
          layout: this.activeLayout,
          playerX: currPlayer.x,
          playerY: currPlayer.y,
          enemies: this.combatSystem.enemies,
        });

        // 3) Combat, drops, chests, scrolls & portal
        const attackRequested =
          primaryAttackInput || this.saveData.settings.autoAttack;

        const stepResult = this.combatSystem.stepCombat({
          dtSec,
          layout: this.activeLayout,
          player: currPlayer,
          attackRequested,
          biomeId: this.runState.biomeId,
          godMode: this.godMode,
          oneHitKill: this.oneHitKill,
          callbacks: {
            onEnemyDefeated: () => {
              this.runState.enemiesDefeated += 1;
              this.runState.layerKills += 1;
              this.checkLayerObjectiveProgress();
            },
            onLootPicked: (ingredientId, quantity) => {
              this.creditIngredient(ingredientId, quantity);
            },
            onChestOpened: (chest) => {
              this.creditGreenGems(chest.greenGems);
            },
            onScrollCollected: (recipeId) => {
              if (this.unlockRecipe(recipeId)) {
                this.runState.unlockedRecipeIds.push(recipeId);
              }
            },
            onSpawnerEmitChild: (parent) => {
              const layer = BIOMES_BY_ID.get(this.runState.biomeId)?.layers[
                this.runState.layerIndex - 1
              ];
              if (
                layer &&
                this.combatSystem.enemies.length < layer.maxConcurrentEnemies
              ) {
                this.spawnSystem.spawnSpecificEnemy({
                  enemyId: 'mushroom',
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
            onFloatingText: (x, y, text, color) => {
              this.renderer.effects.spawnFloatingText({ x, y, text, color });
            },
          },
        });

        if (stepResult.changed) {
          this.markSnapshotDirty();
        }

        // 4) Atomic same-frame settlement priority: biome_cleared > timeout > player_ko
        if (stepResult.openedBigChest) {
          this.settleRun('biome_cleared');
        } else if (timedOut) {
          this.settleRun('timeout');
        } else if (stepResult.playerDefeated) {
          this.settleRun('player_ko');
        } else if (stepResult.enteredDescentPortal) {
          this.advanceToNextLayer();
        }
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
      const nearCauldron = cauldronZone
        ? distancePointToRect(player.x, player.y, cauldronZone) <=
          cauldronZone.interactRadius
        : false;
      const nearCounter = counterZone
        ? distancePointToRect(player.x, player.y, counterZone) <=
          counterZone.interactRadius
        : false;

      const kitchenChanged = this.cookingSystem.stepKitchen({
        dtSec,
        nearCauldron,
        nearCounter,
        allowAutoInteract: this.activeModal === 'none',
        selectedRecipeId: this.saveData.selectedRecipeId,
        unlockedRecipes: this.saveData.unlockedRecipes,
        inventory: this.saveData.inventory,
        cookedDishes: this.saveData.cookedDishes,
        cookSpeedMult: 1,
        dishPriceMult: 1,
        callbacks: {
          onCookStarted: (recipe) => this.handleCookStarted(recipe),
          onDishCooked: (recipe) => this.handleDishCooked(recipe),
          onDishServed: (recipe, gold) => this.handleDishServed(recipe, gold),
        },
      });
      if (kitchenChanged) {
        this.markSnapshotDirty();
      }
    }

    for (const system of this.systems) {
      system.update(dtSec);
    }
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
          this.saveManager.save(this.saveData);
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'cooking:completed',
      (e) => {
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'cook_dishes',
            1,
            { recipeId: e.recipeId },
          )
        ) {
          this.saveManager.save(this.saveData);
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
          this.saveManager.save(this.saveData);
          this.markSnapshotDirty();
        }
      },
      'global',
    );

    this.eventBus.on(
      'chest:opened',
      () => {
        if (
          this.progressionSystem.recordMetric(
            this.saveData.activeQuests,
            'open_chests',
            1,
          )
        ) {
          this.saveManager.save(this.saveData);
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
          this.saveManager.save(this.saveData);
          this.markSnapshotDirty();
        }
      },
      'global',
    );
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
      chests: this.combatSystem.chests,
      scrolls: this.combatSystem.scrolls,
    });
  }

  private checkLayerObjectiveProgress(): void {
    const layer = BIOMES_BY_ID.get(this.runState.biomeId)?.layers[
      this.runState.layerIndex - 1
    ];
    if (!layer || this.runState.layerKills < layer.clearKillTarget) {
      return;
    }

    if (this.runState.layerIndex < 4) {
      if (!this.combatSystem.descentPortal) {
        const nextLayer = (this.runState.layerIndex + 1) as 2 | 3 | 4;
        this.combatSystem.descentPortal = this.spawnSystem.createDescentPortal({
          layout: this.activeLayout,
          targetLayer: nextLayer,
        });
        this.showNotice(`🌀 击杀达标！中央传送门已开启，踏入前往第 ${nextLayer} 层`);
      }
    } else if (!this.runState.bigChestSpawned) {
      this.spawnLayer4BigChest();
    }
  }

  private spawnLayer4BigChest(): void {
    this.runState.bigChestSpawned = true;
    this.spawnSystem.spawnBigChest({
      biomeId: this.runState.biomeId,
      layerIndex: this.runState.layerIndex,
      layout: this.activeLayout,
      chests: this.combatSystem.chests,
    });
    this.showNotice('👑 第 4 层通关大宝箱已出现！开启即可通关本生态区域');
  }

  private advanceToNextLayer(): void {
    if (this.runState.layerIndex >= 4) return;
    const nextLayer = (this.runState.layerIndex + 1) as 2 | 3 | 4;
    this.runState.layerIndex = nextLayer;
    this.runState.layerKills = 0;

    this.combatSystem.clearLayerEntities();
    this.spawnSystem.resetForNextLayer();
    this.loadSceneLayout(getDungeonLayout(this.runState.biomeId));
    this.populateCurrentLayerObjects();

    this.eventBus.emit('layer:advanced', {
      biomeId: this.runState.biomeId,
      layerIndex: nextLayer,
    });
    this.showNotice(`⬇️ 已进入第 ${nextLayer}/4 层！`);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  /**
   * Single atomic settlement entry preventing double popups when timeout, KO,
   * and Layer 4 Big Chest co-occur on the same simulation tick.
   */
  private settleRun(reason: RunEndReason): boolean {
    if (this.runState.settled || this.sceneMachine.state !== 'dungeon') {
      return false;
    }
    this.runState.settled = true;
    this.runState.active = false;

    const biome = BIOMES_BY_ID.get(this.runState.biomeId);
    if (reason === 'biome_cleared' && biome) {
      if (!this.saveData.clearedBiomes.includes(biome.id)) {
        this.saveData.clearedBiomes.push(biome.id);
      }
      // Unlock next biome linearly if defined
      const nextBiome = BIOMES.find(
        (b) => b.unlockByClearingBiome === biome.id,
      );
      if (nextBiome && !this.saveData.unlockedBiomes.includes(nextBiome.id)) {
        this.saveData.unlockedBiomes.push(nextBiome.id);
      }
      if (!this.saveData.unlockedAchievements.includes(biome.clearAchievementId)) {
        this.saveData.unlockedAchievements.push(biome.clearAchievementId);
        this.eventBus.emit('achievement:unlocked', {
          achievementId: biome.clearAchievementId,
        });
      }
    }

    this.saveData.totalRunsCompleted += 1;
    this.saveManager.save(this.saveData);

    this.lastRunSummary = {
      biomeId: this.runState.biomeId,
      reachedLayer: this.runState.layerIndex,
      reason,
      enemiesDefeated: this.runState.enemiesDefeated,
      greenGemsCollected: this.runState.greenGemsCollected,
      collectedIngredients: { ...this.runState.collectedIngredients },
      unlockedRecipeIds: [...this.runState.unlockedRecipeIds],
    };

    this.eventBus.emit('run:ended', {
      biomeId: this.runState.biomeId,
      reason,
      reachedLayer: this.runState.layerIndex,
    });

    // Clean up all transient dungeon entities immediately upon entering ResultScreen
    this.combatSystem.resetRun();
    this.spawnSystem.resetRun();
    this.renderer.effects.clear();
    this.eventBus.clearScope('run');

    this.sceneMachine.transition('result', this);
    this.markSnapshotDirty();
    this.flushSnapshotNow();
    return true;
  }

  private creditGreenGems(amount: number): void {
    if (amount <= 0) return;
    this.saveData.currencies.greenGems += amount;
    this.runState.greenGemsCollected += amount;
    this.saveManager.save(this.saveData);
    this.eventBus.emit('currency:changed', {
      currency: 'greenGems',
      delta: amount,
      total: this.saveData.currencies.greenGems,
    });
    this.markSnapshotDirty();
  }

  private handleCookStarted(recipe: RecipeDef): void {
    this.saveManager.save(this.saveData);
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

  private handleDishCooked(recipe: RecipeDef): void {
    this.saveManager.save(this.saveData);
    const cauldron = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_cauldron',
    );
    if (cauldron) {
      this.renderer.effects.spawnFloatingText({
        x: cauldron.x + cauldron.width / 2,
        y: cauldron.y - 18,
        text: `+1 ${recipe.visual.icon} ${recipe.nameZh}`,
        color: '#fef08a',
        durationSec: 0.9,
      });
    }
    this.markSnapshotDirty();
  }

  private handleDishServed(recipe: RecipeDef, goldEarned: number): void {
    this.saveData.currencies.gold += goldEarned;
    this.saveManager.save(this.saveData);
    this.eventBus.emit('currency:changed', {
      currency: 'gold',
      delta: goldEarned,
      total: this.saveData.currencies.gold,
    });
    const counter = this.activeLayout.obstacles.find(
      (o) => o.id === 'station_serving_counter',
    );
    if (counter) {
      this.renderer.effects.spawnFloatingText({
        x: counter.x + counter.width / 2,
        y: counter.y - 16,
        text: `+${goldEarned} 🪙 (${recipe.visual.icon})`,
        color: '#fde047',
        durationSec: 0.95,
      });
    }
    this.markSnapshotDirty();
  }

  private ensureValidSelectedRecipe(): void {
    if (
      !RECIPES_BY_ID.has(this.saveData.selectedRecipeId) ||
      !this.saveData.unlockedRecipes.includes(this.saveData.selectedRecipeId)
    ) {
      this.saveData.selectedRecipeId = getHighestUnlockedRecipeId(
        this.saveData.unlockedRecipes,
      );
    }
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
      this.saveManager.save(this.saveData);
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
        this.goToScene('dungeon');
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
      case 'cauldron':
        this.triggerCookNow();
        break;
      case 'serving_counter':
        this.triggerServeNow();
        break;
    }
  }

  private showNotice(text: string): void {
    this.uiNoticeSeq += 1;
    this.uiNotice = { id: this.uiNoticeSeq, text };
    this.uiNoticeTimerSec = 2.6;
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  private loadSceneLayout(layout: SceneLayout): void {
    this.activeLayout = layout;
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
    const combat = this.combatSystem.playerCombat;
    const hp = this.combatSystem.playerHealth;
    const cooldownRatio =
      combat.attackCooldownSec > 0
        ? Math.max(0, Math.min(1, combat.cooldownRemainingSec / combat.attackCooldownSec))
        : 0;

    const activeCook = this.cookingSystem.getActiveCook();
    const selectedRecipe = RECIPES_BY_ID.get(this.saveData.selectedRecipeId);
    const bestCarried = pickBestDishToServe(this.saveData.cookedDishes);

    this.renderer.render({
      scene: this.sceneMachine.state,
      layout: this.activeLayout,
      player: this.movementSystem.getPlayerState(),
      playerInvulnerableSec: hp.invulnerableTimerSec,
      playerHitFlashSec: hp.hitFlashTimerSec,
      attackCooldownRatio: cooldownRatio,
      enemies: this.combatSystem.enemies,
      lootDrops: this.combatSystem.lootDrops,
      chests: this.combatSystem.chests,
      scrolls: this.combatSystem.scrolls,
      descentPortal: this.combatSystem.descentPortal,
      slashEffects: this.combatSystem.slashEffects,
      kitchenState: {
        activeRecipeId: this.saveData.selectedRecipeId,
        cookingRecipeId: activeCook?.recipeId ?? null,
        isCooking: activeCook !== null,
        progressRatio: this.cookingSystem.getProgressRatio(),
        canAffordActiveRecipe: selectedRecipe
          ? canAffordRecipe(selectedRecipe, this.saveData.inventory)
          : false,
        totalCookedDishes: getTotalCookedCount(this.saveData.cookedDishes),
        carriedDishIcon: bestCarried?.visual.icon ?? null,
        customers: this.cookingSystem.getCustomers(),
        departingCustomers: this.cookingSystem.getDepartingCustomers(),
      },
      nearbyInteractable: this.movementSystem.getNearbyInteractable(),
      highContrastOverlay: isFeatureEnabled('highContrastOverlay'),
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
