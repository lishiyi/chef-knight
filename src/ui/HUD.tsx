import { memo, useMemo } from 'react';
import type { BiomeId, ControlMode } from '@/data';
import {
  type ColdGameSnapshot,
  type GameEngine,
  type GameSceneState,
  getGamepadGlyphs,
  type ReadonlyGameSnapshot,
} from '@/game/core';
import {
  useEngineColdShallowSlice,
  useEngineColdSlice,
  useEngineShallowSlice,
} from '@/ui/useEngineStore';
import { AchievementToast } from './hud/AchievementToast';
import { DungeonHUD } from './hud/DungeonHUD';
import { KitchenHUD } from './hud/KitchenHUD';
import { PauseOverlay } from './hud/PauseOverlay';
import { UtilityControls } from './hud/UtilityControls';
import { RogueliteHUD } from './roguelite/RogueliteHUD';

export interface HUDProps {
  readonly engine: GameEngine;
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
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onHostReunionFeast: () => void;
  readonly onDismissCritic?: () => void;
  readonly onSelectRecipeFromCritic?: (recipeId: string) => void;
  readonly onSelectBiomeFromCritic?: (biomeId: BiomeId) => void;
  readonly onPauseDungeon: () => void;
  readonly onResumePause: () => void;
  readonly onExitRoguelite?: () => void;
  readonly onToggleFullscreen?: () => void;
  readonly onInteract?: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleMuted: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleDebug: () => void;
}

const selectScene = (cold: ColdGameSnapshot) => cold.scene;

const selectUtilityControlsState = (cold: ColdGameSnapshot) => ({
  locale: cold.locale,
  unlockedAchievementCount: cold.unlockedAchievements.length,
  controlMode: cold.controlMode,
  bgmEnabled: cold.bgmEnabled,
  muted: cold.muted,
});

const selectToastState = (s: ReadonlyGameSnapshot) => ({
  locale: s.locale,
  scene: s.scene,
  activeModal: s.activeModal,
  hasSignatureSkills: s.unlockedSignatureSkills.length > 0,
  achievementToast: s.achievementToast,
  trophyFlashRatio: s.trophyFlashRatio,
  trophyToast: s.trophyToast,
  synergyToast: s.synergyToast,
  onboardingHint: s.onboardingHint,
  uiNotice: s.uiNotice,
  nearbyInteractable: s.nearbyInteractable,
  gamepadConfirmGlyph:
    s.lastInputKind === 'gamepad' ? getGamepadGlyphs(s.gamepadLayout).confirm : null,
});

const selectPauseState = (s: ReadonlyGameSnapshot) => ({
  open:
    (s.scene === 'dungeon' || (s.scene === 'roguelite' && s.rogueliteCold.phase === 'combat')) &&
    s.diagnostics.paused &&
    s.activeModal === 'none',
  locale: s.locale,
  bgmEnabled: s.bgmEnabled,
  muted: s.muted,
});

const UtilityControlsBridge = memo(function UtilityControlsBridge({
  engine,
  size,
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
}: {
  readonly engine: GameEngine;
  readonly size: 'kitchen' | 'dungeon';
  readonly debugEnabled: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly canFullscreen: boolean;
  readonly isFullscreen: boolean;
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onToggleFullscreen?: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onToggleBgm: () => void;
  readonly onToggleMuted: () => void;
  readonly onToggleDebug: () => void;
}) {
  const { locale, unlockedAchievementCount, controlMode, bgmEnabled, muted } =
    useEngineColdShallowSlice(engine, selectUtilityControlsState);

  return (
    <UtilityControls
      size={size}
      locale={locale}
      unlockedAchievementCount={unlockedAchievementCount}
      controlMode={controlMode}
      bgmEnabled={bgmEnabled}
      muted={muted}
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
  );
});

