import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC, HP_PER_CHEF_HAT } from '@/config/constants';
import { BIOME_BOSSES_BY_ID, getDifficultyConfig, NEUTRAL_BLESSING_MODIFIERS } from '@/data';
import type { ActiveTrapEntity, EnemyEntity } from '@/game/core/DungeonEntities';
import { getDungeonLayout, type SceneLayout } from '@/game/core/SceneLayout';
import { getActiveBossDifficulty } from '@/game/systems/BossPatternSystem';
import { CombatSystem, type RogueliteCombatContext } from '@/game/systems/CombatSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { computeEffectiveStats } from '@/game/systems/ProgressionSystem';
import {
  ROLLING_PIN_MAX_BOUNCES,
  SignatureSkillSystem,
  type SignatureStepHost,
} from '@/game/systems/SignatureSkillSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

function createPlayer(overrides: Partial<PlayerSpatialState> = {}): PlayerSpatialState {
  return {
    x: 640,
    y: 360,
    vx: 0,
    vy: 0,
    radius: 18,
    aimAngleRad: 0,
    mouseWorldX: 740,
    mouseWorldY: 360,
    isMoving: false,
    ...overrides,
  };
}

function createEnemy(overrides: Partial<EnemyEntity> = {}): EnemyEntity {
  return {
    id: 'enemy_1',
    defId: 'mushroom',
    x: 680,
    y: 360,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: 16,
    hp: 30,
    maxHp: 30,
    contactDamage: 0,
    moveSpeed: 0,
    hitFlashTimerSec: 0,
    aiTimerSec: 0,
    spawnedChildrenCount: 0,
    chargePhase: 'idle',
    chargeDirX: 0,
    chargeDirY: 0,
    ...overrides,
  };
}

function createBossEnemy(overrides: Partial<EnemyEntity> = {}): EnemyEntity {
  const def = BIOME_BOSSES_BY_ID.get('boss_mushroom_king')!;
  return createEnemy({
    id: 'boss_1',
    defId: 'mushroom',
    isBoss: true,
    bossId: def.id,
    bossNameZh: def.nameZh,
    bossSkillPhase: 'idle',
    bossSkillTimerSec: 0.4,
    bossSkillCount: 0,
    radius: def.radius,
    hp: 20,
    maxHp: 500,
    contactDamage: 0,
    moveSpeed: def.moveSpeed,
    ...overrides,
  });
}

function createRogueliteCtx(
  overrides: Partial<RogueliteCombatContext> = {},
): RogueliteCombatContext {
  return {
    combatStyle: 'melee',
    stageIndex: 1,
    damageTakenMult: 1,
    dodgePct: 0,
    lifestealPct: 0,
    enemyBulletSpeedMult: 1,
    enemyDamageMult: 1,
    activeEffects: new Set<string>(),
    onEnemyKilledSpawnDrop: () => {},
    onRogueliteLootPicked: () => {},
    ...overrides,
  };
}

