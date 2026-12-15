/**
 * Chef Knight Incremental Offline PWA Service Worker.
 * 3-tier cache architecture so updates NEVER force re-downloading unchanged assets:
 * 1. SHELL_CACHE   (index.html): Network-First (~1.3 KB).
 * 2. CHUNK_CACHE   (Vite content-hashed JS/CSS): Cache-First forever; vendor-react & unchanged
 *                  lazy chunks stay cached across deploys while orphaned chunks are pruned cleanly.
 * 3. MEDIA_CACHE   (sprites, art, icons): Cache-First forever across code-only updates!
 *                  On SYNC_DELTA messages from the app, compares version.json's per-file SHA-256
 *                  assetHashes and re-fetches ONLY media files whose hash actually changed.
 * - NEVER caches version.json so update checks remain 100% immediate and accurate.
 */

const SHELL_CACHE = 'chef-knight-shell-v1';
const CHUNK_CACHE = 'chef-knight-chunks-v1';
const MEDIA_CACHE = 'chef-knight-media-v1';
const META_CACHE = 'chef-knight-meta-v1';
const ACTIVE_CACHES = new Set([SHELL_CACHE, CHUNK_CACHE, MEDIA_CACHE, META_CACHE]);
const META_HASHES_KEY = '/__chef_knight_asset_hashes__.json';
const META_BUILD_ID_KEY = '/__chef_knight_build_id__.json';

const NAVIGATE_TIMEOUT_MS = 3500;
const HASHED_CHUNK_RE = /\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|css)$/i;
const OPTIONAL_CHUNK_RE = /(?:^|\/)debug-tools-[A-Za-z0-9_-]+\.(?:js|css)$/i;
const MEDIA_ASSET_RE = /\.(?:webp|png|jpg|jpeg|svg|woff2|ogg|m4a|mp3|webmanifest)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('chef-knight-') && !ACTIVE_CACHES.has(key),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const SYNC_CONCURRENCY_LIMIT = 5;

/** Runs async worker over items with a strict max-concurrency ceiling so weak networks stay responsive. */
async function runWithConcurrency(items, limit, worker) {
  if (!Array.isArray(items) || items.length === 0) return;
  const maxWorkers = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;
  const runners = [];
  for (let w = 0; w < maxWorkers; w += 1) {
    runners.push(
      (async () => {
        while (cursor < items.length) {
          const idx = cursor;
          cursor += 1;
          await worker(items[idx]);
        }
      })(),
    );
  }
  await Promise.all(runners);
}

/**
 * Incrementally pre-warms ONLY newly changed JS/CSS chunks and changed media files
 * using version.json's per-file SHA-256 assetHashes. Unchanged sprites & vendor chunks
 * stay untouched in cache (0 bytes re-downloaded).
 */
