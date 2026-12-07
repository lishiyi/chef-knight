import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { RECIPES_BY_ID } from '@/data';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager } from '@/game/core/SaveManager';
import { createMemoryStorage } from '@/test/testHelpers';
import { CookingSystem } from './CookingSystem';

describe('M3 Cooking & Goblin Serving Loop', () => {
  it('enforces atomic deduction & debounce against rapid repeated cook clicks', () => {
    const engine = new GameEngine(new SaveManager('test_m3_debounce', createMemoryStorage()));
    engine.goToScene('kitchen');
    engine.grantDebugIngredient('mushroom', 4);

    // Spam 10 cook triggers on the same frame -> must only start 1 pot & deduct 2 mushrooms once
    let startedCount = 0;
    for (let i = 0; i < 10; i += 1) {
      if (engine.triggerCookNow()) startedCount += 1;
    }

    expect(startedCount).toBe(1);
    const snap = engine.getSnapshot();
    expect(snap.cooking.isCooking).toBe(true);
    expect(snap.inventory['mushroom']).toBe(2);
    engine.destroy();
  });

  it('cooks Mushroom Soup in 2.5s and serves it to a queued goblin for +10 Gold', () => {
    const storage = createMemoryStorage();
    const saveManager = new SaveManager('test_m3_loop', storage);
    const engine = new GameEngine(saveManager);
    engine.goToScene('kitchen');
    engine.grantDebugIngredient('mushroom', 2);

    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().inventory['mushroom'] ?? 0).toBe(0);

    // Advance 2.6s (> 2.5s Mushroom Soup cook time)
    const ticks = Math.ceil(2.6 / FIXED_TIMESTEP_SEC);
    for (let i = 0; i < ticks; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }

    const cookedSnap = engine.getSnapshot();
    expect(cookedSnap.cooking.isCooking).toBe(false);
    expect(cookedSnap.cookedDishes['mushroom_soup']).toBe(1);
    expect(cookedSnap.cooking.totalCookedDishes).toBe(1);
    expect(cookedSnap.cooking.potDishCount).toBe(1);
    expect(cookedSnap.cooking.carriedDishCount).toBe(0);
    expect(cookedSnap.cooking.queuedCustomers).toBeGreaterThanOrEqual(1);

    // Cannot serve while dish is still sitting at the cauldron (not yet picked up onto head)
    expect(engine.triggerServeNow()).toBe(false);

    // Walk/pick up from cauldron onto head
    expect(engine.pickupPotDishes()).toBe(1);
    expect(engine.getSnapshot().cooking.potDishCount).toBe(0);
    expect(engine.getSnapshot().cooking.carriedDishCount).toBe(1);

    // Spam serve 10x in same frame -> must serve only 1 dish and award exact +5 Gold
    let servedCount = 0;
    for (let i = 0; i < 10; i += 1) {
      if (engine.triggerServeNow()) servedCount += 1;
    }
    expect(servedCount).toBe(1);

    const servedSnap = engine.getSnapshot();
    expect(servedSnap.cookedDishes['mushroom_soup'] ?? 0).toBe(0);
    expect(servedSnap.currencies.gold).toBe(5);

    // Verify persistence across reload
    const reloaded = saveManager.load();
    expect(reloaded.currencies.gold).toBe(5);
    engine.destroy();
  });

  it('auto-selects highest unlocked recipe and preserves in-progress boil when switching recipes', () => {
    const engine = new GameEngine(new SaveManager('test_m3_switch', createMemoryStorage()));
    engine.goToScene('kitchen');
    engine.grantDebugIngredient('mushroom', 4);
    engine.grantDebugIngredient('tomato', 4);

    // Start boiling Mushroom Soup
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe('mushroom_soup');

    // Unlock higher-tier Biome 1 recipes -> cauldron auto-selects highest tier (arachnid_omelette)
    engine.unlockAllBiome1Recipes();
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('arachnid_omelette');
    // Switch manually to tomato_broth mid-boil
    expect(engine.selectRecipe('tomato_broth')).toBe(true);
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('tomato_broth');
    // In-progress pot still finishes mushroom_soup without losing paid ingredients
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe('mushroom_soup');

    const ticks = Math.ceil(2.6 / FIXED_TIMESTEP_SEC);
    for (let i = 0; i < ticks; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().cookedDishes['mushroom_soup']).toBe(1);

    // Next cook uses newly selected tomato_broth (2 tomatoes, 3.0s, 10 Gold)
    expect(engine.triggerCookNow()).toBe(true);
    expect(engine.getSnapshot().cooking.cookingRecipeId).toBe('tomato_broth');
    expect(engine.getSnapshot().inventory['tomato']).toBe(2);

    const ticks2 = Math.ceil(3.1 / FIXED_TIMESTEP_SEC);
    for (let i = 0; i < ticks2; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().cookedDishes['tomato_broth']).toBe(1);
    expect(engine.getSnapshot().cooking.potDishCount).toBe(2);
    expect(engine.getSnapshot().cooking.carriedDishCount).toBe(0);

    // Pick up all ready dishes from pot onto head (unlimited stack)
    expect(engine.pickupPotDishes()).toBe(2);
    expect(engine.getSnapshot().cooking.potDishCount).toBe(0);
    expect(engine.getSnapshot().cooking.carriedDishCount).toBe(2);

    // Best dish served first -> Tomato Broth before Mushroom Soup
    const tomatoBrothPrice = RECIPES_BY_ID.get('tomato_broth')!.sellPriceGold;
    expect(engine.triggerServeNow()).toBe(true);
    expect(engine.getSnapshot().currencies.gold).toBe(tomatoBrothPrice);
    engine.destroy();
  });

  it('prioritizes hired Goblin Waiters over passive player auto-pickup at cauldron while letting player stack overflow', () => {
    const cooking = new CookingSystem();
    const cookedDishes: Record<string, number> = { mushroom_soup: 1 };
    const carriedDishes: Record<string, number> = {};
    const callbacks = {
      onCookStarted: () => {},
      onDishCooked: () => {},
      onDishServed: () => {},
    };

    // With 1 hired Goblin Waiter and only 1 dish in pot, player standing near cauldron leaves it for the waiter
    cooking.stepKitchen({
      dtSec: 0.05,
      nearCauldron: true,
      nearCounter: false,
      allowAutoInteract: true,
      goblinCookCount: 0,
      goblinServerCount: 1,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes,
      carriedDishes,
      cookSpeedMult: 1,
      dishPriceMult: 1,
      callbacks,
    });
    expect(cookedDishes['mushroom_soup']).toBe(1);
    expect(carriedDishes['mushroom_soup'] ?? 0).toBe(0);

    // When dishes overflow beyond hired waiter count (3 dishes vs 1 waiter), player picks up the 2 overflow dishes
    cookedDishes['mushroom_soup'] = 3;
    cooking.stepKitchen({
      dtSec: 0.05,
      nearCauldron: true,
      nearCounter: false,
      allowAutoInteract: true,
      goblinCookCount: 0,
      goblinServerCount: 1,
      selectedRecipeId: 'mushroom_soup',
      unlockedRecipes: ['mushroom_soup'],
      inventory: {},
      cookedDishes,
      carriedDishes,
      cookSpeedMult: 1,
      dishPriceMult: 1,
      callbacks,
    });
    expect(cookedDishes['mushroom_soup']).toBe(1);
    expect(carriedDishes['mushroom_soup']).toBe(2);
  });
});
