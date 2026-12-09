import {
  type BiomeId,
  CORE_SPRITES,
  getBiomeObstacleSpriteUrl,
  getCurioSpriteUrl,
  getIngredientSpriteUrl,
  getStationSpriteUrl,
  INGREDIENTS_BY_ID,
} from '@/data';
import type {
  DungeonChestEntity,
  DungeonCurioEntity,
  EmberCharcoalPickupEntity,
  LayerPortalEntity,
  LootDropEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from '@/game/core/DungeonEntities';
import type { InteractableZone, RectObstacle, RoomExitDoor } from '@/game/core/SceneLayout';
import { drawFallbackObstaclePillar } from '../biomeAtmosphere';
import {
  drawCachedEllipticalGradient,
  drawCachedLinearBand,
  drawCachedRadialGradient,
  type GradientStop,
} from '../gradientCache';
import { type CanvasRenderHelpers, getImageNaturalSize } from '../RenderContext';

const DOOR_GLOW_STOPS: Readonly<Record<string, readonly GradientStop[]>> = {
  locked: [
    [0, 'rgba(239, 68, 68, 0.42)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
  treasure: [
    [0, 'rgba(250, 204, 21, 0.48)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
  curio: [
    [0, 'rgba(56, 189, 248, 0.48)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
  lair: [
    [0, 'rgba(251, 113, 133, 0.48)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
  sanctuary: [
    [0, 'rgba(52, 211, 153, 0.48)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
  hub: [
    [0, 'rgba(251, 191, 36, 0.44)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
};

const ARCH_LANTERN_GLOW_STOPS: readonly GradientStop[] = [
  [0, 'rgba(253, 224, 71, 1)'],
  [1, 'rgba(251, 146, 60, 0)'],
];

const INTERACT_FLOOR_HALO_STOPS: readonly GradientStop[] = [
  [0, 'rgba(253, 224, 71, 1)'],
  [0.55, 'rgba(251, 191, 36, 0.48)'],
  [1, 'rgba(251, 191, 36, 0)'],
];

const LOOT_BEAM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(254, 240, 138, 0)'],
  [0.45, 'rgba(251, 191, 36, 0.55)'],
  [1, 'rgba(254, 240, 138, 1)'],
];

const LOOT_MEDALLION_STOPS: readonly GradientStop[] = [
  [0, '#fffef7'],
  [0.7, '#fef3c7'],
  [1, '#fcd34d'],
];

const CURIO_PALETTE: Readonly<
  Record<
    DungeonCurioEntity['kind'],
    { glow: string; ring: string; spark: string; badgeBg: string; label: string }
  >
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

/**
 * Renders world props, pickups, and interactables: obstacles, room exit doors,
 * descent portals, chests, recipe scrolls, seasoning bags, interactables, loot drops, and curios.
 */
export class LootScrollRenderer {
  constructor(private readonly h: CanvasRenderHelpers) {}

  drawObstacles(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
    for (let i = 0; i < obstacles.length; i += 1) {
      this.drawSingleObstacle(ctx, obstacles[i]!, biomeId, seasoningUnlocked);
    }
  }

  drawSingleObstacle(
    ctx: CanvasRenderingContext2D,
    obs: RectObstacle,
    biomeId?: BiomeId,
    seasoningUnlocked: boolean = true,
  ): void {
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
      return;
    }

    // Hand-drawn biome obstacle prop sprite (with soft grounded elliptical contact shadow)
    const obstacleSprite = biomeId
      ? this.h.assets.getReady(getBiomeObstacleSpriteUrl(biomeId))
      : null;
    if (obstacleSprite) {
      const { x, y, width: w, height: h } = obs;
      if (!this.h.isInView(x + w / 2, y + h / 2, Math.max(w, h) + 40)) return;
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
      return;
    }

    // Fallback hand-inked 3D biome-themed obstacle pillar while sprite preloads
    drawFallbackObstaclePillar(ctx, biomeId ?? 'fungal_foyer', obs.x, obs.y, obs.width, obs.height);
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

    for (const door of exits) {
      const cx = door.x + door.width / 2;
      const cy = door.y + door.height / 2;
      const isSealed = sealedRoomIds.length > 0 && sealedRoomIds.includes(door.targetRoomId);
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

      const glowKey = isLocked
        ? 'locked'
        : door.targetKind === 'treasure'
          ? 'treasure'
          : door.targetKind === 'curio'
            ? 'curio'
            : door.targetKind === 'lair'
              ? 'lair'
              : door.targetKind === 'sanctuary'
                ? 'sanctuary'
                : 'hub';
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
                : door.targetKind === 'sanctuary'
                  ? '#34d399'
                  : '#fcd34d';

      ctx.save();

      // 1) Beckoning light spill onto dungeon cobblestones (cached offscreen radial sprite)
      if (!isSealed) {
        drawCachedEllipticalGradient(
          ctx,
          cx,
          cy,
          isHorizontal ? door.width * 0.78 + pulse * 8 : door.width * 1.25 + pulse * 6,
          isHorizontal ? door.height * 1.25 + pulse * 6 : door.height * 0.78 + pulse * 8,
          `door_glow_${glowKey}`,
          DOOR_GLOW_STOPS[glowKey]!,
          1,
        );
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
    for (let i = 0; i < chests.length; i += 1) {
      this.drawSingleChest(ctx, chests[i]!, elapsedSec, pulse);
    }
  }

  drawSingleChest(
    ctx: CanvasRenderingContext2D,
    chest: DungeonChestEntity,
    elapsedSec: number,
    pulse: number = 0.5 + 0.5 * Math.sin(elapsedSec * 6),
  ): void {
    const r = chest.radius;
    if (!this.h.isInView(chest.x, chest.y, r + 60)) return;
    const isCrackedBig =
      !chest.opened && chest.isBigChest && chest.maxHp > 0 && chest.hp <= chest.maxHp * 0.55;
    const isCharcoalChest = !chest.isBigChest && (chest.emberCharcoalDrop ?? 0) > 0;
    const spriteUrl = chest.opened
      ? CORE_SPRITES.chestGreenOpen
      : isCrackedBig
        ? CORE_SPRITES.chestBigCracked
        : chest.isBigChest
          ? CORE_SPRITES.chestBig
          : isCharcoalChest
            ? CORE_SPRITES.chestEmberCharcoal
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
    } else if (isCharcoalChest) {
      // Soft warm ember-orange halo + deterministic rising ember sparks (zero per-frame allocations)
      ctx.beginPath();
      ctx.arc(chest.x, chest.y, r + 9 + pulse * 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (let s = 0; s < 3; s += 1) {
        const cycle = (elapsedSec * 0.75 + s * 0.33 + chest.x * 0.01) % 1;
        const sx = chest.x + Math.sin(elapsedSec * 3.1 + s * 2.1 + chest.y * 0.02) * (r * 0.62);
        const sy = chest.y - r * 0.35 - cycle * 26;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3 - cycle * 1.1, 0, Math.PI * 2);
        ctx.fillStyle = s % 2 === 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 146, 60, 0.8)';
        ctx.fill();
      }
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

  /** Renders collectible Ember Charcoal crystals on the dungeon floor with warm ember glow & sparks. */
  drawEmberCharcoalDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly EmberCharcoalPickupEntity[],
    elapsedSec: number,
  ): void {
    const img = this.h.assets.getReady(CORE_SPRITES.emberCharcoal);
    for (let i = 0; i < drops.length; i += 1) {
      const drop = drops[i]!;
      if (drop.collected) continue;
      if (!this.h.isInView(drop.x, drop.y, 48)) continue;
      const bob = Math.sin(elapsedSec * 5.8 + drop.x * 0.05) * 3.5;
      const y = drop.y + bob;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5 + drop.y * 0.03);
      ctx.save();

      // Ground contact shadow
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + 11, 13, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 10, 18, 0.45)';
      ctx.fill();

      // Soft pulsing warm ember aura (zero per-frame gradient allocation)
      ctx.beginPath();
      ctx.arc(drop.x, y, drop.radius + 6 + pulse * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.30)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 186, 116, 0.80)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (img) {
        const sz = drop.radius * 2.4;
        ctx.drawImage(img, drop.x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '18px system-ui, sans-serif';
        ctx.fillText('🔥', drop.x, y + 1);
      }

      // Two deterministic rising ember sparks above the charcoal crystal
      for (let s = 0; s < 2; s += 1) {
        const cycle = (elapsedSec * 0.9 + s * 0.5 + drop.x * 0.02) % 1;
        const sx = drop.x + Math.sin(elapsedSec * 4.2 + s * 2.7 + drop.y * 0.03) * 8;
        const sy = y - 6 - cycle * 18;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.0 - cycle * 1.0, 0, Math.PI * 2);
        ctx.fillStyle = s === 0 ? 'rgba(254, 240, 138, 0.9)' : 'rgba(251, 146, 60, 0.85)';
        ctx.fill();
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
    interactPromptLabel?: string,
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

          // Subtle biome-colored mystical mist glow inside the stone doorway (cached)
          drawCachedEllipticalGradient(
            ctx,
            cx,
            baseY - drawH * 0.42,
            drawW * 0.28,
            drawH * 0.34,
            `dungeon_arch_mist_${zone.accentColor}`,
            [
              [0, zone.accentColor],
              [1, 'rgba(0, 0, 0, 0)'],
            ],
            isNearby ? 0.36 + pulse * 0.14 : 0.18 + pulse * 0.08,
          );

          // Warm flickering glow around the archway's twin brass lanterns (cached)
          const flicker = 0.22 + 0.1 * Math.sin(elapsedSec * 14);
          const ly = drawY + drawH * 0.55;
          drawCachedRadialGradient(
            ctx,
            drawX + drawW * 0.15,
            ly,
            26,
            'dungeon_arch_lantern',
            ARCH_LANTERN_GLOW_STOPS,
            flicker + 0.15,
          );
          drawCachedRadialGradient(
            ctx,
            drawX + drawW * 0.85,
            ly,
            26,
            'dungeon_arch_lantern',
            ARCH_LANTERN_GLOW_STOPS,
            flicker + 0.15,
          );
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
        // Soft warm golden floor highlight halo under the station base (cached offscreen radial sprite)
        const haloCx = zone.x + zone.width / 2;
        const haloCy = zone.y + zone.height - 6;
        const haloRx = Math.max(44, zone.width * 0.56);
        const haloRy = Math.max(15, Math.min(24, zone.height * 0.22));
        const haloAlpha = 0.2 + pulse * 0.08;
        drawCachedEllipticalGradient(
          ctx,
          haloCx,
          haloCy,
          haloRx,
          haloRy,
          'interact_floor_halo',
          INTERACT_FLOOR_HALO_STOPS,
          haloAlpha * 1.15,
        );

        const badgeX =
          zone.kind === 'cauldron' ? zone.x + zone.width - 14 : zone.x + zone.width / 2;
        const badgeY =
          zone.kind === 'cauldron'
            ? zone.y - 10 - pulse * 2
            : zone.kind === 'seasoning_station'
              ? zone.y - 44 - pulse * 2
              : zone.y - 22 - pulse * 2;
        const badgeLabel = interactPromptLabel ?? (isTouchDevice ? '👆 点击交互' : '[E] 交互');
        const badgeW = isTouchDevice ? 86 : Math.max(76, badgeLabel.length * 10 + 18);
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

      // Fresh-drop rising golden light beam shimmer (cached vertical linear band)
      if (drop.ageSec < 1.1) {
        const beamAlpha = (1 - drop.ageSec / 1.1) * 0.55;
        const beamH = 44 + (1 - drop.ageSec / 1.1) * 18;
        drawCachedLinearBand(
          ctx,
          drop.x - 9,
          y - beamH,
          18,
          beamH + 6,
          'vertical',
          'loot_fresh_beam',
          LOOT_BEAM_STOPS,
          beamAlpha,
        );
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

      // Crisp high-contrast warm cream medallion with dark ink outline + golden inner rim (cached radial sprite)
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedRadialGradient(ctx, -3, -4, 23, 'loot_medallion', LOOT_MEDALLION_STOPS, 1);
      ctx.restore();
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

  /** Renders one-slash smashable Random Dungeon Curios using bespoke hand-drawn 256×256 transparent WebP art. */
  drawCurio(ctx: CanvasRenderingContext2D, curio: DungeonCurioEntity, elapsedSec: number): void {
    if (curio.opened) return;
    const { x, y, kind } = curio;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
    const bobY = Math.sin(elapsedSec * 3.8) * 3.2;
    const breath = 1 + Math.sin(elapsedSec * 4.4) * 0.032;

    const meta = CURIO_PALETTE[kind];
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
}
