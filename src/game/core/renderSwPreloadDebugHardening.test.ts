import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDebugModeEnabled, setDebugModeOverrideForTest } from '@/debug/debugGate';
import { CanvasRenderer } from '@/game/render/CanvasRenderer';
import { KitchenRenderer } from '@/game/render/KitchenRenderer';
import type { CanvasRenderHelpers } from '@/game/render/RenderContext';
import type { GoblinCustomer } from '@/game/systems/CookingSystem';
import { createMemoryStorage } from '@/test/testHelpers';
import { PRELOAD_RELOAD_STORAGE_KEY, shouldReloadOnPreloadError } from '@/ui/preloadRecovery';
import { GameEngine } from './GameEngine';
import { SaveManager } from './SaveManager';

function createMockCanvasContext(onCreateRadialGradient?: () => void): CanvasRenderingContext2D {
  const gradStub = { addColorStop: vi.fn() };
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 24 })),
    setLineDash: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
    createRadialGradient: vi.fn(() => {
      onCreateRadialGradient?.();
      return gradStub;
    }),
    createLinearGradient: vi.fn(() => gradStub),
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

function createServiceWorkerHarness(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
  scopeBase = 'https://chef.example.test/chef-knight/',
) {
  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const swCode = fs.readFileSync(swPath, 'utf-8');

  const cacheBuckets = new Map<string, Map<string, Response>>();
  const putCalls: Array<{ bucket: string; key: string; status: number }> = [];
  const matchCalls: Array<{
    bucket: string;
    key: string;
    options?: { ignoreSearch?: boolean };
  }> = [];

  const stripSearch = (rawUrl: string): string => {
    const u = new URL(rawUrl);
    u.search = '';
    return u.toString();
  };

  const openBucket = (name: string) => {
    let store = cacheBuckets.get(name);
    if (!store) {
      store = new Map();
      cacheBuckets.set(name, store);
    }
    return {
      async match(reqOrUrl: string | Request, options?: { ignoreSearch?: boolean }) {
        const key = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        matchCalls.push({ bucket: name, key, options });
        const exact = store.get(key);
        if (exact) return exact.clone();
        if (options?.ignoreSearch) {
          const target = stripSearch(key);
          for (const [storedKey, res] of store.entries()) {
            if (stripSearch(storedKey) === target) {
              return res.clone();
            }
          }
        }
        return undefined;
      },
      async put(reqOrUrl: string | Request, res: Response) {
        const key = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
        putCalls.push({ bucket: name, key, status: res.status });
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
    putCalls,
    matchCalls,
    dispatchFetch,
  };
}

describe('Renderer Caches, Hot-Path Allocations, SW Hygiene, Preload Recovery & Debug Gate', () => {
  afterEach(() => {
    setDebugModeOverrideForTest(null);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('clears dangerVignetteCache on resizeViewport so cache size stays bounded within 1-2 entries', () => {
    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        if (tag !== 'canvas') return {};
        return {
          width: 0,
          height: 0,
          getContext: () => createMockCanvasContext(),
        };
      },
    });

    const renderer = new CanvasRenderer();
    const ctx = createMockCanvasContext();
    const internals = renderer as unknown as {
      dangerVignetteCache: Map<string, HTMLCanvasElement>;
      drawDungeonVignette: (
        c: CanvasRenderingContext2D,
        hpRatio: number,
        timeRemainingSec: number,
        elapsedSec: number,
      ) => void;
    };

    const viewportSizes: Array<[number, number]> = [
      [1280, 720],
      [1360, 768],
      [1440, 810],
      [1520, 860],
      [1280, 900],
      [1400, 740],
    ];

    for (let i = 0; i < viewportSizes.length; i++) {
      const [w, h] = viewportSizes[i]!;
      renderer.resizeViewport(w, h);
      internals.drawDungeonVignette(ctx, 1, 3.2, i * 0.25);
      expect(internals.dangerVignetteCache.size).toBeGreaterThanOrEqual(1);
      expect(internals.dangerVignetteCache.size).toBeLessThanOrEqual(2);
    }
    expect(internals.dangerVignetteCache.size).toBe(1);
  });

  it('uses cached radial gradients for soup_patrol aura without per-frame main-context createRadialGradient calls', () => {
    let offscreenGradientCount = 0;
    let mainCtxGradientCount = 0;

    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        if (tag !== 'canvas') return {};
        return {
          width: 0,
          height: 0,
          getContext: () =>
            createMockCanvasContext(() => {
              offscreenGradientCount += 1;
            }),
        };
      },
    });

    const renderer = new CanvasRenderer();
    const ctx = createMockCanvasContext(() => {
      mainCtxGradientCount += 1;
    });
    const internals = renderer as unknown as {
      drawRogueliteGoblinSummons: (
        c: CanvasRenderingContext2D,
        summons: ReadonlyArray<Record<string, unknown>>,
        elapsedSec: number,
      ) => void;
    };

    const summon = {
      id: 'soup-1',
      kind: 'soup_patrol',
      x: 320,
      y: 260,
      tier: 2,
      healRadiusPx: 128,
      playerInHealAura: true,
      animPhaseSec: 0,
      remainingSec: 12,
      maxDurationSec: 15,
    };

    // Render 60 consecutive frames with pulsing alpha
    for (let frame = 0; frame < 60; frame++) {
      internals.drawRogueliteGoblinSummons(ctx, [summon], frame * (1 / 60));
    }

    // Main canvas context never allocates a per-frame CanvasGradient
    expect(mainCtxGradientCount).toBe(0);
    // Offscreen gradient cache stays strictly bounded to a handful of quantized alpha buckets
    expect(offscreenGradientCount).toBeGreaterThan(0);
    expect(offscreenGradientCount).toBeLessThanOrEqual(8);
  });

  it('reuses customer sort buffer in KitchenRenderer and skips redundant sorts when order is unchanged', () => {
    const drawTextSpy = vi.fn();
    const helpers = {
      assets: { getReady: () => null },
      drawSoftContactShadow: vi.fn(),
      drawPillText: drawTextSpy,
      drawRoundedRect: vi.fn(),
    } as unknown as CanvasRenderHelpers;

    const kitchenRenderer = new KitchenRenderer(helpers);
    const ctx = createMockCanvasContext();
    const customers: GoblinCustomer[] = [
      {
        id: 'c1',
        slotIndex: 0,
        variant: 0,
        x: 200,
        y: 360,
        targetX: 200,
        targetY: 360,
        state: 'waiting',
        waitTimerSec: 5,
        maxWaitSec: 20,
        desiredRecipeId: 'mushroom_skewer',
        isVip: false,
      } as unknown as GoblinCustomer,
      {
        id: 'c2',
        slotIndex: 1,
        variant: 1,
        x: 320,
        y: 240,
        targetX: 320,
        targetY: 240,
        state: 'waiting',
        waitTimerSec: 4,
        maxWaitSec: 20,
        desiredRecipeId: 'mushroom_skewer',
        isVip: false,
      } as unknown as GoblinCustomer,
    ];

    const internals = kitchenRenderer as unknown as {
      sortedCustomersBuf: GoblinCustomer[];
      drawGoblinCustomers: (
        c: CanvasRenderingContext2D,
        list: readonly GoblinCustomer[],
        departing: readonly [],
        elapsedSec: number,
      ) => void;
    };

    const sortSpy = vi.spyOn(internals.sortedCustomersBuf, 'sort');

    // Frame 1: initial membership sync + out-of-order y (360 > 240) triggers 1 sort
    internals.drawGoblinCustomers(ctx, customers, [], 0.1);
    expect(sortSpy).toHaveBeenCalledTimes(1);
    expect(internals.sortedCustomersBuf.map((c) => c.id)).toEqual(['c2', 'c1']);

    // Frames 2..10: same customers and unchanged y ordering -> zero additional sorts
    for (let f = 2; f <= 10; f++) {
      internals.drawGoblinCustomers(ctx, customers, [], f * 0.1);
    }
    expect(sortSpy).toHaveBeenCalledTimes(1);

    // Frame 11: y order flips -> re-sorts once in-place
    customers[1]!.y = 420;
    internals.drawGoblinCustomers(ctx, customers, [], 1.2);
    expect(sortSpy).toHaveBeenCalledTimes(2);
    expect(internals.sortedCustomersBuf.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('normalizes SW navigation cache entries to scope root so different query strings keep only 1 SHELL_CACHE record', async () => {
    const harness = createServiceWorkerHarness(async (url) => {
      return new Response(`<html><body>${url}</body></html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    });

    const navUrls = [
      `${harness.scopeBase}`,
      `${harness.scopeBase}?debug=1`,
      `${harness.scopeBase}?utm=test&ref=share`,
    ];

    for (const url of navUrls) {
      const { responsePromise, waitUntilPromises } = harness.dispatchFetch({
        url,
        mode: 'navigate',
      });
      const res = await responsePromise;
      await Promise.all(waitUntilPromises);
      expect(res.status).toBe(200);
    }

    const shellStore = harness.cacheBuckets.get('chef-knight-shell-v1');
    expect(shellStore).toBeDefined();
    expect(shellStore?.size).toBe(1);
    expect(Array.from(shellStore?.keys() ?? [])).toEqual([harness.scopeBase]);
    expect(
      harness.matchCalls.some(
        (call) => call.bucket === 'chef-knight-shell-v1' && call.options?.ignoreSearch === true,
      ),
    ).toBe(true);
  });

  it('wraps SW chunk/media cache.put in event.waitUntil and skips caching 206 Partial Content responses', async () => {
    const harness = createServiceWorkerHarness(async (url) => {
      if (url.endsWith('.ogg')) {
        return new Response('partial-audio-bytes', {
          status: 206,
          headers: { 'Content-Type': 'audio/ogg' },
        });
      }
      if (url.endsWith('.js')) {
        return new Response('console.log("chunk");', {
          status: 200,
          headers: { 'Content-Type': 'application/javascript' },
        });
      }
      return new Response('png-bytes', {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    });

    // 1) 200 chunk response: cached via event.waitUntil
    const chunkFetch = harness.dispatchFetch({
      url: `${harness.scopeBase}assets/game-engine-AbCd1234.js`,
    });
    const chunkRes = await chunkFetch.responsePromise;
    expect(chunkRes.status).toBe(200);
    expect(chunkFetch.waitUntilPromises.length).toBeGreaterThanOrEqual(1);
    await Promise.all(chunkFetch.waitUntilPromises);
    expect(harness.cacheBuckets.get('chef-knight-chunks-v1')?.size).toBe(1);

    // 2) 200 media response: cached via event.waitUntil
    const pngFetch = harness.dispatchFetch({
      url: `${harness.scopeBase}assets/sprites/hero.png`,
    });
    const pngRes = await pngFetch.responsePromise;
    expect(pngRes.status).toBe(200);
    expect(pngFetch.waitUntilPromises.length).toBeGreaterThanOrEqual(1);
    await Promise.all(pngFetch.waitUntilPromises);
    expect(harness.cacheBuckets.get('chef-knight-media-v1')?.size).toBe(1);

    // 3) 206 Partial Content media response: returned to caller, NOT passed to cache.put
    const partialFetch = harness.dispatchFetch({
      url: `${harness.scopeBase}assets/bgm/kitchen.ogg`,
    });
    const partialRes = await partialFetch.responsePromise;
    expect(partialRes.status).toBe(206);
    expect(partialFetch.waitUntilPromises.length).toBe(0);
    await Promise.all(partialFetch.waitUntilPromises);
    expect(harness.putCalls.some((c) => c.status === 206)).toBe(false);
    expect(harness.cacheBuckets.get('chef-knight-media-v1')?.size).toBe(1);
  });

  it('allows one preloadError auto-reload per __APP_BUILD_ID__ and re-arms on a newer build', () => {
    const storage = createMemoryStorage();

    // Build A: first error triggers reload, second error is suppressed
    expect(shouldReloadOnPreloadError(storage, 'build-a1b2c3')).toBe(true);
    expect(storage.getItem(PRELOAD_RELOAD_STORAGE_KEY)).toBe('build-a1b2c3');
    expect(shouldReloadOnPreloadError(storage, 'build-a1b2c3')).toBe(false);

    // Build B deployed later in the same session: triggers one fresh reload, then suppresses duplicates
    expect(shouldReloadOnPreloadError(storage, 'build-d4e5f6')).toBe(true);
    expect(storage.getItem(PRELOAD_RELOAD_STORAGE_KEY)).toBe('build-d4e5f6');
    expect(shouldReloadOnPreloadError(storage, 'build-d4e5f6')).toBe(false);
  });

  it('rejects debug cheat APIs and returns false when debug mode is disabled', () => {
    const storage = createMemoryStorage();
    const engine = new GameEngine(new SaveManager('test_debug_gate', storage));

    setDebugModeOverrideForTest(false);
    expect(isDebugModeEnabled()).toBe(false);

    const beforeGold = engine.getSnapshot().currencies.gold;
    const beforeUnlockedBiomes = engine.getSnapshot().unlockedBiomes.length;
    const beforeUnlockedWeapons = engine.getSnapshot().unlockedWeapons.length;

    expect(engine.grantDebugCurrency('gold', 5000)).toBe(false);
    expect(engine.grantDebugSpiceBags(10)).toBe(false);
    expect(engine.grantDebugEmberCharcoal(10)).toBe(false);
    expect(engine.unlockAllBiomes()).toBe(false);
    expect(engine.unlockAllWeapons()).toBe(false);
    expect(engine.unlockAllRecipes()).toBe(false);
    expect(engine.maxAllSkills()).toBe(false);
    expect(engine.spawnDebugBoss()).toBe(false);
    expect(engine.grantDebugRogueliteGold(999)).toBe(false);
    expect(engine.clearScreenEnemies()).toBe(0);

    const after = engine.getSnapshot();
    expect(after.currencies.gold).toBe(beforeGold);
    expect(after.unlockedBiomes.length).toBe(beforeUnlockedBiomes);
    expect(after.unlockedWeapons.length).toBe(beforeUnlockedWeapons);
  });
});
