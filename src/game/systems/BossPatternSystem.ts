import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  BIOME_BOSSES_BY_ID,
  type BossSkillPattern,
  DEFAULT_DUNGEON_DIFFICULTY,
  type DungeonDifficulty,
  type DungeonDifficultyConfig,
  getDifficultyConfig,
} from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { CombatStepCallbacks } from './CombatSystem';
import type { PlayerSpatialState } from './MovementSystem';

const BOSS_CHARGE_DURATION_SEC = 0.48;
export const ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC = 0.48;

export const ROGUELITE_INK_FAN_BASE_COUNT = 4;
export const ROGUELITE_INK_FAN_SPREAD_RAD = 0.96;
export const ROGUELITE_INK_FAN_SPEED = 205;

export const ROGUELITE_STAR_BEAM_TELEGRAPH_SEC = 0.76;
export const ROGUELITE_STAR_BEAM_LENGTH_PX = 360;
export const ROGUELITE_STAR_BEAM_PHASE2_ARMS = 6;
export const ROGUELITE_STAR_RING_BASE_COUNT = 6;
export const ROGUELITE_STAR_RING_SPEED = 195;

/** Computes Boss lunge dash speed (px/s), matching WYSIWYG telegraph lane length 1:1. */
export function computeBossDashSpeed(
  baseMoveSpeed: number,
  bossMoveSpeedMult: number,
  rogueliteBossTuning = false,
): number {
  if (!rogueliteBossTuning) {
    return Math.max(260, baseMoveSpeed * 4.4);
  }
  return Math.max(335, Math.round(baseMoveSpeed * bossMoveSpeedMult * 5.6));
}

/** Clears active WYSIWYG telegraph metadata while reusing the angles array buffer (zero-GC). */
export function clearEnemyTelegraph(enemy: EnemyEntity): void {
  enemy.telegraphKind = undefined;
  enemy.telegraphRangePx = undefined;
  enemy.telegraphDurationSec = undefined;
  if (enemy.telegraphAngles) {
    enemy.telegraphAngles.length = 0;
  }
}

/**
 * Clips a straight-line lunge displacement along (cos(angle), sin(angle)) against the
 * walkable room boundary matching CombatSystem.clampCircleInArena.
 */
export function computeClippedLungeRangePx(
  x: number,
  y: number,
  radius: number,
  angleRad: number,
  rawDistPx: number,
  layout?: SceneLayout,
): number {
  const safeRaw = Math.max(0, rawDistPx);
  if (!layout || safeRaw <= 0) {
    return safeRaw;
  }
  const minX = Math.max(
    layout.wallThickness + radius,
    (layout.walkableMinX ?? layout.wallThickness) + radius,
  );
  const maxX = Math.max(
    minX,
    Math.min(
      layout.width - layout.wallThickness - radius,
      (layout.walkableMaxX ?? layout.width - layout.wallThickness) - radius,
    ),
  );
  const minY = Math.max(
    layout.wallThickness + radius,
    (layout.walkableMinY ?? layout.wallThickness) + radius,
  );
  const maxY = Math.max(
    minY,
    Math.min(
      layout.height - layout.wallThickness - radius,
      (layout.walkableMaxY ?? layout.height - layout.wallThickness) - radius,
    ),
  );

  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  let maxT = safeRaw;
  if (dx > 1e-6) {
    maxT = Math.min(maxT, (maxX - x) / dx);
  } else if (dx < -1e-6) {
    maxT = Math.min(maxT, (minX - x) / dx);
  }
  if (dy > 1e-6) {
    maxT = Math.min(maxT, (maxY - y) / dy);
  } else if (dy < -1e-6) {
    maxT = Math.min(maxT, (minY - y) / dy);
  }
  return Math.max(0, maxT);
}

let activeBossDifficultyConfig: DungeonDifficultyConfig = getDifficultyConfig(
  DEFAULT_DUNGEON_DIFFICULTY,
);

/** Synchronizes the active dungeon difficulty (or Roguelite override config) for Boss AI steps. */
export function setActiveBossDifficulty(
  difficulty: DungeonDifficulty | DungeonDifficultyConfig,
): void {
  activeBossDifficultyConfig =
    typeof difficulty === 'string' ? getDifficultyConfig(difficulty) : difficulty;
}

/** Returns the currently active module-level Boss difficulty configuration. */
export function getActiveBossDifficulty(): DungeonDifficultyConfig {
  return activeBossDifficultyConfig;
}

