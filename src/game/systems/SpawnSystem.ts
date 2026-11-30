import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

/**
 * Manages data-driven biome layer spawning, chests, recipe scrolls, and biome traps.
 * Skeleton in Phase 1; implemented in M2, M4 & Phase 3.
 */
export class SpawnSystem implements IGameSystem {
  readonly name = 'SpawnSystem';

  init(_eventBus: EventBus): void {
    // Binds to run:started / layer:advanced events in M2/M4.
  }

  update(_dtSec: number): void {
    // Advances spawn timers & trap telegraph cycles in M2/Phase 3.
  }

  resetRun(): void {
    // Resets spawn accumulators, chest pools, and scroll state.
  }

  dispose(): void {
    // Clean up resources on engine destroy.
  }
}
