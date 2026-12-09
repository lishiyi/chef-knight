import { DUNGEON_DIFFICULTY_CONFIG, type DungeonDifficultyConfig, type TrapMechanic } from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { CombatStepCallbacks } from './CombatSystem';
import { distancePointToRect, type PlayerSpatialState } from './MovementSystem';

const SEWER_STREAM_PUSH_SPEED = 145;

/** Safe entry buffer before the first staggered hub trap begins telegraphing. */
export const TRAP_ENTRY_SAFE_BUFFER_SEC = 1.1;

/** Computes the active visible & colliding segment [segStart, segEnd] along a `sewer_stream` track. */
export function getSewerWaveSegment(
  trap: Pick<ActiveTrapEntity, 'length' | 'waveHeadDist' | 'waveLength'>,
  fallbackWaveLengthPx = DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx,
): {
  readonly segStart: number;
  readonly segEnd: number;
  readonly waveHeadDist: number;
  readonly waveLength: number;
} {
  const waveLength = trap.waveLength ?? fallbackWaveLengthPx;
  const waveHeadDist = trap.waveHeadDist ?? 0;
  const segStart = Math.max(0, waveHeadDist - waveLength);
  const segEnd = Math.min(trap.length, waveHeadDist);
  return { segStart, segEnd, waveHeadDist, waveLength };
}

export interface TrapStepContext {
  readonly dtSec: number;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly godMode: boolean;
  readonly difficultyConfig?: DungeonDifficultyConfig;
  readonly callbacks: CombatStepCallbacks;
  readonly rng: () => number;
  readonly damagePlayer: (amount: number) => boolean;
  readonly applyPlayerTrapSlow: (durationSec: number) => void;
}

export interface TrapMechanicHandler {
  /** Whether this hazard picks a fresh walkable target near the player when entering telegraph. */
  readonly relocatesOnTelegraph: boolean;
  readonly telegraphDistMin?: number;
  readonly telegraphDistRange?: number;
  /** Runs each tick while `trap.phase === 'active'`. Returns true if the player was defeated. */
  readonly onActiveTick: (trap: ActiveTrapEntity, ctx: TrapStepContext) => boolean;
}

const noopHandler: TrapMechanicHandler = {
  relocatesOnTelegraph: false,
  onActiveTick: () => false,
};

/**
 * Compile-time exhaustive registry mapping every TrapMechanic to its runtime behavior.
 * Adding a new biome TrapMechanic in src/data/stages.ts triggers a TypeScript error here
 * until its handler is wired in.
 */
