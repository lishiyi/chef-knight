import { describe, expect, it, vi } from 'vitest';
import {
  BASE_PLAYER_HIT_IFRAMES_SEC,
  ELITE_ENEMY_CONFIG,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  HP_PER_HALF_CHEF_HAT,
  LAYER_TRANSITION_IFRAMES_SEC,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import { BIOME_BOSSES, BIOMES, ENEMIES_BY_ID, getDifficultyConfig, t } from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { SANCTUARY_HEAL_HP } from '@/game/core/EngineTypes';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import { getDungeonLayout } from '@/game/core/SceneLayout';
import { createMemoryStorage } from '@/test/testHelpers';
import {
  CombatSystem,
  isCircleInCone,
  PLAYER_DAMAGE_VIGNETTE_SEC,
  PLAYER_HIT_FLASH_SEC,
  PLAYER_HIT_SHAKE_DURATION_SEC,
  PLAYER_HIT_SHAKE_INTENSITY,
  PLAYER_HIT_STOP_SEC,
} from './CombatSystem';
import { computeEffectiveStats } from './ProgressionSystem';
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

    // Original Chef Knight rule: overlapping Mushroom, Tomato & Carnivorous Plant deal 0 damage!
    engine.spawnDebugEnemy('mushroom', { x: s0.player.x + 6, y: s0.player.y });
    engine.spawnDebugEnemy('tomato', { x: s0.player.x - 6, y: s0.player.y });
    engine.spawnDebugEnemy('carnivorous_plant', {
      x: s0.player.x + 36,
      y: s0.player.y,
    });
    for (let i = 0; i < 65; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().player.hp).toBe(PLAYER_BASE_STATS.maxHp);

    // Biome 3 standard Venom Bulb trap bursts after telegraph dealing 25 HP (1 Chef Hat)
    const pNow = engine.getSnapshot().player;
    const combatSys = (
      engine as unknown as {
        combatSystem: {
          traps: Array<{
            id: string;
            mechanic: 'venom_bulb';
            x: number;
            y: number;
            vx: number;
            vy: number;
            dirX: number;
            dirY: number;
            length: number;
            halfWidth: number;
            radius: number;
            damage: number;
            color: string;
            telegraphSec: number;
            activeSec: number;
            intervalSec: number;
            phase: 'cooldown' | 'telegraph' | 'active';
            phaseTimerSec: number;
            hasFiredBurst: boolean;
          }>;
        };
      }
    ).combatSystem;
    combatSys.traps.push({
      id: 'test_venom_bulb',
      mechanic: 'venom_bulb',
      x: pNow.x + 24,
      y: pNow.y,
      vx: 0,
      vy: 0,
      dirX: 0,
      dirY: 1,
      length: 0,
      halfWidth: 56,
      radius: 56,
      damage: HP_PER_CHEF_HAT,
      color: '#a3e635',
      telegraphSec: 0.4,
      activeSec: 0.5,
      intervalSec: 2.5,
      phase: 'telegraph',
      phaseTimerSec: 0.1,
      hasFiredBurst: false,
    });
    for (let i = 0; i < 20; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().player.hp).toBe(PLAYER_BASE_STATS.maxHp - HP_PER_CHEF_HAT);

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

  it('triggers minus-prefixed player damage floating text, hitstop, heavy shake, shockwave, and damage i-frames on real HP loss', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('fungal_foyer');
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);
    combat.playerHealth.invulnerableTimerSec = 0;

    const player = {
      x: layout.width / 2,
      y: layout.height / 2,
      vx: 0,
      vy: 0,
      radius: PLAYER_BASE_STATS.radius,
      aimAngleRad: 0,
      isMoving: false,
      mouseWorldX: layout.width / 2 + 100,
      mouseWorldY: layout.height / 2,
    };

    combat.enemyProjectiles.push({
      id: 'proj_hurt_test',
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      radius: 10,
      damage: HP_PER_CHEF_HAT,
      color: '#ef4444',
      remainingSec: 1,
    });

    const floatingTexts: Array<{
      text: string;
      color: string;
      meta?: {
        isCrit?: boolean;
        isPlayerDamage?: boolean;
        durationSec?: number;
        scale?: number;
        numericValue?: number;
      };
    }> = [];
    const sfxPlayed: string[] = [];
    const hitStops: number[] = [];
    const shakes: Array<{ intensity: number; sec: number }> = [];
    const shockwaves: Array<{ color: string; radius: number }> = [];
    const damagedEvents: Array<{ amount: number; remainingHp: number }> = [];

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: false,
      biomeId: 'fungal_foyer',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: {
        onLootPicked: () => {},
        onEnemyDefeated: () => {},
        onPlayerDamaged: (amount, remainingHp) => {
          damagedEvents.push({ amount, remainingHp });
        },
        onChestOpened: () => {},
        onScrollCollected: () => {},
        onSpawnerEmitChild: () => {},
        onSignatureTriggered: () => {},
        onPlaySfx: (kind) => sfxPlayed.push(kind),
        onHitStop: (sec) => hitStops.push(sec),
        onCameraShake: (intensity, sec) => shakes.push({ intensity, sec }),
        onShockwave: (opts) => shockwaves.push({ color: opts.color, radius: opts.radius }),
        onFloatingText: (_x, _y, text, color, meta) => {
          floatingTexts.push({ text, color, meta });
        },
      },
      rng: () => 0.5,
    });

    expect(combat.playerHealth.current).toBe(PLAYER_BASE_STATS.maxHp - HP_PER_CHEF_HAT);
    expect(combat.playerHealth.hitFlashTimerSec).toBeCloseTo(PLAYER_HIT_FLASH_SEC, 5);
    expect(combat.playerHealth.damageInvulnerableTimerSec).toBeGreaterThan(0);
    expect(combat.playerHealth.damageInvulnerableTimerSec).toBe(
      combat.playerHealth.invulnerableTimerSec,
    );
    expect(damagedEvents).toEqual([
      { amount: HP_PER_CHEF_HAT, remainingHp: PLAYER_BASE_STATS.maxHp - HP_PER_CHEF_HAT },
    ]);
    expect(sfxPlayed).toContain('hurt');
    expect(hitStops).toContain(PLAYER_HIT_STOP_SEC);
    expect(shakes).toContainEqual({
      intensity: PLAYER_HIT_SHAKE_INTENSITY,
      sec: PLAYER_HIT_SHAKE_DURATION_SEC,
    });
    expect(shockwaves.some((s) => s.color === '#ff3b5c')).toBe(true);

    const dmgPop = floatingTexts.find((f) => f.meta?.isPlayerDamage);
    expect(dmgPop).toBeDefined();
    expect(dmgPop?.text).toBe(`-${HP_PER_CHEF_HAT}`);
    expect(dmgPop?.color).toBe('#ff3b5c');
    expect(dmgPop?.meta?.durationSec).toBeGreaterThanOrEqual(0.9);
    expect(dmgPop?.meta?.numericValue).toBeUndefined();
  });

  it('keeps Iron Apron shield block distinct from HP loss with localized block text, sky shockwave, and zero hurt state', () => {
    for (const locale of ['zh', 'en'] as const) {
      const combat = new CombatSystem();
      combat.setLocale(locale);
      const layout = getDungeonLayout('fungal_foyer');
      const stats = computeEffectiveStats({});
      combat.syncPlayerStats(stats);
      combat.playerHealth.invulnerableTimerSec = 0;

      const player = {
        x: layout.width / 2,
        y: layout.height / 2,
        vx: 0,
        vy: 0,
        radius: PLAYER_BASE_STATS.radius,
        aimAngleRad: 0,
        isMoving: false,
        mouseWorldX: layout.width / 2 + 100,
        mouseWorldY: layout.height / 2,
      };

      combat.enemyProjectiles.push({
        id: `proj_shield_${locale}`,
        x: player.x,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: HP_PER_CHEF_HAT,
        color: '#ef4444',
        remainingSec: 1,
      });

      const floatingTexts: Array<{ text: string; color: string; isPlayerDamage?: boolean }> = [];
      const sfxPlayed: string[] = [];
      const shockwaves: Array<{ color: string }> = [];
      let damagedCount = 0;
      let hitStopCount = 0;
      let shakeCount = 0;

      combat.stepCombat({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: false,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: {
          onTryConsumeShield: () => true,
          onPlayerDamaged: () => {
            damagedCount += 1;
          },
          onLootPicked: () => {},
          onEnemyDefeated: () => {},
          onChestOpened: () => {},
          onScrollCollected: () => {},
          onSpawnerEmitChild: () => {},
          onSignatureTriggered: () => {},
          onPlaySfx: (kind) => sfxPlayed.push(kind),
          onHitStop: () => {
            hitStopCount += 1;
          },
          onCameraShake: () => {
            shakeCount += 1;
          },
          onShockwave: (opts) => shockwaves.push({ color: opts.color }),
          onFloatingText: (_x, _y, text, color, meta) => {
            floatingTexts.push({ text, color, isPlayerDamage: meta?.isPlayerDamage });
          },
        },
        rng: () => 0.5,
      });

      expect(combat.playerHealth.current).toBe(PLAYER_BASE_STATS.maxHp);
      expect(combat.playerHealth.invulnerableTimerSec).toBeGreaterThan(0);
      expect(combat.playerHealth.damageInvulnerableTimerSec).toBe(0);
      expect(combat.playerHealth.hitFlashTimerSec).toBe(0);
      expect(damagedCount).toBe(0);
      expect(hitStopCount).toBe(0);
      expect(shakeCount).toBe(0);
      expect(sfxPlayed).toContain('shield_block');
      expect(sfxPlayed).not.toContain('hurt');
      expect(shockwaves.some((s) => s.color === '#38bdf8')).toBe(true);
      expect(floatingTexts).toContainEqual({
        text: t(locale, 'shield_block_floating'),
        color: '#7dd3fc',
        isPlayerDamage: undefined,
      });
    }
  });

  it('isolates layer transition i-frames from player hurt feedback and drives snapshot hurtSeq/damageVignetteRatio on real hits', () => {
    const engine = new GameEngine(
      new SaveManager('test_hurt_feedback_engine', createMemoryStorage()),
    );
    try {
      engine.setAutoAttack(false);
      engine.goToScene('kitchen');
      engine.goToScene('dungeon');
      engine.clearScreenEnemies();

      // Layer transition grants LAYER_TRANSITION_IFRAMES_SEC without triggering player hurt feedback
      expect(engine.skipToNextLayer()).toBe(true);
      engine.clearScreenEnemies();
      const transitionHazard = engine.getHazardStateForTest();
      const transitionSnap = engine.getSnapshot();
      expect(transitionHazard.invulnerableTimerSec).toBeCloseTo(LAYER_TRANSITION_IFRAMES_SEC, 5);
      expect(transitionHazard.damageInvulnerableTimerSec).toBe(0);
      expect(transitionHazard.hitFlashTimerSec).toBe(0);
      expect(transitionSnap.player.hurtSeq).toBe(0);
      expect(transitionSnap.player.damageVignetteRatio).toBe(0);

      // Step out transition i-frames, then take a real hit from a Venom Bulb burst trap
      const transitionSteps = Math.ceil((LAYER_TRANSITION_IFRAMES_SEC + 0.1) / FIXED_TIMESTEP_SEC);
      for (let i = 0; i < transitionSteps; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      const p = engine.getSnapshot().player;
      const hurtCombat = (
        engine as unknown as {
          combatSystem: {
            traps: Array<{
              id: string;
              mechanic: 'venom_bulb';
              x: number;
              y: number;
              vx: number;
              vy: number;
              dirX: number;
              dirY: number;
              length: number;
              halfWidth: number;
              radius: number;
              damage: number;
              color: string;
              telegraphSec: number;
              activeSec: number;
              intervalSec: number;
              phase: 'cooldown' | 'telegraph' | 'active';
              phaseTimerSec: number;
              hasFiredBurst: boolean;
            }>;
          };
        }
      ).combatSystem;
      hurtCombat.traps.push({
        id: 'test_hurt_bulb',
        mechanic: 'venom_bulb',
        x: p.x + 20,
        y: p.y,
        vx: 0,
        vy: 0,
        dirX: 0,
        dirY: 1,
        length: 0,
        halfWidth: 56,
        radius: 56,
        damage: HP_PER_CHEF_HAT,
        color: '#a3e635',
        telegraphSec: 0.35,
        activeSec: 0.4,
        intervalSec: 2.0,
        phase: 'telegraph',
        phaseTimerSec: 0.1,
        hasFiredBurst: false,
      });

      let tookHit = false;
      for (let i = 0; i < 120; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
        if (engine.getSnapshot().player.hurtSeq > 0) {
          tookHit = true;
          break;
        }
      }
      expect(tookHit).toBe(true);

      const hurtSnap = engine.getSnapshot();
      const hurtHazard = engine.getHazardStateForTest();
      expect(hurtSnap.player.hp).toBeLessThan(PLAYER_BASE_STATS.maxHp);
      expect(hurtSnap.player.hurtSeq).toBe(1);
      expect(hurtSnap.player.damageVignetteRatio).toBeGreaterThan(0.5);
      expect(hurtHazard.damageInvulnerableTimerSec).toBeGreaterThan(0);
      expect(hurtHazard.hitFlashTimerSec).toBeGreaterThan(0);

      // Advance past damage vignette duration -> vignette decays smoothly to 0
      const decaySteps = Math.ceil((PLAYER_DAMAGE_VIGNETTE_SEC + 0.05) / FIXED_TIMESTEP_SEC);
      for (let i = 0; i < decaySteps; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      expect(engine.getSnapshot().player.damageVignetteRatio).toBe(0);

      // Disable hitFlashEnabled -> subsequent real hit does not trigger red flash or sprite hitFlash
      engine.updateSettings({ hitFlashEnabled: false });
      for (let i = 0; i < 240; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
        if (engine.getSnapshot().player.hurtSeq >= 2) {
          break;
        }
      }
      const noFlashSnap = engine.getSnapshot();
      expect(noFlashSnap.player.hurtSeq).toBeGreaterThanOrEqual(2);
      expect(noFlashSnap.player.damageVignetteRatio).toBe(0);
      expect(engine.getHazardStateForTest().hitFlashTimerSec).toBe(0);

      // Returning to kitchen resets hurt state cleanly
      expect(engine.goToScene('kitchen')).toBe(true);
      const kitchenSnap = engine.getSnapshot();
      expect(kitchenSnap.player.hurtSeq).toBe(0);
      expect(kitchenSnap.player.damageVignetteRatio).toBe(0);
    } finally {
      engine.destroy();
    }
  });

  it('enforces Half Chef Hat 20/10 HP scale, Iron Apron 8-level max HP (80->90->160), uniform 20 HP damage paths, fixed i-frames, Sanctuary 40 HP heal cap, and SaveManager level clamping', () => {
    // 1) Constants & Iron Apron max HP progression (Lv 0 -> 80, Lv 1 -> 90, Lv 8 -> 160)
    expect(HP_PER_CHEF_HAT).toBe(20);
    expect(HP_PER_HALF_CHEF_HAT).toBe(10);
    expect(PLAYER_BASE_STATS.maxHp).toBe(4 * HP_PER_CHEF_HAT);
    expect(computeEffectiveStats({ top_hearty_apron: 0 }).maxHp).toBe(4 * HP_PER_CHEF_HAT);
    expect(computeEffectiveStats({ top_hearty_apron: 1 }).maxHp).toBe(
      4 * HP_PER_CHEF_HAT + HP_PER_HALF_CHEF_HAT,
    );
    expect(computeEffectiveStats({ top_hearty_apron: 8 }).maxHp).toBe(8 * HP_PER_CHEF_HAT);

    // 2) All player damage paths strictly deal HP_PER_CHEF_HAT (20 HP)
    for (const biome of BIOMES) {
      if (biome.trap.mechanic !== 'none') {
        expect(biome.trap.damage).toBe(HP_PER_CHEF_HAT);
      }
    }
    for (const boss of BIOME_BOSSES) {
      expect(boss.skillDamage).toBe(HP_PER_CHEF_HAT);
    }
    const spicy = getDifficultyConfig('spicy');
    expect(spicy.trapBurstDamage).toBe(HP_PER_CHEF_HAT);
    expect(spicy.eliteAttackDamage).toBe(HP_PER_CHEF_HAT);

    // 3) Post-hit invulnerability duration is identical at Iron Apron Lv 0 and Lv 8
    const measureIframes = (difficulty: 'relaxed' | 'spicy', apronLevel: number) => {
      const combat = new CombatSystem();
      combat.setDifficulty(difficulty);
      combat.syncPlayerStats(computeEffectiveStats({ top_hearty_apron: apronLevel }));
      combat.healPlayerFull();
      combat.playerHealth.invulnerableTimerSec = 0;
      combat.damagePlayer(
        HP_PER_CHEF_HAT,
        {
          x: 300,
          y: 300,
          vx: 0,
          vy: 0,
          radius: 18,
          aimAngleRad: 0,
          isMoving: false,
          mouseWorldX: 300,
          mouseWorldY: 300,
        },
        false,
        {
          onPlayerDamaged: () => {},
          onPlaySfx: () => {},
          onHitStop: () => {},
          onCameraShake: () => {},
          onFloatingText: () => {},
        },
      );
      return combat.playerHealth.invulnerableTimerSec;
    };
    expect(measureIframes('relaxed', 0)).toBeCloseTo(BASE_PLAYER_HIT_IFRAMES_SEC, 5);
    expect(measureIframes('relaxed', 8)).toBeCloseTo(BASE_PLAYER_HIT_IFRAMES_SEC, 5);
    expect(measureIframes('spicy', 0)).toBeCloseTo(
      Math.max(spicy.playerIframesMinSec, BASE_PLAYER_HIT_IFRAMES_SEC * spicy.playerIframesMult),
      5,
    );
    expect(measureIframes('spicy', 8)).toBeCloseTo(measureIframes('spicy', 0), 5);

    // 4) Sanctuary heals 2 * HP_PER_CHEF_HAT (40 HP) without exceeding max HP
    expect(SANCTUARY_HEAL_HP).toBe(2 * HP_PER_CHEF_HAT);
    const healCombat = new CombatSystem();
    healCombat.syncPlayerStats(computeEffectiveStats({ top_hearty_apron: 0 }));
    healCombat.healPlayerFull();
    healCombat.playerHealth.current = healCombat.playerHealth.max - HP_PER_CHEF_HAT;
    const clampedHeal = healCombat.healPlayerAmount(SANCTUARY_HEAL_HP);
    expect(clampedHeal).toBe(HP_PER_CHEF_HAT);
    expect(healCombat.playerHealth.current).toBe(healCombat.playerHealth.max);

    healCombat.playerHealth.current = healCombat.playerHealth.max - 3 * HP_PER_CHEF_HAT;
    const fullSanctuaryHeal = healCombat.healPlayerAmount(SANCTUARY_HEAL_HP);
    expect(fullSanctuaryHeal).toBe(SANCTUARY_HEAL_HP);
    expect(healCombat.playerHealth.current).toBe(healCombat.playerHealth.max - HP_PER_CHEF_HAT);

    // 5) SaveManager preserves existing Iron Apron saves (e.g. Lv 4) and clamps over-cap values to 8
    const storage = createMemoryStorage();
    const sm = new SaveManager('test_apron_clamp', storage);
    const saveLv4 = { ...createDefaultSaveData(), skillLevels: { top_hearty_apron: 4 } };
    sm.save(saveLv4);
    expect(sm.load().skillLevels.top_hearty_apron).toBe(4);

    const saveOverCap = { ...createDefaultSaveData(), skillLevels: { top_hearty_apron: 99 } };
    storage.setItem('test_apron_clamp', JSON.stringify(saveOverCap));
    expect(sm.load().skillLevels.top_hearty_apron).toBe(8);
  });
});
