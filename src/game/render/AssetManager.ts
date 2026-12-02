import { getAllCanvasAssetUrls } from '@/data';

/**
 * Pure TypeScript Canvas 2D image cache (zero React dependencies).
 * Preloads all hand-drawn arena backdrops and sprites asynchronously,
 * provides cached offscreen white silhouette canvases for crisp hit-flashes,
 * and safely degrades to a no-op in headless Node / Vitest environments.
 */
export class AssetManager {
  private readonly cache = new Map<string, HTMLImageElement>();
  private readonly silhouetteCache = new Map<string, HTMLCanvasElement>();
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

  /**
   * Lazily generates and caches a pure-white alpha-masked silhouette canvas
   * matching the exact sprite contour for studio-grade hit-flash overlays.
   */
  getWhiteSilhouette(url: string): HTMLCanvasElement | null {
    const cached = this.silhouetteCache.get(url);
    if (cached) {
      return cached;
    }
    if (typeof document === 'undefined') {
      return null;
    }
    const img = this.getReady(url);
    if (!img) {
      return null;
    }
    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = img.naturalWidth;
      offscreen.height = img.naturalHeight;
      const octx = offscreen.getContext('2d');
      if (!octx) {
        return null;
      }
      octx.clearRect(0, 0, offscreen.width, offscreen.height);
      octx.drawImage(img, 0, 0);
      octx.globalCompositeOperation = 'source-in';
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, offscreen.width, offscreen.height);
      octx.globalCompositeOperation = 'source-over';
      this.silhouetteCache.set(url, offscreen);
      return offscreen;
    } catch {
      return null;
    }
  }
}
