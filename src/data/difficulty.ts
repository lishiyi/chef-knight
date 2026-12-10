/**
 * Pure dungeon difficulty configuration table (Phase 1 Hard Mode / Spicy).
 * Zero React dependencies.
 *
 * Future-proof default promotion:
 * - Promotion-invariant IDs ('relaxed' | 'spicy') avoid SaveData migration.
 * - Switching DEFAULT_DUNGEON_DIFFICULTY to 'spicy' automatically promotes
 *   saves with preferredDifficulty: null.
 */

import { HP_PER_CHEF_HAT } from '@/config/constants';

export type DungeonDifficulty = 'relaxed' | 'spicy';

export const DEFAULT_DUNGEON_DIFFICULTY: DungeonDifficulty = 'spicy';

export interface DungeonDifficultyConfig {
  readonly id: DungeonDifficulty;
  readonly trapCooldownMult: number;
  readonly trapCooldownMinSec: number;
  readonly trapRadiusMult: number;
  readonly trapTelegraphMult: number;
  readonly trapTelegraphMinSec: number;
  readonly hubExtraTrapsEarly: number;
  readonly hubExtraTrapsLate: number;
  readonly trapStaggeredPhase: boolean;
  readonly sewerWaveLengthPx: number;
  readonly sewerWaveSpeedPxPerSec: number;
  readonly trapBurstProjectilesEnabled: boolean;
  readonly trapBurstDamage: number;
  readonly trapBurstCountEarly: number;
  readonly trapBurstCountLate: number;
  readonly trapBurstLateMinBiomeOrder: number;
  readonly trapBurstSewerCount: number;
  readonly trapBurstSpeedEarly: number;
  readonly trapBurstSpeedLate: number;
  readonly trapBurstSewerSpeed: number;
  readonly trapBurstMaxRoomProjectiles: number;
  readonly trapBurstGlobalCooldownSec: number;
  readonly bossMoveSpeedMult: number;
  readonly bossPhase1ProjectileSpeedMult: number;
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
    hubExtraTrapsEarly: 0,
    hubExtraTrapsLate: 0,
    trapStaggeredPhase: false,
    sewerWaveLengthPx: 250,
    sewerWaveSpeedPxPerSec: 210,
    trapBurstProjectilesEnabled: false,
    trapBurstDamage: 0,
    trapBurstCountEarly: 0,
    trapBurstCountLate: 0,
    trapBurstLateMinBiomeOrder: 5,
    trapBurstSewerCount: 0,
    trapBurstSpeedEarly: 0,
    trapBurstSpeedLate: 0,
    trapBurstSewerSpeed: 0,
    trapBurstMaxRoomProjectiles: 0,
    trapBurstGlobalCooldownSec: 0,
    bossMoveSpeedMult: 1.0,
    bossPhase1ProjectileSpeedMult: 1.0,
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
    trapCooldownMult: 0.55,
    trapCooldownMinSec: 0.38,
    trapRadiusMult: 1.25,
    trapTelegraphMult: 0.78,
    trapTelegraphMinSec: 0.35,
    hubExtraTrapsEarly: 0,
    hubExtraTrapsLate: 1,
    trapStaggeredPhase: true,
    sewerWaveLengthPx: 290,
    sewerWaveSpeedPxPerSec: 260,
    trapBurstProjectilesEnabled: true,
    trapBurstDamage: HP_PER_CHEF_HAT,
    trapBurstCountEarly: 3,
    trapBurstCountLate: 3,
    trapBurstLateMinBiomeOrder: 5,
    trapBurstSewerCount: 2,
    trapBurstSpeedEarly: 175,
    trapBurstSpeedLate: 180,
    trapBurstSewerSpeed: 170,
    trapBurstMaxRoomProjectiles: 9,
    trapBurstGlobalCooldownSec: 1.3,
    bossMoveSpeedMult: 1.1,
    bossPhase1ProjectileSpeedMult: 1.08,
    bossCooldownMult: 0.62,
    bossCooldownMinSec: 0.45,
    bossProjectileCountMult: 1.5,
    bossProjectileVolleyCap: 12,
    bossPhase2Enabled: true,
    bossPhase2HpThreshold: 0.6,
    bossPhase2CooldownMult: 0.78,
    bossPhase2ProjectileSpeedMult: 1.25,
    bossPhase2ProjectileVolleyCap: 14,
    bossPhase2AngleOffsetRad: Math.PI / 12,
    eliteAttackEnabled: true,
    eliteAttackDamage: HP_PER_CHEF_HAT,
    eliteInitialAttackDelaySec: 0.75,
    eliteLungeMaxBiomeOrder: 3,
    eliteLungeRangePx: 280,
    eliteLungeTelegraphSec: 0.55,
    eliteLungeDurationSec: 0.34,
    eliteLungeSpeed: 420,
    eliteLungeCooldownSec: 2.2,
    eliteShotRangePx: 400,
    eliteShotTelegraphSec: 0.55,
    eliteShotSpeed: 275,
    eliteShotSpreadRad: 0.42,
    eliteShotCooldownSec: 2.1,
    playerIframesMult: 0.7,
    playerIframesMinSec: 0.4,
    coinRewardMult: 1.0,
    ingredientDropMult: 1.0,
    weaponMasteryMult: 1.0,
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
