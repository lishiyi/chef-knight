import {
  BIOMES_BY_ID,
  ENEMIES_BY_ID,
  RECIPES,
  type BiomeId,
  type LayerSpawnEntry,
} from '@/data';
import type {
  DungeonChestEntity,
  EnemyEntity,
  LayerPortalEntity,
  RecipeScrollEntity,
} from '@/game/core/DungeonEntities';
import type { EventBus } from '@/game/core/EventBus';
import type { SceneLayout } from '@/game/core/SceneLayout';
import { distancePointToRect } from './MovementSystem';
import type { IGameSystem } from './types';

const SAFE_PLAYER_SPAWN_DIST_PX = 220;
const SAFE_OBJECT_PLAYER_DIST_PX = 160;
const INITIAL_WAVE_COUNT = 3;

/**
 * Data-driven dungeon spawner for enemies, Green Gem chests, Recipe Scrolls,
 * descent portals, and Layer 4 Big Chests (reads src/data/stages.ts & enemies.ts).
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

  resetForNextLayer(): void {
    this.spawnTimerSec = 0;
    this.initialWaveSpawned = false;
  }

  dispose(): void {
    this.resetRun();
  }

  /**
   * Populates Green Gem chests and optional uncollected Recipe Scroll for a layer.
   * Missed scrolls remain locked so they naturally roll again in subsequent runs.
   */
  populateLayerObjects(options: {
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    unlockedRecipes: readonly string[];
    chests: DungeonChestEntity[];
    scrolls: RecipeScrollEntity[];
    rng?: () => number;
  }): void {
    const {
      biomeId,
      layerIndex,
      layout,
      playerX,
      playerY,
      unlockedRecipes,
      chests,
      scrolls,
      rng = Math.random,
    } = options;

    chests.length = 0;
    scrolls.length = 0;

    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    if (!layer) return;

    const [minGems, maxGems] = layer.greenGemRange;
    const gemSpan = Math.max(0, maxGems - minGems);

    for (let i = 0; i < layer.chestCount; i += 1) {
      const pos = this.findValidPoint(
        layout,
        24,
        playerX,
        playerY,
        SAFE_OBJECT_PLAYER_DIST_PX,
        rng,
      );
      this.entitySeq += 1;
      chests.push({
        id: `chest_${this.entitySeq}`,
        x: pos.x,
        y: pos.y,
        radius: 22,
        greenGems: minGems + Math.floor(rng() * (gemSpan + 1)),
        isBigChest: false,
        opened: false,
      });
    }

    // Roll for an uncollected biome Recipe Scroll
    const eligibleScrollRecipes = RECIPES.filter(
      (r) =>
        r.unlockRule.type === 'scroll' &&
        r.unlockRule.biomeId === biomeId &&
        r.unlockRule.minLayer <= layerIndex &&
        !unlockedRecipes.includes(r.id),
    );

    if (eligibleScrollRecipes.length > 0 && rng() <= layer.scrollDropChance) {
      const chosen =
        eligibleScrollRecipes[
          Math.floor(rng() * eligibleScrollRecipes.length)
        ]!;
      const pos = this.findValidPoint(
        layout,
        20,
        playerX,
        playerY,
        SAFE_OBJECT_PLAYER_DIST_PX,
        rng,
      );
      this.entitySeq += 1;
      scrolls.push({
        id: `scroll_${this.entitySeq}`,
        recipeId: chosen.id,
        x: pos.x,
        y: pos.y,
        radius: 18,
        collected: false,
      });
    }
  }

  /** Spawns the golden Layer 4 Big Chest near arena center. */
  spawnBigChest(options: {
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    chests: DungeonChestEntity[];
  }): DungeonChestEntity {
    const { biomeId, layerIndex, layout, chests } = options;
    const layer = BIOMES_BY_ID.get(biomeId)?.layers[layerIndex - 1];
    const maxGems = layer ? layer.greenGemRange[1] : 4;
    this.entitySeq += 1;
    const chest: DungeonChestEntity = {
      id: `big_chest_${this.entitySeq}`,
      x: layout.width / 2,
      y: layout.height / 2,
      radius: 30,
      greenGems: Math.max(5, maxGems * 2),
      isBigChest: true,
      opened: false,
    };
    chests.push(chest);
    return chest;
  }

  /** Creates a center-arena portal leading to the next dungeon layer. */
  createDescentPortal(options: {
    layout: SceneLayout;
    targetLayer: 2 | 3 | 4;
  }): LayerPortalEntity {
    this.entitySeq += 1;
    return {
      id: `portal_${this.entitySeq}`,
      x: options.layout.width / 2,
      y: options.layout.height / 2,
      radius: 30,
      targetLayer: options.targetLayer,
    };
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
      this.findValidPoint(
        layout,
        def.radius,
        playerX,
        playerY,
        SAFE_PLAYER_SPAWN_DIST_PX,
        rng,
      );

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
      aiTimerSec: def.aiParams?.['spawnIntervalSec'] ?? 4.5,
      spawnedChildrenCount: 0,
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

  private findValidPoint(
    layout: SceneLayout,
    radius: number,
    playerX: number,
    playerY: number,
    minPlayerDist: number,
    rng: () => number,
  ): { x: number; y: number } {
    const margin = layout.wallThickness + radius + 18;
    const minX = margin;
    const maxX = Math.max(minX, layout.width - margin);
    const minY = margin;
    const maxY = Math.max(minY, layout.height - margin);

    for (let attempt = 0; attempt < 28; attempt += 1) {
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);

      if (Math.hypot(x - playerX, y - playerY) < minPlayerDist) {
        continue;
      }

      let blocked = false;
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(x, y, obs) < radius + 12) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return { x, y };
      }
    }

    const fallbackX = playerX < layout.width / 2 ? maxX - 44 : minX + 44;
    const fallbackY = playerY < layout.height / 2 ? maxY - 44 : minY + 44;
    return { x: fallbackX, y: fallbackY };
  }
}
