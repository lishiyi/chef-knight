import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

/**
 * Data-driven cauldron cooking & goblin counter serving engine.
 * Strictly reads src/data/recipes.ts with zero hardcoded recipe branches.
 * Skeleton in Phase 1; implemented in M3 & Phase 3.
 */
export class CookingSystem implements IGameSystem {
  readonly name = 'CookingSystem';

  init(_eventBus: EventBus): void {
    // Subscribes to station interaction events in M3.
  }

  update(_dtSec: number): void {
    // Advances cauldron cook bars & goblin customer queue in M3.
  }

  resetRun(): void {
    // Clears any transient per-run station markers.
  }

  dispose(): void {
    // Clean up resources on engine destroy.
  }
}
