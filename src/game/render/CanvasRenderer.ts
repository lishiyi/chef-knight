import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TILE_SIZE,
} from '@/config/constants';
import {
  ART_ASSETS,
  BIOME_BOSSES_BY_ID,
  CORE_SPRITES,
  DEFAULT_WEAPON_ID,
  ENEMIES_BY_ID,
  getBiomeFloorUrl,
  getBiomeObstacleSpriteUrl,
  getBossActionSpriteUrl,
  getBossSpriteUrl,
  getCurioSpriteUrl,
  getDishSpriteUrl,
  getEnemyActionSpriteUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  getSignatureSpriteUrl,
  getStationSpriteUrl,
  getTrophySpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
  TROPHIES_BY_ID,
  type BiomeId,
  type GraphicsQuality,
  type WeaponId,
} from '@/data';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EnemyEntity,
  EnemyProjectileEntity,
  HammerSlamVisual,
  LayerPortalEntity,
  LightningBoltVisual,
  LootDropEntity,
  OrbitingSpatulaPos,
  RecipeScrollEntity,
  RollingPinProjectile,
  SeasoningBagPickupEntity,
  SlashArcEffect,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { GameSceneState } from '@/game/core/EventBus';
import type {
  InteractableZone,
  RectObstacle,
  RoomExitDoor,
  SceneLayout,
} from '@/game/core/SceneLayout';
import type { GourmetCriticSnapshot } from '@/game/core/Snapshot';
import type {
  DepartingGoblin,
  FlyingDishArc,
  FlyingIngredientArc,
  GoblinCustomer,
  GoblinWaiterActor,
} from '@/game/systems/CookingSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { AssetManager, type ReadyCanvasImage } from './AssetManager';
import {
  BIOME_ATMOSPHERE_SPECS,
  drawBiomeAtmosphereParticle,
  drawFallbackObstaclePillar,
} from './biomeAtmosphere';
import { Camera } from './Camera';
import {
  drawDungeonOverheadTraps,
  drawDungeonTraps,
} from './DungeonTrapsRenderer';
import { EffectsRenderer } from './EffectsRenderer';

function getImageNaturalSize(
  img: ReadyCanvasImage,
  fallbackW: number,
  fallbackH: number,
): { w: number; h: number } {
  if ('naturalWidth' in img) {
    return {
      w: img.naturalWidth || fallbackW,
      h: img.naturalHeight || fallbackH,
    };
  }
  return {
    w: img.width || fallbackW,
    h: img.height || fallbackH,
  };
}

export interface KitchenRenderState {
  readonly activeRecipeId: string;
  readonly featuredRecipeId?: string | null;
  readonly cookingRecipeId: string | null;
  readonly isCooking: boolean;
  readonly progressRatio: number;
  readonly canAffordActiveRecipe: boolean;
  readonly hasAlternativeCookableRecipe: boolean;
  readonly inventory: Readonly<Record<string, number>>;
  readonly totalCookedDishes: number;
  readonly seasoningUnlocked: boolean;
  readonly seasoningBags: number;
  readonly seasonedDishCount: number;
  readonly seasoningMult?: number;
  readonly carriedDishId: string | null;
  readonly carriedDishIcon: string | null;
  readonly carriedDishStack: readonly string[];
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly claimableQuestCount: number;
  readonly collectedTrophyIds?: readonly string[];
  readonly gourmetCritic?: GourmetCriticSnapshot;
  readonly customers: readonly GoblinCustomer[];
  readonly departingCustomers: readonly DepartingGoblin[];
  readonly flyingDishes?: readonly FlyingDishArc[];
  readonly flyingIngredients?: readonly FlyingIngredientArc[];
  readonly waiters?: readonly GoblinWaiterActor[];
}

export interface SceneRenderPayload {
  readonly scene: GameSceneState;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly attackArcDeg: number;
  readonly attackRange: number;
  readonly playerHpRatio: number;
  readonly timeRemainingSec: number;
  readonly playerInvulnerableSec: number;
  readonly playerHitFlashSec: number;
  readonly playerShieldCharges?: number;
  readonly adrenalineRemainingSec?: number;
  readonly feverRemainingSec?: number;
  readonly attackCooldownRatio: number;
  readonly cleaverTier?: 0 | 1 | 2 | 3;
  readonly equippedWeaponId?: WeaponId;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: readonly EnemyProjectileEntity[];
  readonly traps: readonly ActiveTrapEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly chests: readonly DungeonChestEntity[];
  readonly curios?: readonly DungeonCurioEntity[];
  readonly scrolls: readonly RecipeScrollEntity[];
  readonly seasoningBags?: readonly SeasoningBagPickupEntity[];
  readonly descentPortal: LayerPortalEntity | null;
  readonly doorsLocked?: boolean;
  readonly sealedRoomIds?: readonly string[];
  readonly roomLockRemainingEnemies?: number;
  readonly slashEffects: readonly SlashArcEffect[];
  readonly rollingPins: readonly RollingPinProjectile[];
  readonly lightningBolts: readonly LightningBoltVisual[];
  readonly thrownHammers?: readonly ThrownHammerProjectile[];
  readonly hammerSlams: readonly HammerSlamVisual[];
  readonly orbitingSpatulas: readonly OrbitingSpatulaPos[];
  readonly kitchenState: KitchenRenderState;
  readonly nearbyInteractable: InteractableZone | null;
  readonly walkTarget?: { readonly x: number; readonly y: number } | null;
  readonly showCursorReticle?: boolean;
  readonly isTouchDevice?: boolean;
  readonly highContrastOverlay: boolean;
  readonly elapsedSec: number;
}

const QUALITY_DPR_CAP: Record<GraphicsQuality, number> = {
  high: 2.0,
  medium: 1.5,
  low: 1.0,
};

/**
 * Pure HTML5 Canvas 2D cel-shaded storybook renderer (zero React dependencies).
 * Renders the official 2.5D front-elevation dungeon kitchen corridor and 4 dark-inked
 * dungeon arenas with bespoke cel-shaded sprites, multi-frame Chef Knight animations,
 * cached atmospheric lighting & vignettes, adaptive DPR scaling, and crisp silhouette flashes.
 */
export class CanvasRenderer {
  readonly assets = new AssetManager();
  readonly camera = new Camera();
  readonly effects = new EffectsRenderer();

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private graphicsQuality: GraphicsQuality = 'high';
  private dynamicResScale = 1.0;
  private emaFrameMs = 16.67;
  private lowFpsHoldSec = 0;
  private highFpsHoldSec = 0;
  private dpr = 1;
  private viewWidth = CANVAS_WIDTH;
  private viewHeight = CANVAS_HEIGHT;
  private viewMinX = 0;
  private viewMaxX = CANVAS_WIDTH;
  private readonly enemyAnimFacing = new WeakMap<EnemyEntity, 1 | -1>();
  private viewMinY = 0;
  private viewMaxY = CANVAS_HEIGHT;

  // Offscreen static caches (zero per-frame gradient allocations on hot paths)
  private staticBackdropCanvas: HTMLCanvasElement | null = null;
  private staticBackdropKey = '';
  private vignetteCache = new Map<string, HTMLCanvasElement>();
  private dangerVignetteCache = new Map<string, HTMLCanvasElement>();
  private glowSpriteCache = new Map<string, HTMLCanvasElement>();
  private softShadowSprite: HTMLCanvasElement | null = null;

