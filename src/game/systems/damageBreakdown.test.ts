import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import {
  type AggregatedBlessingModifiers,
  type BiomeId,
  ENEMIES_BY_ID,
  NEUTRAL_BLESSING_MODIFIERS,
} from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { getDungeonLayout } from '@/game/core/SceneLayout';
import { createMemoryStorage } from '@/test/testHelpers';
import { type CombatStepCallbacks, CombatSystem } from './CombatSystem';
import { computeEffectiveStats } from './ProgressionSystem';

function createNoopCallbacks(): CombatStepCallbacks {
  return {
    onLootPicked: () => {},
    onEnemyDefeated: () => {},
    onFloatingText: () => {},
    onSpawnerEmitChild: () => {},
    onSignatureTriggered: () => {},
    onHitStop: () => {},
    onPlaySfx: () => {},
    onCameraShake: () => {},
    onChestOpened: () => {},
    onScrollCollected: () => {},
    onSpiceBagCollected: () => {},
  };
}

function makeEnemy(
  id: string,
  defId: string,
  x: number,
  y: number,
  overrides: Partial<EnemyEntity> = {},
): EnemyEntity {
  const def = ENEMIES_BY_ID.get(defId);
  const maxHp = overrides.maxHp ?? def?.maxHp ?? 40;
  return {
    id,
    defId,
    x,
    y,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: def?.radius ?? 17,
    hp: overrides.hp ?? maxHp,
    maxHp,
    contactDamage: 0,
    moveSpeed: 0,
    hitFlashTimerSec: 0,
    aiTimerSec: 99,
    spawnedChildrenCount: 0,
    chargePhase: 'idle',
    chargeDirX: 0,
    chargeDirY: 1,
    spawnAgeSec: 1,
    ...overrides,
  };
}

function makePlayer(x: number, y: number, aimAngleRad = 0) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 16,
    aimAngleRad,
    mouseWorldX: x + Math.cos(aimAngleRad) * 100,
    mouseWorldY: y + Math.sin(aimAngleRad) * 100,
    isMoving: false,
  };
}

