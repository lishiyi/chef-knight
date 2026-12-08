import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  ART_ASSETS,
  BGM_TRACKS,
  CORE_SPRITES,
  ENEMY_ACTION_SPRITES,
  getAchievementSpriteUrl,
  getAllCanvasAssetUrls,
  getBgmTrackSpec,
  getBiomeFloorUrl,
  getEnemyActionSpriteUrl,
} from '@/data';
import {
  createDefaultSaveData,
  getEnemyDeathSfx,
  getWeaponSwingSfx,
  SaveManager,
  type SfxKind,
  SoundManager,
} from '@/game/core';
import { Camera } from '@/game/render/Camera';
import { CanvasRenderer } from '@/game/render/CanvasRenderer';
import { EffectsRenderer } from '@/game/render/EffectsRenderer';
import { WeaponVfxRenderer } from '@/game/render/WeaponVfxRenderer';
import { createMemoryStorage } from '@/test/testHelpers';

describe('Graphics & Audio Polish Suite', () => {
  it('ships @2x WebP backdrops, 4-frame Chef Knight sprites, 6 enemy action sprites, and 7 studio acoustic BGM loops on disk', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const expectedFiles = [
      ART_ASSETS.titleHero,
      ART_ASSETS.introComic,
      ART_ASSETS.endingComic,
      ART_ASSETS.kitchenBg,
      getBiomeFloorUrl('fungal_foyer'),
      getBiomeFloorUrl('seafood_sewers'),
      getBiomeFloorUrl('juicy_jungle'),
      getBiomeFloorUrl('candy_caverns'),
      getBiomeFloorUrl('sizzling_volcano'),
      getBiomeFloorUrl('frostbite_freezer'),
      CORE_SPRITES.chefKnight,
      CORE_SPRITES.chefKnightWalk1,
      CORE_SPRITES.chefKnightWalk2,
      CORE_SPRITES.chefKnightAttack,
      CORE_SPRITES.goblinCookWork,
      CORE_SPRITES.goblinCustomerWalk,
      CORE_SPRITES.goblinWaiterWalk,
      CORE_SPRITES.stationRamenCart,
      CORE_SPRITES.stationPrepTable,
      CORE_SPRITES.trapCandyBoulder,
      CORE_SPRITES.trapLavaGeyser,
      CORE_SPRITES.trapIceSpike,
      CORE_SPRITES.carriedPlate,
      CORE_SPRITES.chestBigCracked,
      ...Object.values(ENEMY_ACTION_SPRITES),
    ];

    const preloaded = new Set(getAllCanvasAssetUrls());
    for (const url of expectedFiles) {
      expect(url.endsWith('.webp')).toBe(true);
      const rel = url.replace(/^\//, '');
      const fullPath = path.join(publicDir, rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(2048);
    }
    expect(preloaded.has(CORE_SPRITES.goblinCookWork)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.goblinCustomerWalk)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.goblinWaiterWalk)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.stationPrepTable)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.trapCandyBoulder)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.trapLavaGeyser)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.trapIceSpike)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.carriedPlate)).toBe(true);
    expect(preloaded.has(CORE_SPRITES.chestBigCracked)).toBe(true);
    for (const enemyId of [
      'mushroom',
      'clam_snapper',
      'pineapple_golem',
      'gummy_knight',
      'chili_imp',
      'snow_cone_yeti',
    ]) {
      const actionUrl = getEnemyActionSpriteUrl(enemyId);
      expect(actionUrl).toBeTruthy();
      expect(preloaded.has(actionUrl!)).toBe(true);
    }

    // All 11 acoustic multi-instrument BGM tracks exist & have compact streaming sizes (incl. urgent 10s sprint & boss theme)
    expect(Object.keys(BGM_TRACKS)).toHaveLength(11);
    expect(getBgmTrackSpec('kitchen')?.key).toBe('kitchen');
    expect(getBgmTrackSpec('dungeon', 'fungal_foyer')?.key).toBe('fungal');
    expect(getBgmTrackSpec('dungeon', 'fungal_foyer', true)?.key).toBe('urgent');
    expect(getBgmTrackSpec('dungeon', 'fungal_foyer', false, true)?.key).toBe('boss');
    // Boss BGM takes priority over low-time urgency BGM
    expect(getBgmTrackSpec('dungeon', 'fungal_foyer', true, true)?.key).toBe('boss');
    expect(getBgmTrackSpec('dungeon', 'seafood_sewers')?.key).toBe('seafood');
    expect(getBgmTrackSpec('dungeon', 'juicy_jungle')?.key).toBe('jungle');
    expect(getBgmTrackSpec('dungeon', 'candy_caverns')?.key).toBe('candy');
    expect(getBgmTrackSpec('dungeon', 'sizzling_volcano')?.key).toBe('volcano');
    expect(getBgmTrackSpec('dungeon', 'frostbite_freezer')?.key).toBe('freezer');
    expect(getBgmTrackSpec('dungeon', 'amber_honey_cellar')?.key).toBe('honey');
    expect(getBgmTrackSpec('dungeon', 'starlight_royal_kitchen')?.key).toBe('starlight');
    expect(getBgmTrackSpec('none')).toBeNull();
    for (const track of Object.values(BGM_TRACKS)) {
      const rel = track.url.replace(/^\//, '');
      const fullPath = path.join(publicDir, rel);
      expect(fs.existsSync(fullPath), `Missing BGM track: ${fullPath}`).toBe(true);
      const size = fs.statSync(fullPath).size;
      expect(size).toBeGreaterThan(50_000);
      expect(size).toBeLessThan(350_000);
      expect(track.loopDurationSec).toBeGreaterThan(10);
    }

    // All 12 achievements resolve to real sprite icons on disk
    for (const ach of ACHIEVEMENTS) {
      const iconUrl = getAchievementSpriteUrl(ach.id);
      const fullPath = path.join(publicDir, iconUrl.replace(/^\//, ''));
      expect(fs.existsSync(fullPath), `Missing achievement sprite: ${fullPath}`).toBe(true);
    }

    // Zero legacy JPGs remain under public/assets/art
    const artFiles = fs.readdirSync(path.join(publicDir, 'assets/art'));
    expect(artFiles.some((f) => f.endsWith('.jpg'))).toBe(false);
  });

  it('supports trauma-based smooth harmonic camera shake, micro-roll, directional kick, look-ahead, and zoom pulse', () => {
    const cam = new Camera();
    cam.triggerShake(8, 0.25);
    expect(cam.getTrauma()).toBeGreaterThan(0.4);

    cam.updateShake(0.05);
    const origin1 = cam.getRenderOrigin();
    expect(Math.hypot(origin1.x, origin1.y)).toBeGreaterThan(0.1);
    expect(Math.abs(cam.getRenderRollRad())).toBeLessThanOrEqual(0.012);

    cam.triggerDirectionalKick(1, 0, 6);
    cam.updateShake(0.016);
    expect(cam.getRenderOrigin().x).not.toBe(0);

    // Zoom pulse eases above 1.0 then smoothly returns to 1.0
    cam.triggerZoomPulse(1.08, 0.4);
    cam.updateShake(0.2);
    expect(cam.getZoom()).toBeGreaterThan(1.05);
    cam.updateShake(0.25);
    expect(cam.getZoom()).toBe(1);

    // Look-ahead shifts camera origin smoothly inside arena bounds
    cam.snapTo(700, 400, 1440, 810);
    const beforeX = cam.x;
    cam.setLookAhead(30, 0);
    cam.follow(700, 400, 1440, 810, 0.25);
    expect(cam.x).toBeGreaterThan(beforeX);

    // Decays smoothly back to zero after sufficient elapsed time
    for (let i = 0; i < 60; i += 1) {
      cam.updateShake(0.05);
    }
    expect(cam.getTrauma()).toBe(0);
    expect(cam.getRenderRollRad()).toBe(0);

    // Disabling camera shake zeroes everything immediately
    cam.triggerShake(10, 0.3);
    cam.triggerDirectionalKick(0, 1, 8);
    cam.setShakeEnabled(false);
    expect(cam.getTrauma()).toBe(0);
    expect(cam.getRenderOrigin()).toEqual({ x: cam.x, y: cam.y });
  });

  it('merges rapid multi-hit damage popups, tracks slash trails & decals, and respects graphicsQuality caps', () => {
    const fx = new EffectsRenderer();
    fx.setQuality('high');

    // Rapid hits on the same target merge into a single accumulating popup
    fx.spawnFloatingText({
      x: 100,
      y: 200,
      text: '-12',
      color: '#fef08a',
      targetKey: 'enemy_1',
      numericValue: 12,
      prefix: '-',
    });
    fx.spawnFloatingText({
      x: 104,
      y: 198,
      text: '-18',
      color: '#fde047',
      targetKey: 'enemy_1',
      numericValue: 18,
      prefix: '-',
      isCrit: true,
    });
    expect(fx.activeCount).toBe(1);

    fx.spawnSlashTrail({
      x: 100,
      y: 200,
      aimAngleRad: 0,
      arcRad: Math.PI / 2,
      range: 92,
      isCrit: true,
    });
    expect(fx.activeSlashTrailCount).toBe(1);

    fx.spawnDecal({ x: 100, y: 200, radius: 22, color: '#ef4444', kind: 'splat' });
    fx.spawnShockwave({ x: 100, y: 200, radius: 64, color: '#fb923c' });
    expect(fx.activeDecalCount).toBe(1);
    expect(fx.activeParticleCount).toBe(1);

    // Low quality disables decals cleanly
    fx.setQuality('low');
    expect(fx.activeDecalCount).toBe(0);
    fx.spawnDecal({ x: 50, y: 50, radius: 20, color: '#ef4444', kind: 'scorch' });
    expect(fx.activeDecalCount).toBe(0);
  });

  it('dynamically scales down internal resolution on sustained frame drops and advances iris wipe transitions', () => {
    const renderer = new CanvasRenderer();
    renderer.setGraphicsQuality('high');
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);

    renderer.triggerIrisTransition(0.5, 0.5, 0.4);
    expect(renderer.getTransitionProgress()).toBeLessThan(0.1);
    renderer.updateTransition(0.2);
    expect(renderer.getTransitionProgress()).toBeCloseTo(0.5, 2);
    renderer.updateTransition(0.25);
    expect(renderer.getTransitionProgress()).toBe(1);

    // Simulate ~3.5 seconds of heavy frame drops (~30 FPS = 33ms/frame)
    for (let i = 0; i < 110; i += 1) {
      renderer.recordFrameTimeMs(33);
    }
    expect(renderer.getDynamicResolutionScale()).toBeLessThan(1.0);

    // Simulate sustained smooth 60 FPS (16ms/frame) recovery
    for (let i = 0; i < 420; i += 1) {
      renderer.recordFrameTimeMs(16);
    }
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);
  });

  it('persists and normalizes graphicsQuality in SaveManager safely', () => {
    const storage = createMemoryStorage();
    const sm = new SaveManager('test_gfx_save', storage);
    const data = createDefaultSaveData();
    expect(data.settings.graphicsQuality).toBe('high');

    data.settings.graphicsQuality = 'medium';
    sm.save(data);
    const loaded = sm.load();
    expect(loaded.settings.graphicsQuality).toBe('medium');

    // Invalid quality string normalizes cleanly back to default 'high'
    const raw = JSON.parse(storage.getItem('test_gfx_save')!);
    raw.settings.graphicsQuality = 'ultra_invalid';
    storage.setItem('test_gfx_save', JSON.stringify(raw));
    expect(sm.load().settings.graphicsQuality).toBe('high');
  });

  it('maps enemy archetypes & equipped weapons to tailored SFX, climbs pentatonic combo pitch ladder, and runs full audio suite safely', () => {
    expect(getEnemyDeathSfx('tomato')).toBe('kill_squish');
    expect(getEnemyDeathSfx('clam_snapper')).toBe('kill_crunch');
    expect(getEnemyDeathSfx('ink_squid')).toBe('kill_splash');
    expect(getEnemyDeathSfx('marshmallow_puff')).toBe('kill_pop');
    expect(getEnemyDeathSfx('unknown_mob')).toBe('kill');

    expect(getWeaponSwingSfx('iron_spatula')).toBe('swing');
    expect(getWeaponSwingSfx('butcher_cleaver')).toBe('swing_heavy');
    expect(getWeaponSwingSfx('twin_whisks')).toBe('swing_light');
    expect(getWeaponSwingSfx('skewer_lance')).toBe('swing_thrust');
    expect(getWeaponSwingSfx('cast_iron_wok')).toBe('swing_wok');
    expect(getWeaponSwingSfx('starlight_ladle')).toBe('swing_starlight');
    expect(getWeaponSwingSfx(undefined)).toBe('swing');

    const sound = new SoundManager();
    const p1 = sound.getComboPitchMultiplier('pickup', 1.0);
    const p2 = sound.getComboPitchMultiplier('pickup', 1.2);
    const p3 = sound.getComboPitchMultiplier('pickup', 1.4);
    expect(p1).toBeCloseTo(1.0, 4);
    expect(p2).toBeGreaterThan(p1);
    expect(p3).toBeGreaterThan(p2);
    // Resets back to root after idle > 0.85s
    expect(sound.getComboPitchMultiplier('pickup', 3.0)).toBeCloseTo(1.0, 4);
    sound.setSceneMusic('kitchen');
    expect(sound.getSceneMusicMode()).toBe('kitchen');
    sound.setSceneMusic('dungeon', 'candy_caverns');
    sound.setUrgency(0.75);
    expect(sound.getUrgency()).toBeCloseTo(0.75, 5);

    const allSfx: SfxKind[] = [
      'swing',
      'swing_heavy',
      'swing_light',
      'swing_thrust',
      'swing_wok',
      'swing_starlight',
      'hit',
      'crit',
      'kill',
      'kill_squish',
      'kill_crunch',
      'kill_splash',
      'kill_pop',
      'pickup',
      'ingredient_plop',
      'chest',
      'cook_complete',
      'season',
      'coin',
      'upgrade',
      'hurt',
      'lightning',
      'rolling_pin',
      'hammer',
      'achievement',
      'portal',
      'timer_tick',
      'footstep',
      'heartbeat',
      'ui_click',
      'ui_open',
      'ui_close',
      'result_victory',
      'result_return',
    ];
    expect(() => {
      for (const sfx of allSfx) {
        sound.play(sfx, { pan: 0.4, pitchScale: 1.05, volumeScale: 0.9 });
      }
      sound.setVolumes({ master: 0.7, sfx: 0.8, bgm: 0.5 });
      sound.dispose();
    }).not.toThrow();
  });

  it('animates hired Goblin Waiters through a full Prep Table -> Ramen Cart delivery cycle carrying dishes', async () => {
    const { CookingSystem } = await import('@/game/systems/CookingSystem');
    const { EventBus } = await import('@/game/core/EventBus');
    const bus = new EventBus();
    const cooking = new CookingSystem();
    cooking.init(bus);

    const cookedDishes: Record<string, number> = { mushroom_soup: 5 };
    const seenPhases = new Set<string>();
    let sawCarriedDish = false;
    let sawLeftFacing = false;
    let servedCount = 0;
    let maxFlyingDishes = 0;

    for (let step = 0; step < 140; step += 1) {
      if ((cookedDishes.mushroom_soup ?? 0) < 2) {
        cookedDishes.mushroom_soup = 5;
      }
      cooking.stepKitchen({
        dtSec: 0.05,
        nearCauldron: false,
        nearCounter: false,
        allowAutoInteract: true,
        goblinCookCount: 0,
        goblinServerCount: 3,
        selectedRecipeId: 'mushroom_soup',
        unlockedRecipes: ['mushroom_soup'],
        inventory: {},
        cookedDishes,
        cookSpeedMult: 1,
        dishPriceMult: 1,
        callbacks: {
          onCookStarted: () => {},
          onDishCooked: () => {},
          onDishServed: () => {
            servedCount += 1;
          },
        },
      });
      maxFlyingDishes = Math.max(maxFlyingDishes, cooking.getFlyingDishes().length);
      for (const w of cooking.getWaiters()) {
        seenPhases.add(w.phase);
        if (w.carryingDishId === 'mushroom_soup') sawCarriedDish = true;
        if (w.facing === -1) sawLeftFacing = true;
        expect(w.tossTimerSec).toBe(0);
      }
    }

    expect(cooking.getWaiters()).toHaveLength(3);
    expect(seenPhases.has('to_pickup')).toBe(true);
    expect(seenPhases.has('picking_up')).toBe(true);
    expect(seenPhases.has('to_cart')).toBe(true);
    expect(seenPhases.has('delivering')).toBe(true);
    expect(sawCarriedDish).toBe(true);
    expect(sawLeftFacing).toBe(true);
    expect(servedCount).toBeGreaterThanOrEqual(3);
    expect(maxFlyingDishes).toBe(0);
    cooking.dispose();
  });

  it('suppresses aim range indicator during active slashes, avoids flicker between rapid swings, and preserves high-contrast mode', () => {
    const vfx = new WeaponVfxRenderer({} as never);

    // Idle before any swing: visible
    expect(vfx.computeAimConeAlpha(false, 1.0, false)).toBe(1);

    // Active slash in normal mode: completely hidden to avoid overlapping slash VFX
    expect(vfx.computeAimConeAlpha(true, 2.0, false)).toBe(0);
    // Brief cooldown gap between rapid swings: stays hidden (no flicker)
    expect(vfx.computeAimConeAlpha(false, 2.4, false)).toBe(0);
    // Smoothly fades back in once idle past hold window
    const midFade = vfx.computeAimConeAlpha(false, 2.72, false);
    expect(midFade).toBeGreaterThan(0);
    expect(midFade).toBeLessThan(1);
    expect(vfx.computeAimConeAlpha(false, 3.0, false)).toBe(1);

    // High-contrast mode stays visible (dimmed) during active swings
    const hcActive = vfx.computeAimConeAlpha(true, 4.0, true);
    expect(hcActive).toBeGreaterThan(0.2);
    expect(hcActive).toBeLessThan(0.6);
    expect(vfx.computeAimConeAlpha(false, 5.0, true)).toBe(1);

    // Run/timer reset restores visibility cleanly
    expect(vfx.computeAimConeAlpha(true, 6.0, false)).toBe(0);
    expect(vfx.computeAimConeAlpha(false, 0.1, false)).toBe(1);
  });

  it('supports title/result ambient BGM specs, pause/modal muffling, boss Phase-2 enrage state, biome preloading, and retry reset', () => {
    expect(getBgmTrackSpec('title')?.key).toBe('kitchen');
    expect(getBgmTrackSpec('result')?.key).toBe('kitchen');
    expect(getBgmTrackSpec('none')).toBeNull();

    const sound = new SoundManager();
    expect(sound.isBgmMuffled()).toBe(false);
    sound.setBgmMuffled(true);
    expect(sound.isBgmMuffled()).toBe(true);
    sound.setBgmMuffled(false);
    expect(sound.isBgmMuffled()).toBe(false);

    sound.setSceneMusic('dungeon', 'sizzling_volcano');
    sound.setBossActive(true);
    sound.setBossEnraged(true);
    expect(sound.isBossEnraged()).toBe(true);
    // Leaving boss fight automatically resets enrage state
    sound.setBossActive(false);
    expect(sound.isBossEnraged()).toBe(false);

    // Leaving dungeon resets boss + enrage + urgency cleanly
    sound.setBossActive(true);
    sound.setBossEnraged(true);
    sound.setSceneMusic('result');
    expect(sound.getSceneMusicMode()).toBe('result');
    expect(sound.isBossActive()).toBe(false);
    expect(sound.isBossEnraged()).toBe(false);

    // Preloading biome BGM and resetting failed loads stay safe in headless Node
    expect(() => {
      sound.preloadBiomeBgm('frostbite_freezer');
      sound.resetFailedBgmLoads();
      sound.dispose();
    }).not.toThrow();
  });
});
