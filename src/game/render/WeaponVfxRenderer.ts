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
      const isCorridor =
        slash.hitShape === 'corridor' ||
        (style === 'lance_thrust' && !slash.isWeaponProc && slash.arcDeg < 355);

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. Searing Skewer Lance: exact WYSIWYG rectangular piercing corridor + 3 sonic thrust rings + sweet-spot star
      if (isCorridor && !slash.isWeaponProc) {
        const halfW = Math.max(18, slash.corridorHalfWidth ?? 24);
        const reach = slash.range * (0.88 + 0.14 * t);
        ctx.translate(slash.x, slash.y);
        ctx.rotate(slash.aimAngleRad);

        // Translucent corridor wake matching exact hitbox width
        ctx.fillStyle = `rgba(${glow}, 0.16)`;
        ctx.fillRect(0, -halfW, reach, halfW * 2);

        // Sweet-spot (62%..100%) blazing gold zone highlight
        const sweetX = reach * 0.62;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
        ctx.fillRect(sweetX, -halfW, reach - sweetX, halfW * 2);

        // Sharp golden spear tip core tapering to tip
        const coreH = halfW * (0.62 * (1 - t * 0.35));
        ctx.beginPath();
        ctx.moveTo(6, -coreH);
        ctx.lineTo(reach, 0);
        ctx.lineTo(6, coreH);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 251, 235, 0.78)';
        ctx.fill();

        // Crisp center lance line
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = 3.2 * (1 - t * 0.4);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(reach, 0);
        ctx.stroke();

        // 3 expanding sonic thrust rings along the corridor axis
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 2.0 * (1 - t * 0.45);
        for (let rIdx = 0; rIdx < 3; rIdx += 1) {
          const rx = reach * (0.32 + rIdx * 0.25 + t * 0.08);
          if (rx > reach) continue;
          const ry = halfW * (0.55 + rIdx * 0.14 + t * 0.12);
          ctx.beginPath();
          ctx.ellipse(rx, 0, 4.5, ry, 0, -Math.PI * 0.46, Math.PI * 0.46);
          ctx.stroke();
        }

        // Sweet-spot 4-point flash star near the spearhead
        const starX = reach * 0.88;
        const sr = (11 + t * 5) * (1 - t * 0.3);
        ctx.beginPath();
        ctx.moveTo(starX, -sr);
        ctx.lineTo(starX + sr * 0.32, -sr * 0.32);
        ctx.lineTo(starX + sr, 0);
        ctx.lineTo(starX + sr * 0.32, sr * 0.32);
        ctx.lineTo(starX, sr);
        ctx.lineTo(starX - sr * 0.32, sr * 0.32);
        ctx.lineTo(starX - sr, 0);
        ctx.lineTo(starX - sr * 0.32, -sr * 0.32);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.restore();
        continue;
      }

      // 2. Volcanic Cast-Iron Wok (or 360° Blazing Whirlwind / Whisk Cyclone): expanding multi-ring shockwave + embers
      if (slash.arcDeg >= 355 || style === 'wok_ring') {
        const ringR = outerRadius;
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, ringR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${glow}, ${slash.isWeaponProc ? 0.16 : 0.13})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = 5.0 * (1 - t * 0.45);
        ctx.stroke();

        // Inner swirling shock ring
        const innerR = ringR * (0.64 + 0.16 * t);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, innerR, 0, Math.PI * 2);
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 2.6 * (1 - t * 0.4);
        ctx.setLineDash([12, 8]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rotating ember / wind ticks around the perimeter
        const tickCount = style === 'twin_flurry' ? 6 : 8;
        const spin = t * 1.4 + slash.aimAngleRad;
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 2.0 * (1 - t * 0.4);
        for (let k = 0; k < tickCount; k += 1) {
          const a = spin + (k * Math.PI * 2) / tickCount;
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, ringR - 5, a, a + 0.24);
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
      ctx.fillStyle = `rgba(${glow}, ${slash.isWeaponProc ? 0.2 : 0.14})`;
      ctx.fill();

      if (style === 'heavy_cleave') {
        // Mithril Butcher Cleaver: thick serrated crimson blade band + bold center ground-cleave crack & sparks
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 9.5 * (1 - t * 0.42);
        ctx.lineCap = 'butt';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 3.5, startAngle, endAngle);
        ctx.strokeStyle = '#fff1f2';
        ctx.lineWidth = 3.2 * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();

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
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 3.4 * (1 - t * 0.5);
        ctx.stroke();

        // Heavy impact spark wedges along the rim
        ctx.fillStyle = '#fde047';
        for (let s = -1; s <= 1; s += 1) {
          const sa = slash.aimAngleRad + s * halfArcRad * 0.55;
          const sx = slash.x + Math.cos(sa) * (outerRadius + 3 + t * 8);
          const sy = slash.y + Math.sin(sa) * (outerRadius + 3 + t * 8);
          ctx.beginPath();
          ctx.arc(sx, sy, 2.8 * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'twin_flurry') {
        // Gale Twin Whisks: crisp alternating crossed twin-blade ribbons inside the cone
        const flip = slash.swingFlip ?? 1;
        const midAngle = slash.aimAngleRad + flip * halfArcRad * 0.14;
        const subSpan = halfArcRad * 0.88;
        // Primary whip arc
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, midAngle - subSpan, midAngle + subSpan);
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = 4.2 * (1 - t * 0.45);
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
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.8 * (1 - t * 0.5);
        ctx.stroke();

        // Wind speed streaks
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 1.6 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 12, startAngle + 0.08, endAngle - 0.08);
        ctx.stroke();
      } else if (style === 'starlight_arc') {
        // Starlight Imperial Ladle: luminous purple-gold nebula ribbon + twinkling 4-point star dust
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = (slash.isWeaponProc ? 6.5 : 5.0) * (1 - t * 0.4);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 7, startAngle, endAngle);
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 2.6 * (1 - t * 0.45);
        ctx.stroke();

        // 5 twinkling 4-point gold stars scattered along the arc
        const starCount = slash.isWeaponProc ? 7 : 5;
        ctx.fillStyle = '#fef9c3';
        for (let i = 0; i < starCount; i += 1) {
          const frac = (i + 0.5) / starCount;
          const a = startAngle + (endAngle - startAngle) * frac;
          const r = outerRadius - (i % 2 === 0 ? 3 : 13);
          const sx = slash.x + Math.cos(a) * r;
          const sy = slash.y + Math.sin(a) * r;
          const sr = (i % 2 === 0 ? 5.2 : 3.6) * (1 - t * 0.35);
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
        // Forged Iron Spatula ('crescent'): clean metallic silver-white crescent + inner flip highlight
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
        ctx.strokeStyle = weapon.visual.primaryColor;
        ctx.lineWidth = 4.4 * (1 - t * 0.45);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 6.5, startAngle + 0.05, endAngle - 0.05);
        ctx.strokeStyle = weapon.visual.secondaryColor;
        ctx.lineWidth = 2.0 * (1 - t * 0.5);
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
  ): void {
    const weapon = getWeaponDef(equippedWeaponId);
    const style = weapon.visual.slashStyle;
    const geomKind =
      hitGeometry?.kind ??
      (arcDeg >= 355 ? 'circle' : style === 'lance_thrust' ? 'corridor' : 'cone');
    const effRange = hitGeometry?.range ?? range;
    const effArcDeg = hitGeometry?.arcDeg ?? arcDeg;

    ctx.save();

    // 1. Exact WYSIWYG Rectangular Thrust Corridor for Searing Skewer Lance
    if (geomKind === 'corridor') {
      const halfW = Math.max(18, hitGeometry?.corridorHalfWidth ?? 24);
      const sweetRatio = hitGeometry?.sweetSpotStartRatio ?? 0.62;
      const sweetStart = effRange * sweetRatio;

      ctx.translate(player.x, player.y);
      ctx.rotate(player.aimAngleRad);

      // Base rectangular corridor fill matching exact hitbox
      ctx.fillStyle = highContrast ? 'rgba(250, 204, 21, 0.22)' : 'rgba(254, 240, 138, 0.055)';
      ctx.fillRect(0, -halfW, effRange, halfW * 2);

      // Far sweet-spot zone tint (62%..100% reach where +15% bonus applies)
      ctx.fillStyle = highContrast ? 'rgba(251, 191, 36, 0.32)' : 'rgba(250, 204, 21, 0.095)';
      ctx.fillRect(sweetStart, -halfW, effRange - sweetStart, halfW * 2);

      // Corridor outline matching exact collision boundary
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(253, 224, 71, 0.26)';
      ctx.lineWidth = highContrast ? 2.6 : 1.25;
      ctx.strokeRect(0, -halfW, effRange, halfW * 2);

      // Subtle dashed sweet-spot divider & center piercing axis line
      ctx.beginPath();
      ctx.moveTo(sweetStart, -halfW);
      ctx.lineTo(sweetStart, halfW);
      ctx.strokeStyle = highContrast ? 'rgba(255, 255, 255, 0.85)' : 'rgba(254, 240, 138, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Spearhead chevron at exact corridor tip
      ctx.beginPath();
      ctx.moveTo(effRange - 7, -6);
      ctx.lineTo(effRange + 2, 0);
      ctx.lineTo(effRange - 7, 6);
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(254, 240, 138, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.restore();
      return;
    }

    // 2. Exact WYSIWYG 360° Full Circle for Volcanic Cast-Iron Wok
    if (geomKind === 'circle' || effArcDeg >= 355) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
      ctx.fillStyle = highContrast ? 'rgba(250, 204, 21, 0.22)' : 'rgba(251, 146, 60, 0.048)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(253, 186, 116, 0.24)';
      ctx.lineWidth = highContrast ? 3.0 : 1.4;
      if (!highContrast) ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 cardinal flame tick marks around perimeter
      ctx.strokeStyle = highContrast ? '#fffbeb' : 'rgba(253, 186, 116, 0.32)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i += 1) {
        const a = player.aimAngleRad + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(
          player.x + Math.cos(a) * (effRange - 5),
          player.y + Math.sin(a) * (effRange - 5),
        );
        ctx.lineTo(
          player.x + Math.cos(a) * (effRange + 4),
          player.y + Math.sin(a) * (effRange + 4),
        );
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 3. Exact WYSIWYG Polar Sector ('cone') styled per equipped weapon (zero per-frame gradients)
    const halfArcRad = (effArcDeg * Math.PI) / 180 / 2;
    const startAngle = player.aimAngleRad - halfArcRad;
    const endAngle = player.aimAngleRad + halfArcRad;

    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.arc(player.x, player.y, effRange, startAngle, endAngle);
    ctx.closePath();

    const tintRgb = highContrast
      ? '250, 204, 21'
      : style === 'heavy_cleave'
        ? '248, 113, 113'
        : style === 'twin_flurry'
          ? '56, 189, 248'
          : style === 'starlight_arc'
            ? '192, 132, 252'
            : '254, 243, 199';
    ctx.fillStyle = `rgba(${tintRgb}, ${highContrast ? 0.22 : 0.045})`;
    ctx.fill();

    // Exact outer rim matching weapon hit radius & angle
    ctx.beginPath();
    ctx.arc(player.x, player.y, effRange, startAngle, endAngle);
    ctx.strokeStyle = highContrast ? '#fde047' : `rgba(${tintRgb}, 0.24)`;
    ctx.lineWidth = highContrast ? 3 : style === 'heavy_cleave' ? 2.0 : 1.35;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle radial boundary edges so players see exact left/right angle limits
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(
      player.x + Math.cos(startAngle) * effRange,
      player.y + Math.sin(startAngle) * effRange,
    );
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + Math.cos(endAngle) * effRange, player.y + Math.sin(endAngle) * effRange);
    ctx.strokeStyle = highContrast ? 'rgba(255, 255, 255, 0.72)' : `rgba(${tintRgb}, 0.14)`;
    ctx.lineWidth = highContrast ? 1.4 : 1.0;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Weapon-specific subtle accent inside the exact cone
    if (style === 'heavy_cleave') {
      // Bold center cleave axis guide
      ctx.beginPath();
      ctx.moveTo(
        player.x + Math.cos(player.aimAngleRad) * 20,
        player.y + Math.sin(player.aimAngleRad) * 20,
      );
      ctx.lineTo(
        player.x + Math.cos(player.aimAngleRad) * effRange,
        player.y + Math.sin(player.aimAngleRad) * effRange,
      );
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(252, 165, 165, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (style === 'twin_flurry') {
      // Inner twin breeze arc
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.74, startAngle + 0.08, endAngle - 0.08);
      ctx.strokeStyle = highContrast ? '#e0f2fe' : 'rgba(125, 211, 252, 0.18)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    } else if (style === 'starlight_arc') {
      // Inner golden starlight arc
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange * 0.86, startAngle + 0.04, endAngle - 0.04);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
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
    ctx.strokeStyle = highContrast ? '#fde047' : `rgba(${tintRgb}, 0.34)`;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }
}
