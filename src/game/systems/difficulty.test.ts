import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_PLAYER_HIT_IFRAMES_SEC, HP_PER_CHEF_HAT } from '@/config/constants';
import {
  BIOME_BOSSES_BY_ID,
  BIOMES,
  BIOMES_BY_ID,
  type BossId,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  DEFAULT_DUNGEON_DIFFICULTY,
  DUNGEON_DIFFICULTY_CONFIG,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  getDailyFeaturedWeaponId,
  getDifficultyConfig,
  resolveDungeonDifficulty,
  SKILL_TREE_NODES,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPONS,
} from '@/data';
import type {
  ActiveTrapEntity,
  EnemyEntity,
  EnemyProjectileEntity,
} from '@/game/core/DungeonEntities';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, type SaveData, SaveManager } from '@/game/core/SaveManager';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import { buildActiveBossSnapshot } from '@/game/core/SnapshotBuilder';
import { SpatialHash } from '@/game/core/SpatialHash';
import {
  computeClippedLungeRangePx,
  emitBossProjectileFan,
  emitBossProjectileRing,
  scaleBossCooldown,
  scaleBossProjectileCount,
  shouldTriggerBossPhase2,
  stepBossAI,
} from '@/game/systems/BossPatternSystem';
import {
  CombatSystem,
  computeEffectiveHitIframes,
  PLAYER_IFRAMES_SEC,
} from '@/game/systems/CombatSystem';
import { updateEnemiesAI } from '@/game/systems/EnemyAISystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import { SpawnSystem } from '@/game/systems/SpawnSystem';
import {
  applyDifficultyToTraps,
  BIOME_TRAP_BURST_COLORS,
  getSewerWaveSegment,
  scaleTrapForDifficulty,
  TRAP_ENTRY_SAFE_BUFFER_SEC,
  type TrapBurstProjectileSpec,
  type TrapBurstRoomState,
  updateActiveTraps,
} from '@/game/systems/TrapSystem';
import { createMemoryStorage, createNoopCombatCallbacks } from '@/test/testHelpers';

function createSeededEngine(overrides: Partial<SaveData> = {}): GameEngine {
  const storage = createMemoryStorage();
  const saveManager = new SaveManager('chef_knight_difficulty_test', storage);
  saveManager.save({
    ...createDefaultSaveData(),
    ...overrides,
  });
  const engine = new GameEngine(saveManager);
  engine.goToScene('kitchen');
  return engine;
}

function createSamplePlayer(overrides: Partial<PlayerSpatialState> = {}): PlayerSpatialState {
  return {
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    radius: 18,
    aimAngleRad: 0,
    isMoving: false,
    mouseWorldX: 140,
    mouseWorldY: 100,
    ...overrides,
  };
}

function createSampleTrap(overrides: Partial<ActiveTrapEntity> = {}): ActiveTrapEntity {
  return {
    id: 'trap_test_1',
    mechanic: 'falling_rock',
    x: 320,
    y: 260,
    vx: 0,
    vy: 0,
    dirX: 0,
    dirY: 1,
    length: 0,
    halfWidth: 58,
    radius: 58,
    damage: HP_PER_CHEF_HAT,
    color: '#f472b6',
    telegraphSec: 1.15,
    activeSec: 0.75,
    intervalSec: 4.8,
    phase: 'cooldown',
    phaseTimerSec: 2.0,
    hasFiredBurst: false,
    ...overrides,
  };
}