/** Returns true when a Boss should transition into Spicy Enraged Phase 2 for the first time. */
export function shouldTriggerBossPhase2(
  boss: Pick<EnemyEntity, 'hp' | 'maxHp' | 'bossEnraged'>,
  config: DungeonDifficultyConfig,
): boolean {
  return (
    config.bossPhase2Enabled &&
    !boss.bossEnraged &&
    boss.hp > 0 &&
    boss.hp <= boss.maxHp * config.bossPhase2HpThreshold
  );
}

/** Scales Boss post-skill cooldown with safe floor; exact identity when effective mult === 1.0. */
export function scaleBossCooldown(
  baseCooldownSec: number,
  config: DungeonDifficultyConfig,
  enraged = false,
): number {
  const phaseMult = enraged && config.bossPhase2Enabled ? config.bossPhase2CooldownMult : 1;
  const effectiveMult = config.bossCooldownMult * phaseMult;
  if (effectiveMult === 1) {
    return baseCooldownSec;
  }
  return Math.max(config.bossCooldownMinSec, baseCooldownSec * effectiveMult);
}

/** Scales Boss volley projectile count (ceil) with safe volley cap; exact identity when mult === 1.0. */
export function scaleBossProjectileCount(
  baseCount: number,
  config: DungeonDifficultyConfig,
  enraged = false,
): number {
  if (config.bossProjectileCountMult === 1) {
    return baseCount;
  }
  const volleyCap =
    enraged && config.bossPhase2Enabled
      ? config.bossPhase2ProjectileVolleyCap
      : config.bossProjectileVolleyCap;
  return Math.min(volleyCap, Math.max(1, Math.ceil(baseCount * config.bossProjectileCountMult)));
}

export interface BossPatternContext {
  readonly boss: EnemyEntity;
  readonly player: Readonly<PlayerSpatialState>;
  readonly toPlayerX: number;
  readonly toPlayerY: number;
  readonly distToPlayer: number;
  readonly skillIdx: number;
  readonly skillDmg: number;
  readonly projColor: string;
  readonly aimAngle: number;
  readonly callbacks: CombatStepCallbacks;
  readonly damagePlayer: (amount: number) => boolean;
  readonly rogueliteChargeSlamVolley?: boolean;
  readonly rogueliteBossTuning?: boolean;
  readonly fireRing: (
    boss: EnemyEntity,
    count: number,
    speed: number,
    damage: number,
    color: string,
    startAngleRad: number,
  ) => void;
  readonly fireFan: (
    boss: EnemyEntity,
    centerAngleRad: number,
    count: number,
    spreadRad: number,
    speed: number,
    damage: number,
    color: string,
  ) => void;
}

export interface BossPatternHandler {
  readonly isChargeSkill: (skillIdx: number) => boolean;
  /** Invoked at the instant telegraph finishes and execution begins. Returns true if player defeated. */
  readonly onExecuteStart: (ctx: BossPatternContext) => boolean;
  /** Optional desired velocity override while executing (non-charge glide skills). */
  readonly getExecuteVelocity?: (
    boss: EnemyEntity,
    isCharge: boolean,
  ) => { vx: number; vy: number } | null;
  /** Invoked when executing timer ends and boss returns to idle. */
  readonly onExecuteEnd?: (ctx: BossPatternContext) => void;
}

/**
 * Compile-time exhaustive registry mapping every BossSkillPattern to its behavior.
 * Adding a new BossSkillPattern in src/data/bosses.ts triggers a TypeScript error here
 * until its handler is implemented.
 */
