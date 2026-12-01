/**
 * World-space floating damage/loot popups and lightweight Canvas 2D particle bursts
 * using O(1) swap-remove and in-place ring overwrite to avoid array shift/splice churn.
 * Completely cleared on GameEngine.resetRun().
 */

export interface FloatingTextEffect {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  remainingSec: number;
  durationSec: number;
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
  shape: 'circle' | 'spark';
}

const MAX_FLOATING_TEXTS = 64;
const MAX_PARTICLES = 180;

export class EffectsRenderer {
  private readonly floatingTexts: FloatingTextEffect[] = [];
  private readonly particles: ParticleEffect[] = [];
  private textOverwriteCursor = 0;
  private particleOverwriteCursor = 0;

  spawnFloatingText(options: {
    x: number;
    y: number;
    text: string;
    color: string;
    durationSec?: number;
  }): void {
    const durationSec = options.durationSec ?? 0.65;
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      const slot = this.floatingTexts[this.textOverwriteCursor % MAX_FLOATING_TEXTS]!;
      this.textOverwriteCursor = (this.textOverwriteCursor + 1) % MAX_FLOATING_TEXTS;
      slot.x = options.x;
      slot.y = options.y;
      slot.vy = -42;
      slot.text = options.text;
      slot.color = options.color;
      slot.remainingSec = durationSec;
      slot.durationSec = durationSec;
      return;
    }
    this.floatingTexts.push({
      x: options.x,
      y: options.y,
      vy: -42,
      text: options.text,
      color: options.color,
      remainingSec: durationSec,
      durationSec,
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
    shape?: 'circle' | 'spark';
  }): void {
    const count = options.count ?? 8;
    const speed = options.speed ?? 130;
    const size = options.size ?? 4;
    const lifeSec = options.lifeSec ?? 0.36;
    const gravity = options.gravity ?? 80;
    const shape = options.shape ?? 'circle';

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
      );
    }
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
      'circle',
    );
  }

  update(dtSec: number): void {
    let i = this.floatingTexts.length - 1;
    while (i >= 0) {
      const item = this.floatingTexts[i]!;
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
      p.remainingSec -= dtSec;
      if (p.remainingSec <= 0) {
        const last = this.particles.pop()!;
        if (pIdx < this.particles.length) {
          this.particles[pIdx] = last;
        }
      }
      pIdx -= 1;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length > 0) {
      ctx.save();
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i]!;
        const ratio = Math.max(0, Math.min(1, p.remainingSec / p.durationSec));
        ctx.globalAlpha = ratio * 0.9;
        ctx.fillStyle = p.color;
        if (p.shape === 'spark') {
          const r = p.size * (0.4 + 0.6 * ratio);
          ctx.fillRect(p.x - r, p.y - r * 0.45, r * 2, r * 0.9);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, p.size * ratio), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (this.floatingTexts.length === 0) {
      return;
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 15px ui-monospace, SFMono-Regular, system-ui, sans-serif';

    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      const item = this.floatingTexts[i]!;
      const alpha = Math.max(0, Math.min(1, item.remainingSec / item.durationSec));
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(12, 10, 9, 0.9)';
      ctx.strokeText(item.text, item.x, item.y);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);
    }

    ctx.restore();
  }

  clear(): void {
    this.floatingTexts.length = 0;
    this.particles.length = 0;
    this.textOverwriteCursor = 0;
    this.particleOverwriteCursor = 0;
  }

  get activeCount(): number {
    return this.floatingTexts.length;
  }

  get activeParticleCount(): number {
    return this.particles.length;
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
    shape: 'circle' | 'spark',
  ): void {
    if (this.particles.length >= MAX_PARTICLES) {
      const slot = this.particles[this.particleOverwriteCursor % MAX_PARTICLES]!;
      this.particleOverwriteCursor = (this.particleOverwriteCursor + 1) % MAX_PARTICLES;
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
    });
  }
}
