import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TILE_SIZE,
} from '@/config/constants';
import {
  ART_ASSETS,
  CORE_SPRITES,
  ENEMIES_BY_ID,
  getBiomeFloorUrl,
  getDishSpriteUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  getStationSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
  type BiomeId,
} from '@/data';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  EnemyEntity,
  EnemyProjectileEntity,
  HammerSlamVisual,
  LayerPortalEntity,
  LightningBoltVisual,
  LootDropEntity,
  OrbitingSpatulaPos,
  RecipeScrollEntity,
  RollingPinProjectile,
  SlashArcEffect,
} from '@/game/core/DungeonEntities';
import type { GameSceneState } from '@/game/core/EventBus';
import type {
  InteractableZone,
  RectObstacle,
  SceneLayout,
} from '@/game/core/SceneLayout';
import type {
  DepartingGoblin,
  GoblinCustomer,
} from '@/game/systems/CookingSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { AssetManager } from './AssetManager';
import { Camera } from './Camera';
import { EffectsRenderer } from './EffectsRenderer';

export interface KitchenRenderState {
  readonly activeRecipeId: string;
  readonly cookingRecipeId: string | null;
  readonly isCooking: boolean;
  readonly progressRatio: number;
  readonly canAffordActiveRecipe: boolean;
  readonly hasAlternativeCookableRecipe: boolean;
  readonly totalCookedDishes: number;
  readonly seasoningUnlocked: boolean;
  readonly seasoningBags: number;
  readonly seasonedDishCount: number;
  readonly carriedDishId: string | null;
  readonly carriedDishIcon: string | null;
  readonly carriedDishStack: readonly string[];
  readonly goblinCookCount: number;
  readonly goblinServerCount: number;
  readonly claimableQuestCount: number;
  readonly customers: readonly GoblinCustomer[];
  readonly departingCustomers: readonly DepartingGoblin[];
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
  readonly attackCooldownRatio: number;
  readonly enemies: readonly EnemyEntity[];
  readonly enemyProjectiles: readonly EnemyProjectileEntity[];
  readonly traps: readonly ActiveTrapEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly chests: readonly DungeonChestEntity[];
  readonly scrolls: readonly RecipeScrollEntity[];
  readonly descentPortal: LayerPortalEntity | null;
  readonly slashEffects: readonly SlashArcEffect[];
  readonly rollingPins: readonly RollingPinProjectile[];
  readonly lightningBolts: readonly LightningBoltVisual[];
  readonly hammerSlams: readonly HammerSlamVisual[];
  readonly orbitingSpatulas: readonly OrbitingSpatulaPos[];
  readonly kitchenState: KitchenRenderState;
  readonly nearbyInteractable: InteractableZone | null;
  readonly highContrastOverlay: boolean;
  readonly elapsedSec: number;
}

/**
 * Pure HTML5 Canvas 2D cozy hand-drawn storybook renderer (zero React dependencies).
 * Renders painted top-down kitchen & 4-biome dungeon arena backdrops plus bespoke hand-inked
 * SVG sprites for Chef Knight, Goblins, Kitchen Stations, 12 Monsters, 12 Ingredients,
 * 16 Dishes, Chests, Scrolls, and Portals with crisp fallback when assets are loading.
 */
