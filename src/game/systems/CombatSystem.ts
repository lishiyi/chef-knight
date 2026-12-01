import { PLAYER_BASE_STATS } from '@/config/constants';
import {
  ENEMIES_BY_ID,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
  type BiomeId,
} from '@/data';
import type { CombatComponent, HealthComponent } from '@/game/components';
import type {
  DungeonChestEntity,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SlashArcEffect,
} from '@/game/core/DungeonEntities';
import type { EventBus } from '@/game/core/EventBus';
import type { SceneLayout } from '@/game/core/SceneLayout';
import {
  resolveCircleVsRect,
  type PlayerSpatialState,
} from './MovementSystem';
import type { IGameSystem } from './types';

const SLASH_EFFECT_DURATION_SEC = 0.16;
const ENEMY_HIT_FLASH_SEC = 0.1;
const ENEMY_KNOCKBACK_SPEED = 260;
const PLAYER_IFRAMES_SEC = 0.65;
const PLAYER_HIT_FLASH_SEC = 0.16;
const LOOT_POP_SETTLE_SEC = 0.16;
const LOOT_MAGNET_SPEED = 390;

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Pure geometric intersection check between a circular target and a sweeping attack cone.
 * Includes edge angular slack based on target radius for responsive melee feel.
 */
export function isCircleInCone(options: {
  targetX: number;
  targetY: number;
  targetRadius: number;
  originX: number;
  originY: number;
  aimAngleRad: number;
  arcDeg: number;
  range: number;
}): boolean {
  const {
    targetX,
    targetY,
    targetRadius,
    originX,
    originY,
    aimAngleRad,
    arcDeg,
    range,
  } = options;

  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);

  if (dist > range + targetRadius) {
    return false;
  }

  if (dist <= targetRadius + 4) {
    return true;
  }

  const angleToTarget = Math.atan2(dy, dx);
  const delta = Math.abs(normalizeAngleRad(angleToTarget - aimAngleRad));
  const halfArcRad = ((arcDeg * Math.PI) / 180) / 2;
  const angularSlack = Math.asin(Math.min(1, targetRadius / dist));

  return delta <= halfArcRad + angularSlack;
}

export interface CombatStepCallbacks {
  readonly onLootPicked: (ingredientId: string, quantity: number) => void;
  readonly onEnemyDefeated: (enemyDefId: string) => void;
  readonly onChestOpened: (chest: DungeonChestEntity) => void;
  readonly onScrollCollected: (recipeId: string) => void;
  readonly onSpawnerEmitChild: (parent: EnemyEntity) => void;
  readonly onFloatingText: (
    x: number,
    y: number,
    text: string,
    color: string,
  ) => void;
}

export interface CombatStepResult {
  readonly changed: boolean;
  readonly playerDefeated: boolean;
  readonly openedBigChest: boolean;
  readonly enteredDescentPortal: boolean;
}

/**
 * Handles sweeping-cone attacks, chase/spawner enemy AI, contact damage with i-frames,
 * guaranteed exclusive ingredient drops, magnet pickup, chests, recipe scrolls,
 * and layer descent portals.
 */
export class CombatSystem implements IGameSystem {
  readonly name = 'CombatSystem';

  readonly playerHealth: HealthComponent = {
    current: PLAYER_BASE_STATS.maxHp,
    max: PLAYER_BASE_STATS.maxHp,
    invulnerableTimerSec: 0,
    hitFlashTimerSec: 0,
  };

  readonly playerCombat: CombatComponent = {
    damage: PLAYER_BASE_STATS.baseDamage,
    attackCooldownSec: PLAYER_BASE_STATS.attackCooldownSec,
    cooldownRemainingSec: 0,
    attackArcDeg: PLAYER_BASE_STATS.attackArcDeg,
    attackRange: PLAYER_BASE_STATS.attackRange,
    aimAngleRad: -Math.PI / 2,
  };

