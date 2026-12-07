import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_SEC } from '@/config/constants';
import { BIOMES, INGREDIENTS_BY_ID, RECIPES, RECIPES_BY_ID, SKILL_TREE_NODES } from '@/data';
import {
  CombatSystem,
  CookingSystem,
  computeEffectiveStats,
  computeLayerMoraleDamageMult,
  countAffordableSkills,
  distancePointToRect,
  FEATURED_RECIPE_MULTIPLIER,
  SpawnSystem,
} from '@/game/systems';
import { GameEngine, getDungeonLayout, SaveManager } from './index';

describe('Original-Faithful 5 Gameplay Polish Optimizations', () => {
  it('1. Signature Mastery evolves Spinning Spatulas (2->3->4), Rolling Pin grants 3s Adrenaline Boost, and Over-the-Door scales layer damage', () => {
    const engine = new GameEngine(new SaveManager('test_sig_mastery', null));
    engine.goToScene('kitchen');
    engine.maxAllSkills();
    engine.goToScene('dungeon');

    const l1Snap = engine.getSnapshot();
    expect(l1Snap.effectiveStats.signatureMasteryLevel).toBe(4);
    expect(l1Snap.run.layerDamageMult).toBeCloseTo(1.0, 5);

    // Advance to Layer 2 and verify Over-the-Door layer damage multiplier scales with maxed right_golden_hour
    const goldenHourMax = SKILL_TREE_NODES.find((n) => n.id === 'right_golden_hour')!.maxLevel;
    expect(engine.skipToNextLayer()).toBe(true);
    const l2Snap = engine.getSnapshot();
    expect(l2Snap.run.layerIndex).toBe(2);
    expect(l2Snap.run.layerDamageMult).toBeCloseTo(
      computeLayerMoraleDamageMult(2, goldenHourMax),
      5,
    );

    // Verify Spinning Spatulas scales from 2 (lv0) -> 3 (lv2) -> 4 (lv4) -> 6 (with Spatula Storm Lv3)
    const combat = new CombatSystem();
    expect(combat.getOrbitingSpatulas(0, 0, ['spinning_spatulas'], 0).length).toBe(2);
    expect(combat.getOrbitingSpatulas(0, 0, ['spinning_spatulas'], 2).length).toBe(3);
    expect(combat.getOrbitingSpatulas(0, 0, ['spinning_spatulas'], 4).length).toBe(4);
    expect(combat.getOrbitingSpatulas(0, 0, ['spinning_spatulas'], 4, 3).length).toBe(6);

    // Trigger Rolling Pin in dungeon and verify 3.0s Adrenaline Boost + Tier 3 Dual Hammer activates (Lv6 = Tier 3)
    const stats = computeEffectiveStats({
      top_sig_rolling_pin: 1,
      top_signature_mastery: 6,
      top_sig_schnitzel_hammer: 1,
    });
    const layout = getDungeonLayout('fungal_foyer', 1);
    const spawn = new SpawnSystem();
    spawn.spawnSpecificEnemy({
      enemyId: 'mushroom',
      layout,
      playerX: 400,
      playerY: 400,
      enemies: combat.enemies,
      overridePos: { x: 520, y: 400 },
    });
    combat.syncPlayerStats(stats, 1, false, 1);

    let sawDualHammer = false;
    let sawAdrenaline = false;
    for (let i = 0; i < 160; i += 1) {
      combat.stepCombat({
        dtSec: FIXED_TIMESTEP_SEC,
        layout,
        player: {
          x: 400,
          y: 400,
          vx: 0,
          vy: 0,
          radius: 18,
          aimAngleRad: 0,
          mouseWorldX: 520,
          mouseWorldY: 400,
          isMoving: false,
        },
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: {
          onEnemyDefeated: () => {},
          onLootPicked: () => {},
          onChestOpened: () => {},
          onSpiceBagCollected: () => {},
          onScrollCollected: () => {},
          onSpawnerEmitChild: () => {},
          onSignatureTriggered: () => {},
          onPlaySfx: () => {},
          onHitStop: () => {},
          onCameraShake: () => {},
          onFloatingText: () => {},
        },
      });
      if (combat.getAdrenalineRemainingSec() > 0) {
        sawAdrenaline = true;
      }
      if (combat.thrownHammers.length >= 2) {
        sawDualHammer = true;
      }
    }
    expect(sawAdrenaline).toBe(true);
    expect(sawDualHammer).toBe(true);
  });

  it('2. Kitchen Today Featured Dish gives x1.5 gold and spawns parabolic FlyingDishArc on serve', () => {
    const cooking = new CookingSystem();
    cooking.init(new GameEngine(new SaveManager('test_bus', null)).eventBus);

    const tomatoBroth = RECIPES_BY_ID.get('tomato_broth')!;
    const cookedDishes: Record<string, number> = {
      tomato_broth: 1,
    };

    let earned = 0;
    let wasFeatured = false;
    const res = cooking.tryServeOne({
      cookedDishes,
      dishPriceMult: 1,
      featuredRecipeId: 'tomato_broth',
      sourceX: 312,
      sourceY: 438,
      onDishServed: (_r, gold, _seasoned, featured) => {
        earned = gold;
        wasFeatured = Boolean(featured);
      },
    });

    expect(res.served).toBe(true);
    expect(wasFeatured).toBe(true);
    expect(earned).toBe(Math.round(tomatoBroth.sellPriceGold * FEATURED_RECIPE_MULTIPLIER));
    expect(cooking.getFlyingDishes().length).toBe(1);
    expect(cooking.getFlyingDishes()[0]?.featured).toBe(true);
    expect(cooking.getFlyingDishes()[0]?.startX).toBe(312);
    expect(cooking.getFlyingDishes()[0]?.startY).toBe(438);
  });

  it('3. Biome 2-4 recipes have zero cross-biome ingredient bottlenecks and Layer 1 guarantees first biome scroll + pity', () => {
    for (const recipe of RECIPES) {
      if (recipe.biomeId === 'fungal_foyer') continue;
      for (const req of recipe.ingredients) {
        const ing = INGREDIENTS_BY_ID.get(req.ingredientId);
        expect(ing?.biomeId).toBe(recipe.biomeId);
      }
    }

    // Player enters Biome 2 (Seafood Sewers) with 0 Biome-2 recipes unlocked -> 100% guaranteed scroll on Layer 1 even when rng() returns 0.999
    const spawn = new SpawnSystem();
    const layout = getDungeonLayout('seafood_sewers', 1);
    const scrolls: Array<{ recipeId: string }> = [];
    let outcome: boolean | null = null;
    spawn.populateLayerObjects({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      layout,
      playerX: 400,
      playerY: 400,
      unlockedRecipes: ['mushroom_soup'],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: [],
      scrolls: scrolls as never,
      traps: [],
      onScrollOutcome: (spawned) => {
        outcome = spawned;
      },
      rng: () => 0.999,
    });
    expect(scrolls.length).toBe(1);
    expect(outcome).toBe(true);
  });

  it('4. Descent portal enforces 0.8s spawn grace and 0.45s stand-in-ring channel to prevent accidental transitions', () => {
    const combat = new CombatSystem();
    const spawn = new SpawnSystem();
    const layout = getDungeonLayout('fungal_foyer', 1);
    const portal = spawn.createDescentPortal({ layout, targetLayer: 2 });
    combat.descentPortal = portal;
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    const stepAtPortal = () =>
      combat.stepCombat({
        dtSec: 0.1,
        layout,
        player: {
          x: portal.x,
          y: portal.y,
          vx: 0,
          vy: 0,
          radius: 18,
          aimAngleRad: 0,
          mouseWorldX: portal.x + 100,
          mouseWorldY: portal.y,
          isMoving: false,
        },
        stats,
        attackRequested: false,
        biomeId: 'fungal_foyer',
        godMode: true,
        oneHitKill: false,
        dropRateMult: 1,
        callbacks: {
          onEnemyDefeated: () => {},
          onLootPicked: () => {},
          onChestOpened: () => {},
          onSpiceBagCollected: () => {},
          onScrollCollected: () => {},
          onSpawnerEmitChild: () => {},
          onSignatureTriggered: () => {},
          onPlaySfx: () => {},
          onHitStop: () => {},
          onCameraShake: () => {},
          onFloatingText: () => {},
        },
      });

    // During first 0.8s grace window, standing on portal does NOT trigger transition
    for (let i = 0; i < 8; i += 1) {
      expect(stepAtPortal().enteredDescentPortal).toBe(false);
    }

    // After grace, 0.3s is still channeling (not yet 0.45s)
    for (let i = 0; i < 3; i += 1) {
      expect(stepAtPortal().enteredDescentPortal).toBe(false);
    }
    expect(combat.descentPortal?.channelSec ?? 0).toBeGreaterThanOrEqual(0.2);

    // Standing another 0.3s completes the 0.45s channel and enters next layer
    let entered = false;
    for (let i = 0; i < 4; i += 1) {
      if (stepAtPortal().enteredDescentPortal) {
        entered = true;
        break;
      }
    }
    expect(entered).toBe(true);
    expect(portal.radius).toBe(46);

    // Invariant across ALL 6 biomes × 4 layers: zero obstacles encroach on player spawn OR enlarged descent portal!
    for (const biome of BIOMES) {
      for (const layerIdx of [1, 2, 3, 4] as const) {
        const layerLayout = getDungeonLayout(biome.id, layerIdx);
        const layerPortal = spawn.createDescentPortal({
          layout: layerLayout,
          targetLayer: Math.min(4, layerIdx + 1) as 2 | 3 | 4,
        });
        for (const obs of layerLayout.obstacles) {
          const spawnClearance = distancePointToRect(layerLayout.spawnX, layerLayout.spawnY, obs);
          const portalClearance = distancePointToRect(layerPortal.x, layerPortal.y, obs);
          expect(
            spawnClearance,
            `${biome.id} L${layerIdx} obstacle ${obs.id} too close to player spawn`,
          ).toBeGreaterThanOrEqual(85);
          expect(
            portalClearance,
            `${biome.id} L${layerIdx} obstacle ${obs.id} too close to descent portal`,
          ).toBeGreaterThanOrEqual(layerPortal.radius + 55);
        }
      }
    }
  });

  it('5. Clam Snapper closed shell mitigates normal melee, Multi-Hit Sweep Cleave triggers >=3 bonus, and affordableSkillCount tracks upgrades', () => {
    const combat = new CombatSystem();
    const spawn = new SpawnSystem();
    const layout = getDungeonLayout('seafood_sewers', 1);
    const stats = computeEffectiveStats({});
    combat.syncPlayerStats(stats);

    // Spawn 3 enemies in front of the player (including 1 closed-shell clam_snapper)
    spawn.spawnSpecificEnemy({
      enemyId: 'clam_snapper',
      layout,
      playerX: 400,
      playerY: 400,
      enemies: combat.enemies,
      overridePos: { x: 460, y: 400 },
    });
    spawn.spawnSpecificEnemy({
      enemyId: 'sewer_prawn',
      layout,
      playerX: 400,
      playerY: 400,
      enemies: combat.enemies,
      overridePos: { x: 465, y: 385 },
    });
    spawn.spawnSpecificEnemy({
      enemyId: 'sewer_prawn',
      layout,
      playerX: 400,
      playerY: 400,
      enemies: combat.enemies,
      overridePos: { x: 465, y: 415 },
    });
    const clam = combat.enemies[0]!;
    const prawn = combat.enemies[1]!;
    clam.shellClosed = true;
    clam.shellCycleSec = 3.5;
    const clamHpBefore = clam.hp;
    const prawnHpBefore = prawn.hp;

    const texts: string[] = [];
    combat.stepCombat({
      dtSec: FIXED_TIMESTEP_SEC,
      layout,
      player: {
        x: 400,
        y: 400,
        vx: 0,
        vy: 0,
        radius: 18,
        aimAngleRad: 0,
        mouseWorldX: 500,
        mouseWorldY: 400,
        isMoving: false,
      },
      stats,
      attackRequested: true,
      biomeId: 'seafood_sewers',
      godMode: true,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: {
        onEnemyDefeated: () => {},
        onLootPicked: () => {},
        onChestOpened: () => {},
        onSpiceBagCollected: () => {},
        onScrollCollected: () => {},
        onSpawnerEmitChild: () => {},
        onSignatureTriggered: () => {},
        onPlaySfx: () => {},
        onHitStop: () => {},
        onCameraShake: () => {},
        onFloatingText: (_x, _y, text) => texts.push(text),
      },
    });

    // Cleave bonus triggered on 3-enemy sweep
    expect(texts.some((t) => t.includes('横扫 ×3'))).toBe(true);
    // Closed-shell clam took 35% mitigated damage compared to unarmored sewer_prawn
    const clamDmgTaken = clamHpBefore - clam.hp;
    const prawnDmgTaken = prawnHpBefore - prawn.hp;
    expect(clamDmgTaken).toBeGreaterThan(0);
    expect(clamDmgTaken).toBeLessThan(prawnDmgTaken);

    // countAffordableSkills accurately detects upgrades when currencies are sufficient
    expect(countAffordableSkills({}, { gold: 0, greenGems: 0, redGems: 0 })).toBe(0);
    expect(countAffordableSkills({}, { gold: 200, greenGems: 20, redGems: 10 })).toBeGreaterThan(0);
  });
});
