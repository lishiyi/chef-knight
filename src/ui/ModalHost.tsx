import { lazy, memo, Suspense, useCallback } from 'react';
import {
  type BiomeId,
  type BlessingId,
  type DungeonDifficulty,
  type Locale,
  t,
  type WeaponId,
} from '@/data';
import type { ColdGameSnapshot, GameEngine, KeyBindings, SaveSettings } from '@/game/core';
import type { AppUpdateState } from '@/ui/useAppUpdateCheck';
import type { DeviceViewportState } from '@/ui/useDeviceViewport';
import { useEngineColdShallowSlice, useEngineFullSnapshot } from '@/ui/useEngineStore';
import type { PwaInstallState } from '@/ui/usePwaInstall';

// Lazy-loaded modal chunks shrink initial JS parse & stay independently cached across deploys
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
const QuestPanel = lazy(() => import('@/ui/QuestPanel').then((m) => ({ default: m.QuestPanel })));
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

export interface ModalHostProps {
  readonly engine: GameEngine;
  readonly viewport: DeviceViewportState;
  readonly appUpdate: AppUpdateState;
  readonly pwaInstall: PwaInstallState;
  readonly installGuideOpen: boolean;
  readonly onCloseInstallGuide: () => void;
  readonly onNativeInstall: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onResetSave: () => void;
}

const selectModalHostShell = (cold: ColdGameSnapshot) => ({
  activeModal: cold.activeModal,
  locale: cold.locale,
});