  readonly enemies: EnemyEntity[] = [];
  readonly lootDrops: LootDropEntity[] = [];
  readonly slashEffects: SlashArcEffect[] = [];
  readonly chests: DungeonChestEntity[] = [];
  readonly scrolls: RecipeScrollEntity[] = [];
  descentPortal: LayerPortalEntity | null = null;

  private eventBus: EventBus | null = null;
  private lootSeq = 0;

  init(eventBus: EventBus): void {
    this.eventBus = eventBus;
  }

  update(_dtSec: number): void {
    // Driven via stepCombat() during active dungeon runs.
  }

  /** Clears per-layer entities when moving down to the next layer without resetting player HP. */
  clearLayerEntities(): void {
    this.enemies.length = 0;
    this.lootDrops.length = 0;
    this.slashEffects.length = 0;
    this.chests.length = 0;
    this.scrolls.length = 0;
    this.descentPortal = null;
  }

  resetRun(): void {
    this.clearLayerEntities();
    this.lootSeq = 0;

    this.playerHealth.max = PLAYER_BASE_STATS.maxHp;
    this.playerHealth.current = PLAYER_BASE_STATS.maxHp;
    this.playerHealth.invulnerableTimerSec = 0;
    this.playerHealth.hitFlashTimerSec = 0;

    this.playerCombat.damage = PLAYER_BASE_STATS.baseDamage;
    this.playerCombat.attackCooldownSec = PLAYER_BASE_STATS.attackCooldownSec;
    this.playerCombat.cooldownRemainingSec = 0;
    this.playerCombat.attackArcDeg = PLAYER_BASE_STATS.attackArcDeg;
    this.playerCombat.attackRange = PLAYER_BASE_STATS.attackRange;
  }

  dispose(): void {
    this.resetRun();
    this.eventBus = null;
  }

  healPlayerFull(): void {
    this.playerHealth.current = this.playerHealth.max;
  }

