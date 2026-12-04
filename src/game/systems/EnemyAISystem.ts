import { ENEMIES_BY_ID } from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { SpatialHash } from '@/game/core/SpatialHash';
import { emitBossProjectileFan, emitBossProjectileRing, stepBossAI } from './BossPatternSystem';
import type { CombatStepCallbacks } from './CombatSystem';
import type { PlayerSpatialState } from './MovementSystem';

const ENEMY_SEPARATION_STRENGTH = 110;

export interface EnemyAIStepOptions {
  readonly dtSec: number;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: EnemyProjectileEntity[];
  readonly enemyGrid: SpatialHash<EnemyEntity>;
  readonly godMode: boolean;
  readonly callbacks: CombatStepCallbacks;
  readonly rng: () => number;
  readonly nextEntityId: (prefix: string) => string;
  readonly damagePlayer: (amount: number) => boolean;
  readonly clampCircleInArena: (
    body: { x: number; y: number },
    radius: number,
    layout: SceneLayout,
  ) => void;
}

/**
 * Steps all dungeon enemies: delegates Layer 4 Mini-Bosses to BossPatternSystem,
 * runs biome micro-behaviors & AI archetypes (wander, snapper, stationary_spawner,
 * ranged_spitter, charger, chase), applies O(n) SpatialHash separation, arena clamping,
 * and player contact damage.
 */
