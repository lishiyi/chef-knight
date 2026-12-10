import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOMES_BY_ID, DUNGEON_DIFFICULTY_CONFIG, getDifficultyConfig } from '@/data';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import { CombatSystem } from '@/game/systems/CombatSystem';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import {
  BIOME_TRAP_BURST_COLORS,
  scaleTrapForDifficulty,
  type TrapBurstProjectileSpec,
  type TrapBurstRoomState,
  updateActiveTraps,
} from '@/game/systems/TrapSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import { createSampleBoss, createSamplePlayer, createSampleTrap } from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('B2 Wave Length & Spicy Hub Trap Burst Projectiles', () => {
  const normalizeAngle0To2Pi = (rad: number): number => {
    const twoPi = Math.PI * 2;
    return ((rad % twoPi) + twoPi) % twoPi;
  };

  it('aligns B2 sewerWaveLengthPx config with scaled sewer traps and disables trap bursts in relaxed', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const sewerTrapDef = BIOMES_BY_ID.get('seafood_sewers')!.trap;

    expect(relaxed.sewerWaveLengthPx).toBe(DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx);
    expect(spicy.sewerWaveLengthPx).toBe(DUNGEON_DIFFICULTY_CONFIG.spicy.sewerWaveLengthPx);
    expect(relaxed.sewerWaveLengthPx).toBeGreaterThan(0);
    expect(spicy.sewerWaveLengthPx).toBeGreaterThan(relaxed.sewerWaveLengthPx);

    expect(relaxed.trapBurstProjectilesEnabled).toBe(false);
    expect(relaxed.trapBurstDamage).toBe(0);
    expect(relaxed.trapBurstCountEarly).toBe(0);
    expect(relaxed.trapBurstCountLate).toBe(0);
    expect(relaxed.trapBurstSewerCount).toBe(0);
    expect(relaxed.trapBurstSpeedEarly).toBe(0);
    expect(relaxed.trapBurstSpeedLate).toBe(0);
    expect(relaxed.trapBurstSewerSpeed).toBe(0);
    expect(relaxed.trapBurstMaxRoomProjectiles).toBe(0);
    expect(relaxed.trapBurstGlobalCooldownSec).toBe(0);

    expect(spicy.trapBurstProjectilesEnabled).toBe(true);
    expect(spicy.trapBurstDamage).toBeGreaterThan(0);
    expect(spicy.trapBurstCountEarly).toBeGreaterThan(0);
    expect(spicy.trapBurstCountLate).toBe(3);
    expect(spicy.trapBurstCountLate).toBe(spicy.trapBurstCountEarly);
    expect(spicy.trapBurstSewerCount).toBeGreaterThan(0);
    expect(spicy.trapBurstSpeedEarly).toBeGreaterThan(0);
    expect(spicy.trapBurstSpeedLate).toBeGreaterThan(spicy.trapBurstSpeedEarly);
    expect(spicy.trapBurstSewerSpeed).toBeGreaterThan(0);
    expect(spicy.trapBurstMaxRoomProjectiles).toBe(9);
    expect(spicy.trapBurstGlobalCooldownSec).toBeGreaterThan(0);

    const relaxedSewer = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        dirX: 1,
        dirY: 0,
        length: 1000,
        radius: sewerTrapDef.radius,
        halfWidth: sewerTrapDef.radius,
      }),
      relaxed,
    );
    const spicySewer = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        dirX: 1,
        dirY: 0,
        length: 1000,
        radius: sewerTrapDef.radius,
        halfWidth: sewerTrapDef.radius,
      }),
      spicy,
    );
    expect(relaxedSewer.waveLength).toBe(relaxed.sewerWaveLengthPx);
    expect(spicySewer.waveLength).toBe(spicy.sewerWaveLengthPx);

    // Relaxed hub traps (fixed venom_bulb + B2 sewer_stream) must never set pendingBurst and produce 0 burst projectiles
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({ x: 900, y: 900 });
    const relaxedEmitted: TrapBurstProjectileSpec[] = [];

    const relaxedBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    updateActiveTraps([relaxedBulb], {
      dtSec: 0.1,
      layout: hubLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('juicy_jungle')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedBulb.phase).toBe('telegraph');
    expect(relaxedBulb.pendingBurst).not.toBe(true);

    updateActiveTraps([relaxedBulb], {
      dtSec: 0.6,
      layout: hubLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('juicy_jungle')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedBulb.phase).toBe('active');
    expect(relaxedBulb.pendingBurst).not.toBe(true);

    relaxedSewer.phase = 'telegraph';
    relaxedSewer.phaseTimerSec = 0.05;
    const sewerRelaxedLayout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const totalRelaxedTravel = relaxedSewer.length + relaxed.sewerWaveLengthPx;
    updateActiveTraps([relaxedSewer], {
      dtSec: (totalRelaxedTravel * 0.3) / relaxed.sewerWaveSpeedPxPerSec,
      layout: sewerRelaxedLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('seafood_sewers')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedSewer.phase).toBe('active');
    expect(relaxedSewer.pendingBurst).not.toBe(true);

    updateActiveTraps([relaxedSewer], {
      dtSec: (totalRelaxedTravel * 0.35) / relaxed.sewerWaveSpeedPxPerSec,
      layout: sewerRelaxedLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('seafood_sewers')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });

    expect(relaxedEmitted).toHaveLength(0);
  });

  it('pre-determines & locks pendingBurstAngles on telegraph and emits exact WYSIWYG alternating volleys for early/late fixed traps and B2 sewer_stream', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });

    // 1) Early biomes (B1, B3, B4 -> biomeOrder < trapBurstLateMinBiomeOrder)
    for (const biomeOrder of [1, 3, 4]) {
      expect(biomeOrder).toBeLessThan(spicy.trapBurstLateMinBiomeOrder);
      const layout = getDungeonRoomLayout({
        biomeId:
          biomeOrder === 1 ? 'fungal_foyer' : biomeOrder === 3 ? 'juicy_jungle' : 'candy_caverns',
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: [],
      });
      const trap = createSampleTrap({
        mechanic: biomeOrder === 4 ? 'falling_rock' : 'venom_bulb',
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        telegraphSec: 0.5,
        activeSec: 0.8,
      });

      // Step cooldown -> telegraph: must lock pendingBurst & exact angles
      const round0: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      expect(trap.pendingBurstAngles).toHaveLength(spicy.trapBurstCountEarly);
      const lockedAngles0 = [...(trap.pendingBurstAngles ?? [])];
      expect(round0).toHaveLength(0);

      // Step telegraph -> active: must emit along exact locked angles and clear pendingBurst
      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('active');
      expect(trap.pendingBurst).toBe(false);
      expect(round0).toHaveLength(spicy.trapBurstCountEarly);

      // Additional active ticks within the same burst must NOT emit again
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: round0.length,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(round0).toHaveLength(spicy.trapBurstCountEarly);

      const expectedAngles0 = Array.from({ length: spicy.trapBurstCountEarly }, (_, k) =>
        normalizeAngle0To2Pi((k * Math.PI * 2) / spicy.trapBurstCountEarly),
      );
      for (let k = 0; k < round0.length; k += 1) {
        const p = round0[k]!;
        expect(p.damage).toBe(spicy.trapBurstDamage);
        expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[biomeOrder]);
        expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSpeedEarly, 5);
        expect(normalizeAngle0To2Pi(lockedAngles0[k]!)).toBeCloseTo(expectedAngles0[k]!, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedAngles0[k]!),
          5,
        );
      }

      // Cycle to odd round (cycleIndex = 1 -> +Math.PI / count offset)
      trap.phase = 'cooldown';
      trap.phaseTimerSec = 0.05;
      trap.hasFiredBurst = false;
      const round1: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round1.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedAngles1 = [...(trap.pendingBurstAngles ?? [])];

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round1.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(round1).toHaveLength(spicy.trapBurstCountEarly);
      const expectedAngles1 = Array.from({ length: spicy.trapBurstCountEarly }, (_, k) =>
        normalizeAngle0To2Pi(
          Math.PI / spicy.trapBurstCountEarly + (k * Math.PI * 2) / spicy.trapBurstCountEarly,
        ),
      );
      for (let k = 0; k < round1.length; k += 1) {
        const p = round1[k]!;
        expect(normalizeAngle0To2Pi(lockedAngles1[k]!)).toBeCloseTo(expectedAngles1[k]!, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedAngles1[k]!),
          5,
        );
      }
    }

    // 2) Late biomes (B5-B8 -> biomeOrder >= trapBurstLateMinBiomeOrder, unified 3-way with Math.PI / 3 stagger)
    const lateBiomes = [
      { biomeId: 'sizzling_volcano' as const, mechanic: 'lava_geyser' as const },
      { biomeId: 'frostbite_freezer' as const, mechanic: 'ice_spike_zone' as const },
      { biomeId: 'amber_honey_cellar' as const, mechanic: 'boiling_wax_drop' as const },
      { biomeId: 'starlight_royal_kitchen' as const, mechanic: 'starfall_beam' as const },
    ];
    for (const { biomeId, mechanic } of lateBiomes) {
      const biomeOrder = BIOMES_BY_ID.get(biomeId)!.order;
      expect(biomeOrder).toBeGreaterThanOrEqual(spicy.trapBurstLateMinBiomeOrder);
      const layout = getDungeonRoomLayout({
        biomeId,
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: [],
      });
      const trap = createSampleTrap({
        mechanic,
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        telegraphSec: 0.5,
      });

      const evenBurst: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => evenBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedEvenAngles = [...(trap.pendingBurstAngles ?? [])];
      expect(lockedEvenAngles).toHaveLength(spicy.trapBurstCountLate);

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => evenBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(evenBurst).toHaveLength(spicy.trapBurstCountLate);
      expect(trap.pendingBurst).toBe(false);
      for (let k = 0; k < evenBurst.length; k += 1) {
        const p = evenBurst[k]!;
        expect(p.damage).toBe(spicy.trapBurstDamage);
        expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[biomeOrder]);
        expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSpeedLate, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedEvenAngles[k]!),
          5,
        );
        expect(normalizeAngle0To2Pi(lockedEvenAngles[k]!)).toBeCloseTo(
          normalizeAngle0To2Pi((k * Math.PI * 2) / spicy.trapBurstCountLate),
          5,
        );
      }

      // Odd round -> +Math.PI / trapBurstCountLate (+Math.PI / 3) alternating stagger
      trap.phase = 'cooldown';
      trap.phaseTimerSec = 0.05;
      trap.hasFiredBurst = false;
      const oddBurst: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => oddBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedOddAngles = [...(trap.pendingBurstAngles ?? [])];

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => oddBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(oddBurst).toHaveLength(spicy.trapBurstCountLate);
      for (let k = 0; k < oddBurst.length; k += 1) {
        const p = oddBurst[k]!;
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedOddAngles[k]!),
          5,
        );
        expect(normalizeAngle0To2Pi(lockedOddAngles[k]!)).toBeCloseTo(
          normalizeAngle0To2Pi(
            Math.PI / spicy.trapBurstCountLate + (k * Math.PI * 2) / spicy.trapBurstCountLate,
          ),
          5,
        );
      }
    }

    // 3) B2 sewer_stream: locks pendingBurst & ±60° angles on telegraph->active, fires once past 50%, clears pendingBurst
    const sewerLayout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const sewerOrder = BIOMES_BY_ID.get('seafood_sewers')!.order;
    const sewerTrap = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        x: 100,
        y: 420,
        dirX: 1,
        dirY: 0,
        length: 1000,
        phase: 'telegraph',
        phaseTimerSec: 0.05,
      }),
      spicy,
    );
    sewerTrap.phaseTimerSec = 0.05;
    const sewerEmitted: TrapBurstProjectileSpec[] = [];
    const totalTravel = sewerTrap.length + spicy.sewerWaveLengthPx;

    // Advance telegraph->active to 30% progress -> locks pendingBurst & ±60° angles, 0 projectiles yet
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerTrap.phase).toBe('active');
    expect(sewerTrap.pendingBurst).toBe(true);
    expect(sewerTrap.pendingBurstAngles).toHaveLength(spicy.trapBurstSewerCount);
    const lockedSewerAngles = [...(sewerTrap.pendingBurstAngles ?? [])].sort((a, b) => a - b);
    expect(lockedSewerAngles[0]).toBeCloseTo(-Math.PI / 3, 5);
    expect(lockedSewerAngles[1]).toBeCloseTo(Math.PI / 3, 5);
    expect(sewerEmitted).toHaveLength(0);

    // Cross 50% progress -> emits exactly trapBurstSewerCount (2) projectiles along locked angles and clears pendingBurst
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.25) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);
    expect(sewerTrap.waveBurstFired).toBe(true);
    expect(sewerTrap.pendingBurst).toBe(false);
    const sewerAngles = sewerEmitted.map((p) => Math.atan2(p.vy, p.vx)).sort((a, b) => a - b);
    expect(sewerAngles[0]).toBeCloseTo(lockedSewerAngles[0]!, 5);
    expect(sewerAngles[1]).toBeCloseTo(lockedSewerAngles[1]!, 5);
    for (const p of sewerEmitted) {
      expect(p.damage).toBe(spicy.trapBurstDamage);
      expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[sewerOrder]);
      expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSewerSpeed, 5);
    }

    // Continue stepping to 85% and then past 100% -> must NEVER fire a second time in the same pass
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: sewerEmitted.length,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);

    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: sewerEmitted.length,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerTrap.phase).toBe('cooldown');
    expect(sewerTrap.waveBurstFired).toBe(false);
    expect(sewerTrap.pendingBurst).toBe(false);
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);
  });

  it('enforces room-level trapBurstGlobalCooldownSec across hub traps and resumes emission after cooldown expires', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });
    const volcanoOrder = BIOMES_BY_ID.get('sizzling_volcano')!.order;
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });

    const trapA = createSampleTrap({
      id: 'trap_cd_a',
      mechanic: 'lava_geyser',
      x: 320,
      y: 260,
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const trapB = createSampleTrap({
      id: 'trap_cd_b',
      mechanic: 'lava_geyser',
      x: 620,
      y: 360,
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const trapC = createSampleTrap({
      id: 'trap_cd_c',
      mechanic: 'lava_geyser',
      x: 480,
      y: 520,
      phase: 'cooldown',
      phaseTimerSec: spicy.trapBurstGlobalCooldownSec + 0.3,
      telegraphSec: 0.5,
    });
    const burstState: TrapBurstRoomState = { trapBurstCooldownSec: 0 };
    const emitted: TrapBurstProjectileSpec[] = [];

    // Both trapA & trapB enter telegraph simultaneously -> only trapA gets pendingBurst, trapB is throttled
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapA.phase).toBe('telegraph');
    expect(trapB.phase).toBe('telegraph');
    expect(trapA.pendingBurst).toBe(true);
    expect(trapB.pendingBurst).toBe(false);
    expect(burstState.trapBurstCooldownSec).toBeCloseTo(spicy.trapBurstGlobalCooldownSec, 5);

    // Both enter active -> only trapA emits (exact trapBurstCountLate), trapB emits 0
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.55,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapA.phase).toBe('active');
    expect(trapB.phase).toBe('active');
    expect(emitted).toHaveLength(spicy.trapBurstCountLate);

    // Advance past remaining global cooldown so trapC enters telegraph after cooldown hits 0
    const remainingForC = trapC.phaseTimerSec + 0.05;
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: remainingForC,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapC.phase).toBe('telegraph');
    expect(trapC.pendingBurst).toBe(true);

    // trapC enters active -> resumes emitting projectiles
    const beforeC = emitted.length;
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.55,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(emitted.length - beforeC).toBe(spicy.trapBurstCountLate);
  });

  it('suppresses trap burst projectiles in side rooms, during active Boss fights, and strictly honors trapBurstMaxRoomProjectiles cap', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });
    const volcanoOrder = BIOMES_BY_ID.get('sizzling_volcano')!.order;
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });

    // 1) Side room (isHubRoom === false) -> pendingBurst false & 0 emitted
    const sideTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const sideEmitted: TrapBurstProjectileSpec[] = [];
    const sideLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'treasure',
      exitSpecs: [],
    });
    updateActiveTraps([sideTrap], {
      dtSec: 0.1,
      layout: sideLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: false,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sideEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sideTrap.pendingBurst).toBe(false);
    updateActiveTraps([sideTrap], {
      dtSec: 0.6,
      layout: sideLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: false,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sideEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sideEmitted).toHaveLength(0);

    // 2) Active Boss alive (hasActiveBoss === true) -> pendingBurst false & 0 emitted
    const bossTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const bossEmitted: TrapBurstProjectileSpec[] = [];
    updateActiveTraps([bossTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: true,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => bossEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(bossTrap.pendingBurst).toBe(false);
    updateActiveTraps([bossTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: true,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => bossEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(bossEmitted).toHaveLength(0);

    // 3) Soft cap at exact limit -> pendingBurst false & 0 emitted
    const capTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const fullCapEmitted: TrapBurstProjectileSpec[] = [];
    updateActiveTraps([capTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles,
      emitTrapProjectile: (spec) => fullCapEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(capTrap.pendingBurst).toBe(false);
    updateActiveTraps([capTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles,
      emitTrapProjectile: (spec) => fullCapEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(fullCapEmitted).toHaveLength(0);

    // 4) Soft cap partial quota (2 slots left) -> emits strictly 2 total
    const partialQuota = 2;
    const partialEmitted: TrapBurstProjectileSpec[] = [];
    const partialTrap = createSampleTrap({
      id: 'trap_cap_1',
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    updateActiveTraps([partialTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles - partialQuota,
      emitTrapProjectile: (spec) => partialEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(partialTrap.pendingBurst).toBe(true);
    updateActiveTraps([partialTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles - partialQuota,
      emitTrapProjectile: (spec) => partialEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(partialEmitted).toHaveLength(partialQuota);

    // 5) Live CombatSystem.stepCombat integration: hub emits via cooldown->telegraph->active, living Boss suppresses
    const stats = computeEffectiveStats({});
    const jungleHub = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const combatHub = new CombatSystem();
    combatHub.setDifficulty('spicy');
    combatHub.syncPlayerStats(stats);
    const hubBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      x: 500,
      y: 500,
      phase: 'cooldown',
      phaseTimerSec: 0.01,
      telegraphSec: 0.02,
    });
    combatHub.traps.push(hubBulb);
    combatHub.stepCombat({
      dtSec: 0.016,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(hubBulb.phase).toBe('telegraph');
    expect(hubBulb.pendingBurst).toBe(true);

    combatHub.stepCombat({
      dtSec: 0.03,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(combatHub.enemyProjectiles).toHaveLength(spicy.trapBurstCountEarly);
    expect(combatHub.enemyProjectiles[0]?.damage).toBe(spicy.trapBurstDamage);

    // Same setup with an active living Boss suppresses trap burst
    const combatBoss = new CombatSystem();
    combatBoss.setDifficulty('spicy');
    combatBoss.syncPlayerStats(stats);
    const livingBoss = createSampleBoss('boss_mushroom_king');
    livingBoss.bossSkillPhase = 'idle';
    livingBoss.bossSkillTimerSec = 10;
    combatBoss.enemies.push(livingBoss);
    const bossBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      x: 500,
      y: 500,
      phase: 'cooldown',
      phaseTimerSec: 0.01,
      telegraphSec: 0.02,
    });
    combatBoss.traps.push(bossBulb);
    combatBoss.stepCombat({
      dtSec: 0.016,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(bossBulb.pendingBurst).toBe(false);
    combatBoss.stepCombat({
      dtSec: 0.03,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(combatBoss.enemyProjectiles).toHaveLength(0);
  });
});
