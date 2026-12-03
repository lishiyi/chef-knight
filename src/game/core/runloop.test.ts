import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC, INITIAL_RUN_DURATION_SEC } from '@/config/constants';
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

describe('M4 Single-Run Loop, Concurrency Settlement & Quests', () => {
  it('enforces same-frame settlement priority (biome_cleared > timeout > player_ko) with single-popup latch', () => {
    const engine = new GameEngine(
      new SaveManager('test_m4_concurrency', createMemoryStorage()),
    );
    let runEndedEvents = 0;
    engine.eventBus.on('run:ended', () => {
      runEndedEvents += 1;
    });

    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    // Co-occur all 3 end conditions on the exact same tick -> biome_cleared wins once
    expect(
      engine.resolveConcurrentSettlementForTest({
        openedBigChest: true,
        timedOut: true,
        playerDefeated: true,
      }),
    ).toBe(true);

    // Second attempt in same frame must be rejected by atomic settled latch
    expect(
      engine.resolveConcurrentSettlementForTest({
        openedBigChest: false,
        timedOut: true,
        playerDefeated: true,
      }),
    ).toBe(false);

    const snap = engine.getSnapshot();
    expect(runEndedEvents).toBe(1);
    expect(snap.scene).toBe('result');
    expect(snap.lastRunSummary?.reason).toBe('biome_cleared');
    expect(snap.clearedBiomes).toContain('fungal_foyer');
    expect(snap.unlockedBiomes).toContain('seafood_sewers');
    expect(snap.unlockedAchievements).toContain('fungal_foyer_clear');
    engine.destroy();
  });

  it('tracks refreshable Red Gem quests via EventBus and blocks double-claiming', () => {
    const engine = new GameEngine(
      new SaveManager('test_m4_quests', createMemoryStorage()),
    );
    engine.goToScene('kitchen');
    engine.grantDebugIngredient('mushroom', 10);

    // Cook & sell 5 Mushroom Soups to complete both quest_cook_any (5) and quest_sell_any (5)
    for (let i = 0; i < 5; i += 1) {
      expect(engine.triggerCookNow()).toBe(true);
      const cookTicks = Math.ceil(2.6 / FIXED_TIMESTEP_SEC);
      for (let t = 0; t < cookTicks; t += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      expect(engine.triggerServeNow()).toBe(true);
      // Clear 0.35s serve debounce before next bowl
      const serveTicks = Math.ceil(0.4 / FIXED_TIMESTEP_SEC);
      for (let t = 0; t < serveTicks; t += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
    }

    const readySnap = engine.getSnapshot();
    expect(readySnap.currencies.gold).toBe(25);
    expect(readySnap.claimableQuestCount).toBeGreaterThanOrEqual(2);

    const cookQuest = readySnap.activeQuests.find(
      (q) => q.templateId === 'quest_cook_any',
    )!;
    expect(cookQuest.progress).toBe(cookQuest.target);

    // Spam claimQuest 10x with the same questId -> only claims ONCE and refreshes target upward
    let claims = 0;
    for (let i = 0; i < 10; i += 1) {
      if (engine.claimQuest(cookQuest.questId)) claims += 1;
    }
    expect(claims).toBe(1);

    const afterClaim = engine.getSnapshot();
    expect(afterClaim.currencies.redGems).toBe(cookQuest.rewardRedGems);
    const refreshed = afterClaim.activeQuests.find(
      (q) => q.templateId === 'quest_cook_any',
    )!;
    expect(refreshed.questId).not.toBe(cookQuest.questId);
    expect(refreshed.refreshTier).toBe(1);
    expect(refreshed.progress).toBe(0);
    expect(refreshed.target).toBeGreaterThan(cookQuest.target);
    engine.destroy();
  });

  it('runs 3 consecutive complete dungeon -> result -> kitchen loops with zero stale state', () => {
    const engine = new GameEngine(
      new SaveManager('test_m4_3runs', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');

    for (let round = 1; round <= 3; round += 1) {
      expect(engine.goToScene('dungeon')).toBe(true);
      const startSnap = engine.getSnapshot();
      expect(startSnap.run.layerIndex).toBe(1);
      expect(startSnap.run.enemiesDefeated).toBe(0);
      expect(startSnap.run.timeRemainingSec).toBeCloseTo(
        INITIAL_RUN_DURATION_SEC,
        1,
      );
      expect(startSnap.diagnostics.chestCount).toBeGreaterThanOrEqual(1);

      // Register a run-scoped listener to prove cleanup across runs
      engine.eventBus.on('combat:hit', () => {}, 'run');
      expect(engine.eventBus.listenerCount(undefined, 'run')).toBe(1);

      // Tick 1 second -> initial wave spawns & timer ticks down cleanly
      for (let i = 0; i < 60; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      expect(engine.getSnapshot().run.timeRemainingSec).toBeLessThan(29.2);
      expect(engine.clearScreenEnemies()).toBeGreaterThanOrEqual(1);

      // Advance to Layer 2 then trigger timeout settlement
      expect(engine.skipToNextLayer()).toBe(true);
      expect(engine.getSnapshot().run.layerIndex).toBe(2);
      expect(engine.forceTimeoutSettlement()).toBe(true);

      const resultSnap = engine.getSnapshot();
      expect(resultSnap.scene).toBe('result');
      expect(resultSnap.lastRunSummary?.reachedLayer).toBe(2);
      expect(resultSnap.diagnostics.enemyCount).toBe(0);
      expect(resultSnap.diagnostics.chestCount).toBe(0);
      expect(resultSnap.diagnostics.scrollCount).toBe(0);
      expect(resultSnap.diagnostics.runListenerCount).toBe(0);

      // Return to kitchen cleanly before next round
      expect(engine.goToScene('kitchen')).toBe(true);
      expect(engine.getSnapshot().totalRunsCompleted).toBe(round);
    }

    engine.destroy();
  });
});
