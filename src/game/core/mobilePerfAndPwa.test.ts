import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ART_ASSETS,
  BGM_TRACKS,
  CORE_SPRITES,
  getAllCanvasAssetUrls,
  getBiomeCanvasAssetUrlSet,
  getBiomeCanvasAssetUrls,
  getBiomeFloorUrl,
  getCoreCanvasAssetUrls,
} from '@/data';
import { AssetManager } from '@/game/render/AssetManager';
import { CanvasRenderer } from '@/game/render/CanvasRenderer';
import { createMemoryStorage } from '@/test/testHelpers';
import { type BgmInputNodes, BgmPlayer, type BgmPlayerHost } from './BgmPlayer';
import {
  createDefaultSaveData,
  getDefaultGraphicsQuality,
  isTouchMobileEnvironment,
  SaveManager,
} from './SaveManager';
import { getDungeonLayout, getKitchenLayout } from './SceneLayout';

interface SwFetchCall {
  readonly url: string;
  readonly cache?: RequestCache;
}

/** Runs public/sw.js in an isolated VM with in-memory CacheStorage + programmable fetch mock. */
function createServiceWorkerHarness(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
) {
  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const swCode = fs.readFileSync(swPath, 'utf-8');

  const cacheBuckets = new Map<string, Map<string, Response>>();
  const openBucket = (name: string) => {
    let store = cacheBuckets.get(name);
    if (!store) {
      store = new Map();
      cacheBuckets.set(name, store);
    }
    return {
      async match(reqOrUrl: string | Request) {
        const key = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        const found = store.get(key);
        return found ? found.clone() : undefined;
      },
      async put(reqOrUrl: string | Request, res: Response) {
        const key = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        store.set(key, res.clone());
      },
      async delete(reqOrUrl: string | Request) {
        const key = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        return store.delete(key);
      },
      async keys() {
        return Array.from(store.keys()).map((url) => ({ url }) as Request);
      },
    };
  };

  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const fetchCalls: SwFetchCall[] = [];

  const scopeOrigin = 'https://chef.example.test';
  const scopeBase = `${scopeOrigin}/chef-knight/`;

  const sandboxSelf = {
    location: new URL(`${scopeBase}sw.js`),
    registration: { scope: scopeBase },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
  };

  const sandbox = {
    self: sandboxSelf,
    caches: {
      open: async (name: string) => openBucket(name),
      keys: async () => Array.from(cacheBuckets.keys()),
      delete: async (name: string) => cacheBuckets.delete(name),
    },
    fetch: (input: string | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.url;
      fetchCalls.push({ url, cache: init?.cache });
      return fetchImpl(url, init);
    },
    URL,
    Response,
    Request,
    Set,
    Map,
    Promise,
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(swCode, sandbox, { filename: 'public/sw.js' });

  async function dispatchMessage(data: Record<string, unknown>): Promise<unknown> {
    const handlers = listeners.get('message') ?? [];
    let reply: unknown = null;
    const waitPromises: Promise<unknown>[] = [];
    const event = {
      data,
      ports: [
        {
          postMessage: (msg: unknown) => {
            reply = msg;
          },
        },
      ],
      waitUntil: (p: Promise<unknown>) => {
        waitPromises.push(p);
      },
    };
    for (const fn of handlers) fn(event);
    await Promise.all(waitPromises);
    return reply;
  }

  function dispatchFetch(request: { url: string; method?: string; mode?: string }): {
    responsePromise: Promise<Response>;
    waitUntilPromises: Promise<unknown>[];
  } {
    const handlers = listeners.get('fetch') ?? [];
    let responsePromise: Promise<Response> | null = null;
    const waitUntilPromises: Promise<unknown>[] = [];
    const event = {
      request: {
        method: request.method ?? 'GET',
        mode: request.mode ?? 'cors',
        url: request.url,
      },
      respondWith: (p: Promise<Response> | Response) => {
        responsePromise = Promise.resolve(p);
      },
      waitUntil: (p: Promise<unknown>) => {
        waitUntilPromises.push(p);
      },
    };
    for (const fn of handlers) fn(event);
    if (!responsePromise) {
      throw new Error(`SW fetch handler did not call respondWith for ${request.url}`);
    }
    return { responsePromise, waitUntilPromises };
  }

  return {
    scopeBase,
    cacheBuckets,
    fetchCalls,
    openBucket,
    dispatchMessage,
    dispatchFetch,
  };
}

describe('Mobile Performance, Memory Hygiene & PWA Weak-Network Guards', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defaults fresh touch/mobile launches to medium graphicsQuality while preserving saved user preferences', () => {
    // Headless desktop environment defaults to 'high'
    expect(isTouchMobileEnvironment()).toBe(false);
    expect(getDefaultGraphicsQuality()).toBe('high');
    expect(createDefaultSaveData().settings.graphicsQuality).toBe('high');

    // Simulate mobile touch browser environment
    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        matchMedia: (query: string) => ({ matches: query === '(pointer: coarse)' }),
      },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: { maxTouchPoints: 5 },
    });

    try {
      expect(isTouchMobileEnvironment()).toBe(true);
      expect(getDefaultGraphicsQuality()).toBe('medium');

      const storage = createMemoryStorage();
      const sm = new SaveManager('test_mobile_gfx_default', storage);

      // 1) Fresh launch on touch device gets 'medium'
      const fresh = sm.load();
      expect(sm.getLastLoadOutcome()).toBe('fresh');
      expect(fresh.settings.graphicsQuality).toBe('medium');

      // 2) User manually selects 'high' and saves -> subsequent load preserves 'high'
      fresh.settings.graphicsQuality = 'high';
      sm.save(fresh);
      const reloadedHigh = sm.load();
      expect(reloadedHigh.settings.graphicsQuality).toBe('high');

      // 3) User manually selects 'low' and saves -> subsequent load preserves 'low'
      reloadedHigh.settings.graphicsQuality = 'low';
      sm.save(reloadedHigh);
      expect(sm.load().settings.graphicsQuality).toBe('low');
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          writable: true,
          value: prevWindow,
        });
      }
      if (prevNavigator === undefined) {
        delete (globalThis as { navigator?: unknown }).navigator;
      } else {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          writable: true,
          value: prevNavigator,
        });
      }
    }
  });

  it('prevents iOS 30Hz Low Power Mode false downscaling, recovers on 30Hz lag spikes, and enforces resolution-change cooldown', () => {
    const renderer = new CanvasRenderer();
    renderer.setGraphicsQuality('high');

    // 1) Boot directly into rock-steady 30Hz Low Power Mode (~33.33ms/frame for 6 seconds)
    for (let i = 0; i < 180; i += 1) {
      renderer.recordFrameTimeMs(33.33 + (i % 2 === 0 ? 0.2 : -0.2));
    }
    expect(renderer.getDetectedRefreshHz()).toBe(30);
    expect(renderer.getTargetFrameMs()).toBeCloseTo(1000 / 30, 1);
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);

    // 2) Genuine lag on 30Hz display (~52ms/frame > 33.33 * 1.38 = 46ms) DOES downscale
    for (let i = 0; i < 90; i += 1) {
      renderer.recordFrameTimeMs(52);
    }
    const afterLagScale = renderer.getDynamicResolutionScale();
    expect(afterLagScale).toBeLessThan(1.0);

    // 3) Cooldown prevents immediate bounce back within <5s even if 30Hz recovers immediately
    for (let i = 0; i < 120; i += 1) {
      // 120 * 33.33ms = 4.0s (< 5.0s cooldown)
      renderer.recordFrameTimeMs(33.33);
    }
    expect(renderer.getDynamicResolutionScale()).toBe(afterLagScale);

    // 4) Sustained steady 30Hz past the 5s cooldown restores resolution cleanly back to 1.0
    for (let i = 0; i < 360; i += 1) {
      renderer.recordFrameTimeMs(33.33);
    }
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);

    // 5) Leaving Low Power Mode (steady 60Hz = 16.67ms) flips refresh detector back to 60Hz cleanly
    for (let i = 0; i < 20; i += 1) {
      renderer.recordFrameTimeMs(16.67);
    }
    expect(renderer.getDetectedRefreshHz()).toBe(60);
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);

    // 6) Toggling Low Power Mode ON mid-session after 60Hz play locks to 30Hz before 2s downscale fires
    for (let i = 0; i < 120; i += 1) {
      renderer.recordFrameTimeMs(33.33);
    }
    expect(renderer.getDetectedRefreshHz()).toBe(30);
    expect(renderer.getDynamicResolutionScale()).toBe(1.0);
  });

  it('draws floor/kitchen backdrops directly without allocating 35MB offscreen backdrop canvases across DPR 1.45', () => {
    const createdCanvases: Array<{ width: number; height: number }> = [];
    const prevDocument = globalThis.document;
    const mockGrad = { addColorStop: vi.fn() };
    const mockCtx = {
      createLinearGradient: vi.fn(() => mockGrad),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: '',
    };

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: vi.fn(() => {
          const canvas = {
            width: 0,
            height: 0,
            getContext: () => mockCtx,
          };
          createdCanvases.push(canvas);
          return canvas;
        }),
      },
    });

    try {
      const renderer = new CanvasRenderer();
      const fakeBmp = { width: 1840, height: 1200, close: vi.fn() } as unknown as ImageBitmap;
      const dungeonUrl = getBiomeFloorUrl('starlight_royal_kitchen');
      renderer.assets.prioritizeBiome('starlight_royal_kitchen');
      renderer.assets.registerDecodedBitmap(dungeonUrl, fakeBmp);
      renderer.assets.registerDecodedBitmap(ART_ASSETS.kitchenBg, fakeBmp);

      const drawFloor = (
        renderer as unknown as {
          dpr: number;
          drawFloorAndWalls: (ctx: unknown, layout: unknown) => void;
        }
      ).drawFloorAndWalls.bind(renderer);

      // Crossing DPR 1.45 threshold in Starlight dungeon (1840x1200) creates ZERO offscreen canvases
      (renderer as unknown as { dpr: number }).dpr = 1.2;
      drawFloor(mockCtx, getDungeonLayout('starlight_royal_kitchen', 1));
      (renderer as unknown as { dpr: number }).dpr = 1.8;
      drawFloor(mockCtx, getDungeonLayout('starlight_royal_kitchen', 1));
      expect(createdCanvases).toHaveLength(0);

      // Kitchen only allocates a single cached 1x46px AO gradient strip across DPR changes
      drawFloor(mockCtx, getKitchenLayout());
      (renderer as unknown as { dpr: number }).dpr = 1.1;
      drawFloor(mockCtx, getKitchenLayout());
      expect(createdCanvases).toHaveLength(1);
      expect(createdCanvases[0]).toMatchObject({ width: 1, height: 46 });
    } finally {
      if (prevDocument === undefined) {
        delete (globalThis as { document?: unknown }).document;
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          writable: true,
          value: prevDocument,
        });
      }
    }
  });

  it('memoizes canvas asset URL lists, releases HTMLImages once ImageBitmap decodes, and evicts non-resident HTMLImages on biome switch', () => {
    // 1) Memoization returns identical references
    expect(getCoreCanvasAssetUrls()).toBe(getCoreCanvasAssetUrls());
    expect(getAllCanvasAssetUrls()).toBe(getAllCanvasAssetUrls());
    expect(getBiomeCanvasAssetUrls('fungal_foyer')).toBe(getBiomeCanvasAssetUrls('fungal_foyer'));
    expect(getBiomeCanvasAssetUrlSet('fungal_foyer')).toBe(
      getBiomeCanvasAssetUrlSet('fungal_foyer'),
    );

    // 2) AssetManager releases HTMLImage on bitmap decode and evicts non-resident HTMLImages
    const prevImage = globalThis.Image;
    class MockImage {
      src = '';
      decoding = '';
      complete = false;
      naturalWidth = 0;
      naturalHeight = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      removeAttribute = vi.fn(() => {
        this.src = '';
      });
    }
    Object.defineProperty(globalThis, 'Image', {
      configurable: true,
      writable: true,
      value: MockImage,
    });

    try {
      const assets = new AssetManager();
      const coreUrl = CORE_SPRITES.chefKnight;
      const b1Url = getBiomeFloorUrl('fungal_foyer');
      const b2Url = getBiomeFloorUrl('seafood_sewers');

      assets.prioritizeBiome('fungal_foyer');
      assets.load(coreUrl);
      assets.load(b1Url);
      expect(assets.hasHtmlImage(coreUrl)).toBe(true);
      expect(assets.hasHtmlImage(b1Url)).toBe(true);

      // Decoding coreUrl into an ImageBitmap immediately drops its HTMLImageElement (no double copy)
      const coreBmp = { width: 64, height: 64, close: vi.fn() } as unknown as ImageBitmap;
      expect(assets.registerDecodedBitmap(coreUrl, coreBmp)).toBe(true);
      expect(assets.hasBitmap(coreUrl)).toBe(true);
      expect(assets.hasHtmlImage(coreUrl)).toBe(false);

      // Switching through 2 more biomes evicts fungal_foyer's retained HTMLImageElement as well
      assets.prioritizeBiome('seafood_sewers');
      assets.load(b2Url);
      expect(assets.hasHtmlImage(b1Url)).toBe(true); // still in 2-biome LRU window
      assets.prioritizeBiome('juicy_jungle');
      expect(assets.hasHtmlImage(b1Url)).toBe(false);
      expect(assets.hasBitmap(coreUrl)).toBe(true);

      assets.disposeBitmaps();
      expect(assets.getBitmapCacheSize()).toBe(0);
      expect(assets.getImageCacheSize()).toBe(0);
    } finally {
      if (prevImage === undefined) {
        delete (globalThis as { Image?: unknown }).Image;
      } else {
        Object.defineProperty(globalThis, 'Image', {
          configurable: true,
          writable: true,
          value: prevImage,
        });
      }
    }
  });

  it('evicts Kitchen PCM in dungeon, defers Boss BGM until Layer 4 preload, and evicts Boss/Urgent upon returning to Kitchen', () => {
    const makeParam = (initial = 1) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      setValueCurveAtTime: vi.fn(),
    });
    const mockNodes: BgmInputNodes = {
      bgmBus: { gain: makeParam(1), connect: vi.fn(), disconnect: vi.fn() } as unknown as GainNode,
      bgmBreathGain: {
        gain: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode,
      bgmSceneGain: {
        gain: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode,
      bgmRoomHighpass: {
        frequency: makeParam(20),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as BiquadFilterNode,
      bgmFocusFilter: {
        frequency: makeParam(20000),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as BiquadFilterNode,
      bgmFocusGain: {
        gain: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode,
      bgmDuckGain: {
        gain: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode,
      bgmReverbSendGain: {
        gain: makeParam(0.03),
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode,
    };

    const fetchedUrls: string[] = [];
    const prevFetch = globalThis.fetch;
    const prevWindow = globalThis.window;
    globalThis.fetch = vi.fn((url: string | URL | Request) => {
      fetchedUrls.push(String(url));
      return Promise.resolve(new Response(new Uint8Array(8), { status: 200 }));
    }) as unknown as typeof fetch;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
    });

    const mockCtx = {
      state: 'running' as AudioContextState,
      currentTime: 5,
      destination: {},
      createGain: vi.fn(() => ({ gain: makeParam(1), connect: vi.fn(), disconnect: vi.fn() })),
      createBiquadFilter: vi.fn(() => ({
        type: 'lowpass',
        frequency: makeParam(20000),
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
      createBufferSource: vi.fn(() => ({
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      })),
      decodeAudioData: vi.fn(() => Promise.resolve(null)),
    } as unknown as AudioContext;

    const host: BgmPlayerHost = {
      getContext: () => mockCtx,
      getBgmInputNodes: () => mockNodes,
      getNoiseBuffer: () => null,
      playTone: vi.fn(),
      playNoiseBurst: vi.fn(),
      isPlaybackEnabled: () => true,
      isAudible: () => true,
    };

    const makeRealDurBuf = (duration: number) =>
      ({
        duration,
        numberOfChannels: 2,
        sampleRate: 44100,
        getChannelData: () => new Float32Array(256),
      }) as unknown as AudioBuffer;

    const player = new BgmPlayer(host);
    try {
      // Seed realistic track durations
      player.storeDecodedBgmBuffer('kitchen', makeRealDurBuf(BGM_TRACKS.kitchen.loopDurationSec));
      player.storeDecodedBgmBuffer('fungal', makeRealDurBuf(BGM_TRACKS.fungal.loopDurationSec));
      player.storeDecodedBgmBuffer('urgent', makeRealDurBuf(BGM_TRACKS.urgent.loopDurationSec));

      // Entering Dungeon Layer 1: evicts ~96s kitchen PCM and does NOT eagerly fetch boss BGM
      player.setSceneMusic('dungeon', 'fungal_foyer');
      expect(player.getDecodedBgmKeys()).toContain('fungal');
      expect(player.getDecodedBgmKeys()).toContain('urgent');
      expect(player.getDecodedBgmKeys()).not.toContain('kitchen');
      expect(player.getDecodedBgmKeys()).not.toContain('boss');
      expect(fetchedUrls.some((u) => u.includes('bgm_boss'))).toBe(false);
      expect(player.getDecodedBgmTotalDurationSec()).toBeLessThan(100);

      // Entering Layer 4 explicitly triggers on-demand Boss BGM preload
      player.preloadBossBgm();
      expect(fetchedUrls.some((u) => u.includes('bgm_boss'))).toBe(true);
      player.storeDecodedBgmBuffer('boss', makeRealDurBuf(BGM_TRACKS.boss.loopDurationSec));
      expect(player.getDecodedBgmKeys()).toContain('boss');

      // Returning to Kitchen evicts boss (~62s) & urgent (~13s) and triggers on-demand kitchen decode
      player.setSceneMusic('kitchen', 'fungal_foyer');
      expect(player.getDecodedBgmKeys()).not.toContain('boss');
      expect(player.getDecodedBgmKeys()).not.toContain('urgent');
      expect(fetchedUrls.some((u) => u.includes('bgm_kitchen'))).toBe(true);
    } finally {
      player.dispose();
      globalThis.fetch = prevFetch;
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          writable: true,
          value: prevWindow,
        });
      }
    }
  });

  it('enforces SW 3.5s navigation timeout fallback, missing-baseline media revalidation/orphan cleanup, no redundant HTML reloads, and skips debug-tools prefetch', async () => {
    vi.useFakeTimers();

    // 1) Navigation timeout fallback on hanging weak network
    const slowNav: { resolve: ((res: Response) => void) | null } = { resolve: null };
    const sw = createServiceWorkerHarness(async (url) => {
      if (url === 'https://chef.example.test/chef-knight/') {
        return new Promise<Response>((resolve) => {
          slowNav.resolve = resolve;
        });
      }
      if (url.includes('fail_sprite')) {
        throw new Error('offline');
      }
      return new Response(`fresh:${url}`, { status: 200 });
    });

    const shellBucket = sw.openBucket('chef-knight-shell-v1');
    await shellBucket.put(
      `${sw.scopeBase}`,
      new Response('<html>cached-shell</html>', { status: 200 }),
    );

    const { responsePromise } = sw.dispatchFetch({
      url: `${sw.scopeBase}`,
      mode: 'navigate',
    });

    // Advance past 3.5s timeout -> immediately falls back to cached shell instead of hanging forever
    await vi.advanceTimersByTimeAsync(3600);
    const navRes = await responsePromise;
    expect(await navRes.text()).toBe('<html>cached-shell</html>');

    // Resolve slow background fetch cleanly so no dangling promise remains
    slowNav.resolve?.(new Response('<html>updated-shell</html>', { status: 200 }));
    await Promise.resolve();

    // 2) Missing baseline (!hasPrevBaseline) with pre-existing cached media:
    //    - Already-cached sprite ('assets/sprites/kept.webp') gets revalidated with cache:'reload'
    //    - Orphaned sprite ('assets/sprites/orphan.webp') gets deleted
    //    - Uncached sprite ('assets/sprites/uncached.webp') is NOT eagerly downloaded
    //    - debug-tools chunk is NEVER prefetched
    const mediaBucket = sw.openBucket('chef-knight-media-v1');
    await mediaBucket.put(
      `${sw.scopeBase}assets/sprites/kept.webp`,
      new Response('stale-kept', { status: 200 }),
    );
    await mediaBucket.put(
      `${sw.scopeBase}assets/sprites/orphan.webp`,
      new Response('stale-orphan', { status: 200 }),
    );

    // Switch fetch mock to fast responses for SYNC_DELTA checks
    vi.useRealTimers();
    const sw2 = createServiceWorkerHarness(async (url) => {
      if (url === `${sw2.scopeBase}`) {
        return new Response('<html><script src="./assets/index-aaa11111.js"></script></html>', {
          status: 200,
        });
      }
      if (url.includes('fail_sprite')) {
        throw new Error('offline');
      }
      return new Response(`fresh:${url}`, { status: 200 });
    });
    const media2 = sw2.openBucket('chef-knight-media-v1');
    await media2.put(
      `${sw2.scopeBase}assets/sprites/kept.webp`,
      new Response('stale-kept', { status: 200 }),
    );
    await media2.put(
      `${sw2.scopeBase}assets/sprites/orphan.webp`,
      new Response('stale-orphan', { status: 200 }),
    );

    const manifestV1 = {
      buildId: 'build-v1',
      chunks: [
        'assets/index-aaa11111.js',
        'assets/debug-tools-ddd11111.js',
        'assets/debug-tools-ddd22222.css',
      ],
      assetHashes: {
        'assets/sprites/kept.webp': '11111111',
        'assets/sprites/uncached.webp': '22222222',
      },
    };
    const reply1 = await sw2.dispatchMessage({ type: 'SYNC_DELTA', version: manifestV1 });
    expect(reply1).toEqual({ ok: true });

    // Orphan deleted, cached sprite revalidated with cache:'reload', uncached NOT fetched, debug-tools NOT fetched
    expect(await media2.match(`${sw2.scopeBase}assets/sprites/orphan.webp`)).toBeUndefined();
    expect(await (await media2.match(`${sw2.scopeBase}assets/sprites/kept.webp`))?.text()).toBe(
      `fresh:${sw2.scopeBase}assets/sprites/kept.webp`,
    );
    expect(
      sw2.fetchCalls.some(
        (c) => c.url.endsWith('assets/sprites/kept.webp') && c.cache === 'reload',
      ),
    ).toBe(true);
    expect(sw2.fetchCalls.some((c) => c.url.endsWith('assets/sprites/uncached.webp'))).toBe(false);
    expect(sw2.fetchCalls.some((c) => c.url.includes('debug-tools-'))).toBe(false);
    expect(
      await sw2
        .openBucket('chef-knight-chunks-v1')
        .match(`${sw2.scopeBase}assets/index-aaa11111.js`),
    ).toBeDefined();

    // 3) Routine re-poll with UNCHANGED buildId must NOT force cache:'reload' fetch on index.html
    sw2.fetchCalls.length = 0;
    await sw2.dispatchMessage({ type: 'SYNC_DELTA', version: manifestV1 });
    expect(sw2.fetchCalls.some((c) => c.url === `${sw2.scopeBase}` && c.cache === 'reload')).toBe(
      false,
    );
    expect(sw2.fetchCalls).toHaveLength(0);

    // 4) Incremental delta update (build-v2): ONLY changed hash re-fetches, unchanged stays untouched,
    //    and failed refresh retains old hash so it retries on next sync
    const manifestV2 = {
      buildId: 'build-v2',
      chunks: ['assets/index-bbb22222.js'],
      assetHashes: {
        'assets/sprites/kept.webp': '11111111', // unchanged!
        'assets/sprites/uncached.webp': '99999999', // changed!
      },
    };
    sw2.fetchCalls.length = 0;
    await sw2.dispatchMessage({ type: 'SYNC_DELTA', version: manifestV2 });
    expect(sw2.fetchCalls.some((c) => c.url === `${sw2.scopeBase}` && c.cache === 'reload')).toBe(
      true,
    );
    expect(sw2.fetchCalls.some((c) => c.url.endsWith('assets/sprites/kept.webp'))).toBe(false);
    expect(
      sw2.fetchCalls.some(
        (c) => c.url.endsWith('assets/sprites/uncached.webp') && c.cache === 'reload',
      ),
    ).toBe(true);
  });
});
