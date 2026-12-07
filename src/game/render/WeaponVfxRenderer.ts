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
      const isRefined = Boolean(slash.isRefined);
      const isFever = Boolean(slash.isFever);
      const glow = isRefined ? weapon.refinement.accentRgb : weapon.visual.glowRgba;
      const accentColor = weapon.refinement.accentColor;
      const halfArcRad = (slash.arcDeg * Math.PI) / 180 / 2;
      const startAngle = slash.aimAngleRad - halfArcRad;
      const endAngle = slash.aimAngleRad + halfArcRad;
      const outerRadius = slash.range * (0.86 + 0.16 * t);
      const isCorridor =
        slash.hitShape === 'corridor' ||
        (style === 'lance_thrust' && !slash.isWeaponProc && slash.arcDeg < 355);

      ctx.save();
      ctx.globalAlpha = alpha;

      // 0a. Refined Skewer Lance sweet-spot 8-point blazing star burst at farthest target
      if (slash.refinedProcKind === 'lance_spark_burst') {
        const ix = slash.impactX ?? slash.x + Math.cos(slash.aimAngleRad) * 90;
        const iy = slash.impactY ?? slash.y + Math.sin(slash.aimAngleRad) * 90;
        const burstR = slash.range * (0.55 + 0.55 * t);
        ctx.beginPath();
        ctx.arc(ix, iy, burstR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3.2 * (1 - t * 0.45);
        ctx.stroke();

        // 8-point blazing sunburst star
        ctx.beginPath();
        for (let k = 0; k < 16; k += 1) {
          const r = k % 2 === 0 ? burstR * 0.95 : burstR * 0.34;
          const a = (k * Math.PI) / 8 + t * 0.5;
          const sx = ix + Math.cos(a) * r;
          const sy = iy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 251, 235, 0.85)';
        ctx.fill();
        ctx.restore();
        continue;
      }

      // 0b. Refined Butcher Cleaver molten ground-cleave fissure along aim axis
      if (slash.refinedProcKind === 'cleaver_fissure') {
        const reach = slash.range * (0.78 + 0.25 * t);
        const ux = Math.cos(slash.aimAngleRad);
        const uy = Math.sin(slash.aimAngleRad);
        const px = -uy;
        const py = ux;
        ctx.beginPath();
        ctx.moveTo(slash.x + ux * 16, slash.y + uy * 16);
        ctx.lineTo(slash.x + ux * (reach * 0.36) + px * 7, slash.y + uy * (reach * 0.36) + py * 7);
        ctx.lineTo(slash.x + ux * (reach * 0.66) - px * 6, slash.y + uy * (reach * 0.66) - py * 6);
        ctx.lineTo(slash.x + ux * reach, slash.y + uy * reach);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 10 * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3.6 * (1 - t * 0.5);
        ctx.stroke();

        // Cross impact burst at fissure tip
        const tipX = slash.x + ux * reach;
        const tipY = slash.y + uy * reach;
        const cr = (14 + t * 8) * (1 - t * 0.35);
        ctx.strokeStyle = '#fff1f2';
        ctx.lineWidth = 3.2 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.moveTo(tipX - cr, tipY - cr * 0.7);
        ctx.lineTo(tipX + cr, tipY + cr * 0.7);
        ctx.moveTo(tipX + cr, tipY - cr * 0.7);
        ctx.lineTo(tipX - cr, tipY + cr * 0.7);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // 1. Searing Skewer Lance: exact WYSIWYG rectangular piercing corridor (Trident Blaze when Refined)
      if (isCorridor && !slash.isWeaponProc) {
        const halfW = Math.max(18, slash.corridorHalfWidth ?? 24);
        const reach = slash.range * (0.88 + 0.14 * t);
        ctx.translate(slash.x, slash.y);
        ctx.rotate(slash.aimAngleRad);

        // Sleek rounded capsule corridor wake matching exact hitbox width
        const capR = Math.min(halfW, 18);
        ctx.fillStyle = `rgba(${glow}, ${isRefined ? 0.19 : 0.14})`;
        this.h.fillRoundedRect(ctx, 2, -halfW, Math.max(12, reach - 2), halfW * 2, capR);

        // Sweet-spot (62%..100%) blazing gold zone highlight
        const sweetX = reach * 0.62;
        ctx.fillStyle = isRefined ? 'rgba(254, 240, 138, 0.32)' : 'rgba(254, 240, 138, 0.24)';
        this.h.fillRoundedRect(
          ctx,
          sweetX,
          -halfW + 1,
          Math.max(8, reach - sweetX),
          (halfW - 1) * 2,
          Math.min(halfW - 1, 16),
        );

        // Sharp golden spear tip core tapering to tip
        const coreH = halfW * ((isRefined ? 0.72 : 0.62) * (1 - t * 0.35));
        ctx.beginPath();
        ctx.moveTo(6, -coreH);
        ctx.lineTo(reach, 0);
        ctx.lineTo(6, coreH);
        ctx.closePath();
        ctx.fillStyle = isFever ? 'rgba(254, 215, 170, 0.88)' : 'rgba(255, 251, 235, 0.78)';
        ctx.fill();

        // Crisp center lance line (+ dual flanking flame prongs when Refined!)
        ctx.strokeStyle = isFever ? '#fb923c' : weapon.visual.primaryColor;
        ctx.lineWidth = (isRefined ? 4.0 : 3.2) * (1 - t * 0.4);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(reach, 0);
        ctx.stroke();

        if (isRefined) {
          const prongY = halfW * 0.54;
          const prongReach = reach * 0.9;
          ctx.strokeStyle = isFever ? '#fde047' : '#fb923c';
          ctx.lineWidth = 2.6 * (1 - t * 0.42);
          ctx.beginPath();
          ctx.moveTo(16, -prongY);
          ctx.lineTo(prongReach, -prongY * 0.55);
          ctx.moveTo(16, prongY);
          ctx.lineTo(prongReach, prongY * 0.55);
          ctx.stroke();
        }

        // 3 expanding sonic thrust rings along the corridor axis
        ctx.strokeStyle = isFever ? '#f97316' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 2.5 : 2.0) * (1 - t * 0.45);
        for (let rIdx = 0; rIdx < 3; rIdx += 1) {
          const rx = reach * (0.32 + rIdx * 0.25 + t * 0.08);
          if (rx > reach) continue;
          const ry = halfW * (0.55 + rIdx * 0.14 + t * 0.12);
          ctx.beginPath();
          ctx.ellipse(rx, 0, 4.5, ry, 0, -Math.PI * 0.46, Math.PI * 0.46);
          ctx.stroke();
        }

        // Sweet-spot 4-point (or 8-point when Refined) flash star near the spearhead
        const starX = reach * 0.88;
        const sr = ((isRefined ? 14 : 11) + t * 5) * (1 - t * 0.3);
        const spikes = isRefined ? 16 : 8;
        ctx.beginPath();
        for (let k = 0; k < spikes; k += 1) {
          const r = k % 2 === 0 ? sr : sr * 0.34;
          const a = (k * Math.PI * 2) / spikes;
          const sx = starX + Math.cos(a) * r;
          const sy = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = isFever ? '#fef08a' : '#ffffff';
        ctx.fill();

        ctx.restore();
        continue;
      }

      // 2. Volcanic Cast-Iron Wok (or 360° Blazing Whirlwind / Whisk Twin Cyclone / Wok Aftershock)
      if (slash.arcDeg >= 355 || style === 'wok_ring') {
        const ringR = outerRadius;
        const isTwinCyclone = slash.refinedProcKind === 'whisk_twin_cyclone';
        const isWokAftershock = slash.refinedProcKind === 'wok_aftershock';
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, ringR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${glow}, ${slash.isWeaponProc ? 0.18 : isRefined ? 0.16 : 0.13})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = isFever
          ? '#fde047'
          : isRefined
            ? accentColor
            : weapon.visual.primaryColor;
        ctx.lineWidth = (isRefined || isWokAftershock ? 6.2 : 5.0) * (1 - t * 0.45);
        ctx.stroke();

        // Inner swirling shock ring (counter-rotating dual vortex when Refined!)
        const innerR = ringR * (0.64 + 0.16 * t);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, innerR, 0, Math.PI * 2);
        ctx.strokeStyle = isTwinCyclone ? '#e0f2fe' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 3.4 : 2.6) * (1 - t * 0.4);
        ctx.setLineDash(isTwinCyclone ? [16, 6] : [12, 8]);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isRefined && (style === 'wok_ring' || isTwinCyclone)) {
          // Refined Wok: white-hot inner flame core + 4 cardinal wok-flame tongues; Refined Whisk: double counter-cyclone ring
          const coreR = ringR * (isTwinCyclone ? 0.82 : 0.44 + 0.14 * t);
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, coreR, 0, Math.PI * 2);
          ctx.strokeStyle = isTwinCyclone ? '#7dd3fc' : '#fffbeb';
          ctx.lineWidth = 2.4 * (1 - t * 0.45);
          ctx.stroke();

          if (style === 'wok_ring') {
            ctx.strokeStyle = isFever ? '#fef08a' : '#fdba74';
            ctx.lineWidth = 3.6 * (1 - t * 0.45);
            ctx.lineCap = 'round';
            for (let q = 0; q < 4; q += 1) {
              const qa = slash.aimAngleRad + (q * Math.PI) / 2 + t * 0.55;
              ctx.beginPath();
              ctx.arc(slash.x, slash.y, ringR + 4, qa - 0.22, qa + 0.22);
              ctx.stroke();
            }
          }
        }

        // Rotating ember / wind ticks around the perimeter
        const tickCount = isTwinCyclone ? 10 : style === 'twin_flurry' ? 6 : isRefined ? 12 : 8;
        const spin = (isTwinCyclone ? -t * 2.4 : t * 1.4) + slash.aimAngleRad;
        ctx.strokeStyle = isFever ? '#fef08a' : '#fffbeb';
        ctx.lineWidth = (isRefined ? 2.5 : 2.0) * (1 - t * 0.4);
        for (let k = 0; k < tickCount; k += 1) {
          const a = spin + (k * Math.PI * 2) / tickCount;
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, ringR - 5, a, a + 0.26);
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      // 3. Sector-based weapons with distinct signature VFX silhouettes (zero per-frame gradients)
      // Base sector wash matching exact cone hitbox
      ctx.beginPath();
      ctx.moveTo(slash.x, slash.y);
      ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = `rgba(${glow}, ${slash.isWeaponProc ? 0.22 : isRefined ? 0.17 : 0.14})`;
      ctx.fill();

      if (style === 'heavy_cleave') {
        // Mithril Butcher Cleaver: thick serrated crimson blade band (crimson-gold dual edge when Refined)
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = isFever ? '#fb923c' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 11.5 : 9.5) * (1 - t * 0.42);
        ctx.lineCap = 'butt';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 3.5, startAngle, endAngle);
        ctx.strokeStyle = isRefined ? '#fde047' : '#fff1f2';
        ctx.lineWidth = (isRefined ? 4.2 : 3.2) * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();

        if (isRefined) {
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, outerRadius - 12, startAngle + 0.06, endAngle - 0.06);
          ctx.strokeStyle = '#fff1f2';
          ctx.lineWidth = 2.4 * (1 - t * 0.45);
          ctx.stroke();
        }

        // Forward heavy chop cleave fissure along aim axis
        const ux = Math.cos(slash.aimAngleRad);
        const uy = Math.sin(slash.aimAngleRad);
        const px = -uy;
        const py = ux;
        ctx.beginPath();
        ctx.moveTo(slash.x + ux * 18, slash.y + uy * 18);
        ctx.lineTo(
          slash.x + ux * (outerRadius * 0.56) + px * 5,
          slash.y + uy * (outerRadius * 0.56) + py * 5,
        );
        ctx.lineTo(
          slash.x + ux * (outerRadius * 0.82) - px * 4,
          slash.y + uy * (outerRadius * 0.82) - py * 4,
        );
        ctx.lineTo(slash.x + ux * (outerRadius + 4), slash.y + uy * (outerRadius + 4));
        ctx.strokeStyle = isRefined ? '#fef08a' : '#fecaca';
        ctx.lineWidth = (isRefined ? 4.2 : 3.4) * (1 - t * 0.5);
        ctx.stroke();

        // Heavy impact spark wedges along the rim
        ctx.fillStyle = isFever ? '#fffbeb' : '#fde047';
        const sparkBound = isRefined ? 2 : 1;
        for (let s = -sparkBound; s <= sparkBound; s += 1) {
          const sa = slash.aimAngleRad + s * halfArcRad * (isRefined ? 0.36 : 0.55);
          const sx = slash.x + Math.cos(sa) * (outerRadius + 3 + t * 8);
          const sy = slash.y + Math.sin(sa) * (outerRadius + 3 + t * 8);
          ctx.beginPath();
          ctx.arc(sx, sy, (isRefined ? 3.4 : 2.8) * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'twin_flurry') {
        // Gale Twin Whisks: crisp alternating crossed twin-blade ribbons (triple storm arcs when Refined)
        const flip = slash.swingFlip ?? 1;
        const midAngle = slash.aimAngleRad + flip * halfArcRad * 0.14;
        const subSpan = halfArcRad * 0.88;
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, midAngle - subSpan, midAngle + subSpan);
        ctx.strokeStyle = isFever ? '#e0f2fe' : weapon.visual.primaryColor;
        ctx.lineWidth = (isRefined ? 5.2 : 4.2) * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Counter-sweeping secondary X-cross ribbon
        const offsetR = outerRadius * 0.78;
        ctx.beginPath();
        ctx.arc(
          slash.x + Math.cos(slash.aimAngleRad) * 8,
          slash.y + Math.sin(slash.aimAngleRad) * 8,
          offsetR,
          slash.aimAngleRad - flip * halfArcRad * 0.92,
          slash.aimAngleRad + flip * halfArcRad * 0.72,
          flip < 0,
        );
        ctx.strokeStyle = isFever ? '#fef08a' : '#e0f2fe';
        ctx.lineWidth = (isRefined ? 3.5 : 2.8) * (1 - t * 0.5);
        ctx.stroke();

        // Refined 3rd gale afterimage ribbon
        if (isRefined) {
          ctx.beginPath();
          ctx.arc(
            slash.x - Math.cos(slash.aimAngleRad) * 6,
            slash.y - Math.sin(slash.aimAngleRad) * 6,
            outerRadius * 0.9,
            startAngle + 0.04,
            endAngle - 0.04,
          );
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.6 * (1 - t * 0.45);
          ctx.stroke();
        }

        // Wind speed streaks
        ctx.strokeStyle = isFever ? '#fde047' : weapon.visual.secondaryColor;
        ctx.lineWidth = 1.6 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 12, startAngle + 0.08, endAngle - 0.08);
        ctx.stroke();
      } else if (style === 'starlight_arc') {
        // Starlight Imperial Ladle: luminous purple-gold nebula ribbon (dual galaxy cascade when Refined)
        const isCascade = slash.refinedProcKind === 'starlight_cascade';
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = isFever ? '#fef08a' : weapon.visual.primaryColor;
        ctx.lineWidth =
          (isCascade ? 8.2 : slash.isWeaponProc ? 6.5 : isRefined ? 6.2 : 5.0) * (1 - t * 0.4);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 7, startAngle, endAngle);
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 3.4 : 2.6) * (1 - t * 0.45);
        ctx.stroke();

        if (isRefined) {
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, outerRadius - 15, startAngle + 0.06, endAngle - 0.06);
          ctx.strokeStyle = isCascade ? '#f0abfc' : '#c084fc';
          ctx.lineWidth = 2.4 * (1 - t * 0.45);
          ctx.stroke();
        }

        // Twinkling 4-point gold stars scattered along the arc
        const starCount = isCascade ? 9 : slash.isWeaponProc ? 7 : isRefined ? 7 : 5;
        ctx.fillStyle = '#fef9c3';
        for (let i = 0; i < starCount; i += 1) {
          const frac = (i + 0.5) / starCount;
          const a = startAngle + (endAngle - startAngle) * frac;
          const r = outerRadius - (i % 2 === 0 ? 3 : 13);
          const sx = slash.x + Math.cos(a) * r;
          const sy = slash.y + Math.sin(a) * r;
          const sr = (i % 2 === 0 ? (isRefined ? 6.4 : 5.2) : 3.8) * (1 - t * 0.35);
          ctx.beginPath();
          ctx.moveTo(sx, sy - sr);
          ctx.lineTo(sx + sr * 0.34, sy - sr * 0.34);
          ctx.lineTo(sx + sr, sy);
          ctx.lineTo(sx + sr * 0.34, sy + sr * 0.34);
          ctx.lineTo(sx, sy + sr);
          ctx.lineTo(sx - sr * 0.34, sy + sr * 0.34);
          ctx.lineTo(sx - sr, sy);
          ctx.lineTo(sx - sr * 0.34, sy - sr * 0.34);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Forged Iron Spatula ('crescent'): clean metallic silver-white crescent (dual blazing golden-white crescent + heat wave when Refined)
        const isHeatWave = slash.refinedProcKind === 'spatula_wave';
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = isHeatWave || isRefined ? '#fef08a' : weapon.visual.primaryColor;
        ctx.lineWidth = (isHeatWave ? 6.8 : isRefined ? 5.6 : 4.4) * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 6.5, startAngle + 0.05, endAngle - 0.05);
        ctx.strokeStyle = isRefined ? '#f59e0b' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 3.0 : 2.0) * (1 - t * 0.5);
        ctx.stroke();

        if (isRefined) {
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, outerRadius - 13, startAngle + 0.1, endAngle - 0.1);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8 * (1 - t * 0.5);
          ctx.stroke();
        }
      }

      // Weapon-specific Wok Fever golden-flame outer resonance arc across all sector weapons
      if (isFever) {
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius + 4.5, startAngle + 0.03, endAngle - 0.03);
        ctx.strokeStyle =
          style === 'twin_flurry' ? '#7dd3fc' : style === 'starlight_arc' ? '#f0abfc' : '#fb923c';
        ctx.lineWidth = 2.6 * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawAimCone(
    ctx: CanvasRenderingContext2D,
    player: Readonly<PlayerSpatialState>,
    arcDeg: number,
    range: number,
    highContrast: boolean,
    equippedWeaponId?: string,
    hitGeometry?: import('@/game/systems/combatFormulas').WeaponHitGeometry,
    isRefined: boolean = false,
  ): void {
    const weapon = getWeaponDef(equippedWeaponId);
    const style = weapon.visual.slashStyle;
    const geomKind =
      hitGeometry?.kind ??
      (arcDeg >= 355 ? 'circle' : style === 'lance_thrust' ? 'corridor' : 'cone');
    const effRange = hitGeometry?.range ?? range;
    const effArcDeg = hitGeometry?.arcDeg ?? arcDeg;

    ctx.save();

    // 1. Sleek WYSIWYG Rounded Thrust Lane for Searing Skewer Lance (zero sharp strokeRect / harsh dashes)
    if (geomKind === 'corridor') {
      const halfW = Math.max(18, hitGeometry?.corridorHalfWidth ?? 24);
      const sweetRatio = hitGeometry?.sweetSpotStartRatio ?? 0.62;
      const sweetStart = effRange * sweetRatio;
      const capR = Math.min(halfW, 18);

      ctx.translate(player.x, player.y);
      ctx.rotate(player.aimAngleRad);

      // Soft translucent rounded-capsule thrust lane matching exact hitbox
      ctx.fillStyle = highContrast ? 'rgba(250, 204, 21, 0.22)' : 'rgba(254, 240, 138, 0.048)';
      this.h.fillRoundedRect(ctx, 6, -halfW, Math.max(12, effRange - 6), halfW * 2, capR);

      // Far sweet-spot golden zone glow (62%..100% reach where bonus damage applies)
      ctx.fillStyle = highContrast
        ? 'rgba(251, 191, 36, 0.34)'
        : isRefined
          ? 'rgba(250, 204, 21, 0.13)'
          : 'rgba(250, 204, 21, 0.092)';
      this.h.fillRoundedRect(
        ctx,
        sweetStart,
        -halfW + 1,
        Math.max(8, effRange - sweetStart),
        (halfW - 1) * 2,
        Math.min(halfW - 1, 16),
      );

      // Silky alpha-tapered upper & lower energy rails dissolving cleanly at both ends
      const railStart = 12;
      const railEnd = Math.max(railStart + 10, effRange - capR * 0.55);
      const railSegs = 12;
      const segLen = (railEnd - railStart) / railSegs;
      ctx.lineCap = 'round';
      for (let i = 0; i < railSegs; i += 1) {
        const u = (i + 0.5) / railSegs;
        const fade = Math.sin(u * Math.PI) ** 0.72;
        const x0 = railStart + i * segLen;
        const x1 = x0 + segLen + 0.6;
        const inSweet = x0 >= sweetStart - 4;
        const alpha = highContrast ? 0.92 : (inSweet ? 0.34 : 0.22) * fade;
        ctx.strokeStyle = highContrast
          ? '#fde047'
          : `rgba(${inSweet ? '253, 224, 71' : '254, 243, 199'}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = highContrast ? 2.4 : inSweet ? 1.55 : 1.15;
        ctx.beginPath();
        ctx.moveTo(x0, -halfW);
        ctx.lineTo(x1, -halfW);
        ctx.moveTo(x0, halfW);
        ctx.lineTo(x1, halfW);
        ctx.stroke();
      }

      if (isRefined) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.28)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(16, -halfW * 0.52);
        ctx.lineTo(effRange * 0.88, -halfW * 0.42);
        ctx.moveTo(16, halfW * 0.52);
        ctx.lineTo(effRange * 0.88, halfW * 0.42);
        ctx.stroke();
      }

      // Soft curved front tip arc instead of a boxy vertical corner
      ctx.beginPath();
      ctx.arc(effRange - capR, 0, capR, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(254, 240, 138, 0.36)';
      ctx.lineWidth = highContrast ? 2.4 : 1.5;
      ctx.stroke();

      // Delicate forward chevron marking sweet-spot entry (replaces ugly dashed divider)
      const chH = Math.min(halfW * 0.52, 12);
      ctx.beginPath();
      ctx.moveTo(sweetStart - 4, -chH);
      ctx.lineTo(sweetStart + 4, 0);
      ctx.lineTo(sweetStart - 4, chH);
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(253, 224, 71, 0.30)';
      ctx.lineWidth = highContrast ? 1.8 : 1.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Crisp spearhead chevron at exact corridor tip
      ctx.beginPath();
      ctx.moveTo(effRange - 7, -6);
      ctx.lineTo(effRange + 2.5, 0);
      ctx.lineTo(effRange - 7, 6);
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(254, 240, 138, 0.50)';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.restore();
      return;
    }

    // 2. Smooth WYSIWYG 360° Ember Ring for Volcanic Cast-Iron Wok (no harsh dashed ring)
    if (geomKind === 'circle' || effArcDeg >= 355) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
      ctx.fillStyle = highContrast ? 'rgba(250, 204, 21, 0.20)' : 'rgba(251, 146, 60, 0.045)';
      ctx.fill();

      // Soft inner warmth halo ring
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.89, 0, Math.PI * 2);
      ctx.strokeStyle = highContrast
        ? 'rgba(254, 240, 138, 0.45)'
        : isRefined
          ? 'rgba(254, 240, 138, 0.24)'
          : 'rgba(251, 146, 60, 0.11)';
      ctx.lineWidth = isRefined ? 1.35 : 1.0;
      ctx.stroke();

      // Smooth continuous outer ember rim matching exact 360° hit radius
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(253, 186, 116, 0.30)';
      ctx.lineWidth = highContrast ? 2.8 : isRefined ? 1.8 : 1.5;
      ctx.stroke();

      // 4 (or 8 when Refined) subtle glowing ember diamonds around the perimeter
      const diamondCount = isRefined ? 8 : 4;
      ctx.fillStyle = highContrast ? '#fffbeb' : 'rgba(254, 215, 170, 0.48)';
      for (let i = 0; i < diamondCount; i += 1) {
        const a = player.aimAngleRad + (i * Math.PI * 2) / diamondCount;
        const dx = player.x + Math.cos(a) * effRange;
        const dy = player.y + Math.sin(a) * effRange;
        const r = i === 0 ? 4.2 : i % 2 === 0 ? 3.0 : 2.2;
        ctx.beginPath();
        ctx.moveTo(dx, dy - r);
        ctx.lineTo(dx + r, dy);
        ctx.lineTo(dx, dy + r);
        ctx.lineTo(dx - r, dy);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    // 3. Refined WYSIWYG Tapered Crescent ('cone') styled per equipped weapon (zero dashed spokes / zero per-frame gradients)
    const halfArcRad = (effArcDeg * Math.PI) / 180 / 2;
    const startAngle = player.aimAngleRad - halfArcRad;
    const endAngle = player.aimAngleRad + halfArcRad;

    const tintRgb = highContrast
      ? '250, 204, 21'
      : isRefined
        ? weapon.refinement.accentRgb
        : style === 'heavy_cleave'
          ? '248, 113, 113'
          : style === 'twin_flurry'
            ? '56, 189, 248'
            : style === 'starlight_arc'
              ? '192, 132, 252'
              : '254, 243, 199';

    // Ultra-subtle tinted sector wash matching exact cone hitbox
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.arc(player.x, player.y, effRange, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = `rgba(${tintRgb}, ${highContrast ? 0.2 : isRefined ? 0.05 : 0.036})`;
    ctx.fill();

    // Silky 16-segment alpha-tapered outer crescent rim (brightest at aim center, feathering cleanly at wingtips)
    const rimSegs = 16;
    const arcStep = (endAngle - startAngle) / rimSegs;
    const baseMaxW = highContrast ? 3.0 : style === 'heavy_cleave' ? 2.4 : isRefined ? 2.0 : 1.75;
    ctx.lineCap = 'round';
    for (let i = 0; i < rimSegs; i += 1) {
      const u = (i + 0.5) / rimSegs;
      const weight = 0.24 + 0.76 * Math.sin(u * Math.PI) ** 0.78;
      const a0 = startAngle + i * arcStep;
      const a1 = a0 + arcStep + 0.012;
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, a0, a1);
      ctx.strokeStyle = highContrast
        ? '#fde047'
        : `rgba(${tintRgb}, ${((isRefined ? 0.42 : 0.34) * weight).toFixed(3)})`;
      ctx.lineWidth = baseMaxW * (0.55 + 0.45 * weight);
      ctx.stroke();
    }

    if (isRefined) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.93, startAngle + 0.08, endAngle - 0.08);
      ctx.strokeStyle = `rgba(${tintRgb}, 0.20)`;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }

    // Feathered outer wing-tip edge hints (outer 42% only, solid low-alpha — no ugly dashed spokes from player feet)
    const edgeStartR = highContrast ? 16 : effRange * 0.58;
    ctx.beginPath();
    ctx.moveTo(
      player.x + Math.cos(startAngle) * edgeStartR,
      player.y + Math.sin(startAngle) * edgeStartR,
    );
    ctx.lineTo(
      player.x + Math.cos(startAngle) * effRange,
      player.y + Math.sin(startAngle) * effRange,
    );
    ctx.moveTo(
      player.x + Math.cos(endAngle) * edgeStartR,
      player.y + Math.sin(endAngle) * edgeStartR,
    );
    ctx.lineTo(player.x + Math.cos(endAngle) * effRange, player.y + Math.sin(endAngle) * effRange);
    ctx.strokeStyle = highContrast ? 'rgba(255, 255, 255, 0.75)' : `rgba(${tintRgb}, 0.14)`;
    ctx.lineWidth = highContrast ? 1.5 : 1.05;
    ctx.stroke();

    // Weapon-specific delicate inner flourish
    if (style === 'heavy_cleave') {
      // Sleek forward crimson cleave spine
      ctx.beginPath();
      ctx.moveTo(
        player.x + Math.cos(player.aimAngleRad) * (effRange * 0.36),
        player.y + Math.sin(player.aimAngleRad) * (effRange * 0.36),
      );
      ctx.lineTo(
        player.x + Math.cos(player.aimAngleRad) * (effRange * 0.94),
        player.y + Math.sin(player.aimAngleRad) * (effRange * 0.94),
      );
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(252, 165, 165, 0.26)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (style === 'twin_flurry') {
      // Inner twin breeze arc
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.76, startAngle + 0.12, endAngle - 0.12);
      ctx.strokeStyle = highContrast ? '#e0f2fe' : 'rgba(125, 211, 252, 0.18)';
      ctx.lineWidth = 1.05;
      ctx.stroke();
    } else if (style === 'starlight_arc') {
      // Inner golden starlight arc + 3 tiny 4-point star glints
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.87, startAngle + 0.08, endAngle - 0.08);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.fillStyle = highContrast ? '#fef9c3' : 'rgba(254, 240, 138, 0.42)';
      for (const frac of [0.25, 0.5, 0.75]) {
        const sa = startAngle + (endAngle - startAngle) * frac;
        const sx = player.x + Math.cos(sa) * (effRange * 0.87);
        const sy = player.y + Math.sin(sa) * (effRange * 0.87);
        const sr = frac === 0.5 ? 3.2 : 2.3;
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.lineTo(sx + sr * 0.35, sy - sr * 0.35);
        ctx.lineTo(sx + sr, sy);
        ctx.lineTo(sx + sr * 0.35, sy + sr * 0.35);
        ctx.lineTo(sx, sy + sr);
        ctx.lineTo(sx - sr * 0.35, sy + sr * 0.35);
        ctx.lineTo(sx - sr, sy);
        ctx.lineTo(sx - sr * 0.35, sy - sr * 0.35);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center facing chevron tick at exact outer rim
    const tipX = player.x + Math.cos(player.aimAngleRad) * (effRange + 3.5);
    const tipY = player.y + Math.sin(player.aimAngleRad) * (effRange + 3.5);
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
    ctx.strokeStyle = highContrast ? '#fde047' : `rgba(${tintRgb}, 0.40)`;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }
}
