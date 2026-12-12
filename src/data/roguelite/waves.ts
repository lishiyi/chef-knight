/**
 * 24-wave progression table (8 stages × 3 floors) for Roguelite mode ("Hearth Trial").
 * Directly references canonical biomes from src/data/stages.ts and bosses from src/data/bosses.ts.
 * Zero React dependencies.
 */
import { BIOME_BOSS_BY_BIOME } from '../bosses';
import { BIOMES } from '../stages';
import type { RogueliteWaveConfig } from './types';

export const ROGUELITE_STAGE_COUNT = 8;
export const ROGUELITE_FLOORS_PER_STAGE = 3;
export const ROGUELITE_TOTAL_WAVES = ROGUELITE_STAGE_COUNT * ROGUELITE_FLOORS_PER_STAGE;

/** Waves that grant a Weapon Modification choice (2-3 = Wave 6, 5-3 = Wave 15). */
export const ROGUELITE_WEAPON_MOD_WAVES: readonly number[] = [6, 15] as const;

const WEAPON_MOD_WAVE_SET = new Set<number>(ROGUELITE_WEAPON_MOD_WAVES);

/**
 * Per-stage scaling blueprint for Stages 1..8 (aligned 1:1 with BIOMES ordered 1..8).
 * - Normal floors (1 & 2): 30s–55s countdown survival.
 * - Boss floor (3): 75s–90s timed boss survival/execution (surviving clears; slaying awards extra bounty).
 */
interface StageScalingProfile {
  readonly normalFloor1Sec: number;
  readonly normalFloor2Sec: number;
  readonly bossFloor3Sec: number;
  readonly baseHpMult: number;
  /** Standalone Roguelite base HP for normal enemies on floors 1, 2, 3. */
  readonly normalEnemyBaseHp: readonly [number, number, number];
  /** Standalone Roguelite Boss HP on floor 3. */
  readonly bossBaseHp: number;
  readonly baseDamageMult: number;
  readonly trapDensityMult: number;
  readonly bulletDensityMult: number;
  readonly spawnIntervalMult: number;
  readonly maxConcurrentBase: number;
  readonly baseBountyGold: number;
  readonly bossKillBonusGold: number;
}

