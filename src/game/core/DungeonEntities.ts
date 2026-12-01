/**
 * Pure TypeScript runtime entity definitions for active dungeon runs.
 * Cleared completely on GameEngine.resetRun().
 */

export interface EnemyEntity {
  readonly id: string;
  readonly defId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockbackVx: number;
  knockbackVy: number;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
  readonly contactDamage: number;
  readonly moveSpeed: number;
  hitFlashTimerSec: number;
  aiTimerSec: number;
  spawnedChildrenCount: number;
}

export interface LootDropEntity {
  readonly id: string;
  readonly ingredientId: string;
  readonly quantity: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageSec: number;
  magnetized: boolean;
}

export interface DungeonChestEntity {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly greenGems: number;
  readonly isBigChest: boolean;
  opened: boolean;
}

export interface RecipeScrollEntity {
  readonly id: string;
  readonly recipeId: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  collected: boolean;
}

export interface LayerPortalEntity {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly targetLayer: 2 | 3 | 4;
}

export interface SlashArcEffect {
  readonly x: number;
  readonly y: number;
  readonly aimAngleRad: number;
  readonly arcDeg: number;
  readonly range: number;
  elapsedSec: number;
  readonly durationSec: number;
}
