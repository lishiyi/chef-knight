import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  resetFeatureFlags,
  setFeatureFlag,
} from '@/config/featureFlags';
import { BIOMES, RECIPES, SIGNATURE_SKILLS, validateGameData } from '@/data';
import { EventBus } from './EventBus';
import { GameEngine } from './GameEngine';
import { SaveManager, type StorageBackend } from './SaveManager';

function createMemoryStorage(): StorageBackend {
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

describe('Phase 1 Scaffold Integrity', () => {
  it('validates all src/data/ tables with zero referential errors', () => {
    const result = validateGameData();
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(BIOMES).toHaveLength(6);
    expect(SIGNATURE_SKILLS).toHaveLength(4);
    expect(RECIPES.some((r) => r.id === 'mushroom_soup')).toBe(true);
  });

  it('keeps all Phase 4 Feature Flags false by default', () => {
    resetFeatureFlags();
    const flags = getFeatureFlags();
    for (const [key, value] of Object.entries(DEFAULT_FEATURE_FLAGS)) {
      expect(value, `Flag ${key} must default to false`).toBe(false);
      expect(flags[key as keyof typeof flags]).toBe(false);
    }

    setFeatureFlag('highContrastOverlay', true);
    expect(getFeatureFlags().highContrastOverlay).toBe(true);
    resetFeatureFlags();
    expect(getFeatureFlags().highContrastOverlay).toBe(false);
  });

  it('clears run-scoped EventBus listeners without disturbing global listeners', () => {
    const bus = new EventBus();
    let globalHits = 0;
    let runHits = 0;

    bus.on('loot:picked', () => {
      globalHits += 1;
    }, 'global');
    bus.on('loot:picked', () => {
      runHits += 1;
    }, 'run');

    bus.emit('loot:picked', { ingredientId: 'mushroom', quantity: 1 });
    expect(globalHits).toBe(1);
    expect(runHits).toBe(1);

    const removed = bus.clearScope('run');
    expect(removed).toBe(1);

    bus.emit('loot:picked', { ingredientId: 'mushroom', quantity: 1 });
    expect(globalHits).toBe(2);
    expect(runHits).toBe(1);
  });

  it('round-trips and clears saves cleanly via SaveManager', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('test_save_key', storage);

    const initial = saveManager.load();
    expect(initial.unlockedBiomes).toEqual(['fungal_foyer']);
    expect(initial.unlockedRecipes).toContain('mushroom_soup');

    initial.currencies.gold = 120;
    expect(saveManager.save(initial)).toBe(true);

    const reloaded = saveManager.load();
    expect(reloaded.currencies.gold).toBe(120);

    const wiped = saveManager.clear();
    expect(wiped.currencies.gold).toBe(0);
    expect(saveManager.load().currencies.gold).toBe(0);
  });

  it('cleanly resets run-scoped listeners across 3 consecutive runs', () => {
    const engine = new GameEngine(
      new SaveManager('test_engine_key', createMemoryStorage()),
    );

    expect(engine.goToScene('kitchen')).toBe(true);
    for (let i = 0; i < 3; i += 1) {
      expect(engine.goToScene('dungeon')).toBe(true);
      engine.eventBus.on('combat:hit', () => {}, 'run');
      expect(engine.eventBus.listenerCount(undefined, 'run')).toBe(1);
      expect(engine.goToScene('kitchen')).toBe(true);
      engine.resetRun();
      expect(engine.eventBus.listenerCount(undefined, 'run')).toBe(0);
    }

    expect(engine.getSnapshot().diagnostics.runResetCount).toBe(6);
    engine.destroy();
  });
});
