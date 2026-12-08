import type { DungeonDifficultyConfig, TrapMechanic } from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { CombatStepCallbacks } from './CombatSystem';
import type { PlayerSpatialState } from './MovementSystem';

const SEWER_STREAM_PUSH_SPEED = 145;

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
      const { player, dtSec, callbacks, damagePlayer } = ctx;
      const relX = player.x - trap.x;
      const relY = player.y - trap.y;
      const along = relX * trap.dirX + relY * trap.dirY;
      const perp = Math.abs(relX * -trap.dirY + relY * trap.dirX);
      if (
        along >= -player.radius * 0.4 &&
        along <= trap.length + player.radius * 0.4 &&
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
 * Scales a trap entity's stored geometry and telegraph duration once on spawn/init so
 * hitbox checks and DungeonTrapsRenderer telegraphs stay 1:1 with zero per-frame allocations.
 */
export function scaleTrapForDifficulty(
  trap: ActiveTrapEntity,
  config: DungeonDifficultyConfig,
): ActiveTrapEntity {
  if (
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
      ? Math.max(config.trapCooldownMinSec, trap.phaseTimerSec * config.trapCooldownMult)
      : trap.phase === 'telegraph'
        ? scaledTelegraphSec
        : trap.phaseTimerSec;

  return {
    ...trap,
    radius: scaledRadius,
    halfWidth: scaledHalfWidth,
    telegraphSec: scaledTelegraphSec,
    intervalSec: scaledIntervalSec,
    phaseTimerSec: scaledPhaseTimerSec,
  };
}

/**
 * Applies difficulty scaling in-place across a spawned layer's trap list.
 * No-op when all trap multipliers are 1.0 (relaxed parity).
 */
export function applyDifficultyToTraps(
  traps: ActiveTrapEntity[],
  config: DungeonDifficultyConfig,
): void {
  if (
    config.trapRadiusMult === 1 &&
    config.trapTelegraphMult === 1 &&
    config.trapCooldownMult === 1
  ) {
    return;
  }
  for (let i = 0; i < traps.length; i += 1) {
    traps[i] = scaleTrapForDifficulty(traps[i]!, config);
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

    trap.phaseTimerSec -= dtSec;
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
        const offsetAngle = rng() * Math.PI * 2;
        const distMin = handler.telegraphDistMin ?? 70;
        const distRange = handler.telegraphDistRange ?? 210;
        const offsetDist = distMin + rng() * distRange;
        const candX = player.x + Math.cos(offsetAngle) * offsetDist;
        const candY = player.y + Math.sin(offsetAngle) * offsetDist;
        trap.x = Math.max(minX, Math.min(maxX, candX));
        trap.y = Math.max(minY, Math.min(maxY, candY));
      }
    } else if (trap.phase === 'telegraph' && trap.phaseTimerSec <= 0) {
      trap.phase = 'active';
      trap.phaseTimerSec = trap.activeSec;
    } else if (trap.phase === 'active' && trap.phaseTimerSec <= 0) {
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
  }

  return defeated;
}
