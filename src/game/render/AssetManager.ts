import { getAllCanvasAssetUrls } from '@/data';

export type ReadyCanvasImage = HTMLImageElement | ImageBitmap;

/**
 * Pure TypeScript Canvas 2D image cache (zero React dependencies).
 * Preloads all hand-drawn arena backdrops and sprites asynchronously,
 * upgrades loaded images to GPU-ready ImageBitmaps via `createImageBitmap()`
 * to eliminate first-frame upload jank, provides cached offscreen white silhouette
 * canvases for crisp hit-flashes, and safely degrades in headless Node / Vitest.
 */
export class AssetManager {
  private readonly cache = new Map<string, HTMLImageElement>();
  private readonly bitmapCache = new Map<string, ImageBitmap>();
  private readonly bitmapPending = new Set<string>();
  private readonly decodeQueue: Array<{ url: string; img: HTMLImageElement }> = [];
  private readonly preloadQueue: string[] = [];
  private activeLoads = 0;
  private activeDecodes = 0;
  private static readonly MAX_CONCURRENT_LOADS = 12;
  private static readonly MAX_CONCURRENT_DECODES = 6;
  private readonly silhouetteCache = new Map<string, HTMLCanvasElement>();
  private preloaded = false;

  preloadAll(): void {
    if (this.preloaded || typeof Image === 'undefined') {
      return;
    }
    this.preloaded = true;
    for (const url of getAllCanvasAssetUrls()) {
      if (!this.cache.has(url)) {
        this.preloadQueue.push(url);
      }
    }
    this.pumpPreloadQueue();
  }

  private pumpPreloadQueue(): void {
    while (
      this.activeLoads < AssetManager.MAX_CONCURRENT_LOADS &&
      this.preloadQueue.length > 0
    ) {
      const nextUrl = this.preloadQueue.shift()!;
      if (this.cache.has(nextUrl)) {
        continue;
      }
      this.load(nextUrl);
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
    let settled = false;
    const onDone = () => {
      if (settled) return;
      settled = true;
      this.activeLoads = Math.max(0, this.activeLoads - 1);
      this.pumpPreloadQueue();
    };
    img.onload = () => {
      onDone();
      this.scheduleBitmapDecode(url, img);
    };
    img.onerror = () => {
      onDone();
    };
    this.activeLoads += 1;
    img.src = url;
    this.cache.set(url, img);
    if (img.complete && img.naturalWidth > 0) {
      onDone();
      this.scheduleBitmapDecode(url, img);
    }
    return img;
  }

  /** Returns the decoded ImageBitmap if ready, or the loaded HTMLImageElement for safe `drawImage()`. */
  getReady(url: string): ReadyCanvasImage | null {
    const bmp = this.bitmapCache.get(url);
    if (bmp && bmp.width > 0) {
      return bmp;
    }
    if (typeof Image === 'undefined') {
      return null;
    }
    const img = this.cache.get(url) ?? this.load(url);
    if (!img || !img.complete || img.naturalWidth <= 0) {
      return null;
    }
    this.scheduleBitmapDecode(url, img);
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
    const src = this.getReady(url);
    if (!src) {
      return null;
    }
    const w = 'naturalWidth' in src ? src.naturalWidth : src.width;
    const h = 'naturalHeight' in src ? src.naturalHeight : src.height;
    if (w <= 0 || h <= 0) {
      return null;
    }
    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const octx = offscreen.getContext('2d');
      if (!octx) {
        return null;
      }
      octx.clearRect(0, 0, w, h);
      octx.drawImage(src, 0, 0);
      octx.globalCompositeOperation = 'source-in';
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, w, h);
      octx.globalCompositeOperation = 'source-over';
      this.silhouetteCache.set(url, offscreen);
      return offscreen;
    } catch {
      return null;
    }
  }

  disposeBitmaps(): void {
    for (const bmp of this.bitmapCache.values()) {
      try {
        bmp.close();
      } catch {
        // Ignore already-closed bitmap
      }
    }
    this.bitmapCache.clear();
    this.bitmapPending.clear();
    this.decodeQueue.length = 0;
  }

  private scheduleBitmapDecode(url: string, img: HTMLImageElement): void {
    if (
      this.bitmapCache.has(url) ||
      this.bitmapPending.has(url) ||
      typeof createImageBitmap !== 'function' ||
      img.naturalWidth <= 0
    ) {
      return;
    }
    this.bitmapPending.add(url);
    this.decodeQueue.push({ url, img });
    this.pumpDecodeQueue();
  }

  private pumpDecodeQueue(): void {
    while (
      this.activeDecodes < AssetManager.MAX_CONCURRENT_DECODES &&
      this.decodeQueue.length > 0
    ) {
      const next = this.decodeQueue.shift()!;
      this.activeDecodes += 1;
      void createImageBitmap(next.img)
        .then((bmp) => {
          this.bitmapPending.delete(next.url);
          this.bitmapCache.set(next.url, bmp);
        })
        .catch(() => {
          this.bitmapPending.delete(next.url);
        })
        .finally(() => {
          this.activeDecodes -= 1;
          this.pumpDecodeQueue();
        });
    }
  }
}
