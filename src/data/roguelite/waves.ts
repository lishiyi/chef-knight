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

/** Waves that force a fixed Weapon Modification popup (empty since v1.5-B: all weapon mods drop as Mythic Boss loot). */
export const ROGUELITE_WEAPON_MOD_WAVES: readonly number[] = [] as const;

const WEAPON_MOD_WAVE_SET = new Set<number>(ROGUELITE_WEAPON_MOD_WAVES);

/**
 * Per-stage scaling blueprint for Stages 1..8 (aligned 1:1 with BIOMES ordered 1..8).
 * - Normal floors (1 & 2): 40s–63s countdown survival.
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
    normalFloor1Sec: 40,
    normalFloor2Sec: 44,
    bossFloor3Sec: 75,
    baseHpMult: 1.0,
    normalEnemyBaseHp: [20, 24, 29],
    bossBaseHp: 1350,
    baseDamageMult: 0.64,
    trapDensityMult: 0.75,
    bulletDensityMult: 0.72,
    spawnIntervalMult: 1.0,
    maxConcurrentBase: 22,
    baseBountyGold: 20,
    bossKillBonusGold: 28,
  },
  {
    normalFloor1Sec: 44,
    normalFloor2Sec: 48,
    bossFloor3Sec: 77,
    baseHpMult: 1.35,
    normalEnemyBaseHp: [35, 42, 50],
    bossBaseHp: 3350,
    baseDamageMult: 0.73,
    trapDensityMult: 0.9,
    bulletDensityMult: 0.8,
    spawnIntervalMult: 0.94,
    maxConcurrentBase: 26,
    baseBountyGold: 23,
    bossKillBonusGold: 36,
  },
  {
    normalFloor1Sec: 47,
    normalFloor2Sec: 50,
    bossFloor3Sec: 79,
    baseHpMult: 1.8,
    normalEnemyBaseHp: [56, 66, 78],
    bossBaseHp: 6500,
    baseDamageMult: 0.83,
    trapDensityMult: 1.05,
    bulletDensityMult: 0.88,
    spawnIntervalMult: 0.88,
    maxConcurrentBase: 31,
    baseBountyGold: 28,
    bossKillBonusGold: 44,
  },
  {
    normalFloor1Sec: 50,
    normalFloor2Sec: 53,
    bossFloor3Sec: 81,
    baseHpMult: 2.35,
    normalEnemyBaseHp: [90, 105, 122],
    bossBaseHp: 12600,
    baseDamageMult: 0.96,
    trapDensityMult: 1.2,
    bulletDensityMult: 0.97,
    spawnIntervalMult: 0.82,
    maxConcurrentBase: 36,
    baseBountyGold: 33,
    bossKillBonusGold: 54,
  },
  {
    normalFloor1Sec: 53,
    normalFloor2Sec: 56,
    bossFloor3Sec: 83,
    baseHpMult: 3.05,
    normalEnemyBaseHp: [148, 170, 196],
    bossBaseHp: 19400,
    baseDamageMult: 1.14,
    trapDensityMult: 1.35,
    bulletDensityMult: 1.06,
    spawnIntervalMult: 0.77,
    maxConcurrentBase: 40,
    baseBountyGold: 38,
    bossKillBonusGold: 66,
  },
  {
    normalFloor1Sec: 56,
    normalFloor2Sec: 59,
    bossFloor3Sec: 85,
    baseHpMult: 3.9,
    normalEnemyBaseHp: [248, 284, 326],
    bossBaseHp: 38500,
    baseDamageMult: 1.34,
    trapDensityMult: 1.5,
    bulletDensityMult: 1.16,
    spawnIntervalMult: 0.72,
    maxConcurrentBase: 44,
    baseBountyGold: 44,
    bossKillBonusGold: 80,
  },
  {
    normalFloor1Sec: 58,
    normalFloor2Sec: 61,
    bossFloor3Sec: 88,
    baseHpMult: 4.95,
    normalEnemyBaseHp: [375, 428, 490],
    bossBaseHp: 62000,
    baseDamageMult: 1.62,
    trapDensityMult: 1.65,
    bulletDensityMult: 1.26,
    spawnIntervalMult: 0.67,
    maxConcurrentBase: 48,
    baseBountyGold: 50,
    bossKillBonusGold: 98,
  },
  {
    normalFloor1Sec: 60,
    normalFloor2Sec: 63,
    bossFloor3Sec: 90,
    baseHpMult: 6.2,
    normalEnemyBaseHp: [560, 640, 735],
    bossBaseHp: 86000,
    baseDamageMult: 1.92,
    trapDensityMult: 1.85,
    bulletDensityMult: 1.36,
    spawnIntervalMult: 0.62,
    maxConcurrentBase: 52,
    baseBountyGold: 58,
    bossKillBonusGold: 120,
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
