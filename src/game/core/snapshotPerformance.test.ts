import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { isFeatureEnabled } from '@/config/featureFlags';
import { type SnapshotBuildContext, SnapshotCache } from '@/game/core/SnapshotBuilder';
import { createTestEngine } from '@/test/testHelpers';
import { computeJoystickVector } from '@/ui/TouchJoystick';
import { createStableShallowSelector, shallowObjectEqual } from '@/ui/useEngineStore';
import {
  acquirePointerResetListener,
  getActivePointerResetSubscriberCountForTest,
} from '@/ui/useGamepadNavigation';

describe('Snapshot Hot/Cold Layering, Store Subscriptions & Lifecycle Guards', () => {
  it('reuses ColdGameSnapshot and all unchanged collections by reference across 20Hz dungeon ticks', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');

    const layer1 = engine.getLayeredSnapshot();
    // Repeated read with zero state change returns exact same full/hot/cold references
    const layer1Repeat = engine.getLayeredSnapshot();
    expect(layer1Repeat.full).toBe(layer1.full);
    expect(layer1Repeat.hot).toBe(layer1.hot);
    expect(layer1Repeat.cold).toBe(layer1.cold);

    // Step dungeon timer & movement without mutating inventory/currencies/quests/modals/settings
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 3);
    const layer2 = engine.getLayeredSnapshot();

    // Hot slice updated (timer/player), while Cold slice stayed strictly identical!
    expect(layer2.hot).not.toBe(layer1.hot);
    expect(layer2.cold).toBe(layer1.cold);

    // Every cold collection reference stays reused (zero shallow-copy churn)
    expect(layer2.full.currencies).toBe(layer1.full.currencies);
    expect(layer2.full.inventory).toBe(layer1.full.inventory);
    expect(layer2.full.cookedDishes).toBe(layer1.full.cookedDishes);
    expect(layer2.full.unlockedBiomes).toBe(layer1.full.unlockedBiomes);
    expect(layer2.full.clearedBiomes).toBe(layer1.full.clearedBiomes);
    expect(layer2.full.spicyClearedBiomes).toBe(layer1.full.spicyClearedBiomes);
    expect(layer2.full.unlockedRecipes).toBe(layer1.full.unlockedRecipes);
    expect(layer2.full.unlockedSignatureSkills).toBe(layer1.full.unlockedSignatureSkills);
    expect(layer2.full.skillLevels).toBe(layer1.full.skillLevels);
    expect(layer2.full.unlockedWeapons).toBe(layer1.full.unlockedWeapons);
    expect(layer2.full.pendingWeaponUnlocks).toBe(layer1.full.pendingWeaponUnlocks);
    expect(layer2.full.activeQuests).toBe(layer1.full.activeQuests);
    expect(layer2.full.unlockedAchievements).toBe(layer1.full.unlockedAchievements);
    expect(layer2.full.enemyKillCounts).toBe(layer1.full.enemyKillCounts);
    expect(layer2.full.bossKillCounts).toBe(layer1.full.bossKillCounts);
    expect(layer2.full.biomeBestRecords).toBe(layer1.full.biomeBestRecords);
    expect(layer2.full.collectedTrophies).toBe(layer1.full.collectedTrophies);
    expect(layer2.full.trophyPityCounts).toBe(layer1.full.trophyPityCounts);
    expect(layer2.full.recipeCookCounts).toBe(layer1.full.recipeCookCounts);
    expect(layer2.full.weaponKillCounts).toBe(layer1.full.weaponKillCounts);
    expect(layer2.full.activeWeaponMasteryBonus).toBe(layer1.full.activeWeaponMasteryBonus);
    expect(layer2.full.weaponRefinementMaterials).toBe(layer1.full.weaponRefinementMaterials);
    expect(layer2.full.weaponRefinementPityCounts).toBe(layer1.full.weaponRefinementPityCounts);
    expect(layer2.full.refinedWeapons).toBe(layer1.full.refinedWeapons);
    expect(layer2.full.settings).toBe(layer1.full.settings);
    expect(layer2.full.saveStatus).toBe(layer1.full.saveStatus);
    expect(layer2.full.featureFlags).toBe(layer1.full.featureFlags);

    // Unchanged hot sub-slices also stay reused by reference
    expect(layer2.hot.run.activeBoss).toBe(layer1.hot.run.activeBoss);
    expect(layer2.hot.run.roomMap).toBe(layer1.hot.run.roomMap);
    expect(layer2.hot.run.activeBlessings).toBe(layer1.hot.run.activeBlessings);
    expect(layer2.hot.run.activeSynergyIds).toBe(layer1.hot.run.activeSynergyIds);
    expect(layer2.hot.cooking).toBe(layer1.hot.cooking);

    // Mutating a single cold collection updates ONLY that collection & ColdGameSnapshot
    engine.grantDebugIngredient('mushroom', 2);
    const layer3 = engine.getLayeredSnapshot();
    expect(layer3.cold).not.toBe(layer2.cold);
    expect(layer3.full.inventory).not.toBe(layer2.full.inventory);
    expect(layer3.full.inventory.mushroom).toBe(2);
    expect(layer3.full.currencies).toBe(layer2.full.currencies);
    expect(layer3.full.settings).toBe(layer2.full.settings);
    expect(layer3.full.skillLevels).toBe(layer2.full.skillLevels);

    engine.destroy();
  });

  it('dispatches channel-specific store listeners so cold subscribers never wake on 20Hz dungeon ticks', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    engine.flushSnapshotForTest();

    const hotSpy = vi.fn();
    const coldSpy = vi.fn();
    const anySpy = vi.fn();

    const unsubHot = engine.subscribeStore('hot', hotSpy);
    const unsubCold = engine.subscribeStore('cold', coldSpy);
    const unsubAny = engine.subscribeStore('any', anySpy);

    // Published snapshot getter returns stable identical references across consecutive reads (React 19 rule)
    const pub1 = engine.getPublishedSnapshot();
    const pub2 = engine.getPublishedSnapshot();
    expect(pub2).toBe(pub1);
    expect(engine.getHotSnapshot()).toBe(engine.getHotSnapshot());
    expect(engine.getColdSnapshot()).toBe(engine.getColdSnapshot());

    // Step dungeon timer & flush -> hot & any fire, cold stays silent!
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC * 4);
    engine.flushSnapshotForTest();
    expect(hotSpy).toHaveBeenCalledTimes(1);
    expect(anySpy).toHaveBeenCalledTimes(1);
    expect(coldSpy).toHaveBeenCalledTimes(0);

    // Flush again with zero state mutation -> zero notifications on any channel
    engine.flushSnapshotForTest();
    expect(hotSpy).toHaveBeenCalledTimes(1);
    expect(anySpy).toHaveBeenCalledTimes(1);
    expect(coldSpy).toHaveBeenCalledTimes(0);

    // Opening a modal mutates cold slice -> cold & any fire, hot stays silent!
    engine.openModal('quests');
    expect(coldSpy).toHaveBeenCalledTimes(1);
    expect(anySpy).toHaveBeenCalledTimes(2);
    expect(hotSpy).toHaveBeenCalledTimes(1);
    expect(engine.getColdSnapshot().activeModal).toBe('quests');

    unsubHot();
    unsubCold();
    unsubAny();
    engine.destroy();
  });

  it('guarantees stable cached object references in createStableShallowSelector for React 19 useSyncExternalStore', () => {
    interface SampleStore {
      readonly hp: number;
      readonly timer: number;
      readonly label: string;
    }

    const selectHp = createStableShallowSelector((s: SampleStore) => ({
      hp: s.hp,
      label: s.label,
    }));

    const s1: SampleStore = { hp: 80, timer: 25.0, label: 'chef' };
    const r1 = selectHp(s1);
    // Repeated call with same source -> exact same reference
    expect(selectHp(s1)).toBe(r1);

    // Unrelated field (`timer`) changes -> selected fields unchanged -> exact same cached reference!
    const s2: SampleStore = { hp: 80, timer: 24.9, label: 'chef' };
    expect(selectHp(s2)).toBe(r1);

    // Selected field (`hp`) changes -> new immutable reference
    const s3: SampleStore = { hp: 60, timer: 24.8, label: 'chef' };
    const r3 = selectHp(s3);
    expect(r3).not.toBe(r1);
    expect(r3).toEqual({ hp: 60, label: 'chef' });
    expect(selectHp(s3)).toBe(r3);

    expect(shallowObjectEqual({ a: Number.NaN, b: 1 }, { a: Number.NaN, b: 1 })).toBe(true);
    expect(shallowObjectEqual({ a: 1 }, { a: 1, b: 2 } as Record<string, unknown>)).toBe(false);
  });

  it('computes clamped TouchJoystick knob offset and deadzone-rescaled movement axis without DOM layout queries', () => {
    // Inside deadzone -> zero movement axis, knob follows thumb
    const inside = computeJoystickVector(103, 200, 100, 200, 46, 0.12);
    expect(inside.axisX).toBe(0);
    expect(inside.axisY).toBe(0);
    expect(inside.knobX).toBeCloseTo(3, 5);
    expect(inside.knobY).toBeCloseTo(0, 5);

    // Beyond maxRadius -> knob clamped to exact maxRadius, unit axis magnitude
    const clamped = computeJoystickVector(300, 200, 100, 200, 46, 0.12);
    expect(clamped.knobX).toBeCloseTo(46, 5);
    expect(clamped.knobY).toBeCloseTo(0, 5);
    expect(clamped.axisX).toBeCloseTo(1, 5);
    expect(clamped.axisY).toBeCloseTo(0, 5);

    // Diagonal beyond maxRadius -> radial clamp to maxRadius and unit axis
    const diag = computeJoystickVector(200, 300, 100, 200, 50, 0.12);
    expect(Math.hypot(diag.knobX, diag.knobY)).toBeCloseTo(50, 5);
    expect(Math.hypot(diag.axisX, diag.axisY)).toBeCloseTo(1, 5);
  });

  it('ref-counts and cleans up window pointerdown listener in acquirePointerResetListener', () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: { addEventListener, removeEventListener },
      configurable: true,
      writable: true,
    });

    try {
      expect(getActivePointerResetSubscriberCountForTest()).toBe(0);

      const releaseA = acquirePointerResetListener();
      const releaseB = acquirePointerResetListener();
      expect(getActivePointerResetSubscriberCountForTest()).toBe(2);
      expect(addEventListener).toHaveBeenCalledTimes(1);
      expect(addEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function), {
        passive: true,
      });

      // Releasing first subscriber keeps listener active
      releaseA();
      // Idempotent double release does not underflow
      releaseA();
      expect(getActivePointerResetSubscriberCountForTest()).toBe(1);
      expect(removeEventListener).toHaveBeenCalledTimes(0);

      // Releasing last subscriber removes the exact registered listener
      releaseB();
      expect(getActivePointerResetSubscriberCountForTest()).toBe(0);
      expect(removeEventListener).toHaveBeenCalledTimes(1);
      expect(removeEventListener).toHaveBeenCalledWith(
        'pointerdown',
        addEventListener.mock.calls[0]?.[1],
      );
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('preserves cold snapshot reference equality when SnapshotCache.build uses uncached fallback branches', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    const internal = engine as unknown as {
      createSnapshotBuildContext(): SnapshotBuildContext;
    };
    const rawCtx = internal.createSnapshotBuildContext();
    const fallbackCtx: SnapshotBuildContext = {
      ...rawCtx,
      cachedTrophyBonuses: undefined,
      cachedWeaponMasteryBonuses: undefined,
      cachedReunionFeast: undefined,
      cachedGourmetCritic: undefined,
    };

    const cache = new SnapshotCache();
    const first = cache.build(fallbackCtx);
    const second = cache.build(fallbackCtx);

    expect(second.cold).toBe(first.cold);
    expect(second.cold.trophyBonuses).toBe(first.cold.trophyBonuses);
    expect(second.cold.weaponMasteryBonuses).toBe(first.cold.weaponMasteryBonuses);
    expect(second.cold.reunionFeast).toBe(first.cold.reunionFeast);
    expect(second.cold.gourmetCritic).toBe(first.cold.gourmetCritic);

    // Mutating underlying state invalidates the affected fallback cache and produces a fresh cold snapshot
    engine.grantDebugTrophy('trophy_mushroom');
    const updatedCtx: SnapshotBuildContext = {
      ...internal.createSnapshotBuildContext(),
      cachedTrophyBonuses: undefined,
      cachedWeaponMasteryBonuses: undefined,
      cachedReunionFeast: undefined,
      cachedGourmetCritic: undefined,
    };
    const third = cache.build(updatedCtx);
    expect(third.cold).not.toBe(first.cold);
    expect(third.cold.trophyBonuses).not.toBe(first.cold.trophyBonuses);
    expect(third.cold.trophyBonuses.collectedCount).toBe(1);
    expect(third.cold.weaponMasteryBonuses).toBe(first.cold.weaponMasteryBonuses);

    engine.destroy();
  });

  it('isolates snapshot objects and nested OfferedBlessing elements from external mutation of engine state', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');

    const internal = engine as unknown as {
      effectiveStats: { damage: number; unlockedSignatureSkills: string[] };
      runState: {
        activeBlessings: { id: string; rarity: string }[];
        pendingBlessingChoices: { id: string; rarity: string }[];
      };
      lastRunSummary: {
        biomeId: string;
        collectedIngredients: Record<string, number>;
        damageBreakdown: { total: number };
      } | null;
      getTrophyBonuses(): { collectedCount: number; completedBiomeIds: string[] };
      getWeaponMasteryBonuses(): { totalStars: number };
      rogueliteController: {
        cachedStats: { maxHp: number; activeSpecialEffects: string[] };
      };
      createSnapshotBuildContext(): SnapshotBuildContext;
    };

    internal.runState.activeBlessings = [{ id: 'blessing_fierce_flame', rarity: 'rare' }];
    internal.runState.pendingBlessingChoices = [{ id: 'blessing_warm_broth', rarity: 'common' }];
    internal.lastRunSummary = {
      biomeId: 'fungal_foyer',
      difficulty: 'standard',
      reachedLayer: 1,
      reason: 'manual_return',
      enemiesDefeated: 3,
      elitesDefeated: 0,
      greenGemsCollected: 0,
      spiceBagsCollected: 0,
      emberCharcoalGained: 0,
      collectedIngredients: { mushroom: 4 },
      unlockedRecipeIds: [],
      newlyUnlockedBiomeId: null,
      triggeredEnding: false,
      damageBreakdown: { basic: 100, signature: 0, blessing: 0, other: 0, total: 100 },
    } as unknown as typeof internal.lastRunSummary;

    const origDamage = internal.effectiveStats.damage;
    const origSigLen = internal.effectiveStats.unlockedSignatureSkills.length;
    const origTrophyCount = internal.getTrophyBonuses().collectedCount;
    const origStars = internal.getWeaponMasteryBonuses().totalStars;
    const origFlag = isFeatureEnabled('prestigeMode');
    const origRlMaxHp = internal.rogueliteController.cachedStats.maxHp;

    const snap = engine.getSnapshot();

    // Attempt to mutate every exposed snapshot sub-object including OfferedBlessing elements
    (snap.effectiveStats as { damage: number }).damage = 99999;
    (snap.effectiveStats.unlockedSignatureSkills as string[]).push('hacked_skill');
    (snap.trophyBonuses as { collectedCount: number }).collectedCount = 77;
    (snap.trophyBonuses.completedBiomeIds as string[]).push('fungal_foyer');
    (snap.weaponMasteryBonuses as { totalStars: number }).totalStars = 99;
    (snap.featureFlags as { prestigeMode: boolean }).prestigeMode = !origFlag;
    (snap.lastRunSummary as { biomeId: string }).biomeId = 'corrupted_biome';
    (snap.lastRunSummary!.collectedIngredients as Record<string, number>).mushroom = 999;
    (snap.lastRunSummary!.damageBreakdown as { total: number }).total = 0;
    (snap.run.activeBlessings[0] as { rarity: string }).rarity = 'epic';
    (snap.run.pendingBlessingChoices[0] as { id: string }).id = 'corrupted_blessing';
    (snap.rogueliteCold.computedStats as { maxHp: number }).maxHp = 12345;
    (snap.rogueliteCold.computedStats.activeSpecialEffects as string[]).push('hacked_effect');

    // Engine internal state must remain completely untouched
    expect(internal.effectiveStats.damage).toBe(origDamage);
    expect(internal.effectiveStats.unlockedSignatureSkills).toHaveLength(origSigLen);
    expect(internal.getTrophyBonuses().collectedCount).toBe(origTrophyCount);
    expect(internal.getTrophyBonuses().completedBiomeIds).toHaveLength(0);
    expect(internal.getWeaponMasteryBonuses().totalStars).toBe(origStars);
    expect(isFeatureEnabled('prestigeMode')).toBe(origFlag);
    expect(internal.lastRunSummary!.biomeId).toBe('fungal_foyer');
    expect(internal.lastRunSummary!.collectedIngredients.mushroom).toBe(4);
    expect(internal.lastRunSummary!.damageBreakdown.total).toBe(100);
    expect(internal.runState.activeBlessings[0]).toEqual({
      id: 'blessing_fierce_flame',
      rarity: 'rare',
    });
    expect(internal.runState.pendingBlessingChoices[0]).toEqual({
      id: 'blessing_warm_broth',
      rarity: 'common',
    });
    expect(internal.rogueliteController.cachedStats.maxHp).toBe(origRlMaxHp);
    expect(internal.rogueliteController.cachedStats.activeSpecialEffects).not.toContain(
      'hacked_effect',
    );

    // Also verify mutable rogueliteHot passed into SnapshotCache.build is isolated & detects in-place changes
    const cache = new SnapshotCache();
    const mutableRlHot = {
      ...snap.rogueliteHot,
      active: true,
      hp: 55,
      activeBoss: {
        name: 'Boss',
        nameZh: 'Boss',
        hp: 500,
        maxHp: 500,
        telegraphing: false,
        enraged: false,
      },
      moduleCooldowns: [
        {
          instanceId: 'm1',
          moduleId: 'mod_schnitzel_hammer' as const,
          tier: 1 as const,
          cooldownRatio: 0.5,
        },
      ],
    };
    const ctxWithHot: SnapshotBuildContext = {
      ...internal.createSnapshotBuildContext(),
      rogueliteHot: mutableRlHot,
    };
    const builtHot1 = cache.build(ctxWithHot);
    (builtHot1.hot.rogueliteHot as { hp: number }).hp = 1;
    (builtHot1.hot.rogueliteHot.activeBoss as { hp: number }).hp = 1;
    (builtHot1.hot.rogueliteHot.moduleCooldowns[0] as { cooldownRatio: number }).cooldownRatio = 0;
    expect(mutableRlHot.hp).toBe(55);
    expect(mutableRlHot.activeBoss.hp).toBe(500);
    expect(mutableRlHot.moduleCooldowns[0]!.cooldownRatio).toBe(0.5);

    engine.destroy();
  });
});
