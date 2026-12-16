import {
  CORE_SPRITES,
  DEFAULT_WEAPON_ID,
  getWeaponDef,
  getWeaponSpriteUrl,
  type WeaponId,
} from '@/data';
import { getRogueliteWeaponSpriteUrl, type RogueliteWeaponId } from '@/data/roguelite';
import type { SlashArcEffect } from '@/game/core/DungeonEntities';
import { PLAYER_HIT_FLASH_SEC } from '@/game/systems/CombatSystem';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import {
  drawCachedLinearBand,
  drawCachedRadialGradient,
  type GradientStop,
  prefersReducedMotion,
} from '../gradientCache';
import type { CanvasRenderHelpers } from '../RenderContext';

const WOK_FEVER_AURA_STOPS: readonly GradientStop[] = [
  [0, 'rgba(251, 146, 60, 0.16)'],
  [0.65, 'rgba(249, 115, 22, 0.07)'],
  [1, 'rgba(249, 115, 22, 0)'],
];

const CLEAVER_BLADE_STOPS: Readonly<Record<0 | 1 | 2 | 3, readonly GradientStop[]>> = {
  0: [
    [0, '#cbd5e1'],
    [0.55, '#f8fafc'],
    [1, '#94a3b8'],
  ],
  1: [
    [0, '#94a3b8'],
    [0.5, '#f0f9ff'],
    [1, '#7dd3fc'],
  ],
  2: [
    [0, '#d97706'],
    [0.5, '#fef08a'],
    [1, '#f59e0b'],
  ],
  3: [
    [0, '#4f46e5'],
    [0.45, '#a855f7'],
    [0.82, '#e0e7ff'],
    [1, '#fde047'],
  ],
};

/**
 * Renders the Chef Knight avatar, status auras (Wok Fever, Iron Apron, Adrenaline),
 * and equipped weapon / evolved cleaver visuals.
 */
export class PlayerRenderer {
  private prevSpeed = 0;
  private dashStretch = 0;
  private dashAxisX = 1;
  private dashAxisY = 0;
  private lastElapsedSec = -1;
  private kitchenFaceLeft = false;

