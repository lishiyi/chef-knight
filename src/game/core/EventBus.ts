import type { AchievementId, BiomeId, CurrencyType, SignatureSkillId } from '@/data';

export type GameSceneState = 'title' | 'kitchen' | 'dungeon' | 'result' | 'roguelite';

export type RunEndReason = 'timeout' | 'player_ko' | 'biome_cleared' | 'manual_exit';

export type ListenerScope = 'global' | 'run';

/**
 * Strongly typed event contract across src/game/ systems and GameEngine.
 */
export interface GameEventMap {
  'scene:changed': { from: GameSceneState; to: GameSceneState };
  'run:started': { biomeId: BiomeId; durationSec: number };
  'run:ended': { biomeId: BiomeId; reason: RunEndReason; reachedLayer: 1 | 2 | 3 | 4 };
  'run:reset': { runCount: number };
  'layer:advanced': { biomeId: BiomeId; layerIndex: 1 | 2 | 3 | 4 };
  'combat:hit': { targetId: string; damage: number; x: number; y: number };
  'enemy:killed': { enemyId: string; biomeId: BiomeId; x: number; y: number };
  'loot:picked': { ingredientId: string; quantity: number };
  'chest:opened': { greenGems: number; isBigChest: boolean };
  'scroll:unlocked': { recipeId: string };
  'cooking:started': { recipeId: string; durationSec: number };
  'cooking:completed': { recipeId: string; quantity: number };
  'dish:served': { recipeId: string; goldEarned: number };
  'currency:changed': { currency: CurrencyType; delta: number; total: number };
  'quest:completed': { questId: string; redGemsEarned: number };
  'upgrade:purchased': { nodeId: string; newLevel: number };
  'signature:triggered': { skillId: SignatureSkillId };
  'achievement:unlocked': { achievementId: AchievementId };
  'interact:triggered': { zoneId: string; kind: string; labelZh: string };
}

export type GameEventName = keyof GameEventMap;
type EventHandler<K extends GameEventName> = (payload: GameEventMap[K]) => void;

interface Subscription<K extends GameEventName> {
  handler: EventHandler<K>;
  once: boolean;
  scope: ListenerScope;
}

export type EventBusErrorHandler = (event: GameEventName, error: unknown) => void;

export class EventBus {
  private readonly channels = new Map<GameEventName, Set<Subscription<GameEventName>>>();
  private errorHandler: EventBusErrorHandler | null;

  constructor(errorHandler: EventBusErrorHandler | null = null) {
    this.errorHandler = errorHandler;
  }

  setErrorHandler(handler: EventBusErrorHandler | null): void {
    this.errorHandler = handler;
  }

  on<K extends GameEventName>(
    event: K,
    handler: EventHandler<K>,
    scope: ListenerScope = 'global',
  ): () => void {
    const sub: Subscription<GameEventName> = {
      handler: handler as EventHandler<GameEventName>,
      once: false,
      scope,
    };
    const set = this.getOrCreateSet(event);
    set.add(sub);
    return () => {
      set.delete(sub);
    };
  }

  once<K extends GameEventName>(
    event: K,
    handler: EventHandler<K>,
    scope: ListenerScope = 'global',
  ): () => void {
    const sub: Subscription<GameEventName> = {
      handler: handler as EventHandler<GameEventName>,
      once: true,
      scope,
    };
    const set = this.getOrCreateSet(event);
    set.add(sub);
    return () => {
      set.delete(sub);
    };
  }

  emit<K extends GameEventName>(event: K, payload: GameEventMap[K]): void {
    const set = this.channels.get(event);
    if (!set || set.size === 0) {
      return;
    }
    // Iterate over a shallow copy so handlers may safely unsubscribe during emit.
    const snapshot = Array.from(set);
    for (const sub of snapshot) {
      if (sub.once) {
        set.delete(sub);
      }
      try {
        sub.handler(payload);
      } catch (err) {
        try {
          console.error(`[EventBus] Listener failed for event "${event}":`, err);
        } catch {
          // Ignore console access errors in restricted runtimes.
        }
        if (this.errorHandler) {
          try {
            this.errorHandler(event, err);
          } catch {
            // Never allow error-reporting callbacks to re-throw into the main loop.
          }
        }
      }
    }
  }

  /** Removes every listener registered under the given lifecycle scope (e.g. 'run'). */
  clearScope(scope: ListenerScope): number {
    let removed = 0;
    for (const set of this.channels.values()) {
      for (const sub of Array.from(set)) {
        if (sub.scope === scope) {
          set.delete(sub);
          removed += 1;
        }
      }
    }
    return removed;
  }

  clearAll(): void {
    this.channels.clear();
  }

  listenerCount(event?: GameEventName, scope?: ListenerScope): number {
    if (event) {
      const set = this.channels.get(event);
      if (!set) return 0;
      if (!scope) return set.size;
      let count = 0;
      for (const sub of set) {
        if (sub.scope === scope) count += 1;
      }
      return count;
    }
    let total = 0;
    for (const set of this.channels.values()) {
      if (!scope) {
        total += set.size;
      } else {
        for (const sub of set) {
          if (sub.scope === scope) total += 1;
        }
      }
    }
    return total;
  }

  private getOrCreateSet(event: GameEventName): Set<Subscription<GameEventName>> {
    let set = this.channels.get(event);
    if (!set) {
      set = new Set();
      this.channels.set(event, set);
    }
    return set;
  }
}
