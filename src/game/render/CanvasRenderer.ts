import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TILE_SIZE,
} from '@/config/constants';
import { ENEMIES_BY_ID, INGREDIENTS_BY_ID, RECIPES_BY_ID } from '@/data';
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
  readonly carriedDishIcon: string | null;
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
 * Pure HTML5 Canvas 2D top-down warm fantasy renderer (zero React dependencies).
 * Enforces high-contrast outlines on both the Chef Knight avatar and sweeping aim-cone edges,
 * biome floor decorations, animated spatula swings, goblin assistant shuttles,
 * off-screen objective indicator arrows, and low-HP/low-time vignette alerts.
 */
export class CanvasRenderer {
  readonly camera = new Camera();
  readonly effects = new EffectsRenderer();

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext('2d');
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

    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.translate(-Math.round(camOrigin.x), -Math.round(camOrigin.y));

    this.drawFloorAndWalls(ctx, layout, elapsedSec);
    this.drawBiomeDecor(ctx, layout, elapsedSec);
    this.drawInteractables(ctx, layout.interactables, nearbyInteractable, elapsedSec);

    if (scene === 'kitchen') {
      this.drawGoblinCustomers(
        ctx,
        payload.kitchenState.customers,
        payload.kitchenState.departingCustomers,
        elapsedSec,
      );
      this.drawGoblinAssistants(
        ctx,
        payload.kitchenState,
        elapsedSec,
      );
    }

