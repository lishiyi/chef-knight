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
  private lastActiveSlashSec = -Infinity;
  private readonly lightningBranchScratch: {
    x: number;
    y: number;
    nx: number;
    ny: number;
    seed: number;
  }[] = [];

  constructor(private readonly h: CanvasRenderHelpers) {}

  drawEnemyProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: readonly EnemyProjectileEntity[],
    highContrastOutline = false,
  ): void {
    const dangerGlow = this.h.getGlowSprite(highContrastOutline ? '255,30,77' : '239,68,68');
    for (const proj of projectiles) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (dangerGlow) {
        const gr = proj.radius * (highContrastOutline ? 2.65 : 2.55);
        ctx.globalAlpha = highContrastOutline ? 0.72 : 0.65;
        ctx.drawImage(dangerGlow, proj.x - gr, proj.y - gr, gr * 2, gr * 2);
        ctx.globalAlpha = 1;
      }

      if (highContrastOutline) {
        // Roguelite 3-layer high-contrast neon crimson bullet with dark ink border (no yellow outer ring)
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius + 1.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ff1e4d';
        ctx.fill();
        ctx.strokeStyle = '#140308';
        ctx.lineWidth = 2.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(proj.x, proj.y, Math.max(2.6, proj.radius * 0.74), 0, Math.PI * 2);
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 1.7;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(proj.x, proj.y, Math.max(2.8, proj.radius * 0.52), 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else {
        // Vivid danger-red body with crisp dark-ink outer stroke (~2.0px) so light player VFX never washes it out
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.radius + 1.0, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#18040b';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // Inner bright highlight rim + high-luminance white core for instant bullet-hell readability
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, Math.max(2.5, proj.radius * 0.72), 0, Math.PI * 2);
        ctx.strokeStyle = '#ffe4e6';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(proj.x, proj.y, Math.max(2.8, proj.radius * 0.46), 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawRogueliteFriendlyProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: readonly import('@/game/roguelite/RogueliteAutoModuleSystem').RogueliteFriendlyProjectile[],
    elapsedSec: number,
    reducedPlayerVfx = false,
  ): void {
    for (const proj of projectiles) {
      ctx.save();
      ctx.translate(proj.x, proj.y);
      if (proj.kind === 'bouncing_pancake') {
        const baseAlpha = reducedPlayerVfx ? 0.52 : 0.84;
        const fadeFactor = proj.remainingSec < 0.22 ? Math.max(0, proj.remainingSec / 0.22) : 1;
        ctx.globalAlpha = baseAlpha * fadeFactor;

        // Directional cool ice-cyan speed-trail wind streaks along (-vx, -vy)
        const speed = Math.hypot(proj.vx, proj.vy);
        if (speed > 1) {
          ctx.save();
          ctx.rotate(Math.atan2(proj.vy, proj.vx));
          ctx.lineCap = 'round';
          if (reducedPlayerVfx) {
            ctx.beginPath();
            ctx.arc(0, 0, proj.radius + 3.2, Math.PI - 0.55, Math.PI + 0.55);
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.52)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(-proj.radius * 0.55, 0);
            ctx.lineTo(-proj.radius * 2.5, 0);
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.62)';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-proj.radius * 0.4, -proj.radius * 0.55);
            ctx.lineTo(-proj.radius * 1.95, -proj.radius * 0.72);
            ctx.moveTo(-proj.radius * 0.4, proj.radius * 0.55);
            ctx.lineTo(-proj.radius * 1.95, proj.radius * 0.72);
            ctx.strokeStyle = 'rgba(186, 230, 253, 0.48)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();
        }

        // Soft sky-blue outer halo (strictly cool-tone outer boundary)
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius + 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.fill();

        // Crisp cool sky-blue outer wind ring
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius + 1.8, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Brisk spinning dual ice-white cyclone wind arcs + golden-cream pancake body
        ctx.rotate(elapsedSec * 14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius + 5.2, 0, Math.PI * 0.7);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.9;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius + 5.2, Math.PI, Math.PI * 1.7);
        ctx.stroke();

        // Plump golden-cream pancake disc with subtle sear ring & warm-white core
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 0.88, 0, Math.PI * 2);
        ctx.fillStyle = '#fef08a';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 0.62, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#fffbeb';
        ctx.fill();
      } else if (proj.kind === 'frost_shard') {
        const angle = Math.atan2(proj.vy, proj.vx);
        const fadeFactor = proj.remainingSec < 0.16 ? Math.max(0.25, proj.remainingSec / 0.16) : 1;
        ctx.globalAlpha = (reducedPlayerVfx ? 0.62 : 0.88) * fadeFactor;
        ctx.rotate(angle);
        const len = proj.radius * 1.85;
        const halfW = proj.radius * 0.72;
        // Cool ice-blue faceted shard crystal (strictly cool tones, zero red/orange)
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(0, -halfW);
        ctx.lineTo(-len * 0.75, 0);
        ctx.lineTo(0, halfW);
        ctx.closePath();
        ctx.fillStyle = proj.color;
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Crisp pale-white ice core
        ctx.beginPath();
        ctx.moveTo(len * 0.6, 0);
        ctx.lineTo(0, -halfW * 0.42);
        ctx.lineTo(-len * 0.35, 0);
        ctx.lineTo(0, halfW * 0.42);
        ctx.closePath();
        ctx.fillStyle = '#f0f9ff';
        ctx.fill();
      } else if (proj.kind === 'ranged_primary') {
        const angle = Math.atan2(proj.vy, proj.vx);
        const fadeFactor = proj.remainingSec < 0.14 ? Math.max(0.25, proj.remainingSec / 0.14) : 1;
        ctx.globalAlpha = (reducedPlayerVfx ? 0.56 : 0.88) * fadeFactor;
        ctx.rotate(angle);
        const style = proj.rangedVisualStyle ?? 'blade';
        const r = proj.radius;

        if (!reducedPlayerVfx) {
          // Crisp cool-tone directional slipstream tail (strictly ice-cyan / star-blue, zero red)
          ctx.beginPath();
          ctx.moveTo(-r * 0.4, 0);
          ctx.lineTo(-r * 2.3, 0);
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)';
          ctx.lineWidth = Math.max(1.8, r * 0.28);
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        if (style === 'crescent') {
          // Butcher Cleaver: wide ice-cyan crescent wave blade
          ctx.beginPath();
          ctx.arc(-r * 0.35, 0, r * 1.08, -Math.PI * 0.44, Math.PI * 0.44);
          ctx.strokeStyle = proj.color;
          ctx.lineWidth = Math.max(4.5, r * 0.34);
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(-r * 0.25, 0, r * 1.02, -Math.PI * 0.36, Math.PI * 0.36);
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = Math.max(2, r * 0.15);
          ctx.stroke();
        } else if (style === 'wok_wave') {
          // Cast-Iron Wok: broad concave cyan shockwave arc
          ctx.beginPath();
          ctx.arc(-r * 0.45, 0, r * 1.12, -Math.PI * 0.48, Math.PI * 0.48);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = Math.max(7, r * 0.42);
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(-r * 0.35, 0, r * 1.06, -Math.PI * 0.42, Math.PI * 0.42);
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = Math.max(2.6, r * 0.16);
          ctx.stroke();
        } else if (style === 'lance_needle') {
          // Skewer Lance: elongated piercing ice-crystal needle
          const len = r * 2.75;
          const halfW = r * 0.58;
          ctx.beginPath();
          ctx.moveTo(len, 0);
          ctx.lineTo(0, -halfW);
          ctx.lineTo(-len * 0.85, 0);
          ctx.lineTo(0, halfW);
          ctx.closePath();
          ctx.fillStyle = proj.color;
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(len * 0.72, 0);
          ctx.lineTo(-len * 0.42, 0);
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (style === 'starlight_orb') {
          // Starlight Ladle: luminous star-blue homing orb with pale-platinum star core
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(147, 197, 253, 0.32)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
          ctx.fillStyle = proj.color;
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // 4-point platinum star core
          const sr = r * 0.58;
          ctx.beginPath();
          ctx.moveTo(sr, 0);
          ctx.lineTo(0, -sr * 0.38);
          ctx.lineTo(-sr, 0);
          ctx.lineTo(0, sr * 0.38);
          ctx.closePath();
          ctx.fillStyle = '#fef9c3';
          ctx.fill();
        } else if (style === 'twin_bolt') {
          // Twin Whisks: compact high-speed star-blue dart
          const len = r * 2.05;
          const halfW = r * 0.65;
          ctx.beginPath();
          ctx.moveTo(len, 0);
          ctx.lineTo(-len * 0.55, -halfW);
          ctx.lineTo(-len * 0.2, 0);
          ctx.lineTo(-len * 0.55, halfW);
          ctx.closePath();
          ctx.fillStyle = proj.color;
          ctx.fill();
          ctx.strokeStyle = '#f0f9ff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          // Iron Spatula default: crisp ice-cyan directional energy blade
          const len = r * 2.15;
          const halfW = r * 0.72;
          ctx.beginPath();
          ctx.moveTo(len, 0);
          ctx.lineTo(0, -halfW);
          ctx.lineTo(-len * 0.72, 0);
          ctx.lineTo(0, halfW);
          ctx.closePath();
          ctx.fillStyle = proj.color;
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(len * 0.65, 0);
          ctx.lineTo(0, -halfW * 0.36);
          ctx.lineTo(-len * 0.35, 0);
          ctx.lineTo(0, halfW * 0.36);
          ctx.closePath();
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
        }
      } else if (proj.kind === 'skewer_bolt') {
        // Skewer Auto-Crossbow: slender ultra-fast cold ice-cyan iron skewer bolt
        const angle = Math.atan2(proj.vy, proj.vx);
        const fadeFactor = proj.remainingSec < 0.14 ? Math.max(0.25, proj.remainingSec / 0.14) : 1;
        ctx.globalAlpha = (reducedPlayerVfx ? 0.58 : 0.9) * fadeFactor;
        ctx.rotate(angle);
        const len = proj.radius * 2.6;
        const halfW = proj.radius * 0.48;

        if (!reducedPlayerVfx) {
          ctx.beginPath();
          ctx.moveTo(-len * 0.65, 0);
          ctx.lineTo(-len * 1.75, 0);
          ctx.strokeStyle = 'rgba(103, 232, 249, 0.52)';
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // Slender spearhead + shaft
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(len * 0.25, -halfW);
        ctx.lineTo(-len * 0.85, -halfW * 0.35);
        ctx.lineTo(-len * 0.85, halfW * 0.35);
        ctx.lineTo(len * 0.25, halfW);
        ctx.closePath();
        ctx.fillStyle = proj.color;
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Bright platinum tip highlight
        ctx.beginPath();
        ctx.moveTo(len * 0.9, 0);
        ctx.lineTo(len * 0.1, 0);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (proj.kind === 'reflected_bullet') {
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        // Chili turret fireball: cool cyan/ice-blue flame body contrasting sharply with danger-red enemy bullets
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
        ctx.fillStyle = proj.color;
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#f0f9ff';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawRollingPins(
    ctx: CanvasRenderingContext2D,
    pins: readonly RollingPinProjectile[],
    reducedPlayerVfx = false,
  ): void {
    const basePinAlpha = pins.length > 2 ? Math.max(0.38, 0.58 - (pins.length - 2) * 0.06) : 0.58;
    const pinAlpha = reducedPlayerVfx ? Math.min(0.42, basePinAlpha * 0.72) : basePinAlpha;
    for (const pin of pins) {
      ctx.save();
      ctx.globalAlpha = pinAlpha;
      ctx.translate(pin.x, pin.y);
      ctx.rotate(pin.angleRad + Math.PI / 2);

      const w = pin.halfWidth * 1.75;
      const h = 24;
      const rollPhase = (pin.traveledDist * 0.14) % 1;

      if (!reducedPlayerVfx) {
        // Subtle trailing flour-dust wake behind the rolling pin (+Y is behind travel direction)
        const wakeLen = Math.min(28, 10 + pin.traveledDist * 0.08);
        ctx.fillStyle = 'rgba(214, 188, 152, 0.16)';
        this.h.fillRoundedRect(ctx, -w * 0.42, h * 0.38, w * 0.84, wakeLen * 0.85, 7);

        // Soft motion streaks trailing edges
        ctx.strokeStyle = 'rgba(217, 179, 130, 0.24)';
        ctx.lineWidth = 1.25;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-w * 0.4, h * 0.42);
        ctx.lineTo(-w * 0.4, h * 0.42 + wakeLen * 0.6);
        ctx.moveTo(0, h * 0.45);
        ctx.lineTo(0, h * 0.45 + wakeLen * 0.78);
        ctx.moveTo(w * 0.4, h * 0.42);
        ctx.lineTo(w * 0.4, h * 0.42 + wakeLen * 0.6);
        ctx.stroke();
      }

      // Soft grounded contact shadow beneath barrel
      ctx.fillStyle = 'rgba(20, 12, 8, 0.22)';
      this.h.fillRoundedRect(ctx, -w / 2 - 3, -h / 2 + 4, w + 6, h + 2, 10);

      // Wooden handles + muted metallic ferrules
      ctx.fillStyle = '#7a4521';
      ctx.strokeStyle = 'rgba(27, 20, 22, 0.72)';
      ctx.lineWidth = 2.2;
      this.h.fillRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);
      this.h.strokeRoundedRect(ctx, -w / 2 - 14, -6, w + 28, 12, 5);

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-w / 2 - 5, -7, 5, 14);
      ctx.fillRect(w / 2, -7, 5, 14);

      // Main rolling barrel
      ctx.fillStyle = '#c47d3b';
      this.h.fillRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);

      // Subtle animated rolling wood-grain / flour bands sliding across barrel
      const stripeY1 = -h / 2 + 3 + rollPhase * (h - 8);
      const stripeY2 = -h / 2 + 3 + ((rollPhase + 0.5) % 1) * (h - 8);
      ctx.fillStyle = 'rgba(120, 53, 15, 0.26)';
      ctx.fillRect(-w / 2 + 6, stripeY1, w - 12, 2.8);
      ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
      ctx.fillRect(-w / 2 + 8, stripeY2, w - 16, 2.6);

      // Soft ink outline + subtle top specular highlight
      ctx.strokeStyle = 'rgba(27, 20, 22, 0.72)';
      ctx.lineWidth = 2.4;
      this.h.strokeRoundedRect(ctx, -w / 2, -h / 2, w, h, 9);
      ctx.fillStyle = 'rgba(255, 251, 235, 0.2)';
      this.h.fillRoundedRect(ctx, -w / 2 + 8, -h / 2 + 3, w - 16, 3.2, 2);
      ctx.restore();
    }
  }

  drawLightningBolts(
    ctx: CanvasRenderingContext2D,
    bolts: readonly LightningBoltVisual[],
    reducedPlayerVfx = false,
  ): void {
    // Organic crackling Chain Lightning: 24Hz deterministic jitter + forked sub-arcs + glowing impact stars
    const crowdAlpha = bolts.length > 3 ? Math.max(0.68, 1 - (bolts.length - 3) * 0.08) : 1;
    const vfxAlphaMult = reducedPlayerVfx ? 0.44 : 1;
    for (let bIdx = 0; bIdx < bolts.length; bIdx += 1) {
      const bolt = bolts[bIdx]!;
      if (bolt.points.length < 2) continue;
      const lifeRatio = Math.max(0, Math.min(1, bolt.remainingSec / bolt.durationSec));
      const flicker = 0.84 + 0.16 * Math.sin(bolt.remainingSec * 95 + bIdx * 2.1);
      const alpha = lifeRatio * flicker * crowdAlpha * vfxAlphaMult;
      const tick = Math.floor(bolt.remainingSec * 24);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Build main jagged bolt path with perpendicular deterministic jitter (reuse scratch buffer)
      let branchCount = 0;
      ctx.beginPath();
      const first = bolt.points[0]!;
      ctx.moveTo(first.x, first.y);

      for (let i = 1; i < bolt.points.length; i += 1) {
        const pt = bolt.points[i]!;
        const prev = bolt.points[i - 1]!;
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const segs = dist > 110 ? 4 : 3;

        for (let s = 1; s < segs; s += 1) {
          const f = s / segs;
          const seed = Math.sin((tick * 13.7 + bIdx * 31.3 + i * 17.9 + s * 7.1) * 1.7);
          const amp = (7 + Math.min(10, dist * 0.08)) * (0.45 + 0.55 * Math.abs(seed));
          const offset = (seed >= 0 ? 1 : -1) * amp;
          const jx = prev.x + dx * f + nx * offset;
          const jy = prev.y + dy * f + ny * offset;
          ctx.lineTo(jx, jy);
          if (!reducedPlayerVfx && s === 2 && dist > 65) {
            const slot = this.lightningBranchScratch[branchCount];
            if (slot) {
              slot.x = jx;
              slot.y = jy;
              slot.nx = nx;
              slot.ny = ny;
              slot.seed = seed;
            } else {
              this.lightningBranchScratch.push({ x: jx, y: jy, nx, ny, seed });
            }
            branchCount += 1;
          }
        }
        ctx.lineTo(pt.x, pt.y);
      }

      // Outer amber aura, middle electric gold, razor-bright white core
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 9.0 * (0.65 + 0.35 * lifeRatio);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4.4 * (0.65 + 0.35 * lifeRatio);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      // Secondary crackling fork branches off mid-segments (skipped when reducedPlayerVfx is enabled)
      if (!reducedPlayerVfx && branchCount > 0) {
        ctx.beginPath();
        for (let bi = 0; bi < branchCount; bi += 1) {
          const br = this.lightningBranchScratch[bi]!;
          const side = br.seed >= 0 ? 1 : -1;
          const bLen = 14 + Math.abs(br.seed) * 12;
          const mx = br.x + br.nx * side * bLen * 0.55 - br.ny * bLen * 0.35;
          const my = br.y + br.ny * side * bLen * 0.55 + br.nx * bLen * 0.35;
          const ex = mx + br.nx * side * bLen * 0.5 + br.ny * bLen * 0.2;
          const ey = my + br.ny * side * bLen * 0.5 - br.nx * bLen * 0.2;
          ctx.moveTo(br.x, br.y);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
        }
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.6 * lifeRatio;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      // Impact electric halo + 4-point white spark stars on struck enemies
      const starStep = reducedPlayerVfx ? 2 : 1;
      for (let i = 1; i < bolt.points.length; i += starStep) {
        const pt = bolt.points[i]!;
        const starScale = 0.72 + 0.45 * lifeRatio;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        if (!reducedPlayerVfx) {
          ctx.beginPath();
          ctx.arc(0, 0, 15 * starScale, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
          ctx.fill();
        }

        ctx.rotate((tick % 4) * 0.16);
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const r = (k % 2 === 0 ? 15 : 5) * starScale;
          const a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.4;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /** Renders spinning parabolic flying Schnitzel Hammers with ground target shadow and spin blur. */
  drawThrownHammers(
    ctx: CanvasRenderingContext2D,
    hammers: readonly ThrownHammerProjectile[],
    reducedPlayerVfx = false,
  ): void {
    const hammerImg = this.h.assets.getReady(getSignatureSpriteUrl('schnitzel_hammer'));
    for (const hammer of hammers) {
      const t = Math.min(1, hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec));
      // Target landing ring preview + shadow on floor
      const isMortar =
        hammer.visualKind === 'pepper_mortar' || hammer.visualKind === 'pepper_bomblet';
      const isBomblet = hammer.visualKind === 'pepper_bomblet';
      ctx.save();
      if (isMortar) {
        ctx.globalAlpha = reducedPlayerVfx ? 0.34 : 0.56;
      } else if (reducedPlayerVfx) {
        ctx.globalAlpha = 0.68;
      }

      ctx.beginPath();
      ctx.ellipse(
        hammer.x,
        hammer.y + 4,
        (isBomblet ? 9 : 15) + t * (isBomblet ? 4 : 9),
        (isBomblet ? 4.5 : 7.5) + t * (isBomblet ? 2 : 4.5),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = isMortar ? 'rgba(20, 12, 8, 0.28)' : 'rgba(20, 12, 8, 0.56)';
      ctx.fill();

      // Friendly inward-converging cool-tone lock-on corner arcs (never an enemy danger circle)
      const ringR = hammer.radius * (0.48 - 0.16 * t);
      const arcSpan = 0.48;
      ctx.strokeStyle = isMortar
        ? `rgba(167, 139, 250, ${(0.2 + 0.24 * t).toFixed(3)})`
        : `rgba(186, 230, 253, ${(0.52 + 0.4 * t).toFixed(3)})`;
      ctx.lineWidth = isMortar ? (isBomblet ? 1.4 : 1.8) : isBomblet ? 2.0 : 2.8;
      ctx.lineCap = 'round';
      for (let q = 0; q < 4; q += 1) {
        const baseA = (q * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(
          hammer.targetX,
          hammer.targetY,
          ringR,
          baseA - arcSpan * 0.5,
          baseA + arcSpan * 0.5,
        );
        ctx.stroke();
      }

      // Spinning airborne projectile lifted by parabolic arcHeight
      const drawY = hammer.y - hammer.arcHeight;
      ctx.translate(hammer.x, drawY);
      const scale = 1 + (hammer.arcHeight / 108) * 0.35;
      ctx.scale(scale, scale);

      if (isMortar) {
        const orbR = isBomblet ? 5.5 : 9;
        const shellColor = hammer.color ?? (isBomblet ? '#67e8f9' : '#a78bfa');
        // Cool violet/ice-cyan aura glow (strictly zero danger red/orange)
        ctx.beginPath();
        ctx.arc(0, 0, orbR * 1.28, 0, Math.PI * 2);
        ctx.fillStyle = isBomblet ? 'rgba(103, 232, 249, 0.15)' : 'rgba(167, 139, 250, 0.15)';
        ctx.fill();

        if (!reducedPlayerVfx) {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
          ctx.lineWidth = isBomblet ? 1.2 : 1.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, orbR * 1.25, hammer.spinRad - 1.3, hammer.spinRad - 0.15);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(0, 0, orbR, 0, Math.PI * 2);
        ctx.fillStyle = shellColor;
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = isBomblet ? 1.2 : 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-orbR * 0.25, -orbR * 0.25, orbR * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240, 249, 255, 0.55)';
        ctx.fill();
        ctx.restore();
        continue;
      }

      // Subtle bright backing glow so the airborne hammer stands out over dark floors and crowds
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
      ctx.fill();

      // Motion-blur spin arcs around airborne hammer
      if (!reducedPlayerVfx) {
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.82)';
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 23, hammer.spinRad - 1.45, hammer.spinRad - 0.2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.68)';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(0, 0, 19, hammer.spinRad + Math.PI - 1.15, hammer.spinRad + Math.PI - 0.15);
        ctx.stroke();
      }

      ctx.rotate(hammer.spinRad);
      if (hammerImg) {
        ctx.drawImage(hammerImg, -24, -24, 48, 48);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '30px system-ui, sans-serif';
        ctx.fillText('🔨', 0, 0);
      }
      ctx.restore();
    }
  }

  drawHammerSlams(
    ctx: CanvasRenderingContext2D,
    slams: readonly HammerSlamVisual[],
    reducedPlayerVfx = false,
  ): void {
    const hammerImg = this.h.assets.getReady(getSignatureSpriteUrl('schnitzel_hammer'));
    const vfxAlphaMult = reducedPlayerVfx ? 0.68 : 1;
    for (const slam of slams) {
      const t = Math.min(1, slam.elapsedSec / slam.durationSec);
      const easeOut = 1 - (1 - t) * (1 - t);
      const outerR = slam.radius * (0.34 + 0.64 * easeOut);
      const innerR = slam.radius * (0.18 + 0.52 * Math.min(1, t * 1.35));
      // Hold full opacity early in the impact, then fade smoothly so the slam reads clearly
      const shockwaveAlpha = (t < 0.25 ? 1 : (1 - (t - 0.25) / 0.75) ** 1.15) * vfxAlphaMult;
      const hammerAlpha = (t < 0.45 ? 1 : (1 - (t - 0.45) / 0.55) ** 1.1) * vfxAlphaMult;
      ctx.save();
      ctx.globalAlpha = shockwaveAlpha;

      // Friendly broken platinum/sky-white shockwave dust arcs (no closed orange/yellow threat ring)
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.94)';
      ctx.lineWidth = Math.max(1.8, 4.6 * (1 - t * 0.55));
      for (let k = 0; k < 6; k += 1) {
        const a0 = (k * Math.PI) / 3 + 0.14;
        ctx.beginPath();
        ctx.arc(slam.x, slam.y, outerR, a0, a0 + 0.56 * (1 - t * 0.3));
        ctx.stroke();
      }

      if (!reducedPlayerVfx) {
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.82)';
        ctx.lineWidth = Math.max(1.4, 3.2 * (1 - t * 0.6));
        for (let k = 0; k < 4; k += 1) {
          const a0 = (k * Math.PI) / 2 + 0.42;
          ctx.beginPath();
          ctx.arc(slam.x, slam.y, innerR, a0, a0 + 0.52 * (1 - t * 0.3));
          ctx.stroke();
        }
      }

      // Radiating impact debris / light sparks (skip half when reducedPlayerVfx is enabled)
      ctx.fillStyle = '#fef9c3';
      const debrisStep = reducedPlayerVfx ? 2 : 1;
      for (let k = 0; k < 8; k += debrisStep) {
        const a = (k * Math.PI) / 4 + 0.2;
        const dist = slam.radius * (0.28 + 0.64 * easeOut);
        const dx = slam.x + Math.cos(a) * dist;
        const dy = slam.y + Math.sin(a) * dist;
        const sz = (4.8 - (k % 2)) * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(dx, dy, Math.max(1.4, sz), 0, Math.PI * 2);
        ctx.fill();
      }

      // Squash-and-rebound hammer impact pose (held opaque longer than shockwave arcs)
      const squashT = Math.min(1, t / 0.28);
      const sx = t < 0.28 ? 1 + 0.34 * Math.sin(squashT * Math.PI) : 1 - (t - 0.28) * 0.18;
      const sy = t < 0.28 ? 1 - 0.28 * Math.sin(squashT * Math.PI) : 1 + (t - 0.28) * 0.08;
      const bounceY =
        t < 0.28 ? 4 * Math.sin(squashT * Math.PI) : -10 * Math.sin(((t - 0.28) / 0.72) * Math.PI);

      ctx.save();
      ctx.globalAlpha = hammerAlpha;
      ctx.translate(slam.x, slam.y + bounceY);
      ctx.scale(sx, sy);
      // Warm impact highlight behind hammer head for crisp readability over enemies
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.42 * (1 - t * 0.7)).toFixed(3)})`;
      ctx.fill();
      if (hammerImg) {
        ctx.drawImage(hammerImg, -29, -29, 58, 58);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '36px system-ui, sans-serif';
        ctx.fillText('🔨', 0, 0);
      }
      ctx.restore();
      ctx.restore();
    }
  }

  drawOrbitingSpatulas(
    ctx: CanvasRenderingContext2D,
    spatulas: readonly OrbitingSpatulaPos[],
    orbitCenter?: { readonly x: number; readonly y: number },
    reducedPlayerVfx = false,
  ): void {
    if (spatulas.length === 0) return;
    const spatulaImg = this.h.assets.getReady(getSignatureSpriteUrl('spinning_spatulas'));
    const baseCrowdAlpha =
      spatulas.length > 3 ? Math.max(0.68, 1 - (spatulas.length - 3) * 0.08) : 1;
    const crowdAlpha = baseCrowdAlpha * (reducedPlayerVfx ? 0.44 : 1);

    // Curved translucent motion-blur orbit trails trailing behind each spinning spatula
    if (orbitCenter) {
      const orbitR = Math.hypot(spatulas[0]!.x - orbitCenter.x, spatulas[0]!.y - orbitCenter.y);
      if (orbitR > 8) {
        const trailSpan = Math.min(0.62, 1.9 / Math.max(2, spatulas.length));
        const trailSegs = reducedPlayerVfx ? 2 : 4;
        ctx.save();
        ctx.lineCap = 'round';
        for (const sp of spatulas) {
          for (let s = 0; s < trailSegs; s += 1) {
            const u0 = s / trailSegs;
            const u1 = (s + 1) / trailSegs;
            const a0 = sp.angleRad - trailSpan * (1 - u0);
            const a1 = sp.angleRad - trailSpan * (1 - u1);
            ctx.beginPath();
            ctx.arc(orbitCenter.x, orbitCenter.y, orbitR, a0, a1);
            ctx.strokeStyle = `rgba(226, 232, 240, ${(0.36 * u1 * crowdAlpha).toFixed(3)})`;
            ctx.lineWidth = 2.5 + 5.5 * u1;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    for (const sp of spatulas) {
      ctx.save();
      ctx.globalAlpha = crowdAlpha;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.angleRad + Math.PI / 2);

      if (spatulaImg) {
        ctx.rotate(Math.PI * 0.25);
        ctx.drawImage(spatulaImg, -17, -17, 34, 34);
      } else {
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 2.4;
        ctx.fillRect(-3.5, 2, 7, 15);
        ctx.strokeRect(-3.5, 2, 7, 15);
        ctx.fillStyle = '#e2e8f0';
        this.h.fillRoundedRect(ctx, -10, -16, 20, 19, 4);
        this.h.strokeRoundedRect(ctx, -10, -16, 20, 19, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-6, -13, 3.2, 11);
      }
      ctx.restore();
    }
  }

  /** Soft feathered elliptical contact shadow rendered via cached offscreen radial sprite. */

  /**
   * Draws a dynamic sweeping tapered crescent ribbon (thick razor-bright blade head,
   * feathering cleanly to a sharp trailing tip) with zero per-frame gradient allocations.
   */
  private drawTaperedSweepRibbon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    startAngle: number,
    endAngle: number,
    t: number,
    flip: 1 | -1,
    maxThickness: number,
    fillStyle: string,
    hotTipColor?: string,
  ): void {
    const span = endAngle - startAngle;
    if (Math.abs(span) < 0.01) return;
    // Fast ease-out cubic blade-head progression + lagging tail for crisp whip feel
    const inv = 1 - t;
    const headFrac = Math.min(1, 1 - inv * inv * inv * 0.92);
    const tailFrac = Math.max(0, Math.min(headFrac - 0.14, t * 1.15 - 0.22));
    const aTail = flip >= 0 ? startAngle + span * tailFrac : endAngle - span * tailFrac;
    const aHead = flip >= 0 ? startAngle + span * headFrac : endAngle - span * headFrac;
    const segs = 12;

    ctx.beginPath();
    // Outer edge from tail -> head
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs;
      const a = aTail + (aHead - aTail) * u;
      const rOut = outerR + Math.sin(u * Math.PI) * 1.5;
      const px = cx + Math.cos(a) * rOut;
      const py = cy + Math.sin(a) * rOut;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    // Inner edge returning head -> tail with sharp leading bulge & pointed tail
    for (let i = segs; i >= 0; i -= 1) {
      const u = i / segs;
      const a = aTail + (aHead - aTail) * u;
      // Peaks near u=0.84 (just behind blade head), tapers to 0 at u=0 and u=1
      const profile = Math.sin(u * Math.PI) * (0.28 + 0.72 * u);
      const thick = maxThickness * profile * (1 - t * 0.35);
      const rIn = Math.max(4, outerR - thick);
      ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();

    // Bright specular leading-edge tip glint while the blade is actively whipping
    if (hotTipColor && t < 0.72) {
      const tipX = cx + Math.cos(aHead) * outerR;
      const tipY = cy + Math.sin(aHead) * outerR;
      const tipR = Math.max(2.2, maxThickness * 0.34 * (1 - t));
      ctx.beginPath();
      ctx.arc(tipX, tipY, tipR, 0, Math.PI * 2);
      ctx.fillStyle = hotTipColor;
      ctx.fill();
    }
  }

  drawSlashEffects(
    ctx: CanvasRenderingContext2D,
    slashes: readonly SlashArcEffect[],
    reducedPlayerVfx = false,
  ): void {
    const crowdAlpha = slashes.length > 3 ? Math.max(0.68, 1 - (slashes.length - 3) * 0.08) : 1;
    const vfxAlphaMult = reducedPlayerVfx ? 0.42 : 1;
    for (const slash of slashes) {
      const t = Math.min(1, slash.elapsedSec / slash.durationSec);
      const alpha = (1 - t) * (1 - t * 0.35) * crowdAlpha * vfxAlphaMult;
      const weapon = getWeaponDef(slash.weaponId);
      const style = weapon.visual.slashStyle;
      const isRefined = Boolean(slash.isRefined);
      const isFever = Boolean(slash.isFever);
      const glow = isRefined ? weapon.refinement.accentRgb : weapon.visual.glowRgba;
      const accentColor = weapon.refinement.accentColor;
      const halfArcRad = (slash.arcDeg * Math.PI) / 180 / 2;
      const startAngle = slash.aimAngleRad - halfArcRad;
      const endAngle = slash.aimAngleRad + halfArcRad;
      const flip: 1 | -1 = slash.swingFlip ?? 1;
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
        this.h.drawGlowAt(ctx, '254,249,195', ix, iy, burstR * 1.05, 0.24 * (1 - t * 0.4));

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

      // 1. Searing Skewer Lance: exact WYSIWYG piercing corridor with fast elastic lunge extension
      if (isCorridor && !slash.isWeaponProc) {
        const halfW = Math.max(18, slash.corridorHalfWidth ?? 24);
        const lungeEase = 1 - (1 - Math.min(1, t * 2.6)) ** 3;
        const reach = slash.range * (0.48 + 0.54 * lungeEase);
        ctx.translate(slash.x, slash.y);
        ctx.rotate(slash.aimAngleRad);

        // Sleek rounded capsule corridor wake matching exact hitbox width
        const capR = Math.min(halfW, 18);
        ctx.fillStyle = `rgba(${glow}, ${isRefined ? 0.19 : 0.14})`;
        this.h.fillRoundedRect(ctx, 2, -halfW, Math.max(12, reach - 2), halfW * 2, capR);

        // Sweet-spot (62%..100%) blazing gold zone highlight
        const sweetX = slash.range * 0.62;
        if (reach > sweetX + 8) {
          ctx.fillStyle = isRefined ? 'rgba(254, 240, 138, 0.32)' : 'rgba(254, 240, 138, 0.24)';
          this.h.fillRoundedRect(
            ctx,
            sweetX,
            -halfW + 1,
            Math.max(8, reach - sweetX),
            (halfW - 1) * 2,
            Math.min(halfW - 1, 16),
          );
        }

        // Sharp golden spear tip core tapering to tip
        const coreH = halfW * ((isRefined ? 0.74 : 0.64) * (1 - t * 0.35));
        ctx.beginPath();
        ctx.moveTo(6, -coreH);
        ctx.lineTo(reach + 4, 0);
        ctx.lineTo(6, coreH);
        ctx.closePath();
        ctx.fillStyle = isFever ? 'rgba(254, 215, 170, 0.88)' : 'rgba(255, 251, 235, 0.82)';
        ctx.fill();

        // Crisp center lance line (+ dual flanking flame prongs when Refined!)
        ctx.strokeStyle = isFever ? '#fb923c' : weapon.visual.primaryColor;
        ctx.lineWidth = (isRefined ? 4.2 : 3.4) * (1 - t * 0.4);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(reach + 4, 0);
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

        // 3 expanding sonic Mach thrust rings along the corridor axis
        ctx.strokeStyle = isFever ? '#f97316' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 2.6 : 2.1) * (1 - t * 0.45);
        for (let rIdx = 0; rIdx < 3; rIdx += 1) {
          const rx = reach * (0.28 + rIdx * 0.26 + t * 0.08);
          if (rx > reach) continue;
          const ry = halfW * (0.55 + rIdx * 0.14 + t * 0.14);
          ctx.beginPath();
          ctx.ellipse(rx, 0, 5.0, ry, 0, -Math.PI * 0.46, Math.PI * 0.46);
          ctx.stroke();
        }

        // Sweet-spot 4-point (or 8-point when Refined) flash star near the spearhead
        const starX = reach * 0.92;
        const sr = ((isRefined ? 15 : 12) + t * 5) * (1 - t * 0.3);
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

        // Dual sweeping flame/wind crescents spinning dynamically around the 360° perimeter
        const spinDir: 1 | -1 = isTwinCyclone ? -1 : 1;
        const spinBase = slash.aimAngleRad + spinDir * t * Math.PI * 1.15;
        const primaryCol = isFever
          ? '#fde047'
          : isRefined
            ? accentColor
            : weapon.visual.primaryColor;
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          ringR,
          spinBase - 1.5,
          spinBase + 0.6,
          t * 0.55,
          spinDir,
          isRefined || isWokAftershock ? 15 : 12,
          primaryCol,
          '#ffffff',
        );
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          ringR,
          spinBase + Math.PI - 1.5,
          spinBase + Math.PI + 0.6,
          t * 0.55,
          spinDir,
          isRefined || isWokAftershock ? 13 : 10,
          isTwinCyclone ? '#e0f2fe' : weapon.visual.secondaryColor,
        );

        // Crisp continuous outer shockwave rim
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = primaryCol;
        ctx.lineWidth = (isRefined || isWokAftershock ? 4.4 : 3.4) * (1 - t * 0.45);
        ctx.stroke();

        // Inner swirling shock ring (counter-rotating dual vortex when Refined!)
        const innerR = ringR * (0.64 + 0.16 * t);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, innerR, 0, Math.PI * 2);
        ctx.strokeStyle = isTwinCyclone ? '#e0f2fe' : weapon.visual.secondaryColor;
        ctx.lineWidth = (isRefined ? 3.2 : 2.4) * (1 - t * 0.4);
        ctx.setLineDash(isTwinCyclone ? [16, 6] : [12, 8]);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isRefined && (style === 'wok_ring' || isTwinCyclone)) {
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
              const qa = slash.aimAngleRad + (q * Math.PI) / 2 + t * 0.75;
              ctx.beginPath();
              ctx.arc(slash.x, slash.y, ringR + 4, qa - 0.24, qa + 0.24);
              ctx.stroke();
            }
          }
        }

        // Rotating ember / wind ticks around the perimeter
        const tickCount = isTwinCyclone ? 10 : style === 'twin_flurry' ? 6 : isRefined ? 12 : 8;
        const spin = (isTwinCyclone ? -t * 2.4 : t * 1.6) + slash.aimAngleRad;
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

      // 3. Sector-based weapons with dynamic sweeping tapered ribbons (zero per-frame gradients)
      // Base sector wash matching exact cone hitbox
      ctx.beginPath();
      ctx.moveTo(slash.x, slash.y);
      ctx.arc(slash.x, slash.y, outerRadius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = `rgba(${glow}, ${slash.isWeaponProc ? 0.2 : isRefined ? 0.15 : 0.12})`;
      ctx.fill();

      if (style === 'heavy_cleave') {
        // Mithril Butcher Cleaver: wide crimson sweeping blade ribbon + white-hot edge + ground cleave fissure
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius + 1,
          startAngle,
          endAngle,
          t,
          flip,
          isRefined ? 22 : 18,
          isFever ? '#fb923c' : weapon.visual.secondaryColor,
          isRefined ? '#fef08a' : '#fff1f2',
        );
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius - 2,
          startAngle,
          endAngle,
          t,
          flip,
          isRefined ? 9 : 7,
          isRefined ? '#fde047' : '#fff1f2',
        );

        if (isRefined) {
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, outerRadius - 14, startAngle + 0.06, endAngle - 0.06);
          ctx.strokeStyle = '#fff1f2';
          ctx.lineWidth = 2.2 * (1 - t * 0.45);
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
          const sx = slash.x + Math.cos(sa) * (outerRadius + 4 + t * 10);
          const sy = slash.y + Math.sin(sa) * (outerRadius + 4 + t * 10);
          ctx.beginPath();
          ctx.arc(sx, sy, (isRefined ? 3.5 : 2.9) * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'twin_flurry') {
        // Gale Twin Whisks: rapid alternating crossed tapered wind-blade ribbons (triple storm when Refined)
        const midAngle = slash.aimAngleRad + flip * halfArcRad * 0.14;
        const subSpan = halfArcRad * 0.9;
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius,
          midAngle - subSpan,
          midAngle + subSpan,
          t,
          flip,
          isRefined ? 14 : 11,
          isFever ? '#e0f2fe' : weapon.visual.primaryColor,
          '#ffffff',
        );

        // Counter-sweeping secondary X-cross ribbon
        const offsetR = outerRadius * 0.82;
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x + Math.cos(slash.aimAngleRad) * 6,
          slash.y + Math.sin(slash.aimAngleRad) * 6,
          offsetR,
          startAngle + 0.04,
          endAngle - 0.04,
          t,
          (flip === 1 ? -1 : 1) as 1 | -1,
          isRefined ? 9.5 : 7.5,
          isFever ? '#fef08a' : '#e0f2fe',
        );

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
          ctx.lineWidth = 2.4 * (1 - t * 0.45);
          ctx.stroke();
        }

        // Wind speed streaks
        ctx.strokeStyle = isFever ? '#fde047' : weapon.visual.secondaryColor;
        ctx.lineWidth = 1.6 * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(slash.x, slash.y, outerRadius - 12, startAngle + 0.08, endAngle - 0.08);
        ctx.stroke();
      } else if (style === 'starlight_arc') {
        // Starlight Imperial Ladle: luminous purple-gold sweeping nebula ribbon (dual galaxy cascade when Refined)
        const isCascade = slash.refinedProcKind === 'starlight_cascade';
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius + 1,
          startAngle,
          endAngle,
          t,
          flip,
          isCascade ? 18 : slash.isWeaponProc ? 15 : isRefined ? 14 : 12,
          isFever ? '#fef08a' : weapon.visual.primaryColor,
          '#fef9c3',
        );
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius - 6,
          startAngle,
          endAngle,
          t,
          flip,
          isRefined ? 7.5 : 5.5,
          weapon.visual.secondaryColor,
        );

        if (isRefined) {
          ctx.beginPath();
          ctx.arc(slash.x, slash.y, outerRadius - 15, startAngle + 0.06, endAngle - 0.06);
          ctx.strokeStyle = isCascade ? '#f0abfc' : '#c084fc';
          ctx.lineWidth = 2.4 * (1 - t * 0.45);
          ctx.stroke();
        }

        // Twinkling 4-point gold stars scattered along the swept arc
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
        // Forged Iron Spatula ('crescent'): crisp sweeping metallic silver-white crescent (dual blazing gold when Refined)
        const isHeatWave = slash.refinedProcKind === 'spatula_wave';
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius,
          startAngle,
          endAngle,
          t,
          flip,
          isHeatWave ? 15 : isRefined ? 13 : 10.5,
          isHeatWave || isRefined ? '#fef08a' : weapon.visual.primaryColor,
          '#ffffff',
        );
        this.drawTaperedSweepRibbon(
          ctx,
          slash.x,
          slash.y,
          outerRadius - 6,
          startAngle + 0.04,
          endAngle - 0.04,
          t,
          flip,
          isRefined ? 6.5 : 4.5,
          isRefined ? '#f59e0b' : weapon.visual.secondaryColor,
        );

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

  /**
   * Computes aim-indicator opacity so it fades completely out during active
   * swings (preventing visual clutter/overlap with slash VFX) and stays hidden
   * through brief cooldown gaps between rapid attacks before gently returning.
   */
  computeAimConeAlpha(hasActiveSlash: boolean, elapsedSec: number, highContrast: boolean): number {
    if (elapsedSec < this.lastActiveSlashSec) {
      this.lastActiveSlashSec = -Infinity;
    }
    if (hasActiveSlash) {
      this.lastActiveSlashSec = elapsedSec;
    }
    const idleSec = elapsedSec - this.lastActiveSlashSec;
    if (highContrast) {
      const holdSec = 0.35;
      const fadeInSec = 0.25;
      if (idleSec < holdSec) return 0.38;
      if (idleSec < holdSec + fadeInSec) {
        return 0.38 + 0.62 * ((idleSec - holdSec) / fadeInSec);
      }
      return 1;
    }
    const holdSec = 0.55;
    const fadeInSec = 0.35;
    if (idleSec < holdSec) return 0;
    if (idleSec < holdSec + fadeInSec) {
      const t = (idleSec - holdSec) / fadeInSec;
      return t * t * (3 - 2 * t);
    }
    return 1;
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
    hasActiveSlash: boolean = false,
    elapsedSec: number = 0,
  ): void {
    const aimAlpha = this.computeAimConeAlpha(hasActiveSlash, elapsedSec, highContrast);
    if (aimAlpha <= 0.005) return;

    const weapon = getWeaponDef(equippedWeaponId);
    const style = weapon.visual.slashStyle;
    const geomKind =
      hitGeometry?.kind ??
      (arcDeg >= 355 ? 'circle' : style === 'lance_thrust' ? 'corridor' : 'cone');
    const effRange = hitGeometry?.range ?? range;
    const effArcDeg = hitGeometry?.arcDeg ?? arcDeg;

    ctx.save();
    ctx.globalAlpha *= aimAlpha;

    // 1. Sleek WYSIWYG Rounded Thrust Lane for Searing Skewer Lance (zero sharp strokeRect / harsh dashes)
    if (geomKind === 'corridor') {
      const halfW = Math.max(18, hitGeometry?.corridorHalfWidth ?? 24);
      const sweetRatio = hitGeometry?.sweetSpotStartRatio ?? 0.62;
      const sweetStart = effRange * sweetRatio;
      const capR = Math.min(halfW, 18);

      ctx.translate(player.x, player.y);
      ctx.rotate(player.aimAngleRad);

      if (highContrast) {
        // Soft translucent rounded-capsule thrust lane matching exact hitbox
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        this.h.fillRoundedRect(ctx, 6, -halfW, Math.max(12, effRange - 6), halfW * 2, capR);

        // Far sweet-spot golden zone glow (62%..100% reach where bonus damage applies)
        ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
        this.h.fillRoundedRect(
          ctx,
          sweetStart,
          -halfW + 1,
          Math.max(8, effRange - sweetStart),
          (halfW - 1) * 2,
          Math.min(halfW - 1, 16),
        );
      }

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
        const alpha = highContrast ? 0.92 : (inSweet ? 0.16 : 0.1) * fade;
        ctx.strokeStyle = highContrast
          ? '#fde047'
          : `rgba(${inSweet ? '253, 224, 71' : '254, 243, 199'}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = highContrast ? 2.4 : inSweet ? 1.15 : 0.95;
        ctx.beginPath();
        ctx.moveTo(x0, -halfW);
        ctx.lineTo(x1, -halfW);
        ctx.moveTo(x0, halfW);
        ctx.lineTo(x1, halfW);
        ctx.stroke();
      }

      // Soft curved front tip arc instead of a boxy vertical corner
      ctx.beginPath();
      ctx.arc(effRange - capR, 0, capR, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(254, 240, 138, 0.18)';
      ctx.lineWidth = highContrast ? 2.4 : 1.15;
      ctx.stroke();

      // Delicate forward chevron marking sweet-spot entry
      const chH = Math.min(halfW * 0.52, 12);
      ctx.beginPath();
      ctx.moveTo(sweetStart - 4, -chH);
      ctx.lineTo(sweetStart + 4, 0);
      ctx.lineTo(sweetStart - 4, chH);
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(253, 224, 71, 0.16)';
      ctx.lineWidth = highContrast ? 1.8 : 1.0;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Crisp spearhead chevron at exact corridor tip
      ctx.beginPath();
      ctx.moveTo(effRange - 7, -6);
      ctx.lineTo(effRange + 2.5, 0);
      ctx.lineTo(effRange - 7, 6);
      ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(254, 240, 138, 0.28)';
      ctx.lineWidth = highContrast ? 1.6 : 1.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.restore();
      return;
    }

    // 2. Smooth WYSIWYG 360° Ember Ring for Volcanic Cast-Iron Wok (whisper-thin in normal mode)
    if (geomKind === 'circle' || effArcDeg >= 355) {
      if (highContrast) {
        ctx.beginPath();
        ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.20)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(player.x, player.y, effRange * 0.89, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = isRefined ? 1.35 : 1.0;
        ctx.stroke();
      }

      // Smooth continuous outer ember rim matching exact 360° hit radius
      ctx.beginPath();
      ctx.arc(player.x, player.y, effRange, 0, Math.PI * 2);
      ctx.strokeStyle = highContrast ? '#fde047' : 'rgba(253, 186, 116, 0.16)';
      ctx.lineWidth = highContrast ? 2.8 : 1.15;
      ctx.stroke();

      if (highContrast) {
        const diamondCount = isRefined ? 8 : 4;
        ctx.fillStyle = '#fffbeb';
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
      } else {
        // Single subtle facing diamond on the outer rim
        const dx = player.x + Math.cos(player.aimAngleRad) * effRange;
        const dy = player.y + Math.sin(player.aimAngleRad) * effRange;
        const r = 3.2;
        ctx.fillStyle = 'rgba(254, 215, 170, 0.28)';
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

    // 3. Minimal WYSIWYG Tapered Crescent ('cone') — whisper-faint outer rim + facing chevron in normal mode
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

    if (highContrast) {
      // Sector wash & wing-tip spokes only in high-contrast accessibility mode
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.arc(player.x, player.y, effRange, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = `rgba(${tintRgb}, 0.2)`;
      ctx.fill();

      const edgeStartR = 16;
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
      ctx.lineTo(
        player.x + Math.cos(endAngle) * effRange,
        player.y + Math.sin(endAngle) * effRange,
      );
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Silky 16-segment alpha-tapered outer crescent rim (brightest at aim center, feathering cleanly at wingtips)
    const rimSegs = 16;
    const arcStep = (endAngle - startAngle) / rimSegs;
    const baseMaxW = highContrast ? 3.0 : style === 'heavy_cleave' ? 1.45 : 1.15;
    const rimPeakAlpha = isRefined ? 0.2 : 0.16;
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
        : `rgba(${tintRgb}, ${(rimPeakAlpha * weight).toFixed(3)})`;
      ctx.lineWidth = baseMaxW * (0.55 + 0.45 * weight);
      ctx.stroke();
    }

    // Center facing chevron tick at exact outer rim
    const tipX = player.x + Math.cos(player.aimAngleRad) * (effRange + 3.5);
    const tipY = player.y + Math.sin(player.aimAngleRad) * (effRange + 3.5);
    const backAngle = player.aimAngleRad + Math.PI;
    const wingDist = 4.6;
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
    ctx.strokeStyle = highContrast ? '#fde047' : `rgba(${tintRgb}, 0.24)`;
    ctx.lineWidth = highContrast ? 1.5 : 1.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }
}