async function syncIncrementalDelta(payload) {
  const scopeBase = self.registration.scope;
  const mediaCache = await caches.open(MEDIA_CACHE);
  const chunkCache = await caches.open(CHUNK_CACHE);
  const shellCache = await caches.open(SHELL_CACHE);
  const metaCache = await caches.open(META_CACHE);

  const remoteBuildId =
    payload && typeof payload.buildId === 'string' ? payload.buildId.trim() : '';
  const remoteHashes =
    payload && typeof payload.assetHashes === 'object' && payload.assetHashes !== null
      ? payload.assetHashes
      : null;
  const remoteChunks =
    payload && Array.isArray(payload.chunks)
      ? payload.chunks.filter(
          (c) => typeof c === 'string' && c.length > 0 && !OPTIONAL_CHUNK_RE.test(c),
        )
      : [];

  let prevBuildId = '';
  try {
    const prevBuildRes = await metaCache.match(META_BUILD_ID_KEY);
    if (prevBuildRes) {
      const parsed = await prevBuildRes.json();
      if (parsed && typeof parsed.buildId === 'string') {
        prevBuildId = parsed.buildId;
      }
    }
  } catch {
    prevBuildId = '';
  }

  // 1) Pre-fetch fresh index.html ONLY when buildId changed or shell cache is missing,
  //    avoiding forced `cache: 'reload'` network fetches on unchanged routine polls.
  //    CRITICAL: Add-only during SYNC_DELTA — never delete old chunks while the previous page is still open!
  const htmlUrl = new URL('./', scopeBase).toString();
  const buildChanged = !remoteBuildId || remoteBuildId !== prevBuildId;
  let shellRefreshedOk = !buildChanged;
  try {
    const chunkUrls = new Set();
    for (const relChunk of remoteChunks) {
      chunkUrls.add(new URL(relChunk, scopeBase).toString());
    }

    const hasCachedShell = Boolean(await shellCache.match(htmlUrl));
    if (buildChanged || !hasCachedShell) {
      const htmlRes = await fetch(htmlUrl, { cache: 'reload' });
      if (htmlRes && htmlRes.ok) {
        const htmlText = await htmlRes.clone().text();
        await shellCache.put(htmlUrl, htmlRes);
        shellRefreshedOk = true;

        const attrRe = /(?:src|href)=["']([^"']*assets\/[^"']+\.(?:js|css))["']/gi;
        let match;
        while ((match = attrRe.exec(htmlText)) !== null) {
          if (!OPTIONAL_CHUNK_RE.test(match[1])) {
            chunkUrls.add(new URL(match[1], scopeBase).toString());
          }
        }
      }
    }

    // Fetch only non-optional chunks not already in CHUNK_CACHE (bounded concurrency)
    await runWithConcurrency(
      Array.from(chunkUrls),
      SYNC_CONCURRENCY_LIMIT,
      async (url) => {
        if (OPTIONAL_CHUNK_RE.test(new URL(url).pathname)) return;
        const existing = await chunkCache.match(url);
        if (!existing) {
          try {
            const res = await fetch(url);
            if (res && res.ok) {
              await chunkCache.put(url, res);
            }
          } catch {
            // Ignore transient network failures during background pre-warm
          }
        }
      },
    );
  } catch {
    // Ignore offline pre-warm failure
  }

  // 2) Selectively refresh changed media files, revalidate cached files when baseline is missing,
  //    and prune orphaned /assets/ media entries no longer in remoteHashes.
  if (remoteHashes) {
    let prevHashes = {};
    try {
      const prevRes = await metaCache.match(META_HASHES_KEY);
      if (prevRes) {
        prevHashes = await prevRes.json();
      }
    } catch {
      prevHashes = {};
    }

    const hasPrevBaseline = Object.keys(prevHashes).length > 0;
    const remoteUrlToPath = new Map();
    for (const relPath of Object.keys(remoteHashes)) {
      remoteUrlToPath.set(new URL(relPath, scopeBase).toString(), relPath);
    }

    const changedSet = new Set();
    const addedPaths = [];
    const removedUrlSet = new Set();

    if (hasPrevBaseline) {
      for (const [relPath, hash] of Object.entries(remoteHashes)) {
        if (prevHashes[relPath] && prevHashes[relPath] !== hash) {
          changedSet.add(relPath);
        } else if (!(relPath in prevHashes)) {
          addedPaths.push(relPath);
        }
      }
      for (const relPath of Object.keys(prevHashes)) {
        if (!(relPath in remoteHashes)) {
          removedUrlSet.add(new URL(relPath, scopeBase).toString());
        }
      }
    }

    // Inspect MEDIA_CACHE keys to prune orphaned /assets/ files and revalidate already-cached files when baseline is missing
    const cachedMediaReqs = await mediaCache.keys();
    for (const req of cachedMediaReqs) {
      let reqPath = '';
      try {
        reqPath = new URL(req.url).pathname;
      } catch {
        continue;
      }
      if (!reqPath.includes('/assets/')) continue;

      const matchedRelPath = remoteUrlToPath.get(req.url);
      if (!matchedRelPath) {
        removedUrlSet.add(req.url);
      } else if (!hasPrevBaseline) {
        // Without a prior hash baseline, revalidate already-cached sprites so stale files never linger
        changedSet.add(matchedRelPath);
      }
    }

    if (removedUrlSet.size > 0) {
      await Promise.all(
        Array.from(removedUrlSet).map((url) => mediaCache.delete(url)),
      );
    }

    const mediaJobs = [
      ...Array.from(changedSet).map((relPath) => ({ relPath, forceReload: true })),
      ...addedPaths.map((relPath) => ({ relPath, forceReload: false })),
    ];

    const failedRefreshPaths = new Set();
    await runWithConcurrency(
      mediaJobs,
      SYNC_CONCURRENCY_LIMIT,
      async ({ relPath, forceReload }) => {
        const assetUrl = new URL(relPath, scopeBase).toString();
        if (!forceReload) {
          const existing = await mediaCache.match(assetUrl);
          if (existing) return;
        }
        try {
          const fresh = forceReload
            ? await fetch(assetUrl, { cache: 'reload' })
            : await fetch(assetUrl);
          if (fresh && fresh.ok) {
            await mediaCache.put(assetUrl, fresh);
          } else if (forceReload) {
            failedRefreshPaths.add(relPath);
          }
        } catch {
          // Keep previous cached copy and defer hash update so next online sync retries this asset
          if (forceReload) {
            failedRefreshPaths.add(relPath);
          }
        }
      },
    );

    const needsMetaWrite =
      !hasPrevBaseline ||
      changedSet.size > 0 ||
      addedPaths.length > 0 ||
      removedUrlSet.size > 0;
    if (needsMetaWrite) {
      const nextHashes = { ...remoteHashes };
      for (const failedPath of failedRefreshPaths) {
        if (prevHashes[failedPath]) {
          nextHashes[failedPath] = prevHashes[failedPath];
        } else {
          delete nextHashes[failedPath];
        }
      }
      await metaCache.put(
        META_HASHES_KEY,
        new Response(JSON.stringify(nextHashes), {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
  }

  if (remoteBuildId && buildChanged && shellRefreshedOk) {
    await metaCache.put(
      META_BUILD_ID_KEY,
      new Response(JSON.stringify({ buildId: remoteBuildId }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
}

/**
 * Safely prunes orphaned JS/CSS chunks ONLY AFTER the new build is active and running,
 * guaranteeing an open tab on a previous build never hits 404 on a lazy modal chunk.
 */
async function pruneStaleChunks(activeChunks) {
  if (!Array.isArray(activeChunks) || activeChunks.length === 0) return;
  const scopeBase = self.registration.scope;
  const activeUrls = new Set(
    activeChunks
      .filter((c) => typeof c === 'string' && c.length > 0)
      .map((c) => new URL(c, scopeBase).toString()),
  );
  if (activeUrls.size === 0) return;

  const chunkCache = await caches.open(CHUNK_CACHE);
  const cachedRequests = await chunkCache.keys();
  await Promise.all(
    cachedRequests
      .filter((req) => !activeUrls.has(req.url))
      .map((req) => chunkCache.delete(req)),
  );
}

/**
 * Network-first navigation with a bounded 3.5s timeout fallback to SHELL_CACHE when a cached
 * shell exists, preventing infinite blank screens on flaky/weak mobile networks.
 */
async function handleNavigateRequest(event) {
  const { request } = event;
  const shellCache = await caches.open(SHELL_CACHE);
  const scopeRoot = new URL('./', self.registration.scope).toString();
  const cachedFallback =
    (await shellCache.match(scopeRoot, { ignoreSearch: true })) ||
    (await shellCache.match(request, { ignoreSearch: true }));

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response && response.status === 200) {
        const putPromise = shellCache.put(scopeRoot, response.clone()).catch(() => {});
        if (typeof event.waitUntil === 'function') {
          event.waitUntil(putPromise);
        }
        await putPromise;
      }
      return response;
    })
    .catch(() => null);

  if (!cachedFallback) {
    const live = await networkPromise;
    return live || Response.error();
  }

  let timeoutId = null;
  const timeoutPromise = new Promise((resolve) => {
    timeoutId = setTimeout(() => {
      timeoutId = null;
      resolve(null);
    }, NAVIGATE_TIMEOUT_MS);
  });

  const winner = await Promise.race([networkPromise, timeoutPromise]);
  if (timeoutId !== null) {
    clearTimeout(timeoutId);
  } else if (typeof event.waitUntil === 'function') {
    // Let slow in-flight navigation finish updating SHELL_CACHE in background after fallback
    event.waitUntil(networkPromise);
  }

  if (winner && winner.ok) {
    return winner;
  }
  return cachedFallback;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  const replyPort = event.ports && event.ports[0];

  if (data.type === 'SYNC_DELTA') {
    event.waitUntil(
      syncIncrementalDelta(data.version)
        .then(() => {
          if (replyPort) replyPort.postMessage({ ok: true });
        })
        .catch(() => {
          if (replyPort) replyPort.postMessage({ ok: false });
        }),
    );
  } else if (data.type === 'PRUNE_STALE_CHUNKS') {
    event.waitUntil(
      pruneStaleChunks(data.chunks)
        .then(() => {
          if (replyPort) replyPort.postMessage({ ok: true });
        })
        .catch(() => {
          if (replyPort) replyPort.postMessage({ ok: false });
        }),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // CRITICAL: Never cache version.json so update checks remain 100% accurate.
  if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
    event.respondWith(fetch(request));
    return;
  }

  // 1) Navigation requests (index.html): network-first with 3.5s timeout fallback to shell cache
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigateRequest(event));
    return;
  }

  // 2) Immutable Vite content-hashed JS/CSS chunks: Cache-First forever!
  if (HASHED_CHUNK_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CHUNK_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.status === 200) {
          const putPromise = cache.put(request, response.clone()).catch(() => {});
          if (typeof event.waitUntil === 'function') {
            event.waitUntil(putPromise);
          }
        }
        return response;
      }),
    );
    return;
  }

  // 3) Static media (sprites, art, icons): Cache-First forever (selectively invalidated via SYNC_DELTA)
  if (MEDIA_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.status === 200) {
          const putPromise = cache.put(request, response.clone()).catch(() => {});
          if (typeof event.waitUntil === 'function') {
            event.waitUntil(putPromise);
          }
        }
        return response;
      }),
    );
  }
});
