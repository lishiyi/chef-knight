import type { TimeScaleOption } from '@/config/constants';
import { resetFeatureFlags, type FeatureFlagKey } from '@/config/featureFlags';
import type { ControlMode } from '@/data';
import type { GameEngine, GameSceneState } from '@/game/core';

export interface DebugActions {
  readonly setTimeScale: (scale: TimeScaleOption) => void;
  readonly setMoveSpeedMultiplier: (mult: number) => void;
  readonly setControlMode: (mode: ControlMode) => void;
  readonly togglePause: (paused: boolean) => void;
  readonly resetRun: () => void;
  readonly clearSave: () => void;
  readonly goToScene: (scene: GameSceneState) => boolean;
  readonly setFeatureFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  readonly resetAllFeatureFlags: () => void;
}

/**
 * Narrow command bridge between React DebugPanel and pure-TS GameEngine.
 * Expanded in M4 & Phase 3 with god-mode, resource injection, layer skip, etc.
 */
export function createDebugActions(engine: GameEngine): DebugActions {
  return {
    setTimeScale: (scale) => engine.setTimeScale(scale),
    setMoveSpeedMultiplier: (mult) => engine.setMoveSpeedMultiplier(mult),
    setControlMode: (mode) => engine.setControlMode(mode),
    togglePause: (paused) => engine.setPaused(paused),
    resetRun: () => engine.resetRun(),
    clearSave: () => engine.clearSave(),
    goToScene: (scene) => engine.goToScene(scene),
    setFeatureFlag: (key, enabled) => engine.toggleFeatureFlag(key, enabled),
    resetAllFeatureFlags: () => resetFeatureFlags(),
  };
}
