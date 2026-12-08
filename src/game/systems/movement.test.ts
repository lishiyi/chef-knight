import { describe, expect, it } from 'vitest';
import { CANVAS_HEIGHT, CANVAS_WIDTH, FIXED_TIMESTEP_SEC } from '@/config/constants';
import { GameEngine } from '@/game/core/GameEngine';
import { InputManager } from '@/game/core/InputManager';
import { SaveManager } from '@/game/core/SaveManager';
import {
  getDungeonLayout,
  getKitchenDungeonReturnSpawn,
  getKitchenLayout,
} from '@/game/core/SceneLayout';
import { Camera } from '@/game/render/Camera';
import { createMemoryStorage } from '@/test/testHelpers';
import { MovementSystem, resolveCircleVsRect } from './MovementSystem';

describe('M1 Movement, Collision & Camera', () => {
  it('normalizes diagonal WASD input so diagonal speed equals cardinal speed', () => {
    const input = new InputManager();
    input.setVirtualKey('KeyW', true);
    input.setVirtualKey('KeyD', true);
    const axis = input.getKeyboardMoveAxis();
    expect(Math.hypot(axis.x, axis.y)).toBeCloseTo(1, 6);
  });

  it('never tunnels through arena walls or obstacles even at 5x speed and never produces NaN', () => {
    const movement = new MovementSystem();
    const layout = getKitchenLayout();
    const input = new InputManager();
    const camera = new Camera();
    movement.placeAtSpawn(layout);

    // Push straight west into the cauldron and outer wall at extreme speed
    input.setVirtualKey('KeyA', true);
    input.setVirtualKey('KeyW', true);
    for (let i = 0; i < 240; i += 1) {
      movement.stepMovement({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        input,
        camera,
        controlMode: 'wasd_mouse',
        moveSpeedMult: 5,
      });
      const p = movement.getPlayerState();
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(layout.wallThickness + p.radius - 1e-4);
      expect(p.x).toBeLessThanOrEqual(layout.width - layout.wallThickness - p.radius + 1e-4);
      expect(p.y).toBeGreaterThanOrEqual(layout.wallThickness + p.radius - 1e-4);
      expect(p.y).toBeLessThanOrEqual(layout.height - layout.wallThickness - p.radius + 1e-4);
    }

    // Verify deep interior fallback on circle-vs-rect produces valid pushed-out position
    const obs = layout.obstacles[0]!;
    const deep = { x: obs.x + obs.width / 2, y: obs.y + obs.height / 2 };
    resolveCircleVsRect(deep, 18, obs);
    expect(Number.isFinite(deep.x)).toBe(true);
    expect(Number.isFinite(deep.y)).toBe(true);
    const outsideX = deep.x <= obs.x - 17.9 || deep.x >= obs.x + obs.width + 17.9;
    const outsideY = deep.y <= obs.y - 17.9 || deep.y >= obs.y + obs.height + 17.9;
    expect(outsideX || outsideY).toBe(true);
  });

  it('supports reserved mouse_only movement with deadzone stop', () => {
    const movement = new MovementSystem();
    const layout = getKitchenLayout();
    const input = new InputManager();
    const camera = new Camera();
    movement.placeAtSpawn(layout);
    const startX = movement.getPlayerState().x;

    input.setVirtualMouseCanvasPos(startX + 180, movement.getPlayerState().y);
    for (let i = 0; i < 90; i += 1) {
      movement.stepMovement({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        input,
        camera,
        controlMode: 'mouse_only',
        moveSpeedMult: 1,
      });
    }

    const after = movement.getPlayerState();
    expect(after.x).toBeGreaterThan(startX + 140);
    expect(Math.abs(after.x - (startX + 180))).toBeLessThanOrEqual(16);
  });

  it('clamps Camera cleanly to dungeon arena bounds and preserves screenToWorld accuracy', () => {
    const dungeon = getDungeonLayout('fungal_foyer');
    const camera = new Camera();
    camera.snapTo(0, 0, dungeon.width, dungeon.height);
    expect(camera.x).toBe(0);
    expect(camera.y).toBe(0);

    camera.snapTo(dungeon.width, dungeon.height, dungeon.width, dungeon.height);
    expect(camera.x).toBe(dungeon.width - CANVAS_WIDTH);
    expect(camera.y).toBe(dungeon.height - CANVAS_HEIGHT);

    const worldPt = camera.screenToWorld(320, 180);
    const backToScreen = camera.worldToScreen(worldPt.x, worldPt.y);
    expect(backToScreen.x).toBeCloseTo(320, 6);
    expect(backToScreen.y).toBeCloseTo(180, 6);
  });

  it('walks to Kitchen Dungeon Portal, enters Dungeon via [E], scrolls camera, and resets cleanly', () => {
    const engine = new GameEngine(new SaveManager('test_m1_engine', createMemoryStorage()));
    expect(engine.goToScene('kitchen')).toBe(true);

    // Walk east along the 2.5D kitchen corridor toward the arched Dungeon Doorway on the right
    engine.input.setVirtualKey('KeyD', true);
    for (let i = 0; i < 180; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (engine.getSnapshot().nearbyInteractable?.kind === 'dungeon_portal') {
        break;
      }
    }
    engine.input.setVirtualKey('KeyD', false);
    expect(engine.getSnapshot().nearbyInteractable?.kind).toBe('dungeon_portal');

    // Trigger interact ([E]) to enter Dungeon
    engine.input.queueVirtualInteract();
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().scene).toBe('dungeon');
    expect(engine.getSnapshot().arena.width).toBe(1440);
    expect(engine.getSnapshot().arena.height).toBe(960);

    // Walk south-east to verify camera scrolling
    engine.input.setVirtualKey('KeyS', true);
    engine.input.setVirtualKey('KeyD', true);
    for (let i = 0; i < 180; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    engine.input.setVirtualKey('KeyS', false);
    engine.input.setVirtualKey('KeyD', false);

    const movedSnap = engine.getSnapshot();
    expect(movedSnap.camera.y).toBeGreaterThan(50);
    expect(movedSnap.camera.x).toBeGreaterThan(80);
    expect(movedSnap.camera.x).toBeLessThanOrEqual(1440 - CANVAS_WIDTH);
    expect(movedSnap.camera.y).toBeLessThanOrEqual(960 - CANVAS_HEIGHT);

    // resetRun() snaps back to dungeon spawn cleanly
    engine.resetRun();
    const resetSnap = engine.getSnapshot();
    expect(resetSnap.player.x).toBeCloseTo(720, 0);
    expect(resetSnap.player.vx).toBe(0);
    expect(resetSnap.player.vy).toBe(0);
    engine.destroy();
  });

  it('spawns player in front of kitchen dungeon portal when returning from dungeon or result', () => {
    const engine = new GameEngine(new SaveManager('test_dungeon_return', createMemoryStorage()));
    const kitchenLayout = getKitchenLayout();
    const returnSpawn = getKitchenDungeonReturnSpawn(kitchenLayout);

    // Initial entry from title uses default kitchen spawn
    expect(engine.goToScene('kitchen')).toBe(true);
    const initialSnap = engine.getSnapshot();
    expect(initialSnap.player.x).toBeCloseTo(kitchenLayout.spawnX, 1);
    expect(initialSnap.player.y).toBeCloseTo(kitchenLayout.spawnY, 1);

    // Returning directly from dungeon -> kitchen places player in front of dungeon_portal
    expect(engine.goToScene('dungeon')).toBe(true);
    expect(engine.goToScene('kitchen')).toBe(true);
    const fromDungeonSnap = engine.getSnapshot();
    expect(fromDungeonSnap.player.x).toBeCloseTo(returnSpawn.x, 1);
    expect(fromDungeonSnap.player.y).toBeCloseTo(returnSpawn.y, 1);
    expect(fromDungeonSnap.nearbyInteractable?.kind).toBe('dungeon_portal');

    // Returning via result screen -> kitchen also places player in front of dungeon_portal
    expect(engine.goToScene('dungeon')).toBe(true);
    engine.resolveConcurrentSettlementForTest({
      openedBigChest: false,
      timedOut: true,
      playerDefeated: false,
    });
    expect(engine.getSnapshot().scene).toBe('result');
    expect(engine.goToScene('kitchen')).toBe(true);
    const fromResultSnap = engine.getSnapshot();
    expect(fromResultSnap.player.x).toBeCloseTo(returnSpawn.x, 1);
    expect(fromResultSnap.player.y).toBeCloseTo(returnSpawn.y, 1);
    expect(fromResultSnap.nearbyInteractable?.kind).toBe('dungeon_portal');
    engine.destroy();
  });
});
