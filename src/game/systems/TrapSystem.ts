import {
  BIOMES_BY_ID,
  DUNGEON_DIFFICULTY_CONFIG,
  type DungeonDifficultyConfig,
  type TrapMechanic,
} from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import { getTrapSfxKind, resolveTrapSfxMaterial } from '@/game/core/SoundManager';
import type { CombatStepCallbacks } from './CombatSystem';
import { distancePointToRect, type PlayerSpatialState } from './MovementSystem';

const SEWER_STREAM_PUSH_SPEED = 145;
const TRAP_BURST_PROJECTILE_RADIUS = 8;
const TRAP_BURST_PROJECTILE_LIFETIME_SEC = 3.2;
const SEWER_BURST_ANGLE_OFFSET_RAD = Math.PI / 3;

/** High-contrast biome-themed colors for spicy hub trap burst projectiles (indexed by BiomeDef.order 1–8). */
export const BIOME_TRAP_BURST_COLORS: Readonly<Record<number, string>> = {
  1: '#c084fc', // B1 菌菇紫
  2: '#22d3ee', // B2 海鲜青蓝
  3: '#a3e635', // B3 丛林毒绿
  4: '#f472b6', // B4 糖果粉
  5: '#fb923c', // B5 熔炉炽橙
  6: '#38bdf8', // B6 冰窖冰蓝
  7: '#facc15', // B7 蜜酒金黄
  8: '#a855f7', // B8 星辉星紫
};

export function getTrapBurstProjectileColor(biomeOrder: number, fallbackColor: string): string {
  return BIOME_TRAP_BURST_COLORS[biomeOrder] ?? fallbackColor;
}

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

export interface TrapBurstProjectileSpec {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly damage: number;
  readonly color: string;
  readonly remainingSec: number;
}

export interface TrapBurstRoomState {
  trapBurstCooldownSec: number;
}

