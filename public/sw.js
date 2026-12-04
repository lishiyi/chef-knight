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

const HASHED_CHUNK_RE = /\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|css)$/i;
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

  const remoteHashes =
    payload && typeof payload.assetHashes === 'object' && payload.assetHashes !== null
      ? payload.assetHashes
      : null;
  const remoteChunks =
    payload && Array.isArray(payload.chunks)
      ? payload.chunks.filter((c) => typeof c === 'string' && c.length > 0)
      : [];

  // 1) Pre-fetch fresh index.html and warm ALL missing hashed chunks (entry + React.lazy modals).
  // CRITICAL: Add-only during SYNC_DELTA — never delete old chunks while the previous page is still open!
  try {
    const chunkUrls = new Set();
    for (const relChunk of remoteChunks) {
      chunkUrls.add(new URL(relChunk, scopeBase).toString());
    }

    const htmlUrl = new URL('./', scopeBase).toString();
    const htmlRes = await fetch(htmlUrl, { cache: 'reload' });
    if (htmlRes && htmlRes.ok) {
      const htmlText = await htmlRes.clone().text();
      await shellCache.put(htmlUrl, htmlRes);

      const attrRe = /(?:src|href)=["']([^"']*assets\/[^"']+\.(?:js|css))["']/gi;
      let match;
      while ((match = attrRe.exec(htmlText)) !== null) {
        chunkUrls.add(new URL(match[1], scopeBase).toString());
      }
    }

    // Fetch only chunks not already in CHUNK_CACHE (bounded concurrency)
    await runWithConcurrency(
      Array.from(chunkUrls),
      SYNC_CONCURRENCY_LIMIT,
      async (url) => {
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

  // 2) Selectively refresh changed media files AND pre-warm newly added media files on upgrades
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
    const changedPaths = [];
    const addedPaths = [];
    const removedPaths = [];
    for (const [relPath, hash] of Object.entries(remoteHashes)) {
      if (prevHashes[relPath] && prevHashes[relPath] !== hash) {
        changedPaths.push(relPath);
      } else if (hasPrevBaseline && !(relPath in prevHashes)) {
        addedPaths.push(relPath);
      }
    }
    for (const relPath of Object.keys(prevHashes)) {
      if (!(relPath in remoteHashes)) {
        removedPaths.push(relPath);
      }
    }

    await Promise.all(
      removedPaths.map((relPath) =>
        mediaCache.delete(new URL(relPath, scopeBase).toString()),
      ),
    );

    const mediaJobs = [
      ...changedPaths.map((relPath) => ({ relPath, forceReload: true })),
      ...addedPaths.map((relPath) => ({ relPath, forceReload: false })),
    ];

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
          }
        } catch {
          // Keep previous cached copy or ignore transient failure if offline
        }
      },
    );

    await metaCache.put(
      META_HASHES_KEY,
      new Response(JSON.stringify(remoteHashes), {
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

  // 1) Navigation requests (index.html): network-first with shell cache fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            void caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const shellCache = await caches.open(SHELL_CACHE);
          const cached = await shellCache.match(request);
          if (cached) return cached;
          const fallback = await shellCache.match(new URL('./', self.registration.scope).toString());
          return fallback || Response.error();
        }),
    );
    return;
  }

  // 2) Immutable Vite content-hashed JS/CSS chunks: Cache-First forever!
  if (HASHED_CHUNK_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CHUNK_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          void cache.put(request, response.clone());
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
        if (response && response.ok) {
          void cache.put(request, response.clone());
        }
        return response;
      }),
    );
  }
});
