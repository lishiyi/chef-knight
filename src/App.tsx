import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, KITCHEN_ARENA_SIZE } from '@/config/constants';
import {
  type BiomeId,
  type ControlMode,
  type DungeonDifficulty,
  SKILL_MECHANIC_CONSTANTS,
} from '@/data';
import { isDebugModeEnabled } from '@/debug/debugGate';
import {
  crashReporter,
  GameEngine,
  type GameSceneState,
  KITCHEN_CAULDRON_ANCHOR,
  type ReadonlyGameSnapshot,
} from '@/game/core';
import { HUD } from '@/ui/HUD';
import { InventoryBar } from '@/ui/InventoryBar';
import { ModalHost } from '@/ui/ModalHost';
import { RotateOverlay } from '@/ui/RotateOverlay';
import { TitleScreen } from '@/ui/TitleScreen';
import { TouchJoystick } from '@/ui/TouchJoystick';
import { canShowUpdateBanner, UpdateBanner } from '@/ui/UpdateBanner';
import { useAppUpdateCheck } from '@/ui/useAppUpdateCheck';
import { useDeviceViewport } from '@/ui/useDeviceViewport';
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

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useMemo(() => new GameEngine(), []);
  const debugEnabled = useMemo(() => isDebugModeEnabled(), []);
  const viewport = useDeviceViewport();
  const appUpdate = useAppUpdateCheck();
  const pwaInstall = usePwaInstall();

  const [snapshot, setSnapshot] = useState<ReadonlyGameSnapshot>(() => engine.getSnapshot());
  const [debugOpen, setDebugOpen] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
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
      prevSnap = nextSnap;
      setSnapshot(nextSnap);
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
    const isPlaying = snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon';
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
  }, [viewport.isTouchDevice, snapshot.scene]);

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
  const prevSceneRef = useRef<GameSceneState>(snapshot.scene);
  useEffect(() => {
    const prevScene = prevSceneRef.current;
    prevSceneRef.current = snapshot.scene;
    if (
      snapshot.scene === 'kitchen' &&
      (prevScene === 'dungeon' || prevScene === 'result') &&
      !appUpdate.updateAvailable
    ) {
      void appUpdate.checkForUpdate(false);
    }
  }, [snapshot.scene, appUpdate.updateAvailable, appUpdate.checkForUpdate]);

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
        } else if (snap.diagnostics.paused) {
          engine.resumeFromPause();
        } else if (snap.scene === 'dungeon') {
          engine.setPaused(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [engine, installGuideOpen, debugEnabled]);

  // Stable callbacks prevent memoized HUD & modal components from redundant work
  const handleGoToScene = useCallback(
    (scene: GameSceneState) => {
      engine.goToScene(scene);
    },
    [engine],
  );
  const handleOpenQuests = useCallback(() => engine.openModal('quests'), [engine]);
  const handleOpenSkillTree = useCallback(() => engine.openModal('skill_tree'), [engine]);
  const handleOpenBiomes = useCallback(() => engine.openModal('biomes'), [engine]);
  const handleOpenCooking = useCallback(() => engine.openModal('cooking'), [engine]);
  const handleOpenTrophyCabinet = useCallback(() => engine.openModal('trophy_cabinet'), [engine]);
  const handleOpenWeaponRack = useCallback(() => engine.openModal('weapon_rack'), [engine]);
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
  const handleEnterKitchen = useCallback(() => engine.startAdventureFromTitle(), [engine]);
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

  const handleActivateHarvestRush = useCallback(() => {
    engine.activateHarvestRush();
  }, [engine]);

  const activeModal = snapshot.activeModal;
  const showInstallPrompt = !pwaInstall.isStandalone && !pwaInstall.dismissed;
  const backdropBg = snapshot.scene === 'kitchen' ? 'bg-[#1c1410]' : 'bg-[#141013]';
  const showCauldronHarvestRushBtn =
    snapshot.scene === 'kitchen' &&
    activeModal === 'none' &&
    snapshot.cooking.harvestRushReady &&
    snapshot.cooking.harvestRushRemainingSec <= 0 &&
    snapshot.effectiveStats.harvestRushDurationSec > 0;
  const cauldronScreenX =
    KITCHEN_CAULDRON_ANCHOR.x - (KITCHEN_ARENA_SIZE.width - logicalViewport.width) / 2;
  const cauldronScreenY =
    KITCHEN_CAULDRON_ANCHOR.bottomY + 10 - (KITCHEN_ARENA_SIZE.height - logicalViewport.height) / 2;
  const cauldronBtnLeftPct = (cauldronScreenX / logicalViewport.width) * 100;
  const cauldronBtnTopPct = (cauldronScreenY / logicalViewport.height) * 100;
  const harvestRushCookBonusPct = Math.round(
    SKILL_MECHANIC_CONSTANTS.harvestRushCookSpeedBonus * 100,
  );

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
        {showCauldronHarvestRushBtn && (
          <button
            type="button"
            data-testid="cauldron-harvest-rush-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              handleActivateHarvestRush();
            }}
            style={{
              left: `${cauldronBtnLeftPct}%`,
              top: `${cauldronBtnTopPct}%`,
            }}
            title={`点击立即开启凯旋旺火模式（大锅烹煮 +${harvestRushCookBonusPct}%）；亲自下锅烹煮首道菜也会自动触发`}
            className={`pointer-events-auto absolute z-20 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-amber-300 bg-gradient-to-b from-orange-500 via-orange-600 to-amber-700 font-black text-amber-50 shadow-[0_0_16px_rgba(251,146,60,0.75),0_4px_10px_rgba(0,0,0,0.45)] transition hover:brightness-110 active:scale-95 ${
              viewport.isCompactLandscape
                ? 'px-2.5 py-0.5 text-[11px]'
                : 'px-3.5 py-1 text-xs sm:text-sm'
            }`}
          >
            {viewport.isCompactLandscape
              ? `🔥 旺火 ${snapshot.effectiveStats.harvestRushDurationSec}s`
              : `🔥 启用旺火 (${snapshot.effectiveStats.harvestRushDurationSec}s)`}
          </button>
        )}
      </div>

      <HUD
        snapshot={snapshot}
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
        onOpenWeaponRack={handleOpenWeaponRack}
        onOpenAchievements={handleOpenAchievements}
        onOpenSettings={handleOpenSettings}
        onHostReunionFeast={handleHostReunionFeast}
        onDismissCritic={handleDismissCritic}
        onSelectRecipeFromCritic={handleSelectRecipeFromCritic}
        onSelectBiomeFromCritic={handleSelectBiomeFromCritic}
        onPauseDungeon={handlePauseDungeon}
        onResumePause={handleResumePause}
        onToggleFullscreen={viewport.toggleFullscreen}
        onInteract={handleTouchInteract}
        onSetControlMode={handleSetControlMode}
        onSetAutoAttack={handleSetAutoAttack}
        onToggleMuted={handleToggleMuted}
        onToggleBgm={handleToggleBgm}
        onToggleDebug={handleToggleDebug}
      />

      {snapshot.scene === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20">
          <TitleScreen
            snapshot={snapshot}
            isTouchDevice={viewport.isTouchDevice}
            isCompactLandscape={viewport.isCompactLandscape}
            showInstallPrompt={showInstallPrompt}
            canNativeInstall={pwaInstall.canNativeInstall}
            onNativeInstall={handleNativeInstall}
            onOpenInstallGuide={handleOpenInstallGuide}
            onDismissInstallPrompt={pwaInstall.dismiss}
            onEnterKitchen={handleEnterKitchen}
            onReplayIntro={handleReplayIntro}
            onOpenSettings={handleOpenSettings}
            onResetSave={handleResetSave}
          />
        </div>
      )}

      {snapshot.scene === 'result' && activeModal !== 'ending' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-[#140b06]/60 p-4 backdrop-blur-xs">
          <Suspense fallback={null}>
            <ResultScreen
              snapshot={snapshot}
              isTouchDevice={viewport.isTouchDevice}
              onReturnToKitchen={() => engine.goToScene('kitchen')}
              onSelectDifficulty={handleSelectDifficulty}
              onTallyTick={() => engine.sound.play('coin', { volumeScale: 0.42 })}
            />
          </Suspense>
        </div>
      )}

      {snapshot.scene !== 'result' &&
        !(
          (snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon') &&
          (viewport.isTouchDevice || viewport.isCompactLandscape)
        ) && (
          <InventoryBar
            snapshot={snapshot}
            isTouchDevice={viewport.isTouchDevice}
            isCompactLandscape={viewport.isCompactLandscape}
          />
        )}

      <ModalHost
        engine={engine}
        snapshot={snapshot}
        viewport={viewport}
        appUpdate={appUpdate}
        pwaInstall={pwaInstall}
        installGuideOpen={installGuideOpen}
        onCloseInstallGuide={handleCloseInstallGuide}
        onNativeInstall={handleNativeInstall}
        onHostReunionFeast={handleHostReunionFeast}
        onResetSave={handleResetSave}
      />

      {debugEnabled && debugOpen && (
        <Suspense fallback={null}>
          <LazyDebugPanel
            open
            onClose={() => setDebugOpen(false)}
            engine={engine}
            snapshot={snapshot}
          />
        </Suspense>
      )}

      <TouchJoystick
        enabled={viewport.isTouchDevice}
        gamepadConnected={snapshot.gamepadConnected}
        scene={snapshot.scene}
        modalOpen={activeModal !== 'none' || installGuideOpen}
        hasInteractable={snapshot.nearbyInteractable !== null}
        interactableKind={snapshot.nearbyInteractable?.kind ?? null}
        locale={snapshot.locale}
        autoAttack={snapshot.autoAttack}
        compact={viewport.isCompactLandscape}
        leftHanded={snapshot.settings.touchLeftHanded}
        showIdleGuide={snapshot.settings.touchShowIdleGuide}
        joystickScale={snapshot.settings.touchJoystickScale}
        onMoveAxis={handleTouchMove}
        onAimVector={handleTouchAimVector}
        onAimClear={handleTouchAimClear}
        onInteract={handleTouchInteract}
        onAttackHeld={handleTouchAttack}
      />

      {appUpdate.updateAvailable &&
        !appUpdate.bannerDismissed &&
        canShowUpdateBanner(snapshot.scene) && (
          <UpdateBanner
            locale={snapshot.locale}
            onUpdateNow={() => {
              void appUpdate.applyUpdate(() => engine.flushSaveNow());
            }}
            onDismiss={appUpdate.dismissBanner}
          />
        )}

      {viewport.isTouchDevice && viewport.isPortrait && !portraitDismissed && (
        <RotateOverlay locale={snapshot.locale} onDismiss={handleDismissPortrait} />
      )}
    </main>
  );
}
