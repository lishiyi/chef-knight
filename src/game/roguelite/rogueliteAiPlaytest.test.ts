import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROGUELITE_TOTAL_WAVES } from '@/data/roguelite';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { ROGUELITE_STORAGE_KEY, RogueliteSaveStore } from '@/game/roguelite/RogueliteSaveStore';
import {
  computeAiSteeringVector,
  formatRoguelitePlaytestReport,
  type RoguelitePlaytestRunReport,
  runRogueliteAiPlaytest,
} from '@/game/roguelite/rogueliteAiPlaytest';
import { createMemoryStorage, mockMathRandomSeeded } from '@/test/testHelpers';

function assertReportFinite(report: RoguelitePlaytestRunReport): void {
  expect(Number.isFinite(report.totalKills)).toBe(true);
  expect(Number.isFinite(report.finalLevel)).toBe(true);
  expect(Number.isFinite(report.finalGold)).toBe(true);
  expect(Number.isFinite(report.overallBulletMitigationPct)).toBe(true);
  expect(Number.isFinite(report.totalSoupHeal)).toBe(true);
  expect(Number.isFinite(report.totalLifestealHeal)).toBe(true);
  expect(Number.isFinite(report.finalStats.maxHp)).toBe(true);
  expect(Number.isFinite(report.finalStats.finalDamage)).toBe(true);
  expect(Number.isFinite(report.finalStats.attackSpeed)).toBe(true);
  expect(Number.isFinite(report.finalStats.dodgePct)).toBe(true);
  expect(Number.isFinite(report.finalStats.critChancePct)).toBe(true);
  expect(Number.isFinite(report.finalStats.critDamageMult)).toBe(true);
  expect(Number.isFinite(report.finalStats.lifestealPct)).toBe(true);

  for (const w of report.waves) {
    expect(Number.isFinite(w.kills)).toBe(true);
    expect(Number.isFinite(w.enemyBulletsFired)).toBe(true);
    expect(Number.isFinite(w.enemyBulletsParried)).toBe(true);
    expect(Number.isFinite(w.enemyBulletsCleared)).toBe(true);
    expect(Number.isFinite(w.bulletMitigationPct)).toBe(true);
    expect(w.bulletMitigationPct).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(w.playerHitsTaken)).toBe(true);
    expect(Number.isFinite(w.playerDodges)).toBe(true);
    expect(Number.isFinite(w.hpHealedBySoupAura)).toBe(true);
    expect(w.hpHealedBySoupAura).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(w.hpHealedByLifesteal)).toBe(true);
    expect(w.hpHealedByLifesteal).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(w.killGoldDropped)).toBe(true);
    expect(Number.isFinite(w.killGoldCollected)).toBe(true);
    expect(Number.isFinite(w.bountyPoolPayout)).toBe(true);
    expect(Number.isFinite(w.endHp)).toBe(true);
    expect(Number.isFinite(w.endMaxHp)).toBe(true);
    if (w.realNormalTtkSec !== null) {
      expect(Number.isFinite(w.realNormalTtkSec)).toBe(true);
      expect(w.realNormalTtkSec).toBeGreaterThanOrEqual(0);
    }
    if (w.bossKillTimeSec !== null) {
      expect(Number.isFinite(w.bossKillTimeSec)).toBe(true);
      expect(w.bossKillTimeSec).toBeGreaterThanOrEqual(0);
    }
  }
}

