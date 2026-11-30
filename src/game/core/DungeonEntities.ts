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

export interface SlashArcEffect {
  readonly x: number;
  readonly y: number;
  readonly aimAngleRad: number;
  readonly arcDeg: number;
  readonly range: number;
  elapsedSec: number;
  readonly durationSec: number;
}
