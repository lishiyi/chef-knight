import {
  BIOME_BOSSES_BY_ID,
  type BiomeId,
  CORE_SPRITES,
  DEFAULT_WEAPON_ID,
  ENEMIES_BY_ID,
  getBiomeObstacleSpriteUrl,
  getBossActionSpriteUrl,
  getBossSpriteUrl,
  getCurioSpriteUrl,
  getEnemyActionSpriteUrl,
  getEnemySpriteUrl,
  getIngredientSpriteUrl,
  getStationSpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  type WeaponId,
} from '@/data';
import type {
  DungeonChestEntity,
  DungeonCurioEntity,
  EnemyEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
  SlashArcEffect,
} from '@/game/core/DungeonEntities';
import type { InteractableZone, RectObstacle, RoomExitDoor } from '@/game/core/SceneLayout';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { drawBossSkillTelegraph, drawEnemyChargeTelegraph } from './BossTelegraphRenderer';
import { drawFallbackObstaclePillar } from './biomeAtmosphere';
import {
  type CanvasRenderHelpers,
  getImageNaturalSize,
  type SceneRenderPayload,
} from './RenderContext';

/**
 * World-entity render pass: Chef Knight, enemies & bosses (with depth sorting),
 * obstacles, chests, curios, loot drops, scrolls, seasoning bags, portals, and doors.
 */
export class EntityRenderer {
  private enemyAnimFacing = new WeakMap<EnemyEntity, 1 | -1>();

  constructor(private readonly h: CanvasRenderHelpers) {}

  clearTransientState(): void {
    this.enemyAnimFacing = new WeakMap<EnemyEntity, 1 | -1>();
  }