function createSampleBoss(bossId: BossId): EnemyEntity {
  const def = BIOME_BOSSES_BY_ID.get(bossId)!;
  return {
    id: `test_${bossId}`,
    defId: def.lootEnemyId,
    x: 400,
    y: 300,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: def.radius,
    hp: def.maxHp,
    maxHp: def.maxHp,
    moveSpeed: def.moveSpeed,
    contactDamage: 0,
    aiTimerSec: 0,
    spawnedChildrenCount: 0,
    hitFlashTimerSec: 0,
    chargePhase: 'idle',
    chargeDirX: 1,
    chargeDirY: 0,
    isBoss: true,
    bossId,
    bossNameZh: def.nameZh,
    bossSkillPhase: 'telegraph',
    bossSkillTimerSec: 0.05,
    bossSkillCount: 0,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Dungeon Difficulty Config & Mechanics (Session 1A)', () => {
  it('resolves default difficulty to spicy and enforces 1.0 reward parity across both modes', () => {
    expect(DEFAULT_DUNGEON_DIFFICULTY).toBe('spicy');
    expect(resolveDungeonDifficulty(null)).toBe('spicy');
    expect(resolveDungeonDifficulty(undefined)).toBe('spicy');
    expect(resolveDungeonDifficulty('relaxed')).toBe('relaxed');
    expect(resolveDungeonDifficulty('spicy')).toBe('spicy');

    const relaxed = getDifficultyConfig('relaxed');
    expect(relaxed).toBe(DUNGEON_DIFFICULTY_CONFIG.relaxed);
    expect(relaxed.trapCooldownMult).toBe(1);
    expect(relaxed.trapRadiusMult).toBe(1);
    expect(relaxed.trapTelegraphMult).toBe(1);
    expect(relaxed.bossCooldownMult).toBe(1);
    expect(relaxed.bossProjectileCountMult).toBe(1);
    expect(relaxed.playerIframesMult).toBe(1);
    expect(relaxed.coinRewardMult).toBe(1);
    expect(relaxed.ingredientDropMult).toBe(1);
    expect(relaxed.weaponMasteryMult).toBe(1);

    const spicy = getDifficultyConfig('spicy');
    expect(spicy.trapCooldownMult).toBeLessThan(1);
    expect(spicy.trapRadiusMult).toBeGreaterThan(1);
    expect(spicy.trapTelegraphMult).toBeLessThan(1);
    expect(spicy.bossCooldownMult).toBeLessThan(1);
    expect(spicy.bossProjectileCountMult).toBeGreaterThan(1);
    expect(spicy.playerIframesMult).toBeLessThan(1);
    expect(spicy.coinRewardMult).toBe(1);
    expect(spicy.ingredientDropMult).toBe(1);
    expect(spicy.weaponMasteryMult).toBe(1);
  });

  it('scales trap radius, telegraph (with floor), and cooldown (with floor) in spicy while keeping relaxed 1:1', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });

    const baseTrap = createSampleTrap();
    expect(scaleTrapForDifficulty(baseTrap, relaxed)).toBe(baseTrap);

    const scaled = scaleTrapForDifficulty(baseTrap, spicy);
    expect(scaled.radius).toBeCloseTo(baseTrap.radius * spicy.trapRadiusMult, 6);
    expect(scaled.halfWidth).toBeCloseTo(baseTrap.halfWidth * spicy.trapRadiusMult, 6);
    expect(scaled.telegraphSec).toBeCloseTo(baseTrap.telegraphSec * spicy.trapTelegraphMult, 6);
    expect(scaled.phaseTimerSec).toBeCloseTo(baseTrap.phaseTimerSec * spicy.trapCooldownMult, 6);

    // Telegraph & cooldown safe floor enforcement
    const shortTrap = createSampleTrap({
      telegraphSec: 0.3,
      phaseTimerSec: 0.4,
      intervalSec: 2.0,
      activeSec: 0.5,
    });
    const floored = scaleTrapForDifficulty(shortTrap, spicy);
    expect(floored.telegraphSec).toBe(spicy.trapTelegraphMinSec);
    expect(floored.phaseTimerSec).toBe(spicy.trapCooldownMinSec);

    // Active -> cooldown transition scales by trapCooldownMult in spicy, unchanged in relaxed
    const relaxedActive = createSampleTrap({ phase: 'active', phaseTimerSec: 0.05 });
    const spicyActive = scaleTrapForDifficulty(
      createSampleTrap({ phase: 'active', phaseTimerSec: 0.05 }),
      spicy,
    );
    const player = createSamplePlayer();
    const callbacks = createNoopCombatCallbacks();
    const expectedBaseCooldown = Math.max(
      1.2,
      baseTrap.intervalSec - baseTrap.telegraphSec - baseTrap.activeSec,
    );

    updateActiveTraps([relaxedActive], {
      dtSec: 0.1,
      layout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedActive.phase).toBe('cooldown');
    expect(relaxedActive.phaseTimerSec).toBeCloseTo(expectedBaseCooldown, 6);

    updateActiveTraps([spicyActive], {
      dtSec: 0.1,
      layout,
      player,
      godMode: false,
      difficultyConfig: spicy,
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(spicyActive.phase).toBe('cooldown');
    expect(spicyActive.phaseTimerSec).toBeCloseTo(
      Math.max(spicy.trapCooldownMinSec, expectedBaseCooldown * spicy.trapCooldownMult),
      6,
    );

    // Hitbox matches scaled trap geometry (visual radius === hitbox radius)
    const traps = [createSampleTrap({ phase: 'active', phaseTimerSec: 0.5, hasFiredBurst: false })];
    applyDifficultyToTraps(traps, spicy);
    const spicyTrap = traps[0]!;
    const distBetweenBaseAndScaled = baseTrap.radius + player.radius * 0.5 + 4;
    expect(distBetweenBaseAndScaled).toBeLessThan(spicyTrap.radius + player.radius * 0.5);

    const hitDamageRelaxed = vi.fn(() => false);
    const hitDamageSpicy = vi.fn(() => false);
    const edgePlayer = createSamplePlayer({
      x: baseTrap.x + distBetweenBaseAndScaled,
      y: baseTrap.y,
    });
    updateActiveTraps(
      [createSampleTrap({ phase: 'active', phaseTimerSec: 0.5, hasFiredBurst: false })],
      {
        dtSec: 0.016,
        layout,
        player: edgePlayer,
        godMode: false,
        difficultyConfig: relaxed,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitDamageRelaxed,
        applyPlayerTrapSlow: () => {},
      },
    );
    updateActiveTraps([spicyTrap], {
      dtSec: 0.016,
      layout,
      player: edgePlayer,
      godMode: false,
      difficultyConfig: spicy,
      callbacks,
      rng: () => 0.5,
      damagePlayer: hitDamageSpicy,
      applyPlayerTrapSlow: () => {},
    });
    expect(hitDamageRelaxed).not.toHaveBeenCalled();
    expect(hitDamageSpicy).toHaveBeenCalledWith(baseTrap.damage);
  });

  it('scales Boss projectile volleys (ceil + cap) and cooldown (with floor) in spicy while preserving relaxed parity', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({
      x: 560,
      y: 300,
      aimAngleRad: Math.PI,
    });

    // Guardrail helper checks
    expect(scaleBossCooldown(2.9, relaxed)).toBe(2.9);
    expect(scaleBossCooldown(2.9, spicy)).toBeCloseTo(2.9 * spicy.bossCooldownMult, 6);
    expect(scaleBossCooldown(0.5, spicy)).toBe(spicy.bossCooldownMinSec);
    expect(scaleBossProjectileCount(6, relaxed)).toBe(6);
    expect(scaleBossProjectileCount(6, spicy)).toBe(Math.ceil(6 * spicy.bossProjectileCountMult));
    expect(scaleBossProjectileCount(3, spicy)).toBe(Math.ceil(3 * spicy.bossProjectileCountMult));
    expect(scaleBossProjectileCount(99, spicy)).toBe(spicy.bossProjectileVolleyCap);

    // Live stepBossAI: Mushroom King (spore_ring, base 6 projectiles) & Kraken Chef (ink_fan, base 3 projectiles)
    const runBossVolley = (
      bossId: 'boss_mushroom_king' | 'boss_kraken_chef',
      config: DungeonDifficultyConfig,
    ) => {
      const boss = createSampleBoss(bossId);
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;
      const fireRing = (
        b: EnemyEntity,
        c: number,
        speed: number,
        damage: number,
        color: string,
        startAngleRad: number,
      ) =>
        emitBossProjectileRing(
          projectiles,
          () => `p_${++seq}`,
          b,
          c,
          speed,
          damage,
          color,
          startAngleRad,
        );
      const fireFan = (
        b: EnemyEntity,
        centerAngleRad: number,
        c: number,
        spreadRad: number,
        speed: number,
        damage: number,
        color: string,
      ) =>
        emitBossProjectileFan(
          projectiles,
          () => `p_${++seq}`,
          b,
          centerAngleRad,
          c,
          spreadRad,
          speed,
          damage,
          color,
        );

      // Step telegraph -> executing (fires volley)
      stepBossAI({
        enemy: boss,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });
      const volleyCount = projectiles.length;

      // Step executing -> idle (sets cooldown)
      stepBossAI({
        enemy: boss,
        dtSec: 1.0,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });

      return { volleyCount, cooldownSec: boss.bossSkillTimerSec ?? 0 };
    };

    const mushDef = BIOME_BOSSES_BY_ID.get('boss_mushroom_king')!;
    const mushRelaxed = runBossVolley('boss_mushroom_king', relaxed);
    const mushSpicy = runBossVolley('boss_mushroom_king', spicy);
    expect(mushRelaxed.volleyCount).toBe(6);
    expect(mushRelaxed.cooldownSec).toBe(mushDef.cooldownSec);
    expect(mushSpicy.volleyCount).toBe(scaleBossProjectileCount(6, spicy));
    expect(mushSpicy.cooldownSec).toBeCloseTo(scaleBossCooldown(mushDef.cooldownSec, spicy), 6);

    const krakenDef = BIOME_BOSSES_BY_ID.get('boss_kraken_chef')!;
    const krakenRelaxed = runBossVolley('boss_kraken_chef', relaxed);
    const krakenSpicy = runBossVolley('boss_kraken_chef', spicy);
    expect(krakenRelaxed.volleyCount).toBe(3);
    expect(krakenRelaxed.cooldownSec).toBe(krakenDef.cooldownSec);
    expect(krakenSpicy.volleyCount).toBe(scaleBossProjectileCount(3, spicy));
    expect(krakenSpicy.cooldownSec).toBeCloseTo(scaleBossCooldown(krakenDef.cooldownSec, spicy), 6);
  });

  it('uses fixed post-hit player i-frames decoupled from Iron Apron level with 0.40s floor and preserves 1-Chef-Hat damage', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    const heartyApronNode = SKILL_TREE_NODES.find((n) => n.effect.stat === 'max_hp')!;
    expect(heartyApronNode.maxLevel).toBe(8);
    expect(PLAYER_IFRAMES_SEC).toBe(BASE_PLAYER_HIT_IFRAMES_SEC);

    expect(computeEffectiveHitIframes(BASE_PLAYER_HIT_IFRAMES_SEC, relaxed)).toBe(
      BASE_PLAYER_HIT_IFRAMES_SEC,
    );
    expect(computeEffectiveHitIframes(BASE_PLAYER_HIT_IFRAMES_SEC, spicy)).toBeCloseTo(
      Math.max(spicy.playerIframesMinSec, BASE_PLAYER_HIT_IFRAMES_SEC * spicy.playerIframesMult),
      6,
    );
    // Floor guardrail when base is tiny
    expect(computeEffectiveHitIframes(0.3, spicy)).toBe(spicy.playerIframesMinSec);

    // Live CombatSystem hit via projectile at Iron Apron Lv 0 vs Lv 8 -> identical i-frames
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const player = createSamplePlayer({ x: 300, y: 300 });
    const lv0Stats = computeEffectiveStats({ [heartyApronNode.id]: 0 });
    const lv8Stats = computeEffectiveStats({ [heartyApronNode.id]: heartyApronNode.maxLevel });

    const runHit = (
      difficulty: 'relaxed' | 'spicy',
      stats: ReturnType<typeof computeEffectiveStats>,
    ) => {
      const combat = new CombatSystem();
      combat.setDifficulty(difficulty);
      combat.syncPlayerStats(stats);
      combat.healPlayerFull();
      const hpBefore = combat.playerHealth.current;
      combat.enemyProjectiles.push({
        id: 'proj_test',
        x: player.x,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 10,
        damage: HP_PER_CHEF_HAT,
        color: '#fde047',
        remainingSec: 2,
      });
      combat.stepCombat({
        dtSec: 0.016,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: false,
        oneHitKill: false,
        dropRateMult: 1,
        difficulty,
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
      });
      return {
        damageTaken: hpBefore - combat.playerHealth.current,
        iframes: combat.playerHealth.invulnerableTimerSec,
      };
    };

    const relaxedLv0 = runHit('relaxed', lv0Stats);
    const relaxedLv8 = runHit('relaxed', lv8Stats);
    const spicyLv0 = runHit('spicy', lv0Stats);
    const spicyLv8 = runHit('spicy', lv8Stats);

    expect(relaxedLv0.damageTaken).toBe(HP_PER_CHEF_HAT);
    expect(relaxedLv8.damageTaken).toBe(HP_PER_CHEF_HAT);
    expect(spicyLv0.damageTaken).toBe(HP_PER_CHEF_HAT);
    expect(spicyLv8.damageTaken).toBe(HP_PER_CHEF_HAT);

    const expectedRelaxedIframes = BASE_PLAYER_HIT_IFRAMES_SEC;
    const expectedSpicyIframes = Math.max(
      spicy.playerIframesMinSec,
      BASE_PLAYER_HIT_IFRAMES_SEC * spicy.playerIframesMult,
    );
    expect(relaxedLv0.iframes).toBeCloseTo(expectedRelaxedIframes, 5);
    expect(relaxedLv8.iframes).toBeCloseTo(expectedRelaxedIframes, 5);
    expect(spicyLv0.iframes).toBeCloseTo(expectedSpicyIframes, 5);
    expect(spicyLv8.iframes).toBeCloseTo(expectedSpicyIframes, 5);
  });

  it('scales ingredient drops, currency rewards, traps on entry, and composes weaponMasteryMult with featured weapon', () => {
    const spicy = getDifficultyConfig('spicy');
    vi.spyOn(Math, 'random').mockReturnValue(0.1);

    // 1) Engine dungeon entry with difficulty override scales spawned traps in-place
    const trapEngine = createSeededEngine({
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
      selectedBiomeId: 'seafood_sewers',
    });
    const sewerTrapDef = BIOMES_BY_ID.get('seafood_sewers')!.trap;

    const getEngineTraps = (engine: GameEngine) =>
      (engine as unknown as { combatSystem: CombatSystem }).combatSystem.traps;

    trapEngine.enterBiomeDungeon('seafood_sewers', 'relaxed');
    const relaxedTraps = getEngineTraps(trapEngine);
    expect(relaxedTraps.length).toBeGreaterThan(0);
    expect(relaxedTraps[0]!.radius).toBeCloseTo(sewerTrapDef.radius, 6);
    expect(relaxedTraps[0]!.halfWidth).toBeCloseTo(sewerTrapDef.radius, 6);
    expect(relaxedTraps[0]!.telegraphSec).toBeCloseTo(sewerTrapDef.telegraphSec, 6);

    trapEngine.goToScene('kitchen');
    trapEngine.enterBiomeDungeon('seafood_sewers', 'spicy');
    const spicyTraps = getEngineTraps(trapEngine);
    expect(spicyTraps.length).toBeGreaterThan(0);
    expect(spicyTraps[0]!.radius).toBeCloseTo(sewerTrapDef.radius * spicy.trapRadiusMult, 6);
    expect(spicyTraps[0]!.halfWidth).toBeCloseTo(sewerTrapDef.radius * spicy.trapRadiusMult, 6);
    expect(spicyTraps[0]!.telegraphSec).toBeCloseTo(
      Math.max(spicy.trapTelegraphMinSec, sewerTrapDef.telegraphSec * spicy.trapTelegraphMult),
      6,
    );

    // 2) Ingredient drop fractional-carry scaling in CombatSystem
    const stats = computeEffectiveStats({});
    const killFourEnemies = (difficulty: 'relaxed' | 'spicy') => {
      const combat = new CombatSystem();
      combat.setDifficulty(difficulty);
      combat.syncPlayerStats(stats);
      for (let i = 0; i < 4; i += 1) {
        combat.enemies.push({
          id: `e_${i}`,
          defId: 'mushroom',
          x: 200 + i * 20,
          y: 200,
          vx: 0,
          vy: 0,
          knockbackVx: 0,
          knockbackVy: 0,
          radius: 16,
          hp: 10,
          maxHp: 10,
          moveSpeed: 30,
          contactDamage: 0,
          aiTimerSec: 0,
          spawnedChildrenCount: 0,
          hitFlashTimerSec: 0,
          chargePhase: 'idle',
          chargeDirX: 1,
          chargeDirY: 0,
        });
      }
      combat.clearAllEnemies({
        biomeId: 'fungal_foyer',
        dropRateMult: 1,
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.01,
      });
      return combat.lootDrops.reduce((sum, d) => sum + d.quantity, 0);
    };

    const relaxedDrops = killFourEnemies('relaxed');
    const spicyDrops = killFourEnemies('spicy');
    expect(relaxedDrops).toBe(4);
    expect(spicyDrops).toBe(Math.floor(4 * spicy.ingredientDropMult + 1e-9));

    // 3) Weapon mastery composition (spicy + daily featured weapon) and green gem reward scaling
    const allWeaponIds = WEAPONS.map((w) => w.id);
    const featuredWeaponId = getDailyFeaturedWeaponId(1, allWeaponIds)!;
    const nonFeaturedWeaponId = allWeaponIds.find((id) => id !== featuredWeaponId)!;

    // Spicy + non-featured weapon
    const spicyNonFeatured = createSeededEngine({
      unlockedWeapons: allWeaponIds,
      equippedWeaponId: nonFeaturedWeaponId,
      businessDay: 1,
    });
    spicyNonFeatured.enterBiomeDungeon('fungal_foyer', 'spicy');
    const ctrlNonFeatured = (
      spicyNonFeatured as unknown as {
        dungeonController: {
          handleEnemyDefeatedMeta: (
            id: string,
            meta?: { isElite: boolean; isBoss?: boolean; x: number; y: number },
          ) => void;
        };
      }
    ).dungeonController;
    for (let i = 0; i < 4; i += 1) {
      ctrlNonFeatured.handleEnemyDefeatedMeta('mushroom', { isElite: false, x: 200, y: 200 });
    }
    expect(spicyNonFeatured.getSnapshot().weaponKillCounts[nonFeaturedWeaponId]).toBe(
      Math.floor(4 * spicy.weaponMasteryMult + 1e-9),
    );

    // Spicy + Daily Featured Weapon (composes 1.35 * 1.50 = 2.025 via masteryCarryFrac)
    const spicyFeatured = createSeededEngine({
      unlockedWeapons: allWeaponIds,
      equippedWeaponId: featuredWeaponId,
      businessDay: 1,
    });
    spicyFeatured.enterBiomeDungeon('fungal_foyer', 'spicy');
    const ctrlFeatured = (
      spicyFeatured as unknown as {
        dungeonController: {
          handleEnemyDefeatedMeta: (
            id: string,
            meta?: { isElite: boolean; isBoss?: boolean; x: number; y: number },
          ) => void;
        };
      }
    ).dungeonController;
    for (let i = 0; i < 40; i += 1) {
      ctrlFeatured.handleEnemyDefeatedMeta('mushroom', { isElite: false, x: 200, y: 200 });
    }
    expect(spicyFeatured.getSnapshot().weaponKillCounts[featuredWeaponId]).toBe(
      Math.floor(40 * DAILY_FEATURED_WEAPON_MASTERY_MULT * spicy.weaponMasteryMult + 1e-9),
    );

    // Boss kill mastery + green gem reward scaling in spicy vs relaxed
    const bossRelaxed = createSeededEngine({
      unlockedWeapons: allWeaponIds,
      equippedWeaponId: nonFeaturedWeaponId,
      businessDay: 1,
    });
    bossRelaxed.enterBiomeDungeon('fungal_foyer', 'relaxed');
    const gemsBeforeRelaxed = bossRelaxed.getSnapshot().currencies.greenGems;
    (
      bossRelaxed as unknown as {
        dungeonController: {
          handleEnemyDefeatedMeta: (
            id: string,
            meta?: { isElite: boolean; isBoss?: boolean; x: number; y: number },
          ) => void;
        };
      }
    ).dungeonController.handleEnemyDefeatedMeta('spider_eggs', {
      isElite: false,
      isBoss: true,
      x: 300,
      y: 300,
    });
    const mushBossDef = BIOME_BOSSES_BY_ID.get('boss_mushroom_king')!;
    expect(bossRelaxed.getSnapshot().weaponKillCounts[nonFeaturedWeaponId]).toBe(
      WEAPON_MASTERY_BOSS_KILL_WEIGHT,
    );
    expect(bossRelaxed.getSnapshot().currencies.greenGems - gemsBeforeRelaxed).toBe(
      mushBossDef.bonusGreenGems,
    );

    const bossSpicy = createSeededEngine({
      unlockedWeapons: allWeaponIds,
      equippedWeaponId: nonFeaturedWeaponId,
      businessDay: 1,
    });
    bossSpicy.enterBiomeDungeon('fungal_foyer', 'spicy');
    const gemsBeforeSpicy = bossSpicy.getSnapshot().currencies.greenGems;
    const spicyCtrl = (
      bossSpicy as unknown as {
        dungeonController: {
          handleEnemyDefeatedMeta: (
            id: string,
            meta?: { isElite: boolean; isBoss?: boolean; x: number; y: number },
          ) => void;
        };
      }
    ).dungeonController;
    // 1 elite (base 1 gem) + 1 boss (base 2 gems) => total base 3 * 1.35 = 4.05 => 4 gems in spicy vs 3 in relaxed
    spicyCtrl.handleEnemyDefeatedMeta('mushroom', { isElite: true, x: 250, y: 250 });
    spicyCtrl.handleEnemyDefeatedMeta('spider_eggs', {
      isElite: false,
      isBoss: true,
      x: 300,
      y: 300,
    });
    expect(bossSpicy.getSnapshot().weaponKillCounts[nonFeaturedWeaponId]).toBe(
      Math.floor((1 + WEAPON_MASTERY_BOSS_KILL_WEIGHT) * spicy.weaponMasteryMult + 1e-9),
    );
    expect(bossSpicy.getSnapshot().currencies.greenGems - gemsBeforeSpicy).toBe(
      Math.floor((1 + mushBossDef.bonusGreenGems) * spicy.coinRewardMult + 1e-9),
    );
  });
});

