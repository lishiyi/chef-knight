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
    baseDamageMult: 1.0,
    trapDensityMult: 0.75,
    bulletDensityMult: 0.8,
    spawnIntervalMult: 1.0,
    maxConcurrentBase: 18,
    baseBountyGold: 22,
    bossKillBonusGold: 35,
  },
  {
    normalFloor1Sec: 34,
    normalFloor2Sec: 38,
    bossFloor3Sec: 77,
    baseHpMult: 1.35,
    baseDamageMult: 1.12,
    trapDensityMult: 0.9,
    bulletDensityMult: 0.95,
    spawnIntervalMult: 0.94,
    maxConcurrentBase: 22,
    baseBountyGold: 28,
    bossKillBonusGold: 45,
  },
  {
    normalFloor1Sec: 38,
    normalFloor2Sec: 41,
    bossFloor3Sec: 79,
    baseHpMult: 1.8,
    baseDamageMult: 1.25,
    trapDensityMult: 1.05,
    bulletDensityMult: 1.1,
    spawnIntervalMult: 0.88,
    maxConcurrentBase: 26,
    baseBountyGold: 34,
    bossKillBonusGold: 55,
  },
  {
    normalFloor1Sec: 41,
    normalFloor2Sec: 44,
    bossFloor3Sec: 81,
    baseHpMult: 2.35,
    baseDamageMult: 1.4,
    trapDensityMult: 1.2,
    bulletDensityMult: 1.25,
    spawnIntervalMult: 0.82,
    maxConcurrentBase: 30,
    baseBountyGold: 42,
    bossKillBonusGold: 68,
  },
  {
    normalFloor1Sec: 44,
    normalFloor2Sec: 47,
    bossFloor3Sec: 83,
    baseHpMult: 3.05,
    baseDamageMult: 1.56,
    trapDensityMult: 1.35,
    bulletDensityMult: 1.4,
    spawnIntervalMult: 0.77,
    maxConcurrentBase: 34,
    baseBountyGold: 50,
    bossKillBonusGold: 82,
  },
  {
    normalFloor1Sec: 47,
    normalFloor2Sec: 50,
    bossFloor3Sec: 85,
    baseHpMult: 3.9,
    baseDamageMult: 1.74,
    trapDensityMult: 1.5,
    bulletDensityMult: 1.58,
    spawnIntervalMult: 0.72,
    maxConcurrentBase: 38,
    baseBountyGold: 60,
    bossKillBonusGold: 98,
  },
  {
    normalFloor1Sec: 50,
    normalFloor2Sec: 53,
    bossFloor3Sec: 88,
    baseHpMult: 4.95,
    baseDamageMult: 1.94,
    trapDensityMult: 1.65,
    bulletDensityMult: 1.76,
    spawnIntervalMult: 0.67,
    maxConcurrentBase: 42,
    baseBountyGold: 72,
    bossKillBonusGold: 118,
  },
  {
    normalFloor1Sec: 52,
    normalFloor2Sec: 55,
    bossFloor3Sec: 90,
    baseHpMult: 6.2,
    baseDamageMult: 2.16,
    trapDensityMult: 1.85,
    bulletDensityMult: 1.95,
    spawnIntervalMult: 0.62,
    maxConcurrentBase: 46,
    baseBountyGold: 86,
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