  constructor(private readonly h: CanvasRenderHelpers) {}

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
    equippedWeaponRefined: boolean = false,
    damageInvulnerableSec: number = 0,
    rogueliteWeaponId?: RogueliteWeaponId,
  ): void {
    const { x, y, radius, aimAngleRad, isMoving } = player;
    const reducedMotion = prefersReducedMotion();
    const dt =
      this.lastElapsedSec >= 0 && elapsedSec >= this.lastElapsedSec
        ? Math.min(0.1, elapsedSec - this.lastElapsedSec)
        : 0;
    this.lastElapsedSec = elapsedSec;

    const speed = Math.hypot(player.vx, player.vy);
    if (reducedMotion) {
      this.dashStretch = 0;
    } else {
      // Detect dash / sudden burst launch or crisp stop for elastic axial stretch (~10%) & rebound
      const accel = speed - this.prevSpeed;
      if ((accel > 85 && speed > 180) || speed > 315) {
        const inv = speed > 1 ? 1 / speed : 1;
        this.dashAxisX = player.vx * inv;
        this.dashAxisY = player.vy * inv;
        this.dashStretch = Math.min(0.1, Math.max(this.dashStretch, speed > 315 ? 0.1 : 0.085));
      } else if (this.prevSpeed > 180 && !isMoving && this.dashStretch <= 0.01) {
        this.dashStretch = -0.04;
      }
      if (dt > 0 && Math.abs(this.dashStretch) > 0.0005) {
        this.dashStretch *= Math.exp(-dt * 12);
        if (Math.abs(this.dashStretch) < 0.002) {
          this.dashStretch = 0;
        }
      }
    }
    this.prevSpeed = speed;

    const isSlashing =
      showWeapon && latestSlash !== null && latestSlash.elapsedSec < latestSlash.durationSec * 0.78;
    const walkWave = !reducedMotion && isMoving ? Math.sin(elapsedSec * 14) : 0;
    const walkBob = !reducedMotion && isMoving ? Math.abs(walkWave) * 3.0 : 0;
    const idleBreath =
      !reducedMotion && !isMoving && !isSlashing ? Math.sin(elapsedSec * 3.2) * 0.022 : 0;
    const hitFlashRatio =
      showWeapon && hitFlashSec > 0
        ? Math.max(0, Math.min(1, hitFlashSec / PLAYER_HIT_FLASH_SEC))
        : 0;
    // Elastic squash-and-stretch + brief damped horizontal recoil during real hurt flash
    const hitSquashMult =
      !reducedMotion && hitFlashRatio > 0 ? 1 - Math.sin(hitFlashRatio * Math.PI) * 0.16 : 1;
    const hitShakeX =
      !reducedMotion && hitFlashRatio > 0
        ? Math.sin(hitFlashRatio * Math.PI * 6) * 5.5 * hitFlashRatio
        : 0;
    // Gentle gait squash/stretch (±4%) + axial dash stretch (~10%) layered cleanly with hurt squash
    const dashScaleX = 1 + this.dashStretch * (Math.abs(this.dashAxisX) - Math.abs(this.dashAxisY));
    const dashScaleY = 1 + this.dashStretch * (Math.abs(this.dashAxisY) - Math.abs(this.dashAxisX));
    const baseSquashY = reducedMotion
      ? 1
      : isSlashing
        ? 0.94
        : isMoving
          ? 0.98 + Math.abs(walkWave) * 0.04
          : 1 + idleBreath;
    const squashY = baseSquashY * hitSquashMult * dashScaleY;
    const squashX = (2 - baseSquashY * hitSquashMult) * dashScaleX;
    let faceLeft: boolean;
    if (showWeapon) {
      faceLeft = Math.cos(aimAngleRad) < -0.18;
      this.kitchenFaceLeft = false;
    } else {
      if (player.vx < -8) {
        this.kitchenFaceLeft = true;
      } else if (player.vx > 8) {
        this.kitchenFaceLeft = false;
      }
      faceLeft = this.kitchenFaceLeft;
    }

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
    if (damageInvulnerableSec > 0) {
      // High-contrast post-damage blink (0.32 <-> 1.0); keep fully opaque during initial white flash peak
      if (hitFlashRatio <= 0.5 && Math.floor(elapsedSec * 22) % 2 === 0) {
        ctx.globalAlpha = 0.32;
      }
    } else if (invulnerableSec > 0) {
      // Soft protective sheen during layer/room transitions or shield i-frames (no harsh hurt blink)
      ctx.globalAlpha = 0.84 + 0.1 * Math.sin(elapsedSec * 7.5);
    }

    // Soft feathered grounded contact shadow planted directly under Chef Knight's boots (height-synced)
    const shadowScale = showWeapon ? 1.32 : 1.66;
    const footY = y + radius * (showWeapon ? 0.92 : 1.05);
    const liftShrink = Math.max(0.84, 1 - walkBob * 0.035);
    this.h.drawSoftContactShadow(
      ctx,
      x,
      footY - 1,
      radius * shadowScale * liftShrink,
      radius * (showWeapon ? 0.42 : 0.48) * liftShrink,
      0.32 * liftShrink,
    );

    // Wok Fever fiery stove aura + rising embers (subtle radial glow, no dashed ring)
    if (showWeapon && feverRemainingSec > 0) {
      const fp = 0.5 + 0.5 * Math.sin(elapsedSec * 12);
      ctx.save();
      drawCachedRadialGradient(
        ctx,
        x,
        y + 4,
        radius + 18 + fp * 3,
        'wok_fever_aura',
        WOK_FEVER_AURA_STOPS,
        1,
      );
      for (let e = 0; e < 5; e += 1) {
        const cyc = (elapsedSec * 1.35 + e * 0.2) % 1;
        const ex = x + Math.cos(elapsedSec * 3.6 + e * 1.55) * (radius + 4);
        const ey = y + 10 - cyc * 42;
        ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.62;
        ctx.fillStyle = e % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.3 - cyc * 1.0, 0, Math.PI * 2);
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

    // Rolling Pin Adrenaline Boost restrained slipstream speed streaks (no ground circle)
    if (showWeapon && adrenalineRemainingSec > 0) {
      const speedMag = Math.hypot(player.vx, player.vy);
      const trailAngle = speedMag > 12 ? Math.atan2(-player.vy, -player.vx) : aimAngleRad + Math.PI;
      const ux = Math.cos(trailAngle);
      const uy = Math.sin(trailAngle);
      const px = -uy;
      const py = ux;
      ctx.save();
      ctx.lineCap = 'round';
      for (let s = 0; s < 3; s += 1) {
        const phase = (elapsedSec * 3.2 + s * 0.33) % 1;
        const side = s === 0 ? -1 : s === 1 ? 1 : 0;
        const lateral = side * (radius * 0.58) + Math.sin(elapsedSec * 6 + s) * 2;
        const startDist = radius * 0.45 + phase * 10;
        const len = 10 + (1 - phase) * 8;
        const alpha = Math.sin(phase * Math.PI) * (speedMag > 12 ? 0.42 : 0.24);
        ctx.strokeStyle =
          s === 2
            ? `rgba(254, 249, 195, ${alpha.toFixed(3)})`
            : `rgba(224, 242, 254, ${alpha.toFixed(3)})`;
        ctx.lineWidth = s === 2 ? 1.5 : 1.25;
        ctx.beginPath();
        ctx.moveTo(x + px * lateral + ux * startDist, footY - 4 + py * lateral + uy * startDist);
        ctx.lineTo(
          x + px * lateral + ux * (startDist + len),
          footY - 4 + py * lateral + uy * (startDist + len),
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    if (highContrast || (showWeapon && hitFlashRatio > 0)) {
      ctx.beginPath();
      ctx.arc(x + hitShakeX, y + 6, radius + 8 + hitFlashRatio * 4, 0, Math.PI * 2);
      ctx.strokeStyle = hitFlashRatio > 0.5 ? '#fff1f2' : hitFlashRatio > 0 ? '#ff3b5c' : '#22d3ee';
      ctx.lineWidth = highContrast ? 2.8 : hitFlashRatio > 0 ? 2.8 : 2.2;
      ctx.stroke();
    } else if (
      showWeapon &&
      invulnerableSec > 0 &&
      damageInvulnerableSec <= 0 &&
      shieldCharges <= 0
    ) {
      // Gentle translucent protective sheen during layer/room transition i-frames
      const sp = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y + 4, radius + 11 + sp * 2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.24 + sp * 0.16).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Animated held equipped weapon (hand-painted WebP sprite with vector fallback while decoding)
    if (showWeapon) {
      const isExclusiveRanged =
        rogueliteWeaponId === 'pepper_mill_blaster' || rogueliteWeaponId === 'frost_spit_carbine';
      if (isExclusiveRanged) {
        const exclusiveImg = this.h.assets.getReady(getRogueliteWeaponSpriteUrl(rogueliteWeaponId));
        if (exclusiveImg) {
          const isCarbine = rogueliteWeaponId === 'frost_spit_carbine';
          const weaponSize = isCarbine ? 56 : 48;
          const holdDist = radius + (isCarbine ? 18 : 16);
          const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5);
          ctx.save();
          ctx.translate(x + hitShakeX, y);
          ctx.rotate(aimAngleRad);
          if (Math.cos(aimAngleRad) < 0) {
            ctx.scale(1, -1);
          }
          this.h.drawGlowAt(
            ctx,
            isCarbine ? '103,232,249' : '125,211,252',
            holdDist + weaponSize * (isCarbine ? 0.36 : 0.32),
            0,
            isCarbine ? 15 : 14,
            (isCarbine ? 0.16 : 0.14) + pulse * 0.06,
          );
          ctx.translate(holdDist, 0);
          // Exclusive ranged WebPs are painted diagonally bottom-left -> top-right (-45°), so rotate +45° to point along +X
          ctx.rotate(Math.PI * 0.25);
          ctx.drawImage(exclusiveImg, -weaponSize * 0.5, -weaponSize * 0.5, weaponSize, weaponSize);
          ctx.restore();
        } else {
          this.drawExclusiveRogueliteRangedWeapon(
            ctx,
            x + hitShakeX,
            y,
            radius,
            aimAngleRad,
            elapsedSec,
            rogueliteWeaponId,
          );
        }
      } else {
        const weaponDef = getWeaponDef(equippedWeaponId);
        const style = weaponDef.visual.slashStyle;
        const isLance = style === 'lance_thrust';
        const isWok = style === 'wok_ring';
        let weaponAngle = aimAngleRad + (isLance ? 0.08 : 0.52);
        let thrustForwardPx = 0;
        if (latestSlash) {
          const t = Math.min(1, latestSlash.elapsedSec / latestSlash.durationSec);
          const flip = latestSlash.swingFlip ?? 1;
          if (isLance) {
            weaponAngle = latestSlash.aimAngleRad;
            // Brisk snap-out thrust peaking early at t~0.28, then smooth recoil
            const lungeCurve =
              t < 0.28 ? 1 - (1 - t / 0.28) ** 3 : Math.max(0, 1 - ((t - 0.28) / 0.72) ** 1.6);
            thrustForwardPx = lungeCurve * 30;
          } else if (isWok || latestSlash.arcDeg >= 355) {
            // Smooth accelerated 360° wok whirl
            const spinEase = 1 - (1 - t) ** 2.4;
            weaponAngle = latestSlash.aimAngleRad + flip * spinEase * Math.PI * 2;
            thrustForwardPx = Math.sin(t * Math.PI) * 8;
          } else {
            // Heavy cleave has a tiny anticipation wind-up then explosive snap; lighter weapons snap immediately
            const sweepEase =
              style === 'heavy_cleave'
                ? t < 0.16
                  ? -0.14 * Math.sin((t / 0.16) * Math.PI)
                  : 1 - (1 - (t - 0.16) / 0.84) ** 3.2
                : 1 - (1 - t) ** 3;
            const halfSpan = Math.min(
              Math.PI * 0.78,
              ((latestSlash.arcDeg * Math.PI) / 180) * 0.56,
            );
            weaponAngle = latestSlash.aimAngleRad + flip * (-halfSpan + halfSpan * 2 * sweepEase);
            thrustForwardPx =
              Math.sin(Math.min(1, t * 1.35) * Math.PI) * (style === 'heavy_cleave' ? 9 : 5);
          }
        }
        const weaponImg = this.h.assets.getReady(getWeaponSpriteUrl(equippedWeaponId));
        if (weaponImg) {
          ctx.save();
          ctx.translate(x + hitShakeX, y);
          ctx.rotate(weaponAngle);
          const weaponSize =
            equippedWeaponId === 'skewer_lance'
              ? 56
              : equippedWeaponId === 'cast_iron_wok'
                ? 48
                : 46;
          const holdDist = radius + 16 + thrustForwardPx;
          if (equippedWeaponRefined || feverRemainingSec > 0) {
            const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (feverRemainingSec > 0 ? 10 : 6));
            const auraRgb =
              feverRemainingSec > 0
                ? weaponDef.visual.slashStyle === 'twin_flurry'
                  ? '56,189,248'
                  : weaponDef.visual.slashStyle === 'starlight_arc'
                    ? '232,121,249'
                    : '251,146,60'
                : weaponDef.refinement.accentRgb;
            this.h.drawGlowAt(ctx, auraRgb, holdDist, 0, weaponSize * 0.58, 0.13 + pulse * 0.06);
            if (equippedWeaponRefined) {
              // Subtle twinkling 4-point star glint near the blade tip (zero geometric circle)
              const twinkle = 0.45 + 0.55 * Math.sin(elapsedSec * 5.2);
              const gx = holdDist + weaponSize * 0.24;
              const gy = -weaponSize * 0.18;
              const gr = 2.0 + twinkle * 2.2;
              ctx.fillStyle = `rgba(254, 249, 195, ${(0.35 + twinkle * 0.4).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(gx, gy - gr);
              ctx.lineTo(gx + gr * 0.28, gy - gr * 0.28);
              ctx.lineTo(gx + gr, gy);
              ctx.lineTo(gx + gr * 0.28, gy + gr * 0.28);
              ctx.lineTo(gx, gy + gr);
              ctx.lineTo(gx - gr * 0.28, gy + gr * 0.28);
              ctx.lineTo(gx - gr, gy);
              ctx.lineTo(gx - gr * 0.28, gy - gr * 0.28);
              ctx.closePath();
              ctx.fill();
            }
          } else if (cleaverTier >= 2 || equippedWeaponId === 'starlight_ladle') {
            const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 6.5);
            this.h.drawGlowAt(
              ctx,
              weaponDef.visual.glowRgba,
              holdDist,
              0,
              weaponSize * 0.52,
              0.09 + pulse * 0.04,
            );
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
          ctx.translate(x + hitShakeX, y);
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

          // Cleaver blade metallic gradient per evolution tier (cached horizontal band)
          ctx.beginPath();
          ctx.moveTo(radius + 13, -5);
          ctx.lineTo(radius + bladeReach, -bladeHalfH);
          ctx.lineTo(radius + bladeReach, bladeHalfH + 1);
          ctx.lineTo(radius + 13, 7.5);
          ctx.closePath();
          ctx.fillStyle = '#cbd5e1';
          ctx.fill();
          ctx.save();
          ctx.clip();
          drawCachedLinearBand(
            ctx,
            radius + 13,
            -bladeHalfH,
            bladeReach - 13,
            bladeHalfH * 2 + 2,
            'horizontal',
            `cleaver_blade_t${cleaverTier}`,
            CLEAVER_BLADE_STOPS[cleaverTier],
            1,
          );
          ctx.restore();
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
    }

    if (chefImg) {
      const sz = showWeapon ? radius * 4.15 : radius * 6.95;
      const lungePx =
        isSlashing && latestSlash
          ? Math.sin(Math.min(1, latestSlash.elapsedSec / latestSlash.durationSec) * Math.PI) * 5.5
          : 0;
      const lungeX = lungePx > 0 ? Math.cos(latestSlash!.aimAngleRad) * lungePx : 0;
      const lungeY = lungePx > 0 ? Math.sin(latestSlash!.aimAngleRad) * (lungePx * 0.65) : 0;
      ctx.save();
      ctx.translate(x + lungeX + hitShakeX, footY - walkBob + lungeY);
      ctx.scale((faceLeft ? -1 : 1) * squashX, squashY);
      ctx.drawImage(chefImg, -sz / 2, -sz * 0.957, sz, sz);
      if (hitFlashRatio > 0) {
        // Two-stage player hit flash: intense pure-white first half -> crimson tint second half
        if (hitFlashRatio > 0.5) {
          const whiteSil = this.h.assets.getWhiteSilhouette(activeChefUrl);
          if (whiteSil) {
            ctx.globalAlpha = 0.9;
            ctx.drawImage(whiteSil, -sz / 2, -sz * 0.957, sz, sz);
          }
        } else {
          const crimsonSil = this.h.assets.getTintedSilhouette(activeChefUrl, '#e11d48');
          if (crimsonSil) {
            ctx.globalAlpha = 0.3 + (hitFlashRatio / 0.5) * 0.45;
            ctx.drawImage(crimsonSil, -sz / 2, -sz * 0.957, sz, sz);
          }
        }
      }
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(x + hitShakeX, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hitFlashRatio > 0.5 ? '#ffffff' : hitFlashRatio > 0 ? '#e11d48' : '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Hand-drawn vector placeholder for roguelite-exclusive ranged weapons while WebP sprites are pending.
   * Drawn along the player's aim angle with cold ice-cyan / star-blue highlights (zero HTTP requests).
   */
  private drawExclusiveRogueliteRangedWeapon(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    aimAngleRad: number,
    elapsedSec: number,
    weaponId: 'pepper_mill_blaster' | 'frost_spit_carbine',
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 7.5);
    const flipY = Math.cos(aimAngleRad) < 0 ? -1 : 1;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(aimAngleRad);
    ctx.scale(1, flipY);

    if (weaponId === 'pepper_mill_blaster') {
      // Twin Pepper Blaster: walnut & brass double-barrel grinder with cold star-blue muzzles
      const baseDist = radius + 4;
      this.h.drawGlowAt(ctx, '125,211,252', baseDist + 24, 0, 14, 0.14 + pulse * 0.06);

      // Rear grinder crank knob
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2;
      this.h.fillRoundedRect(ctx, baseDist - 5, -3.5, 6, 7, 2);
      this.h.strokeRoundedRect(ctx, baseDist - 5, -3.5, 6, 7, 2);

      // Walnut body chamber
      ctx.fillStyle = '#8b4d22';
      this.h.fillRoundedRect(ctx, baseDist, -7.5, 13, 15, 4);
      this.h.strokeRoundedRect(ctx, baseDist, -7.5, 13, 15, 4);

      // Twin frost-steel parallel barrels
      ctx.fillStyle = '#64748b';
      this.h.fillRoundedRect(ctx, baseDist + 11, -6.8, 15, 5.2, 2);
      this.h.strokeRoundedRect(ctx, baseDist + 11, -6.8, 15, 5.2, 2);
      this.h.fillRoundedRect(ctx, baseDist + 11, 1.6, 15, 5.2, 2);
      this.h.strokeRoundedRect(ctx, baseDist + 11, 1.6, 15, 5.2, 2);

      // Brass clamp collar
      ctx.fillStyle = '#f59e0b';
      this.h.fillRoundedRect(ctx, baseDist + 12, -7.5, 4.5, 15, 1.5);
      this.h.strokeRoundedRect(ctx, baseDist + 12, -7.5, 4.5, 15, 1.5);

      // Cold star-blue muzzle rings
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(baseDist + 22.5, -6.4, 3.8, 4.4);
      ctx.fillRect(baseDist + 22.5, 2.0, 3.8, 4.4);
    } else {
      // Frost-Steel Skewer Carbine: walnut stock, ice crystal sight, long frost-cyan needle barrel
      const baseDist = radius + 2;
      this.h.drawGlowAt(ctx, '103,232,249', baseDist + 34, 0, 15, 0.16 + pulse * 0.06);

      // Walnut stock
      ctx.fillStyle = '#7c3f1c';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2;
      this.h.fillRoundedRect(ctx, baseDist - 6, -3.5, 12, 8, 2.5);
      this.h.strokeRoundedRect(ctx, baseDist - 6, -3.5, 12, 8, 2.5);

      // Steel receiver
      ctx.fillStyle = '#475569';
      this.h.fillRoundedRect(ctx, baseDist + 4, -5.5, 13, 10, 3);
      this.h.strokeRoundedRect(ctx, baseDist + 4, -5.5, 13, 10, 3);

      // Ice-cyan crystal scope/conduit on top
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.moveTo(baseDist + 7, -5.5);
      ctx.lineTo(baseDist + 11, -10.5);
      ctx.lineTo(baseDist + 15, -5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Long frost-steel skewer barrel
      ctx.fillStyle = '#cbd5e1';
      this.h.fillRoundedRect(ctx, baseDist + 15, -3.2, 20, 5.6, 2);
      this.h.strokeRoundedRect(ctx, baseDist + 15, -3.2, 20, 5.6, 2);

      // Cooling fins
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(baseDist + 21, -4.6, 2.6, 8.4);
      ctx.fillRect(baseDist + 27, -4.2, 2.6, 7.6);

      // Tapered frost needle muzzle tip
      ctx.fillStyle = '#cffafe';
      ctx.beginPath();
      ctx.moveTo(baseDist + 34, -3.2);
      ctx.lineTo(baseDist + 43, -0.4);
      ctx.lineTo(baseDist + 34, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}