  /** Debug action: defeats every active enemy on screen with normal drops & events. */
  clearAllEnemies(options: {
    biomeId: BiomeId;
    callbacks: Pick<
      CombatStepCallbacks,
      'onEnemyDefeated' | 'onFloatingText'
    >;
    rng?: () => number;
  }): number {
    const { biomeId, callbacks, rng = Math.random } = options;
    const defeatedCount = this.enemies.length;
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      this.enemies.splice(i, 1);
      callbacks.onFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 6,
        `-${enemy.hp}`,
        '#fef08a',
      );
      this.eventBus?.emit('enemy:killed', {
        enemyId: enemy.defId,
        biomeId,
        x: enemy.x,
        y: enemy.y,
      });
      callbacks.onEnemyDefeated(enemy.defId);
      this.spawnGuaranteedDrop(enemy, rng);
    }
    return defeatedCount;
  }

  stepCombat(options: {
    dtSec: number;
    layout: SceneLayout;
    player: Readonly<PlayerSpatialState>;
    attackRequested: boolean;
    biomeId: BiomeId;
    godMode: boolean;
    oneHitKill: boolean;
    callbacks: CombatStepCallbacks;
    rng?: () => number;
  }): CombatStepResult {
    const {
      dtSec,
      layout,
      player,
      attackRequested,
      biomeId,
      godMode,
      oneHitKill,
      callbacks,
      rng = Math.random,
    } = options;

    let changed = false;
    this.playerCombat.aimAngleRad = player.aimAngleRad;

    if (this.playerCombat.cooldownRemainingSec > 0) {
      this.playerCombat.cooldownRemainingSec = Math.max(
        0,
        this.playerCombat.cooldownRemainingSec - dtSec,
      );
    }
    if (this.playerHealth.invulnerableTimerSec > 0) {
      this.playerHealth.invulnerableTimerSec = Math.max(
        0,
        this.playerHealth.invulnerableTimerSec - dtSec,
      );
    }
    if (this.playerHealth.hitFlashTimerSec > 0) {
      this.playerHealth.hitFlashTimerSec = Math.max(
        0,
        this.playerHealth.hitFlashTimerSec - dtSec,
      );
    }

    for (let i = this.slashEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.slashEffects[i]!;
      fx.elapsedSec += dtSec;
      if (fx.elapsedSec >= fx.durationSec) {
        this.slashEffects.splice(i, 1);
      }
    }

    // 1) Player sweeping-cone attack
    if (attackRequested && this.playerCombat.cooldownRemainingSec <= 0) {
      this.executeSweepAttack(player, biomeId, oneHitKill, callbacks, rng);
      changed = true;
    }

    // 2) Enemy AI, soft separation, obstacle collision & player contact damage
    const playerDefeated = this.updateEnemies(
      dtSec,
      layout,
      player,
      godMode,
      callbacks,
    );
    if (playerDefeated) {
      changed = true;
    }

    // 3) Loot drop magnet & pickup
    if (this.updateLootDrops(dtSec, layout, player, callbacks)) {
      changed = true;
    }

    // 4) Dungeon chests (Green Gems & Layer 4 Big Chest)
    let openedBigChest = false;
    for (const chest of this.chests) {
      if (chest.opened) continue;
      const dist = Math.hypot(player.x - chest.x, player.y - chest.y);
      if (dist <= player.radius + chest.radius + 10) {
        chest.opened = true;
        changed = true;
        callbacks.onChestOpened(chest);
        this.eventBus?.emit('chest:opened', {
          greenGems: chest.greenGems,
          isBigChest: chest.isBigChest,
        });
        callbacks.onFloatingText(
          chest.x,
          chest.y - chest.radius - 10,
          chest.isBigChest
            ? `👑 大宝箱 +${chest.greenGems} 💚`
            : `+${chest.greenGems} 💚`,
          '#4ade80',
        );
        if (chest.isBigChest) {
          openedBigChest = true;
        }
      }
    }

    // 5) Recipe Scrolls
    for (let i = this.scrolls.length - 1; i >= 0; i -= 1) {
      const scroll = this.scrolls[i]!;
      if (scroll.collected) continue;
      const dist = Math.hypot(player.x - scroll.x, player.y - scroll.y);
      if (dist <= player.radius + scroll.radius + 10) {
        scroll.collected = true;
        this.scrolls.splice(i, 1);
        changed = true;
        callbacks.onScrollCollected(scroll.recipeId);
        const recipe = RECIPES_BY_ID.get(scroll.recipeId);
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 20,
          `📜 解锁 ${recipe?.nameZh ?? scroll.recipeId}!`,
          '#c4b5fd',
        );
      }
    }

    // 6) Layer Descent Portal
    let enteredDescentPortal = false;
    if (this.descentPortal) {
      const dist = Math.hypot(
        player.x - this.descentPortal.x,
        player.y - this.descentPortal.y,
      );
      if (dist <= player.radius + this.descentPortal.radius) {
        enteredDescentPortal = true;
        changed = true;
      }
    }

    return {
      changed,
      playerDefeated,
      openedBigChest,
      enteredDescentPortal,
    };
  }

  private executeSweepAttack(
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    oneHitKill: boolean,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): void {
    this.playerCombat.cooldownRemainingSec = this.playerCombat.attackCooldownSec;
    this.slashEffects.push({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcDeg: this.playerCombat.attackArcDeg,
      range: this.playerCombat.attackRange,
      elapsedSec: 0,
      durationSec: SLASH_EFFECT_DURATION_SEC,
    });

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      const hit = isCircleInCone({
        targetX: enemy.x,
        targetY: enemy.y,
        targetRadius: enemy.radius,
        originX: player.x,
        originY: player.y,
        aimAngleRad: player.aimAngleRad,
        arcDeg: this.playerCombat.attackArcDeg,
        range: this.playerCombat.attackRange,
      });

      if (!hit) continue;

      const dmg = oneHitKill ? enemy.maxHp : this.playerCombat.damage;
      enemy.hp -= dmg;
      enemy.hitFlashTimerSec = ENEMY_HIT_FLASH_SEC;

      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy);
      const knockSpeed = enemy.moveSpeed > 0 ? ENEMY_KNOCKBACK_SPEED : 60;
      if (dist > 1e-4) {
        enemy.knockbackVx = (dx / dist) * knockSpeed;
        enemy.knockbackVy = (dy / dist) * knockSpeed;
      } else {
        enemy.knockbackVx = Math.cos(player.aimAngleRad) * knockSpeed;
        enemy.knockbackVy = Math.sin(player.aimAngleRad) * knockSpeed;
      }

      this.eventBus?.emit('combat:hit', {
        targetId: enemy.id,
        damage: dmg,
        x: enemy.x,
        y: enemy.y,
      });
      callbacks.onFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 6,
        `-${dmg}`,
        '#fef08a',
      );

      if (enemy.hp <= 0) {
        this.enemies.splice(i, 1);
        this.eventBus?.emit('enemy:killed', {
          enemyId: enemy.defId,
          biomeId,
          x: enemy.x,
          y: enemy.y,
        });
        callbacks.onEnemyDefeated(enemy.defId);
        this.spawnGuaranteedDrop(enemy, rng);
      }
    }
  }

  private spawnGuaranteedDrop(enemy: EnemyEntity, rng: () => number): void {
    const def = ENEMIES_BY_ID.get(enemy.defId);
    if (!def) return;

    const { ingredientId, minQty, maxQty } = def.guaranteedDrop;
    const span = Math.max(0, maxQty - minQty);
    const quantity = minQty + Math.floor(rng() * (span + 1));
    if (quantity <= 0) return;

    const angle = rng() * Math.PI * 2;
    const popSpeed = 95 + rng() * 55;
    this.lootSeq += 1;
    this.lootDrops.push({
      id: `loot_${this.lootSeq}`,
      ingredientId,
      quantity,
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * popSpeed,
      vy: Math.sin(angle) * popSpeed,
      ageSec: 0,
      magnetized: false,
    });
  }

  private updateEnemies(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
  ): boolean {
    const knockbackDecay = Math.exp(-12 * dtSec);
    const count = this.enemies.length;

    for (let i = 0; i < count; i += 1) {
      const enemy = this.enemies[i]!;
      const def = ENEMIES_BY_ID.get(enemy.defId);
      if (enemy.hitFlashTimerSec > 0) {
        enemy.hitFlashTimerSec = Math.max(0, enemy.hitFlashTimerSec - dtSec);
      }

      // Stationary spawner behavior (e.g. Spider Eggs on Layers 3–4)
      if (def?.aiType === 'stationary_spawner') {
        const maxChildren = def.aiParams?.['maxChildren'] ?? 3;
        const interval = def.aiParams?.['spawnIntervalSec'] ?? 4.5;
        enemy.aiTimerSec -= dtSec;
        if (enemy.aiTimerSec <= 0 && enemy.spawnedChildrenCount < maxChildren) {
          enemy.aiTimerSec = interval;
          enemy.spawnedChildrenCount += 1;
          callbacks.onSpawnerEmitChild(enemy);
        }
      }

      const toPlayerX = player.x - enemy.x;
      const toPlayerY = player.y - enemy.y;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
      let desiredVx = 0;
      let desiredVy = 0;
      if (distToPlayer > 1e-3 && enemy.moveSpeed > 0) {
        desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
        desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
      }

      let sepX = 0;
      let sepY = 0;
      if (enemy.moveSpeed > 0) {
        for (let j = 0; j < count; j += 1) {
          if (i === j) continue;
          const other = this.enemies[j]!;
          const dx = enemy.x - other.x;
          const dy = enemy.y - other.y;
          const minSep = enemy.radius + other.radius + 6;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1e-6 && distSq < minSep * minSep) {
            const dist = Math.sqrt(distSq);
            const strength = (minSep - dist) / minSep;
            sepX += (dx / dist) * strength * 110;
            sepY += (dy / dist) * strength * 110;
          }
        }
      }

      enemy.vx = desiredVx + sepX + enemy.knockbackVx;
      enemy.vy = desiredVy + sepY + enemy.knockbackVy;
      enemy.knockbackVx *= knockbackDecay;
      enemy.knockbackVy *= knockbackDecay;

      enemy.x += enemy.vx * dtSec;
      enemy.y += enemy.vy * dtSec;
      this.clampCircleInArena(enemy, enemy.radius, layout);

      const contactDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
      const minContact = player.radius + enemy.radius - 2;
      if (contactDist < minContact) {
        if (contactDist > 1e-4 && enemy.moveSpeed > 0) {
          const push = minContact - contactDist;
          enemy.x -= ((player.x - enemy.x) / contactDist) * push;
          enemy.y -= ((player.y - enemy.y) / contactDist) * push;
        }

        if (!godMode && this.playerHealth.invulnerableTimerSec <= 0) {
          const dmg = enemy.contactDamage;
          this.playerHealth.current = Math.max(0, this.playerHealth.current - dmg);
          this.playerHealth.invulnerableTimerSec = PLAYER_IFRAMES_SEC;
          this.playerHealth.hitFlashTimerSec = PLAYER_HIT_FLASH_SEC;
          callbacks.onFloatingText(
            player.x,
            player.y - player.radius - 10,
            `-${dmg}`,
            '#fb7185',
          );

          if (this.playerHealth.current <= 0) {
            return true;
          }
        }
      }
    }

    return false;
  }

  private updateLootDrops(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    callbacks: CombatStepCallbacks,
  ): boolean {
    let pickedAny = false;
    const popDecay = Math.exp(-8 * dtSec);
    const pickupRadius = PLAYER_BASE_STATS.pickupRadius;

    for (let i = this.lootDrops.length - 1; i >= 0; i -= 1) {
      const drop = this.lootDrops[i]!;
      drop.ageSec += dtSec;

      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const dist = Math.hypot(dx, dy);

      if (drop.ageSec >= LOOT_POP_SETTLE_SEC && dist <= pickupRadius) {
        drop.magnetized = true;
      }

      if (drop.magnetized && dist > 1e-3) {
        drop.vx = (dx / dist) * LOOT_MAGNET_SPEED;
        drop.vy = (dy / dist) * LOOT_MAGNET_SPEED;
      } else {
        drop.vx *= popDecay;
        drop.vy *= popDecay;
      }

      drop.x += drop.vx * dtSec;
      drop.y += drop.vy * dtSec;
      this.clampCircleInArena(drop, 12, layout);

      const postDist = Math.hypot(player.x - drop.x, player.y - drop.y);
      if (drop.ageSec >= LOOT_POP_SETTLE_SEC && postDist <= player.radius + 14) {
        this.lootDrops.splice(i, 1);
        callbacks.onLootPicked(drop.ingredientId, drop.quantity);
        const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 16,
          `+${drop.quantity} ${ing?.visual.icon ?? '🧺'}`,
          '#86efac',
        );
        pickedAny = true;
      }
    }

    return pickedAny;
  }

  private clampCircleInArena(
    pos: { x: number; y: number },
    radius: number,
    layout: SceneLayout,
  ): void {
    const minX = layout.wallThickness + radius;
    const maxX = Math.max(minX, layout.width - layout.wallThickness - radius);
    const minY = layout.wallThickness + radius;
    const maxY = Math.max(minY, layout.height - layout.wallThickness - radius);

    for (const obstacle of layout.obstacles) {
      if (!obstacle.solid) continue;
      resolveCircleVsRect(pos, radius, obstacle);
    }
    pos.x = Math.max(minX, Math.min(maxX, Number.isFinite(pos.x) ? pos.x : minX));
    pos.y = Math.max(minY, Math.min(maxY, Number.isFinite(pos.y) ? pos.y : minY));
  }
}