describe('Session 2A: Per-Run Damage Breakdown Telemetry', () => {
  it('starts at zero and resets cleanly via resetDamageBreakdown and resetRun', () => {
    const combat = new CombatSystem();
    expect(combat.getDamageBreakdown()).toEqual({
      basic: 0,
      signature: 0,
      blessing: 0,
      other: 0,
      total: 0,
    });

    const layout = getDungeonLayout('fungal_foyer');
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);
    combat.enemies.push(makeEnemy('e1', 'tomato', 340, 300, { hp: 40, maxHp: 40 }));

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'fungal_foyer',
      stats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.5,
    });

    const afterHit = combat.getDamageBreakdown();
    expect(afterHit.basic).toBeGreaterThan(0);
    expect(afterHit.total).toBe(afterHit.basic);

    // clearLayerEntities must preserve accumulated damage across layers
    combat.clearLayerEntities();
    expect(combat.getDamageBreakdown()).toEqual(afterHit);

    // resetDamageBreakdown zeroes all buckets without mutating previous readout
    combat.resetDamageBreakdown();
    expect(combat.getDamageBreakdown()).toEqual({
      basic: 0,
      signature: 0,
      blessing: 0,
      other: 0,
      total: 0,
    });
    expect(afterHit.basic).toBeGreaterThan(0);
  });

  it('tracks primary weapon melee, overkill clamping, and post-mitigation Clam Snapper shell damage in basic', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('seafood_sewers');
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    // 1. Overkill clamping: enemy has only 4 HP left, player deals >= 10 -> recorded damage is strictly 4
    combat.enemies.push(makeEnemy('low_hp', 'mushroom', 340, 300, { hp: 4, maxHp: 20 }));
    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'seafood_sewers',
      stats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.5,
    });
    expect(combat.getDamageBreakdown()).toEqual({
      basic: 4,
      signature: 0,
      blessing: 0,
      other: 0,
      total: 4,
    });

    // 2. Post-mitigation Clam Snapper closed shell (0.65x reduction)
    combat.resetDamageBreakdown();
    combat.playerCombat.cooldownRemainingSec = 0;
    const expectedMitigated = Math.max(1, Math.round(combat.playerCombat.damage * 0.65));
    combat.enemies.push(
      makeEnemy('clam', 'clam_snapper', 340, 300, {
        hp: 200,
        maxHp: 200,
        shellClosed: true,
      }),
    );
    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'seafood_sewers',
      stats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.5,
    });

    const clamBreakdown = combat.getDamageBreakdown();
    expect(clamBreakdown.basic).toBe(expectedMitigated);
    expect(clamBreakdown.total).toBe(expectedMitigated);
  });

  it('tracks weapon every-Nth-swing proc (Twin Whisks cyclone) under basic', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('fungal_foyer');
    const stats = computeEffectiveStats({});
    combat.setEquippedWeapon('twin_whisks');
    combat.syncPlayerStats(stats);

    // Place a tanky enemy BEHIND the player so normal east-facing swings miss,
    // and only the 4th-swing 360° Twin Whisks cyclone proc hits it.
    const behind = makeEnemy('behind', 'tomato', 255, 300, { hp: 500, maxHp: 500 });
    combat.enemies.push(behind);

    for (let swing = 1; swing <= 4; swing += 1) {
      combat.playerCombat.cooldownRemainingSec = 0;
      combat.stepCombat({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        player: makePlayer(300, 300, 0),
        biomeId: 'fungal_foyer',
        stats,
        attackRequested: true,
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: createNoopCallbacks(),
        rng: () => 0.5,
      });
    }

    const hpLost = 500 - behind.hp;
    expect(hpLost).toBeGreaterThan(0);
    const bd = combat.getDamageBreakdown();
    expect(bd.basic).toBe(hpLost);
    expect(bd.signature).toBe(0);
    expect(bd.blessing).toBe(0);
    expect(bd.other).toBe(0);
    expect(bd.total).toBe(hpLost);
  });

  it('tracks signature skills in signature and Grand Blade / Ember Splash procs in blessing', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('fungal_foyer');

    // Part A: Signature skills (Chain Lightning + Spinning Spatulas) with attackRequested=false
    const sigStats = computeEffectiveStats({
      top_sig_chain_lightning: 1,
      top_sig_spinning_spatulas: 1,
    });
    combat.syncPlayerStats(sigStats);

    const target = makeEnemy('sig_target', 'tomato', 345, 300, { hp: 1000, maxHp: 1000 });
    combat.enemies.push(target);

    for (let i = 0; i < 120; i += 1) {
      combat.stepCombat({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        player: makePlayer(300, 300, 0),
        biomeId: 'fungal_foyer',
        stats: sigStats,
        attackRequested: false,
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: createNoopCallbacks(),
        rng: () => 0.5,
      });
    }

    const sigHpLost = 1000 - target.hp;
    expect(sigHpLost).toBeGreaterThan(0);
    const sigBd = combat.getDamageBreakdown();
    expect(sigBd.signature).toBe(sigHpLost);
    expect(sigBd.basic).toBe(0);
    expect(sigBd.blessing).toBe(0);
    expect(sigBd.other).toBe(0);
    expect(sigBd.total).toBe(sigHpLost);

    // Part B: Blessing Ember Splash proc (100% chance) on melee hit -> primary in basic, splash in blessing
    combat.resetRun();
    const baseStats = computeEffectiveStats({});
    const splashBlessings: AggregatedBlessingModifiers = {
      ...NEUTRAL_BLESSING_MODIFIERS,
      splashChance: 1,
      splashRatio: 0.5,
      splashRadiusMult: 1.5,
    };
    combat.setActiveBlessings(splashBlessings);
    combat.syncPlayerStats(baseStats, 1, false, 1, splashBlessings);

    // Primary target in front (east); secondary target behind/above within splash radius but outside melee cone
    const primary = makeEnemy('primary', 'tomato', 340, 300, { hp: 200, maxHp: 200 });
    const splashed = makeEnemy('splashed', 'tomato', 340, 360, { hp: 200, maxHp: 200 });
    combat.enemies.push(primary, splashed);

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'fungal_foyer',
      stats: baseStats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.1,
    });

    const splashBd = combat.getDamageBreakdown();
    expect(splashBd.basic).toBe(200 - primary.hp);
    expect(splashBd.blessing).toBe(200 - splashed.hp);
    expect(splashBd.blessing).toBeGreaterThan(0);
    expect(splashBd.total).toBe(splashBd.basic + splashBd.blessing);

    // Part C: Grand Blade dual-blessing synergy wave (triggered on Chain Lightning fire) -> blessing bucket
    combat.resetRun();
    const grandBladeStats = computeEffectiveStats({ top_sig_chain_lightning: 1 });
    const grandBladeBlessings: AggregatedBlessingModifiers = {
      ...NEUTRAL_BLESSING_MODIFIERS,
      grandBladeWavePowerRatio: 0.9,
    };
    combat.setActiveBlessings(grandBladeBlessings);
    combat.syncPlayerStats(grandBladeStats, 1, false, 1, grandBladeBlessings);

    const waveTarget = makeEnemy('wave_target', 'tomato', 355, 300, { hp: 600, maxHp: 600 });
    combat.enemies.push(waveTarget);

    for (let i = 0; i < 65; i += 1) {
      combat.stepCombat({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        player: makePlayer(300, 300, 0),
        biomeId: 'fungal_foyer',
        stats: grandBladeStats,
        attackRequested: false,
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: createNoopCallbacks(),
        rng: () => 0.5,
      });
      if (combat.getDamageBreakdown().blessing > 0) break;
    }

    const waveBd = combat.getDamageBreakdown();
    expect(waveBd.signature).toBeGreaterThan(0);
    expect(waveBd.blessing).toBeGreaterThan(0);
    expect(waveBd.basic).toBe(0);
    expect(waveBd.other).toBe(0);
    expect(waveBd.total).toBe(waveBd.signature + waveBd.blessing);
  });

  it('tracks curio chili_jar explosions and enemy pepperoni_slime death splashes in other', () => {
    const combat = new CombatSystem();
    const layout = getDungeonLayout('sizzling_volcano');
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    // 1. Chili Jar curio explosion damages a distant enemy outside melee cone -> other
    combat.curios.push({
      id: 'curio_chili',
      kind: 'chili_jar',
      x: 340,
      y: 300,
      radius: 20,
      hp: 1,
      maxHp: 1,
      opened: false,
      hitFlashTimerSec: 0,
    });
    const bystander = makeEnemy('bystander', 'tomato', 260, 300, { hp: 300, maxHp: 300 });
    combat.enemies.push(bystander);

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'sizzling_volcano',
      stats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.5,
    });

    const chiliHpLost = 300 - bystander.hp;
    expect(chiliHpLost).toBeGreaterThan(0);
    expect(combat.getDamageBreakdown()).toEqual({
      basic: 0,
      signature: 0,
      blessing: 0,
      other: chiliHpLost,
      total: chiliHpLost,
    });

    // 2. Pepperoni Slime death oil splash damages an adjacent enemy behind player -> other
    combat.resetRun();
    combat.syncPlayerStats(stats);
    const slime = makeEnemy('slime', 'pepperoni_slime', 335, 300, { hp: 5, maxHp: 60 });
    const nearby = makeEnemy('nearby', 'tomato', 260, 300, { hp: 200, maxHp: 200 });
    combat.enemies.push(slime, nearby);

    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: makePlayer(300, 300, 0),
      biomeId: 'sizzling_volcano',
      stats,
      attackRequested: true,
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: createNoopCallbacks(),
      rng: () => 0.5,
    });

    const bd = combat.getDamageBreakdown();
    expect(bd.basic).toBe(5);
    expect(bd.other).toBe(200 - nearby.hp);
    expect(bd.other).toBeGreaterThan(0);
    expect(bd.total).toBe(bd.basic + bd.other);
  });

  it('persists across layers, freezes into lastRunSummary on settlement, and resets on next dungeon entry', () => {
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const storage = createMemoryStorage();
    const engine = new GameEngine(new SaveManager('test_damage_breakdown_e2e', storage));
    try {
      engine.setGodMode(true);
      engine.goToScene('kitchen');
      engine.goToScene('dungeon');

      const startSnap = engine.getSnapshot();
      expect(startSnap.run.damageBreakdown).toEqual({
        basic: 0,
        signature: 0,
        blessing: 0,
        other: 0,
        total: 0,
      });

      const px = startSnap.player.x;
      const py = startSnap.player.y;
      engine.input.setVirtualMouseCanvasPos(px - startSnap.camera.x + 120, py - startSnap.camera.y);
      expect(engine.spawnDebugEnemy('mushroom', { x: px + 40, y: py })).toBe(true);

      // Step enough frames to kill the mushroom (20 HP)
      engine.input.setVirtualPrimaryAttack(true);
      for (let i = 0; i < 80; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      engine.input.setVirtualPrimaryAttack(false);

      const l1Breakdown = engine.getSnapshot().run.damageBreakdown;
      expect(l1Breakdown.basic).toBeGreaterThanOrEqual(20);
      expect(l1Breakdown.total).toBe(
        l1Breakdown.basic + l1Breakdown.signature + l1Breakdown.blessing + l1Breakdown.other,
      );

      // Advance to Layer 2 and verify accumulated damage persists
      expect(engine.skipToNextLayer()).toBe(true);
      const l2Snap = engine.getSnapshot();
      expect(l2Snap.run.layerIndex).toBe(2);
      expect(l2Snap.run.damageBreakdown).toEqual(l1Breakdown);

      // Deal more damage on Layer 2
      const l2Px = l2Snap.player.x;
      const l2Py = l2Snap.player.y;
      engine.input.setVirtualMouseCanvasPos(l2Px - l2Snap.camera.x + 120, l2Py - l2Snap.camera.y);
      expect(engine.spawnDebugEnemy('tomato', { x: l2Px + 42, y: l2Py })).toBe(true);
      engine.input.setVirtualPrimaryAttack(true);
      for (let i = 0; i < 120; i += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      engine.input.setVirtualPrimaryAttack(false);

      const preSettleBreakdown = engine.getSnapshot().run.damageBreakdown;
      expect(preSettleBreakdown.basic).toBeGreaterThan(l1Breakdown.basic);
      expect(preSettleBreakdown.total).toBe(
        preSettleBreakdown.basic +
          preSettleBreakdown.signature +
          preSettleBreakdown.blessing +
          preSettleBreakdown.other,
      );

      // Settle run and verify frozen summary matches pre-settle breakdown while live accumulator resets
      engine.forceTimeoutSettlement();
      const settledSnap = engine.getSnapshot();
      expect(settledSnap.scene).toBe('result');
      expect(settledSnap.lastRunSummary?.damageBreakdown).toEqual(preSettleBreakdown);
      expect(settledSnap.run.damageBreakdown).toEqual({
        basic: 0,
        signature: 0,
        blessing: 0,
        other: 0,
        total: 0,
      });

      // Enter a new dungeon run: run breakdown starts clean, previous frozen summary stays unmutated
      const frozenCopy = settledSnap.lastRunSummary!.damageBreakdown;
      expect(engine.enterBiomeDungeon('fungal_foyer' as BiomeId)).toBe(true);
      const nextRunSnap = engine.getSnapshot();
      expect(nextRunSnap.scene).toBe('dungeon');
      expect(nextRunSnap.run.damageBreakdown).toEqual({
        basic: 0,
        signature: 0,
        blessing: 0,
        other: 0,
        total: 0,
      });
      expect(frozenCopy).toEqual(preSettleBreakdown);
    } finally {
      engine.destroy();
      rngSpy.mockRestore();
    }
  });

  it('keeps Weapon Mastery, Trophy sets, slash/crit blessings, compact cone, and weapon.damageMult basic-attack-only without inflating Signature Skill damage', () => {
    const layout = getDungeonLayout('candy_caverns');
    const skillLevels = {
      top_sharp_spatula: 10,
      top_wide_sweep: 5,
      top_sig_chain_lightning: 1,
    };
    const baseStats = computeEffectiveStats(skillLevels);
    const trophyIds = [
      'trophy_mushroom',
      'trophy_tomato',
      'trophy_spider_eggs',
      'trophy_boss_mushroom_king',
    ];
    const trophyStats = computeEffectiveStats(skillLevels, trophyIds);
    // Simulate +13.5% Weapon Mastery applied onto basic damage only (matching GameEngine)
    const masteredStats = {
      ...trophyStats,
      damage: Math.round(trophyStats.damage * 1.135),
      signatureBaseDamage: trophyStats.signatureBaseDamage,
    };
    const slashAndCritBlessings: AggregatedBlessingModifiers = {
      ...NEUTRAL_BLESSING_MODIFIERS,
      damageMult: 1.28,
      critChance: 1.0,
      critMult: 1.85,
    };

    const runChainLightning = (
      stats: ReturnType<typeof computeEffectiveStats>,
      weaponId: 'iron_spatula' | 'twin_whisks' | 'skewer_lance',
      compactCone: boolean,
      blessings: AggregatedBlessingModifiers,
    ) => {
      const combat = new CombatSystem();
      combat.resetRun();
      combat.setEquippedWeapon(weaponId);
      combat.syncPlayerStats(stats, 1, compactCone, 1.3, blessings);
      combat.enemies.push(makeEnemy('target', 'gummy_knight', 390, 300, { hp: 5000, maxHp: 5000 }));
      for (let i = 0; i < 65; i += 1) {
        combat.stepCombat({
          dtSec: FIXED_TIMESTEP_SEC,
          layout,
          player: makePlayer(300, 300, 0),
          biomeId: 'candy_caverns',
          stats,
          attackRequested: false,
          godMode: true,
          oneHitKill: false,
          dropRateMult: 1,
          blessings,
          callbacks: createNoopCallbacks(),
          rng: () => 0.0, // forces crit roll if eligible
        });
        if (combat.getDamageBreakdown().signature > 0) break;
      }
      return {
        basicDmgStat: combat.playerCombat.damage,
        sigBaseStat: combat.getPlayerSignatureBaseDamage(),
        sigDealt: combat.getDamageBreakdown().signature,
      };
    };

    const plain = runChainLightning(baseStats, 'iron_spatula', false, NEUTRAL_BLESSING_MODIFIERS);
    const boosted = runChainLightning(masteredStats, 'skewer_lance', true, slashAndCritBlessings);
    const whisks = runChainLightning(baseStats, 'twin_whisks', true, NEUTRAL_BLESSING_MODIFIERS);

    expect(plain.sigDealt).toBeGreaterThan(0);
    // Basic attack damage rises substantially with mastery + trophy + lance + compactCone + fierce_flame
    expect(boosted.basicDmgStat).toBeGreaterThan(plain.basicDmgStat * 1.4);
    // Signature Skill base & dealt damage (including 100% critChance blessing) MUST be 100% identical!
    expect(boosted.sigBaseStat).toBe(plain.sigBaseStat);
    expect(boosted.sigDealt).toBe(plain.sigDealt);
    expect(whisks.sigBaseStat).toBe(plain.sigBaseStat);
    expect(whisks.sigDealt).toBe(plain.sigDealt);
  });

  it('applies Critical Cleaver (basic-only crit) & Boss-Slayer Cleaver (elite/boss mult) without inflating signatureBaseDamage while Master Chef Fury scales both', () => {
    const base = computeEffectiveStats({
      top_sharp_spatula: 10,
      top_chef_fury: 4,
    });
    const withCleavers = computeEffectiveStats({
      top_sharp_spatula: 10,
      top_chef_fury: 4,
      top_obsidian_cleaver: 8,
      top_starlight_cleaver: 8,
    });
    const withMoreFury = computeEffectiveStats({
      top_sharp_spatula: 10,
      top_chef_fury: 10,
    });

    // Critical Cleaver & Boss-Slayer Cleaver grant basic-attack crit and elite/boss damage without altering signatureBaseDamage
    expect(withCleavers.basicCritChance).toBeGreaterThan(base.basicCritChance);
    expect(withCleavers.basicCritMult).toBeGreaterThan(base.basicCritMult);
    expect(withCleavers.eliteBossDamageMult).toBeGreaterThan(base.eliteBossDamageMult);
    expect(withCleavers.signatureBaseDamage).toBe(base.signatureBaseDamage);

    // Master Chef Fury still scales both basic attack and signature skill base damage
    expect(withMoreFury.damage).toBeGreaterThan(base.damage);
    expect(withMoreFury.signatureBaseDamage).toBeGreaterThan(base.signatureBaseDamage);
  });
});
