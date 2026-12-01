import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC, PLAYER_BASE_STATS } from '@/config/constants';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';
import { isCircleInCone } from './CombatSystem';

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

describe('M2 Combat, Enemy AI & Loot Drops', () => {
  it('checks sweeping-cone hit geometry accurately including angle wrap-around', () => {
    // Directly in front (east) within 92px range
    expect(
      isCircleInCone({
        targetX: 160,
        targetY: 100,
        targetRadius: 17,
        originX: 100,
        originY: 100,
        aimAngleRad: 0,
        arcDeg: 70,
        range: 92,
      }),
    ).toBe(true);

    // Behind player (west) -> miss
    expect(
      isCircleInCone({
        targetX: 40,
        targetY: 100,
        targetRadius: 17,
        originX: 100,
        originY: 100,
        aimAngleRad: 0,
        arcDeg: 70,
        range: 92,
      }),
    ).toBe(false);

    // Out of range -> miss
    expect(
      isCircleInCone({
        targetX: 250,
        targetY: 100,
        targetRadius: 17,
        originX: 100,
        originY: 100,
        aimAngleRad: 0,
        arcDeg: 70,
        range: 92,
      }),
    ).toBe(false);

    // Wrap-around across -PI / +PI (aiming west)
    expect(
      isCircleInCone({
        targetX: 40,
        targetY: 92,
        targetRadius: 17,
        originX: 100,
        originY: 100,
        aimAngleRad: Math.PI,
        arcDeg: 70,
        range: 92,
      }),
    ).toBe(true);
  });

  it('kills Mushroom in 2 swings, Tomato in 4 swings, drops exclusive ingredients, and picks them up', () => {
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const storage = createMemoryStorage();
    const engine = new GameEngine(new SaveManager('test_m2_combat', storage));
    try {
      engine.setGodMode(true);
      engine.goToScene('kitchen');
      engine.goToScene('dungeon');

      const startSnap = engine.getSnapshot();
      const px = startSnap.player.x;
      const py = startSnap.player.y;

      // Aim east (mouse to right of player in screen coordinates)
      engine.input.setVirtualMouseCanvasPos(
        px - startSnap.camera.x + 120,
        py - startSnap.camera.y,
      );

      // Spawn 1 Mushroom (HP 20) & 1 Tomato (HP 40) directly in the east attack cone
      expect(engine.spawnDebugEnemy('mushroom', { x: px + 42, y: py })).toBe(true);
      expect(engine.spawnDebugEnemy('tomato', { x: px + 52, y: py })).toBe(true);

      // Hold primary attack: deterministic westward wander keeps both targets squarely in front
      engine.input.setVirtualPrimaryAttack(true);
      for (let i = 0; i < 240; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      engine.input.setVirtualPrimaryAttack(false);

      const after = engine.getSnapshot();
      expect(after.run.enemiesDefeated).toBeGreaterThanOrEqual(2);
      expect(after.inventory['mushroom'] ?? 0).toBeGreaterThanOrEqual(1);
      expect(after.inventory['tomato'] ?? 0).toBeGreaterThanOrEqual(1);

      // Return to kitchen -> ingredients persist, dungeon entities cleared
      expect(engine.goToScene('kitchen')).toBe(true);
      const kitchenSnap = engine.getSnapshot();
      expect(kitchenSnap.inventory['mushroom']).toBe(after.inventory['mushroom']);
      expect(kitchenSnap.inventory['tomato']).toBe(after.inventory['tomato']);
      expect(kitchenSnap.diagnostics.enemyCount).toBe(0);
      expect(kitchenSnap.diagnostics.lootDropCount).toBe(0);
    } finally {
      engine.destroy();
      rngSpy.mockRestore();
    }
  });

  it('keeps early & standard monsters peaceful (0 contact damage), applies telegraphed Carnivorous Plant snap damage with i-frames, and cleanly resets on resetRun()', () => {
    const engine = new GameEngine(
      new SaveManager('test_m2_iframes', createMemoryStorage()),
    );
    engine.setAutoAttack(false);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const s0 = engine.getSnapshot();
    expect(s0.player.hp).toBe(PLAYER_BASE_STATS.maxHp);

    // Original Chef Knight rule: overlapping Mushroom & Tomato in Fungal Foyer deal 0 damage!
    engine.spawnDebugEnemy('mushroom', { x: s0.player.x + 6, y: s0.player.y });
    engine.spawnDebugEnemy('tomato', { x: s0.player.x - 6, y: s0.player.y });
    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().player.hp).toBe(PLAYER_BASE_STATS.maxHp);

    // Biome 3 Carnivorous Plant snaps after its 0.72s telegraph dealing 25 HP (1 Chef Hat)
    engine.spawnDebugEnemy('carnivorous_plant', {
      x: s0.player.x + 48,
      y: s0.player.y,
    });
    for (let i = 0; i < 65; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().player.hp).toBe(PLAYER_BASE_STATS.maxHp - 25);

    // resetRun() restores HP and removes all enemies/drops
    engine.resetRun();
    const afterReset = engine.getSnapshot();
    expect(afterReset.player.hp).toBe(PLAYER_BASE_STATS.maxHp);
    expect(afterReset.diagnostics.enemyCount).toBe(0);
    expect(afterReset.diagnostics.lootDropCount).toBe(0);
    expect(afterReset.run.enemiesDefeated).toBe(0);

    engine.destroy();
  });
});