describe('Dungeon Difficulty Persistence, Snapshots & Spicy Clears (Session 1B)', () => {
  it('defaults preferredDifficulty to null (resolving to spicy), persists relaxed across reload, and restores spicy', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('chef_knight_diff_persist', storage);
    const engine1 = new GameEngine(saveManager);
    engine1.goToScene('kitchen');

    expect(createDefaultSaveData().preferredDifficulty).toBeNull();
    expect(engine1.getSnapshot().preferredDifficulty).toBe('spicy');
    expect(engine1.getSnapshot().spicyClearedBiomes).toEqual([]);

    engine1.enterBiomeDungeon('fungal_foyer');
    expect(engine1.getSnapshot().run.difficulty).toBe('spicy');

    engine1.goToScene('kitchen');
    engine1.setPreferredDifficulty('relaxed');
    expect(engine1.getSnapshot().preferredDifficulty).toBe('relaxed');

    // Reload a fresh engine instance from the same storage
    const reloadedManager = new SaveManager('chef_knight_diff_persist', storage);
    const engine2 = new GameEngine(reloadedManager);
    engine2.goToScene('kitchen');
    expect(engine2.getSnapshot().preferredDifficulty).toBe('relaxed');

    // Entering dungeon without explicit override uses persisted preferredDifficulty
    engine2.enterBiomeDungeon('fungal_foyer');
    expect(engine2.getSnapshot().run.difficulty).toBe('relaxed');

    // Switching back to spicy restores Standard and applies on next run
    engine2.goToScene('kitchen');
    engine2.setPreferredDifficulty('spicy');
    expect(engine2.getSnapshot().preferredDifficulty).toBe('spicy');
    engine2.enterBiomeDungeon('fungal_foyer');
    expect(engine2.getSnapshot().run.difficulty).toBe('spicy');
  });

  it('records spicyClearedBiomes on spicy Boss clear, attaches lastRunSummary.difficulty, and skips relaxed clears', () => {
    const engine = createSeededEngine({
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
    });

    // Relaxed clear should NOT mark spicyClearedBiomes
    engine.enterBiomeDungeon('fungal_foyer', 'relaxed');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().lastRunSummary?.difficulty).toBe('relaxed');
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual([]);

    // Spicy clear records biomeId (deduplicated across repeat clears)
    engine.goToScene('kitchen');
    engine.setPreferredDifficulty('spicy');
    engine.enterBiomeDungeon('fungal_foyer');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().lastRunSummary?.difficulty).toBe('spicy');
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual(['fungal_foyer']);

    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    (engine as unknown as { settleRun: (reason: 'biome_cleared') => boolean }).settleRun(
      'biome_cleared',
    );
    expect(engine.getSnapshot().spicyClearedBiomes).toEqual(['fungal_foyer']);
  });
});

describe('Boss 50% HP Enraged Phase 2 (Session 2A)', () => {
  it('keeps relaxed 100% neutral and never triggers bossEnraged below threshold', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    expect(relaxed.bossPhase2Enabled).toBe(false);
    expect(relaxed.bossPhase2CooldownMult).toBe(1);
    expect(relaxed.bossPhase2ProjectileSpeedMult).toBe(1);
    expect(relaxed.bossPhase2ProjectileVolleyCap).toBe(relaxed.bossProjectileVolleyCap);
    expect(relaxed.bossPhase2AngleOffsetRad).toBe(0);

    expect(spicy.bossPhase2Enabled).toBe(true);
    expect(spicy.bossPhase2CooldownMult).toBeLessThan(1);
    expect(spicy.bossPhase2ProjectileSpeedMult).toBeGreaterThan(1);
    expect(spicy.bossPhase2ProjectileVolleyCap).toBeGreaterThan(spicy.bossProjectileVolleyCap);
    expect(spicy.bossPhase2AngleOffsetRad).toBeGreaterThan(0);

    const boss = createSampleBoss('boss_mushroom_king');
    boss.hp = Math.floor(boss.maxHp * relaxed.bossPhase2HpThreshold);
    expect(shouldTriggerBossPhase2(boss, relaxed)).toBe(false);

    const player = createSamplePlayer({ x: 560, y: 300 });
    const ringCalls: Array<{ count: number; speed: number; startAngleRad: number }> = [];
    const callbacks = createNoopCombatCallbacks();
    const onFloatingText = vi.spyOn(callbacks, 'onFloatingText');

    stepBossAI({
      enemy: boss,
      dtSec: 0.1,
      player,
      toPlayerX: player.x - boss.x,
      toPlayerY: player.y - boss.y,
      distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: (_b, count, speed, _dmg, _color, startAngleRad) => {
        ringCalls.push({ count, speed, startAngleRad });
      },
      fireFan: () => {},
    });

    expect(boss.bossEnraged).toBeUndefined();
    expect(onFloatingText).not.toHaveBeenCalled();
    expect(ringCalls).toHaveLength(1);
    expect(ringCalls[0]!.count).toBe(6);
    expect(ringCalls[0]!.speed).toBe(175);
    expect(ringCalls[0]!.startAngleRad).toBeCloseTo(0, 6);

    // Executing -> idle preserves exact base cooldown in relaxed
    const mushDef = BIOME_BOSSES_BY_ID.get('boss_mushroom_king')!;
    stepBossAI({
      enemy: boss,
      dtSec: 1.0,
      player,
      toPlayerX: player.x - boss.x,
      toPlayerY: player.y - boss.y,
      distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(boss.bossSkillTimerSec).toBe(mushDef.cooldownSec);
  });

  it('triggers spicy Phase 2 once at <= threshold with non-blocking feedback and is idempotent', () => {
    const spicy = getDifficultyConfig('spicy');
    const boss = createSampleBoss('boss_mushroom_king');
    const thresholdHp = boss.maxHp * spicy.bossPhase2HpThreshold;

    // Above threshold: does not trigger
    boss.hp = thresholdHp + 1;
    expect(shouldTriggerBossPhase2(boss, spicy)).toBe(false);

    // Dead boss: does not trigger
    boss.hp = 0;
    expect(shouldTriggerBossPhase2(boss, spicy)).toBe(false);

    // At threshold: triggers once
    boss.hp = thresholdHp;
    expect(shouldTriggerBossPhase2(boss, spicy)).toBe(true);

    const player = createSamplePlayer({ x: 560, y: 300 });
    const callbacks = createNoopCombatCallbacks();
    const onFloatingText = vi.spyOn(callbacks, 'onFloatingText');
    const onCameraShake = vi.spyOn(callbacks, 'onCameraShake');
    const onPlaySfx = vi.spyOn(callbacks, 'onPlaySfx');

    boss.bossSkillPhase = 'idle';
    boss.bossSkillTimerSec = 2.0;

    stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player,
      toPlayerX: player.x - boss.x,
      toPlayerY: player.y - boss.y,
      distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });

    expect(boss.bossEnraged).toBe(true);
    expect(shouldTriggerBossPhase2(boss, spicy)).toBe(false);
    expect(onFloatingText).toHaveBeenCalledTimes(1);
    expect(onCameraShake).toHaveBeenCalledTimes(1);
    expect(onPlaySfx).toHaveBeenCalledTimes(1);

    // Subsequent tick must NOT re-trigger feedback
    stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player,
      toPlayerX: player.x - boss.x,
      toPlayerY: player.y - boss.y,
      distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });

    expect(onFloatingText).toHaveBeenCalledTimes(1);
    expect(onCameraShake).toHaveBeenCalledTimes(1);
    expect(onPlaySfx).toHaveBeenCalledTimes(1);
  });

  it('stacks enraged cooldown with floor, raises volley cap, scales speed, and alternates ring/fan angle offsets', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    // Cooldown stacking & floor checks
    const baseCd = 2.6;
    expect(scaleBossCooldown(baseCd, relaxed, true)).toBe(baseCd);
    expect(scaleBossCooldown(baseCd, spicy, true)).toBeCloseTo(
      Math.max(
        spicy.bossCooldownMinSec,
        baseCd * spicy.bossCooldownMult * spicy.bossPhase2CooldownMult,
      ),
      6,
    );
    expect(scaleBossCooldown(0.8, spicy, true)).toBe(spicy.bossCooldownMinSec);

    // Volley cap checks
    expect(scaleBossProjectileCount(20, relaxed, true)).toBe(20);
    expect(scaleBossProjectileCount(20, spicy, false)).toBe(spicy.bossProjectileVolleyCap);
    expect(scaleBossProjectileCount(20, spicy, true)).toBe(spicy.bossPhase2ProjectileVolleyCap);

    const player = createSamplePlayer({ x: 560, y: 300 });
    const callbacks = createNoopCombatCallbacks();

    // 1) Ring boss (Mushroom King): 2 consecutive enraged volleys verify speed mult, stacked cooldown, and alternating offset
    const mushDef = BIOME_BOSSES_BY_ID.get('boss_mushroom_king')!;
    const mush = createSampleBoss('boss_mushroom_king');
    mush.hp = Math.floor(mush.maxHp * spicy.bossPhase2HpThreshold);
    const ringCalls: Array<{ count: number; speed: number; startAngleRad: number }> = [];

    const stepRingVolley = () => {
      mush.bossSkillPhase = 'telegraph';
      mush.bossSkillTimerSec = 0.05;
      mush.chargeDirX = 1;
      mush.chargeDirY = 0;
      stepBossAI({
        enemy: mush,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - mush.x,
        toPlayerY: player.y - mush.y,
        distToPlayer: Math.hypot(player.x - mush.x, player.y - mush.y),
        difficultyConfig: spicy,
        callbacks,
        damagePlayer: () => false,
        fireRing: (_b, count, speed, _dmg, _color, startAngleRad) => {
          ringCalls.push({ count, speed, startAngleRad });
        },
        fireFan: () => {},
      });
      stepBossAI({
        enemy: mush,
        dtSec: 1.0,
        player,
        toPlayerX: player.x - mush.x,
        toPlayerY: player.y - mush.y,
        distToPlayer: Math.hypot(player.x - mush.x, player.y - mush.y),
        difficultyConfig: spicy,
        callbacks,
        damagePlayer: () => false,
        fireRing: () => {},
        fireFan: () => {},
      });
    };

    stepRingVolley(); // bossSkillCount becomes 1 (odd -> +bossPhase2AngleOffsetRad)
    const firstCooldown = mush.bossSkillTimerSec ?? 0;
    stepRingVolley(); // bossSkillCount becomes 2 (even -> +0)

    expect(mush.bossEnraged).toBe(true);
    expect(ringCalls).toHaveLength(2);
    expect(ringCalls[0]!.speed).toBeCloseTo(175 * spicy.bossPhase2ProjectileSpeedMult, 6);
    expect(ringCalls[1]!.speed).toBeCloseTo(175 * spicy.bossPhase2ProjectileSpeedMult, 6);
    expect(ringCalls[0]!.startAngleRad).toBeCloseTo(spicy.bossPhase2AngleOffsetRad, 6);
    expect(ringCalls[1]!.startAngleRad).toBeCloseTo(0, 6);
    expect(firstCooldown).toBeCloseTo(scaleBossCooldown(mushDef.cooldownSec, spicy, true), 6);

    // 2) Fan boss (Kraken Chef, base 3 projectiles): enraged speed mult & alternating half-offset
    const kraken = createSampleBoss('boss_kraken_chef');
    kraken.hp = Math.floor(kraken.maxHp * spicy.bossPhase2HpThreshold);
    const fanCalls: Array<{ centerAngleRad: number; count: number; speed: number }> = [];

    const stepFanVolley = () => {
      kraken.bossSkillPhase = 'telegraph';
      kraken.bossSkillTimerSec = 0.05;
      kraken.chargeDirX = 1;
      kraken.chargeDirY = 0;
      stepBossAI({
        enemy: kraken,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - kraken.x,
        toPlayerY: player.y - kraken.y,
        distToPlayer: Math.hypot(player.x - kraken.x, player.y - kraken.y),
        difficultyConfig: spicy,
        callbacks,
        damagePlayer: () => false,
        fireRing: () => {},
        fireFan: (_b, centerAngleRad, count, _spread, speed) => {
          fanCalls.push({ centerAngleRad, count, speed });
        },
      });
    };

    stepFanVolley(); // bossSkillCount becomes 1 (odd -> +0.5 * offset)
    stepFanVolley(); // bossSkillCount becomes 2 (even -> +0)

    expect(fanCalls).toHaveLength(2);
    expect(fanCalls[0]!.count).toBe(scaleBossProjectileCount(3, spicy, true));
    expect(fanCalls[0]!.speed).toBeCloseTo(195 * spicy.bossPhase2ProjectileSpeedMult, 6);
    expect(fanCalls[0]!.centerAngleRad).toBeCloseTo(spicy.bossPhase2AngleOffsetRad * 0.5, 6);
    expect(fanCalls[1]!.centerAngleRad).toBeCloseTo(0, 6);
  });

  it('exposes ActiveBossSnapshot.enraged reflecting live Boss enraged state', () => {
    const boss = createSampleBoss('boss_mushroom_king');
    const before = buildActiveBossSnapshot([boss]);
    expect(before).not.toBeNull();
    expect(before!.enraged).toBe(false);

    boss.bossEnraged = true;
    const after = buildActiveBossSnapshot([boss]);
    expect(after).not.toBeNull();
    expect(after!.enraged).toBe(true);
  });
});

