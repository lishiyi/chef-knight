import { describe, expect, it } from 'vitest';
import {
  aggregateRunBlessings,
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES,
  BIOMES,
  BLESSINGS,
  BLESSINGS_BY_ID,
  formatBlessingTitle,
  rollBlessingChoices,
  type BlessingId,
} from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';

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

function createTestEngine(): GameEngine {
  return new GameEngine(new SaveManager('ck_test_blessing_boss', createMemoryStorage()));
}

describe('Between-Layer Temporary Stove Blessings & Layer 4 Biome Mini-Bosses', () => {
  it('defines 18 balanced blessings across 3 categories × 4 rarity tiers with Roman suffixes', () => {
    expect(BLESSINGS).toHaveLength(18);
    expect(BLESSINGS.filter((b) => b.category === 'offense')).toHaveLength(6);
    expect(BLESSINGS.filter((b) => b.category === 'harvest')).toHaveLength(6);
    expect(BLESSINGS.filter((b) => b.category === 'tempo')).toHaveLength(6);

    const flame = BLESSINGS_BY_ID.get('blessing_fierce_flame')!;
    expect(formatBlessingTitle(flame, 'common')).toBe('猛火爆炒');
    expect(formatBlessingTitle(flame, 'uncommon')).toBe('猛火爆炒 II');
    expect(formatBlessingTitle(flame, 'rare')).toBe('猛火爆炒 III');
    expect(formatBlessingTitle(flame, 'epic')).toBe('猛火爆炒 IV');

    // Strictly monotonic restrained scaling from common -> uncommon -> rare -> epic
    expect(flame.tiers.common.damageBonus).toBeLessThan(flame.tiers.uncommon.damageBonus!);
    expect(flame.tiers.uncommon.damageBonus).toBeLessThan(flame.tiers.rare.damageBonus!);
    expect(flame.tiers.rare.damageBonus).toBeLessThan(flame.tiers.epic.damageBonus!);
    expect(flame.tiers.epic.damageBonus).toBeLessThanOrEqual(0.3);

    const agg = aggregateRunBlessings([
      { id: 'blessing_fierce_flame', rarity: 'rare' },
      { id: 'blessing_rush_quota', rarity: 'epic' },
    ]);
    expect(agg.damageMult).toBeCloseTo(1.2, 4);
    expect(agg.quotaMult).toBeCloseTo(0.87, 4);
  });

  it('draws 9 zero-duplicate blessings across L2/L3/L4 and guarantees >= uncommon on Layer 4', () => {
    for (let trial = 0; trial < 20; trial += 1) {
      const offered = new Set<BlessingId>();
      const allIds: BlessingId[] = [];
      for (const nextLayer of [2, 3, 4] as const) {
        const picks = rollBlessingChoices({
          nextLayer,
          offeredIdsThisRun: offered,
          hpRatio: 1,
        });
        expect(picks).toHaveLength(3);
        for (const p of picks) {
          expect(offered.has(p.id)).toBe(false);
          offered.add(p.id);
          allIds.push(p.id);
        }
      }
      expect(new Set(allIds).size).toBe(9);
    }

    // Even with worst-case rng = 0, Layer 4 upgrades at least one card to >= uncommon
    const l4Picks = rollBlessingChoices({
      nextLayer: 4,
      offeredIdsThisRun: new Set(),
      hpRatio: 1,
      rng: () => 0,
    });
    expect(l4Picks.some((p) => p.rarity !== 'common')).toBe(true);
  });

  it('freezes dungeon timer while Blessing modal is open, applies chosen blessing, and resets on kitchen return', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const beforeTimer = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.openDebugBlessingChoice()).toBe(true);
    const modalSnap = engine.getSnapshot();
    expect(modalSnap.activeModal).toBe('blessing');
    expect(modalSnap.run.pendingBlessingChoices).toHaveLength(3);

    // Stepping simulation while blessing modal is open MUST freeze countdown timer
    for (let i = 0; i < 60; i += 1) {
      engine.stepSimulationForTest(1 / 30);
    }
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(beforeTimer, 4);

    // Selecting a blessing closes modal, records active blessing, and resumes timer
    const picked = modalSnap.run.pendingBlessingChoices[0]!;
    expect(engine.selectBlessing(picked.id)).toBe(true);
    const afterPick = engine.getSnapshot();
    expect(afterPick.activeModal).toBe('none');
    expect(afterPick.run.pendingBlessingChoices).toHaveLength(0);
    expect(afterPick.run.activeBlessings).toHaveLength(1);
    expect(afterPick.run.activeBlessings[0]?.id).toBe(picked.id);

    // Timer now counts down normally
    const timerPostPick = afterPick.run.timeRemainingSec;
    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(1 / 30);
    }
    expect(engine.getSnapshot().run.timeRemainingSec).toBeLessThan(timerPostPick - 0.5);

    // Returning to kitchen clears temporary run blessings completely
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().run.activeBlessings).toHaveLength(0);
    expect(engine.getSnapshot().run.shieldCharges).toBe(0);
    engine.destroy();
  });

  it('registers all 8 bespoke Layer 4 Biome Mini-Bosses with fair 25-HP skill damage', () => {
    expect(BIOME_BOSSES).toHaveLength(8);
    for (const biome of BIOMES) {
      const boss = BIOME_BOSS_BY_BIOME.get(biome.id);
      expect(boss, `Missing Layer 4 Mini-Boss for biome ${biome.id}`).toBeDefined();
      expect(boss!.skillDamage).toBe(25);
      expect(boss!.burstIngredientCount).toBeGreaterThanOrEqual(5);
      expect(boss!.bonusSpiceBags).toBeGreaterThanOrEqual(2);
      expect(boss!.bonusSpiceBags).toBeLessThanOrEqual(3);
    }
  });

  it('spawns Biome Mini-Boss on Layer 4 quota, drops 1-HP Big Chest on defeat, and auto-cracks it on timeout as biome_cleared', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    engine.setTimerFrozen(true);

    // Advance to Layer 4 via skipToNextLayer (L1 -> L2 -> L3 -> L4)
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.getSnapshot().run.layerIndex).toBe(4);

    // Satisfy Layer 4 kill quota via spawning & clearing normal enemies
    const killTarget = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < killTarget; i += 1) {
      engine.spawnDebugEnemy('mushroom');
    }
    engine.clearScreenEnemies();

    // Boss MUST now be spawned and Big Chest MUST NOT be spawned yet
    const bossSnap = engine.getSnapshot();
    expect(bossSnap.run.activeBoss).not.toBeNull();
    expect(bossSnap.run.activeBoss?.nameZh).toBe('巨伞菌菇王');
    expect(bossSnap.run.bigChestSpawned).toBe(false);

    // Defeat the Boss -> drops 1-HP Golden Big Chest + credits Boss Green Gems + bursts ingredients & spice bags
    const gemsBeforeBossKill = bossSnap.currencies.greenGems;
    const cleared = engine.clearScreenEnemies();
    expect(cleared).toBeGreaterThanOrEqual(1);

    const postBossSnap = engine.getSnapshot();
    expect(postBossSnap.run.activeBoss).toBeNull();
    expect(postBossSnap.run.bigChestSpawned).toBe(true);
    expect(postBossSnap.run.bigChestOpened).toBe(false);
    expect(postBossSnap.currencies.greenGems).toBeGreaterThanOrEqual(
      gemsBeforeBossKill + 2,
    );
    expect(postBossSnap.diagnostics.lootDropCount).toBeGreaterThanOrEqual(5);

    // Verify the spawned Big Chest has exactly 1 HP (1-hit celebratory smash!)
    const hazards = engine.getHazardStateForTest();
    expect(hazards.chestHps).toContain(1);

    // Anti-frustration test: timer expires BEFORE player swings at the 1-HP Big Chest ->
    // engine auto-cracks the Big Chest, credits its gems, and settles as biome_cleared!
    const gemsBeforeTimeout = postBossSnap.currencies.greenGems;
    expect(engine.forceTimeoutSettlement()).toBe(true);

    const settledSnap = engine.getSnapshot();
    expect(settledSnap.scene).toBe('result');
    expect(settledSnap.lastRunSummary?.reason).toBe('biome_cleared');
    expect(settledSnap.currencies.greenGems).toBeGreaterThan(gemsBeforeTimeout);
    expect(settledSnap.clearedBiomes).toContain('fungal_foyer');
    engine.destroy();
  });
});
