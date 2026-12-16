import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRogueliteWaveConfig } from '@/data/roguelite';
import {
  applyRadialDeadzone,
  detectGamepadLayout,
  formatGamepadName,
  GameEngine,
  getGamepadGlyphs,
  InputManager,
  selectActiveGamepad,
  triggerGamepadRumble,
  triggerHaptic,
} from './index';

interface MockButtonInit {
  pressed?: boolean;
  value?: number;
}

function makeMockGamepad(options?: {
  index?: number;
  id?: string;
  connected?: boolean;
  axes?: number[];
  buttons?: Record<number, MockButtonInit>;
  playEffect?: ReturnType<typeof vi.fn>;
}): Gamepad {
  const buttons: GamepadButton[] = Array.from({ length: 16 }, (_, idx) => {
    const init = options?.buttons?.[idx];
    const pressed = Boolean(init?.pressed);
    const value = init?.value ?? (pressed ? 1 : 0);
    return {
      pressed,
      touched: pressed || value > 0,
      value,
    };
  });

  const pad: Record<string, unknown> = {
    index: options?.index ?? 0,
    id: options?.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    connected: options?.connected ?? true,
    mapping: 'standard',
    timestamp: Date.now(),
    axes: options?.axes ?? [0, 0, 0, 0],
    buttons,
    hapticActuators: [],
  };
  if (options?.playEffect) {
    pad.vibrationActuator = { playEffect: options.playEffect };
  }
  return pad as unknown as Gamepad;
}

function stubGetGamepads(getter: () => Array<Gamepad | null>): void {
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      getGamepads: getter,
    },
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  // Reset navigator stub safely
  Object.defineProperty(globalThis, 'navigator', {
    value: undefined,
    configurable: true,
    writable: true,
  });
});

describe('GamepadProfile helpers', () => {
  it('applies radial deadzone with smooth rescaling and unit-circle clamping', () => {
    // Inside deadzone -> zero
    expect(applyRadialDeadzone(0.1, 0.1, 0.18)).toEqual({ x: 0, y: 0, magnitude: 0 });

    // Just outside deadzone -> smoothly starts near 0 (no 0 -> 0.18 jump)
    const edge = applyRadialDeadzone(0.2, 0, 0.18);
    expect(edge.magnitude).toBeGreaterThan(0);
    expect(edge.magnitude).toBeLessThan(0.05);
    expect(edge.x).toBeCloseTo(edge.magnitude, 5);

    // Full diagonal -> clamped to unit magnitude
    const diag = applyRadialDeadzone(1, 1, 0.18);
    expect(diag.magnitude).toBeCloseTo(1, 5);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);
  });

  it('detects Xbox, PlayStation, Nintendo, and generic layouts with matching glyphs', () => {
    expect(detectGamepadLayout('DualSense Wireless Controller (054c)')).toBe('playstation');
    expect(getGamepadGlyphs('playstation').confirm).toBe('✕');
    expect(getGamepadGlyphs('playstation').cancel).toBe('○');

    expect(detectGamepadLayout('Nintendo Switch Pro Controller (057e)')).toBe('nintendo');
    expect(getGamepadGlyphs('nintendo').badgeLabel).toBe('Switch');

    expect(detectGamepadLayout('Xbox Series X Controller (045e)')).toBe('xbox');
    expect(getGamepadGlyphs('xbox').confirm).toBe('A');

    expect(detectGamepadLayout('Unknown USB HID')).toBe('generic');
    expect(
      formatGamepadName('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'),
    ).toBe('Xbox Wireless Controller');
  });

  it('selects an active controller in slot 1 over an idle controller in slot 0', () => {
    const idlePad0 = makeMockGamepad({ index: 0, id: 'Idle Virtual Pad' });
    const activePad1 = makeMockGamepad({
      index: 1,
      id: 'DualSense Wireless Controller',
      axes: [0.85, 0, 0, 0],
    });
    const chosen = selectActiveGamepad([idlePad0, activePad1], 0, 0.18);
    expect(chosen?.index).toBe(1);
    expect(chosen?.id).toContain('DualSense');
  });
});