function createSampleMob(overrides: Partial<EnemyEntity> = {}): EnemyEntity {
  return {
    id: 'test_mob_1',
    defId: 'mushroom',
    x: 300,
    y: 300,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: 22,
    hp: 120,
    maxHp: 120,
    moveSpeed: 50,
    contactDamage: 0,
    aiTimerSec: 2,
    spawnedChildrenCount: 0,
    hitFlashTimerSec: 0,
    chargePhase: 'idle',
    chargeDirX: 1,
    chargeDirY: 0,
    isElite: true,
    ...overrides,
  };
}

describe('Golden Elite Telegraphed Attacks (Session 2B)', () => {
  it('keeps relaxed Elites 100% neutral and guarantees spicy regular mobs deal 0 damage & 0 projectiles', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    expect(relaxed.eliteAttackEnabled).toBe(false);
    expect(relaxed.eliteAttackDamage).toBe(0);
    expect(relaxed.eliteInitialAttackDelaySec).toBe(0);
    expect(relaxed.eliteLungeSpeed).toBe(0);
    expect(relaxed.eliteShotSpeed).toBe(0);

    expect(spicy.eliteAttackEnabled).toBe(true);
    expect(spicy.eliteAttackDamage).toBeGreaterThan(0);
    expect(spicy.eliteInitialAttackDelaySec).toBeGreaterThan(0);
    expect(spicy.eliteLungeSpeed).toBeGreaterThan(0);
    expect(spicy.eliteShotSpeed).toBeGreaterThan(0);

    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const player = createSamplePlayer({ x: 350, y: 300 });
    const callbacks = createNoopCombatCallbacks();

    // 1) Relaxed Elite next to player across > 3s never telegraphs, lunges, damages, or shoots
    const relaxedElite = createSampleMob({ isElite: true, x: 300, y: 300 });
    const relaxedProjectiles: EnemyProjectileEntity[] = [];
    const relaxedDamage = vi.fn(() => false);
    const grid = new SpatialHash<EnemyEntity>(80);
    let seq = 0;
    for (let step = 0; step < 30; step += 1) {
      updateEnemiesAI({
        dtSec: 0.15,
        layout,
        player,
        enemies: [relaxedElite],
        enemyProjectiles: relaxedProjectiles,
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: relaxed,
        biomeOrder: 1,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => `${p}_${++seq}`,
        damagePlayer: relaxedDamage,
        clampCircleInArena: () => {},
      });
      expect(relaxedElite.chargePhase).toBe('idle');
    }
    expect(relaxedDamage).not.toHaveBeenCalled();
    expect(relaxedProjectiles).toHaveLength(0);

    // 2) Spicy regular non-elite mob in both Biome 1 (lunge) and Biome 6 (shot) deals 0 damage & 0 projectiles
    for (const biomeOrder of [1, 6]) {
      const regularMob = createSampleMob({
        id: `reg_b${biomeOrder}`,
        isElite: false,
        x: player.x,
        y: player.y,
      });
      const projs: EnemyProjectileEntity[] = [];
      const dmg = vi.fn(() => false);
      for (let step = 0; step < 30; step += 1) {
        updateEnemiesAI({
          dtSec: 0.15,
          layout,
          player,
          enemies: [regularMob],
          enemyProjectiles: projs,
          enemyGrid: grid,
          godMode: false,
          difficultyConfig: spicy,
          biomeOrder,
          callbacks,
          rng: () => 0.5,
          nextEntityId: (p) => `${p}_${++seq}`,
          damagePlayer: dmg,
          clampCircleInArena: () => {},
        });
        expect(regularMob.chargePhase).toBe('idle');
      }
      expect(dmg).not.toHaveBeenCalled();
      expect(projs).toHaveLength(0);
    }
  });

  it('enforces eliteInitialAttackDelaySec grace window before first telegraph', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const player = createSamplePlayer({ x: 400, y: 300 });
    const elite = createSampleMob({ isElite: true, x: 300, y: 300 });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();

    // Step just under eliteInitialAttackDelaySec -> must stay idle
    const preGraceDt = spicy.eliteInitialAttackDelaySec - 0.1;
    updateEnemiesAI({
      dtSec: preGraceDt,
      layout,
      player,
      enemies: [elite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 1,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(elite.chargePhase).toBe('idle');
    expect(elite.eliteAttackCooldownSec).toBeCloseTo(0.1, 5);

    // Next tick crosses grace delay -> enters telegraph
    updateEnemiesAI({
      dtSec: 0.15,
      layout,
      player,
      enemies: [elite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 1,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(elite.chargePhase).toBe('telegraph');
    expect(elite.eliteAttackMode).toBe('lunge');
    expect(elite.eliteAttackTimerSec).toBeCloseTo(spicy.eliteLungeTelegraphSec, 5);
  });

  it('executes Biome 1-3 spicy Elite telegraph -> charging lunge dealing eliteAttackDamage at most once per lunge', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const stats = computeEffectiveStats({});
    const combat = new CombatSystem();
    combat.setDifficulty('spicy');
    combat.syncPlayerStats(stats);
    combat.healPlayerFull();

    const player = createSamplePlayer({ x: 380, y: 300 });
    const elite = createSampleMob({
      id: 'elite_lunge_b1',
      isElite: true,
      x: 300,
      y: 300,
      moveSpeed: 0,
    });
    combat.enemies.push(elite);

    const step = (dtSec: number) =>
      combat.stepCombat({
        dtSec,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: false,
        oneHitKill: false,
        dropRateMult: 1,
        difficulty: 'spicy',
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
      });

    const hpBefore = combat.playerHealth.current;

    // Expire initial grace delay -> enters telegraph
    step(spicy.eliteInitialAttackDelaySec + 0.05);
    expect(elite.chargePhase).toBe('telegraph');
    expect(elite.eliteAttackMode).toBe('lunge');
    expect(elite.chargeDirX).toBeCloseTo(1, 4);
    expect(elite.chargeDirY).toBeCloseTo(0, 4);

    // Expire telegraph -> enters charging lunge
    step(spicy.eliteLungeTelegraphSec + 0.02);
    expect(elite.chargePhase).toBe('charging');

    // Step across the full lunge duration in small ticks: elite crosses player & hits at most once
    const ticks = 8;
    const tickDt = (spicy.eliteLungeDurationSec + 0.05) / ticks;
    for (let t = 0; t < ticks; t += 1) {
      // Even if i-frames were cleared mid-lunge, eliteAttackHitPlayer must prevent a 2nd hit
      combat.playerHealth.invulnerableTimerSec = 0;
      step(tickDt);
    }

    expect(hpBefore - combat.playerHealth.current).toBe(spicy.eliteAttackDamage);
    expect(elite.chargePhase).toBe('idle');
    expect(elite.eliteAttackCooldownSec).toBeCloseTo(spicy.eliteLungeCooldownSec, 1);
    expect(combat.enemyProjectiles).toHaveLength(0);
  });

  it('fires 1 aimed projectile in Biomes 4-5 and 3 narrow-fan projectiles in Biomes 6-8 after telegraph', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({ x: 500, y: 300 });

    const runShotBiome = (biomeOrder: number) => {
      const elite = createSampleMob({
        id: `elite_shot_b${biomeOrder}`,
        isElite: true,
        x: 300,
        y: 300,
        moveSpeed: 0,
      });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;
      const step = (dtSec: number) =>
        updateEnemiesAI({
          dtSec,
          layout,
          player,
          enemies: [elite],
          enemyProjectiles: projectiles,
          enemyGrid: grid,
          godMode: false,
          difficultyConfig: spicy,
          biomeOrder,
          callbacks,
          rng: () => 0.5,
          nextEntityId: (p) => `${p}_${++seq}`,
          damagePlayer: () => false,
          clampCircleInArena: () => {},
        });

      // Grace delay expires -> telegraph
      step(spicy.eliteInitialAttackDelaySec + 0.05);
      expect(elite.chargePhase).toBe('telegraph');
      expect(elite.eliteAttackMode).toBe('shot');
      expect(projectiles).toHaveLength(0);

      // Telegraph expires -> fires projectile(s) and resets to idle cooldown
      step(spicy.eliteShotTelegraphSec + 0.05);
      expect(elite.chargePhase).toBe('idle');
      expect(elite.eliteAttackCooldownSec).toBeCloseTo(spicy.eliteShotCooldownSec, 5);
      return projectiles;
    };

    // Biome 4 (order 4) and Biome 5 (order 5): 1 aimed projectile
    for (const order of [4, 5]) {
      const projs = runShotBiome(order);
      expect(projs).toHaveLength(1);
      expect(projs[0]!.damage).toBe(spicy.eliteAttackDamage);
      expect(Math.hypot(projs[0]!.vx, projs[0]!.vy)).toBeCloseTo(spicy.eliteShotSpeed, 4);
      expect(Math.atan2(projs[0]!.vy, projs[0]!.vx)).toBeCloseTo(0, 4);
    }

    // Biome 6 (order 6) and Biome 8 (order 8): 3 narrow-fan projectiles with eliteShotSpreadRad
    for (const order of [6, 8]) {
      const projs = runShotBiome(order);
      expect(projs).toHaveLength(3);
      for (const proj of projs) {
        expect(proj.damage).toBe(spicy.eliteAttackDamage);
        expect(Math.hypot(proj.vx, proj.vy)).toBeCloseTo(spicy.eliteShotSpeed, 4);
      }
      const angles = projs.map((p) => Math.atan2(p.vy, p.vx)).sort((a, b) => a - b);
      expect(angles[0]!).toBeCloseTo(-spicy.eliteShotSpreadRad * 0.5, 4);
      expect(angles[1]!).toBeCloseTo(0, 4);
      expect(angles[2]!).toBeCloseTo(spicy.eliteShotSpreadRad * 0.5, 4);
    }
  });
});

describe('B2 Rolling Wave, B3 Venom Bulb, Hub Trap Density/Stagger & Boss Speed', () => {
  it('advances B2 sewer_stream as a rolling wave segment matching sewerWaveSpeedPxPerSec and only hits inside the active segment', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const sewerTrapDef = BIOMES_BY_ID.get('seafood_sewers')!.trap;
    const layout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();

    expect(relaxed.sewerWaveLengthPx).toBeGreaterThan(0);
    expect(relaxed.sewerWaveSpeedPxPerSec).toBeGreaterThan(0);
    expect(spicy.sewerWaveLengthPx).toBeGreaterThanOrEqual(relaxed.sewerWaveLengthPx);
    expect(spicy.sewerWaveSpeedPxPerSec).toBeGreaterThan(relaxed.sewerWaveSpeedPxPerSec);

    for (const config of [relaxed, spicy]) {
      const channelLen = 1000;
      const trap = scaleTrapForDifficulty(
        createSampleTrap({
          id: `sewer_${config.id}`,
          mechanic: 'sewer_stream',
          x: 100,
          y: 400,
          dirX: 1,
          dirY: 0,
          length: channelLen,
          halfWidth: sewerTrapDef.radius,
          radius: sewerTrapDef.radius,
          damage: sewerTrapDef.damage,
          telegraphSec: sewerTrapDef.telegraphSec,
          activeSec: sewerTrapDef.activeSec,
          intervalSec: sewerTrapDef.intervalSec,
          phase: 'telegraph',
          phaseTimerSec: 0.05,
        }),
        config,
      );

      expect(trap.waveLength).toBe(config.sewerWaveLengthPx);
      expect(trap.waveSpeed).toBe(config.sewerWaveSpeedPxPerSec);
      trap.phaseTimerSec = 0.05;

      // Step out of telegraph into active (1.0s step -> waveHeadDist advances by exact waveSpeed * 1.0)
      const hitAhead = vi.fn(() => false);
      const playerAhead = createSamplePlayer({
        x: trap.x + config.sewerWaveSpeedPxPerSec + 240,
        y: trap.y,
      });
      updateActiveTraps([trap], {
        dtSec: 1.0,
        layout,
        player: playerAhead,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitAhead,
        applyPlayerTrapSlow: () => {},
      });

      expect(trap.phase).toBe('active');
      expect(trap.waveHeadDist).toBeCloseTo(config.sewerWaveSpeedPxPerSec * 1.0, 5);
      // Player on blank track ahead of wave head receives 0 damage
      expect(hitAhead).not.toHaveBeenCalled();

      // Advance wave further so wave tail leaves x = trap.x + 40 behind
      const dtStep = 1.5;
      const prevHead = trap.waveHeadDist ?? 0;
      const hitBehind = vi.fn(() => false);
      const playerBehind = createSamplePlayer({ x: trap.x + 20, y: trap.y });
      updateActiveTraps([trap], {
        dtSec: dtStep,
        layout,
        player: playerBehind,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitBehind,
        applyPlayerTrapSlow: () => {},
      });
      const expectedHead = prevHead + config.sewerWaveSpeedPxPerSec * dtStep;
      expect(trap.waveHeadDist).toBeCloseTo(expectedHead, 5);
      const seg = getSewerWaveSegment(trap, config.sewerWaveLengthPx);
      expect(seg.segEnd - seg.segStart).toBeCloseTo(config.sewerWaveLengthPx, 5);
      // Player behind wave tail receives 0 damage
      expect(seg.segStart).toBeGreaterThan(20 + playerBehind.radius);
      expect(hitBehind).not.toHaveBeenCalled();

      // Player inside active rolling wave segment takes exact trap.damage (25 HP)
      const midAlong = (seg.segStart + seg.segEnd) * 0.5;
      const hitInside = vi.fn(() => false);
      const playerInside = createSamplePlayer({ x: trap.x + midAlong, y: trap.y });
      updateActiveTraps([trap], {
        dtSec: 0.016,
        layout,
        player: playerInside,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: hitInside,
        applyPlayerTrapSlow: () => {},
      });
      expect(hitInside).toHaveBeenCalledTimes(1);
      expect(hitInside).toHaveBeenCalledWith(sewerTrapDef.damage);

      // Step until wave tail completely exits opposite wall -> cleanly enters cooldown
      const remainingDist = channelLen + config.sewerWaveLengthPx - (trap.waveHeadDist ?? 0);
      const remainingSec = remainingDist / config.sewerWaveSpeedPxPerSec + 0.05;
      updateActiveTraps([trap], {
        dtSec: remainingSec,
        layout,
        player: playerBehind,
        godMode: false,
        difficultyConfig: config,
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('cooldown');
      expect(trap.waveHeadDist).toBe(0);
    }
  });

  it('spawns standard B3 venom_bulb traps scaled by difficultyConfig and strips carnivorous_plant pseudo-trap damage', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const jungleBiome = BIOMES_BY_ID.get('juicy_jungle')!;
    const bulbDef = jungleBiome.trap;
    expect(bulbDef.mechanic).toBe('venom_bulb');

    const engine = createSeededEngine({
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers', 'juicy_jungle'],
    });
    const getTraps = () => [
      ...(engine as unknown as { combatSystem: CombatSystem }).combatSystem.traps,
    ];

    // 1) Relaxed B3 hub: standard venom_bulb traps at 1.0x radius/telegraph
    engine.enterBiomeDungeon('juicy_jungle', 'relaxed');
    const relaxedTraps = getTraps();
    expect(relaxedTraps.length).toBeGreaterThanOrEqual(2);
    for (const trap of relaxedTraps) {
      expect(trap.mechanic).toBe('venom_bulb');
      expect(trap.radius).toBeCloseTo(bulbDef.radius * relaxed.trapRadiusMult, 5);
      expect(trap.telegraphSec).toBeCloseTo(bulbDef.telegraphSec * relaxed.trapTelegraphMult, 5);
    }

    // 2) Spicy B3 hub: +hubExtraTrapsEarly traps, scaled radius & telegraph, 1:1 hitbox-to-radius burst
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('juicy_jungle', 'spicy');
    const spicyTraps = getTraps();
    expect(spicyTraps.length).toBe(relaxedTraps.length + spicy.hubExtraTrapsEarly);
    for (const trap of spicyTraps) {
      expect(trap.mechanic).toBe('venom_bulb');
      expect(trap.radius).toBeCloseTo(bulbDef.radius * spicy.trapRadiusMult, 5);
      expect(trap.telegraphSec).toBeCloseTo(
        Math.max(spicy.trapTelegraphMinSec, bulbDef.telegraphSec * spicy.trapTelegraphMult),
        5,
      );
    }

    // Verify 1:1 hitbox scaling on venom_bulb burst (hits inside spicy radius, misses outside relaxed radius)
    const layout = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();
    const relaxedBulb = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'venom_bulb',
        x: 400,
        y: 400,
        radius: bulbDef.radius,
        halfWidth: bulbDef.radius,
        damage: bulbDef.damage,
        phase: 'active',
        phaseTimerSec: 0.5,
        hasFiredBurst: false,
      }),
      relaxed,
    );
    const spicyBulb = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'venom_bulb',
        x: 400,
        y: 400,
        radius: bulbDef.radius,
        halfWidth: bulbDef.radius,
        damage: bulbDef.damage,
        phase: 'active',
        phaseTimerSec: 0.5,
        hasFiredBurst: false,
      }),
      spicy,
    );
    const ringPlayer = createSamplePlayer({
      x: 400 + bulbDef.radius + 18 * 0.45 + 4,
      y: 400,
    });
    const dmgRelaxed = vi.fn(() => false);
    const dmgSpicy = vi.fn(() => false);
    updateActiveTraps([relaxedBulb], {
      dtSec: 0.016,
      layout,
      player: ringPlayer,
      godMode: false,
      difficultyConfig: relaxed,
      callbacks,
      rng: () => 0.5,
      damagePlayer: dmgRelaxed,
      applyPlayerTrapSlow: () => {},
    });
    updateActiveTraps([spicyBulb], {
      dtSec: 0.016,
      layout,
      player: ringPlayer,
      godMode: false,
      difficultyConfig: spicy,
      callbacks,
      rng: () => 0.5,
      damagePlayer: dmgSpicy,
      applyPlayerTrapSlow: () => {},
    });
    expect(dmgRelaxed).not.toHaveBeenCalled();
    expect(dmgSpicy).toHaveBeenCalledWith(bulbDef.damage);

    // 3) Regular carnivorous_plant is now a peaceful wander mob (0 pseudo-trap damage)
    const plantDef = ENEMIES_BY_ID.get('carnivorous_plant')!;
    expect(plantDef.aiType).toBe('wander');
    expect(plantDef.contactDamage).toBe(0);
    const regularPlant = createSampleMob({
      id: 'reg_plant',
      defId: 'carnivorous_plant',
      isElite: false,
      x: 320,
      y: 300,
      moveSpeed: plantDef.moveSpeed,
    });
    const plantDmg = vi.fn(() => false);
    const grid = new SpatialHash<EnemyEntity>(80);
    const closePlayer = createSamplePlayer({ x: 340, y: 300 });
    for (let step = 0; step < 30; step += 1) {
      updateEnemiesAI({
        dtSec: 0.1,
        layout,
        player: closePlayer,
        enemies: [regularPlant],
        enemyProjectiles: [],
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder: jungleBiome.order,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => p,
        damagePlayer: plantDmg,
        clampCircleInArena: () => {},
      });
      expect(regularPlant.chargePhase).toBe('idle');
    }
    expect(plantDmg).not.toHaveBeenCalled();
    engine.destroy();
  });

  it('adds spicy hub extra traps (+early B2-B3 / +late B4-B8), staggers hub phases, clears doors/spacing, and keeps all side rooms at 0 traps', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');

    expect(relaxed.hubExtraTrapsEarly).toBe(0);
    expect(relaxed.hubExtraTrapsLate).toBe(0);
    expect(relaxed.trapStaggeredPhase).toBe(false);
    expect(spicy.hubExtraTrapsEarly).toBeGreaterThanOrEqual(0);
    expect(spicy.hubExtraTrapsLate).toBeGreaterThan(spicy.hubExtraTrapsEarly);
    expect(spicy.trapStaggeredPhase).toBe(true);

    const spawner = new SpawnSystem();
    const dualExits = [
      {
        direction: 'west' as const,
        wallSlot: 'top' as const,
        targetRoomId: 'w1',
        targetKind: 'treasure' as const,
      },
      {
        direction: 'west' as const,
        wallSlot: 'bottom' as const,
        targetRoomId: 'w2',
        targetKind: 'curio' as const,
      },
      {
        direction: 'east' as const,
        wallSlot: 'top' as const,
        targetRoomId: 'e1',
        targetKind: 'lair' as const,
      },
      {
        direction: 'east' as const,
        wallSlot: 'bottom' as const,
        targetRoomId: 'e2',
        targetKind: 'sanctuary' as const,
      },
    ];

    for (const biome of BIOMES) {
      const hubLayout = getDungeonRoomLayout({
        biomeId: biome.id,
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: dualExits,
      });

      const relaxedTraps: ActiveTrapEntity[] = [];
      spawner.populateLayerObjects({
        biomeId: biome.id,
        layerIndex: 1,
        layout: hubLayout,
        playerX: hubLayout.spawnX,
        playerY: hubLayout.spawnY,
        unlockedRecipes: [],
        chestSpawnBonus: 0,
        greenGemMult: 1,
        difficultyConfig: relaxed,
        chests: [],
        scrolls: [],
        traps: relaxedTraps,
        rng: () => 0.5,
      });
      applyDifficultyToTraps(relaxedTraps, relaxed);

      const spicyTraps: ActiveTrapEntity[] = [];
      spawner.populateLayerObjects({
        biomeId: biome.id,
        layerIndex: 1,
        layout: hubLayout,
        playerX: hubLayout.spawnX,
        playerY: hubLayout.spawnY,
        unlockedRecipes: [],
        chestSpawnBonus: 0,
        greenGemMult: 1,
        difficultyConfig: spicy,
        chests: [],
        scrolls: [],
        traps: spicyTraps,
        rng: () => 0.5,
      });
      applyDifficultyToTraps(spicyTraps, spicy);

      if (biome.trap.mechanic === 'none') {
        expect(relaxedTraps).toHaveLength(0);
        expect(spicyTraps).toHaveLength(0);
        continue;
      }

      const expectedExtra = biome.order <= 3 ? spicy.hubExtraTrapsEarly : spicy.hubExtraTrapsLate;
      expect(spicyTraps.length).toBe(relaxedTraps.length + expectedExtra);

      // Verify staggered hub cooldown phasing in spicy (uniform i/count spacing + entry buffer)
      expect(spicyTraps[0]!.phaseTimerSec).toBeCloseTo(TRAP_ENTRY_SAFE_BUFFER_SEC, 5);
      const stepDelta = spicyTraps[1]!.phaseTimerSec - spicyTraps[0]!.phaseTimerSec;
      expect(stepDelta).toBeGreaterThan(0.2);
      for (let i = 1; i < spicyTraps.length; i += 1) {
        expect(spicyTraps[i]!.phaseTimerSec - spicyTraps[i - 1]!.phaseTimerSec).toBeCloseTo(
          stepDelta,
          4,
        );
      }

      // Biome 2 extra sewer_stream alternates horizontal left/right spray and clears dual 0.22/0.78 doors
      if (biome.id === 'seafood_sewers') {
        const horizStreams = spicyTraps.filter((t) => t.dirX !== 0);
        expect(horizStreams.length).toBeGreaterThanOrEqual(1 + expectedExtra);
        if (horizStreams.length >= 2) {
          expect(horizStreams.some((t) => t.dirX === 1)).toBe(true);
          expect(horizStreams.some((t) => t.dirX === -1)).toBe(true);
        }
        for (const stream of horizStreams) {
          for (const door of hubLayout.roomExits ?? []) {
            const overlapsY =
              stream.y + stream.radius >= door.y &&
              stream.y - stream.radius <= door.y + door.height;
            expect(overlapsY).toBe(false);
          }
        }
      } else {
        // Circular traps respect inter-trap minimum spacing (no overlapping double-hit clusters)
        for (let a = 0; a < spicyTraps.length; a += 1) {
          for (let b = a + 1; b < spicyTraps.length; b += 1) {
            const dist = Math.hypot(
              spicyTraps[a]!.x - spicyTraps[b]!.x,
              spicyTraps[a]!.y - spicyTraps[b]!.y,
            );
            expect(dist).toBeGreaterThanOrEqual(spicyTraps[a]!.radius + spicyTraps[b]!.radius);
          }
        }
      }
    }

    // All side rooms across spicy runs strictly keep 0 traps
    const engine = createSeededEngine({
      unlockedBiomes: BIOMES.map((b) => b.id),
    });
    engine.enterBiomeDungeon('candy_caverns', 'spicy');
    const exits = engine.getCurrentRoomExits();
    expect(exits.length).toBeGreaterThan(0);
    for (const exit of exits) {
      expect(engine.enterRoomById(exit.targetRoomId)).toBe(true);
      expect(engine.getSnapshot().diagnostics.trapCount).toBe(0);
      const returnDoor = engine.getCurrentRoomExits().find((d) => d.targetKind === 'hub');
      expect(returnDoor).toBeDefined();
      engine.clearScreenEnemies();
      expect(engine.enterRoomById(returnDoor!.targetRoomId)).toBe(true);
    }
    engine.destroy();
  });

  it('scales Boss move speed and Phase 1 projectile speed in spicy without double-stacking in Phase 2, while keeping relaxed 1.0x', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();

    expect(relaxed.bossMoveSpeedMult).toBe(1);
    expect(relaxed.bossPhase1ProjectileSpeedMult).toBe(1);
    expect(spicy.bossMoveSpeedMult).toBeGreaterThan(1);
    expect(spicy.bossPhase1ProjectileSpeedMult).toBeGreaterThan(1);

    // 1) Idle chase movement speed scales by bossMoveSpeedMult
    const farPlayer = createSamplePlayer({ x: 800, y: 300 });
    const relaxedBoss = createSampleBoss('boss_mushroom_king');
    relaxedBoss.bossSkillPhase = 'idle';
    relaxedBoss.bossSkillTimerSec = 5;
    const relaxedMove = stepBossAI({
      enemy: relaxedBoss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - relaxedBoss.x,
      toPlayerY: farPlayer.y - relaxedBoss.y,
      distToPlayer: Math.hypot(farPlayer.x - relaxedBoss.x, farPlayer.y - relaxedBoss.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(Math.hypot(relaxedMove.desiredVx, relaxedMove.desiredVy)).toBeCloseTo(
      relaxedBoss.moveSpeed * relaxed.bossMoveSpeedMult,
      5,
    );

    const spicyBoss = createSampleBoss('boss_mushroom_king');
    spicyBoss.bossSkillPhase = 'idle';
    spicyBoss.bossSkillTimerSec = 5;
    const spicyMove = stepBossAI({
      enemy: spicyBoss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - spicyBoss.x,
      toPlayerY: farPlayer.y - spicyBoss.y,
      distToPlayer: Math.hypot(farPlayer.x - spicyBoss.x, farPlayer.y - spicyBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(Math.hypot(spicyMove.desiredVx, spicyMove.desiredVy)).toBeCloseTo(
      spicyBoss.moveSpeed * spicy.bossMoveSpeedMult,
      5,
    );

    // 2) Phase 1 projectile speed uses bossPhase1ProjectileSpeedMult (1.0x relaxed, spicy mult in spicy)
    //    and Phase 2 uses bossPhase2ProjectileSpeedMult WITHOUT stacking bossPhase1ProjectileSpeedMult
    const player = createSamplePlayer({ x: 560, y: 300 });
    const firePhase1Speed = (config: DungeonDifficultyConfig, enraged: boolean) => {
      const boss = createSampleBoss('boss_mushroom_king');
      if (enraged) {
        boss.hp = Math.floor(boss.maxHp * config.bossPhase2HpThreshold);
      }
      const speeds: number[] = [];
      stepBossAI({
        enemy: boss,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing: (_b, _c, speed) => {
          speeds.push(speed);
        },
        fireFan: () => {},
      });
      return speeds[0]!;
    };

    const relaxedP1Speed = firePhase1Speed(relaxed, false);
    const spicyP1Speed = firePhase1Speed(spicy, false);
    const spicyP2Speed = firePhase1Speed(spicy, true);

    expect(spicyP1Speed / relaxedP1Speed).toBeCloseTo(spicy.bossPhase1ProjectileSpeedMult, 5);
    expect(spicyP2Speed / relaxedP1Speed).toBeCloseTo(spicy.bossPhase2ProjectileSpeedMult, 5);
  });
});

describe('B2 Wave Length & Spicy Hub Trap Burst Projectiles', () => {
  const normalizeAngle0To2Pi = (rad: number): number => {
    const twoPi = Math.PI * 2;
    return ((rad % twoPi) + twoPi) % twoPi;
  };

  it('aligns B2 sewerWaveLengthPx config with scaled sewer traps and disables trap bursts in relaxed', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const sewerTrapDef = BIOMES_BY_ID.get('seafood_sewers')!.trap;

    expect(relaxed.sewerWaveLengthPx).toBe(DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx);
    expect(spicy.sewerWaveLengthPx).toBe(DUNGEON_DIFFICULTY_CONFIG.spicy.sewerWaveLengthPx);
    expect(relaxed.sewerWaveLengthPx).toBeGreaterThan(0);
    expect(spicy.sewerWaveLengthPx).toBeGreaterThan(relaxed.sewerWaveLengthPx);

    expect(relaxed.trapBurstProjectilesEnabled).toBe(false);
    expect(relaxed.trapBurstDamage).toBe(0);
    expect(relaxed.trapBurstCountEarly).toBe(0);
    expect(relaxed.trapBurstCountLate).toBe(0);
    expect(relaxed.trapBurstSewerCount).toBe(0);
    expect(relaxed.trapBurstSpeedEarly).toBe(0);
    expect(relaxed.trapBurstSpeedLate).toBe(0);
    expect(relaxed.trapBurstSewerSpeed).toBe(0);
    expect(relaxed.trapBurstMaxRoomProjectiles).toBe(0);
    expect(relaxed.trapBurstGlobalCooldownSec).toBe(0);

    expect(spicy.trapBurstProjectilesEnabled).toBe(true);
    expect(spicy.trapBurstDamage).toBeGreaterThan(0);
    expect(spicy.trapBurstCountEarly).toBeGreaterThan(0);
    expect(spicy.trapBurstCountLate).toBe(3);
    expect(spicy.trapBurstCountLate).toBe(spicy.trapBurstCountEarly);
    expect(spicy.trapBurstSewerCount).toBeGreaterThan(0);
    expect(spicy.trapBurstSpeedEarly).toBeGreaterThan(0);
    expect(spicy.trapBurstSpeedLate).toBeGreaterThan(spicy.trapBurstSpeedEarly);
    expect(spicy.trapBurstSewerSpeed).toBeGreaterThan(0);
    expect(spicy.trapBurstMaxRoomProjectiles).toBe(9);
    expect(spicy.trapBurstGlobalCooldownSec).toBeGreaterThan(0);

    const relaxedSewer = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        dirX: 1,
        dirY: 0,
        length: 1000,
        radius: sewerTrapDef.radius,
        halfWidth: sewerTrapDef.radius,
      }),
      relaxed,
    );
    const spicySewer = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        dirX: 1,
        dirY: 0,
        length: 1000,
        radius: sewerTrapDef.radius,
        halfWidth: sewerTrapDef.radius,
      }),
      spicy,
    );
    expect(relaxedSewer.waveLength).toBe(relaxed.sewerWaveLengthPx);
    expect(spicySewer.waveLength).toBe(spicy.sewerWaveLengthPx);

    // Relaxed hub traps (fixed venom_bulb + B2 sewer_stream) must never set pendingBurst and produce 0 burst projectiles
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({ x: 900, y: 900 });
    const relaxedEmitted: TrapBurstProjectileSpec[] = [];

    const relaxedBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    updateActiveTraps([relaxedBulb], {
      dtSec: 0.1,
      layout: hubLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('juicy_jungle')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedBulb.phase).toBe('telegraph');
    expect(relaxedBulb.pendingBurst).not.toBe(true);

    updateActiveTraps([relaxedBulb], {
      dtSec: 0.6,
      layout: hubLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('juicy_jungle')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedBulb.phase).toBe('active');
    expect(relaxedBulb.pendingBurst).not.toBe(true);

    relaxedSewer.phase = 'telegraph';
    relaxedSewer.phaseTimerSec = 0.05;
    const sewerRelaxedLayout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const totalRelaxedTravel = relaxedSewer.length + relaxed.sewerWaveLengthPx;
    updateActiveTraps([relaxedSewer], {
      dtSec: (totalRelaxedTravel * 0.3) / relaxed.sewerWaveSpeedPxPerSec,
      layout: sewerRelaxedLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('seafood_sewers')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(relaxedSewer.phase).toBe('active');
    expect(relaxedSewer.pendingBurst).not.toBe(true);

    updateActiveTraps([relaxedSewer], {
      dtSec: (totalRelaxedTravel * 0.35) / relaxed.sewerWaveSpeedPxPerSec,
      layout: sewerRelaxedLayout,
      player,
      godMode: false,
      difficultyConfig: relaxed,
      biomeOrder: BIOMES_BY_ID.get('seafood_sewers')!.order,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => relaxedEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });

    expect(relaxedEmitted).toHaveLength(0);
  });

  it('pre-determines & locks pendingBurstAngles on telegraph and emits exact WYSIWYG alternating volleys for early/late fixed traps and B2 sewer_stream', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });

    // 1) Early biomes (B1, B3, B4 -> biomeOrder < trapBurstLateMinBiomeOrder)
    for (const biomeOrder of [1, 3, 4]) {
      expect(biomeOrder).toBeLessThan(spicy.trapBurstLateMinBiomeOrder);
      const layout = getDungeonRoomLayout({
        biomeId:
          biomeOrder === 1 ? 'fungal_foyer' : biomeOrder === 3 ? 'juicy_jungle' : 'candy_caverns',
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: [],
      });
      const trap = createSampleTrap({
        mechanic: biomeOrder === 4 ? 'falling_rock' : 'venom_bulb',
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        telegraphSec: 0.5,
        activeSec: 0.8,
      });

      // Step cooldown -> telegraph: must lock pendingBurst & exact angles
      const round0: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      expect(trap.pendingBurstAngles).toHaveLength(spicy.trapBurstCountEarly);
      const lockedAngles0 = [...(trap.pendingBurstAngles ?? [])];
      expect(round0).toHaveLength(0);

      // Step telegraph -> active: must emit along exact locked angles and clear pendingBurst
      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('active');
      expect(trap.pendingBurst).toBe(false);
      expect(round0).toHaveLength(spicy.trapBurstCountEarly);

      // Additional active ticks within the same burst must NOT emit again
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: round0.length,
        emitTrapProjectile: (spec) => round0.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(round0).toHaveLength(spicy.trapBurstCountEarly);

      const expectedAngles0 = Array.from({ length: spicy.trapBurstCountEarly }, (_, k) =>
        normalizeAngle0To2Pi((k * Math.PI * 2) / spicy.trapBurstCountEarly),
      );
      for (let k = 0; k < round0.length; k += 1) {
        const p = round0[k]!;
        expect(p.damage).toBe(spicy.trapBurstDamage);
        expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[biomeOrder]);
        expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSpeedEarly, 5);
        expect(normalizeAngle0To2Pi(lockedAngles0[k]!)).toBeCloseTo(expectedAngles0[k]!, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedAngles0[k]!),
          5,
        );
      }

      // Cycle to odd round (cycleIndex = 1 -> +Math.PI / count offset)
      trap.phase = 'cooldown';
      trap.phaseTimerSec = 0.05;
      trap.hasFiredBurst = false;
      const round1: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round1.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedAngles1 = [...(trap.pendingBurstAngles ?? [])];

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => round1.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(round1).toHaveLength(spicy.trapBurstCountEarly);
      const expectedAngles1 = Array.from({ length: spicy.trapBurstCountEarly }, (_, k) =>
        normalizeAngle0To2Pi(
          Math.PI / spicy.trapBurstCountEarly + (k * Math.PI * 2) / spicy.trapBurstCountEarly,
        ),
      );
      for (let k = 0; k < round1.length; k += 1) {
        const p = round1[k]!;
        expect(normalizeAngle0To2Pi(lockedAngles1[k]!)).toBeCloseTo(expectedAngles1[k]!, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedAngles1[k]!),
          5,
        );
      }
    }

    // 2) Late biomes (B5-B8 -> biomeOrder >= trapBurstLateMinBiomeOrder, unified 3-way with Math.PI / 3 stagger)
    const lateBiomes = [
      { biomeId: 'sizzling_volcano' as const, mechanic: 'lava_geyser' as const },
      { biomeId: 'frostbite_freezer' as const, mechanic: 'ice_spike_zone' as const },
      { biomeId: 'amber_honey_cellar' as const, mechanic: 'boiling_wax_drop' as const },
      { biomeId: 'starlight_royal_kitchen' as const, mechanic: 'starfall_beam' as const },
    ];
    for (const { biomeId, mechanic } of lateBiomes) {
      const biomeOrder = BIOMES_BY_ID.get(biomeId)!.order;
      expect(biomeOrder).toBeGreaterThanOrEqual(spicy.trapBurstLateMinBiomeOrder);
      const layout = getDungeonRoomLayout({
        biomeId,
        layerIndex: 1,
        roomKind: 'hub',
        exitSpecs: [],
      });
      const trap = createSampleTrap({
        mechanic,
        phase: 'cooldown',
        phaseTimerSec: 0.05,
        telegraphSec: 0.5,
      });

      const evenBurst: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => evenBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedEvenAngles = [...(trap.pendingBurstAngles ?? [])];
      expect(lockedEvenAngles).toHaveLength(spicy.trapBurstCountLate);

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => evenBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(evenBurst).toHaveLength(spicy.trapBurstCountLate);
      expect(trap.pendingBurst).toBe(false);
      for (let k = 0; k < evenBurst.length; k += 1) {
        const p = evenBurst[k]!;
        expect(p.damage).toBe(spicy.trapBurstDamage);
        expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[biomeOrder]);
        expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSpeedLate, 5);
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedEvenAngles[k]!),
          5,
        );
        expect(normalizeAngle0To2Pi(lockedEvenAngles[k]!)).toBeCloseTo(
          normalizeAngle0To2Pi((k * Math.PI * 2) / spicy.trapBurstCountLate),
          5,
        );
      }

      // Odd round -> +Math.PI / trapBurstCountLate (+Math.PI / 3) alternating stagger
      trap.phase = 'cooldown';
      trap.phaseTimerSec = 0.05;
      trap.hasFiredBurst = false;
      const oddBurst: TrapBurstProjectileSpec[] = [];
      updateActiveTraps([trap], {
        dtSec: 0.1,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => oddBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(trap.phase).toBe('telegraph');
      expect(trap.pendingBurst).toBe(true);
      const lockedOddAngles = [...(trap.pendingBurstAngles ?? [])];

      updateActiveTraps([trap], {
        dtSec: 0.6,
        layout,
        player: farPlayer,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        isHubRoom: true,
        hasActiveBoss: false,
        currentEnemyProjectileCount: 0,
        emitTrapProjectile: (spec) => oddBurst.push(spec),
        callbacks,
        rng: () => 0.5,
        damagePlayer: () => false,
        applyPlayerTrapSlow: () => {},
      });
      expect(oddBurst).toHaveLength(spicy.trapBurstCountLate);
      for (let k = 0; k < oddBurst.length; k += 1) {
        const p = oddBurst[k]!;
        expect(normalizeAngle0To2Pi(Math.atan2(p.vy, p.vx))).toBeCloseTo(
          normalizeAngle0To2Pi(lockedOddAngles[k]!),
          5,
        );
        expect(normalizeAngle0To2Pi(lockedOddAngles[k]!)).toBeCloseTo(
          normalizeAngle0To2Pi(
            Math.PI / spicy.trapBurstCountLate + (k * Math.PI * 2) / spicy.trapBurstCountLate,
          ),
          5,
        );
      }
    }

    // 3) B2 sewer_stream: locks pendingBurst & ±60° angles on telegraph->active, fires once past 50%, clears pendingBurst
    const sewerLayout = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const sewerOrder = BIOMES_BY_ID.get('seafood_sewers')!.order;
    const sewerTrap = scaleTrapForDifficulty(
      createSampleTrap({
        mechanic: 'sewer_stream',
        x: 100,
        y: 420,
        dirX: 1,
        dirY: 0,
        length: 1000,
        phase: 'telegraph',
        phaseTimerSec: 0.05,
      }),
      spicy,
    );
    sewerTrap.phaseTimerSec = 0.05;
    const sewerEmitted: TrapBurstProjectileSpec[] = [];
    const totalTravel = sewerTrap.length + spicy.sewerWaveLengthPx;

    // Advance telegraph->active to 30% progress -> locks pendingBurst & ±60° angles, 0 projectiles yet
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerTrap.phase).toBe('active');
    expect(sewerTrap.pendingBurst).toBe(true);
    expect(sewerTrap.pendingBurstAngles).toHaveLength(spicy.trapBurstSewerCount);
    const lockedSewerAngles = [...(sewerTrap.pendingBurstAngles ?? [])].sort((a, b) => a - b);
    expect(lockedSewerAngles[0]).toBeCloseTo(-Math.PI / 3, 5);
    expect(lockedSewerAngles[1]).toBeCloseTo(Math.PI / 3, 5);
    expect(sewerEmitted).toHaveLength(0);

    // Cross 50% progress -> emits exactly trapBurstSewerCount (2) projectiles along locked angles and clears pendingBurst
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.25) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);
    expect(sewerTrap.waveBurstFired).toBe(true);
    expect(sewerTrap.pendingBurst).toBe(false);
    const sewerAngles = sewerEmitted.map((p) => Math.atan2(p.vy, p.vx)).sort((a, b) => a - b);
    expect(sewerAngles[0]).toBeCloseTo(lockedSewerAngles[0]!, 5);
    expect(sewerAngles[1]).toBeCloseTo(lockedSewerAngles[1]!, 5);
    for (const p of sewerEmitted) {
      expect(p.damage).toBe(spicy.trapBurstDamage);
      expect(p.color).toBe(BIOME_TRAP_BURST_COLORS[sewerOrder]);
      expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(spicy.trapBurstSewerSpeed, 5);
    }

    // Continue stepping to 85% and then past 100% -> must NEVER fire a second time in the same pass
    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: sewerEmitted.length,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);

    updateActiveTraps([sewerTrap], {
      dtSec: (totalTravel * 0.3) / spicy.sewerWaveSpeedPxPerSec,
      layout: sewerLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: sewerOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: sewerEmitted.length,
      emitTrapProjectile: (spec) => sewerEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sewerTrap.phase).toBe('cooldown');
    expect(sewerTrap.waveBurstFired).toBe(false);
    expect(sewerTrap.pendingBurst).toBe(false);
    expect(sewerEmitted).toHaveLength(spicy.trapBurstSewerCount);
  });

  it('enforces room-level trapBurstGlobalCooldownSec across hub traps and resumes emission after cooldown expires', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });
    const volcanoOrder = BIOMES_BY_ID.get('sizzling_volcano')!.order;
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });

    const trapA = createSampleTrap({
      id: 'trap_cd_a',
      mechanic: 'lava_geyser',
      x: 320,
      y: 260,
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const trapB = createSampleTrap({
      id: 'trap_cd_b',
      mechanic: 'lava_geyser',
      x: 620,
      y: 360,
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const trapC = createSampleTrap({
      id: 'trap_cd_c',
      mechanic: 'lava_geyser',
      x: 480,
      y: 520,
      phase: 'cooldown',
      phaseTimerSec: spicy.trapBurstGlobalCooldownSec + 0.3,
      telegraphSec: 0.5,
    });
    const burstState: TrapBurstRoomState = { trapBurstCooldownSec: 0 };
    const emitted: TrapBurstProjectileSpec[] = [];

    // Both trapA & trapB enter telegraph simultaneously -> only trapA gets pendingBurst, trapB is throttled
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapA.phase).toBe('telegraph');
    expect(trapB.phase).toBe('telegraph');
    expect(trapA.pendingBurst).toBe(true);
    expect(trapB.pendingBurst).toBe(false);
    expect(burstState.trapBurstCooldownSec).toBeCloseTo(spicy.trapBurstGlobalCooldownSec, 5);

    // Both enter active -> only trapA emits (exact trapBurstCountLate), trapB emits 0
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.55,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapA.phase).toBe('active');
    expect(trapB.phase).toBe('active');
    expect(emitted).toHaveLength(spicy.trapBurstCountLate);

    // Advance past remaining global cooldown so trapC enters telegraph after cooldown hits 0
    const remainingForC = trapC.phaseTimerSec + 0.05;
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: remainingForC,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(trapC.phase).toBe('telegraph');
    expect(trapC.pendingBurst).toBe(true);

    // trapC enters active -> resumes emitting projectiles
    const beforeC = emitted.length;
    updateActiveTraps([trapA, trapB, trapC], {
      dtSec: 0.55,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      trapBurstState: burstState,
      emitTrapProjectile: (spec) => emitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(emitted.length - beforeC).toBe(spicy.trapBurstCountLate);
  });

  it('suppresses trap burst projectiles in side rooms, during active Boss fights, and strictly honors trapBurstMaxRoomProjectiles cap', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const farPlayer = createSamplePlayer({ x: 1100, y: 900 });
    const volcanoOrder = BIOMES_BY_ID.get('sizzling_volcano')!.order;
    const hubLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });

    // 1) Side room (isHubRoom === false) -> pendingBurst false & 0 emitted
    const sideTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const sideEmitted: TrapBurstProjectileSpec[] = [];
    const sideLayout = getDungeonRoomLayout({
      biomeId: 'sizzling_volcano',
      layerIndex: 1,
      roomKind: 'treasure',
      exitSpecs: [],
    });
    updateActiveTraps([sideTrap], {
      dtSec: 0.1,
      layout: sideLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: false,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sideEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sideTrap.pendingBurst).toBe(false);
    updateActiveTraps([sideTrap], {
      dtSec: 0.6,
      layout: sideLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: false,
      hasActiveBoss: false,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => sideEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(sideEmitted).toHaveLength(0);

    // 2) Active Boss alive (hasActiveBoss === true) -> pendingBurst false & 0 emitted
    const bossTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const bossEmitted: TrapBurstProjectileSpec[] = [];
    updateActiveTraps([bossTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: true,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => bossEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(bossTrap.pendingBurst).toBe(false);
    updateActiveTraps([bossTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: true,
      currentEnemyProjectileCount: 0,
      emitTrapProjectile: (spec) => bossEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(bossEmitted).toHaveLength(0);

    // 3) Soft cap at exact limit -> pendingBurst false & 0 emitted
    const capTrap = createSampleTrap({
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    const fullCapEmitted: TrapBurstProjectileSpec[] = [];
    updateActiveTraps([capTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles,
      emitTrapProjectile: (spec) => fullCapEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(capTrap.pendingBurst).toBe(false);
    updateActiveTraps([capTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles,
      emitTrapProjectile: (spec) => fullCapEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(fullCapEmitted).toHaveLength(0);

    // 4) Soft cap partial quota (2 slots left) -> emits strictly 2 total
    const partialQuota = 2;
    const partialEmitted: TrapBurstProjectileSpec[] = [];
    const partialTrap = createSampleTrap({
      id: 'trap_cap_1',
      mechanic: 'lava_geyser',
      phase: 'cooldown',
      phaseTimerSec: 0.05,
      telegraphSec: 0.5,
    });
    updateActiveTraps([partialTrap], {
      dtSec: 0.1,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles - partialQuota,
      emitTrapProjectile: (spec) => partialEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(partialTrap.pendingBurst).toBe(true);
    updateActiveTraps([partialTrap], {
      dtSec: 0.6,
      layout: hubLayout,
      player: farPlayer,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: volcanoOrder,
      isHubRoom: true,
      hasActiveBoss: false,
      currentEnemyProjectileCount: spicy.trapBurstMaxRoomProjectiles - partialQuota,
      emitTrapProjectile: (spec) => partialEmitted.push(spec),
      callbacks,
      rng: () => 0.5,
      damagePlayer: () => false,
      applyPlayerTrapSlow: () => {},
    });
    expect(partialEmitted).toHaveLength(partialQuota);

    // 5) Live CombatSystem.stepCombat integration: hub emits via cooldown->telegraph->active, living Boss suppresses
    const stats = computeEffectiveStats({});
    const jungleHub = getDungeonRoomLayout({
      biomeId: 'juicy_jungle',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const combatHub = new CombatSystem();
    combatHub.setDifficulty('spicy');
    combatHub.syncPlayerStats(stats);
    const hubBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      x: 500,
      y: 500,
      phase: 'cooldown',
      phaseTimerSec: 0.01,
      telegraphSec: 0.02,
    });
    combatHub.traps.push(hubBulb);
    combatHub.stepCombat({
      dtSec: 0.016,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(hubBulb.phase).toBe('telegraph');
    expect(hubBulb.pendingBurst).toBe(true);

    combatHub.stepCombat({
      dtSec: 0.03,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(combatHub.enemyProjectiles).toHaveLength(spicy.trapBurstCountEarly);
    expect(combatHub.enemyProjectiles[0]?.damage).toBe(spicy.trapBurstDamage);

    // Same setup with an active living Boss suppresses trap burst
    const combatBoss = new CombatSystem();
    combatBoss.setDifficulty('spicy');
    combatBoss.syncPlayerStats(stats);
    const livingBoss = createSampleBoss('boss_mushroom_king');
    livingBoss.bossSkillPhase = 'idle';
    livingBoss.bossSkillTimerSec = 10;
    combatBoss.enemies.push(livingBoss);
    const bossBulb = createSampleTrap({
      mechanic: 'venom_bulb',
      x: 500,
      y: 500,
      phase: 'cooldown',
      phaseTimerSec: 0.01,
      telegraphSec: 0.02,
    });
    combatBoss.traps.push(bossBulb);
    combatBoss.stepCombat({
      dtSec: 0.016,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(bossBulb.pendingBurst).toBe(false);
    combatBoss.stepCombat({
      dtSec: 0.03,
      layout: jungleHub,
      player: farPlayer,
      stats,
      attackRequested: false,
      biomeId: 'juicy_jungle',
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'spicy',
      callbacks,
      rng: () => 0.5,
    });
    expect(combatBoss.enemyProjectiles).toHaveLength(0);
  });
});

describe('WYSIWYG Boss & Golden Elite Telegraph Contracts', () => {
  const normalizeAngleDiff = (a: number, b: number): number => {
    let diff = (a - b) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  };

  it('locks Golden Elite B1-B3 lunge telegraphKind and clips telegraphRangePx to walkable room bounds', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();
    const rawLungeDist = spicy.eliteLungeSpeed * spicy.eliteLungeDurationSec;

    // 1) Open floor: full unclipped lunge distance
    const openElite = createSampleMob({
      id: 'elite_open_lunge',
      isElite: true,
      x: 320,
      y: 300,
      moveSpeed: 0,
    });
    const openPlayer = createSamplePlayer({ x: 460, y: 300 });
    updateEnemiesAI({
      dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
      layout,
      player: openPlayer,
      enemies: [openElite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 2,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });

    expect(openElite.chargePhase).toBe('telegraph');
    expect(openElite.telegraphKind).toBe('lunge');
    expect(openElite.telegraphAngles).toHaveLength(1);
    expect(openElite.telegraphAngles?.[0]).toBeCloseTo(0, 5);
    expect(openElite.telegraphRangePx).toBeCloseTo(
      computeClippedLungeRangePx(
        openElite.x,
        openElite.y,
        openElite.radius,
        0,
        rawLungeDist,
        layout,
      ),
      5,
    );
    expect(openElite.telegraphRangePx).toBeCloseTo(rawLungeDist, 5);

    // Leaving telegraph into charging clears telegraph metadata (no ghost telegraph)
    updateEnemiesAI({
      dtSec: spicy.eliteLungeTelegraphSec + 0.05,
      layout,
      player: openPlayer,
      enemies: [openElite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 2,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });
    expect(openElite.chargePhase).toBe('charging');
    expect(openElite.telegraphKind).toBeUndefined();
    expect(openElite.telegraphRangePx).toBeUndefined();
    expect(openElite.telegraphAngles).toHaveLength(0);

    // 2) Near right walkable wall: telegraphRangePx is clipped strictly to boundary
    const maxWalkableX =
      Math.min(
        layout.width - layout.wallThickness,
        layout.walkableMaxX ?? layout.width - layout.wallThickness,
      ) - 24;
    const nearWallElite = createSampleMob({
      id: 'elite_wall_lunge',
      isElite: true,
      x: maxWalkableX - 42,
      y: 300,
      radius: 24,
      moveSpeed: 0,
    });
    const wallPlayer = createSamplePlayer({ x: maxWalkableX - 5, y: 300 });
    updateEnemiesAI({
      dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
      layout,
      player: wallPlayer,
      enemies: [nearWallElite],
      enemyProjectiles: [],
      enemyGrid: grid,
      godMode: false,
      difficultyConfig: spicy,
      biomeOrder: 1,
      callbacks,
      rng: () => 0.5,
      nextEntityId: (p) => p,
      damagePlayer: () => false,
      clampCircleInArena: () => {},
    });

    expect(nearWallElite.telegraphKind).toBe('lunge');
    expect(nearWallElite.telegraphRangePx).toBeCloseTo(42, 4);
    expect(nearWallElite.telegraphRangePx!).toBeLessThan(rawLungeDist);
  });

  it('locks Golden Elite B4-B5 (1 shot) and B6-B8 (3 shots) telegraphAngles matching fired velocity angles (< 1e-4)', () => {
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'candy_caverns',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const grid = new SpatialHash<EnemyEntity>(80);
    const callbacks = createNoopCombatCallbacks();

    const verifyEliteShot = (biomeOrder: number, expectedCount: number) => {
      const elite = createSampleMob({
        id: `elite_wysiwyg_b${biomeOrder}`,
        isElite: true,
        x: 300,
        y: 300,
        moveSpeed: 0,
      });
      const player = createSamplePlayer({ x: 460, y: 390 });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;

      // Enter telegraph
      updateEnemiesAI({
        dtSec: spicy.eliteInitialAttackDelaySec + 0.05,
        layout,
        player,
        enemies: [elite],
        enemyProjectiles: projectiles,
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => `${p}_${++seq}`,
        damagePlayer: () => false,
        clampCircleInArena: () => {},
      });

      expect(elite.chargePhase).toBe('telegraph');
      expect(elite.telegraphKind).toBe('fan');
      expect(elite.telegraphAngles).toHaveLength(expectedCount);
      const lockedSnapshot = [...(elite.telegraphAngles ?? [])];

      // Move player drastically during telegraph to prove angles stay locked WYSIWYG
      const movedPlayer = createSamplePlayer({ x: 120, y: 120 });
      updateEnemiesAI({
        dtSec: spicy.eliteShotTelegraphSec + 0.05,
        layout,
        player: movedPlayer,
        enemies: [elite],
        enemyProjectiles: projectiles,
        enemyGrid: grid,
        godMode: false,
        difficultyConfig: spicy,
        biomeOrder,
        callbacks,
        rng: () => 0.5,
        nextEntityId: (p) => `${p}_${++seq}`,
        damagePlayer: () => false,
        clampCircleInArena: () => {},
      });

      expect(projectiles).toHaveLength(expectedCount);
      for (let i = 0; i < expectedCount; i += 1) {
        const firedAngle = Math.atan2(projectiles[i]!.vy, projectiles[i]!.vx);
        expect(normalizeAngleDiff(firedAngle, lockedSnapshot[i]!)).toBeLessThan(1e-4);
      }
      expect(elite.telegraphKind).toBeUndefined();
      expect(elite.telegraphAngles).toHaveLength(0);
    };

    verifyEliteShot(4, 1);
    verifyEliteShot(5, 1);
    verifyEliteShot(6, 3);
    verifyEliteShot(8, 3);
  });

  it('locks Boss fan, ring, and lunge telegraphs 100% WYSIWYG across relaxed, spicy Phase 1, and spicy Phase 2', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const layout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 4,
      roomKind: 'hub',
      exitSpecs: [],
    });
    const callbacks = createNoopCombatCallbacks();

    const runBossCycle = (
      bossId:
        | 'boss_mushroom_king'
        | 'boss_kraken_chef'
        | 'boss_ember_wyrm'
        | 'boss_honey_queen'
        | 'boss_starlight_maitre',
      config: DungeonDifficultyConfig,
      enraged: boolean,
      skillIdx: number,
    ) => {
      const boss = createSampleBoss(bossId);
      boss.bossSkillPhase = 'idle';
      boss.bossSkillTimerSec = 0.01;
      boss.bossSkillCount = skillIdx;
      boss.bossEnraged = enraged;
      boss.hp = enraged ? Math.floor(boss.maxHp * config.bossPhase2HpThreshold) : boss.maxHp;

      const player = createSamplePlayer({ x: 540, y: 420 });
      const projectiles: EnemyProjectileEntity[] = [];
      let seq = 0;
      const fireRing = (
        b: EnemyEntity,
        c: number,
        speed: number,
        damage: number,
        color: string,
        startAngleRad: number,
      ) =>
        emitBossProjectileRing(
          projectiles,
          () => `bp_${++seq}`,
          b,
          c,
          speed,
          damage,
          color,
          startAngleRad,
        );
      const fireFan = (
        b: EnemyEntity,
        centerAngleRad: number,
        c: number,
        spreadRad: number,
        speed: number,
        damage: number,
        color: string,
      ) =>
        emitBossProjectileFan(
          projectiles,
          () => `bp_${++seq}`,
          b,
          centerAngleRad,
          c,
          spreadRad,
          speed,
          damage,
          color,
        );

      // Step idle -> telegraph
      stepBossAI({
        enemy: boss,
        dtSec: 0.05,
        layout,
        player,
        toPlayerX: player.x - boss.x,
        toPlayerY: player.y - boss.y,
        distToPlayer: Math.hypot(player.x - boss.x, player.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });

      expect(boss.bossSkillPhase).toBe('telegraph');
      const lockedKind = boss.telegraphKind;
      const lockedAngles = [...(boss.telegraphAngles ?? [])];
      expect(lockedAngles.length).toBeGreaterThan(0);

      // Step telegraph -> executing (move player away to prove WYSIWYG lock holds)
      const movedPlayer = createSamplePlayer({ x: 160, y: 160 });
      stepBossAI({
        enemy: boss,
        dtSec: (boss.telegraphDurationSec ?? 0.9) + 0.05,
        layout,
        player: movedPlayer,
        toPlayerX: movedPlayer.x - boss.x,
        toPlayerY: movedPlayer.y - boss.y,
        distToPlayer: Math.hypot(movedPlayer.x - boss.x, movedPlayer.y - boss.y),
        difficultyConfig: config,
        callbacks,
        damagePlayer: () => false,
        fireRing,
        fireFan,
      });

      expect(projectiles).toHaveLength(lockedAngles.length);
      for (let i = 0; i < lockedAngles.length; i += 1) {
        const firedAngle = Math.atan2(projectiles[i]!.vy, projectiles[i]!.vx);
        expect(normalizeAngleDiff(firedAngle, lockedAngles[i]!)).toBeLessThan(1e-4);
      }
      expect(boss.telegraphKind).toBeUndefined();
      expect(boss.telegraphAngles).toHaveLength(0);
      return { lockedKind, lockedAngles };
    };

    // Relaxed ring & fan parity (base counts)
    const relaxedSpore = runBossCycle('boss_mushroom_king', relaxed, false, 0);
    expect(relaxedSpore.lockedKind).toBe('ring');
    expect(relaxedSpore.lockedAngles).toHaveLength(6);

    const relaxedInk = runBossCycle('boss_kraken_chef', relaxed, false, 0);
    expect(relaxedInk.lockedKind).toBe('fan');
    expect(relaxedInk.lockedAngles).toHaveLength(3);

    // Spicy Phase 2 ring: scaled count + alternating bossPhase2AngleOffsetRad
    const p2RingOdd = runBossCycle('boss_mushroom_king', spicy, true, 0);
    const p2RingEven = runBossCycle('boss_mushroom_king', spicy, true, 1);
    expect(p2RingOdd.lockedAngles).toHaveLength(scaleBossProjectileCount(6, spicy, true));
    expect(normalizeAngleDiff(p2RingOdd.lockedAngles[0]!, p2RingEven.lockedAngles[0]!)).toBeCloseTo(
      spicy.bossPhase2AngleOffsetRad,
      4,
    );

    // Spicy Phase 2 fan (Flame Breath, base 5 -> scaled count + half alternating offset)
    const p2FanOdd = runBossCycle('boss_ember_wyrm', spicy, true, 0);
    const p2FanEven = runBossCycle('boss_ember_wyrm', spicy, true, 1);
    expect(p2FanOdd.lockedKind).toBe('fan');
    expect(p2FanOdd.lockedAngles).toHaveLength(scaleBossProjectileCount(5, spicy, true));
    expect(normalizeAngleDiff(p2FanOdd.lockedAngles[0]!, p2FanEven.lockedAngles[0]!)).toBeCloseTo(
      spicy.bossPhase2AngleOffsetRad * 0.5,
      4,
    );

    // Spicy Honey Barrage & Star Cross Beam ring parity
    const honeySpicy = runBossCycle('boss_honey_queen', spicy, true, 0);
    expect(honeySpicy.lockedKind).toBe('ring');
    expect(honeySpicy.lockedAngles).toHaveLength(scaleBossProjectileCount(6, spicy, true));

    const starSpicy = runBossCycle('boss_starlight_maitre', spicy, true, 0);
    expect(starSpicy.lockedKind).toBe('ring');
    expect(starSpicy.lockedAngles).toHaveLength(scaleBossProjectileCount(4, spicy, true));

    // Boss lunge telegraph clipping (Charge Slam near wall)
    const titan = createSampleBoss('boss_pineapple_titan');
    titan.bossSkillPhase = 'idle';
    titan.bossSkillTimerSec = 0.01;
    const maxWalkableX =
      Math.min(
        layout.width - layout.wallThickness,
        layout.walkableMaxX ?? layout.width - layout.wallThickness,
      ) - titan.radius;
    titan.x = maxWalkableX - 55;
    titan.y = 320;
    const titanPlayer = createSamplePlayer({ x: maxWalkableX - 5, y: 320 });
    stepBossAI({
      enemy: titan,
      dtSec: 0.05,
      layout,
      player: titanPlayer,
      toPlayerX: titanPlayer.x - titan.x,
      toPlayerY: titanPlayer.y - titan.y,
      distToPlayer: Math.hypot(titanPlayer.x - titan.x, titanPlayer.y - titan.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(titan.telegraphKind).toBe('lunge');
    expect(titan.telegraphAngles).toHaveLength(1);
    expect(titan.telegraphRangePx).toBeCloseTo(55, 4);
  });
});
