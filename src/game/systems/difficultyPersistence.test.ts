import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { createMemoryStorage } from '@/test/testHelpers';

import { createSeededEngine } from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Dungeon Difficulty Persistence, Snapshots & Spicy Clears (Session 1B)', () => {
  it('defaults preferredDifficulty to null (resolving to spicy), persists relaxed across reload, and restores spicy', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('chef_knight_diff_persist', storage);
    const engine1 = new GameEngine(saveManager);
    engine1.goToScene('kitchen');

    expect(createDefaultSaveData().preferredDifficulty).toBeNull();
    expect(engine1.getSnapshot().preferredDifficulty).toBe('spicy');
    expect(engine1.getSnapshot().spicyClearedBiomes).toEqual([]);

    engine1.enterBiomeDungeon('fungal_foyer');
    expect(engine1.getSnapshot().run.difficulty).toBe('spicy');

    engine1.goToScene('kitchen');
    engine1.setPreferredDifficulty('relaxed');
    expect(engine1.getSnapshot().preferredDifficulty).toBe('relaxed');

    // Reload a fresh engine instance from the same storage
    const reloadedManager = new SaveManager('chef_knight_diff_persist', storage);
    const engine2 = new GameEngine(reloadedManager);
    engine2.goToScene('kitchen');
    expect(engine2.getSnapshot().preferredDifficulty).toBe('relaxed');

    // Entering dungeon without explicit override uses persisted preferredDifficulty
    engine2.enterBiomeDungeon('fungal_foyer');
    expect(engine2.getSnapshot().run.difficulty).toBe('relaxed');

    // Switching back to spicy restores Standard and applies on next run
    engine2.goToScene('kitchen');
    engine2.setPreferredDifficulty('spicy');
    expect(engine2.getSnapshot().preferredDifficulty).toBe('spicy');
    engine2.enterBiomeDungeon('fungal_foyer');
    expect(engine2.getSnapshot().run.difficulty).toBe('spicy');
  });

  it('records spicyClearedBiomes on spicy Boss clear, attaches lastRunSummary.difficulty, and skips relaxed clears', () => {
    const engine = createSeededEngine({
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
    });

    // Relaxed clear should NOT mark spicyClearedBiomes
    engine.enterBiomeDungeon('fungal_foyer', 'relaxed');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().lastRunSummary?.difficulty).toBe('relaxed');
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual([]);

    // Spicy clear records biomeId (deduplicated across repeat clears)
    engine.goToScene('kitchen');
    engine.setPreferredDifficulty('spicy');
    engine.enterBiomeDungeon('fungal_foyer');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().lastRunSummary?.difficulty).toBe('spicy');
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual(['fungal_foyer']);

    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual(['fungal_foyer']);
  });
});
