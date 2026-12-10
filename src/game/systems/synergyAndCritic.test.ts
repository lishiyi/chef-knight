import { describe, expect, it } from 'vitest';
import { HP_PER_CHEF_HAT } from '@/config/constants';
import {
  aggregateRunBlessings,
  BLESSING_SYNERGIES,
  BLESSINGS_BY_ID,
  type BlessingId,
  CRITIC_COOLDOWN_DAYS,
  CRITIC_REPUTATION_DISHES,
  CRITIC_REWARD_SPICE_BAGS,
  CRITIC_STAY_DAYS,
  canGourmetCriticArrive,
  computeActiveSynergies,
  computeGourmetCriticReward,
  findSynergyMatchForCandidate,
  getCriticGreenGemSubsidy,
  type OfferedBlessing,
  RECIPES_BY_ID,
  rollBlessingChoices,
  rollGourmetCriticOrder,
} from '@/data';
import { GameEngine, SaveManager, type StorageBackend } from '@/game/core';
import { createMemoryStorage } from '@/test/testHelpers';

function createTestEngine(storage: StorageBackend = createMemoryStorage()): GameEngine {
  return new GameEngine(new SaveManager('test_synergy_critic', storage));
}

describe('Phase 2D: 6 Blessing Synergies & Reworked 3-Day Gourmet Critic', () => {
  it('defines 6 unique two-blessing synergies with additive/mechanical bonuses and cap of 1 per run', () => {
    expect(BLESSING_SYNERGIES).toHaveLength(6);

    for (const syn of BLESSING_SYNERGIES) {
      const pairActive: OfferedBlessing[] = [
        { id: syn.pair[0], rarity: 'rare' },
        { id: syn.pair[1], rarity: 'rare' },
      ];
      const activeIds = computeActiveSynergies(pairActive);
      expect(activeIds).toEqual([syn.id]);

      // Candidate preview helper flags partner before completion, and returns null once completed
      const halfActive: OfferedBlessing[] = [{ id: syn.pair[0], rarity: 'rare' }];
      expect(findSynergyMatchForCandidate(syn.pair[1], halfActive)?.id).toBe(syn.id);
      expect(findSynergyMatchForCandidate(syn.pair[0], halfActive)).toBeNull();
      expect(findSynergyMatchForCandidate(syn.pair[1], pairActive)).toBeNull();
    }

    // Aggregate checks: Blazing Whirlwind + Thunder Oil + Grand Blade + Golden Hunt + Treasure Vault + Tempest Breach
    const bw = aggregateRunBlessings([
      { id: 'blessing_fierce_flame', rarity: 'common' },
      { id: 'blessing_swift_chop', rarity: 'common' },
    ]);
    expect(bw.blazingWhirlwindEvery).toBe(5);
    expect(bw.blazingWhirlwindDmgBonus).toBeCloseTo(0.35, 5);

    const emberCommonRatio =
      BLESSINGS_BY_ID.get('blessing_ember_splash')!.tiers.common.splashRatio!;
    const to = aggregateRunBlessings([
      { id: 'blessing_crit_sear', rarity: 'common' },
      { id: 'blessing_ember_splash', rarity: 'common' },
    ]);
    expect(to.critGuaranteedSplash).toBe(true);
    expect(to.splashRadiusMult).toBeCloseTo(1.25, 5);
    expect(to.splashRatio).toBeCloseTo(emberCommonRatio + 0.1, 5);

    const sigOverclockCommonCd = BLESSINGS_BY_ID.get('blessing_signature_overclock')!.tiers.common
      .sigCdReduction!;
    const gb = aggregateRunBlessings([
      { id: 'blessing_wide_cleave', rarity: 'common' },
      { id: 'blessing_signature_overclock', rarity: 'common' },
    ]);
    expect(gb.grandBladeWavePowerRatio).toBeCloseTo(0.45, 5);
    expect(gb.sigCdMult).toBeCloseTo(1 - (sigOverclockCommonCd + 0.08), 5);

    const gh = aggregateRunBlessings([
      { id: 'blessing_elite_magnet', rarity: 'common' },
      { id: 'blessing_bountiful_pot', rarity: 'common' },
    ]);
    expect(gh.goldenHuntExtraIngredients).toBe(2);
    expect(gh.goldenHuntExtraGems).toBe(1);

    const tv = aggregateRunBlessings([
      { id: 'blessing_gem_radar', rarity: 'common' },
      { id: 'blessing_chest_feast', rarity: 'common' },
    ]);
    expect(tv.treasureVaultChestTimeSec).toBe(2);
    expect(tv.treasureVaultFirstChestSpice).toBe(1);

    const tb = aggregateRunBlessings([
      { id: 'blessing_momentum_dash', rarity: 'common' },
      { id: 'blessing_rush_quota', rarity: 'common' },
    ]);
    expect(tb.tempestDescentTimeSec).toBe(4);
    expect(tb.tempestDescentHealHats).toBe(1);
    expect(tb.moveSpeedMult).toBeCloseTo(1.08, 5);
  });

  it('weights synergy partners higher when rolling layer 3–4 blessing choices', () => {
    let seed = 1337;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const trials = 400;
    let partnerHits = 0;
    const offered = new Set<BlessingId>(['blessing_fierce_flame']);
    const held = new Set<BlessingId>(['blessing_fierce_flame']);

    for (let i = 0; i < trials; i += 1) {
      const picks = rollBlessingChoices({
        nextLayer: 3,
        offeredIdsThisRun: offered,
        activeBlessingIds: held,
        hpRatio: 1,
        rng,
      });
      if (picks.some((p) => p.id === 'blessing_swift_chop')) {
        partnerHits += 1;
      }
    }
    // Unweighted chance among 5 remaining offense blessings is 20%; 2.8x weight gives ~41%
    expect(partnerHits / trials).toBeGreaterThan(0.32);
  });

  it('adjusts Layer 4 pre-boss weights (downweights chest_feast & elite_magnet, upweights hunter_instinct) and triggers immediate Tempest Breach time + heal on awakening', () => {
    let seed = 4242;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const trials = 1200;
    let chestFeastL2 = 0;
    let chestFeastL4 = 0;
    let eliteMagnetL2 = 0;
    let eliteMagnetL4 = 0;
    let hunterL2 = 0;
    let hunterL4 = 0;

    for (let i = 0; i < trials; i += 1) {
      const l2 = rollBlessingChoices({
        nextLayer: 2,
        offeredIdsThisRun: new Set(),
        hpRatio: 1,
        rng,
      });
      const l4 = rollBlessingChoices({
        nextLayer: 4,
        offeredIdsThisRun: new Set(),
        hpRatio: 1,
        rng,
      });
      if (l2.some((p) => p.id === 'blessing_chest_feast')) chestFeastL2 += 1;
      if (l4.some((p) => p.id === 'blessing_chest_feast')) chestFeastL4 += 1;
      if (l2.some((p) => p.id === 'blessing_elite_magnet')) eliteMagnetL2 += 1;
      if (l4.some((p) => p.id === 'blessing_elite_magnet')) eliteMagnetL4 += 1;
      if (l2.some((p) => p.id === 'blessing_hunter_instinct')) hunterL2 += 1;
      if (l4.some((p) => p.id === 'blessing_hunter_instinct')) hunterL4 += 1;
    }

    expect(chestFeastL4).toBeLessThan(chestFeastL2 * 0.7);
    expect(eliteMagnetL4).toBeLessThan(eliteMagnetL2 * 0.7);
    expect(hunterL4).toBeGreaterThan(hunterL2 * 1.2);

    // Awakening synergy_tempest_breach at Layer 4 immediately grants +4s countdown and +1 hat heal
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    engine.skipToNextLayer();
    expect(engine.getSnapshot().run.layerIndex).toBe(4);

    const internal = engine as unknown as {
      runState: {
        activeBlessings: OfferedBlessing[];
        pendingBlessingChoices: OfferedBlessing[];
        timeRemainingSec: number;
      };
      activeModal: string;
      combatSystem: import('./CombatSystem').CombatSystem;
    };
    internal.runState.activeBlessings = [{ id: 'blessing_momentum_dash', rarity: 'common' }];
    internal.runState.pendingBlessingChoices = [{ id: 'blessing_rush_quota', rarity: 'common' }];
    internal.activeModal = 'blessing';
    internal.combatSystem.playerHealth.current = Math.max(
      10,
      internal.combatSystem.playerHealth.max - HP_PER_CHEF_HAT,
    );
    const hpBefore = internal.combatSystem.playerHealth.current;
    const timeBefore = internal.runState.timeRemainingSec;

    expect(engine.selectBlessing('blessing_rush_quota')).toBe(true);
    const after = engine.getSnapshot();
    expect(after.run.activeSynergyIds).toEqual(['synergy_tempest_breach']);
    expect(after.run.timeRemainingSec).toBeCloseTo(timeBefore + 4, 3);
    expect(after.player.hp).toBe(Math.min(after.player.maxHp, hpBefore + HP_PER_CHEF_HAT));
    engine.destroy();
  });

  it('activates Blazing Whirlwind synergy toast in GameEngine and resets cleanly after run', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.enterBiomeDungeon('fungal_foyer');

    expect(engine.openDebugSynergyOffer()).toBe(true);
    let snap = engine.getSnapshot();
    expect(snap.activeModal).toBe('blessing');
    expect(snap.run.activeBlessings.some((b) => b.id === 'blessing_fierce_flame')).toBe(true);
    expect(snap.run.pendingBlessingChoices.some((c) => c.id === 'blessing_swift_chop')).toBe(true);

    // Selecting partner activates synergy_blazing_whirlwind + toast
    expect(engine.selectBlessing('blessing_swift_chop')).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.run.activeSynergyIds).toEqual(['synergy_blazing_whirlwind']);
    expect(snap.synergyToast?.synergyId).toBe('synergy_blazing_whirlwind');
    expect(snap.synergyToast?.nameZh).toBe('烈火连斩');

    // Run end clears active synergies cleanly
    engine.forceTimeoutSettlement();
    expect(engine.getSnapshot().run.activeSynergyIds).toEqual([]);
  });

  it('Gourmet Critic pure economy strictly grants 0 Red Gems and scales Green Gem subsidy gently', () => {
    expect(getCriticGreenGemSubsidy(1)).toBe(2);
    expect(getCriticGreenGemSubsidy(2)).toBe(2);
    expect(getCriticGreenGemSubsidy(3)).toBe(5);
    expect(getCriticGreenGemSubsidy(4)).toBe(5);
    expect(getCriticGreenGemSubsidy(5)).toBe(10);
    expect(getCriticGreenGemSubsidy(6)).toBe(10);
    expect(getCriticGreenGemSubsidy(7)).toBe(16);
    expect(getCriticGreenGemSubsidy(8)).toBe(16);

    expect(
      canGourmetCriticArrive({
        businessDay: 2,
        unlockedRecipeCount: 4,
        nextEligibleDay: 0,
      }),
    ).toBe(false);
    expect(
      canGourmetCriticArrive({
        businessDay: 4,
        unlockedRecipeCount: 2,
        nextEligibleDay: 0,
      }),
    ).toBe(false);
    expect(
      canGourmetCriticArrive({
        businessDay: 3,
        unlockedRecipeCount: 3,
        nextEligibleDay: 0,
      }),
    ).toBe(false);
    expect(
      canGourmetCriticArrive({
        businessDay: 4,
        unlockedRecipeCount: 3,
        nextEligibleDay: 0,
      }),
    ).toBe(true);

    const order = rollGourmetCriticOrder({
      visitSeq: 1,
      businessDay: 4,
      unlockedRecipes: ['mushroom_soup', 'tomato_broth', 'garlic_shrimp_bowl'],
      unlockedBiomes: ['fungal_foyer', 'seafood_sewers'],
      inventory: { mushroom: 10 },
      rng: () => 0.1,
    });
    expect(order).not.toBeNull();
    expect(order!.arrivedDay).toBe(4);
    expect(order!.expiresAfterDay).toBe(4 + CRITIC_STAY_DAYS - 1);
    expect(order!.items).toHaveLength(2);
    // Dish A prefers cookable recipe (mushroom_soup), Dish B prefers another biome (sewer_shrimp_soup)
    expect(order!.items[0]!.recipeId).toBe('mushroom_soup');
    expect(order!.items[1]!.sourceBiomeId).toBe('seafood_sewers');

    const reward = computeGourmetCriticReward({
      items: order!.items,
      dishPriceMult: 2,
      recipeCookCounts: {},
      highestBiomeOrder: 2,
    });
    expect(reward.redGems).toBe(0);
    expect(reward.spiceBags).toBe(CRITIC_REWARD_SPICE_BAGS);
    expect(reward.greenGems).toBe(2);
    expect(reward.reputationDishes).toBe(CRITIC_REPUTATION_DISHES);
    expect(reward.reputationTipBonus).toBe(0.5);
    expect(reward.gold).toBeGreaterThan(40);

    const endgameReward = computeGourmetCriticReward({
      items: order!.items,
      dishPriceMult: 2,
      recipeCookCounts: {},
      highestBiomeOrder: 8,
    });
    expect(endgameReward.greenGems).toBe(16);
    expect(endgameReward.spiceBags).toBe(8);
  });

  it('Gourmet Critic survives dungeon trips across 4 business days and respects 4-day cooldown in SaveData', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    expect(engine.triggerDebugCriticVisit()).toBe(true);

    let snap = engine.getSnapshot();
    expect(snap.gourmetCritic.active).toBe(true);
    expect(snap.gourmetCritic.daysRemaining).toBe(CRITIC_STAY_DAYS);
    expect(CRITIC_STAY_DAYS).toBe(4);
    expect(CRITIC_COOLDOWN_DAYS).toBe(4);
    const visitSeq = snap.gourmetCritic.visitSeq;

    // Enter a dungeon (businessDay increments 3 -> 4), settle, and return to kitchen
    engine.enterBiomeDungeon('fungal_foyer');
    engine.forceTimeoutSettlement();
    engine.goToScene('kitchen');

    snap = engine.getSnapshot();
    expect(snap.businessDay).toBe(4);
    expect(snap.gourmetCritic.active).toBe(true);
    expect(snap.gourmetCritic.visitSeq).toBe(visitSeq);
    expect(snap.gourmetCritic.daysRemaining).toBe(CRITIC_STAY_DAYS - 1);

    // Voluntary dismiss works with zero penalty and enters 4-day cooldown (nextEligibleDay = 4 + 4 = 8)
    expect(engine.dismissGourmetCritic()).toBe(true);
    snap = engine.getSnapshot();
    expect(snap.gourmetCritic.active).toBe(false);

    // Days 5, 6, 7 stay on cooldown
    for (let d = 5; d < 4 + CRITIC_COOLDOWN_DAYS; d += 1) {
      engine.enterBiomeDungeon('fungal_foyer');
      engine.forceTimeoutSettlement();
      engine.goToScene('kitchen');
      expect(engine.getSnapshot().businessDay).toBe(d);
      expect(engine.getSnapshot().gourmetCritic.active).toBe(false);
    }

    // Day 8 (= 4 + CRITIC_COOLDOWN_DAYS) critic returns automatically with 4-day stay!
    engine.enterBiomeDungeon('fungal_foyer');
    engine.forceTimeoutSettlement();
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().businessDay).toBe(4 + CRITIC_COOLDOWN_DAYS);
    expect(engine.getSnapshot().gourmetCritic.active).toBe(true);
    expect(engine.getSnapshot().gourmetCritic.daysRemaining).toBe(CRITIC_STAY_DAYS);
  });

  it('completes Gourmet Critic order via kitchen serving with 0 Red Gems gained and activates +30% 3-dish reputation tip', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    expect(engine.triggerDebugCriticVisit()).toBe(true);

    const beforeRedGems = engine.getSnapshot().currencies.redGems;
    const beforeGreenGems = engine.getSnapshot().currencies.greenGems;
    const beforeSpice = engine.getSnapshot().cooking.seasoningBags;
    const items = engine.getSnapshot().gourmetCritic.items;
    expect(items).toHaveLength(2);

    // Helper to ensure a waiting customer & serve 1 bowl cleanly
    const stepKitchen = (sec: number) => {
      const steps = Math.ceil(sec / (1 / 60));
      for (let s = 0; s < steps; s += 1) {
        engine.stepSimulationForTest(1 / 60);
      }
    };

    // Cook and serve 2 bowls of each requested dish
    for (const item of items) {
      expect(engine.selectRecipeFromCritic(item.recipeId)).toBe(true);
      for (let i = 0; i < item.requiredCount; i += 1) {
        expect(engine.craftCurrentDishInstant()).toBe(true);
        stepKitchen(2.5);
        engine.triggerServeNow();
        stepKitchen(0.6);
      }
    }

    const after = engine.getSnapshot();
    expect(after.gourmetCritic.active).toBe(false);
    expect(after.gourmetCritic.celebrating).toBe(true);
    expect(after.gourmetCritic.reviewsCompleted).toBe(1);
    expect(after.gourmetCritic.reputationDishesRemaining).toBe(CRITIC_REPUTATION_DISHES);
    // Strictly ZERO Red Gems added!
    expect(after.currencies.redGems).toBe(beforeRedGems);
    expect(after.currencies.greenGems).toBeGreaterThan(beforeGreenGems);
    expect(after.cooking.seasoningBags).toBeGreaterThanOrEqual(
      beforeSpice + CRITIC_REWARD_SPICE_BAGS,
    );

    // Next dish served consumes 1 reputation dish and grants extra +30% gold tip
    expect(engine.craftCurrentDishInstant()).toBe(true);
    stepKitchen(2.5);
    engine.triggerServeNow();
    stepKitchen(0.6);
    expect(engine.getSnapshot().gourmetCritic.reputationDishesRemaining).toBe(
      CRITIC_REPUTATION_DISHES - 1,
    );
  });

  it('prioritizes cooking affordable Gourmet Critic dishes before non-critic recipes and stops once quota is cooked', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    expect(engine.triggerDebugCriticVisit()).toBe(true);

    const criticItems = engine.getSnapshot().gourmetCritic.items;
    expect(criticItems.length).toBe(2);
    const firstCriticId = criticItems[0]!.recipeId;
    const secondCriticId = criticItems[1]!.recipeId;
    const criticIdSet = new Set([firstCriticId, secondCriticId]);

    // Pick a different unlocked recipe (e.g. from Biome 1/2) that is NOT requested by the critic
    const nonCriticRecipe = engine
      .getSnapshot()
      .unlockedRecipes.find((id) => !criticIdSet.has(id))!;
    expect(nonCriticRecipe).toBeDefined();

    // Grant abundant ingredients for both critic dishes AND the non-critic recipe
    for (const rid of [firstCriticId, secondCriticId, nonCriticRecipe]) {
      const def = RECIPES_BY_ID.get(rid)!;
      for (const req of def.ingredients) {
        engine.grantDebugIngredient(req.ingredientId, req.quantity * 5);
      }
    }

    // Select the non-critic recipe explicitly, then cook -> cauldron MUST prioritize the first cookable critic dish!
    expect(engine.selectRecipe(nonCriticRecipe)).toBe(true);
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe(firstCriticId);
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe(firstCriticId);

    // Finish boiling all required bowls for firstCriticId (requiredCount bowls in hand)
    const stepCook = (sec: number) => {
      const steps = Math.ceil(sec / (1 / 60));
      for (let s = 0; s < steps; s += 1) {
        engine.stepSimulationForTest(1 / 60);
      }
    };
    stepCook(5.0);
    for (let i = 1; i < criticItems[0]!.requiredCount; i += 1) {
      expect(engine.triggerCookNow()).toBe(true);
      expect(engine.getSnapshot().cooking.cookingRecipeId).toBe(firstCriticId);
      stepCook(5.0);
    }

    // Once firstCriticId has enough cooked bowls in hand, next cook MUST automatically prioritize secondCriticId!
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe(secondCriticId);
    stepCook(5.0);
    for (let i = 1; i < criticItems[1]!.requiredCount; i += 1) {
      expect(engine.triggerCookNow()).toBe(true);
      expect(engine.getSnapshot().cooking.cookingRecipeId).toBe(secondCriticId);
      stepCook(5.0);
    }

    // Once ALL critic dishes are prepared in hand, selecting nonCriticRecipe cooks nonCriticRecipe normally!
    expect(engine.selectRecipe(nonCriticRecipe)).toBe(true);
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe(nonCriticRecipe);

    engine.destroy();
  });
});
