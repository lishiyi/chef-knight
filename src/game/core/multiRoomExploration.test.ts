import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { GameEngine } from './GameEngine';
import { SaveManager, type StorageBackend } from './SaveManager';
import { OPPOSITE_EXIT_DIRECTION } from './SceneLayout';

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

describe('Phase 2A: Multi-Room Dungeon Exploration (4-Directional Exits, Side Chambers & Minimap)', () => {
  it('generates 1 hub + 2 distinct cardinal side rooms per layer with reciprocal exits, +4s first-visit bonus, and persistent room state', () => {
    const engine = new GameEngine(
      new SaveManager('test_multiroom_core', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const startSnap = engine.getSnapshot();
    expect(startSnap.run.roomMap.currentRoomId).toBe('hub');
    expect(startSnap.run.roomMap.currentRoomKind).toBe('hub');
    expect(startSnap.run.roomMap.rooms).toHaveLength(3);
    expect(startSnap.run.roomMap.roomsExplored).toBe(0);

    const hubExits = engine.getCurrentRoomExits();
    expect(hubExits).toHaveLength(2);
    const dirSet = new Set(hubExits.map((e) => e.direction));
    expect(dirSet.size).toBe(2);
    expect(dirSet.has('west')).toBe(true);
    expect(dirSet.has('east')).toBe(true);
    expect(dirSet.has('south')).toBe(false);

    // Layer 1 always pairs 1 treasure + 1 curio side room
    const sideKinds = new Set(hubExits.map((e) => e.targetKind));
    expect(sideKinds.has('treasure')).toBe(true);
    expect(sideKinds.has('curio')).toBe(true);

    // Enter the treasure room and verify +4s first-visit bonus, treasure chests, and reciprocal hub exit
    const treasureDoor = hubExits.find((e) => e.targetKind === 'treasure')!;
    const timeBefore = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.enterAdjacentRoom(treasureDoor.direction)).toBe(true);

    const inTreasure = engine.getSnapshot();
    expect(inTreasure.run.roomMap.currentRoomId).toBe(treasureDoor.targetRoomId);
    expect(inTreasure.run.roomMap.currentRoomKind).toBe('treasure');
    expect(inTreasure.run.roomMap.roomsExplored).toBe(1);
    expect(inTreasure.run.timeRemainingSec).toBeCloseTo(timeBefore + 4, 2);
    expect(inTreasure.diagnostics.chestCount).toBeGreaterThanOrEqual(2);
    expect(inTreasure.diagnostics.enemyCount).toBeGreaterThanOrEqual(3);

    // Timer stays frozen during the 0.18s room transition fade
    const frozenTime = inTreasure.run.timeRemainingSec;
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(frozenTime, 4);

    // Return door MUST stay locked while enemies are alive inside the side room
    const returnDir = OPPOSITE_EXIT_DIRECTION[treasureDoor.direction];
    expect(engine.getCurrentRoomExits()).toHaveLength(1);
    expect(engine.getCurrentRoomExits()[0]?.direction).toBe(returnDir);
    expect(engine.getSnapshot().run.roomMap.doorsLocked).toBe(true);
    expect(engine.enterAdjacentRoom(returnDir)).toBe(false);

    // Defeat all guards in the treasure room -> return door unlocks immediately!
    engine.clearScreenEnemies();
    expect(engine.getSnapshot().diagnostics.enemyCount).toBe(0);
    expect(engine.getSnapshot().run.roomMap.doorsLocked).toBe(false);

    // Return to hub -> the explored treasure room door permanently seals so you cannot re-enter!
    expect(engine.enterAdjacentRoom(returnDir)).toBe(true);
    const backInHub = engine.getSnapshot();
    expect(backInHub.run.roomMap.currentRoomId).toBe('hub');
    const treasureCell = backInHub.run.roomMap.rooms.find(
      (r) => r.id === treasureDoor.targetRoomId,
    );
    expect(treasureCell?.sealed).toBe(true);
    expect(engine.enterAdjacentRoom(treasureDoor.direction)).toBe(false);
    expect(engine.getSnapshot().run.roomMap.currentRoomId).toBe('hub');

    // Visit the Curio Shrine room -> spawns 2 distinct curios & grants second +4s
    const curioDoor = engine
      .getCurrentRoomExits()
      .find((e) => e.targetKind === 'curio')!;
    const timeBeforeCurio = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.enterAdjacentRoom(curioDoor.direction)).toBe(true);
    const inCurio = engine.getSnapshot();
    expect(inCurio.run.roomMap.currentRoomKind).toBe('curio');
    expect(inCurio.run.roomMap.roomsExplored).toBe(2);
    expect(inCurio.run.timeRemainingSec).toBeCloseTo(timeBeforeCurio + 4, 2);
    expect(inCurio.run.roomMap.doorsLocked).toBe(true);

    engine.destroy();
  });

  it('opens hub descent portal when kill quota is reached inside a side room and locks exits during Layer 4 Boss fight', () => {
    const engine = new GameEngine(
      new SaveManager('test_multiroom_boss_portal', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const firstDoor = engine.getCurrentRoomExits()[0]!;
    expect(engine.enterAdjacentRoom(firstDoor.direction)).toBe(true);

    // Spawn & defeat enough enemies inside the side room to reach L1 kill quota
    const target = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < target; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 560, y: 400 });
    }
    engine.clearScreenEnemies();

    // Portal opens in Hub and is flagged on the minimap while player is still in side room
    const afterQuota = engine.getSnapshot();
    expect(afterQuota.run.layerPortalOpen).toBe(true);
    const hubCell = afterQuota.run.roomMap.rooms.find((r) => r.id === 'hub');
    expect(hubCell?.hasPortalOrBoss).toBe(true);

    // Advance to Layer 4 and spawn Boss -> doors lock during Boss fight
    expect(engine.skipToNextLayer()).toBe(true); // L2
    expect(engine.skipToNextLayer()).toBe(true); // L3
    expect(engine.skipToNextLayer()).toBe(true); // L4
    expect(engine.getSnapshot().run.roomMap.currentRoomId).toBe('hub');
    expect(engine.getSnapshot().run.roomMap.doorsLocked).toBe(false);

    // Trigger Boss spawn via kill quota on Layer 4
    const l4Target = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < l4Target; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 640, y: 420 });
    }
    engine.clearScreenEnemies();

    const bossSnap = engine.getSnapshot();
    expect(bossSnap.run.activeBoss).not.toBeNull();
    expect(bossSnap.run.roomMap.doorsLocked).toBe(true);
    const l4Door = engine.getCurrentRoomExits()[0]!;
    expect(engine.enterAdjacentRoom(l4Door.direction)).toBe(false);

    engine.destroy();
  });
});