const ActiveModalContent = memo(function ActiveModalContent({
  engine,
  viewport,
  appUpdate,
  onHostReunionFeast,
  onResetSave,
}: {
  readonly engine: GameEngine;
  readonly viewport: DeviceViewportState;
  readonly appUpdate: AppUpdateState;
  readonly onHostReunionFeast: () => void;
  readonly onResetSave: () => void;
}) {
  const snapshot = useEngineFullSnapshot(engine, 'any');

  const handleCloseModal = useCallback(() => engine.openModal('none'), [engine]);
  const handleDismissIntroComic = useCallback(() => engine.dismissIntroComic(), [engine]);
  const handleSelectRecipe = useCallback(
    (recipeId: string) => engine.selectRecipe(recipeId),
    [engine],
  );
  const handleClaimQuest = useCallback((questId: string) => engine.claimQuest(questId), [engine]);
  const handlePurchaseSkill = useCallback(
    (nodeId: string) => engine.purchaseSkill(nodeId),
    [engine],
  );
  const handleEnterBiome = useCallback(
    (biomeId: BiomeId) => engine.enterBiomeDungeon(biomeId),
    [engine],
  );
  const handleSelectDifficulty = useCallback(
    (difficulty: DungeonDifficulty) => engine.setPreferredDifficulty(difficulty),
    [engine],
  );
  const handleMarkFeaturedWeaponPrompted = useCallback(
    () => engine.markDailyFeaturedWeaponPrompted(),
    [engine],
  );
  const handleDisableFeaturedWeaponPrompt = useCallback(
    () => engine.disableDailyFeaturedWeaponPrompt(),
    [engine],
  );
  const handleEquipWeapon = useCallback(
    (weaponId: WeaponId) => engine.equipWeapon(weaponId),
    [engine],
  );
  const handleRefineWeapon = useCallback(
    (weaponId: WeaponId) => engine.refineWeapon(weaponId),
    [engine],
  );
  const handleEquipUnlockedWeapon = useCallback(
    () => engine.dismissWeaponUnlockModal(true),
    [engine],
  );
  const handleKeepCurrentWeapon = useCallback(
    () => engine.dismissWeaponUnlockModal(false),
    [engine],
  );
  const handleUpdateSettings = useCallback(
    (patch: Partial<SaveSettings>) => engine.updateSettings(patch),
    [engine],
  );
  const handleSetKeyBinding = useCallback(
    (action: keyof KeyBindings, code: string) => engine.setKeyBinding(action, code),
    [engine],
  );
  const handleResetKeyBindings = useCallback(() => engine.resetKeyBindings(), [engine]);
  const handleExportSave = useCallback(() => engine.exportSaveBase64(), [engine]);
  const handleImportSave = useCallback(
    (encoded: string) => engine.importSaveBase64(encoded),
    [engine],
  );
  const handleSelectBlessing = useCallback(
    (blessingId: BlessingId) => engine.selectBlessing(blessingId),
    [engine],
  );
  const handleContinueEndless = useCallback(() => {
    engine.openModal('none');
    engine.goToScene('kitchen');
  }, [engine]);
  const handleCheckUpdate = useCallback(() => {
    void appUpdate.checkForUpdate(true);
  }, [appUpdate]);
  const handleApplyUpdate = useCallback(() => {
    void appUpdate.applyUpdate(() => engine.flushSaveNow());
  }, [appUpdate, engine]);

  const activeModal = snapshot.activeModal;

  return (
    <>
      {activeModal === 'intro' && (
        <IntroComicModal open locale={snapshot.locale} onContinue={handleDismissIntroComic} />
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
          onSelectDifficulty={handleSelectDifficulty}
          onEquipWeapon={handleEquipWeapon}
          onMarkFeaturedWeaponPrompted={handleMarkFeaturedWeaponPrompted}
          onDisableFeaturedWeaponPrompt={handleDisableFeaturedWeaponPrompt}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'achievements' && (
        <AchievementsModal
          open
          snapshot={snapshot}
          onHostReunionFeast={onHostReunionFeast}
          onClose={handleCloseModal}
        />
      )}
      {(activeModal === 'trophy_cabinet' || activeModal === 'weapon_rack') && (
        <TrophyCabinetModal
          open
          snapshot={snapshot}
          initialTab={activeModal === 'weapon_rack' ? 'weapons' : 'trophies'}
          onEquipWeapon={handleEquipWeapon}
          onRefineWeapon={handleRefineWeapon}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'weapon_unlock' && snapshot.activeWeaponUnlockId && (
        <WeaponUnlockModal
          open
          locale={snapshot.locale}
          weaponId={snapshot.activeWeaponUnlockId}
          onEquipNow={handleEquipUnlockedWeapon}
          onKeepCurrent={handleKeepCurrentWeapon}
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
          onCheckUpdate={handleCheckUpdate}
          onApplyUpdate={handleApplyUpdate}
          onUpdateSettings={handleUpdateSettings}
          onSelectDifficulty={handleSelectDifficulty}
          onSetKeyBinding={handleSetKeyBinding}
          onResetKeyBindings={handleResetKeyBindings}
          onExportSave={handleExportSave}
          onImportSave={handleImportSave}
          onClearSave={onResetSave}
          onClose={handleCloseModal}
        />
      )}
      {activeModal === 'blessing' && (
        <BlessingModal
          open
          snapshot={snapshot}
          compact={viewport.isCompactLandscape}
          isTouchDevice={viewport.isTouchDevice}
          onSelectBlessing={handleSelectBlessing}
        />
      )}
      {activeModal === 'ending' && (
        <EndingModal open locale={snapshot.locale} onContinueEndless={handleContinueEndless} />
      )}
    </>
  );
});

function ModalLoadingFallback({ locale }: { readonly locale: Locale }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/35 backdrop-blur-[1px]"
    >
      <div className="flex items-center gap-2 rounded-full border-2 border-[#b47b33]/80 bg-[#2b180c]/95 px-4 py-2 text-xs font-black text-amber-100 shadow-lg">
        <span
          aria-hidden="true"
          className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-200/35 border-t-amber-300"
        />
        <span>{t(locale, 'modal_loading')}</span>
      </div>
    </div>
  );
}

/**
 * Central host for all non-first-paint modals.
 * Subscribes only to the cold `activeModal` / `locale` slice while closed so 20Hz dungeon
 * ticks never trigger ModalHost re-renders.
 */
export const ModalHost = memo(function ModalHost({
  engine,
  viewport,
  appUpdate,
  pwaInstall,
  installGuideOpen,
  onCloseInstallGuide,
  onNativeInstall,
  onHostReunionFeast,
  onResetSave,
}: ModalHostProps) {
  const { activeModal, locale } = useEngineColdShallowSlice(engine, selectModalHostShell);

  if (activeModal === 'none' && !installGuideOpen) {
    return null;
  }

  return (
    <Suspense fallback={<ModalLoadingFallback locale={locale} />}>
      {activeModal !== 'none' && (
        <ActiveModalContent
          engine={engine}
          viewport={viewport}
          appUpdate={appUpdate}
          onHostReunionFeast={onHostReunionFeast}
          onResetSave={onResetSave}
        />
      )}
      {installGuideOpen && (
        <AddToHomeScreenModal
          open
          locale={locale}
          platform={pwaInstall.platform}
          canNativeInstall={pwaInstall.canNativeInstall}
          onNativeInstall={onNativeInstall}
          onClose={onCloseInstallGuide}
        />
      )}
    </Suspense>
  );
});
