/**
 * Generic typed finite state machine used for game scene flow (Title / Kitchen / Dungeon / Result)
 * and reusable by future entity/station state controllers.
 */

export interface StateHooks<S extends string, C> {
  onEnter?: (context: C, from: S) => void;
  onExit?: (context: C, to: S) => void;
  onUpdate?: (context: C, dtSec: number) => void;
}

export class StateMachine<S extends string, C = void> {
  private current: S;
  private readonly states = new Map<S, StateHooks<S, C>>();
  private readonly allowedTransitions: ReadonlyMap<S, ReadonlySet<S>> | null;
  private readonly onTransition?: (from: S, to: S) => void;

  constructor(options: {
    initialState: S;
    allowedTransitions?: Partial<Record<S, readonly S[]>>;
    onTransition?: (from: S, to: S) => void;
  }) {
    this.current = options.initialState;
    this.onTransition = options.onTransition;

    if (options.allowedTransitions) {
      const map = new Map<S, ReadonlySet<S>>();
      for (const [key, targets] of Object.entries(options.allowedTransitions) as [
        S,
        readonly S[] | undefined,
      ][]) {
        if (targets) {
          map.set(key, new Set(targets));
        }
      }
      this.allowedTransitions = map;
    } else {
      this.allowedTransitions = null;
    }
  }

  get state(): S {
    return this.current;
  }

  register(state: S, hooks: StateHooks<S, C>): this {
    this.states.set(state, hooks);
    return this;
  }

  canTransition(to: S): boolean {
    if (to === this.current) {
      return false;
    }
    if (!this.allowedTransitions) {
      return true;
    }
    const allowed = this.allowedTransitions.get(this.current);
    return allowed ? allowed.has(to) : false;
  }

  transition(to: S, context: C): boolean {
    if (!this.canTransition(to)) {
      return false;
    }
    const from = this.current;
    this.states.get(from)?.onExit?.(context, to);
    this.current = to;
    this.states.get(to)?.onEnter?.(context, from);
    this.onTransition?.(from, to);
    return true;
  }

  update(context: C, dtSec: number): void {
    this.states.get(this.current)?.onUpdate?.(context, dtSec);
  }
}
