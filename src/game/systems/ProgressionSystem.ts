import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

/**
 * Aggregates four-way stove skill tree modifiers, refreshable Red Gem quests,
 * and original achievement unlocks.
 * Skeleton in Phase 1; implemented in M4 & Phase 3.
 */
export class ProgressionSystem implements IGameSystem {
  readonly name = 'ProgressionSystem';

  init(_eventBus: EventBus): void {
    // Listens to kill/cook/sell/chest/clear events in M4/Phase 3.
  }

  update(_dtSec: number): void {
    // No per-frame tick required in Phase 1.
  }

  resetRun(): void {
    // Clears transient per-run counters without wiping meta progression.
  }

  dispose(): void {
    // Clean up resources on engine destroy.
  }
}
