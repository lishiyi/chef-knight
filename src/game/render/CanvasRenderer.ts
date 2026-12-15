import { CANVAS_HEIGHT, CANVAS_WIDTH, TILE_SIZE } from '@/config/constants';
import {
  ART_ASSETS,
  type BiomeId,
  CORE_SPRITES,
  DEFAULT_WEAPON_ID,
  type GraphicsQuality,
  getBiomeFloorUrl,
  getCurioSpriteUrl,
} from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import { AssetManager } from './AssetManager';
import { BIOME_ATMOSPHERE_SPECS } from './biomeAtmosphere';
import { Camera } from './Camera';
import { drawDungeonOverheadTraps, drawDungeonTraps } from './DungeonTrapsRenderer';
import { EffectsRenderer } from './EffectsRenderer';
import { EntityRenderer } from './EntityRenderer';
import {
  drawCachedRadialGradient,
  drawCachedVignette,
  type GradientStop,
  prefersReducedMotion,
} from './gradientCache';
import { KitchenRenderer } from './KitchenRenderer';
import type { CanvasRenderHelpers, KitchenRenderState, SceneRenderPayload } from './RenderContext';
import { WeaponVfxRenderer } from './WeaponVfxRenderer';

export type { KitchenRenderState, SceneRenderPayload };

const QUALITY_DPR_CAP: Record<GraphicsQuality, number> = {
  high: 2.0,
  medium: 1.5,
  low: 1.0,
};

const AMBIENT_MOTE_COUNT = 16;

const SOUP_PATROL_AURA_STOPS_CACHE = new Map<number, readonly GradientStop[]>();

function getSoupPatrolAuraStops(quantizedBucket: number): readonly GradientStop[] {
  let stops = SOUP_PATROL_AURA_STOPS_CACHE.get(quantizedBucket);
  if (!stops) {
    const qAlpha = quantizedBucket / 50;
    stops = [
      [0, `rgba(94, 234, 212, ${qAlpha.toFixed(2)})`],
      [0.75, `rgba(45, 212, 191, ${(qAlpha * 0.65).toFixed(3)})`],
      [1, 'rgba(45, 212, 191, 0)'],
    ];
    SOUP_PATROL_AURA_STOPS_CACHE.set(quantizedBucket, stops);
  }
  return stops;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  twinkleSpeed: number;
  variant: 0 | 1;
}

/** Subtle offscreen-cached biome-tinted room-edge vignettes (center transparent, edge peak <= 0.13). */
const BIOME_EDGE_VIGNETTE_STOPS: Readonly<Record<BiomeId, readonly GradientStop[]>> = {
  fungal_foyer: [
    [0, 'rgba(48, 25, 76, 0)'],
    [0.56, 'rgba(48, 25, 76, 0)'],
    [0.84, 'rgba(48, 25, 76, 0.055)'],
    [1, 'rgba(48, 25, 76, 0.13)'],
  ],
  seafood_sewers: [
    [0, 'rgba(14, 58, 72, 0)'],
    [0.56, 'rgba(14, 58, 72, 0)'],
    [0.84, 'rgba(14, 58, 72, 0.055)'],
    [1, 'rgba(14, 58, 72, 0.13)'],
  ],
  juicy_jungle: [
    [0, 'rgba(20, 56, 30, 0)'],
    [0.56, 'rgba(20, 56, 30, 0)'],
    [0.84, 'rgba(20, 56, 30, 0.055)'],
    [1, 'rgba(20, 56, 30, 0.125)'],
  ],
  candy_caverns: [
    [0, 'rgba(88, 28, 68, 0)'],
    [0.56, 'rgba(88, 28, 68, 0)'],
    [0.84, 'rgba(88, 28, 68, 0.055)'],
    [1, 'rgba(88, 28, 68, 0.125)'],
  ],
  sizzling_volcano: [
    [0, 'rgba(82, 24, 14, 0)'],
    [0.56, 'rgba(82, 24, 14, 0)'],
    [0.84, 'rgba(82, 24, 14, 0.06)'],
    [1, 'rgba(82, 24, 14, 0.135)'],
  ],
  frostbite_freezer: [
    [0, 'rgba(16, 48, 86, 0)'],
    [0.56, 'rgba(16, 48, 86, 0)'],
    [0.84, 'rgba(16, 48, 86, 0.055)'],
    [1, 'rgba(16, 48, 86, 0.13)'],
  ],
  amber_honey_cellar: [
    [0, 'rgba(78, 44, 10, 0)'],
    [0.56, 'rgba(78, 44, 10, 0)'],
    [0.84, 'rgba(78, 44, 10, 0.055)'],
    [1, 'rgba(78, 44, 10, 0.13)'],
  ],
  starlight_royal_kitchen: [
    [0, 'rgba(38, 22, 84, 0)'],
    [0.56, 'rgba(38, 22, 84, 0)'],
    [0.84, 'rgba(38, 22, 84, 0.06)'],
    [1, 'rgba(38, 22, 84, 0.135)'],
  ],
};

const ROGUELITE_BOSS_CHEST_PALETTE: Readonly<
  Record<
    import('@/data/roguelite').RogueliteRarity,
    { readonly main: string; readonly rgb: string; readonly rim: string }
  >
> = {
  common: { main: '#fde68a', rgb: '253, 230, 138', rim: '#f59e0b' },
  uncommon: { main: '#34d399', rgb: '52, 211, 153', rim: '#10b981' },
  rare: { main: '#38bdf8', rgb: '56, 189, 248', rim: '#0284c7' },
  epic: { main: '#fbbf24', rgb: '251, 191, 36', rim: '#d97706' },
  mythic: { main: '#e879f9', rgb: '232, 121, 249', rim: '#fde047' },
};

/**
 * Pure HTML5 Canvas 2D cel-shaded storybook renderer (zero React dependencies).
 * Coordinates DPR scaling, viewport culling, offscreen backdrop & lighting caches,
 * and delegates scene passes to KitchenRenderer, EntityRenderer, WeaponVfxRenderer,
 * BossTelegraphRenderer, and DungeonTrapsRenderer.
 */
export class CanvasRenderer {
  readonly assets = new AssetManager();
  readonly camera = new Camera();
  readonly effects = new EffectsRenderer();
  private readonly renderHelpers: CanvasRenderHelpers;
  private readonly kitchenRenderer: KitchenRenderer;
  private readonly weaponVfxRenderer: WeaponVfxRenderer;
  private readonly entityRenderer: EntityRenderer;

  constructor() {
    this.renderHelpers = {
      assets: this.assets,
      getGraphicsQuality: () => this.graphicsQuality,
      isInView: (x, y, pad) => this.isInView(x, y, pad),
      getGlowSprite: (rgb) => this.getGlowSprite(rgb),
      drawGlowAt: (ctx, rgb, x, y, r, alpha) => this.drawGlowAt(ctx, rgb, x, y, r, alpha),
      drawSoftContactShadow: (ctx, x, y, rx, ry, alpha) =>
        this.drawSoftContactShadow(ctx, x, y, rx, ry, alpha),
      fillRoundedRect: (ctx, x, y, w, h, r) => this.fillRoundedRect(ctx, x, y, w, h, r),
      strokeRoundedRect: (ctx, x, y, w, h, r) => this.strokeRoundedRect(ctx, x, y, w, h, r),
    };
    this.kitchenRenderer = new KitchenRenderer(this.renderHelpers);
    this.weaponVfxRenderer = new WeaponVfxRenderer(this.renderHelpers);
    this.entityRenderer = new EntityRenderer(this.renderHelpers);
  }

  static readonly RES_CHANGE_COOLDOWN_SEC = 5.0;
  private static readonly STEADY_30HZ_FRAMES_REQUIRED = 24;
  private static readonly FAST_60HZ_FRAMES_REQUIRED = 6;
  private static readonly DOWNSCALE_BUDGET_RATIO = 1.38;
  private static readonly UPSCALE_BUDGET_RATIO = 1.06;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private resizeRafId: number | null = null;
  private graphicsQuality: GraphicsQuality = 'high';
  private dynamicResScale = 1.0;
  private emaFrameMs = 16.67;
  private prevRecordedFrameMs = 0;
  private detectedRefreshHz = 60;
  private targetFrameMs = 1000 / 60;
  private steady30HzStreak = 0;
  private fast60HzStreak = 0;
  private lowFpsHoldSec = 0;
  private highFpsHoldSec = 0;
  private resChangeCooldownSec = 0;
  private dpr = 1;
  private viewWidth = CANVAS_WIDTH;
  private viewHeight = CANVAS_HEIGHT;
  private viewMinX = 0;
  private viewMaxX = CANVAS_WIDTH;
  private viewMinY = 0;
  private viewMaxY = CANVAS_HEIGHT;

  // Offscreen static caches (zero per-frame gradient allocations on hot paths)
  private kitchenHorizonAoCanvas: HTMLCanvasElement | null = null;
  private vignetteCache = new Map<string, HTMLCanvasElement>();
  private dangerVignetteCache = new Map<string, HTMLCanvasElement>();
  private glowSpriteCache = new Map<string, HTMLCanvasElement>();
  private softShadowSprite: HTMLCanvasElement | null = null;