export interface TrapStepContext {
  readonly dtSec: number;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly godMode: boolean;
  readonly difficultyConfig?: DungeonDifficultyConfig;
  readonly biomeOrder?: number;
  readonly isHubRoom?: boolean;
  readonly hasActiveBoss?: boolean;
  readonly currentEnemyProjectileCount?: number;
  readonly getEnemyProjectileCount?: () => number;
  readonly trapBurstState?: TrapBurstRoomState;
  readonly emitTrapProjectile?: (spec: TrapBurstProjectileSpec) => void;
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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
        callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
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

function resolveBiomeOrder(ctx: TrapStepContext): number {
  if (ctx.biomeOrder !== undefined) {
    return ctx.biomeOrder;
  }
  if (ctx.layout.biomeId) {
    return BIOMES_BY_ID.get(ctx.layout.biomeId)?.order ?? 1;
  }
  return 1;
}

function clearPendingBurst(trap: ActiveTrapEntity): void {
  trap.pendingBurst = false;
  if (trap.pendingBurstAngles) {
    trap.pendingBurstAngles.length = 0;
  }
}

function getCurrentEnemyProjectileCount(ctx: TrapStepContext, spawnedInStep: number): number {
  return ctx.getEnemyProjectileCount
    ? ctx.getEnemyProjectileCount()
    : (ctx.currentEnemyProjectileCount ?? 0) + spawnedInStep;
}

function canScheduleTrapBurst(
  ctx: TrapStepContext,
  burstState: TrapBurstRoomState,
  spawnedInStep: number,
): boolean {
  const config = ctx.difficultyConfig;
  if (
    !config?.trapBurstProjectilesEnabled ||
    !ctx.isHubRoom ||
    ctx.hasActiveBoss ||
    burstState.trapBurstCooldownSec > 0 ||
    config.trapBurstDamage <= 0 ||
    config.trapBurstMaxRoomProjectiles <= 0
  ) {
    return false;
  }
  return getCurrentEnemyProjectileCount(ctx, spawnedInStep) < config.trapBurstMaxRoomProjectiles;
}

function computeTrapBurstRemainingQuota(ctx: TrapStepContext, spawnedInStep: number): number {
  const config = ctx.difficultyConfig;
  if (
    !config?.trapBurstProjectilesEnabled ||
    !ctx.isHubRoom ||
    ctx.hasActiveBoss ||
    !ctx.emitTrapProjectile ||
    config.trapBurstDamage <= 0 ||
    config.trapBurstMaxRoomProjectiles <= 0
  ) {
    return 0;
  }
  const currentCount = getCurrentEnemyProjectileCount(ctx, spawnedInStep);
  return Math.max(0, config.trapBurstMaxRoomProjectiles - currentCount);
}

function scheduleFixedTrapBurst(
  trap: ActiveTrapEntity,
  ctx: TrapStepContext,
  burstState: TrapBurstRoomState,
  spawnedInStep: number,
): void {
  const config = ctx.difficultyConfig;
  if (!config || !canScheduleTrapBurst(ctx, burstState, spawnedInStep)) {
    clearPendingBurst(trap);
    return;
  }

  const biomeOrder = resolveBiomeOrder(ctx);
  const isLate = biomeOrder >= config.trapBurstLateMinBiomeOrder;
  const desiredCount = isLate ? config.trapBurstCountLate : config.trapBurstCountEarly;
  const speed = isLate ? config.trapBurstSpeedLate : config.trapBurstSpeedEarly;
  if (desiredCount <= 0 || speed <= 0) {
    clearPendingBurst(trap);
    return;
  }

  const cycleIndex = trap.burstCycleCount ?? 0;
  const isOddCycle = cycleIndex % 2 === 1;
  const startAngle = isOddCycle ? Math.PI / desiredCount : 0;
  const angles = trap.pendingBurstAngles ?? [];
  angles.length = desiredCount;
  for (let k = 0; k < desiredCount; k += 1) {
    angles[k] = startAngle + (k * Math.PI * 2) / desiredCount;
  }
  trap.pendingBurstAngles = angles;
  trap.pendingBurst = true;
  burstState.trapBurstCooldownSec = config.trapBurstGlobalCooldownSec;
}

function scheduleSewerMidpointBurst(
  trap: ActiveTrapEntity,
  ctx: TrapStepContext,
  burstState: TrapBurstRoomState,
  spawnedInStep: number,
): void {
  const config = ctx.difficultyConfig;
  if (!config || !canScheduleTrapBurst(ctx, burstState, spawnedInStep)) {
    clearPendingBurst(trap);
    return;
  }

  const desiredCount = config.trapBurstSewerCount;
  const speed = config.trapBurstSewerSpeed;
  if (desiredCount <= 0 || speed <= 0) {
    clearPendingBurst(trap);
    return;
  }

  const flowAngle = Math.atan2(trap.dirY, trap.dirX);
  const angles = trap.pendingBurstAngles ?? [];
  angles.length = desiredCount;
  for (let k = 0; k < desiredCount; k += 1) {
    const offset =
      desiredCount === 1
        ? 0
        : -SEWER_BURST_ANGLE_OFFSET_RAD +
          (2 * SEWER_BURST_ANGLE_OFFSET_RAD * k) / (desiredCount - 1);
    angles[k] = flowAngle + offset;
  }
  trap.pendingBurstAngles = angles;
  trap.pendingBurst = true;
  burstState.trapBurstCooldownSec = config.trapBurstGlobalCooldownSec;
}

function emitFixedTrapBurst(
  trap: ActiveTrapEntity,
  ctx: TrapStepContext,
  spawnedRef: { count: number },
): void {
  if (trap.pendingBurst !== true || !trap.pendingBurstAngles?.length) return;
  const config = ctx.difficultyConfig;
  const emit = ctx.emitTrapProjectile;
  if (!config || !emit) return;
  const remainingQuota = computeTrapBurstRemainingQuota(ctx, spawnedRef.count);
  if (remainingQuota <= 0) return;

  const biomeOrder = resolveBiomeOrder(ctx);
  const isLate = biomeOrder >= config.trapBurstLateMinBiomeOrder;
  const speed = isLate ? config.trapBurstSpeedLate : config.trapBurstSpeedEarly;
  if (speed <= 0) return;

  const angles = trap.pendingBurstAngles;
  const color = getTrapBurstProjectileColor(biomeOrder, trap.color);
  const emitCount = Math.min(angles.length, remainingQuota);

  for (let k = 0; k < emitCount; k += 1) {
    const angle = angles[k]!;
    emit({
      x: trap.x,
      y: trap.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: TRAP_BURST_PROJECTILE_RADIUS,
      damage: config.trapBurstDamage,
      color,
      remainingSec: TRAP_BURST_PROJECTILE_LIFETIME_SEC,
    });
    spawnedRef.count += 1;
  }
  if (emitCount > 0) {
    trap.burstCycleCount = (trap.burstCycleCount ?? 0) + 1;
  }
}

function emitSewerMidpointBurst(
  trap: ActiveTrapEntity,
  waveCenterDist: number,
  ctx: TrapStepContext,
  spawnedRef: { count: number },
): void {
  if (trap.pendingBurst !== true || !trap.pendingBurstAngles?.length) return;
  const config = ctx.difficultyConfig;
  const emit = ctx.emitTrapProjectile;
  if (!config || !emit) return;
  const remainingQuota = computeTrapBurstRemainingQuota(ctx, spawnedRef.count);
  if (remainingQuota <= 0) return;

  const speed = config.trapBurstSewerSpeed;
  if (speed <= 0) return;

  const biomeOrder = resolveBiomeOrder(ctx);
  const color = getTrapBurstProjectileColor(biomeOrder, trap.color);
  const emitDist = Math.max(0, Math.min(trap.length, waveCenterDist));
  const originX = trap.x + trap.dirX * emitDist;
  const originY = trap.y + trap.dirY * emitDist;
  const angles = trap.pendingBurstAngles;
  const emitCount = Math.min(angles.length, remainingQuota);

  for (let k = 0; k < emitCount; k += 1) {
    const angle = angles[k]!;
    emit({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: TRAP_BURST_PROJECTILE_RADIUS,
      damage: config.trapBurstDamage,
      color,
      remainingSec: TRAP_BURST_PROJECTILE_LIFETIME_SEC,
    });
    spawnedRef.count += 1;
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
  const spawnedInStep = { count: 0 };
  const burstState: TrapBurstRoomState = ctx.trapBurstState ?? { trapBurstCooldownSec: 0 };
  if (burstState.trapBurstCooldownSec > 0) {
    burstState.trapBurstCooldownSec = Math.max(0, burstState.trapBurstCooldownSec - dtSec);
  }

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

      if (trap.mechanic === 'sewer_stream') {
        clearPendingBurst(trap);
      } else {
        scheduleFixedTrapBurst(trap, ctx, burstState, spawnedInStep.count);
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
        trap.waveBurstFired = false;
        trap.phaseTimerSec = (trap.length + waveLen) / Math.max(1, waveSpd);
        ctx.callbacks.onPlaySfx(getTrapSfxKind(trap.mechanic), trap.x, {
          trapMaterial: resolveTrapSfxMaterial(trap.mechanic),
        });
        scheduleSewerMidpointBurst(trap, ctx, burstState, spawnedInStep.count);
      } else {
        trap.phaseTimerSec = trap.activeSec;
        emitFixedTrapBurst(trap, ctx, spawnedInStep);
        clearPendingBurst(trap);
      }
    } else if (trap.phase === 'active' && !isActiveSewerWave && trap.phaseTimerSec <= 0) {
      trap.phase = 'cooldown';
      clearPendingBurst(trap);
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
      const totalTravel = trap.length + waveLen;
      const headDist = trap.waveHeadDist ?? 0;
      if (
        trap.pendingBurst === true &&
        !trap.waveBurstFired &&
        totalTravel > 0 &&
        headDist >= totalTravel * 0.5
      ) {
        trap.waveBurstFired = true;
        emitSewerMidpointBurst(trap, headDist - waveLen * 0.5, ctx, spawnedInStep);
        clearPendingBurst(trap);
      }
      if (headDist >= totalTravel - 1e-6) {
        trap.phase = 'cooldown';
        trap.waveHeadDist = 0;
        trap.waveBurstFired = false;
        clearPendingBurst(trap);
        const baseCooldown = Math.max(1.2, trap.intervalSec - trap.telegraphSec - trap.activeSec);
        trap.phaseTimerSec =
          cooldownMult === 1 ? baseCooldown : Math.max(cooldownMinSec, baseCooldown * cooldownMult);
      }
    }
  }

  return defeated;
}
