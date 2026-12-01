import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import type { BiomeId, ControlMode } from '@/data';
import { DebugPanel } from '@/debug/DebugPanel';
import { createDebugActions } from '@/debug/debugActions';
import {
  GameEngine,
  type GameSceneState,
  type KeyBindings,
  type ReadonlyGameSnapshot,
  type SaveSettings,
} from '@/game/core';
import { AchievementsModal } from '@/ui/AchievementsModal';
import { BiomeSelectModal } from '@/ui/BiomeSelectModal';
import { CookingModal } from '@/ui/CookingModal';
import { EndingModal } from '@/ui/EndingModal';
import { HUD } from '@/ui/HUD';
import { IntroComicModal } from '@/ui/IntroComicModal';
import { InventoryBar } from '@/ui/InventoryBar';
import { QuestPanel } from '@/ui/QuestPanel';
import { ResultScreen } from '@/ui/ResultScreen';
import { RotateOverlay } from '@/ui/RotateOverlay';
import { SettingsModal } from '@/ui/SettingsModal';
import { SkillTreeModal } from '@/ui/SkillTreeModal';
import { TitleScreen } from '@/ui/TitleScreen';
import { TouchJoystick } from '@/ui/TouchJoystick';
import { UpdateBanner } from '@/ui/UpdateBanner';
import { useAppUpdateCheck } from '@/ui/useAppUpdateCheck';
import { useDeviceViewport } from '@/ui/useDeviceViewport';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useMemo(() => new GameEngine(), []);
  const debugActions = useMemo(() => createDebugActions(engine), [engine]);
  const viewport = useDeviceViewport();
  const appUpdate = useAppUpdateCheck();

  const [snapshot, setSnapshot] = useState<ReadonlyGameSnapshot>(() =>
    engine.getSnapshot(),
  );
  const [debugOpen, setDebugOpen] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const touchDefaultsApplied = useRef(false);

  useEffect(() => {
    const unsubscribe = engine.subscribeSnapshot(setSnapshot);
    const canvas = canvasRef.current;
    if (canvas) {
      engine.attachCanvas(canvas);
    }
    engine.start();

    // Reliably unlock WebAudio on first touch/click gesture (iOS Safari / Android Chrome)
    const unlockAudio = () => engine.sound.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true, once: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      unsubscribe();
      engine.stop();
      engine.detachCanvas();
    };
  }, [engine]);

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
        const snap = engine.getSnapshot();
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
  }, [engine]);

  // Stable callbacks prevent memoized HUD & modal components from redundant work
  const handleGoToScene = useCallback(
    (scene: GameSceneState) => {
      engine.goToScene(scene);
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
  const handleOpenAchievements = useCallback(
    () => engine.openModal('achievements'),
    [engine],
  );
  const handleOpenSettings = useCallback(
    () => engine.openModal('settings'),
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
  const handleTouchInteract = useCallback(
    () => engine.input.queueVirtualInteract(),
    [engine],
  );
  const handleTouchAttack = useCallback(
    (held: boolean) => engine.input.setTouchAttackHeld(held),
    [engine],
  );
  const handleDismissPortrait = useCallback(() => setPortraitDismissed(true), []);

  const activeModal = snapshot.activeModal;

  return (
    <main className="relative flex h-[100dvh] w-screen touch-none items-center justify-center overflow-hidden bg-stone-950 select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="max-h-full max-w-full cursor-crosshair touch-none rounded-lg shadow-2xl"
        style={{ aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}` }}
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
        onOpenAchievements={handleOpenAchievements}
        onOpenSettings={handleOpenSettings}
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
            onEnterKitchen={handleEnterKitchen}
            onReplayIntro={handleReplayIntro}
            onOpenSettings={handleOpenSettings}
            onResetSave={handleResetSave}
          />
        </div>
      )}

      {snapshot.scene === 'result' && activeModal !== 'ending' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center bg-[#140b06]/60 p-4 backdrop-blur-xs">
          <ResultScreen
            snapshot={snapshot}
            onReturnToKitchen={() => engine.goToScene('kitchen')}
            onRetryDungeon={() => engine.goToScene('dungeon')}
          />
        </div>
      )}

      <InventoryBar
        snapshot={snapshot}
        isTouchDevice={viewport.isTouchDevice}
        isCompactLandscape={viewport.isCompactLandscape}
      />

      {/* Conditional mounting: closed modals do zero work during 20Hz dungeon frames */}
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
          onPurchaseSkill={handlePurchaseSkill}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'biomes' && (
        <BiomeSelectModal
          open
          snapshot={snapshot}
          onEnterBiome={handleEnterBiome}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'achievements' && (
        <AchievementsModal
          open
          snapshot={snapshot}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          open
          snapshot={snapshot}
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
      {activeModal === 'ending' && (
        <EndingModal
          open
          onContinueEndless={() => {
            engine.openModal('none');
            engine.goToScene('kitchen');
          }}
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

      <TouchJoystick
        enabled={viewport.isTouchDevice}
        scene={snapshot.scene}
        modalOpen={activeModal !== 'none'}
        hasInteractable={snapshot.nearbyInteractable !== null}
        autoAttack={snapshot.autoAttack}
        compact={viewport.isCompactLandscape}
        onMoveAxis={handleTouchMove}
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
