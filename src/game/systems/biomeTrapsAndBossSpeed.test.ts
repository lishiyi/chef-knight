import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BIOMES,
  BIOMES_BY_ID,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  getDifficultyConfig,
} from '@/data';
import type { ActiveTrapEntity, EnemyEntity } from '@/game/core/DungeonEntities';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import { SpatialHash } from '@/game/core/SpatialHash';
import { stepBossAI } from '@/game/systems/BossPatternSystem';
import type { CombatSystem } from '@/game/systems/CombatSystem';
import { updateEnemiesAI } from '@/game/systems/EnemyAISystem';
import { distancePointToRect } from '@/game/systems/MovementSystem';
import { SpawnSystem } from '@/game/systems/SpawnSystem';
import {
  applyDifficultyToTraps,
  getSewerWaveSegment,
  scaleTrapForDifficulty,
  TRAP_ENTRY_SAFE_BUFFER_SEC,
  TRAP_MECHANIC_HANDLERS,
  updateActiveTraps,
} from '@/game/systems/TrapSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import {
  createSampleBoss,
  createSampleMob,
  createSamplePlayer,
  createSampleTrap,
  createSeededEngine,
} from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('B2 Rolling Wave, B3 Venom Bulb, Hub Trap Density/Stagger & Boss Speed', () => {
  it('advances B2 sewer_stream as a rolling wave segment matching sewerWaveSpeedPxPerSec and only hits inside the active segment', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const sewerTrapDef = BIOMES_BY_ID.get('seafood_sewers')!.trap;
    const layout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();

    expect(relaxed.sewerWaveLengthPx).toBeGreaterThan(0);
    expect(relaxed.sewerWaveSpeedPxPerSec).toBeGreaterThan(0);
    expect(spicy.sewerWaveLengthPx).toBeGreaterThanOrEqual(relaxed.sewerWaveLengthPx);
    expect(spicy.sewerWaveSpeedPxPerSec).toBeGreaterThan(relaxed.sewerWaveSpeedPxPerSec);

    for (const config of [relaxed, spicy]) {
      const channelLen = 1000;
      const trap = scaleTrapForDifficulty(
        createSampleTrap({
          id: `sewer_${config.id}`,
          mechanic: 'sewer_stream',
          x: 100,
          y: 400,
          dirX: 1,
          dirY: 0,
          length: channelLen,
          halfWidth: sewerTrapDef.radius,
          radius: sewerTrapDef.radius,
          damage: sewerTrapDef.damage,
          telegraphSec: sewerTrapDef.telegraphSec,
          activeSec: sewerTrapDef.activeSec,
          intervalSec: sewerTrapDef.intervalSec,
          phase: 'telegraph',
          phaseTimerSec: 0.05,
        }),
        config,
      );

      expect(trap.waveLength).toBe(config.sewerWaveLengthPx);
      expect(trap.waveSpeed).toBe(config.sewerWaveSpeedPxPerSec);
      trap.phaseTimerSec = 0.05;

      // Step out of telegraph into active (1.0s step -> waveHeadDist advances by exact waveSpeed * 1.0)
      const hitAhead = vi.fn(() => false);
      const playerAhead = createSamplePlayer({
        x: trap.x + config.sewerWaveSpeedPxPerSec + 240,
        y: trap.y,
      });
      updateActiveTraps([trap], {
        dtSec: 1.0,
        layout,
        player: playerAhead,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitAhead,
        applyPlayerTrapSlow: () => {},
      });

      expect(trap.phase).toBe('active');
      expect(trap.waveHeadDist).toBeCloseTo(config.sewerWaveSpeedPxPerSec * 1.0, 5);
      // Player on blank track ahead of wave head receives 0 damage
      expect(hitAhead).not.toHaveBeenCalled();

      // Advance wave further so wave tail leaves x = trap.x + 40 behind
      const dtStep = 1.5;
      const prevHead = trap.waveHeadDist ?? 0;
      const hitBehind = vi.fn(() => false);
      const playerBehind = createSamplePlayer({ x: trap.x + 20, y: trap.y });
      updateActiveTraps([trap], {
        dtSec: dtStep,
        layout,
        player: playerBehind,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitBehind,
        applyPlayerTrapSlow: () => {},
      });
      const expectedHead = prevHead + config.sewerWaveSpeedPxPerSec * dtStep;
      expect(trap.waveHeadDist).toBeCloseTo(expectedHead, 5);
      const seg = getSewerWaveSegment(trap, config.sewerWaveLengthPx);
      expect(seg.segEnd - seg.segStart).toBeCloseTo(config.sewerWaveLengthPx, 5);
      // Player behind wave tail receives 0 damage
      expect(seg.segStart).toBeGreaterThan(20 + playerBehind.radius);
      expect(hitBehind).not.toHaveBeenCalled();

      // Player inside active rolling wave segment takes exact trap.damage (25 HP)
      const midAlong = (seg.segStart + seg.segEnd) * 0.5;
      const hitInside = vi.fn(() => false);
      const playerInside = createSamplePlayer({ x: trap.x + midAlong, y: trap.y });
      updateActiveTraps([trap], {
        dtSec: 0.016,
        layout,
        player: playerInside,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitInside,
        applyPlayerTrapSlow: () => {},
      });
      expect(hitInside).toHaveBeenCalledTimes(1);
      expect(hitInside).toHaveBeenCalledWith(sewerTrapDef.damage);

      // Step until wave tail completely exits opposite wall -> cleanly enters cooldown
      const remainingDist = channelLen + config.sewerWaveLengthPx - (trap.waveHeadDist ?? 0);
      const remainingSec = remainingDist / config.sewerWaveSpeedPxPerSec + 0.05;
      updateActiveTraps([trap], {
        dtSec: remainingSec,
        layout,
        player: playerBehind,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('cooldown');
      expect(trap.waveHeadDist).toBe(0);
    }
  });

  it('spawns standard B3 venom_bulb traps scaled by difficultyConfig and strips carnivorous_plant pseudo-trap damage', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const jungleBiome = BIOMES_BY_ID.get('juicy_jungle')!;
    const bulbDef = jungleBiome.trap;
    expect(bulbDef.mechanic).toBe('venom_bulb');

    const engine = createSeededEngine({
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle'],
    });
    const getTraps = () => [
      ...(engine as unknown as { combatSystem: CombatSystem }).combatSystem.traps,
    ];

    // 1) Relaxed B3 hub: standard venom_bulb traps at 1.0x radius/telegraph
    engine.enterBiomeDungeon('juicy_jungle', 'relaxed');
    const relaxedTraps = getTraps();
    expect(relaxedTraps.length).toBeGreaterThanOrEqual(2);
    for (const trap of relaxedTraps) {
      expect(trap.mechanic).toBe('venom_bulb');
      expect(trap.radius).toBeCloseTo(bulbDef.radius * relaxed.trapRadiusMult, 5);
      expect(trap.telegraphSec).toBeCloseTo(bulbDef.telegraphSec * relaxed.trapTelegraphMult, 5);
    }

    // 2) Spicy B3 hub: +hubExtraTrapsEarly traps, scaled radius & telegraph, 1:1 hitbox-to-radius burst
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('juicy_jungle', 'spicy');
    const spicyTraps = getTraps();
    expect(spicyTraps.length).toBe(relaxedTraps.length + spicy.hubExtraTrapsEarly);
    for (const trap of spicyTraps) {
      expect(trap.mechanic).toBe('venom_bulb');
      expect(trap.radius).toBeCloseTo(bulbDef.radius * spicy.trapRadiusMult, 5);
      expect(trap.telegraphSec).toBeCloseTo(
        Math.max(spicy.trapTelegraphMinSec, bulbDef.telegraphSec * spicy.trapTelegraphMult),
        5,
      );
    }

    // Verify 1:1 hitbox scaling on venom_bulb burst (hits inside spicy radius, misses outside relaxed radius)
    const layout = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();
    const relaxedBulb = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'venom_bulb',
        x: 400,
        y: 400,
        radius: bulbDef.radius,
        halfWidth: bulbDef.radius,
        damage: bulbDef.damage,
        phase: 'active',
        phaseTimerSec: 0.5,
        hasFiredBurst: false,
      }),
      relaxed,
    );
    const spicyBulb = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'venom_bulb',
        x: 400,
        y: 400,
        radius: bulbDef.radius,
        halfWidth: bulbDef.radius,
        damage: bulbDef.damage,
        phase: 'active',
        phaseTimerSec: 0.5,
        hasFiredBurst: false,
      }),
      spicy,
    );
    const ringPlayer = createSamplePlayer({
      x: 400 + bulbDef.radius + 18 * 0.45 + 4,
      y: 400,
    });
    const dmgRelaxed = vi.fn(() => false);
    const dmgSpicy = vi.fn(() => false);
    updateActiveTraps([relaxedBulb], {
      dtSec: 0.016,
      layout,
      player: ringPlayer,
      godMode: false,
      difficultyConfig: relaxed,
      callbacks,
      rng: () => 0.5,
      damagePlayer: dmgRelaxed,
      applyPlayerTrapSlow: () => {},
    });
    updateActiveTraps([spicyBulb], {
      dtSec: 0.016,
      layout,
      player: ringPlayer,
      godMode: false,
      difficultyConfig: spicy,
      callbacks,
      rng: () => 0.5,
      damagePlayer: dmgSpicy,
      applyPlayerTrapSlow: () => {},
    });
    expect(dmgRelaxed).not.toHaveBeenCalled();
    expect(dmgSpicy).toHaveBeenCalledWith(bulbDef.damage);

    // 3) Regular carnivorous_plant is now a peaceful wander mob (0 pseudo-trap damage)
    const plantDef = ENEMIES_BY_ID.get('carnivorous_plant')!;
    expect(plantDef.aiType).toBe('wander');
    expect(plantDef.contactDamage).toBe(0);
    const regularPlant = createSampleMob({
      id: 'reg_plant',
      defId: 'carnivorous_plant',
      isElite: false,
      x: 320,
      y: 300,
      moveSpeed: plantDef.moveSpeed,
    });
    const plantDmg = vi.fn(() => false);
    const grid = new SpatialHash<EnemyEntity>(80);
    const closePlayer = createSamplePlayer({ x: 340, y: 300 });
    for (let step = 0; step < 30; step += 1) {
      updateEnemiesAI({
        dtSec: 0.1,
        layout,
        player: closePlayer,
        enemies: [regularPlant],
        enemyProjectiles: [],
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder: jungleBiome.order,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => p,
        damagePlayer: plantDmg,
        clampCircleInArena: () => {},
      });
      expect(regularPlant.chargePhase).toBe('idle');
    }
    expect(plantDmg).not.toHaveBeenCalled();
    engine.destroy();
  });

  it('adds spicy hub extra traps (+early B2-B3 / +late B4-B8), staggers hub phases, clears doors/spacing, and keeps all side rooms at 0 traps', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    expect(relaxed.hubExtraTrapsEarly).toBe(0);
    expect(relaxed.hubExtraTrapsLate).toBe(0);
    expect(relaxed.trapStaggeredPhase).toBe(false);
    expect(spicy.hubExtraTrapsEarly).toBeGreaterThanOrEqual(0);
    expect(spicy.hubExtraTrapsLate).toBeGreaterThan(spicy.hubExtraTrapsEarly);
    expect(spicy.trapStaggeredPhase).toBe(true);

    const spawner = new SpawnSystem();
    const dualExits = [
      {
        direction: 'west' as const,
        wallSlot: 'top' as const,
        targetRoomId: 'w1',
        targetKind: 'treasure' as const,
      },
      {
        direction: 'west' as const,
        wallSlot: 'bottom' as const,
        targetRoomId: 'w2',
        targetKind: 'curio' as const,
      },
      {
        direction: 'east' as const,
        wallSlot: 'top' as const,
        targetRoomId: 'e1',
        targetKind: 'lair' as const,
      },
      {
        direction: 'east' as const,
        wallSlot: 'bottom' as const,
        targetRoomId: 'e2',
        targetKind: 'sanctuary' as const,
      },
    ];

    for (const biome of BIOMES) {
      const hubLayout = getDungeonRoomLayout({
        biomeId: biome.id,
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: dualExits,
      });

      const relaxedTraps: ActiveTrapEntity[] = [];
      spawner.populateLayerObjects({
        biomeId: biome.id,
        layerIndex: 1,
        layout: hubLayout,
        playerX: hubLayout.spawnX,
        playerY: hubLayout.spawnY,
        unlockedRecipes: [],
        chestSpawnBonus: 0,
        greenGemMult: 1,
        difficultyConfig: relaxed,
        chests: [],
        scrolls: [],
        traps: relaxedTraps,
        rng: () => 0.5,
      });
      applyDifficultyToTraps(relaxedTraps, relaxed);

      const spicyTraps: ActiveTrapEntity[] = [];
      spawner.populateLayerObjects({
        biomeId: biome.id,
        layerIndex: 1,
        layout: hubLayout,
        playerX: hubLayout.spawnX,
        playerY: hubLayout.spawnY,
        unlockedRecipes: [],
        chestSpawnBonus: 0,
        greenGemMult: 1,
        difficultyConfig: spicy,
        chests: [],
        scrolls: [],
        traps: spicyTraps,
        rng: () => 0.5,
      });
      applyDifficultyToTraps(spicyTraps, spicy);

      if (biome.trap.mechanic === 'none') {
        expect(relaxedTraps).toHaveLength(0);
        expect(spicyTraps).toHaveLength(0);
        continue;
      }

      const expectedExtra = biome.order <= 3 ? spicy.hubExtraTrapsEarly : spicy.hubExtraTrapsLate;
      expect(spicyTraps.length).toBe(relaxedTraps.length + expectedExtra);

      // Verify staggered hub cooldown phasing in spicy (uniform i/count spacing + entry buffer)
      expect(spicyTraps[0]!.phaseTimerSec).toBeCloseTo(TRAP_ENTRY_SAFE_BUFFER_SEC, 5);
      const stepDelta = spicyTraps[1]!.phaseTimerSec - spicyTraps[0]!.phaseTimerSec;
      expect(stepDelta).toBeGreaterThan(0.2);
      for (let i = 1; i < spicyTraps.length; i += 1) {
        expect(spicyTraps[i]!.phaseTimerSec - spicyTraps[i - 1]!.phaseTimerSec).toBeCloseTo(
          stepDelta,
          4,
        );
      }

      // Biome 2 extra sewer_stream alternates horizontal left/right spray and clears dual 0.22/0.78 doors
      if (biome.id === 'seafood_sewers') {
        const horizStreams = spicyTraps.filter((t) => t.dirX !== 0);
        expect(horizStreams.length).toBeGreaterThanOrEqual(1 + expectedExtra);
        if (horizStreams.length >= 2) {
          expect(horizStreams.some((t) => t.dirX === 1)).toBe(true);
          expect(horizStreams.some((t) => t.dirX === -1)).toBe(true);
        }
        for (const stream of horizStreams) {
          for (const door of hubLayout.roomExits ?? []) {
            const overlapsY =
              stream.y + stream.radius >= door.y &&
              stream.y - stream.radius <= door.y + door.height;
            expect(overlapsY).toBe(false);
          }
        }
      } else {
        // Circular traps respect inter-trap minimum spacing (no overlapping double-hit clusters)
        for (let a = 0; a < spicyTraps.length; a += 1) {
          for (let b = a + 1; b < spicyTraps.length; b += 1) {
            const dist = Math.hypot(
              spicyTraps[a]!.x - spicyTraps[b]!.x,
              spicyTraps[a]!.y - spicyTraps[b]!.y,
            );
            expect(dist).toBeGreaterThanOrEqual(spicyTraps[a]!.radius + spicyTraps[b]!.radius);
          }
        }
      }
    }

    // All side rooms across spicy runs strictly keep 0 traps
    const engine = createSeededEngine({
      unlockedBiomes: BIOMES.map((b) => b.id),
    });
    engine.enterBiomeDungeon('candy_caverns', 'spicy');
    const exits = engine.getCurrentRoomExits();
    expect(exits.length).toBeGreaterThan(0);
    for (const exit of exits) {
      expect(engine.enterRoomById(exit.targetRoomId)).toBe(true);
      expect(engine.getSnapshot().diagnostics.trapCount).toBe(0);
      const returnDoor = engine.getCurrentRoomExits().find((d) => d.targetKind === 'hub');
      expect(returnDoor).toBeDefined();
      engine.clearScreenEnemies();
      expect(engine.enterRoomById(returnDoor!.targetRoomId)).toBe(true);
    }
    engine.destroy();
  });

  it('scales Boss move speed and Phase 1 projectile speed in spicy without double-stacking in Phase 2, while keeping relaxed 1.0x', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();

    expect(relaxed.bossMoveSpeedMult).toBe(1);
    expect(relaxed.bossPhase1ProjectileSpeedMult).toBe(1);
    expect(spicy.bossMoveSpeedMult).toBeGreaterThan(1);
    expect(spicy.bossPhase1ProjectileSpeedMult).toBeGreaterThan(1);

    // 1) Idle chase movement speed scales by bossMoveSpeedMult
    const farPlayer = createSamplePlayer({ x: 800, y: 300 });
    const relaxedBoss = createSampleBoss('boss_mushroom_king');
    relaxedBoss.bossSkillPhase = 'idle';
    relaxedBoss.bossSkillTimerSec = 5;
    const relaxedMove = stepBossAI({
      enemy: relaxedBoss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - relaxedBoss.x,
      toPlayerY: farPlayer.y - relaxedBoss.y,
      distToPlayer: Math.hypot(farPlayer.x - relaxedBoss.x, farPlayer.y - relaxedBoss.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(Math.hypot(relaxedMove.desiredVx, relaxedMove.desiredVy)).toBeCloseTo(
      relaxedBoss.moveSpeed * relaxed.bossMoveSpeedMult,
      5,
    );

    const spicyBoss = createSampleBoss('boss_mushroom_king');
    spicyBoss.bossSkillPhase = 'idle';
    spicyBoss.bossSkillTimerSec = 5;
    const spicyMove = stepBossAI({
      enemy: spicyBoss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - spicyBoss.x,
      toPlayerY: farPlayer.y - spicyBoss.y,
      distToPlayer: Math.hypot(farPlayer.x - spicyBoss.x, farPlayer.y - spicyBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(Math.hypot(spicyMove.desiredVx, spicyMove.desiredVy)).toBeCloseTo(
      spicyBoss.moveSpeed * spicy.bossMoveSpeedMult,
      5,
    );

    // 2) Phase 1 projectile speed uses bossPhase1ProjectileSpeedMult (1.0x relaxed, spicy mult in spicy)
    //    and Phase 2 uses bossPhase2ProjectileSpeedMult WITHOUT stacking bossPhase1ProjectileSpeedMult
    const player = createSamplePlayer({ x: 560, y: 300 });
    const firePhase1Speed = (config: DungeonDifficultyConfig, enraged: boolean) => {
      const boss = createSampleBoss('boss_mushroom_king');
      if (enraged) {
        boss.hp = Math.floor(boss.maxHp * config.bossPhase2HpThreshold);
      }
      const speeds: number[] = [];
      stepBossAI({
        enemy: boss,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing: (_b, _c, speed) => {
          speeds.push(speed);
        },
        fireFan: () => {},
      });
      return speeds[0]!;
    };

    const relaxedP1Speed = firePhase1Speed(relaxed, false);
    const spicyP1Speed = firePhase1Speed(spicy, false);
    const spicyP2Speed = firePhase1Speed(spicy, true);

    expect(spicyP1Speed / relaxedP1Speed).toBeCloseTo(spicy.bossPhase1ProjectileSpeedMult, 5);
    expect(spicyP2Speed / relaxedP1Speed).toBeCloseTo(spicy.bossPhase2ProjectileSpeedMult, 5);
  });

  it('relocates dynamic B4–B8 traps uniformly across walkable bounds without tracking the player, avoiding doors, solid obstacles, and trap overlap', () => {
    const dynamicMechanics = [
      'falling_rock',
      'lava_geyser',
      'ice_spike_zone',
      'boiling_wax_drop',
      'starfall_beam',
    ] as const;
    for (const mechanic of dynamicMechanics) {
      expect(TRAP_MECHANIC_HANDLERS[mechanic].relocatesOnTelegraph).toBe(true);
    }
    expect(TRAP_MECHANIC_HANDLERS.sewer_stream.relocatesOnTelegraph).toBe(false);
    expect(TRAP_MECHANIC_HANDLERS.venom_bulb.relocatesOnTelegraph).toBe(false);

    const baseLayout = getDungeonRoomLayout({
      biomeId: BIOMES[3]!.id,
      layerIndex: 3,
      roomKind: 'hub',
      exitSpecs: [
        { direction: 'north', targetRoomId: 'n', targetKind: 'treasure' },
        { direction: 'east', targetRoomId: 'e', targetKind: 'curio' },
      ],
    });
    const layout = {
      ...baseLayout,
      obstacles: [
        ...baseLayout.obstacles,
        {
          id: 'test_solid_pillar',
          x: 520,
          y: 360,
          width: 72,
          height: 72,
          fillColor: '#444',
          strokeColor: '#222',
          solid: true,
        },
      ],
    };
    const solidObstacles = layout.obstacles.filter((obs) => obs.solid);
    const roomExits = layout.roomExits ?? [];
    expect(solidObstacles.length).toBeGreaterThan(0);
    expect(roomExits.length).toBeGreaterThan(0);

    const trapRadius = 36;
    const pad = trapRadius + 16;
    const minX = (layout.walkableMinX ?? layout.wallThickness) + pad;
    const maxX = Math.max(
      minX + 1,
      (layout.walkableMaxX ?? layout.width - layout.wallThickness) - pad,
    );
    const minY = (layout.walkableMinY ?? layout.wallThickness) + pad;
    const maxY = Math.max(
      minY + 1,
      (layout.walkableMaxY ?? layout.height - layout.wallThickness) - pad,
    );

    // Pin player to top-left corner so any player-tracking ring (70–305px) would fail distance spread check.
    const cornerPlayer = createSamplePlayer({ x: minX + 20, y: minY + 20 });
    const callbacks = createNoopCombatCallbacks();
    let seed = 0x51a7c3;
    const deterministicRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (const mechanic of dynamicMechanics) {
      const trapA = createSampleTrap({
        id: `${mechanic}_a`,
        mechanic,
        radius: trapRadius,
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        x: minX,
        y: minY,
      });
      const trapB = createSampleTrap({
        id: `${mechanic}_b`,
        mechanic,
        radius: trapRadius,
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        x: maxX,
        y: maxY,
      });

      let maxDistFromPlayer = 0;
      for (let cycle = 0; cycle < 32; cycle += 1) {
        trapA.phase = 'cooldown';
        trapA.phaseTimerSec = 0.05;
        trapB.phase = 'cooldown';
        trapB.phaseTimerSec = 0.05;

        updateActiveTraps([trapA, trapB], {
          dtSec: 0.1,
          layout,
          player: cornerPlayer,
          godMode: false,
          callbacks,
          rng: deterministicRng,
          damagePlayer: () => false,
          applyPlayerTrapSlow: () => {},
        });

        expect(trapA.phase).toBe('telegraph');
        expect(trapB.phase).toBe('telegraph');

        for (const trap of [trapA, trapB]) {
          expect(trap.x).toBeGreaterThanOrEqual(minX);
          expect(trap.x).toBeLessThanOrEqual(maxX);
          expect(trap.y).toBeGreaterThanOrEqual(minY);
          expect(trap.y).toBeLessThanOrEqual(maxY);

          for (const door of roomExits) {
            expect(distancePointToRect(trap.x, trap.y, door)).toBeGreaterThanOrEqual(
              trap.radius + 48 - 1e-6,
            );
          }
          for (const obs of solidObstacles) {
            expect(distancePointToRect(trap.x, trap.y, obs)).toBeGreaterThanOrEqual(
              trap.radius + 14 - 1e-6,
            );
          }

          const distFromPlayer = Math.hypot(trap.x - cornerPlayer.x, trap.y - cornerPlayer.y);
          if (distFromPlayer > maxDistFromPlayer) {
            maxDistFromPlayer = distFromPlayer;
          }
        }

        const trapSeparation = Math.hypot(trapA.x - trapB.x, trapA.y - trapB.y);
        expect(trapSeparation).toBeGreaterThanOrEqual(trapA.radius + trapB.radius + 20 - 1e-6);
      }

      // Arena-wide uniform sampling reaches far side of the room well beyond the legacy 70–305px player ring.
      expect(maxDistFromPlayer).toBeGreaterThan(350);
    }
  });
});
