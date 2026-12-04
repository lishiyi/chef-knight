import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';
import type { CombatStepCallbacks } from '@/game/systems/CombatSystem';

/** Creates an isolated in-memory StorageBackend for deterministic unit tests. */
export function createMemoryStorage(): StorageBackend {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

/** Creates an in-memory StorageBackend alongside its backing Map for save-format inspection. */
export function createMemoryStorageWithStore(): {
  readonly storage: StorageBackend;
  readonly store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
      removeItem: (key) => {
        store.delete(key);
      },
    },
  };
}

/** Creates a headless GameEngine backed by clean in-memory storage. */
export function createTestEngine(): GameEngine {
  return new GameEngine(new SaveManager('chef_knight_test', createMemoryStorage()));
}

/** Shared no-op CombatStepCallbacks with optional overrides for focused unit tests. */
export function createNoopCombatCallbacks(
  overrides: Partial<CombatStepCallbacks> = {},
): CombatStepCallbacks {
  return {
    onLootPicked: () => {},
    onEnemyDefeated: () => {},
    onChestOpened: () => {},
    onScrollCollected: () => {},
    onSpawnerEmitChild: () => {},
    onSignatureTriggered: () => {},
    onPlaySfx: () => {},
    onHitStop: () => {},
    onCameraShake: () => {},
    onFloatingText: () => {},
    ...overrides,
  };
}
