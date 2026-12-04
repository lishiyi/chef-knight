import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import type { BiomeId, BlessingId, ControlMode } from '@/data';
import { createDebugActions } from '@/debug/debugActions';
import {
  GameEngine,
  type GameSceneState,
  type KeyBindings,
  type ReadonlyGameSnapshot,
  type SaveSettings,
} from '@/game/core';
import { HUD } from '@/ui/HUD';
import { InventoryBar } from '@/ui/InventoryBar';
import { RotateOverlay } from '@/ui/RotateOverlay';
import { TitleScreen } from '@/ui/TitleScreen';
import { TouchJoystick } from '@/ui/TouchJoystick';
import { UpdateBanner } from '@/ui/UpdateBanner';
import { useAppUpdateCheck } from '@/ui/useAppUpdateCheck';
import { useDeviceViewport } from '@/ui/useDeviceViewport';
import { usePwaInstall } from '@/ui/usePwaInstall';

// Lazy-loaded UI chunks shrink initial JS parse & stay independently cached across deploys
const ResultScreen = lazy(() =>
  import('@/ui/ResultScreen').then((m) => ({ default: m.ResultScreen })),
);
const DebugPanel = lazy(() =>
  import('@/debug/DebugPanel').then((m) => ({ default: m.DebugPanel })),
);
const AchievementsModal = lazy(() =>
  import('@/ui/AchievementsModal').then((m) => ({ default: m.AchievementsModal })),
);
const AddToHomeScreenModal = lazy(() =>
  import('@/ui/AddToHomeScreenModal').then((m) => ({
    default: m.AddToHomeScreenModal,
  })),
);
const BiomeSelectModal = lazy(() =>
  import('@/ui/BiomeSelectModal').then((m) => ({ default: m.BiomeSelectModal })),
);
const BlessingModal = lazy(() =>
  import('@/ui/BlessingModal').then((m) => ({ default: m.BlessingModal })),
);
const CookingModal = lazy(() =>
  import('@/ui/CookingModal').then((m) => ({ default: m.CookingModal })),
);
const EndingModal = lazy(() =>
  import('@/ui/EndingModal').then((m) => ({ default: m.EndingModal })),
);
const IntroComicModal = lazy(() =>
  import('@/ui/IntroComicModal').then((m) => ({ default: m.IntroComicModal })),
);
const QuestPanel = lazy(() =>
  import('@/ui/QuestPanel').then((m) => ({ default: m.QuestPanel })),
);
const SettingsModal = lazy(() =>
  import('@/ui/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const SkillTreeModal = lazy(() =>
  import('@/ui/SkillTreeModal').then((m) => ({ default: m.SkillTreeModal })),
);
const TrophyCabinetModal = lazy(() =>
  import('@/ui/TrophyCabinetModal').then((m) => ({
    default: m.TrophyCabinetModal,
  })),
);
const WeaponUnlockModal = lazy(() =>
  import('@/ui/WeaponUnlockModal').then((m) => ({
    default: m.WeaponUnlockModal,
  })),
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
  const debugActions = useMemo(() => createDebugActions(engine), [engine]);
  const viewport = useDeviceViewport();
  const appUpdate = useAppUpdateCheck();
  const pwaInstall = usePwaInstall();

  const [snapshot, setSnapshot] = useState<ReadonlyGameSnapshot>(() =>
    engine.getSnapshot(),
  );
  const [debugOpen, setDebugOpen] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const touchDefaultsApplied = useRef(false);

  const logicalViewport = useMemo(
    () =>
      computeLogicalViewport(
        viewport.width,
        viewport.height,
        viewport.isTouchDevice,
      ),
    [viewport.width, viewport.height, viewport.isTouchDevice],
  );

  useEffect(() => {
    const unsubscribe = engine.subscribeSnapshot(setSnapshot);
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
    const isPlaying =
      snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon';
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

  // Single authoritative keyboard shortcut listener (avoids Esc double-handling & F1 browser conflict)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'F1' ||
        event.key === 'F2' ||
        event.code === 'Backquote'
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
  }, [engine, installGuideOpen]);

  // Stable callbacks prevent memoized HUD & modal components from redundant work
  const handleGoToScene = useCallback(
    (scene: GameSceneState) => {
      engine.goToScene(scene);
    },
    [engine],
  );
  const handleSelectBlessing = useCallback(
    (blessingId: BlessingId) => {
      engine.selectBlessing(blessingId);
    },
    [engine],
  );
  const handleOpenQuests = useCallback(() => engine.openModal('quests'), [engine]);
  const handleOpenSkillTree = useCallback(
    () => engine.openModal('skill_tree'),
    [engine],
  );
  const handleOpenBiomes = useCallback(() => engine.openModal('biomes'), [engine]);
  const handleOpenCooking = useCallback(() => engine.openModal('cooking'), [engine]);
  const handleOpenTrophyCabinet = useCallback(
    () => engine.openModal('trophy_cabinet'),
    [engine],
  );
  const handleOpenWeaponRack = useCallback(
    () => engine.openModal('weapon_rack'),
    [engine],
  );
  const handleOpenAchievements = useCallback(
    () => engine.openModal('achievements'),
    [engine],
  );
  const handleOpenSettings = useCallback(
    () => engine.openModal('settings'),
    [engine],
  );
  const handleHostReunionFeast = useCallback(
    () => engine.hostReunionFeast(),
    [engine],
  );
  const handleDismissCritic = useCallback(
    () => engine.dismissGourmetCritic(),
    [engine],
  );
  const handleSelectRecipeFromCritic = useCallback(
    (recipeId: string) => engine.selectRecipeFromCritic(recipeId),
    [engine],
  );
  const handleSelectBiomeFromCritic = useCallback(
    (biomeId: BiomeId) => engine.selectBiomeFromCritic(biomeId),
    [engine],
  );
  const handleCloseModal = useCallback(() => engine.openModal('none'), [engine]);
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
  const handleToggleMuted = useCallback(
    () => engine.setMuted(!engine.getSnapshot().muted),
    [engine],
  );
  const handleToggleBgm = useCallback(
    () => engine.setBgmEnabled(!engine.getSnapshot().bgmEnabled),
    [engine],
  );
  const handleToggleDebug = useCallback(() => setDebugOpen((prev) => !prev), []);
  const handleEnterKitchen = useCallback(
    () => engine.startAdventureFromTitle(),
    [engine],
  );
  const handleReplayIntro = useCallback(() => {
    engine.goToScene('kitchen');
    engine.openModal('intro');
  }, [engine]);
  const handleResetSave = useCallback(() => engine.clearSave(), [engine]);
  const handleSelectRecipe = useCallback(
    (recipeId: string) => engine.selectRecipe(recipeId),
    [engine],
  );
  const handleClaimQuest = useCallback(
    (questId: string) => engine.claimQuest(questId),
    [engine],
  );
  const handlePurchaseSkill = useCallback(
    (nodeId: string) => engine.purchaseSkill(nodeId),
    [engine],
  );
  const handleEnterBiome = useCallback(
    (biomeId: BiomeId) => engine.enterBiomeDungeon(biomeId),
    [engine],
  );
  const handleUpdateSettings = useCallback(
    (patch: Partial<SaveSettings>) => engine.updateSettings(patch),
    [engine],
  );
  const handleSetKeyBinding = useCallback(
    (action: keyof KeyBindings, code: string) =>
      engine.setKeyBinding(action, code),
    [engine],
  );
  const handleResetKeyBindings = useCallback(
    () => engine.resetKeyBindings(),
    [engine],
  );
  const handleExportSave = useCallback(() => engine.exportSaveBase64(), [engine]);
  const handleImportSave = useCallback(
    (encoded: string) => engine.importSaveBase64(encoded),
    [engine],
  );
  const handleTouchMove = useCallback(
    (x: number, y: number) => engine.input.setTouchMoveAxis(x, y),
    [engine],
  );
  const handleTouchAimVector = useCallback(
    (dx: number, dy: number) => engine.input.setTouchAimVector(dx, dy),
    [engine],
  );
  const handleTouchAimClear = useCallback(
    () => engine.input.clearTouchAim(),
    [engine],
  );
  const handleTouchInteract = useCallback(
    () => engine.input.queueVirtualInteract(),
    [engine],
  );
  const handleTouchAttack = useCallback(
    (held: boolean) => engine.input.setTouchAttackHeld(held),
    [engine],
  );
  const handleDismissPortrait = useCallback(() => setPortraitDismissed(true), []);
  const handleOpenInstallGuide = useCallback(() => setInstallGuideOpen(true), []);
  const handleCloseInstallGuide = useCallback(
    () => setInstallGuideOpen(false),
    [],
  );
  const handleNativeInstall = useCallback(() => {
    void pwaInstall.triggerNativeInstall();
  }, [pwaInstall]);

  const activeModal = snapshot.activeModal;
  const showInstallPrompt = !pwaInstall.isStandalone && !pwaInstall.dismissed;
  const backdropBg =
    snapshot.scene === 'kitchen' ? 'bg-[#1c1410]' : 'bg-[#141013]';

  return (
    <main
      className={`relative flex h-[100dvh] w-screen touch-none items-center justify-center overflow-hidden select-none ${backdropBg}`}
    >
      <canvas
        ref={canvasRef}
        width={logicalViewport.width}
        height={logicalViewport.height}
        className={`max-h-full max-w-full cursor-crosshair touch-none ${
          viewport.isTouchDevice ? '' : 'rounded-lg shadow-2xl'
        }`}
        style={{
          aspectRatio: `${logicalViewport.width} / ${logicalViewport.height}`,
        }}
      />

      <HUD
        snapshot={snapshot}
        debugOpen={debugOpen}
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
              onReturnToKitchen={() => engine.goToScene('kitchen')}
              onOpenSkillTree={() => engine.openModal('skill_tree')}
              onOpenQuests={() => engine.openModal('quests')}
              onTallyTick={() => engine.sound.play('coin', { volumeScale: 0.42 })}
            />
          </Suspense>
        </div>
      )}

      {snapshot.scene !== 'result' &&
        !(
          snapshot.scene === 'kitchen' &&
          (viewport.isTouchDevice || viewport.isCompactLandscape)
        ) && (
          <InventoryBar
            snapshot={snapshot}
            isTouchDevice={viewport.isTouchDevice}
            isCompactLandscape={viewport.isCompactLandscape}
          />
        )}

      {/* Conditional lazy mounting: closed modals do zero work & stay code-split */}
      <Suspense fallback={null}>
        {activeModal === 'intro' && (
          <IntroComicModal open onContinue={() => engine.dismissIntroComic()} />
        )}
        {activeModal === 'cooking' && (
          <CookingModal
            open
            snapshot={snapshot}
            onSelectRecipe={handleSelectRecipe}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'quests' && (
          <QuestPanel
            open
            snapshot={snapshot}
            onClaimQuest={handleClaimQuest}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'skill_tree' && (
          <SkillTreeModal
            open
            snapshot={snapshot}
            compactDefaultList={viewport.isCompactLandscape || viewport.isPortrait}
            isTouchDevice={viewport.isTouchDevice}
            onPurchaseSkill={handlePurchaseSkill}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'biomes' && (
          <BiomeSelectModal
            open
            snapshot={snapshot}
            onEnterBiome={handleEnterBiome}
            onEquipWeapon={(weaponId) => engine.equipWeapon(weaponId)}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'achievements' && (
          <AchievementsModal
            open
            snapshot={snapshot}
            onHostReunionFeast={handleHostReunionFeast}
            onClose={handleCloseModal}
          />
        )}
        {(activeModal === 'trophy_cabinet' || activeModal === 'weapon_rack') && (
          <TrophyCabinetModal
            open
            snapshot={snapshot}
            initialTab={activeModal === 'weapon_rack' ? 'weapons' : 'trophies'}
            onEquipWeapon={(weaponId) => engine.equipWeapon(weaponId)}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'weapon_unlock' && snapshot.activeWeaponUnlockId && (
          <WeaponUnlockModal
            open
            weaponId={snapshot.activeWeaponUnlockId}
            onEquipNow={() => engine.dismissWeaponUnlockModal(true)}
            onKeepCurrent={() => engine.dismissWeaponUnlockModal(false)}
          />
        )}
        {activeModal === 'settings' && (
          <SettingsModal
            open
            snapshot={snapshot}
            isTouchDevice={viewport.isTouchDevice}
            currentBuildId={appUpdate.currentBuildId}
            updateAvailable={appUpdate.updateAvailable}
            updateStatus={appUpdate.status}
            onCheckUpdate={() => {
              void appUpdate.checkForUpdate(true);
            }}
            onApplyUpdate={() => {
              void appUpdate.applyUpdate(() => engine.flushSaveNow());
            }}
            onUpdateSettings={handleUpdateSettings}
            onSetKeyBinding={handleSetKeyBinding}
            onResetKeyBindings={handleResetKeyBindings}
            onExportSave={handleExportSave}
            onImportSave={handleImportSave}
            onClearSave={handleResetSave}
            onClose={handleCloseModal}
          />
        )}
        {activeModal === 'blessing' && (
          <BlessingModal
            open
            snapshot={snapshot}
            compact={viewport.isCompactLandscape}
            onSelectBlessing={handleSelectBlessing}
          />
        )}
        {activeModal === 'ending' && (
          <EndingModal
            open
            onContinueEndless={() => {
              engine.openModal('none');
              engine.goToScene('kitchen');
            }}
          />
        )}

        {installGuideOpen && (
          <AddToHomeScreenModal
            open
            locale={snapshot.locale}
            platform={pwaInstall.platform}
            canNativeInstall={pwaInstall.canNativeInstall}
            onNativeInstall={handleNativeInstall}
            onClose={handleCloseInstallGuide}
          />
        )}

        {debugOpen && (
          <DebugPanel
            open
            onClose={() => setDebugOpen(false)}
            snapshot={snapshot}
            actions={debugActions}
          />
        )}
      </Suspense>

      <TouchJoystick
        enabled={viewport.isTouchDevice}
        gamepadConnected={snapshot.gamepadConnected}
        scene={snapshot.scene}
        modalOpen={activeModal !== 'none' || installGuideOpen}
        hasInteractable={snapshot.nearbyInteractable !== null}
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
        (snapshot.scene !== 'dungeon' || snapshot.diagnostics.paused) && (
          <UpdateBanner
            locale={snapshot.locale}
            onUpdateNow={() => {
              void appUpdate.applyUpdate(() => engine.flushSaveNow());
            }}
            onDismiss={appUpdate.dismissBanner}
          />
        )}

      {viewport.isTouchDevice && viewport.isPortrait && !portraitDismissed && (
        <RotateOverlay
          locale={snapshot.locale}
          onDismiss={handleDismissPortrait}
        />
      )}
    </main>
  );
}
