import type { GraphicsQuality } from '@/data';

/**
 * World-space floating damage/loot popups, additive sparks, tumbling crumbs,
 * shockwave rings, cleaver slash trail arcs, and fading ground decals.
 * Uses O(1) swap-remove and ring overwrite to prevent GC churn.
 * Completely cleared on GameEngine.resetRun().
 */

export type ParticleShape = 'circle' | 'spark' | 'crumb' | 'ring' | 'steam' | 'confetti';

export type DecalKind = 'splat' | 'scorch' | 'crack' | 'sugar';

export interface FloatingTextEffect {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  remainingSec: number;
  durationSec: number;
  elapsedSec: number;
  isCrit: boolean;
  isPlayerDamage: boolean;
  scale: number;
  spawnSeq: number;
  targetKey?: string;
  numericValue?: number;
  prefix?: string;
  iconUrl?: string;
}

export interface ParticleEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  gravity: number;
  remainingSec: number;
  durationSec: number;
  shape: ParticleShape;
  angle: number;
  angularVel: number;
  additive: boolean;
}

export interface SlashTrailEffect {
  x: number;
  y: number;
  aimAngleRad: number;
  arcRad: number;
  range: number;
  color: string;
  shape: 'cone' | 'corridor' | 'circle';
  corridorHalfWidth: number;
  isCrit: boolean;
  remainingSec: number;
  durationSec: number;
}

export interface GroundDecalEffect {
  x: number;
  y: number;
  radius: number;
  color: string;
  kind: DecalKind;
  angle: number;
  remainingSec: number;
  durationSec: number;
}

export interface EffectsRenderOptions {
  readonly reducedPlayerVfx?: boolean;
  readonly compactDamageNumbers?: boolean;
}

const MAX_FLOATING_TEXTS = 64;
const MAX_SLASH_TRAILS = 16;
const COMPACT_NORMAL_DAMAGE_CAP = 8;

const QUALITY_CAPS: Record<
  GraphicsQuality,
  { particles: number; decals: number; additive: boolean; countScale: number }
> = {
  high: { particles: 240, decals: 48, additive: true, countScale: 1 },
  medium: { particles: 140, decals: 24, additive: true, countScale: 0.72 },
  low: { particles: 72, decals: 0, additive: false, countScale: 0.45 },
};

function isPureUnsignedIntegerText(text: string): boolean {
  const len = text.length;
  if (len === 0) return false;
  for (let i = 0; i < len; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 48 || code > 57) return false;
  }
  return true;
}

function isCompactableNormalDamageText(item: FloatingTextEffect): boolean {
  return (
    !item.isPlayerDamage && !item.isCrit && !item.iconUrl && isPureUnsignedIntegerText(item.text)
  );
}

function isProtectedPlayerAlertParticle(p: ParticleEffect): boolean {
  return p.shape === 'ring' && (p.color === '#38bdf8' || p.color === '#ff3b5c');
}

