import { describe, expect, it, vi } from 'vitest';
import { FIXED_TIMESTEP_SEC, HP_PER_CHEF_HAT } from '@/config/constants';
import {
  aggregateRunBlessings,
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES,
  BIOMES,
  BLESSINGS,
  BLESSINGS_BY_ID,
  type BlessingId,
  formatBlessingTitle,
  RECIPES,
  rollBlessingChoices,
} from '@/data';
import { getBossBarrageTelegraphSpec } from '@/game/render/BossTelegraphRenderer';
import { createNoopCombatCallbacks, createTestEngine } from '@/test/testHelpers';

describe('Between-Layer Temporary Stove Blessings & Layer 4 Biome Mini-Bosses', () => {
  it('defines 18 balanced blessings across 3 categories × 4 rarity tiers with Roman suffixes', () => {
    expect(BLESSINGS).toHaveLength(18);
    expect(BLESSINGS.filter((b) => b.category === 'offense')).toHaveLength(6);
    expect(BLESSINGS.filter((b) => b.category === 'harvest')).toHaveLength(6);
    expect(BLESSINGS.filter((b) => b.category === 'tempo')).toHaveLength(6);

    const flame = BLESSINGS_BY_ID.get('blessing_fierce_flame')!;
    expect(formatBlessingTitle(flame, 'common')).toBe('猛火爆炒');
    expect(formatBlessingTitle(flame, 'uncommon')).toBe('猛火爆炒 II');
    expect(formatBlessingTitle(flame, 'rare')).toBe('猛火爆炒 III');
    expect(formatBlessingTitle(flame, 'epic')).toBe('猛火爆炒 IV');

    // Strictly monotonic restrained scaling from common -> uncommon -> rare -> epic
    expect(flame.tiers.common.damageBonus).toBeLessThan(flame.tiers.uncommon.damageBonus!);
    expect(flame.tiers.uncommon.damageBonus).toBeLessThan(flame.tiers.rare.damageBonus!);
    expect(flame.tiers.rare.damageBonus).toBeLessThan(flame.tiers.epic.damageBonus!);
    expect(flame.tiers.epic.damageBonus).toBeLessThanOrEqual(0.3);

    const agg = aggregateRunBlessings([
      { id: 'blessing_fierce_flame', rarity: 'rare' },
      { id: 'blessing_rush_quota', rarity: 'epic' },
    ]);
    expect(agg.damageMult).toBeCloseTo(1.2, 4);
    expect(agg.quotaMult).toBeCloseTo(0.87, 4);
  });

  it('draws 9 zero-duplicate blessings across L2/L3/L4 and guarantees >= uncommon on Layer 4', () => {
    for (let trial = 0; trial < 20; trial += 1) {
      const offered = new Set<BlessingId>();
      const allIds: BlessingId[] = [];
      for (const nextLayer of [2, 3, 4] as const) {
        const picks = rollBlessingChoices({
          nextLayer,
          offeredIdsThisRun: offered,
          hpRatio: 1,
        });
        expect(picks).toHaveLength(3);
        for (const p of picks) {
          expect(offered.has(p.id)).toBe(false);
          offered.add(p.id);
          allIds.push(p.id);
        }
      }
      expect(new Set(allIds).size).toBe(9);
    }

    // Even with worst-case rng = 0, Layer 4 upgrades at least one card to >= uncommon
    const l4Picks = rollBlessingChoices({
      nextLayer: 4,
      offeredIdsThisRun: new Set(),
      hpRatio: 1,
      rng: () => 0,
    });
    expect(l4Picks.some((p) => p.rarity !== 'common')).toBe(true);
  });

  it('freezes dungeon timer while Blessing modal is open, applies chosen blessing, and resets on kitchen return', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const beforeTimer = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.openDebugBlessingChoice()).toBe(true);
    const modalSnap = engine.getSnapshot();
    expect(modalSnap.activeModal).toBe('blessing');
    expect(modalSnap.run.pendingBlessingChoices).toHaveLength(3);

    // Stepping simulation while blessing modal is open MUST freeze countdown timer
    for (let i = 0; i < 60; i += 1) {
      engine.stepSimulationForTest(1 / 30);
    }
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(beforeTimer, 4);

    // Selecting a blessing closes modal, records active blessing, and resumes timer
    const picked = modalSnap.run.pendingBlessingChoices[0]!;
    expect(engine.selectBlessing(picked.id)).toBe(true);
    const afterPick = engine.getSnapshot();
    expect(afterPick.activeModal).toBe('none');
    expect(afterPick.run.pendingBlessingChoices).toHaveLength(0);
    expect(afterPick.run.activeBlessings).toHaveLength(1);
    expect(afterPick.run.activeBlessings[0]?.id).toBe(picked.id);

    // Timer now counts down normally
    const timerPostPick = afterPick.run.timeRemainingSec;
    for (let i = 0; i < 30; i += 1) {
      engine.stepSimulationForTest(1 / 30);
    }
    expect(engine.getSnapshot().run.timeRemainingSec).toBeLessThan(timerPostPick - 0.5);

    // Returning to kitchen clears temporary run blessings completely
    engine.goToScene('kitchen');
    expect(engine.getSnapshot().run.activeBlessings).toHaveLength(0);
    expect(engine.getSnapshot().run.shieldCharges).toBe(0);
    engine.destroy();
  });

  it('registers all 8 bespoke Layer 4 Biome Mini-Bosses with fair 1-Chef-Hat skill damage', () => {
    expect(BIOME_BOSSES).toHaveLength(8);
    for (const biome of BIOMES) {
      const boss = BIOME_BOSS_BY_BIOME.get(biome.id);
      expect(boss, `Missing Layer 4 Mini-Boss for biome ${biome.id}`).toBeDefined();
      expect(boss!.skillDamage).toBe(HP_PER_CHEF_HAT);
      expect(boss!.burstIngredientCount).toBeGreaterThanOrEqual(5);
      expect(boss!.bonusSpiceBags).toBeGreaterThanOrEqual(2);
      expect(boss!.bonusSpiceBags).toBeLessThanOrEqual(3);
    }
  });

  it('spawns Biome Mini-Boss on Layer 4 quota, plays victory SFX, stops Boss BGM without resuming normal BGM, picks up all floor items (ingredients/recipes/spices), and settles without clearing remaining monsters', () => {
    const engine = createTestEngine();
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');
    engine.setTimerFrozen(true);

    // Advance to Layer 4 via skipToNextLayer (L1 -> L2 -> L3 -> L4)
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.skipToNextLayer()).toBe(true);
    expect(engine.getSnapshot().run.layerIndex).toBe(4);

    // Satisfy Layer 4 kill quota via spawning & clearing normal enemies
    const killTarget = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < killTarget; i += 1) {
      engine.spawnDebugEnemy('mushroom');
    }
    engine.clearScreenEnemies();

    // Boss MUST now be spawned and Big Chest MUST NOT be spawned
    const bossSnap = engine.getSnapshot();
    expect(bossSnap.run.activeBoss).not.toBeNull();
    expect(bossSnap.run.activeBoss?.nameZh).toBe('巨伞菌菇王');
    expect(bossSnap.run.bigChestSpawned).toBe(false);

    // Seed unpicked floor items (ingredient, locked recipe scroll, spice bag) + an extra live monster
    const combat = (
      engine as unknown as {
        combatSystem: import('./CombatSystem').CombatSystem;
        sound: import('@/game/core/SoundManager').SoundManager;
      }
    ).combatSystem;
    const sound = (
      engine as unknown as {
        sound: import('@/game/core/SoundManager').SoundManager;
      }
    ).sound;

    const lockedRecipe = RECIPES.find((r) => !bossSnap.unlockedRecipes.includes(r.id))!;
    expect(lockedRecipe).toBeDefined();

    combat.lootDrops.push({
      id: 'test_floor_ing',
      ingredientId: 'mushroom_cap',
      quantity: 3,
      x: 1180,
      y: 780,
      vx: 0,
      vy: 0,
      ageSec: 0,
      magnetized: false,
    });
    combat.scrolls.push({
      id: 'test_floor_scroll',
      recipeId: lockedRecipe.id,
      x: 1200,
      y: 800,
      radius: 16,
      collected: false,
    });
    combat.seasoningBags.push({
      id: 'test_floor_spice',
      x: 1220,
      y: 820,
      radius: 16,
      quantity: 2,
      ageSec: 0,
      magnetized: false,
      collected: false,
    });

    const playSpy = vi.spyOn(sound, 'play');
    const setSceneMusicSpy = vi.spyOn(sound, 'setSceneMusic');
    const setBossActiveSpy = vi.spyOn(sound, 'setBossActive');

    const gemsBeforeBossKill = bossSnap.currencies.greenGems;
    const spiceBeforeBossKill = bossSnap.run.spiceBagsCollected;
    const ingBeforeBossKill = bossSnap.run.collectedIngredients.mushroom_cap ?? 0;

    // Defeat the Boss (via clearScreenEnemies), then spawn a straggler monster to verify
    // settlement does NOT wait for remaining monsters to be cleared
    const cleared = engine.clearScreenEnemies();
    expect(cleared).toBeGreaterThanOrEqual(1);
    engine.spawnDebugEnemy('mushroom', { x: 1280, y: 840 });

    const postBossSnap = engine.getSnapshot();
    expect(postBossSnap.run.activeBoss).toBeNull();
    expect(postBossSnap.run.bossDefeated).toBe(true);
    expect(postBossSnap.run.bigChestSpawned).toBe(false);
    expect(postBossSnap.run.remainingEnemies).toBeGreaterThanOrEqual(1);
    expect(postBossSnap.currencies.greenGems).toBeGreaterThanOrEqual(gemsBeforeBossKill + 2);

    // Victory SFX played immediately and Boss BGM stopped without switching back to normal dungeon BGM
    const victoryCallsAfterBoss = playSpy.mock.calls.filter(
      ([kind]) => kind === 'result_victory',
    ).length;
    expect(victoryCallsAfterBoss).toBeGreaterThanOrEqual(1);
    expect(setSceneMusicSpy).toHaveBeenCalledWith('none');
    expect(setBossActiveSpy).not.toHaveBeenCalledWith(false);

    // Slow-mo is triggered and floor items remain on the field briefly so player sees them fly in
    expect((engine as unknown as { slowMoTimerSec: number }).slowMoTimerSec).toBeGreaterThan(0);
    expect(combat.lootDrops.length).toBeGreaterThanOrEqual(6); // 1 floor + >= 5 boss burst
    const testScroll = combat.scrolls.find((s) => s.id === 'test_floor_scroll');
    expect(testScroll).toBeDefined();
    expect(combat.seasoningBags.length).toBeGreaterThanOrEqual(3); // 1 floor + >= 2 boss burst

    const scrollStartX = testScroll!.x;
    const scrollStartY = testScroll!.y;

    // Step ~0.25s sim time -> floor items visibly fly toward the player during victory vacuum
    for (let i = 0; i < 15; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    expect(engine.getSnapshot().scene).toBe('dungeon');
    const movingScroll = combat.scrolls.find((s) => s.id === 'test_floor_scroll');
    if (movingScroll) {
      const movedDist = Math.hypot(movingScroll.x - scrollStartX, movingScroll.y - scrollStartY);
      expect(movedDist).toBeGreaterThan(50);
    }

    // Step remaining ~1.3s sim time with straggler monster STILL alive -> all items collected & settles into result
    for (let i = 0; i < 85; i += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      if (engine.getSnapshot().scene === 'result') break;
    }

    const settledSnap = engine.getSnapshot();
    expect(settledSnap.scene).toBe('result');
    expect(settledSnap.lastRunSummary?.reason).toBe('biome_cleared');
    expect(
      settledSnap.lastRunSummary?.collectedIngredients.mushroom_cap ?? 0,
    ).toBeGreaterThanOrEqual(ingBeforeBossKill + 3);
    expect(settledSnap.unlockedRecipes).toContain(lockedRecipe.id);
    expect(settledSnap.lastRunSummary?.unlockedRecipeIds).toContain(lockedRecipe.id);
    // Floor spice bag (+2) + Boss burst spice bags (>= 2)
    expect(settledSnap.lastRunSummary?.spiceBagsCollected).toBeGreaterThanOrEqual(
      spiceBeforeBossKill + 4,
    );
    expect(settledSnap.clearedBiomes).toContain('fungal_foyer');
    // Victory SFX was NOT double-played when transitioning to result
    expect(playSpy.mock.calls.filter(([kind]) => kind === 'result_victory')).toHaveLength(
      victoryCallsAfterBoss,
    );
    expect(setBossActiveSpy).not.toHaveBeenCalledWith(false);
    engine.destroy();
  });

  it('executes Phase 3B Biome 7-8 bespoke traps (boiling_wax_drop honey slow + starfall_beam) and Boss patterns (honey_barrage + star_cross_beam)', async () => {
    const { CombatSystem } = await import('./CombatSystem');
    const { computeEffectiveStats } = await import('./ProgressionSystem');
    const { getDungeonLayout } = await import('@/game/core/SceneLayout');

    const stats = computeEffectiveStats({});
    const noopCallbacks = createNoopCombatCallbacks();

    // 1) Biome 7 boiling_wax_drop: initial splash deals 25 HP once; lingering puddle applies 0.78x slow with 0 extra damage
    const combat = new CombatSystem();
    combat.resetRun();
    combat.syncPlayerStats(stats);
    const honeyLayout = getDungeonLayout('amber_honey_cellar', 2);
    const player = {
      x: 600,
      y: 550,
      vx: 0,
      vy: 0,
      radius: 18,
      aimAngleRad: 0,
      isMoving: false,
      mouseWorldX: 650,
      mouseWorldY: 550,
    };
    combat.traps.push({
      id: 'wax_1',
      mechanic: 'boiling_wax_drop',
      x: 600,
      y: 550,
      vx: 0,
      vy: 0,
      dirX: 0,
      dirY: 1,
      length: 0,
      halfWidth: 56,
      radius: 56,
      damage: HP_PER_CHEF_HAT,
      color: '#fbbf24',
      telegraphSec: 1.25,
      activeSec: 1.8,
      intervalSec: 4.5,
      phase: 'active',
      phaseTimerSec: 1.8,
      hasFiredBurst: false,
    });
    const hpStart = combat.playerHealth.current;
    combat.stepCombat({
      dtSec: 0.05,
      player,
      layout: honeyLayout,
      biomeId: 'amber_honey_cellar',
      stats,
      attackRequested: false,
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: noopCallbacks,
    });
    expect(combat.playerHealth.current).toBe(hpStart - HP_PER_CHEF_HAT);
    expect(combat.getPlayerTrapSpeedMult()).toBeCloseTo(0.78, 3);
    // Wait out i-frames while standing in lingering honey puddle -> STILL slowed, ZERO additional damage!
    combat.playerHealth.invulnerableTimerSec = 0;
    combat.stepCombat({
      dtSec: 0.05,
      player,
      layout: honeyLayout,
      biomeId: 'amber_honey_cellar',
      stats,
      attackRequested: false,
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: noopCallbacks,
    });
    expect(combat.playerHealth.current).toBe(hpStart - HP_PER_CHEF_HAT);
    expect(combat.getPlayerTrapSpeedMult()).toBeCloseTo(0.78, 3);

    // 2) Biome 7 Boss (Honey Queen): honey_barrage launches 6 controllable 1-Chef-Hat amber wax orbs
    combat.resetRun();
    combat.syncPlayerStats(stats);
    const queenDef = BIOME_BOSS_BY_BIOME.get('amber_honey_cellar')!;
    combat.enemies.push({
      id: 'boss_queen_test',
      defId: queenDef.lootEnemyId,
      x: 780,
      y: 550,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: queenDef.radius,
      hp: queenDef.maxHp,
      maxHp: queenDef.maxHp,
      contactDamage: 0,
      moveSpeed: queenDef.moveSpeed,
      hitFlashTimerSec: 0,
      aiTimerSec: 1,
      spawnedChildrenCount: 0,
      chargePhase: 'telegraph',
      chargeDirX: -1,
      chargeDirY: 0,
      spawnAgeSec: 1,
      isBoss: true,
      bossId: queenDef.id,
      bossNameZh: queenDef.nameZh,
      bossPattern: queenDef.pattern,
      bossSkillPhase: 'telegraph',
      bossSkillTimerSec: 0.02,
      bossSkillCooldownSec: queenDef.cooldownSec,
      bossSkillCount: 0,
    });
    combat.stepCombat({
      dtSec: 0.05,
      player,
      layout: honeyLayout,
      biomeId: 'amber_honey_cellar',
      stats,
      attackRequested: false,
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      difficulty: 'relaxed',
      callbacks: noopCallbacks,
    });
    expect(combat.enemyProjectiles).toHaveLength(6);
    expect(combat.enemyProjectiles[0]?.damage).toBe(HP_PER_CHEF_HAT);

    // 3) Biome 8 Boss (Starlight Maitre): star_cross_beam (+) hits cardinal player for 1 Chef Hat + spawns 4 star orbs,
    //    while 45° diagonal player safely dodges the + beam!
    combat.resetRun();
    combat.syncPlayerStats(stats);
    const starLayout = getDungeonLayout('starlight_royal_kitchen', 4);
    const maitreDef = BIOME_BOSS_BY_BIOME.get('starlight_royal_kitchen')!;
    const spawnMaitre = (skillCount: number) => {
      combat.enemies.push({
        id: `boss_maitre_${skillCount}`,
        defId: maitreDef.lootEnemyId,
        x: 700,
        y: 550,
        vx: 0,
        vy: 0,
        knockbackVx: 0,
        knockbackVy: 0,
        radius: maitreDef.radius,
        hp: maitreDef.maxHp,
        maxHp: maitreDef.maxHp,
        contactDamage: 0,
        moveSpeed: maitreDef.moveSpeed,
        hitFlashTimerSec: 0,
        aiTimerSec: 1,
        spawnedChildrenCount: 0,
        chargePhase: 'telegraph',
        chargeDirX: -1,
        chargeDirY: 0,
        spawnAgeSec: 1,
        isBoss: true,
        bossId: maitreDef.id,
        bossNameZh: maitreDef.nameZh,
        bossPattern: maitreDef.pattern,
        bossSkillPhase: 'telegraph',
        bossSkillTimerSec: 0.02,
        bossSkillCooldownSec: maitreDef.cooldownSec,
        bossSkillCount: skillCount,
      });
    };

    // Cast 0 (+ cross): player directly west at (540, 550) takes 1 Chef Hat
    spawnMaitre(0);
    const hpBeforeCross = combat.playerHealth.current;
    combat.stepCombat({
      dtSec: 0.05,
      player: { ...player, x: 540, y: 550 },
      layout: starLayout,
      biomeId: 'starlight_royal_kitchen',
      stats,
      attackRequested: false,
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: noopCallbacks,
    });
    expect(combat.playerHealth.current).toBe(hpBeforeCross - HP_PER_CHEF_HAT);
    expect(combat.enemyProjectiles).toHaveLength(4);

    // Cast 0 (+ cross) with player at 45° diagonal (580, 430): takes 0 damage!
    combat.resetRun();
    combat.syncPlayerStats(stats);
    spawnMaitre(0);
    const hpDiagStart = combat.playerHealth.current;
    combat.stepCombat({
      dtSec: 0.05,
      player: { ...player, x: 580, y: 430 },
      layout: starLayout,
      biomeId: 'starlight_royal_kitchen',
      stats,
      attackRequested: false,
      godMode: false,
      oneHitKill: false,
      dropRateMult: 1,
      callbacks: noopCallbacks,
    });
    expect(combat.playerHealth.current).toBe(hpDiagStart);
  });

  it('computes exact directional barrage telegraph lanes for all projectile bosses without bespoke lanes', () => {
    const aim = 0.4;

    const spore = getBossBarrageTelegraphSpec('spore_ring', aim, 0);
    expect(spore?.angles).toHaveLength(6);
    expect(spore?.angles[0]).toBeCloseTo(aim, 6);
    expect(spore?.angles[3]).toBeCloseTo(aim + Math.PI, 6);
    expect(spore?.paletteKey).toBe('boss_barrage_red');

    const ink = getBossBarrageTelegraphSpec('ink_fan', aim, 0);
    expect(ink?.angles).toHaveLength(3);
    expect(ink?.angles[0]).toBeCloseTo(aim - 0.36, 6);
    expect(ink?.angles[1]).toBeCloseTo(aim, 6);
    expect(ink?.angles[2]).toBeCloseTo(aim + 0.36, 6);
    expect(ink?.paletteKey).toBe('boss_barrage_red');

    const hybridRing = getBossBarrageTelegraphSpec('hybrid_volley', aim, 0);
    expect(hybridRing?.angles).toHaveLength(5);
    expect(hybridRing?.angles[0]).toBeCloseTo(aim, 6);
    expect(hybridRing?.paletteKey).toBe('boss_barrage_red');
    expect(getBossBarrageTelegraphSpec('hybrid_volley', aim, 1)).toBeNull();

    const flame = getBossBarrageTelegraphSpec('flame_breath', aim, 0);
    expect(flame?.angles).toHaveLength(5);
    expect(flame?.angles[0]).toBeCloseTo(aim - 0.525, 6);
    expect(flame?.angles[2]).toBeCloseTo(aim, 6);
    expect(flame?.angles[4]).toBeCloseTo(aim + 0.525, 6);
    expect(flame?.paletteKey).toBe('boss_barrage_red');

    // All biome bosses use prominent danger-red projectile hues to avoid confusion with player skills
    for (const boss of BIOME_BOSSES) {
      expect(['#ef4444', '#e11d48', '#f43f5e']).toContain(boss.projectileColor);
    }

    // Bosses with dedicated charge / honeycomb / cross-beam telegraphs return null
    expect(getBossBarrageTelegraphSpec('charge_slam', aim, 0)).toBeNull();
    expect(getBossBarrageTelegraphSpec('frost_charge', aim, 0)).toBeNull();
    expect(getBossBarrageTelegraphSpec('honey_barrage', aim, 0)).toBeNull();
    expect(getBossBarrageTelegraphSpec('star_cross_beam', aim, 0)).toBeNull();
  });
});