  // Pre-allocated fixed-length biome ambient mote pool (Zero-GC per frame)
  private readonly ambientMotes: AmbientMote[] = Array.from({ length: AMBIENT_MOTE_COUNT }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2.6,
    phase: 0,
    twinkleSpeed: 1.6,
    variant: 0,
  }));
  private ambientMoteBiome: BiomeId | null = null;
  private ambientMoteLastElapsedSec = -1;
  private ambientMoteSpanW = 0;
  private ambientMoteSpanH = 0;

  // Radial Iris Wipe scene/layer transition state
  private irisElapsedSec = 0;
  private irisDurationSec = 0;
  private irisCenterX = 0.5;
  private irisCenterY = 0.5;

  attach(
    canvas: HTMLCanvasElement,
    initialBiomeId: BiomeId = 'fungal_foyer',
    unlockedBiomes: readonly BiomeId[] = [initialBiomeId],
  ): void {
    this.canvas = canvas;
    this.applyCanvasBufferSize();
    this.ctx = canvas.getContext('2d');
    this.assets.preloadCoreAndBiome(initialBiomeId, unlockedBiomes);

    if (typeof ResizeObserver !== 'undefined') {
      this.cancelScheduledResize();
      this.resizeObserver?.disconnect();
      this.resizeObserver = new ResizeObserver(() => {
        this.scheduleCanvasBufferResize();
      });
      this.resizeObserver.observe(canvas);
    }
  }

  /**
   * Triggers a crisp radial Iris Wipe opening animation (0.34s) centered at
   * normalized screen coordinates (0..1) on scene changes and layer descents.
   */
  triggerIrisTransition(normCenterX = 0.5, normCenterY = 0.5, durationSec = 0.34): void {
    this.irisCenterX = Math.max(0.1, Math.min(0.9, normCenterX));
    this.irisCenterY = Math.max(0.1, Math.min(0.9, normCenterY));
    this.irisDurationSec = Math.max(0.12, durationSec);
    this.irisElapsedSec = 0.0001;
  }

  updateTransition(dtSec: number): void {
    if (this.irisElapsedSec <= 0 || this.irisDurationSec <= 0) return;
    this.irisElapsedSec += Math.max(0, dtSec);
    if (this.irisElapsedSec >= this.irisDurationSec) {
      this.irisElapsedSec = 0;
      this.irisDurationSec = 0;
    }
  }

  getTransitionProgress(): number {
    if (this.irisElapsedSec <= 0 || this.irisDurationSec <= 0) return 1;
    return Math.max(0, Math.min(1, this.irisElapsedSec / this.irisDurationSec));
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.graphicsQuality === quality) {
      return;
    }
    this.graphicsQuality = quality;
    this.dynamicResScale = 1.0;
    this.lowFpsHoldSec = 0;
    this.highFpsHoldSec = 0;
    this.resChangeCooldownSec = 0;
    this.effects.setQuality(quality);
    this.vignetteCache.clear();
    this.dangerVignetteCache.clear();
    this.applyCanvasBufferSize();
  }

  getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  getEffectiveResolutionScale(): number {
    return this.dpr;
  }

  getDynamicResolutionScale(): number {
    return this.dynamicResScale;
  }

  getDetectedRefreshHz(): number {
    return this.detectedRefreshHz;
  }

  getTargetFrameMs(): number {
    return this.targetFrameMs;
  }

  /**
   * Probes display refresh cadence (detecting rock-steady 30Hz VSync such as iOS Low Power Mode
   * vs 60Hz+ displays) and scales internal resolution using a target-budget hysteresis band
   * and a 5s cooldown to prevent oscillation and repeated canvas buffer reallocations.
   */
  recordFrameTimeMs(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
      return;
    }
    const prevMs = this.prevRecordedFrameMs;
    this.prevRecordedFrameMs = frameMs;
    const dtSec = frameMs / 1000;

    // 1) Refresh-rate probing: detect steady 30Hz VSync (e.g. iOS Low Power Mode: ~33.33ms, low jitter)
    if (frameMs < 24.0) {
      this.fast60HzStreak += 1;
      this.steady30HzStreak = 0;
      if (
        this.detectedRefreshHz !== 60 &&
        this.fast60HzStreak >= CanvasRenderer.FAST_60HZ_FRAMES_REQUIRED
      ) {
        this.detectedRefreshHz = 60;
        this.targetFrameMs = 1000 / 60;
        this.emaFrameMs = Math.min(this.emaFrameMs, frameMs);
        this.lowFpsHoldSec = 0;
        this.highFpsHoldSec = 0;
      }
    } else {
      this.fast60HzStreak = 0;
      const in30HzWindow = frameMs >= 30.5 && frameMs <= 36.2;
      const lowJitter = prevMs <= 0 || Math.abs(frameMs - prevMs) <= 2.2;
      if (in30HzWindow && lowJitter) {
        this.steady30HzStreak += 1;
        if (
          this.detectedRefreshHz !== 30 &&
          this.steady30HzStreak >= CanvasRenderer.STEADY_30HZ_FRAMES_REQUIRED
        ) {
          this.detectedRefreshHz = 30;
          this.targetFrameMs = 1000 / 30;
          this.lowFpsHoldSec = 0;
        }
      } else {
        this.steady30HzStreak = 0;
      }
    }

    this.emaFrameMs = this.emaFrameMs * 0.92 + frameMs * 0.08;
    if (this.resChangeCooldownSec > 0) {
      this.resChangeCooldownSec = Math.max(0, this.resChangeCooldownSec - dtSec);
    }

    if (this.graphicsQuality === 'low') {
      return;
    }

    const downscaleThresholdMs = this.targetFrameMs * CanvasRenderer.DOWNSCALE_BUDGET_RATIO;
    const upscaleThresholdMs = this.targetFrameMs * CanvasRenderer.UPSCALE_BUDGET_RATIO;

    if (this.emaFrameMs > downscaleThresholdMs) {
      this.lowFpsHoldSec += dtSec;
      this.highFpsHoldSec = 0;
      if (
        this.resChangeCooldownSec <= 0 &&
        this.lowFpsHoldSec >= 2.0 &&
        this.dynamicResScale > 0.72
      ) {
        this.dynamicResScale = Math.max(0.7, Number((this.dynamicResScale - 0.15).toFixed(2)));
        this.lowFpsHoldSec = 0;
        this.highFpsHoldSec = 0;
        this.resChangeCooldownSec = CanvasRenderer.RES_CHANGE_COOLDOWN_SEC;
        this.applyCanvasBufferSize();
      }
    } else if (this.emaFrameMs < upscaleThresholdMs && this.dynamicResScale < 1.0) {
      this.highFpsHoldSec += dtSec;
      this.lowFpsHoldSec = 0;
      if (this.resChangeCooldownSec <= 0 && this.highFpsHoldSec >= 4.0) {
        this.dynamicResScale = Math.min(1.0, Number((this.dynamicResScale + 0.15).toFixed(2)));
        this.lowFpsHoldSec = 0;
        this.highFpsHoldSec = 0;
        this.resChangeCooldownSec = CanvasRenderer.RES_CHANGE_COOLDOWN_SEC;
        this.applyCanvasBufferSize();
      }
    } else {
      this.lowFpsHoldSec = Math.max(0, this.lowFpsHoldSec - dtSec * 0.5);
      this.highFpsHoldSec = Math.max(0, this.highFpsHoldSec - dtSec * 0.5);
    }
  }

  resizeViewport(width: number, height: number): void {
    const nextW = Math.round(
      Math.max(CANVAS_WIDTH, Math.min(1560, Number.isFinite(width) ? width : CANVAS_WIDTH)),
    );
    const nextH = Math.round(
      Math.max(CANVAS_HEIGHT, Math.min(960, Number.isFinite(height) ? height : CANVAS_HEIGHT)),
    );
    if (nextW === this.viewWidth && nextH === this.viewHeight) {
      this.applyCanvasBufferSize();
      return;
    }
    this.viewWidth = nextW;
    this.viewHeight = nextH;
    this.camera.setViewportSize(nextW, nextH);
    this.vignetteCache.clear();
    this.dangerVignetteCache.clear();
    this.applyCanvasBufferSize();
  }

  private applyCanvasBufferSize(): void {
    if (!this.canvas) return;
    const rawDpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? Math.max(1, window.devicePixelRatio)
        : 1;
    const qualityCap = QUALITY_DPR_CAP[this.graphicsQuality];

    // Match actual displayed CSS pixel dimensions so small phones don't supersample invisible pixels
    let targetScale = Math.min(qualityCap, rawDpr);
    if (typeof this.canvas.getBoundingClientRect === 'function') {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        const physScaleX = (rect.width * rawDpr) / this.viewWidth;
        const physScaleY = (rect.height * rawDpr) / this.viewHeight;
        const physicalNeeded = Math.max(physScaleX, physScaleY);
        targetScale = Math.min(qualityCap, Math.max(0.75, physicalNeeded));
      }
    }

    const effectiveScale = Math.max(0.65, Math.min(qualityCap, targetScale * this.dynamicResScale));
    const nextBufW = Math.max(1, Math.round(this.viewWidth * effectiveScale));
    const nextBufH = Math.max(1, Math.round(this.viewHeight * effectiveScale));

    this.dpr = nextBufW / this.viewWidth;
    if (this.canvas.width !== nextBufW || this.canvas.height !== nextBufH) {
      this.canvas.width = nextBufW;
      this.canvas.height = nextBufH;
    }
  }

  private cancelScheduledResize(): void {
    if (this.resizeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.resizeRafId);
    }
    this.resizeRafId = null;
  }

  private scheduleCanvasBufferResize(): void {
    if (typeof requestAnimationFrame !== 'function') {
      this.applyCanvasBufferSize();
      return;
    }
    if (this.resizeRafId !== null) {
      return;
    }
    this.resizeRafId = requestAnimationFrame(() => {
      this.resizeRafId = null;
      this.applyCanvasBufferSize();
    });
  }

  detach(): void {
    this.cancelScheduledResize();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.dynamicResScale = 1.0;
    this.emaFrameMs = 16.67;
    this.prevRecordedFrameMs = 0;
    this.detectedRefreshHz = 60;
    this.targetFrameMs = 1000 / 60;
    this.steady30HzStreak = 0;
    this.fast60HzStreak = 0;
    this.lowFpsHoldSec = 0;
    this.highFpsHoldSec = 0;
    this.resChangeCooldownSec = 0;
    this.viewWidth = CANVAS_WIDTH;
    this.viewHeight = CANVAS_HEIGHT;
    this.kitchenHorizonAoCanvas = null;
    this.vignetteCache.clear();
    this.dangerVignetteCache.clear();
    this.glowSpriteCache.clear();
    this.softShadowSprite = null;
    this.irisElapsedSec = 0;
    this.irisDurationSec = 0;
    this.assets.disposeBitmaps();
    this.camera.setViewportSize(CANVAS_WIDTH, CANVAS_HEIGHT);
    this.camera.reset();
    this.entityRenderer.clearTransientState();
    this.effects.clear();
  }

  private isInView(x: number, y: number, pad: number): boolean {
    return (
      x + pad >= this.viewMinX &&
      x - pad <= this.viewMaxX &&
      y + pad >= this.viewMinY &&
      y - pad <= this.viewMaxY
    );
  }

  render(payload: SceneRenderPayload): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }

    const { layout, player, nearbyInteractable, scene, elapsedSec } = payload;
    const camOrigin = this.camera.getRenderOrigin();
    const camRollRad = this.graphicsQuality !== 'low' ? this.camera.getRenderRollRad() : 0;
    const camZoom = this.camera.getZoom();
    this.viewMinX = camOrigin.x - 48;
    this.viewMaxX = camOrigin.x + this.viewWidth + 48;
    this.viewMinY = camOrigin.y - 48;
    this.viewMaxY = camOrigin.y + this.viewHeight + 48;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = this.graphicsQuality === 'low' ? 'low' : 'high';
    }
    ctx.fillStyle = layout.wallColor || '#141013';
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    ctx.save();
    if (Math.abs(camRollRad) > 0.0001 || Math.abs(camZoom - 1) > 0.0005) {
      ctx.translate(this.viewWidth * 0.5, this.viewHeight * 0.5);
      if (Math.abs(camZoom - 1) > 0.0005) {
        ctx.scale(camZoom, camZoom);
      }
      if (Math.abs(camRollRad) > 0.0001) {
        ctx.rotate(camRollRad);
      }
      ctx.translate(-this.viewWidth * 0.5, -this.viewHeight * 0.5);
    }
    ctx.translate(-Math.round(camOrigin.x), -Math.round(camOrigin.y));

    this.drawFloorAndWalls(ctx, layout);
    this.effects.renderGroundLayer(ctx);
    this.entityRenderer.drawInteractables(
      ctx,
      layout.interactables,
      nearbyInteractable,
      elapsedSec,
      Boolean(payload.isTouchDevice),
      payload.interactPromptLabel,
    );

    if (scene === 'kitchen') {
      // Back-row 2.5D kitchen stations (including the Trophy Cabinet) sit behind the foreground brick walkway
      this.entityRenderer.drawObstacles(
        ctx,
        layout.obstacles,
        layout.biomeId,
        payload.kitchenState.seasoningUnlocked,
      );
      this.kitchenRenderer.drawTrophyCabinetShelves(
        ctx,
        layout.obstacles,
        payload.kitchenState,
        elapsedSec,
      );
      this.kitchenRenderer.drawKitchenWeaponRack(
        ctx,
        layout.interactables,
        payload.equippedWeaponId ?? DEFAULT_WEAPON_ID,
        elapsedSec,
      );
      this.kitchenRenderer.drawCauldronOverlay(
        ctx,
        layout.obstacles,
        payload.kitchenState,
        elapsedSec,
      );
      this.kitchenRenderer.drawKitchenHints(
        ctx,
        layout.obstacles,
        payload.kitchenState,
        elapsedSec,
      );
      // Foreground goblins & assistants walk along the brick corridor IN FRONT of the cart & cauldron
      this.kitchenRenderer.drawGoblinAssistants(ctx, payload.kitchenState, elapsedSec);
      this.kitchenRenderer.drawGoblinCustomers(
        ctx,
        payload.kitchenState.customers,
        payload.kitchenState.departingCustomers,
        elapsedSec,
      );
      if (payload.kitchenState.gourmetCritic) {
        this.kitchenRenderer.drawGourmetCritic(ctx, payload.kitchenState.gourmetCritic, elapsedSec);
      }
      if (
        payload.kitchenState.flyingIngredients &&
        payload.kitchenState.flyingIngredients.length > 0
      ) {
        this.kitchenRenderer.drawFlyingIngredients(
          ctx,
          payload.kitchenState.flyingIngredients,
          elapsedSec,
        );
      }
      if (payload.kitchenState.flyingDishes && payload.kitchenState.flyingDishes.length > 0) {
        this.kitchenRenderer.drawFlyingDishes(ctx, payload.kitchenState.flyingDishes, elapsedSec);
      }
    }

    const isCombatScene = scene === 'dungeon' || scene === 'roguelite';
    if (isCombatScene) {
      this.drawTraps(ctx, payload.traps, elapsedSec);
      if (layout.roomExits && layout.roomExits.length > 0) {
        this.entityRenderer.drawRoomExitDoors(
          ctx,
          layout.roomExits,
          Boolean(payload.doorsLocked),
          payload.sealedRoomIds ?? [],
          payload.roomLockRemainingEnemies ?? 0,
          elapsedSec,
        );
      }
      if (layout.roomKind === 'sanctuary') {
        this.drawSanctuaryCauldron(ctx, layout, payload.enemies.length > 0, elapsedSec);
      }
      if (payload.descentPortal) {
        this.entityRenderer.drawDescentPortal(ctx, payload.descentPortal, elapsedSec);
      }
      this.weaponVfxRenderer.drawAimCone(
        ctx,
        player,
        payload.attackArcDeg,
        payload.attackRange,
        payload.highContrastOverlay,
        payload.equippedWeaponId,
        payload.weaponHitGeometry,
        Boolean(payload.equippedWeaponRefined),
        payload.slashEffects.length > 0,
        elapsedSec,
      );
      // Draw floor pickups from lowest to highest rarity so rare drops are never occluded by ingredients
      this.entityRenderer.drawLootDrops(ctx, payload.lootDrops, elapsedSec);
      if (payload.seasoningBags && payload.seasoningBags.length > 0) {
        this.entityRenderer.drawSeasoningBags(ctx, payload.seasoningBags, elapsedSec);
      }
      if (payload.emberCharcoalDrops && payload.emberCharcoalDrops.length > 0) {
        this.entityRenderer.drawEmberCharcoalDrops(ctx, payload.emberCharcoalDrops, elapsedSec);
      }
      const reducedPlayerVfx = Boolean(payload.reducedPlayerVfx);
      this.entityRenderer.drawScrolls(ctx, payload.scrolls, elapsedSec);

      // 2.5D Painter's Algorithm Y-depth sort across pillars, chests, monsters, and Chef Knight
      this.entityRenderer.drawDungeonDepthSorted(ctx, payload);

      // Roguelite goblin sous-chef summons (reusing existing goblin cook & waiter sprites)
      if (payload.rogueliteSummons && payload.rogueliteSummons.length > 0) {
        this.drawRogueliteGoblinSummons(ctx, payload.rogueliteSummons, elapsedSec);
      }

      // Roguelite Boss early-execution golden treasure chest with rarity light pillar
      if (
        payload.rogueliteBossRewardChest &&
        payload.rogueliteBossRewardChest.phase !== 'collected'
      ) {
        this.drawRogueliteBossRewardChest(ctx, payload.rogueliteBossRewardChest, elapsedSec);
      }

      // Player combat VFX & hit sparks stay strictly BENEATH enemy projectiles & overhead hazards
      this.weaponVfxRenderer.drawSlashEffects(ctx, payload.slashEffects, reducedPlayerVfx);
      this.weaponVfxRenderer.drawOrbitingSpatulas(
        ctx,
        payload.orbitingSpatulas,
        player,
        reducedPlayerVfx,
      );
      this.weaponVfxRenderer.drawRollingPins(ctx, payload.rollingPins, reducedPlayerVfx);
      this.weaponVfxRenderer.drawHammerSlams(ctx, payload.hammerSlams, reducedPlayerVfx);
      if (payload.thrownHammers && payload.thrownHammers.length > 0) {
        this.weaponVfxRenderer.drawThrownHammers(ctx, payload.thrownHammers, reducedPlayerVfx);
      }
      this.weaponVfxRenderer.drawLightningBolts(ctx, payload.lightningBolts, reducedPlayerVfx);
      if (payload.rogueliteProjectiles && payload.rogueliteProjectiles.length > 0) {
        this.weaponVfxRenderer.drawRogueliteFriendlyProjectiles(
          ctx,
          payload.rogueliteProjectiles,
          elapsedSec,
          reducedPlayerVfx,
        );
      }
      this.effects.renderTrailsAndParticles(ctx, reducedPlayerVfx);

      // Subtle foreground biome ambient motes stay strictly beneath enemy projectiles & overhead hazards
      if (layout.biomeId && this.graphicsQuality !== 'low') {
        this.drawBiomeAtmosphere(ctx, layout, layout.biomeId, elapsedSec);
      }

      // Keep enemy projectiles & overhead hazards crisp above maxed-out player skill VFX & sparks
      this.weaponVfxRenderer.drawEnemyProjectiles(
        ctx,
        payload.enemyProjectiles,
        Boolean(payload.rogueliteHighContrastBullets || scene === 'roguelite'),
      );
      this.drawOverheadTraps(ctx, payload.traps, elapsedSec);
    }

    if (scene === 'kitchen') {
      if (payload.walkTarget) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 10);
        ctx.save();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(
          payload.walkTarget.x,
          payload.walkTarget.y,
          14 + pulse * 6,
          8 + pulse * 3,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      this.entityRenderer.drawPlayer(
        ctx,
        player,
        payload.highContrastOverlay,
        payload.playerInvulnerableSec,
        payload.playerHitFlashSec,
        payload.attackCooldownRatio,
        null,
        elapsedSec,
        false,
        0,
        payload.cleaverTier ?? 0,
      );
      const carriedCount =
        payload.kitchenState.carriedDishCount ?? payload.kitchenState.totalCookedDishes;
      if (carriedCount > 0) {
        this.kitchenRenderer.drawCarriedDishStack(
          ctx,
          player.x,
          player.y - player.radius - 76,
          payload.kitchenState.carriedDishStack,
          payload.kitchenState.carriedDishId,
          payload.kitchenState.carriedDishIcon ?? '🍲',
          carriedCount,
          payload.kitchenState.seasonedDishCount,
          payload.kitchenState.seasoningMult ?? 3,
          player.vx,
          player.isMoving,
          elapsedSec,
        );
      }
      if (this.graphicsQuality !== 'low') {
        this.kitchenRenderer.drawKitchenAtmosphere(ctx, layout, payload.kitchenState, elapsedSec);
      }
    }

    if (isCombatScene && payload.showCursorReticle !== false) {
      this.drawCursorReticle(ctx, player.mouseWorldX, player.mouseWorldY);
    }

    this.drawWorldLighting(ctx, payload);
    if (isCombatScene && layout.biomeId) {
      drawCachedVignette(
        ctx,
        0,
        0,
        layout.width,
        layout.height,
        `biome_edge_vig_${layout.biomeId}`,
        BIOME_EDGE_VIGNETTE_STOPS[layout.biomeId],
        1,
      );
    }
    if (!isCombatScene) {
      this.effects.renderTrailsAndParticles(ctx, false);
    }
    this.effects.renderFloatingTexts(
      ctx,
      (url) => this.assets.getReady(url),
      Boolean(payload.compactDamageNumbers),
    );
    ctx.restore();

    this.drawAtmosphericOverlay(ctx, payload);

    if (isCombatScene) {
      this.drawOffscreenIndicators(ctx, payload, camOrigin, elapsedSec);
      this.drawDungeonVignette(ctx, payload.playerHpRatio, payload.timeRemainingSec, elapsedSec);
    }

    this.drawIrisTransition(ctx);
  }

  private drawRogueliteGoblinSummons(
    ctx: CanvasRenderingContext2D,
    summons: readonly import('@/game/roguelite/RogueliteAutoModuleSystem').RogueliteGoblinSummonEntity[],
    elapsedSec: number,
  ): void {
    const cookIdle = this.assets.getReady(CORE_SPRITES.goblinCook);
    const cookWork = this.assets.getReady(CORE_SPRITES.goblinCookWork) ?? cookIdle;
    const waiterIdle = this.assets.getReady(CORE_SPRITES.goblinWaiter);
    const waiterWalk = this.assets.getReady(CORE_SPRITES.goblinWaiterWalk) ?? waiterIdle;

    for (const s of summons) {
      const auraRadius = s.kind === 'soup_patrol' ? (s.healRadiusPx ?? 128) : 0;
      if (!this.isInView(s.x, s.y, Math.max(48, auraRadius + 12))) continue;
      const isTurret = s.kind === 'chili_turret';
      const isMortar = s.kind === 'pepper_mortar';
      const isCookSprite = isTurret || isMortar;
      const bobFreq = isMortar ? 4.8 : isTurret ? 6 : 4.2;
      const bobAmp = isMortar ? 2.1 : isTurret ? 2.5 : 1.6;
      const bob = Math.sin(elapsedSec * bobFreq + s.animPhaseSec) * bobAmp;
      const frameRate = isMortar ? 3.8 : isTurret ? 5 : 2.6;
      const useAlt = Math.floor(elapsedSec * frameRate + s.animPhaseSec) % 2 === 1;
      const img = isCookSprite ? (useAlt ? cookWork : cookIdle) : useAlt ? waiterWalk : waiterIdle;
      const baseRoleColor = isMortar ? '#a78bfa' : isTurret ? '#38bdf8' : '#2dd4bf';
      const tierColor =
        s.tier >= 4
          ? '#67e8f9'
          : s.tier === 3
            ? '#818cf8'
            : s.tier === 2
              ? '#38bdf8'
              : baseRoleColor;

      ctx.save();
      if (s.kind === 'soup_patrol' && auraRadius > 0) {
        const inAura = Boolean(s.playerInHealAura);
        const pulse = inAura ? 0.5 + 0.5 * Math.sin(elapsedSec * 5.2) : 0;
        const fillAlpha = inAura ? 0.12 + pulse * 0.05 : 0.07;
        const alphaBucket = Math.round(fillAlpha * 50);
        drawCachedRadialGradient(
          ctx,
          s.x,
          s.y,
          auraRadius,
          `soup_patrol_aura:${alphaBucket}`,
          getSoupPatrolAuraStops(alphaBucket),
          1,
        );

        ctx.beginPath();
        ctx.arc(s.x, s.y, auraRadius, 0, Math.PI * 2);
        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = inAura ? '#5eead4' : '#2dd4bf';
        ctx.lineWidth = inAura ? 2.4 : 1.6;
        ctx.globalAlpha = inAura ? 0.85 : 0.5;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      } else if (isMortar) {
        // Cool violet-blue ground halo distinguishing Pepper Mortar Goblin from Chili Turret
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.4 + s.animPhaseSec);
        ctx.beginPath();
        ctx.arc(s.x, s.y + 12, 24 + pulse * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(167, 139, 250, 0.07)';
        ctx.fill();
        ctx.strokeStyle = s.tier >= 4 ? '#67e8f9' : '#a78bfa';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([5, 4]);
        ctx.globalAlpha = 0.38;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      this.drawSoftContactShadow(ctx, s.x, s.y + 18, 16, 7, 0.34);
      ctx.beginPath();
      ctx.arc(s.x, s.y + 14, 17, 0, Math.PI * 2);
      ctx.strokeStyle = tierColor;
      ctx.lineWidth = s.tier >= 4 ? 2.5 : 1.6;
      ctx.globalAlpha = 0.65;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.translate(s.x, s.y + bob);
      if (s.facingLeft) {
        ctx.scale(-1, 1);
      }
      if (img) {
        const size = 56;
        ctx.drawImage(img, -size / 2, -size * 0.72, size, size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fillStyle = baseRoleColor;
        ctx.fill();
        ctx.strokeStyle = tierColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawRogueliteBossRewardChest(
    ctx: CanvasRenderingContext2D,
    chest: import('@/game/roguelite/RogueliteSessionController').RogueliteBossRewardChest,
    elapsedSec: number,
  ): void {
    if (!this.isInView(chest.x, chest.y, 160)) return;
    const pal = ROGUELITE_BOSS_CHEST_PALETTE[chest.rarity] ?? ROGUELITE_BOSS_CHEST_PALETTE.rare;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5);
    const liftRatio = Math.max(0, Math.min(1, chest.zHeight / 48));
    const shadowScale = 1 - liftRatio * 0.42;
    const drawY = chest.y - chest.zHeight;
    const reducedMotion = prefersReducedMotion();

    ctx.save();

    // 1) Ground contact shadow (shrinks & softens as chest bounces upward)
    this.drawSoftContactShadow(
      ctx,
      chest.x,
      chest.y + 18,
      28 * shadowScale,
      11 * shadowScale,
      0.38 * (1 - liftRatio * 0.45),
    );

    // 2) Vertical rarity light pillar (Zero-GC layered beams + cached radial glow)
    const beamHeight = 148 + pulse * 18;
    const outerHalfW = 24 + pulse * 4;
    const innerHalfW = 10 + pulse * 2;
    ctx.globalAlpha = 0.16 + pulse * 0.06;
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(chest.x - outerHalfW, chest.y + 10);
    ctx.lineTo(chest.x + outerHalfW, chest.y + 10);
    ctx.lineTo(chest.x + outerHalfW * 0.62, chest.y + 10 - beamHeight);
    ctx.lineTo(chest.x - outerHalfW * 0.62, chest.y + 10 - beamHeight);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.24 + pulse * 0.08;
    ctx.fillStyle = chest.rarity === 'mythic' ? '#f8fafc' : '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(chest.x - innerHalfW, chest.y + 8);
    ctx.lineTo(chest.x + innerHalfW, chest.y + 8);
    ctx.lineTo(chest.x + innerHalfW * 0.5, chest.y + 8 - beamHeight * 0.85);
    ctx.lineTo(chest.x - innerHalfW * 0.5, chest.y + 8 - beamHeight * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Soft radial aura via cached glow sprite (Mythic adds blazing gold + starlight violet halo)
    this.drawGlowAt(ctx, pal.rgb, chest.x, drawY, 54 + pulse * 10, 0.44);
    if (chest.rarity === 'mythic') {
      this.drawGlowAt(ctx, '253, 224, 71', chest.x, drawY, 42 + pulse * 8, 0.36);
    }

    // 3) Magnet phase golden speed streaks & starlight trail behind motion vector
    if (chest.phase === 'magnet') {
      const speed = Math.hypot(chest.vx, chest.vy);
      if (speed > 40) {
        const backX = -chest.vx / speed;
        const backY = -chest.vy / speed;
        const perpX = -backY;
        const perpY = backX;
        ctx.save();
        ctx.lineCap = 'round';
        for (let s = -1; s <= 1; s += 1) {
          const offset = s * 11;
          const len = s === 0 ? 44 : 30;
          ctx.beginPath();
          ctx.moveTo(chest.x + perpX * offset, drawY + perpY * offset);
          ctx.lineTo(chest.x + perpX * offset + backX * len, drawY + perpY * offset + backY * len);
          ctx.strokeStyle = s === 0 ? '#fde68a' : pal.main;
          ctx.lineWidth = s === 0 ? 3.5 : 2.2;
          ctx.globalAlpha = s === 0 ? 0.82 : 0.6;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4) Rotating starburst halo behind chest body
    const starAngle = reducedMotion ? 0 : elapsedSec * 2.2;
    ctx.save();
    ctx.translate(chest.x, drawY);
    ctx.rotate(starAngle);
    ctx.beginPath();
    const rays = 8;
    for (let i = 0; i < rays * 2; i += 1) {
      const ang = (i * Math.PI) / rays;
      const rad = i % 2 === 0 ? 36 + pulse * 5 : 20 + pulse * 2;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = pal.main;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.restore();

    // 5) Chest body with bounce squash & stretch (reuses high-res hand-drawn chestBig sprite)
    let scaleX = 1;
    let scaleY = 1;
    let tiltRad = 0;
    if (!reducedMotion) {
      if (chest.phase === 'pop') {
        if (chest.zHeight > 4) {
          scaleX = 0.94;
          scaleY = 1.07;
        } else if (chest.ageSec > 0.25 && chest.ageSec < 0.42) {
          scaleX = 1.1;
          scaleY = 0.9;
        }
      } else if (chest.phase === 'magnet') {
        scaleX = 1.06;
        scaleY = 0.95;
        tiltRad = Math.max(-0.22, Math.min(0.22, chest.vx * 0.00025));
      }
    }

    ctx.save();
    ctx.translate(chest.x, drawY);
    ctx.rotate(tiltRad);
    ctx.scale(scaleX, scaleY);

    // Crisp rarity-tinted golden rim ring behind sprite
    ctx.beginPath();
    ctx.arc(0, 0, 29 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${pal.rgb}, 0.22)`;
    ctx.fill();
    ctx.strokeStyle = pal.main;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const img = this.assets.getReady(CORE_SPRITES.chestBig);
    if (img) {
      const sz = 62;
      ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    } else {
      // Hand-drawn storybook wood-and-gold chest fallback (zero red/crimson)
      ctx.fillStyle = '#92400e';
      this.fillRoundedRect(ctx, -20, -14, 40, 28, 6);
      ctx.fillStyle = '#b45309';
      this.fillRoundedRect(ctx, -20, -14, 40, 12, 6);
      ctx.strokeStyle = '#2b1507';
      ctx.lineWidth = 2.6;
      this.strokeRoundedRect(ctx, -20, -14, 40, 28, 6);
      // Golden bands & central clasp
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-13, -14, 4, 28);
      ctx.fillRect(9, -14, 4, 28);
      ctx.fillStyle = pal.main;
      ctx.strokeStyle = '#2b1507';
      ctx.lineWidth = 2;
      this.fillRoundedRect(ctx, -5, -5, 10, 10, 2.5);
      this.strokeRoundedRect(ctx, -5, -5, 10, 10, 2.5);
    }

    ctx.restore();
    ctx.restore();
  }

  private drawFloorAndWalls(ctx: CanvasRenderingContext2D, layout: SceneLayout): void {
    const { width, height, wallThickness } = layout;

    const bgUrl =
      layout.sceneId === 'kitchen'
        ? ART_ASSETS.kitchenBg
        : layout.biomeId
          ? getBiomeFloorUrl(layout.biomeId)
          : null;
    const bgImg = bgUrl ? this.assets.getReady(bgUrl) : null;

    if (bgImg && bgUrl) {
      ctx.drawImage(bgImg, 0, 0, width, height);
      if (layout.sceneId === 'kitchen') {
        const aoStrip = this.getKitchenHorizonAoStrip();
        if (aoStrip) {
          ctx.drawImage(aoStrip, 0, Math.round(height * 0.65) - 12, width, 46);
        }
      }
      return;
    }

    // Graceful fallback while image loads
    ctx.fillStyle = layout.wallColor;
    ctx.fillRect(0, 0, width, height);

    const innerX = wallThickness;
    const innerY = wallThickness;
    const innerW = width - wallThickness * 2;
    const innerH = height - wallThickness * 2;

    ctx.fillStyle = layout.floorColor;
    ctx.fillRect(innerX, innerY, innerW, innerH);

    ctx.fillStyle = layout.floorAltColor;
    for (let y = innerY; y < innerY + innerH; y += TILE_SIZE) {
      for (let x = innerX; x < innerX + innerW; x += TILE_SIZE) {
        const gx = Math.floor((x - innerX) / TILE_SIZE);
        const gy = Math.floor((y - innerY) / TILE_SIZE);
        if ((gx + gy) % 2 === 0) {
          ctx.fillRect(
            x,
            y,
            Math.min(TILE_SIZE, innerX + innerW - x),
            Math.min(TILE_SIZE, innerY + innerH - y),
          );
        }
      }
    }

    ctx.strokeStyle = layout.accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(innerX + 1.5, innerY + 1.5, innerW - 3, innerH - 3);
  }

  private drawTraps(
    ctx: CanvasRenderingContext2D,
    traps: readonly ActiveTrapEntity[],
    elapsedSec: number,
  ): void {
    drawDungeonTraps(ctx, traps, elapsedSec, {
      assets: this.assets,
      getGlowSprite: (rgb) => this.getGlowSprite(rgb),
    });
  }

  /** Foreground pass drawn ABOVE player skills, lightning, and enemies so falling hazards always read clearly. */
  private drawOverheadTraps(
    ctx: CanvasRenderingContext2D,
    traps: readonly ActiveTrapEntity[],
    elapsedSec: number,
  ): void {
    drawDungeonOverheadTraps(ctx, traps, elapsedSec, {
      assets: this.assets,
      getGlowSprite: (rgb) => this.getGlowSprite(rgb),
    });
  }

  /** Soft feathered elliptical contact shadow rendered via cached offscreen radial sprite (warm brown-ink). */
  private drawSoftContactShadow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    peakAlpha: number = 0.32,
  ): void {
    if (rx <= 0.5 || ry <= 0.5 || peakAlpha <= 0) return;
    const sprite = this.getSoftShadowSprite();
    if (sprite) {
      ctx.save();
      ctx.globalAlpha = peakAlpha;
      ctx.drawImage(sprite, cx - rx, cy - ry, rx * 2, ry * 2);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.globalAlpha = peakAlpha * 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1c120e';
    ctx.fill();
    ctx.restore();
  }

  private getSoftShadowSprite(): HTMLCanvasElement | null {
    if (this.softShadowSprite) return this.softShadowSprite;
    if (typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const gctx = c.getContext('2d');
      if (!gctx) return null;
      const grad = gctx.createRadialGradient(32, 32, 3, 32, 32, 31);
      grad.addColorStop(0, 'rgba(28, 18, 14, 1)');
      grad.addColorStop(0.55, 'rgba(28, 18, 14, 0.52)');
      grad.addColorStop(1, 'rgba(28, 18, 14, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);
      this.softShadowSprite = c;
      return c;
    } catch {
      return null;
    }
  }

  /** Re-seeds the pre-allocated 16-mote pool in-place whenever biome or room bounds change. */
  private seedAmbientMotesInPlace(
    biomeId: BiomeId,
    minX: number,
    minY: number,
    spanX: number,
    spanY: number,
  ): void {
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i += 1) {
      const mote = this.ambientMotes[i]!;
      const seed = (i + 1) * 137.508;
      const u = Math.sin(seed) * 0.5 + 0.5;
      const v = Math.cos(seed * 1.37) * 0.5 + 0.5;
      mote.x = minX + u * spanX;
      mote.y = minY + v * spanY;
      mote.phase = seed * 0.73;
      mote.twinkleSpeed = 1.4 + (i % 5) * 0.35;
      mote.variant = i % 2 === 0 ? 0 : 1;
      mote.size = 2.0 + (i % 4) * 0.72; // 2.0..4.16px

      switch (biomeId) {
        case 'fungal_foyer':
          mote.vx = 0;
          mote.vy = -(7 + (i % 3) * 3.5);
          break;
        case 'seafood_sewers':
          mote.vx = (i % 2 === 0 ? 1 : -1) * (3 + (i % 3) * 1.5);
          mote.vy = -(10 + (i % 4) * 3.2);
          break;
        case 'juicy_jungle':
          mote.vx = 9 + (i % 3) * 4;
          mote.vy = 5 + (i % 3) * 2.5;
          break;
        case 'candy_caverns':
          mote.vx = (i % 2 === 0 ? 1 : -1) * (4 + (i % 3) * 2);
          mote.vy = -(4 + (i % 3) * 2);
          break;
        case 'sizzling_volcano':
          mote.vx = 8 + (i % 4) * 3;
          mote.vy = -(13 + (i % 3) * 4.5);
          break;
        case 'frostbite_freezer':
          mote.vx = -(8 + (i % 3) * 3.5);
          mote.vy = 11 + (i % 4) * 3.2;
          break;
        case 'amber_honey_cellar':
          mote.vx = (i % 2 === 0 ? 1 : -1) * (4.5 + (i % 3) * 2);
          mote.vy = -(3.5 + (i % 3) * 1.8);
          break;
        case 'starlight_royal_kitchen':
          mote.vx = (i % 2 === 0 ? 1 : -1) * (3 + (i % 3) * 1.6);
          mote.vy = -(2.5 + (i % 3) * 1.4);
          break;
      }
    }
    this.ambientMoteBiome = biomeId;
    this.ambientMoteSpanW = spanX;
    this.ambientMoteSpanH = spanY;
  }

  /**
   * Zero-GC pre-allocated 16-mote foreground biome atmosphere pass.
   * Drawn above the floor/entities and strictly below enemy projectiles & UI, with low alpha (0.18-0.38)
   * and small size (2-4.5px) so motes never compete with combat telegraphs or bullets.
   */
  private drawBiomeAtmosphere(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    biomeId: BiomeId,
    elapsedSec: number,
  ): void {
    const minX = layout.wallThickness;
    const minY = layout.walkableMinY ?? layout.wallThickness;
    const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
    const spanX = Math.max(200, layout.width - layout.wallThickness * 2);
    const spanY = Math.max(160, maxY - minY);
    const maxX = minX + spanX;

    if (
      this.ambientMoteBiome !== biomeId ||
      Math.abs(this.ambientMoteSpanW - spanX) > 4 ||
      Math.abs(this.ambientMoteSpanH - spanY) > 4
    ) {
      this.seedAmbientMotesInPlace(biomeId, minX, minY, spanX, spanY);
      this.ambientMoteLastElapsedSec = elapsedSec;
    }

    const rawDt =
      this.ambientMoteLastElapsedSec >= 0 && elapsedSec >= this.ambientMoteLastElapsedSec
        ? Math.min(0.1, elapsedSec - this.ambientMoteLastElapsedSec)
        : 0;
    this.ambientMoteLastElapsedSec = elapsedSec;

    const reducedMotion = prefersReducedMotion();
    const dt = reducedMotion ? rawDt * 0.12 : rawDt;

    ctx.save();
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i += 1) {
      const m = this.ambientMotes[i]!;
      const swayX =
        biomeId === 'fungal_foyer' ||
        biomeId === 'seafood_sewers' ||
        biomeId === 'amber_honey_cellar'
          ? Math.sin(elapsedSec * 1.3 + m.phase) * 9
          : biomeId === 'frostbite_freezer' || biomeId === 'juicy_jungle'
            ? Math.sin(elapsedSec * 1.1 + m.phase) * 6
            : 0;

      m.x += (m.vx + swayX) * dt;
      m.y += m.vy * dt;

      if (m.x < minX) m.x += spanX;
      else if (m.x > maxX) m.x -= spanX;
      if (m.y < minY) m.y += spanY;
      else if (m.y > maxY) m.y -= spanY;

      if (!this.isInView(m.x, m.y, 16)) continue;

      const pulse = reducedMotion
        ? 0.45
        : 0.5 + 0.5 * Math.sin(elapsedSec * m.twinkleSpeed + m.phase);
      // Restrained low opacity strictly within 0.18..0.38 so combat readability stays spotless
      const alpha = 0.18 + pulse * 0.2;
      const r = m.size;
      const px = m.x;
      const py = m.y;

      ctx.globalAlpha = alpha;
      switch (biomeId) {
        case 'fungal_foyer': {
          // Slow-rising fluorescent purple & cyan spore dots
          ctx.fillStyle = m.variant === 0 ? '#c084fc' : '#67e8f9';
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'seafood_sewers': {
          // Rising translucent small bubble rings & pale cyan mist dots
          if (m.variant === 0) {
            ctx.strokeStyle = '#67e8f9';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(px, py, r + 0.3, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = '#a5f3fc';
            ctx.beginPath();
            ctx.arc(px, py, r * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'juicy_jungle': {
          // Diagonally drifting warm yellow pollen motes & tiny pale green leaf silhouettes
          if (m.variant === 0) {
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(px, py, r * 0.85, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#86efac';
            ctx.beginPath();
            ctx.ellipse(px, py, r * 1.1, r * 0.52, m.phase + elapsedSec * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'candy_caverns': {
          // Twinkling pastel pink & mint diamond frosting sparkles
          ctx.fillStyle = m.variant === 0 ? '#f9a8d4' : '#6ee7b7';
          ctx.beginPath();
          ctx.moveTo(px, py - r);
          ctx.lineTo(px + r * 0.38, py - r * 0.38);
          ctx.lineTo(px + r, py);
          ctx.lineTo(px + r * 0.38, py + r * 0.38);
          ctx.lineTo(px, py + r);
          ctx.lineTo(px - r * 0.38, py + r * 0.38);
          ctx.lineTo(px - r, py);
          ctx.lineTo(px - r * 0.38, py - r * 0.38);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'sizzling_volcano': {
          // Slowly diagonally rising fiery orange & deep ember crimson sparks
          ctx.fillStyle = m.variant === 0 ? '#fb923c' : '#dc2626';
          ctx.beginPath();
          ctx.arc(px, py, r * 0.9, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'frostbite_freezer': {
          // Lightly diagonally falling ice-white snow dots & pale blue ice crystals
          if (m.variant === 0) {
            ctx.fillStyle = '#f0f9ff';
            ctx.beginPath();
            ctx.arc(px, py, r * 0.85, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = '#7dd3fc';
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            ctx.moveTo(px - r, py);
            ctx.lineTo(px + r, py);
            ctx.moveTo(px, py - r);
            ctx.lineTo(px, py + r);
            ctx.moveTo(px - r * 0.65, py - r * 0.65);
            ctx.lineTo(px + r * 0.65, py + r * 0.65);
            ctx.moveTo(px + r * 0.65, py - r * 0.65);
            ctx.lineTo(px - r * 0.65, py + r * 0.65);
            ctx.stroke();
          }
          break;
        }
        case 'amber_honey_cellar': {
          // Warmly floating amber-gold honey light dust
          ctx.fillStyle = m.variant === 0 ? '#fbbf24' : '#fef08a';
          ctx.beginPath();
          ctx.arc(px, py, r * 0.92, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'starlight_royal_kitchen': {
          // Softly pulsing star-gold & violet-silver 4-point star motes
          ctx.fillStyle = m.variant === 0 ? '#fde047' : '#d8b4fe';
          ctx.beginPath();
          ctx.moveTo(px, py - r);
          ctx.lineTo(px + r * 0.32, py - r * 0.32);
          ctx.lineTo(px + r, py);
          ctx.lineTo(px + r * 0.32, py + r * 0.32);
          ctx.lineTo(px, py + r);
          ctx.lineTo(px - r * 0.32, py + r * 0.32);
          ctx.lineTo(px - r, py);
          ctx.lineTo(px - r * 0.32, py - r * 0.32);
          ctx.closePath();
          ctx.fill();
          break;
        }
      }
    }
    ctx.restore();
  }

  private drawOffscreenIndicators(
    ctx: CanvasRenderingContext2D,
    payload: SceneRenderPayload,
    camOrigin: { readonly x: number; readonly y: number },
    elapsedSec: number,
  ): void {
    interface TargetSpec {
      x: number;
      y: number;
      spriteUrl: string;
      color: string;
      priority: number;
    }

    const targets: TargetSpec[] = [];
    if (payload.descentPortal) {
      targets.push({
        x: payload.descentPortal.x,
        y: payload.descentPortal.y,
        spriteUrl: CORE_SPRITES.portalDescent,
        color: '#38bdf8',
        priority: 1,
      });
    }
    for (const chest of payload.chests) {
      if (chest.opened) continue;
      const isCharcoalChest = !chest.isBigChest && (chest.emberCharcoalDrop ?? 0) > 0;
      targets.push({
        x: chest.x,
        y: chest.y,
        spriteUrl: chest.isBigChest
          ? CORE_SPRITES.chestBig
          : isCharcoalChest
            ? CORE_SPRITES.chestEmberCharcoal
            : CORE_SPRITES.chestGreen,
        color: chest.isBigChest ? '#fde047' : isCharcoalChest ? '#fb923c' : '#4ade80',
        priority: chest.isBigChest ? 0 : isCharcoalChest ? 2.4 : 3,
      });
    }
    for (const scroll of payload.scrolls) {
      if (scroll.collected) continue;
      targets.push({
        x: scroll.x,
        y: scroll.y,
        spriteUrl: CORE_SPRITES.recipeScroll,
        color: '#fde047',
        priority: 1.5,
      });
    }
    if (payload.seasoningBags) {
      for (const bag of payload.seasoningBags) {
        if (bag.collected) continue;
        targets.push({
          x: bag.x,
          y: bag.y,
          spriteUrl: CORE_SPRITES.spiceBag,
          color: '#c084fc',
          priority: 2.4,
        });
      }
    }
    if (payload.emberCharcoalDrops) {
      for (const drop of payload.emberCharcoalDrops) {
        if (drop.collected) continue;
        targets.push({
          x: drop.x,
          y: drop.y,
          spriteUrl: CORE_SPRITES.emberCharcoal,
          color: '#f97316',
          priority: 2.4,
        });
      }
    }
    if (payload.curios) {
      for (const curio of payload.curios) {
        if (curio.opened) continue;
        targets.push({
          x: curio.x,
          y: curio.y,
          spriteUrl: getCurioSpriteUrl(curio.kind),
          color: '#fbbf24',
          priority: 2.2,
        });
      }
    }

    targets.sort((a, b) => a.priority - b.priority);

    const padLeft = 42;
    const padRight = 42;
    const padTop = 94;
    const padBottom = 86;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7);

    let drawn = 0;
    for (const t of targets) {
      if (drawn >= 5) break;
      const sx = t.x - camOrigin.x;
      const sy = t.y - camOrigin.y;
      if (sx >= 24 && sx <= this.viewWidth - 24 && sy >= 60 && sy <= this.viewHeight - 24) {
        continue;
      }

      const cx = this.viewWidth / 2;
      const cy = this.viewHeight / 2;
      const angle = Math.atan2(sy - cy, sx - cx);
      const clampedX = Math.max(padLeft, Math.min(this.viewWidth - padRight, sx));
      const clampedY = Math.max(padTop, Math.min(this.viewHeight - padBottom, sy));
      const img = this.assets.getReady(t.spriteUrl);

      ctx.save();
      ctx.translate(clampedX, clampedY);

      ctx.beginPath();
      ctx.arc(0, 0, 17 + pulse * 2, 0, Math.PI * 2);
      ctx.fillStyle = '#f8eed6';
      ctx.fill();
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(16, -6);
      ctx.lineTo(16, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (img) {
        ctx.drawImage(img, -12, -12, 24, 24);
      }
      ctx.restore();

      drawn += 1;
    }
  }

  /**
   * Lazily caches a 1x46px vertical ambient-occlusion gradient strip (184 bytes) for the Kitchen wall seam,
   * eliminating the 14–35MB full-scene offscreen backdrop canvas and DPR 1.45 synchronous rebuild hitches.
   */
  private getKitchenHorizonAoStrip(): HTMLCanvasElement | null {
    if (this.kitchenHorizonAoCanvas) return this.kitchenHorizonAoCanvas;
    if (typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 46;
      const bctx = c.getContext('2d');
      if (!bctx) return null;
      const aoGrad = bctx.createLinearGradient(0, 0, 0, 46);
      aoGrad.addColorStop(0, 'rgba(10, 7, 12, 0)');
      aoGrad.addColorStop(0.32, 'rgba(10, 7, 12, 0.56)');
      aoGrad.addColorStop(0.62, 'rgba(10, 7, 12, 0.28)');
      aoGrad.addColorStop(1, 'rgba(10, 7, 12, 0)');
      bctx.fillStyle = aoGrad;
      bctx.fillRect(0, 0, 1, 46);
      this.kitchenHorizonAoCanvas = c;
      return c;
    } catch {
      return null;
    }
  }

  /** Lazily pre-renders a reusable 64x64 radial additive light sprite for a given RGB triplet. */
  private getGlowSprite(rgb: string): HTMLCanvasElement | null {
    const cached = this.glowSpriteCache.get(rgb);
    if (cached) return cached;
    if (typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const gctx = c.getContext('2d');
      if (!gctx) return null;
      const grad = gctx.createRadialGradient(32, 32, 1, 32, 32, 31);
      grad.addColorStop(0, `rgba(${rgb}, 1)`);
      grad.addColorStop(0.35, `rgba(${rgb}, 0.48)`);
      grad.addColorStop(0.7, `rgba(${rgb}, 0.14)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);
      this.glowSpriteCache.set(rgb, c);
      return c;
    } catch {
      return null;
    }
  }

  private drawGlowAt(
    ctx: CanvasRenderingContext2D,
    rgb: string,
    x: number,
    y: number,
    radius: number,
    alpha: number,
  ): void {
    if (alpha <= 0.005 || radius <= 1 || !this.isInView(x, y, radius)) return;
    const sprite = this.getGlowSprite(rgb);
    if (!sprite) return;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = prevAlpha;
  }

  /**
   * World-space dynamic additive light pools aligned to painted torches,
   * cauldron hearth, dungeon archway, descent portals, and player lantern aura.
   */
  private drawWorldLighting(ctx: CanvasRenderingContext2D, payload: SceneRenderPayload): void {
    if (this.graphicsQuality === 'low') {
      return;
    }
    const { scene, layout, elapsedSec, player } = payload;
    const isHigh = this.graphicsQuality === 'high';
    const w = layout.width;
    const h = layout.height;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (scene === 'kitchen') {
      const rushActive = Boolean(payload.kitchenState.harvestRushActive);
      const rushSurge = Math.max(0, Math.min(1, payload.kitchenState.harvestRushSurge ?? 0));

      // Three painted wall torches in kitchen_bg.webp
      const kitchenTorches: readonly [number, number][] = [
        [0.05, 0.39],
        [0.405, 0.39],
        [0.88, 0.39],
      ];
      for (let i = 0; i < kitchenTorches.length; i += 1) {
        const [nx, ny] = kitchenTorches[i]!;
        const flicker =
          Math.sin(elapsedSec * 7.3 + i * 2.1) * 0.06 +
          Math.sin(elapsedSec * 16.7 + i * 1.3) * 0.03;
        const torchRadius = (isHigh ? 145 : 115) * (rushActive ? 1.14 + rushSurge * 0.08 : 1);
        const torchAlpha = 0.26 + flicker + (rushActive ? 0.07 + rushSurge * 0.05 : 0);
        this.drawGlowAt(
          ctx,
          '255,168,76',
          w * nx,
          h * ny,
          torchRadius * (1 + flicker * 0.5),
          torchAlpha,
        );
      }

      // Warm cauldron firelight & magical dungeon entrance arch glow
      const cauldron = layout.obstacles.find((o) => o.id === 'station_cauldron');
      if (cauldron) {
        const cookingBoost = payload.kitchenState.isCooking ? 0.14 : 0;
        const cx = cauldron.x + cauldron.width * 0.5;
        const cy = cauldron.y + cauldron.height * 0.65;
        if (rushActive) {
          const roarFlicker = Math.sin(elapsedSec * 11.2) * 0.06;
          this.drawGlowAt(
            ctx,
            '249,115,22',
            cx,
            cy + 6,
            (isHigh ? 245 : 200) + rushSurge * 45 + roarFlicker * 45,
            Math.min(0.68, 0.42 + cookingBoost * 0.45 + roarFlicker + rushSurge * 0.18),
          );
        } else {
          const f = Math.sin(elapsedSec * 9.1) * 0.05;
          this.drawGlowAt(ctx, '251,146,60', cx, cy, 155, 0.24 + cookingBoost + f);
        }
      }
      const arch = layout.interactables.find((z) => z.kind === 'dungeon_portal');
      if (arch) {
        const pulse = Math.sin(elapsedSec * 3.4) * 0.05;
        this.drawGlowAt(
          ctx,
          '168,85,247',
          arch.x + arch.width * 0.5,
          arch.y + arch.height * 0.45,
          135,
          0.22 + pulse,
        );
      }
    } else if (scene === 'dungeon' || scene === 'roguelite') {
      const biome = layout.biomeId ?? 'fungal_foyer';
      const lightSpec = BIOME_ATMOSPHERE_SPECS[biome].lights;
      for (let i = 0; i < lightSpec.positions.length; i += 1) {
        const [nx, ny] = lightSpec.positions[i]!;
        const flicker =
          Math.sin(elapsedSec * lightSpec.flickerSpeed + i * lightSpec.phaseStep) * 0.05;
        this.drawGlowAt(
          ctx,
          lightSpec.rgb,
          w * nx,
          h * ny,
          lightSpec.radius,
          lightSpec.baseAlpha + flicker,
        );
      }

      // Descent portal vibrant arcane aura
      if (payload.descentPortal) {
        const p = payload.descentPortal;
        const pulse = Math.sin(elapsedSec * 5.2) * 0.06;
        this.drawGlowAt(ctx, '192,132,252', p.x, p.y, 135, 0.34 + pulse);
      }

      // Subtle warm lantern rim around Chef Knight on high quality
      if (isHigh) {
        this.drawGlowAt(ctx, '254,240,138', player.x, player.y, 130, 0.11);
      }
    }

    ctx.restore();
  }

  /**
   * Screen-space cached vignette & subtle per-biome atmospheric color grade
   * (zero per-frame gradient creation — rendered as one cached bitmap blit).
   */
  private drawAtmosphericOverlay(ctx: CanvasRenderingContext2D, payload: SceneRenderPayload): void {
    const { scene, layout } = payload;
    if (scene !== 'kitchen' && scene !== 'dungeon' && scene !== 'roguelite') {
      return;
    }
    const isKitchenRush = scene === 'kitchen' && Boolean(payload.kitchenState.harvestRushActive);
    const modeKey =
      scene === 'kitchen'
        ? isKitchenRush
          ? 'kitchen_rush'
          : 'kitchen'
        : (layout.biomeId ?? 'fungal_foyer');
    const cacheKey = `${modeKey}|${this.viewWidth}x${this.viewHeight}|${this.graphicsQuality}`;
    let overlay = this.vignetteCache.get(cacheKey);
    if (!overlay && typeof document !== 'undefined') {
      try {
        const c = document.createElement('canvas');
        c.width = this.viewWidth;
        c.height = this.viewHeight;
        const vctx = c.getContext('2d');
        if (vctx) {
          const cx = this.viewWidth * 0.5;
          const cy = this.viewHeight * 0.5;
          const outerR = Math.hypot(cx, cy);
          if (isKitchenRush) {
            // Subtle warm whole-kitchen brightening wash + fiery amber edge glow cached once (zero extra draw cost)
            const rushGrad = vctx.createRadialGradient(cx, cy, outerR * 0.38, cx, cy, outerR);
            rushGrad.addColorStop(0, 'rgba(255, 240, 200, 0.05)');
            rushGrad.addColorStop(0.68, 'rgba(255, 214, 140, 0.07)');
            rushGrad.addColorStop(1, 'rgba(249, 115, 22, 0.14)');
            vctx.fillStyle = rushGrad;
            vctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
          } else {
            const edgeAlpha =
              this.graphicsQuality === 'low' ? 0.22 : scene === 'kitchen' ? 0.34 : 0.4;
            const vGrad = vctx.createRadialGradient(cx, cy, outerR * 0.48, cx, cy, outerR);
            vGrad.addColorStop(0, 'rgba(8, 5, 12, 0)');
            vGrad.addColorStop(0.7, `rgba(10, 6, 14, ${(edgeAlpha * 0.36).toFixed(3)})`);
            vGrad.addColorStop(1, `rgba(6, 4, 10, ${edgeAlpha.toFixed(3)})`);
            vctx.fillStyle = vGrad;
            vctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

            // Subtle biome color tint wash on Medium & High quality
            if (this.graphicsQuality !== 'low') {
              const tint =
                modeKey === 'kitchen'
                  ? 'rgba(255, 196, 120, 0.035)'
                  : BIOME_ATMOSPHERE_SPECS[modeKey as keyof typeof BIOME_ATMOSPHERE_SPECS]
                      .overlayTint;
              vctx.fillStyle = tint;
              vctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
            }
          }
          overlay = c;
          this.vignetteCache.set(cacheKey, c);
        }
      } catch {
        overlay = undefined;
      }
    }

    if (overlay) {
      ctx.drawImage(overlay, 0, 0, this.viewWidth, this.viewHeight);
    }
  }

  private drawDungeonVignette(
    ctx: CanvasRenderingContext2D,
    _hpRatio: number,
    timeRemainingSec: number,
    elapsedSec: number,
  ): void {
    const lowTime = timeRemainingSec > 0 && timeRemainingSec <= 5;
    if (!lowTime) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 10.5);
    const rgb = '245, 158, 11';
    const alphaScale = 0.38 + pulse * 0.38;
    const cacheKey = `${rgb}|${this.viewWidth}x${this.viewHeight}`;

    let cached = this.dangerVignetteCache.get(cacheKey);
    if (!cached && typeof document !== 'undefined') {
      try {
        const c = document.createElement('canvas');
        c.width = this.viewWidth;
        c.height = this.viewHeight;
        const gctx = c.getContext('2d');
        if (gctx) {
          const cx = this.viewWidth * 0.5;
          const cy = this.viewHeight * 0.5;
          const outerR = Math.hypot(cx, cy);
          const grad = gctx.createRadialGradient(cx, cy, outerR * 0.58, cx, cy, outerR);
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.78, `rgba(${rgb}, 0.2)`);
          grad.addColorStop(1, `rgba(${rgb}, 0.44)`);
          gctx.fillStyle = grad;
          gctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
          cached = c;
          this.dangerVignetteCache.set(cacheKey, c);
        }
      } catch {
        cached = undefined;
      }
    }

    if (cached) {
      ctx.save();
      ctx.globalAlpha = alphaScale;
      ctx.drawImage(cached, 0, 0, this.viewWidth, this.viewHeight);
      ctx.restore();
    }
  }

  /** Smooth radial Iris Wipe opening curtain on scene transitions & dungeon layer descents. */
  private drawIrisTransition(ctx: CanvasRenderingContext2D): void {
    if (this.irisElapsedSec <= 0 || this.irisDurationSec <= 0) return;
    const t = Math.max(0, Math.min(1, this.irisElapsedSec / this.irisDurationSec));
    // Cubic ease-out for a brisk, theatrical curtain reveal
    const eased = 1 - (1 - t) ** 3;
    const cx = this.viewWidth * this.irisCenterX;
    const cy = this.viewHeight * this.irisCenterY;
    const maxR = Math.hypot(this.viewWidth, this.viewHeight);
    const holeR = maxR * eased;

    ctx.save();
    ctx.fillStyle = '#0c0810';
    ctx.globalAlpha = Math.max(0, 1 - eased * 0.35);
    ctx.beginPath();
    ctx.rect(0, 0, this.viewWidth, this.viewHeight);
    ctx.arc(cx, cy, Math.max(1, holeR), 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();
  }

  private drawCursorReticle(ctx: CanvasRenderingContext2D, wx: number, wy: number): void {
    ctx.save();
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(wx, wy, 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(wx, wy, 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(wx - 11, wy);
    ctx.lineTo(wx - 4, wy);
    ctx.moveTo(wx + 4, wy);
    ctx.lineTo(wx + 11, wy);
    ctx.moveTo(wx, wy - 11);
    ctx.lineTo(wx, wy - 4);
    ctx.moveTo(wx, wy + 4);
    ctx.lineTo(wx, wy + 11);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Renders the Warm Soup Sanctuary centerpiece cauldron at room center using existing CORE_SPRITES.stationCauldron.
   * Non-colliding visual prop: dark crimson seal ring while guards live; glowing emerald aura + rising steam once cleared.
   */
  private drawSanctuaryCauldron(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    hasActiveGuards: boolean,
    elapsedSec: number,
  ): void {
    const minX = layout.walkableMinX ?? layout.wallThickness;
    const maxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
    const minY = layout.walkableMinY ?? layout.wallThickness;
    const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
    const cx = Math.round((minX + maxX) / 2);
    const cy = Math.round((minY + maxY) / 2);
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.2);

    ctx.save();

    // 1) Floor glow & aura ring
    if (hasActiveGuards) {
      this.drawGlowAt(ctx, '185,28,28', cx, cy + 8, 76, 0.24 + pulse * 0.08);
      ctx.strokeStyle = `rgba(220, 38, 38, ${(0.55 + pulse * 0.2).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -elapsedSec * 24;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 54, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      this.drawGlowAt(ctx, '52,211,153', cx, cy + 6, 98, 0.42 + pulse * 0.14);
      ctx.strokeStyle = `rgba(52, 211, 153, ${(0.68 + pulse * 0.24).toFixed(2)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 58 + pulse * 4, 36 + pulse * 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(167, 243, 208, ${(0.45 + pulse * 0.25).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 44 + pulse * 2, 27 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2) Soft contact shadow + existing kitchen cauldron WebP sprite
    this.drawSoftContactShadow(ctx, cx, cy + 28, 36, 16, 0.42);
    const cauldronImg = this.assets.getReady(CORE_SPRITES.stationCauldron);
    const drawW = 88;
    const drawH = 92;
    if (cauldronImg) {
      ctx.save();
      ctx.globalAlpha = hasActiveGuards ? 0.78 : 1;
      ctx.drawImage(cauldronImg, cx - drawW / 2, cy - drawH / 2 - 4, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = hasActiveGuards ? '#3f3f46' : '#065f46';
      ctx.strokeStyle = hasActiveGuards ? '#dc2626' : '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3) Rising warm steam wisps after clearing the sanctuary guards
    if (!hasActiveGuards) {
      for (let i = 0; i < 6; i += 1) {
        const phase = (elapsedSec * 0.65 + i * 0.17) % 1;
        const sway = Math.sin(elapsedSec * 2.6 + i * 1.4) * (6 + phase * 10);
        const sx = cx + ((i % 3) - 1) * 14 + sway;
        const sy = cy - 18 - phase * 48;
        const radius = 5 + phase * 7;
        const alpha = Math.sin(phase * Math.PI) * 0.52;
        ctx.fillStyle = `rgba(167, 243, 208, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private fillRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    this.traceRoundedRect(ctx, x, y, w, h, r);
    ctx.fill();
  }

  private strokeRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    this.traceRoundedRect(ctx, x, y, w, h, r);
    ctx.stroke();
  }

  private traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