  drawObstacles(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
    for (const obs of obstacles) {
      const stationUrl = getStationSpriteUrl(obs.id);
      const stationImg = stationUrl ? this.h.assets.getReady(stationUrl) : null;

      if (stationImg) {
        const isLockedSeasoning = obs.id === 'station_seasoning' && !seasoningUnlocked;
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
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 3, drawW * 0.42, 7.5, 0.22);
          this.h.drawSoftContactShadow(ctx, drawX + drawW * 0.21, contactY - 1, 18, 5.2, 0.48);
          this.h.drawSoftContactShadow(ctx, drawX + drawW * 0.79, contactY - 1, 32, 6.8, 0.52);
        } else if (obs.id === 'station_skill_stove') {
          const contactY = drawY + drawH * 0.962;
          // Two wide workbench legs at 0.14 and 0.87 with light ambient under-table shade
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 3, drawW * 0.44, 6.5, 0.2);
          this.h.drawSoftContactShadow(ctx, drawX + drawW * 0.14, contactY - 1, 17, 4.8, 0.46);
          this.h.drawSoftContactShadow(ctx, drawX + drawW * 0.87, contactY - 1, 17, 4.8, 0.46);
        } else if (obs.id === 'station_seasoning') {
          const contactY = drawY + drawH * 0.977;
          // 3/4 isometric spice table: gentle shadow tucked slightly higher across all 4 table feet
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 6, drawW * 0.4, 7.5, 0.34);
          this.h.drawSoftContactShadow(ctx, drawX + drawW * 0.38, contactY - 2, 16, 4.5, 0.42);
        } else if (obs.id === 'station_recipe_book') {
          const contactY = drawY + drawH * 0.978;
          // Three-legged lectern stand
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.35, 6.8, 0.38);
        } else if (obs.id === 'station_cauldron') {
          const contactY = drawY + drawH * 0.979;
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.42, 9, 0.44);
          // Warm campfire light pooling on the stone flagstones via cached glow sprite
          const fireGlow = this.h.getGlowSprite('251,146,60');
          if (fireGlow) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.drawImage(fireGlow, baseCx - drawW * 0.62, contactY - 22, drawW * 1.24, 40);
            ctx.restore();
          }
        } else {
          const contactY = drawY + drawH * 0.975;
          this.h.drawSoftContactShadow(ctx, baseCx, contactY - 4, drawW * 0.38, 7, 0.32);
        }

        ctx.drawImage(stationImg, drawX, drawY, drawW, drawH);

        // Cozy warm lantern halo over the Red-Roof Food Cart's hanging brass lamp
        if (obs.id === 'station_serving_counter') {
          const lanternGlow = this.h.getGlowSprite('251,191,36');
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
          const py = obs.id === 'station_serving_counter' ? obs.y - 10 : obs.y + obs.height + 12;
          ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
          const tw = Math.max(66, ctx.measureText(obs.labelZh).width + 16);
          ctx.fillStyle = isLockedSeasoning ? 'rgba(42, 37, 44, 0.85)' : 'rgba(30, 22, 26, 0.86)';
          this.h.fillRoundedRect(ctx, cx - tw / 2, py - 9.5, tw, 19, 6);
          ctx.strokeStyle = isLockedSeasoning ? '#57534e' : '#784826';
          ctx.lineWidth = 1.8;
          this.h.strokeRoundedRect(ctx, cx - tw / 2, py - 9.5, tw, 19, 6);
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
        ? this.h.assets.getReady(getBiomeObstacleSpriteUrl(biomeId))
        : null;
      if (obstacleSprite) {
        const { x, y, width: w, height: h } = obs;
        if (!this.h.isInView(x + w / 2, y + h / 2, Math.max(w, h) + 40)) continue;
        ctx.save();
        // Grounded soft contact shadow
        ctx.fillStyle = 'rgba(14, 9, 10, 0.46)';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h - 4, w * 0.56, Math.max(10, h * 0.24), 0, 0, Math.PI * 2);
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
            ctx.drawImage(obstacleSprite, cx - drawW / 2, y + h - drawH + 4, drawW, drawH);
          }
        } else {
          const boxW = w * 1.34;
          const boxH = h * 1.38;
          const scale = Math.min(boxW / natW, boxH / natH);
          const drawW = natW * scale;
          const drawH = natH * scale;
          ctx.drawImage(obstacleSprite, x + (w - drawW) / 2, y + h - drawH + 4, drawW, drawH);
        }
        ctx.restore();
        continue;
      }

      // Fallback hand-inked 3D biome-themed obstacle pillar while sprite preloads
      drawFallbackObstaclePillar(
        ctx,
        biomeId ?? 'fungal_foyer',
        obs.x,
        obs.y,
        obs.width,
        obs.height,
      );
    }
  }

  drawRoomExitDoors(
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
      const isHorizontal = door.direction === 'north' || door.direction === 'south';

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
      const doorImg = this.h.assets.getReady(spriteUrl);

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
          isHorizontal ? door.width * 0.78 + pulse * 8 : door.width * 1.25 + pulse * 6,
          isHorizontal ? door.height * 1.25 + pulse * 6 : door.height * 0.78 + pulse * 8,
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
          ctx.drawImage(doorImg, cx - drawW / 2, door.y + door.height - drawH + 10, drawW, drawH);
        } else if (door.direction === 'south') {
          const drawW = 110;
          const drawH = 114;
          ctx.drawImage(doorImg, cx - drawW / 2, door.y - 42, drawW, drawH);
        } else if (door.direction === 'west') {
          const drawW = 94;
          const drawH = 112;
          // Source archway faces right (inward from left/west wall)
          ctx.drawImage(doorImg, door.x - 36, cy - drawH / 2 - 8, drawW, drawH);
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
      ctx.roundRect(badgeX - pillW / 2, badgeY - pillH / 2, pillW, pillH, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSealed ? '#d6d3d1' : isLocked ? '#fecaca' : '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, badgeX, badgeY + 0.5);

      ctx.restore();
    }
  }

  drawDescentPortal(
    ctx: CanvasRenderingContext2D,
    portal: LayerPortalEntity,
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5);
    const portalImg = this.h.assets.getReady(CORE_SPRITES.portalDescent);
    const graceActive = (portal.spawnGraceSec ?? 0) > 0;
    const channelRatio =
      (portal.channelRequiredSec ?? 0.45) > 0
        ? Math.max(0, Math.min(1, (portal.channelSec ?? 0) / (portal.channelRequiredSec ?? 0.45)))
        : 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(portal.x, portal.y, portal.radius + 14 + pulse * 6, 0, Math.PI * 2);
    ctx.fillStyle = graceActive ? 'rgba(148, 163, 184, 0.24)' : 'rgba(56, 189, 248, 0.28)';
    ctx.fill();

    // Crisp outer rotating dashed arcane halo so the larger portal pops unmistakably on any floor
    ctx.save();
    ctx.translate(portal.x, portal.y);
    ctx.rotate(-elapsedSec * 0.75);
    ctx.beginPath();
    ctx.arc(0, 0, portal.radius + 10 + pulse * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = graceActive ? 'rgba(148, 163, 184, 0.65)' : 'rgba(125, 211, 252, 0.82)';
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
    this.h.fillRoundedRect(ctx, portal.x - 68, portal.y - portal.radius - 36, 136, 24, 8);
    ctx.strokeStyle = '#2b1b12';
    ctx.lineWidth = 2.4;
    this.h.strokeRoundedRect(ctx, portal.x - 68, portal.y - portal.radius - 36, 136, 24, 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = channelRatio > 0.01 ? '#b45309' : '#1e3a8a';
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(labelText, portal.x, portal.y - portal.radius - 24);
    ctx.restore();
  }

  drawChests(
    ctx: CanvasRenderingContext2D,
    chests: readonly DungeonChestEntity[],
    elapsedSec: number,
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6);
    for (const chest of chests) {
      const r = chest.radius;
      if (!this.h.isInView(chest.x, chest.y, r + 60)) continue;
      const isCrackedBig =
        !chest.opened && chest.isBigChest && chest.maxHp > 0 && chest.hp <= chest.maxHp * 0.55;
      const spriteUrl = chest.opened
        ? CORE_SPRITES.chestGreenOpen
        : isCrackedBig
          ? CORE_SPRITES.chestBigCracked
          : chest.isBigChest
            ? CORE_SPRITES.chestBig
            : CORE_SPRITES.chestGreen;
      const img =
        this.h.assets.getReady(spriteUrl) ??
        (isCrackedBig ? this.h.assets.getReady(CORE_SPRITES.chestBig) : null);

      ctx.save();
      if (chest.opened) {
        ctx.globalAlpha = 0.65;
      } else if (chest.isBigChest) {
        ctx.beginPath();
        ctx.arc(chest.x, chest.y, r + 14 + pulse * (isCrackedBig ? 9 : 6), 0, Math.PI * 2);
        ctx.fillStyle = isCrackedBig ? 'rgba(253, 224, 71, 0.42)' : 'rgba(250, 204, 21, 0.32)';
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
          const sil = this.h.assets.getWhiteSilhouette(spriteUrl);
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
          chest.hitFlashTimerSec > 0 ? '#ffffff' : chest.isBigChest ? '#ca8a04' : '#78350f';
        this.h.fillRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 3;
        this.h.strokeRoundedRect(ctx, chest.x - w / 2, chest.y - h / 2, w, h, 7);
      }

      if (!chest.opened && chest.isBigChest) {
        // Golden banner label + destructible Big Chest HP bar
        ctx.fillStyle = '#fef3c7';
        this.h.fillRoundedRect(ctx, chest.x - 54, chest.y - r - 44, 108, 20, 7);
        ctx.strokeStyle = '#2b1b12';
        ctx.lineWidth = 2.2;
        this.h.strokeRoundedRect(ctx, chest.x - 54, chest.y - r - 44, 108, 20, 7);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#92400e';
        ctx.font = '800 11px system-ui, -apple-system, sans-serif';
        ctx.fillText('⚔️ 击破大宝箱', chest.x, chest.y - r - 34);

        const barW = 92;
        const barH = 10;
        const bx = chest.x - barW / 2;
        const by = chest.y - r - 19;
        const hpRatio = chest.maxHp > 0 ? Math.max(0, Math.min(1, chest.hp / chest.maxHp)) : 0;
        ctx.fillStyle = '#1b1416';
        this.h.fillRoundedRect(ctx, bx - 2, by - 2, barW + 4, barH + 4, 4);
        ctx.fillStyle = '#f59e0b';
        this.h.fillRoundedRect(ctx, bx, by, Math.max(2, barW * hpRatio), barH, 3);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`${Math.ceil(chest.hp)}/${chest.maxHp}`, chest.x, by + barH / 2 + 0.5);
      } else if (!chest.opened && !chest.isBigChest && chest.hp < chest.maxHp) {
        // Destructible Green Gem chest mini HP bar when chipped
        const barW = 48;
        const barH = 6;
        const bx = chest.x - barW / 2;
        const by = chest.y - r - 14;
        const hpRatio = chest.maxHp > 0 ? Math.max(0, Math.min(1, chest.hp / chest.maxHp)) : 0;
        ctx.fillStyle = '#1b1416';
        this.h.fillRoundedRect(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 3);
        ctx.fillStyle = '#4ade80';
        this.h.fillRoundedRect(ctx, bx, by, Math.max(2, barW * hpRatio), barH, 2);
      }
      ctx.restore();
    }
  }

  drawScrolls(
    ctx: CanvasRenderingContext2D,
    scrolls: readonly RecipeScrollEntity[],
    elapsedSec: number,
  ): void {
    const img = this.h.assets.getReady(CORE_SPRITES.recipeScroll);
    for (const scroll of scrolls) {
      if (scroll.collected) continue;
      const bob = Math.sin(elapsedSec * 4.5 + scroll.x * 0.04) * 4.5;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + scroll.x * 0.03);
      const y = scroll.y + bob;
      ctx.save();

      // Ground contact shadow beneath floating scroll
      this.h.drawSoftContactShadow(ctx, scroll.x, scroll.y + 20, 20, 7, 0.34);

      // Warm cached golden radial halo (zero per-frame gradient allocation)
      this.h.drawGlowAt(ctx, '250, 204, 21', scroll.x, y, 48 + pulse * 6, 0.42 + pulse * 0.14);

      // Pulsing outer solid golden aura ring
      const ringR = scroll.radius + 12 + pulse * 4;
      ctx.beginPath();
      ctx.arc(scroll.x, y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Slowly rotating golden dashed starlight halo ring
      ctx.save();
      ctx.translate(scroll.x, y);
      ctx.rotate(elapsedSec * 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, scroll.radius + 17, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 7]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 orbiting golden 4-point sparkles
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        const sx = Math.cos(a) * (scroll.radius + 17);
        const sy = Math.sin(a) * (scroll.radius + 17);
        const sr = i % 2 === 0 ? 5.2 : 3.8;
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.lineTo(sx + sr * 0.36, sy - sr * 0.36);
        ctx.lineTo(sx + sr, sy);
        ctx.lineTo(sx + sr * 0.36, sy + sr * 0.36);
        ctx.lineTo(sx, sy + sr);
        ctx.lineTo(sx - sr * 0.36, sy + sr * 0.36);
        ctx.lineTo(sx - sr, sy);
        ctx.lineTo(sx - sr * 0.36, sy - sr * 0.36);
        ctx.closePath();
        ctx.fillStyle = '#fef9c3';
        ctx.fill();
      }
      ctx.restore();

      // Enlarged recipe scroll sprite (~56px) at full 100% opacity with crisp warm medallion backing
      const scale = 1 + (pulse - 0.5) * 0.1;
      const sz = Math.max(54, scroll.radius * 2.55) * scale;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(scroll.x, y, sz * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      if (img) {
        ctx.drawImage(img, scroll.x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '32px system-ui, sans-serif';
        ctx.fillText('📜', scroll.x, y + 1);
      }

      // High-contrast floating callout badge above the scroll
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(43, 24, 12, 0.92)';
      ctx.strokeText('📜 新菜谱', scroll.x, y - sz * 0.52);
      ctx.fillStyle = '#fef08a';
      ctx.fillText('📜 新菜谱', scroll.x, y - sz * 0.52);

      ctx.restore();
    }
  }

  /** Renders independent collectible purple Seasoning Bags scattered on the dungeon floor. */

  /** Renders independent collectible purple Seasoning Bags scattered on the dungeon floor. */
  drawSeasoningBags(
    ctx: CanvasRenderingContext2D,
    bags: readonly SeasoningBagPickupEntity[],
    elapsedSec: number,
  ): void {
    const img = this.h.assets.getReady(CORE_SPRITES.spiceBag);
    for (const bag of bags) {
      if (bag.collected) continue;
      if (!this.h.isInView(bag.x, bag.y, 48)) continue;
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

  drawInteractables(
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
        const archImg = this.h.assets.getReady(CORE_SPRITES.stationDungeonArch);

        // Soft feathered grounded doorway threshold shadow tucked flush to the stone arch base
        this.h.drawSoftContactShadow(ctx, cx, baseY - 2, zone.width * 0.56, 11, 0.46);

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
        this.h.fillRoundedRect(ctx, cx - sw / 2, signY, sw, 26, 8);
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 3;
        this.h.strokeRoundedRect(ctx, cx - sw / 2, signY, sw, 26, 8);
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
          zone.kind === 'cauldron' ? zone.x + zone.width - 14 : zone.x + zone.width / 2;
        const badgeY =
          zone.kind === 'cauldron'
            ? zone.y - 10 - pulse * 2
            : zone.kind === 'seasoning_station'
              ? zone.y - 44 - pulse * 2
              : zone.y - 22 - pulse * 2;
        const badgeLabel = isTouchDevice ? '👆 点击交互' : '[E] 交互';
        const badgeW = isTouchDevice ? 86 : 76;
        ctx.fillStyle = '#f8eed6';
        this.h.fillRoundedRect(ctx, badgeX - badgeW / 2, badgeY - 11, badgeW, 22, 7);
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        this.h.strokeRoundedRect(ctx, badgeX - badgeW / 2, badgeY - 11, badgeW, 22, 7);

        ctx.fillStyle = '#78350f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 11px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        ctx.fillText(badgeLabel, badgeX, badgeY);
        ctx.restore();
      }
    }
  }

  drawLootDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly LootDropEntity[],
    elapsedSec: number,
  ): void {
    const glowSprite = this.h.getGlowSprite('250,204,21');
    for (const drop of drops) {
      if (!this.h.isInView(drop.x, drop.y, 44)) continue;
      const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
      const ingImg = this.h.assets.getReady(getIngredientSpriteUrl(drop.ingredientId));
      const phase = drop.x * 0.05 + drop.y * 0.03;
      const bob = Math.sin(elapsedSec * 5.8 + phase) * 3.5;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + phase);
      // Bouncy spawn pop-in during the first 0.28s
      const spawnScale =
        drop.ageSec < 0.28 ? 0.55 + 0.58 * Math.sin((drop.ageSec / 0.28) * Math.PI * 0.65) : 1;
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

  drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: readonly EnemyEntity[],
    elapsedSec: number,
  ): void {
    for (const enemy of enemies) {
      if (!this.h.isInView(enemy.x, enemy.y, enemy.radius + 130)) continue;
      const def = ENEMIES_BY_ID.get(enemy.defId);
      const bossDef =
        enemy.isBoss && enemy.bossId ? BIOME_BOSSES_BY_ID.get(enemy.bossId) : undefined;
      const baseSpriteUrl = bossDef ? getBossSpriteUrl(bossDef.id) : getEnemySpriteUrl(enemy.defId);
      const actionSpriteUrl = bossDef
        ? getBossActionSpriteUrl(bossDef.id)
        : getEnemyActionSpriteUrl(enemy.defId);
      const isFlashing = enemy.hitFlashTimerSec > 0;
      const isBossTelegraph = Boolean(bossDef) && enemy.bossSkillPhase === 'telegraph';
      const isBossExecuting = Boolean(bossDef) && enemy.bossSkillPhase === 'executing';
      const isChargingTelegraph = enemy.chargePhase === 'telegraph';
      const isActivelyCharging = enemy.chargePhase === 'dashing';
      const phaseSeed = enemy.x * 0.03 + enemy.y * 0.02;

      const anim = def?.anim;
      let isFloater = enemy.defId === 'marshmallow_puff' || enemy.defId === 'ink_squid';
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
            squashY = 0.9 + absW * 0.18;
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
          enemy.moveSpeed > 0 || isFloater ? Math.sin(elapsedSec * walkFreq + phaseSeed) : 0;
        hop = isFloater ? 4.5 + walkWave * 3.2 : Math.abs(walkWave) * (isHeavy ? 2.4 : 4.2);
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
        wantActionFrame && this.h.assets.getReady(actionSpriteUrl)
          ? actionSpriteUrl
          : baseSpriteUrl;
      const img = this.h.assets.getReady(activeSpriteUrl);

      // Ground summoning ring & elastic pop-in during the first 0.32s after spawning
      const spawnAge = enemy.spawnAgeSec ?? 1;
      const isEmerging = spawnAge < 0.32;
      const emergeT = isEmerging ? Math.max(0, Math.min(1, spawnAge / 0.32)) : 1;
      const emergeScale = isEmerging ? 0.25 + (1 - (1 - emergeT) ** 3) * 0.75 : 1;

      ctx.save();
      if (isEmerging) {
        const ringR = enemy.radius * (0.7 + emergeT * 1.15);
        ctx.save();
        ctx.globalAlpha = (1 - emergeT) * 0.75;
        ctx.strokeStyle = bossDef?.auraColor ?? def?.visual.strokeColor ?? '#fde047';
        ctx.lineWidth = (bossDef ? 4.2 : 2.6) * (1 - emergeT * 0.5);
        ctx.beginPath();
        ctx.ellipse(enemy.x, enemy.y + enemy.radius * 0.92, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // Soft grounded elliptical contact shadow via cached sprite (shrinks slightly at hop peak)
      this.h.drawSoftContactShadow(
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
        const bossGlow = this.h.getGlowSprite(bossDef.auraRgb);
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

        drawBossSkillTelegraph(ctx, enemy, bossDef, elapsedSec, this.h);
      } else if (enemy.isElite) {
        // Golden Elite Ingredient Monster: pulsing ground aura + slowly rotating dashed gold ring
        const elitePulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + phaseSeed);
        const eliteGlow = this.h.getGlowSprite('250,204,21');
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
        drawEnemyChargeTelegraph(ctx, enemy, def, elapsedSec, this.h);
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
          const sil = this.h.assets.getWhiteSilhouette(activeSpriteUrl);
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
        const badgeY = enemy.y - (bossDef ? enemy.radius * 2.1 : enemy.radius * 2.25) - pulse * 6;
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
        const biteDecal = this.h.assets.getReady(CORE_SPRITES.telegraphSnapperBite);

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
      if (anim && !bossDef && this.h.getGraphicsQuality() !== 'low') {
        const isFire =
          anim.style === 'bounce_fiery' ||
          anim.style === 'sizzle_pulse' ||
          anim.style === 'hover_flap';
        for (let p = 0; p < 3; p += 1) {
          const cycle = (elapsedSec * 1.45 + phaseSeed * 0.13 + p * 0.33) % 1;
          const px =
            enemy.x + Math.sin(elapsedSec * 2.8 + p * 2.1 + phaseSeed) * (enemy.radius * 0.78);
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
        if (this.h.getGraphicsQuality() !== 'low') {
          for (let s = 0; s < 2; s += 1) {
            const cycle = (elapsedSec * 1.15 + phaseSeed * 0.2 + s * 0.5) % 1;
            const sx =
              enemy.x + Math.sin(elapsedSec * 3.1 + s * 3.2 + phaseSeed) * (enemy.radius * 0.95);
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
        ctx.arc(
          enemy.x + enemy.radius * 0.9,
          enemy.y - enemy.radius * 0.9 - hop,
          8.5,
          0,
          Math.PI * 2,
        );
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
        this.h.fillRoundedRect(
          ctx,
          bx - (enemy.isElite ? 2.2 : 1.5),
          by - (enemy.isElite ? 2.2 : 1.5),
          barW + (enemy.isElite ? 4.4 : 3),
          barH + (enemy.isElite ? 4.4 : 3),
          3.5,
        );
        if (enemy.isElite) {
          ctx.fillStyle = '#1b1416';
          this.h.fillRoundedRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 2.5);
        }
        ctx.fillStyle = enemy.isElite ? '#f59e0b' : '#dc2626';
        this.h.fillRoundedRect(ctx, bx, by, Math.max(2, barW * ratio), barH, 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = enemy.isElite ? '#fef08a' : '#ffffff';
        ctx.fillText(String(Math.ceil(enemy.hp)), enemy.x, by + barH + 2);
      }
      ctx.restore();
    }
  }

  drawPlayer(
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
      showWeapon && latestSlash !== null && latestSlash.elapsedSec < latestSlash.durationSec * 0.78;
    const walkWave = isMoving ? Math.sin(elapsedSec * 14) : 0;
    const walkBob = isMoving ? Math.abs(walkWave) * 3.2 : 0;
    const idleBreath = !isMoving && !isSlashing ? Math.sin(elapsedSec * 3.2) * 0.022 : 0;
    const squashY = isSlashing
      ? 0.94
      : isMoving
        ? 0.97 + Math.abs(walkWave) * 0.055
        : 1 + idleBreath;
    const squashX = 2 - squashY;
    const faceLeft = showWeapon ? Math.cos(aimAngleRad) < -0.18 : player.vx < -8;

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
      this.h.assets.getReady(chefSpriteUrl) ?? this.h.assets.getReady(CORE_SPRITES.chefKnight);
    const activeChefUrl = this.h.assets.getReady(chefSpriteUrl)
      ? chefSpriteUrl
      : CORE_SPRITES.chefKnight;

    ctx.save();
    if (invulnerableSec > 0 && Math.floor(elapsedSec * 18) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    // Soft feathered grounded contact shadow planted directly under Chef Knight's boots
    const shadowScale = showWeapon ? 1.32 : 1.66;
    const footY = y + radius * (showWeapon ? 0.92 : 1.05);
    this.h.drawSoftContactShadow(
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
          const halfSpan = Math.min(Math.PI * 0.75, ((latestSlash.arcDeg * Math.PI) / 180) * 0.55);
          weaponAngle = latestSlash.aimAngleRad - halfSpan + halfSpan * 2 * t;
        }
      }
      const weaponImg = this.h.assets.getReady(getWeaponSpriteUrl(equippedWeaponId));
      if (weaponImg) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(weaponAngle);
        const weaponSize =
          equippedWeaponId === 'skewer_lance' ? 56 : equippedWeaponId === 'cast_iron_wok' ? 48 : 46;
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
        ctx.drawImage(weaponImg, -weaponSize * 0.5, -weaponSize * 0.5, weaponSize, weaponSize);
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
        this.h.fillRoundedRect(ctx, radius, -3.5, 15, 7, 2.2);
        this.h.strokeRoundedRect(ctx, radius, -3.5, 15, 7, 2.2);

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
        ctx.fillStyle = cleaverTier === 3 ? '#fde047' : cleaverTier === 2 ? '#fef3c7' : '#1b1416';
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
      ctx.drawImage(chefImg, -sz / 2, -sz * 0.957, sz, sz);
      if (hitFlashSec > 0) {
        const sil = this.h.assets.getWhiteSilhouette(activeChefUrl);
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

  /**
   * 2.5D Painter's Algorithm Y-depth pass across dungeon pillars, chests, enemies, and Chef Knight
   * so entities naturally overlap back-to-front by their grounded foot Y coordinate.
   */
  drawDungeonDepthSorted(ctx: CanvasRenderingContext2D, payload: SceneRenderPayload): void {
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

    const latestSlash = payload.slashEffects[payload.slashEffects.length - 1] ?? null;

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

  /** Renders one-slash smashable Random Dungeon Curios using bespoke hand-drawn 256×256 transparent WebP art. */
  drawCurio(ctx: CanvasRenderingContext2D, curio: DungeonCurioEntity, elapsedSec: number): void {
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
    const sprite = this.h.assets.getReady(getCurioSpriteUrl(kind));
    const footY = y + 20;
    const drawSize = 72;

    ctx.save();
    // Ground contact shadow & radiant aura ring
    this.h.drawSoftContactShadow(ctx, x, footY, 26, 8.5, 0.48);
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
}