export const TRAP_MECHANIC_HANDLERS: Readonly<Record<TrapMechanic, TrapMechanicHandler>> = {
  none: noopHandler,
  carnivorous_ambush: noopHandler,

  sewer_stream: {
    relocatesOnTelegraph: false,
    onActiveTick(trap, ctx) {
      const { player, dtSec, callbacks, damagePlayer, difficultyConfig } = ctx;
      const waveLen =
        difficultyConfig?.sewerWaveLengthPx ??
        trap.waveLength ??
        DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx;
      const waveSpd =
        difficultyConfig?.sewerWaveSpeedPxPerSec ??
        trap.waveSpeed ??
        DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveSpeedPxPerSec;
      trap.waveLength = waveLen;
      trap.waveSpeed = waveSpd;

      const nextHead = (trap.waveHeadDist ?? 0) + waveSpd * dtSec;
      trap.waveHeadDist = nextHead;
      const totalTravel = trap.length + waveLen;
      trap.phaseTimerSec = Math.max(0, (totalTravel - nextHead) / Math.max(1, waveSpd));

      const segStart = Math.max(0, nextHead - waveLen);
      const segEnd = Math.min(trap.length, nextHead);
      if (segEnd > segStart) {
        const relX = player.x - trap.x;
        const relY = player.y - trap.y;
        const along = relX * trap.dirX + relY * trap.dirY;
        const perp = Math.abs(relX * -trap.dirY + relY * trap.dirX);
        if (
          along >= segStart - player.radius * 0.4 &&
          along <= segEnd + player.radius * 0.4 &&
          perp <= trap.halfWidth + player.radius * 0.45
        ) {
          callbacks.onTrapPushPlayer?.(
            trap.dirX * SEWER_STREAM_PUSH_SPEED * dtSec,
            trap.dirY * SEWER_STREAM_PUSH_SPEED * dtSec,
          );
          if (trap.damage > 0 && damagePlayer(trap.damage)) {
            return true;
          }
        }
      }
      return false;
    },
  },

  venom_bulb: {
    relocatesOnTelegraph: false,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer } = ctx;
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('kill_splash', trap.x);
        callbacks.onCameraShake(4.0, 0.16);
        callbacks.onShockwave?.({
          x: trap.x,
          y: trap.y,
          radius: trap.radius * 1.15,
          color: '#a3e635',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#84cc16',
          count: 14,
          speed: 195,
          size: 5.5,
          lifeSec: 0.44,
          shape: 'circle',
        });
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#e879f9',
          count: 10,
          speed: 175,
          size: 5,
          lifeSec: 0.4,
          shape: 'spark',
        });
        if (trap.damage > 0) {
          const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
          if (dist <= trap.radius + player.radius * 0.45) {
            return damagePlayer(trap.damage);
          }
        }
      }
      return false;
    },
  },

  falling_rock: {
    relocatesOnTelegraph: true,
    telegraphDistMin: 70,
    telegraphDistRange: 210,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer } = ctx;
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('hammer');
        callbacks.onCameraShake(5.4, 0.22);
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#f472b6',
          count: 20,
          speed: 215,
          size: 6,
          lifeSec: 0.48,
          shape: 'spark',
        });
        if (trap.damage > 0) {
          const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
          if (dist <= trap.radius + player.radius * 0.5) {
            return damagePlayer(trap.damage);
          }
        }
      }
      return false;
    },
  },

  lava_geyser: {
    relocatesOnTelegraph: true,
    telegraphDistMin: 85,
    telegraphDistRange: 220,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer } = ctx;
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('hammer', trap.x);
        callbacks.onCameraShake(4.4, 0.18);
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#f97316',
          count: 18,
          speed: 200,
          size: 5.5,
          lifeSec: 0.46,
          shape: 'spark',
        });
      }
      if (trap.damage > 0) {
        const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
        if (dist <= trap.radius + player.radius * 0.45) {
          return damagePlayer(trap.damage);
        }
      }
      return false;
    },
  },

  ice_spike_zone: {
    relocatesOnTelegraph: true,
    telegraphDistMin: 70,
    telegraphDistRange: 210,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer } = ctx;
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('crit', trap.x);
        callbacks.onCameraShake(3.8, 0.16);
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#7dd3fc',
          count: 16,
          speed: 190,
          size: 5,
          lifeSec: 0.42,
          shape: 'spark',
        });
      }
      if (trap.damage > 0) {
        const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
        if (dist <= trap.radius + player.radius * 0.45) {
          return damagePlayer(trap.damage);
        }
      }
      return false;
    },
  },

  boiling_wax_drop: {
    relocatesOnTelegraph: true,
    telegraphDistMin: 70,
    telegraphDistRange: 210,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer, applyPlayerTrapSlow } = ctx;
      let defeated = false;
      const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('kill_splash', trap.x);
        callbacks.onCameraShake(3.6, 0.16);
        callbacks.onShockwave?.({
          x: trap.x,
          y: trap.y,
          radius: trap.radius * 1.15,
          color: '#fbbf24',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#fbbf24',
          count: 18,
          speed: 185,
          size: 5.5,
          lifeSec: 0.44,
          shape: 'circle',
        });
        if (trap.damage > 0 && dist <= trap.radius + player.radius * 0.45) {
          if (damagePlayer(trap.damage)) {
            defeated = true;
          }
        }
      }
      if (dist <= trap.radius + player.radius * 0.4) {
        applyPlayerTrapSlow(0.16);
      }
      return defeated;
    },
  },

  starfall_beam: {
    relocatesOnTelegraph: true,
    telegraphDistMin: 70,
    telegraphDistRange: 210,
    onActiveTick(trap, ctx) {
      const { player, callbacks, damagePlayer } = ctx;
      if (!trap.hasFiredBurst) {
        trap.hasFiredBurst = true;
        callbacks.onPlaySfx('crit', trap.x);
        callbacks.onCameraShake(4.2, 0.18);
        callbacks.onShockwave?.({
          x: trap.x,
          y: trap.y,
          radius: trap.radius * 1.25,
          color: '#c084fc',
          durationSec: 0.34,
        });
        callbacks.onParticles?.({
          x: trap.x,
          y: trap.y,
          color: '#fde047',
          count: 20,
          speed: 210,
          size: 5,
          lifeSec: 0.46,
          shape: 'spark',
        });
      }
      if (trap.damage > 0) {
        const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
        if (dist <= trap.radius + player.radius * 0.42) {
          return damagePlayer(trap.damage);
        }
      }
      return false;
    },
  },
};