export class CanvasRenderer {
  readonly assets = new AssetManager();
  readonly camera = new Camera();
  readonly effects = new EffectsRenderer();

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext('2d');
    this.assets.preloadAll();
  }

  detach(): void {
    this.canvas = null;
    this.ctx = null;
    this.camera.reset();
    this.effects.clear();
  }

  render(payload: SceneRenderPayload): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }

    const { layout, player, nearbyInteractable, scene, elapsedSec } = payload;
    const camOrigin = this.camera.getRenderOrigin();

    ctx.fillStyle = '#1f150f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.translate(-Math.round(camOrigin.x), -Math.round(camOrigin.y));

    this.drawFloorAndWalls(ctx, layout);
    this.drawInteractables(ctx, layout.interactables, nearbyInteractable, elapsedSec);

    if (scene === 'kitchen') {
      this.drawGoblinCustomers(
        ctx,
        payload.kitchenState.customers,
        payload.kitchenState.departingCustomers,
        elapsedSec,
      );
      this.drawGoblinAssistants(ctx, payload.kitchenState, elapsedSec);
    }

    this.drawObstacles(
      ctx,
      layout.obstacles,
      layout.biomeId,
      scene === 'kitchen' ? payload.kitchenState.seasoningUnlocked : true,
    );

    if (scene === 'kitchen') {
      this.drawCauldronOverlay(ctx, layout.obstacles, payload.kitchenState, elapsedSec);
      this.drawKitchenHints(ctx, layout.obstacles, payload.kitchenState, elapsedSec);
    }

    if (scene === 'dungeon') {
      this.drawTraps(ctx, payload.traps, elapsedSec);
      if (payload.descentPortal) {
        this.drawDescentPortal(ctx, payload.descentPortal, elapsedSec);
      }
      this.drawChests(ctx, payload.chests, elapsedSec);
      this.drawScrolls(ctx, payload.scrolls, elapsedSec);
      this.drawLootDrops(ctx, payload.lootDrops, elapsedSec);
      this.drawHammerSlams(ctx, payload.hammerSlams);
      this.drawEnemies(ctx, payload.enemies, elapsedSec);
      this.drawEnemyProjectiles(ctx, payload.enemyProjectiles);
      this.drawRollingPins(ctx, payload.rollingPins);
      this.drawLightningBolts(ctx, payload.lightningBolts);
    }

    if (scene === 'kitchen' || scene === 'dungeon') {
      if (scene === 'dungeon') {
        this.drawAimCone(
          ctx,
          player,
          payload.attackArcDeg,
          payload.attackRange,
          payload.highContrastOverlay,
        );
        this.drawSlashEffects(ctx, payload.slashEffects);
        this.drawOrbitingSpatulas(ctx, payload.orbitingSpatulas);
      }
      this.drawPlayer(
        ctx,
        player,
        payload.highContrastOverlay,
        payload.playerInvulnerableSec,
        payload.playerHitFlashSec,
        payload.attackCooldownRatio,
        payload.slashEffects[payload.slashEffects.length - 1] ?? null,
        elapsedSec,
      );
      if (
        scene === 'kitchen' &&
        payload.kitchenState.totalCookedDishes > 0
      ) {
        this.drawCarriedDishStack(
          ctx,
          player.x,
          player.y - player.radius - 26,
          payload.kitchenState.carriedDishStack,
          payload.kitchenState.carriedDishId,
          payload.kitchenState.carriedDishIcon ?? '🍲',
          payload.kitchenState.totalCookedDishes,
          payload.kitchenState.seasonedDishCount,
          player.isMoving,
          elapsedSec,
        );
      }
      this.drawCursorReticle(ctx, player.mouseWorldX, player.mouseWorldY);
    }

    this.effects.render(ctx);
    ctx.restore();

    if (scene === 'dungeon') {
      this.drawOffscreenIndicators(ctx, payload, camOrigin, elapsedSec);
      this.drawDungeonVignette(
        ctx,
        payload.playerHpRatio,
        payload.timeRemainingSec,
        elapsedSec,
      );
    }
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

    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, width, height);
      // Subtle contrast veil in dungeon so bright sprites & telegraphs always stay razor clear
      if (layout.sceneId === 'dungeon') {
        ctx.fillStyle = 'rgba(20, 12, 8, 0.16)';
        ctx.fillRect(0, 0, width, height);
      }
      // Crisp hand-inked inner playable boundary rim
      ctx.strokeStyle = 'rgba(43, 27, 18, 0.6)';
      ctx.lineWidth = 4;
      ctx.strokeRect(
        wallThickness,
        wallThickness,
        width - wallThickness * 2,
        height - wallThickness * 2,
      );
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
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 12);
    for (const trap of traps) {
      ctx.save();
      if (trap.phase === 'cooldown') {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(43, 27, 18, 0.36)';
        ctx.fill();
        ctx.strokeStyle = trap.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (trap.phase === 'telegraph') {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = trap.color;
        ctx.globalAlpha = 0.16 + pulse * 0.16;
        ctx.fill();
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 5;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.strokeStyle = trap.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = trap.color;
        ctx.globalAlpha = 0.48;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawEnemyProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: readonly EnemyProjectileEntity[],
  ): void {
    for (const proj of projectiles) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2b1b12';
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
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 3;
      this.fillRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      this.strokeRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      ctx.fillStyle = '#f59e0b';
      this.fillRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 3.5;
      this.strokeRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.5)';
      this.fillRoundedRect(ctx, -w / 2 + 8, -h / 2 + 4, w - 16, 5, 3);
      ctx.restore();
    }
  }

  private drawLightningBolts(
    ctx: CanvasRenderingContext2D,
    bolts: readonly LightningBoltVisual[],
  ): void {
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
        const midX = (prev.x + pt.x) / 2 + (i % 2 === 0 ? 12 : -12);
        const midY = (prev.y + pt.y) / 2 + (i % 2 === 0 ? -10 : 10);
        ctx.lineTo(midX, midY);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 7.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHammerSlams(
    ctx: CanvasRenderingContext2D,
    slams: readonly HammerSlamVisual[],
  ): void {
    const hammerImg = this.assets.getReady(
      `${CORE_SPRITES.chefKnight.replace('chef_knight.svg', 'sig_schnitzel_hammer.svg')}`,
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
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 2;
      ctx.fillRect(-3.5, 2, 7, 15);
      ctx.strokeRect(-3.5, 2, 7, 15);
      ctx.fillStyle = '#f1f5f9';
      this.fillRoundedRect(ctx, -10, -16, 20, 19, 4);
      this.strokeRoundedRect(ctx, -10, -16, 20, 19, 4);
      ctx.restore();
    }
  }

  private drawGoblinAssistants(
    ctx: CanvasRenderingContext2D,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cookImg = this.assets.getReady(CORE_SPRITES.goblinCook);
    const waiterImg = this.assets.getReady(CORE_SPRITES.goblinWaiter);

    for (let i = 0; i < kitchen.goblinCookCount; i += 1) {
      const stir = kitchen.isCooking ? Math.sin(elapsedSec * 11 + i) * 5 : 0;
      const x = 212 + stir * 0.5;
      const y = 308 + i * 48 + Math.sin(elapsedSec * 7 + i) * 2.2;
      if (cookImg) {
        ctx.drawImage(cookImg, x - 22, y - 22, 44, 44);
      } else {
        this.drawMiniAssistantFallback(ctx, x, y, '👨‍🍳');
      }
    }

    for (let i = 0; i < kitchen.goblinServerCount; i += 1) {
      const activeShuttle = kitchen.totalCookedDishes > 0 || kitchen.isCooking;
      const t = activeShuttle
        ? 0.5 + 0.5 * Math.sin(elapsedSec * (1.7 + i * 0.35) + i * 2.1)
        : 0.92;
      const x = 490 + t * (855 - 490);
      const y = 294 + i * 42 + Math.sin(elapsedSec * 12 + i) * 2.5;
      if (waiterImg) {
        ctx.drawImage(waiterImg, x - 22, y - 22, 44, 44);
      } else {
        this.drawMiniAssistantFallback(ctx, x, y, '🍽️');
      }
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
      const label = kitchen.seasoningUnlocked
        ? `🌶️ ×${kitchen.seasoningBags} · 3×售价`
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
        // Soft warm contact shadow beneath hand-drawn station sprite
        ctx.fillStyle = 'rgba(43, 27, 18, 0.34)';
        this.fillRoundedRect(
          ctx,
          obs.x + 6,
          obs.y + obs.height - 14,
          obs.width - 12,
          20,
          10,
        );
        ctx.drawImage(
          stationImg,
          obs.x - 6,
          obs.y - 10,
          obs.width + 12,
          obs.height + 14,
        );

        // Warm parchment wooden signboard plaque under station
        if (obs.labelZh) {
          ctx.globalAlpha = 1;
          const cx = obs.x + obs.width / 2;
          const py = obs.y + obs.height + 12;
          ctx.font = '700 11px system-ui, -apple-system, sans-serif';
          const tw = Math.max(70, ctx.measureText(obs.labelZh).width + 18);
          ctx.fillStyle = isLockedSeasoning ? '#e7e5e4' : '#f8eed6';
          this.fillRoundedRect(ctx, cx - tw / 2, py - 10, tw, 20, 6);
          ctx.strokeStyle = '#3b2516';
          ctx.lineWidth = 2;
          this.strokeRoundedRect(ctx, cx - tw / 2, py - 10, tw, 20, 6);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isLockedSeasoning ? '#57534e' : '#2b1b12';
          ctx.fillText(obs.labelZh, cx, py);
        }
        ctx.restore();
        continue;
      }

      // Hand-inked 3D biome-themed obstacle pillar
      ctx.save();
      const { x, y, width: w, height: h } = obs;
      // Grounded drop shadow
      ctx.fillStyle = 'rgba(20, 12, 8, 0.48)';
      this.fillRoundedRect(ctx, x + 7, y + 10, w, h, 14);

      // Lower front rock/block skirt (darker base)
      const baseColor =
        biomeId === 'candy_caverns'
          ? '#6b3a2e'
          : biomeId === 'seafood_sewers'
            ? '#24464e'
            : biomeId === 'juicy_jungle'
              ? '#3f5228'
              : '#533c2e';
      const topColor =
        biomeId === 'candy_caverns'
          ? '#a86452'
          : biomeId === 'seafood_sewers'
            ? '#3b6d78'
            : biomeId === 'juicy_jungle'
              ? '#637e3c'
              : '#7c5d48';

      ctx.fillStyle = baseColor;
      this.fillRoundedRect(ctx, x, y, w, h, 14);

      // Raised sunlit top plateau
      ctx.fillStyle = topColor;
      this.fillRoundedRect(ctx, x + 4, y + 4, w - 8, h - 18, 10);

      // Soft warm specular sheen on top-left corner
      ctx.fillStyle = 'rgba(255, 248, 230, 0.2)';
      this.fillRoundedRect(ctx, x + 9, y + 8, w - 22, (h - 22) * 0.42, 6);

      // Biome-specific hand-inked surface motifs
      if (biomeId === 'candy_caverns') {
        // Pink frosting cap drizzle + colorful sprinkles
        ctx.fillStyle = '#f9a8d4';
        this.fillRoundedRect(ctx, x + 6, y + 5, w - 12, h * 0.48, 9);
        ctx.beginPath();
        ctx.arc(x + w * 0.28, y + h * 0.52, 8, 0, Math.PI);
        ctx.arc(x + w * 0.55, y + h * 0.55, 10, 0, Math.PI);
        ctx.arc(x + w * 0.78, y + h * 0.5, 7, 0, Math.PI);
        ctx.fill();
        ctx.strokeStyle = '#3b1f1a';
        ctx.lineWidth = 2.5;
        this.strokeRoundedRect(ctx, x + 6, y + 5, w - 12, h * 0.48, 9);
        // Sprinkles
        const sprinkles: [number, number, string][] = [
          [0.25, 0.22, '#fef08a'],
          [0.52, 0.18, '#38bdf8'],
          [0.74, 0.28, '#4ade80'],
          [0.38, 0.36, '#fb923c'],
          [0.64, 0.4, '#fef08a'],
        ];
        for (const [sx, sy, col] of sprinkles) {
          ctx.fillStyle = col;
          ctx.fillRect(x + w * sx - 3, y + h * sy - 1.5, 7, 3.5);
        }
      } else if (biomeId === 'seafood_sewers') {
        // Riveted iron pipe grate lines
        ctx.strokeStyle = '#183036';
        ctx.lineWidth = 3;
        for (let gx = x + 18; gx <= x + w - 18; gx += 16) {
          ctx.beginPath();
          ctx.moveTo(gx, y + 12);
          ctx.lineTo(gx, y + h - 22);
          ctx.stroke();
        }
        ctx.fillStyle = '#94a3b8';
        const rivets: readonly [number, number][] = [
          [x + 12, y + 12],
          [x + w - 12, y + 12],
          [x + 12, y + h - 22],
          [x + w - 12, y + h - 22],
        ];
        for (const [rx, ry] of rivets) {
          ctx.beginPath();
          ctx.arc(rx, ry, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biomeId === 'juicy_jungle') {
        // Carved jungle vine bands & tropical leaf sprout
        ctx.strokeStyle = '#2b3d17';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 12, y + h * 0.42);
        ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.28, x + w - 12, y + h * 0.46);
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.3, y + 14, 9, 5, -0.4, 0, Math.PI * 2);
        ctx.ellipse(x + w * 0.68, y + 18, 8, 4.5, 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Fungal mossy stone cracks & green moss patches
        ctx.strokeStyle = 'rgba(43, 27, 18, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.22, y + h * 0.32);
        ctx.lineTo(x + w * 0.48, y + h * 0.44);
        ctx.lineTo(x + w * 0.62, y + h * 0.34);
        ctx.stroke();
        ctx.fillStyle = '#65a30d';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.26, y + 13, 11, 5.5, -0.2, 0, Math.PI * 2);
        ctx.ellipse(x + w * 0.72, y + h - 24, 9, 4.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bold hand-inked outer sepia outline
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 4.5;
      this.strokeRoundedRect(ctx, x, y, w, h, 14);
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

    ctx.save();
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius + 9 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fill();

    if (portalImg) {
      ctx.save();
      ctx.translate(portal.x, portal.y);
      ctx.rotate(elapsedSec * 0.9);
      const sz = (portal.radius + 8) * 2;
      ctx.drawImage(portalImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, portal.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.fillStyle = '#f8eed6';
    this.fillRoundedRect(ctx, portal.x - 56, portal.y - portal.radius - 30, 112, 22, 7);
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2.2;
    this.strokeRoundedRect(ctx, portal.x - 56, portal.y - portal.radius - 30, 112, 22, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = '800 11px system-ui, -apple-system, sans-serif';
    ctx.fillText(`前往第 ${portal.targetLayer} 层`, portal.x, portal.y - portal.radius - 19);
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
      const spriteUrl = chest.opened
        ? CORE_SPRITES.chestGreenOpen
        : chest.isBigChest
          ? CORE_SPRITES.chestBig
          : CORE_SPRITES.chestGreen;
      const img = this.assets.getReady(spriteUrl);

      ctx.save();
      if (chest.opened) {
        ctx.globalAlpha = 0.65;
      } else if (chest.isBigChest) {
        ctx.beginPath();
        ctx.arc(chest.x, chest.y, r + 14 + pulse * 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      if (img) {
        const sz = chest.isBigChest ? r * 2.8 : r * 2.5;
        ctx.drawImage(img, chest.x - sz / 2, chest.y - sz / 2, sz, sz);
      } else {
        const w = r * 1.9;
        const h = r * 1.45;
        ctx.fillStyle = chest.isBigChest ? '#ca8a04' : '#78350f';
        this.fillRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 3;
        this.strokeRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
      }

      if (!chest.opened && chest.isBigChest) {
        ctx.fillStyle = '#fef3c7';
        this.fillRoundedRect(ctx, chest.x - 48, chest.y - r - 28, 96, 22, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2.2;
        this.strokeRoundedRect(ctx, chest.x - 48, chest.y - r - 28, 96, 22, 7);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#92400e';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.fillText('通关大宝箱', chest.x, chest.y - r - 17);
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
    const topY = cauldron.y - 18;

    ctx.save();

    if (kitchen.isCooking) {
      const glow = 0.45 + 0.35 * Math.sin(elapsedSec * 10);
      ctx.strokeStyle = `rgba(251, 146, 60, ${glow.toFixed(2)})`;
      ctx.lineWidth = 4;
      this.strokeRoundedRect(
        ctx,
        cauldron.x - 6,
        cauldron.y - 6,
        cauldron.width + 12,
        cauldron.height + 12,
        16,
      );

      const barW = cauldron.width - 10;
      const barH = 11;
      const bx = cauldron.x + 5;
      const by = cauldron.y + cauldron.height - 10;
      ctx.fillStyle = '#2b1b12';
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

    const label = recipe
      ? `${recipe.nameZh}${
          kitchen.isCooking
            ? ` ${Math.round(kitchen.progressRatio * 100)}%`
            : kitchen.canAffordActiveRecipe
              ? ' · 可煮'
              : ' · 缺料'
        }`
      : '大锅空闲';

    ctx.font = '800 11px system-ui, -apple-system, sans-serif';
    const textW = Math.max(108, ctx.measureText(label).width + 36);
    ctx.fillStyle = '#f8eed6';
    this.fillRoundedRect(ctx, cx - textW / 2, topY - 13, textW, 24, 8);
    ctx.strokeStyle = kitchen.isCooking
      ? '#ea580c'
      : kitchen.canAffordActiveRecipe
        ? '#15803d'
        : '#3b2516';
    ctx.lineWidth = 2.2;
    this.strokeRoundedRect(ctx, cx - textW / 2, topY - 13, textW, 24, 8);

    if (dishImg) {
      ctx.drawImage(dishImg, cx - textW / 2 + 5, topY - 10, 18, 18);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = kitchen.isCooking
      ? '#9a3412'
      : kitchen.canAffordActiveRecipe
        ? '#14532d'
        : '#44403c';
    ctx.fillText(label, cx + (dishImg ? 8 : 0), topY - 1);
    ctx.restore();
  }

  private drawGoblinCustomers(
    ctx: CanvasRenderingContext2D,
    customers: readonly GoblinCustomer[],
    departing: readonly DepartingGoblin[],
    elapsedSec: number,
  ): void {
    const goblinImg = this.assets.getReady(CORE_SPRITES.goblinCustomer);
    const bowlImg = this.assets.getReady(getDishSpriteUrl('mushroom_soup'));

    for (const goblin of customers) {
      const bob = Math.sin(elapsedSec * 4.5 + goblin.slotIndex) * 2.5;
      const gx = goblin.x;
      const gy = goblin.y + bob;

      ctx.save();
      if (goblinImg) {
        ctx.drawImage(goblinImg, gx - 24, gy - 24, 48, 48);
      } else {
        ctx.beginPath();
        ctx.arc(gx, gy, 16, 0, Math.PI * 2);
        ctx.fillStyle = '#4ade80';
        ctx.fill();
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      if (goblin.slotIndex === 0) {
        const bx = gx;
        const by = gy - 32;
        ctx.fillStyle = '#fffbeb';
        ctx.strokeStyle = '#3b2516';
        ctx.lineWidth = 2;
        this.fillRoundedRect(ctx, bx - 16, by - 12, 32, 22, 8);
        this.strokeRoundedRect(ctx, bx - 16, by - 12, 32, 22, 8);
        if (bowlImg) {
          ctx.drawImage(bowlImg, bx - 9, by - 10, 18, 18);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '12px system-ui, sans-serif';
          ctx.fillText('🍲', bx, by - 1);
        }
      }
      ctx.restore();
    }

    for (const dep of departing) {
      const alpha = Math.max(0, Math.min(1, dep.remainingSec / 0.9));
      const dishImg = this.assets.getReady(getDishSpriteUrl(dep.recipeId));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (goblinImg) {
        ctx.drawImage(goblinImg, dep.x - 21, dep.y - 21, 42, 42);
      }
      if (dishImg) {
        ctx.drawImage(dishImg, dep.x - 11, dep.y - 38, 22, 22);
      }
      ctx.restore();
    }
  }

  /**
   * Iconic original Chef Knight visual: piles each carried dish bowl upward atop
   * the chef's toque with playful walking sway, golden sparkle aura for 3x seasoned
   * dishes, and a tidy count pill above the stack.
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
    isMoving: boolean,
    elapsedSec: number,
  ): void {
    const visibleCount = Math.min(8, Math.max(1, dishStack.length || totalCount));
    const stepY = 12;
    const clampedSeasoned = Math.max(0, Math.min(totalCount, seasonedCount));
    ctx.save();

    let topX = x;
    let topY = baseY;

    for (let idx = 0; idx < visibleCount; idx += 1) {
      const rid = dishStack[idx] ?? fallbackDishId;
      const swayAmp = isMoving ? 1.8 * (idx + 1) : 0.45 * (idx + 1);
      const swayX = Math.sin(elapsedSec * (isMoving ? 11 : 3.2) - idx * 0.45) * swayAmp;
      const bx = x + swayX;
      const by = baseY - idx * stepY;
      topX = bx;
      topY = by;

      const isTopSeasoned =
        clampedSeasoned > 0 && idx >= visibleCount - clampedSeasoned;

      // Subtle ceramic rim shadow between stacked plates
      ctx.fillStyle = 'rgba(43, 27, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(bx, by + 6, 13, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isTopSeasoned) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9 + idx);
        ctx.beginPath();
        ctx.arc(bx, by, 15 + pulse * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(250, 204, 21, ${(0.24 + pulse * 0.16).toFixed(2)})`;
        ctx.fill();
      }

      const dishImg = rid ? this.assets.getReady(getDishSpriteUrl(rid)) : null;
      if (dishImg) {
        ctx.drawImage(dishImg, bx - 15, by - 15, 30, 30);
      } else {
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#3b2516';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, 12, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(fallbackIcon, bx, by);
      }
    }

    // Compact wooden count pill hovering cleanly above the top bowl
    const label =
      clampedSeasoned > 0 ? `✨×${totalCount} (3×)` : `×${totalCount}`;
    ctx.font = '800 11px ui-monospace, SFMono-Regular, system-ui, sans-serif';
    const w = Math.max(34, ctx.measureText(label).width + 14);
    const pillY = topY - 22;
    ctx.fillStyle = clampedSeasoned > 0 ? '#fef08a' : '#fef3c7';
    this.fillRoundedRect(ctx, topX - w / 2, pillY - 9, w, 18, 7);
    ctx.strokeStyle = clampedSeasoned > 0 ? '#b45309' : '#3b2516';
    ctx.lineWidth = 2;
    this.strokeRoundedRect(ctx, topX - w / 2, pillY - 9, w, 18, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#78350f';
    ctx.fillText(label, topX, pillY + 0.5);
    ctx.restore();
  }

  private drawInteractables(
    ctx: CanvasRenderingContext2D,
    zones: readonly InteractableZone[],
    nearby: InteractableZone | null,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);

    for (const zone of zones) {
      const isNearby = nearby?.id === zone.id;
      const isPortal =
        zone.kind === 'dungeon_portal' || zone.kind === 'kitchen_exit';

      if (isPortal) {
        ctx.save();
        // Hand-drawn wooden tavern archway plaque
        ctx.fillStyle = isNearby ? '#78350f' : '#5c2e14';
        this.fillRoundedRect(ctx, zone.x, zone.y, zone.width, zone.height, 14);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
        this.fillRoundedRect(
          ctx,
          zone.x + 5,
          zone.y + 5,
          zone.width - 10,
          zone.height * 0.45,
          9,
        );

        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 4;
        this.strokeRoundedRect(ctx, zone.x, zone.y, zone.width, zone.height, 14);
        ctx.strokeStyle = isNearby ? '#fde047' : '#d97706';
        ctx.lineWidth = 2;
        this.strokeRoundedRect(
          ctx,
          zone.x + 4,
          zone.y + 4,
          zone.width - 8,
          zone.height - 8,
          10,
        );

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef3c7';
        ctx.font = '800 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          `${zone.icon} ${zone.labelZh}`,
          zone.x + zone.width / 2,
          zone.y + zone.height / 2,
        );
        ctx.restore();
      }

      if (isNearby) {
        ctx.save();
        const expand = 6 + pulse * 4;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 5]);
        this.strokeRoundedRect(
          ctx,
          zone.x - expand,
          zone.y - expand,
          zone.width + expand * 2,
          zone.height + expand * 2,
          14,
        );
        ctx.setLineDash([]);

        const badgeX = zone.x + zone.width / 2;
        const badgeY =
          zone.kind === 'cauldron'
            ? zone.y + zone.height + 34 + pulse * 2
            : zone.y - 18 - pulse * 2;
        ctx.fillStyle = '#f8eed6';
        this.fillRoundedRect(ctx, badgeX - 38, badgeY - 11, 76, 22, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2;
        this.strokeRoundedRect(ctx, badgeX - 38, badgeY - 11, 76, 22, 7);

        ctx.fillStyle = '#78350f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 11px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText('[E] 交互', badgeX, badgeY);
        ctx.restore();
      }
    }
  }

  private drawLootDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly LootDropEntity[],
    elapsedSec: number,
  ): void {
    for (const drop of drops) {
      const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
      const ingImg = this.assets.getReady(getIngredientSpriteUrl(drop.ingredientId));
      const bob = Math.sin(elapsedSec * 6 + drop.x * 0.05) * 3;
      const y = drop.y + bob;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + 12, 11, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(43, 27, 18, 0.36)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(drop.x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.45)';
      ctx.fill();
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (ingImg) {
        ctx.drawImage(ingImg, drop.x - 14, y - 14, 28, 28);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText(ing?.visual.icon ?? '🧺', drop.x, y + 1);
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
      const def = ENEMIES_BY_ID.get(enemy.defId);
      const img = this.assets.getReady(getEnemySpriteUrl(enemy.defId));
      const isFlashing = enemy.hitFlashTimerSec > 0;
      const isChargingTelegraph = enemy.chargePhase === 'telegraph';
      const hop =
        enemy.moveSpeed > 0
          ? Math.abs(Math.sin(elapsedSec * 9 + enemy.x * 0.05)) * 3.5
          : 0;

      ctx.save();
      if (isChargingTelegraph) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
        if (def?.aiType === 'snapper') {
          const snapR = def.aiParams?.['snapRange'] ?? 84;
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, snapR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + pulse * 0.1})`;
          ctx.fill();
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, enemy.radius + 9 + pulse * 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      if (img) {
        const sz = enemy.radius * 2.65;
        ctx.drawImage(img, enemy.x - sz / 2, enemy.y - sz / 2 - hop, sz, sz);
        if (isFlashing) {
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y - hop, enemy.radius * 0.95, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
        ctx.fillStyle = isFlashing
          ? '#ffffff'
          : (def?.visual.fillColor ?? '#ef4444');
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#2b1b12';
        ctx.stroke();
      }

      if (enemy.hp < enemy.maxHp) {
        const barW = Math.max(30, enemy.radius * 1.9);
        const barH = 6;
        const bx = enemy.x - barW / 2;
        const by = enemy.y - enemy.radius - 16;
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

        ctx.fillStyle = '#2b1b12';
        this.fillRoundedRect(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 3);
        ctx.fillStyle = '#ef4444';
        this.fillRoundedRect(ctx, bx, by, Math.max(2, barW * ratio), barH, 2);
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
      const alpha = 1 - t;
      const halfArcRad = ((slash.arcDeg * Math.PI) / 180) / 2;
      const startAngle = slash.aimAngleRad - halfArcRad;
      const endAngle = slash.aimAngleRad + halfArcRad;
      const outerRadius = slash.range * (0.85 + 0.2 * t);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(slash.x, slash.y);
      ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.5)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6 * (1 - t * 0.5);
      ctx.lineCap = 'round';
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
    ctx.fillStyle = highContrast
      ? 'rgba(250, 204, 21, 0.34)'
      : 'rgba(251, 191, 36, 0.16)';
    ctx.fill();

    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(43, 27, 18, 0.88)';
    ctx.lineWidth = highContrast ? 6 : 4.5;
    ctx.stroke();

    ctx.strokeStyle = highContrast ? '#ffffff' : '#fef08a';
    ctx.lineWidth = highContrast ? 3 : 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(
      player.x + Math.cos(player.aimAngleRad) * (player.radius + 8),
      player.y + Math.sin(player.aimAngleRad) * (player.radius + 8),
    );
    ctx.lineTo(
      player.x + Math.cos(player.aimAngleRad) * (range + 8),
      player.y + Math.sin(player.aimAngleRad) * (range + 8),
    );
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    highContrast: boolean,
    invulnerableSec: number,
    hitFlashSec: number,
    attackCooldownRatio: number,
    latestSlash: SlashArcEffect | null,
    elapsedSec: number,
  ): void {
    const { x, y, radius, aimAngleRad, isMoving } = player;
    const walkBob = isMoving ? Math.abs(Math.sin(elapsedSec * 14)) * 3.5 : 0;
    const chefImg = this.assets.getReady(CORE_SPRITES.chefKnight);

    ctx.save();
    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    // High-contrast beacon ring under Chef Knight so hero always stands out in swarms
    ctx.beginPath();
    ctx.arc(x, y + 6, radius + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle =
      hitFlashSec > 0 ? '#fb7185' : highContrast ? '#22d3ee' : '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Animated held golden spatula swinging through attack arc
    let weaponAngle = aimAngleRad + 0.52;
    if (latestSlash) {
      const t = Math.min(1, latestSlash.elapsedSec / latestSlash.durationSec);
      const halfSpan = Math.min(
        Math.PI * 0.75,
        ((latestSlash.arcDeg * Math.PI) / 180) * 0.55,
      );
      weaponAngle = latestSlash.aimAngleRad - halfSpan + halfSpan * 2 * t;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(weaponAngle);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2;
    ctx.fillRect(radius - 2, -2.5, 16, 5);
    ctx.strokeRect(radius - 2, -2.5, 16, 5);
    ctx.fillStyle = '#fef08a';
    this.fillRoundedRect(ctx, radius + 12, -7.5, 16, 15, 3.5);
    this.strokeRoundedRect(ctx, radius + 12, -7.5, 16, 15, 3.5);
    ctx.restore();

    if (chefImg) {
      const sz = radius * 3.1;
      ctx.drawImage(chefImg, x - sz / 2, y - sz / 2 - 4 - walkBob, sz, sz);
      if (hitFlashSec > 0) {
        ctx.beginPath();
        ctx.arc(x, y - walkBob, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hitFlashSec > 0 ? '#ffffff' : '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#2b1b12';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    if (attackCooldownRatio > 0.02) {
      ctx.beginPath();
      ctx.arc(
        x,
        y + 6,
        radius + 8,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (1 - attackCooldownRatio),
      );
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    const tipX = x + Math.cos(aimAngleRad) * (radius + 11);
    const tipY = y + Math.sin(aimAngleRad) * (radius + 11);
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2;
    ctx.stroke();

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
        sx <= CANVAS_WIDTH - 24 &&
        sy >= 60 &&
        sy <= CANVAS_HEIGHT - 24
      ) {
        continue;
      }

      const cx = CANVAS_WIDTH / 2;
      const cy = CANVAS_HEIGHT / 2;
      const angle = Math.atan2(sy - cy, sx - cx);
      const clampedX = Math.max(padLeft, Math.min(CANVAS_WIDTH - padRight, sx));
      const clampedY = Math.max(padTop, Math.min(CANVAS_HEIGHT - padBottom, sy));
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

  private drawDungeonVignette(
    ctx: CanvasRenderingContext2D,
    hpRatio: number,
    timeRemainingSec: number,
    elapsedSec: number,
  ): void {
    const lowHp = hpRatio > 0 && hpRatio <= 0.3;
    const lowTime = timeRemainingSec > 0 && timeRemainingSec <= 5;
    if (!lowHp && !lowTime) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (lowTime ? 10 : 6));
    const color = lowHp
      ? `rgba(225, 29, 72, ${(0.18 + pulse * 0.16).toFixed(3)})`
      : `rgba(245, 158, 11, ${(0.14 + pulse * 0.14).toFixed(3)})`;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, CANVAS_WIDTH - 14, CANVAS_HEIGHT - 14);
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