export const BOSS_PATTERN_HANDLERS: Readonly<Record<BossSkillPattern, BossPatternHandler>> = {
  spore_ring: {
    isChargeSkill: () => false,
    onExecuteStart(ctx) {
      ctx.fireRing(ctx.boss, 6, 175, ctx.skillDmg, ctx.projColor, ctx.aimAngle);
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.5,
        color: ctx.projColor,
        durationSec: 0.34,
      });
      ctx.callbacks.onPlaySfx('kill_pop', ctx.boss.x);
      ctx.boss.bossSkillTimerSec = 0.42;
      return false;
    },
  },

  ink_fan: {
    isChargeSkill: () => false,
    onExecuteStart(ctx) {
      if (ctx.rogueliteBossTuning) {
        ctx.fireFan(
          ctx.boss,
          ctx.aimAngle,
          ROGUELITE_INK_FAN_BASE_COUNT,
          ROGUELITE_INK_FAN_SPREAD_RAD,
          ROGUELITE_INK_FAN_SPEED,
          ctx.skillDmg,
          ctx.projColor,
        );
      } else {
        ctx.fireFan(ctx.boss, ctx.aimAngle, 3, 0.72, 195, ctx.skillDmg, ctx.projColor);
      }
      ctx.callbacks.onPlaySfx('kill_splash', ctx.boss.x);
      ctx.boss.chargeDirX = -Math.sin(ctx.aimAngle);
      ctx.boss.chargeDirY = Math.cos(ctx.aimAngle);
      ctx.boss.bossSkillTimerSec = 0.44;
      return false;
    },
    getExecuteVelocity(boss) {
      return {
        vx: boss.chargeDirX * boss.moveSpeed * 1.75,
        vy: boss.chargeDirY * boss.moveSpeed * 1.75,
      };
    },
  },

  charge_slam: {
    isChargeSkill: () => true,
    onExecuteStart(ctx) {
      ctx.callbacks.onPlaySfx('rolling_pin', ctx.boss.x);
      ctx.boss.bossSkillTimerSec = 0.48;
      return false;
    },
    onExecuteEnd(ctx) {
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.6,
        color: ctx.projColor,
        durationSec: 0.32,
      });
      ctx.callbacks.onCameraShake(4.2, 0.14);
    },
  },

  hybrid_volley: {
    isChargeSkill: (skillIdx) => skillIdx % 2 === 1,
    onExecuteStart(ctx) {
      if (ctx.skillIdx % 2 === 1) {
        ctx.callbacks.onPlaySfx('rolling_pin', ctx.boss.x);
        ctx.boss.bossSkillTimerSec = 0.48;
      } else {
        ctx.fireRing(ctx.boss, 5, 195, ctx.skillDmg, ctx.projColor, ctx.aimAngle);
        ctx.callbacks.onPlaySfx('kill_pop', ctx.boss.x);
        ctx.boss.bossSkillTimerSec = 0.42;
      }
      return false;
    },
  },

  flame_breath: {
    isChargeSkill: () => false,
    onExecuteStart(ctx) {
      ctx.fireFan(ctx.boss, ctx.aimAngle, 5, 1.05, 210, ctx.skillDmg, ctx.projColor);
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.3,
        color: '#ef4444',
        durationSec: 0.32,
      });
      ctx.callbacks.onPlaySfx('hammer', ctx.boss.x);
      ctx.boss.bossSkillTimerSec = 0.45;
      return false;
    },
  },

  frost_charge: {
    isChargeSkill: () => true,
    onExecuteStart(ctx) {
      ctx.callbacks.onPlaySfx('rolling_pin', ctx.boss.x);
      ctx.boss.bossSkillTimerSec = 0.48;
      return false;
    },
    onExecuteEnd(ctx) {
      if (!ctx.rogueliteBossTuning) {
        const a = Math.atan2(ctx.toPlayerY, ctx.toPlayerX);
        ctx.fireRing(ctx.boss, 6, 185, ctx.skillDmg, ctx.projColor, a);
      }
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.5,
        color: ctx.projColor,
        durationSec: 0.34,
      });
    },
  },

  honey_barrage: {
    isChargeSkill: () => false,
    onExecuteStart(ctx) {
      const ringOffset = ctx.skillIdx % 2 === 0 ? ctx.aimAngle : ctx.aimAngle + Math.PI / 6;
      ctx.fireRing(ctx.boss, 6, 172, ctx.skillDmg, ctx.projColor, ringOffset);
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.55,
        color: '#e11d48',
        durationSec: 0.34,
      });
      ctx.callbacks.onParticles?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        color: '#f43f5e',
        count: 16,
        speed: 175,
        size: 5,
        lifeSec: 0.42,
        shape: 'circle',
      });
      ctx.callbacks.onPlaySfx('kill_splash', ctx.boss.x);
      const side = ctx.skillIdx % 2 === 0 ? 1 : -1;
      ctx.boss.chargeDirX = -Math.sin(ctx.aimAngle) * side;
      ctx.boss.chargeDirY = Math.cos(ctx.aimAngle) * side;
      ctx.boss.bossSkillTimerSec = 0.46;
      return false;
    },
    getExecuteVelocity(boss) {
      return {
        vx: boss.chargeDirX * boss.moveSpeed * 1.75,
        vy: boss.chargeDirY * boss.moveSpeed * 1.75,
      };
    },
  },

  star_cross_beam: {
    isChargeSkill: () => false,
    onExecuteStart(ctx) {
      const armCount = ctx.boss.bossBeamArmCount ?? 4;
      const beamLen = ctx.boss.bossBeamLengthPx ?? 310;
      const crossBaseAngle = ctx.skillIdx % 2 === 0 ? 0 : Math.PI / armCount;
      const beamHalfW = 26;
      let hitByCross = false;
      for (let k = 0; k < armCount; k += 1) {
        const a = crossBaseAngle + (k * Math.PI * 2) / armCount;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const along = ctx.toPlayerX * ca + ctx.toPlayerY * sa;
        const perp = Math.abs(ctx.toPlayerX * -sa + ctx.toPlayerY * ca);
        if (
          along >= -ctx.player.radius * 0.3 &&
          along <= beamLen + ctx.player.radius * 0.4 &&
          perp <= beamHalfW + ctx.player.radius * 0.4
        ) {
          hitByCross = true;
        }
      }
      let defeated = false;
      if (hitByCross && ctx.damagePlayer(ctx.skillDmg)) {
        defeated = true;
      }
      ctx.fireRing(
        ctx.boss,
        ctx.rogueliteBossTuning ? ROGUELITE_STAR_RING_BASE_COUNT : 4,
        ctx.rogueliteBossTuning ? ROGUELITE_STAR_RING_SPEED : 165,
        ctx.skillDmg,
        ctx.projColor,
        crossBaseAngle,
      );
      ctx.callbacks.onShockwave?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        radius: ctx.boss.radius * 2.8,
        color: '#f43f5e',
        durationSec: 0.38,
      });
      ctx.callbacks.onParticles?.({
        x: ctx.boss.x,
        y: ctx.boss.y,
        color: '#f43f5e',
        count: 22,
        speed: 225,
        size: 5,
        lifeSec: 0.48,
        shape: 'spark',
      });
      ctx.callbacks.onCameraShake(4.4, 0.16);
      ctx.callbacks.onPlaySfx('crit', ctx.boss.x);
      ctx.boss.bossSkillTimerSec = 0.48;
      return defeated;
    },
  },
};

