import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import { type BiomeId, type ControlMode, type DungeonDifficulty, t } from '@/data';
import { isDebugModeEnabled } from '@/debug/debugGate';
import {
  type ColdGameSnapshot,
  crashReporter,
  GameEngine,
  type GameSceneState,
  type ReadonlyGameSnapshot,
} from '@/game/core';
import { HUD } from '@/ui/HUD';
import { InventoryBar } from '@/ui/InventoryBar';
import { ModalHost } from '@/ui/ModalHost';
import { RotateOverlay } from '@/ui/RotateOverlay';
import { SaveStatusBanner } from '@/ui/SaveStatusBanner';
import { TitleScreen } from '@/ui/TitleScreen';
import { TouchJoystick } from '@/ui/TouchJoystick';
import { canShowUpdateBanner, UpdateBanner } from '@/ui/UpdateBanner';
import { useAppUpdateCheck } from '@/ui/useAppUpdateCheck';
import { useDeviceViewport } from '@/ui/useDeviceViewport';
import {
  useEngineColdShallowSlice,
  useEngineFullSnapshot,
  useEngineShallowSlice,
} from '@/ui/useEngineStore';
import { usePwaInstall } from '@/ui/usePwaInstall';

// Lazy-loaded UI chunks shrink initial JS parse & stay independently cached across deploys
const ResultScreen = lazy(() =>
  import('@/ui/ResultScreen').then((m) => ({ default: m.ResultScreen })),
);
const LazyDebugPanel = lazy(() =>
  import('@/debug/LazyDebugPanel').then((m) => ({ default: m.LazyDebugPanel })),
);

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Computes full-bleed logical canvas dimensions from screen aspect ratio:
 * - 16:9 desktop stays exact 1280×720.
 * - Ultrawide phones (e.g. 20:9) expand width up to 1560×720 to eliminate side bars.
 * - 4:3 tablets (e.g. iPad) expand height up to 1280×960 to eliminate top/bottom bars.
 */
function computeLogicalViewport(
  winWidth: number,
  winHeight: number,
  isTouchDevice: boolean,
): { width: number; height: number } {
  if (!isTouchDevice || winWidth <= 0 || winHeight <= 0) {
    return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
  }
  const aspect = winWidth / winHeight;
  const baseAspect = CANVAS_WIDTH / CANVAS_HEIGHT;
  if (aspect > baseAspect + 0.03) {
    const expandedW = Math.min(1560, Math.round(CANVAS_HEIGHT * aspect));
    return { width: Math.max(CANVAS_WIDTH, expandedW), height: CANVAS_HEIGHT };
  }
  if (aspect < baseAspect - 0.03 && aspect >= 1) {
    const expandedH = Math.min(960, Math.round(CANVAS_WIDTH / aspect));
    return { width: CANVAS_WIDTH, height: Math.max(CANVAS_HEIGHT, expandedH) };
  }
  return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT };
}

const selectAppShellCold = (cold: ColdGameSnapshot) => ({
  scene: cold.scene,
  activeModal: cold.activeModal,
  locale: cold.locale,
  saveStatus: cold.saveStatus,
});

const selectStokePulseState = (s: ReadonlyGameSnapshot) => ({
  rushStokeNonce: s.cooking.rushStokeNonce,
  scene: s.scene,
  hitFlashEnabled: s.settings.hitFlashEnabled,
});

const selectTouchJoystickState = (s: ReadonlyGameSnapshot) => ({
  gamepadConnected: s.gamepadConnected,
  scene: s.scene,
  activeModal: s.activeModal,
  roguelitePhase: s.rogueliteCold.phase,
  hasInteractable: s.nearbyInteractable !== null,
  interactableKind: s.nearbyInteractable?.kind ?? null,
  rushActive: s.cooking.harvestRushRemainingSec > 0,
  locale: s.locale,
  autoAttack: s.autoAttack,
  leftHanded: s.settings.touchLeftHanded,
  showIdleGuide: s.settings.touchShowIdleGuide,
  joystickScale: s.settings.touchJoystickScale,
});