const AchievementToastBridge = memo(function AchievementToastBridge({
  engine,
  debugOpen,
  isTouchDevice,
  isCompactLandscape,
  onInteract,
}: {
  readonly engine: GameEngine;
  readonly debugOpen: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly onInteract?: () => void;
}) {
  const state = useEngineShallowSlice(engine, selectToastState, 'any');
  return (
    <AchievementToast
      locale={state.locale}
      scene={state.scene}
      activeModal={state.activeModal}
      debugOpen={debugOpen}
      isTouchDevice={isTouchDevice}
      isCompactLandscape={isCompactLandscape}
      hasSignatureSkills={state.hasSignatureSkills}
      achievementToast={state.achievementToast}
      trophyFlashRatio={state.trophyFlashRatio}
      trophyToast={state.trophyToast}
      synergyToast={state.synergyToast}
      onboardingHint={state.onboardingHint}
      uiNotice={state.uiNotice}
      nearbyInteractable={state.nearbyInteractable}
      gamepadConfirmGlyph={state.gamepadConfirmGlyph}
      onInteract={onInteract}
    />
  );
});

const PauseOverlayBridge = memo(function PauseOverlayBridge({
  engine,
  onResume,
  onToggleBgm,
  onToggleMuted,
  onOpenSettings,
}: {
  readonly engine: GameEngine;
  readonly onResume: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleMuted: () => void;
  readonly onOpenSettings: () => void;
}) {
  const { open, locale, bgmEnabled, muted } = useEngineShallowSlice(
    engine,
    selectPauseState,
    'any',
  );
  return (
    <PauseOverlay
      open={open}
      locale={locale}
      bgmEnabled={bgmEnabled}
      muted={muted}
      onResume={onResume}
      onToggleBgm={onToggleBgm}
      onToggleMuted={onToggleMuted}
      onOpenSettings={onOpenSettings}
    />
  );
});

/**
 * Lightweight HUD router composing granularly subscribed KitchenHUD, DungeonHUD,
 * PauseOverlay, UtilityControls, and AchievementToast sub-components.
 */
export const HUD = memo(function HUD({
  engine,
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
  onOpenAchievements,
  onOpenSettings,
  onHostReunionFeast,
  onDismissCritic,
  onSelectRecipeFromCritic,
  onSelectBiomeFromCritic,
  onPauseDungeon,
  onResumePause,
  onExitRoguelite,
  onToggleFullscreen,
  onInteract,
  onSetControlMode,
  onSetAutoAttack,
  onToggleMuted,
  onToggleBgm,
  onToggleDebug,
}: HUDProps) {
  const scene = useEngineColdSlice(engine, selectScene);
  const isKitchenOrResult = scene === 'kitchen' || scene === 'result';
  const utilitySize = isKitchenOrResult ? 'kitchen' : 'dungeon';

  const utilityControls = useMemo(
    () => (
      <UtilityControlsBridge
        engine={engine}
        size={utilitySize}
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
      engine,
      utilitySize,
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

  if (scene === 'title') {
    return null;
  }

  return (
    <>
      {scene === 'roguelite' ? (
        <RogueliteHUD
          engine={engine}
          isTouchDevice={isTouchDevice}
          isCompactLandscape={isCompactLandscape}
          utilityControls={utilityControls}
          onPause={onPauseDungeon}
          onSetAutoAttack={onSetAutoAttack}
          onExitRoguelite={onExitRoguelite ?? (() => engine.exitRogueliteToTitle())}
        />
      ) : isKitchenOrResult ? (
        <KitchenHUD
          engine={engine}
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
          onHostReunionFeast={onHostReunionFeast}
          onToggleDebug={onToggleDebug}
          onDismissCritic={onDismissCritic}
          onSelectRecipeFromCritic={onSelectRecipeFromCritic}
          onSelectBiomeFromCritic={onSelectBiomeFromCritic}
        />
      ) : (
        <DungeonHUD
          engine={engine}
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

      <AchievementToastBridge
        engine={engine}
        debugOpen={debugOpen}
        isTouchDevice={isTouchDevice}
        isCompactLandscape={isCompactLandscape}
        onInteract={onInteract}
      />

      <PauseOverlayBridge
        engine={engine}
        onResume={onResumePause}
        onToggleBgm={onToggleBgm}
        onToggleMuted={onToggleMuted}
        onOpenSettings={onOpenSettings}
      />
    </>
  );
});
