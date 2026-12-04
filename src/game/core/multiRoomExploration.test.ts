import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { createMemoryStorage } from '@/test/testHelpers';
import { GameEngine } from './GameEngine';
import { SaveManager } from './SaveManager';
import { OPPOSITE_EXIT_DIRECTION } from './SceneLayout';

describe('Phase 2A/2E: Multi-Room Dungeon Exploration (Random 0–2 Side Chambers, Reciprocal Exits & Minimap)', () => {
  it('randomly generates 0, 1, or 2 West/East side chambers per layer and supports full explore/clear/seal loop', () => {
    const engine = new GameEngine(new SaveManager('test_multiroom_core', createMemoryStorage()));
    engine.setGodMode(true);
    engine.goToScene('kitchen');

    // Verify random 0, 1, and 2 side-room counts all occur naturally across runs (and never > 2 or south doors)
    const observedCounts = new Set<number>();
    let foundTwoRoomRun = false;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      engine.goToScene('dungeon');
      const exits = engine.getCurrentRoomExits();
      expect(exits.length).toBeGreaterThanOrEqual(0);
      expect(exits.length).toBeLessThanOrEqual(2);
      for (const ex of exits) {
        expect(ex.direction === 'west' || ex.direction === 'east').toBe(true);
      }
      observedCounts.add(exits.length);
      if (exits.length === 2 && observedCounts.size === 3) {
        foundTwoRoomRun = true;
        break;
      }
      engine.goToScene('kitchen');
    }
    expect(observedCounts.has(0)).toBe(true);
    expect(observedCounts.has(1)).toBe(true);
    expect(observedCounts.has(2)).toBe(true);
    if (!foundTwoRoomRun) {
      for (let i = 0; i < 40; i += 1) {
        engine.goToScene('kitchen');
        engine.goToScene('dungeon');
        if (engine.getCurrentRoomExits().length === 2) break;
      }
    }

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

    // Layer 1 2-room roll pairs 1 treasure + 1 curio side room
    const sideKinds = new Set(hubExits.map((e) => e.targetKind));
    expect(sideKinds.has('treasure')).toBe(true);
    expect(sideKinds.has('curio')).toBe(true);

    // Enter the treasure room and verify +5s first-visit bonus, treasure chests, expanded guards (8), and reciprocal hub exit
    const treasureDoor = hubExits.find((e) => e.targetKind === 'treasure')!;
    const timeBefore = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.enterAdjacentRoom(treasureDoor.direction)).toBe(true);

    const inTreasure = engine.getSnapshot();
    expect(inTreasure.run.roomMap.currentRoomId).toBe(treasureDoor.targetRoomId);
    expect(inTreasure.run.roomMap.currentRoomKind).toBe('treasure');
    expect(inTreasure.run.roomMap.roomsExplored).toBe(1);
    expect(inTreasure.run.timeRemainingSec).toBeCloseTo(timeBefore + 5, 2);
    expect(inTreasure.diagnostics.chestCount).toBeGreaterThanOrEqual(2);
    expect(inTreasure.diagnostics.enemyCount).toBeGreaterThanOrEqual(8);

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

    // Defeat all guards in the treasure room -> return door unlocks, grants +2 Green Gem bounty & shows clear banner!
    const gemsBeforeClear = engine.getSnapshot().currencies.greenGems;
    engine.clearScreenEnemies();
    const afterTreasureClear = engine.getSnapshot();
    expect(afterTreasureClear.diagnostics.enemyCount).toBe(0);
    expect(afterTreasureClear.run.roomMap.doorsLocked).toBe(false);
    expect(afterTreasureClear.currencies.greenGems).toBeGreaterThanOrEqual(gemsBeforeClear + 2);
    expect(afterTreasureClear.layerBanner?.text).toContain('密室全清');
    expect(afterTreasureClear.layerBanner?.text).toContain('+2');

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

    // Visit the Curio Shrine room -> spawns 2 distinct curios, 7 guards & grants second +5s
    const curioDoor = engine.getCurrentRoomExits().find((e) => e.targetKind === 'curio')!;
    const timeBeforeCurio = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.enterAdjacentRoom(curioDoor.direction)).toBe(true);
    const inCurio = engine.getSnapshot();
    expect(inCurio.run.roomMap.currentRoomKind).toBe('curio');
    expect(inCurio.run.roomMap.roomsExplored).toBe(2);
    expect(inCurio.run.timeRemainingSec).toBeCloseTo(timeBeforeCurio + 5, 2);
    expect(inCurio.diagnostics.enemyCount).toBeGreaterThanOrEqual(7);
    expect(inCurio.run.roomMap.doorsLocked).toBe(true);

    // Clearing Curio room awards +1 Spice Bag clear bounty & shows clear banner
    const spiceBeforeClear = engine.getSnapshot().cooking.seasoningBags;
    engine.clearScreenEnemies();
    const afterCurioClear = engine.getSnapshot();
    expect(afterCurioClear.cooking.seasoningBags).toBeGreaterThanOrEqual(spiceBeforeClear + 1);
    expect(afterCurioClear.layerBanner?.text).toContain('密室全清');

    engine.destroy();
  });

  it('opens hub descent portal when kill quota is reached inside a side room and locks exits during Layer 4 Boss fight', () => {
    const engine = new GameEngine(
      new SaveManager('test_multiroom_boss_portal', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    for (let i = 0; i < 30; i += 1) {
      engine.goToScene('dungeon');
      if (engine.getCurrentRoomExits().length >= 1) break;
      engine.goToScene('kitchen');
    }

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
    expect(engine.enterAdjacentRoom('west')).toBe(false);
    expect(engine.enterAdjacentRoom('east')).toBe(false);

    // Defeating the Boss keeps Layer 4 side-room doors locked & seals all side rooms into closed doors
    engine.clearScreenEnemies();
    const afterBossSnap = engine.getSnapshot();
    expect(afterBossSnap.run.activeBoss).toBeNull();
    expect(afterBossSnap.run.roomMap.doorsLocked).toBe(true);
    for (const room of afterBossSnap.run.roomMap.rooms) {
      if (room.id !== 'hub') {
        expect(room.sealed).toBe(true);
      }
    }
    expect(engine.enterAdjacentRoom('west')).toBe(false);
    expect(engine.enterAdjacentRoom('east')).toBe(false);

    engine.destroy();
  });
});
