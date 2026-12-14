import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOME_BOSSES_BY_ID, getDifficultyConfig } from '@/data';
import { buildActiveBossSnapshot } from '@/game/core/SnapshotBuilder';
import {
  computeBossDashSpeed,
  ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC,
  ROGUELITE_INK_FAN_BASE_COUNT,
  ROGUELITE_INK_FAN_SPEED,
  ROGUELITE_INK_FAN_SPREAD_RAD,
  ROGUELITE_STAR_BEAM_LENGTH_PX,
  ROGUELITE_STAR_BEAM_PHASE2_ARMS,
  ROGUELITE_STAR_BEAM_TELEGRAPH_SEC,
  ROGUELITE_STAR_RING_BASE_COUNT,
  ROGUELITE_STAR_RING_SPEED,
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

  it('v1.2-I / v1.3-C: boss_pineapple_titan charge_slam emits 0 projectiles in mainline and telegraphs WYSIWYG fan/ring in roguelite Phase 1/2', () => {
    const spicy = getDifficultyConfig('spicy');
    const player = createSamplePlayer({ x: 560, y: 300 });
    const movedPlayer = createSamplePlayer({ x: 560, y: 480 });
    const onParticles = vi.fn();
    const callbacks = { ...createNoopCombatCallbacks(), onParticles };
    const onPlaySfx = vi.spyOn(callbacks, 'onPlaySfx');

    // 1) Mainline default (rogueliteChargeSlamVolley omitted / false): 0 fan, 0 ring, returns straight to idle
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
      expect(mainlineBoss.bossSkillPhase).toBe('idle');
      expect(mainlineBoss.bossPendingSlamVolley).toBe(false);
    }
    expect(mainlineFans).toHaveLength(0);
    expect(mainlineRings).toHaveLength(0);

    // 2) Roguelite enabled: landing enters 2nd telegraph (0 bullets on landing), then fires locked fan/ring
    const rlBoss = createSampleBoss('boss_pineapple_titan');
    const rlFans: Array<{ center: number; count: number; spread: number; speed: number }> = [];
    const rlRings: Array<{ start: number; count: number; speed: number }> = [];

    // Phase 1 landing -> enters fan telegraph without firing yet
    rlBoss.bossEnraged = false;
    rlBoss.hp = rlBoss.maxHp;
    rlBoss.bossSkillPhase = 'executing';
    rlBoss.bossSkillTimerSec = 0.04;
    rlBoss.chargeDirX = 1;
    rlBoss.chargeDirY = 0;
    const expectedP1Angle = Math.atan2(player.y - rlBoss.y, player.x - rlBoss.x);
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
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: (_b, center, count, spread, speed) => rlFans.push({ center, count, spread, speed }),
    });

    expect(rlBoss.bossPendingSlamVolley).toBe(true);
    expect(rlBoss.bossSkillPhase).toBe('telegraph');
    expect(rlBoss.chargePhase).toBe('telegraph');
    expect(rlBoss.telegraphKind).toBe('fan');
    expect(rlBoss.telegraphDurationSec).toBeCloseTo(ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC, 6);
    expect(rlBoss.telegraphAngles).toHaveLength(scaleBossProjectileCount(5, spicy, false));
    expect(rlFans).toHaveLength(0);
    expect(rlRings).toHaveLength(0);
    expect(onPlaySfx).toHaveBeenCalledWith('timer_tick', rlBoss.x, { pitchScale: 1.15 });

    // Player sidesteps during telegraph -> Boss stays still and fires strictly along pre-locked fan angles
    const p1FireRes = stepBossAI({
      enemy: rlBoss,
      dtSec: ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC + 0.02,
      player: movedPlayer,
      toPlayerX: movedPlayer.x - rlBoss.x,
      toPlayerY: movedPlayer.y - rlBoss.y,
      distToPlayer: Math.hypot(movedPlayer.x - rlBoss.x, movedPlayer.y - rlBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteChargeSlamVolley: true,
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: (_b, center, count, spread, speed) => rlFans.push({ center, count, spread, speed }),
    });

    expect(p1FireRes.desiredVx).toBe(0);
    expect(p1FireRes.desiredVy).toBe(0);
    expect(rlFans).toHaveLength(1);
    expect(rlFans[0]!.count).toBe(scaleBossProjectileCount(5, spicy, false));
    expect(rlFans[0]!.center).toBeCloseTo(expectedP1Angle, 5);
    expect(rlFans[0]!.spread).toBeCloseTo(1.35, 6);
    expect(rlFans[0]!.speed).toBeCloseTo(185 * spicy.bossPhase1ProjectileSpeedMult, 6);
    expect(rlRings).toHaveLength(0);
    expect(rlBoss.bossPendingSlamVolley).toBe(false);
    expect(rlBoss.bossSkillPhase).toBe('idle');
    expect(rlBoss.chargePhase).toBe('idle');
    expect(rlBoss.telegraphKind).toBeUndefined();

    // Phase 2 enraged landing -> enters ring telegraph without firing yet
    rlBoss.hp = Math.floor(rlBoss.maxHp * spicy.bossPhase2HpThreshold);
    rlBoss.bossSkillPhase = 'executing';
    rlBoss.bossSkillTimerSec = 0.04;
    rlBoss.chargeDirX = 1;
    rlBoss.chargeDirY = 0;
    const expectedP2Angle = Math.atan2(player.y - rlBoss.y, player.x - rlBoss.x);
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
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: (_b, center, count, spread, speed) => rlFans.push({ center, count, spread, speed }),
    });

    expect(rlBoss.bossEnraged).toBe(true);
    expect(rlBoss.bossPendingSlamVolley).toBe(true);
    expect(rlBoss.bossSkillPhase).toBe('telegraph');
    expect(rlBoss.telegraphKind).toBe('ring');
    expect(rlBoss.telegraphAngles).toHaveLength(scaleBossProjectileCount(6, spicy, true));
    expect(rlRings).toHaveLength(0);

    // Player sidesteps -> fires pre-locked ring angles and returns straight to idle
    stepBossAI({
      enemy: rlBoss,
      dtSec: ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC + 0.02,
      player: movedPlayer,
      toPlayerX: movedPlayer.x - rlBoss.x,
      toPlayerY: movedPlayer.y - rlBoss.y,
      distToPlayer: Math.hypot(movedPlayer.x - rlBoss.x, movedPlayer.y - rlBoss.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteChargeSlamVolley: true,
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: (_b, center, count, spread, speed) => rlFans.push({ center, count, spread, speed }),
    });

    expect(rlRings).toHaveLength(1);
    expect(rlRings[0]!.count).toBe(scaleBossProjectileCount(6, spicy, true));
    expect(rlRings[0]!.start).toBeCloseTo(expectedP2Angle, 5);
    expect(rlRings[0]!.speed).toBeCloseTo(195 * spicy.bossPhase2ProjectileSpeedMult, 6);
    expect(rlBoss.bossPendingSlamVolley).toBe(false);
    expect(rlBoss.bossSkillPhase).toBe('idle');
    expect(rlBoss.chargePhase).toBe('idle');
    expect(onPlaySfx).toHaveBeenCalledWith('kill_pop', rlBoss.x);
    expect(onParticles).toHaveBeenCalledWith(
      expect.objectContaining({ count: 10, color: '#ef4444' }),
    );
  });

  it('v1.3-C: 6-3 boss_frost_yeti_king frost_charge adds post-slam ring telegraph in roguelite while keeping mainline untouched', () => {
    const spicy = getDifficultyConfig('spicy');
    const player = createSamplePlayer({ x: 560, y: 300 });
    const movedPlayer = createSamplePlayer({ x: 560, y: 480 });
    const callbacks = createNoopCombatCallbacks();

    // Mainline (rogueliteBossTuning omitted): emits ice ring immediately on landing and returns to idle
    const mainYeti = createSampleBoss('boss_frost_yeti_king');
    mainYeti.bossSkillPhase = 'executing';
    mainYeti.bossSkillTimerSec = 0.04;
    const mainRings: number[] = [];
    stepBossAI({
      enemy: mainYeti,
      dtSec: 0.1,
      player,
      toPlayerX: player.x - mainYeti.x,
      toPlayerY: player.y - mainYeti.y,
      distToPlayer: Math.hypot(player.x - mainYeti.x, player.y - mainYeti.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      fireRing: (_b, count) => mainRings.push(count),
      fireFan: () => {},
    });
    expect(mainRings).toHaveLength(1);
    expect(mainYeti.bossSkillPhase).toBe('idle');
    expect(mainYeti.bossPendingSlamVolley).toBe(false);

    // Roguelite (rogueliteBossTuning: true): enters post-slam ring telegraph first, then fires locked ring
    const rlYeti = createSampleBoss('boss_frost_yeti_king');
    rlYeti.bossSkillPhase = 'executing';
    rlYeti.bossSkillTimerSec = 0.04;
    const expectedAngle = Math.atan2(player.y - rlYeti.y, player.x - rlYeti.x);
    const rlRings: Array<{ start: number; count: number; speed: number }> = [];
    stepBossAI({
      enemy: rlYeti,
      dtSec: 0.1,
      player,
      toPlayerX: player.x - rlYeti.x,
      toPlayerY: player.y - rlYeti.y,
      distToPlayer: Math.hypot(player.x - rlYeti.x, player.y - rlYeti.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteBossTuning: true,
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: () => {},
    });
    expect(rlRings).toHaveLength(0);
    expect(rlYeti.bossPendingSlamVolley).toBe(true);
    expect(rlYeti.bossSkillPhase).toBe('telegraph');
    expect(rlYeti.telegraphKind).toBe('ring');
    expect(rlYeti.telegraphAngles).toHaveLength(scaleBossProjectileCount(6, spicy, false));

    stepBossAI({
      enemy: rlYeti,
      dtSec: ROGUELITE_CHARGE_SLAM_VOLLEY_TELEGRAPH_SEC + 0.02,
      player: movedPlayer,
      toPlayerX: movedPlayer.x - rlYeti.x,
      toPlayerY: movedPlayer.y - rlYeti.y,
      distToPlayer: Math.hypot(movedPlayer.x - rlYeti.x, movedPlayer.y - rlYeti.y),
      difficultyConfig: spicy,
      callbacks,
      damagePlayer: () => false,
      rogueliteBossTuning: true,
      fireRing: (_b, count, speed, _d, _c, start) => rlRings.push({ start, count, speed }),
      fireFan: () => {},
    });
    expect(rlRings).toHaveLength(1);
    expect(rlRings[0]!.start).toBeCloseTo(expectedAngle, 5);
    expect(rlRings[0]!.count).toBe(scaleBossProjectileCount(6, spicy, false));
    expect(rlRings[0]!.speed).toBeCloseTo(185 * spicy.bossPhase1ProjectileSpeedMult, 6);
    expect(rlYeti.bossPendingSlamVolley).toBe(false);
    expect(rlYeti.bossSkillPhase).toBe('idle');
  });

  it('v1.2-J: 4-3 boss_pepperoni_duke hybrid_volley aligns telegraph & execution parity across 2 full cycles', () => {
    const spicy = getDifficultyConfig('spicy');
    const callbacks = createNoopCombatCallbacks();
    const boss = createSampleBoss('boss_pepperoni_duke');
    boss.bossSkillPhase = 'idle';
    boss.bossSkillTimerSec = 0.01;
    boss.bossSkillCount = 0;

    // Place player overlapping boss during execution to verify charge direct damage only triggers on skillIdx = 1
    const farPlayer = createSamplePlayer({ x: boss.x + 160, y: boss.y });
    const closePlayer = createSamplePlayer({ x: boss.x + 10, y: boss.y });
    let ringCount = 0;
    let directHits = 0;
    const damagePlayer = () => {
      directHits += 1;
      return false;
    };

    // Cycle 0 (skillIdx = 0): idle -> telegraph ('ring')
    stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - boss.x,
      toPlayerY: farPlayer.y - boss.y,
      distToPlayer: 160,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: (_b, count) => {
        ringCount += count;
      },
      fireFan: () => {},
    });
    expect(boss.bossSkillPhase).toBe('telegraph');
    expect(boss.telegraphKind).toBe('ring');

    // Cycle 0: telegraph -> executing (emits ring, increments bossSkillCount to 1)
    stepBossAI({
      enemy: boss,
      dtSec: (boss.telegraphDurationSec ?? 0.8) + 0.05,
      player: closePlayer,
      toPlayerX: closePlayer.x - boss.x,
      toPlayerY: closePlayer.y - boss.y,
      distToPlayer: 10,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: (_b, count) => {
        ringCount += count;
      },
      fireFan: () => {},
    });
    expect(boss.bossSkillPhase).toBe('executing');
    expect(boss.bossSkillCount).toBe(1);
    expect(ringCount).toBeGreaterThanOrEqual(5);

    // Cycle 0 executing step: MUST NOT dash (desiredVx/Vy === 0) and MUST NOT deal charge direct damage
    const ringExec = stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player: closePlayer,
      toPlayerX: closePlayer.x - boss.x,
      toPlayerY: closePlayer.y - boss.y,
      distToPlayer: 10,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(ringExec.desiredVx).toBe(0);
    expect(ringExec.desiredVy).toBe(0);
    expect(directHits).toBe(0);

    // Finish Cycle 0 -> idle
    stepBossAI({
      enemy: boss,
      dtSec: 1.0,
      player: farPlayer,
      toPlayerX: farPlayer.x - boss.x,
      toPlayerY: farPlayer.y - boss.y,
      distToPlayer: 160,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(boss.bossSkillPhase).toBe('idle');

    // Cycle 1 (skillIdx = 1): idle -> telegraph ('lunge')
    boss.bossSkillTimerSec = 0.01;
    stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player: farPlayer,
      toPlayerX: farPlayer.x - boss.x,
      toPlayerY: farPlayer.y - boss.y,
      distToPlayer: 160,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(boss.bossSkillPhase).toBe('telegraph');
    expect(boss.telegraphKind).toBe('lunge');

    // Cycle 1: telegraph -> executing (increments bossSkillCount to 2)
    stepBossAI({
      enemy: boss,
      dtSec: (boss.telegraphDurationSec ?? 0.8) + 0.05,
      player: closePlayer,
      toPlayerX: closePlayer.x - boss.x,
      toPlayerY: closePlayer.y - boss.y,
      distToPlayer: 10,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: () => {},
    });
    expect(boss.bossSkillPhase).toBe('executing');
    expect(boss.bossSkillCount).toBe(2);

    // Cycle 1 executing step: MUST dash at exact computeBossDashSpeed & deal charge direct damage
    const chargeExec = stepBossAI({
      enemy: boss,
      dtSec: 0.05,
      player: closePlayer,
      toPlayerX: closePlayer.x - boss.x,
      toPlayerY: closePlayer.y - boss.y,
      distToPlayer: 10,
      difficultyConfig: spicy,
      callbacks,
      damagePlayer,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: () => {},
    });
    const expectedDashSpeed = computeBossDashSpeed(boss.moveSpeed, spicy.bossMoveSpeedMult, true);
    expect(Math.hypot(chargeExec.desiredVx, chargeExec.desiredVy)).toBeCloseTo(
      expectedDashSpeed,
      4,
    );
    expect(directHits).toBe(1);
  });

  it('v1.2-J: 2-3 boss_kraken_chef ink_fan boosts fan width/count/speed in roguelite while keeping mainline relaxed isolated', () => {
    const relaxed = getDifficultyConfig('relaxed');
    const wave6Diff = {
      ...getDifficultyConfig('spicy'),
      bossProjectileCountMult: 1.15,
      bossPhase1ProjectileSpeedMult: 1.15,
      bossPhase2Enabled: false,
    };
    const callbacks = createNoopCombatCallbacks();
    const player = createSamplePlayer({ x: 560, y: 300 });

    // Roguelite Wave 6
    const rlKraken = createSampleBoss('boss_kraken_chef');
    rlKraken.bossSkillPhase = 'idle';
    rlKraken.bossSkillTimerSec = 0.01;
    const rlFans: Array<{ count: number; spread: number; speed: number }> = [];
    stepBossAI({
      enemy: rlKraken,
      dtSec: 0.05,
      player,
      toPlayerX: player.x - rlKraken.x,
      toPlayerY: player.y - rlKraken.y,
      distToPlayer: Math.hypot(player.x - rlKraken.x, player.y - rlKraken.y),
      difficultyConfig: wave6Diff,
      callbacks,
      damagePlayer: () => false,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: (_b, _c, count, spread, speed) => rlFans.push({ count, spread, speed }),
    });
    const expectedRlCount = scaleBossProjectileCount(
      ROGUELITE_INK_FAN_BASE_COUNT,
      wave6Diff,
      false,
    );
    expect(expectedRlCount).toBe(5);
    expect(rlKraken.telegraphKind).toBe('fan');
    expect(rlKraken.telegraphAngles).toHaveLength(expectedRlCount);

    stepBossAI({
      enemy: rlKraken,
      dtSec: (rlKraken.telegraphDurationSec ?? 0.8) + 0.05,
      player,
      toPlayerX: player.x - rlKraken.x,
      toPlayerY: player.y - rlKraken.y,
      distToPlayer: Math.hypot(player.x - rlKraken.x, player.y - rlKraken.y),
      difficultyConfig: wave6Diff,
      callbacks,
      damagePlayer: () => false,
      rogueliteBossTuning: true,
      fireRing: () => {},
      fireFan: (_b, _c, count, spread, speed) => rlFans.push({ count, spread, speed }),
    });
    expect(rlFans).toHaveLength(1);
    expect(rlFans[0]!.count).toBe(expectedRlCount);
    expect(rlFans[0]!.spread).toBeCloseTo(ROGUELITE_INK_FAN_SPREAD_RAD, 4);
    expect(rlFans[0]!.speed).toBeCloseTo(ROGUELITE_INK_FAN_SPEED * 1.15, 4);

    // Mainline relaxed isolation (rogueliteBossTuning omitted)
    const mainKraken = createSampleBoss('boss_kraken_chef');
    mainKraken.bossSkillPhase = 'idle';
    mainKraken.bossSkillTimerSec = 0.01;
    const mainFans: Array<{ count: number; spread: number; speed: number }> = [];
    stepBossAI({
      enemy: mainKraken,
      dtSec: 0.05,
      player,
      toPlayerX: player.x - mainKraken.x,
      toPlayerY: player.y - mainKraken.y,
      distToPlayer: Math.hypot(player.x - mainKraken.x, player.y - mainKraken.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: (_b, _c, count, spread, speed) => mainFans.push({ count, spread, speed }),
    });
    expect(mainKraken.telegraphAngles).toHaveLength(3);
    stepBossAI({
      enemy: mainKraken,
      dtSec: (mainKraken.telegraphDurationSec ?? 0.8) + 0.05,
      player,
      toPlayerX: player.x - mainKraken.x,
      toPlayerY: player.y - mainKraken.y,
      distToPlayer: Math.hypot(player.x - mainKraken.x, player.y - mainKraken.y),
      difficultyConfig: relaxed,
      callbacks,
      damagePlayer: () => false,
      fireRing: () => {},
      fireFan: (_b, _c, count, spread, speed) => mainFans.push({ count, spread, speed }),
    });
    expect(mainFans).toHaveLength(1);
    expect(mainFans[0]!.count).toBe(3);
    expect(mainFans[0]!.spread).toBeCloseTo(0.72, 4);
    expect(mainFans[0]!.speed).toBeCloseTo(195, 4);
  });

  it('v1.2-J: 8-3 boss_starlight_maitre star_cross_beam upgrades to 360px & 6-arm hexagram in roguelite Phase 2 while isolating mainline spicy Phase 2', () => {
    const spicy = getDifficultyConfig('spicy');
    const starDef = BIOME_BOSSES_BY_ID.get('boss_starlight_maitre')!;
    const callbacks = createNoopCombatCallbacks();
    const wave24Diff = {
      ...spicy,
      bossProjectileCountMult: 1.5,
      bossProjectileVolleyCap: 24,
      bossPhase2ProjectileVolleyCap: 28,
      bossPhase1ProjectileSpeedMult: 1.15,
      bossPhase2ProjectileSpeedMult: 1.28,
      bossPhase2Enabled: true,
    };

    const runStarAttack = (opts: {
      enraged: boolean;
      skillIdx: number;
      playerAngleRad: number;
      playerDistPx: number;
      rogueliteBossTuning?: boolean;
      difficultyConfig: typeof spicy;
    }) => {
      const boss = createSampleBoss('boss_starlight_maitre');
      boss.bossEnraged = opts.enraged;
      boss.hp = opts.enraged ? Math.floor(boss.maxHp * 0.4) : boss.maxHp;
      boss.bossSkillPhase = 'idle';
      boss.bossSkillTimerSec = 0.01;
      boss.bossSkillCount = opts.skillIdx;
      const p = createSamplePlayer({
        x: boss.x + Math.cos(opts.playerAngleRad) * opts.playerDistPx,
        y: boss.y + Math.sin(opts.playerAngleRad) * opts.playerDistPx,
      });
      const dx = p.x - boss.x;
      const dy = p.y - boss.y;
      let beamHits = 0;
      const rings: Array<{ count: number; speed: number }> = [];

      // idle -> telegraph
      stepBossAI({
        enemy: boss,
        dtSec: 0.05,
        player: p,
        toPlayerX: dx,
        toPlayerY: dy,
        distToPlayer: opts.playerDistPx,
        difficultyConfig: opts.difficultyConfig,
        callbacks,
        damagePlayer: () => {
          beamHits += 1;
          return false;
        },
        rogueliteBossTuning: opts.rogueliteBossTuning,
        fireRing: (_b, count, speed) => rings.push({ count, speed }),
        fireFan: () => {},
      });
      const telegraphSec = boss.telegraphDurationSec;
      const armCount = boss.bossBeamArmCount;
      const beamLen = boss.bossBeamLengthPx;
      const telegraphRingCount = boss.telegraphAngles?.length ?? 0;

      // telegraph -> executing
      stepBossAI({
        enemy: boss,
        dtSec: (telegraphSec ?? 0.9) + 0.05,
        player: p,
        toPlayerX: dx,
        toPlayerY: dy,
        distToPlayer: opts.playerDistPx,
        difficultyConfig: opts.difficultyConfig,
        callbacks,
        damagePlayer: () => {
          beamHits += 1;
          return false;
        },
        rogueliteBossTuning: opts.rogueliteBossTuning,
        fireRing: (_b, count, speed) => rings.push({ count, speed }),
        fireFan: () => {},
      });

      // executing -> idle (verify cleanup)
      stepBossAI({
        enemy: boss,
        dtSec: 1.0,
        player: p,
        toPlayerX: dx,
        toPlayerY: dy,
        distToPlayer: opts.playerDistPx,
        difficultyConfig: opts.difficultyConfig,
        callbacks,
        damagePlayer: () => false,
        rogueliteBossTuning: opts.rogueliteBossTuning,
        fireRing: () => {},
        fireFan: () => {},
      });

      return {
        telegraphSec,
        armCount,
        beamLen,
        telegraphRingCount,
        beamHits,
        rings,
        cleanedArmCount: boss.bossBeamArmCount,
        cleanedBeamLen: boss.bossBeamLengthPx,
      };
    };

    // 1) Roguelite Wave 24 Phase 1: 0.76s telegraph, 4 arms, 360px, base 6 ring (>= 9 scaled)
    const rlP1 = runStarAttack({
      enraged: false,
      skillIdx: 0,
      playerAngleRad: 0,
      playerDistPx: 345, // beyond mainline 310px, within Roguelite 360px
      rogueliteBossTuning: true,
      difficultyConfig: wave24Diff,
    });
    expect(rlP1.telegraphSec).toBeCloseTo(ROGUELITE_STAR_BEAM_TELEGRAPH_SEC, 4);
    expect(rlP1.armCount).toBe(4);
    expect(rlP1.beamLen).toBe(ROGUELITE_STAR_BEAM_LENGTH_PX);
    expect(rlP1.telegraphRingCount).toBe(
      scaleBossProjectileCount(ROGUELITE_STAR_RING_BASE_COUNT, wave24Diff, false),
    );
    expect(rlP1.telegraphRingCount).toBeGreaterThanOrEqual(9);
    expect(rlP1.beamHits).toBe(1);
    expect(rlP1.rings[0]!.speed).toBeCloseTo(ROGUELITE_STAR_RING_SPEED * 1.15, 4);
    expect(rlP1.cleanedArmCount).toBeUndefined();
    expect(rlP1.cleanedBeamLen).toBeUndefined();

    // 2) Roguelite Wave 24 Phase 2 (enraged): 0.72s telegraph, 6 arms (60deg spacing), alternating 0 / 30deg
    const rlP2EvenHit60 = runStarAttack({
      enraged: true,
      skillIdx: 0,
      playerAngleRad: Math.PI / 3, // 60 deg -> arm k=1 on even skill
      playerDistPx: 220,
      rogueliteBossTuning: true,
      difficultyConfig: wave24Diff,
    });
    expect(rlP2EvenHit60.telegraphSec).toBeCloseTo(0.72, 4);
    expect(rlP2EvenHit60.armCount).toBe(ROGUELITE_STAR_BEAM_PHASE2_ARMS);
    expect(rlP2EvenHit60.beamLen).toBe(ROGUELITE_STAR_BEAM_LENGTH_PX);
    expect(rlP2EvenHit60.beamHits).toBe(1);

    // Safe gap on even skill: 30 deg (Math.PI / 6) at 220px must NOT hit
    const rlP2EvenSafe30 = runStarAttack({
      enraged: true,
      skillIdx: 0,
      playerAngleRad: Math.PI / 6,
      playerDistPx: 220,
      rogueliteBossTuning: true,
      difficultyConfig: wave24Diff,
    });
    expect(rlP2EvenSafe30.beamHits).toBe(0);

    // Odd skill rotates by +30 deg (Math.PI / 6) -> 30 deg hits, 0 deg is safe gap
    const rlP2OddHit30 = runStarAttack({
      enraged: true,
      skillIdx: 1,
      playerAngleRad: Math.PI / 6,
      playerDistPx: 220,
      rogueliteBossTuning: true,
      difficultyConfig: wave24Diff,
    });
    expect(rlP2OddHit30.beamHits).toBe(1);

    const rlP2OddSafe0 = runStarAttack({
      enraged: true,
      skillIdx: 1,
      playerAngleRad: 0,
      playerDistPx: 220,
      rogueliteBossTuning: true,
      difficultyConfig: wave24Diff,
    });
    expect(rlP2OddSafe0.beamHits).toBe(0);

    // 3) Mainline spicy Phase 2 isolation: stays 0.90s telegraph, 4 arms (undefined), 310px (undefined), base 4 ring
    const mainP2Far = runStarAttack({
      enraged: true,
      skillIdx: 0,
      playerAngleRad: 0,
      playerDistPx: 345, // outside mainline 310px + player.radius * 0.4
      difficultyConfig: spicy,
    });
    expect(mainP2Far.telegraphSec).toBeCloseTo(starDef.telegraphSec, 4);
    expect(mainP2Far.armCount).toBeUndefined();
    expect(mainP2Far.beamLen).toBeUndefined();
    expect(mainP2Far.beamHits).toBe(0);
    expect(mainP2Far.telegraphRingCount).toBe(scaleBossProjectileCount(4, spicy, true));
    expect(mainP2Far.rings[0]!.speed).toBeCloseTo(165 * spicy.bossPhase2ProjectileSpeedMult, 4);

    // Also verify mainline spicy Phase 2 does NOT fire 60-degree arm (only 0/90/180/270)
    const mainP2At60 = runStarAttack({
      enraged: true,
      skillIdx: 0,
      playerAngleRad: Math.PI / 3,
      playerDistPx: 220,
      difficultyConfig: spicy,
    });
    expect(mainP2At60.beamHits).toBe(0);
  });
});