/**
 * Scales a trap entity's stored geometry, wave kinematics, and telegraph duration once on spawn/init so
 * hitbox checks and DungeonTrapsRenderer telegraphs stay 1:1 with zero per-frame allocations.
 */
export function scaleTrapForDifficulty(
  trap: ActiveTrapEntity,
  config: DungeonDifficultyConfig,
): ActiveTrapEntity {
  const needsSewerWaveSync =
    trap.mechanic === 'sewer_stream' &&
    (trap.waveLength !== config.sewerWaveLengthPx ||
      trap.waveSpeed !== config.sewerWaveSpeedPxPerSec ||
      trap.waveHeadDist === undefined);
  if (
    !needsSewerWaveSync &&
    config.trapRadiusMult === 1 &&
    config.trapTelegraphMult === 1 &&
    config.trapCooldownMult === 1
  ) {
    return trap;
  }
  const scaledRadius = trap.radius * config.trapRadiusMult;
  const scaledHalfWidth = trap.halfWidth * config.trapRadiusMult;
  const scaledTelegraphSec =
    trap.telegraphSec > 0
      ? Math.max(config.trapTelegraphMinSec, trap.telegraphSec * config.trapTelegraphMult)
      : trap.telegraphSec;
  const telegraphDelta = trap.telegraphSec - scaledTelegraphSec;
  const scaledIntervalSec = Math.max(0, trap.intervalSec - telegraphDelta);
  const scaledPhaseTimerSec =
    trap.phase === 'cooldown'
      ? config.trapCooldownMult === 1
        ? trap.phaseTimerSec
        : Math.max(config.trapCooldownMinSec, trap.phaseTimerSec * config.trapCooldownMult)
      : trap.phase === 'telegraph'
        ? config.trapTelegraphMult === 1
          ? trap.phaseTimerSec
          : scaledTelegraphSec
        : trap.phaseTimerSec;

  return {
    ...trap,
    radius: scaledRadius,
    halfWidth: scaledHalfWidth,
    telegraphSec: scaledTelegraphSec,
    intervalSec: scaledIntervalSec,
    phaseTimerSec: scaledPhaseTimerSec,
    ...(trap.mechanic === 'sewer_stream'
      ? {
          waveHeadDist: trap.waveHeadDist ?? 0,
          waveLength: config.sewerWaveLengthPx,
          waveSpeed: config.sewerWaveSpeedPxPerSec,
        }
      : {}),
  };
}

/**
 * Applies difficulty scaling in-place across a spawned hub layer's trap list,
 * and uniformly staggers initial cooldown phases when `config.trapStaggeredPhase` is enabled.
 */
export function applyDifficultyToTraps(
  traps: ActiveTrapEntity[],
  config: DungeonDifficultyConfig,
): void {
  for (let i = 0; i < traps.length; i += 1) {
    traps[i] = scaleTrapForDifficulty(traps[i]!, config);
  }

  if (config.trapStaggeredPhase && traps.length > 1) {
    const cooldownTraps = traps.filter((t) => t.phase === 'cooldown');
    const count = cooldownTraps.length;
    if (count > 1) {
      for (let i = 0; i < count; i += 1) {
        const t = cooldownTraps[i]!;
        const baseCooldown = Math.max(1.2, t.intervalSec - t.telegraphSec - t.activeSec);
        const effectiveCooldown =
          config.trapCooldownMult === 1
            ? baseCooldown
            : Math.max(config.trapCooldownMinSec, baseCooldown * config.trapCooldownMult);
        const cycleSec = effectiveCooldown + t.telegraphSec + t.activeSec;
        t.phaseTimerSec = TRAP_ENTRY_SAFE_BUFFER_SEC + (i / count) * cycleSec;
      }
    }
  }
}

/**
 * Steps all active dungeon environmental traps via the exhaustive TRAP_MECHANIC_HANDLERS registry.
 */