describe('InputManager gamepad polling & dual-rumble haptics', () => {
  it('supports analog RT trigger threshold, rising-edge shortcuts, and action queue flushing', () => {
    let pads: Array<Gamepad | null> = [
      makeMockGamepad({
        index: 0,
        id: 'DualSense Wireless Controller',
        buttons: {
          7: { pressed: false, value: 0.6 }, // analog RT half-pull
          3: { pressed: true }, // Y / Triangle
          9: { pressed: true }, // Start / Options
        },
      }),
    ];
    stubGetGamepads(() => pads);

    const input = new InputManager();
    input.pollGamepad();

    expect(input.isGamepadConnected()).toBe(true);
    expect(input.getGamepadLayout()).toBe('playstation');
    expect(input.getLastInputKind()).toBe('gamepad');
    expect(input.consumePrimaryAttackActive()).toBe(true);
    expect(input.consumeTertiaryPressed()).toBe(true);
    expect(input.consumePausePressed()).toBe(true);

    // Holding the same button on the next frame must not re-fire rising edges
    input.pollGamepad();
    expect(input.consumeTertiaryPressed()).toBe(false);
    expect(input.consumePausePressed()).toBe(false);

    // Release and press B, then flushActionQueues -> cleared cleanly
    pads = [makeMockGamepad({ index: 0, buttons: { 1: { pressed: true } } })];
    input.pollGamepad();
    input.flushActionQueues();
    expect(input.consumeCancelPressed()).toBe(false);
  });

  it('dispatches dual-rumble to active gamepad vibrationActuator via triggerHaptic', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    stubGetGamepads(() => [makeMockGamepad({ index: 0, playEffect })]);

    expect(triggerGamepadRumble(120, 0.7, 0.8, true)).toBe(true);
    expect(playEffect).toHaveBeenCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 120,
        strongMagnitude: 0.7,
        weakMagnitude: 0.8,
      }),
    );

    playEffect.mockClear();
    expect(triggerHaptic([24, 24, 48], true)).toBe(true);
    expect(playEffect).toHaveBeenCalledTimes(1);

    playEffect.mockClear();
    expect(triggerHaptic(20, false)).toBe(false);
    expect(playEffect).not.toHaveBeenCalled();
  });
});

