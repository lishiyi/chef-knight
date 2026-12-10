import { describe, expect, it } from 'vitest';
import {
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  HP_PER_HALF_CHEF_HAT,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import { t } from '@/data';
import { createMemoryStorage } from '@/test/testHelpers';
import { computeChefHatHudModel, computeLostHatRegions } from '@/ui/hud/DungeonHUD';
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

  it('computes Half Chef-Hat HUD slots, half-cap tail slots, DOM attributes, and crisp half-drop transitions', () => {
    const baseMaxHp = PLAYER_BASE_STATS.maxHp; // 4 full hats (80 HP)
    const lv1MaxHp = baseMaxHp + HP_PER_HALF_CHEF_HAT; // 4.5 hats (90 HP)
    const lv8MaxHp = baseMaxHp + 8 * HP_PER_HALF_CHEF_HAT; // 8 full hats (160 HP)

    // 1) Base full HP (80/80): 4 full lit slots
    const baseFull = computeChefHatHudModel(baseMaxHp, baseMaxHp);
    expect(baseFull.totalSlots).toBe(Math.ceil(baseMaxHp / HP_PER_CHEF_HAT));
    expect(baseFull.litHatsAttr).toBe(String(baseMaxHp / HP_PER_CHEF_HAT));
    expect(baseFull.litHalfHats).toBe(baseMaxHp / HP_PER_HALF_CHEF_HAT);
    expect(baseFull.maxHalfHats).toBe(baseMaxHp / HP_PER_HALF_CHEF_HAT);
    expect(baseFull.isLowHp).toBe(false);
    expect(baseFull.slots.every((s) => s.cap === 'full' && s.state === 'lit')).toBe(true);

    // 2) Odd-half tail slot at full HP (90/90): 4 full lit + 1 half-cap tail slot
    const lv1Full = computeChefHatHudModel(lv1MaxHp, lv1MaxHp);
    expect(lv1Full.totalSlots).toBe(Math.ceil(lv1MaxHp / HP_PER_CHEF_HAT));
    expect(lv1Full.litHatsAttr).toBe(String(lv1MaxHp / HP_PER_CHEF_HAT));
    expect(lv1Full.litHalfHats).toBe(lv1MaxHp / HP_PER_HALF_CHEF_HAT);
    expect(lv1Full.maxHalfHats).toBe(lv1MaxHp / HP_PER_HALF_CHEF_HAT);
    expect(lv1Full.slots.slice(0, -1).every((s) => s.cap === 'full' && s.state === 'lit')).toBe(
      true,
    );
    const tailSlot = lv1Full.slots[lv1Full.slots.length - 1];
    expect(tailSlot?.cap).toBe('half');
    expect(tailSlot?.slotCap).toBe(HP_PER_HALF_CHEF_HAT);
    expect(tailSlot?.state).toBe('half');

    // 3) Taking 1 full-hat hit from 90 -> 70 breaks tail left-half (losing) & slot 3 right-half (half)
    const afterFirstHitHp = lv1MaxHp - HP_PER_CHEF_HAT;
    const lostOnFirstHit = computeLostHatRegions(lv1MaxHp, afterFirstHitHp, lv1MaxHp);
    expect(lostOnFirstHit).toEqual({
      [lv1Full.totalSlots - 1]: 'left',
      [lv1Full.totalSlots - 2]: 'right',
    });
    const lv1AfterHit = computeChefHatHudModel(afterFirstHitHp, lv1MaxHp, lostOnFirstHit);
    expect(lv1AfterHit.litHatsAttr).toBe(String(afterFirstHitHp / HP_PER_CHEF_HAT));
    expect(lv1AfterHit.litHalfHats).toBe(afterFirstHitHp / HP_PER_HALF_CHEF_HAT);
    expect(lv1AfterHit.slots[lv1Full.totalSlots - 1]?.state).toBe('losing');
    expect(lv1AfterHit.slots[lv1Full.totalSlots - 1]?.lostRegion).toBe('left');
    expect(lv1AfterHit.slots[lv1Full.totalSlots - 2]?.state).toBe('half');
    expect(lv1AfterHit.slots[lv1Full.totalSlots - 2]?.lostRegion).toBe('right');

    // 4) Low-HP danger pulse stays active at both 20 HP (1 full hat) and 10 HP (0.5 hat)
    const lowFull = computeChefHatHudModel(HP_PER_CHEF_HAT, lv1MaxHp);
    expect(lowFull.isLowHp).toBe(true);
    expect(lowFull.slots[0]?.state).toBe('lit');
    expect(lowFull.slots[0]?.isDangerPulse).toBe(true);

    const lowHalf = computeChefHatHudModel(HP_PER_HALF_CHEF_HAT, lv1MaxHp);
    expect(lowHalf.isLowHp).toBe(true);
    expect(lowHalf.litHatsAttr).toBe('0.5');
    expect(lowHalf.litHalfHats).toBe(1);
    expect(lowHalf.slots[0]?.state).toBe('half');
    expect(lowHalf.slots[0]?.isDangerPulse).toBe(true);

    // 5) Max Iron Apron Lv 8 renders 8 full slots cleanly
    const lv8Full = computeChefHatHudModel(lv8MaxHp, lv8MaxHp);
    expect(lv8Full.totalSlots).toBe(8);
    expect(lv8Full.maxHalfHats).toBe(16);
    expect(lv8Full.slots.every((s) => s.cap === 'full' && s.state === 'lit')).toBe(true);

    // 6) Bilingual Iron Apron copy reflects +10 Max HP (+0.5 Chef Hat) without i-frame scaling
    const zhDesc = t('zh', 'skill_iron_apron_desc');
    const enDesc = t('en', 'skill_iron_apron_desc');
    expect(zhDesc).toContain(`+${HP_PER_HALF_CHEF_HAT}`);
    expect(zhDesc).toContain('0.5');
    expect(zhDesc).not.toContain('无敌');
    expect(enDesc).toContain(`+${HP_PER_HALF_CHEF_HAT}`);
    expect(enDesc).toContain('0.5');
    expect(enDesc.toLowerCase()).not.toContain('invulnerab');
  });
});
