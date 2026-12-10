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
  prefersReducedMotion,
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
    [0, 'rgba(192, 132, 252, 0.48)'],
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
    [0, 'rgba(254, 243, 199, 0.46)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ],
};

/** Cached horizontal floor-spill light strips for open west-wall doors (bright at left/doorway -> 0 inward). */
const DOOR_SPILL_WEST_STOPS: Readonly<Record<string, readonly GradientStop[]>> = {
  treasure: [
    [0, 'rgba(253, 224, 71, 1)'],
    [0.55, 'rgba(250, 204, 21, 0.42)'],
    [1, 'rgba(250, 204, 21, 0)'],
  ],
  curio: [
    [0, 'rgba(192, 132, 252, 1)'],
    [0.55, 'rgba(168, 85, 247, 0.42)'],
    [1, 'rgba(168, 85, 247, 0)'],
  ],
  lair: [
    [0, 'rgba(251, 113, 133, 1)'],
    [0.55, 'rgba(244, 63, 94, 0.42)'],
    [1, 'rgba(244, 63, 94, 0)'],
  ],
  sanctuary: [
    [0, 'rgba(52, 211, 153, 1)'],
    [0.55, 'rgba(52, 211, 153, 0.42)'],
    [1, 'rgba(52, 211, 153, 0)'],
  ],
  hub: [
    [0, 'rgba(254, 243, 199, 1)'],
    [0.55, 'rgba(253, 230, 138, 0.42)'],
    [1, 'rgba(253, 230, 138, 0)'],
  ],
};

/** Cached horizontal floor-spill light strips for open east-wall doors (0 inward -> bright at right/doorway). */
const DOOR_SPILL_EAST_STOPS: Readonly<Record<string, readonly GradientStop[]>> = {
  treasure: [
    [0, 'rgba(250, 204, 21, 0)'],
    [0.45, 'rgba(250, 204, 21, 0.42)'],
    [1, 'rgba(253, 224, 71, 1)'],
  ],
  curio: [
    [0, 'rgba(168, 85, 247, 0)'],
    [0.45, 'rgba(168, 85, 247, 0.42)'],
    [1, 'rgba(192, 132, 252, 1)'],
  ],
  lair: [
    [0, 'rgba(244, 63, 94, 0)'],
    [0.45, 'rgba(244, 63, 94, 0.42)'],
    [1, 'rgba(251, 113, 133, 1)'],
  ],
  sanctuary: [
    [0, 'rgba(52, 211, 153, 0)'],
    [0.45, 'rgba(52, 211, 153, 0.42)'],
    [1, 'rgba(52, 211, 153, 1)'],
  ],
  hub: [
    [0, 'rgba(253, 230, 138, 0)'],
    [0.45, 'rgba(253, 230, 138, 0.42)'],
    [1, 'rgba(254, 243, 199, 1)'],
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

const LOOT_MEDALLION_STOPS: readonly GradientStop[] = [
  [0, '#fffef7'],
  [0.7, '#fef3c7'],
  [1, '#f3d9a4'],
];

const SPICE_BEAM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(216, 180, 254, 0)'],
  [0.45, 'rgba(192, 132, 252, 0.52)'],
  [1, 'rgba(243, 232, 255, 0.96)'],
];

const SPICE_MEDALLION_STOPS: readonly GradientStop[] = [
  [0, '#faf5ff'],
  [0.65, '#e9d5ff'],
  [1, '#c084fc'],
];

const EMBER_BEAM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(253, 186, 116, 0)'],
  [0.45, 'rgba(249, 115, 22, 0.55)'],
  [1, 'rgba(254, 240, 138, 0.96)'],
];

const EMBER_MEDALLION_STOPS: readonly GradientStop[] = [
  [0, '#fff7ed'],
  [0.62, '#fed7aa'],
  [1, '#f97316'],
];

