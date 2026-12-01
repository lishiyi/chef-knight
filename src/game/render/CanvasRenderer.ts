import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PLAYER_BASE_STATS,
  TILE_SIZE,
} from '@/config/constants';
import { ENEMIES_BY_ID, INGREDIENTS_BY_ID, RECIPES_BY_ID } from '@/data';
import type {
  DungeonChestEntity,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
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
  readonly totalCookedDishes: number;
  readonly carriedDishIcon: string | null;
  readonly customers: readonly GoblinCustomer[];
  readonly departingCustomers: readonly DepartingGoblin[];
}

export interface SceneRenderPayload {
  readonly scene: GameSceneState;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly playerInvulnerableSec: number;
  readonly playerHitFlashSec: number;
  readonly attackCooldownRatio: number;
  readonly enemies: readonly EnemyEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly chests: readonly DungeonChestEntity[];
  readonly scrolls: readonly RecipeScrollEntity[];
  readonly descentPortal: LayerPortalEntity | null;
  readonly slashEffects: readonly SlashArcEffect[];
  readonly kitchenState: KitchenRenderState;
  readonly nearbyInteractable: InteractableZone | null;
  readonly highContrastOverlay: boolean;
  readonly elapsedSec: number;
}

/**
 * Pure HTML5 Canvas 2D top-down greybox renderer (zero React dependencies).
 * Enforces high-contrast outlines on both the Chef Knight avatar and sweeping aim-cone edges.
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

    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));

    this.drawFloorAndWalls(ctx, layout);
    this.drawInteractables(ctx, layout.interactables, nearbyInteractable, elapsedSec);

    if (scene === 'kitchen') {
      this.drawGoblinCustomers(
        ctx,
        payload.kitchenState.customers,
        payload.kitchenState.departingCustomers,
        elapsedSec,
      );
    }

    this.drawObstacles(ctx, layout.obstacles);

    if (scene === 'kitchen') {
      this.drawCauldronOverlay(ctx, layout.obstacles, payload.kitchenState, elapsedSec);
    }

    if (scene === 'dungeon') {
      if (payload.descentPortal) {
        this.drawDescentPortal(ctx, payload.descentPortal, elapsedSec);
      }
      this.drawChests(ctx, payload.chests, elapsedSec);
      this.drawScrolls(ctx, payload.scrolls, elapsedSec);
      this.drawLootDrops(ctx, payload.lootDrops, elapsedSec);
      this.drawEnemies(ctx, payload.enemies);
    }

    if (scene === 'kitchen' || scene === 'dungeon') {
      this.drawAimCone(ctx, player, payload.highContrastOverlay);
      if (scene === 'dungeon') {
        this.drawSlashEffects(ctx, payload.slashEffects);
      }
      this.drawPlayer(
        ctx,
        player,
        payload.highContrastOverlay,
        payload.playerInvulnerableSec,
        payload.playerHitFlashSec,
        payload.attackCooldownRatio,
        elapsedSec,
      );
      if (
        scene === 'kitchen' &&
        payload.kitchenState.totalCookedDishes > 0
      ) {
        this.drawCarriedDishBadge(
          ctx,
          player.x,
          player.y - player.radius - 22,
          payload.kitchenState.carriedDishIcon ?? '🍲',
          payload.kitchenState.totalCookedDishes,
        );
      }
      this.drawCursorReticle(ctx, player.mouseWorldX, player.mouseWorldY);
    }

    this.effects.render(ctx);

    ctx.restore();
  }

  private drawFloorAndWalls(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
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

    // Outer swirling energy ring
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius + 8 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Core portal swirl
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

    // Floating label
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

      // Chest box
      const w = r * 1.9;
      const h = r * 1.45;
      ctx.fillStyle = chest.isBigChest ? '#ca8a04' : '#78350f';
      this.fillRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
      ctx.strokeStyle = chest.isBigChest ? '#fef08a' : '#34d399';
      ctx.lineWidth = chest.isBigChest ? 3 : 2.2;
      this.strokeRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);

      // Emerald or Crown icon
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
        ctx.font = '700 14px system-ui, -apple-system, sans-serif';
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
  ): void {
    for (const enemy of enemies) {
      const def = ENEMIES_BY_ID.get(enemy.defId);
      const isFlashing = enemy.hitFlashTimerSec > 0;

      ctx.save();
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
    highContrast: boolean,
  ): void {
    const range = PLAYER_BASE_STATS.attackRange;
    const halfArcRad = ((PLAYER_BASE_STATS.attackArcDeg * Math.PI) / 180) / 2;
    const startAngle = player.aimAngleRad - halfArcRad;
    const endAngle = player.aimAngleRad + halfArcRad;

    ctx.save();

    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.arc(player.x, player.y, range, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = highContrast
      ? 'rgba(250, 204, 21, 0.34)'
      : 'rgba(251, 191, 36, 0.2)';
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
    elapsedSec: number,
  ): void {
    const { x, y, radius, aimAngleRad } = player;

    ctx.save();

    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.78, radius * 0.92, radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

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

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x - 5, y - 5, 6, 0, Math.PI * 2);
    ctx.arc(x + 5, y - 5, 6, 0, Math.PI * 2);
    ctx.arc(x, y - 9, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(x - 7, y - 3, 14, 5);
    ctx.strokeRect(x - 7, y - 3, 14, 5);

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