export class EffectsRenderer {
  private readonly floatingTexts: FloatingTextEffect[] = [];
  private readonly particles: ParticleEffect[] = [];
  private readonly slashTrails: SlashTrailEffect[] = [];
  private readonly decals: GroundDecalEffect[] = [];
  private readonly compactTopSeqs = new Float64Array(COMPACT_NORMAL_DAMAGE_CAP);
  private quality: GraphicsQuality = 'high';
  private textOverwriteCursor = 0;
  private particleOverwriteCursor = 0;
  private decalOverwriteCursor = 0;
  private nextFloatingTextSeq = 1;

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const cap = QUALITY_CAPS[quality];
    if (this.particles.length > cap.particles) {
      this.particles.length = cap.particles;
    }
    if (this.decals.length > cap.decals) {
      this.decals.length = cap.decals;
    }
  }

  getQuality(): GraphicsQuality {
    return this.quality;
  }

  spawnFloatingText(options: {
    x: number;
    y: number;
    text: string;
    color: string;
    durationSec?: number;
    isCrit?: boolean;
    isPlayerDamage?: boolean;
    scale?: number;
    targetKey?: string;
    numericValue?: number;
    prefix?: string;
    iconUrl?: string;
  }): void {
    const isPlayerDamage = Boolean(options.isPlayerDamage);
    const isCrit = Boolean(options.isCrit);
    const durationSec = options.durationSec ?? (isPlayerDamage ? 1.0 : isCrit ? 0.82 : 0.65);
    const scale = options.scale ?? (isPlayerDamage ? 1.38 : isCrit ? 1.28 : 1);

    // Merge rapid multi-hits on the same target within 0.28s for clean readability
    if (
      !isPlayerDamage &&
      options.targetKey &&
      typeof options.numericValue === 'number' &&
      Number.isFinite(options.numericValue)
    ) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
        const existing = this.floatingTexts[i]!;
        if (
          existing.targetKey === options.targetKey &&
          typeof existing.numericValue === 'number' &&
          existing.elapsedSec <= 0.28
        ) {
          const mergedVal = existing.numericValue + options.numericValue;
          existing.numericValue = mergedVal;
          const prefix = options.prefix ?? existing.prefix ?? '';
          existing.isCrit = existing.isCrit || isCrit;
          existing.text = existing.isCrit
            ? `${prefix}${Math.round(mergedVal)}!`
            : `${prefix}${Math.round(mergedVal)}`;
          existing.color = existing.isCrit ? '#fde047' : options.color;
          existing.scale = Math.min(1.55, Math.max(existing.scale, scale) + 0.06);
          existing.x = (existing.x + options.x) * 0.5;
          existing.y = Math.min(existing.y, options.y) - 4;
          existing.elapsedSec = 0;
          existing.remainingSec = Math.max(existing.remainingSec, durationSec);
          existing.durationSec = Math.max(existing.durationSec, durationSec);
          existing.spawnSeq = this.nextFloatingTextSeq++;
          return;
        }
      }
    }

    const initialVy = isPlayerDamage ? -58 : isCrit ? -54 : -42;
    const seq = this.nextFloatingTextSeq++;

    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      const slot = this.floatingTexts[this.textOverwriteCursor % MAX_FLOATING_TEXTS]!;
      this.textOverwriteCursor = (this.textOverwriteCursor + 1) % MAX_FLOATING_TEXTS;
      slot.x = options.x;
      slot.y = options.y;
      slot.vy = initialVy;
      slot.text = options.text;
      slot.color = options.color;
      slot.remainingSec = durationSec;
      slot.durationSec = durationSec;
      slot.elapsedSec = 0;
      slot.isCrit = isCrit;
      slot.isPlayerDamage = isPlayerDamage;
      slot.scale = scale;
      slot.spawnSeq = seq;
      slot.targetKey = options.targetKey;
      slot.numericValue = options.numericValue;
      slot.prefix = options.prefix;
      slot.iconUrl = options.iconUrl;
      return;
    }

    this.floatingTexts.push({
      x: options.x,
      y: options.y,
      vy: initialVy,
      text: options.text,
      color: options.color,
      remainingSec: durationSec,
      durationSec,
      elapsedSec: 0,
      isCrit,
      isPlayerDamage,
      scale,
      spawnSeq: seq,
      targetKey: options.targetKey,
      numericValue: options.numericValue,
      prefix: options.prefix,
      iconUrl: options.iconUrl,
    });
  }

  spawnBurst(options: {
    x: number;
    y: number;
    color: string;
    count?: number;
    speed?: number;
    size?: number;
    lifeSec?: number;
    gravity?: number;
    shape?: ParticleShape;
    additive?: boolean;
  }): void {
    const cap = QUALITY_CAPS[this.quality];
    const baseCount = options.count ?? 8;
    const count = Math.max(1, Math.round(baseCount * cap.countScale));
    const speed = options.speed ?? 130;
    const size = options.size ?? 4;
    const lifeSec = options.lifeSec ?? 0.36;
    const gravity = options.gravity ?? 80;
    const shape = options.shape ?? 'circle';
    const additive = (options.additive ?? (shape === 'spark' || shape === 'ring')) && cap.additive;

    if (shape === 'ring') {
      this.pushParticle(
        options.x,
        options.y,
        0,
        0,
        size,
        options.color,
        0,
        lifeSec,
        'ring',
        0,
        0,
        additive,
      );
      return;
    }

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const dur = lifeSec * (0.7 + Math.random() * 0.45);
      this.pushParticle(
        options.x,
        options.y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - gravity * 0.25,
        size * (0.7 + Math.random() * 0.6),
        options.color,
        gravity,
        dur,
        shape,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 10,
        additive,
      );
    }
  }

  /** Spawns an expanding shockwave ring for hammer slams, chest breaks, and big kills. */
  spawnShockwave(options: {
    x: number;
    y: number;
    radius: number;
    color: string;
    durationSec?: number;
  }): void {
    this.pushParticle(
      options.x,
      options.y,
      0,
      0,
      options.radius,
      options.color,
      0,
      options.durationSec ?? 0.28,
      'ring',
      0,
      0,
      QUALITY_CAPS[this.quality].additive,
    );
  }

  /** Spawns a glowing weapon-matched slash trail (cone arc, piercing corridor streaks, or 360° ring). */
  spawnSlashTrail(options: {
    x: number;
    y: number;
    aimAngleRad: number;
    arcRad: number;
    range: number;
    color?: string;
    shape?: 'cone' | 'corridor' | 'circle';
    corridorHalfWidth?: number;
    isCrit?: boolean;
    durationSec?: number;
  }): void {
    const durationSec = options.durationSec ?? (options.isCrit ? 0.24 : 0.18);
    if (this.slashTrails.length >= MAX_SLASH_TRAILS) {
      this.slashTrails.shift();
    }
    this.slashTrails.push({
      x: options.x,
      y: options.y,
      aimAngleRad: options.aimAngleRad,
      arcRad: options.arcRad,
      range: options.range,
      color: options.color ?? (options.isCrit ? '#fde047' : '#fff7ed'),
      shape: options.shape ?? (options.arcRad >= Math.PI * 1.95 ? 'circle' : 'cone'),
      corridorHalfWidth: options.corridorHalfWidth ?? 24,
      isCrit: Boolean(options.isCrit),
      remainingSec: durationSec,
      durationSec,
    });
  }

  /** Spawns a fading ground mark (juice splat, scorch mark, floor crack, sugar dust). */
  spawnDecal(options: {
    x: number;
    y: number;
    radius: number;
    color: string;
    kind: DecalKind;
    durationSec?: number;
  }): void {
    const maxDecals = QUALITY_CAPS[this.quality].decals;
    if (maxDecals <= 0) {
      return;
    }
    const durationSec = options.durationSec ?? 4.2;
    if (this.decals.length >= maxDecals) {
      const slot = this.decals[this.decalOverwriteCursor % maxDecals]!;
      this.decalOverwriteCursor = (this.decalOverwriteCursor + 1) % maxDecals;
      slot.x = options.x;
      slot.y = options.y;
      slot.radius = options.radius;
      slot.color = options.color;
      slot.kind = options.kind;
      slot.angle = Math.random() * Math.PI * 2;
      slot.remainingSec = durationSec;
      slot.durationSec = durationSec;
      return;
    }
    this.decals.push({
      x: options.x,
      y: options.y,
      radius: options.radius,
      color: options.color,
      kind: options.kind,
      angle: Math.random() * Math.PI * 2,
      remainingSec: durationSec,
      durationSec,
    });
  }

  /** Spawns a soft footstep dust puff beneath moving feet. */
  spawnFootstepDust(x: number, y: number, color = '#d6c7b2'): void {
    if (this.quality === 'low') {
      return;
    }
    this.pushParticle(
      x + (Math.random() - 0.5) * 10,
      y + (Math.random() - 0.5) * 4,
      (Math.random() - 0.5) * 22,
      -(8 + Math.random() * 14),
      3.5 + Math.random() * 2.5,
      color,
      -4,
      0.32 + Math.random() * 0.14,
      'steam',
      0,
      0,
      false,
    );
  }

  spawnSteamPuff(x: number, y: number): void {
    const dur = 0.75 + Math.random() * 0.35;
    this.pushParticle(
      x + (Math.random() - 0.5) * 44,
      y + (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 18,
      -(28 + Math.random() * 24),
      5 + Math.random() * 4,
      '#fef3c7',
      -8,
      dur,
      'steam',
      0,
      0,
      false,
    );
  }

  update(dtSec: number): void {
    let i = this.floatingTexts.length - 1;
    while (i >= 0) {
      const item = this.floatingTexts[i]!;
      item.elapsedSec += dtSec;
      // Smooth upward deceleration so numbers pop briskly then hover legibly
      const riseDrag = Math.exp(-2.4 * dtSec);
      item.vy *= riseDrag;
      item.y += item.vy * dtSec;
      item.remainingSec -= dtSec;
      if (item.remainingSec <= 0) {
        const last = this.floatingTexts.pop()!;
        if (i < this.floatingTexts.length) {
          this.floatingTexts[i] = last;
        }
      }
      i -= 1;
    }

    const drag = Math.exp(-3.2 * dtSec);
    let pIdx = this.particles.length - 1;
    while (pIdx >= 0) {
      const p = this.particles[pIdx]!;
      p.vy += p.gravity * dtSec;
      p.vx *= drag;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.angle += p.angularVel * dtSec;
      p.remainingSec -= dtSec;
      if (p.remainingSec <= 0) {
        const last = this.particles.pop()!;
        if (pIdx < this.particles.length) {
          this.particles[pIdx] = last;
        }
      }
      pIdx -= 1;
    }

    let tIdx = this.slashTrails.length - 1;
    while (tIdx >= 0) {
      const trail = this.slashTrails[tIdx]!;
      trail.remainingSec -= dtSec;
      if (trail.remainingSec <= 0) {
        const last = this.slashTrails.pop()!;
        if (tIdx < this.slashTrails.length) {
          this.slashTrails[tIdx] = last;
        }
      }
      tIdx -= 1;
    }

    let dIdx = this.decals.length - 1;
    while (dIdx >= 0) {
      const decal = this.decals[dIdx]!;
      decal.remainingSec -= dtSec;
      if (decal.remainingSec <= 0) {
        const last = this.decals.pop()!;
        if (dIdx < this.decals.length) {
          this.decals[dIdx] = last;
        }
      }
      dIdx -= 1;
    }
  }

  /** Renders fading ground decals beneath characters, loot, and projectiles. */
  renderGroundLayer(ctx: CanvasRenderingContext2D): void {
    if (this.decals.length === 0) {
      return;
    }
    ctx.save();
    for (let i = 0; i < this.decals.length; i += 1) {
      const d = this.decals[i]!;
      const ratio = Math.max(0, Math.min(1, d.remainingSec / d.durationSec));
      const fade = ratio < 0.35 ? ratio / 0.35 : 1;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);

      if (d.kind === 'scorch') {
        ctx.globalAlpha = fade * 0.42;
        ctx.fillStyle = '#1c1412';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.radius, d.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.25;
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (d.kind === 'crack') {
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = '#1f1614';
        ctx.lineWidth = 2;
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * Math.PI * 2 + 0.3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * d.radius * 0.55, Math.sin(a) * d.radius * 0.38);
          ctx.lineTo(Math.cos(a + 0.22) * d.radius, Math.sin(a + 0.22) * d.radius * 0.68);
          ctx.stroke();
        }
      } else {
        // Organic food/slime juice splat or sugar crystals
        ctx.globalAlpha = fade * (d.kind === 'sugar' ? 0.55 : 0.36);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.radius, d.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(
          d.radius * 0.72,
          d.radius * 0.18,
          d.radius * 0.34,
          d.radius * 0.22,
          0.3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(
          -d.radius * 0.68,
          -d.radius * 0.22,
          d.radius * 0.26,
          d.radius * 0.18,
          -0.2,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  render(
    ctx: CanvasRenderingContext2D,
    resolveSprite?: (url: string) => CanvasImageSource | null,
    options?: EffectsRenderOptions,
  ): void {
    this.renderTrailsAndParticles(ctx, Boolean(options?.reducedPlayerVfx));
    this.renderFloatingTexts(ctx, resolveSprite, Boolean(options?.compactDamageNumbers));
  }

  /**
   * Renders weapon slash trails & combat particles (called beneath enemy projectiles/overhead traps
   * in dungeon runs so player hit sparks & trails never occlude lethal red bullets).
   */
  renderTrailsAndParticles(ctx: CanvasRenderingContext2D, reducedPlayerVfx = false): void {
    // 1) Weapon-matched sweeping slash trails (corridor streaks / 360° ember ring / colored cone crescent)
    if (this.slashTrails.length > 0) {
      const useAdditive = QUALITY_CAPS[this.quality].additive;
      const trailAlphaMult = reducedPlayerVfx ? 0.42 : 1;
      ctx.save();
      if (useAdditive) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < this.slashTrails.length; i += 1) {
        const t = this.slashTrails[i]!;
        const ratio = Math.max(0, Math.min(1, t.remainingSec / t.durationSec));
        const outerR = t.range * (0.94 + (1 - ratio) * 0.08);

        if (t.shape === 'corridor') {
          // Piercing golden/weapon-tinted thrust streaks along corridor (never a white polar fan!)
          const halfW = Math.max(16, t.corridorHalfWidth);
          const leadX = outerR * (0.35 + (1 - ratio) * 0.65);
          const tailX = Math.max(8, leadX - outerR * 0.68);
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.rotate(t.aimAngleRad);

          // Center glowing spear streak
          ctx.globalAlpha = ratio * (t.isCrit ? 0.62 : 0.44) * trailAlphaMult;
          ctx.strokeStyle = t.color;
          ctx.lineWidth = (t.isCrit ? 8.5 : 6) * ratio;
          ctx.beginPath();
          ctx.moveTo(tailX, 0);
          ctx.lineTo(outerR, 0);
          ctx.stroke();

          // Flanking velocity streaks along corridor edges
          ctx.globalAlpha = ratio * 0.34 * trailAlphaMult;
          ctx.lineWidth = (t.isCrit ? 3.4 : 2.2) * ratio;
          ctx.beginPath();
          ctx.moveTo(tailX + 10, -halfW * 0.56);
          ctx.lineTo(outerR - 12, -halfW * 0.32);
          ctx.moveTo(tailX + 10, halfW * 0.56);
          ctx.lineTo(outerR - 12, halfW * 0.32);
          ctx.stroke();

          ctx.restore();
          continue;
        }

        if (t.shape === 'circle') {
          // 360° full ember ring shimmer in weapon color (never a partial white fan!)
          ctx.globalAlpha = ratio * (t.isCrit ? 0.52 : 0.36) * trailAlphaMult;
          ctx.strokeStyle = t.color;
          ctx.lineWidth = (t.isCrit ? 12 : 8.5) * ratio;
          ctx.beginPath();
          ctx.arc(t.x, t.y, outerR - 3, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }

        // Cone weapons: subtle weapon-colored crescent glow (no blinding pure-white fan overriding weapon VFX)
        const halfArc = t.arcRad * 0.5;
        const startA = t.aimAngleRad - halfArc;
        const endA = t.aimAngleRad + halfArc;

        ctx.globalAlpha = ratio * (t.isCrit ? 0.48 : 0.32) * trailAlphaMult;
        ctx.strokeStyle = t.color;
        ctx.lineWidth = (t.isCrit ? 13 : 9.5) * ratio;
        ctx.beginPath();
        ctx.arc(t.x, t.y, outerR - 3, startA, endA);
        ctx.stroke();

        // Delicate inner sheen matching weapon color (only bright cream on starter spatula)
        ctx.globalAlpha = ratio * 0.38 * trailAlphaMult;
        ctx.strokeStyle = t.color;
        ctx.lineWidth = (t.isCrit ? 4.2 : 2.8) * ratio;
        ctx.beginPath();
        ctx.arc(t.x, t.y, outerR, startA + halfArc * 0.12, endA - halfArc * 0.12);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2) Particles (normal pass then additive glow pass for crisp blooms)
    if (this.particles.length > 0) {
      ctx.save();
      for (let pass = 0; pass < 2; pass += 1) {
        const isAdditivePass = pass === 1;
        ctx.globalCompositeOperation = isAdditivePass ? 'lighter' : 'source-over';
        for (let i = 0; i < this.particles.length; i += 1) {
          const p = this.particles[i]!;
          if (p.additive !== isAdditivePass) {
            continue;
          }
          const protectedAlert = isProtectedPlayerAlertParticle(p);
          if (reducedPlayerVfx && !protectedAlert && p.shape !== 'ring' && (i & 1) === 1) {
            continue;
          }
          const alphaMult = reducedPlayerVfx && !protectedAlert ? 0.44 : 1;
          const ratio = Math.max(0, Math.min(1, p.remainingSec / p.durationSec));
          const progress = 1 - ratio;

          if (p.shape === 'ring') {
            const curR = Math.max(4, p.size * (0.28 + 0.72 * Math.sqrt(progress)));
            ctx.globalAlpha = ratio * 0.75 * alphaMult;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1.5, 5.5 * ratio);
            ctx.beginPath();
            ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
            ctx.stroke();
          } else if (p.shape === 'spark') {
            // Velocity-aligned elongated spark streak
            const velAngle = Math.abs(p.vx) + Math.abs(p.vy) > 1 ? Math.atan2(p.vy, p.vx) : p.angle;
            const len = p.size * (1.2 + 1.8 * ratio);
            const thick = Math.max(1.2, p.size * 0.42 * ratio);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(velAngle);
            ctx.globalAlpha = ratio * 0.95 * alphaMult;
            ctx.fillStyle = p.color;
            ctx.fillRect(-len * 0.6, -thick * 0.5, len * 1.2, thick);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = ratio * 0.75 * alphaMult;
            ctx.fillRect(-len * 0.3, -thick * 0.26, len * 0.7, thick * 0.52);
            ctx.restore();
          } else if (p.shape === 'crumb' || p.shape === 'confetti') {
            const r = Math.max(1.4, p.size * (0.55 + 0.45 * ratio));
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);
            ctx.globalAlpha = Math.min(1, ratio * 1.35) * alphaMult;
            ctx.fillStyle = p.color;
            if (p.shape === 'confetti') {
              ctx.fillRect(-r, -r * 0.45, r * 2, r * 0.9);
            } else {
              // Chunky ingredient crumb with dark outline
              ctx.fillRect(-r * 0.65, -r * 0.55, r * 1.3, r * 1.1);
              ctx.strokeStyle = 'rgba(28, 18, 12, 0.7)';
              ctx.lineWidth = 1;
              ctx.strokeRect(-r * 0.65, -r * 0.55, r * 1.3, r * 1.1);
            }
            ctx.restore();
          } else if (p.shape === 'steam') {
            // Soft expanding steam / footstep puff
            const r = Math.max(1.5, p.size * (0.75 + progress * 0.85));
            ctx.globalAlpha = ratio * 0.48 * alphaMult;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.globalAlpha = ratio * 0.9 * alphaMult;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1, p.size * ratio), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }

  /**
   * Renders world-space floating combat & loot numbers.
   * When compactDamageNumbers is enabled, player damage, shield blocks, heals, notices, and crits
   * remain 100% intact while normal non-crit hit numbers are shrunk, dimmed, faded faster, and
   * capped to the newest 8 on screen (zero per-frame allocations).
   */
  renderFloatingTexts(
    ctx: CanvasRenderingContext2D,
    resolveSprite?: (url: string) => CanvasImageSource | null,
    compactDamageNumbers = false,
  ): void {
    // 3) Juicy floating combat & loot numbers (pop-in bounce + crit hierarchy)
    if (this.floatingTexts.length === 0) {
      return;
    }

    let minAllowedCompactSeq = -1;
    if (compactDamageNumbers) {
      let compactCount = 0;
      const top = this.compactTopSeqs;
      for (let k = 0; k < COMPACT_NORMAL_DAMAGE_CAP; k += 1) {
        top[k] = -1;
      }
      for (let i = 0; i < this.floatingTexts.length; i += 1) {
        const item = this.floatingTexts[i]!;
        if (!isCompactableNormalDamageText(item)) continue;
        compactCount += 1;
        const seq = item.spawnSeq;
        if (seq > top[COMPACT_NORMAL_DAMAGE_CAP - 1]!) {
          let pos = COMPACT_NORMAL_DAMAGE_CAP - 1;
          while (pos > 0 && seq > top[pos - 1]!) {
            top[pos] = top[pos - 1]!;
            pos -= 1;
          }
          top[pos] = seq;
        }
      }
      if (compactCount > COMPACT_NORMAL_DAMAGE_CAP) {
        minAllowedCompactSeq = top[COMPACT_NORMAL_DAMAGE_CAP - 1]!;
      }
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      const item = this.floatingTexts[i]!;
      const isCompact = compactDamageNumbers && isCompactableNormalDamageText(item);
      if (isCompact && minAllowedCompactSeq >= 0 && item.spawnSeq < minAllowedCompactSeq) {
        continue;
      }
      const ratio = Math.max(0, Math.min(1, item.remainingSec / item.durationSec));
      let alpha: number;
      if (isCompact) {
        const fadeT = ratio < 0.55 ? ratio / 0.55 : 1;
        alpha = fadeT * fadeT * 0.62;
      } else {
        alpha = ratio < 0.35 ? ratio / 0.35 : 1;
      }

      // Elastic pop-in bounce during the first 150ms
      const popT = Math.min(1, item.elapsedSec / 0.15);
      const popPeak = item.isPlayerDamage ? 0.92 : item.isCrit ? 0.82 : 0.52;
      const popScale =
        popT < 0.55
          ? 0.72 + (popT / 0.55) * popPeak
          : 0.72 + popPeak - ((popT - 0.55) / 0.45) * (0.72 + popPeak - 1);
      const finalScale = item.scale * popScale * (isCompact ? 0.78 : 1);

      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.scale(finalScale, finalScale);
      ctx.globalAlpha = alpha;
      ctx.font = item.isPlayerDamage
        ? '900 20px ui-monospace, SFMono-Regular, system-ui, sans-serif'
        : item.isCrit
          ? '900 18px ui-monospace, SFMono-Regular, system-ui, sans-serif'
          : '800 15px ui-monospace, SFMono-Regular, system-ui, sans-serif';
      ctx.lineWidth = item.isPlayerDamage ? 5.4 : item.isCrit ? 4.4 : 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = item.isPlayerDamage
        ? 'rgba(42, 4, 14, 0.98)'
        : item.isCrit
          ? 'rgba(69, 26, 3, 0.96)'
          : 'rgba(12, 10, 9, 0.9)';
      const iconImg = item.iconUrl && resolveSprite ? resolveSprite(item.iconUrl) : null;
      if (iconImg) {
        const iconSize = item.isCrit ? 22 : 18;
        const gap = 4;
        const textW = ctx.measureText(item.text).width;
        const totalW = iconSize + gap + textW;
        const leftX = -totalW / 2;
        ctx.drawImage(iconImg, leftX, -iconSize / 2, iconSize, iconSize);
        ctx.textAlign = 'left';
        ctx.strokeText(item.text, leftX + iconSize + gap, 0);
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, leftX + iconSize + gap, 0);
      } else {
        ctx.strokeText(item.text, 0, 0);
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, 0, 0);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  clear(): void {
    this.floatingTexts.length = 0;
    this.particles.length = 0;
    this.slashTrails.length = 0;
    this.decals.length = 0;
    this.textOverwriteCursor = 0;
    this.particleOverwriteCursor = 0;
    this.decalOverwriteCursor = 0;
    this.nextFloatingTextSeq = 1;
  }

  get activeCount(): number {
    return this.floatingTexts.length;
  }

  get activeParticleCount(): number {
    return this.particles.length;
  }

  get activeDecalCount(): number {
    return this.decals.length;
  }

  get activeSlashTrailCount(): number {
    return this.slashTrails.length;
  }

  private pushParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    gravity: number,
    durationSec: number,
    shape: ParticleShape,
    angle: number,
    angularVel: number,
    additive: boolean,
  ): void {
    const maxParticles = QUALITY_CAPS[this.quality].particles;
    if (this.particles.length >= maxParticles) {
      const slot = this.particles[this.particleOverwriteCursor % maxParticles]!;
      this.particleOverwriteCursor = (this.particleOverwriteCursor + 1) % maxParticles;
      slot.x = x;
      slot.y = y;
      slot.vx = vx;
      slot.vy = vy;
      slot.size = size;
      slot.color = color;
      slot.gravity = gravity;
      slot.remainingSec = durationSec;
      slot.durationSec = durationSec;
      slot.shape = shape;
      slot.angle = angle;
      slot.angularVel = angularVel;
      slot.additive = additive;
      return;
    }
    this.particles.push({
      x,
      y,
      vx,
      vy,
      size,
      color,
      gravity,
      remainingSec: durationSec,
      durationSec,
      shape,
      angle,
      angularVel,
      additive,
    });
  }
}
