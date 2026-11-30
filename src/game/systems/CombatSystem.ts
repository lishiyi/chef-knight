import type { EventBus } from '@/game/core/EventBus';
import type { IGameSystem } from './types';

/**
 * Handles sweeping-cone attacks, hit detection, knockback, and signature skill triggers.
 * Skeleton in Phase 1; implemented in M2 & Phase 3.
 */
export class CombatSystem implements IGameSystem {
  readonly name = 'CombatSystem';

  init(_eventBus: EventBus): void {
    // Subscribes to combat input & hit events in M2.
  }

  update(_dtSec: number): void {
    // Fixed-timestep combat tick implemented in M2.
  }

  resetRun(): void {
    // Clears transient attack hitboxes & signature skill cooldowns.
  }

  dispose(): void {
    // Clean up resources on engine destroy.
  }
}
