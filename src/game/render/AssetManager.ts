import {
  type BiomeId,
  getAllCanvasAssetUrls,
  getBiomeCanvasAssetUrls,
  getCoreCanvasAssetUrls,
} from '@/data';

export type ReadyCanvasImage = HTMLImageElement | ImageBitmap;

type IdleCallbackHandle = number;
interface WindowWithIdle {
  requestIdleCallback?: (cb: () => void, options?: { timeout?: number }) => IdleCallbackHandle;
  cancelIdleCallback?: (handle: IdleCallbackHandle) => void;
}

/**
 * Pure TypeScript Canvas 2D image cache (zero React dependencies).
 * Implements tiered on-demand preloading:
 * - Tier 1 (boot): Core kitchen/hero/UI assets + currently selected biome only.
 * - Tier 2 (idle): Remaining unlocked biomes warmed lazily via requestIdleCallback.
 * - Biome switch: Prioritizes target biome and evicts offscreen white-silhouette canvases
 *   for non-active biomes to keep mobile Safari memory pressure low.
 * Safely degrades in headless Node / Vitest.
 */
export class AssetManager {
  private readonly cache = new Map<string, HTMLImageElement>();
  private readonly bitmapCache = new Map<string, ImageBitmap>();
  private readonly bitmapPending = new Set<string>();
  private readonly decodeQueue: Array<{ url: string; img: HTMLImageElement }> = [];
  private readonly preloadQueue: string[] = [];
  private readonly queuedUrls = new Set<string>();
  private readonly warmedBiomes = new Set<BiomeId>();
  private readonly coreUrlSet = new Set<string>();
  private activeBiomeId: BiomeId | null = null;
  private activeLoads = 0;
  private activeDecodes = 0;
  private static readonly MAX_CONCURRENT_LOADS = 12;
  private static readonly MAX_CONCURRENT_DECODES = 6;
  private readonly silhouetteCache = new Map<string, HTMLCanvasElement>();
  private corePreloaded = false;
  private idleWarmQueue: BiomeId[] = [];
  private idleHandle: IdleCallbackHandle | null = null;
  private idleTimeoutHandle: ReturnType<typeof setTimeout> | null = null;

  /**
   * Tiered boot preload: loads core kitchen/shared assets + active biome immediately,
   * and idle-warms other unlocked biomes in background batches.
   */
  preloadCoreAndBiome(activeBiomeId: BiomeId, unlockedBiomes: readonly BiomeId[] = []): void {
    if (typeof Image === 'undefined') {
      return;
    }
    if (!this.corePreloaded) {
      this.corePreloaded = true;
      const coreUrls = getCoreCanvasAssetUrls();
      for (const url of coreUrls) {
        this.coreUrlSet.add(url);
      }
      this.enqueueUrls(coreUrls, false);
    }

    this.prioritizeBiome(activeBiomeId);

    for (const biomeId of unlockedBiomes) {
      if (
        biomeId !== activeBiomeId &&
        !this.warmedBiomes.has(biomeId) &&
        !this.idleWarmQueue.includes(biomeId)
      ) {
        this.idleWarmQueue.push(biomeId);
      }
    }
    this.scheduleIdleBiomeWarm();
  }

  /**
   * Prioritizes a biome's assets at the front of the preload queue and evicts
   * offscreen white-silhouette canvases belonging to non-active biomes.
   */
  prioritizeBiome(biomeId: BiomeId): void {
    const prevBiome = this.activeBiomeId;
    this.activeBiomeId = biomeId;
    const biomeUrls = getBiomeCanvasAssetUrls(biomeId);

    if (prevBiome && prevBiome !== biomeId && this.silhouetteCache.size > 0) {
      const keepSet = new Set<string>(this.coreUrlSet);
      for (const u of biomeUrls) {
        keepSet.add(u);
      }
      for (const key of Array.from(this.silhouetteCache.keys())) {
        if (!keepSet.has(key)) {
          this.silhouetteCache.delete(key);
        }
      }
    }

    if (typeof Image === 'undefined') {
      return;
    }
    this.warmedBiomes.add(biomeId);
    this.enqueueUrls(biomeUrls, true);
  }

  /** Legacy full-preload entry point (used by tests or explicit eager warm). */
  preloadAll(): void {
    if (typeof Image === 'undefined') {
      return;
    }
    if (!this.corePreloaded) {
      this.corePreloaded = true;
      for (const url of getCoreCanvasAssetUrls()) {
        this.coreUrlSet.add(url);
      }
    }
    this.enqueueUrls(getAllCanvasAssetUrls(), false);
  }

  private enqueueUrls(urls: readonly string[], front: boolean): void {
    if (front) {
      for (let i = urls.length - 1; i >= 0; i -= 1) {
        const url = urls[i]!;
        if (!this.cache.has(url) && !this.queuedUrls.has(url)) {
          this.queuedUrls.add(url);
          this.preloadQueue.unshift(url);
        }
      }
    } else {
      for (const url of urls) {
        if (!this.cache.has(url) && !this.queuedUrls.has(url)) {
          this.queuedUrls.add(url);
          this.preloadQueue.push(url);
        }
      }
    }
    this.pumpPreloadQueue();
  }

  private scheduleIdleBiomeWarm(): void {
    if (
      this.idleWarmQueue.length === 0 ||
      this.idleHandle !== null ||
      this.idleTimeoutHandle !== null ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const runNextBatch = () => {
      this.idleHandle = null;
      this.idleTimeoutHandle = null;
      const nextBiome = this.idleWarmQueue.shift();
      if (nextBiome && !this.warmedBiomes.has(nextBiome)) {
        this.warmedBiomes.add(nextBiome);
        this.enqueueUrls(getBiomeCanvasAssetUrls(nextBiome), false);
      }
      if (this.idleWarmQueue.length > 0) {
        this.scheduleIdleBiomeWarm();
      }
    };

    const win = window as unknown as WindowWithIdle;
    if (typeof win.requestIdleCallback === 'function') {
      this.idleHandle = win.requestIdleCallback(runNextBatch, { timeout: 2500 });
    } else {
      this.idleTimeoutHandle = setTimeout(runNextBatch, 650);
    }
  }

  private pumpPreloadQueue(): void {
    while (this.activeLoads < AssetManager.MAX_CONCURRENT_LOADS && this.preloadQueue.length > 0) {
      const nextUrl = this.preloadQueue.shift()!;
      this.queuedUrls.delete(nextUrl);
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

  /** Returns current count of cached offscreen silhouette canvases (for telemetry/tests). */
  getSilhouetteCacheSize(): number {
    return this.silhouetteCache.size;
  }

  disposeBitmaps(): void {
    if (typeof window !== 'undefined' && this.idleHandle !== null) {
      const win = window as unknown as WindowWithIdle;
      win.cancelIdleCallback?.(this.idleHandle);
      this.idleHandle = null;
    }
    if (this.idleTimeoutHandle !== null) {
      clearTimeout(this.idleTimeoutHandle);
      this.idleTimeoutHandle = null;
    }
    this.idleWarmQueue.length = 0;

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
    this.silhouetteCache.clear();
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
