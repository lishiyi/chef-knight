import {
  BIOMES_BY_ID,
  ENEMIES_BY_ID,
  type BiomeId,
  type LayerSpawnEntry,
} from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import type { EventBus } from '@/game/core/EventBus';
import type { SceneLayout } from '@/game/core/SceneLayout';
import { distancePointToRect } from './MovementSystem';
import type { IGameSystem } from './types';

const SAFE_PLAYER_SPAWN_DIST_PX = 220;
const INITIAL_WAVE_COUNT = 3;

/**
 * Data-driven dungeon enemy spawner reading src/data/stages.ts & src/data/enemies.ts.
 * Zero hardcoded enemy IDs in spawn logic.
 */
export class SpawnSystem implements IGameSystem {
  readonly name = 'SpawnSystem';

  private spawnTimerSec = 0;
  private initialWaveSpawned = false;
  private entitySeq = 0;

  init(_eventBus: EventBus): void {
    // Driven explicitly by GameEngine during active dungeon frames.
  }

  update(_dtSec: number): void {
    // Handled via stepSpawning() in dungeon scene.
  }

  resetRun(): void {
    this.spawnTimerSec = 0;
    this.initialWaveSpawned = false;
    this.entitySeq = 0;
  }

  dispose(): void {
    this.resetRun();
  }

  stepSpawning(options: {
    dtSec: number;
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    enemies: EnemyEntity[];
    rng?: () => number;
  }): void {
    const {
      dtSec,
      biomeId,
      layerIndex,
      layout,
      playerX,
      playerY,
      enemies,
      rng = Math.random,
    } = options;

    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    if (!layer || layer.spawnPool.length === 0) {
      return;
    }

    // Immediate initial wave so players can start herding/slashing right away.
    if (!this.initialWaveSpawned) {
      this.initialWaveSpawned = true;
      const count = Math.min(INITIAL_WAVE_COUNT, layer.maxConcurrentEnemies);
      for (let i = 0; i < count; i += 1) {
        const enemyId = this.pickWeightedEnemyId(layer.spawnPool, rng);
        if (enemyId) {
          this.spawnSpecificEnemy({
            enemyId,
            layout,
            playerX,
            playerY,
            enemies,
            rng,
          });
        }
      }
      this.spawnTimerSec = layer.baseSpawnIntervalSec;
      return;
    }

    this.spawnTimerSec -= dtSec;
    if (this.spawnTimerSec > 0) {
      return;
    }

    this.spawnTimerSec = layer.baseSpawnIntervalSec;
    if (enemies.length >= layer.maxConcurrentEnemies) {
      return;
    }

    const enemyId = this.pickWeightedEnemyId(layer.spawnPool, rng);
    if (enemyId) {
      this.spawnSpecificEnemy({
        enemyId,
        layout,
        playerX,
        playerY,
        enemies,
        rng,
      });
    }
  }

  spawnSpecificEnemy(options: {
    enemyId: string;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    enemies: EnemyEntity[];
    overridePos?: { readonly x: number; readonly y: number };
    rng?: () => number;
  }): EnemyEntity | null {
    const {
      enemyId,
      layout,
      playerX,
      playerY,
      enemies,
      overridePos,
      rng = Math.random,
    } = options;

    const def = ENEMIES_BY_ID.get(enemyId);
    if (!def) {
      return null;
    }

    const pos =
      overridePos ??
      this.findValidSpawnPoint(layout, def.radius, playerX, playerY, rng);

    this.entitySeq += 1;
    const entity: EnemyEntity = {
      id: `enemy_${this.entitySeq}`,
      defId: def.id,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: def.radius,
      hp: def.maxHp,
      maxHp: def.maxHp,
      contactDamage: def.contactDamage,
      moveSpeed: def.moveSpeed,
      hitFlashTimerSec: 0,
    };

    enemies.push(entity);
    return entity;
  }

  private pickWeightedEnemyId(
    pool: readonly LayerSpawnEntry[],
    rng: () => number,
  ): string | null {
    let totalWeight = 0;
    for (const entry of pool) {
      totalWeight += Math.max(0, entry.weight);
    }
    if (totalWeight <= 0) {
      return pool[0]?.enemyId ?? null;
    }

    let roll = rng() * totalWeight;
    for (const entry of pool) {
      roll -= Math.max(0, entry.weight);
      if (roll <= 0) {
        return entry.enemyId;
      }
    }
    return pool[pool.length - 1]?.enemyId ?? null;
  }

  private findValidSpawnPoint(
    layout: SceneLayout,
    radius: number,
    playerX: number,
    playerY: number,
    rng: () => number,
  ): { x: number; y: number } {
    const margin = layout.wallThickness + radius + 16;
    const minX = margin;
    const maxX = Math.max(minX, layout.width - margin);
    const minY = margin;
    const maxY = Math.max(minY, layout.height - margin);

    for (let attempt = 0; attempt < 24; attempt += 1) {
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);

      if (Math.hypot(x - playerX, y - playerY) < SAFE_PLAYER_SPAWN_DIST_PX) {
        continue;
      }

      let blocked = false;
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(x, y, obs) < radius + 10) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return { x, y };
      }
    }

    // Deterministic fallback far from player if arena is crowded
    const fallbackX = playerX < layout.width / 2 ? maxX - 40 : minX + 40;
    const fallbackY = playerY < layout.height / 2 ? maxY - 40 : minY + 40;
    return { x: fallbackX, y: fallbackY };
  }
}
