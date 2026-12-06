import { memo, useMemo } from 'react';
import type { BiomeId, ControlMode } from '@/data';
import { type GameSceneState, getGamepadGlyphs, type ReadonlyGameSnapshot } from '@/game/core';
import { AchievementToast } from './hud/AchievementToast';
import { DungeonHUD } from './hud/DungeonHUD';
import { KitchenHUD } from './hud/KitchenHUD';
import { PauseOverlay } from './hud/PauseOverlay';
import { UtilityControls } from './hud/UtilityControls';

export interface HUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly debugOpen: boolean;
  readonly debugEnabled?: boolean;
  readonly isTouchDevice?: boolean;
  readonly isCompactLandscape?: boolean;
  readonly canFullscreen?: boolean;
  readonly isFullscreen?: boolean;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onOpenQuests: () => void;
  readonly onOpenSkillTree: () => void;
  readonly onOpenBiomes: () => void;
  readonly onOpenCooking: () => void;
  readonly onOpenTrophyCabinet: () => void;
  readonly onOpenWeaponRack: () => void;
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onDismissCritic?: () => void;
  readonly onSelectRecipeFromCritic?: (recipeId: string) => void;
  readonly onSelectBiomeFromCritic?: (biomeId: BiomeId) => void;
  readonly onPauseDungeon: () => void;
  readonly onResumePause: () => void;
  readonly onToggleFullscreen?: () => void;
  readonly onInteract?: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleMuted: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleDebug: () => void;
}

/**
 * Lightweight HUD router composing memoized KitchenHUD, DungeonHUD,
 * PauseOverlay, UtilityControls, and AchievementToast sub-components.
 */
export const HUD = memo(function HUD({
  snapshot,
  debugOpen,
  debugEnabled = false,
  isTouchDevice = false,
  isCompactLandscape = false,
  canFullscreen = false,
  isFullscreen = false,
  onGoToScene,
  onOpenQuests,
  onOpenSkillTree,
  onOpenBiomes,
  onOpenCooking,
  onOpenTrophyCabinet,
  onOpenWeaponRack,
  onOpenAchievements,
  onOpenSettings,
  onHostReunionFeast,
  onDismissCritic,
  onSelectRecipeFromCritic,
  onSelectBiomeFromCritic,
  onPauseDungeon,
  onResumePause,
  onToggleFullscreen,
  onInteract,
  onSetControlMode,
  onSetAutoAttack,
  onToggleMuted,
  onToggleBgm,
  onToggleDebug,
}: HUDProps) {
  const isKitchenOrResult = snapshot.scene === 'kitchen' || snapshot.scene === 'result';
  const utilitySize = isKitchenOrResult ? 'kitchen' : 'dungeon';
  const unlockedAchievementCount = snapshot.unlockedAchievements.length;

  const utilityControls = useMemo(
    () => (
      <UtilityControls
        size={utilitySize}
        locale={snapshot.locale}
        unlockedAchievementCount={unlockedAchievementCount}
        controlMode={snapshot.controlMode}
        bgmEnabled={snapshot.bgmEnabled}
        muted={snapshot.muted}
        debugEnabled={debugEnabled}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
        canFullscreen={canFullscreen}
        isFullscreen={isFullscreen}
        onOpenAchievements={onOpenAchievements}
        onOpenSettings={onOpenSettings}
        onToggleFullscreen={onToggleFullscreen}
        onSetControlMode={onSetControlMode}
        onToggleBgm={onToggleBgm}
        onToggleMuted={onToggleMuted}
        onToggleDebug={onToggleDebug}
      />
    ),
    [
      utilitySize,
      snapshot.locale,
      unlockedAchievementCount,
      snapshot.controlMode,
      snapshot.bgmEnabled,
      snapshot.muted,
      debugEnabled,
      isTouchDevice,
      isCompactLandscape,
      canFullscreen,
      isFullscreen,
      onOpenAchievements,
      onOpenSettings,
      onToggleFullscreen,
      onSetControlMode,
      onToggleBgm,
      onToggleMuted,
      onToggleDebug,
    ],
  );

  if (snapshot.scene === 'title') {
    return null;
  }

  return (
    <>
      {isKitchenOrResult ? (
        <KitchenHUD
          snapshot={snapshot}
          debugOpen={debugOpen}
          debugEnabled={debugEnabled}
          isTouchDevice={isTouchDevice}
          isCompactLandscape={isCompactLandscape}
          utilityControls={utilityControls}
          onOpenQuests={onOpenQuests}
          onOpenSkillTree={onOpenSkillTree}
          onOpenBiomes={onOpenBiomes}
          onOpenCooking={onOpenCooking}
          onOpenTrophyCabinet={onOpenTrophyCabinet}
          onOpenWeaponRack={onOpenWeaponRack}
          onHostReunionFeast={onHostReunionFeast}
          onToggleDebug={onToggleDebug}
          onDismissCritic={onDismissCritic}
          onSelectRecipeFromCritic={onSelectRecipeFromCritic}
          onSelectBiomeFromCritic={onSelectBiomeFromCritic}
        />
      ) : (
        <DungeonHUD
          snapshot={snapshot}
          debugOpen={debugOpen}
          isTouchDevice={isTouchDevice}
          isCompactLandscape={isCompactLandscape}
          utilityControls={utilityControls}
          onGoToScene={onGoToScene}
          onOpenQuests={onOpenQuests}
          onPauseDungeon={onPauseDungeon}
          onSetAutoAttack={onSetAutoAttack}
        />
      )}

      <AchievementToast
        scene={snapshot.scene}
        activeModal={snapshot.activeModal}
        debugOpen={debugOpen}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
        hasSignatureSkills={snapshot.unlockedSignatureSkills.length > 0}
        achievementToast={snapshot.achievementToast}
        trophyFlashRatio={snapshot.trophyFlashRatio}
        trophyToast={snapshot.trophyToast}
        synergyToast={snapshot.synergyToast}
        onboardingHint={snapshot.onboardingHint}
        uiNotice={snapshot.uiNotice}
        nearbyInteractable={snapshot.nearbyInteractable}
        gamepadConfirmGlyph={
          snapshot.lastInputKind === 'gamepad'
            ? getGamepadGlyphs(snapshot.gamepadLayout).confirm
            : null
        }
        onInteract={onInteract}
      />

      <PauseOverlay
        open={snapshot.scene === 'dungeon' && snapshot.diagnostics.paused}
        locale={snapshot.locale}
        onResume={onResumePause}
      />
    </>
  );
});
