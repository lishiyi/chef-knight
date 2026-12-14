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
  type SteeringVector2D,
} from '@/game/roguelite/rogueliteAiPlaytest';
import { createMemoryStorage, mockMathRandomSeeded } from '@/test/testHelpers';

function assertReportFinite(report: RoguelitePlaytestRunReport): void {
  expect(Number.isFinite(report.totalKills)).toBe(true);
  expect(Number.isFinite(report.finalLevel)).toBe(true);
  expect(Number.isFinite(report.finalGold)).toBe(true);
  expect(Number.isFinite(report.finalMythicCount)).toBe(true);
  expect(report.finalMythicCount).toBeGreaterThanOrEqual(0);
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
    expect(Number.isFinite(w.minHpRatio)).toBe(true);
    expect(w.minHpRatio).toBeGreaterThanOrEqual(0);
    expect(w.minHpRatio).toBeLessThanOrEqual(1);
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
      let prevSteer: SteeringVector2D = { x: 0, y: 0 };

      for (let tick = 0; tick < totalTicks; tick += 1) {
        const obs = ctrl.getArenaObservation();
        expect(obs.moveSpeed).toBeGreaterThan(0);
        const steer = computeAiSteeringVector(obs, tick, prevSteer);
        prevSteer = steer;
        engine.input.setTouchMoveAxis(steer.x, steer.y);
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

  it('threads an oncoming bullet-wall gap via relative-velocity CPA steering and avoids hits over 1.2s', () => {
    const runBulletScenario = (useAi: boolean): { hits: number; firstSteer: SteeringVector2D } => {
      mockMathRandomSeeded(9101);
      const saveManager = new SaveManager('chef_knight_bullet_gap_test', createMemoryStorage());
      const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createMemoryStorage());
      const engine = new GameEngine(saveManager, rlStore);
      try {
        engine.updateSettings({
          autoAttack: false,
          autoAim: false,
          muted: true,
          bgmEnabled: false,
        });
        expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
        const ctrl = engine.getRogueliteController();
        ctrl.setWaveForTest(1);

        const combat = (
          engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
        ).combatSystem;
        combat.enemies.length = 0;
        combat.traps.length = 0;
        combat.enemyProjectiles.length = 0;
        combat.playerHealth.invulnerableTimerSec = 0;

        const initObs = ctrl.getArenaObservation();
        const px = initObs.player.x;
        const py = initObs.player.y;

        // Construct a fast oncoming horizontal volley (faster than player moveSpeed)
        // with a dense wall blocking y >= py - 6 and a clear lateral gap above around y = py - 75
        const bulletOffsetsY = [-145, -6, 22, 50, 78, 106, 134];
        for (let i = 0; i < bulletOffsetsY.length; i += 1) {
          combat.enemyProjectiles.push({
            id: `gap_test_proj_${i}`,
            x: px + 95,
            y: py + bulletOffsetsY[i]!,
            vx: -340,
            vy: 0,
            radius: 8,
            damage: 10,
            color: '#ef4444',
            remainingSec: 3.0,
            destructible: false,
            isBossProjectile: true,
          });
        }

        const firstObs = ctrl.getArenaObservation();
        const firstSteer = computeAiSteeringVector(firstObs, 0);
        const dtSec = 1 / 30;
        const totalTicks = Math.ceil(1.2 / dtSec);
        let prevSteer: SteeringVector2D = { x: 0, y: 0 };

        for (let tick = 0; tick < totalTicks; tick += 1) {
          if (useAi) {
            const obs = ctrl.getArenaObservation();
            const steer = computeAiSteeringVector(obs, tick, prevSteer);
            prevSteer = steer;
            engine.input.setTouchMoveAxis(steer.x, steer.y);
          } else {
            engine.input.setTouchMoveAxis(0, 0);
          }
          engine.stepSimulationForTest(dtSec);
        }

        return { hits: ctrl.getWaveTelemetry().playerHitsTaken, firstSteer };
      } finally {
        engine.destroy();
      }
    };

    const standResult = runBulletScenario(false);
    const aiResult = runBulletScenario(true);

    // AI should immediately sidestep upward into the open gap (negative Y)
    expect(aiResult.firstSteer.y).toBeLessThan(-0.35);
    // Standstill gets hit by the center bullet; AI threads the gap with 0 hits
    expect(standResult.hits).toBeGreaterThanOrEqual(1);
    expect(aiResult.hits).toBe(0);
    expect(aiResult.hits).toBeLessThan(standResult.hits);
  });

  it('evades Starlight Maitre star_cross_beam telegraph perpendicularly for 0 beam damage', () => {
    mockMathRandomSeeded(8383);
    const saveManager = new SaveManager('chef_knight_star_beam_test', createMemoryStorage());
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createMemoryStorage());
    const engine = new GameEngine(saveManager, rlStore);

    try {
      engine.updateSettings({
        autoAttack: false,
        autoAim: false,
        muted: true,
        bgmEnabled: false,
      });
      expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
      const ctrl = engine.getRogueliteController();
      ctrl.setWaveForTest(24);

      const combat = (
        engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
      ).combatSystem;
      combat.traps.length = 0;
      combat.enemyProjectiles.length = 0;
      const star = combat.enemies.find((e) => e.isBoss);
      expect(star?.bossId).toBe('boss_starlight_maitre');
      // Keep only the Starlight Boss to isolate beam telegraph evasion
      combat.enemies.splice(0, combat.enemies.length, star!);

      const obs0 = ctrl.getArenaObservation();
      // Place Boss horizontally to the right of player so the 0-rad/pi-rad cross arm lies directly on the player
      star!.x = obs0.player.x + 170;
      star!.y = obs0.player.y;
      star!.bossSkillCount = 0;
      star!.bossEnraged = false;
      star!.hp = star!.maxHp;
      star!.bossSkillPhase = 'idle';
      star!.bossSkillTimerSec = 0.01;

      const dtSec = 1 / 30;
      // Trigger transition into star_cross_beam telegraph and clear wave-entry i-frames
      engine.stepSimulationForTest(dtSec);
      combat.playerHealth.invulnerableTimerSec = 0;
      expect(star!.bossSkillPhase).toBe('telegraph');

      const startHp = combat.playerHealth.current;
      const coldRevBefore = ctrl.getColdRevision();
      const firstObs = ctrl.getArenaObservation();
      const firstSteer = computeAiSteeringVector(firstObs, 0);
      // Must immediately evacuate vertically (perpendicular to the horizontal beam centerline)
      expect(Math.abs(firstSteer.y)).toBeGreaterThan(0.65);

      let prevSteer: SteeringVector2D = firstSteer;
      let beamFired = false;
      for (let tick = 0; tick < 60; tick += 1) {
        const obs = ctrl.getArenaObservation();
        const steer = computeAiSteeringVector(obs, tick, prevSteer);
        prevSteer = steer;
        engine.input.setTouchMoveAxis(steer.x, steer.y);
        engine.stepSimulationForTest(dtSec);
        const phaseAfter: string | undefined = star!.bossSkillPhase;
        if (phaseAfter === 'executing') {
          beamFired = true;
          break;
        }
      }

      expect(beamFired).toBe(true);
      expect(ctrl.getColdRevision()).toBe(coldRevBefore);
      expect(combat.playerHealth.current).toBe(startHp);
      expect(ctrl.getWaveTelemetry().playerHitsTaken).toBe(0);
    } finally {
      engine.destroy();
    }
  });

  it('runs a deterministic 24-wave balanced AI playtest with real kills, loot, level-ups, shop buys, merges, and zero NaN/errors', () => {
    const report = runRogueliteAiPlaytest({
      archetype: 'balanced',
      weaponId: 'iron_spatula',
      seed: 2060,
      dtSec: 1 / 30,
      decisionIntervalTicks: 1,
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

    // Diagnostic balance warnings & tuning metrics remain reported by `npm run playtest:roguelite`
    // without blocking unit tests on iterative balance changes.
    expect(Array.isArray(report.warnings)).toBe(true);

    const formatted = formatRoguelitePlaytestReport([report]);
    expect(formatted).toContain('Run Summary Matrix');
    expect(formatted).toContain('Mythics');
    expect(formatted).toContain('balanced');
    expect(formatted).toContain('melee');
  }, 20_000);

  it('steers away to maintain a wider ranged kiting sweet-spot when combatStyle is ranged', () => {
    mockMathRandomSeeded(1409);
    const saveManager = new SaveManager('chef_knight_ranged_kite_test', createMemoryStorage());
    const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createMemoryStorage());
    const engine = new GameEngine(saveManager, rlStore);
    try {
      expect(engine.startRogueliteRun('iron_spatula', undefined, 'ranged')).toBe(true);
      const ctrl = engine.getRogueliteController();
      const combat = (
        engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
      ).combatSystem;
      combat.traps.length = 0;
      combat.enemyProjectiles.length = 0;
      const obs0 = ctrl.getArenaObservation();
      expect(obs0.combatStyle).toBe('ranged');
      expect(obs0.attackRange).toBeGreaterThanOrEqual(340);

      // Place a single enemy just 105px to the right (inside melee sweet spot, too close for ranged kiting)
      combat.enemies.splice(0, combat.enemies.length, {
        id: 'kite_dummy',
        defId: 'shroom_sprout',
        x: obs0.player.x + 105,
        y: obs0.player.y,
        vx: 0,
        vy: 0,
        radius: 16,
        hp: 100,
        maxHp: 100,
        contactDamage: 0,
        moveSpeed: 0,
        hitFlashTimerSec: 0,
        knockbackVx: 0,
        knockbackVy: 0,
        aiTimerSec: 0,
        chargePhase: 'idle',
        chargeDirX: 0,
        chargeDirY: 0,
        spawnedChildrenCount: 0,
      });

      const obs = ctrl.getArenaObservation();
      const rangedSteer = computeAiSteeringVector(obs, 0);
      // Should backpedal left (negative X) away from the 105px-close enemy to open ranged kiting distance
      expect(rangedSteer.x).toBeLessThan(-0.2);
    } finally {
      engine.destroy();
    }
  });

  const runFullMatrix = process.env.ROGUELITE_PLAYTEST_REPORT === '1';
  const itReport = runFullMatrix ? it : it.skip;

  itReport(
    'executes the full multi-archetype diagnostic matrix and prints the 24-wave telemetry report',
    () => {
      const matrix = [
        {
          archetype: 'balanced' as const,
          weaponId: 'iron_spatula' as const,
          combatStyle: 'melee' as const,
          seed: 2060,
        },
        {
          archetype: 'balanced' as const,
          weaponId: 'butcher_cleaver' as const,
          combatStyle: 'melee' as const,
          seed: 3041,
        },
        {
          archetype: 'glass_cannon' as const,
          weaponId: 'iron_spatula' as const,
          combatStyle: 'melee' as const,
          seed: 4049,
        },
        {
          archetype: 'glass_cannon' as const,
          weaponId: 'butcher_cleaver' as const,
          combatStyle: 'melee' as const,
          seed: 5051,
        },
        {
          archetype: 'summoner' as const,
          weaponId: 'iron_spatula' as const,
          combatStyle: 'melee' as const,
          seed: 6067,
        },
        {
          archetype: 'summoner' as const,
          weaponId: 'butcher_cleaver' as const,
          combatStyle: 'melee' as const,
          seed: 7079,
        },
        {
          archetype: 'balanced' as const,
          weaponId: 'iron_spatula' as const,
          combatStyle: 'ranged' as const,
          seed: 2060,
        },
        {
          archetype: 'glass_cannon' as const,
          weaponId: 'twin_whisks' as const,
          combatStyle: 'ranged' as const,
          seed: 4049,
        },
        {
          archetype: 'balanced' as const,
          weaponId: 'skewer_lance' as const,
          combatStyle: 'ranged' as const,
          seed: 3041,
        },
      ];

      const reports: RoguelitePlaytestRunReport[] = [];
      for (const cfg of matrix) {
        const rep = runRogueliteAiPlaytest({
          archetype: cfg.archetype,
          weaponId: cfg.weaponId,
          combatStyle: cfg.combatStyle,
          seed: cfg.seed,
          dtSec: 1 / 30,
          decisionIntervalTicks: 1,
        });
        assertReportFinite(rep);
        reports.push(rep);
      }

      const output = formatRoguelitePlaytestReport(reports);
      console.log(`\n${output}\n`);
      expect(reports).toHaveLength(matrix.length);
    },
    180_000,
  );
});
