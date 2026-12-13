import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOME_BOSSES_BY_ID, getDifficultyConfig } from '@/data';
import { buildActiveBossSnapshot } from '@/game/core/SnapshotBuilder';
import {
  scaleBossCooldown,
  scaleBossProjectileCount,
  shouldTriggerBossPhase2,
  stepBossAI,
} from '@/game/systems/BossPatternSystem';
import { createNoopCombatCallbacks } from '@/test/testHelpers';

import { createSampleBoss, createSamplePlayer } from './difficultyTestHelpers';

afterEach(() => {
  vi.restoreAllMocks();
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

  it('v1.2-I: boss_pineapple_titan charge_slam emits 0 projectiles in mainline and fan/ring in roguelite Phase 1/2', () => {
    const spicy = getDifficultyConfig('spicy');
    const player = createSamplePlayer({ x: 560, y: 300 });
    const onParticles = vi.fn();
    const callbacks = { ...createNoopCombatCallbacks(), onParticles };
    const onPlaySfx = vi.spyOn(callbacks, 'onPlaySfx');

    // 1) Mainline default (rogueliteChargeSlamVolley omitted / false): 0 fan, 0 ring in both Phase 1 & Phase 2
    const mainlineBoss = createSampleBoss('boss_pineapple_titan');
    const mainlineFans: number[] = [];
    const mainlineRings: number[] = [];

    for (const enraged of [false, true]) {
      mainlineBoss.bossEnraged = enraged;
      mainlineBoss.hp = enraged ? Math.floor(mainlineBoss.maxHp * 0.4) : mainlineBoss.maxHp;
      mainlineBoss.bossSkillPhase = 'executing';
      mainlineBoss.bossSkillTimerSec = 0.04;
      mainlineBoss.chargeDirX = 1;
      mainlineBoss.chargeDirY = 0;

      stepBossAI({
        enemy: mainlineBoss,
        dtSec: 0.1,
        player,
        toPlayerX: player.x - mainlineBoss.x,
        toPlayerY: player.y - mainlineBoss.y,
        distToPlayer: Math.hypot(player.x - mainlineBoss.x, player.y - mainlineBoss.y),
        difficultyConfig: spicy,
        callbacks,
        damagePlayer: () => false,
        fireRing: (_b, count) => mainlineRings.push(count),
        fireFan: (_b, _c, count) => mainlineFans.push(count),
      });
    }
    expect(mainlineFans).toHaveLength(0);
    expect(mainlineRings).toHaveLength(0);

    // 2) Roguelite enabled: Phase 1 emits fan (base 5, spread 1.35, speed 185), Phase 2 emits ring (base 6, speed 195)
    const rlBoss = createSampleBoss('boss_pineapple_titan');
    const rlFans: Array<{ count: number; spread: number; speed: number }> = [];
    const rlRings: Array<{ count: number; speed: number }> = [];

    // Phase 1
    rlBoss.bossEnraged = false;
    rlBoss.hp = rlBoss.maxHp;
    rlBoss.bossSkillPhase = 'executing';
    rlBoss.bossSkillTimerSec = 0.04;
    rlBoss.chargeDirX = 1;
    rlBoss.chargeDirY = 0;
    stepBossAI({
      enemy: rlBoss,
      dtSec: 0.1,
      player,
      toPlayerX: player.x - rlBoss.x,
      toPlayerY: player.y - rlBoss.y,
      distToPlayer: Math.hypot(player.x - rlBoss.x, player.y - rlBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteChargeSlamVolley: true,
      fireRing: (_b, count, speed) => rlRings.push({ count, speed }),
      fireFan: (_b, _c, count, spread, speed) => rlFans.push({ count, spread, speed }),
    });

    expect(rlFans).toHaveLength(1);
    expect(rlFans[0]!.count).toBe(scaleBossProjectileCount(5, spicy, false));
    expect(rlFans[0]!.spread).toBeCloseTo(1.35, 6);
    expect(rlFans[0]!.speed).toBeCloseTo(185 * spicy.bossPhase1ProjectileSpeedMult, 6);
    expect(rlRings).toHaveLength(0);

    // Phase 2 enraged
    rlBoss.hp = Math.floor(rlBoss.maxHp * spicy.bossPhase2HpThreshold);
    rlBoss.bossSkillPhase = 'executing';
    rlBoss.bossSkillTimerSec = 0.04;
    rlBoss.chargeDirX = 1;
    rlBoss.chargeDirY = 0;
    stepBossAI({
      enemy: rlBoss,
      dtSec: 0.1,
      player,
      toPlayerX: player.x - rlBoss.x,
      toPlayerY: player.y - rlBoss.y,
      distToPlayer: Math.hypot(player.x - rlBoss.x, player.y - rlBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteChargeSlamVolley: true,
      fireRing: (_b, count, speed) => rlRings.push({ count, speed }),
      fireFan: (_b, _c, count, spread, speed) => rlFans.push({ count, spread, speed }),
    });

    expect(rlBoss.bossEnraged).toBe(true);
    expect(rlRings).toHaveLength(1);
    expect(rlRings[0]!.count).toBe(scaleBossProjectileCount(6, spicy, true));
    expect(rlRings[0]!.speed).toBeCloseTo(195 * spicy.bossPhase2ProjectileSpeedMult, 6);
    expect(onPlaySfx).toHaveBeenCalledWith('kill_pop', rlBoss.x);
    expect(onParticles).toHaveBeenCalledWith(
      expect.objectContaining({ count: 10, color: '#ef4444' }),
    );
  });
});