describe('Combat & SignatureSkill Round-2 Audit Regression Suite', () => {
  it('1. [P0] Spinning Spatulas safely handles chain-splash multi-kills without out-of-bounds TypeError and hits each enemy once', () => {
    const sig = new SignatureSkillSystem();
    const layout = getDungeonLayout('fungal_foyer', 1);
    const player = createPlayer({ x: 640, y: 360 });
    const stats = computeEffectiveStats({ top_sig_spinning_spatulas: 1 });

    // Compute exact orbit coordinates of the first spatula after a single tick
    const spatulasPreview = sig.getOrbitingSpatulas(
      player.x,
      player.y,
      stats.unlockedSignatureSkills,
      0,
      0,
    );
    const sp0 = spatulasPreview[0]!;

    // 5 enemies overlapping the first spatula; the last enemy (index 4) dies & chain-kills indices 2 & 3
    const enemies: EnemyEntity[] = [
      createEnemy({ id: 'e0', x: sp0.x, y: sp0.y, hp: 50, maxHp: 50 }),
      createEnemy({ id: 'e1', x: sp0.x, y: sp0.y, hp: 50, maxHp: 50 }),
      createEnemy({ id: 'e2', x: sp0.x, y: sp0.y, hp: 1, maxHp: 1 }),
      createEnemy({ id: 'e3', x: sp0.x, y: sp0.y, hp: 1, maxHp: 1 }),
      createEnemy({ id: 'e4', x: sp0.x, y: sp0.y, hp: 1, maxHp: 1 }),
    ];

    const hitCounts = new Map<string, number>();
    const host: SignatureStepHost = {
      enemies,
      chests: [],
      slashEffects: [],
      playerDamage: 20,
      playerAttackRange: 90,
      hitFlashEnabled: false,
      activeBlessings: NEUTRAL_BLESSING_MODIFIERS,
      nextEntityId: (p) => `${p}_1`,
      damageChest: () => false,
      damageEnemy: ({ enemyIndex }) => {
        const target = enemies[enemyIndex];
        if (!target) {
          throw new Error(`Invalid enemyIndex ${enemyIndex} for length ${enemies.length}`);
        }
        hitCounts.set(target.id, (hitCounts.get(target.id) ?? 0) + 1);
        if (target.id === 'e4') {
          // Simulate e4 dying and chain-splash removing e3 and e2 (array shrinks by 3)
          enemies.splice(enemyIndex, 1);
          for (const chainId of ['e3', 'e2']) {
            const cIdx = enemies.findIndex((e) => e.id === chainId);
            if (cIdx >= 0) {
              enemies.splice(cIdx, 1);
            }
          }
        }
      },
    };

    expect(() =>
      sig.update({
        dtSec: 0.001,
        layout,
        player,
        biomeId: 'fungal_foyer',
        stats,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
        host,
      }),
    ).not.toThrow();

    // e4 was killed first (chain-killing e2 & e3), while surviving e0 & e1 were each hit exactly once
    expect(hitCounts.get('e4')).toBe(1);
    expect(hitCounts.get('e3') ?? 0).toBe(0);
    expect(hitCounts.get('e2') ?? 0).toBe(0);
    expect(hitCounts.get('e1')).toBe(1);
    expect(hitCounts.get('e0')).toBe(1);
    expect(enemies.map((e) => e.id)).toEqual(['e0', 'e1']);

    // Also verify end-to-end inside real CombatSystem with 100% splash blessing
    const combat = new CombatSystem();
    combat.syncPlayerStats(stats);
    const liveSp = combat.getOrbitingSpatulas(
      player.x,
      player.y,
      stats.unlockedSignatureSkills,
      0,
      0,
    )[0]!;
    for (let i = 0; i < 5; i += 1) {
      combat.enemies.push(
        createEnemy({
          id: `live_${i}`,
          x: liveSp.x,
          y: liveSp.y,
          hp: i >= 2 ? 1 : 200,
          maxHp: i >= 2 ? 1 : 200,
        }),
      );
    }
    const defeatedIds: string[] = [];
    expect(() =>
      combat.stepCombat({
        dtSec: 0.001,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        blessings: {
          ...NEUTRAL_BLESSING_MODIFIERS,
          splashChance: 1,
          splashRatio: 1,
          splashRadiusMult: 2,
        },
        callbacks: createNoopCombatCallbacks({
          onEnemyDefeated: (_defId, meta) => {
            if (meta?.enemyId) defeatedIds.push(meta.enemyId);
          },
        }),
        rng: () => 0.1,
      }),
    ).not.toThrow();

    // Every defeated enemy settled at most once
    expect(new Set(defeatedIds).size).toBe(defeatedIds.length);
    expect(defeatedIds).toContain('live_4');
    expect(combat.enemies.map((e) => e.id).sort()).toEqual(['live_0', 'live_1']);
  });

  it('2. [P1] Roguelite gold/xp loot drops never enter mainline onLootPicked with or without rogueliteCtx', () => {
    const layout = getDungeonLayout('fungal_foyer', 1);
    const player = createPlayer({ x: 640, y: 360 });
    const stats = computeEffectiveStats({});

    // Case A: WITH rogueliteCtx across collectAllRemainingLoot, updateLootDrops, and magnet_brazier
    const combatWithCtx = new CombatSystem();
    combatWithCtx.syncPlayerStats(stats);
    const onLootPickedWithCtx = vi.fn();
    const onRoguelitePicked = vi.fn();
    combatWithCtx.setRogueliteContext(
      createRogueliteCtx({ onRogueliteLootPicked: onRoguelitePicked }),
    );

    // 1) collectAllRemainingLoot
    combatWithCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x + 120,
      y: player.y,
      gold: 15,
      xp: 8,
      rng: () => 0.25,
    });
    combatWithCtx.collectAllRemainingLoot(onLootPickedWithCtx);
    expect(onLootPickedWithCtx).not.toHaveBeenCalled();
    expect(onRoguelitePicked).toHaveBeenCalledTimes(1);
    expect(onRoguelitePicked).toHaveBeenLastCalledWith(
      15,
      8,
      expect.any(Number),
      expect.any(Number),
    );
    expect(combatWithCtx.lootDrops).toHaveLength(0);

    // 2) updateLootDrops pickup via stepCombat
    const dropPickup = combatWithCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x,
      y: player.y,
      gold: 20,
      xp: 12,
      rng: () => 0.5,
    });
    dropPickup.vx = 0;
    dropPickup.vy = 0;
    dropPickup.ageSec = 1;
    combatWithCtx.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: false,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks({ onLootPicked: onLootPickedWithCtx }),
      rng: () => 0.5,
    });
    expect(onLootPickedWithCtx).not.toHaveBeenCalled();
    expect(onRoguelitePicked).toHaveBeenCalledTimes(2);
    expect(combatWithCtx.lootDrops).toHaveLength(0);

    // 3) magnet_brazier curio smash
    combatWithCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x + 250,
      y: player.y,
      gold: 9,
      xp: 4,
      rng: () => 0.5,
    });
    combatWithCtx.curios.push({
      id: 'curio_magnet_1',
      kind: 'magnet_brazier',
      x: player.x + 30,
      y: player.y,
      radius: 18,
      hp: 1,
      maxHp: 1,
      hitFlashTimerSec: 0,
      opened: false,
    });
    combatWithCtx.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: true,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: true,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks({ onLootPicked: onLootPickedWithCtx }),
      rng: () => 0.5,
    });
    expect(onLootPickedWithCtx).not.toHaveBeenCalled();
    expect(onRoguelitePicked).toHaveBeenCalledTimes(3);
    expect(combatWithCtx.lootDrops).toHaveLength(0);

    // Case B: WITHOUT rogueliteCtx (null) — must safely discard and NEVER call onLootPicked
    const combatNoCtx = new CombatSystem();
    combatNoCtx.syncPlayerStats(stats);
    combatNoCtx.setRogueliteContext(null);
    const onLootPickedNoCtx = vi.fn();

    // 1) collectAllRemainingLoot with null ctx
    combatNoCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x + 80,
      y: player.y,
      gold: 10,
      xp: 5,
      rng: () => 0.5,
    });
    const collected = combatNoCtx.collectAllRemainingLoot(onLootPickedNoCtx);
    expect(collected).toBe(0);
    expect(onLootPickedNoCtx).not.toHaveBeenCalled();
    expect(combatNoCtx.lootDrops).toHaveLength(0);

    // 2) updateLootDrops with null ctx
    const orphanDrop = combatNoCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x,
      y: player.y,
      gold: 10,
      xp: 5,
      rng: () => 0.5,
    });
    orphanDrop.vx = 0;
    orphanDrop.vy = 0;
    orphanDrop.ageSec = 1;
    combatNoCtx.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: false,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks({ onLootPicked: onLootPickedNoCtx }),
      rng: () => 0.5,
    });
    expect(onLootPickedNoCtx).not.toHaveBeenCalled();
    expect(combatNoCtx.lootDrops).toHaveLength(0);

    // 3) magnet_brazier with null ctx
    combatNoCtx.spawnRogueliteLootDrop({
      ingredientId: 'mushroom',
      x: player.x + 250,
      y: player.y,
      gold: 12,
      xp: 6,
      rng: () => 0.5,
    });
    combatNoCtx.curios.push({
      id: 'curio_magnet_2',
      kind: 'magnet_brazier',
      x: player.x + 30,
      y: player.y,
      radius: 18,
      hp: 1,
      maxHp: 1,
      hitFlashTimerSec: 0,
      opened: false,
    });
    combatNoCtx.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: true,
      biomeId: 'fungal_foyer',
      godMode: true,
      oneHitKill: true,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks({ onLootPicked: onLootPickedNoCtx }),
      rng: () => 0.5,
    });
    expect(onLootPickedNoCtx).not.toHaveBeenCalled();
    expect(combatNoCtx.lootDrops).toHaveLength(0);
  });

  it('3. [P1] Boss death and clearAllEnemies remove Boss projectiles while keeping non-Boss projectiles intact', () => {
    const layout = getDungeonLayout('fungal_foyer', 4);
    const player = createPlayer({ x: 500, y: 360, aimAngleRad: 0 });
    const stats = computeEffectiveStats({});

    // Case A: Boss defeated in combat clears Boss projectiles so player in flight path takes 0 damage
    const combat = new CombatSystem();
    combat.syncPlayerStats(stats);
    const boss = createBossEnemy({ x: 550, y: 360, hp: 10 });
    combat.enemies.push(boss);
    combat.enemyProjectiles.push(
      {
        id: 'boss_proj_1',
        x: player.x + 40,
        y: player.y,
        vx: -260,
        vy: 0,
        radius: 10,
        damage: HP_PER_CHEF_HAT,
        color: '#ef4444',
        remainingSec: 3,
        isBossProjectile: true,
      },
      {
        id: 'trap_proj_1',
        x: 200,
        y: 200,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: HP_PER_CHEF_HAT,
        color: '#84cc16',
        remainingSec: 3,
      },
    );

    const hpBefore = combat.playerHealth.current;
    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player,
      stats,
      attackRequested: true,
      biomeId: 'fungal_foyer',
      godMode: false,
      oneHitKill: true,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks(),
      rng: () => 0.5,
    });

    expect(combat.enemies.some((e) => e.isBoss)).toBe(false);
    expect(combat.enemyProjectiles.some((p) => p.isBossProjectile)).toBe(false);
    expect(combat.enemyProjectiles.map((p) => p.id)).toEqual(['trap_proj_1']);

    // Advance several frames while player stays on the former Boss projectile trajectory
    for (let f = 0; f < 15; f += 1) {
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
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
      });
    }
    expect(combat.playerHealth.current).toBe(hpBefore);

    // Case B: clearAllEnemies also purges Boss projectiles while preserving non-Boss projectiles
    const combatClear = new CombatSystem();
    combatClear.syncPlayerStats(stats);
    combatClear.enemies.push(createBossEnemy({ x: 600, y: 360 }));
    combatClear.enemyProjectiles.push(
      {
        id: 'boss_proj_clear',
        x: 560,
        y: 360,
        vx: -200,
        vy: 0,
        radius: 10,
        damage: HP_PER_CHEF_HAT,
        color: '#ef4444',
        remainingSec: 3,
        isBossProjectile: true,
      },
      {
        id: 'non_boss_proj',
        x: 220,
        y: 220,
        vx: 0,
        vy: 0,
        radius: 8,
        damage: HP_PER_CHEF_HAT,
        color: '#facc15',
        remainingSec: 3,
      },
    );
    combatClear.clearAllEnemies({
      biomeId: 'fungal_foyer',
      callbacks: createNoopCombatCallbacks(),
      rng: () => 0.5,
    });
    expect(combatClear.enemyProjectiles.some((p) => p.isBossProjectile)).toBe(false);
    expect(combatClear.enemyProjectiles.map((p) => p.id)).toEqual(['non_boss_proj']);
  });

  it('4. [P1] stepCombat sanitizes NaN, negative, and huge dtSec spikes without locking Boss, Trap, or SignatureSkill state machines', () => {
    const layout = getDungeonLayout('fungal_foyer', 4);
    const player = createPlayer({ x: 300, y: 360 });
    const stats = computeEffectiveStats({ top_sig_rolling_pin: 1 });
    const combat = new CombatSystem();
    combat.setDifficulty('spicy');
    combat.syncPlayerStats(stats);

    const boss = createBossEnemy({
      x: 780,
      y: 360,
      hp: 500,
      maxHp: 500,
      bossSkillPhase: 'idle',
      bossSkillTimerSec: 0.6,
    });
    combat.enemies.push(boss);

    const trap: ActiveTrapEntity = {
      id: 'trap_dt_test',
      mechanic: 'venom_bulb',
      x: 900,
      y: 520,
      vx: 0,
      vy: 0,
      dirX: 1,
      dirY: 0,
      length: 0,
      radius: 40,
      halfWidth: 40,
      color: '#84cc16',
      phase: 'cooldown',
      phaseTimerSec: 0.5,
      intervalSec: 3.0,
      telegraphSec: 0.6,
      activeSec: 0.4,
      damage: HP_PER_CHEF_HAT,
      hasFiredBurst: false,
    };
    combat.traps.push(trap);

    const getPinCd = () =>
      combat.getSignatureCooldownRatios(
        stats.unlockedSignatureSkills,
        stats.signatureCooldownMult,
        stats.rollingTurboLevel,
      ).rolling_pin;

    const step = (dtSec: number) =>
      combat.stepCombat({
        dtSec,
        layout,
        player,
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        difficulty: 'spicy',
        callbacks: createNoopCombatCallbacks(),
        rng: () => 0.5,
      });

    // Poison attempts: NaN, negative, and +Infinity must be ignored cleanly
    const bossTimerBefore = boss.bossSkillTimerSec;
    const trapTimerBefore = trap.phaseTimerSec;
    const pinCdBefore = getPinCd();

    step(Number.NaN);
    step(-0.5);
    step(Number.POSITIVE_INFINITY);
    step(Number.NEGATIVE_INFINITY);

    expect(boss.bossSkillTimerSec).toBe(bossTimerBefore);
    expect(trap.phaseTimerSec).toBe(trapTimerBefore);
    expect(getPinCd()).toBe(pinCdBefore);

    // Large dt spike (1.0s): advances cleanly in clamped sub-steps with all state remaining finite
    step(1.0);
    expect(Number.isFinite(boss.x)).toBe(true);
    expect(Number.isFinite(boss.y)).toBe(true);
    expect(Number.isFinite(boss.bossSkillTimerSec ?? 0)).toBe(true);
    expect(Number.isFinite(trap.phaseTimerSec)).toBe(true);
    expect(Number.isFinite(getPinCd())).toBe(true);

    // Subsequent normal frames continue advancing Boss, Trap, and Signature cooldowns
    const bossPhaseSnapshot = boss.bossSkillPhase;
    const bossTimerSnapshot = boss.bossSkillTimerSec ?? 0;
    const trapPhaseSnapshot = trap.phase;
    const trapTimerSnapshot = trap.phaseTimerSec;
    const pinCdSnapshot = getPinCd();

    for (let i = 0; i < 6; i += 1) {
      step(FIXED_TIMESTEP_SEC);
    }

    expect(Number.isFinite(boss.x)).toBe(true);
    expect(Number.isFinite(boss.y)).toBe(true);
    expect(Number.isFinite(boss.bossSkillTimerSec ?? 0)).toBe(true);
    expect(Number.isFinite(trap.phaseTimerSec)).toBe(true);
    expect(Number.isFinite(getPinCd())).toBe(true);

    const bossProgressed =
      boss.bossSkillPhase !== bossPhaseSnapshot ||
      (boss.bossSkillTimerSec ?? 0) !== bossTimerSnapshot;
    const trapProgressed =
      trap.phase !== trapPhaseSnapshot || trap.phaseTimerSec !== trapTimerSnapshot;
    const skillProgressed = getPinCd() !== pinCdSnapshot || combat.rollingPins.length > 0;

    expect(bossProgressed).toBe(true);
    expect(trapProgressed).toBe(true);
    expect(skillProgressed).toBe(true);
  });

  it('5. [P2] Rolling Pin wedged in a corner/obstacle crevice caps bounces, hit SFX, hit resets, and uses actual displacement', () => {
    const sig = new SignatureSkillSystem();
    const baseLayout = getDungeonLayout('fungal_foyer', 1);
    const minX = baseLayout.walkableMinX ?? baseLayout.wallThickness;
    const minY = baseLayout.walkableMinY ?? baseLayout.wallThickness;

    // Create a tight corner trap: solid pillar right next to top-left corner
    const cornerLayout: SceneLayout = {
      ...baseLayout,
      obstacles: [
        {
          id: 'corner_blocker',
          x: minX + 22,
          y: minY,
          width: 48,
          height: 60,
          fillColor: '#475569',
          strokeColor: '#1e293b',
          solid: true,
        },
        {
          id: 'corner_floor_blocker',
          x: minX,
          y: minY + 22,
          width: 70,
          height: 48,
          fillColor: '#475569',
          strokeColor: '#1e293b',
          solid: true,
        },
      ],
    };

    const player = createPlayer({ x: 640, y: 360 });
    const stats = computeEffectiveStats({}); // no unlocked skills so no new pins spawn during stepping
    const trappedEnemy = createEnemy({
      id: 'corner_dummy',
      x: minX + 18,
      y: minY + 18,
      hp: 99999,
      maxHp: 99999,
    });

    const initialDamage = 100;
    sig.rollingPins.push({
      id: 'pin_corner_test',
      x: minX + 18,
      y: minY + 18,
      vx: -360,
      vy: -360,
      angleRad: -Math.PI * 0.75,
      halfWidth: 28,
      damage: initialDamage,
      traveledDist: 0,
      maxDist: 10000,
      hitEnemyIds: new Set(),
      bounceCooldownSec: 0,
      bounceCount: 0,
    });

    let hitSfxCount = 0;
    let enemyHitCount = 0;
    let firstBounceDamage: number | null = null;
    const host: SignatureStepHost = {
      enemies: [trappedEnemy],
      chests: [],
      slashEffects: [],
      playerDamage: 20,
      playerAttackRange: 90,
      hitFlashEnabled: false,
      activeBlessings: NEUTRAL_BLESSING_MODIFIERS,
      nextEntityId: (p) => `${p}_1`,
      damageChest: () => false,
      damageEnemy: ({ damage }) => {
        enemyHitCount += 1;
        if (firstBounceDamage === null) {
          firstBounceDamage = damage;
        }
      },
    };

    const callbacks = createNoopCombatCallbacks({
      onPlaySfx: (kind) => {
        if (kind === 'hit') hitSfxCount += 1;
      },
    });

    const totalFrames = 60; // 1.0 second at 60fps
    const idealTotalDist = Math.hypot(360, 360) * (totalFrames * FIXED_TIMESTEP_SEC);
    for (let f = 0; f < totalFrames; f += 1) {
      sig.update({
        dtSec: FIXED_TIMESTEP_SEC,
        layout: cornerLayout,
        player,
        biomeId: 'fungal_foyer',
        stats,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks,
        rng: () => 0.5,
        host,
      });
    }

    // First valid bounce preserves 0.65 damage decay semantics
    expect(firstBounceDamage).toBe(Math.round(initialDamage * 0.65));
    // Bounce SFX and enemy hit resets are strictly rate-limited & capped (not 60/sec)
    expect(hitSfxCount).toBeGreaterThanOrEqual(1);
    expect(hitSfxCount).toBeLessThanOrEqual(ROLLING_PIN_MAX_BOUNCES);
    expect(enemyHitCount).toBeLessThanOrEqual(ROLLING_PIN_MAX_BOUNCES);

    // Also verify traveledDist accumulates clamped actual movement rather than unclamped ideal displacement
    const sigDist = new SignatureSkillSystem();
    sigDist.rollingPins.push({
      id: 'pin_dist_test',
      x: minX + 18,
      y: minY + 18,
      vx: -360,
      vy: 0,
      angleRad: Math.PI,
      halfWidth: 28,
      damage: 100,
      traveledDist: 0,
      maxDist: 10000,
      hitEnemyIds: new Set(),
      bounceCooldownSec: 0,
      bounceCount: 0,
    });
    sigDist.update({
      dtSec: FIXED_TIMESTEP_SEC,
      layout: cornerLayout,
      player,
      biomeId: 'fungal_foyer',
      stats,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCombatCallbacks(),
      rng: () => 0.5,
      host: { ...host, enemies: [] },
    });
    expect(sigDist.rollingPins[0]!.traveledDist).toBeLessThan(idealTotalDist / totalFrames);
    expect(sigDist.rollingPins[0]!.traveledDist).toBeCloseTo(0, 5);
  });

  it('6. [P2] Melon Boar does not self-damage when a splash kill removes a lower-index enemy before bowling check', () => {
    const combat = new CombatSystem();
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    const player = createPlayer({ x: 580, y: 360, aimAngleRad: 0 });
    // Index 0: weak mob behind/near boar that dies to splash (splicing index 0 shifts boar from index 1 -> 0)
    const weakMob = createEnemy({
      id: 'weak_low_idx',
      defId: 'mushroom',
      x: 650,
      y: 390,
      hp: 1,
      maxHp: 1,
    });
    // Index 1: Melon Boar right in front of the player that survives the primary hit
    const melonBoar = createEnemy({
      id: 'boar_idx_1',
      defId: 'melon_boar',
      x: 640,
      y: 360,
      hp: 200,
      maxHp: 200,
    });
    combat.enemies.push(weakMob, melonBoar);

    // Hit ONLY the melon boar via applyRogueliteDamageToEnemy (or sweep with weak mob outside cone)
    // Place weakMob slightly behind player so sweep hits ONLY melonBoar, while splash reaches weakMob!
    weakMob.x = 610;
    weakMob.y = 410;
    // Aim strictly east (0 rad) with boar directly ahead at (640, 360) and weakMob outside forward cone if needed;
    // using direct single-target hit guarantees exact single primary hit on index 1.
    const primaryDamage = 20;
    combat.setActiveBlessings({
      ...NEUTRAL_BLESSING_MODIFIERS,
      splashChance: 1,
      splashRatio: 1,
      splashRadiusMult: 2,
    });

    combat.applyRogueliteDamageToEnemy({
      enemyIndex: 1,
      damage: primaryDamage,
      sourceX: player.x,
      sourceY: player.y,
      knockSpeed: 100,
      biomeId: 'juicy_jungle',
      skipCritRoll: true,
      callbacks: createNoopCombatCallbacks(),
      rng: () => 0.1,
    });

    // weakMob at index 0 was killed by splash, shifting melonBoar to index 0
    expect(combat.enemies.map((e) => e.id)).toEqual(['boar_idx_1']);
    // Melon Boar must ONLY take the single primaryDamage (no self-bowling secondary damage!)
    expect(melonBoar.hp).toBe(200 - primaryDamage);
  });

  it('7. [P2] setRogueliteContext resets stale difficultyConfigOverride and synchronizes active Boss difficulty', () => {
    const combat = new CombatSystem();
    combat.setDifficulty('relaxed');
    const relaxed = getDifficultyConfig('relaxed');
    const spicy = getDifficultyConfig('spicy');
    const customOverride = {
      ...spicy,
      bossCooldownMult: 0.77,
    };

    expect(combat.getActiveDifficultyConfig()).toEqual(relaxed);
    expect(getActiveBossDifficulty()).toEqual(relaxed);

    // Switch to context WITH override -> both combat difficultyConfig and active Boss difficulty adopt override
    combat.setRogueliteContext(createRogueliteCtx({ difficultyConfigOverride: customOverride }));
    expect(combat.getActiveDifficultyConfig()).toBe(customOverride);
    expect(getActiveBossDifficulty()).toBe(customOverride);

    // Switch to non-null context WITHOUT override -> must revert to default difficulty (NOT stale customOverride)
    combat.setRogueliteContext(createRogueliteCtx({ difficultyConfigOverride: undefined }));
    expect(combat.getActiveDifficultyConfig()).toEqual(relaxed);
    expect(getActiveBossDifficulty()).toEqual(relaxed);

    // Re-apply override, then clear to null -> must also revert both to default difficulty
    combat.setRogueliteContext(createRogueliteCtx({ difficultyConfigOverride: customOverride }));
    expect(getActiveBossDifficulty()).toBe(customOverride);
    combat.setRogueliteContext(null);
    expect(combat.getActiveDifficultyConfig()).toEqual(relaxed);
    expect(getActiveBossDifficulty()).toEqual(relaxed);
  });
});