    this.drawObstacles(ctx, layout.obstacles);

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
        this.drawCarriedDishBadge(
          ctx,
          player.x,
          player.y - player.radius - 24,
          payload.kitchenState.carriedDishIcon ?? '🍲',
          payload.kitchenState.totalCookedDishes,
        );
      }
      this.drawCursorReticle(ctx, player.mouseWorldX, player.mouseWorldY);
    }

    this.effects.render(ctx);
    ctx.restore();

    // Screen-space overlays (dungeon objective arrows & urgency vignette)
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
    _elapsedSec: number,
  ): void {
    const { width, height, wallThickness } = layout;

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

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(layout.titleZh, width / 2, height / 2);
    ctx.restore();
  }

  /** Purely cosmetic warm hand-painted biome & kitchen atmosphere details. */
  private drawBiomeDecor(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    elapsedSec: number,
  ): void {
    ctx.save();
    if (layout.sceneId === 'kitchen') {
      // Cozy woven hearth rug in center of kitchen
      const rugX = layout.width / 2 - 150;
      const rugY = 360;
      ctx.fillStyle = 'rgba(180, 83, 9, 0.22)';
      this.fillRoundedRect(ctx, rugX, rugY, 300, 128, 20);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      this.strokeRoundedRect(ctx, rugX + 8, rugY + 8, 284, 112, 14);
      ctx.setLineDash([]);

      // Warm lantern glow halos in four kitchen corners
      const corners = [
        [layout.wallThickness + 28, layout.wallThickness + 28],
        [layout.width - layout.wallThickness - 28, layout.wallThickness + 28],
        [layout.wallThickness + 28, layout.height - layout.wallThickness - 28],
        [
          layout.width - layout.wallThickness - 28,
          layout.height - layout.wallThickness - 28,
        ],
      ] as const;
      const flicker = 0.88 + 0.12 * Math.sin(elapsedSec * 7);
      for (const [lx, ly] of corners) {
        const grad = ctx.createRadialGradient(lx, ly, 4, lx, ly, 76);
        grad.addColorStop(0, `rgba(251, 191, 36, ${(0.22 * flicker).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lx, ly, 76, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const innerX = layout.wallThickness + 48;
    const innerY = layout.wallThickness + 64;
    const spanW = layout.width - (layout.wallThickness + 48) * 2;
    const spanH = layout.height - (layout.wallThickness + 64) * 2;

    if (layout.biomeId === 'fungal_foyer') {
      // Soft glowing mushroom spore rings
      for (let i = 0; i < 12; i += 1) {
        const fx = innerX + ((i * 239 + 91) % Math.max(100, spanW));
        const fy = innerY + ((i * 173 + 53) % Math.max(100, spanH));
        ctx.beginPath();
        ctx.arc(fx, fy, 16 + (i % 3) * 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(217, 119, 87, 0.08)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(fx + 5, fy - 4, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(253, 230, 138, 0.22)';
        ctx.fill();
      }
    } else if (layout.biomeId === 'seafood_sewers') {
      // Iron drainage grates & gentle turquoise ripples
      for (let i = 0; i < 8; i += 1) {
        const gx = innerX + ((i * 271 + 70) % Math.max(100, spanW));
        const gy = innerY + ((i * 197 + 60) % Math.max(100, spanH));
        ctx.fillStyle = 'rgba(6, 182, 212, 0.1)';
        this.fillRoundedRect(ctx, gx - 24, gy - 16, 48, 32, 6);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 1.5;
        for (let bar = -16; bar <= 16; bar += 8) {
          ctx.beginPath();
          ctx.moveTo(gx + bar, gy - 13);
          ctx.lineTo(gx + bar, gy + 13);
          ctx.stroke();
        }
      }
    } else if (layout.biomeId === 'juicy_jungle') {
      // Decorative tropical foliage pads
      for (let i = 0; i < 12; i += 1) {
        const jx = innerX + ((i * 257 + 64) % Math.max(100, spanW));
        const jy = innerY + ((i * 181 + 88) % Math.max(100, spanH));
        ctx.save();
        ctx.translate(jx, jy);
        ctx.rotate((i * 0.9) % (Math.PI * 2));
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(132, 204, 22, 0.11)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(190, 242, 100, 0.18)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
        ctx.restore();
      }
    } else if (layout.biomeId === 'candy_caverns') {
      // Pastel frosting swirls & festive sprinkles
      const sprinkleColors = ['#f472b6', '#fde047', '#38bdf8', '#a7f3d0'];
      for (let i = 0; i < 14; i += 1) {
        const cx = innerX + ((i * 263 + 80) % Math.max(100, spanW));
        const cy = innerY + ((i * 191 + 75) % Math.max(100, spanH));
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 1.4);
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.18)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = sprinkleColors[i % sprinkleColors.length]!;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(cx + 8, cy - 6, 8, 3);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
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
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fill();
        ctx.strokeStyle = trap.color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (trap.phase === 'telegraph') {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = trap.color;
        ctx.globalAlpha = 0.12 + pulse * 0.14;
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = trap.color;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
        ctx.fillStyle = trap.color;
        ctx.globalAlpha = 0.44;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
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
      ctx.arc(proj.x, proj.y, proj.radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = '#0c0a09';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fillStyle = proj.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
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

      const w = pin.halfWidth * 1.7;
      const h = 22;
      ctx.fillStyle = '#92400e';
      this.fillRoundedRect(ctx, -w / 2 - 14, -5, w + 28, 10, 4);
      ctx.fillStyle = '#f59e0b';
      this.fillRoundedRect(ctx, -w / 2, -h / 2, w, h, 8);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2.5;
      this.strokeRoundedRect(ctx, -w / 2, -h / 2, w, h, 8);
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
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHammerSlams(
    ctx: CanvasRenderingContext2D,
    slams: readonly HammerSlamVisual[],
  ): void {
    for (const slam of slams) {
      const t = Math.min(1, slam.elapsedSec / slam.durationSec);
      const r = slam.radius * (0.4 + 0.65 * t);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(slam.x, slam.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.34)';
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 6 * (1 - t * 0.5);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '34px system-ui, sans-serif';
      ctx.fillText('🔨', slam.x, slam.y);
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
      ctx.fillRect(-3, 2, 6, 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#0c0a09';
      ctx.lineWidth = 2;
      this.fillRoundedRect(ctx, -9, -15, 18, 18, 4);
      this.strokeRoundedRect(ctx, -9, -15, 18, 18, 4);
      ctx.restore();
    }
  }

  private drawGoblinAssistants(
    ctx: CanvasRenderingContext2D,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    // Sous-Chef goblins beside Cauldron with stirring ladle motion
    for (let i = 0; i < kitchen.goblinCookCount; i += 1) {
      const stir = kitchen.isCooking ? Math.sin(elapsedSec * 11 + i) * 5 : 0;
      const x = 212 + stir * 0.5;
      const y = 308 + i * 44 + Math.sin(elapsedSec * 7 + i) * 2;
      this.drawMiniAssistantGoblin(ctx, x, y, '👨‍🍳');
      if (kitchen.isCooking) {
        ctx.save();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 10, y);
        ctx.lineTo(x + 36, y - 6 + stir);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Waiter goblins shuttle briskly between Cauldron & Serving Counter carrying sizzling dishes
    for (let i = 0; i < kitchen.goblinServerCount; i += 1) {
      const activeShuttle = kitchen.totalCookedDishes > 0 || kitchen.isCooking;
      const t = activeShuttle
        ? 0.5 + 0.5 * Math.sin(elapsedSec * (1.7 + i * 0.35) + i * 2.1)
        : 0.92;
      const x = 490 + t * (855 - 490);
      const y = 294 + i * 38 + Math.sin(elapsedSec * 12 + i) * 2.5;
      this.drawMiniAssistantGoblin(
        ctx,
        x,
        y,
        kitchen.totalCookedDishes > 0 ? (kitchen.carriedDishIcon ?? '🍲') : '🍽️',
      );
    }
  }

  private drawMiniAssistantGoblin(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    badge: string,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 12, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y - 10, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(badge, x, y + 2);
    ctx.restore();
  }

  private drawKitchenHints(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6);

    // Highlight Recipe Book when selected high-tier recipe lacks ingredients but another unlocked recipe IS cookable
    if (kitchen.hasAlternativeCookableRecipe && !kitchen.isCooking) {
      const book = obstacles.find((o) => o.id === 'station_recipe_book');
      if (book) {
        const bx = book.x + book.width / 2;
        const by = book.y - 14 - pulse * 3;
        ctx.save();
        ctx.fillStyle = '#2e1065';
        this.fillRoundedRect(ctx, bx - 44, by - 11, 88, 20, 6);
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 1.6;
        this.strokeRoundedRect(ctx, bx - 44, by - 11, 88, 20, 6);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ede9fe';
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.fillText('📖 可切其他菜', bx, by - 1);
        ctx.restore();
      }
    }

    // Highlight Quest Board when Red Gem quests are ready to claim
    if (kitchen.claimableQuestCount > 0) {
      const board = obstacles.find((o) => o.id === 'station_quest_board');
      if (board) {
        const qx = board.x + board.width - 8;
        const qy = board.y + 8 - pulse * 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(qx, qy, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#e11d48';
        ctx.fill();
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 11px ui-monospace, monospace';
        ctx.fillText(String(kitchen.claimableQuestCount), qx, qy + 0.5);
        ctx.restore();
      }
    }
  }

  private drawObstacles(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
  ): void {
    for (const obs of obstacles) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      this.fillRoundedRect(ctx, obs.x + 4, obs.y + 6, obs.width, obs.height, 10);

      ctx.fillStyle = obs.fillColor;
      this.fillRoundedRect(ctx, obs.x, obs.y, obs.width, obs.height, 10);

      ctx.strokeStyle = obs.strokeColor;
      ctx.lineWidth = 2.5;
      this.strokeRoundedRect(ctx, obs.x, obs.y, obs.width, obs.height, 10);

      const cx = obs.x + obs.width / 2;
      const cy = obs.y + obs.height / 2;
      if (obs.icon) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '26px system-ui, sans-serif';
        ctx.fillText(obs.icon, cx, obs.labelZh ? cy - 10 : cy);
        ctx.restore();
      }
      if (obs.labelZh) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fef3c7';
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        ctx.fillText(obs.labelZh, cx, cy + 20);
        ctx.restore();
      }
    }
  }

  private drawDescentPortal(
    ctx: CanvasRenderingContext2D,
    portal: LayerPortalEntity,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);
    ctx.save();

    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius + 8 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1b4b';
    ctx.fill();
    ctx.strokeStyle = '#a5f3fc';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('🌀', portal.x, portal.y);

    ctx.fillStyle = '#0c0a09';
    this.fillRoundedRect(ctx, portal.x - 54, portal.y - portal.radius - 28, 108, 22, 6);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    this.strokeRoundedRect(ctx, portal.x - 54, portal.y - portal.radius - 28, 108, 22, 6);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillText(`前往第 ${portal.targetLayer} 层`, portal.x, portal.y - portal.radius - 17);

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
      ctx.save();

      if (chest.opened) {
        ctx.globalAlpha = 0.42;
      } else if (chest.isBigChest) {
        ctx.beginPath();
        ctx.arc(chest.x, chest.y, r + 10 + pulse * 5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      const w = r * 1.9;
      const h = r * 1.45;
      ctx.fillStyle = chest.isBigChest ? '#ca8a04' : '#78350f';
      this.fillRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
      ctx.strokeStyle = chest.isBigChest ? '#fef08a' : '#34d399';
      ctx.lineWidth = chest.isBigChest ? 3 : 2.2;
      this.strokeRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${chest.isBigChest ? 22 : 16}px system-ui, sans-serif`;
      ctx.fillText(
        chest.opened ? '📭' : chest.isBigChest ? '👑' : '💚',
        chest.x,
        chest.y + 1,
      );

      if (!chest.opened && chest.isBigChest) {
        ctx.fillStyle = '#0c0a09';
        this.fillRoundedRect(ctx, chest.x - 48, chest.y - h / 2 - 26, 96, 20, 6);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        this.strokeRoundedRect(ctx, chest.x - 48, chest.y - h / 2 - 26, 96, 20, 6);
        ctx.fillStyle = '#fef08a';
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        ctx.fillText('通关大宝箱', chest.x, chest.y - h / 2 - 16);
      }

      ctx.restore();
    }
  }

  private drawScrolls(
    ctx: CanvasRenderingContext2D,
    scrolls: readonly RecipeScrollEntity[],
    elapsedSec: number,
  ): void {
    for (const scroll of scrolls) {
      if (scroll.collected) continue;
      const bob = Math.sin(elapsedSec * 5 + scroll.x * 0.04) * 4;
      const y = scroll.y + bob;
      ctx.save();

      ctx.beginPath();
      ctx.arc(scroll.x, y, scroll.radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196, 181, 253, 0.25)';
      ctx.fill();
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('📜', scroll.x, y + 1);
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
    const cx = cauldron.x + cauldron.width / 2;
    const topY = cauldron.y - 16;

    ctx.save();

    if (kitchen.isCooking) {
      const glow = 0.4 + 0.35 * Math.sin(elapsedSec * 10);
      ctx.strokeStyle = `rgba(251, 146, 60, ${glow.toFixed(2)})`;
      ctx.lineWidth = 5;
      this.strokeRoundedRect(
        ctx,
        cauldron.x - 4,
        cauldron.y - 4,
        cauldron.width + 8,
        cauldron.height + 8,
        13,
      );

      const barW = cauldron.width - 18;
      const barH = 10;
      const bx = cauldron.x + 9;
      const by = cauldron.y + cauldron.height - 18;
      ctx.fillStyle = 'rgba(12, 10, 9, 0.85)';
      this.fillRoundedRect(ctx, bx, by, barW, barH, 4);
      ctx.fillStyle = '#fb923c';
      this.fillRoundedRect(
        ctx,
        bx + 1,
        by + 1,
        Math.max(4, (barW - 2) * kitchen.progressRatio),
        barH - 2,
        3,
      );
    }

    const label = recipe
      ? `${recipe.visual.icon} ${recipe.nameZh}${
          kitchen.isCooking
            ? ` ${Math.round(kitchen.progressRatio * 100)}%`
            : kitchen.canAffordActiveRecipe
              ? ' · 可煮'
              : ' · 缺料'
        }`
      : '大锅空闲';

    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    const textW = Math.max(94, ctx.measureText(label).width + 18);
    ctx.fillStyle = '#0c0a09';
    this.fillRoundedRect(ctx, cx - textW / 2, topY - 12, textW, 22, 6);
    ctx.strokeStyle = kitchen.isCooking
      ? '#fb923c'
      : kitchen.canAffordActiveRecipe
        ? '#4ade80'
        : '#a8a29e';
    ctx.lineWidth = 1.5;
    this.strokeRoundedRect(ctx, cx - textW / 2, topY - 12, textW, 22, 6);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = kitchen.isCooking
      ? '#fed7aa'
      : kitchen.canAffordActiveRecipe
        ? '#bbf7d0'
        : '#d6d3d1';
    ctx.fillText(label, cx, topY - 1);

    ctx.restore();
  }

  private drawGoblinCustomers(
    ctx: CanvasRenderingContext2D,
    customers: readonly GoblinCustomer[],
    departing: readonly DepartingGoblin[],
    elapsedSec: number,
  ): void {
    for (const goblin of customers) {
      const bob = Math.sin(elapsedSec * 4.5 + goblin.slotIndex) * 2;
      const gx = goblin.x;
      const gy = goblin.y + bob;
      const r = 16;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(gx, goblin.y + r * 0.78, r * 0.85, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();

      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx - r + 2, gy - 4);
      ctx.lineTo(gx - r - 9, gy - 8);
      ctx.lineTo(gx - r + 3, gy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(gx + r - 2, gy - 4);
      ctx.lineTo(gx + r + 9, gy - 8);
      ctx.lineTo(gx + r - 3, gy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#4ade80';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#14532d';
      ctx.stroke();

      ctx.fillStyle = '#0c0a09';
      ctx.beginPath();
      ctx.arc(gx - 5, gy - 2, 2.2, 0, Math.PI * 2);
      ctx.arc(gx + 5, gy - 2, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (goblin.slotIndex === 0) {
        const bx = gx;
        const by = gy - 28;
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 1.5;
        this.fillRoundedRect(ctx, bx - 16, by - 11, 32, 20, 7);
        this.strokeRoundedRect(ctx, bx - 16, by - 11, 32, 20, 7);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText('🍲', bx, by - 1);
      }

      ctx.restore();
    }

    for (const dep of departing) {
      const alpha = Math.max(0, Math.min(1, dep.remainingSec / 0.9));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(dep.x, dep.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#86efac';
      ctx.fill();
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`😋${dep.dishIcon}`, dep.x, dep.y - 20);
      ctx.restore();
    }
  }

  private drawCarriedDishBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    icon: string,
    count: number,
  ): void {
    const label = `${icon} ×${count}`;
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, system-ui, sans-serif';
    const w = Math.max(52, ctx.measureText(label).width + 14);
    ctx.fillStyle = 'rgba(12, 10, 9, 0.9)';
    this.fillRoundedRect(ctx, x - w / 2, y - 11, w, 22, 8);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    this.strokeRoundedRect(ctx, x - w / 2, y - 11, w, 22, 8);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(label, x, y);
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
        ctx.fillStyle = isNearby
          ? 'rgba(56, 189, 248, 0.32)'
          : 'rgba(56, 189, 248, 0.16)';
        this.fillRoundedRect(ctx, zone.x, zone.y, zone.width, zone.height, 12);

        ctx.strokeStyle = zone.accentColor;
        ctx.lineWidth = isNearby ? 3.5 : 2;
        this.strokeRoundedRect(ctx, zone.x, zone.y, zone.width, zone.height, 12);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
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
        ctx.strokeStyle = zone.accentColor;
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
            ? zone.y + zone.height + 18 + pulse * 2
            : zone.y - 16 - pulse * 2;
        ctx.fillStyle = '#0c0a09';
        this.fillRoundedRect(ctx, badgeX - 38, badgeY - 12, 76, 22, 6);
        ctx.strokeStyle = zone.accentColor;
        ctx.lineWidth = 1.5;
        this.strokeRoundedRect(ctx, badgeX - 38, badgeY - 12, 76, 22, 6);

        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText('[E] 交互', badgeX, badgeY - 1);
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
      const bob = Math.sin(elapsedSec * 6 + drop.x * 0.05) * 3;
      const y = drop.y + bob;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + 11, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(drop.x, y, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
      ctx.fill();
      ctx.strokeStyle = ing?.visual.color ?? '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText(ing?.visual.icon ?? '🧺', drop.x, y + 1);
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
      const isFlashing = enemy.hitFlashTimerSec > 0;
      const isChargingTelegraph = enemy.chargePhase === 'telegraph';

      ctx.save();
      if (isChargingTelegraph) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.radius + 7 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.ellipse(
        enemy.x,
        enemy.y + enemy.radius * 0.8,
        enemy.radius * 0.88,
        enemy.radius * 0.42,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = isFlashing
        ? '#ffffff'
        : (def?.visual.fillColor ?? '#ef4444');
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isFlashing
        ? '#fef08a'
        : isChargingTelegraph
          ? '#fb7185'
          : (def?.visual.strokeColor ?? '#fecaca');
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(enemy.radius * 1.1)}px system-ui, sans-serif`;
      ctx.fillText(def?.visual.icon ?? '👾', enemy.x, enemy.y + 1);

      if (enemy.hp < enemy.maxHp) {
        const barW = Math.max(28, enemy.radius * 1.8);
        const barH = 5;
        const bx = enemy.x - barW / 2;
        const by = enemy.y - enemy.radius - 11;
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

        ctx.fillStyle = 'rgba(12, 10, 9, 0.85)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bx, by, barW * ratio, barH);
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
      ctx.fillStyle = 'rgba(254, 240, 138, 0.48)';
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
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.85)';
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
    ctx.lineWidth = 2;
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
    const hatBob = isMoving ? Math.sin(elapsedSec * 16) * 2.2 : 0;

    ctx.save();

    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.78, radius * 0.92, radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

    // Animated held golden spatula swinging through attack arc
    let weaponAngle = aimAngleRad + 0.52;
    if (latestSlash) {
      const t = Math.min(1, latestSlash.elapsedSec / latestSlash.durationSec);
      const halfSpan = Math.min(Math.PI * 0.75, ((latestSlash.arcDeg * Math.PI) / 180) * 0.55);
      weaponAngle = latestSlash.aimAngleRad - halfSpan + halfSpan * 2 * t;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(weaponAngle);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(radius - 4, -2.5, 16, 5);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 2;
    this.fillRoundedRect(ctx, radius + 10, -7, 15, 14, 3);
    this.strokeRoundedRect(ctx, radius + 10, -7, 15, 14, 3);
    ctx.restore();

    // High-contrast dark + bright double contour around Chef body
    ctx.beginPath();
    ctx.arc(x, y, radius + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0a09';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius + 1.5, 0, Math.PI * 2);
    ctx.fillStyle =
      hitFlashSec > 0 ? '#fb7185' : highContrast ? '#22d3ee' : '#fef9c3';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = hitFlashSec > 0 ? '#ffffff' : '#f59e0b';
    ctx.fill();

    // Attack cooldown ring
    if (attackCooldownRatio > 0.02) {
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        radius + 6.5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (1 - attackCooldownRatio),
      );
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Expressive eyes looking gently toward aim direction
    const eyeOffX = Math.cos(aimAngleRad) * 3.2;
    const eyeOffY = Math.sin(aimAngleRad) * 2.4;
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(x - 4 + eyeOffX, y + 5 + eyeOffY, 2.2, 0, Math.PI * 2);
    ctx.arc(x + 4 + eyeOffX, y + 5 + eyeOffY, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy white chef toque hat with walking bounce
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x - 5, y - 5 + hatBob, 6, 0, Math.PI * 2);
    ctx.arc(x + 5, y - 5 + hatBob, 6, 0, Math.PI * 2);
    ctx.arc(x, y - 9 + hatBob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(x - 7, y - 3 + hatBob, 14, 5);
    ctx.strokeRect(x - 7, y - 3 + hatBob, 14, 5);

    // Directional aim tip marker
    const tipX = x + Math.cos(aimAngleRad) * (radius + 9);
    const tipY = y + Math.sin(aimAngleRad) * (radius + 9);
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  /** Clamped screen-edge arrows guiding the player to off-screen portals, big chests, scrolls, and chests. */
  private drawOffscreenIndicators(
    ctx: CanvasRenderingContext2D,
    payload: SceneRenderPayload,
    camOrigin: { readonly x: number; readonly y: number },
    elapsedSec: number,
  ): void {
    interface TargetSpec {
      x: number;
      y: number;
      icon: string;
      color: string;
      priority: number;
    }

    const targets: TargetSpec[] = [];
    if (payload.descentPortal) {
      targets.push({
        x: payload.descentPortal.x,
        y: payload.descentPortal.y,
        icon: '🌀',
        color: '#38bdf8',
        priority: 1,
      });
    }
    for (const chest of payload.chests) {
      if (chest.opened) continue;
      targets.push({
        x: chest.x,
        y: chest.y,
        icon: chest.isBigChest ? '👑' : '💚',
        color: chest.isBigChest ? '#fde047' : '#4ade80',
        priority: chest.isBigChest ? 0 : 3,
      });
    }
    for (const scroll of payload.scrolls) {
      if (scroll.collected) continue;
      targets.push({
        x: scroll.x,
        y: scroll.y,
        icon: '📜',
        color: '#c4b5fd',
        priority: 2,
      });
    }

    targets.sort((a, b) => a.priority - b.priority);

    const padLeft = 42;
    const padRight = 42;
    const padTop = 94;
    const padBottom = 84;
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

      ctx.save();
      ctx.translate(clampedX, clampedY);

      ctx.beginPath();
      ctx.arc(0, 0, 16 + pulse * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 10, 9, 0.88)';
      ctx.fill();
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Pointer triangle on outer rim
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(15, -5);
      ctx.lineTo(15, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(t.icon, 0, 1);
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
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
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