export function updateEnemiesAI(options: EnemyAIStepOptions): boolean {
  const {
    dtSec,
    layout,
    player,
    enemies,
    enemyProjectiles,
    enemyGrid,
    callbacks,
    rng,
    nextEntityId,
    damagePlayer,
    clampCircleInArena,
  } = options;

  const knockbackDecay = Math.exp(-12 * dtSec);
  const count = enemies.length;
  let defeated = false;

  const fireRing = (
    boss: EnemyEntity,
    c: number,
    speed: number,
    damage: number,
    color: string,
    startAngleRad: number,
  ) => {
    emitBossProjectileRing(
      enemyProjectiles,
      () => nextEntityId('boss_proj'),
      boss,
      c,
      speed,
      damage,
      color,
      startAngleRad,
    );
  };

  const fireFan = (
    boss: EnemyEntity,
    centerAngleRad: number,
    c: number,
    spreadRad: number,
    speed: number,
    damage: number,
    color: string,
  ) => {
    emitBossProjectileFan(
      enemyProjectiles,
      () => nextEntityId('boss_proj'),
      boss,
      centerAngleRad,
      c,
      spreadRad,
      speed,
      damage,
      color,
    );
  };

  enemyGrid.rebuild(enemies);

  for (let i = 0; i < count; i += 1) {
    const enemy = enemies[i]!;
    const def = ENEMIES_BY_ID.get(enemy.defId);
    if (enemy.spawnAgeSec !== undefined && enemy.spawnAgeSec < 1) {
      enemy.spawnAgeSec += dtSec;
    }
    if (enemy.hitFlashTimerSec > 0) {
      enemy.hitFlashTimerSec = Math.max(0, enemy.hitFlashTimerSec - dtSec);
    }

    // Smooth ease-out magnetic pull animation triggered by Magnet Brazier curio
    if (
      enemy.magnetPullTimerSec !== undefined &&
      enemy.magnetPullTimerSec > 0 &&
      enemy.magnetPullDurationSec &&
      enemy.magnetPullStartX !== undefined &&
      enemy.magnetPullStartY !== undefined &&
      enemy.magnetPullTargetX !== undefined &&
      enemy.magnetPullTargetY !== undefined
    ) {
      const prevTimer = enemy.magnetPullTimerSec;
      enemy.magnetPullTimerSec = Math.max(0, prevTimer - dtSec);
      const t = Math.min(1, 1 - enemy.magnetPullTimerSec / enemy.magnetPullDurationSec);
      const eased = 1 - (1 - t) ** 3;
      const nextX =
        enemy.magnetPullStartX + (enemy.magnetPullTargetX - enemy.magnetPullStartX) * eased;
      const nextY =
        enemy.magnetPullStartY + (enemy.magnetPullTargetY - enemy.magnetPullStartY) * eased;
      enemy.vx = dtSec > 1e-4 ? (nextX - enemy.x) / dtSec : 0;
      enemy.vy = dtSec > 1e-4 ? (nextY - enemy.y) / dtSec : 0;
      enemy.x = nextX;
      enemy.y = nextY;
      clampCircleInArena(enemy, enemy.radius, layout);
      if (Math.floor(prevTimer * 20) !== Math.floor(enemy.magnetPullTimerSec * 20)) {
        callbacks.onParticles?.({
          x: enemy.x,
          y: enemy.y,
          color: '#5eead4',
          count: 2,
          speed: 45,
          size: 2.8,
          lifeSec: 0.22,
          shape: 'spark',
        });
      }
      if (enemy.magnetPullTimerSec <= 0) {
        enemy.magnetPullTimerSec = undefined;
        enemy.magnetPullDurationSec = undefined;
        enemy.magnetPullStartX = undefined;
        enemy.magnetPullStartY = undefined;
        enemy.magnetPullTargetX = undefined;
        enemy.magnetPullTargetY = undefined;
      }
      continue;
    }

    const toPlayerX = player.x - enemy.x;
    const toPlayerY = player.y - enemy.y;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerY);

    let desiredVx = 0;
    let desiredVy = 0;

    if (enemy.isBoss && enemy.bossId) {
      const bossRes = stepBossAI({
        enemy,
        dtSec,
        player,
        toPlayerX,
        toPlayerY,
        distToPlayer,
        callbacks,
        damagePlayer,
        fireRing,
        fireFan,
      });
      desiredVx = bossRes.desiredVx;
      desiredVy = bossRes.desiredVy;
      if (bossRes.playerDefeated) {
        defeated = true;
      }
    } else {
      // Cozy biome micro-behavior 1: Clam Snapper cycles its shell shut briefly every 4.5s
      if (enemy.defId === 'clam_snapper') {
        const nextCycle = ((enemy.shellCycleSec ?? rng() * 4.5) + dtSec) % 4.5;
        enemy.shellCycleSec = nextCycle;
        enemy.shellClosed = nextCycle >= 3.1;
      }

      // Cozy biome micro-behaviors (zero contact damage, purely lively biome personality!)
      if (enemy.defId === 'ink_squid') {
        const nextT = (enemy.microBehaviorTimerSec ?? 2.2 + rng() * 2.2) - dtSec;
        if (
          nextT <= 0 &&
          (enemy.inkDashSec ?? 0) <= 0 &&
          distToPlayer < 250 &&
          distToPlayer > 1e-3
        ) {
          enemy.microBehaviorTimerSec = 4.2 + rng() * 1.2;
          enemy.inkDashSec = 0.42;
          const sideSign = rng() < 0.5 ? 1 : -1;
          enemy.chargeDirX = (-toPlayerY / distToPlayer) * sideSign;
          enemy.chargeDirY = (toPlayerX / distToPlayer) * sideSign;
          callbacks.onParticles?.({
            x: enemy.x,
            y: enemy.y,
            color: '#4338ca',
            count: 7,
            speed: 105,
            size: 4.5,
            lifeSec: 0.36,
            shape: 'circle',
          });
        } else {
          enemy.microBehaviorTimerSec = nextT;
        }
      } else if (enemy.defId === 'melon_boar') {
        const nextT = (enemy.microBehaviorTimerSec ?? 2.0 + rng() * 2.0) - dtSec;
        if (nextT <= 0 && (enemy.inkDashSec ?? 0) <= 0) {
          enemy.microBehaviorTimerSec = 3.8 + rng() * 1.1;
          enemy.inkDashSec = 0.45;
          callbacks.onParticles?.({
            x: enemy.x,
            y: enemy.y + enemy.radius * 0.5,
            color: '#4ade80',
            count: 6,
            speed: 95,
            size: 4,
            lifeSec: 0.32,
            shape: 'circle',
          });
        } else {
          enemy.microBehaviorTimerSec = nextT;
        }
      } else if (enemy.defId === 'pineapple_golem') {
        const nextT = (enemy.microBehaviorTimerSec ?? 2.5 + rng() * 2.5) - dtSec;
        if (nextT <= 0) {
          enemy.microBehaviorTimerSec = 4.8 + rng() * 1.2;
          callbacks.onParticles?.({
            x: enemy.x,
            y: enemy.y - enemy.radius * 0.4,
            color: '#facc15',
            count: 8,
            speed: 110,
            size: 4,
            lifeSec: 0.42,
            shape: 'spark',
          });
        } else {
          enemy.microBehaviorTimerSec = nextT;
        }
      } else if (enemy.defId === 'pepperoni_slime') {
        const nextT = (enemy.microBehaviorTimerSec ?? 0.5 + rng() * 0.6) - dtSec;
        if (nextT <= 0) {
          enemy.microBehaviorTimerSec = 0.85 + rng() * 0.45;
          callbacks.onParticles?.({
            x: enemy.x + (rng() - 0.5) * enemy.radius,
            y: enemy.y - 4,
            color: '#fb923c',
            count: 3,
            speed: 65,
            size: 3.2,
            lifeSec: 0.32,
            shape: 'spark',
          });
        } else {
          enemy.microBehaviorTimerSec = nextT;
        }
      }

      if ((enemy.inkDashSec ?? 0) > 0) {
        enemy.inkDashSec = Math.max(0, (enemy.inkDashSec ?? 0) - dtSec);
        const burstMult = enemy.defId === 'melon_boar' ? 2.0 : 2.3;
        const dashSpeed = Math.max(85, enemy.moveSpeed) * burstMult;
        desiredVx = enemy.chargeDirX * dashSpeed;
        desiredVy = enemy.chargeDirY * dashSpeed;
      } else if (def?.aiType === 'wander') {
        const changeSec = def.aiParams?.['changeDirSec'] ?? 2.0;
        const herdPull = def.aiParams?.['herdPull'] ?? 0.36;
        enemy.aiTimerSec -= dtSec;
        const headingLen = Math.hypot(enemy.chargeDirX, enemy.chargeDirY);
        if (enemy.aiTimerSec <= 0 || headingLen < 0.1) {
          enemy.aiTimerSec = changeSec * (0.65 + rng() * 0.7);
          const a = rng() * Math.PI * 2;
          enemy.chargeDirX = Math.cos(a);
          enemy.chargeDirY = Math.sin(a);
        }

        const pad = enemy.radius + 24;
        const minWanderX = (layout.walkableMinX ?? layout.wallThickness) + pad;
        const maxWanderX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - pad;
        const minWanderY = (layout.walkableMinY ?? layout.wallThickness) + pad;
        const maxWanderY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - pad;
        if (enemy.x < minWanderX && enemy.chargeDirX < 0) {
          enemy.chargeDirX = Math.abs(enemy.chargeDirX);
        } else if (enemy.x > maxWanderX && enemy.chargeDirX > 0) {
          enemy.chargeDirX = -Math.abs(enemy.chargeDirX);
        }
        if (enemy.y < minWanderY && enemy.chargeDirY < 0) {
          enemy.chargeDirY = Math.abs(enemy.chargeDirY);
        } else if (enemy.y > maxWanderY && enemy.chargeDirY > 0) {
          enemy.chargeDirY = -Math.abs(enemy.chargeDirY);
        }

        let dirX = enemy.chargeDirX;
        let dirY = enemy.chargeDirY;
        if (distToPlayer > 64 && distToPlayer < 480) {
          const pullBoost = distToPlayer > 280 ? herdPull * 1.45 : herdPull;
          dirX += (toPlayerX / distToPlayer) * pullBoost;
          dirY += (toPlayerY / distToPlayer) * pullBoost;
        }
        const norm = Math.hypot(dirX, dirY);
        if (norm > 1e-3 && enemy.moveSpeed > 0) {
          desiredVx = (dirX / norm) * enemy.moveSpeed;
          desiredVy = (dirY / norm) * enemy.moveSpeed;
        }
      } else if (def?.aiType === 'snapper') {
        const snapRange = def.aiParams?.['snapRange'] ?? 84;
        const telegraphSec = def.aiParams?.['telegraphSec'] ?? 0.85;
        const cooldownSec = def.aiParams?.['cooldownSec'] ?? 2.5;
        const snapDamage = def.aiParams?.['snapDamage'] ?? 25;

        enemy.aiTimerSec = Math.max(0, enemy.aiTimerSec - dtSec);
        if (enemy.chargePhase === 'idle') {
          if (enemy.aiTimerSec <= 0 && distToPlayer <= snapRange) {
            enemy.chargePhase = 'telegraph';
            enemy.aiTimerSec = telegraphSec;
          }
        } else if (enemy.chargePhase === 'telegraph') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'dashing';
            enemy.aiTimerSec = 0.28;
            callbacks.onPlaySfx('hit', enemy.x);
            callbacks.onShockwave?.({
              x: enemy.x,
              y: enemy.y,
              radius: snapRange,
              color: '#f43f5e',
              durationSec: 0.24,
            });
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#bef264',
              count: 10,
              speed: 145,
              size: 4.5,
              lifeSec: 0.28,
              shape: 'spark',
            });
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#fb7185',
              count: 8,
              speed: 120,
              size: 4,
              lifeSec: 0.26,
              shape: 'crumb',
            });
            if (distToPlayer <= snapRange + 6 && damagePlayer(snapDamage)) {
              defeated = true;
            }
          }
        } else if (enemy.chargePhase === 'dashing') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'idle';
            enemy.aiTimerSec = cooldownSec;
          }
        }
      } else if (def?.aiType === 'stationary_spawner') {
        const maxChildren = def.aiParams?.['maxChildren'] ?? 3;
        const interval = def.aiParams?.['spawnIntervalSec'] ?? 4.5;
        enemy.aiTimerSec -= dtSec;
        if (enemy.aiTimerSec <= 0 && enemy.spawnedChildrenCount < maxChildren) {
          enemy.aiTimerSec = interval;
          enemy.spawnedChildrenCount += 1;
          callbacks.onSpawnerEmitChild(enemy);
        }
      } else if (def?.aiType === 'ranged_spitter') {
        const fireCd = def.aiParams?.['fireCooldownSec'] ?? 2.4;
        const projSpeed = def.aiParams?.['projectileSpeed'] ?? 205;
        const projDmg = def.aiParams?.['projectileDamage'] ?? 14;
        if (distToPlayer > 220 && enemy.moveSpeed > 0) {
          desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
          desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
        }
        enemy.aiTimerSec -= dtSec;
        if (enemy.aiTimerSec <= 0 && distToPlayer > 1e-3 && distToPlayer < 480) {
          enemy.aiTimerSec = fireCd;
          enemyProjectiles.push({
            id: nextEntityId('proj'),
            x: enemy.x,
            y: enemy.y,
            vx: (toPlayerX / distToPlayer) * projSpeed,
            vy: (toPlayerY / distToPlayer) * projSpeed,
            radius: 7,
            damage: projDmg,
            color: def.visual.strokeColor,
            remainingSec: 2.5,
          });
        }
      } else if (def?.aiType === 'charger') {
        const chargeCd = def.aiParams?.['chargeCooldownSec'] ?? 2.8;
        const telegraphSec = def.aiParams?.['telegraphSec'] ?? 0.42;
        const dashSec = def.aiParams?.['dashDurationSec'] ?? 0.38;
        const dashMult = def.aiParams?.['chargeSpeedMult'] ?? 2.3;

        enemy.aiTimerSec -= dtSec;
        if (enemy.chargePhase === 'idle') {
          if (distToPlayer > 1e-3) {
            desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
            desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
          }
          if (enemy.aiTimerSec <= 0 && distToPlayer > 60 && distToPlayer < 360) {
            enemy.chargePhase = 'telegraph';
            enemy.aiTimerSec = telegraphSec;
            enemy.chargeDirX = toPlayerX / distToPlayer;
            enemy.chargeDirY = toPlayerY / distToPlayer;
          }
        } else if (enemy.chargePhase === 'telegraph') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'dashing';
            enemy.aiTimerSec = dashSec;
          }
        } else if (enemy.chargePhase === 'dashing') {
          desiredVx = enemy.chargeDirX * enemy.moveSpeed * dashMult;
          desiredVy = enemy.chargeDirY * enemy.moveSpeed * dashMult;
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'idle';
            enemy.aiTimerSec = chargeCd;
          }
        }
      } else if (distToPlayer > 1e-3 && enemy.moveSpeed > 0) {
        desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
        desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
      }
    }

    let sepX = 0;
    let sepY = 0;
    if (enemy.moveSpeed > 0 && enemy.chargePhase !== 'dashing') {
      const searchRadius = enemy.radius * 2 + 16;
      enemyGrid.queryRadius(enemy.x, enemy.y, searchRadius, (j, other) => {
        if (i === j) return;
        const dx = enemy.x - other.x;
        const dy = enemy.y - other.y;
        const minSep = enemy.radius + other.radius + 6;
        const distSq = dx * dx + dy * dy;
        if (distSq > 1e-6 && distSq < minSep * minSep) {
          const dist = Math.sqrt(distSq);
          const strength = (minSep - dist) / minSep;
          sepX += (dx / dist) * strength * ENEMY_SEPARATION_STRENGTH;
          sepY += (dy / dist) * strength * ENEMY_SEPARATION_STRENGTH;
        }
      });
    }

    enemy.vx = desiredVx + sepX + enemy.knockbackVx;
    enemy.vy = desiredVy + sepY + enemy.knockbackVy;
    enemy.knockbackVx *= knockbackDecay;
    enemy.knockbackVy *= knockbackDecay;

    enemy.x += enemy.vx * dtSec;
    enemy.y += enemy.vy * dtSec;
    clampCircleInArena(enemy, enemy.radius, layout);

    const contactDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    const minContact = player.radius + enemy.radius - 2;
    if (contactDist < minContact) {
      if (contactDist > 1e-4 && enemy.moveSpeed > 0) {
        const push = minContact - contactDist;
        enemy.x -= ((player.x - enemy.x) / contactDist) * push;
        enemy.y -= ((player.y - enemy.y) / contactDist) * push;
      }
      if (enemy.contactDamage > 0 && damagePlayer(enemy.contactDamage)) {
        defeated = true;
      }
    }
  }

  return defeated;
}
