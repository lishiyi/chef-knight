import {
  FIXED_TIMESTEP_SEC,
  INITIAL_RUN_DURATION_SEC,
  MAX_FRAME_DELTA_SEC,
  MOVE_SPEED_MULT_MAX,
  MOVE_SPEED_MULT_MIN,
  PLAYER_BASE_STATS,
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
  BIOMES_BY_ID,
  SKILL_NODES_BY_ID,
  validateGameData,
  type BiomeId,
  type ControlMode,
  type DataValidationResult,
  type SignatureSkillId,
} from '@/data';
import { CanvasRenderer } from '@/game/render';
import {
  CombatSystem,
  CookingSystem,
  MovementSystem,
  ProgressionSystem,
  SpawnSystem,
  type IGameSystem,
} from '@/game/systems';
import { EventBus, type GameSceneState } from './EventBus';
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
  playerHp: number;
  playerMaxHp: number;
  enemiesDefeated: number;
  greenGemsCollected: number;
  collectedIngredients: Record<string, number>;
  entities: unknown[];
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
    playerHp: PLAYER_BASE_STATS.maxHp,
    playerMaxHp: PLAYER_BASE_STATS.maxHp,
    enemiesDefeated: 0,
    greenGemsCollected: 0,
    collectedIngredients: {},
    entities: [],
    activeTimers: new Map(),
    activeBuffs: new Map(),
  };
}

type SnapshotListener = (snapshot: ReadonlyGameSnapshot) => void;

/**
 * Pure TypeScript simulation kernel (zero React dependencies).
 * Owns the fixed-timestep loop, timeScale, InputManager, EventBus, scene StateMachine,
 * SaveManager, and the single reset entry point `resetRun()`.
 */
export class GameEngine {
  readonly eventBus = new EventBus();
  readonly input = new InputManager();
  readonly saveManager: SaveManager;
  readonly sceneMachine: StateMachine<GameSceneState, GameEngine>;

  private readonly movementSystem = new MovementSystem();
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

    this.systems = [
      this.movementSystem,
      new SpawnSystem(),
      new CombatSystem(),
      new CookingSystem(),
      new ProgressionSystem(),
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
   * Thoroughly clears run entities, timers, buffs, run-scoped EventBus listeners,
   * player movement velocity/position, and notifies every subsystem to drop per-run runtime state.
   */
  resetRun(nextBiomeId: BiomeId = this.runState.biomeId): void {
    this.runState.entities.length = 0;
    this.runState.activeTimers.clear();
    this.runState.activeBuffs.clear();
    this.eventBus.clearScope('run');

    for (const system of this.systems) {
      system.resetRun();
    }

    this.runState = createCleanRunState(nextBiomeId);
    this.activeModal = 'none';
    this.uiNotice = null;
    this.uiNoticeTimerSec = 0;
    this.accumulatorSec = 0;
    this.runResetCount += 1;

    // Re-place player cleanly at current scene spawn & snap camera.
    const layout =
      this.sceneMachine.state === 'dungeon'
        ? getDungeonLayout(nextBiomeId)
        : getKitchenLayout();
    this.loadSceneLayout(layout);

    this.eventBus.emit('run:reset', { runCount: this.runResetCount });
    this.markSnapshotDirty();
    this.flushSnapshotNow();
  }

  // --- Scene & Command API (used by React UI & DebugPanel) ---

  goToScene(target: GameSceneState): boolean {
    if (target === 'dungeon') {
      this.resetRun(this.runState.biomeId);
      this.runState.active = true;
    } else if (this.sceneMachine.state === 'dungeon') {
      this.runState.active = false;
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

  setControlMode(mode: ControlMode): void {
    this.saveData.settings.controlMode = mode;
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
    this.saveData = this.saveManager.clear();
    this.lastRunSummary = null;
    if (this.sceneMachine.state !== 'title') {
      if (this.sceneMachine.state === 'dungeon' || this.sceneMachine.state === 'result') {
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

    return {
      scene: this.sceneMachine.state,
      activeModal: this.activeModal,
      player: {
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        vx: Math.round(player.vx),
        vy: Math.round(player.vy),
        radius: player.radius,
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
      unlockedAchievements: [...this.saveData.unlockedAchievements],
      controlMode: this.saveData.settings.controlMode,
      muted: this.saveData.settings.muted,
      run: {
        active: this.runState.active,
        biomeId: this.runState.biomeId,
        layerIndex: this.runState.layerIndex,
        timeRemainingSec: this.runState.timeRemainingSec,
        durationSec: this.runState.durationSec,
        playerHp: this.runState.playerHp,
        playerMaxHp: this.runState.playerMaxHp,
        enemiesDefeated: this.runState.enemiesDefeated,
        layerKillTarget: layer?.clearKillTarget ?? 10,
        greenGemsCollected: this.runState.greenGemsCollected,
        collectedIngredients: { ...this.runState.collectedIngredients },
      },
      lastRunSummary: this.lastRunSummary,
      cooking: {
        activeRecipeId: this.saveData.selectedRecipeId,
        isCooking: false,
        progressRatio: 0,
        goblinCookCount: this.saveData.skillLevels['bottom_goblin_cook'] ?? 0,
        goblinServerCount: this.saveData.skillLevels['bottom_goblin_server'] ?? 0,
        queuedCustomers: 0,
      },
      featureFlags: getFeatureFlags(),
      diagnostics: {
        fps: this.fps,
        timeScale: this.timeScale,
        paused: this.paused,
        entityCount: 1 + this.runState.entities.length,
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
      if (
        Math.abs(currPlayer.x - prevX) > 0.05 ||
        Math.abs(currPlayer.y - prevY) > 0.05 ||
        Math.abs(currPlayer.aimAngleRad - prevAim) > 0.005 ||
        (nextNearby?.id ?? null) !== prevNearbyId
      ) {
        this.markSnapshotDirty();
      }

      // Keyboard interact edge ([E] / [Space])
      if (this.input.consumeInteractPressed() && nextNearby) {
        this.triggerInteractable(nextNearby);
      }

      // Left-click directly on a scene hotspot
      const click = this.input.consumeCanvasClick();
      if (click) {
        const clickWorld = this.renderer.camera.screenToWorld(click.x, click.y);
        const clickedZone = this.movementSystem.findClickedInteractable(
          clickWorld.x,
          clickWorld.y,
          this.activeLayout,
        );
        if (clickedZone) {
          this.triggerInteractable(clickedZone);
        }
      }
    } else {
      // Drain stale edge inputs when modal/title/result is active.
      this.input.consumeInteractPressed();
      this.input.consumeCanvasClick();
    }

    for (const system of this.systems) {
      system.update(dtSec);
    }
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
        this.goToScene('kitchen');
        break;
      case 'recipe_book':
        this.openModal('cooking');
        break;
      case 'skill_tree':
        this.openModal('skill_tree');
        break;
      case 'cauldron':
        this.showNotice('🍲 烹饪大锅占位：M3 将接入自动投料烹煮引擎');
        break;
      case 'serving_counter':
        this.showNotice('🪙 哥布林售卖柜台占位：M3 将接入端菜卖钱闭环');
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
    this.renderer.render({
      scene: this.sceneMachine.state,
      layout: this.activeLayout,
      player: this.movementSystem.getPlayerState(),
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