export function emitBossProjectileRing(
  enemyProjectiles: EnemyProjectileEntity[],
  nextId: () => string,
  boss: EnemyEntity,
  count: number,
  speed: number,
  damage: number,
  color: string,
  startAngleRad: number,
): void {
  const bossFlag = boss.isBoss ? { isBossProjectile: true as const } : undefined;
  for (let k = 0; k < count; k += 1) {
    const a = startAngleRad + (k * Math.PI * 2) / count;
    enemyProjectiles.push({
      id: nextId(),
      x: boss.x + Math.cos(a) * (boss.radius * 0.6),
      y: boss.y + Math.sin(a) * (boss.radius * 0.6),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 10,
      damage,
      color,
      remainingSec: 3.1,
      ...bossFlag,
    });
  }
}

export function emitBossProjectileFan(
  enemyProjectiles: EnemyProjectileEntity[],
  nextId: () => string,
  boss: EnemyEntity,
  centerAngleRad: number,
  count: number,
  spreadRad: number,
  speed: number,
  damage: number,
  color: string,
): void {
  const bossFlag = boss.isBoss ? { isBossProjectile: true as const } : undefined;
  const half = count > 1 ? spreadRad * 0.5 : 0;
  for (let k = 0; k < count; k += 1) {
    const t = count > 1 ? k / (count - 1) : 0.5;
    const a = centerAngleRad - half + t * spreadRad;
    enemyProjectiles.push({
      id: nextId(),
      x: boss.x + Math.cos(a) * (boss.radius * 0.65),
      y: boss.y + Math.sin(a) * (boss.radius * 0.65),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 10,
      damage,
      color,
      remainingSec: 2.9,
      ...bossFlag,
    });
  }
}

/** Emits projectiles strictly along pre-locked world-space emission angles (WYSIWYG). */
export function emitBossProjectileAngles(
  enemyProjectiles: EnemyProjectileEntity[],
  nextId: () => string,
  source: EnemyEntity,
  angles: readonly number[],
  speed: number,
  damage: number,
  color: string,
  spawnRadiusMult = 0.65,
  remainingSec = 2.9,
): void {
  const bossFlag = source.isBoss ? { isBossProjectile: true as const } : undefined;
  for (let k = 0; k < angles.length; k += 1) {
    const a = angles[k]!;
    enemyProjectiles.push({
      id: nextId(),
      x: source.x + Math.cos(a) * (source.radius * spawnRadiusMult),
      y: source.y + Math.sin(a) * (source.radius * spawnRadiusMult),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 10,
      damage,
      color,
      remainingSec,
      ...bossFlag,
    });
  }
}