const SCROLL_BEAM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(254, 249, 195, 0)'],
  [0.35, 'rgba(253, 224, 71, 0.48)'],
  [0.75, 'rgba(251, 191, 36, 0.78)'],
  [1, 'rgba(255, 251, 235, 1)'],
];

const SCROLL_MEDALLION_STOPS: readonly GradientStop[] = [
  [0, '#ffffff'],
  [0.58, '#fef9c3'],
  [1, '#f59e0b'],
];

/** Tier 1 (Common) ingredient floor drop visual metrics — readable on the floor while staying below Tier 2. */
export const TIER1_INGREDIENT_PICKUP = {
  medallionRadius: 16,
  iconSize: 30,
  emojiFontPx: 18,
  glowRadius: 21,
  glowMagnetizedRadius: 25,
  shadowOffsetY: 13.5,
  shadowRx: 12,
  shadowRy: 4.8,
  cullMargin: 38,
} as const;

/** Unified Tier 2 (Rare) floor pickup visual metrics shared by Seasoning Bags & Ember Charcoal. */
const TIER2_PICKUP = {
  medallionRadius: 20,
  iconSize: 44,
  beamWidth: 20,
  beamHeight: 52,
  beamAlpha: 0.4,
  glowBaseRadius: 40,
  glowPulseRadius: 6,
  glowBaseAlpha: 0.48,
  glowPulseAlpha: 0.16,
} as const;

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
  charcoal_kiln: {
    glow: 'rgba(234, 88, 12, 0.42)',
    ring: 'rgba(251, 146, 60, 0.88)',
    spark: '#fdba74',
    badgeBg: '#7c2d12',
    label: '🔥 炽焰炭炉',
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
    const reducedMotion = prefersReducedMotion();
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 4.8);
    const bounce = reducedMotion ? 0 : Math.sin(elapsedSec * 6.0) * 4.5;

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
              ? '#c084fc'
              : door.targetKind === 'lair'
                ? '#fda4af'
                : door.targetKind === 'sanctuary'
                  ? '#34d399'
                  : '#fef3c7';

      ctx.save();

      // 1) Grounded floor light spill for open doorways (locked/sealed doors stay dark at the threshold)
      if (!isSealed && !isLocked) {
        if (!isHorizontal) {
          // Open West/East side doors: soft trapezoid + elliptical floor spill (narrow at frame, wider inward)
          const isWest = door.direction === 'west';
          const thresholdX = isWest ? door.x + door.width - 10 : door.x + 10;
          const spillLen = 80 + pulse * 6;
          const farX = isWest ? thresholdX + spillLen : thresholdX - spillLen;
          const floorY = cy + 20;
          const nearHalfH = Math.max(16, door.height * 0.22);
          const farHalfH = Math.max(30, door.height * 0.42);
          const spillAlpha = 0.2 + pulse * 0.06; // 0.20..0.26 within 0.18..0.28

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(thresholdX, floorY - nearHalfH);
          ctx.lineTo(farX, floorY - farHalfH);
          ctx.lineTo(farX, floorY + farHalfH);
          ctx.lineTo(thresholdX, floorY + nearHalfH);
          ctx.closePath();
          ctx.clip();

          const bandX = isWest ? thresholdX : farX;
          const bandStops = isWest
            ? (DOOR_SPILL_WEST_STOPS[glowKey] ?? DOOR_SPILL_WEST_STOPS.hub!)
            : (DOOR_SPILL_EAST_STOPS[glowKey] ?? DOOR_SPILL_EAST_STOPS.hub!);
          drawCachedLinearBand(
            ctx,
            bandX,
            floorY - farHalfH,
            spillLen,
            farHalfH * 2,
            'horizontal',
            `door_spill_${isWest ? 'w' : 'e'}_${glowKey}`,
            bandStops,
            spillAlpha,
          );
          ctx.restore();

          // Soft elliptical doorstep light pool blending the threshold into the floor tiles
          drawCachedEllipticalGradient(
            ctx,
            isWest ? thresholdX + 18 : thresholdX - 18,
            floorY + 2,
            34 + pulse * 4,
            nearHalfH * 1.15,
            `door_glow_${glowKey}`,
            DOOR_GLOW_STOPS[glowKey]!,
            0.42 + pulse * 0.08,
          );
        } else {
          drawCachedEllipticalGradient(
            ctx,
            cx,
            cy,
            door.width * 0.78 + pulse * 8,
            door.height * 1.25 + pulse * 6,
            `door_glow_${glowKey}`,
            DOOR_GLOW_STOPS[glowKey]!,
            1,
          );
        }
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

    const reducedMotion = prefersReducedMotion();
    ctx.save();
    if (chest.opened) {
      ctx.globalAlpha = 0.65;
    }

    // Grounded warm-ink elliptical contact shadow anchored flush beneath the chest base
    this.h.drawSoftContactShadow(
      ctx,
      chest.x,
      chest.y + r * 0.72,
      r * (chest.isBigChest ? 1.18 : 1.04),
      r * 0.38,
      chest.opened ? 0.24 : 0.32,
    );

    if (!chest.opened && chest.isBigChest) {
      ctx.beginPath();
      ctx.arc(chest.x, chest.y, r + 14 + pulse * (isCrackedBig ? 9 : 6), 0, Math.PI * 2);
      ctx.fillStyle = isCrackedBig ? 'rgba(253, 224, 71, 0.42)' : 'rgba(250, 204, 21, 0.32)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = isCrackedBig ? 3.2 : 2.5;
      ctx.stroke();
    } else if (!chest.opened && isCharcoalChest) {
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
      const trembleX = !reducedMotion && isCrackedBig ? Math.sin(elapsedSec * 42) * 1.4 : 0;
      const chestBreath =
        !reducedMotion && !chest.opened && !isHit
          ? Math.sin(elapsedSec * 3.8 + chest.x * 0.04) * 0.024
          : 0;
      ctx.save();
      ctx.translate(chest.x + trembleX, chest.y);
      if (isHit && !reducedMotion) {
        ctx.scale(1.09, 0.91);
      } else if (chestBreath !== 0) {
        ctx.scale(1 - chestBreath, 1 + chestBreath);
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
    const glowSprite = this.h.getGlowSprite('250,204,21');
    const reducedMotion = prefersReducedMotion();
    for (const scroll of scrolls) {
      if (scroll.collected) continue;
      if (!this.h.isInView(scroll.x, scroll.y, 110)) continue;
      const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 4.5 + scroll.x * 0.04) * 5;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + scroll.x * 0.03);
      const y = scroll.y + bob;
      const hoverNorm = (5 - bob) / 10;
      const shadowShrink = 1 - hoverNorm * 0.16;
      ctx.save();
      ctx.globalAlpha = 1;

      // Ground contact shadow beneath floating epic scroll (scales smoothly with hover height)
      this.h.drawSoftContactShadow(
        ctx,
        scroll.x,
        scroll.y + 22,
        23 * shadowShrink,
        8 * shadowShrink,
        0.31 * shadowShrink,
      );

      // Permanent towering holy-gold pillar beam (Tier 3 Epic signature)
      drawCachedLinearBand(
        ctx,
        scroll.x - 14,
        y - 96,
        28,
        104,
        'vertical',
        'scroll_epic_beam',
        SCROLL_BEAM_STOPS,
        0.52 + pulse * 0.16,
      );

      // Additive radiant golden aura halo
      if (glowSprite) {
        const glowRadius = 58 + pulse * 10;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 + pulse * 0.17;
        ctx.drawImage(
          glowSprite,
          scroll.x - glowRadius,
          y - glowRadius,
          glowRadius * 2,
          glowRadius * 2,
        );
        ctx.restore();
      } else {
        this.h.drawGlowAt(ctx, '250, 204, 21', scroll.x, y, 58 + pulse * 10, 0.55 + pulse * 0.17);
      }

      // Inner counter-rotating solid gold aura ring
      const ringR = Math.max(30, scroll.radius + 14) + pulse * 4;
      ctx.beginPath();
      ctx.arc(scroll.x, y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.65 + pulse * 0.3).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Outer rotating dashed starlight halo ring + 6 orbiting 4-point stars
      ctx.save();
      ctx.translate(scroll.x, y);
      ctx.rotate(elapsedSec * 0.9);
      const orbitR = Math.max(36, scroll.radius + 20);
      ctx.beginPath();
      ctx.arc(0, 0, orbitR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const sx = Math.cos(a) * orbitR;
        const sy = Math.sin(a) * orbitR;
        const sr = i % 2 === 0 ? 5.8 : 4.2;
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
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fef08a';
        ctx.fill();
      }
      ctx.restore();

      // 3 gently rising golden motes along the pillar beam
      for (let m = 0; m < 3; m += 1) {
        const cyc = (elapsedSec * 0.72 + m * 0.33 + scroll.x * 0.01) % 1;
        const mx = scroll.x + Math.sin(elapsedSec * 3.1 + m * 2.2) * 14;
        const my = y - 10 - cyc * 72;
        ctx.save();
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.9;
        ctx.fillStyle = m === 0 ? '#ffffff' : '#fde047';
        ctx.beginPath();
        ctx.arc(mx, my, 2.8 - cyc * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Enlarged epic recipe scroll sprite (~58-64px) at full 100% opacity on radiant medallion
      const scale = 1 + (pulse - 0.5) * 0.1;
      const sz = Math.max(58, scroll.radius * 2.8) * scale;
      const medR = Math.max(27, sz * 0.46);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(scroll.x, y, medR, 0, Math.PI * 2);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedRadialGradient(
        ctx,
        scroll.x - 4,
        y - 5,
        medR * 1.25,
        'scroll_epic_medallion',
        SCROLL_MEDALLION_STOPS,
        1,
      );
      ctx.restore();
      ctx.strokeStyle = '#2b180c';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(scroll.x, y, medR - 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (img) {
        ctx.drawImage(img, scroll.x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '34px system-ui, sans-serif';
        ctx.fillText('📜', scroll.x, y + 1);
      }

      // High-contrast dark-brown / gold-rimmed pill callout above the epic scroll
      const pillW = 74;
      const pillH = 20;
      const pillX = scroll.x - pillW / 2;
      const pillY = y - medR - 26;
      ctx.fillStyle = 'rgba(43, 24, 12, 0.94)';
      this.h.fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      this.h.strokeRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('📜 新菜谱', scroll.x, pillY + pillH / 2 + 0.5);

      ctx.restore();
    }
  }

  /** Renders Tier 2 (Rare) collectible violet Seasoning Bags with unified rare prominence. */
  drawSeasoningBags(
    ctx: CanvasRenderingContext2D,
    bags: readonly SeasoningBagPickupEntity[],
    elapsedSec: number,
  ): void {
    const img = this.h.assets.getReady(CORE_SPRITES.spiceBag);
    const glowSprite = this.h.getGlowSprite('192,132,252');
    const reducedMotion = prefersReducedMotion();
    for (const bag of bags) {
      if (bag.collected) continue;
      if (!this.h.isInView(bag.x, bag.y, 76)) continue;
      const phase = bag.x * 0.05 + bag.y * 0.03;
      const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 5.4 + phase) * 4;
      const y = bag.y + bob;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 6.5 + phase);
      const spawnScale =
        bag.ageSec < 0.28 ? 0.55 + 0.58 * Math.sin((bag.ageSec / 0.28) * Math.PI * 0.65) : 1;
      const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 5.4 + phase + 0.85) * 0.036;
      const hoverNorm = (4 - bob) / 8;
      const shadowShrink = 1 - hoverNorm * 0.16;
      ctx.save();
      ctx.globalAlpha = 1;

      // Ground contact shadow synced with hover height
      this.h.drawSoftContactShadow(
        ctx,
        bag.x,
        bag.y + 16,
        16 * shadowShrink * spawnScale,
        6 * shadowShrink * spawnScale,
        0.31 * shadowShrink,
      );

      // Permanent Tier 2 violet vertical light beam
      drawCachedLinearBand(
        ctx,
        bag.x - TIER2_PICKUP.beamWidth / 2,
        y - TIER2_PICKUP.beamHeight,
        TIER2_PICKUP.beamWidth,
        TIER2_PICKUP.beamHeight + 8,
        'vertical',
        'spice_rare_beam',
        SPICE_BEAM_STOPS,
        TIER2_PICKUP.beamAlpha + pulse * 0.12,
      );

      // Additive violet aura halo
      if (glowSprite) {
        const glowRadius =
          TIER2_PICKUP.glowBaseRadius +
          pulse * TIER2_PICKUP.glowPulseRadius +
          (bag.magnetized ? 6 : 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = bag.magnetized
          ? 0.68
          : TIER2_PICKUP.glowBaseAlpha + pulse * TIER2_PICKUP.glowPulseAlpha;
        ctx.drawImage(
          glowSprite,
          bag.x - glowRadius,
          y - glowRadius,
          glowRadius * 2,
          glowRadius * 2,
        );
        ctx.restore();
      } else {
        this.h.drawGlowAt(
          ctx,
          '192, 132, 252',
          bag.x,
          y,
          TIER2_PICKUP.glowBaseRadius + pulse * TIER2_PICKUP.glowPulseRadius,
          TIER2_PICKUP.glowBaseAlpha + pulse * TIER2_PICKUP.glowPulseAlpha,
        );
      }

      // Medallion + sprite group with spawn bounce & lively hover breathing scale
      ctx.save();
      ctx.translate(bag.x, y);
      ctx.scale(spawnScale * (1 - breath), spawnScale * (1 + breath));

      // Pulsing outer violet highlight ring
      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius + 4 + pulse * 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(216, 180, 254, ${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // High-contrast violet-crystal medallion backing
      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#f3e8ff';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedRadialGradient(
        ctx,
        -3,
        -4,
        TIER2_PICKUP.medallionRadius * 1.25,
        'spice_rare_medallion',
        SPICE_MEDALLION_STOPS,
        1,
      );
      ctx.restore();
      ctx.strokeStyle = '#2e1065';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius - 2.6, 0, Math.PI * 2);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (img) {
        const sz = TIER2_PICKUP.iconSize;
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '22px system-ui, sans-serif';
        ctx.fillText('🌶️', 0, 1);
      }

      // 2 orbiting violet-white 4-point sparkles
      for (let s = 0; s < 2; s += 1) {
        const sparkAngle = elapsedSec * 2.6 + phase + s * Math.PI;
        const sx = Math.cos(sparkAngle) * (TIER2_PICKUP.medallionRadius + 3);
        const sy = Math.sin(sparkAngle) * (TIER2_PICKUP.medallionRadius + 3);
        const sr = 3.2 + pulse * 1.4;
        ctx.fillStyle = s === 0 ? '#ffffff' : '#e9d5ff';
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr * 1.5);
        ctx.lineTo(sx + sr * 0.5, sy - sr * 0.5);
        ctx.lineTo(sx + sr * 1.5, sy);
        ctx.lineTo(sx + sr * 0.5, sy + sr * 0.5);
        ctx.lineTo(sx, sy + sr * 1.5);
        ctx.lineTo(sx - sr * 0.5, sy + sr * 0.5);
        ctx.lineTo(sx - sr * 1.5, sy);
        ctx.lineTo(sx - sr * 0.5, sy - sr * 0.5);
        ctx.closePath();
        ctx.fill();
      }

      if (bag.quantity > 1) {
        const badgeText = `×${bag.quantity}`;
        ctx.font = '900 10.5px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = Math.max(18, tw + 7);
        const bh = 14;
        const bx = 14 - bw * 0.5;
        const by = 12 - bh * 0.5;
        ctx.fillStyle = '#f3e8ff';
        this.h.fillRoundedRect(ctx, bx, by, bw, bh, 5);
        ctx.strokeStyle = '#2e1065';
        ctx.lineWidth = 2;
        this.h.strokeRoundedRect(ctx, bx, by, bw, bh, 5);
        ctx.fillStyle = '#3b0764';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      }
      ctx.restore();

      // High-contrast floating callout label above Seasoning Bag
      ctx.font = '900 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(30, 11, 56, 0.92)';
      ctx.strokeText('🌶️ 香料', bag.x, y - TIER2_PICKUP.medallionRadius - 7);
      ctx.fillStyle = '#f3e8ff';
      ctx.fillText('🌶️ 香料', bag.x, y - TIER2_PICKUP.medallionRadius - 7);

      ctx.restore();
    }
  }

  /** Renders Tier 2 (Rare) collectible Ember Charcoal crystals with unified rare prominence. */
  drawEmberCharcoalDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly EmberCharcoalPickupEntity[],
    elapsedSec: number,
  ): void {
    const img = this.h.assets.getReady(CORE_SPRITES.emberCharcoal);
    const glowSprite = this.h.getGlowSprite('249,115,22');
    const reducedMotion = prefersReducedMotion();
    for (let i = 0; i < drops.length; i += 1) {
      const drop = drops[i]!;
      if (drop.collected) continue;
      if (!this.h.isInView(drop.x, drop.y, 76)) continue;
      const phase = drop.x * 0.05 + drop.y * 0.03;
      const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 5.4 + phase) * 4;
      const y = drop.y + bob;
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 6.5 + phase);
      const spawnScale =
        drop.ageSec < 0.28 ? 0.55 + 0.58 * Math.sin((drop.ageSec / 0.28) * Math.PI * 0.65) : 1;
      const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 5.4 + phase + 0.85) * 0.036;
      const hoverNorm = (4 - bob) / 8;
      const shadowShrink = 1 - hoverNorm * 0.16;
      ctx.save();
      ctx.globalAlpha = 1;

      // Ground contact shadow synced with hover height
      this.h.drawSoftContactShadow(
        ctx,
        drop.x,
        drop.y + 16,
        16 * shadowShrink * spawnScale,
        6 * shadowShrink * spawnScale,
        0.31 * shadowShrink,
      );

      // Permanent Tier 2 ember-orange vertical light beam (matching Seasoning Bag)
      drawCachedLinearBand(
        ctx,
        drop.x - TIER2_PICKUP.beamWidth / 2,
        y - TIER2_PICKUP.beamHeight,
        TIER2_PICKUP.beamWidth,
        TIER2_PICKUP.beamHeight + 8,
        'vertical',
        'ember_rare_beam',
        EMBER_BEAM_STOPS,
        TIER2_PICKUP.beamAlpha + pulse * 0.12,
      );

      // Additive ember-orange aura halo (matching Seasoning Bag)
      if (glowSprite) {
        const glowRadius =
          TIER2_PICKUP.glowBaseRadius +
          pulse * TIER2_PICKUP.glowPulseRadius +
          (drop.magnetized ? 6 : 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = drop.magnetized
          ? 0.68
          : TIER2_PICKUP.glowBaseAlpha + pulse * TIER2_PICKUP.glowPulseAlpha;
        ctx.drawImage(
          glowSprite,
          drop.x - glowRadius,
          y - glowRadius,
          glowRadius * 2,
          glowRadius * 2,
        );
        ctx.restore();
      } else {
        this.h.drawGlowAt(
          ctx,
          '249, 115, 22',
          drop.x,
          y,
          TIER2_PICKUP.glowBaseRadius + pulse * TIER2_PICKUP.glowPulseRadius,
          TIER2_PICKUP.glowBaseAlpha + pulse * TIER2_PICKUP.glowPulseAlpha,
        );
      }

      // Medallion + sprite group with spawn bounce & lively hover breathing scale
      ctx.save();
      ctx.translate(drop.x, y);
      ctx.scale(spawnScale * (1 - breath), spawnScale * (1 + breath));

      // Pulsing outer ember highlight ring
      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius + 4 + pulse * 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 186, 116, ${(0.55 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // High-contrast molten-ember medallion backing
      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#fff7ed';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedRadialGradient(
        ctx,
        -3,
        -4,
        TIER2_PICKUP.medallionRadius * 1.25,
        'ember_rare_medallion',
        EMBER_MEDALLION_STOPS,
        1,
      );
      ctx.restore();
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, TIER2_PICKUP.medallionRadius - 2.6, 0, Math.PI * 2);
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (img) {
        const sz = TIER2_PICKUP.iconSize;
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '22px system-ui, sans-serif';
        ctx.fillText('🔥', 0, 1);
      }

      if (drop.quantity > 1) {
        const badgeText = `×${drop.quantity}`;
        ctx.font = '900 10.5px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = Math.max(18, tw + 7);
        const bh = 14;
        const bx = 14 - bw * 0.5;
        const by = 12 - bh * 0.5;
        ctx.fillStyle = '#ffedd5';
        this.h.fillRoundedRect(ctx, bx, by, bw, bh, 5);
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 2;
        this.h.strokeRoundedRect(ctx, bx, by, bw, bh, 5);
        ctx.fillStyle = '#7c2d12';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      }
      ctx.restore();

      // 2 bright deterministic rising ember sparks matching Tier 2 energy
      for (let s = 0; s < 2; s += 1) {
        const cycle = (elapsedSec * 0.85 + s * 0.5 + drop.x * 0.02) % 1;
        const sx = drop.x + Math.sin(elapsedSec * 4.2 + s * 2.7 + drop.y * 0.03) * 11;
        const sy = y - 8 - cycle * 30;
        ctx.save();
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.95;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.8 - cycle * 1.1, 0, Math.PI * 2);
        ctx.fillStyle = s === 0 ? '#fef08a' : '#fb923c';
        ctx.fill();
        ctx.restore();
      }

      // High-contrast floating callout label above Ember Charcoal
      ctx.font = '900 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(67, 20, 7, 0.92)';
      ctx.strokeText('🔥 炽焰炭晶', drop.x, y - TIER2_PICKUP.medallionRadius - 7);
      ctx.fillStyle = '#ffedd5';
      ctx.fillText('🔥 炽焰炭晶', drop.x, y - TIER2_PICKUP.medallionRadius - 7);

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

  /** Renders Tier 1 (Common) ingredient floor drops with restrained size, opacity, and glow. */
  drawLootDrops(
    ctx: CanvasRenderingContext2D,
    drops: readonly LootDropEntity[],
    elapsedSec: number,
  ): void {
    const glowSprite = this.h.getGlowSprite('250,204,21');
    const reducedMotion = prefersReducedMotion();
    for (const drop of drops) {
      if (!this.h.isInView(drop.x, drop.y, TIER1_INGREDIENT_PICKUP.cullMargin)) continue;
      const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
      const ingImg = this.h.assets.getReady(getIngredientSpriteUrl(drop.ingredientId));
      const phase = drop.x * 0.05 + drop.y * 0.03;
      const bob = reducedMotion ? 0 : Math.sin(elapsedSec * 5.2 + phase) * 2.4;
      // Bouncy spawn pop-in during the first 0.28s
      const spawnScale =
        drop.ageSec < 0.28 ? 0.55 + 0.58 * Math.sin((drop.ageSec / 0.28) * Math.PI * 0.65) : 1;
      const breath = reducedMotion ? 0 : Math.sin(elapsedSec * 5.2 + phase + 0.85) * 0.034;
      const hoverNorm = (2.4 - bob) / 4.8;
      const shadowShrink = 1 - hoverNorm * 0.14;
      const y = drop.y + bob;
      const baseAlpha = drop.magnetized ? 0.9 : 0.72;

      ctx.save();
      ctx.globalAlpha = baseAlpha;

      // Soft warm-ink ground contact shadow synced with hover height
      this.h.drawSoftContactShadow(
        ctx,
        drop.x,
        drop.y + TIER1_INGREDIENT_PICKUP.shadowOffsetY,
        TIER1_INGREDIENT_PICKUP.shadowRx * shadowShrink * spawnScale,
        TIER1_INGREDIENT_PICKUP.shadowRy * shadowShrink * spawnScale,
        0.3 * shadowShrink,
      );

      // Subtle non-additive warm floor halo so common ingredients stay legible without competing with rare drops
      if (glowSprite) {
        const glowRadius = drop.magnetized
          ? TIER1_INGREDIENT_PICKUP.glowMagnetizedRadius
          : TIER1_INGREDIENT_PICKUP.glowRadius;
        ctx.save();
        ctx.globalAlpha = baseAlpha * 0.2;
        ctx.drawImage(
          glowSprite,
          drop.x - glowRadius,
          y - glowRadius,
          glowRadius * 2,
          glowRadius * 2,
        );
        ctx.restore();
      }

      // Medallion + sprite group with spawn bounce & gentle hover breathing scale
      ctx.translate(drop.x, y);
      ctx.scale(spawnScale * (1 - breath), spawnScale * (1 + breath));

      const medR = TIER1_INGREDIENT_PICKUP.medallionRadius;
      ctx.beginPath();
      ctx.arc(0, 0, medR, 0, Math.PI * 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedRadialGradient(
        ctx,
        -2,
        -3,
        medR * 1.25,
        'loot_medallion_sm',
        LOOT_MEDALLION_STOPS,
        1,
      );
      ctx.restore();
      ctx.strokeStyle = '#3b2618';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Ingredient sprite
      const iconSize = TIER1_INGREDIENT_PICKUP.iconSize;
      if (ingImg) {
        ctx.drawImage(ingImg, -iconSize / 2, -iconSize / 2, iconSize, iconSize);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `${TIER1_INGREDIENT_PICKUP.emojiFontPx}px system-ui, sans-serif`;
        ctx.fillText(ing?.visual.icon ?? '🧺', 0, 1);
      }

      // Compact ×N badge when multiple ingredients drop together
      if (drop.quantity > 1) {
        const badgeText = `×${drop.quantity}`;
        ctx.font = '800 9.5px ui-monospace, SFMono-Regular, system-ui, sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = Math.max(15, tw + 5);
        const bh = 12;
        const bx = 11.5 - bw * 0.5;
        const by = 10.5 - bh * 0.5;
        ctx.fillStyle = '#fef08a';
        this.h.fillRoundedRect(ctx, bx, by, bw, bh, 4);
        ctx.strokeStyle = '#3b2618';
        ctx.lineWidth = 1.5;
        this.h.strokeRoundedRect(ctx, bx, by, bw, bh, 4);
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
    const reducedMotion = prefersReducedMotion();
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
    const bobY = reducedMotion ? 0 : Math.sin(elapsedSec * 3.8) * 3.2;
    const breath = reducedMotion ? 1 : 1 + Math.sin(elapsedSec * 4.4) * 0.032;

    const meta = CURIO_PALETTE[kind];
    const sprite = this.h.assets.getReady(getCurioSpriteUrl(kind));
    const footY = y + 20;
    const drawSize = 72;
    const hoverNorm = (3.2 - bobY) / 6.4;
    const shadowShrink = 1 - hoverNorm * 0.14;

    ctx.save();
    // Ground contact shadow synced with hover height & radiant aura ring
    this.h.drawSoftContactShadow(
      ctx,
      x,
      footY,
      26 * shadowShrink,
      8.5 * shadowShrink,
      0.33 * shadowShrink,
    );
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