export function updateActiveTraps(
  traps: readonly ActiveTrapEntity[],
  ctx: TrapStepContext,
): boolean {
  let defeated = false;
  const { dtSec, layout, player, rng, difficultyConfig } = ctx;
  const cooldownMult = difficultyConfig?.trapCooldownMult ?? 1;
  const cooldownMinSec = difficultyConfig?.trapCooldownMinSec ?? 0.5;

  for (const trap of traps) {
    if (trap.mechanic === 'none' || trap.mechanic === 'carnivorous_ambush') {
      continue;
    }
    const handler = TRAP_MECHANIC_HANDLERS[trap.mechanic];

    // Sewer rolling surge waves drive active completion from waveHeadDist rather than a fixed activeSec timer.
    const isActiveSewerWave = trap.mechanic === 'sewer_stream' && trap.phase === 'active';
    if (!isActiveSewerWave) {
      trap.phaseTimerSec -= dtSec;
    }

    if (trap.phase === 'cooldown' && trap.phaseTimerSec <= 0) {
      trap.phase = 'telegraph';
      trap.phaseTimerSec = trap.telegraphSec;
      trap.hasFiredBurst = false;

      if (handler.relocatesOnTelegraph) {
        const pad = trap.radius + 16;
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
        const distMin = handler.telegraphDistMin ?? 70;
        const distRange = handler.telegraphDistRange ?? 210;
        let chosenX: number | null = null;
        let chosenY: number | null = null;
        let fallbackX = trap.x;
        let fallbackY = trap.y;
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const offsetAngle = rng() * Math.PI * 2;
          const offsetDist = distMin + rng() * distRange;
          const candX = Math.max(
            minX,
            Math.min(maxX, player.x + Math.cos(offsetAngle) * offsetDist),
          );
          const candY = Math.max(
            minY,
            Math.min(maxY, player.y + Math.sin(offsetAngle) * offsetDist),
          );
          if (attempt === 0) {
            fallbackX = candX;
            fallbackY = candY;
          }
          const clearOfDoors = (layout.roomExits ?? []).every(
            (door) => distancePointToRect(candX, candY, door) >= trap.radius + 48,
          );
          const clearOfOtherTraps = traps.every(
            (other) =>
              other === trap ||
              Math.hypot(candX - other.x, candY - other.y) >= trap.radius + other.radius + 20,
          );
          if (clearOfDoors && clearOfOtherTraps) {
            chosenX = candX;
            chosenY = candY;
            break;
          }
        }
        trap.x = chosenX ?? fallbackX;
        trap.y = chosenY ?? fallbackY;
      }
    } else if (trap.phase === 'telegraph' && trap.phaseTimerSec <= 0) {
      trap.phase = 'active';
      if (trap.mechanic === 'sewer_stream') {
        const waveLen =
          difficultyConfig?.sewerWaveLengthPx ??
          trap.waveLength ??
          DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx;
        const waveSpd =
          difficultyConfig?.sewerWaveSpeedPxPerSec ??
          trap.waveSpeed ??
          DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveSpeedPxPerSec;
        trap.waveLength = waveLen;
        trap.waveSpeed = waveSpd;
        trap.waveHeadDist = 0;
        trap.phaseTimerSec = (trap.length + waveLen) / Math.max(1, waveSpd);
      } else {
        trap.phaseTimerSec = trap.activeSec;
      }
    } else if (trap.phase === 'active' && !isActiveSewerWave && trap.phaseTimerSec <= 0) {
      trap.phase = 'cooldown';
      const baseCooldown = Math.max(1.2, trap.intervalSec - trap.telegraphSec - trap.activeSec);
      trap.phaseTimerSec =
        cooldownMult === 1 ? baseCooldown : Math.max(cooldownMinSec, baseCooldown * cooldownMult);
    }

    if (trap.phase !== 'active') {
      continue;
    }

    if (handler.onActiveTick(trap, ctx)) {
      defeated = true;
    }

    if (trap.mechanic === 'sewer_stream' && trap.phase === 'active') {
      const waveLen =
        trap.waveLength ??
        difficultyConfig?.sewerWaveLengthPx ??
        DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx;
      if ((trap.waveHeadDist ?? 0) >= trap.length + waveLen - 1e-6) {
        trap.phase = 'cooldown';
        trap.waveHeadDist = 0;
        const baseCooldown = Math.max(1.2, trap.intervalSec - trap.telegraphSec - trap.activeSec);
        trap.phaseTimerSec =
          cooldownMult === 1 ? baseCooldown : Math.max(cooldownMinSec, baseCooldown * cooldownMult);
      }
    }
  }

  return defeated;
}
