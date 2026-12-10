/**
 * Offscreen Canvas gradient sprite cache (zero React dependencies).
 * Pre-renders reusable radial & linear gradient stamps once per palette key so hot
 * trap/boss/telegraph render loops reuse GPU textures via `ctx.globalAlpha` + `drawImage`
 * instead of allocating `CanvasGradient` objects and `rgba(...)` strings every frame.
 */

export type GradientStop = readonly [offset: number, color: string];

const RADIAL_SIZE = 128;
const BAND_W = 128;
const BAND_H = 64;
const VIGNETTE_W = 256;
const VIGNETTE_H = 144;

const radialCache = new Map<string, HTMLCanvasElement>();
const linearCache = new Map<string, HTMLCanvasElement>();
const vignetteCache = new Map<string, HTMLCanvasElement>();

let reducedMotionMql: MediaQueryList | null | undefined;

/**
 * Zero-GC check for the user's `prefers-reduced-motion: reduce` preference.
 * Caches the live `MediaQueryList` once after first call.
 */
export function prefersReducedMotion(): boolean {
  if (reducedMotionMql === undefined) {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
      } catch {
        reducedMotionMql = null;
      }
    } else {
      reducedMotionMql = null;
    }
  }
  return Boolean(reducedMotionMql?.matches);
}

function getRadialSprite(key: string, stops: readonly GradientStop[]): HTMLCanvasElement | null {
  const existing = radialCache.get(key);
  if (existing) {
    return existing;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = RADIAL_SIZE;
  canvas.height = RADIAL_SIZE;
  const gctx = canvas.getContext('2d');
  if (!gctx) {
    return null;
  }
  const half = RADIAL_SIZE / 2;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, RADIAL_SIZE, RADIAL_SIZE);
  radialCache.set(key, canvas);
  return canvas;
}

function getLinearBandSprite(
  key: string,
  orientation: 'horizontal' | 'vertical',
  stops: readonly GradientStop[],
): HTMLCanvasElement | null {
  const cacheKey = `${orientation}:${key}`;
  const existing = linearCache.get(cacheKey);
  if (existing) {
    return existing;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = orientation === 'horizontal' ? BAND_W : BAND_H;
  canvas.height = orientation === 'horizontal' ? BAND_H : BAND_W;
  const gctx = canvas.getContext('2d');
  if (!gctx) {
    return null;
  }
  const grad =
    orientation === 'horizontal'
      ? gctx.createLinearGradient(0, 0, canvas.width, 0)
      : gctx.createLinearGradient(0, 0, 0, canvas.height);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, canvas.width, canvas.height);
  linearCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Stamps a cached radial gradient centered at (x, y) with radius `radius` and opacity `alpha`.
 * Zero per-frame CanvasGradient or string allocation after first use.
 */
export function drawCachedRadialGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  key: string,
  stops: readonly GradientStop[],
  alpha: number = 1,
): void {
  if (radius <= 0.5 || alpha <= 0.005) return;
  const sprite = getRadialSprite(key, stops);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

/**
 * Stamps a cached radial gradient stretched into an ellipse centered at (x, y) with radii (rx, ry).
 */
export function drawCachedEllipticalGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  key: string,
  stops: readonly GradientStop[],
  alpha: number = 1,
): void {
  if (rx <= 0.5 || ry <= 0.5 || alpha <= 0.005) return;
  const sprite = getRadialSprite(key, stops);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prevAlpha;
}

/**
 * Stamps a cached linear gradient band into the rect (x, y, width, height) with opacity `alpha`.
 */
export function drawCachedLinearBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  orientation: 'horizontal' | 'vertical',
  key: string,
  stops: readonly GradientStop[],
  alpha: number = 1,
): void {
  if (width <= 0.5 || height <= 0.5 || alpha <= 0.005) return;
  const sprite = getLinearBandSprite(key, orientation, stops);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x, y, width, height);
  ctx.globalAlpha = prevAlpha;
}

function getVignetteSprite(key: string, stops: readonly GradientStop[]): HTMLCanvasElement | null {
  const existing = vignetteCache.get(key);
  if (existing) {
    return existing;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = VIGNETTE_W;
  canvas.height = VIGNETTE_H;
  const gctx = canvas.getContext('2d');
  if (!gctx) {
    return null;
  }
  const cx = VIGNETTE_W * 0.5;
  const cy = VIGNETTE_H * 0.5;
  const outerR = Math.hypot(cx, cy);
  const grad = gctx.createRadialGradient(cx, cy, outerR * 0.36, cx, cy, outerR);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, VIGNETTE_W, VIGNETTE_H);
  vignetteCache.set(key, canvas);
  return canvas;
}

/**
 * Stamps a cached offscreen radial edge vignette into (x, y, width, height) with opacity `alpha`.
 * Zero per-frame CanvasGradient allocations after first draw for each palette key.
 */
export function drawCachedVignette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  key: string,
  stops: readonly GradientStop[],
  alpha: number = 1,
): void {
  if (width <= 0.5 || height <= 0.5 || alpha <= 0.005) return;
  const sprite = getVignetteSprite(key, stops);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x, y, width, height);
  ctx.globalAlpha = prevAlpha;
}

/** Clears cached offscreen gradient canvases (useful for tests or teardown). */
export function clearGradientSpriteCache(): void {
  radialCache.clear();
  linearCache.clear();
  vignetteCache.clear();
}
