import { getAllCanvasAssetUrls } from '@/data';

/**
 * Pure TypeScript Canvas 2D image cache (zero React dependencies).
 * Preloads all hand-drawn arena backdrops and SVG sprites asynchronously,
 * safely degrading to a no-op in headless Node / Vitest environments.
 */
export class AssetManager {
  private readonly cache = new Map<string, HTMLImageElement>();
  private preloaded = false;

  preloadAll(): void {
    if (this.preloaded || typeof Image === 'undefined') {
      return;
    }
    this.preloaded = true;
    for (const url of getAllCanvasAssetUrls()) {
      this.load(url);
    }
  }

  load(url: string): HTMLImageElement | null {
    if (typeof Image === 'undefined') {
      return null;
    }
    const existing = this.cache.get(url);
    if (existing) {
      return existing;
    }
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    this.cache.set(url, img);
    return img;
  }

  /** Returns the loaded image only when ready for safe `ctx.drawImage()` rendering. */
  getReady(url: string): HTMLImageElement | null {
    if (typeof Image === 'undefined') {
      return null;
    }
    const img = this.cache.get(url) ?? this.load(url);
    if (!img || !img.complete || img.naturalWidth <= 0) {
      return null;
    }
    return img;
  }
}