const StokeEdgePulseOverlay = memo(function StokeEdgePulseOverlay({
  engine,
}: {
  readonly engine: GameEngine;
}) {
  const { rushStokeNonce, scene, hitFlashEnabled } = useEngineShallowSlice(
    engine,
    selectStokePulseState,
    'any',
  );
  const prevStokeNonceRef = useRef(rushStokeNonce);
  const [stokeEdgePulse, setStokeEdgePulse] = useState(false);

  useEffect(() => {
    const prev = prevStokeNonceRef.current;
    prevStokeNonceRef.current = rushStokeNonce;
    if (rushStokeNonce <= prev || scene !== 'kitchen') return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const allowPulse = hitFlashEnabled && !prefersReduced;
    if (!allowPulse) return;
    setStokeEdgePulse(true);
    const pulseTimer = window.setTimeout(() => setStokeEdgePulse(false), 300);
    return () => {
      window.clearTimeout(pulseTimer);
    };
  }, [rushStokeNonce, scene, hitFlashEnabled]);

  if (!stokeEdgePulse) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 rounded-lg ring-4 ring-inset ring-amber-400/70 transition-opacity duration-200"
    />
  );
});

const TitleScreenSlot = memo(function TitleScreenSlot({
  engine,
  isTouchDevice,
  isCompactLandscape,
  showInstallPrompt,
  canNativeInstall,
  onNativeInstall,
  onOpenInstallGuide,
  onDismissInstallPrompt,
  onEnterKitchen,
  onOpenRogueliteStart,
  onResumeRoguelite,
  onReplayIntro,
  onOpenSettings,
  onResetSave,
}: {
  readonly engine: GameEngine;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly showInstallPrompt: boolean;
  readonly canNativeInstall: boolean;
  readonly onNativeInstall: () => void;
  readonly onOpenInstallGuide: () => void;
  readonly onDismissInstallPrompt: () => void;
  readonly onEnterKitchen: () => void;
  readonly onOpenRogueliteStart: () => void;
  readonly onResumeRoguelite: () => void;
  readonly onReplayIntro: () => void;
  readonly onOpenSettings: () => void;
  readonly onResetSave: () => void;
}) {
  const snapshot = useEngineFullSnapshot(engine, 'cold');
  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <TitleScreen
        snapshot={snapshot}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
        showInstallPrompt={showInstallPrompt}
        canNativeInstall={canNativeInstall}
        onNativeInstall={onNativeInstall}
        onOpenInstallGuide={onOpenInstallGuide}
        onDismissInstallPrompt={onDismissInstallPrompt}
        onEnterKitchen={onEnterKitchen}
        onOpenRogueliteStart={onOpenRogueliteStart}
        onResumeRoguelite={onResumeRoguelite}
        onReplayIntro={onReplayIntro}
        onOpenSettings={onOpenSettings}
        onResetSave={onResetSave}
      />
    </div>
  );
});

