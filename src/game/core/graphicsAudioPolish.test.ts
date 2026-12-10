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
  GameEngine,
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
      expect(size).toBeLessThan(1_200_000);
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

    // Simulate ~3.5 seconds of genuine heavy frame drops on 60Hz display (~25 FPS = 40ms/frame)
    for (let i = 0; i < 95; i += 1) {
      renderer.recordFrameTimeMs(40);
    }
    expect(renderer.getDynamicResolutionScale()).toBeLessThan(1.0);

    // Simulate sustained smooth 60 FPS (16ms/frame) recovery past the 5s cooldown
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
      'shield_block',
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

  it('supports title/result ambient BGM specs, pause/modal muffling, boss active state, biome preloading, and retry reset', () => {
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
    expect(sound.isBossActive()).toBe(true);
    // Leaving boss fight clears boss active state
    sound.setBossActive(false);
    expect(sound.isBossActive()).toBe(false);

    // Leaving dungeon resets boss + urgency cleanly
    sound.setBossActive(true);
    sound.setSceneMusic('result');
    expect(sound.getSceneMusicMode()).toBe('result');
    expect(sound.isBossActive()).toBe(false);

    // Preloading biome BGM and resetting failed loads stay safe in headless Node
    expect(() => {
      sound.preloadBiomeBgm('frostbite_freezer');
      sound.resetFailedBgmLoads();
      sound.dispose();
    }).not.toThrow();
  });

  it('supports compactDamageNumbers filtering/capping and reducedPlayerVfx dimming without losing critical combat cues', () => {
    const fx = new EffectsRenderer();
    fx.setQuality('high');

    // Spawn 12 distinct normal non-crit enemy damage numbers + critical protected popups
    for (let i = 1; i <= 12; i += 1) {
      fx.spawnFloatingText({
        x: 100 + i * 10,
        y: 120,
        text: `${i * 10}`,
        color: '#fef08a',
        targetKey: `enemy_${i}`,
        numericValue: i * 10,
      });
    }
    fx.spawnFloatingText({
      x: 200,
      y: 200,
      text: '-15',
      color: '#ff3b5c',
      isPlayerDamage: true,
    });
    fx.spawnFloatingText({
      x: 210,
      y: 200,
      text: '🛡️ 格挡！',
      color: '#7dd3fc',
      isCrit: true,
    });
    fx.spawnFloatingText({
      x: 220,
      y: 200,
      text: '+25 ❤️',
      color: '#4ade80',
    });
    fx.spawnFloatingText({
      x: 230,
      y: 200,
      text: '🔥 猛火狂热！',
      color: '#fb923c',
    });
    fx.spawnFloatingText({
      x: 240,
      y: 200,
      text: '180!',
      color: '#fde047',
      isCrit: true,
      targetKey: 'enemy_crit',
      numericValue: 180,
    });

    // Data layer is completely untouched regardless of compact render toggle
    expect(fx.activeCount).toBe(17);

    const drawnTexts: { text: string; alpha: number; scale: number }[] = [];
    let curScale = 1;
    const scaleStack: number[] = [];
    const alphaStack: number[] = [];
    const mockCtxObj = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      textAlign: 'center',
      textBaseline: 'middle',
      font: '',
      lineWidth: 1,
      lineJoin: 'round',
      lineCap: 'round',
      strokeStyle: '',
      fillStyle: '',
      save() {
        scaleStack.push(curScale);
        alphaStack.push(mockCtxObj.globalAlpha);
      },
      restore() {
        curScale = scaleStack.pop() ?? 1;
        mockCtxObj.globalAlpha = alphaStack.pop() ?? 1;
      },
      translate() {},
      rotate() {},
      scale(sx: number) {
        curScale *= sx;
      },
      beginPath() {},
      arc() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      fill() {},
      stroke() {},
      fillRect() {},
      strokeRect() {},
      measureText: (t: string) => ({ width: t.length * 8 }),
      strokeText() {},
      fillText(text: string) {
        drawnTexts.push({ text, alpha: mockCtxObj.globalAlpha, scale: curScale });
      },
      drawImage() {},
    };
    const mockCtx = mockCtxObj as unknown as CanvasRenderingContext2D;

    // Compact mode: caps normal non-crit numbers to newest 8 (50..120), dims & shrinks them,
    // and keeps player damage, shield block, heal, notice, and crit 100% intact
    fx.renderFloatingTexts(mockCtx, undefined, true);
    const renderedLabels = drawnTexts.map((d) => d.text);
    expect(renderedLabels).toContain('-15');
    expect(renderedLabels).toContain('🛡️ 格挡！');
    expect(renderedLabels).toContain('+25 ❤️');
    expect(renderedLabels).toContain('🔥 猛火狂热！');
    expect(renderedLabels).toContain('180!');
    // Oldest 4 normal numbers (10, 20, 30, 40) are skipped; newest 8 (50..120) are rendered
    expect(renderedLabels).not.toContain('10');
    expect(renderedLabels).not.toContain('40');
    expect(renderedLabels).toContain('50');
    expect(renderedLabels).toContain('120');
    expect(drawnTexts).toHaveLength(13);

    const normalHit = drawnTexts.find((d) => d.text === '120')!;
    const playerHit = drawnTexts.find((d) => d.text === '-15')!;
    expect(normalHit.alpha).toBeCloseTo(0.62, 2);
    expect(playerHit.alpha).toBe(1);

    // Reduced player VFX: dims normal sparks & skips ~half, while keeping shield shatter ring (#38bdf8) crisp
    fx.clear();
    fx.spawnBurst({ x: 50, y: 50, color: '#fde047', count: 10, shape: 'spark', additive: true });
    fx.spawnShockwave({ x: 60, y: 60, radius: 52, color: '#38bdf8', durationSec: 0.3 });

    const ringAlphasNormal: number[] = [];
    const ringAlphasReduced: number[] = [];
    let rectDrawsNormal = 0;
    let rectDrawsReduced = 0;
    const makeParticleCtx = (ringAlphas: number[], onRect: () => void) => {
      const ctxObj = {
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        lineCap: 'round',
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        save() {},
        restore() {
          ctxObj.globalAlpha = 1;
        },
        translate() {},
        rotate() {},
        beginPath() {},
        arc() {},
        stroke() {
          ringAlphas.push(ctxObj.globalAlpha);
        },
        fillRect() {
          onRect();
        },
        fill() {},
      };
      return ctxObj as unknown as CanvasRenderingContext2D;
    };

    fx.renderTrailsAndParticles(
      makeParticleCtx(ringAlphasNormal, () => {
        rectDrawsNormal += 1;
      }),
      false,
    );
    fx.renderTrailsAndParticles(
      makeParticleCtx(ringAlphasReduced, () => {
        rectDrawsReduced += 1;
      }),
      true,
    );
    expect(rectDrawsReduced).toBeLessThan(rectDrawsNormal);
    expect(ringAlphasReduced[0]).toBeCloseTo(ringAlphasNormal[0]!, 4);

    // Enemy projectiles keep dark-ink 2px outer stroke + white core and WeaponVfxRenderer scales slash alpha
    const strokeCalls: { color: string; width: number }[] = [];
    const fillColors: string[] = [];
    const slashAlphas: number[] = [];
    const vfxCtxObj = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      lineCap: 'round',
      lineJoin: 'round',
      save() {},
      restore() {
        vfxCtxObj.globalAlpha = 1;
      },
      beginPath() {},
      arc() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      translate() {},
      rotate() {},
      stroke() {
        strokeCalls.push({ color: String(vfxCtxObj.strokeStyle), width: vfxCtxObj.lineWidth });
      },
      fill() {
        fillColors.push(String(vfxCtxObj.fillStyle));
        slashAlphas.push(vfxCtxObj.globalAlpha);
      },
      drawImage() {},
    };
    const vfxCtx = vfxCtxObj as unknown as CanvasRenderingContext2D;

    const vfx = new WeaponVfxRenderer({
      getGlowSprite: () => null,
      drawGlowAt: () => {},
      fillRoundedRect: () => {},
      strokeRoundedRect: () => {},
    } as never);
    vfx.drawEnemyProjectiles(vfxCtx, [
      {
        id: 'p1',
        x: 100,
        y: 100,
        vx: 10,
        vy: 0,
        radius: 7,
        damage: 10,
        remainingSec: 1,
        color: '#ef4444',
      },
    ]);
    expect(strokeCalls.some((s) => s.color === '#18040b' && s.width >= 1.8 && s.width <= 2.2)).toBe(
      true,
    );
    expect(fillColors).toContain('#ffffff');

    slashAlphas.length = 0;
    const sampleSlash = {
      x: 100,
      y: 100,
      aimAngleRad: 0,
      arcDeg: 110,
      range: 90,
      elapsedSec: 0.02,
      durationSec: 0.2,
      weaponId: 'iron_spatula' as const,
      swingFlip: 1 as const,
    };
    vfx.drawSlashEffects(vfxCtx, [sampleSlash], false);
    const maxNormalSlashAlpha = Math.max(...slashAlphas);
    slashAlphas.length = 0;
    vfx.drawSlashEffects(vfxCtx, [sampleSlash], true);
    const maxReducedSlashAlpha = Math.max(...slashAlphas);
    expect(maxReducedSlashAlpha / maxNormalSlashAlpha).toBeCloseTo(0.42, 2);

    // GameEngine exposes toggles in snapshot and forwards them into CanvasRenderer.render payload
    const storage = createMemoryStorage();
    const engine = new GameEngine(new SaveManager('test_vfx_forwarding', storage));
    expect(engine.getSnapshot().settings.reducedPlayerVfx).toBe(false);
    expect(engine.getSnapshot().settings.compactDamageNumbers).toBe(false);

    engine.updateSettings({ reducedPlayerVfx: true, compactDamageNumbers: true });
    expect(engine.getSnapshot().settings.reducedPlayerVfx).toBe(true);
    expect(engine.getSnapshot().settings.compactDamageNumbers).toBe(true);

    let capturedPayload: { reducedPlayerVfx?: boolean; compactDamageNumbers?: boolean } | null =
      null;
    const engineInternal = engine as unknown as {
      renderer: CanvasRenderer;
      renderFrame: () => void;
    };
    const origRender = engineInternal.renderer.render.bind(engineInternal.renderer);
    engineInternal.renderer.render = (payload) => {
      capturedPayload = {
        reducedPlayerVfx: payload.reducedPlayerVfx,
        compactDamageNumbers: payload.compactDamageNumbers,
      };
      origRender(payload);
    };
    engineInternal.renderFrame();
    expect(capturedPayload).toEqual({
      reducedPlayerVfx: true,
      compactDamageNumbers: true,
    });
    engine.destroy();
  });

  it('syncs bgmVolume, sfxVolume, and softCombatSfx across GameEngine, SoundManager, Snapshot, save reload, and import', () => {
    const storage = createMemoryStorage();
    const saveMgr = new SaveManager('test_audio_settings_wiring', storage);
    const engine = new GameEngine(saveMgr);
    const engineInternal = engine as unknown as { sound: SoundManager };

    const playedSfx: { kind: SfxKind; volumeScale?: number }[] = [];
    const origPlay = engineInternal.sound.play.bind(engineInternal.sound);
    engineInternal.sound.play = (kind, options) => {
      playedSfx.push({ kind, volumeScale: options?.volumeScale });
      origPlay(kind, options);
    };

    expect(engine.getSnapshot().softCombatSfx).toBe(false);
    expect(engine.getSnapshot().settings.softCombatSfx).toBe(false);
    expect(engineInternal.sound.isSoftCombatSfxEnabled()).toBe(false);

    // Update via dedicated setters -> updates SoundManager, Snapshot, and persists
    engine.setBgmVolume(0.35);
    engine.setSfxVolume(0.6);
    engine.setSoftCombatSfx(true);

    const snap = engine.getSnapshot();
    expect(snap.bgmVolume).toBeCloseTo(0.35, 5);
    expect(snap.sfxVolume).toBeCloseTo(0.6, 5);
    expect(snap.softCombatSfx).toBe(true);
    expect(snap.settings.bgmVolume).toBeCloseTo(0.35, 5);
    expect(snap.settings.sfxVolume).toBeCloseTo(0.6, 5);
    expect(snap.settings.softCombatSfx).toBe(true);
    expect(engineInternal.sound.getBgmVolume()).toBeCloseTo(0.35, 5);
    expect(engineInternal.sound.getSfxVolume()).toBeCloseTo(0.6, 5);
    expect(engineInternal.sound.isSoftCombatSfxEnabled()).toBe(true);
    expect(playedSfx.some((p) => p.kind === 'ui_click')).toBe(true);

    // Export save before destroying and verify reload + import both re-apply to SoundManager
    const exported = engine.exportSaveBase64();
    engine.destroy();

    const reloadedEngine = new GameEngine(new SaveManager('test_audio_settings_wiring', storage));
    const reloadedInternal = reloadedEngine as unknown as { sound: SoundManager };
    expect(reloadedEngine.getSnapshot().bgmVolume).toBeCloseTo(0.35, 5);
    expect(reloadedEngine.getSnapshot().sfxVolume).toBeCloseTo(0.6, 5);
    expect(reloadedEngine.getSnapshot().softCombatSfx).toBe(true);
    expect(reloadedInternal.sound.getBgmVolume()).toBeCloseTo(0.35, 5);
    expect(reloadedInternal.sound.getSfxVolume()).toBeCloseTo(0.6, 5);
    expect(reloadedInternal.sound.isSoftCombatSfxEnabled()).toBe(true);
    reloadedEngine.destroy();

    const importedEngine = new GameEngine(
      new SaveManager('test_audio_settings_import', createMemoryStorage()),
    );
    const importedInternal = importedEngine as unknown as { sound: SoundManager };
    expect(importedEngine.importSaveBase64(exported)).toBe(true);
    expect(importedEngine.getSnapshot().bgmVolume).toBeCloseTo(0.35, 5);
    expect(importedEngine.getSnapshot().sfxVolume).toBeCloseTo(0.6, 5);
    expect(importedEngine.getSnapshot().softCombatSfx).toBe(true);
    expect(importedInternal.sound.getBgmVolume()).toBeCloseTo(0.35, 5);
    expect(importedInternal.sound.getSfxVolume()).toBeCloseTo(0.6, 5);
    expect(importedInternal.sound.isSoftCombatSfxEnabled()).toBe(true);
    importedEngine.destroy();
  });
});
