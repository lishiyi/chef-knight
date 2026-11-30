import type { EventBus } from '@/game/core/EventBus';

/** Uniform lifecycle contract implemented by every simulation subsystem in src/game/systems/. */
export interface IGameSystem {
  readonly name: string;
  init(eventBus: EventBus): void;
  update(dtSec: number): void;
  resetRun(): void;
  dispose(): void;
}
