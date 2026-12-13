import { afterEach, describe, expect, it, vi } from 'vitest';
import { type DungeonDifficultyConfig, getDifficultyConfig } from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import { SpatialHash } from '@/game/core/SpatialHash';
import {
  computeBossDashSpeed,
  computeClippedLungeRangePx,
  emitBossProjectileFan,
  emitBossProjectileRing,
  scaleBossProjectileCount,
  stepBossAI,
} from '@/game/systems/BossPatternSystem';
import { updateEnemiesAI } from '@/game/systems/EnemyAISystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import { createSampleBoss, createSampleMob, createSamplePlayer } from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WYSIWYG Boss & Golden Elite Telegraph Contracts', () => {
  const normalizeAngleDiff = (a: number, b: number): number => {
    let diff = (a - b) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  };

  it('locks Golden Elite B1-B3 lunge telegraphKind and clips telegraphRangePx to walkable room bounds', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();
    const rawLungeDist = spicy.eliteLungeSpeed * spicy.eliteLungeDurationSec;

    // 1) Open floor: full unclipped lunge distance
    const openElite = createSampleMob({
      id: 'elite_open_lunge',
      isElite: true,
      x: 320,
      y: 300,
      moveSpeed: 0,
    });
    const openPlayer = createSamplePlayer({ x: 460, y: 300 });
    updateEnemiesAI({
      dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
      layout,
      player: openPlayer,
      enemies: [openElite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 2,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });

    expect(openElite.chargePhase).toBe('telegraph');
    expect(openElite.telegraphKind).toBe('lunge');
    expect(openElite.telegraphAngles).toHaveLength(1);
    expect(openElite.telegraphAngles?.[0]).toBeCloseTo(0, 5);
    expect(openElite.telegraphRangePx).toBeCloseTo(
      computeClippedLungeRangePx(
        openElite.x,
        openElite.y,
        openElite.radius,
        0,
        rawLungeDist,
        layout,
      ),
      5,
    );
    expect(openElite.telegraphRangePx).toBeCloseTo(rawLungeDist, 5);

    // Leaving telegraph into charging clears telegraph metadata (no ghost telegraph)
    updateEnemiesAI({
      dtSec: spicy.eliteLungeTelegraphSec + 0.05,
      layout,
      player: openPlayer,
      enemies: [openElite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 2,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(openElite.chargePhase).toBe('charging');
    expect(openElite.telegraphKind).toBeUndefined();
    expect(openElite.telegraphRangePx).toBeUndefined();
    expect(openElite.telegraphAngles).toHaveLength(0);

    // 2) Near right walkable wall: telegraphRangePx is clipped strictly to boundary
    const maxWalkableX =
      Math.min(
        layout.width - layout.wallThickness,
        layout.walkableMaxX ?? layout.width - layout.wallThickness,
      ) - 24;
    const nearWallElite = createSampleMob({
      id: 'elite_wall_lunge',
      isElite: true,
      x: maxWalkableX - 42,
      y: 300,
      radius: 24,
      moveSpeed: 0,
    });
    const wallPlayer = createSamplePlayer({ x: maxWalkableX - 5, y: 300 });
    updateEnemiesAI({
      dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
      layout,
      player: wallPlayer,
      enemies: [nearWallElite],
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

    expect(nearWallElite.telegraphKind).toBe('lunge');
    expect(nearWallElite.telegraphRangePx).toBeCloseTo(42, 4);
    expect(nearWallElite.telegraphRangePx!).toBeLessThan(rawLungeDist);
  });

  it('locks Golden Elite B4-B5 (1 shot) and B6-B8 (3 shots) telegraphAngles matching fired velocity angles (< 1e-4)', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'candy_caverns',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();

    const verifyEliteShot = (biomeOrder: number, expectedCount: number) => {
      const elite = createSampleMob({
        id: `elite_wysiwyg_b${biomeOrder}`,
        isElite: true,
        x: 300,
        y: 300,
        moveSpeed: 0,
      });
      const player = createSamplePlayer({ x: 460, y: 390 });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;

      // Enter telegraph
      updateEnemiesAI({
        dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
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

      expect(elite.chargePhase).toBe('telegraph');
      expect(elite.telegraphKind).toBe('fan');
      expect(elite.telegraphAngles).toHaveLength(expectedCount);
      const lockedSnapshot = [...(elite.telegraphAngles ?? [])];

      // Move player drastically during telegraph to prove angles stay locked WYSIWYG
      const movedPlayer = createSamplePlayer({ x: 120, y: 120 });
      updateEnemiesAI({
        dtSec: spicy.eliteShotTelegraphSec + 0.05,
        layout,
        player: movedPlayer,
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

      expect(projectiles).toHaveLength(expectedCount);
      for (let i = 0; i < expectedCount; i += 1) {
        const firedAngle = Math.atan2(projectiles[i]!.vy, projectiles[i]!.vx);
        expect(normalizeAngleDiff(firedAngle, lockedSnapshot[i]!)).toBeLessThan(1e-4);
      }
      expect(elite.telegraphKind).toBeUndefined();
      expect(elite.telegraphAngles).toHaveLength(0);
    };

    verifyEliteShot(4, 1);
    verifyEliteShot(5, 1);
    verifyEliteShot(6, 3);
    verifyEliteShot(8, 3);
  });

  it('locks Boss fan, ring, and lunge telegraphs 100% WYSIWYG across relaxed, spicy Phase 1, and spicy Phase 2', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 4,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();

    const runBossCycle = (
      bossId:
        | 'boss_mushroom_king'
        | 'boss_kraken_chef'
        | 'boss_ember_wyrm'
        | 'boss_honey_queen'
        | 'boss_starlight_maitre',
      config: DungeonDifficultyConfig,
      enraged: boolean,
      skillIdx: number,
    ) => {
      const boss = createSampleBoss(bossId);
      boss.bossSkillPhase = 'idle';
      boss.bossSkillTimerSec = 0.01;
      boss.bossSkillCount = skillIdx;
      boss.bossEnraged = enraged;
      boss.hp = enraged ? Math.floor(boss.maxHp * config.bossPhase2HpThreshold) : boss.maxHp;

      const player = createSamplePlayer({ x: 540, y: 420 });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;
      const fireRing = (
        b: EnemyEntity,
        c: number,
        speed: number,
        damage: number,
        color: string,
        startAngleRad: number,
      ) =>
        emitBossProjectileRing(
          projectiles,
          () => `bp_${++seq}`,
          b,
          c,
          speed,
          damage,
          color,
          startAngleRad,
        );
      const fireFan = (
        b: EnemyEntity,
        centerAngleRad: number,
        c: number,
        spreadRad: number,
        speed: number,
        damage: number,
        color: string,
      ) =>
        emitBossProjectileFan(
          projectiles,
          () => `bp_${++seq}`,
          b,
          centerAngleRad,
          c,
          spreadRad,
          speed,
          damage,
          color,
        );

      // Step idle -> telegraph
      stepBossAI({
        enemy: boss,
        dtSec: 0.05,
        layout,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });

      expect(boss.bossSkillPhase).toBe('telegraph');
      const lockedKind = boss.telegraphKind;
      const lockedAngles = [...(boss.telegraphAngles ?? [])];
      expect(lockedAngles.length).toBeGreaterThan(0);

      // Step telegraph -> executing (move player away to prove WYSIWYG lock holds)
      const movedPlayer = createSamplePlayer({ x: 160, y: 160 });
      stepBossAI({
        enemy: boss,
        dtSec: (boss.telegraphDurationSec ?? 0.9) + 0.05,
        layout,
        player: movedPlayer,
        toPlayerX: movedPlayer.x - boss.x,
        toPlayerY: movedPlayer.y - boss.y,
        distToPlayer: Math.hypot(movedPlayer.x - boss.x, movedPlayer.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });

      expect(projectiles).toHaveLength(lockedAngles.length);
      for (let i = 0; i < lockedAngles.length; i += 1) {
        const firedAngle = Math.atan2(projectiles[i]!.vy, projectiles[i]!.vx);
        expect(normalizeAngleDiff(firedAngle, lockedAngles[i]!)).toBeLessThan(1e-4);
      }
      expect(boss.telegraphKind).toBeUndefined();
      expect(boss.telegraphAngles).toHaveLength(0);
      return { lockedKind, lockedAngles };
    };

    // Relaxed ring & fan parity (base counts)
    const relaxedSpore = runBossCycle('boss_mushroom_king', relaxed, false, 0);
    expect(relaxedSpore.lockedKind).toBe('ring');
    expect(relaxedSpore.lockedAngles).toHaveLength(6);

    const relaxedInk = runBossCycle('boss_kraken_chef', relaxed, false, 0);
    expect(relaxedInk.lockedKind).toBe('fan');
    expect(relaxedInk.lockedAngles).toHaveLength(3);

    // Spicy Phase 2 ring: scaled count + alternating bossPhase2AngleOffsetRad
    const p2RingOdd = runBossCycle('boss_mushroom_king', spicy, true, 0);
    const p2RingEven = runBossCycle('boss_mushroom_king', spicy, true, 1);
    expect(p2RingOdd.lockedAngles).toHaveLength(scaleBossProjectileCount(6, spicy, true));
    expect(normalizeAngleDiff(p2RingOdd.lockedAngles[0]!, p2RingEven.lockedAngles[0]!)).toBeCloseTo(
      spicy.bossPhase2AngleOffsetRad,
      4,
    );

    // Spicy Phase 2 fan (Flame Breath, base 5 -> scaled count + half alternating offset)
    const p2FanOdd = runBossCycle('boss_ember_wyrm', spicy, true, 0);
    const p2FanEven = runBossCycle('boss_ember_wyrm', spicy, true, 1);
    expect(p2FanOdd.lockedKind).toBe('fan');
    expect(p2FanOdd.lockedAngles).toHaveLength(scaleBossProjectileCount(5, spicy, true));
    expect(normalizeAngleDiff(p2FanOdd.lockedAngles[0]!, p2FanEven.lockedAngles[0]!)).toBeCloseTo(
      spicy.bossPhase2AngleOffsetRad * 0.5,
      4,
    );

    // Spicy Honey Barrage & Star Cross Beam ring parity
    const honeySpicy = runBossCycle('boss_honey_queen', spicy, true, 0);
    expect(honeySpicy.lockedKind).toBe('ring');
    expect(honeySpicy.lockedAngles).toHaveLength(scaleBossProjectileCount(6, spicy, true));

    const starSpicy = runBossCycle('boss_starlight_maitre', spicy, true, 0);
    expect(starSpicy.lockedKind).toBe('ring');
    expect(starSpicy.lockedAngles).toHaveLength(scaleBossProjectileCount(4, spicy, true));

    // Boss lunge telegraph clipping (Charge Slam near wall)
    const titan = createSampleBoss('boss_pineapple_titan');
    titan.bossSkillPhase = 'idle';
    titan.bossSkillTimerSec = 0.01;
    const maxWalkableX =
      Math.min(
        layout.width - layout.wallThickness,
        layout.walkableMaxX ?? layout.width - layout.wallThickness,
      ) - titan.radius;
    titan.x = maxWalkableX - 55;
    titan.y = 320;
    const titanPlayer = createSamplePlayer({ x: maxWalkableX - 5, y: 320 });
    stepBossAI({
      enemy: titan,
      dtSec: 0.05,
      layout,
      player: titanPlayer,
      toPlayerX: titanPlayer.x - titan.x,
      toPlayerY: titanPlayer.y - titan.y,
      distToPlayer: Math.hypot(titanPlayer.x - titan.x, titanPlayer.y - titan.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(titan.telegraphKind).toBe('lunge');
    expect(titan.telegraphAngles).toHaveLength(1);
    expect(titan.telegraphRangePx).toBeCloseTo(55, 4);
  });

  it('v1.2-J: 3-3 / 4-3 / 6-3 charge Bosses match telegraphRangePx 1:1 with boosted Roguelite dash speed while preserving mainline speed', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 4,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();
    const centerX = layout.width * 0.5;
    const centerY = layout.height * 0.5;

    const chargeCases: ReadonlyArray<{
      bossId: 'boss_pineapple_titan' | 'boss_pepperoni_duke' | 'boss_frost_yeti_king';
      skillIdx: number;
    }> = [
      { bossId: 'boss_pineapple_titan', skillIdx: 0 },
      { bossId: 'boss_pepperoni_duke', skillIdx: 1 },
      { bossId: 'boss_frost_yeti_king', skillIdx: 0 },
    ];

    for (const { bossId, skillIdx } of chargeCases) {
      for (const rogueliteBossTuning of [false, true]) {
        const boss = createSampleBoss(bossId);
        boss.x = centerX;
        boss.y = centerY;
        boss.bossSkillPhase = 'idle';
        boss.bossSkillTimerSec = 0.01;
        boss.bossSkillCount = skillIdx;
        const player = createSamplePlayer({ x: centerX + 160, y: centerY });

        // idle -> telegraph
        stepBossAI({
          enemy: boss,
          dtSec: 0.05,
          layout,
          player,
          toPlayerX: 160,
          toPlayerY: 0,
          distToPlayer: 160,
          difficultyConfig: spicy,
          callbacks,
          damagePlayer: () => false,
          rogueliteBossTuning,
          fireRing: () => {},
          fireFan: () => {},
        });
        expect(boss.telegraphKind).toBe('lunge');
        const lockedRange = boss.telegraphRangePx!;
        const expectedDashSpeed = computeBossDashSpeed(
          boss.moveSpeed,
          spicy.bossMoveSpeedMult,
          rogueliteBossTuning,
        );
        expect(lockedRange).toBeCloseTo(expectedDashSpeed * 0.48, 3);
        if (rogueliteBossTuning) {
          expect(lockedRange).toBeGreaterThan(Math.max(260, boss.moveSpeed * 4.4) * 0.48);
        } else {
          expect(expectedDashSpeed).toBeCloseTo(Math.max(260, boss.moveSpeed * 4.4), 4);
        }

        // telegraph -> executing -> step executing and check 1:1 velocity match
        stepBossAI({
          enemy: boss,
          dtSec: (boss.telegraphDurationSec ?? 0.85) + 0.05,
          layout,
          player,
          toPlayerX: 160,
          toPlayerY: 0,
          distToPlayer: 160,
          difficultyConfig: spicy,
          callbacks,
          damagePlayer: () => false,
          rogueliteBossTuning,
          fireRing: () => {},
          fireFan: () => {},
        });
        const execStep = stepBossAI({
          enemy: boss,
          dtSec: 0.05,
          layout,
          player,
          toPlayerX: 160,
          toPlayerY: 0,
          distToPlayer: 160,
          difficultyConfig: spicy,
          callbacks,
          damagePlayer: () => false,
          rogueliteBossTuning,
          fireRing: () => {},
          fireFan: () => {},
        });
        const actualDashSpeed = Math.hypot(execStep.desiredVx, execStep.desiredVy);
        expect(actualDashSpeed).toBeCloseTo(expectedDashSpeed, 4);
        expect(actualDashSpeed * 0.48).toBeCloseTo(lockedRange, 3);
      }
    }
  });
});
