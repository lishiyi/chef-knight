import { getSignatureSpriteUrl, getWeaponDef } from '@/data';
import type {
  EnemyProjectileEntity,
  HammerSlamVisual,
  LightningBoltVisual,
  OrbitingSpatulaPos,
  RollingPinProjectile,
  SlashArcEffect,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import type { CanvasRenderHelpers } from './RenderContext';

/**
 * Combat VFX & weapon-arc render pass: slash arcs, aim cone, signature skill visuals
 * (rolling pins, chain lightning, thrown hammers, hammer slams, orbiting spatulas),
 * and enemy projectiles.
 */
export class WeaponVfxRenderer {
  constructor(private readonly h: CanvasRenderHelpers) {}

  drawEnemyProjectiles(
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

  drawRollingPins(ctx: CanvasRenderingContext2D, pins: readonly RollingPinProjectile[]): void {
    for (const pin of pins) {
      ctx.save();
      ctx.translate(pin.x, pin.y);
      ctx.rotate(pin.angleRad + Math.PI / 2);

      const w = pin.halfWidth * 1.75;
      const h = 24;
      ctx.fillStyle = '#8b4e24';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3.2;
      this.h.fillRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      this.h.strokeRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      ctx.fillStyle = '#df8d3b';
      this.h.fillRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 3.5;
      this.h.strokeRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.52)';
      this.h.fillRoundedRect(ctx, -w / 2 + 8, -h / 2 + 4, w - 16, 5, 3);
      ctx.restore();
    }
  }

  drawLightningBolts(ctx: CanvasRenderingContext2D, bolts: readonly LightningBoltVisual[]): void {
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
          ctx.lineTo(prev.x + (pt.x - prev.x) * f + jag, prev.y + (pt.y - prev.y) * f - jag * 0.7);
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

  /** Renders spinning parabolic flying Schnitzel Hammers with ground target shadow. */
  drawThrownHammers(
    ctx: CanvasRenderingContext2D,
    hammers: readonly ThrownHammerProjectile[],
  ): void {
    const hammerImg = this.h.assets.getReady(getSignatureSpriteUrl('schnitzel_hammer'));
    for (const hammer of hammers) {
      const t = Math.min(1, hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec));
      ctx.save();

      // Target landing ring preview + shadow on floor
      ctx.beginPath();
      ctx.ellipse(hammer.x, hammer.y + 4, 14 + t * 8, 7 + t * 4, 0, 0, Math.PI * 2);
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

  drawHammerSlams(ctx: CanvasRenderingContext2D, slams: readonly HammerSlamVisual[]): void {
    const hammerImg = this.h.assets.getReady(getSignatureSpriteUrl('schnitzel_hammer'));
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

  drawOrbitingSpatulas(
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
      this.h.fillRoundedRect(ctx, -10, -16, 20, 19, 4);
      this.h.strokeRoundedRect(ctx, -10, -16, 20, 19, 4);
      ctx.restore();
    }
  }

  /** Soft feathered elliptical contact shadow rendered via cached offscreen radial sprite. */

  drawSlashEffects(ctx: CanvasRenderingContext2D, slashes: readonly SlashArcEffect[]): void {
    for (const slash of slashes) {
      const t = Math.min(1, slash.elapsedSec / slash.durationSec);
      const alpha = (1 - t) * (1 - t * 0.35);
      const weapon = getWeaponDef(slash.weaponId);
      const style = weapon.visual.slashStyle;
      const glow = weapon.visual.glowRgba;
      const halfArcRad = (slash.arcDeg * Math.PI) / 180 / 2;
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

  drawAimCone(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    arcDeg: number,
    range: number,
    highContrast: boolean,
  ): void {
    const halfArcRad = (arcDeg * Math.PI) / 180 / 2;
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
        ctx.lineTo(player.x + Math.cos(endAngle) * range, player.y + Math.sin(endAngle) * range);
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
          const taper = Math.sin(tMid * Math.PI) ** 0.85;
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
}
