/**
 * Floating damage numbers, hit-flash accents, and pickup trail effects.
 * Skeleton in Phase 1; populated in M2 & Phase 3 Juice pass.
 */
export interface FloatingTextEffect {
  x: number;
  y: number;
  text: string;
  color: string;
  remainingSec: number;
}

export class EffectsRenderer {
  private readonly floatingTexts: FloatingTextEffect[] = [];

  clear(): void {
    this.floatingTexts.length = 0;
  }

  get activeCount(): number {
    return this.floatingTexts.length;
  }
}
