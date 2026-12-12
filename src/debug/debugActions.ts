import type { TimeScaleOption } from '@/config/constants';
import { type FeatureFlagKey, resetFeatureFlags } from '@/config/featureFlags';
import type { BiomeId, ControlMode, CurrencyType } from '@/data';
import type { GameEngine, GameSceneState } from '@/game/core';

export interface DebugActions {
  readonly setTimeScale: (scale: TimeScaleOption) => void;
  readonly setMoveSpeedMultiplier: (mult: number) => void;
  readonly setDamageMultiplier: (mult: number) => void;
  readonly setDropRateMultiplier: (mult: number) => void;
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
  readonly damagePlayer: (amount?: number) => boolean;
  readonly grantShield: (charges?: number) => boolean;
  readonly spawnEnemy: (enemyId: string) => boolean;
  readonly spawnEliteEnemy: () => boolean;
  readonly spawnBoss: () => boolean;
  readonly openBlessingChoice: () => boolean;
  readonly openSynergyOffer: () => boolean;
  readonly spawnVipCustomer: () => boolean;
  readonly triggerCriticVisit: () => boolean;
  readonly spawnCurio: () => boolean;
  readonly grantIngredient: (ingredientId: string, quantity: number) => boolean;
  readonly grantCurrency: (currency: CurrencyType, amount: number) => void;
  readonly grantSpiceBags: (amount: number) => void;
  readonly grantEmberCharcoal: (amount: number) => void;
  readonly craftCurrentDishInstant: () => boolean;
  readonly unlockAllBiomes: () => void;
  readonly enterBiome: (biomeId: BiomeId) => boolean;
  readonly unlockAllRecipes: () => void;
  readonly unlockAllWeapons: () => void;
  readonly maxAllSkills: () => void;
  readonly togglePause: (paused: boolean) => void;
  readonly resetRun: () => void;
  readonly clearSave: () => void;
  readonly goToScene: (scene: GameSceneState) => boolean;
  readonly setFeatureFlag: (key: FeatureFlagKey, enabled: boolean) => void;
  readonly resetAllFeatureFlags: () => void;
  readonly grantRogueliteGold: (amount: number) => boolean;
  readonly grantRogueliteLevelUp: () => boolean;
  readonly finishRogueliteWave: (killBoss?: boolean) => boolean;
  readonly jumpRogueliteWave: (waveNumber: number) => boolean;
  readonly openRogueliteWeaponMod: () => boolean;
}

/**
 * Complete Phase 3 command bridge between React DebugPanel and pure-TS GameEngine.
 */
export function createDebugActions(engine: GameEngine): DebugActions {
  return {
    setTimeScale: (scale) => engine.setTimeScale(scale),
    setMoveSpeedMultiplier: (mult) => engine.setMoveSpeedMultiplier(mult),
    setDamageMultiplier: (mult) => engine.setDamageMultiplier(mult),
    setDropRateMultiplier: (mult) => engine.setDropRateMultiplier(mult),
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
    damagePlayer: (amount) => engine.damageDebugPlayer(amount),
    grantShield: (charges) => engine.grantDebugShield(charges),
    spawnEnemy: (enemyId) => engine.spawnDebugEnemy(enemyId),
    spawnEliteEnemy: () => engine.spawnDebugEliteEnemy(),
    spawnBoss: () => engine.spawnDebugBoss(),
    openBlessingChoice: () => engine.openDebugBlessingChoice(),
    openSynergyOffer: () => engine.openDebugSynergyOffer(),
    spawnVipCustomer: () => engine.spawnDebugVipCustomer(),
    triggerCriticVisit: () => engine.triggerDebugCriticVisit(),
    spawnCurio: () => engine.spawnDebugCurio(),
    grantIngredient: (ingredientId, quantity) =>
      engine.grantDebugIngredient(ingredientId, quantity),
    grantCurrency: (currency, amount) => engine.grantDebugCurrency(currency, amount),
    grantSpiceBags: (amount) => engine.grantDebugSpiceBags(amount),
    grantEmberCharcoal: (amount) => engine.grantDebugEmberCharcoal(amount),
    craftCurrentDishInstant: () => engine.craftCurrentDishInstant(),
    unlockAllBiomes: () => engine.unlockAllBiomes(),
    enterBiome: (biomeId) => engine.enterBiomeDungeon(biomeId),
    unlockAllRecipes: () => engine.unlockAllRecipes(),
    unlockAllWeapons: () => engine.unlockAllWeapons(),
    maxAllSkills: () => engine.maxAllSkills(),
    togglePause: (paused) => engine.setPaused(paused),
    resetRun: () => engine.resetRun(),
    clearSave: () => engine.clearSave(),
    goToScene: (scene) => engine.goToScene(scene),
    setFeatureFlag: (key, enabled) => engine.toggleFeatureFlag(key, enabled),
    resetAllFeatureFlags: () => resetFeatureFlags(),
    grantRogueliteGold: (amount) => engine.grantDebugRogueliteGold(amount),
    grantRogueliteLevelUp: () => engine.grantDebugRogueliteLevelUp(),
    finishRogueliteWave: (killBoss) => engine.finishDebugRogueliteWave(killBoss),
    jumpRogueliteWave: (waveNumber) => engine.jumpDebugRogueliteWave(waveNumber),
    openRogueliteWeaponMod: () => engine.openDebugRogueliteWeaponMod(),
  };
}