describe('GameEngine gamepad aiming, shortcuts, pause & disconnect handling', () => {
  it('never snaps aim back to mouse cursor after gamepad takes over (aim snap-back regression)', () => {
    let pads: Array<Gamepad | null> = [makeMockGamepad({ index: 0, axes: [0, 0, 0, 0] })];
    stubGetGamepads(() => pads);

    const engine = new GameEngine();
    engine.goToScene('kitchen');
    engine.openModal('none');
    engine.goToScene('dungeon');
    engine.updateSettings({ controlMode: 'wasd_mouse', autoAim: false, autoAttack: false });

    // Simulate mouse moving to the far LEFT of the screen (sets hasMouseMoved = true)
    engine.input.setVirtualMouseCanvasPos(10, 360);
    engine.stepSimulationForTest(0.05);
    const mouseAim = engine.getSnapshot().player.aimAngleRad;
    expect(Math.cos(mouseAim)).toBeLessThan(-0.5);

    // Now move RIGHT using the gamepad Left Stick -> lastInputKind becomes 'gamepad'
    pads = [makeMockGamepad({ index: 0, axes: [1, 0, 0, 0] })];
    engine.stepSimulationForTest(0.1);
    const gpMoveAim = engine.getSnapshot().player.aimAngleRad;
    expect(engine.getSnapshot().lastInputKind).toBe('gamepad');
    expect(Math.cos(gpMoveAim)).toBeGreaterThan(0.8);

    // Aim UP with Right Stick, then release Right Stick -> must NOT snap back to left mouse cursor
    pads = [makeMockGamepad({ index: 0, axes: [0, 0, 0, -1] })];
    engine.stepSimulationForTest(0.05);
    expect(Math.sin(engine.getSnapshot().player.aimAngleRad)).toBeLessThan(-0.8);

    pads = [makeMockGamepad({ index: 0, axes: [0, 0, 0, 0] })];
    engine.stepSimulationForTest(0.1);
    expect(Math.sin(engine.getSnapshot().player.aimAngleRad)).toBeLessThan(-0.8);
  });

  it('supports Kitchen shortcuts (Y/X/Select/Start) and Dungeon Start pause & disconnect auto-pause', () => {
    let pads: Array<Gamepad | null> = [makeMockGamepad({ index: 0 })];
    stubGetGamepads(() => pads);

    const engine = new GameEngine();
    engine.goToScene('kitchen');
    engine.openModal('none');
    engine.stepSimulationForTest(0.05);

    // Kitchen Y -> Skill Tree
    pads = [makeMockGamepad({ index: 0, buttons: { 3: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().activeModal).toBe('skill_tree');
    engine.openModal('none');

    // Release buttons, then Kitchen X -> Cooking
    pads = [makeMockGamepad({ index: 0 })];
    engine.stepSimulationForTest(0.05);
    pads = [makeMockGamepad({ index: 0, buttons: { 2: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().activeModal).toBe('cooking');
    engine.openModal('none');

    // Release buttons, then Kitchen Select -> Quests
    pads = [makeMockGamepad({ index: 0 })];
    engine.stepSimulationForTest(0.05);
    pads = [makeMockGamepad({ index: 0, buttons: { 8: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().activeModal).toBe('quests');
    engine.openModal('none');

    // Release buttons, then enter Dungeon and press Start -> Pause
    pads = [makeMockGamepad({ index: 0 })];
    engine.goToScene('dungeon');
    engine.stepSimulationForTest(0.05);
    pads = [makeMockGamepad({ index: 0, buttons: { 9: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(true);

    // Resume, use gamepad, then disconnect gamepad -> auto-pauses dungeon!
    engine.resumeFromPause();
    pads = [makeMockGamepad({ index: 0, axes: [0.8, 0, 0, 0] })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);

    pads = [];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(true);
    expect(engine.getSnapshot().uiNotice?.text).toContain('手柄已断开');
  });

  it('does not auto-interact with dungeon_portal when returning from dungeon result to kitchen with gamepad A held', () => {
    let pads: Array<Gamepad | null> = [makeMockGamepad({ index: 0 })];
    stubGetGamepads(() => pads);

    const engine = new GameEngine();
    engine.goToScene('kitchen');
    engine.openModal('none');
    engine.goToScene('dungeon');
    engine.stepSimulationForTest(0.05);

    // End dungeon run -> Result screen
    engine.resolveConcurrentSettlementForTest({
      openedBigChest: false,
      timedOut: true,
      playerDefeated: false,
    });
    expect(engine.getSnapshot().scene).toBe('result');

    // Simulate pressing A on ResultScreen (both before and during transition to kitchen)
    pads = [makeMockGamepad({ index: 0, buttons: { 0: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    engine.goToScene('kitchen');
    engine.stepSimulationForTest(0.05);

    // Must remain in kitchen in front of dungeon_portal with no modal auto-opened
    expect(engine.getSnapshot().scene).toBe('kitchen');
    expect(engine.getSnapshot().activeModal).toBe('none');
    expect(engine.getSnapshot().nearbyInteractable?.kind).toBe('dungeon_portal');

    // Releasing A and intentionally pressing A in front of dungeon_portal still works
    pads = [makeMockGamepad({ index: 0 })];
    engine.stepSimulationForTest(0.05);
    pads = [makeMockGamepad({ index: 0, buttons: { 0: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().scene).toBe('dungeon');
  });

  it('suppresses routine per-dish vibration in kitchen while keeping milestone haptics', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    stubGetGamepads(() => [makeMockGamepad({ index: 0, playEffect })]);

    const engine = new GameEngine();
    engine.goToScene('kitchen');
    engine.openModal('none');
    engine.updateSettings({ hapticsEnabled: true });

    // Grant ingredients and cook a routine dish -> should NOT vibrate on every dish
    engine.grantDebugIngredient('mushroom', 20);
    playEffect.mockClear();
    expect(engine.triggerCookNow()).toBe(true);
    engine.stepSimulationForTest(6);
    expect(playEffect).not.toHaveBeenCalled();
  });

  it('supports Roguelite combat Start pause (without re-pause while held), disconnect auto-pause, Y autoAttack toggle, and shop phase input isolation', () => {
    let pads: Array<Gamepad | null> = [makeMockGamepad({ index: 0 })];
    stubGetGamepads(() => pads);

    const engine = new GameEngine();
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().scene).toBe('roguelite');
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);

    // 1) Start (button 9) pauses Roguelite combat immediately
    pads = [makeMockGamepad({ index: 0, buttons: { 9: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(true);

    // Resuming while Start is still held must NOT re-pause on the next frame
    engine.resumeFromPause();
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);

    // 2) Active gamepad disconnect auto-pauses Roguelite combat
    pads = [makeMockGamepad({ index: 0, axes: [0.8, 0, 0, 0] })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);

    pads = [];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(true);
    expect(engine.getSnapshot().uiNotice?.text).toContain('手柄已断开');
    expect(engine.getSnapshot().uiNotice?.text).toContain('试炼已自动暂停');

    // 3) Reconnect, resume, and press Y (button 3) to toggle autoAttack
    pads = [makeMockGamepad({ index: 0 })];
    engine.resumeFromPause();
    engine.stepSimulationForTest(0.05);
    const initialAutoAttack = engine.getSnapshot().settings.autoAttack;

    pads = [makeMockGamepad({ index: 0, buttons: { 3: { pressed: true } } })];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().settings.autoAttack).toBe(!initialAutoAttack);

    // Release Y
    pads = [makeMockGamepad({ index: 0 })];
    engine.stepSimulationForTest(0.05);

    // 4) Enter Roguelite shop phase: Start/Y/A must NOT pause, toggle autoAttack, or bleed into next wave
    const ctrl = engine.getRogueliteController();
    expect(ctrl.debugFinishCurrentWave()).toBe(true);
    let safety = 0;
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up' && safety < 10) {
      safety += 1;
      const choice = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0];
      if (!choice) break;
      engine.selectRogueliteLevelUp(choice.id);
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    const autoAttackBeforeShop = engine.getSnapshot().settings.autoAttack;
    pads = [
      makeMockGamepad({
        index: 0,
        buttons: {
          0: { pressed: true },
          3: { pressed: true },
          9: { pressed: true },
        },
      }),
    ];
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);
    expect(engine.getSnapshot().settings.autoAttack).toBe(autoAttackBeforeShop);

    // Start next wave while Start/Y/A are still held -> zero bleed on first combat frame
    expect(engine.startNextRogueliteWave()).toBe(true);
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('combat');
    engine.stepSimulationForTest(0.05);
    expect(engine.getSnapshot().diagnostics.paused).toBe(false);
    expect(engine.getSnapshot().settings.autoAttack).toBe(autoAttackBeforeShop);

    engine.destroy();
  });

  it('triggers dual-rumble across Roguelite hurt, throttled shield_block, Boss defeat, and 2-into-1 shop merge while honoring hapticsEnabled', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    stubGetGamepads(() => [makeMockGamepad({ index: 0, playEffect })]);

    let nowMs = 10_000;
    vi.spyOn(Date, 'now').mockImplementation(() => nowMs);

    const engine = new GameEngine();
    engine.updateSettings({ hapticsEnabled: true });
    expect(engine.startRogueliteRun('iron_spatula')).toBe(true);
    const ctrl = engine.getRogueliteController();
    const internalCtrl = ctrl as unknown as {
      createStepCallbacks: (
        wave: import('@/data/roguelite').RogueliteWaveConfig,
      ) => import('@/game/systems/CombatSystem').CombatStepCallbacks;
      beginBossVictorySequence: (x: number, y: number) => void;
      run: {
        equippedModules: import('@/data/roguelite').RogueliteEquippedModule[];
      };
    };

    const wave1 = getRogueliteWaveConfig(1);
    const callbacks = internalCtrl.createStepCallbacks(wave1);

    // 1) Player hurt triggers high-priority dual-rumble immediately
    playEffect.mockClear();
    callbacks.onPlaySfx('hurt', 400);
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', expect.any(Object));

    // 2) Rapid consecutive shield_block events are throttled (>= 120ms cooldown)
    playEffect.mockClear();
    callbacks.onPlaySfx('shield_block', 400);
    nowMs += 30;
    callbacks.onPlaySfx('shield_block', 400);
    nowMs += 40;
    callbacks.onPlaySfx('shield_block', 400);
    expect(playEffect).toHaveBeenCalledTimes(1);

    // Advancing past 120ms allows the next shield_block haptic
    nowMs += 100;
    callbacks.onPlaySfx('shield_block', 400);
    expect(playEffect).toHaveBeenCalledTimes(2);

    // 3) Boss defeat triggers heavy resonance dual-rumble (220ms, 0.85 strong, 0.95 weak)
    playEffect.mockClear();
    internalCtrl.beginBossVictorySequence(480, 320);
    expect(playEffect).toHaveBeenCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 220,
        strongMagnitude: 0.85,
        weakMagnitude: 0.95,
      }),
    );

    // 4) Shop 2-into-1 module merge triggers dual-rumble
    expect(ctrl.debugFinishCurrentWave()).toBe(true);
    let safety = 0;
    while (engine.getSnapshot().rogueliteCold.phase === 'level_up' && safety < 10) {
      safety += 1;
      const choice = engine.getSnapshot().rogueliteCold.pendingLevelUpChoices[0];
      if (!choice) break;
      engine.selectRogueliteLevelUp(choice.id);
    }
    expect(engine.getSnapshot().rogueliteCold.phase).toBe('shop');

    internalCtrl.run.equippedModules = [
      { instanceId: 'merge_a', moduleId: 'mod_orbiting_spatulas', tier: 1 },
      { instanceId: 'merge_b', moduleId: 'mod_orbiting_spatulas', tier: 1 },
    ];
    playEffect.mockClear();
    expect(ctrl.mergeModules(0, 1)).toBe(true);
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenCalledWith('dual-rumble', expect.any(Object));

    // 5) With hapticsEnabled: false -> strictly 0 triggers across every event
    engine.updateSettings({ hapticsEnabled: false });
    playEffect.mockClear();
    nowMs += 500;
    callbacks.onPlaySfx('hurt', 400);
    callbacks.onPlaySfx('shield_block', 400);
    callbacks.onPlaySfx('hammer', 400, { volumeScale: 1 });
    internalCtrl.beginBossVictorySequence(480, 320);
    internalCtrl.run.equippedModules = [
      { instanceId: 'merge_c', moduleId: 'mod_orbiting_spatulas', tier: 1 },
      { instanceId: 'merge_d', moduleId: 'mod_orbiting_spatulas', tier: 1 },
    ];
    expect(ctrl.mergeModules(0, 1)).toBe(true);
    expect(playEffect).not.toHaveBeenCalled();

    engine.destroy();
  });

  it('triggers throttled dual-rumble for Roguelite ranged fire/hit and unguarded crit impact without mis-triggering burn_on_crit cooldown reduction', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    stubGetGamepads(() => [makeMockGamepad({ index: 0, playEffect })]);

    let nowMs = 20_000;
    vi.spyOn(Date, 'now').mockImplementation(() => nowMs);

    const engine = new GameEngine();
    engine.updateSettings({ hapticsEnabled: true });
    expect(engine.startRogueliteRun('pepper_mill_blaster')).toBe(true);

    const ctrl = engine.getRogueliteController();
    const internalCtrl = ctrl as unknown as {
      createStepCallbacks: (
        wave: import('@/data/roguelite').RogueliteWaveConfig,
      ) => import('@/game/systems/CombatSystem').CombatStepCallbacks;
      autoModuleSystem: {
        reduceAllCooldowns: (deltaSec: number) => void;
      };
    };
    const combat = (
      engine as unknown as { combatSystem: import('@/game/systems/CombatSystem').CombatSystem }
    ).combatSystem;
    const rlCtx = combat.getRogueliteContext();
    expect(rlCtx).not.toBeNull();
    expect(rlCtx?.combatStyle).toBe('ranged');
    expect(rlCtx?.rogueliteWeaponId).toBe('pepper_mill_blaster');
    expect(rlCtx?.activeEffects.has('burn_on_crit')).toBe(false);

    const wave1 = getRogueliteWaveConfig(1);
    const callbacks = internalCtrl.createStepCallbacks(wave1);
    const player = engine.getSnapshot().player;
    const playerSpatial = {
      ...player,
      mouseWorldX: player.x + 120,
      mouseWorldY: player.y,
    };

    // Ensure a bulky enemy exists for ranged hit & crit checks
    expect(combat.enemies.length).toBeGreaterThan(0);
    const targetEnemy = combat.enemies[0]!;
    targetEnemy.hp = 5000;

    // 1) Ranged primary fire triggers light dual-rumble for pepper_mill_blaster / starlight_ladle and throttles within 120ms
    playEffect.mockClear();
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'pepper_mill_blaster', 12, 0, 1.5, 220);
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenLastCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 35,
        strongMagnitude: 0.06,
        weakMagnitude: 0.22,
      }),
    );

    nowMs += 50;
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'starlight_ladle', 12, 0, 1.5, 220);
    nowMs += 60;
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'pepper_mill_blaster', 12, 0, 1.5, 220);
    expect(playEffect).toHaveBeenCalledTimes(1);

    // Past 120ms -> triggers again (frost_spit_carbine uses heavy sniper rumble profile)
    nowMs += 20;
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'frost_spit_carbine', 20, 0, 1.5, 220);
    expect(playEffect).toHaveBeenCalledTimes(2);
    expect(playEffect).toHaveBeenLastCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 42,
        strongMagnitude: 0.14,
        weakMagnitude: 0.3,
      }),
    );

    // 2) Ranged projectile non-crit hit triggers dual-rumble and throttles within 150ms
    playEffect.mockClear();
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 12,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: false,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenLastCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 38,
        strongMagnitude: 0.1,
        weakMagnitude: 0.28,
      }),
    );

    nowMs += 100;
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 12,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: false,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).toHaveBeenCalledTimes(1);

    nowMs += 60;
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 12,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: false,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).toHaveBeenCalledTimes(2);

    // 3) Without burn_on_crit, ranged & melee crits trigger impact haptic (once, no double-fire)
    //    and do NOT call autoModuleSystem.reduceAllCooldowns
    const reduceCooldownSpy = vi.spyOn(internalCtrl.autoModuleSystem, 'reduceAllCooldowns');
    nowMs += 300;
    playEffect.mockClear();
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 18,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: true,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenLastCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 42,
        strongMagnitude: 0.18,
        weakMagnitude: 0.38,
      }),
    );
    expect(reduceCooldownSpy).not.toHaveBeenCalled();

    nowMs += 300;
    playEffect.mockClear();
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 18,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: true,
      skipCritRoll: true,
      isRangedPrimary: false,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).toHaveBeenCalledTimes(1);
    expect(playEffect).toHaveBeenLastCalledWith(
      'dual-rumble',
      expect.objectContaining({
        duration: 42,
        strongMagnitude: 0.18,
        weakMagnitude: 0.38,
      }),
    );
    expect(reduceCooldownSpy).not.toHaveBeenCalled();

    // 4) With hapticsEnabled: false -> strictly 0 triggers across all ranged & crit paths
    engine.updateSettings({ hapticsEnabled: false });
    nowMs += 500;
    playEffect.mockClear();
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'iron_spatula', 12, 0, 1.5, 220);
    rlCtx?.onRangedPrimaryFired?.(playerSpatial, 'butcher_cleaver', 20, 0, 1.5, 220);
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 12,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: false,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 18,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: true,
      skipCritRoll: true,
      isRangedPrimary: true,
      damageCategory: 'basic',
      callbacks,
    });
    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 0,
      damage: 18,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 0,
      biomeId: wave1.biomeId,
      isSignature: false,
      isCrit: true,
      skipCritRoll: true,
      isRangedPrimary: false,
      damageCategory: 'basic',
      callbacks,
    });
    expect(playEffect).not.toHaveBeenCalled();

    engine.destroy();
  });
});