const ResultScreenSlot = memo(function ResultScreenSlot({
  engine,
  isTouchDevice,
  onSelectDifficulty,
}: {
  readonly engine: GameEngine;
  readonly isTouchDevice: boolean;
  readonly onSelectDifficulty: (difficulty: DungeonDifficulty) => void;
}) {
  const snapshot = useEngineFullSnapshot(engine, 'cold');
  const handleReturnToKitchen = useCallback(() => engine.goToScene('kitchen'), [engine]);
  const handleTallyTick = useCallback(
    () => engine.sound.play('coin', { volumeScale: 0.42 }),
    [engine],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-[#140b06]/60 p-4 backdrop-blur-xs">
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-full border-2 border-[#b47b33]/80 bg-[#2b180c]/95 px-4 py-2 text-xs font-black text-amber-100 shadow-lg"
          >
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-200/35 border-t-amber-300"
            />
            <span>{t(snapshot.locale, 'modal_loading')}</span>
          </div>
        }
      >
        <ResultScreen
          snapshot={snapshot}
          isTouchDevice={isTouchDevice}
          onReturnToKitchen={handleReturnToKitchen}
          onSelectDifficulty={onSelectDifficulty}
          onTallyTick={handleTallyTick}
        />
      </Suspense>
    </div>
  );
});

const DebugPanelSlot = memo(function DebugPanelSlot({
  engine,
  onClose,
}: {
  readonly engine: GameEngine;
  readonly onClose: () => void;
}) {
  const snapshot = useEngineFullSnapshot(engine, 'any');
  return (
    <Suspense fallback={null}>
      <LazyDebugPanel open onClose={onClose} engine={engine} snapshot={snapshot} />
    </Suspense>
  );
});

const TouchJoystickBridge = memo(function TouchJoystickBridge({
  engine,
  enabled,
  compact,
  installGuideOpen,
  onMoveAxis,
  onAimVector,
  onAimClear,
  onInteract,
  onAttackHeld,
}: {
  readonly engine: GameEngine;
  readonly enabled: boolean;
  readonly compact: boolean;
  readonly installGuideOpen: boolean;
  readonly onMoveAxis: (x: number, y: number) => void;
  readonly onAimVector: (dx: number, dy: number) => void;
  readonly onAimClear: () => void;
  readonly onInteract: () => void;
  readonly onAttackHeld: (held: boolean) => void;
}) {
  const state = useEngineShallowSlice(engine, selectTouchJoystickState, 'any');
  return (
    <TouchJoystick
      enabled={enabled}
      gamepadConnected={state.gamepadConnected}
      scene={state.scene}
      modalOpen={
        state.activeModal !== 'none' ||
        installGuideOpen ||
        (state.scene === 'roguelite' && state.roguelitePhase !== 'combat')
      }
      hasInteractable={state.hasInteractable}
      interactableKind={state.interactableKind}
      rushActive={state.rushActive}
      locale={state.locale}
      autoAttack={state.autoAttack}
      compact={compact}
      leftHanded={state.leftHanded}
      showIdleGuide={state.showIdleGuide}
      joystickScale={state.joystickScale}
      onMoveAxis={onMoveAxis}
      onAimVector={onAimVector}
      onAimClear={onAimClear}
      onInteract={onInteract}
      onAttackHeld={onAttackHeld}
    />
  );
});

function AppRuntime({ engine }: { readonly engine: GameEngine }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugEnabled = useMemo(() => isDebugModeEnabled(), []);
  const viewport = useDeviceViewport();
  const appUpdate = useAppUpdateCheck();
  const pwaInstall = usePwaInstall();

  // App shell subscribes ONLY to low-frequency cold fields (never re-renders on 20Hz dungeon ticks)
  const { scene, activeModal, locale, saveStatus } = useEngineColdShallowSlice(
    engine,
    selectAppShellCold,
  );
  const [debugOpen, setDebugOpen] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [rogueliteReturnTarget, setRogueliteReturnTarget] = useState<'title' | 'kitchen'>('title');
  const touchDefaultsApplied = useRef(false);

  const logicalViewport = useMemo(
    () => computeLogicalViewport(viewport.width, viewport.height, viewport.isTouchDevice),
    [viewport.width, viewport.height, viewport.isTouchDevice],
  );

  useEffect(() => {
    crashReporter.setSnapshotProvider(() => engine.getSnapshot());
    let prevSnap = engine.getSnapshot();
    crashReporter.addBreadcrumb('scene', `boot scene=${prevSnap.scene}`);

    const unsubscribe = engine.subscribeSnapshot((nextSnap) => {
      if (nextSnap.scene !== prevSnap.scene) {
        crashReporter.addBreadcrumb('scene', `${prevSnap.scene} -> ${nextSnap.scene}`);
      }
      if (nextSnap.activeModal !== prevSnap.activeModal) {
        crashReporter.addBreadcrumb('modal', `modal=${nextSnap.activeModal}`);
      }
      if (nextSnap.equippedWeaponId !== prevSnap.equippedWeaponId) {
        crashReporter.addBreadcrumb('action', `weapon=${nextSnap.equippedWeaponId}`);
      }
      if (nextSnap.lastInputKind !== prevSnap.lastInputKind) {
        crashReporter.addBreadcrumb('input', `input=${nextSnap.lastInputKind}`);
      }
      if (nextSnap.run.active) {
        if (
          !prevSnap.run.active ||
          nextSnap.run.biomeId !== prevSnap.run.biomeId ||
          nextSnap.run.layerIndex !== prevSnap.run.layerIndex
        ) {
          crashReporter.addBreadcrumb(
            'dungeon',
            `run ${nextSnap.run.biomeId} L${nextSnap.run.layerIndex}`,
          );
        } else if (nextSnap.run.roomMap.currentRoomId !== prevSnap.run.roomMap.currentRoomId) {
          crashReporter.addBreadcrumb(
            'dungeon',
            `room ${nextSnap.run.roomMap.currentRoomId} (${nextSnap.run.roomMap.currentRoomKind})`,
          );
        }
        const nextBoss = nextSnap.run.activeBoss?.nameZh ?? '';
        const prevBoss = prevSnap.run.activeBoss?.nameZh ?? '';
        if (nextBoss && nextBoss !== prevBoss) {
          crashReporter.addBreadcrumb('dungeon', `boss=${nextBoss}`);
        }
      }
      if (nextSnap.rogueliteCold.active || nextSnap.scene === 'roguelite') {
        const prevRlCold = prevSnap.rogueliteCold;
        const nextRlCold = nextSnap.rogueliteCold;
        const isNewRun = !prevRlCold.active || nextRlCold.runId !== prevRlCold.runId;

        if (nextRlCold !== prevRlCold) {
          if (isNewRun || nextRlCold.currentWave !== prevRlCold.currentWave) {
            crashReporter.addBreadcrumb(
              'roguelite',
              `wave ${nextRlCold.stageIndex}-${nextRlCold.floorIndex} (${nextRlCold.isBossWave ? 'boss' : 'normal'}) ${nextRlCold.biomeId} w=${nextRlCold.weaponId}`,
            );
          }
          if (nextRlCold.phase !== prevRlCold.phase) {
            crashReporter.addBreadcrumb(
              'roguelite',
              `phase ${prevRlCold.phase} -> ${nextRlCold.phase}`,
            );
          }
          if (!isNewRun) {
            if (
              nextRlCold.weaponModIds !== prevRlCold.weaponModIds &&
              nextRlCold.weaponModIds.length > prevRlCold.weaponModIds.length
            ) {
              const addedMods = nextRlCold.weaponModIds.slice(prevRlCold.weaponModIds.length);
              if (addedMods.length > 0) {
                crashReporter.addBreadcrumb('roguelite', `wmod +${addedMods.join(',')}`);
              }
            }
            if (nextRlCold.equippedModules !== prevRlCold.equippedModules) {
              const prevTierSum = prevRlCold.equippedModules.reduce((sum, m) => sum + m.tier, 0);
              const nextTierSum = nextRlCold.equippedModules.reduce((sum, m) => sum + m.tier, 0);
              if (
                nextRlCold.equippedModules.length !== prevRlCold.equippedModules.length ||
                nextTierSum !== prevTierSum
              ) {
                const modList = nextRlCold.equippedModules
                  .map((m) => `${m.moduleId}@T${m.tier}`)
                  .join(', ');
                crashReporter.addBreadcrumb(
                  'roguelite',
                  `mods ${nextRlCold.equippedModules.length}: ${modList}`,
                );
              }
            }
            if (nextRlCold.ownedItems !== prevRlCold.ownedItems) {
              let prevItemTotal = 0;
              for (const count of Object.values(prevRlCold.ownedItems)) {
                if (count > 0) prevItemTotal += count;
              }
              let nextItemTotal = 0;
              const addedItems: string[] = [];
              for (const [itemId, count] of Object.entries(nextRlCold.ownedItems)) {
                if (count > 0) {
                  nextItemTotal += count;
                  if (count > (prevRlCold.ownedItems[itemId] ?? 0)) {
                    addedItems.push(itemId);
                  }
                }
              }
              if (nextItemTotal > prevItemTotal && addedItems.length > 0) {
                crashReporter.addBreadcrumb('roguelite', `item +${addedItems.join(',')}`);
              }
            }
          }
        }

        const nextRlBoss = nextSnap.rogueliteHot.activeBoss?.nameZh ?? '';
        const prevRlBoss = prevSnap.rogueliteHot.activeBoss?.nameZh ?? '';
        if (nextRlBoss && nextRlBoss !== prevRlBoss) {
          crashReporter.addBreadcrumb('roguelite', `boss=${nextRlBoss}`);
        }
        if (!isNewRun && nextSnap.rogueliteHot.level > prevSnap.rogueliteHot.level) {
          crashReporter.addBreadcrumb('roguelite', `lv=${nextSnap.rogueliteHot.level}`);
        }
      }
      prevSnap = nextSnap;
    });
    const canvas = canvasRef.current;
    if (canvas) {
      engine.attachCanvas(canvas);
    }
    engine.start();

    // Reliably unlock & resume WebAudio on every touch/click & foreground return (iOS Safari fix)
    const unlockAudio = () => engine.sound.unlock();
    const handleUiClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, [role="button"]')) {
        engine.sound.play('ui_click');
      }
    };
    const handleVisibility = () => {
      if (!document.hidden) {
        engine.sound.resume();
      }
    };
    const handlePreloadError = () => {
      engine.flushSaveNow();
      try {
        const key = 'ck_preload_reload_once';
        if (window.sessionStorage.getItem(key) !== '1') {
          window.sessionStorage.setItem(key, '1');
          window.location.reload();
        }
      } catch {
        window.location.reload();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('pageshow', unlockAudio, { passive: true });
    window.addEventListener('vite:preloadError', handlePreloadError);
    document.addEventListener('click', handleUiClick, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      crashReporter.setSnapshotProvider(null);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('pageshow', unlockAudio);
      window.removeEventListener('vite:preloadError', handlePreloadError);
      document.removeEventListener('click', handleUiClick);
      document.removeEventListener('visibilitychange', handleVisibility);
      unsubscribe();
      engine.stop();
      engine.detachCanvas();
    };
  }, [engine]);

  // Synchronize full-bleed logical viewport size on ultrawide mobile & 4:3 tablets
  useEffect(() => {
    engine.setViewportSize(logicalViewport.width, logicalViewport.height);
  }, [engine, logicalViewport.width, logicalViewport.height]);

  // Screen Wake Lock during active touch gameplay so the screen never dims mid-dungeon
  useEffect(() => {
    if (!viewport.isTouchDevice) return;
    const isPlaying = scene === 'kitchen' || scene === 'dungeon' || scene === 'roguelite';
    if (!isPlaying) return;

    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock?.request) return;

    let released = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const acquire = () => {
      if (released || document.hidden) return;
      void nav.wakeLock
        ?.request('screen')
        .then((lock) => {
          if (released) {
            void lock.release().catch(() => {});
          } else {
            sentinel = lock;
          }
        })
        .catch(() => {
          // Ignore Wake Lock permission rejections on low-battery / restricted browsers
        });
    };

    acquire();
    const onVisChange = () => {
      if (!document.hidden) acquire();
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisChange);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [viewport.isTouchDevice, scene]);

  // Apply thumb-friendly Auto-Aim + Auto-Attack defaults once when touch play is detected
  useEffect(() => {
    if (!viewport.isTouchDevice || touchDefaultsApplied.current) return;
    touchDefaultsApplied.current = true;
    const snap = engine.getSnapshot();
    if (!snap.autoAttack || !snap.settings.autoAim) {
      engine.updateSettings({ autoAttack: true, autoAim: true });
    }
  }, [viewport.isTouchDevice, engine]);

  // Promptly check for updates when returning to the kitchen after a dungeon run
  const prevSceneRef = useRef<GameSceneState>(scene);
  useEffect(() => {
    const prevScene = prevSceneRef.current;
    prevSceneRef.current = scene;
    if (
      scene === 'kitchen' &&
      (prevScene === 'dungeon' || prevScene === 'result') &&
      !appUpdate.updateAvailable
    ) {
      void appUpdate.checkForUpdate(false);
    }
  }, [scene, appUpdate.updateAvailable, appUpdate.checkForUpdate]);

  // Single authoritative keyboard shortcut listener (avoids Esc double-handling & F1 browser conflict)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        debugEnabled &&
        (event.key === 'F1' || event.key === 'F2' || event.code === 'Backquote')
      ) {
        event.preventDefault();
        setDebugOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        if (installGuideOpen) {
          setInstallGuideOpen(false);
          return;
        }
        const snap = engine.getSnapshot();
        if (snap.activeModal === 'blessing') {
          return;
        }
        if (snap.activeModal === 'weapon_unlock') {
          engine.dismissWeaponUnlockModal(false);
          return;
        }
        if (snap.activeModal !== 'none') {
          engine.openModal('none');
        } else if (snap.scene === 'roguelite' && snap.rogueliteCold.phase !== 'combat') {
          return;
        } else if (snap.diagnostics.paused) {
          engine.resumeFromPause();
        } else if (snap.scene === 'dungeon' || snap.scene === 'roguelite') {
          engine.setPaused(true);
        }
      } else if (event.code === 'KeyR' && !event.repeat && !installGuideOpen) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const snap = engine.getSnapshot();
        if (snap.scene === 'kitchen' && snap.activeModal === 'none' && snap.cooking.rushUnlocked) {
          event.preventDefault();
          if (snap.cooking.harvestRushRemainingSec > 0) {
            engine.stokeKitchenRush();
          } else {
            engine.activateHarvestRush();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [engine, installGuideOpen, debugEnabled]);

  // Stable callbacks prevent memoized HUD & modal components from redundant work
  const handleGoToScene = useCallback(
    (nextScene: GameSceneState) => {
      engine.goToScene(nextScene);
    },
    [engine],
  );
  const handleOpenQuests = useCallback(() => engine.openModal('quests'), [engine]);
  const handleOpenSkillTree = useCallback(() => engine.openModal('skill_tree'), [engine]);
  const handleOpenBiomes = useCallback(() => engine.openModal('biomes'), [engine]);
  const handleOpenCooking = useCallback(() => engine.openModal('cooking'), [engine]);
  const handleOpenTrophyCabinet = useCallback(() => engine.openModal('trophy_cabinet'), [engine]);
  const handleOpenAchievements = useCallback(() => engine.openModal('achievements'), [engine]);
  const handleOpenSettings = useCallback(() => engine.openModal('settings'), [engine]);
  const handleHostReunionFeast = useCallback(() => engine.hostReunionFeast(), [engine]);
  const handleDismissCritic = useCallback(() => engine.dismissGourmetCritic(), [engine]);
  const handleSelectRecipeFromCritic = useCallback(
    (recipeId: string) => engine.selectRecipeFromCritic(recipeId),
    [engine],
  );
  const handleSelectBiomeFromCritic = useCallback(
    (biomeId: BiomeId) => engine.selectBiomeFromCritic(biomeId),
    [engine],
  );
  const handlePauseDungeon = useCallback(() => engine.setPaused(true), [engine]);
  const handleResumePause = useCallback(() => engine.resumeFromPause(), [engine]);
  const handleSetControlMode = useCallback(
    (mode: ControlMode) => engine.setControlMode(mode),
    [engine],
  );
  const handleSetAutoAttack = useCallback(
    (enabled: boolean) => engine.setAutoAttack(enabled),
    [engine],
  );
  const handleSelectDifficulty = useCallback(
    (difficulty: DungeonDifficulty) => engine.setPreferredDifficulty(difficulty),
    [engine],
  );
  const handleToggleMuted = useCallback(
    () => engine.setMuted(!engine.getSnapshot().muted),
    [engine],
  );
  const handleToggleBgm = useCallback(
    () => engine.setBgmEnabled(!engine.getSnapshot().bgmEnabled),
    [engine],
  );
  const handleToggleDebug = useCallback(() => setDebugOpen((prev) => !prev), []);
  const handleCloseDebug = useCallback(() => setDebugOpen(false), []);
  const handleEnterKitchen = useCallback(() => engine.startAdventureFromTitle(), [engine]);
  const handleOpenRogueliteFromTitle = useCallback(() => {
    setRogueliteReturnTarget('title');
    engine.openModal('roguelite_start');
  }, [engine]);
  const handleResumeRogueliteFromTitle = useCallback(() => {
    setRogueliteReturnTarget('title');
    engine.resumeRogueliteRun();
  }, [engine]);
  const handleOpenRogueliteFromBiomes = useCallback(() => {
    setRogueliteReturnTarget('kitchen');
    engine.openModal('roguelite_start');
  }, [engine]);
  const handleResumeRogueliteFromBiomes = useCallback(() => {
    setRogueliteReturnTarget('kitchen');
    engine.resumeRogueliteRun();
  }, [engine]);
  const handleExitRoguelite = useCallback(() => {
    if (rogueliteReturnTarget === 'kitchen') {
      engine.exitRogueliteToKitchen();
    } else {
      engine.exitRogueliteToTitle();
    }
  }, [engine, rogueliteReturnTarget]);
  const handleReplayIntro = useCallback(() => {
    engine.goToScene('kitchen');
    engine.openModal('intro');
  }, [engine]);
  const handleResetSave = useCallback(() => engine.clearSave(), [engine]);
  const handleTouchMove = useCallback(
    (x: number, y: number) => engine.input.setTouchMoveAxis(x, y),
    [engine],
  );
  const handleTouchAimVector = useCallback(
    (dx: number, dy: number) => engine.input.setTouchAimVector(dx, dy),
    [engine],
  );
  const handleTouchAimClear = useCallback(() => engine.input.clearTouchAim(), [engine]);
  const handleTouchInteract = useCallback(() => engine.input.queueVirtualInteract(), [engine]);
  const handleTouchAttack = useCallback(
    (held: boolean) => engine.input.setTouchAttackHeld(held),
    [engine],
  );
  const handleDismissPortrait = useCallback(() => setPortraitDismissed(true), []);
  const handleOpenInstallGuide = useCallback(() => setInstallGuideOpen(true), []);
  const handleCloseInstallGuide = useCallback(() => setInstallGuideOpen(false), []);
  const handleNativeInstall = useCallback(() => {
    void pwaInstall.triggerNativeInstall();
  }, [pwaInstall]);

  const showInstallPrompt = !pwaInstall.isStandalone && !pwaInstall.dismissed;
  const backdropBg = scene === 'kitchen' ? 'bg-[#1c1410]' : 'bg-[#141013]';

  return (
    <main
      className={`relative flex h-[100dvh] w-screen touch-none items-center justify-center overflow-hidden select-none ${backdropBg}`}
    >
      <div className="relative flex max-h-full max-w-full items-center justify-center">
        <canvas
          ref={canvasRef}
          width={logicalViewport.width}
          height={logicalViewport.height}
          className={`block max-h-[100dvh] max-w-[100vw] cursor-crosshair touch-none ${
            viewport.isTouchDevice ? '' : 'rounded-lg shadow-2xl'
          }`}
          style={{
            aspectRatio: `${logicalViewport.width} / ${logicalViewport.height}`,
          }}
        />
        <StokeEdgePulseOverlay engine={engine} />
      </div>

      <HUD
        engine={engine}
        debugOpen={debugEnabled && debugOpen}
        debugEnabled={debugEnabled}
        isTouchDevice={viewport.isTouchDevice}
        isCompactLandscape={viewport.isCompactLandscape}
        canFullscreen={viewport.canFullscreen}
        isFullscreen={viewport.isFullscreen}
        onGoToScene={handleGoToScene}
        onOpenQuests={handleOpenQuests}
        onOpenSkillTree={handleOpenSkillTree}
        onOpenBiomes={handleOpenBiomes}
        onOpenCooking={handleOpenCooking}
        onOpenTrophyCabinet={handleOpenTrophyCabinet}
        onOpenAchievements={handleOpenAchievements}
        onOpenSettings={handleOpenSettings}
        onHostReunionFeast={handleHostReunionFeast}
        onDismissCritic={handleDismissCritic}
        onSelectRecipeFromCritic={handleSelectRecipeFromCritic}
        onSelectBiomeFromCritic={handleSelectBiomeFromCritic}
        onPauseDungeon={handlePauseDungeon}
        onResumePause={handleResumePause}
        onExitRoguelite={handleExitRoguelite}
        onToggleFullscreen={viewport.toggleFullscreen}
        onInteract={handleTouchInteract}
        onSetControlMode={handleSetControlMode}
        onSetAutoAttack={handleSetAutoAttack}
        onToggleMuted={handleToggleMuted}
        onToggleBgm={handleToggleBgm}
        onToggleDebug={handleToggleDebug}
      />

      {scene === 'title' && (
        <TitleScreenSlot
          engine={engine}
          isTouchDevice={viewport.isTouchDevice}
          isCompactLandscape={viewport.isCompactLandscape}
          showInstallPrompt={showInstallPrompt}
          canNativeInstall={pwaInstall.canNativeInstall}
          onNativeInstall={handleNativeInstall}
          onOpenInstallGuide={handleOpenInstallGuide}
          onDismissInstallPrompt={pwaInstall.dismiss}
          onEnterKitchen={handleEnterKitchen}
          onOpenRogueliteStart={handleOpenRogueliteFromTitle}
          onResumeRoguelite={handleResumeRogueliteFromTitle}
          onReplayIntro={handleReplayIntro}
          onOpenSettings={handleOpenSettings}
          onResetSave={handleResetSave}
        />
      )}

      {scene === 'result' && activeModal !== 'ending' && (
        <ResultScreenSlot
          engine={engine}
          isTouchDevice={viewport.isTouchDevice}
          onSelectDifficulty={handleSelectDifficulty}
        />
      )}

      {scene !== 'result' &&
        scene !== 'roguelite' &&
        !(
          (scene === 'kitchen' || scene === 'dungeon') &&
          (viewport.isTouchDevice || viewport.isCompactLandscape)
        ) && (
          <InventoryBar
            engine={engine}
            isTouchDevice={viewport.isTouchDevice}
            isCompactLandscape={viewport.isCompactLandscape}
          />
        )}

      <ModalHost
        engine={engine}
        viewport={viewport}
        appUpdate={appUpdate}
        pwaInstall={pwaInstall}
        installGuideOpen={installGuideOpen}
        rogueliteReturnTarget={rogueliteReturnTarget}
        onOpenRogueliteFromBiomes={handleOpenRogueliteFromBiomes}
        onResumeRogueliteFromBiomes={handleResumeRogueliteFromBiomes}
        onExitRoguelite={handleExitRoguelite}
        onCloseInstallGuide={handleCloseInstallGuide}
        onNativeInstall={handleNativeInstall}
        onHostReunionFeast={handleHostReunionFeast}
        onResetSave={handleResetSave}
      />

      {debugEnabled && debugOpen && <DebugPanelSlot engine={engine} onClose={handleCloseDebug} />}

      <TouchJoystickBridge
        engine={engine}
        enabled={viewport.isTouchDevice}
        compact={viewport.isCompactLandscape}
        installGuideOpen={installGuideOpen}
        onMoveAxis={handleTouchMove}
        onAimVector={handleTouchAimVector}
        onAimClear={handleTouchAimClear}
        onInteract={handleTouchInteract}
        onAttackHeld={handleTouchAttack}
      />

      <SaveStatusBanner
        locale={locale}
        saveStatus={saveStatus}
        onRefreshClient={() => {
          if (appUpdate.updateAvailable) {
            void appUpdate.applyUpdate(() => engine.flushSaveNow());
          } else {
            window.location.reload();
          }
        }}
        onRetrySave={() => {
          engine.retrySave();
        }}
      />

      {!saveStatus.readOnlyFutureVersion &&
        appUpdate.updateAvailable &&
        !appUpdate.bannerDismissed &&
        canShowUpdateBanner(scene) && (
          <UpdateBanner
            locale={locale}
            onUpdateNow={() => {
              void appUpdate.applyUpdate(() => engine.flushSaveNow());
            }}
            onDismiss={appUpdate.dismissBanner}
          />
        )}

      {viewport.isTouchDevice && viewport.isPortrait && !portraitDismissed && (
        <RotateOverlay locale={locale} onDismiss={handleDismissPortrait} />
      )}
    </main>
  );
}

/**
 * Root shell owning the GameEngine lifecycle cleanly across React 19 StrictMode and Vite HMR.
 * Creates the engine inside an effect and pairs every instance 1-to-1 with `engine.destroy()`
 * so WebAudio AudioContext, timers, systems, and listeners never leak.
 */
export function App() {
  const [engine, setEngine] = useState<GameEngine | null>(null);

  useEffect(() => {
    const instance = new GameEngine();
    setEngine(instance);
    return () => {
      instance.destroy();
    };
  }, []);

  if (!engine) {
    return (
      <main className="relative flex h-[100dvh] w-screen touch-none items-center justify-center overflow-hidden bg-[#141013] select-none" />
    );
  }

  return <AppRuntime engine={engine} />;
}
