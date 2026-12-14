import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  DEFAULT_DUNGEON_DIFFICULTY,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  getDifficultyConfig,
} from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import type { RectObstacle, SceneLayout } from '@/game/core/SceneLayout';
import type { SpatialHash } from '@/game/core/SpatialHash';
import {
  clearEnemyTelegraph,
  computeClippedLungeRangePx,
  emitBossProjectileAngles,
  emitBossProjectileFan,
  emitBossProjectileRing,
  stepBossAI,
} from './BossPatternSystem';
import type { CombatStepCallbacks } from './CombatSystem';
import { distancePointToRect, type PlayerSpatialState } from './MovementSystem';

const ENEMY_SEPARATION_STRENGTH = 110;
export const ROGUELITE_MOB_SHOT_TELEGRAPH_SEC = 0.45;

/** Concurrent telegraph cap for Roguelite tier-3 mob ranged volleys by stage. */
export function getRogueliteMaxConcurrentMobShooters(stageIndex: number): number {
  return stageIndex >= 6 ? 4 : stageIndex >= 3 ? 3 : 2;
}

export interface RogueliteShooterConfig {
  readonly enabled: boolean;
  readonly stageIndex: number;
  readonly bulletDamage: number;
  readonly bulletSpeed: number;
  readonly maxRoomProjectiles: number;
}

export interface RogueliteLungeConfig {
  readonly enabled: boolean;
  readonly stageIndex: number;
  readonly triggerRangePx: number;
  readonly telegraphSec: number;
  readonly lungeDurationSec: number;
  readonly lungeSpeed: number;
  readonly cooldownSec: number;
  readonly initialDelaySec: number;
  readonly damage: number;
  readonly maxConcurrentChargers: number;
  /** Optional wave damage multiplier applied once to direct-melee Elite lunges and Boss direct hits. */
  readonly activeMeleeDamageMult?: number;
  /** Optional independent Roguelite multiplier for Boss direct skills (charge slam, cross beam). */
  readonly bossDirectDamageMult?: number;
  /** Optional pre-armor minimum floor for Roguelite Boss direct skills. */
  readonly bossDirectDamageMin?: number;
}

export interface EnemyAIStepOptions {
  readonly dtSec: number;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: EnemyProjectileEntity[];
  readonly enemyGrid: SpatialHash<EnemyEntity>;
  readonly godMode: boolean;
  readonly difficultyConfig?: DungeonDifficultyConfig;
  readonly biomeOrder?: number;
  /** Roguelite-only normal-mob ranged bullet config (undefined in mainline mode -> zero overhead). */
  readonly rogueliteShooterConfig?: RogueliteShooterConfig;
  /** Roguelite-only tier-2 normal-mob telegraphed lunge config (undefined in mainline mode -> zero overhead). */
  readonly rogueliteLungeConfig?: RogueliteLungeConfig;
  readonly fireProjectileFan?: (
    source: EnemyEntity,
    centerAngleRad: number,
    count: number,
    spreadRad: number,
    speed: number,
    damage: number,
    color: string,
  ) => void;
  readonly callbacks: CombatStepCallbacks;
  readonly rng: () => number;
  readonly nextEntityId: (prefix: string) => string;
  readonly damagePlayer: (amount: number, isBossSource?: boolean) => boolean;
  readonly clampCircleInArena: (
    body: { x: number; y: number },
    radius: number,
    layout: SceneLayout,
  ) => void;
}

/**
 * Steps all dungeon enemies: delegates Layer 4 Mini-Bosses to BossPatternSystem,
 * runs Spicy Golden Elite telegraphed lunge/shot attacks, Roguelite Tier-2 active lunges,
 * biome micro-behaviors & AI archetypes (wander, snapper, stationary_spawner, ranged_spitter,
 * charger, chase), applies O(n) SpatialHash separation, arena clamping, and active/contact damage.
 */