function populateBossTelegraph(
  enemy: EnemyEntity,
  pattern: BossSkillPattern,
  skillIdx: number,
  aimAngle: number,
  telegraphSec: number,
  difficultyConfig: DungeonDifficultyConfig,
  isEnraged: boolean,
  layout?: SceneLayout,
  rogueliteBossTuning = false,
): void {
  if (!enemy.telegraphAngles) {
    enemy.telegraphAngles = [];
  }
  const angles = enemy.telegraphAngles;
  angles.length = 0;
  enemy.telegraphDurationSec = telegraphSec;
  enemy.telegraphRangePx = undefined;

  const nextSkillCount = skillIdx + 1;
  const ringAngleOffset =
    isEnraged && nextSkillCount % 2 === 1 ? difficultyConfig.bossPhase2AngleOffsetRad : 0;

  const pushRing = (baseCount: number, startAngleRad: number) => {
    enemy.telegraphKind = 'ring';
    const count = scaleBossProjectileCount(baseCount, difficultyConfig, isEnraged);
    const base = startAngleRad + ringAngleOffset;
    for (let k = 0; k < count; k += 1) {
      angles.push(base + (k * Math.PI * 2) / count);
    }
  };

  const pushFan = (baseCount: number, centerAngleRad: number, spreadRad: number) => {
    enemy.telegraphKind = 'fan';
    const count = scaleBossProjectileCount(baseCount, difficultyConfig, isEnraged);
    const fanOffset =
      isEnraged && count >= 3 && nextSkillCount % 2 === 1
        ? difficultyConfig.bossPhase2AngleOffsetRad * 0.5
        : 0;
    const center = centerAngleRad + fanOffset;
    const half = count > 1 ? spreadRad * 0.5 : 0;
    for (let k = 0; k < count; k += 1) {
      const t = count > 1 ? k / (count - 1) : 0.5;
      angles.push(center - half + t * spreadRad);
    }
  };

  const pushLunge = () => {
    enemy.telegraphKind = 'lunge';
    angles.push(aimAngle);
    const dashSpeed = computeBossDashSpeed(
      enemy.moveSpeed,
      difficultyConfig.bossMoveSpeedMult,
      rogueliteBossTuning,
    );
    enemy.telegraphRangePx = computeClippedLungeRangePx(
      enemy.x,
      enemy.y,
      enemy.radius,
      aimAngle,
      dashSpeed * BOSS_CHARGE_DURATION_SEC,
      layout,
    );
  };

  switch (pattern) {
    case 'spore_ring':
      pushRing(6, aimAngle);
      break;
    case 'ink_fan':
      if (rogueliteBossTuning) {
        pushFan(ROGUELITE_INK_FAN_BASE_COUNT, aimAngle, ROGUELITE_INK_FAN_SPREAD_RAD);
      } else {
        pushFan(3, aimAngle, 0.72);
      }
      break;
    case 'charge_slam':
      pushLunge();
      break;
    case 'hybrid_volley':
      if (skillIdx % 2 === 1) {
        pushLunge();
      } else {
        pushRing(5, aimAngle);
      }
      break;
    case 'flame_breath':
      pushFan(5, aimAngle, 1.05);
      break;
    case 'frost_charge':
      pushLunge();
      break;
    case 'honey_barrage': {
      const ringOffset = skillIdx % 2 === 0 ? aimAngle : aimAngle + Math.PI / 6;
      pushRing(6, ringOffset);
      break;
    }
    case 'star_cross_beam': {
      const armCount = enemy.bossBeamArmCount ?? 4;
      const crossBaseAngle = skillIdx % 2 === 0 ? 0 : Math.PI / armCount;
      pushRing(rogueliteBossTuning ? ROGUELITE_STAR_RING_BASE_COUNT : 4, crossBaseAngle);
      break;
    }
  }
}

function populatePostSlamVolleyTelegraph(
  enemy: EnemyEntity,
  kind: 'fan' | 'ring',
  baseCount: number,
  toPlayerAngle: number,
  difficultyConfig: DungeonDifficultyConfig,
  isEnraged: boolean,
  spreadRad = 0,
): void {
  if (!enemy.telegraphAngles) {
    enemy.telegraphAngles = [];
  }
  const angles = enemy.telegraphAngles;
  angles.length = 0;
  enemy.telegraphKind = kind;
  enemy.telegraphRangePx = undefined;
  enemy.telegraphDurationSec = ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC;
  const count = scaleBossProjectileCount(baseCount, difficultyConfig, isEnraged);
  if (kind === 'fan') {
    const half = count > 1 ? spreadRad * 0.5 : 0;
    for (let k = 0; k < count; k += 1) {
      const t = count > 1 ? k / (count - 1) : 0.5;
      angles.push(toPlayerAngle - half + t * spreadRad);
    }
  } else {
    for (let k = 0; k < count; k += 1) {
      angles.push(toPlayerAngle + (k * Math.PI * 2) / count);
    }
  }
}

/**
 * Steps Layer-4 Biome Mini-Boss 3-phase skill AI (idle -> telegraph -> executing)
 * using the exhaustive BOSS_PATTERN_HANDLERS registry.
 */
