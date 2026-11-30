/**
 * Floating damage numbers and loot pickup text effects rendered in world space.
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

const MAX_FLOATING_TEXTS = 64;

export class EffectsRenderer {
  private readonly floatingTexts: FloatingTextEffect[] = [];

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

  update(dtSec: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
      const item = this.floatingTexts[i]!;
      item.y += item.vy * dtSec;
      item.remainingSec -= dtSec;
      if (item.remainingSec <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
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
  }

  get activeCount(): number {
    return this.floatingTexts.length;
  }
}