export function updateEnemiesAI(options: EnemyAIStepOptions): boolean {
  const {
    dtSec,
    layout,
    player,
    enemies,
    enemyProjectiles,
    enemyGrid,
    difficultyConfig = getDifficultyConfig(DEFAULT_DUNGEON_DIFFICULTY),
    biomeOrder = 1,
    rogueliteShooterConfig,
    rogueliteLungeConfig,
    fireProjectileFan,
    callbacks,
    rng,
    nextEntityId,
    damagePlayer,
    clampCircleInArena,
  } = options;

  const knockbackDecay = Math.exp(-12 * dtSec);
  const count = enemies.length;
  let defeated = false;

  // Count currently active Roguelite Tier-2 chargers to enforce screen readability soft cap
  let activeRogueliteLungers = 0;
  if (rogueliteLungeConfig?.enabled) {
    for (let k = 0; k < count; k += 1) {
      const e = enemies[k];
      if (
        e?.rogueliteLungeActive &&
        (e.chargePhase === 'telegraph' || e.chargePhase === 'charging')
      ) {
        activeRogueliteLungers += 1;
      }
    }
  }

  // Count currently telegraphing Roguelite Tier-3 ranged mobs to prevent synchronized bullet walls
  let activeRogueliteShooters = 0;
  const maxConcurrentRogueliteShooters = rogueliteShooterConfig?.enabled
    ? getRogueliteMaxConcurrentMobShooters(rogueliteShooterConfig.stageIndex)
    : 0;
  if (rogueliteShooterConfig?.enabled) {
    for (let k = 0; k < count; k += 1) {
      const e = enemies[k];
      if (e?.rogueliteShotTelegraphActive) {
        const eDef = ENEMIES_BY_ID.get(e.defId);
        if (eDef && eDef.tierInBiome === 3 && eDef.aiType !== 'ranged_spitter') {
          activeRogueliteShooters += 1;
        }
      }
    }
  }

  // In Roguelite mode, scale Boss direct melee/cross-beam hits with an independent Boss multiplier
  // without altering Boss projectiles (which scale via source='projectile', isBossSource=true) or mainline mode.
  const bossDirectMult = rogueliteLungeConfig?.enabled
    ? (rogueliteLungeConfig.bossDirectDamageMult ?? rogueliteLungeConfig.activeMeleeDamageMult)
    : undefined;
  const bossDirectMin = rogueliteLungeConfig?.bossDirectDamageMin ?? 1;
  const bossDirectDamagePlayer = (amount: number) =>
    damagePlayer(
      bossDirectMult !== undefined
        ? Math.max(bossDirectMin, Math.round(amount * bossDirectMult))
        : amount,
      true,
    );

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

  const emitEliteFan =
    fireProjectileFan ??
    ((
      source: EnemyEntity,
      centerAngleRad: number,
      c: number,
      spreadRad: number,
      speed: number,
      damage: number,
      color: string,
    ) => {
      emitBossProjectileFan(
        enemyProjectiles,
        () => nextEntityId('elite_proj'),
        source,
        centerAngleRad,
        c,
        spreadRad,
        speed,
        damage,
        color,
      );
    });

  enemyGrid.rebuild(enemies);

  for (let i = 0; i < count && i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy) continue;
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
    let eliteAttackHandledMotion = false;
    let finishEliteLungeAfterMove = false;
    let rogueliteLungeHandledMotion = false;
    let finishRogueliteLungeAfterMove = false;

    if (enemy.isBoss && enemy.bossId) {
      const bossRes = stepBossAI({
        enemy,
        dtSec,
        layout,
        player,
        toPlayerX,
        toPlayerY,
        distToPlayer,
        difficultyConfig,
        callbacks,
        damagePlayer: bossDirectDamagePlayer,
        rogueliteBossTuning: Boolean(rogueliteLungeConfig?.enabled),
        fireRing,
        fireFan,
      });
      desiredVx = bossRes.desiredVx;
      desiredVy = bossRes.desiredVy;
      if (bossRes.playerDefeated) {
        defeated = true;
      }
    } else {
      // Spicy Golden Elite telegraphed lunge (Biomes 1-3) or shot (Biomes 4-8).
      // Regular non-elite mobs remain 100% untouched (0 contact damage / 0 projectiles).
      if (enemy.isElite && difficultyConfig.eliteAttackEnabled) {
        if (enemy.eliteAttackCooldownSec === undefined) {
          enemy.eliteAttackCooldownSec = difficultyConfig.eliteInitialAttackDelaySec;
        }

        if (enemy.chargePhase === 'telegraph') {
          eliteAttackHandledMotion = true;
          enemy.eliteAttackTimerSec = (enemy.eliteAttackTimerSec ?? 0) - dtSec;
          if (enemy.eliteAttackTimerSec <= 0) {
            if (enemy.eliteAttackMode === 'lunge') {
              clearEnemyTelegraph(enemy);
              enemy.chargePhase = 'charging';
              enemy.eliteAttackTimerSec = difficultyConfig.eliteLungeDurationSec;
              enemy.eliteAttackHitPlayer = false;
              callbacks.onPlaySfx('swing_heavy', enemy.x);
              callbacks.onParticles?.({
                x: enemy.x,
                y: enemy.y,
                color: '#f43f5e',
                count: 8,
                speed: 120,
                size: 4,
                lifeSec: 0.28,
                shape: 'spark',
              });
            } else {
              const lockedAngles = enemy.telegraphAngles;
              if (lockedAngles && lockedAngles.length > 0) {
                if (fireProjectileFan) {
                  const lockedCount = lockedAngles.length;
                  const first = lockedAngles[0]!;
                  const last = lockedAngles[lockedCount - 1]!;
                  const center = lockedCount > 1 ? (first + last) * 0.5 : first;
                  const spread = lockedCount > 1 ? last - first : 0;
                  fireProjectileFan(
                    enemy,
                    center,
                    lockedCount,
                    spread,
                    difficultyConfig.eliteShotSpeed,
                    difficultyConfig.eliteAttackDamage,
                    '#ef4444',
                  );
                } else {
                  emitBossProjectileAngles(
                    enemyProjectiles,
                    () => nextEntityId('elite_proj'),
                    enemy,
                    lockedAngles,
                    difficultyConfig.eliteShotSpeed,
                    difficultyConfig.eliteAttackDamage,
                    '#ef4444',
                  );
                }
              } else {
                const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
                const shotCount = biomeOrder >= 6 ? 3 : 1;
                const spreadRad = shotCount > 1 ? difficultyConfig.eliteShotSpreadRad : 0;
                emitEliteFan(
                  enemy,
                  aimAngle,
                  shotCount,
                  spreadRad,
                  difficultyConfig.eliteShotSpeed,
                  difficultyConfig.eliteAttackDamage,
                  '#ef4444',
                );
              }
              callbacks.onPlaySfx('swing_light', enemy.x);
              callbacks.onParticles?.({
                x: enemy.x,
                y: enemy.y,
                color: '#f43f5e',
                count: 7,
                speed: 110,
                size: 3.8,
                lifeSec: 0.26,
                shape: 'spark',
              });
              clearEnemyTelegraph(enemy);
              enemy.chargePhase = 'idle';
              enemy.eliteAttackMode = undefined;
              enemy.eliteAttackTimerSec = 0;
              enemy.eliteAttackCooldownSec = difficultyConfig.eliteShotCooldownSec;
            }
          }
        } else if (enemy.chargePhase === 'charging') {
          eliteAttackHandledMotion = true;
          desiredVx = enemy.chargeDirX * difficultyConfig.eliteLungeSpeed;
          desiredVy = enemy.chargeDirY * difficultyConfig.eliteLungeSpeed;
          enemy.eliteAttackTimerSec = (enemy.eliteAttackTimerSec ?? 0) - dtSec;
          if (enemy.eliteAttackTimerSec <= 0) {
            finishEliteLungeAfterMove = true;
          }
        } else if (enemy.chargePhase === 'idle') {
          if (enemy.telegraphKind !== undefined) {
            clearEnemyTelegraph(enemy);
          }
          enemy.eliteAttackCooldownSec = Math.max(0, enemy.eliteAttackCooldownSec - dtSec);
          const isLungeBiome = biomeOrder <= difficultyConfig.eliteLungeMaxBiomeOrder;
          const triggerRange = isLungeBiome
            ? difficultyConfig.eliteLungeRangePx
            : difficultyConfig.eliteShotRangePx;
          if (enemy.eliteAttackCooldownSec <= 0 && distToPlayer <= triggerRange) {
            eliteAttackHandledMotion = true;
            enemy.chargePhase = 'telegraph';
            enemy.eliteAttackMode = isLungeBiome ? 'lunge' : 'shot';
            const telegraphDur = isLungeBiome
              ? difficultyConfig.eliteLungeTelegraphSec
              : difficultyConfig.eliteShotTelegraphSec;
            enemy.eliteAttackTimerSec = telegraphDur;
            enemy.eliteAttackHitPlayer = false;
            enemy.inkDashSec = 0;
            if (distToPlayer > 1e-3) {
              enemy.chargeDirX = toPlayerX / distToPlayer;
              enemy.chargeDirY = toPlayerY / distToPlayer;
            } else {
              enemy.chargeDirX = 1;
              enemy.chargeDirY = 0;
            }
            const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
            if (!enemy.telegraphAngles) {
              enemy.telegraphAngles = [];
            }
            const angles = enemy.telegraphAngles;
            angles.length = 0;
            enemy.telegraphDurationSec = telegraphDur;
            if (isLungeBiome) {
              enemy.telegraphKind = 'lunge';
              angles.push(aimAngle);
              enemy.telegraphRangePx = computeClippedLungeRangePx(
                enemy.x,
                enemy.y,
                enemy.radius,
                aimAngle,
                difficultyConfig.eliteLungeSpeed * difficultyConfig.eliteLungeDurationSec,
                layout,
              );
              callbacks.onPlaySfx('threat_melee', enemy.x);
            } else {
              enemy.telegraphKind = 'fan';
              enemy.telegraphRangePx = undefined;
              const shotCount = biomeOrder >= 6 ? 3 : 1;
              if (shotCount === 1) {
                angles.push(aimAngle);
              } else {
                const halfSpread = difficultyConfig.eliteShotSpreadRad * 0.5;
                angles.push(aimAngle - halfSpread, aimAngle, aimAngle + halfSpread);
              }
              callbacks.onPlaySfx('threat_ranged', enemy.x);
            }
          }
        }
      }

      // Roguelite-only WYSIWYG telegraphed lunge for Tier-2 normal mobs.
      // Strictly inactive in mainline mode (rogueliteLungeConfig is undefined).
      if (
        rogueliteLungeConfig?.enabled &&
        !enemy.isElite &&
        !enemy.isBoss &&
        def &&
        def.tierInBiome === 2 &&
        def.aiType !== 'stationary_spawner' &&
        def.aiType !== 'snapper' &&
        def.aiType !== 'ranged_spitter'
      ) {
        if (enemy.rogueliteLungeActive && enemy.chargePhase === 'telegraph') {
          rogueliteLungeHandledMotion = true;
          enemy.rogueliteLungeTimerSec = (enemy.rogueliteLungeTimerSec ?? 0) - dtSec;
          if (enemy.rogueliteLungeTimerSec <= 0) {
            clearEnemyTelegraph(enemy);
            enemy.chargePhase = 'charging';
            enemy.rogueliteLungeTimerSec = rogueliteLungeConfig.lungeDurationSec;
            enemy.rogueliteLungeHitPlayer = false;
            callbacks.onPlaySfx('swing_light', enemy.x, {
              volumeScale: 0.45,
              pitchScale: 1.08,
            });
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#fb923c',
              count: 5,
              speed: 105,
              size: 3.4,
              lifeSec: 0.22,
              shape: 'spark',
            });
          }
        } else if (enemy.rogueliteLungeActive && enemy.chargePhase === 'charging') {
          rogueliteLungeHandledMotion = true;
          desiredVx = enemy.chargeDirX * rogueliteLungeConfig.lungeSpeed;
          desiredVy = enemy.chargeDirY * rogueliteLungeConfig.lungeSpeed;
          enemy.rogueliteLungeTimerSec = (enemy.rogueliteLungeTimerSec ?? 0) - dtSec;
          if (enemy.rogueliteLungeTimerSec <= 0) {
            finishRogueliteLungeAfterMove = true;
          }
        } else {
          if (enemy.rogueliteLungeActive) {
            enemy.rogueliteLungeActive = false;
            clearEnemyTelegraph(enemy);
          }
          if (enemy.rogueliteLungeCooldownSec === undefined) {
            enemy.rogueliteLungeCooldownSec =
              rogueliteLungeConfig.initialDelaySec * (0.6 + rng() * 0.6);
          }
          enemy.rogueliteLungeCooldownSec = Math.max(0, enemy.rogueliteLungeCooldownSec - dtSec);
          if (
            enemy.chargePhase === 'idle' &&
            enemy.rogueliteLungeCooldownSec <= 0 &&
            distToPlayer <= rogueliteLungeConfig.triggerRangePx &&
            distToPlayer >= 36 &&
            activeRogueliteLungers < rogueliteLungeConfig.maxConcurrentChargers
          ) {
            activeRogueliteLungers += 1;
            rogueliteLungeHandledMotion = true;
            enemy.chargePhase = 'telegraph';
            enemy.rogueliteLungeActive = true;
            enemy.rogueliteLungeTimerSec = rogueliteLungeConfig.telegraphSec;
            enemy.rogueliteLungeHitPlayer = false;
            enemy.inkDashSec = 0;
            enemy.chargeDirX = toPlayerX / distToPlayer;
            enemy.chargeDirY = toPlayerY / distToPlayer;
            const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
            if (!enemy.telegraphAngles) {
              enemy.telegraphAngles = [];
            }
            enemy.telegraphAngles.length = 0;
            enemy.telegraphAngles.push(aimAngle);
            enemy.telegraphKind = 'lunge';
            enemy.telegraphDurationSec = rogueliteLungeConfig.telegraphSec;
            enemy.telegraphRangePx = computeClippedLungeRangePx(
              enemy.x,
              enemy.y,
              enemy.radius,
              aimAngle,
              rogueliteLungeConfig.lungeSpeed * rogueliteLungeConfig.lungeDurationSec,
              layout,
            );
          }
        }
      }

      if (!eliteAttackHandledMotion && !rogueliteLungeHandledMotion) {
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
          const projDmg = def.aiParams?.['projectileDamage'] ?? HP_PER_CHEF_HAT;
          if (rogueliteShooterConfig?.enabled && enemy.rogueliteShotTelegraphActive) {
            if (distToPlayer > 220 && enemy.moveSpeed > 0) {
              desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed * 0.3;
              desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed * 0.3;
            }
            enemy.rogueliteShotTelegraphSec = (enemy.rogueliteShotTelegraphSec ?? 0) - dtSec;
            if (enemy.rogueliteShotTelegraphSec <= 0) {
              const lockedAngle =
                enemy.telegraphAngles && enemy.telegraphAngles.length > 0
                  ? enemy.telegraphAngles[0]!
                  : Math.atan2(toPlayerY, toPlayerX);
              enemy.rogueliteShotTelegraphActive = false;
              enemy.rogueliteShotTelegraphSec = 0;
              clearEnemyTelegraph(enemy);
              enemy.aiTimerSec = fireCd;
              callbacks.onPlaySfx('threat_ranged', enemy.x);
              enemyProjectiles.push({
                id: nextEntityId('proj'),
                x: enemy.x,
                y: enemy.y,
                vx: Math.cos(lockedAngle) * projSpeed,
                vy: Math.sin(lockedAngle) * projSpeed,
                radius: 7,
                damage: projDmg,
                color: '#ef4444',
                remainingSec: 2.5,
              });
            }
          } else {
            if (distToPlayer > 220 && enemy.moveSpeed > 0) {
              desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
              desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
            }
            enemy.aiTimerSec -= dtSec;
            if (enemy.aiTimerSec <= 0 && distToPlayer > 1e-3 && distToPlayer < 480) {
              if (rogueliteShooterConfig?.enabled) {
                const aimAngle = Math.atan2(toPlayerY, toPlayerX);
                enemy.rogueliteShotTelegraphActive = true;
                enemy.rogueliteShotTelegraphSec = ROGUELITE_MOB_SHOT_TELEGRAPH_SEC;
                if (!enemy.telegraphAngles) {
                  enemy.telegraphAngles = [];
                }
                enemy.telegraphAngles.length = 0;
                enemy.telegraphAngles.push(aimAngle);
                enemy.telegraphKind = 'fan';
                enemy.telegraphDurationSec = ROGUELITE_MOB_SHOT_TELEGRAPH_SEC;
                desiredVx *= 0.3;
                desiredVy *= 0.3;
              } else {
                enemy.aiTimerSec = fireCd;
                callbacks.onPlaySfx('threat_ranged', enemy.x);
                enemyProjectiles.push({
                  id: nextEntityId('proj'),
                  x: enemy.x,
                  y: enemy.y,
                  vx: (toPlayerX / distToPlayer) * projSpeed,
                  vy: (toPlayerY / distToPlayer) * projSpeed,
                  radius: 7,
                  damage: projDmg,
                  color: '#ef4444',
                  remainingSec: 2.5,
                });
              }
            }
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
              callbacks.onPlaySfx('threat_melee', enemy.x);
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

      // Roguelite-only periodic ranged shots strictly for tier 3 mobs (tier 2 mobs focus on active lunges).
      // Strictly inactive in mainline mode (rogueliteShooterConfig is undefined).
      if (
        rogueliteShooterConfig?.enabled &&
        !(enemy.isElite && difficultyConfig.eliteAttackEnabled) &&
        def &&
        def.tierInBiome === 3 &&
        def.aiType !== 'ranged_spitter'
      ) {
        const baseCd = Math.max(3.1, 4.1 - (rogueliteShooterConfig.stageIndex - 1) * 0.14);
        if (enemy.rogueliteShotTelegraphActive) {
          desiredVx *= 0.3;
          desiredVy *= 0.3;
          enemy.rogueliteShotTelegraphSec = (enemy.rogueliteShotTelegraphSec ?? 0) - dtSec;
          if (enemy.rogueliteShotTelegraphSec <= 0) {
            const lockedAngles =
              enemy.telegraphAngles && enemy.telegraphAngles.length > 0
                ? enemy.telegraphAngles
                : [Math.atan2(toPlayerY, toPlayerX)];
            const allowedCount = Math.min(
              lockedAngles.length,
              Math.max(0, rogueliteShooterConfig.maxRoomProjectiles - enemyProjectiles.length),
            );
            const isFanVolley = lockedAngles.length > 1;
            const shotSpeed = isFanVolley
              ? Math.round(rogueliteShooterConfig.bulletSpeed * 0.92)
              : rogueliteShooterConfig.bulletSpeed;

            if (allowedCount > 0) {
              for (let s = 0; s < allowedCount; s += 1) {
                const angle = lockedAngles[s]!;
                enemyProjectiles.push({
                  id: nextEntityId('rl_mob_proj'),
                  x: enemy.x,
                  y: enemy.y,
                  vx: Math.cos(angle) * shotSpeed,
                  vy: Math.sin(angle) * shotSpeed,
                  radius: 7,
                  damage: rogueliteShooterConfig.bulletDamage,
                  color: '#ef4444',
                  remainingSec: 3.2,
                  destructible: true,
                });
              }
              callbacks.onPlaySfx('threat_ranged', enemy.x, {
                volumeScale: 0.42,
                pitchScale: 1.15,
              });
              callbacks.onParticles?.({
                x: enemy.x,
                y: enemy.y,
                color: '#ef4444',
                count: 5,
                speed: 95,
                size: 3.4,
                lifeSec: 0.2,
                shape: 'spark',
              });
              enemy.rogueliteShotCooldownSec = baseCd * (0.85 + rng() * 0.3);
            } else {
              enemy.rogueliteShotCooldownSec = 0.25;
            }
            enemy.rogueliteShotTelegraphActive = false;
            enemy.rogueliteShotTelegraphSec = 0;
            activeRogueliteShooters = Math.max(0, activeRogueliteShooters - 1);
            clearEnemyTelegraph(enemy);
          }
        } else {
          if (enemy.rogueliteShotCooldownSec === undefined) {
            enemy.rogueliteShotCooldownSec = baseCd * (0.45 + rng() * 0.55);
          }
          const nextCd = enemy.rogueliteShotCooldownSec - dtSec;
          const inRange = distToPlayer >= 110 && distToPlayer <= 520;
          if (nextCd <= 0) {
            if (
              inRange &&
              distToPlayer > 1e-3 &&
              activeRogueliteShooters < maxConcurrentRogueliteShooters &&
              enemyProjectiles.length < rogueliteShooterConfig.maxRoomProjectiles
            ) {
              const isDoubleVolley =
                rogueliteShooterConfig.stageIndex >= 6 && def.tierInBiome === 3;
              const desiredShotCount = isDoubleVolley ? 2 : 1;
              const allowedCount = Math.min(
                desiredShotCount,
                Math.max(0, rogueliteShooterConfig.maxRoomProjectiles - enemyProjectiles.length),
              );
              if (allowedCount > 0) {
                const spreadRad = allowedCount > 1 ? 0.26 : 0;
                const aimAngle = Math.atan2(toPlayerY, toPlayerX);
                if (!enemy.telegraphAngles) {
                  enemy.telegraphAngles = [];
                }
                enemy.telegraphAngles.length = 0;
                for (let s = 0; s < allowedCount; s += 1) {
                  const offset = allowedCount > 1 ? (s / (allowedCount - 1) - 0.5) * spreadRad : 0;
                  enemy.telegraphAngles.push(aimAngle + offset);
                }
                enemy.telegraphKind = 'fan';
                enemy.telegraphDurationSec = ROGUELITE_MOB_SHOT_TELEGRAPH_SEC;
                enemy.rogueliteShotTelegraphActive = true;
                enemy.rogueliteShotTelegraphSec = ROGUELITE_MOB_SHOT_TELEGRAPH_SEC;
                enemy.rogueliteShotCooldownSec = 0;
                activeRogueliteShooters += 1;
                desiredVx *= 0.3;
                desiredVy *= 0.3;
              } else {
                enemy.rogueliteShotCooldownSec = 0.25;
              }
            } else {
              enemy.rogueliteShotCooldownSec = 0.25;
            }
          } else {
            enemy.rogueliteShotCooldownSec = nextCd;
          }
        }
      }
    }

    let sepX = 0;
    let sepY = 0;
    if (
      enemy.moveSpeed > 0 &&
      enemy.chargePhase !== 'dashing' &&
      enemy.chargePhase !== 'charging' &&
      !eliteAttackHandledMotion &&
      !rogueliteLungeHandledMotion
    ) {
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

    if (enemy.isBoss || enemy.isElite) {
      enemy.knockbackVx = 0;
      enemy.knockbackVy = 0;
    }

    enemy.vx = desiredVx + sepX + enemy.knockbackVx;
    enemy.vy = desiredVy + sepY + enemy.knockbackVy;
    enemy.knockbackVx *= knockbackDecay;
    enemy.knockbackVy *= knockbackDecay;

    enemy.x += enemy.vx * dtSec;
    enemy.y += enemy.vy * dtSec;

    // Roguelite-only Boss anti-cheese: Bosses smash solid obstacles on contact while charging or chasing
    if (enemy.isBoss && rogueliteLungeConfig?.enabled && layout.obstacles.length > 0) {
      const mutableObstacles = layout.obstacles as RectObstacle[];
      for (let obsIdx = mutableObstacles.length - 1; obsIdx >= 0; obsIdx -= 1) {
        const obs = mutableObstacles[obsIdx]!;
        if (!obs.solid) continue;
        if (distancePointToRect(enemy.x, enemy.y, obs) <= enemy.radius + 6) {
          const obsCenterX = obs.x + obs.width * 0.5;
          const obsCenterY = obs.y + obs.height * 0.5;
          mutableObstacles.splice(obsIdx, 1);
          callbacks.onParticles?.({
            x: obsCenterX,
            y: obsCenterY,
            color: obs.fillColor || '#94a3b8',
            count: 14,
            speed: 190,
            size: 5,
            lifeSec: 0.42,
            shape: 'spark',
          });
          callbacks.onCameraShake(3.5, 0.14);
          callbacks.onPlaySfx('hammer', obsCenterX, { volumeScale: 0.45, pitchScale: 0.85 });
        }
      }
    }

    clampCircleInArena(enemy, enemy.radius, layout);

    const contactDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    const minContact = player.radius + enemy.radius - 2;
    if (contactDist < minContact) {
      if (contactDist > 1e-4 && enemy.moveSpeed > 0 && !enemy.isBoss && !enemy.isElite) {
        const push = minContact - contactDist;
        enemy.x -= ((player.x - enemy.x) / contactDist) * push;
        enemy.y -= ((player.y - enemy.y) / contactDist) * push;
      }
      if (
        enemy.isElite &&
        !enemy.isBoss &&
        enemy.chargePhase === 'charging' &&
        enemy.eliteAttackMode === 'lunge' &&
        !enemy.eliteAttackHitPlayer &&
        difficultyConfig.eliteAttackEnabled &&
        difficultyConfig.eliteAttackDamage > 0
      ) {
        enemy.eliteAttackHitPlayer = true;
        const eliteLungeDamage =
          rogueliteLungeConfig?.enabled && rogueliteLungeConfig.activeMeleeDamageMult !== undefined
            ? Math.max(
                1,
                Math.round(
                  difficultyConfig.eliteAttackDamage * rogueliteLungeConfig.activeMeleeDamageMult,
                ),
              )
            : difficultyConfig.eliteAttackDamage;
        if (damagePlayer(eliteLungeDamage)) {
          defeated = true;
        }
      }
      if (
        rogueliteLungeConfig?.enabled &&
        enemy.rogueliteLungeActive &&
        enemy.chargePhase === 'charging' &&
        !enemy.rogueliteLungeHitPlayer &&
        rogueliteLungeConfig.damage > 0
      ) {
        enemy.rogueliteLungeHitPlayer = true;
        if (damagePlayer(rogueliteLungeConfig.damage)) {
          defeated = true;
        }
      }
      if (enemy.contactDamage > 0 && damagePlayer(enemy.contactDamage)) {
        defeated = true;
      }
    }

    if (finishEliteLungeAfterMove) {
      clearEnemyTelegraph(enemy);
      enemy.chargePhase = 'idle';
      enemy.eliteAttackMode = undefined;
      enemy.eliteAttackTimerSec = 0;
      enemy.eliteAttackHitPlayer = false;
      enemy.eliteAttackCooldownSec = difficultyConfig.eliteLungeCooldownSec;
    }

    if (finishRogueliteLungeAfterMove && rogueliteLungeConfig) {
      clearEnemyTelegraph(enemy);
      enemy.chargePhase = 'idle';
      enemy.rogueliteLungeActive = false;
      enemy.rogueliteLungeTimerSec = 0;
      enemy.rogueliteLungeHitPlayer = false;
      enemy.rogueliteLungeCooldownSec = rogueliteLungeConfig.cooldownSec * (0.85 + rng() * 0.3);
    }
  }

  return defeated;
}
