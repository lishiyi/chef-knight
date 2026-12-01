/**
 * World-space floating damage/loot popups and lightweight Canvas 2D particle bursts
 * (hit sparks, kill poofs, cauldron steam bubbles, coin sparkles, chest glints).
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

  spawnFloatingText(options: {
    x: number;
    y: number;
    text: string;
    color: string;
    durationSec?: number;
  }): void {
    const durationSec = options.durationSec ?? 0.65;
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      this.floatingTexts.shift();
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
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const dur = lifeSec * (0.7 + Math.random() * 0.45);
      this.particles.push({
        x: options.x,
        y: options.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - gravity * 0.25,
        size: size * (0.7 + Math.random() * 0.6),
        color: options.color,
        gravity,
        remainingSec: dur,
        durationSec: dur,
        shape,
      });
    }
  }

  spawnSteamPuff(x: number, y: number): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    const dur = 0.75 + Math.random() * 0.35;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 44,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 18,
      vy: -(28 + Math.random() * 24),
      size: 5 + Math.random() * 4,
      color: '#fef3c7',
      gravity: -8,
      remainingSec: dur,
      durationSec: dur,
      shape: 'circle',
    });
  }

  update(dtSec: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const item = this.floatingTexts[i]!;
      item.y += item.vy * dtSec;
      item.remainingSec -= dtSec;
      if (item.remainingSec <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    const drag = Math.exp(-3.2 * dtSec);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.vy += p.gravity * dtSec;
      p.vx *= drag;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.remainingSec -= dtSec;
      if (p.remainingSec <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length > 0) {
      ctx.save();
      for (const p of this.particles) {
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

    for (const item of this.floatingTexts) {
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
  }

  get activeCount(): number {
    return this.floatingTexts.length;
  }

  get activeParticleCount(): number {
    return this.particles.length;
  }
}