  // Radial Iris Wipe scene/layer transition state
  private irisElapsedSec = 0;
  private irisDurationSec = 0;
  private irisCenterX = 0.5;
  private irisCenterY = 0.5;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.applyCanvasBufferSize();
    this.ctx = canvas.getContext('2d');
    this.assets.preloadAll();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver?.disconnect();
      this.resizeObserver = new ResizeObserver(() => {
        this.applyCanvasBufferSize();
      });
      this.resizeObserver.observe(canvas);
    }
  }

  /**
   * Triggers a crisp radial Iris Wipe opening animation (0.34s) centered at
   * normalized screen coordinates (0..1) on scene changes and layer descents.
   */
  triggerIrisTransition(
    normCenterX = 0.5,
    normCenterY = 0.5,
    durationSec = 0.34,
  ): void {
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
    this.effects.setQuality(quality);
    this.vignetteCache.clear();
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

  /**
   * Monitors real frame durations and gently steps down internal resolution if sustained
   * frame drops occur (<44 FPS for 2s), restoring smoothly once performance recovers (>57 FPS).
   */
  recordFrameTimeMs(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
      return;
    }
    this.emaFrameMs = this.emaFrameMs * 0.92 + frameMs * 0.08;
    const dtSec = frameMs / 1000;

    if (this.graphicsQuality === 'low') {
      return;
    }

    if (this.emaFrameMs > 22.8) {
      this.lowFpsHoldSec += dtSec;
      this.highFpsHoldSec = 0;
      if (this.lowFpsHoldSec >= 2.0 && this.dynamicResScale > 0.72) {
        this.dynamicResScale = Math.max(0.7, Number((this.dynamicResScale - 0.15).toFixed(2)));
        this.lowFpsHoldSec = 0;
        this.applyCanvasBufferSize();
      }
    } else if (this.emaFrameMs < 17.6 && this.dynamicResScale < 1.0) {
      this.highFpsHoldSec += dtSec;
      this.lowFpsHoldSec = 0;
      if (this.highFpsHoldSec >= 4.0) {
        this.dynamicResScale = Math.min(1.0, Number((this.dynamicResScale + 0.15).toFixed(2)));
        this.highFpsHoldSec = 0;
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

    const effectiveScale = Math.max(
      0.65,
      Math.min(qualityCap, targetScale * this.dynamicResScale),
    );
    const nextBufW = Math.max(1, Math.round(this.viewWidth * effectiveScale));
    const nextBufH = Math.max(1, Math.round(this.viewHeight * effectiveScale));

    this.dpr = nextBufW / this.viewWidth;
    if (this.canvas.width !== nextBufW || this.canvas.height !== nextBufH) {
      this.canvas.width = nextBufW;
      this.canvas.height = nextBufH;
    }
  }

  detach(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.dynamicResScale = 1.0;
    this.viewWidth = CANVAS_WIDTH;
    this.viewHeight = CANVAS_HEIGHT;
    this.staticBackdropCanvas = null;
    this.staticBackdropKey = '';
    this.vignetteCache.clear();
    this.dangerVignetteCache.clear();
    this.glowSpriteCache.clear();
    this.softShadowSprite = null;
    this.irisElapsedSec = 0;
    this.irisDurationSec = 0;
    this.assets.disposeBitmaps();
    this.camera.setViewportSize(CANVAS_WIDTH, CANVAS_HEIGHT);
    this.camera.reset();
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
    const camRollRad =
      this.graphicsQuality !== 'low' ? this.camera.getRenderRollRad() : 0;
    const camZoom = this.camera.getZoom();
    this.viewMinX = camOrigin.x - 48;
    this.viewMaxX = camOrigin.x + this.viewWidth + 48;
    this.viewMinY = camOrigin.y - 48;
    this.viewMaxY = camOrigin.y + this.viewHeight + 48;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality =
        this.graphicsQuality === 'low' ? 'low' : 'high';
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
    this.drawInteractables(
      ctx,
      layout.interactables,
      nearbyInteractable,
      elapsedSec,
      Boolean(payload.isTouchDevice),
    );

    if (scene === 'kitchen') {
      // Back-row 2.5D kitchen stations (including the Trophy Cabinet) sit behind the foreground brick walkway
      this.drawObstacles(
        ctx,
        layout.obstacles,
        layout.biomeId,
        payload.kitchenState.seasoningUnlocked,
      );
      this.drawTrophyCabinetShelves(
        ctx,
        layout.obstacles,
        payload.kitchenState,
        elapsedSec,
      );
      this.drawKitchenWeaponRack(
        ctx,
        layout.interactables,
        payload.equippedWeaponId ?? DEFAULT_WEAPON_ID,
        elapsedSec,
      );
      this.drawCauldronOverlay(ctx, layout.obstacles, payload.kitchenState, elapsedSec);
      this.drawKitchenHints(ctx, layout.obstacles, payload.kitchenState, elapsedSec);
      // Foreground goblins & assistants walk along the brick corridor IN FRONT of the cart & cauldron
      this.drawGoblinAssistants(ctx, payload.kitchenState, elapsedSec);
      this.drawGoblinCustomers(
        ctx,
        payload.kitchenState.customers,
        payload.kitchenState.departingCustomers,
        elapsedSec,
      );
      if (payload.kitchenState.gourmetCritic) {
        this.drawGourmetCritic(
          ctx,
          payload.kitchenState.gourmetCritic,
          elapsedSec,
        );
      }
      if (
        payload.kitchenState.flyingIngredients &&
        payload.kitchenState.flyingIngredients.length > 0
      ) {
        this.drawFlyingIngredients(
          ctx,
          payload.kitchenState.flyingIngredients,
          elapsedSec,
        );
      }
      if (
        payload.kitchenState.flyingDishes &&
        payload.kitchenState.flyingDishes.length > 0
      ) {
        this.drawFlyingDishes(ctx, payload.kitchenState.flyingDishes, elapsedSec);
      }
    }

    if (scene === 'dungeon') {
      this.drawTraps(ctx, payload.traps, elapsedSec);
      if (layout.roomExits && layout.roomExits.length > 0) {
        this.drawRoomExitDoors(
          ctx,
          layout.roomExits,
          Boolean(payload.doorsLocked),
          payload.sealedRoomIds ?? [],
          payload.roomLockRemainingEnemies ?? 0,
          elapsedSec,
        );
      }
      if (payload.descentPortal) {
        this.drawDescentPortal(ctx, payload.descentPortal, elapsedSec);
      }
      this.drawAimCone(
        ctx,
        player,
        payload.attackArcDeg,
        payload.attackRange,
        payload.highContrastOverlay,
      );
      this.drawScrolls(ctx, payload.scrolls, elapsedSec);
      if (payload.seasoningBags && payload.seasoningBags.length > 0) {
        this.drawSeasoningBags(ctx, payload.seasoningBags, elapsedSec);
      }
      this.drawLootDrops(ctx, payload.lootDrops, elapsedSec);
      this.drawHammerSlams(ctx, payload.hammerSlams);

      // 2.5D Painter's Algorithm Y-depth sort across pillars, chests, monsters, and Chef Knight
      this.drawDungeonDepthSorted(ctx, payload);

      this.drawEnemyProjectiles(ctx, payload.enemyProjectiles);
      this.drawSlashEffects(ctx, payload.slashEffects);
      this.drawOrbitingSpatulas(ctx, payload.orbitingSpatulas);
      this.drawRollingPins(ctx, payload.rollingPins);
      if (payload.thrownHammers && payload.thrownHammers.length > 0) {
        this.drawThrownHammers(ctx, payload.thrownHammers);
      }
      this.drawLightningBolts(ctx, payload.lightningBolts);
      // Foreground overhead hazard pass so Candy Cavern falling rocks stay unmistakably clear over maxed-out skills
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
      this.drawPlayer(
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
      if (payload.kitchenState.totalCookedDishes > 0) {
        this.drawCarriedDishStack(
          ctx,
          player.x,
          player.y - player.radius - 76,
          payload.kitchenState.carriedDishStack,
          payload.kitchenState.carriedDishId,
          payload.kitchenState.carriedDishIcon ?? '🍲',
          payload.kitchenState.totalCookedDishes,
          payload.kitchenState.seasonedDishCount,
          payload.kitchenState.seasoningMult ?? 3,
          player.vx,
          player.isMoving,
          elapsedSec,
        );
      }
      if (this.graphicsQuality !== 'low') {
        this.drawKitchenAtmosphere(ctx, layout, payload.kitchenState, elapsedSec);
      }
    }

    if (scene === 'dungeon' && payload.showCursorReticle !== false) {
      this.drawCursorReticle(ctx, player.mouseWorldX, player.mouseWorldY);
    }

    if (scene === 'dungeon' && layout.biomeId && this.graphicsQuality !== 'low') {
      this.drawBiomeAtmosphere(ctx, layout, layout.biomeId, elapsedSec);
    }

    this.drawWorldLighting(ctx, payload);
    this.effects.render(ctx);
    ctx.restore();

    this.drawAtmosphericOverlay(ctx, payload);

    if (scene === 'dungeon') {
      this.drawOffscreenIndicators(ctx, payload, camOrigin, elapsedSec);
      this.drawDungeonVignette(
        ctx,
        payload.playerHpRatio,
        payload.timeRemainingSec,
        elapsedSec,
      );
    }

    this.drawIrisTransition(ctx);
  }

  private drawFloorAndWalls(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
  ): void {
    const { width, height, wallThickness } = layout;

    const bgUrl =
      layout.sceneId === 'kitchen'
        ? ART_ASSETS.kitchenBg
        : layout.biomeId
          ? getBiomeFloorUrl(layout.biomeId)
          : null;
    const bgImg = bgUrl ? this.assets.getReady(bgUrl) : null;

    if (bgImg && bgUrl) {
      const cached = this.getStaticBackdropCanvas(
        bgUrl,
        bgImg,
        layout.sceneId,
        width,
        height,
      );
      if (cached) {
        ctx.drawImage(cached, 0, 0, width, height);
        return;
      }
      ctx.drawImage(bgImg, 0, 0, width, height);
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

  private drawEnemyProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: readonly EnemyProjectileEntity[],
  ): void {
    for (const proj of projectiles) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1416';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fillStyle = proj.color;
      ctx.fill();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRollingPins(
    ctx: CanvasRenderingContext2D,
    pins: readonly RollingPinProjectile[],
  ): void {
    for (const pin of pins) {
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.rotate(pin.angleRad + Math.PI / 2);

      const w = pin.halfWidth * 1.75;
      const h = 24;
      ctx.fillStyle = '#8b4e24';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3.2;
      this.fillRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      this.strokeRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      ctx.fillStyle = '#df8d3b';
      this.fillRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3.5;
      this.strokeRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.52)';
      this.fillRoundedRect(ctx, -w / 2 + 8, -h / 2 + 4, w - 16, 5, 3);
      ctx.restore();
    }
  }

  private drawLightningBolts(
    ctx: CanvasRenderingContext2D,
    bolts: readonly LightningBoltVisual[],
  ): void {
    // Official Chef Knight Chain Lightning (steam_ss_4.jpg): vibrant electric gold zig-zag + crisp white 4-point impact stars!
    for (const bolt of bolts) {
      if (bolt.points.length < 2) continue;
      const alpha = Math.max(0, Math.min(1, bolt.remainingSec / bolt.durationSec));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      const first = bolt.points[0]!;
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < bolt.points.length; i += 1) {
        const pt = bolt.points[i]!;
        const prev = bolt.points[i - 1]!;
        const segs = 3;
        for (let s = 1; s < segs; s += 1) {
          const f = s / segs;
          const jag = (s + i) % 2 === 0 ? 11 : -11;
          ctx.lineTo(
            prev.x + (pt.x - prev.x) * f + jag,
            prev.y + (pt.y - prev.y) * f - jag * 0.7,
          );
        }
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Impact 4-point white spark stars on struck enemies
      for (let i = 1; i < bolt.points.length; i += 1) {
        const pt = bolt.points[i]!;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const r = k % 2 === 0 ? 14 : 5;
          const a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /** Renders spinning parabolic flying Schnitzel Hammers with ground target shadow. */
  private drawThrownHammers(
    ctx: CanvasRenderingContext2D,
    hammers: readonly ThrownHammerProjectile[],
  ): void {
    const hammerImg = this.assets.getReady(
      getSignatureSpriteUrl('schnitzel_hammer'),
    );
    for (const hammer of hammers) {
      const t = Math.min(
        1,
        hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec),
      );
      ctx.save();

      // Target landing ring preview + shadow on floor
      ctx.beginPath();
      ctx.ellipse(
        hammer.x,
        hammer.y + 4,
        14 + t * 8,
        7 + t * 4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(20, 12, 8, 0.42)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hammer.targetX, hammer.targetY, hammer.radius * (0.28 + 0.22 * t), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Spinning airborne hammer lifted by parabolic arcHeight
      const drawY = hammer.y - hammer.arcHeight;
      ctx.translate(hammer.x, drawY);
      ctx.rotate(hammer.spinRad);
      const scale = 1 + (hammer.arcHeight / 96) * 0.35;
      ctx.scale(scale, scale);

      if (hammerImg) {
        ctx.drawImage(hammerImg, -22, -22, 44, 44);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '28px system-ui, sans-serif';
        ctx.fillText('🔨', 0, 0);
      }
      ctx.restore();
    }
  }

  private drawHammerSlams(
    ctx: CanvasRenderingContext2D,
    slams: readonly HammerSlamVisual[],
  ): void {
    const hammerImg = this.assets.getReady(
      getSignatureSpriteUrl('schnitzel_hammer'),
    );
    for (const slam of slams) {
      const t = Math.min(1, slam.elapsedSec / slam.durationSec);
      const r = slam.radius * (0.4 + 0.65 * t);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(slam.x, slam.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.36)';
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 6 * (1 - t * 0.5);
      ctx.stroke();

      if (hammerImg) {
        ctx.drawImage(hammerImg, slam.x - 26, slam.y - 26, 52, 52);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '34px system-ui, sans-serif';
        ctx.fillText('🔨', slam.x, slam.y);
      }
      ctx.restore();
    }
  }

  private drawOrbitingSpatulas(
    ctx: CanvasRenderingContext2D,
    spatulas: readonly OrbitingSpatulaPos[],
  ): void {
    for (const sp of spatulas) {
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angleRad + Math.PI / 2);

      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-3.5, 2, 7, 15);
      ctx.strokeRect(-3.5, 2, 7, 15);
      ctx.fillStyle = '#e2e8f0';
      this.fillRoundedRect(ctx, -10, -16, 20, 19, 4);
      this.strokeRoundedRect(ctx, -10, -16, 20, 19, 4);
      ctx.restore();
    }
  }

  /** Soft feathered elliptical contact shadow rendered via cached offscreen radial sprite. */
  private drawSoftContactShadow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    peakAlpha: number = 0.44,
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
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(10, 6, 10, ${(peakAlpha * 0.85).toFixed(3)})`;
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
      grad.addColorStop(0, 'rgba(10, 6, 10, 1)');
      grad.addColorStop(0.55, 'rgba(10, 6, 10, 0.48)');
      grad.addColorStop(1, 'rgba(10, 6, 10, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);
      this.softShadowSprite = c;
      return c;
    } catch {
      return null;
    }
  }

  /**
   * Renders up to 6 collected miniature WebP trophies seated on the 3 interior
   * oak shelves behind the Trophy Cabinet's glass doors, plus a golden count badge.
   */
  private drawTrophyCabinetShelves(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cabinet = obstacles.find((o) => o.id === 'station_trophy_cabinet');
    if (!cabinet) return;

    const collectedIds = kitchen.collectedTrophyIds ?? [];
    if (collectedIds.length === 0) return;

    const stationUrl = getStationSpriteUrl(cabinet.id);
    const stationImg = stationUrl ? this.assets.getReady(stationUrl) : null;
    const boxW = cabinet.width + 14;
    const boxH = cabinet.height + 16;
    const { w: natW, h: natH } = stationImg
      ? getImageNaturalSize(stationImg, boxW, boxH)
      : { w: 202, h: 320 };
    const scale = Math.min(boxW / natW, boxH / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const drawX = cabinet.x + (cabinet.width - drawW) / 2;
    const drawY = cabinet.y + cabinet.height - drawH + 10;

    // Prioritize Boss trophies on the top shelves, followed by most impressive elite trophies
    const orderedIds = [...collectedIds]
      .filter((id) => TROPHIES_BY_ID.has(id))
      .sort((a, b) => {
        const ta = TROPHIES_BY_ID.get(a)!;
        const tb = TROPHIES_BY_ID.get(b)!;
        if (ta.sourceKind !== tb.sourceKind) {
          return ta.sourceKind === 'boss' ? -1 : 1;
        }
        return b.localeCompare(a);
      })
      .slice(0, 6);

    // 6 glass-door shelf slots (left pane & right pane across top/mid/bottom oak shelves)
    const shelfSlots: readonly { readonly rx: number; readonly ry: number }[] = [
      { rx: 0.265, ry: 0.362 },
      { rx: 0.595, ry: 0.362 },
      { rx: 0.265, ry: 0.548 },
      { rx: 0.595, ry: 0.548 },
      { rx: 0.265, ry: 0.722 },
      { rx: 0.595, ry: 0.722 },
    ];

    ctx.save();
    // Subtle warm museum showcase shimmer inside glass cabinet
    const warmGlow = this.getGlowSprite('251,191,36');
    if (warmGlow) {
      ctx.save();
      ctx.globalAlpha = 0.18 + 0.05 * Math.sin(elapsedSec * 2.2);
      ctx.drawImage(
        warmGlow,
        drawX + drawW * 0.08,
        drawY + drawH * 0.22,
        drawW * 0.74,
        drawH * 0.56,
      );
      ctx.restore();
    }

    const iconSize = Math.round(drawW * 0.255);
    for (let i = 0; i < orderedIds.length; i += 1) {
      const trophyId = orderedIds[i]!;
      const slot = shelfSlots[i]!;
      const img = this.assets.getReady(getTrophySpriteUrl(trophyId));
      const sx = drawX + drawW * slot.rx;
      const sy = drawY + drawH * slot.ry;

      if (img) {
        ctx.save();
        // Tiny shelf contact shadow beneath each trophy base
        ctx.fillStyle = 'rgba(20, 10, 4, 0.36)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 1, iconSize * 0.36, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(
          img,
          sx - iconSize / 2,
          sy - iconSize + 2,
          iconSize,
          iconSize,
        );
        ctx.restore();
      }
    }

    // Small golden collection counter badge perched cleanly at top-right corner of the cabinet
    const badgeText = `${collectedIds.length}/${TROPHIES_BY_ID.size}`;
    ctx.font = '800 9.5px ui-monospace, SFMono-Regular, monospace';
    const bw = Math.max(36, ctx.measureText(badgeText).width + 10);
    const bx = drawX + drawW - bw + 2;
    const by = drawY + 6;
    ctx.fillStyle = 'rgba(43, 21, 7, 0.92)';
    this.fillRoundedRect(ctx, bx, by, bw, 16, 6);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    this.strokeRoundedRect(ctx, bx, by, bw, 16, 6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(badgeText, bx + bw / 2, by + 8.5);
    ctx.restore();
  }

  /**
   * Highlights the wall-mounted wooden Weapon Rack above the right-side kitchen desks
   * with a glowing gilded emblem of the currently equipped weapon + clickable wooden plaque.
   */
  private drawKitchenWeaponRack(
    ctx: CanvasRenderingContext2D,
    interactables: readonly InteractableZone[],
    equippedWeaponId: WeaponId,
    elapsedSec: number,
  ): void {
    const rack = interactables.find((z) => z.kind === 'weapon_rack');
    if (!rack) return;

    const weapon = getWeaponDef(equippedWeaponId);
    const img = this.assets.getReady(getWeaponSpriteUrl(weapon.id));
    const cx = rack.x + rack.width * 0.5;
    const cy = rack.y + rack.height * 0.54;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);

    ctx.save();
    // Warm gilded wall halo behind the mounted weapon
    const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 44);
    halo.addColorStop(0, `rgba(251, 191, 36, ${0.34 + pulse * 0.14})`);
    halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();

    // Carved dark-walnut circular crest plaque holding the equipped weapon
    ctx.fillStyle = 'rgba(42, 22, 10, 0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.78 + pulse * 0.22})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (img) {
      const size = 44;
      ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
    }

    // Crisp wall header plaque cleanly above the rack (zero overlap with front desks below)
    const label = `⚔️ 兵器架 · ${weapon.nameZh}`;
    ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const pw = Math.max(92, ctx.measureText(label).width + 16);
    const px = cx - pw / 2;
    const py = rack.y + 4;
    ctx.fillStyle = 'rgba(38, 19, 8, 0.92)';
    this.fillRoundedRect(ctx, px, py, pw, 20, 7);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    this.strokeRoundedRect(ctx, px, py, pw, 20, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, cx, py + 10.5);
    ctx.restore();
  }

  /** Zero-allocation deterministic ambient biome particles (spores / bubbles / fireflies / sugar sparkles / embers / snow). */
  private drawBiomeAtmosphere(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    biomeId: BiomeId,
    elapsedSec: number,
  ): void {
    const spec = BIOME_ATMOSPHERE_SPECS[biomeId];
    const count = 18;
    const minY = layout.walkableMinY ?? layout.wallThickness;
    const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
    const spanX = Math.max(200, layout.width - layout.wallThickness * 2);
    const spanY = Math.max(160, maxY - minY);

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const seed = (i + 1) * 137.508;
      const baseX = layout.wallThickness + (Math.sin(seed) * 0.5 + 0.5) * spanX;
      const baseY = minY + (Math.cos(seed * 1.31) * 0.5 + 0.5) * spanY;
      const driftX = Math.sin(elapsedSec * (0.45 + (i % 4) * 0.14) + seed) * 28;
      const driftY =
        spec.particleKind === 'sewer_bubbles' || spec.particleKind === 'freezer_snowflakes'
          ? ((elapsedSec * (18 + (i % 3) * 8) + seed * 10) % spanY) - (baseY - minY)
          : spec.particleKind === 'volcano_embers'
            ? spanY - ((elapsedSec * (24 + (i % 3) * 9) + seed * 10) % spanY) - (baseY - minY)
            : Math.cos(elapsedSec * (0.6 + (i % 3) * 0.18) + seed * 0.7) * 22;
      const px = baseX + driftX;
      const py = baseY + driftY;
      if (!this.isInView(px, py, 20)) continue;

      const twinkle =
        0.35 +
        0.65 * (0.5 + 0.5 * Math.sin(elapsedSec * (2.2 + (i % 5) * 0.5) + seed));
      const r = 2 + (i % 3) * 1.1;
      drawBiomeAtmosphereParticle(ctx, spec.particleKind, px, py, r, twinkle, i);
    }
    ctx.restore();
  }

  private drawGoblinAssistants(
    ctx: CanvasRenderingContext2D,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cookIdleImg = this.assets.getReady(CORE_SPRITES.goblinCook);
    const cookWorkImg =
      this.assets.getReady(CORE_SPRITES.goblinCookWork) ?? cookIdleImg;
    const waiterIdleImg = this.assets.getReady(CORE_SPRITES.goblinWaiter);
    const waiterWalkImg =
      this.assets.getReady(CORE_SPRITES.goblinWaiterWalk) ?? waiterIdleImg;
    const plateImg = this.assets.getReady(CORE_SPRITES.carriedPlate);

    // Goblin Sous-Chefs stand beside the Campfire Cauldron stirring the pot (enlarged 98px + 2-frame lively stir)
    for (let i = 0; i < kitchen.goblinCookCount; i += 1) {
      const stir = kitchen.isCooking ? Math.sin(elapsedSec * 11 + i) * 5 : 0;
      const x = 606 + i * 196 + stir * 0.5;
      const baseY = 556;
      const squashY = 1 + Math.sin(elapsedSec * 7 + i) * 0.03;
      const footY = baseY + 24;
      const useWorkFrame = kitchen.isCooking
        ? Math.floor(elapsedSec * 5.2 + i) % 2 === 0
        : Math.floor(elapsedSec * 1.4 + i) % 3 === 0;
      const cookImg = useWorkFrame ? cookWorkImg : cookIdleImg;
      const cookSize = 98;
      ctx.save();
      this.drawSoftContactShadow(ctx, x, footY - 1, 24, 6.2, 0.44);
      if (cookImg) {
        ctx.translate(x, footY);
        ctx.scale(2 - squashY, squashY);
        ctx.drawImage(cookImg, -cookSize / 2, -cookSize * 0.957, cookSize, cookSize);
      } else {
        this.drawMiniAssistantFallback(ctx, x, baseY, '👨‍🍳');
      }
      ctx.restore();
    }

    // Goblin Waiters walk a real Prep Table -> Ramen Cart service loop (enlarged 98px + 2-frame stride + dish toss!)
    const waiterList = kitchen.waiters ?? [];
    const waiterCount = Math.max(kitchen.goblinServerCount, waiterList.length);
    for (let i = 0; i < waiterCount; i += 1) {
      const actor = waiterList[i];
      const x = actor ? actor.x : 342 + i * 28;
      const baseY = actor ? actor.y : 586 + i * 14;
      const facing = actor ? actor.facing : 1;
      const isMoving = actor ? actor.isMoving : false;
      const phase = actor ? actor.phase : 'idle';
      const walkCycle = actor ? actor.walkCycleSec : elapsedSec;
      const carryingDishId = actor?.carryingDishId ?? null;
      const carryingSeasoned = actor?.carryingSeasoned ?? false;
      const tossTimer = actor?.tossTimerSec ?? 0;
      const isTossing = tossTimer > 0;
      const tossArc = isTossing ? Math.sin((1 - tossTimer / 0.34) * Math.PI) : 0;

      const strideWave = isMoving ? Math.sin(walkCycle * 11.5) : 0;
      const hop = isTossing
        ? tossArc * 11
        : isMoving
          ? Math.abs(strideWave) * 4.5
          : phase === 'delivering'
            ? 2.6 + Math.sin(elapsedSec * 14) * 1.6
            : Math.sin(elapsedSec * 3.2 + i) * 0.8;
      const tiltRad = isTossing
        ? 0.14 * tossArc
        : isMoving
          ? strideWave * 0.06 + 0.045
          : phase === 'delivering'
            ? 0.07
            : 0;
      const useWalkFrame =
        isTossing || (isMoving && Math.floor(walkCycle * 6.5) % 2 === 0);
      const waiterImg = useWalkFrame ? waiterWalkImg : waiterIdleImg;
      const waiterSize = 98;
      const footY = baseY + 24;

      ctx.save();
      this.drawSoftContactShadow(ctx, x, footY - 1, Math.max(14, 24 - hop * 0.5), 6.0, 0.44);
      if (waiterImg) {
        ctx.translate(x, footY - hop);
        ctx.scale(facing, 1);
        ctx.rotate(tiltRad);
        ctx.drawImage(waiterImg, -waiterSize / 2, -waiterSize * 0.855, waiterSize, waiterSize);

        // When carrying a hot dish to the Ramen Cart, render the plated dish perched over the silver platter!
        if (carryingDishId && !isTossing && (phase === 'to_cart' || phase === 'delivering')) {
          const dishImg = this.assets.getReady(getDishSpriteUrl(carryingDishId));
          const trayX = 27;
          const trayY = phase === 'delivering' ? -54 : -49;

          if (carryingSeasoned) {
            const spiceGlow = this.getGlowSprite('192,132,252');
            if (spiceGlow) {
              ctx.save();
              ctx.globalAlpha = 0.55 + 0.18 * Math.sin(elapsedSec * 10);
              ctx.drawImage(spiceGlow, trayX - 24, trayY - 24, 48, 48);
              ctx.restore();
            }
          }

          if (plateImg) {
            ctx.drawImage(plateImg, trayX - 19, trayY - 2, 38, 17);
          }

          if (dishImg) {
            ctx.drawImage(dishImg, trayX - 17, trayY - 19, 34, 34);
          } else {
            ctx.font = '20px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🍲', trayX, trayY - 2);
          }

          // Tiny curling hot steam wisp above the delivered dish
          const steamT = (elapsedSec * 2.1 + i * 0.4) % 1;
          ctx.save();
          ctx.globalAlpha = (1 - steamT) * 0.68;
          ctx.fillStyle = carryingSeasoned ? '#e9d5ff' : '#fffbeb';
          ctx.beginPath();
          ctx.arc(
            trayX + Math.sin(elapsedSec * 6 + i) * 3.5,
            trayY - 16 - steamT * 16,
            2.6 + steamT * 2.4,
            0,
            Math.PI * 2,
          );
          ctx.fill();
          ctx.restore();
        }
      } else {
        this.drawMiniAssistantFallback(ctx, x, baseY - hop, '🍽️');
      }
      ctx.restore();
    }
  }

  private drawMiniAssistantFallback(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    badge: string,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(badge, x, y + 1);
    ctx.restore();
  }

  private drawKitchenHints(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6);

    if (kitchen.hasAlternativeCookableRecipe && !kitchen.isCooking) {
      const book = obstacles.find((o) => o.id === 'station_recipe_book');
      if (book) {
        const bx = book.x + book.width / 2;
        const by = book.y - 16 - pulse * 3;
        ctx.save();
        ctx.fillStyle = '#fef3c7';
        this.fillRoundedRect(ctx, bx - 46, by - 11, 92, 22, 7);
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 2.2;
        this.strokeRoundedRect(ctx, bx - 46, by - 11, 92, 22, 7);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#4c1d95';
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.fillText('📖 可切其他菜', bx, by);
        ctx.restore();
      }
    }

    if (kitchen.claimableQuestCount > 0) {
      const board = obstacles.find((o) => o.id === 'station_quest_board');
      if (board) {
        const qx = board.x + board.width - 8;
        const qy = board.y + 8 - pulse * 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(qx, qy, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fffbeb';
        ctx.font = '800 11px ui-monospace, monospace';
        ctx.fillText(String(kitchen.claimableQuestCount), qx, qy + 0.5);
        ctx.restore();
      }
    }

    const seasoning = obstacles.find((o) => o.id === 'station_seasoning');
    if (seasoning) {
      const sx = seasoning.x + seasoning.width / 2;
      const canSeasonNow =
        kitchen.seasoningUnlocked &&
        kitchen.seasoningBags > 0 &&
        kitchen.totalCookedDishes > kitchen.seasonedDishCount;
      const sy = seasoning.y - 14 - (canSeasonNow ? pulse * 3 : 0);
      const spiceMult = kitchen.seasoningMult ?? 3;
      const label = kitchen.seasoningUnlocked
        ? `🌶️ ×${kitchen.seasoningBags} · ${spiceMult}×售价`
        : '🔒 炉灶左侧解锁';
      ctx.save();
      ctx.font = '800 10.5px system-ui, -apple-system, sans-serif';
      const tw = Math.max(96, ctx.measureText(label).width + 16);
      ctx.fillStyle = kitchen.seasoningUnlocked
        ? canSeasonNow
          ? '#fef08a'
          : '#fef3c7'
        : '#e7e5e4';
      this.fillRoundedRect(ctx, sx - tw / 2, sy - 11, tw, 22, 7);
      ctx.strokeStyle = canSeasonNow
        ? '#ea580c'
        : kitchen.seasoningUnlocked
          ? '#b45309'
          : '#57534e';
      ctx.lineWidth = 2.2;
      this.strokeRoundedRect(ctx, sx - tw / 2, sy - 11, tw, 22, 7);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = kitchen.seasoningUnlocked ? '#78350f' : '#57534e';
      ctx.fillText(label, sx, sy);
      ctx.restore();
    }
  }

  private drawObstacles(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
    for (const obs of obstacles) {
      const stationUrl = getStationSpriteUrl(obs.id);
      const stationImg = stationUrl ? this.assets.getReady(stationUrl) : null;

      if (stationImg) {
        const isLockedSeasoning =
          obs.id === 'station_seasoning' && !seasoningUnlocked;
        ctx.save();
        if (isLockedSeasoning) {
          ctx.globalAlpha = 0.56;
        }

        // Compute exact sprite placement FIRST so contact shadows wrap tightly around true wheels/legs
        const boxW = obs.width + 14;
        const boxH = obs.height + 16;
        const { w: natW, h: natH } = getImageNaturalSize(stationImg, boxW, boxH);
        const scale = Math.min(boxW / natW, boxH / natH);
        const drawW = natW * scale;
        const drawH = natH * scale;
        const drawX = obs.x + (obs.width - drawW) / 2;
        const drawY = obs.y + obs.height - drawH + 10;
        const baseCx = drawX + drawW / 2;

        // Per-station pixel-accurate soft feathered contact shadows (zero floating dark puddles!)
        if (obs.id === 'station_serving_counter') {
          const contactY = drawY + drawH * 0.974;
          // Soft ambient shade beneath cart bed + crisp contact shadows directly under left leg (0.21) & right wheel (0.79)
          this.drawSoftContactShadow(ctx, baseCx, contactY - 3, drawW * 0.42, 7.5, 0.22);
          this.drawSoftContactShadow(ctx, drawX + drawW * 0.21, contactY - 1, 18, 5.2, 0.48);
          this.drawSoftContactShadow(ctx, drawX + drawW * 0.79, contactY - 1, 32, 6.8, 0.52);
        } else if (obs.id === 'station_skill_stove') {
          const contactY = drawY + drawH * 0.962;
          // Two wide workbench legs at 0.14 and 0.87 with light ambient under-table shade
          this.drawSoftContactShadow(ctx, baseCx, contactY - 3, drawW * 0.44, 6.5, 0.2);
          this.drawSoftContactShadow(ctx, drawX + drawW * 0.14, contactY - 1, 17, 4.8, 0.46);
          this.drawSoftContactShadow(ctx, drawX + drawW * 0.87, contactY - 1, 17, 4.8, 0.46);
        } else if (obs.id === 'station_seasoning') {
          const contactY = drawY + drawH * 0.977;
          // 3/4 isometric spice table: gentle shadow tucked slightly higher across all 4 table feet
          this.drawSoftContactShadow(ctx, baseCx, contactY - 6, drawW * 0.4, 7.5, 0.34);
          this.drawSoftContactShadow(ctx, drawX + drawW * 0.38, contactY - 2, 16, 4.5, 0.42);
        } else if (obs.id === 'station_recipe_book') {
          const contactY = drawY + drawH * 0.978;
          // Three-legged lectern stand
          this.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.35, 6.8, 0.38);
        } else if (obs.id === 'station_cauldron') {
          const contactY = drawY + drawH * 0.979;
          this.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.42, 9, 0.44);
          // Warm campfire light pooling on the stone flagstones via cached glow sprite
          const fireGlow = this.getGlowSprite('251,146,60');
          if (fireGlow) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.drawImage(
              fireGlow,
              baseCx - drawW * 0.62,
              contactY - 22,
              drawW * 1.24,
              40,
            );
            ctx.restore();
          }
        } else {
          const contactY = drawY + drawH * 0.975;
          this.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.38, 7, 0.32);
        }

        ctx.drawImage(stationImg, drawX, drawY, drawW, drawH);

        // Cozy warm lantern halo over the Red-Roof Food Cart's hanging brass lamp
        if (obs.id === 'station_serving_counter') {
          const lanternGlow = this.getGlowSprite('251,191,36');
          if (lanternGlow) {
            ctx.save();
            ctx.globalAlpha = 0.34;
            const lx = drawX + drawW * 0.1;
            const ly = drawY + drawH * 0.51;
            ctx.drawImage(lanternGlow, lx - 36, ly - 36, 72, 72);
            ctx.restore();
          }
        }

        // Sleek dark dungeon signboard pill neatly tucked below each station
        if (obs.labelZh) {
          ctx.globalAlpha = 0.92;
          const cx = obs.x + obs.width / 2;
          const py =
            obs.id === 'station_serving_counter'
              ? obs.y - 10
              : obs.y + obs.height + 12;
          ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
          const tw = Math.max(66, ctx.measureText(obs.labelZh).width + 16);
          ctx.fillStyle = isLockedSeasoning
            ? 'rgba(42, 37, 44, 0.85)'
            : 'rgba(30, 22, 26, 0.86)';
          this.fillRoundedRect(ctx, cx - tw / 2, py - 9.5, tw, 19, 6);
          ctx.strokeStyle = isLockedSeasoning ? '#57534e' : '#784826';
          ctx.lineWidth = 1.8;
          this.strokeRoundedRect(ctx, cx - tw / 2, py - 9.5, tw, 19, 6);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isLockedSeasoning ? '#a8a29e' : '#fde68a';
          ctx.fillText(obs.labelZh, cx, py);
        }
        ctx.restore();
        continue;
      }

      // Hand-drawn biome obstacle prop sprite (with soft grounded elliptical contact shadow)
      const obstacleSprite = biomeId
        ? this.assets.getReady(getBiomeObstacleSpriteUrl(biomeId))
        : null;
      if (obstacleSprite) {
        const { x, y, width: w, height: h } = obs;
        if (!this.isInView(x + w / 2, y + h / 2, Math.max(w, h) + 40)) continue;
        ctx.save();
        // Grounded soft contact shadow
        ctx.fillStyle = 'rgba(14, 9, 10, 0.46)';
        ctx.beginPath();
        ctx.ellipse(
          x + w / 2,
          y + h - 4,
          w * 0.56,
          Math.max(10, h * 0.24),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        const { w: natW, h: natH } = getImageNaturalSize(obstacleSprite, 256, 256);
        if (w > h * 1.45) {
          // Wide Layer-2 horizontal baffle: draw 2 side-by-side pillars cleanly spanning the baffle width
          const count = 2;
          const cellW = w / count;
          const fitH = h * 1.42;
          const scale = Math.min((cellW * 1.25) / natW, fitH / natH);
          const drawW = natW * scale;
          const drawH = natH * scale;
          for (let k = 0; k < count; k += 1) {
            const cx = x + cellW * (k + 0.5);
            ctx.drawImage(
              obstacleSprite,
              cx - drawW / 2,
              y + h - drawH + 4,
              drawW,
              drawH,
            );
          }
        } else {
          const boxW = w * 1.34;
          const boxH = h * 1.38;
          const scale = Math.min(boxW / natW, boxH / natH);
          const drawW = natW * scale;
          const drawH = natH * scale;
          ctx.drawImage(
            obstacleSprite,
            x + (w - drawW) / 2,
            y + h - drawH + 4,
            drawW,
            drawH,
          );
        }
        ctx.restore();
        continue;
      }

      // Fallback hand-inked 3D biome-themed obstacle pillar while sprite preloads
      drawFallbackObstaclePillar(ctx, biomeId ?? 'fungal_foyer', obs.x, obs.y, obs.width, obs.height);
    }
  }

  private drawFlyingIngredients(
    ctx: CanvasRenderingContext2D,
    flyingIngredients: readonly FlyingIngredientArc[],
    elapsedSec: number,
  ): void {
    for (const item of flyingIngredients) {
      if (item.delaySec > 0) continue;
      const t = Math.max(0, Math.min(1, item.elapsedSec / item.durationSec));
      const x = item.startX + (item.targetX - item.startX) * t;
      const linearY = item.startY + (item.targetY - item.startY) * t;
      const arcHeight = Math.sin(t * Math.PI) * 76;
      const y = linearY - arcHeight;
      // Plunge into the bubbling stew at the end of the arc
      const scale = t > 0.78 ? 1 - ((t - 0.78) / 0.22) * 0.45 : 0.8 + Math.sin(t * Math.PI) * 0.35;
      const spin = t * Math.PI * 2.2;
      const ing = INGREDIENTS_BY_ID.get(item.ingredientId);
      const ingImg = this.assets.getReady(getIngredientSpriteUrl(item.ingredientId));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      ctx.scale(scale, scale);

      // Warm golden motion sparkle ring
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 20);
      ctx.beginPath();
      ctx.arc(0, 0, 14 + pulse * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
      ctx.fill();

      if (ingImg) {
        ctx.drawImage(ingImg, -15, -15, 30, 30);
      } else {
        ctx.font = '20px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ing?.visual.icon ?? '🍄', 0, 0);
      }
      ctx.restore();
    }
  }

  private drawFlyingDishes(
    ctx: CanvasRenderingContext2D,
    flyingDishes: readonly FlyingDishArc[],
    elapsedSec: number,
  ): void {
    const plateImg = this.assets.getReady(CORE_SPRITES.carriedPlate);
    for (const dish of flyingDishes) {
      const t = Math.max(0, Math.min(1, dish.elapsedSec / dish.durationSec));
      const x = dish.startX + (dish.targetX - dish.startX) * t;
      const linearY = dish.startY + (dish.targetY - dish.startY) * t;
      const arcHeight = Math.sin(t * Math.PI) * 58;
      const y = linearY - arcHeight;
      const scale = 0.92 + Math.sin(t * Math.PI) * 0.22;
      const spin = (t - 0.5) * 0.34;
      const recipe = RECIPES_BY_ID.get(dish.recipeId);
      const dishImg = this.assets.getReady(getDishSpriteUrl(dish.recipeId));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      ctx.scale(scale, scale);

      if (dish.seasoned || dish.featured) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 22);
        ctx.beginPath();
        ctx.arc(0, 0, 26 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = dish.seasoned
          ? 'rgba(250, 204, 21, 0.38)'
          : 'rgba(251, 146, 60, 0.34)';
        ctx.fill();
      }

      if (plateImg) {
        ctx.drawImage(plateImg, -23, -1, 46, 20);
      }

      if (dishImg) {
        ctx.drawImage(dishImg, -19, -22, 38, 38);
      } else {
        ctx.font = '26px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(recipe?.visual.icon ?? '🍲', 0, -2);
      }
      ctx.restore();
    }
  }

  private drawRoomExitDoors(
    ctx: CanvasRenderingContext2D,
    exits: readonly RoomExitDoor[],
    doorsLocked: boolean,
    sealedRoomIds: readonly string[],
    roomLockRemainingEnemies: number,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.8);
    const bounce = Math.sin(elapsedSec * 6.0) * 4.5;
    const sealedSet = new Set(sealedRoomIds);

    for (const door of exits) {
      const cx = door.x + door.width / 2;
      const cy = door.y + door.height / 2;
      const isSealed = sealedSet.has(door.targetRoomId);
      const isLocked = !isSealed && doorsLocked;
      const isHorizontal =
        door.direction === 'north' || door.direction === 'south';

      const spriteUrl = isSealed
        ? CORE_SPRITES.doorSealedStone
        : isLocked
          ? CORE_SPRITES.doorLockedBars
          : door.targetKind === 'treasure'
            ? CORE_SPRITES.doorOpenTreasure
            : door.targetKind === 'curio'
              ? CORE_SPRITES.doorOpenCurio
              : door.targetKind === 'lair'
                ? CORE_SPRITES.doorOpenLair
                : CORE_SPRITES.doorReturnHub;
      const doorImg = this.assets.getReady(spriteUrl);

      const glowColor = isSealed
        ? 'rgba(120, 113, 108, 0.16)'
        : isLocked
          ? 'rgba(239, 68, 68, 0.42)'
          : door.targetKind === 'treasure'
            ? 'rgba(250, 204, 21, 0.48)'
            : door.targetKind === 'curio'
              ? 'rgba(56, 189, 248, 0.48)'
              : door.targetKind === 'lair'
                ? 'rgba(251, 113, 133, 0.48)'
                : 'rgba(251, 191, 36, 0.44)';
      const borderColor = isSealed
        ? '#a8a29e'
        : isLocked
          ? '#f87171'
          : door.targetKind === 'treasure'
            ? '#fde047'
            : door.targetKind === 'curio'
              ? '#7dd3fc'
              : door.targetKind === 'lair'
                ? '#fda4af'
                : '#fcd34d';

      ctx.save();

      // 1) Beckoning light spill onto dungeon cobblestones (omitted when sealed)
      if (!isSealed) {
        const grad = ctx.createRadialGradient(
          cx,
          cy,
          10,
          cx,
          cy,
          isHorizontal ? door.width * 0.85 : door.height * 0.85,
        );
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          isHorizontal
            ? door.width * 0.78 + pulse * 8
            : door.width * 1.25 + pulse * 6,
          isHorizontal
            ? door.height * 1.25 + pulse * 6
            : door.height * 0.78 + pulse * 8,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // 2) Render bespoke hand-painted cel-shaded WebP archway sprite anchored on the wall
      if (doorImg) {
        ctx.save();
        if (isSealed) {
          ctx.globalAlpha = 0.82;
        }
        if (door.direction === 'north') {
          const drawW = 112;
          const drawH = 128;
          ctx.drawImage(
            doorImg,
            cx - drawW / 2,
            door.y + door.height - drawH + 10,
            drawW,
            drawH,
          );
        } else if (door.direction === 'south') {
          const drawW = 110;
          const drawH = 114;
          ctx.drawImage(
            doorImg,
            cx - drawW / 2,
            door.y - 42,
            drawW,
            drawH,
          );
        } else if (door.direction === 'west') {
          const drawW = 94;
          const drawH = 112;
          // Source archway faces right (inward from left/west wall)
          ctx.drawImage(
            doorImg,
            door.x - 36,
            cy - drawH / 2 - 8,
            drawW,
            drawH,
          );
        } else {
          const drawW = 94;
          const drawH = 112;
          // Mirror horizontally so right/east-wall archways face left (inward into the room)
          const drawX = door.x + door.width - drawW + 36;
          const drawY = cy - drawH / 2 - 8;
          ctx.translate(drawX + drawW / 2, drawY + drawH / 2);
          ctx.scale(-1, 1);
          ctx.drawImage(doorImg, -drawW / 2, -drawH / 2, drawW, drawH);
        }
        ctx.restore();
      } else {
        // Fallback geometric doorway if sprite is still loading
        ctx.fillStyle = isSealed ? '#44403c' : isLocked ? '#3b1518' : '#2a1810';
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(door.x, door.y, door.width, door.height, 8);
        ctx.fill();
        ctx.stroke();
      }

      // 3) Bold, crisp 15px high-contrast signboard plaque
      let badgeX = cx;
      let badgeY = cy;
      let arrowChar = '▲';
      const activeBounce = isSealed ? 0 : bounce * 0.45;
      if (door.direction === 'north') {
        badgeY = door.y - 84 - activeBounce;
        arrowChar = '▲';
      } else if (door.direction === 'south') {
        badgeY = door.y - 46 - activeBounce;
        arrowChar = '▼';
      } else if (door.direction === 'west') {
        badgeX = door.x + door.width + 64 + activeBounce;
        badgeY = cy - 4;
        arrowChar = '◀';
      } else {
        badgeX = door.x - 64 - activeBounce;
        badgeY = cy - 4;
        arrowChar = '▶';
      }

      const labelText = isSealed
        ? '✓ 已探索'
        : isLocked
          ? roomLockRemainingEnemies > 0
            ? `🔒 击败余敌 (${roomLockRemainingEnemies})`
            : '🔒 激战中'
          : `${door.icon} ${door.labelZh} ${arrowChar}`;

      ctx.font = '900 15px "Noto Sans SC", system-ui, sans-serif';
      const textW = ctx.measureText(labelText).width;
      const pillW = Math.max(96, textW + 24);
      const pillH = 29;
      ctx.fillStyle = isSealed
        ? 'rgba(28, 25, 23, 0.78)'
        : isLocked
          ? 'rgba(69, 10, 10, 0.92)'
          : 'rgba(24, 13, 8, 0.92)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = isSealed ? 1.5 : 2.4;
      ctx.beginPath();
      ctx.roundRect(
        badgeX - pillW / 2,
        badgeY - pillH / 2,
        pillW,
        pillH,
        14,
      );
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSealed ? '#d6d3d1' : isLocked ? '#fecaca' : '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, badgeX, badgeY + 0.5);

      ctx.restore();
    }
  }

  private drawDescentPortal(
    ctx: CanvasRenderingContext2D,
    portal: LayerPortalEntity,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);
    const portalImg = this.assets.getReady(CORE_SPRITES.portalDescent);
    const graceActive = (portal.spawnGraceSec ?? 0) > 0;
    const channelRatio =
      (portal.channelRequiredSec ?? 0.45) > 0
        ? Math.max(
            0,
            Math.min(
              1,
              (portal.channelSec ?? 0) / (portal.channelRequiredSec ?? 0.45),
            ),
          )
        : 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius + 14 + pulse * 6, 0, Math.PI * 2);
    ctx.fillStyle = graceActive
      ? 'rgba(148, 163, 184, 0.24)'
      : 'rgba(56, 189, 248, 0.28)';
    ctx.fill();

    // Crisp outer rotating dashed arcane halo so the larger portal pops unmistakably on any floor
    ctx.save();
    ctx.translate(portal.x, portal.y);
    ctx.rotate(-elapsedSec * 0.75);
    ctx.beginPath();
    ctx.arc(0, 0, portal.radius + 10 + pulse * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = graceActive
      ? 'rgba(148, 163, 184, 0.65)'
      : 'rgba(125, 211, 252, 0.82)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (portalImg) {
      ctx.save();
      ctx.translate(portal.x, portal.y);
      ctx.rotate(elapsedSec * (channelRatio > 0 ? 2.4 : 0.9));
      if (graceActive) {
        ctx.globalAlpha = 0.72;
      }
      const sz = (portal.radius + 14) * 2;
      ctx.drawImage(portalImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, portal.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.strokeStyle = graceActive ? '#94a3b8' : '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Anti-accidental channel progress ring around the portal
    if (channelRatio > 0.01) {
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, portal.radius + 15, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        portal.x,
        portal.y,
        portal.radius + 15,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * channelRatio,
      );
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    const labelText = graceActive
      ? '传送门展开中…'
      : channelRatio > 0.01
        ? `传送中 ${Math.round(channelRatio * 100)}%`
        : `站定进入第 ${portal.targetLayer} 层`;
    ctx.fillStyle = '#f8eed6';
    this.fillRoundedRect(ctx, portal.x - 68, portal.y - portal.radius - 36, 136, 24, 8);
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2.4;
    this.strokeRoundedRect(ctx, portal.x - 68, portal.y - portal.radius - 36, 136, 24, 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = channelRatio > 0.01 ? '#b45309' : '#1e3a8a';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(labelText, portal.x, portal.y - portal.radius - 24);
    ctx.restore();
  }

  private drawChests(
    ctx: CanvasRenderingContext2D,
    chests: readonly DungeonChestEntity[],
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6);
    for (const chest of chests) {
      const r = chest.radius;
      if (!this.isInView(chest.x, chest.y, r + 60)) continue;
      const isCrackedBig =
        !chest.opened &&
        chest.isBigChest &&
        chest.maxHp > 0 &&
        chest.hp <= chest.maxHp * 0.55;
      const spriteUrl = chest.opened
        ? CORE_SPRITES.chestGreenOpen
        : isCrackedBig
          ? CORE_SPRITES.chestBigCracked
          : chest.isBigChest
            ? CORE_SPRITES.chestBig
            : CORE_SPRITES.chestGreen;
      const img =
        this.assets.getReady(spriteUrl) ??
        (isCrackedBig ? this.assets.getReady(CORE_SPRITES.chestBig) : null);

      ctx.save();
      if (chest.opened) {
        ctx.globalAlpha = 0.65;
      } else if (chest.isBigChest) {
        ctx.beginPath();
        ctx.arc(chest.x, chest.y, r + 14 + pulse * (isCrackedBig ? 9 : 6), 0, Math.PI * 2);
        ctx.fillStyle = isCrackedBig
          ? 'rgba(253, 224, 71, 0.42)'
          : 'rgba(250, 204, 21, 0.32)';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = isCrackedBig ? 3.2 : 2.5;
        ctx.stroke();
      }

      if (img) {
        const sz = chest.isBigChest ? r * 2.8 : r * 2.5;
        const isHit = chest.hitFlashTimerSec > 0;
        const trembleX = isCrackedBig ? Math.sin(elapsedSec * 42) * 1.4 : 0;
        ctx.save();
        ctx.translate(chest.x + trembleX, chest.y);
        if (isHit) {
          ctx.scale(1.09, 0.91);
        }
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        if (isHit) {
          const sil = this.assets.getWhiteSilhouette(spriteUrl);
          if (sil) {
            ctx.globalAlpha = 0.78;
            ctx.drawImage(sil, -sz / 2, -sz / 2, sz, sz);
          }
        }
        ctx.restore();
      } else {
        const w = r * 1.9;
        const h = r * 1.45;
        ctx.fillStyle =
          chest.hitFlashTimerSec > 0
            ? '#ffffff'
            : chest.isBigChest
              ? '#ca8a04'
              : '#78350f';
        this.fillRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 3;
        this.strokeRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
      }

      if (!chest.opened && chest.isBigChest) {
        // Golden banner label + destructible Big Chest HP bar
        ctx.fillStyle = '#fef3c7';
        this.fillRoundedRect(ctx, chest.x - 54, chest.y - r - 44, 108, 20, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2.2;
        this.strokeRoundedRect(ctx, chest.x - 54, chest.y - r - 44, 108, 20, 7);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#92400e';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.fillText('⚔️ 击破大宝箱', chest.x, chest.y - r - 34);

        const barW = 92;
        const barH = 10;
        const bx = chest.x - barW / 2;
        const by = chest.y - r - 19;
        const hpRatio =
          chest.maxHp > 0 ? Math.max(0, Math.min(1, chest.hp / chest.maxHp)) : 0;
        ctx.fillStyle = '#1b1416';
        this.fillRoundedRect(ctx, bx - 2, by - 2, barW + 4, barH + 4, 4);
        ctx.fillStyle = '#f59e0b';
        this.fillRoundedRect(ctx, bx, by, Math.max(2, barW * hpRatio), barH, 3);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`${Math.ceil(chest.hp)}/${chest.maxHp}`, chest.x, by + barH / 2 + 0.5);
      } else if (!chest.opened && !chest.isBigChest && chest.hp < chest.maxHp) {
        // Destructible Green Gem chest mini HP bar when chipped
        const barW = 48;
        const barH = 6;
        const bx = chest.x - barW / 2;
        const by = chest.y - r - 14;
        const hpRatio =
          chest.maxHp > 0 ? Math.max(0, Math.min(1, chest.hp / chest.maxHp)) : 0;
        ctx.fillStyle = '#1b1416';
        this.fillRoundedRect(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 3);
        ctx.fillStyle = '#4ade80';
        this.fillRoundedRect(ctx, bx, by, Math.max(2, barW * hpRatio), barH, 2);
      }
      ctx.restore();
    }
  }

  private drawScrolls(
    ctx: CanvasRenderingContext2D,
    scrolls: readonly RecipeScrollEntity[],
    elapsedSec: number,
  ): void {
    const img = this.assets.getReady(CORE_SPRITES.recipeScroll);
    for (const scroll of scrolls) {
      if (scroll.collected) continue;
      const bob = Math.sin(elapsedSec * 5 + scroll.x * 0.04) * 4;
      const y = scroll.y + bob;
      ctx.save();

      ctx.beginPath();
      ctx.arc(scroll.x, y, scroll.radius + 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196, 181, 253, 0.32)';
      ctx.fill();

      if (img) {
        const sz = scroll.radius * 2.5;
        ctx.drawImage(img, scroll.x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText('📜', scroll.x, y + 1);
      }
      ctx.restore();
    }
  }

  /** Renders independent collectible purple Seasoning Bags scattered on the dungeon floor. */
  private drawSeasoningBags(
    ctx: CanvasRenderingContext2D,
    bags: readonly SeasoningBagPickupEntity[],
    elapsedSec: number,
  ): void {
    const img = this.assets.getReady(CORE_SPRITES.spiceBag);
    for (const bag of bags) {
      if (bag.collected) continue;
      if (!this.isInView(bag.x, bag.y, 48)) continue;
      const bob = Math.sin(elapsedSec * 5.5 + bag.x * 0.05) * 3.5;
      const y = bag.y + bob;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7 + bag.y * 0.03);
      ctx.save();

      // Ground contact shadow
      ctx.beginPath();
      ctx.ellipse(bag.x, bag.y + 11, 13, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 10, 18, 0.45)';
      ctx.fill();

      // Soft pulsing violet spice aura
      ctx.beginPath();
      ctx.arc(bag.x, y, bag.radius + 6 + pulse * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (img) {
        const sz = bag.radius * 2.35;
        ctx.drawImage(img, bag.x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText('🌶️', bag.x, y + 1);
      }
      ctx.restore();
    }
  }

  private drawCauldronOverlay(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cauldron = obstacles.find((o) => o.id === 'station_cauldron');
    if (!cauldron) return;

    const displayId = kitchen.cookingRecipeId ?? kitchen.activeRecipeId;
    const recipe = RECIPES_BY_ID.get(displayId);
    const dishImg = recipe ? this.assets.getReady(getDishSpriteUrl(recipe.id)) : null;
    const cx = cauldron.x + cauldron.width / 2;

    ctx.save();

    // 1) Render active dish emblem inside the cauldron's front iron plaque (matches steam_kitchen.jpg!)
    if (dishImg) {
      ctx.drawImage(dishImg, cx - 18, cauldron.y + 78, 36, 36);
    }

    // 2) Boiling progress bar across base of cauldron
    if (kitchen.isCooking) {
      const barW = cauldron.width - 28;
      const barH = 11;
      const bx = cx - barW / 2;
      const by = cauldron.y + cauldron.height - 20;
      ctx.fillStyle = '#1b1416';
      this.fillRoundedRect(ctx, bx, by, barW, barH, 5);
      ctx.fillStyle = '#f59e0b';
      this.fillRoundedRect(
        ctx,
        bx + 2,
        by + 2,
        Math.max(4, (barW - 4) * kitchen.progressRatio),
        barH - 4,
        3,
      );
    }

    // 3) Official crisp white floating Speech-Bubble Ingredient Indicator above the boiling water!
    const bob = Math.sin(elapsedSec * 4) * 2.5;
    const bubbleY = cauldron.y - 24 + bob;
    const primaryReq = recipe?.ingredients[0];
    const reqImg = primaryReq
      ? this.assets.getReady(getIngredientSpriteUrl(primaryReq.ingredientId))
      : null;
    const ownedQty = primaryReq
      ? (kitchen.inventory[primaryReq.ingredientId] ?? 0)
      : 0;
    const bubbleW = 64;
    const bubbleH = 54;

    ctx.fillStyle = '#f8f4ea';
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 3;
    this.fillRoundedRect(
      ctx,
      cx - bubbleW / 2,
      bubbleY - bubbleH / 2,
      bubbleW,
      bubbleH,
      10,
    );
    this.strokeRoundedRect(
      ctx,
      cx - bubbleW / 2,
      bubbleY - bubbleH / 2,
      bubbleW,
      bubbleH,
      10,
    );
    // Speech bubble tail triangle pointing down into pot
    ctx.beginPath();
    ctx.moveTo(cx - 8, bubbleY + bubbleH / 2 - 1);
    ctx.lineTo(cx, bubbleY + bubbleH / 2 + 10);
    ctx.lineTo(cx + 8, bubbleY + bubbleH / 2 - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cover internal stroke line at tail join
    ctx.fillRect(cx - 7, bubbleY + bubbleH / 2 - 3, 14, 4);

    if (reqImg) {
      ctx.drawImage(reqImg, cx - 18, bubbleY - 22, 34, 34);
    } else if (dishImg) {
      ctx.drawImage(dishImg, cx - 18, bubbleY - 22, 34, 34);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '800 12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = kitchen.canAffordActiveRecipe ? '#15803d' : '#b91c1c';
    ctx.fillText(
      primaryReq ? `${ownedQty}/${primaryReq.quantity}` : '0',
      cx + bubbleW / 2 - 6,
      bubbleY + 17,
    );
    ctx.restore();
  }

  private drawGoblinCustomers(
    ctx: CanvasRenderingContext2D,
    customers: readonly GoblinCustomer[],
    departing: readonly DepartingGoblin[],
    elapsedSec: number,
  ): void {
    const goblinIdleImg = this.assets.getReady(CORE_SPRITES.goblinCustomer);
    const goblinWalkImg =
      this.assets.getReady(CORE_SPRITES.goblinCustomerWalk) ?? goblinIdleImg;
    const regularVariants = [
      { idle: goblinIdleImg, walk: goblinWalkImg },
      {
        idle: this.assets.getReady(CORE_SPRITES.goblinCustomerV2) ?? goblinIdleImg,
        walk:
          this.assets.getReady(CORE_SPRITES.goblinCustomerV2Walk) ??
          this.assets.getReady(CORE_SPRITES.goblinCustomerV2) ??
          goblinWalkImg,
      },
      {
        idle: this.assets.getReady(CORE_SPRITES.goblinCustomerV3) ?? goblinIdleImg,
        walk:
          this.assets.getReady(CORE_SPRITES.goblinCustomerV3Walk) ??
          this.assets.getReady(CORE_SPRITES.goblinCustomerV3) ??
          goblinWalkImg,
      },
      {
        idle: this.assets.getReady(CORE_SPRITES.goblinCustomerV4) ?? goblinIdleImg,
        walk:
          this.assets.getReady(CORE_SPRITES.goblinCustomerV4Walk) ??
          this.assets.getReady(CORE_SPRITES.goblinCustomerV4) ??
          goblinWalkImg,
      },
    ];
    const vipIdleImg =
      this.assets.getReady(CORE_SPRITES.goblinVip) ?? goblinIdleImg;
    const vipWalkImg =
      this.assets.getReady(CORE_SPRITES.goblinVipWalk) ?? vipIdleImg;
    const plateImg = this.assets.getReady(CORE_SPRITES.carriedPlate);

    // Draw back-to-front by Y so enlarged 104px goblins overlap naturally in 2.5D perspective
    const sorted = [...customers].sort((a, b) => a.y - b.y);
    for (const goblin of sorted) {
      const isVip = Boolean(goblin.isVip);
      const idx = goblin.slotIndex;
      const variantIdx = ((goblin.variant ?? idx) % regularVariants.length + regularVariants.length) % regularVariants.length;
      const regSprites = regularVariants[variantIdx]!;
      const phase = idx * 1.47;
      const speed = isVip ? 5.6 : 4.2 + (idx % 3) * 0.65;
      const squash = 1 + Math.sin(elapsedSec * speed + phase) * (isVip ? 0.055 : 0.042);
      const scaleVar = isVip ? 1.06 : 0.94 + (idx % 3) * 0.055;
      const isMoving = Math.hypot(goblin.targetX - goblin.x, goblin.targetY - goblin.y) > 2;
      const flipX = isVip ? 1 : idx % 2 === 1 ? -1 : 1;
      const gx = goblin.x;
      const footY = goblin.y + 28;
      const goblinImg = isVip
        ? isMoving
          ? Math.floor(elapsedSec * 7) % 2 === 0
            ? vipWalkImg
            : vipIdleImg
          : Math.floor(elapsedSec * 2.2) % 3 === 0
            ? vipWalkImg
            : vipIdleImg
        : isMoving
          ? Math.floor(elapsedSec * 7) % 2 === 0
            ? regSprites.walk
            : regSprites.idle
          : Math.floor(elapsedSec * 2.4 + idx) % 3 === 0
            ? regSprites.walk
            : regSprites.idle;
      const custSize = isVip ? 112 : 104;

      ctx.save();
      // Soft feathered contact shadow tucked directly under the goblin's anchored shoes (7.0% bottom pad compensated)
      this.drawSoftContactShadow(
        ctx,
        gx + flipX * 3.0 * scaleVar,
        footY - 1,
        (isVip ? 28 : 24) * scaleVar,
        (isVip ? 7.2 : 6.0) * scaleVar,
        0.44,
      );

      // VIP warm golden floor aura ring
      if (isVip) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(
          gx,
          footY - 2,
          34 + pulse * 4,
          10.5 + pulse * 1.5,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = `rgba(250, 204, 21, ${(0.22 + pulse * 0.14).toFixed(2)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.72 + pulse * 0.25).toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      if (goblinImg) {
        const swayRad = isVip ? Math.sin(elapsedSec * 3.8) * 0.045 : 0;
        const vipHop = isVip && isMoving ? Math.abs(Math.sin(elapsedSec * 11)) * 5 : 0;
        ctx.translate(gx, footY - vipHop);
        ctx.rotate(swayRad);
        ctx.scale(flipX * scaleVar * (2 - squash), scaleVar * squash);
        ctx.drawImage(goblinImg, -custSize / 2, -custSize * 0.93, custSize, custSize);
      } else {
        ctx.beginPath();
        ctx.arc(gx, goblin.y, 25, 0, Math.PI * 2);
        ctx.fillStyle = isVip ? '#eab308' : '#7da657';
        ctx.fill();
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();

      // VIP floating golden star sparkles + crisp badge above crown
      if (isVip) {
        ctx.save();
        for (let s = 0; s < 3; s += 1) {
          const cycle = (elapsedSec * 0.85 + s * 0.33) % 1;
          const sx = gx + Math.sin(elapsedSec * 3.1 + s * 2.2) * 26;
          const sy = footY - 24 - cycle * 78;
          ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.9;
          ctx.fillStyle = s % 2 === 0 ? '#fef08a' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.8 - cycle * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        const tagY = footY - custSize * scaleVar - 8 + Math.sin(elapsedSec * 4.5) * 2.5;
        ctx.font = '900 11px system-ui, sans-serif';
        const tagText = '👑 VIP ×2';
        const tw = ctx.measureText(tagText).width + 14;
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(gx - tw / 2, tagY - 10, tw, 20, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, gx, tagY + 0.5);
        ctx.restore();
      }
    }

    for (const dep of departing) {
      const isVip = Boolean(dep.isVip);
      const depVarIdx = ((dep.variant ?? 0) % regularVariants.length + regularVariants.length) % regularVariants.length;
      const depReg = regularVariants[depVarIdx]!;
      const alpha = Math.max(0, Math.min(1, dep.remainingSec / 0.75));
      const dishImg = this.assets.getReady(getDishSpriteUrl(dep.recipeId));
      const isCatching = dep.catchTimerSec > 0;
      const catchT = isCatching
        ? 1 - dep.catchTimerSec / Math.max(0.01, dep.catchDurationSec)
        : 1;
      // Joyful catch hop arc + excited bowl toss during catch phase
      const hopY = isCatching
        ? Math.sin(catchT * Math.PI) * (isVip ? 21 : 15)
        : Math.abs(Math.sin(elapsedSec * (isVip ? 14 : 12))) * (isVip ? 5.2 : 3.6);
      const bowlArcY = isCatching ? Math.sin(catchT * Math.PI) * 20 : 0;
      const footY = dep.y + 28;
      const depImg = isVip
        ? isCatching || Math.floor(elapsedSec * 8) % 2 === 0
          ? vipWalkImg
          : vipIdleImg
        : !isCatching && Math.floor(elapsedSec * 8) % 2 === 0
          ? depReg.walk
          : depReg.idle;
      const depSize = isVip ? 108 : 98;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Soft feathered ground shadow shrinks subtly during joyful catch hop
      this.drawSoftContactShadow(
        ctx,
        dep.x + 2,
        footY - 1,
        Math.max(13, (isVip ? 26 : 23) - hopY * 0.38),
        5.8,
        0.4,
      );

      if (depImg) {
        ctx.drawImage(depImg, dep.x - depSize / 2, footY - hopY - depSize * 0.93, depSize, depSize);
      }
      const dishCenterY = dep.y - (isVip ? 74 : 68) - hopY - bowlArcY;
      if (plateImg) {
        ctx.drawImage(plateImg, dep.x - 20, dishCenterY + 2, 40, 17);
      }
      if (dishImg) {
        ctx.drawImage(dishImg, dep.x - 17, dishCenterY - 17, 34, 34);
      }

      // Contented expression speech bubble ("👑" for VIP, "😋" / "❤️" for regular goblins)
      const bubbleY = dep.y - (isVip ? 104 : 96) - hopY;
      ctx.fillStyle = isVip ? '#fef3c7' : '#fffbeb';
      ctx.strokeStyle = isVip ? '#b45309' : '#3b2314';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dep.x + 20, bubbleY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(isVip ? '👑' : isCatching ? '😋' : '❤️', dep.x + 20, bubbleY + 0.5);

      ctx.restore();
    }
  }

  /**
   * Draws the visiting Gourmet Critic standing beside the Food Cart on a burgundy velvet mat,
   * holding his tasting ledger (or beaming with his 3-star golden medallion upon completion)
   * with a compact overhead bubble showing the requested dish thumbnails.
   */
  private drawGourmetCritic(
    ctx: CanvasRenderingContext2D,
    critic: GourmetCriticSnapshot,
    elapsedSec: number,
  ): void {
    if (!critic.active && !critic.celebrating) {
      return;
    }

    const cx = 366;
    const footY = 636;
    const isStar = critic.celebrating;
    const bobY = isStar
      ? Math.abs(Math.sin(elapsedSec * 9.5)) * 8
      : Math.sin(elapsedSec * 3.2) * 2.2;

    const criticImg = isStar
      ? (this.assets.getReady(CORE_SPRITES.npcGourmetCriticStar) ??
        this.assets.getReady(CORE_SPRITES.npcGourmetCritic))
      : this.assets.getReady(CORE_SPRITES.npcGourmetCritic);

    ctx.save();

    // Burgundy & gold velvet tasting mat beneath his feet
    ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
    ctx.strokeStyle = isStar ? '#fde047' : '#d97706';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, footY + 1, 42, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm spotlight halo during 3-star celebration
    if (isStar) {
      const grad = ctx.createRadialGradient(
        cx,
        footY - 50,
        8,
        cx,
        footY - 50,
        74,
      );
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.44)');
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, footY - 50, 74, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawSoftContactShadow(ctx, cx, footY, 24, 6, 0.42);

    const drawSize = 104;
    if (criticImg) {
      ctx.drawImage(
        criticImg,
        cx - drawSize / 2,
        footY - bobY - drawSize * 0.94,
        drawSize,
        drawSize,
      );
    }

    // Overhead speech bubble: 2 dish thumbnails while waiting, or 3 golden stars when celebrating
    const bubbleY = footY - bobY - drawSize - 14;
    if (isStar) {
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - 38, bubbleY - 15, 76, 30, 14);
      ctx.fill();
      ctx.stroke();
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b45309';
      ctx.fillText('⭐⭐⭐', cx, bubbleY + 0.5);
    } else if (critic.items.length > 0) {
      const bubbleW = critic.items.length * 34 + 14;
      ctx.fillStyle = 'rgba(255, 251, 235, 0.95)';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(cx - bubbleW / 2, bubbleY - 18, bubbleW, 36, 14);
      ctx.fill();
      ctx.stroke();

      // Tiny downward tail
      ctx.beginPath();
      ctx.moveTo(cx - 5, bubbleY + 18);
      ctx.lineTo(cx, bubbleY + 24);
      ctx.lineTo(cx + 5, bubbleY + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      critic.items.forEach((item, idx) => {
        const ix =
          cx - ((critic.items.length - 1) * 34) / 2 + idx * 34;
        const dishImg = this.assets.getReady(getDishSpriteUrl(item.recipeId));
        if (dishImg) {
          ctx.save();
          if (item.completed) ctx.globalAlpha = 0.5;
          ctx.drawImage(dishImg, ix - 13, bubbleY - 13, 26, 26);
          ctx.restore();
        }
        if (item.completed) {
          ctx.fillStyle = '#15803d';
          ctx.font = 'bold 13px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', ix, bubbleY + 1);
        }
      });
    }

    // Compact dark-walnut title plaque below velvet mat
    ctx.fillStyle = 'rgba(34, 18, 10, 0.86)';
    ctx.strokeStyle = isStar ? '#fde047' : '#b45309';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(cx - 46, footY + 11, 92, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isStar ? '#fde047' : '#fef3c7';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isStar ? '⭐ 满星品鉴' : '🎩 美食评论家', cx, footY + 21.5);

    ctx.restore();
  }

  /**
   * Iconic original Chef Knight visual (steam_kitchen.jpg): curves a tall stack of
   * carried dishes on hand-drawn ceramic platters dynamically above the chef's toque,
   * bending gracefully opposite walking momentum, with golden glow for seasoned dishes.
   */
  private drawCarriedDishStack(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    dishStack: readonly string[],
    fallbackDishId: string | null,
    fallbackIcon: string,
    totalCount: number,
    seasonedCount: number,
    seasoningMult: number,
    playerVx: number,
    isMoving: boolean,
    elapsedSec: number,
  ): void {
    const visibleCount = Math.min(15, Math.max(1, dishStack.length || totalCount));
    const stepY = visibleCount > 10 ? 12.8 : 14.5;
    const clampedSeasoned = Math.max(0, Math.min(totalCount, seasonedCount));
    const leanDir = Math.abs(playerVx) > 8 ? -Math.sign(playerVx) * 2.1 : 0.75;
    const plateImg = this.assets.getReady(CORE_SPRITES.carriedPlate);
    ctx.save();

    let topX = x;
    let topY = baseY;

    for (let idx = 0; idx < visibleCount; idx += 1) {
      const rid = dishStack[idx] ?? fallbackDishId;
      const dampIdx = Math.min(idx, 10) + Math.max(0, idx - 10) * 0.45;
      const curveX = leanDir * dampIdx * dampIdx * 0.22;
      const swayAmp = isMoving ? 1.35 * (dampIdx + 1) : 0.42 * (dampIdx + 1);
      const swayX =
        Math.sin(elapsedSec * (isMoving ? 10 : 3) - idx * 0.35) * swayAmp;
      const bx = x + curveX + swayX;
      const by = baseY - idx * stepY;
      topX = bx;
      topY = by;

      const isTopSeasoned =
        clampedSeasoned > 0 && idx >= visibleCount - clampedSeasoned;

      if (isTopSeasoned) {
        const glow = this.getGlowSprite('250,204,21');
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9 + idx);
        if (glow) {
          ctx.save();
          ctx.globalAlpha = 0.42 + pulse * 0.22;
          ctx.drawImage(glow, bx - 34, by - 26, 68, 52);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(bx, by, 22 + pulse * 3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(250, 204, 21, ${(0.28 + pulse * 0.16).toFixed(2)})`;
          ctx.fill();
        }
      }

      // Hand-drawn glazed ceramic platter generously proportioned to enlarged Chef Knight
      if (plateImg) {
        ctx.drawImage(plateImg, bx - 29, by - 3, 58, 25);
      } else {
        ctx.fillStyle = isTopSeasoned ? '#fef08a' : '#f4efe2';
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(bx, by + 7, 25, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const dishImg = rid ? this.assets.getReady(getDishSpriteUrl(rid)) : null;
      if (dishImg) {
        ctx.drawImage(dishImg, bx - 19, by - 21, 38, 38);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText(fallbackIcon, bx, by - 2);
      }
    }

    // Compact wooden count pill hovering cleanly above the curved tower
    const label =
      clampedSeasoned > 0
        ? `✨×${totalCount} (${seasoningMult}×)`
        : `×${totalCount}`;
    ctx.font = '800 12px ui-monospace, SFMono-Regular, system-ui, sans-serif';
    const w = Math.max(40, ctx.measureText(label).width + 16);
    const pillY = topY - 29;
    ctx.fillStyle = clampedSeasoned > 0 ? '#fef08a' : '#f8eed6';
    this.fillRoundedRect(ctx, topX - w / 2, pillY - 10, w, 20, 7);
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 2.3;
    this.strokeRoundedRect(ctx, topX - w / 2, pillY - 10, w, 20, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4a250b';
    ctx.fillText(label, topX, pillY + 0.5);
    ctx.restore();
  }

  private drawInteractables(
    ctx: CanvasRenderingContext2D,
    zones: readonly InteractableZone[],
    nearby: InteractableZone | null,
    elapsedSec: number,
    isTouchDevice: boolean = false,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);

    for (const zone of zones) {
      const isNearby = nearby?.id === zone.id;

      if (zone.kind === 'dungeon_portal') {
        // Hand-drawn Medieval Carved Dungeon Entrance Archway on the right wall of the 2.5D Kitchen
        ctx.save();
        const cx = zone.x + zone.width / 2;
        const baseY = zone.y + zone.height;
        const archImg = this.assets.getReady(CORE_SPRITES.stationDungeonArch);

        // Soft feathered grounded doorway threshold shadow tucked flush to the stone arch base
        this.drawSoftContactShadow(ctx, cx, baseY - 2, zone.width * 0.56, 11, 0.46);

        if (archImg) {
          const boxW = zone.width + 24;
          const boxH = zone.height + 24;
          const { w: natW, h: natH } = getImageNaturalSize(archImg, 265, 340);
          const scale = Math.min(boxW / natW, boxH / natH);
          const drawW = natW * scale;
          const drawH = natH * scale;
          const drawX = cx - drawW / 2;
          const drawY = baseY - drawH + 9;
          ctx.drawImage(archImg, drawX, drawY, drawW, drawH);

          // Subtle biome-colored mystical mist glow inside the stone doorway
          const mist = ctx.createRadialGradient(
            cx,
            baseY - drawH * 0.42,
            6,
            cx,
            baseY - drawH * 0.42,
            drawW * 0.36,
          );
          mist.addColorStop(0, zone.accentColor);
          mist.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.save();
          ctx.globalAlpha = isNearby ? 0.36 + pulse * 0.14 : 0.18 + pulse * 0.08;
          ctx.fillStyle = mist;
          ctx.beginPath();
          ctx.ellipse(cx, baseY - drawH * 0.42, drawW * 0.28, drawH * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Warm flickering glow around the archway's twin brass lanterns
          const flicker = 0.22 + 0.1 * Math.sin(elapsedSec * 14);
          for (const lx of [drawX + drawW * 0.15, drawX + drawW * 0.85]) {
            const ly = drawY + drawH * 0.55;
            const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
            lg.addColorStop(0, `rgba(253, 224, 71, ${(flicker + 0.15).toFixed(2)})`);
            lg.addColorStop(1, 'rgba(251, 146, 60, 0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(lx, ly, 26, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const archR = zone.width * 0.44;
          const archCy = zone.y + archR + 18;
          ctx.fillStyle = '#4c444e';
          ctx.strokeStyle = '#1b1416';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(cx - archR - 14, baseY);
          ctx.lineTo(cx - archR - 14, archCy);
          ctx.arc(cx, archCy, archR + 14, Math.PI, 0, false);
          ctx.lineTo(cx + archR + 14, baseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Hanging wooden expedition signboard above archway
        ctx.font = '800 12px system-ui, -apple-system, sans-serif';
        const signText = `${zone.icon} ${zone.labelZh}`;
        const sw = Math.max(118, ctx.measureText(signText).width + 22);
        const signY = zone.y - 22;
        ctx.fillStyle = isNearby ? '#7c4724' : '#583016';
        this.fillRoundedRect(ctx, cx - sw / 2, signY, sw, 26, 8);
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 3;
        this.strokeRoundedRect(ctx, cx - sw / 2, signY, sw, 26, 8);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(signText, cx, signY + 13);
        ctx.restore();
      }

      if (isNearby) {
        ctx.save();
        // Soft warm golden floor highlight halo under the station base (replaces harsh dashed wireframe box)
        const haloCx = zone.x + zone.width / 2;
        const haloCy = zone.y + zone.height - 6;
        const haloRx = Math.max(44, zone.width * 0.56);
        const haloRy = Math.max(15, Math.min(24, zone.height * 0.22));
        const haloAlpha = 0.2 + pulse * 0.08;
        ctx.save();
        ctx.translate(haloCx, haloCy);
        ctx.scale(1, haloRy / haloRx);
        const floorHalo = ctx.createRadialGradient(0, 0, haloRx * 0.12, 0, 0, haloRx);
        floorHalo.addColorStop(0, `rgba(253, 224, 71, ${(haloAlpha * 1.15).toFixed(3)})`);
        floorHalo.addColorStop(0.55, `rgba(251, 191, 36, ${(haloAlpha * 0.55).toFixed(3)})`);
        floorHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = floorHalo;
        ctx.beginPath();
        ctx.arc(0, 0, haloRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const badgeX =
          zone.kind === 'cauldron'
            ? zone.x + zone.width - 14
            : zone.x + zone.width / 2;
        const badgeY =
          zone.kind === 'cauldron'
            ? zone.y - 10 - pulse * 2
            : zone.kind === 'seasoning_station'
              ? zone.y - 44 - pulse * 2
              : zone.y - 22 - pulse * 2;
        const badgeLabel = isTouchDevice ? '👆 点击交互' : '[E] 交互';
        const badgeW = isTouchDevice ? 86 : 76;
        ctx.fillStyle = '#f8eed6';
        this.fillRoundedRect(ctx, badgeX - badgeW / 2, badgeY - 11, badgeW, 22, 7);
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        this.strokeRoundedRect(ctx, badgeX - badgeW / 2, badgeY - 11, badgeW, 22, 7);

        ctx.fillStyle = '#78350f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 11px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        ctx.fillText(badgeLabel, badgeX, badgeY);
        ctx.restore();
      }
    }
  }

  private drawLootDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly LootDropEntity[],
    elapsedSec: number,
  ): void {
    const glowSprite = this.getGlowSprite('250,204,21');
    for (const drop of drops) {
      if (!this.isInView(drop.x, drop.y, 44)) continue;
      const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
      const ingImg = this.assets.getReady(getIngredientSpriteUrl(drop.ingredientId));
      const phase = drop.x * 0.05 + drop.y * 0.03;
      const bob = Math.sin(elapsedSec * 5.8 + phase) * 3.5;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + phase);
      // Bouncy spawn pop-in during the first 0.28s
      const spawnScale =
        drop.ageSec < 0.28
          ? 0.55 + 0.58 * Math.sin((drop.ageSec / 0.28) * Math.PI * 0.65)
          : 1;
      const y = drop.y + bob;

      ctx.save();

      // Ground contact shadow
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + 15, 14, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 12, 8, 0.52)';
      ctx.fill();

      // Warm golden aura halo so drops stand out clearly on dark floors
      if (glowSprite) {
        const glowRadius = 31 + pulse * 5 + (drop.magnetized ? 6 : 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = drop.magnetized ? 0.62 : 0.42 + pulse * 0.16;
        ctx.drawImage(
          glowSprite,
          drop.x - glowRadius,
          y - glowRadius,
          glowRadius * 2,
          glowRadius * 2,
        );
        ctx.restore();
      }

      // Fresh-drop rising golden light beam shimmer (fades gently over first 1.1s)
      if (drop.ageSec < 1.1) {
        const beamAlpha = (1 - drop.ageSec / 1.1) * 0.55;
        const beamH = 44 + (1 - drop.ageSec / 1.1) * 18;
        const grad = ctx.createLinearGradient(drop.x, y + 6, drop.x, y - beamH);
        grad.addColorStop(0, `rgba(254, 240, 138, ${beamAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(251, 191, 36, ${(beamAlpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(drop.x - 9, y - beamH, 18, beamH + 6);
      }

      // Medallion + sprite group with spawn bounce scale
      ctx.translate(drop.x, y);
      ctx.scale(spawnScale, spawnScale);

      // Pulsing outer golden highlight ring
      ctx.beginPath();
      ctx.arc(0, 0, 21 + pulse * 2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.45 + pulse * 0.35).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp high-contrast warm cream medallion with dark ink outline + golden inner rim
      const medallionGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 19);
      medallionGrad.addColorStop(0, '#fffef7');
      medallionGrad.addColorStop(0.7, '#fef3c7');
      medallionGrad.addColorStop(1, '#fcd34d');
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fillStyle = medallionGrad;
      ctx.fill();
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 16.2, 0, Math.PI * 2);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Larger, crisp ingredient sprite
      if (ingImg) {
        ctx.drawImage(ingImg, -15.5, -15.5, 31, 31);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText(ing?.visual.icon ?? '🧺', 0, 1);
      }

      // Subtle orbiting 4-point golden twinkle sparkle
      const sparkAngle = elapsedSec * 2.8 + phase;
      const sx = Math.cos(sparkAngle) * 18;
      const sy = Math.sin(sparkAngle) * 18;
      const sr = 2.6 + pulse * 1.4;
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr * 1.6);
      ctx.lineTo(sx + sr * 0.55, sy - sr * 0.55);
      ctx.lineTo(sx + sr * 1.6, sy);
      ctx.lineTo(sx + sr * 0.55, sy + sr * 0.55);
      ctx.lineTo(sx, sy + sr * 1.6);
      ctx.lineTo(sx - sr * 0.55, sy + sr * 0.55);
      ctx.lineTo(sx - sr * 1.6, sy);
      ctx.lineTo(sx - sr * 0.55, sy - sr * 0.55);
      ctx.closePath();
      ctx.fill();

      // Crisp ×N badge when multiple ingredients drop together
      if (drop.quantity > 1) {
        const badgeText = `×${drop.quantity}`;
        ctx.font = '900 10.5px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = Math.max(18, tw + 7);
        const bh = 14;
        const bx = 13 - bw * 0.5;
        const by = 11 - bh * 0.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fill();
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#2b1507';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      }

      ctx.restore();
    }
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: readonly EnemyEntity[],
    elapsedSec: number,
  ): void {
    for (const enemy of enemies) {
      if (!this.isInView(enemy.x, enemy.y, enemy.radius + 130)) continue;
      const def = ENEMIES_BY_ID.get(enemy.defId);
      const bossDef =
        enemy.isBoss && enemy.bossId
          ? BIOME_BOSSES_BY_ID.get(enemy.bossId)
          : undefined;
      const baseSpriteUrl = bossDef
        ? getBossSpriteUrl(bossDef.id)
        : getEnemySpriteUrl(enemy.defId);
      const actionSpriteUrl = bossDef
        ? getBossActionSpriteUrl(bossDef.id)
        : getEnemyActionSpriteUrl(enemy.defId);
      const isFlashing = enemy.hitFlashTimerSec > 0;
      const isBossTelegraph =
        Boolean(bossDef) && enemy.bossSkillPhase === 'telegraph';
      const isBossExecuting =
        Boolean(bossDef) && enemy.bossSkillPhase === 'executing';
      const isChargingTelegraph = enemy.chargePhase === 'telegraph';
      const isActivelyCharging = enemy.chargePhase === 'dashing';
      const phaseSeed = enemy.x * 0.03 + enemy.y * 0.02;

      const anim = def?.anim;
      let isFloater =
        enemy.defId === 'marshmallow_puff' || enemy.defId === 'ink_squid';
      let walkFreq: number;
      let walkWave: number;
      let hop: number;
      let tiltRad: number;
      let squashX: number;
      let squashY: number;
      let flipX: number;

      if (bossDef) {
        const netVx = enemy.vx - enemy.knockbackVx;
        let facing: 1 | -1 = this.enemyAnimFacing.get(enemy) ?? 1;
        if (netVx < -10) facing = -1;
        else if (netVx > 10) facing = 1;
        this.enemyAnimFacing.set(enemy, facing);
        flipX = facing;

        switch (bossDef.animStyle) {
          case 'royal_bounce': {
            walkFreq = 6.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 8.5;
            tiltRad = walkWave * 0.08;
            squashY = 0.91 + absW * 0.16;
            squashX = 2 - squashY;
            break;
          }
          case 'tentacle_glide': {
            isFloater = true;
            walkFreq = 4.6;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 7 + walkWave * 4.5;
            tiltRad = walkWave * 0.11;
            squashX = 0.95 + Math.abs(walkWave) * 0.1;
            squashY = 2 - squashX;
            break;
          }
          case 'heavy_stomp': {
            walkFreq = 5.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 4.2;
            tiltRad = walkWave * 0.09;
            squashY = 0.93 + absW * 0.11;
            squashX = 2 - squashY;
            break;
          }
          case 'ooze_surge': {
            walkFreq = 7.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 5.2;
            tiltRad = walkWave * 0.06;
            squashY = 0.87 + absW * 0.22;
            squashX = 2 - squashY;
            break;
          }
          case 'dragon_hover': {
            isFloater = true;
            walkFreq = 5.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 10 + walkWave * 5.6;
            tiltRad = walkWave * 0.09;
            squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
            squashX = 2 - squashY;
            break;
          }
          case 'yeti_lumber': {
            walkFreq = 5.0;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 4.8;
            tiltRad = walkWave * 0.105;
            squashY = 0.94 + absW * 0.1;
            squashX = 2 - squashY;
            break;
          }
          case 'queen_hover': {
            isFloater = true;
            walkFreq = 7.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 11 + Math.sin(elapsedSec * 4.8 + phaseSeed) * 5.2;
            tiltRad = walkWave * 0.08;
            squashY = 0.95 + Math.abs(walkWave) * 0.09;
            squashX = 2 - squashY;
            break;
          }
          case 'astral_float': {
            isFloater = true;
            walkFreq = 4.6;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 12 + walkWave * 6.0;
            tiltRad = Math.cos(elapsedSec * 3.8 + phaseSeed) * 0.07;
            squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
            squashX = 2 - squashY;
            break;
          }
        }

        if (isBossTelegraph) {
          // Charged windup squash + aggressive lean
          squashX = 1.14 + Math.sin(elapsedSec * 28) * 0.04;
          squashY = 0.88 - Math.sin(elapsedSec * 28) * 0.03;
          tiltRad = Math.sin(elapsedSec * 36) * 0.08;
        } else if (isBossExecuting) {
          squashX = 1.1;
          squashY = 0.92;
        } else if (isFlashing) {
          squashX = 1.16;
          squashY = 0.86;
          tiltRad = -0.11;
        }
      } else if (anim) {
        // Opt-in procedural animation for Fire & Ice monsters (facing hysteresis on net velocity)
        const netVx = enemy.vx - enemy.knockbackVx;
        let facing: 1 | -1 = this.enemyAnimFacing.get(enemy) ?? 1;
        if (netVx < -8) {
          facing = -1;
        } else if (netVx > 8) {
          facing = 1;
        }
        this.enemyAnimFacing.set(enemy, facing);
        flipX = anim.facesLeft ? -facing : facing;

        switch (anim.style) {
          case 'bounce_fiery': {
            walkFreq = 10.5;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 7.5;
            tiltRad = walkWave * 0.14;
            squashY = 0.92 + absW * 0.16;
            squashX = 2 - squashY;
            break;
          }
          case 'sizzle_pulse': {
            walkFreq = 7.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 2.4;
            tiltRad = Math.sin(elapsedSec * 10.2 + phaseSeed) * 0.08;
            squashY = 0.94 + Math.sin(elapsedSec * 14.8 + phaseSeed) * 0.08;
            squashX = 2 - squashY;
            break;
          }
          case 'hover_flap': {
            isFloater = true;
            walkFreq = 5.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 6.5 + walkWave * 4.8;
            tiltRad = walkWave * 0.1;
            squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
            squashX = 2 - squashY;
            break;
          }
          case 'jelly_squash': {
            walkFreq = 8.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 6.2;
            tiltRad = walkWave * 0.07;
            squashY = 0.86 + absW * 0.24;
            squashX = 2 - squashY;
            break;
          }
          case 'waddle_heavy': {
            walkFreq = 6.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 3.0;
            tiltRad = walkWave * 0.095;
            squashY = 0.95 + absW * 0.08;
            squashX = 2 - squashY;
            break;
          }
          case 'swim_glide': {
            isFloater = true;
            walkFreq = 6.8;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = 4.2 + Math.sin(elapsedSec * 4.8 + phaseSeed) * 3.0;
            tiltRad = Math.sin(elapsedSec * 8.6 + phaseSeed) * 0.15;
            squashX = 0.95 + absW * 0.1;
            squashY = 2 - squashX;
            break;
          }
          case 'hover_buzz': {
            isFloater = true;
            walkFreq = 11.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 7.0 + Math.sin(elapsedSec * 6.4 + phaseSeed) * 4.2;
            tiltRad = walkWave * 0.08;
            squashY = 0.96 + Math.abs(walkWave) * 0.08;
            squashX = 2 - squashY;
            break;
          }
          case 'roll_wobble': {
            walkFreq = 7.6;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 3.6;
            tiltRad = walkWave * 0.18;
            squashY = 0.93 + absW * 0.12;
            squashX = 2 - squashY;
            break;
          }
          case 'barrel_hop': {
            walkFreq = 6.6;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 6.8;
            tiltRad = walkWave * 0.11;
            squashY = 0.90 + absW * 0.18;
            squashX = 2 - squashY;
            break;
          }
          case 'star_float': {
            isFloater = true;
            walkFreq = 5.2;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 8.0 + walkWave * 4.6;
            tiltRad = Math.cos(elapsedSec * 4.2 + phaseSeed) * 0.1;
            squashY = 0.95 + Math.abs(walkWave) * 0.09;
            squashX = 2 - squashY;
            break;
          }
          case 'orb_pulse': {
            walkFreq = 6.0;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            const absW = Math.abs(walkWave);
            hop = absW * 2.8;
            tiltRad = walkWave * 0.07;
            squashY = 0.92 + Math.sin(elapsedSec * 8.4 + phaseSeed) * 0.1;
            squashX = 2 - squashY;
            break;
          }
          case 'phoenix_glide': {
            isFloater = true;
            walkFreq = 6.4;
            walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
            hop = 8.5 + walkWave * 5.2;
            tiltRad = walkWave * 0.12;
            squashX = 0.96 + Math.abs(walkWave) * 0.09;
            squashY = 2 - squashX;
            break;
          }
        }

        if (isFlashing) {
          squashX = 1.18;
          squashY = 0.85;
          tiltRad = -0.14;
        }
      } else {
        // Archetype-specific procedural motion for Biomes 1-4 (preserved intact)
        const isHeavy =
          enemy.defId === 'pineapple_golem' ||
          enemy.defId === 'melon_boar' ||
          enemy.defId === 'gummy_knight';
        walkFreq = isHeavy ? 6.5 : isFloater ? 4.8 : 9.5;
        walkWave =
          enemy.moveSpeed > 0 || isFloater
            ? Math.sin(elapsedSec * walkFreq + phaseSeed)
            : 0;
        hop = isFloater
          ? 4.5 + walkWave * 3.2
          : Math.abs(walkWave) * (isHeavy ? 2.4 : 4.2);
        tiltRad = isFlashing
          ? -0.14
          : isFloater
            ? walkWave * 0.08
            : enemy.moveSpeed > 0
              ? walkWave * (isHeavy ? 0.06 : 0.09)
              : 0;
        squashY = isFlashing
          ? 0.84
          : enemy.moveSpeed > 0
            ? 0.95 + Math.abs(walkWave) * (isHeavy ? 0.06 : 0.1)
            : 1 + Math.sin(elapsedSec * 3.5 + phaseSeed) * 0.035;
        squashX = 2 - squashY;
        if (def?.aiType === 'snapper') {
          if (isChargingTelegraph) {
            const telegraphDur = def.aiParams?.['telegraphSec'] ?? 0.85;
            const prog = Math.max(
              0,
              Math.min(1, 1 - enemy.aiTimerSec / Math.max(0.1, telegraphDur)),
            );
            // Coils down & puffs wider while rapidly trembling before biting
            squashX = 1.08 + prog * 0.2 + Math.sin(elapsedSec * 36) * 0.05;
            squashY = 0.92 - prog * 0.14 - Math.sin(elapsedSec * 36) * 0.04;
            tiltRad = Math.sin(elapsedSec * 44) * (0.08 + prog * 0.08);
            hop = prog * 3.5;
          } else if (isActivelyCharging) {
            // Sudden upward lunging snap!
            squashX = 0.86;
            squashY = 1.24;
            hop = 11;
            tiltRad = 0.08;
          }
        }
        flipX = enemy.vx < -8 ? -1 : 1;
      }

      const speedSq = enemy.vx * enemy.vx + enemy.vy * enemy.vy;
      // Show expressive 2nd action frame on telegraph/charge/skill execution or brisk stride peak
      const wantActionFrame =
        actionSpriteUrl !== null &&
        (isBossTelegraph ||
          isBossExecuting ||
          isChargingTelegraph ||
          isActivelyCharging ||
          (speedSq > 400 && walkWave > 0.32) ||
          (enemy.moveSpeed === 0 && Math.sin(elapsedSec * 2.4 + phaseSeed) > 0.55));
      const activeSpriteUrl =
        wantActionFrame && this.assets.getReady(actionSpriteUrl)
          ? actionSpriteUrl
          : baseSpriteUrl;
      const img = this.assets.getReady(activeSpriteUrl);

      // Ground summoning ring & elastic pop-in during the first 0.32s after spawning
      const spawnAge = enemy.spawnAgeSec ?? 1;
      const isEmerging = spawnAge < 0.32;
      const emergeT = isEmerging ? Math.max(0, Math.min(1, spawnAge / 0.32)) : 1;
      const emergeScale = isEmerging
        ? 0.25 + (1 - Math.pow(1 - emergeT, 3)) * 0.75
        : 1;

      ctx.save();
      if (isEmerging) {
        const ringR = enemy.radius * (0.7 + emergeT * 1.15);
        ctx.save();
        ctx.globalAlpha = (1 - emergeT) * 0.75;
        ctx.strokeStyle = bossDef?.auraColor ?? def?.visual.strokeColor ?? '#fde047';
        ctx.lineWidth = (bossDef ? 4.2 : 2.6) * (1 - emergeT * 0.5);
        ctx.beginPath();
        ctx.ellipse(
          enemy.x,
          enemy.y + enemy.radius * 0.92,
          ringR,
          ringR * 0.42,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.restore();
      }
      // Soft grounded elliptical contact shadow via cached sprite (shrinks slightly at hop peak)
      this.drawSoftContactShadow(
        ctx,
        enemy.x,
        enemy.y + enemy.radius * 0.96,
        enemy.radius * (1.24 - hop * 0.024) * emergeScale,
        enemy.radius * 0.45 * emergeScale,
        isFloater ? 0.34 : 0.48,
      );

      // Layer 4 Biome Boss: Double counter-rotating crimson & gold arcane boss ring + warm glow
      if (bossDef) {
        const bossPulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.8);
        const bossGlow = this.getGlowSprite(bossDef.auraRgb);
        if (bossGlow) {
          const gr = enemy.radius * (2.5 + bossPulse * 0.25) * emergeScale;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = isBossTelegraph ? 0.58 : 0.38 + bossPulse * 0.14;
          ctx.drawImage(bossGlow, enemy.x - gr, enemy.y - gr, gr * 2, gr * 2);
          ctx.restore();
        }
        // Outer crimson dashed ring (clockwise)
        ctx.save();
        ctx.translate(enemy.x, enemy.y + enemy.radius * 0.82);
        ctx.scale(1, 0.45);
        ctx.rotate(elapsedSec * 0.85);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius * (1.58 + bossPulse * 0.08) * emergeScale, 0, Math.PI * 2);
        ctx.strokeStyle = isBossTelegraph
          ? 'rgba(248, 113, 113, 0.95)'
          : `rgba(239, 68, 68, ${(0.68 + bossPulse * 0.22).toFixed(2)})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 7]);
        ctx.stroke();
        // Inner royal gold ring (counter-clockwise)
        ctx.rotate(-elapsedSec * 2.1);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius * (1.26 + bossPulse * 0.05) * emergeScale, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(250, 204, 21, ${(0.78 + bossPulse * 0.2).toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Boss Skill Telegraph Ground Indicators (hand-painted WebP runes & sweeping charge arrows!)
        if (isBossTelegraph) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
          const bossTelegraphDur = Math.max(0.15, bossDef.telegraphSec ?? 0.8);
          const bossProg = Math.max(
            0,
            Math.min(1, 1 - (enemy.bossSkillTimerSec ?? 0) / bossTelegraphDur),
          );
          const isFrostBoss = bossDef.pattern === 'frost_charge';
          const isChargeTelegraph =
            bossDef.pattern === 'charge_slam' ||
            bossDef.pattern === 'frost_charge' ||
            (bossDef.pattern === 'hybrid_volley' &&
              (enemy.bossSkillCount ?? 0) % 2 === 1);

          if (isChargeTelegraph) {
            const angle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
            const laneLen = 285;
            const laneHalfW = enemy.radius * 0.84;
            ctx.save();
            ctx.translate(enemy.x, enemy.y);
            ctx.rotate(angle);

            // Feathered translucent danger corridor (replaces plain dashed box wireframe)
            const laneGrad = ctx.createLinearGradient(0, -laneHalfW, 0, laneHalfW);
            const laneAlpha = 0.14 + bossProg * 0.22 + pulse * 0.05;
            const rgb = isFrostBoss ? '56, 189, 248' : '239, 68, 68';
            const coreRgb = isFrostBoss ? '186, 230, 253' : '251, 146, 60';
            laneGrad.addColorStop(0, `rgba(${rgb}, 0)`);
            laneGrad.addColorStop(0.16, `rgba(${rgb}, ${(laneAlpha * 0.85).toFixed(3)})`);
            laneGrad.addColorStop(0.5, `rgba(${coreRgb}, ${(laneAlpha * 1.18).toFixed(3)})`);
            laneGrad.addColorStop(0.84, `rgba(${rgb}, ${(laneAlpha * 0.85).toFixed(3)})`);
            laneGrad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = laneGrad;
            this.fillRoundedRect(ctx, 0, -laneHalfW, laneLen, laneHalfW * 2, 16);

            // Expanding forward charge progress wash
            const fillLen = Math.max(24, laneLen * (0.14 + bossProg * 0.86));
            const progGrad = ctx.createLinearGradient(0, 0, fillLen, 0);
            progGrad.addColorStop(0, `rgba(${coreRgb}, 0.08)`);
            progGrad.addColorStop(0.82, `rgba(${rgb}, ${(0.22 + bossProg * 0.34).toFixed(3)})`);
            progGrad.addColorStop(1, `rgba(254, 240, 138, ${(0.36 + bossProg * 0.42).toFixed(3)})`);
            ctx.fillStyle = progGrad;
            this.fillRoundedRect(ctx, 0, -laneHalfW * 0.78, fillLen, laneHalfW * 1.56, 12);

            // Animated scrolling hand-painted crimson-gold chevron arrows along the charge lane
            const arrowImg = this.assets.getReady(CORE_SPRITES.telegraphChargeArrow);
            const arrowSz = Math.min(laneHalfW * 1.65, 68);
            const spacing = 78;
            const scroll = (elapsedSec * (175 + bossProg * 140)) % spacing;
            for (let ax = scroll + 14; ax < laneLen - 12; ax += spacing) {
              const edgeFade = Math.min(1, ax / 52, (laneLen - ax) / 56);
              ctx.save();
              ctx.globalAlpha = Math.max(0, Math.min(1, (0.58 + bossProg * 0.42) * edgeFade));
              if (arrowImg) {
                ctx.drawImage(arrowImg, ax - arrowSz / 2, -arrowSz / 2, arrowSz, arrowSz);
              } else {
                ctx.fillStyle = '#fde047';
                ctx.beginPath();
                ctx.moveTo(ax + 14, 0);
                ctx.lineTo(ax - 8, -14);
                ctx.lineTo(ax - 2, 0);
                ctx.lineTo(ax - 8, 14);
                ctx.closePath();
                ctx.fill();
              }
              ctx.restore();
            }

            // Leading anchor arrow at the tip of the charge lane
            if (arrowImg) {
              const tipSz = arrowSz * (1.06 + pulse * 0.08);
              ctx.globalAlpha = 0.86 + pulse * 0.14;
              ctx.drawImage(arrowImg, laneLen - tipSz * 0.65, -tipSz / 2, tipSz, tipSz);
            }
            ctx.restore();
          } else if (bossDef.pattern === 'star_cross_beam') {
            // Biome 8 Boss (Starlight Maitre): 4-arm alternating + / × celestial star-cross corridor telegraph
            const crossBaseAngle = (enemy.bossSkillCount ?? 0) % 2 === 0 ? 0 : Math.PI / 4;
            const beamLen = 310;
            const beamHalfW = 26;
            ctx.save();
            ctx.translate(enemy.x, enemy.y);
            for (let k = 0; k < 4; k += 1) {
              ctx.save();
              ctx.rotate(crossBaseAngle + (k * Math.PI) / 2);
              const armGrad = ctx.createLinearGradient(0, -beamHalfW, 0, beamHalfW);
              const armAlpha = 0.14 + bossProg * 0.28 + pulse * 0.06;
              armGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
              armGrad.addColorStop(0.2, `rgba(168, 85, 247, ${(armAlpha * 0.85).toFixed(3)})`);
              armGrad.addColorStop(0.5, `rgba(254, 240, 138, ${(armAlpha * 1.25).toFixed(3)})`);
              armGrad.addColorStop(0.8, `rgba(168, 85, 247, ${(armAlpha * 0.85).toFixed(3)})`);
              armGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
              ctx.fillStyle = armGrad;
              ctx.fillRect(10, -beamHalfW, beamLen - 10, beamHalfW * 2);

              // Progressing inner golden starlight line
              const progLen = Math.max(20, beamLen * (0.15 + bossProg * 0.85));
              ctx.strokeStyle = `rgba(254, 240, 138, ${(0.45 + bossProg * 0.5).toFixed(2)})`;
              ctx.lineWidth = 2.5 + bossProg * 2;
              ctx.beginPath();
              ctx.moveTo(12, 0);
              ctx.lineTo(progLen, 0);
              ctx.stroke();

              // Animated starlight chevrons along each beam axis
              const sp = 74;
              const sc = (elapsedSec * (150 + bossProg * 120)) % sp;
              ctx.strokeStyle = `rgba(233, 213, 255, ${(0.45 + bossProg * 0.45).toFixed(2)})`;
              ctx.lineWidth = 2.2;
              for (let ax = sc + 24; ax < beamLen - 14; ax += sp) {
                ctx.beginPath();
                ctx.moveTo(ax - 8, -10);
                ctx.lineTo(ax + 6, 0);
                ctx.lineTo(ax - 8, 10);
                ctx.stroke();
              }
              ctx.restore();
            }
            ctx.restore();
          } else if (bossDef.pattern === 'honey_barrage') {
            // Biome 7 Boss (Honey Queen): golden honeycomb ring + 6 amber directional volley indicators
            const warnR = enemy.radius * 2.2;
            const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
            const ringOffset = (enemy.bossSkillCount ?? 0) % 2 === 0 ? aimAngle : aimAngle + Math.PI / 6;
            ctx.save();
            ctx.translate(enemy.x, enemy.y);

            const honeyGrad = ctx.createRadialGradient(0, 0, enemy.radius * 0.25, 0, 0, warnR);
            honeyGrad.addColorStop(0, `rgba(251, 191, 36, ${(0.14 + bossProg * 0.28).toFixed(3)})`);
            honeyGrad.addColorStop(0.75, `rgba(217, 119, 6, ${(0.2 + bossProg * 0.24 + pulse * 0.05).toFixed(3)})`);
            honeyGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
            ctx.beginPath();
            ctx.arc(0, 0, warnR, 0, Math.PI * 2);
            ctx.fillStyle = honeyGrad;
            ctx.fill();

            // Rotating golden hexagon seal
            ctx.save();
            ctx.rotate(elapsedSec * 0.85);
            ctx.beginPath();
            for (let s = 0; s < 6; s += 1) {
              const ha = (s * Math.PI) / 3;
              const hx = Math.cos(ha) * warnR * 0.92;
              const hy = Math.sin(ha) * warnR * 0.92;
              if (s === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.strokeStyle = `rgba(253, 224, 71, ${(0.55 + bossProg * 0.4).toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.restore();

            // 6 clear trajectory arrows matching the exact 6-orb honey barrage angles
            for (let k = 0; k < 6; k += 1) {
              const a = ringOffset + (k * Math.PI) / 3;
              const r0 = enemy.radius * 1.1;
              const r1 = warnR * (1.1 + bossProg * 0.35);
              ctx.strokeStyle = `rgba(254, 240, 138, ${(0.5 + bossProg * 0.45).toFixed(2)})`;
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
              ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
              ctx.stroke();
              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.arc(Math.cos(a) * r1, Math.sin(a) * r1, 4.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          } else {
            const warnR = enemy.radius * 2.15;
            ctx.save();
            // Feathered danger wash + expanding radial charge core
            const washGrad = ctx.createRadialGradient(enemy.x, enemy.y, enemy.radius * 0.2, enemy.x, enemy.y, warnR);
            washGrad.addColorStop(0, `rgba(239, 68, 68, ${(0.1 + bossProg * 0.24).toFixed(3)})`);
            washGrad.addColorStop(0.75, `rgba(220, 38, 38, ${(0.16 + bossProg * 0.24 + pulse * 0.05).toFixed(3)})`);
            washGrad.addColorStop(1, 'rgba(220, 38, 38, 0.02)');
            ctx.beginPath();
            ctx.arc(enemy.x, enemy.y, warnR, 0, Math.PI * 2);
            ctx.fillStyle = washGrad;
            ctx.fill();

            const chargeR = Math.max(enemy.radius * 0.4, warnR * (0.2 + bossProg * 0.78));
            const coreGrad = ctx.createRadialGradient(enemy.x, enemy.y, 4, enemy.x, enemy.y, chargeR);
            coreGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.14 + bossProg * 0.34).toFixed(3)})`);
            coreGrad.addColorStop(0.76, `rgba(249, 115, 22, ${(0.18 + bossProg * 0.32).toFixed(3)})`);
            coreGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
            ctx.beginPath();
            ctx.arc(enemy.x, enemy.y, chargeR, 0, Math.PI * 2);
            ctx.fillStyle = coreGrad;
            ctx.fill();

            // Rotating hand-painted arcane danger rune decal
            const runeUrl = isFrostBoss
              ? CORE_SPRITES.telegraphFrostRune
              : CORE_SPRITES.telegraphDangerRune;
            const runeImg = this.assets.getReady(runeUrl);
            if (runeImg) {
              const sz = warnR * (2.22 + pulse * 0.06);
              ctx.save();
              ctx.translate(enemy.x, enemy.y);
              ctx.rotate(elapsedSec * (0.95 + bossProg * 1.4));
              ctx.globalAlpha = Math.min(1, 0.74 + bossProg * 0.26);
              ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
              ctx.restore();
            }
            ctx.restore();
          }
        } else if (
          enemy.bossSkillPhase === 'executing' &&
          bossDef.pattern === 'star_cross_beam'
        ) {
          // Blazing fading 4-way celestial star-cross slash beams matching the exact fired + / × orientation
          const crossFade = Math.max(0, Math.min(1, (enemy.bossSkillTimerSec ?? 0) / 0.48));
          const firedIdx = Math.max(0, (enemy.bossSkillCount ?? 1) - 1);
          const crossBaseAngle = firedIdx % 2 === 0 ? 0 : Math.PI / 4;
          const beamLen = 310;
          const beamHalfW = 26 * (0.55 + crossFade * 0.55);
          ctx.save();
          ctx.translate(enemy.x, enemy.y);
          ctx.globalAlpha = crossFade;
          for (let k = 0; k < 4; k += 1) {
            ctx.save();
            ctx.rotate(crossBaseAngle + (k * Math.PI) / 2);
            const slashGrad = ctx.createLinearGradient(0, -beamHalfW, 0, beamHalfW);
            slashGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
            slashGrad.addColorStop(0.22, 'rgba(192, 132, 252, 0.85)');
            slashGrad.addColorStop(0.5, 'rgba(254, 249, 195, 0.98)');
            slashGrad.addColorStop(0.78, 'rgba(192, 132, 252, 0.85)');
            slashGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
            ctx.fillStyle = slashGrad;
            ctx.fillRect(0, -beamHalfW, beamLen, beamHalfW * 2);
            ctx.restore();
          }
          ctx.restore();
        }
      } else if (enemy.isElite) {
        // Golden Elite Ingredient Monster: pulsing ground aura + slowly rotating dashed gold ring
        const elitePulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + phaseSeed);
        const eliteGlow = this.getGlowSprite('250,204,21');
        if (eliteGlow) {
          const gr = enemy.radius * (2.25 + elitePulse * 0.25) * emergeScale;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.36 + elitePulse * 0.16;
          ctx.drawImage(eliteGlow, enemy.x - gr, enemy.y - gr, gr * 2, gr * 2);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(enemy.x, enemy.y + enemy.radius * 0.86);
        ctx.scale(1, 0.46);
        ctx.rotate(elapsedSec * 0.9 + phaseSeed);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius * (1.34 + elitePulse * 0.08) * emergeScale, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.72 + elitePulse * 0.22).toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.setLineDash([10, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (isChargingTelegraph && !bossDef) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
        if (def?.aiType === 'snapper') {
          const snapR = def.aiParams?.['snapRange'] ?? 84;
          const telegraphDur = Math.max(0.15, def.aiParams?.['telegraphSec'] ?? 0.85);
          const prog = Math.max(
            0,
            Math.min(1, 1 - enemy.aiTimerSec / telegraphDur),
          );

          // 1) Feathered crimson danger wash covering exact bite radius
          const biteWash = ctx.createRadialGradient(enemy.x, enemy.y, enemy.radius * 0.3, enemy.x, enemy.y, snapR);
          biteWash.addColorStop(0, `rgba(225, 29, 72, ${(0.18 + prog * 0.32).toFixed(3)})`);
          biteWash.addColorStop(0.75, `rgba(159, 18, 57, ${(0.24 + prog * 0.28 + pulse * 0.06).toFixed(3)})`);
          biteWash.addColorStop(1, 'rgba(159, 18, 57, 0.04)');
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, snapR, 0, Math.PI * 2);
          ctx.fillStyle = biteWash;
          ctx.fill();

          // 2) Expanding golden-scarlet charge core filling outward toward the fang perimeter
          const chargeR = Math.max(enemy.radius * 0.45, snapR * (0.2 + prog * 0.78));
          const chargeGrad = ctx.createRadialGradient(enemy.x, enemy.y, 4, enemy.x, enemy.y, chargeR);
          chargeGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.22 + prog * 0.42).toFixed(3)})`);
          chargeGrad.addColorStop(0.72, `rgba(244, 63, 94, ${(0.26 + prog * 0.36).toFixed(3)})`);
          chargeGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, chargeR, 0, Math.PI * 2);
          ctx.fillStyle = chargeGrad;
          ctx.fill();

          const glow = this.getGlowSprite('244,63,94');
          if (glow) {
            ctx.save();
            ctx.globalAlpha = 0.34 + prog * 0.36 + pulse * 0.1;
            ctx.drawImage(
              glow,
              enemy.x - snapR * 1.15,
              enemy.y - snapR * 1.15,
              snapR * 2.3,
              snapR * 2.3,
            );
            ctx.restore();
          }

          // 3) Hand-painted Carnivorous Plant Vine-Fang Bite Decal (gently rotates & tightens right before snapping!)
          const biteDecal = this.assets.getReady(CORE_SPRITES.telegraphSnapperBite);
          if (biteDecal) {
            const tighten = 1.06 - prog * 0.08 + pulse * 0.03;
            const sz = snapR * 2.18 * tighten;
            ctx.save();
            ctx.translate(enemy.x, enemy.y);
            ctx.rotate(elapsedSec * (0.75 + prog * 1.65));
            ctx.globalAlpha = Math.min(1, 0.76 + prog * 0.24);
            ctx.drawImage(biteDecal, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
          }
        } else {
          const runeImg = this.assets.getReady(CORE_SPRITES.telegraphDangerRune);
          const warnR = enemy.radius + 14;
          if (runeImg) {
            const sz = warnR * (2.2 + pulse * 0.08);
            ctx.save();
            ctx.translate(enemy.x, enemy.y);
            ctx.rotate(elapsedSec * 1.8);
            ctx.globalAlpha = 0.8 + pulse * 0.2;
            ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
            ctx.restore();
          }
        }
      }

      if (img) {
        const sz = bossDef ? enemy.radius * 3.15 : enemy.radius * 3.45;
        const shudderX =
          isBossTelegraph || (isChargingTelegraph && def?.aiType === 'snapper')
            ? Math.sin(elapsedSec * 46) * 3.5
            : 0;

        // Motion afterimage ghosts during Boss charge dash
        if (bossDef && isBossExecuting && speedSq > 16000) {
          for (let g = 2; g >= 1; g -= 1) {
            ctx.save();
            ctx.globalAlpha = g === 1 ? 0.3 : 0.16;
            ctx.translate(
              enemy.x - enemy.chargeDirX * g * 20,
              enemy.y - enemy.chargeDirY * g * 20 + enemy.radius * 0.88 - hop,
            );
            ctx.scale(flipX * squashX * emergeScale, squashY * emergeScale);
            ctx.drawImage(img, -sz / 2, -sz * 0.8, sz, sz);
            ctx.restore();
          }
        }

        ctx.save();
        ctx.translate(enemy.x + shudderX, enemy.y + enemy.radius * 0.88 - hop);
        ctx.rotate(tiltRad * flipX);
        ctx.scale(flipX * squashX * emergeScale, squashY * emergeScale);
        if (isEmerging) {
          ctx.globalAlpha = Math.min(1, 0.35 + emergeT * 0.75);
        }
        ctx.drawImage(img, -sz / 2, -sz * 0.8, sz, sz);
        if (isFlashing) {
          const sil = this.assets.getWhiteSilhouette(activeSpriteUrl);
          if (sil) {
            ctx.globalAlpha = 0.82;
            ctx.drawImage(sil, -sz / 2, -sz * 0.8, sz, sz);
          }
        }
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
        ctx.fillStyle = isFlashing
          ? '#ffffff'
          : (bossDef?.auraColor ?? def?.visual.fillColor ?? '#ef4444');
        ctx.fill();
        ctx.lineWidth = bossDef ? 4 : 3;
        ctx.strokeStyle = '#2b1b12';
        ctx.stroke();
      }

      // Animated overhead crimson-gold "!" warning crest for Carnivorous Plant & Boss telegraph windups
      if (isBossTelegraph || (isChargingTelegraph && def?.aiType === 'snapper')) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
        const badgeY =
          enemy.y - (bossDef ? enemy.radius * 2.1 : enemy.radius * 2.25) - pulse * 6;
        const badgeScale = bossDef ? 1.18 + pulse * 0.14 : 1.02 + pulse * 0.14;
        ctx.save();
        ctx.translate(enemy.x, badgeY);
        ctx.scale(badgeScale, badgeScale);
        // Pointed bottom pointer
        ctx.beginPath();
        ctx.moveTo(-6, 11);
        ctx.lineTo(6, 11);
        ctx.lineTo(0, 19);
        ctx.closePath();
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
        // Crimson warning emblem circle
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = '#fef08a';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 17px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
        ctx.restore();
      }

      // Carnivorous Plant active snap-bite animation: dramatic ivory chomp jaws snapping shut!
      if (isActivelyCharging && !bossDef && def?.aiType === 'snapper') {
        const snapR = def.aiParams?.['snapRange'] ?? 84;
        const biteT = Math.max(0, Math.min(1, 1 - enemy.aiTimerSec / 0.28));
        const jawClose = Math.sin(Math.min(1, biteT * 1.35) * Math.PI * 0.5);
        const fade = Math.max(0, 1 - Math.max(0, (biteT - 0.35) / 0.65));
        const biteDecal = this.assets.getReady(CORE_SPRITES.telegraphSnapperBite);

        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.globalAlpha = fade * 0.92;
        if (biteDecal) {
          // Rapidly contracts the fang seal inward to simulate jaws clamping shut
          const clampScale = 1.05 - jawClose * 0.38;
          const sz = snapR * 2.15 * clampScale;
          ctx.drawImage(biteDecal, -sz / 2, -sz / 2, sz, sz);
        }
        // Upper & lower stylized ivory bite-arc jaws snapping together across the plant
        const jawGap = (1 - jawClose) * (snapR * 0.42);
        const jawSpan = snapR * 0.72;
        for (const dir of [-1, 1] as const) {
          ctx.save();
          ctx.translate(0, dir * (jawGap + 6));
          ctx.beginPath();
          ctx.moveTo(-jawSpan, 0);
          ctx.quadraticCurveTo(0, -dir * (snapR * 0.46), jawSpan, 0);
          ctx.strokeStyle = '#1b1416';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = 4.5;
          ctx.stroke();
          // 5 sharp snapping fang triangles along the arc
          for (let f = -2; f <= 2; f += 1) {
            const fx = (f / 2.4) * jawSpan;
            const fy = -dir * (1 - (f * f) / 6.5) * (snapR * 0.24);
            ctx.beginPath();
            ctx.moveTo(fx - 7, fy);
            ctx.lineTo(fx + 7, fy);
            ctx.lineTo(fx, fy - dir * 18);
            ctx.closePath();
            ctx.fillStyle = '#fef9c3';
            ctx.strokeStyle = '#1b1416';
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // Zero-GC elemental micro-particles (<=3 tiny dots) for Fire & Ice monsters
      if (anim && !bossDef && this.graphicsQuality !== 'low') {
        const isFire =
          anim.style === 'bounce_fiery' ||
          anim.style === 'sizzle_pulse' ||
          anim.style === 'hover_flap';
        for (let p = 0; p < 3; p += 1) {
          const cycle = (elapsedSec * 1.45 + phaseSeed * 0.13 + p * 0.33) % 1;
          const px =
            enemy.x +
            Math.sin(elapsedSec * 2.8 + p * 2.1 + phaseSeed) * (enemy.radius * 0.78);
          const py = isFire
            ? enemy.y + enemy.radius * 0.25 - cycle * (enemy.radius * 1.65)
            : enemy.y - enemy.radius * 0.7 + cycle * (enemy.radius * 1.5);
          const alpha = Math.sin(cycle * Math.PI) * 0.82;
          if (alpha > 0.05) {
            ctx.fillStyle = isFire
              ? p === 0
                ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
                : `rgba(249, 115, 22, ${alpha.toFixed(2)})`
              : p === 0
                ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
                : `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, isFire ? 2.4 : 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Golden Elite overhead hand-drawn crown + rising golden star sparkles (Bosses wear bespoke crowns in their sprite art)
      if (enemy.isElite && !bossDef) {
        const crownBob = Math.sin(elapsedSec * 6.5 + phaseSeed) * 2.4;
        const crownX = enemy.x;
        const crownY = enemy.y - enemy.radius * 1.52 - hop + crownBob;
        const cw = Math.max(20, enemy.radius * 0.88);
        const ch = cw * 0.62;

        ctx.save();
        ctx.translate(crownX, crownY);
        ctx.scale(emergeScale, emergeScale);
        // Hand-drawn 3-peak golden crown with dark ink outline
        ctx.beginPath();
        ctx.moveTo(-cw * 0.5, ch * 0.42);
        ctx.lineTo(-cw * 0.62, -ch * 0.36);
        ctx.lineTo(-cw * 0.22, ch * 0.02);
        ctx.lineTo(0, -ch * 0.58);
        ctx.lineTo(cw * 0.22, ch * 0.02);
        ctx.lineTo(cw * 0.62, -ch * 0.36);
        ctx.lineTo(cw * 0.5, ch * 0.42);
        ctx.closePath();
        const crownGrad = ctx.createLinearGradient(0, -ch * 0.6, 0, ch * 0.45);
        crownGrad.addColorStop(0, '#fef08a');
        crownGrad.addColorStop(0.55, '#facc15');
        crownGrad.addColorStop(1, '#d97706');
        ctx.fillStyle = crownGrad;
        ctx.fill();
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Crown base jewel band & 3 sparkling gems
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(0, ch * 0.16, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(-cw * 0.28, ch * 0.19, 1.9, 0, Math.PI * 2);
        ctx.arc(cw * 0.28, ch * 0.19, 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2 gently rising golden sparkle motes
        if (this.graphicsQuality !== 'low') {
          for (let s = 0; s < 2; s += 1) {
            const cycle = (elapsedSec * 1.15 + phaseSeed * 0.2 + s * 0.5) % 1;
            const sx =
              enemy.x +
              Math.sin(elapsedSec * 3.1 + s * 3.2 + phaseSeed) * (enemy.radius * 0.95);
            const sy = enemy.y + enemy.radius * 0.3 - cycle * (enemy.radius * 2.1);
            const alpha = Math.sin(cycle * Math.PI) * 0.9;
            if (alpha > 0.08) {
              const r = 3.2;
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = '#fef08a';
              ctx.beginPath();
              ctx.moveTo(sx, sy - r);
              ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
              ctx.lineTo(sx + r, sy);
              ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
              ctx.lineTo(sx, sy + r);
              ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
              ctx.lineTo(sx - r, sy);
              ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }

      // Cozy biome micro-behavior visual: Clam Snapper closed shell shield arc
      if (!bossDef && enemy.defId === 'clam_snapper' && enemy.shellClosed) {
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y - hop, enemy.radius + 8, 0, Math.PI * 2);
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#1e3a8a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(enemy.x + enemy.radius * 0.9, enemy.y - enemy.radius * 0.9 - hop, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 9px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🛡️', enemy.x + enemy.radius * 0.9, enemy.y - enemy.radius * 0.9 - hop);
      }

      // Sleek HP bar underneath enemy (Boss HP is rendered prominently in the top HUD Boss Bar)
      if (!bossDef && (enemy.isElite || enemy.hp < enemy.maxHp)) {
        const barW = Math.max(enemy.isElite ? 48 : 36, enemy.radius * 2.15);
        const barH = enemy.isElite ? 8.5 : 7;
        const bx = enemy.x - barW / 2;
        const by = enemy.y + enemy.radius + 11;
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

        ctx.fillStyle = enemy.isElite ? '#facc15' : '#1b1416';
        this.fillRoundedRect(
          ctx,
          bx - (enemy.isElite ? 2.2 : 1.5),
          by - (enemy.isElite ? 2.2 : 1.5),
          barW + (enemy.isElite ? 4.4 : 3),
          barH + (enemy.isElite ? 4.4 : 3),
          3.5,
        );
        if (enemy.isElite) {
          ctx.fillStyle = '#1b1416';
          this.fillRoundedRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 2.5);
        }
        ctx.fillStyle = enemy.isElite ? '#f59e0b' : '#dc2626';
        this.fillRoundedRect(ctx, bx, by, Math.max(2, barW * ratio), barH, 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = enemy.isElite ? '#fef08a' : '#ffffff';
        ctx.fillText(String(Math.ceil(enemy.hp)), enemy.x, by + barH + 2);
      }
      ctx.restore();
    }
  }

  private drawSlashEffects(
    ctx: CanvasRenderingContext2D,
    slashes: readonly SlashArcEffect[],
  ): void {
    for (const slash of slashes) {
      const t = Math.min(1, slash.elapsedSec / slash.durationSec);
      const alpha = (1 - t) * (1 - t * 0.35);
      const weapon = getWeaponDef(slash.weaponId);
      const style = weapon.visual.slashStyle;
      const glow = weapon.visual.glowRgba;
      const halfArcRad = ((slash.arcDeg * Math.PI) / 180) / 2;
      const startAngle = slash.aimAngleRad - halfArcRad;
      const endAngle = slash.aimAngleRad + halfArcRad;
      const outerRadius = slash.range * (0.86 + 0.16 * t);

      ctx.save();
      ctx.globalAlpha = alpha;

      if (style === 'lance_thrust' && !slash.isWeaponProc) {
        // Piercing golden lance beam thrust along aimAngleRad
        ctx.translate(slash.x, slash.y);
        ctx.rotate(slash.aimAngleRad);
        const reach = outerRadius;
        const beamW = Math.max(8, (1 - t * 0.4) * 18);
        const grad = ctx.createLinearGradient(16, 0, reach, 0);
        grad.addColorStop(0, `rgba(${glow}, 0)`);
        grad.addColorStop(0.55, `rgba(${glow}, 0.24)`);
        grad.addColorStop(1, `rgba(255, 251, 235, 0.72)`);
        ctx.beginPath();
        ctx.moveTo(16, -beamW * 0.45);
        ctx.lineTo(reach, 0);
        ctx.lineTo(16, beamW * 0.45);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = 3.0 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(reach, 0);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const fillGrad = ctx.createRadialGradient(
        slash.x,
        slash.y,
        outerRadius * (style === 'wok_ring' ? 0.35 : 0.48),
        slash.x,
        slash.y,
        outerRadius,
      );
      fillGrad.addColorStop(0, `rgba(${glow}, 0)`);
      fillGrad.addColorStop(0.74, `rgba(${glow}, ${slash.isWeaponProc ? 0.11 : 0.065})`);
      fillGrad.addColorStop(1, `rgba(${glow}, ${slash.isWeaponProc ? 0.26 : 0.19})`);

      ctx.beginPath();
      if (slash.arcDeg >= 355) {
        ctx.arc(slash.x, slash.y, outerRadius, 0, Math.PI * 2);
      } else {
        ctx.moveTo(slash.x, slash.y);
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.closePath();
      }
      ctx.fillStyle = fillGrad;
      ctx.fill();

      ctx.beginPath();
      if (slash.arcDeg >= 355) {
        ctx.arc(slash.x, slash.y, outerRadius, 0, Math.PI * 2);
      } else {
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
      }
      ctx.strokeStyle = weapon.visual.primaryColor;
      ctx.lineWidth = (style === 'heavy_cleave' ? 5.2 : 4.0) * (1 - t * 0.45);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      const innerR = outerRadius - (style === 'twin_flurry' ? 9 : 6);
      if (slash.arcDeg >= 355) {
        ctx.arc(slash.x, slash.y, innerR, 0, Math.PI * 2);
      } else {
        ctx.arc(slash.x, slash.y, innerR, startAngle, endAngle);
      }
      ctx.strokeStyle = weapon.visual.secondaryColor;
      ctx.lineWidth = (style === 'twin_flurry' ? 2.6 : 1.9) * (1 - t * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawAimCone(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    arcDeg: number,
    range: number,
    highContrast: boolean,
  ): void {
    const halfArcRad = ((arcDeg * Math.PI) / 180) / 2;
    const startAngle = player.aimAngleRad - halfArcRad;
    const endAngle = player.aimAngleRad + halfArcRad;

    ctx.save();
    ctx.beginPath();
    if (arcDeg >= 355) {
      ctx.arc(player.x, player.y, range, 0, Math.PI * 2);
    } else {
      ctx.moveTo(player.x, player.y);
      ctx.arc(player.x, player.y, range, startAngle, endAngle);
      ctx.closePath();
    }
    const grad = ctx.createRadialGradient(
      player.x,
      player.y,
      player.radius * 0.75,
      player.x,
      player.y,
      range,
    );
    if (highContrast) {
      grad.addColorStop(0, 'rgba(250, 204, 21, 0.08)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0.34)');
    } else {
      grad.addColorStop(0, 'rgba(254, 243, 199, 0)');
      grad.addColorStop(0.62, 'rgba(254, 243, 199, 0.012)');
      grad.addColorStop(0.92, 'rgba(254, 243, 199, 0.035)');
      grad.addColorStop(1, 'rgba(254, 243, 199, 0.052)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    if (highContrast) {
      // High-contrast accessibility mode keeps bold clear rim + radial guides
      ctx.beginPath();
      if (arcDeg >= 355) {
        ctx.arc(player.x, player.y, range, 0, Math.PI * 2);
      } else {
        ctx.arc(player.x, player.y, range, startAngle, endAngle);
      }
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (arcDeg < 355) {
        ctx.beginPath();
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(
          player.x + Math.cos(startAngle) * range,
          player.y + Math.sin(startAngle) * range,
        );
        ctx.moveTo(player.x, player.y);
        ctx.lineTo(
          player.x + Math.cos(endAngle) * range,
          player.y + Math.sin(endAngle) * range,
        );
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      // Ultra-subtle tapered outer crescent sheen (keeps aiming readable while blending cleanly into the floor)
      if (arcDeg >= 355) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, range, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.11)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      } else {
        const segs = 14;
        const step = (endAngle - startAngle) / segs;
        ctx.lineCap = 'round';
        for (let i = 0; i < segs; i += 1) {
          const tMid = (i + 0.5) / segs;
          const taper = Math.pow(Math.sin(tMid * Math.PI), 0.85);
          const alpha = 0.015 + taper * 0.135;
          ctx.beginPath();
          ctx.arc(
            player.x,
            player.y,
            range,
            startAngle + i * step,
            startAngle + (i + 1) * step + 0.008,
          );
          ctx.strokeStyle = `rgba(254, 243, 199, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.9 + taper * 0.45;
          ctx.stroke();
        }
      }

      // Delicate outer-rim center chevron tick indicating exact facing direction
      const tipX = player.x + Math.cos(player.aimAngleRad) * (range + 3.5);
      const tipY = player.y + Math.sin(player.aimAngleRad) * (range + 3.5);
      const backAngle = player.aimAngleRad + Math.PI;
      const wingDist = 5.0;
      const wingSpread = 0.58;
      ctx.beginPath();
      ctx.moveTo(
        tipX + Math.cos(backAngle - wingSpread) * wingDist,
        tipY + Math.sin(backAngle - wingSpread) * wingDist,
      );
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(
        tipX + Math.cos(backAngle + wingSpread) * wingDist,
        tipY + Math.sin(backAngle + wingSpread) * wingDist,
      );
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.22)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    highContrast: boolean,
    invulnerableSec: number,
    hitFlashSec: number,
    _attackCooldownRatio: number,
    latestSlash: SlashArcEffect | null,
    elapsedSec: number,
    showWeapon: boolean = true,
    adrenalineRemainingSec: number = 0,
    cleaverTier: 0 | 1 | 2 | 3 = 0,
    shieldCharges: number = 0,
    feverRemainingSec: number = 0,
    equippedWeaponId: WeaponId = DEFAULT_WEAPON_ID,
  ): void {
    const { x, y, radius, aimAngleRad, isMoving } = player;
    const isSlashing =
      showWeapon &&
      latestSlash !== null &&
      latestSlash.elapsedSec < latestSlash.durationSec * 0.78;
    const walkWave = isMoving ? Math.sin(elapsedSec * 14) : 0;
    const walkBob = isMoving ? Math.abs(walkWave) * 3.2 : 0;
    const idleBreath = !isMoving && !isSlashing ? Math.sin(elapsedSec * 3.2) * 0.022 : 0;
    const squashY = isSlashing
      ? 0.94
      : isMoving
        ? 0.97 + Math.abs(walkWave) * 0.055
        : 1 + idleBreath;
    const squashX = 2 - squashY;
    const faceLeft = showWeapon
      ? Math.cos(aimAngleRad) < -0.18
      : player.vx < -8;

    // 4-frame animation state machine: attack lunge -> 4-step march cycle -> idle
    let chefSpriteUrl: string = CORE_SPRITES.chefKnight;
    if (isSlashing) {
      chefSpriteUrl = CORE_SPRITES.chefKnightAttack;
    } else if (isMoving) {
      const stepIdx = Math.floor(elapsedSec * 9.5) % 4;
      if (stepIdx === 0) chefSpriteUrl = CORE_SPRITES.chefKnightWalk1;
      else if (stepIdx === 2) chefSpriteUrl = CORE_SPRITES.chefKnightWalk2;
    }
    const chefImg =
      this.assets.getReady(chefSpriteUrl) ??
      this.assets.getReady(CORE_SPRITES.chefKnight);
    const activeChefUrl = this.assets.getReady(chefSpriteUrl)
      ? chefSpriteUrl
      : CORE_SPRITES.chefKnight;

    ctx.save();
    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    // Soft feathered grounded contact shadow planted directly under Chef Knight's boots
    const shadowScale = showWeapon ? 1.32 : 1.66;
    const footY = y + radius * (showWeapon ? 0.92 : 1.05);
    this.drawSoftContactShadow(
      ctx,
      x,
      footY - 1,
      radius * (shadowScale - walkBob * 0.03),
      radius * (showWeapon ? 0.44 : 0.5),
      0.46,
    );

    // Wok Fever fiery stove aura + rising embers
    if (showWeapon && feverRemainingSec > 0) {
      const fp = 0.5 + 0.5 * Math.sin(elapsedSec * 15);
      ctx.save();
      const grad = ctx.createRadialGradient(x, y, 4, x, y, radius + 24 + fp * 5);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.34)');
      grad.addColorStop(0.65, 'rgba(249, 115, 22, 0.16)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius + 24 + fp * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.55 + fp * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(x, y + 2, radius + 12 + fp * 2.5, elapsedSec * 3.5, elapsedSec * 3.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let e = 0; e < 4; e += 1) {
        const cyc = (elapsedSec * 1.45 + e * 0.25) % 1;
        const ex = x + Math.cos(elapsedSec * 4.2 + e * 1.7) * (radius + 6);
        const ey = y + 10 - cyc * 46;
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.9;
        ctx.fillStyle = e % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2 - cyc * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Iron Apron Blessing protective sky-blue shield barrier
    if (showWeapon && shieldCharges > 0) {
      const sp = 0.5 + 0.5 * Math.sin(elapsedSec * 6.5);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y + 2, radius + 14 + sp * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.12 + sp * 0.06).toFixed(2)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.72 + sp * 0.22).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // Rolling Pin Adrenaline Boost golden speed aura
    if (showWeapon && adrenalineRemainingSec > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 18);
      ctx.beginPath();
      ctx.arc(x, y + 4, radius + 17 + pulse * 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (highContrast || (showWeapon && hitFlashSec > 0)) {
      ctx.beginPath();
      ctx.arc(x, y + 6, radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = hitFlashSec > 0 ? '#fb7185' : '#22d3ee';
      ctx.lineWidth = highContrast ? 2.8 : 2.2;
      ctx.stroke();
    }

    // Animated held equipped weapon (hand-painted WebP sprite swinging smoothly along aim/slash arc)
    if (showWeapon) {
      const weaponDef = getWeaponDef(equippedWeaponId);
      const isLance = weaponDef.visual.slashStyle === 'lance_thrust';
      let weaponAngle = aimAngleRad + (isLance ? 0.08 : 0.52);
      let thrustForwardPx = 0;
      if (latestSlash) {
        const t = Math.min(1, latestSlash.elapsedSec / latestSlash.durationSec);
        if (isLance) {
          weaponAngle = latestSlash.aimAngleRad;
          thrustForwardPx = Math.sin(t * Math.PI) * 26;
        } else {
          const halfSpan = Math.min(
            Math.PI * 0.75,
            ((latestSlash.arcDeg * Math.PI) / 180) * 0.55,
          );
          weaponAngle = latestSlash.aimAngleRad - halfSpan + halfSpan * 2 * t;
        }
      }
      const weaponImg = this.assets.getReady(getWeaponSpriteUrl(equippedWeaponId));
      if (weaponImg) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(weaponAngle);
        const weaponSize =
          equippedWeaponId === 'skewer_lance'
            ? 56
            : equippedWeaponId === 'cast_iron_wok'
              ? 48
              : 46;
        const holdDist = radius + 16 + thrustForwardPx;
        if (cleaverTier >= 2 || equippedWeaponId === 'starlight_ladle') {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9);
          ctx.fillStyle = `rgba(${weaponDef.visual.glowRgba}, ${(0.22 + pulse * 0.14).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(holdDist, 0, weaponSize * 0.44, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.translate(holdDist, 0);
        // Weapon WebPs are painted diagonally bottom-left -> top-right (-45°), so rotate +45° to point along +X
        ctx.rotate(Math.PI * 0.25);
        ctx.drawImage(
          weaponImg,
          -weaponSize * 0.5,
          -weaponSize * 0.5,
          weaponSize,
          weaponSize,
        );
        ctx.restore();
      } else {
      const bladeReach = 40 + cleaverTier * 3.5;
      const bladeHalfH = 10 + cleaverTier * 1.1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(weaponAngle);

      // Subtle elemental aura glow for Tier 2 (Sunforged) and Tier 3 (Celestial Astral)
      if (cleaverTier >= 2) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 10);
        ctx.save();
        ctx.fillStyle =
          cleaverTier === 3
            ? `rgba(192, 132, 252, ${(0.22 + pulse * 0.14).toFixed(2)})`
            : `rgba(251, 191, 36, ${(0.18 + pulse * 0.12).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(
          radius + 13 + (bladeReach - 13) * 0.55,
          0.5,
          (bladeReach - 10) * 0.65,
          bladeHalfH + 4.5,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }

      // Cleaver handle (evolves wood -> walnut -> gilded crimson -> royal violet-gold)
      ctx.fillStyle =
        cleaverTier === 3
          ? '#4c1d95'
          : cleaverTier === 2
            ? '#7c2d12'
            : cleaverTier === 1
              ? '#5c3317'
              : '#6c3e20';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.6;
      this.fillRoundedRect(ctx, radius, -3.5, 15, 7, 2.2);
      this.strokeRoundedRect(ctx, radius, -3.5, 15, 7, 2.2);

      // Metallic bolster collar for Tier 1+
      if (cleaverTier >= 1) {
        ctx.fillStyle = cleaverTier >= 2 ? '#fbbf24' : '#e2e8f0';
        ctx.fillRect(radius + 11, -4.5, 4.5, 9);
        ctx.strokeRect(radius + 11, -4.5, 4.5, 9);
      }

      // Cleaver blade metallic gradient per evolution tier
      const bladeGrad = ctx.createLinearGradient(
        radius + 13,
        -bladeHalfH,
        radius + bladeReach,
        bladeHalfH + 1,
      );
      if (cleaverTier === 3) {
        bladeGrad.addColorStop(0, '#4f46e5');
        bladeGrad.addColorStop(0.45, '#a855f7');
        bladeGrad.addColorStop(0.82, '#e0e7ff');
        bladeGrad.addColorStop(1, '#fde047');
      } else if (cleaverTier === 2) {
        bladeGrad.addColorStop(0, '#d97706');
        bladeGrad.addColorStop(0.5, '#fef08a');
        bladeGrad.addColorStop(1, '#f59e0b');
      } else if (cleaverTier === 1) {
        bladeGrad.addColorStop(0, '#94a3b8');
        bladeGrad.addColorStop(0.5, '#f0f9ff');
        bladeGrad.addColorStop(1, '#7dd3fc');
      } else {
        bladeGrad.addColorStop(0, '#cbd5e1');
        bladeGrad.addColorStop(0.55, '#f8fafc');
        bladeGrad.addColorStop(1, '#94a3b8');
      }

      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(radius + 13, -5);
      ctx.lineTo(radius + bladeReach, -bladeHalfH);
      ctx.lineTo(radius + bladeReach, bladeHalfH + 1);
      ctx.lineTo(radius + 13, 7.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden ornamental spine trim on Tier 2 & 3
      if (cleaverTier >= 2) {
        ctx.strokeStyle = cleaverTier === 3 ? '#fef08a' : '#b45309';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(radius + 14, -4.5);
        ctx.lineTo(radius + bladeReach - 2, -bladeHalfH + 1.2);
        ctx.stroke();
      }

      // Razor edge specular highlight & signature cleaver hang hole (or jewel eye on Tier 3)
      ctx.fillStyle = cleaverTier === 3 ? '#fef08a' : '#ffffff';
      ctx.fillRect(radius + 15, bladeHalfH - 3.2, bladeReach - 18, 2.5);
      ctx.beginPath();
      ctx.arc(radius + bladeReach - 6, -bladeHalfH + 5.2, 2.4, 0, Math.PI * 2);
      ctx.fillStyle =
        cleaverTier === 3
          ? '#fde047'
          : cleaverTier === 2
            ? '#fef3c7'
            : '#1b1416';
      ctx.fill();
      if (cleaverTier >= 2) {
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
      }
    }

    if (chefImg) {
      const sz = showWeapon ? radius * 4.15 : radius * 6.95;
      ctx.save();
      ctx.translate(x, footY - walkBob);
      ctx.scale((faceLeft ? -1 : 1) * squashX, squashY);
      ctx.drawImage(
        chefImg,
        -sz / 2,
        -sz * 0.957,
        sz,
        sz,
      );
      if (hitFlashSec > 0) {
        const sil = this.assets.getWhiteSilhouette(activeChefUrl);
        if (sil) {
          ctx.globalAlpha = 0.78;
          ctx.drawImage(sil, -sz / 2, -sz * 0.957, sz, sz);
        }
      }
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hitFlashSec > 0 ? '#ffffff' : '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3;
      ctx.stroke();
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
      targets.push({
        x: chest.x,
        y: chest.y,
        spriteUrl: chest.isBigChest
          ? CORE_SPRITES.chestBig
          : CORE_SPRITES.chestGreen,
        color: chest.isBigChest ? '#fde047' : '#4ade80',
        priority: chest.isBigChest ? 0 : 3,
      });
    }
    for (const scroll of payload.scrolls) {
      if (scroll.collected) continue;
      targets.push({
        x: scroll.x,
        y: scroll.y,
        spriteUrl: CORE_SPRITES.recipeScroll,
        color: '#c4b5fd',
        priority: 2,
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
          priority: 2.5,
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
      if (
        sx >= 24 &&
        sx <= this.viewWidth - 24 &&
        sy >= 60 &&
        sy <= this.viewHeight - 24
      ) {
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

  private getStaticBackdropCanvas(
    bgUrl: string,
    bgImg: ReadyCanvasImage,
    sceneId: string,
    width: number,
    height: number,
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const scaleBucket = this.dpr >= 1.45 ? 2 : 1;
    const key = `${bgUrl}|${sceneId}|${width}x${height}|${scaleBucket}`;
    if (this.staticBackdropCanvas && this.staticBackdropKey === key) {
      return this.staticBackdropCanvas;
    }
    try {
      const c = document.createElement('canvas');
      c.width = Math.round(width * scaleBucket);
      c.height = Math.round(height * scaleBucket);
      const bctx = c.getContext('2d');
      if (!bctx) return null;
      bctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in bctx) {
        bctx.imageSmoothingQuality = 'high';
      }
      bctx.scale(scaleBucket, scaleBucket);
      bctx.drawImage(bgImg, 0, 0, width, height);

      // Bake kitchen horizon ambient occlusion shadow once instead of allocating a gradient every frame
      if (sceneId === 'kitchen') {
        const wallSeamY = Math.round(height * 0.65);
        const aoGrad = bctx.createLinearGradient(0, wallSeamY - 12, 0, wallSeamY + 34);
        aoGrad.addColorStop(0, 'rgba(10, 7, 12, 0)');
        aoGrad.addColorStop(0.32, 'rgba(10, 7, 12, 0.56)');
        aoGrad.addColorStop(0.62, 'rgba(10, 7, 12, 0.28)');
        aoGrad.addColorStop(1, 'rgba(10, 7, 12, 0)');
        bctx.fillStyle = aoGrad;
        bctx.fillRect(0, wallSeamY - 12, width, 46);
      }

      this.staticBackdropCanvas = c;
      this.staticBackdropKey = key;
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
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }

  /**
   * World-space dynamic additive light pools aligned to painted torches,
   * cauldron hearth, dungeon archway, descent portals, and player lantern aura.
   */
  private drawWorldLighting(
    ctx: CanvasRenderingContext2D,
    payload: SceneRenderPayload,
  ): void {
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
        this.drawGlowAt(
          ctx,
          '255,168,76',
          w * nx,
          h * ny,
          (isHigh ? 145 : 115) * (1 + flicker * 0.5),
          0.26 + flicker,
        );
      }

      // Warm cauldron firelight & magical dungeon entrance arch glow
      const cauldron = layout.obstacles.find((o) => o.id === 'station_cauldron');
      if (cauldron) {
        const cookingBoost = payload.kitchenState.isCooking ? 0.14 : 0;
        const f = Math.sin(elapsedSec * 9.1) * 0.05;
        this.drawGlowAt(
          ctx,
          '251,146,60',
          cauldron.x + cauldron.width * 0.5,
          cauldron.y + cauldron.height * 0.65,
          155,
          0.24 + cookingBoost + f,
        );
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
    } else if (scene === 'dungeon') {
      const biome = layout.biomeId ?? 'fungal_foyer';
      const lightSpec = BIOME_ATMOSPHERE_SPECS[biome].lights;
      for (let i = 0; i < lightSpec.positions.length; i += 1) {
        const [nx, ny] = lightSpec.positions[i]!;
        const flicker =
          Math.sin(elapsedSec * lightSpec.flickerSpeed + i * lightSpec.phaseStep) *
          0.05;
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
  private drawAtmosphericOverlay(
    ctx: CanvasRenderingContext2D,
    payload: SceneRenderPayload,
  ): void {
    const { scene, layout } = payload;
    if (scene !== 'kitchen' && scene !== 'dungeon') {
      return;
    }
    const modeKey =
      scene === 'kitchen' ? 'kitchen' : (layout.biomeId ?? 'fungal_foyer');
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
          const edgeAlpha =
            this.graphicsQuality === 'low'
              ? 0.22
              : scene === 'kitchen'
                ? 0.34
                : 0.4;
          const vGrad = vctx.createRadialGradient(
            cx,
            cy,
            outerR * 0.48,
            cx,
            cy,
            outerR,
          );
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
                : BIOME_ATMOSPHERE_SPECS[modeKey].overlayTint;
            vctx.fillStyle = tint;
            vctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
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

  /**
   * 2.5D Painter's Algorithm Y-depth pass across dungeon pillars, chests, enemies, and Chef Knight
   * so entities naturally overlap back-to-front by their grounded foot Y coordinate.
   */
  private drawDungeonDepthSorted(
    ctx: CanvasRenderingContext2D,
    payload: SceneRenderPayload,
  ): void {
    type DepthItem =
      | { readonly kind: 'obstacle'; readonly y: number; readonly obs: RectObstacle }
      | { readonly kind: 'chest'; readonly y: number; readonly chest: DungeonChestEntity }
      | { readonly kind: 'curio'; readonly y: number; readonly curio: DungeonCurioEntity }
      | { readonly kind: 'enemy'; readonly y: number; readonly enemy: EnemyEntity }
      | { readonly kind: 'player'; readonly y: number };

    const items: DepthItem[] = [];
    for (const obs of payload.layout.obstacles) {
      items.push({ kind: 'obstacle', y: obs.y + obs.height, obs });
    }
    for (const chest of payload.chests) {
      items.push({ kind: 'chest', y: chest.y + chest.radius * 0.75, chest });
    }
    if (payload.curios) {
      for (const curio of payload.curios) {
        if (!curio.opened) {
          items.push({ kind: 'curio', y: curio.y + curio.radius * 0.75, curio });
        }
      }
    }
    for (const enemy of payload.enemies) {
      items.push({ kind: 'enemy', y: enemy.y + enemy.radius * 0.9, enemy });
    }
    items.push({
      kind: 'player',
      y: payload.player.y + payload.player.radius * 0.92,
    });

    items.sort((a, b) => a.y - b.y);

    const latestSlash =
      payload.slashEffects[payload.slashEffects.length - 1] ?? null;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i]!;
      if (item.kind === 'obstacle') {
        this.drawObstacles(ctx, [item.obs], payload.layout.biomeId, true);
      } else if (item.kind === 'chest') {
        this.drawChests(ctx, [item.chest], payload.elapsedSec);
      } else if (item.kind === 'curio') {
        this.drawCurio(ctx, item.curio, payload.elapsedSec);
      } else if (item.kind === 'enemy') {
        this.drawEnemies(ctx, [item.enemy], payload.elapsedSec);
      } else {
        this.drawPlayer(
          ctx,
          payload.player,
          payload.highContrastOverlay,
          payload.playerInvulnerableSec,
          payload.playerHitFlashSec,
          payload.attackCooldownRatio,
          latestSlash,
          payload.elapsedSec,
          true,
          payload.adrenalineRemainingSec ?? 0,
          payload.cleaverTier ?? 0,
          payload.playerShieldCharges ?? 0,
          payload.feverRemainingSec ?? 0,
          payload.equippedWeaponId ?? DEFAULT_WEAPON_ID,
        );
      }
    }
  }

  /** Renders one-slash smashable Random Dungeon Curios using bespoke hand-drawn 256×256 transparent WebP art. */
  private drawCurio(
    ctx: CanvasRenderingContext2D,
    curio: DungeonCurioEntity,
    elapsedSec: number,
  ): void {
    if (curio.opened) return;
    const { x, y, kind } = curio;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
    const bobY = Math.sin(elapsedSec * 3.8) * 3.2;
    const breath = 1 + Math.sin(elapsedSec * 4.4) * 0.032;

    const palette: Record<
      DungeonCurioEntity['kind'],
      { glow: string; ring: string; spark: string; badgeBg: string; label: string }
    > = {
      ingredient_pot: {
        glow: 'rgba(250, 204, 21, 0.34)',
        ring: 'rgba(254, 240, 138, 0.78)',
        spark: '#fef08a',
        badgeBg: '#78350f',
        label: '🏺 食材瓮',
      },
      time_hourglass: {
        glow: 'rgba(56, 189, 248, 0.34)',
        ring: 'rgba(125, 211, 252, 0.8)',
        spark: '#7dd3fc',
        badgeBg: '#0c4a6e',
        label: '⏳ 时间沙漏',
      },
      spice_barrel: {
        glow: 'rgba(192, 132, 252, 0.34)',
        ring: 'rgba(216, 180, 254, 0.8)',
        spark: '#e9d5ff',
        badgeBg: '#4c1d95',
        label: '🌶️ 香料木桶',
      },
      healing_soup_pot: {
        glow: 'rgba(74, 222, 128, 0.34)',
        ring: 'rgba(134, 239, 172, 0.8)',
        spark: '#86efac',
        badgeBg: '#14532d',
        label: '🍲 高汤锅',
      },
      magnet_brazier: {
        glow: 'rgba(45, 212, 191, 0.34)',
        ring: 'rgba(94, 234, 212, 0.82)',
        spark: '#5eead4',
        badgeBg: '#134e4a',
        label: '🧲 磁力炉',
      },
      chili_jar: {
        glow: 'rgba(249, 115, 22, 0.38)',
        ring: 'rgba(253, 186, 116, 0.85)',
        spark: '#fdba74',
        badgeBg: '#7c2d12',
        label: '🔥 辣椒罐',
      },
    };
    const meta = palette[kind];
    const sprite = this.assets.getReady(getCurioSpriteUrl(kind));
    const footY = y + 20;
    const drawSize = 72;

    ctx.save();
    // Ground contact shadow & radiant aura ring
    this.drawSoftContactShadow(ctx, x, footY, 26, 8.5, 0.48);
    ctx.beginPath();
    ctx.ellipse(x, footY - 1, 31 + pulse * 4, 10.5 + pulse * 1.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = meta.glow;
    ctx.fill();
    ctx.strokeStyle = meta.ring;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bespoke hand-drawn cel-shaded WebP sprite
    if (sprite) {
      ctx.save();
      ctx.translate(x, footY + bobY);
      ctx.scale(2 - breath, breath);
      ctx.drawImage(sprite, -drawSize / 2, -drawSize * 0.92, drawSize, drawSize);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(x, y + bobY, 20, 0, Math.PI * 2);
      ctx.fillStyle = meta.spark;
      ctx.fill();
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Gently rising magical sparkle motes
    for (let s = 0; s < 3; s += 1) {
      const cyc = (elapsedSec * 0.9 + s * 0.33) % 1;
      const sx = x + Math.sin(elapsedSec * 3.2 + s * 2.1) * 24;
      const sy = footY - 14 - cyc * 58;
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.88;
      ctx.fillStyle = s === 0 ? '#ffffff' : meta.spark;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6 - cyc * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Crisp floating label pill above sprite
    const pillY = footY - drawSize - 4 + bobY * 0.7;
    ctx.font = '900 10.5px system-ui, sans-serif';
    const tw = ctx.measureText(meta.label).width + 12;
    ctx.fillStyle = meta.badgeBg;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, pillY - 9, tw, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label, x, pillY + 0.5);
    ctx.restore();
  }

  /** Cozy ambient micro-details in the kitchen: rising torch embers, cauldron wisps, and portal dust motes. */
  private drawKitchenAtmosphere(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const w = layout.width;
    const h = layout.height;
    ctx.save();

    // 1) Gentle rising embers above the 3 painted wall torches
    const torches: readonly [number, number][] = [
      [0.05, 0.37],
      [0.405, 0.37],
      [0.88, 0.37],
    ];
    for (let t = 0; t < torches.length; t += 1) {
      const [nx, ny] = torches[t]!;
      const tx = w * nx;
      const ty = h * ny;
      for (let k = 0; k < 3; k += 1) {
        const cycle = (elapsedSec * 0.52 + t * 0.31 + k * 0.33) % 1;
        const ex = tx + Math.sin(elapsedSec * 2.8 + t * 3 + k * 2) * 8;
        const ey = ty - cycle * 42;
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.72;
        ctx.fillStyle = k === 0 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 - cycle * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2) Rising aromatic steam wisps above the Campfire Cauldron
    const cauldron = layout.obstacles.find((o) => o.id === 'station_cauldron');
    if (cauldron) {
      const cx = cauldron.x + cauldron.width * 0.5;
      const cy = cauldron.y + 18;
      const wispCount = kitchen.isCooking ? 5 : 3;
      for (let i = 0; i < wispCount; i += 1) {
        const cycle = (elapsedSec * (kitchen.isCooking ? 0.58 : 0.34) + i / wispCount) % 1;
        const wx = cx + Math.sin(elapsedSec * 2.1 + i * 1.9) * 14;
        const wy = cy - cycle * 56;
        const wr = 5 + cycle * 9;
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * (kitchen.isCooking ? 0.24 : 0.14);
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3) Subtle violet arcane dust motes drifting by the Dungeon Entrance Archway
    const arch = layout.interactables.find((z) => z.kind === 'dungeon_portal');
    if (arch) {
      const ax = arch.x + arch.width * 0.5;
      const ay = arch.y + arch.height * 0.5;
      for (let i = 0; i < 4; i += 1) {
        const cycle = (elapsedSec * 0.36 + i * 0.25) % 1;
        const mx = ax + Math.cos(elapsedSec * 1.4 + i * 1.7) * 32;
        const my = ay + 24 - cycle * 64;
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.55;
        ctx.fillStyle = '#d8b4fe';
        ctx.beginPath();
        ctx.arc(mx, my, 2.2 - cycle * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawDungeonVignette(
    ctx: CanvasRenderingContext2D,
    hpRatio: number,
    timeRemainingSec: number,
    elapsedSec: number,
  ): void {
    const lowHp = hpRatio > 0 && hpRatio <= 0.3;
    const lowTime = timeRemainingSec > 0 && timeRemainingSec <= 5;
    if (!lowHp && !lowTime) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (lowTime ? 10.5 : 6.2));
    const rgb = lowHp ? '225, 29, 72' : '245, 158, 11';
    const alphaScale = lowHp ? 0.56 + pulse * 0.44 : 0.38 + pulse * 0.38;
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
          const grad = gctx.createRadialGradient(
            cx,
            cy,
            outerR * 0.58,
            cx,
            cy,
            outerR,
          );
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
    const eased = 1 - Math.pow(1 - t, 3);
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

  private drawCursorReticle(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wy: number,
  ): void {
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
