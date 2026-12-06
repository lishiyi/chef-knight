import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { createMemoryStorage } from '@/test/testHelpers';
import { canShowUpdateBanner } from '@/ui/UpdateBanner';
import { GameEngine, SaveManager, triggerHaptic } from './index';

describe('Mobile & Tablet Optimization Engine Invariants', () => {
  it('persists touch/haptics settings and clamps touchJoystickScale safely', () => {
    const storage = createMemoryStorage();
    const sm1 = new SaveManager('test_mobile_prefs', storage);
    const engine1 = new GameEngine(sm1);

    engine1.updateSettings({
      hapticsEnabled: false,
      touchLeftHanded: true,
      touchShowIdleGuide: false,
      touchJoystickScale: 1.2,
    });

    const sm2 = new SaveManager('test_mobile_prefs', storage);
    const loaded = sm2.load();
    expect(loaded.settings.hapticsEnabled).toBe(false);
    expect(loaded.settings.touchLeftHanded).toBe(true);
    expect(loaded.settings.touchShowIdleGuide).toBe(false);
    expect(loaded.settings.touchJoystickScale).toBe(1.2);

    // Out-of-range joystick scale is clamped safely on load
    const raw = JSON.parse(storage.getItem('test_mobile_prefs')!);
    raw.settings.touchJoystickScale = 9.9;
    storage.setItem('test_mobile_prefs', JSON.stringify(raw));
    const clamped = sm2.load();
    expect(clamped.settings.touchJoystickScale).toBe(1.25);
  });

  it('right-side touch drag-to-aim overrides dungeon Auto-Aim and clears cleanly on lift', () => {
    const engine = new GameEngine(new SaveManager('test_touch_aim', null));
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    engine.updateSettings({ autoAttack: true, autoAim: true });

    // Drag right-half aim pad straight down (+Y => +PI/2)
    engine.input.setTouchAimVector(0, 48);
    expect(engine.input.getLastInputKind()).toBe('touch');
    expect(engine.input.getTouchAimAngle()).toBeCloseTo(Math.PI / 2, 4);

    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(engine.getSnapshot().player.aimAngleRad).toBeCloseTo(Math.PI / 2, 3);

    // Drag straight left (-X => PI)
    engine.input.setTouchAimVector(-60, 0);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    expect(Math.abs(engine.getSnapshot().player.aimAngleRad)).toBeCloseTo(Math.PI, 3);

    // Release clears touch aim cleanly
    engine.input.clearTouchAim();
    expect(engine.input.getTouchAimAngle()).toBeNull();
  });

  it('Kitchen tap-to-walk moves chef toward tapped floor spot and cancels on manual movement', () => {
    const engine = new GameEngine(new SaveManager('test_tap_walk', null));
    engine.goToScene('kitchen');
    const startX = engine.getSnapshot().player.x;

    // Tap to the right on the kitchen walkway floor
    const targetX = Math.min(1100, startX + 220);
    engine.input.queueVirtualCanvasClick(targetX, 590, 'touch');

    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const midX = engine.getSnapshot().player.x;
    expect(midX).toBeGreaterThan(startX + 40);

    // Manual left touch input immediately cancels tap-to-walk and moves left
    engine.input.setTouchMoveAxis(-1, 0);
    for (let i = 0; i < 15; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().player.x).toBeLessThan(midX);
  });

  it('tapping a distant Kitchen station on touch walks over and auto-triggers interaction', () => {
    const engine = new GameEngine(new SaveManager('test_tap_station', null));
    engine.goToScene('kitchen');

    // Skill tree workstation is on the right side of the kitchen (~x=960..1080)
    // Tap directly on the skill tree hotspot (x=1010, y=450)
    engine.input.queueVirtualCanvasClick(1010, 450, 'touch');

    for (let i = 0; i < 180; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (engine.getSnapshot().activeModal === 'skill_tree') {
        break;
      }
    }

    expect(engine.getSnapshot().activeModal).toBe('skill_tree');
  });

  it('triggerHaptic safely no-ops in Node/Vitest without throwing', () => {
    expect(triggerHaptic(25, true)).toBe(false);
    expect(triggerHaptic([20, 30, 40], true)).toBe(false);
    expect(triggerHaptic(25, false)).toBe(false);
  });

  it('shows update banner on title and kitchen, but suppresses it in dungeon and result', () => {
    expect(canShowUpdateBanner('title')).toBe(true);
    expect(canShowUpdateBanner('kitchen')).toBe(true);
    expect(canShowUpdateBanner('dungeon')).toBe(false);
    expect(canShowUpdateBanner('result')).toBe(false);
  });
});
