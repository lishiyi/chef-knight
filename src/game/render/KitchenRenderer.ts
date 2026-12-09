import {
  CORE_SPRITES,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  getStationSpriteUrl,
  getTrophySpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
  TROPHIES_BY_ID,
  type WeaponId,
} from '@/data';
import type { InteractableZone, RectObstacle, SceneLayout } from '@/game/core/SceneLayout';
import type { GourmetCriticSnapshot } from '@/game/core/Snapshot';
import {
  type DepartingGoblin,
  type FlyingDishArc,
  type FlyingIngredientArc,
  type GoblinCustomer,
  getSeasoningMultiplier,
} from '@/game/systems/CookingSystem';
import { drawCachedRadialGradient, type GradientStop } from './gradientCache';
import {
  type CanvasRenderHelpers,
  getImageNaturalSize,
  type KitchenRenderState,
} from './RenderContext';

const WEAPON_RACK_HALO_STOPS: readonly GradientStop[] = [
  [0, 'rgba(251, 191, 36, 1)'],
  [1, 'rgba(251, 191, 36, 0)'],
];

const CRITIC_STAR_SPOTLIGHT_STOPS: readonly GradientStop[] = [
  [0, 'rgba(253, 224, 71, 1)'],
  [1, 'rgba(251, 191, 36, 0)'],
];

/**
 * Kitchen-scene render pass: stations, trophy cabinet, wall weapon rack, cauldron,
 * goblin staff & customers, Gourmet Critic, carried dish stack, and cozy lighting.
 */
export class KitchenRenderer {
  constructor(private readonly h: CanvasRenderHelpers) {}

