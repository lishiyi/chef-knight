import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FIXED_TIMESTEP_SEC,
  INITIAL_RUN_DURATION_SEC,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import {
  ACHIEVEMENTS,
  ART_ASSETS,
  BIOMES,
  type BiomeId,
  BLESSINGS,
  ENEMIES,
  formatNumber,
  getAllCanvasAssetUrls,
  getBiomeBannerUrl,
  getBlessingSpriteUrl,
  getSkillNodeSpriteUrl,
  INGREDIENTS,
  RECIPES,
  SIGNATURE_SKILLS,
  SKILL_TREE_NODES,
  TROPHIES,
  validateGameData,
  WEAPON_MASTERY_THRESHOLDS,
  WEAPONS,
} from '@/data';
import { createMemoryStorage } from '@/test/testHelpers';
import { GameEngine } from './GameEngine';
import { SaveManager } from './SaveManager';

describe('Phase 3/4 Full Content Baseline Regression', () => {
  it('contains complete 8-biome data volume (8 Biomes, 24 Monsters, 24 Ingredients, 32 Recipes, 4 Signatures, 23 Achievements)', () => {
    const res = validateGameData();
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
    expect(BIOMES).toHaveLength(8);
    expect(ENEMIES).toHaveLength(24);
    expect(INGREDIENTS).toHaveLength(24);
    expect(RECIPES).toHaveLength(32);
    expect(SIGNATURE_SKILLS).toHaveLength(4);
    expect(ACHIEVEMENTS).toHaveLength(23);
  });

  it('enforces atomic anti-double-spend skill purchases and scales stats across all 4 stove branches', () => {
    const engine = new GameEngine(new SaveManager('test_v1_skills', createMemoryStorage()));
    engine.goToScene('kitchen');

    // Exact funds for 1 level of top_sharp_spatula (15 Gold)
    engine.grantDebugCurrency('gold', 15);
    let bought = 0;
    for (let i = 0; i < 10; i += 1) {
      if (engine.purchaseSkill('top_sharp_spatula')) bought += 1;
    }
    expect(bought).toBe(1);
    expect(engine.getSnapshot().currencies.gold).toBe(0);
    expect(engine.getSnapshot().skillLevels['top_sharp_spatula']).toBe(1);
    const sharpSpatula = SKILL_TREE_NODES.find((n) => n.id === 'top_sharp_spatula')!;
    expect(engine.getSnapshot().effectiveStats.damage).toBe(
      PLAYER_BASE_STATS.baseDamage + sharpSpatula.effect.valuePerLevel,
    );

    // Prerequisite check: cannot buy top_sig_chain_lightning before top_wide_sweep
    engine.grantDebugCurrency('gold', 500);
    engine.grantDebugCurrency('redGems', 10);
    expect(engine.purchaseSkill('top_sig_chain_lightning')).toBe(false);

    // Max all skills -> maxed arc, maxed run duration, goblins, and level-milestone achievements
    engine.maxAllSkills();
    const maxed = engine.getSnapshot();
    const wideSweep = SKILL_TREE_NODES.find((n) => n.id === 'top_wide_sweep')!;
    const extraTime = SKILL_TREE_NODES.find((n) => n.id === 'right_extra_time')!;
    expect(maxed.effectiveStats.attackArcDeg).toBe(
      PLAYER_BASE_STATS.attackArcDeg + wideSweep.maxLevel * wideSweep.effect.valuePerLevel,
    );
    expect(maxed.effectiveStats.runDurationSec).toBe(
      INITIAL_RUN_DURATION_SEC + extraTime.maxLevel * extraTime.effect.valuePerLevel,
    );
    expect(maxed.effectiveStats.goblinCookCount).toBe(1);
    expect(maxed.effectiveStats.goblinServerCount).toBe(2);
    expect(maxed.unlockedSignatureSkills).toHaveLength(4);
    expect(maxed.unlockedAchievements).toContain('master_chef');
    expect(maxed.unlockedAchievements).toContain('grand_gastronomist');
    expect(maxed.unlockedAchievements).toContain('celestial_culinary_god');
    engine.destroy();
  });

  it('automates kitchen cooking & selling via hired Goblin Assistants while player stays away', () => {
    const engine = new GameEngine(new SaveManager('test_v1_goblins', createMemoryStorage()));
    engine.goToScene('kitchen');
    engine.maxAllSkills(); // hires 1 Goblin Sous-Chef & 2 Goblin Waiters
    engine.grantDebugIngredient('mushroom', 4);
    // Player remains at spawn (640, 420), far from both Cauldron (240,280) and Counter (880,260)

    for (let i = 0; i < 240; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }

    const snap = engine.getSnapshot();
    expect(snap.currencies.gold).toBeGreaterThan(0);
    expect(snap.inventory['mushroom'] ?? 0).toBeLessThan(4);
    engine.destroy();
  });

  it('unlocks all 20 achievements via all 4 signature skills, all 8 biome clears, 6 weapons, Master Chef / Grand / Celestial, 32 Trophies, 3★ Recipe & Weapon Mastery, 20 Critic Reviews + Kitchen Reunion Feast ending ritual', () => {
    const saveMgr = new SaveManager('test_v1_20ach', createMemoryStorage());
    const engine = new GameEngine(saveMgr);
    engine.setGodMode(true);
    engine.setAutoAttack(true);
    engine.goToScene('kitchen');
    engine.maxAllSkills(); // unlocks master_chef + grand_gastronomist + celestial_culinary_god + all 4 signature skills

    // Clear all 8 biomes sequentially while triggering all 4 signature skills in combat
    const biomeOrder: BiomeId[] = [
      'fungal_foyer',
      'seafood_sewers',
      'juicy_jungle',
      'candy_caverns',
      'sizzling_volcano',
      'frostbite_freezer',
      'amber_honey_cellar',
      'starlight_royal_kitchen',
    ];

    for (const biomeId of biomeOrder) {
      expect(engine.enterBiomeDungeon(biomeId)).toBe(true);
      const s0 = engine.getSnapshot();
      expect(s0.run.biomeId).toBe(biomeId);
      if (
        biomeId === 'seafood_sewers' ||
        biomeId === 'juicy_jungle' ||
        biomeId === 'candy_caverns' ||
        biomeId === 'sizzling_volcano' ||
        biomeId === 'frostbite_freezer' ||
        biomeId === 'amber_honey_cellar' ||
        biomeId === 'starlight_royal_kitchen'
      ) {
        expect(s0.diagnostics.trapCount).toBeGreaterThanOrEqual(2);
      } else {
        expect(s0.diagnostics.trapCount).toBe(0);
      }

      // Spawn sturdy enemies around player's 72px spatula orbit ring so all 4 signature skills connect cleanly
      if (biomeId === 'fungal_foyer') {
        for (let k = 0; k < 6; k += 1) {
          const angle = (k * Math.PI * 2) / 6;
          engine.spawnDebugEnemy('pineapple_golem', {
            x: s0.player.x + Math.cos(angle) * 72,
            y: s0.player.y + Math.sin(angle) * 72,
          });
        }
        // Run ~7 seconds of combat so Rolling Pin (4.5s), Hammer (5.5s), Spatulas & Chain Lightning all trigger
        for (let t = 0; t < 440; t += 1) {
          engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
          if (t % 60 === 0) {
            engine.spawnDebugEnemy('pineapple_golem', {
              x: s0.player.x + 72,
              y: s0.player.y,
            });
          }
        }
      }

      // Skip to Layer 4, spawn Big Chest, and resolve biome clear
      expect(engine.skipToNextLayer()).toBe(true); // L2
      expect(engine.skipToNextLayer()).toBe(true); // L3
      expect(engine.skipToNextLayer()).toBe(true); // L4
      expect(engine.skipToNextLayer()).toBe(true); // Big Chest
      expect(
        engine.resolveConcurrentSettlementForTest({
          openedBigChest: true,
          timedOut: false,
          playerDefeated: false,
        }),
      ).toBe(true);

      const post = engine.getSnapshot();
      // Ending never pops up abruptly on dungeon clear; it is hosted via the Kitchen Reunion Feast ritual!
      expect(post.endingSeen).toBe(false);
      expect(post.activeModal).not.toBe('ending');
      if (biomeId === 'starlight_royal_kitchen') {
        expect(post.reunionFeast.unlocked).toBe(true);
        expect(post.reunionFeast.totalCount).toBe(BIOMES.length);
      }
      expect(engine.goToScene('kitchen')).toBe(true);
    }

    // Unlock the 4 milestone achievements: all 32 trophies, all 32 recipes at 3★ mastery, 20 critic reviews, and all 6 weapons at 3★ mastery
    for (const trophy of TROPHIES) {
      expect(engine.grantDebugTrophy(trophy.id)).toBe(true);
    }
    expect(engine.getSnapshot().unlockedAchievements).toContain('curio_grand_curator');

    for (const recipe of RECIPES) {
      expect(engine.setDebugRecipeCookCount(recipe.id, 600)).toBe(true);
    }
    expect(engine.getSnapshot().unlockedAchievements).toContain('culinary_mastery_legend');

    // Verify retroactive sync on save import for 20 completed critic reviews + all 6 weapons at 3★ max mastery & refined
    const exportedSave = saveMgr.importBase64(engine.exportSaveBase64());
    expect(exportedSave).not.toBeNull();
    if (exportedSave) {
      exportedSave.criticReviewsCompleted = 20;
      const maxWeaponMasteryKills = WEAPON_MASTERY_THRESHOLDS[2];
      for (const weapon of WEAPONS) {
        exportedSave.weaponKillCounts[weapon.id] = maxWeaponMasteryKills;
        exportedSave.refinedWeapons[weapon.id] = 1;
      }
      expect(engine.importSaveBase64(saveMgr.exportBase64(exportedSave))).toBe(true);
    }

    const finalSnap = engine.getSnapshot();
    expect(finalSnap.clearedBiomes).toHaveLength(8);
    expect(finalSnap.unlockedWeapons).toHaveLength(6);
    expect(finalSnap.unlockedAchievements).toHaveLength(22);
    expect(finalSnap.unlockedAchievements).toContain('candy_caverns_clear');
    expect(finalSnap.unlockedAchievements).not.toContain('grand_reunion_feast');

    // Kitchen Reunion Feast ritual: requires 1 rare T3 ingredient per biome (scales 6 -> 10 biomes)
    expect(finalSnap.reunionFeast.unlocked).toBe(true);
    if (!finalSnap.reunionFeast.canHost) {
      expect(engine.hostReunionFeast()).toBe(false);
      expect(engine.getSnapshot().endingSeen).toBe(false);
    }
    for (const req of finalSnap.reunionFeast.requirements) {
      engine.grantDebugIngredient(req.ingredientId, 2);
    }
    const readySnap = engine.getSnapshot();
    expect(readySnap.reunionFeast.canHost).toBe(true);
    expect(readySnap.reunionFeast.readyCount).toBe(BIOMES.length);

    // Hosting deducts 1 of each rare ingredient, marks endingSeen, unlocks grand_reunion_feast, and opens EndingModal
    const ownedBefore = Object.fromEntries(
      readySnap.reunionFeast.requirements.map((r) => [r.ingredientId, r.owned]),
    );
    expect(engine.hostReunionFeast()).toBe(true);
    const hostedSnap = engine.getSnapshot();
    expect(hostedSnap.endingSeen).toBe(true);
    expect(hostedSnap.activeModal).toBe('ending');
    expect(hostedSnap.reunionFeast.alreadyHosted).toBe(true);
    expect(hostedSnap.unlockedAchievements).toHaveLength(23);
    for (const ach of ACHIEVEMENTS) {
      expect(hostedSnap.unlockedAchievements, `Missing achievement ${ach.id}`).toContain(ach.id);
    }
    for (const req of hostedSnap.reunionFeast.requirements) {
      expect(req.owned).toBe((ownedBefore[req.ingredientId] ?? 0) - 1);
    }

    // Closing modal and calling hostReunionFeast again replays EndingModal for free
    engine.openModal('none');
    expect(engine.hostReunionFeast()).toBe(true);
    expect(engine.getSnapshot().activeModal).toBe('ending');
    engine.openModal('none');

    // Extreme values stability test (maxed skills + 5x speed in Frostbite Freezer with traps)
    engine.setMoveSpeedMultiplier(5);
    expect(engine.enterBiomeDungeon('frostbite_freezer')).toBe(true);
    engine.input.setVirtualKey('KeyD', true);
    engine.input.setVirtualKey('KeyS', true);
    for (let i = 0; i < 180; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      const p = engine.getSnapshot().player;
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(p.x).toBeLessThanOrEqual(1680 - 48 - p.radius + 0.5);
      expect(p.y).toBeLessThanOrEqual(1120 - 48 - p.radius + 0.5);
    }
    engine.input.setVirtualKey('KeyD', false);
    engine.input.setVirtualKey('KeyS', false);
    engine.destroy();
  });

  it('supports Phase 3.5 intro comic lifecycle, BGM transitions, and alternative cookable recipe hints', () => {
    const engine = new GameEngine(new SaveManager('test_v1_intro_bgm', createMemoryStorage()));
    expect(engine.sound.getSceneMusicMode()).toBe('title');
    expect(engine.getSnapshot().introSeen).toBe(false);

    // First adventure entry opens the 4-panel intro comic and starts Kitchen BGM
    engine.startAdventureFromTitle();
    expect(engine.getSnapshot().scene).toBe('kitchen');
    expect(engine.getSnapshot().activeModal).toBe('intro');
    expect(engine.sound.getSceneMusicMode()).toBe('kitchen');

    engine.dismissIntroComic();
    expect(engine.getSnapshot().introSeen).toBe(true);
    expect(engine.getSnapshot().activeModal).toBe('none');

    // Toggle BGM & mute safely in headless Node
    engine.setBgmEnabled(false);
    expect(engine.getSnapshot().bgmEnabled).toBe(false);
    engine.setMuted(true);
    expect(engine.getSnapshot().muted).toBe(true);

    // Alternative cookable recipe hint: unlock Tomato Broth (selected auto) while owning only Mushrooms
    engine.unlockRecipe('tomato_broth');
    engine.grantDebugIngredient('mushroom', 2);
    const snap = engine.getSnapshot();
    expect(snap.cooking.activeRecipeId).toBe('tomato_broth');
    expect(snap.cooking.canAffordActiveRecipe).toBe(false);
    expect(snap.cooking.hasAlternativeCookableRecipe).toBe(true);

    engine.destroy();
  });

  it('supports keyboard_only directional aiming, Spacebar sweeping attack, particle cleanup on resetRun, and newlyUnlockedBiomeId', () => {
    const engine = new GameEngine(new SaveManager('test_v1_kb_particles', createMemoryStorage()));
    engine.setGodMode(true);
    engine.setAutoAttack(false);
    engine.updateSettings({ autoAim: false });
    engine.setControlMode('keyboard_only');
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    expect(engine.sound.getSceneMusicMode()).toBe('dungeon');

    // Move right in keyboard_only -> aim angle aligns to 0° (east)
    engine.input.setVirtualKey('KeyD', true);
    for (let i = 0; i < 6; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    engine.input.setVirtualKey('KeyD', false);
    const moved = engine.getSnapshot();
    expect(moved.player.aimAngleDeg).toBe(0);

    // Spawn mushroom directly east and swing using Spacebar (no mouse needed!)
    engine.spawnDebugEnemy('mushroom', {
      x: moved.player.x + 56,
      y: moved.player.y,
    });
    engine.input.setVirtualKey('Space', true);
    engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    engine.input.setVirtualKey('Space', false);
    expect(engine.getSnapshot().diagnostics.particleCount).toBeGreaterThan(0);

    // resetRun() must clear 100% of particles
    engine.resetRun('fungal_foyer');
    expect(engine.getSnapshot().diagnostics.particleCount).toBe(0);

    // Clearing Fungal Foyer reports newlyUnlockedBiomeId = 'seafood_sewers' & achievementToast
    expect(
      engine.resolveConcurrentSettlementForTest({
        openedBigChest: true,
        timedOut: false,
        playerDefeated: false,
      }),
    ).toBe(true);
    const post = engine.getSnapshot();
    expect(post.lastRunSummary?.newlyUnlockedBiomeId).toBe('seafood_sewers');
    expect(post.achievementToast?.achievementId).toBe('fungal_foyer_clear');
    expect(engine.sound.getSceneMusicMode()).toBe('result');

    engine.destroy();
  });

  it('registers complete hand-drawn WebP art & sprite assets (278 URLs across 8 biomes incl. 6 Mainline + 2 Roguelite Exclusive Weapons, 32 Trophies, Biomes 7-8, Gourmet Critic, 4 Milestone Achievement icons, 9 dedicated Skill Tree icons, 3 Ember Charcoal sprites & B3 Venom Bulb trap sprite) with every file present on disk', () => {
    const publicDir = resolve(process.cwd(), 'public');
    const allUrls = new Set<string>([
      ...Object.values(ART_ASSETS),
      ...BIOMES.map((b) => getBiomeBannerUrl(b.id)),
      ...BLESSINGS.map((b) => getBlessingSpriteUrl(b.id)),
      ...getAllCanvasAssetUrls(),
      ...SKILL_TREE_NODES.map((n) => getSkillNodeSpriteUrl(n.id)),
    ]);

    expect(allUrls.size).toBe(278);
    for (const url of allUrls) {
      const assetsIdx = url.indexOf('assets/');
      const rel = assetsIdx >= 0 ? url.slice(assetsIdx) : url.replace(/^\//, '');
      const fullPath = resolve(publicDir, rel);
      expect(existsSync(fullPath), `Missing asset file: ${fullPath}`).toBe(true);
      expect(statSync(fullPath).size, `Empty asset file: ${fullPath}`).toBeGreaterThan(200);
    }
  });

  it('aligns with original Chef Knight cozy rules: peaceful monsters, Tier-1-only Layer 1 spawns, default auto-attack, and smart kitchen recipe selection', () => {
    // 1) All 24 monsters have 0 contact damage & regular wander AI (Biome 3 hazard is Venom Bulb trap)
    for (const enemy of ENEMIES) {
      expect(enemy.contactDamage, `${enemy.id} should not deal contact damage`).toBe(0);
    }
    const plant = ENEMIES.find((e) => e.id === 'carnivorous_plant');
    expect(plant?.aiType).toBe('wander');
    expect(BIOMES[2]?.trap.mechanic).toBe('venom_bulb');

    // 2) Every biome's Layer 1 introduces only Tier-1 enemy; Biome 1 spore trap deals 0 damage
    for (const biome of BIOMES) {
      expect(biome.layers[0].spawnPool).toHaveLength(1);
    }
    expect(BIOMES[0]?.trap.damage).toBe(0);

    // 3) Default autoAttack is true & returning to Kitchen auto-picks affordable unlocked recipe
    const engine = new GameEngine(
      new SaveManager('test_v1_original_fidelity', createMemoryStorage()),
    );
    expect(engine.getSnapshot().autoAttack).toBe(true);
    engine.unlockRecipe('tomato_broth');
    engine.grantDebugIngredient('mushroom', 4);
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('tomato_broth');
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().cooking.activeRecipeId).toBe('mushroom_soup');
    engine.destroy();
  });

  it('supports Phase 3.8/4/3A: formatNumber K/M/B/T, 42 unique stove nodes, Seasoning Station 2x payout, Gamepad safety, and 4-step Onboarding Guide Ribbon', () => {
    // 1) Large number formatting keeps exact digits < 10_000 and scales cleanly above
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(9999)).toBe('9999');
    expect(formatNumber(12_500)).toBe('12.5K');
    expect(formatNumber(3_420_000)).toBe('3.42M');
    expect(formatNumber(1_200_000_000)).toBe('1.2B');
    expect(formatNumber(5_000_000_000_000)).toBe('5T');
    expect(formatNumber(6_220_000_000_000_000)).toBe('6.22Qa');

    // 2) Unified 41-node Four-Way Stove Skill Tree has zero overlapping grid coordinates
    expect(SKILL_TREE_NODES).toHaveLength(42);
    const coordKeys = new Set(SKILL_TREE_NODES.map((n) => `${n.stovePos.x},${n.stovePos.y}`));
    expect(coordKeys.size).toBe(SKILL_TREE_NODES.length);

    // 3) 4-Step Non-Blocking Onboarding Guide Ribbon lifecycle
    const engine = new GameEngine(new SaveManager('test_v1_phase38', createMemoryStorage()));
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().onboardingHint).toContain('1/4');

    engine.goToScene('dungeon');
    expect(engine.getSnapshot().onboardingHint).toContain('2/4');
    // Node-safe Gamepad poll never throws
    engine.input.pollGamepad();
    expect(engine.getSnapshot().gamepadConnected).toBe(false);

    engine.goToScene('kitchen');
    engine.grantDebugIngredient('mushroom', 2);
    expect(engine.getSnapshot().onboardingHint).toContain('3/4');

    const seasoningNode = SKILL_TREE_NODES.find((n) => n.id === 'left_seasoning_station')!;
    engine.grantDebugCurrency('gold', 1000);
    engine.grantDebugCurrency('redGems', seasoningNode.costCurve.unlockRedGems ?? 3);
    expect(engine.getSnapshot().onboardingHint).toContain('4/4');

    // 4) Seasoning Station 2x sell payout & onboarding auto-hide after purchasing skills
    expect(engine.triggerSeasonNow()).toBe(false); // locked before skill unlock
    expect(engine.purchaseSkill('left_gourmet_pricing')).toBe(true);
    expect(engine.getSnapshot().onboardingHint).toBeNull(); // auto-hidden permanently!
    expect(engine.purchaseSkill('left_seasoning_station')).toBe(true);
    expect(engine.getSnapshot().cooking.seasoningUnlocked).toBe(true);

    // Serve 1 unseasoned vs 1 seasoned Mushroom Soup and verify exact 2x payout
    engine.craftCurrentDishInstant();
    engine.craftCurrentDishInstant();
    const goldBeforeUnseasoned = engine.getSnapshot().currencies.gold;
    expect(engine.triggerServeNow()).toBe(true);
    const unseasonedPayout = engine.getSnapshot().currencies.gold - goldBeforeUnseasoned;
    expect(unseasonedPayout).toBeGreaterThan(0);

    // Advance past serve debounce, season 1 dish with 1 Spice Bag, and serve for 2x gold
    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    engine.grantDebugSpiceBags(1);
    expect(engine.triggerSeasonNow()).toBe(true);
    expect(engine.getSnapshot().cooking.seasoningBags).toBe(0);
    expect(engine.getSnapshot().cooking.seasonedDishCount).toBe(1);

    const goldBeforeSeasoned = engine.getSnapshot().currencies.gold;
    expect(engine.triggerServeNow()).toBe(true);
    const seasonedPayout = engine.getSnapshot().currencies.gold - goldBeforeSeasoned;
    expect(seasonedPayout).toBe(unseasonedPayout * 2);

    // 5) Maxed skills activate portalQuotaMult (capped >= 0.75), non-doubling cauldronBatchSize=1, signaturePowerMult & smooth compound pricing
    engine.maxAllSkills();
    const maxed = engine.getSnapshot().effectiveStats;
    const pricingNode = SKILL_TREE_NODES.find((n) => n.id === 'left_gourmet_pricing')!;
    const fastPortalNode = SKILL_TREE_NODES.find((n) => n.id === 'right_fast_portal')!;
    const expectedDishPriceMult =
      pricingNode.effect.mode === 'compound'
        ? (1 + pricingNode.effect.valuePerLevel) ** pricingNode.maxLevel
        : 1 + pricingNode.maxLevel * pricingNode.effect.valuePerLevel;
    const expectedPortalQuotaMult = Math.max(
      0.75,
      1 - fastPortalNode.maxLevel * fastPortalNode.effect.valuePerLevel,
    );
    expect(maxed.portalQuotaMult).toBeCloseTo(expectedPortalQuotaMult, 5);
    expect(maxed.cauldronBatchSize).toBe(1);
    expect(maxed.cauldronBonusDishChance).toBeCloseTo(0.4, 5);
    expect(maxed.signaturePowerMult).toBeGreaterThanOrEqual(1.5);
    expect(maxed.signaturePowerMult).toBeLessThan(2.0);
    expect(maxed.signatureCooldownMult).toBeLessThan(0.6);
    expect(maxed.dishPriceMult).toBeCloseTo(expectedDishPriceMult, 5);

    engine.destroy();
  });
});
