import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_PLAYER_HIT_IFRAMES_SEC, HP_PER_CHEF_HAT } from '@/config/constants';
import {
  BIOME_BOSSES_BY_ID,
  BIOMES_BY_ID,
  DAILY_FEATURED_WEAPON_MASTERY_MULT,
  DEFAULT_DUNGEON_DIFFICULTY,
  DUNGEON_DIFFICULTY_CONFIG,
  type DungeonDifficultyConfig,
  getDailyFeaturedWeaponId,
  getDifficultyConfig,
  resolveDungeonDifficulty,
  SKILL_TREE_NODES,
  WEAPON_MASTERY_BOSS_KILL_WEIGHT,
  WEAPONS,
} from '@/data';
import type { EnemyEntity, EnemyProjectileEntity } from '@/game/core/DungeonEntities';
import type { GameEngine } from '@/game/core/GameEngine';
import { getDungeonRoomLayout } from '@/game/core/SceneLayout';
import {
  emitBossProjectileFan,
  emitBossProjectileRing,
  scaleBossCooldown,
  scaleBossProjectileCount,
  stepBossAI,
} from '@/game/systems/BossPatternSystem';
import {
  CombatSystem,
  computeEffectiveHitIframes,
  PLAYER_IFRAMES_SEC,
} from '@/game/systems/CombatSystem';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import {
  applyDifficultyToTraps,
  scaleTrapForDifficulty,
  updateActiveTraps,
} from '@/game/systems/TrapSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import {
  createSampleBoss,
  createSamplePlayer,
  createSampleTrap,
  createSeededEngine,
} from './difficultyTestHelpers';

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