const STAGE_SCALING_PROFILES: readonly StageScalingProfile[] = [
  {
    normalFloor1Sec: 30,
    normalFloor2Sec: 34,
    bossFloor3Sec: 75,
    baseHpMult: 1.0,
    normalEnemyBaseHp: [24, 30, 38],
    bossBaseHp: 650,
    baseDamageMult: 1.0,
    trapDensityMult: 0.75,
    bulletDensityMult: 0.8,
    spawnIntervalMult: 1.0,
    maxConcurrentBase: 18,
    baseBountyGold: 14,
    bossKillBonusGold: 35,
  },
  {
    normalFloor1Sec: 34,
    normalFloor2Sec: 38,
    bossFloor3Sec: 77,
    baseHpMult: 1.35,
    normalEnemyBaseHp: [48, 60, 75],
    bossBaseHp: 1500,
    baseDamageMult: 1.15,
    trapDensityMult: 0.9,
    bulletDensityMult: 0.95,
    spawnIntervalMult: 0.94,
    maxConcurrentBase: 22,
    baseBountyGold: 18,
    bossKillBonusGold: 45,
  },
  {
    normalFloor1Sec: 38,
    normalFloor2Sec: 41,
    bossFloor3Sec: 79,
    baseHpMult: 1.8,
    normalEnemyBaseHp: [90, 108, 128],
    bossBaseHp: 2800,
    baseDamageMult: 1.32,
    trapDensityMult: 1.05,
    bulletDensityMult: 1.1,
    spawnIntervalMult: 0.88,
    maxConcurrentBase: 26,
    baseBountyGold: 22,
    bossKillBonusGold: 55,
  },
  {
    normalFloor1Sec: 41,
    normalFloor2Sec: 44,
    bossFloor3Sec: 81,
    baseHpMult: 2.35,
    normalEnemyBaseHp: [145, 164, 185],
    bossBaseHp: 4600,
    baseDamageMult: 1.52,
    trapDensityMult: 1.2,
    bulletDensityMult: 1.25,
    spawnIntervalMult: 0.82,
    maxConcurrentBase: 30,
    baseBountyGold: 27,
    bossKillBonusGold: 68,
  },
  {
    normalFloor1Sec: 44,
    normalFloor2Sec: 47,
    bossFloor3Sec: 83,
    baseHpMult: 3.05,
    normalEnemyBaseHp: [212, 244, 280],
    bossBaseHp: 7600,
    baseDamageMult: 1.75,
    trapDensityMult: 1.35,
    bulletDensityMult: 1.4,
    spawnIntervalMult: 0.77,
    maxConcurrentBase: 34,
    baseBountyGold: 32,
    bossKillBonusGold: 82,
  },
  {
    normalFloor1Sec: 47,
    normalFloor2Sec: 50,
    bossFloor3Sec: 85,
    baseHpMult: 3.9,
    normalEnemyBaseHp: [316, 356, 400],
    bossBaseHp: 12500,
    baseDamageMult: 2.0,
    trapDensityMult: 1.5,
    bulletDensityMult: 1.58,
    spawnIntervalMult: 0.72,
    maxConcurrentBase: 38,
    baseBountyGold: 39,
    bossKillBonusGold: 98,
  },
  {
    normalFloor1Sec: 50,
    normalFloor2Sec: 53,
    bossFloor3Sec: 88,
    baseHpMult: 4.95,
    normalEnemyBaseHp: [452, 508, 570],
    bossBaseHp: 18500,
    baseDamageMult: 2.28,
    trapDensityMult: 1.65,
    bulletDensityMult: 1.76,
    spawnIntervalMult: 0.67,
    maxConcurrentBase: 42,
    baseBountyGold: 47,
    bossKillBonusGold: 118,
  },
  {
    normalFloor1Sec: 52,
    normalFloor2Sec: 55,
    bossFloor3Sec: 90,
    baseHpMult: 6.2,
    normalEnemyBaseHp: [635, 705, 780],
    bossBaseHp: 26000,
    baseDamageMult: 2.6,
    trapDensityMult: 1.85,
    bulletDensityMult: 1.95,
    spawnIntervalMult: 0.62,
    maxConcurrentBase: 46,
    baseBountyGold: 55,
    bossKillBonusGold: 150,
  },
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildRogueliteWaves(): readonly RogueliteWaveConfig[] {
  const orderedBiomes = [...BIOMES].sort((a, b) => a.order - b.order);
  const waves: RogueliteWaveConfig[] = [];

  for (let stageIdx = 0; stageIdx < orderedBiomes.length; stageIdx += 1) {
    const biome = orderedBiomes[stageIdx]!;
    const profile = STAGE_SCALING_PROFILES[stageIdx] ?? STAGE_SCALING_PROFILES[0]!;
    const stageNumber = stageIdx + 1;
    const boss = BIOME_BOSS_BY_BIOME.get(biome.id);

    for (const floorIndex of [1, 2, 3] as const) {
      const waveNumber = stageIdx * ROGUELITE_FLOORS_PER_STAGE + floorIndex;
      const isBossWave = floorIndex === 3;
      const floorHpFactor = floorIndex === 1 ? 1.0 : floorIndex === 2 ? 1.14 : 1.28;
      const floorDmgFactor = floorIndex === 1 ? 1.0 : floorIndex === 2 ? 1.05 : 1.1;
      const floorDensityFactor = floorIndex === 1 ? 1.0 : floorIndex === 2 ? 1.08 : 1.15;
      const durationSec =
        floorIndex === 1
          ? profile.normalFloor1Sec
          : floorIndex === 2
            ? profile.normalFloor2Sec
            : profile.bossFloor3Sec;

      waves.push({
        waveNumber,
        stageIndex: stageNumber,
        floorIndex,
        biomeId: biome.id,
        labelKey: isBossWave ? 'rl_wave_boss_label' : 'rl_wave_normal_label',
        isBossWave,
        bossId: isBossWave ? boss?.id : undefined,
        durationSec,
        enemyHpMult: round2(profile.baseHpMult * floorHpFactor),
        normalEnemyBaseHp: profile.normalEnemyBaseHp[floorIndex - 1]!,
        bossBaseHp: isBossWave ? profile.bossBaseHp : 0,
        enemyDamageMult: round2(profile.baseDamageMult * floorDmgFactor),
        trapDensityMult: round2(profile.trapDensityMult * floorDensityFactor),
        bulletDensityMult: round2(profile.bulletDensityMult * floorDensityFactor),
        spawnIntervalMult: round2(profile.spawnIntervalMult * (1 - (floorIndex - 1) * 0.04)),
        maxConcurrentEnemies: profile.maxConcurrentBase + (floorIndex - 1) * 4,
        clearBountyGold: Math.round(profile.baseBountyGold * (1 + (floorIndex - 1) * 0.2)),
        bossKillBonusGold: isBossWave ? profile.bossKillBonusGold : 0,
        grantsWeaponMod: WEAPON_MOD_WAVE_SET.has(waveNumber),
        grantsHearthBlessing: isBossWave,
      });
    }
  }

  return waves;
}

export const ROGUELITE_WAVES: readonly RogueliteWaveConfig[] = buildRogueliteWaves();

export const ROGUELITE_WAVES_BY_NUMBER: ReadonlyMap<number, RogueliteWaveConfig> = new Map(
  ROGUELITE_WAVES.map((w) => [w.waveNumber, w]),
);

export function getRogueliteWaveConfig(waveNumber: number): RogueliteWaveConfig {
  const clamped = Math.max(1, Math.min(ROGUELITE_TOTAL_WAVES, Math.floor(waveNumber)));
  return ROGUELITE_WAVES_BY_NUMBER.get(clamped) ?? ROGUELITE_WAVES[0]!;
}
