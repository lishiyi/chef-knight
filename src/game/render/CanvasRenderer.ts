import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PLAYER_BASE_STATS,
  TILE_SIZE,
} from '@/config/constants';
import { ENEMIES_BY_ID, INGREDIENTS_BY_ID } from '@/data';
import type {
  EnemyEntity,
  LootDropEntity,
  SlashArcEffect,
} from '@/game/core/DungeonEntities';
import type { GameSceneState } from '@/game/core/EventBus';
import type {
  InteractableZone,
  RectObstacle,
  SceneLayout,
} from '@/game/core/SceneLayout';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { Camera } from './Camera';
import { EffectsRenderer } from './EffectsRenderer';

export interface SceneRenderPayload {
  readonly scene: GameSceneState;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly playerInvulnerableSec: number;
  readonly playerHitFlashSec: number;
  readonly attackCooldownRatio: number;
  readonly enemies: readonly EnemyEntity[];
  readonly lootDrops: readonly LootDropEntity[];
  readonly slashEffects: readonly SlashArcEffect[];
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

    // Clear viewport backdrop
    ctx.fillStyle = '#14110f';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));

    this.drawFloorAndWalls(ctx, layout);
    this.drawInteractables(ctx, layout.interactables, nearbyInteractable, elapsedSec);
    this.drawObstacles(ctx, layout.obstacles);

    if (scene === 'dungeon') {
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
        const badgeY = zone.y - 16 - pulse * 2;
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
      // Ground shadow
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + 11, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();

      // Glowing pickup aura
      ctx.beginPath();
      ctx.arc(drop.x, y, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
      ctx.fill();
      ctx.strokeStyle = ing?.visual.color ?? '#fde047';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Ingredient icon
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
      // Shadow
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

      // Body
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

      // Icon
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(enemy.radius * 1.1)}px system-ui, sans-serif`;
      ctx.fillText(def?.visual.icon ?? '👾', enemy.x, enemy.y + 1);

      // Mini HP bar when damaged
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

      // Bright sweeping blade arc rim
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

    // Subtle blink during invulnerability frames
    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.78, radius * 0.92, radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fill();

    // High-contrast dark outer ring + crisp ivory/gold rim
    ctx.beginPath();
    ctx.arc(x, y, radius + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0a09';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius + 1.5, 0, Math.PI * 2);
    ctx.fillStyle =
      hitFlashSec > 0 ? '#fb7185' : highContrast ? '#22d3ee' : '#fef9c3';
    ctx.fill();

    // Knight body circle
    ctx.beginPath();
    ctx.arc(x, y, radius - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = hitFlashSec > 0 ? '#ffffff' : '#f59e0b';
    ctx.fill();

    // Attack cooldown arc indicator when cooling down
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

    // Geometric Chef Toque hat centered on top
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

    // Directional spatula marker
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