  /**
   * Renders up to 6 collected miniature WebP trophies seated on the 3 interior
   * oak shelves behind the Trophy Cabinet's glass doors, plus a golden count badge.
   */
  drawTrophyCabinetShelves(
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
    const stationImg = stationUrl ? this.h.assets.getReady(stationUrl) : null;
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
    const warmGlow = this.h.getGlowSprite('251,191,36');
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
      const img = this.h.assets.getReady(getTrophySpriteUrl(trophyId));
      const sx = drawX + drawW * slot.rx;
      const sy = drawY + drawH * slot.ry;

      if (img) {
        ctx.save();
        // Tiny shelf contact shadow beneath each trophy base
        ctx.fillStyle = 'rgba(20, 10, 4, 0.36)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 1, iconSize * 0.36, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(img, sx - iconSize / 2, sy - iconSize + 2, iconSize, iconSize);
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
    this.h.fillRoundedRect(ctx, bx, by, bw, 16, 6);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    this.h.strokeRoundedRect(ctx, bx, by, bw, 16, 6);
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

  /**
   * Highlights the wall-mounted wooden Weapon Rack above the right-side kitchen desks
   * with a glowing gilded emblem of the currently equipped weapon + clickable wooden plaque.
   */
  drawKitchenWeaponRack(
    ctx: CanvasRenderingContext2D,
    interactables: readonly InteractableZone[],
    equippedWeaponId: WeaponId,
    elapsedSec: number,
  ): void {
    const rack = interactables.find((z) => z.kind === 'weapon_rack');
    if (!rack) return;

    const weapon = getWeaponDef(equippedWeaponId);
    const img = this.h.assets.getReady(getWeaponSpriteUrl(weapon.id));
    const cx = rack.x + rack.width * 0.5;
    const cy = rack.y + rack.height * 0.54;
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.2);

    ctx.save();
    // Warm gilded wall halo behind the mounted weapon (cached offscreen radial sprite)
    drawCachedRadialGradient(
      ctx,
      cx,
      cy,
      44,
      'kitchen_weapon_rack_halo',
      WEAPON_RACK_HALO_STOPS,
      0.34 + pulse * 0.14,
    );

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
    this.h.fillRoundedRect(ctx, px, py, pw, 20, 7);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    this.h.strokeRoundedRect(ctx, px, py, pw, 20, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, cx, py + 10.5);
    ctx.restore();
  }

  /** Zero-allocation deterministic ambient biome particles (spores / bubbles / fireflies / sugar sparkles / embers / snow). */

  drawGoblinAssistants(
    ctx: CanvasRenderingContext2D,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cookIdleImg = this.h.assets.getReady(CORE_SPRITES.goblinCook);
    const cookWorkImg = this.h.assets.getReady(CORE_SPRITES.goblinCookWork) ?? cookIdleImg;
    const waiterIdleImg = this.h.assets.getReady(CORE_SPRITES.goblinWaiter);
    const waiterWalkImg = this.h.assets.getReady(CORE_SPRITES.goblinWaiterWalk) ?? waiterIdleImg;
    const plateImg = this.h.assets.getReady(CORE_SPRITES.carriedPlate);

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
      this.h.drawSoftContactShadow(ctx, x, footY - 1, 24, 6.2, 0.44);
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
      const useWalkFrame = isTossing || (isMoving && Math.floor(walkCycle * 6.5) % 2 === 0);
      const waiterImg = useWalkFrame ? waiterWalkImg : waiterIdleImg;
      const waiterSize = 98;
      const footY = baseY + 24;

      ctx.save();
      this.h.drawSoftContactShadow(ctx, x, footY - 1, Math.max(14, 24 - hop * 0.5), 6.0, 0.44);
      if (waiterImg) {
        ctx.translate(x, footY - hop);
        ctx.scale(facing, 1);
        ctx.rotate(tiltRad);
        ctx.drawImage(waiterImg, -waiterSize / 2, -waiterSize * 0.855, waiterSize, waiterSize);

        // When carrying a hot dish to the Ramen Cart, render the plated dish perched over the silver platter!
        if (carryingDishId && !isTossing && (phase === 'to_cart' || phase === 'delivering')) {
          const dishImg = this.h.assets.getReady(getDishSpriteUrl(carryingDishId));
          const trayX = 27;
          const trayY = phase === 'delivering' ? -54 : -49;

          if (carryingSeasoned) {
            const spiceGlow = this.h.getGlowSprite('192,132,252');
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

  drawKitchenHints(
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
        this.h.fillRoundedRect(ctx, bx - 46, by - 11, 92, 22, 7);
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 2.2;
        this.h.strokeRoundedRect(ctx, bx - 46, by - 11, 92, 22, 7);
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
      const carriedCount = kitchen.carriedDishCount ?? kitchen.totalCookedDishes;
      const canSeasonNow =
        kitchen.seasoningUnlocked &&
        kitchen.seasoningBags > 0 &&
        carriedCount > kitchen.seasonedDishCount;
      const sy = seasoning.y - 14 - (canSeasonNow ? pulse * 3 : 0);
      const spiceMult = kitchen.seasoningMult ?? getSeasoningMultiplier(0);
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
      this.h.fillRoundedRect(ctx, sx - tw / 2, sy - 11, tw, 22, 7);
      ctx.strokeStyle = canSeasonNow
        ? '#ea580c'
        : kitchen.seasoningUnlocked
          ? '#b45309'
          : '#57534e';
      ctx.lineWidth = 2.2;
      this.h.strokeRoundedRect(ctx, sx - tw / 2, sy - 11, tw, 22, 7);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = kitchen.seasoningUnlocked ? '#78350f' : '#57534e';
      ctx.fillText(label, sx, sy);
      ctx.restore();
    }
  }

  drawFlyingIngredients(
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
      const ingImg = this.h.assets.getReady(getIngredientSpriteUrl(item.ingredientId));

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

  drawFlyingDishes(
    ctx: CanvasRenderingContext2D,
    flyingDishes: readonly FlyingDishArc[],
    elapsedSec: number,
  ): void {
    const plateImg = this.h.assets.getReady(CORE_SPRITES.carriedPlate);
    for (const dish of flyingDishes) {
      const t = Math.max(0, Math.min(1, dish.elapsedSec / dish.durationSec));
      const x = dish.startX + (dish.targetX - dish.startX) * t;
      const linearY = dish.startY + (dish.targetY - dish.startY) * t;
      const arcHeight = Math.sin(t * Math.PI) * 58;
      const y = linearY - arcHeight;
      const scale = 0.92 + Math.sin(t * Math.PI) * 0.22;
      const spin = (t - 0.5) * 0.34;
      const recipe = RECIPES_BY_ID.get(dish.recipeId);
      const dishImg = this.h.assets.getReady(getDishSpriteUrl(dish.recipeId));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin);
      ctx.scale(scale, scale);

      if (dish.seasoned || dish.featured) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 22);
        ctx.beginPath();
        ctx.arc(0, 0, 26 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = dish.seasoned ? 'rgba(250, 204, 21, 0.38)' : 'rgba(251, 146, 60, 0.34)';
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

  drawCauldronOverlay(
    ctx: CanvasRenderingContext2D,
    obstacles: readonly RectObstacle[],
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const cauldron = obstacles.find((o) => o.id === 'station_cauldron');
    if (!cauldron) return;

    const displayId = kitchen.cookingRecipeId ?? kitchen.activeRecipeId;
    const recipe = RECIPES_BY_ID.get(displayId);
    const dishImg = recipe ? this.h.assets.getReady(getDishSpriteUrl(recipe.id)) : null;
    const cx = cauldron.x + cauldron.width / 2;

    ctx.save();

    // 0) Roaring multi-layered hearth blaze wrapping the cauldron while Harvest Rush is active
    if (kitchen.harvestRushActive) {
      const surge = Math.max(0, Math.min(1, kitchen.harvestRushSurge ?? 0));
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 9.5);
      const fastFlicker = 0.5 + 0.5 * Math.sin(elapsedSec * 17.3);
      const hearthY = cauldron.y + cauldron.height - 6;
      const heightBoost = 1 + surge * 0.58;

      // 0a) Wide additive firelight bloom + hot golden core pool at the cauldron hearth
      const fireGlow = this.h.getGlowSprite('251,146,60');
      if (fireGlow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.88, 0.44 + pulse * 0.16 + surge * 0.28);
        const glowW = cauldron.width * (1.65 + pulse * 0.14 + surge * 0.45);
        const glowH = 112 + pulse * 18 + surge * 38;
        ctx.drawImage(
          fireGlow,
          cx - glowW / 2,
          cauldron.y + cauldron.height - glowH * 0.68,
          glowW,
          glowH,
        );
        ctx.restore();
      }
      const coreGlow = this.h.getGlowSprite('254,240,138');
      if (coreGlow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.75, 0.32 + fastFlicker * 0.14 + surge * 0.25);
        const coreW = cauldron.width * (1.02 + fastFlicker * 0.08 + surge * 0.26);
        const coreH = 66 + fastFlicker * 10 + surge * 22;
        ctx.drawImage(coreGlow, cx - coreW / 2, hearthY - coreH * 0.62, coreW, coreH);
        ctx.restore();
      }

      // 0b) Double pulsing fiery heat ring on the stone floor beneath the hearth
      ctx.save();
      ctx.strokeStyle = `rgba(249, 115, 22, ${(0.52 + pulse * 0.24 + surge * 0.2).toFixed(2)})`;
      ctx.lineWidth = 3.2 + surge * 1.6;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        hearthY + 1,
        cauldron.width * (0.46 + surge * 0.08) + pulse * 5,
        13 + pulse * 2.5 + surge * 3,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 240, 138, ${(0.42 + fastFlicker * 0.24).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        hearthY,
        cauldron.width * 0.34 + fastFlicker * 3,
        8.5 + fastFlicker * 1.5,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();

      // 0c) Layered roaring flame tongues licking up the cauldron flanks and hearth bed
      // Side tongues reach high along the iron pot sides; center tongues stay below the dish plaque.
      const flameSpecs: readonly {
        offsetX: number;
        baseOffsetY: number;
        w: number;
        h: number;
        freq: number;
        phase: number;
        outwardLean: number;
      }[] = [
        { offsetX: -0.45, baseOffsetY: -6, w: 28, h: 66, freq: 11.2, phase: 0.4, outwardLean: -10 },
        { offsetX: -0.34, baseOffsetY: -2, w: 30, h: 56, freq: 13.4, phase: 1.7, outwardLean: -6 },
        { offsetX: -0.19, baseOffsetY: 1, w: 26, h: 38, freq: 14.8, phase: 2.9, outwardLean: -3 },
        { offsetX: 0, baseOffsetY: 2, w: 30, h: 34, freq: 12.6, phase: 4.1, outwardLean: 0 },
        { offsetX: 0.19, baseOffsetY: 1, w: 26, h: 38, freq: 15.1, phase: 5.2, outwardLean: 3 },
        { offsetX: 0.34, baseOffsetY: -2, w: 30, h: 56, freq: 13.0, phase: 0.9, outwardLean: 6 },
        { offsetX: 0.45, baseOffsetY: -6, w: 28, h: 66, freq: 11.6, phase: 3.3, outwardLean: 10 },
      ];

      ctx.save();
      // Pass 1: Outer deep orange-red flames
      for (const spec of flameSpecs) {
        const wave = Math.sin(elapsedSec * spec.freq + spec.phase);
        const wave2 = Math.cos(elapsedSec * (spec.freq * 0.63) + spec.phase * 1.4);
        const fx = cx + spec.offsetX * cauldron.width;
        const fy = hearthY + spec.baseOffsetY;
        const fh = spec.h * (0.86 + 0.24 * (0.5 + 0.5 * wave)) * heightBoost;
        const fw = spec.w * (0.92 + 0.14 * (0.5 + 0.5 * wave2)) * (1 + surge * 0.18);
        const lean = spec.outwardLean + wave2 * 6.5;
        this.drawFlameTongue(ctx, fx, fy, fw, fh, lean, 'rgba(234, 88, 12, 0.88)');
      }
      // Pass 2: Mid vivid amber-orange licking flames
      ctx.globalCompositeOperation = 'lighter';
      for (const spec of flameSpecs) {
        const wave = Math.sin(elapsedSec * (spec.freq * 1.18) + spec.phase + 0.8);
        const wave2 = Math.sin(elapsedSec * (spec.freq * 0.77) + spec.phase * 1.9);
        const fx = cx + spec.offsetX * cauldron.width * 0.96;
        const fy = hearthY + spec.baseOffsetY + 1;
        const fh = spec.h * 0.72 * (0.82 + 0.28 * (0.5 + 0.5 * wave)) * heightBoost;
        const fw = spec.w * 0.72 * (0.9 + 0.16 * (0.5 + 0.5 * wave2));
        const lean = spec.outwardLean * 0.7 + wave2 * 5;
        this.drawFlameTongue(ctx, fx, fy, fw, fh, lean, 'rgba(251, 146, 60, 0.76)');
      }
      // Pass 3: Bright yellow-white incandescent hearth core
      for (const spec of flameSpecs) {
        const wave = Math.sin(elapsedSec * (spec.freq * 1.35) + spec.phase + 1.6);
        const fx = cx + spec.offsetX * cauldron.width * 0.88;
        const fy = hearthY + spec.baseOffsetY + 2;
        const fh = spec.h * 0.42 * (0.8 + 0.3 * (0.5 + 0.5 * wave)) * (1 + surge * 0.4);
        const fw = spec.w * 0.44;
        const lean = spec.outwardLean * 0.4 + wave * 3;
        this.drawFlameTongue(ctx, fx, fy, fw, fh, lean, 'rgba(254, 240, 138, 0.85)');
      }
      ctx.restore();

      // 0d) Rolling-boil golden heat shimmer at the cauldron mouth rim
      if (coreGlow) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22 + pulse * 0.1 + surge * 0.18;
        const rimW = cauldron.width * (0.78 + pulse * 0.06);
        const rimH = 26 + pulse * 6;
        ctx.drawImage(coreGlow, cx - rimW / 2, cauldron.y + 12, rimW, rimH);
        ctx.restore();
      }
    }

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
      this.h.fillRoundedRect(ctx, bx, by, barW, barH, 5);
      const fillW = Math.max(4, (barW - 4) * kitchen.progressRatio);
      ctx.fillStyle = kitchen.harvestRushActive ? '#fbbf24' : '#f59e0b';
      this.h.fillRoundedRect(ctx, bx + 2, by + 2, fillW, barH - 4, 3);
      if (kitchen.harvestRushActive) {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.72)';
        this.h.fillRoundedRect(ctx, bx + 2, by + 2, fillW, Math.max(2, (barH - 4) * 0.42), 2);
      }
    }

    // 3) Official crisp white floating Speech-Bubble Ingredient Indicator above the boiling water!
    const bob = Math.sin(elapsedSec * 4) * 2.5;
    const bubbleY = cauldron.y - 24 + bob;
    const primaryReq = recipe?.ingredients[0];
    const reqImg = primaryReq
      ? this.h.assets.getReady(getIngredientSpriteUrl(primaryReq.ingredientId))
      : null;
    const ownedQty = primaryReq ? (kitchen.inventory[primaryReq.ingredientId] ?? 0) : 0;
    const bubbleW = 64;
    const bubbleH = 54;

    ctx.fillStyle = '#f8f4ea';
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 3;
    this.h.fillRoundedRect(ctx, cx - bubbleW / 2, bubbleY - bubbleH / 2, bubbleW, bubbleH, 10);
    this.h.strokeRoundedRect(ctx, cx - bubbleW / 2, bubbleY - bubbleH / 2, bubbleW, bubbleH, 10);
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

    // 4) Ready-to-pickup cooked dishes waiting beside the cauldron rim (must walk to pot to pick up!)
    const potCount = kitchen.potDishCount ?? 0;
    if (potCount > 0) {
      const potStack = kitchen.potDishStack ?? [];
      const plateImg = this.h.assets.getReady(CORE_SPRITES.carriedPlate);
      const stackX = cauldron.x + 14;
      const stackBaseY = cauldron.y + cauldron.height - 34;
      const vis = Math.min(6, potCount);
      const glow = this.h.getGlowSprite('254,240,138');
      if (glow) {
        ctx.save();
        ctx.globalAlpha = 0.32 + 0.14 * Math.sin(elapsedSec * 6);
        ctx.drawImage(glow, stackX - 30, stackBaseY - vis * 9 - 18, 60, 48);
        ctx.restore();
      }
      for (let i = 0; i < vis; i += 1) {
        const rid = potStack[i] ?? displayId;
        const py = stackBaseY - i * 9.5;
        if (plateImg) {
          ctx.drawImage(plateImg, stackX - 21, py - 2, 42, 18);
        }
        const img = this.h.assets.getReady(getDishSpriteUrl(rid));
        if (img) {
          ctx.drawImage(img, stackX - 16, py - 18, 32, 32);
        }
      }
      const badgeY = stackBaseY - (vis - 1) * 9.5 - 22 + Math.sin(elapsedSec * 5) * 2;
      const label = `取菜 ×${potCount}`;
      ctx.font = '800 10.5px system-ui, -apple-system, sans-serif';
      const bw = Math.max(54, ctx.measureText(label).width + 12);
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      this.h.fillRoundedRect(ctx, stackX - bw / 2, badgeY - 10, bw, 20, 7);
      this.h.strokeRoundedRect(ctx, stackX - bw / 2, badgeY - 10, bw, 20, 7);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#78350f';
      ctx.fillText(label, stackX, badgeY);
    }

    // 5) In-world Rush hearth plaque at cauldron base (drawn BEFORE goblins & Chef Knight so player is never occluded)
    if (kitchen.rushUnlocked) {
      const hasCharcoal = (kitchen.emberCharcoal ?? 0) > 0;
      const rushActive = Boolean(kitchen.harvestRushActive);
      const pillText = !hasCharcoal ? '🔥 需炭晶' : rushActive ? '🔥 添炭' : '🔥 开启旺火';
      const pillY = cauldron.y + cauldron.height + 36;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2);
      ctx.save();
      ctx.font = '900 11.5px system-ui, -apple-system, sans-serif';
      const pillW = Math.max(76, ctx.measureText(pillText).width + 20);
      const pillH = 22;
      const pillX = cx - pillW / 2;

      if (hasCharcoal) {
        const glow = this.h.getGlowSprite('251,146,60');
        if (glow) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = rushActive ? 0.36 + pulse * 0.18 : 0.24 + pulse * 0.12;
          ctx.drawImage(glow, cx - pillW * 0.72, pillY - pillH * 0.9, pillW * 1.44, pillH * 1.8);
          ctx.restore();
        }
        const grad = ctx.createLinearGradient(0, pillY - pillH / 2, 0, pillY + pillH / 2);
        if (rushActive) {
          grad.addColorStop(0, '#fbbf24');
          grad.addColorStop(0.5, '#f97316');
          grad.addColorStop(1, '#dc2626');
        } else {
          grad.addColorStop(0, '#f97316');
          grad.addColorStop(1, '#b45309');
        }
        ctx.fillStyle = grad;
        this.h.fillRoundedRect(ctx, pillX, pillY - pillH / 2, pillW, pillH, 11);
        ctx.strokeStyle = rushActive ? '#fef08a' : '#fcd34d';
        ctx.lineWidth = 1.8;
        this.h.strokeRoundedRect(ctx, pillX, pillY - pillH / 2, pillW, pillH, 11);
        ctx.fillStyle = '#fffbeb';
      } else {
        ctx.globalAlpha = 0.84;
        ctx.fillStyle = 'rgba(41, 37, 36, 0.9)';
        this.h.fillRoundedRect(ctx, pillX, pillY - pillH / 2, pillW, pillH, 11);
        ctx.strokeStyle = 'rgba(120, 113, 108, 0.8)';
        ctx.lineWidth = 1.6;
        this.h.strokeRoundedRect(ctx, pillX, pillY - pillH / 2, pillW, pillH, 11);
        ctx.fillStyle = '#d6d3d1';
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, cx, pillY + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  drawGoblinCustomers(
    ctx: CanvasRenderingContext2D,
    customers: readonly GoblinCustomer[],
    departing: readonly DepartingGoblin[],
    elapsedSec: number,
  ): void {
    const goblinIdleImg = this.h.assets.getReady(CORE_SPRITES.goblinCustomer);
    const goblinWalkImg = this.h.assets.getReady(CORE_SPRITES.goblinCustomerWalk) ?? goblinIdleImg;
    const regularVariants = [
      { idle: goblinIdleImg, walk: goblinWalkImg },
      {
        idle: this.h.assets.getReady(CORE_SPRITES.goblinCustomerV2) ?? goblinIdleImg,
        walk:
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV2Walk) ??
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV2) ??
          goblinWalkImg,
      },
      {
        idle: this.h.assets.getReady(CORE_SPRITES.goblinCustomerV3) ?? goblinIdleImg,
        walk:
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV3Walk) ??
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV3) ??
          goblinWalkImg,
      },
      {
        idle: this.h.assets.getReady(CORE_SPRITES.goblinCustomerV4) ?? goblinIdleImg,
        walk:
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV4Walk) ??
          this.h.assets.getReady(CORE_SPRITES.goblinCustomerV4) ??
          goblinWalkImg,
      },
    ];
    const vipIdleImg = this.h.assets.getReady(CORE_SPRITES.goblinVip) ?? goblinIdleImg;
    const vipWalkImg = this.h.assets.getReady(CORE_SPRITES.goblinVipWalk) ?? vipIdleImg;
    const plateImg = this.h.assets.getReady(CORE_SPRITES.carriedPlate);

    // Draw back-to-front by Y so enlarged 104px goblins overlap naturally in 2.5D perspective
    const sorted = [...customers].sort((a, b) => a.y - b.y);
    for (const goblin of sorted) {
      const isVip = Boolean(goblin.isVip);
      const idx = goblin.slotIndex;
      const variantIdx =
        (((goblin.variant ?? idx) % regularVariants.length) + regularVariants.length) %
        regularVariants.length;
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
      this.h.drawSoftContactShadow(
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
        ctx.ellipse(gx, footY - 2, 34 + pulse * 4, 10.5 + pulse * 1.5, 0, 0, Math.PI * 2);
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
      const depVarIdx =
        (((dep.variant ?? 0) % regularVariants.length) + regularVariants.length) %
        regularVariants.length;
      const depReg = regularVariants[depVarIdx]!;
      const alpha = Math.max(0, Math.min(1, dep.remainingSec / 0.75));
      const dishImg = this.h.assets.getReady(getDishSpriteUrl(dep.recipeId));
      const isCatching = dep.catchTimerSec > 0;
      const catchT = isCatching ? 1 - dep.catchTimerSec / Math.max(0.01, dep.catchDurationSec) : 1;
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
      this.h.drawSoftContactShadow(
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

  /**
   * Draws the visiting Gourmet Critic standing beside the Food Cart on a burgundy velvet mat,
   * holding his tasting ledger (or beaming with his 3-star golden medallion upon completion)
   * with a compact overhead bubble showing the requested dish thumbnails.
   */
  drawGourmetCritic(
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
      ? (this.h.assets.getReady(CORE_SPRITES.npcGourmetCriticStar) ??
        this.h.assets.getReady(CORE_SPRITES.npcGourmetCritic))
      : this.h.assets.getReady(CORE_SPRITES.npcGourmetCritic);

    ctx.save();

    // Burgundy & gold velvet tasting mat beneath his feet
    ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
    ctx.strokeStyle = isStar ? '#fde047' : '#d97706';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, footY + 1, 42, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm spotlight halo during 3-star celebration (cached offscreen radial sprite)
    if (isStar) {
      drawCachedRadialGradient(
        ctx,
        cx,
        footY - 50,
        74,
        'kitchen_critic_star_spotlight',
        CRITIC_STAR_SPOTLIGHT_STOPS,
        0.44,
      );
    }

    this.h.drawSoftContactShadow(ctx, cx, footY, 24, 6, 0.42);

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
        const ix = cx - ((critic.items.length - 1) * 34) / 2 + idx * 34;
        const dishImg = this.h.assets.getReady(getDishSpriteUrl(item.recipeId));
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

  /**
   * Iconic original Chef Knight visual (steam_kitchen.jpg): curves a tall stack of
   * carried dishes on hand-drawn ceramic platters dynamically above the chef's toque,
   * bending gracefully opposite walking momentum, with golden glow for seasoned dishes.
   */
  drawCarriedDishStack(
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
    const plateImg = this.h.assets.getReady(CORE_SPRITES.carriedPlate);
    ctx.save();

    let topX = x;
    let topY = baseY;

    for (let idx = 0; idx < visibleCount; idx += 1) {
      const rid = dishStack[idx] ?? fallbackDishId;
      const dampIdx = Math.min(idx, 10) + Math.max(0, idx - 10) * 0.45;
      const curveX = leanDir * dampIdx * dampIdx * 0.22;
      const swayAmp = isMoving ? 1.35 * (dampIdx + 1) : 0.42 * (dampIdx + 1);
      const swayX = Math.sin(elapsedSec * (isMoving ? 10 : 3) - idx * 0.35) * swayAmp;
      const bx = x + curveX + swayX;
      const by = baseY - idx * stepY;
      topX = bx;
      topY = by;

      const isTopSeasoned = clampedSeasoned > 0 && idx >= visibleCount - clampedSeasoned;

      if (isTopSeasoned) {
        const glow = this.h.getGlowSprite('250,204,21');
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

      const dishImg = rid ? this.h.assets.getReady(getDishSpriteUrl(rid)) : null;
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
    const label = clampedSeasoned > 0 ? `✨×${totalCount} (${seasoningMult}×)` : `×${totalCount}`;
    ctx.font = '800 12px ui-monospace, SFMono-Regular, system-ui, sans-serif';
    const w = Math.max(40, ctx.measureText(label).width + 16);
    const pillY = topY - 29;
    ctx.fillStyle = clampedSeasoned > 0 ? '#fef08a' : '#f8eed6';
    this.h.fillRoundedRect(ctx, topX - w / 2, pillY - 10, w, 20, 7);
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 2.3;
    this.h.strokeRoundedRect(ctx, topX - w / 2, pillY - 10, w, 20, 7);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4a250b';
    ctx.fillText(label, topX, pillY + 0.5);
    ctx.restore();
  }

  /** Cozy ambient micro-details in the kitchen: rising torch embers, cauldron wisps, and portal dust motes. */
  drawKitchenAtmosphere(
    ctx: CanvasRenderingContext2D,
    layout: SceneLayout,
    kitchen: KitchenRenderState,
    elapsedSec: number,
  ): void {
    const w = layout.width;
    const h = layout.height;
    ctx.save();

    // 1) Rising embers above the 3 painted wall torches (flare taller during Harvest Rush)
    const rushActive = Boolean(kitchen.harvestRushActive);
    const rushSurge = Math.max(0, Math.min(1, kitchen.harvestRushSurge ?? 0));
    const torches: readonly [number, number][] = [
      [0.05, 0.37],
      [0.405, 0.37],
      [0.88, 0.37],
    ];
    const torchEmberCount = rushActive ? 5 : 3;
    for (let t = 0; t < torches.length; t += 1) {
      const [nx, ny] = torches[t]!;
      const tx = w * nx;
      const ty = h * ny;
      for (let k = 0; k < torchEmberCount; k += 1) {
        const cycle =
          (elapsedSec * (rushActive ? 0.72 : 0.52) + t * 0.31 + k / torchEmberCount) % 1;
        const ex = tx + Math.sin(elapsedSec * 2.8 + t * 3 + k * 2) * (rushActive ? 11 : 8);
        const ey = ty - cycle * (rushActive ? 58 : 42);
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * (rushActive ? 0.85 : 0.72);
        ctx.fillStyle = k % 2 === 0 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, (rushActive ? 2.2 : 1.8) - cycle * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2) Rising aromatic steam wisps above the Campfire Cauldron (+ roaring ember shower during Harvest Rush)
    const cauldron = layout.obstacles.find((o) => o.id === 'station_cauldron');
    if (cauldron) {
      const cx = cauldron.x + cauldron.width * 0.5;
      const cy = cauldron.y + 18;
      const wispCount = rushActive ? 8 : kitchen.isCooking ? 5 : 3;
      const wispSpeed = rushActive ? 0.88 : kitchen.isCooking ? 0.58 : 0.34;
      for (let i = 0; i < wispCount; i += 1) {
        const cycle = (elapsedSec * wispSpeed + i / wispCount) % 1;
        const wx =
          cx + Math.sin(elapsedSec * (rushActive ? 3.2 : 2.1) + i * 1.9) * (rushActive ? 22 : 14);
        const wy = cy - cycle * (rushActive ? 82 : 56);
        const wr = (rushActive ? 6.5 : 5) + cycle * (rushActive ? 12 : 9);
        ctx.globalAlpha =
          Math.sin(cycle * Math.PI) * (rushActive ? 0.3 : kitchen.isCooking ? 0.24 : 0.14);
        ctx.fillStyle = rushActive ? (i % 2 === 0 ? '#fde68a' : '#fed7aa') : '#fef3c7';
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (rushActive) {
        const hearthY = cauldron.y + cauldron.height - 12;
        const emberCount = 18;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < emberCount; k += 1) {
          const speed = 0.85 + (k % 4) * 0.22 + rushSurge * 0.35;
          const cycle = (elapsedSec * speed + k / emberCount) % 1;
          const normSpread = ((k * 0.6180339) % 1) * 2 - 1; // deterministic golden-ratio spread [-1, 1]
          const spread = normSpread * (cauldron.width * 0.52);
          const sway = Math.sin(elapsedSec * (4.4 + (k % 3) * 1.3) + k * 2.1) * (10 + cycle * 10);
          const ex = cx + spread + sway;
          const riseDist = cauldron.height * (1.28 + (k % 3) * 0.18 + rushSurge * 0.35);
          const ey = hearthY - cycle * riseDist;
          const r = (3.4 - (k % 3) * 0.55) * (1 - cycle * 0.55);
          ctx.globalAlpha = Math.sin(cycle * Math.PI) * (0.85 + rushSurge * 0.15);
          ctx.fillStyle = k % 3 === 0 ? '#fef08a' : k % 3 === 1 ? '#fb923c' : '#f97316';
          ctx.beginPath();
          ctx.arc(ex, ey, Math.max(0.8, r), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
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

  /** Renders a smooth organic hand-painted licking flame tongue anchored at (x, baseY). */
  private drawFlameTongue(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    width: number,
    height: number,
    lean: number,
    color: string,
  ): void {
    const halfW = width * 0.5;
    const tipX = x + lean;
    const tipY = baseY - height;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - halfW, baseY);
    ctx.bezierCurveTo(
      x - halfW * 1.08,
      baseY - height * 0.42,
      tipX - halfW * 0.48,
      baseY - height * 0.72,
      tipX,
      tipY,
    );
    ctx.bezierCurveTo(
      tipX + halfW * 0.48,
      baseY - height * 0.72,
      x + halfW * 1.08,
      baseY - height * 0.42,
      x + halfW,
      baseY,
    );
    ctx.quadraticCurveTo(x, baseY + width * 0.22, x - halfW, baseY);
    ctx.closePath();
    ctx.fill();
  }
}
