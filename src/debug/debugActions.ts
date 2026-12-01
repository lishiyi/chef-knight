import type { TimeScaleOption } from '@/config/constants';
import { resetFeatureFlags, type FeatureFlagKey } from '@/config/featureFlags';
import type { ControlMode } from '@/data';
import type { GameEngine, GameSceneState } from '@/game/core';

export interface DebugActions {
  readonly setTimeScale: (scale: TimeScaleOption) => void;
  readonly setMoveSpeedMultiplier: (mult: number) => void;
  readonly setControlMode: (mode: ControlMode) => void;
  readonly setAutoAttack: (enabled: boolean) => void;
  readonly setGodMode: (enabled: boolean) => void;
  readonly healPlayerFull: () => void;
  readonly spawnEnemy: (enemyId: string) => boolean;
  readonly grantIngredient: (ingredientId: string, quantity: number) => boolean;
  readonly unlockBiome1Recipes: () => void;
  readonly togglePause: (paused: boolean) => void;
  readonly resetRun: () => void;
  readonly clearSave: () => void;
  readonly goToScene: (scene: GameSceneState) => boolean;
  readonly setFeatureFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  readonly resetAllFeatureFlags: () => void;
}

/**
 * Narrow command bridge between React DebugPanel and pure-TS GameEngine.
 */
export function createDebugActions(engine: GameEngine): DebugActions {
  return {
    setTimeScale: (scale) => engine.setTimeScale(scale),
    setMoveSpeedMultiplier: (mult) => engine.setMoveSpeedMultiplier(mult),
    setControlMode: (mode) => engine.setControlMode(mode),
    setAutoAttack: (enabled) => engine.setAutoAttack(enabled),
    setGodMode: (enabled) => engine.setGodMode(enabled),
    healPlayerFull: () => engine.healPlayerFull(),
    spawnEnemy: (enemyId) => engine.spawnDebugEnemy(enemyId),
    grantIngredient: (ingredientId, quantity) =>
      engine.grantDebugIngredient(ingredientId, quantity),
    unlockBiome1Recipes: () => engine.unlockAllBiome1Recipes(),
    togglePause: (paused) => engine.setPaused(paused),
    resetRun: () => engine.resetRun(),
    clearSave: () => engine.clearSave(),
    goToScene: (scene) => engine.goToScene(scene),
    setFeatureFlag: (key, enabled) => engine.toggleFeatureFlag(key, enabled),
    resetAllFeatureFlags: () => resetFeatureFlags(),
  };
}
