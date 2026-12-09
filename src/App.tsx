import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, KITCHEN_ARENA_SIZE } from '@/config/constants';
import { type BiomeId, CORE_SPRITES, type ControlMode, type DungeonDifficulty, t } from '@/data';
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

  const handleCauldronRushClick = useCallback(() => {
    const snap = engine.getSnapshot();
    if (!snap.cooking.rushUnlocked || snap.cooking.emberCharcoal <= 0) return;
    if (snap.cooking.harvestRushRemainingSec > 0) {
      engine.stokeKitchenRush();
    } else {
      engine.activateHarvestRush();
    }
  }, [engine]);

  // Brief micro-burst edge pulse + floating +Xs spark when stoking active Rush
  const prevStokeNonceRef = useRef(snapshot.cooking.rushStokeNonce);
  const [stokeEdgePulse, setStokeEdgePulse] = useState(false);
  const [stokeFloatVisible, setStokeFloatVisible] = useState(false);
  useEffect(() => {
    const prev = prevStokeNonceRef.current;
    const next = snapshot.cooking.rushStokeNonce;
    prevStokeNonceRef.current = next;
    if (next <= prev || snapshot.scene !== 'kitchen') return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const allowPulse = snapshot.settings.hitFlashEnabled && !prefersReduced;
    setStokeFloatVisible(true);
    if (allowPulse) setStokeEdgePulse(true);
    const pulseTimer = allowPulse ? window.setTimeout(() => setStokeEdgePulse(false), 300) : null;
    const floatTimer = window.setTimeout(() => setStokeFloatVisible(false), 620);
    return () => {
      if (pulseTimer !== null) window.clearTimeout(pulseTimer);
      window.clearTimeout(floatTimer);
    };
  }, [snapshot.cooking.rushStokeNonce, snapshot.scene, snapshot.settings.hitFlashEnabled]);

  const activeModal = snapshot.activeModal;
  const locale = snapshot.settings.locale;
  const showInstallPrompt = !pwaInstall.isStandalone && !pwaInstall.dismissed;
  const backdropBg = snapshot.scene === 'kitchen' ? 'bg-[#1c1410]' : 'bg-[#141013]';
  const showCauldronHarvestRushBtn =
    snapshot.scene === 'kitchen' && activeModal === 'none' && snapshot.cooking.rushUnlocked;
  const isRushActive = snapshot.cooking.harvestRushRemainingSec > 0;
  const hasEmberCharcoal = snapshot.cooking.emberCharcoal > 0;
  const fmtCharcoalSec = Number(snapshot.cooking.charcoalRushDurationSec.toFixed(2));
  const cauldronScreenX =
    KITCHEN_CAULDRON_ANCHOR.x - (KITCHEN_ARENA_SIZE.width - logicalViewport.width) / 2;
  const cauldronScreenY =
    KITCHEN_CAULDRON_ANCHOR.bottomY + 10 - (KITCHEN_ARENA_SIZE.height - logicalViewport.height) / 2;
  const cauldronBtnLeftPct = (cauldronScreenX / logicalViewport.width) * 100;
  const cauldronBtnTopPct = (cauldronScreenY / logicalViewport.height) * 100;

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
        {stokeEdgePulse && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 rounded-lg shadow-[inset_0_0_68px_rgba(251,146,60,0.52)] transition-opacity duration-300"
          />
        )}
        {showCauldronHarvestRushBtn && (
          <div
            style={{
              left: `${cauldronBtnLeftPct}%`,
              top: `${cauldronBtnTopPct}%`,
            }}
            className="pointer-events-none absolute z-20 -translate-x-1/2"
          >
            {stokeFloatVisible && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 animate-bounce whitespace-nowrap rounded-full bg-amber-950/90 px-2 py-0.5 font-mono text-[11px] font-black text-amber-300 shadow"
              >
                🔥 +{fmtCharcoalSec}s
              </div>
            )}
            <button
              type="button"
              data-testid="cauldron-harvest-rush-btn"
              data-rush-state={isRushActive ? 'stoke' : 'ignite'}
              disabled={!hasEmberCharcoal}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleCauldronRushClick();
              }}
              title={
                !hasEmberCharcoal
                  ? t(locale, 'rush_need_charcoal_hint')
                  : isRushActive
                    ? `${t(locale, 'rush_stoke_btn')} +${fmtCharcoalSec}s (${t(locale, 'rush_active_tooltip')})`
                    : `${t(locale, 'rush_ignite_btn')} +${fmtCharcoalSec}s (${t(locale, 'rush_active_tooltip')})`
              }
              className={`pointer-events-auto flex items-center gap-1 whitespace-nowrap rounded-full border-2 font-black transition ${
                viewport.isCompactLandscape
                  ? 'px-2 py-0.5 text-[11px]'
                  : 'px-3 py-1 text-xs sm:text-sm'
              } ${
                !hasEmberCharcoal
                  ? 'cursor-not-allowed border-stone-500/75 bg-stone-800/85 text-stone-300 opacity-75 grayscale'
                  : isRushActive
                    ? 'border-yellow-200 bg-gradient-to-b from-amber-400 via-orange-500 to-red-600 text-amber-50 shadow-[0_0_20px_rgba(251,146,60,0.9),0_4px_10px_rgba(0,0,0,0.45)] hover:brightness-110 active:scale-95'
                    : 'border-amber-300 bg-gradient-to-b from-orange-500 via-orange-600 to-amber-700 text-amber-50 shadow-[0_0_16px_rgba(251,146,60,0.75),0_4px_10px_rgba(0,0,0,0.45)] hover:brightness-110 active:scale-95'
              }`}
            >
              <img
                src={CORE_SPRITES.emberCharcoal}
                alt=""
                className={
                  viewport.isCompactLandscape
                    ? 'h-3.5 w-3.5 shrink-0 object-contain'
                    : 'h-4 w-4 shrink-0 object-contain'
                }
              />
              <span>
                {isRushActive
                  ? `🔥 ${t(locale, 'rush_stoke_btn')} +${fmtCharcoalSec}s`
                  : viewport.isCompactLandscape
                    ? `🔥 +${fmtCharcoalSec}s`
                    : `🔥 ${t(locale, 'rush_ignite_btn')} +${fmtCharcoalSec}s`}
              </span>
              <span
                data-testid="cauldron-charcoal-count"
                className={`rounded-full px-1.5 py-px font-mono text-[10px] tabular-nums ${
                  hasEmberCharcoal ? 'bg-black/35 text-amber-200' : 'bg-black/40 text-stone-400'
                }`}
              >
                ×{snapshot.cooking.emberCharcoal}
              </span>
            </button>
          </div>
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
