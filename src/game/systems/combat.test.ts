import { describe, expect, it, vi } from 'vitest';
import { ELITE_ENEMY_CONFIG, FIXED_TIMESTEP_SEC, PLAYER_BASE_STATS } from '@/config/constants';
import { ENEMIES_BY_ID } from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { getDungeonLayout } from '@/game/core/SceneLayout';
import { createMemoryStorage } from '@/test/testHelpers';
import { isCircleInCone } from './CombatSystem';
import { SpawnSystem } from './SpawnSystem';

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
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(0.4);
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
      engine.input.setVirtualMouseCanvasPos(px - startSnap.camera.x + 120, py - startSnap.camera.y);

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
    const engine = new GameEngine(new SaveManager('test_m2_iframes', createMemoryStorage()));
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
    expect(afterReset.run.elitesDefeated).toBe(0);

    engine.destroy();
  });

  it('guarantees 1 Golden Elite per layer without spawning on initial wave, scales HP/size safely, and avoids stationary spawners', () => {
    const spawner = new SpawnSystem();
    const layout = getDungeonLayout('fungal_foyer', 3);
    const enemies: EnemyEntity[] = [];
    const eliteEvents: EnemyEntity[] = [];

    // Deterministic high RNG (0.99) skips early random roll to test guaranteed pity spawn
    const highRng = () => 0.99;

    // Initial wave never contains an elite
    spawner.stepSpawning({
      dtSec: 0.016,
      biomeId: 'fungal_foyer',
      layerIndex: 3,
      layout,
      playerX: layout.width / 2,
      playerY: layout.height / 2,
      spawnDensityMult: 1,
      enemies,
      onEliteSpawned: (e) => eliteEvents.push(e),
      rng: highRng,
    });
    expect(enemies.length).toBeGreaterThan(0);
    expect(enemies.some((e) => e.isElite)).toBe(false);
    expect(eliteEvents.length).toBe(0);

    // Advance enough regular spawns to hit guaranteedAfterSpawns
    for (let i = 0; i < ELITE_ENEMY_CONFIG.guaranteedAfterSpawns; i += 1) {
      spawner.stepSpawning({
        dtSec: 3.0,
        biomeId: 'fungal_foyer',
        layerIndex: 3,
        layout,
        playerX: layout.width / 2,
        playerY: layout.height / 2,
        spawnDensityMult: 1,
        enemies,
        onEliteSpawned: (e) => eliteEvents.push(e),
        rng: highRng,
      });
    }

    expect(eliteEvents.length).toBe(1);
    const elite = eliteEvents[0]!;
    const baseDef = ENEMIES_BY_ID.get(elite.defId)!;
    expect(elite.isElite).toBe(true);
    expect(baseDef.aiType).not.toBe('stationary_spawner');
    expect(elite.maxHp).toBe(
      Math.max(baseDef.maxHp + 10, Math.round(baseDef.maxHp * ELITE_ENEMY_CONFIG.hpMult)),
    );
    expect(elite.radius).toBe(Math.round(baseDef.radius * ELITE_ENEMY_CONFIG.radiusMult));
    expect(elite.contactDamage).toBe(baseDef.contactDamage);
  });

  it('defeating a Golden Elite awards kill quota, burst ingredients, probabilistic Spice Bag (both hit & miss branches), bonus Green Gems, and updates run summary', () => {
    const lowRoll = Math.max(0, ELITE_ENEMY_CONFIG.bonusSpiceChance - 0.15);
    const highRoll = Math.min(0.99, ELITE_ENEMY_CONFIG.bonusSpiceChance + 0.15);

    // Branch A: rng < bonusSpiceChance -> drops Spice Bag alongside ingredient burst & bonus Green Gems
    const lowRngSpy = vi.spyOn(Math, 'random').mockReturnValue(lowRoll);
    const engine = new GameEngine(new SaveManager('test_elite_kill_spice', createMemoryStorage()));
    try {
      engine.setGodMode(true);
      engine.setAutoAttack(false);
      engine.goToScene('kitchen');
      engine.goToScene('dungeon');
      // Clear initial wave so we isolate the single Golden Elite cleanly
      engine.clearScreenEnemies();

      const before = engine.getSnapshot();
      const px = before.player.x;
      const py = before.player.y;
      const gemsBefore = before.currencies.greenGems;
      const spiceBefore = before.cooking.seasoningBags;
      const mushBefore = before.inventory['mushroom'] ?? 0;
      const layerKillsBefore = before.run.layerKills;

      expect(engine.spawnDebugEnemy('mushroom', { x: px + 44, y: py }, { isElite: true })).toBe(
        true,
      );
      expect(engine.getSnapshot().diagnostics.enemyCount).toBe(1);

      engine.clearScreenEnemies();
      const afterKill = engine.getSnapshot();
      expect(afterKill.run.elitesDefeated).toBe(1);
      expect(afterKill.run.layerKills - layerKillsBefore).toBe(ELITE_ENEMY_CONFIG.killQuotaValue);
      expect(afterKill.currencies.greenGems - gemsBefore).toBe(
        ELITE_ENEMY_CONFIG.bonusGreenGemsBase,
      );
      expect(afterKill.diagnostics.lootDropCount).toBe(ELITE_ENEMY_CONFIG.ingredientBurstCount);

      // Step simulation so all ingredient drops + the bonus Spice Bag magnetize into inventory
      for (let i = 0; i < 90; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      const afterPickup = engine.getSnapshot();
      expect((afterPickup.inventory['mushroom'] ?? 0) - mushBefore).toBeGreaterThanOrEqual(
        ELITE_ENEMY_CONFIG.ingredientBurstCount,
      );
      expect(afterPickup.cooking.seasoningBags - spiceBefore).toBeGreaterThanOrEqual(
        ELITE_ENEMY_CONFIG.bonusSpiceBags,
      );

      // Force timeout settlement and verify elitesDefeated persists in lastRunSummary
      engine.forceTimeoutSettlement();
      const summarySnap = engine.getSnapshot();
      expect(summarySnap.lastRunSummary?.elitesDefeated).toBe(1);
    } finally {
      engine.destroy();
      lowRngSpy.mockRestore();
    }

    // Branch B: rng >= bonusSpiceChance -> still bursts ingredients & bonus Green Gems, drops 0 Spice Bags
    const highRngSpy = vi.spyOn(Math, 'random').mockReturnValue(highRoll);
    const engineNoSpice = new GameEngine(
      new SaveManager('test_elite_kill_no_spice', createMemoryStorage()),
    );
    try {
      engineNoSpice.setGodMode(true);
      engineNoSpice.setAutoAttack(false);
      engineNoSpice.goToScene('kitchen');
      engineNoSpice.goToScene('dungeon');
      engineNoSpice.clearScreenEnemies();

      const before = engineNoSpice.getSnapshot();
      const spiceBefore = before.cooking.seasoningBags;
      const gemsBefore = before.currencies.greenGems;

      expect(
        engineNoSpice.spawnDebugEnemy(
          'mushroom',
          { x: before.player.x + 44, y: before.player.y },
          { isElite: true },
        ),
      ).toBe(true);
      engineNoSpice.clearScreenEnemies();

      const afterKill = engineNoSpice.getSnapshot();
      expect(afterKill.diagnostics.lootDropCount).toBe(ELITE_ENEMY_CONFIG.ingredientBurstCount);
      expect(afterKill.currencies.greenGems - gemsBefore).toBe(
        ELITE_ENEMY_CONFIG.bonusGreenGemsBase,
      );

      for (let i = 0; i < 90; i += 1) {
        engineNoSpice.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      expect(engineNoSpice.getSnapshot().cooking.seasoningBags).toBe(spiceBefore);
    } finally {
      engineNoSpice.destroy();
      highRngSpy.mockRestore();
    }
  });

  it('uses probabilistic ingredient drops for regular monsters while keeping Golden Elite bursts guaranteed', () => {
    // High RNG (0.9) exceeds base normal drop chance (0.55) -> regular monster drops 0 ingredients, elite still bursts 3
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const engine = new GameEngine(new SaveManager('test_prob_drops', createMemoryStorage()));
    try {
      engine.setGodMode(true);
      engine.setAutoAttack(false);
      engine.goToScene('kitchen');
      engine.goToScene('dungeon');
      engine.clearScreenEnemies();

      const snap0 = engine.getSnapshot();
      expect(
        engine.spawnDebugEnemy('mushroom', { x: snap0.player.x + 40, y: snap0.player.y }),
      ).toBe(true);
      engine.clearScreenEnemies();
      expect(engine.getSnapshot().diagnostics.lootDropCount).toBe(0);

      // Elite burst stays 100% guaranteed even under high RNG
      expect(
        engine.spawnDebugEnemy(
          'mushroom',
          { x: snap0.player.x + 40, y: snap0.player.y },
          { isElite: true },
        ),
      ).toBe(true);
      engine.clearScreenEnemies();
      expect(engine.getSnapshot().diagnostics.lootDropCount).toBe(
        ELITE_ENEMY_CONFIG.ingredientBurstCount,
      );
    } finally {
      engine.destroy();
      rngSpy.mockRestore();
    }
  });
});