export function stepBossAI(options: {
  readonly enemy: EnemyEntity;
  readonly dtSec: number;
  readonly layout?: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly toPlayerX: number;
  readonly toPlayerY: number;
  readonly distToPlayer: number;
  readonly difficultyConfig?: DungeonDifficultyConfig;
  readonly callbacks: CombatStepCallbacks;
  readonly damagePlayer: (amount: number) => boolean;
  readonly rogueliteChargeSlamVolley?: boolean;
  readonly rogueliteBossTuning?: boolean;
  readonly fireRing: BossPatternContext['fireRing'];
  readonly fireFan: BossPatternContext['fireFan'];
}): { desiredVx: number; desiredVy: number; playerDefeated: boolean } {
  const {
    enemy,
    dtSec,
    layout,
    player,
    toPlayerX,
    toPlayerY,
    distToPlayer,
    callbacks,
    damagePlayer,
    rogueliteChargeSlamVolley = false,
    rogueliteBossTuning = false,
    fireRing,
    fireFan,
  } = options;
  const useChargeSlamVolley = Boolean(rogueliteChargeSlamVolley || rogueliteBossTuning);
  const difficultyConfig = options.difficultyConfig ?? activeBossDifficultyConfig;
  if (shouldTriggerBossPhase2(enemy, difficultyConfig)) {
    enemy.bossEnraged = true;
    callbacks.onFloatingText(enemy.x, enemy.y - enemy.radius - 18, '🔥 狂暴！', '#fb923c', {
      isCrit: true,
    });
    callbacks.onCameraShake(3.6, 0.16);
    callbacks.onPlaySfx('crit', enemy.x);
    callbacks.onShockwave?.({
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius * 2.8,
      color: '#ef4444',
      durationSec: 0.36,
    });
  }

  const isEnraged = Boolean(enemy.bossEnraged) && difficultyConfig.bossPhase2Enabled;
  const speedMult = isEnraged
    ? difficultyConfig.bossPhase2ProjectileSpeedMult
    : difficultyConfig.bossPhase1ProjectileSpeedMult;
  const needsVolleyScaling =
    difficultyConfig.bossProjectileCountMult !== 1 ||
    speedMult !== 1 ||
    (isEnraged && difficultyConfig.bossPhase2AngleOffsetRad !== 0);

  const effectiveFireRing: BossPatternContext['fireRing'] = !needsVolleyScaling
    ? fireRing
    : (boss, count, speed, damage, color, startAngleRad) => {
        const angleOffset =
          isEnraged && (boss.bossSkillCount ?? 0) % 2 === 1
            ? difficultyConfig.bossPhase2AngleOffsetRad
            : 0;
        fireRing(
          boss,
          scaleBossProjectileCount(count, difficultyConfig, isEnraged),
          speed * speedMult,
          damage,
          color,
          startAngleRad + angleOffset,
        );
      };
  const effectiveFireFan: BossPatternContext['fireFan'] = !needsVolleyScaling
    ? fireFan
    : (boss, centerAngleRad, count, spreadRad, speed, damage, color) => {
        const scaledCount = scaleBossProjectileCount(count, difficultyConfig, isEnraged);
        const angleOffset =
          isEnraged && scaledCount >= 3 && (boss.bossSkillCount ?? 0) % 2 === 1
            ? difficultyConfig.bossPhase2AngleOffsetRad * 0.5
            : 0;
        fireFan(
          boss,
          centerAngleRad + angleOffset,
          scaledCount,
          spreadRad,
          speed * speedMult,
          damage,
          color,
        );
      };

  const bossDef = enemy.bossId ? BIOME_BOSSES_BY_ID.get(enemy.bossId) : undefined;
  const phase = enemy.bossSkillPhase ?? 'idle';
  const timer = (enemy.bossSkillTimerSec ?? 1.2) - dtSec;
  enemy.bossSkillTimerSec = timer;
  const pattern: BossSkillPattern = bossDef?.pattern ?? 'spore_ring';
  const handler = BOSS_PATTERN_HANDLERS[pattern];
  const skillDmg = bossDef?.skillDamage ?? HP_PER_CHEF_HAT;
  const projColor = bossDef?.projectileColor ?? '#ef4444';
  const skillIdx = enemy.bossSkillCount ?? 0;
  const isChargeSkill = handler.isChargeSkill(skillIdx);
  const effectiveMoveSpeed = enemy.moveSpeed * difficultyConfig.bossMoveSpeedMult;

  let desiredVx = 0;
  let desiredVy = 0;
  let playerDefeated = false;

  if (phase === 'idle') {
    enemy.chargePhase = 'idle';
    enemy.bossPendingSlamVolley = false;
    if (enemy.telegraphKind !== undefined) {
      clearEnemyTelegraph(enemy);
    }
    if (distToPlayer > 1e-3) {
      if (distToPlayer > 175) {
        desiredVx = (toPlayerX / distToPlayer) * effectiveMoveSpeed;
        desiredVy = (toPlayerY / distToPlayer) * effectiveMoveSpeed;
      } else if (distToPlayer < 105) {
        desiredVx = (-toPlayerX / distToPlayer) * effectiveMoveSpeed * 0.45;
        desiredVy = (-toPlayerY / distToPlayer) * effectiveMoveSpeed * 0.45;
      } else {
        const side = skillIdx % 2 === 0 ? 1 : -1;
        desiredVx = (-toPlayerY / distToPlayer) * effectiveMoveSpeed * 0.55 * side;
        desiredVy = (toPlayerX / distToPlayer) * effectiveMoveSpeed * 0.55 * side;
      }
    }

    if (timer <= 0 && distToPlayer > 1e-3) {
      let telegraphSec = bossDef?.telegraphSec ?? 0.8;
      if (rogueliteBossTuning && pattern === 'star_cross_beam') {
        telegraphSec = isEnraged ? 0.72 : ROGUELITE_STAR_BEAM_TELEGRAPH_SEC;
        enemy.bossBeamArmCount = isEnraged ? ROGUELITE_STAR_BEAM_PHASE2_ARMS : 4;
        enemy.bossBeamLengthPx = ROGUELITE_STAR_BEAM_LENGTH_PX;
      }
      enemy.bossSkillPhase = 'telegraph';
      enemy.chargePhase = 'telegraph';
      enemy.bossSkillTimerSec = telegraphSec;
      enemy.chargeDirX = toPlayerX / distToPlayer;
      enemy.chargeDirY = toPlayerY / distToPlayer;
      const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
      populateBossTelegraph(
        enemy,
        pattern,
        skillIdx,
        aimAngle,
        telegraphSec,
        difficultyConfig,
        isEnraged,
        layout,
        rogueliteBossTuning,
      );
      callbacks.onPlaySfx('timer_tick', enemy.x);
    }
  } else if (phase === 'telegraph') {
    if (timer <= 0) {
      const lockedKind = enemy.telegraphKind;
      const lockedAngles = enemy.telegraphAngles;
      const hasLockedAngles = Boolean(lockedAngles && lockedAngles.length > 0);

      if (enemy.bossPendingSlamVolley) {
        const volleySpeed =
          pattern === 'frost_charge'
            ? 185 * speedMult
            : (lockedKind === 'ring' ? 195 : 185) * speedMult;
        if (lockedKind === 'ring' && hasLockedAngles) {
          fireRing(
            enemy,
            lockedAngles!.length,
            volleySpeed,
            skillDmg,
            projColor,
            lockedAngles![0]!,
          );
        } else if (lockedKind === 'fan' && hasLockedAngles) {
          const count = lockedAngles!.length;
          const first = lockedAngles![0]!;
          const last = lockedAngles![count - 1]!;
          const center = count > 1 ? (first + last) * 0.5 : first;
          const spread = count > 1 ? last - first : 0;
          fireFan(enemy, center, count, spread, volleySpeed, skillDmg, projColor);
        } else {
          const fallbackAngle = Math.atan2(toPlayerY, toPlayerX);
          fireRing(
            enemy,
            scaleBossProjectileCount(6, difficultyConfig, isEnraged),
            volleySpeed,
            skillDmg,
            projColor,
            fallbackAngle,
          );
        }
        callbacks.onPlaySfx('kill_pop', enemy.x);
        callbacks.onParticles?.({
          x: enemy.x,
          y: enemy.y,
          color: pattern === 'frost_charge' ? projColor : '#ef4444',
          count: 10,
          speed: 175,
          size: 4.5,
          lifeSec: 0.34,
          shape: 'spark',
        });
        enemy.bossPendingSlamVolley = false;
        clearEnemyTelegraph(enemy);
        enemy.bossBeamArmCount = undefined;
        enemy.bossBeamLengthPx = undefined;
        enemy.bossSkillPhase = 'idle';
        enemy.chargePhase = 'idle';
        enemy.bossSkillTimerSec = scaleBossCooldown(
          bossDef?.cooldownSec ?? 2.5,
          difficultyConfig,
          isEnraged,
        );
      } else {
        enemy.bossSkillPhase = 'executing';
        enemy.chargePhase = isChargeSkill ? 'dashing' : 'idle';
        enemy.bossSkillCount = skillIdx + 1;
        const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);

        const startFireRing: BossPatternContext['fireRing'] =
          lockedKind === 'ring' && hasLockedAngles
            ? (boss, _count, speed, damage, color, _startAngleRad) => {
                fireRing(
                  boss,
                  lockedAngles!.length,
                  speed * speedMult,
                  damage,
                  color,
                  lockedAngles![0]!,
                );
              }
            : effectiveFireRing;

        const startFireFan: BossPatternContext['fireFan'] =
          lockedKind === 'fan' && hasLockedAngles
            ? (boss, _centerAngleRad, _count, _spreadRad, speed, damage, color) => {
                const count = lockedAngles!.length;
                const first = lockedAngles![0]!;
                const last = lockedAngles![count - 1]!;
                const center = count > 1 ? (first + last) * 0.5 : first;
                const spread = count > 1 ? last - first : 0;
                fireFan(boss, center, count, spread, speed * speedMult, damage, color);
              }
            : effectiveFireFan;

        if (
          handler.onExecuteStart({
            boss: enemy,
            player,
            toPlayerX,
            toPlayerY,
            distToPlayer,
            skillIdx,
            skillDmg,
            projColor,
            aimAngle,
            callbacks,
            damagePlayer,
            rogueliteChargeSlamVolley: useChargeSlamVolley,
            rogueliteBossTuning,
            fireRing: startFireRing,
            fireFan: startFireFan,
          })
        ) {
          playerDefeated = true;
        }

        clearEnemyTelegraph(enemy);
      }
    }
  } else {
    // Executing phase uses the skill index that actually triggered execution (before bossSkillCount incremented).
    const executingSkillIdx = Math.max(0, skillIdx - 1);
    const isExecutingCharge = handler.isChargeSkill(executingSkillIdx);
    if (isExecutingCharge) {
      const dashSpeed = computeBossDashSpeed(
        enemy.moveSpeed,
        difficultyConfig.bossMoveSpeedMult,
        rogueliteBossTuning,
      );
      desiredVx = enemy.chargeDirX * dashSpeed;
      desiredVy = enemy.chargeDirY * dashSpeed;
      if (distToPlayer <= player.radius + enemy.radius + 4) {
        if (damagePlayer(skillDmg)) {
          playerDefeated = true;
        }
      }
    } else if (handler.getExecuteVelocity) {
      const vel = handler.getExecuteVelocity(enemy, isExecutingCharge);
      if (vel) {
        desiredVx = vel.vx;
        desiredVy = vel.vy;
      }
    }

    if (timer <= 0) {
      handler.onExecuteEnd?.({
        boss: enemy,
        player,
        toPlayerX,
        toPlayerY,
        distToPlayer,
        skillIdx: executingSkillIdx,
        skillDmg,
        projColor,
        aimAngle: Math.atan2(enemy.chargeDirY, enemy.chargeDirX),
        callbacks,
        damagePlayer,
        rogueliteChargeSlamVolley: useChargeSlamVolley,
        rogueliteBossTuning,
        fireRing: effectiveFireRing,
        fireFan: effectiveFireFan,
      });

      const enterChargeSlamVolleyTelegraph = pattern === 'charge_slam' && useChargeSlamVolley;
      const enterFrostChargeVolleyTelegraph = pattern === 'frost_charge' && rogueliteBossTuning;

      if (enterChargeSlamVolleyTelegraph || enterFrostChargeVolleyTelegraph) {
        const toPlayerAngle = Math.atan2(toPlayerY, toPlayerX);
        enemy.bossPendingSlamVolley = true;
        enemy.bossSkillPhase = 'telegraph';
        enemy.chargePhase = 'telegraph';
        enemy.bossSkillTimerSec = ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC;
        if (enterChargeSlamVolleyTelegraph) {
          if (enemy.bossEnraged) {
            populatePostSlamVolleyTelegraph(
              enemy,
              'ring',
              6,
              toPlayerAngle,
              difficultyConfig,
              true,
            );
          } else {
            populatePostSlamVolleyTelegraph(
              enemy,
              'fan',
              5,
              toPlayerAngle,
              difficultyConfig,
              false,
              1.35,
            );
          }
        } else {
          populatePostSlamVolleyTelegraph(
            enemy,
            'ring',
            6,
            toPlayerAngle,
            difficultyConfig,
            isEnraged,
          );
        }
        callbacks.onPlaySfx('timer_tick', enemy.x, { pitchScale: 1.15 });
      } else {
        enemy.bossPendingSlamVolley = false;
        clearEnemyTelegraph(enemy);
        enemy.bossBeamArmCount = undefined;
        enemy.bossBeamLengthPx = undefined;
        enemy.bossSkillPhase = 'idle';
        enemy.chargePhase = 'idle';
        enemy.bossSkillTimerSec = scaleBossCooldown(
          bossDef?.cooldownSec ?? 2.5,
          difficultyConfig,
          isEnraged,
        );
      }
    }
  }

  return { desiredVx, desiredVy, playerDefeated };
}
