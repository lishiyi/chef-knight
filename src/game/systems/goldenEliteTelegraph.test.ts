import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDifficultyConfig } from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import { SpatialHash } from '@/game/core/SpatialHash';
import { CombatSystem } from '@/game/systems/CombatSystem';
import { updateEnemiesAI } from '@/game/systems/EnemyAISystem';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import { createSampleMob, createSamplePlayer } from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Golden Elite Telegraphed Attacks (Session 2B)', () => {
  it('keeps relaxed Elites 100% neutral and guarantees spicy regular mobs deal 0 damage & 0 projectiles', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    expect(relaxed.eliteAttackEnabled).toBe(false);
    expect(relaxed.eliteAttackDamage).toBe(0);
    expect(relaxed.eliteInitialAttackDelaySec).toBe(0);
    expect(relaxed.eliteLungeSpeed).toBe(0);
    expect(relaxed.eliteShotSpeed).toBe(0);

    expect(spicy.eliteAttackEnabled).toBe(true);
    expect(spicy.eliteAttackDamage).toBeGreaterThan(0);
    expect(spicy.eliteInitialAttackDelaySec).toBeGreaterThan(0);
    expect(spicy.eliteLungeSpeed).toBeGreaterThan(0);
    expect(spicy.eliteShotSpeed).toBeGreaterThan(0);

    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const player = createSamplePlayer({ x: 350, y: 300 });
    const callbacks = createNoopCombatCallbacks();

    // 1) Relaxed Elite next to player across > 3s never telegraphs, lunges, damages, or shoots
    const relaxedElite = createSampleMob({ isElite: true, x: 300, y: 300 });
    const relaxedProjectiles: EnemyProjectileEntity[] = [];
    const relaxedDamage = vi.fn(() => false);
    const grid = new SpatialHash<EnemyEntity>(80);
    let seq = 0;
    for (let step = 0; step < 30; step += 1) {
      updateEnemiesAI({
        dtSec: 0.15,
        layout,
        player,
        enemies: [relaxedElite],
        enemyProjectiles: relaxedProjectiles,
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: relaxed,
        biomeOrder: 1,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => `${p}_${++seq}`,
        damagePlayer: relaxedDamage,
        clampCircleInArena: () => {},
      });
      expect(relaxedElite.chargePhase).toBe('idle');
    }
    expect(relaxedDamage).not.toHaveBeenCalled();
    expect(relaxedProjectiles).toHaveLength(0);

    // 2) Spicy regular non-elite mob in both Biome 1 (lunge) and Biome 6 (shot) deals 0 damage & 0 projectiles
    for (const biomeOrder of [1, 6]) {
      const regularMob = createSampleMob({
        id: `reg_b${biomeOrder}`,
        isElite: false,
        x: player.x,
        y: player.y,
      });
      const projs: EnemyProjectileEntity[] = [];
      const dmg = vi.fn(() => false);
      for (let step = 0; step < 30; step += 1) {
        updateEnemiesAI({
          dtSec: 0.15,
          layout,
          player,
          enemies: [regularMob],
          enemyProjectiles: projs,
          enemyGrid: grid,
          godMode: false,
          difficultyConfig: spicy,
          biomeOrder,
          callbacks,
          rng: () => 0.5,
          nextEntityId: (p) => `${p}_${++seq}`,
          damagePlayer: dmg,
          clampCircleInArena: () => {},
        });
        expect(regularMob.chargePhase).toBe('idle');
      }
      expect(dmg).not.toHaveBeenCalled();
      expect(projs).toHaveLength(0);
    }
  });

  it('enforces eliteInitialAttackDelaySec grace window before first telegraph', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const player = createSamplePlayer({ x: 400, y: 300 });
    const elite = createSampleMob({ isElite: true, x: 300, y: 300 });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();

    // Step just under eliteInitialAttackDelaySec -> must stay idle
    const preGraceDt = spicy.eliteInitialAttackDelaySec - 0.1;
    updateEnemiesAI({
      dtSec: preGraceDt,
      layout,
      player,
      enemies: [elite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 1,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(elite.chargePhase).toBe('idle');
    expect(elite.eliteAttackCooldownSec).toBeCloseTo(0.1, 5);

    // Next tick crosses grace delay -> enters telegraph
    updateEnemiesAI({
      dtSec: 0.15,
      layout,
      player,
      enemies: [elite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 1,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(elite.chargePhase).toBe('telegraph');
    expect(elite.eliteAttackMode).toBe('lunge');
    expect(elite.eliteAttackTimerSec).toBeCloseTo(spicy.eliteLungeTelegraphSec, 5);
  });

  it('executes Biome 1-3 spicy Elite telegraph -> charging lunge dealing eliteAttackDamage at most once per lunge', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const stats = computeEffectiveStats({});
    const combat = new CombatSystem();
    combat.setDifficulty('spicy');
    combat.syncPlayerStats(stats);
    combat.healPlayerFull();

    const player = createSamplePlayer({ x: 380, y: 300 });
    const elite = createSampleMob({
      id: 'elite_lunge_b1',
      isElite: true,
      x: 300,
      y: 300,
      moveSpeed: 0,
    });
    combat.enemies.push(elite);

    const step = (dtSec: number) =>
      combat.stepCombat({
        dtSec,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: false,
        oneHitKill: false,
        dropRateMult: 1,
        difficulty: 'spicy',
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
      });

    const hpBefore = combat.playerHealth.current;

    // Expire initial grace delay -> enters telegraph
    step(spicy.eliteInitialAttackDelaySec + 0.05);
    expect(elite.chargePhase).toBe('telegraph');
    expect(elite.eliteAttackMode).toBe('lunge');
    expect(elite.chargeDirX).toBeCloseTo(1, 4);
    expect(elite.chargeDirY).toBeCloseTo(0, 4);

    // Expire telegraph -> enters charging lunge
    step(spicy.eliteLungeTelegraphSec + 0.02);
    expect(elite.chargePhase).toBe('charging');

    // Step across the full lunge duration in small ticks: elite crosses player & hits at most once
    const ticks = 8;
    const tickDt = (spicy.eliteLungeDurationSec + 0.05) / ticks;
    for (let t = 0; t < ticks; t += 1) {
      // Even if i-frames were cleared mid-lunge, eliteAttackHitPlayer must prevent a 2nd hit
      combat.playerHealth.invulnerableTimerSec = 0;
      step(tickDt);
    }

    expect(hpBefore - combat.playerHealth.current).toBe(spicy.eliteAttackDamage);
    expect(elite.chargePhase).toBe('idle');
    expect(elite.eliteAttackCooldownSec).toBeCloseTo(spicy.eliteLungeCooldownSec, 1);
    expect(combat.enemyProjectiles).toHaveLength(0);
  });

  it('fires 1 aimed projectile in Biomes 4-5 and 3 narrow-fan projectiles in Biomes 6-8 after telegraph', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({ x: 500, y: 300 });

    const runShotBiome = (biomeOrder: number) => {
      const elite = createSampleMob({
        id: `elite_shot_b${biomeOrder}`,
        isElite: true,
        x: 300,
        y: 300,
        moveSpeed: 0,
      });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;
      const step = (dtSec: number) =>
        updateEnemiesAI({
          dtSec,
          layout,
          player,
          enemies: [elite],
          enemyProjectiles: projectiles,
          enemyGrid: grid,
          godMode: false,
          difficultyConfig: spicy,
          biomeOrder,
          callbacks,
          rng: () => 0.5,
          nextEntityId: (p) => `${p}_${++seq}`,
          damagePlayer: () => false,
          clampCircleInArena: () => {},
        });

      // Grace delay expires -> telegraph
      step(spicy.eliteInitialAttackDelaySec + 0.05);
      expect(elite.chargePhase).toBe('telegraph');
      expect(elite.eliteAttackMode).toBe('shot');
      expect(projectiles).toHaveLength(0);

      // Telegraph expires -> fires projectile(s) and resets to idle cooldown
      step(spicy.eliteShotTelegraphSec + 0.05);
      expect(elite.chargePhase).toBe('idle');
      expect(elite.eliteAttackCooldownSec).toBeCloseTo(spicy.eliteShotCooldownSec, 5);
      return projectiles;
    };

    // Biome 4 (order 4) and Biome 5 (order 5): 1 aimed projectile
    for (const order of [4, 5]) {
      const projs = runShotBiome(order);
      expect(projs).toHaveLength(1);
      expect(projs[0]!.damage).toBe(spicy.eliteAttackDamage);
      expect(Math.hypot(projs[0]!.vx, projs[0]!.vy)).toBeCloseTo(spicy.eliteShotSpeed, 4);
      expect(Math.atan2(projs[0]!.vy, projs[0]!.vx)).toBeCloseTo(0, 4);
    }

    // Biome 6 (order 6) and Biome 8 (order 8): 3 narrow-fan projectiles with eliteShotSpreadRad
    for (const order of [6, 8]) {
      const projs = runShotBiome(order);
      expect(projs).toHaveLength(3);
      for (const proj of projs) {
        expect(proj.damage).toBe(spicy.eliteAttackDamage);
        expect(Math.hypot(proj.vx, proj.vy)).toBeCloseTo(spicy.eliteShotSpeed, 4);
      }
      const angles = projs.map((p) => Math.atan2(p.vy, p.vx)).sort((a, b) => a - b);
      expect(angles[0]!).toBeCloseTo(-spicy.eliteShotSpreadRad * 0.5, 4);
      expect(angles[1]!).toBeCloseTo(0, 4);
      expect(angles[2]!).toBeCloseTo(spicy.eliteShotSpreadRad * 0.5, 4);
    }
  });
});
