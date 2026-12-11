import { describe, expect, it } from 'vitest';
import { GOBLIN_WAITER_CONFIG } from '@/config/constants';
import { getGoblinWaiterSpeedMult, SKILL_NODES_BY_ID, SWIFT_SERVING_SKILL_ID } from '@/data';
import { createDefaultSaveData, SaveManager } from '@/game/core/SaveManager';
import {
  CookingSystem,
  computeGoblinWaiterWalkSpeed,
  VIP_CUSTOMER_SPAWN_CHANCE,
} from './CookingSystem';
import { computeEffectiveStats, computeSkillNodeCost } from './ProgressionSystem';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Kitchen Waiter Rework & Swift Serving Skill', () => {
  it('places 8-level bottom_swift_serving directly below bottom_goblin_server with Gold+Green Gem pricing and safe legacy save defaults', () => {
    const serverNode = SKILL_NODES_BY_ID.get('bottom_goblin_server');
    const swiftNode = SKILL_NODES_BY_ID.get(SWIFT_SERVING_SKILL_ID);
    const prospectingNode = SKILL_NODES_BY_ID.get('bottom_ember_prospecting');

    expect(serverNode).toBeDefined();
    expect(swiftNode).toBeDefined();
    expect(prospectingNode).toBeDefined();

    expect(swiftNode!.branch).toBe('bottom');
    expect(swiftNode!.maxLevel).toBe(8);
    expect(swiftNode!.prerequisites).toEqual(['bottom_goblin_server']);
    expect(swiftNode!.stovePos).toEqual({
      x: serverNode!.stovePos.x,
      y: serverNode!.stovePos.y + 1,
    });

    // Matches sibling Tier-3 8-level Gold + Green Gem curve with 0 Red Gems at every level
    expect(swiftNode!.costCurve).toEqual(prospectingNode!.costCurve);
    for (let lv = 0; lv < swiftNode!.maxLevel; lv += 1) {
      const cost = computeSkillNodeCost(swiftNode!, lv);
      expect(cost.gold).toBeGreaterThan(0);
      expect(cost.greenGems).toBeGreaterThan(0);
      expect(cost.redGems).toBeUndefined();
    }

    // Legacy saves without bottom_swift_serving default cleanly to level 0 while preserving bottom_goblin_server
    const legacy = createDefaultSaveData();
    legacy.skillLevels.bottom_goblin_server = 4;
    delete legacy.skillLevels[SWIFT_SERVING_SKILL_ID];
    const storageKey = 'test_legacy_swift_serving_save';
    const saveManager = new SaveManager(
      storageKey,
      createMemoryStorage({ [storageKey]: JSON.stringify(legacy) }),
    );
    const loaded = saveManager.load();
    expect(loaded.skillLevels.bottom_goblin_server).toBe(4);
    expect(loaded.skillLevels[SWIFT_SERVING_SKILL_ID] ?? 0).toBe(0);

    const stats = computeEffectiveStats(loaded.skillLevels);
    expect(stats.goblinServerCount).toBe(2);
    expect(stats.goblinServerAutoSeason).toBe(true);
    expect(stats.goblinServerVipPriority).toBe(true);
    expect(stats.goblinServerSpeedMult).toBeCloseTo(getGoblinWaiterSpeedMult(0), 5);
  });

  it('grants 1 waiter at Lv1 without auto-season, unlocks auto-season at Lv2, hires 2nd waiter at Lv3, and unlocks VIP priority at Lv4', () => {
    const lv0Stats = computeEffectiveStats({ bottom_goblin_server: 0 });
    const lv1Stats = computeEffectiveStats({ bottom_goblin_server: 1 });
    const lv2Stats = computeEffectiveStats({ bottom_goblin_server: 2 });
    const lv3Stats = computeEffectiveStats({ bottom_goblin_server: 3 });
    const lv4Stats = computeEffectiveStats({ bottom_goblin_server: 4 });

    expect(lv0Stats.goblinServerCount).toBe(0);
    expect(lv0Stats.goblinServerAutoSeason).toBe(false);
    expect(lv1Stats.goblinServerCount).toBe(1);
    expect(lv1Stats.goblinServerAutoSeason).toBe(false);
    expect(lv2Stats.goblinServerCount).toBe(1);
    expect(lv2Stats.goblinServerAutoSeason).toBe(true);
    expect(lv3Stats.goblinServerCount).toBe(2);
    expect(lv3Stats.goblinServerAutoSeason).toBe(true);
    expect(lv4Stats.goblinServerCount).toBe(2);
    expect(lv4Stats.goblinServerAutoSeason).toBe(true);
    expect(lv3Stats.goblinServerVipPriority).toBe(false);
    expect(lv4Stats.goblinServerVipPriority).toBe(true);
    expect(lv4Stats.serveSpeedMult).toBeCloseTo(1, 5);
    expect(lv4Stats.goblinServerSpeedMult).toBeCloseTo(1, 5);

    // Seed queue with Regular customers at the front and a VIP spawned at the back via normal stepKitchen
    const createQueueWithTrailingVip = (): CookingSystem => {
      const cooking = new CookingSystem();
      cooking.init({ emit: () => {} } as never);
      cooking.markReturnedFromDungeon();
      cooking.stepKitchen({
        dtSec: 3.0,
        nearCauldron: false,
        nearCounter: false,
        allowAutoInteract: false,
        goblinCookCount: 0,
        goblinServerCount: 0,
        maxCustomerQueue: 6,
        selectedRecipeId: 'mushroom_soup',
        unlockedRecipes: ['mushroom_soup'],
        inventory: {},
        cookedDishes: {},
        cookSpeedMult: 1,
        dishPriceMult: 1,
        rng: () => VIP_CUSTOMER_SPAWN_CHANCE * 0.5,
        callbacks: {
          onCookStarted: () => {},
          onDishCooked: () => {},
          onDishServed: () => {},
        },
      });
      expect(cooking.getCustomers().length).toBeGreaterThanOrEqual(4);
      expect(Boolean(cooking.getCustomers()[0]?.isVip)).toBe(false);
      expect(cooking.getCustomers().some((c) => Boolean(c.isVip))).toBe(true);
      return cooking;
    };

    // Lv3 (goblinServerVipPriority = false): serves front Regular customer first, still prioritizing Critic recipe
    const cookingLv3 = createQueueWithTrailingVip();
    const lv3Served: Array<{ recipeId: string; isVip: boolean }> = [];
    const lv3Dishes: Record<string, number> = { mushroom_soup: 1, slime_jelly: 1 };
    const lv3Res = cookingLv3.tryServeOne({
      cookedDishes: lv3Dishes,
      dishPriceMult: 1,
      priorityRecipeIds: ['mushroom_soup'],
      prioritizeVipCustomer: lv3Stats.goblinServerVipPriority,
      rng: () => 0.99,
      onDishServed: (recipe, _gold, _seasoned, _featured, isVip) => {
        lv3Served.push({ recipeId: recipe.id, isVip: Boolean(isVip) });
      },
    });
    expect(lv3Res.served).toBe(true);
    expect(lv3Served).toEqual([{ recipeId: 'mushroom_soup', isVip: false }]);
    expect(cookingLv3.getCustomers().some((c) => Boolean(c.isVip))).toBe(true);

    // Lv4 (goblinServerVipPriority = true): serves Critic recipe to VIP customer ahead of Regular customer
    const cookingLv4 = createQueueWithTrailingVip();
    const lv4Served: Array<{ recipeId: string; isVip: boolean }> = [];
    const lv4Dishes: Record<string, number> = { mushroom_soup: 1, slime_jelly: 1 };
    const lv4Res = cookingLv4.tryServeOne({
      cookedDishes: lv4Dishes,
      dishPriceMult: 1,
      priorityRecipeIds: ['mushroom_soup'],
      prioritizeVipCustomer: lv4Stats.goblinServerVipPriority,
      rng: () => 0.99,
      onDishServed: (recipe, _gold, _seasoned, _featured, isVip) => {
        lv4Served.push({ recipeId: recipe.id, isVip: Boolean(isVip) });
      },
    });
    expect(lv4Res.served).toBe(true);
    expect(lv4Served).toEqual([{ recipeId: 'mushroom_soup', isVip: true }]);
    expect(cookingLv4.getCustomers().some((c) => Boolean(c.isVip))).toBe(false);
  });

  it('scales effective waiter speed from 0.75x legacy base at Lv0 -> 0.975x at Lv3 -> 1.35x at Lv8', () => {
    const legacyBase = GOBLIN_WAITER_CONFIG.legacyBaseWalkSpeedPxPerSec;

    const lv0Mult = computeEffectiveStats({ [SWIFT_SERVING_SKILL_ID]: 0 }).goblinServerSpeedMult;
    const lv3Mult = computeEffectiveStats({ [SWIFT_SERVING_SKILL_ID]: 3 }).goblinServerSpeedMult;
    const lv8Mult = computeEffectiveStats({ [SWIFT_SERVING_SKILL_ID]: 8 }).goblinServerSpeedMult;

    expect(lv0Mult).toBeCloseTo(getGoblinWaiterSpeedMult(0), 5);
    expect(lv3Mult).toBeCloseTo(getGoblinWaiterSpeedMult(3), 5);
    expect(lv8Mult).toBeCloseTo(getGoblinWaiterSpeedMult(8), 5);

    const lv0WalkSpeed = computeGoblinWaiterWalkSpeed(lv0Mult, 1);
    const lv3WalkSpeed = computeGoblinWaiterWalkSpeed(lv3Mult, 1);
    const lv8WalkSpeed = computeGoblinWaiterWalkSpeed(lv8Mult, 1);

    expect(lv0WalkSpeed / legacyBase).toBeCloseTo(GOBLIN_WAITER_CONFIG.baseWalkSpeedScale, 5);
    expect(lv3WalkSpeed / legacyBase).toBeCloseTo(
      GOBLIN_WAITER_CONFIG.baseWalkSpeedScale * lv3Mult,
      5,
    );
    expect(lv8WalkSpeed / legacyBase).toBeCloseTo(
      GOBLIN_WAITER_CONFIG.baseWalkSpeedScale * lv8Mult,
      5,
    );

    // End-to-end trip timing: Lv8 waiter completes a pickup+delivery cycle significantly faster than Lv0
    const measureDeliveryTimeSec = (speedMult: number): number => {
      const cooking = new CookingSystem();
      cooking.init({ emit: () => {} } as never);
      const cookedDishes: Record<string, number> = { mushroom_soup: 1 };
      let served = false;
      let elapsedSec = 0;
      const dtSec = 0.02;
      while (!served && elapsedSec < 10) {
        cooking.stepKitchen({
          dtSec,
          nearCauldron: false,
          nearCounter: false,
          allowAutoInteract: false,
          goblinCookCount: 0,
          goblinServerCount: 1,
          goblinServerSpeedMult: speedMult,
          goblinServerVipPriority: false,
          selectedRecipeId: 'mushroom_soup',
          unlockedRecipes: ['mushroom_soup'],
          inventory: {},
          cookedDishes,
          cookSpeedMult: 1,
          dishPriceMult: 1,
          rng: () => 0.99,
          callbacks: {
            onCookStarted: () => {},
            onDishCooked: () => {},
            onDishServed: () => {
              served = true;
            },
          },
        });
        elapsedSec += dtSec;
      }
      expect(served).toBe(true);
      return elapsedSec;
    };

    const lv0TripSec = measureDeliveryTimeSec(lv0Mult);
    const lv8TripSec = measureDeliveryTimeSec(lv8Mult);
    expect(lv8TripSec).toBeLessThan(lv0TripSec * 0.65);
  });

  it('does not auto-season dishes at Lv1 and enables waiter auto-seasoning at Lv2+', () => {
    const runSingleWaiterServe = (
      autoSeason: boolean,
    ): { served: boolean; seasoned: boolean; remainingBags: number } => {
      const cooking = new CookingSystem();
      cooking.init({ emit: () => {} } as never);
      const cookedDishes: Record<string, number> = { mushroom_soup: 1 };
      const carriedDishes: Record<string, number> = {};
      const seasoningState = { seasoningBags: 2, seasonedDishCount: 0 };
      let served = false;
      let seasoned = false;
      const dtSec = 0.02;
      for (let t = 0; t < 10 && !served; t += dtSec) {
        cooking.stepKitchen({
          dtSec,
          nearCauldron: false,
          nearCounter: false,
          allowAutoInteract: false,
          goblinCookCount: 0,
          goblinServerCount: 1,
          goblinServerSpeedMult: 1,
          goblinServerAutoSeason: autoSeason,
          goblinServerVipPriority: false,
          selectedRecipeId: 'mushroom_soup',
          unlockedRecipes: ['mushroom_soup'],
          inventory: {},
          cookedDishes,
          carriedDishes,
          cookSpeedMult: 1,
          dishPriceMult: 1,
          seasoningUnlocked: true,
          seasoningState,
          rng: () => 0.99,
          callbacks: {
            onCookStarted: () => {},
            onDishCooked: () => {},
            onDishServed: (_recipe, _gold, isSeasoned) => {
              served = true;
              seasoned = Boolean(isSeasoned);
            },
          },
        });
      }
      return { served, seasoned, remainingBags: seasoningState.seasoningBags };
    };

    const lv1Result = runSingleWaiterServe(
      computeEffectiveStats({ bottom_goblin_server: 1 }).goblinServerAutoSeason,
    );
    expect(lv1Result.served).toBe(true);
    expect(lv1Result.seasoned).toBe(false);
    expect(lv1Result.remainingBags).toBe(2);

    const lv2Result = runSingleWaiterServe(
      computeEffectiveStats({ bottom_goblin_server: 2 }).goblinServerAutoSeason,
    );
    expect(lv2Result.served).toBe(true);
    expect(lv2Result.seasoned).toBe(true);
    expect(lv2Result.remainingBags).toBe(1);
  });
});