describe('Roguelite ("Hearth Trial") v1.2-Sim Headless AI Bot & Telemetry', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('steers into a randomly deployed Soup Patrol goblin aura when HP < 65% and records hpHealedBySoupAura without bumping coldRevision', () => {
    mockMathRandomSeeded(4242);
    const saveManager = new SaveManager('chef_knight_soup_ai_test', createMemoryStorage());
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createMemoryStorage());
    const engine = new GameEngine(saveManager, rlStore);

    try {
      engine.updateSettings({
        autoAttack: true,
        autoAim: true,
        muted: true,
        bgmEnabled: false,
      });
      expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
      const ctrl = engine.getRogueliteController();

      // Equip a Tier 2 Soup Patrol goblin directly via run state and begin wave 1 cleanly
      const runRef = (
        ctrl as unknown as {
          run: {
            equippedModules: Array<{
              instanceId: string;
              moduleId: 'mod_soup_patrol_goblin';
              tier: 2;
            }>;
          };
        }
      ).run;
      runRef.equippedModules.push({
        instanceId: 'rl_mod_test_soup',
        moduleId: 'mod_soup_patrol_goblin',
        tier: 2,
      });
      ctrl.setWaveForTest(1);

      // Clear active enemies so the 10-second steering test focuses cleanly on soup aura navigation
      const combat = (
        engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
      ).combatSystem;
      combat.enemies.length = 0;

      // Drop player HP below 65% threshold (40% HP)
      const startHp = Math.floor(combat.playerHealth.max * 0.4);
      combat.playerHealth.current = startHp;

      const coldRevBefore = ctrl.getColdRevision();
      const dtSec = 1 / 30;
      const totalTicks = Math.ceil(10 / dtSec);

      for (let tick = 0; tick < totalTicks; tick += 1) {
        if (tick % 3 === 0) {
          const obs = ctrl.getArenaObservation();
          const steer = computeAiSteeringVector(obs, tick);
          engine.input.setTouchMoveAxis(steer.x, steer.y);
        }
        engine.stepSimulationForTest(dtSec);
      }

      const telemetry = ctrl.getWaveTelemetry();
      // Reading telemetry must never trigger cold snapshot rebuilds
      expect(ctrl.getColdRevision()).toBe(coldRevBefore);
      // AI must have walked into the randomly deployed soup goblin aura and healed
      expect(telemetry.hpHealedBySoupAura).toBeGreaterThan(0);
      expect(combat.playerHealth.current).toBeGreaterThan(startHp);
    } finally {
      engine.destroy();
    }
  });

  it('runs a deterministic 24-wave balanced AI playtest with real kills, loot, level-ups, shop buys, merges, and zero NaN/errors', () => {
    const report = runRogueliteAiPlaytest({
      archetype: 'balanced',
      weaponId: 'iron_spatula',
      seed: 2026,
      dtSec: 1 / 30,
      decisionIntervalTicks: 3,
    });

    assertReportFinite(report);
    expect(report.waves.length).toBeGreaterThanOrEqual(1);
    expect(report.waves.length).toBeLessThanOrEqual(ROGUELITE_TOTAL_WAVES);
    expect(report.totalKills).toBeGreaterThan(20);
    expect(report.finalLevel).toBeGreaterThan(1);

    const totalDropped = report.waves.reduce((acc, w) => acc + w.killGoldDropped, 0);
    const totalCollected = report.waves.reduce((acc, w) => acc + w.killGoldCollected, 0);
    const totalBought = report.waves.reduce((acc, w) => acc + w.shopBoughtCount, 0);
    expect(totalDropped).toBeGreaterThan(0);
    expect(totalCollected).toBeGreaterThan(0);
    expect(totalBought).toBeGreaterThan(0);
    expect(report.totalModuleMerges).toBeGreaterThanOrEqual(1);
    expect(report.totalSoupHeal).toBeGreaterThanOrEqual(0);

    // v1.2-B real-engine anti-regression guardrails (balanced 24-wave run):
    // v1.2-A baseline vs v1.2-B telemetry (balanced | iron_spatula | seed=2026):
    //   Result:     CLEAR(W24)       -> CLEAR(W24)
    //   Kills:      2248             -> 1678
    //   Final Lv:   34               -> 20
    //   Shops 4/4:  3/23             -> 0/23
    //   W12 In/Out: 159/25 (W23 12k) -> 178/8 (W23 437/156)
    //   Capped:     3                -> 1
    //   AvgBoss(s): 14.6 (W24 1.4s)  -> 29.9 (W21 33.7s, W24 35.4s)
    //   MinTTK(s):  0.17             -> 0.63
    //   BulClr%:    16.1%            -> 8.5%
    expect(report.cleared).toBe(true);
    expect(report.shopFullClearCount).toBeLessThanOrEqual(6);
    expect(report.finalLevel).toBeGreaterThanOrEqual(14);
    expect(report.finalLevel).toBeLessThanOrEqual(28);
    expect(report.cappedStatCount).toBeLessThanOrEqual(3);
    expect(report.overallBulletMitigationPct).toBeLessThanOrEqual(45);
    if (report.minWaveNormalTtkSec !== null) {
      expect(report.minWaveNormalTtkSec).toBeGreaterThanOrEqual(0.35);
    }
    if (report.avgBossKillTimeSec !== null) {
      expect(report.avgBossKillTimeSec).toBeGreaterThanOrEqual(15);
    }

    const formatted = formatRoguelitePlaytestReport([report]);
    expect(formatted).toContain('Run Summary Matrix');
    expect(formatted).toContain('balanced');
  }, 20_000);

  const runFullMatrix = process.env.ROGUELITE_PLAYTEST_REPORT === '1';
  const itReport = runFullMatrix ? it : it.skip;

  itReport(
    'executes the full multi-archetype diagnostic matrix and prints the 24-wave telemetry report',
    () => {
      const matrix = [
        { archetype: 'balanced' as const, weaponId: 'iron_spatula' as const, seed: 2026 },
        { archetype: 'balanced' as const, weaponId: 'butcher_cleaver' as const, seed: 3037 },
        { archetype: 'glass_cannon' as const, weaponId: 'iron_spatula' as const, seed: 4049 },
        { archetype: 'glass_cannon' as const, weaponId: 'butcher_cleaver' as const, seed: 5051 },
        { archetype: 'summoner' as const, weaponId: 'iron_spatula' as const, seed: 6067 },
        { archetype: 'summoner' as const, weaponId: 'butcher_cleaver' as const, seed: 7079 },
      ];

      const reports: RoguelitePlaytestRunReport[] = [];
      for (const cfg of matrix) {
        const rep = runRogueliteAiPlaytest({
          archetype: cfg.archetype,
          weaponId: cfg.weaponId,
          seed: cfg.seed,
          dtSec: 1 / 30,
          decisionIntervalTicks: 3,
        });
        assertReportFinite(rep);
        reports.push(rep);
      }

      const output = formatRoguelitePlaytestReport(reports);
      console.log(`\n${output}\n`);
      expect(reports).toHaveLength(matrix.length);
    },
    120_000,
  );
});
