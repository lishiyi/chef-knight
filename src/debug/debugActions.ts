import type { TimeScaleOption } from '@/config/constants';
import { resetFeatureFlags, type FeatureFlagKey } from '@/config/featureFlags';
import type { ControlMode, CurrencyType } from '@/data';
import type { GameEngine, GameSceneState } from '@/game/core';

export interface DebugActions {
  readonly setTimeScale: (scale: TimeScaleOption) => void;
  readonly setMoveSpeedMultiplier: (mult: number) => void;
  readonly setControlMode: (mode: ControlMode) => void;
  readonly setAutoAttack: (enabled: boolean) => void;
  readonly setGodMode: (enabled: boolean) => void;
  readonly setOneHitKill: (enabled: boolean) => void;
  readonly setTimerFrozen: (frozen: boolean) => void;
  readonly addRunTime: (deltaSec: number) => void;
  readonly forceTimeout: () => boolean;
  readonly skipToNextLayer: () => boolean;
  readonly clearScreenEnemies: () => number;
  readonly healPlayerFull: () => void;
  readonly spawnEnemy: (enemyId: string) => boolean;
  readonly grantIngredient: (ingredientId: string, quantity: number) => boolean;
  readonly grantCurrency: (currency: CurrencyType, amount: number) => void;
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
    setOneHitKill: (enabled) => engine.setOneHitKill(enabled),
    setTimerFrozen: (frozen) => engine.setTimerFrozen(frozen),
    addRunTime: (deltaSec) => engine.addRunTime(deltaSec),
    forceTimeout: () => engine.forceTimeoutSettlement(),
    skipToNextLayer: () => engine.skipToNextLayer(),
    clearScreenEnemies: () => engine.clearScreenEnemies(),
    healPlayerFull: () => engine.healPlayerFull(),
    spawnEnemy: (enemyId) => engine.spawnDebugEnemy(enemyId),
    grantIngredient: (ingredientId, quantity) =>
      engine.grantDebugIngredient(ingredientId, quantity),
    grantCurrency: (currency, amount) =>
      engine.grantDebugCurrency(currency, amount),
    unlockBiome1Recipes: () => engine.unlockAllBiome1Recipes(),
    togglePause: (paused) => engine.setPaused(paused),
    resetRun: () => engine.resetRun(),
    clearSave: () => engine.clearSave(),
    goToScene: (scene) => engine.goToScene(scene),
    setFeatureFlag: (key, enabled) => engine.toggleFeatureFlag(key, enabled),
    resetAllFeatureFlags: () => resetFeatureFlags(),
  };
}
