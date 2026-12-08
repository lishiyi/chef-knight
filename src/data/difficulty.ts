/**
 * Pure dungeon difficulty configuration table (Phase 1 Hard Mode / Spicy).
 * Zero React dependencies.
 *
 * Future-proof default promotion:
 * - Promotion-invariant IDs ('relaxed' | 'spicy') avoid SaveData migration.
 * - Switching DEFAULT_DUNGEON_DIFFICULTY to 'spicy' automatically promotes
 *   saves with preferredDifficulty: null.
 */

export type DungeonDifficulty = 'relaxed' | 'spicy';

export const DEFAULT_DUNGEON_DIFFICULTY: DungeonDifficulty = 'relaxed';

export interface DungeonDifficultyConfig {
  readonly id: DungeonDifficulty;
  readonly trapCooldownMult: number;
  readonly trapCooldownMinSec: number;
  readonly trapRadiusMult: number;
  readonly trapTelegraphMult: number;
  readonly trapTelegraphMinSec: number;
  readonly bossCooldownMult: number;
  readonly bossCooldownMinSec: number;
  readonly bossProjectileCountMult: number;
  readonly bossProjectileVolleyCap: number;
  readonly bossPhase2Enabled: boolean;
  readonly bossPhase2HpThreshold: number;
  readonly bossPhase2CooldownMult: number;
  readonly bossPhase2ProjectileSpeedMult: number;
  readonly bossPhase2ProjectileVolleyCap: number;
  readonly bossPhase2AngleOffsetRad: number;
  readonly eliteAttackEnabled: boolean;
  readonly eliteAttackDamage: number;
  readonly eliteInitialAttackDelaySec: number;
  readonly eliteLungeMaxBiomeOrder: number;
  readonly eliteLungeRangePx: number;
  readonly eliteLungeTelegraphSec: number;
  readonly eliteLungeDurationSec: number;
  readonly eliteLungeSpeed: number;
  readonly eliteLungeCooldownSec: number;
  readonly eliteShotRangePx: number;
  readonly eliteShotTelegraphSec: number;
  readonly eliteShotSpeed: number;
  readonly eliteShotSpreadRad: number;
  readonly eliteShotCooldownSec: number;
  readonly playerIframesMult: number;
  readonly playerIframesMinSec: number;
  readonly coinRewardMult: number;
  readonly ingredientDropMult: number;
  readonly weaponMasteryMult: number;
}

export const DUNGEON_DIFFICULTY_CONFIG: Readonly<
  Record<DungeonDifficulty, DungeonDifficultyConfig>
> = {
  relaxed: {
    id: 'relaxed',
    trapCooldownMult: 1.0,
    trapCooldownMinSec: 0.5,
    trapRadiusMult: 1.0,
    trapTelegraphMult: 1.0,
    trapTelegraphMinSec: 0.35,
    bossCooldownMult: 1.0,
    bossCooldownMinSec: 0.6,
    bossProjectileCountMult: 1.0,
    bossProjectileVolleyCap: 12,
    bossPhase2Enabled: false,
    bossPhase2HpThreshold: 0.5,
    bossPhase2CooldownMult: 1.0,
    bossPhase2ProjectileSpeedMult: 1.0,
    bossPhase2ProjectileVolleyCap: 12,
    bossPhase2AngleOffsetRad: 0,
    eliteAttackEnabled: false,
    eliteAttackDamage: 0,
    eliteInitialAttackDelaySec: 0,
    eliteLungeMaxBiomeOrder: 3,
    eliteLungeRangePx: 0,
    eliteLungeTelegraphSec: 0,
    eliteLungeDurationSec: 0,
    eliteLungeSpeed: 0,
    eliteLungeCooldownSec: 0,
    eliteShotRangePx: 0,
    eliteShotTelegraphSec: 0,
    eliteShotSpeed: 0,
    eliteShotSpreadRad: 0,
    eliteShotCooldownSec: 0,
    playerIframesMult: 1.0,
    playerIframesMinSec: 0.4,
    coinRewardMult: 1.0,
    ingredientDropMult: 1.0,
    weaponMasteryMult: 1.0,
  },
  spicy: {
    id: 'spicy',
    trapCooldownMult: 0.72,
    trapCooldownMinSec: 0.5,
    trapRadiusMult: 1.2,
    trapTelegraphMult: 0.85,
    trapTelegraphMinSec: 0.35,
    bossCooldownMult: 0.75,
    bossCooldownMinSec: 0.6,
    bossProjectileCountMult: 1.5,
    bossProjectileVolleyCap: 12,
    bossPhase2Enabled: true,
    bossPhase2HpThreshold: 0.5,
    bossPhase2CooldownMult: 0.85,
    bossPhase2ProjectileSpeedMult: 1.12,
    bossPhase2ProjectileVolleyCap: 14,
    bossPhase2AngleOffsetRad: Math.PI / 12,
    eliteAttackEnabled: true,
    eliteAttackDamage: 25,
    eliteInitialAttackDelaySec: 1.6,
    eliteLungeMaxBiomeOrder: 3,
    eliteLungeRangePx: 230,
    eliteLungeTelegraphSec: 0.7,
    eliteLungeDurationSec: 0.34,
    eliteLungeSpeed: 420,
    eliteLungeCooldownSec: 4.0,
    eliteShotRangePx: 340,
    eliteShotTelegraphSec: 0.65,
    eliteShotSpeed: 230,
    eliteShotSpreadRad: 0.42,
    eliteShotCooldownSec: 3.8,
    playerIframesMult: 0.7,
    playerIframesMinSec: 0.4,
    coinRewardMult: 1.35,
    ingredientDropMult: 1.25,
    weaponMasteryMult: 1.5,
  },
};

export function getDifficultyConfig(difficulty: DungeonDifficulty): DungeonDifficultyConfig {
  return DUNGEON_DIFFICULTY_CONFIG[difficulty];
}

export function resolveDungeonDifficulty(
  pref: DungeonDifficulty | null | undefined,
): DungeonDifficulty {
  return pref ?? DEFAULT_DUNGEON_DIFFICULTY;
}
