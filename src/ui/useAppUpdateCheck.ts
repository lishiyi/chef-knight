import { useCallback, useEffect, useRef, useState } from 'react';

export interface VersionManifest {
  readonly buildId: string;
  readonly builtAt: string;
  readonly chunks?: readonly string[];
  readonly assetHashes?: Readonly<Record<string, string>>;
}

function postSwMessage(message: Record<string, unknown>): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !navigator.serviceWorker.controller
  ) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(resolve, 1200);
    channel.port1.onmessage = () => {
      window.clearTimeout(timer);
      resolve();
    };
    try {
      navigator.serviceWorker.controller?.postMessage(message, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve();
    }
  });
}

function sendSwDeltaSync(version: Partial<VersionManifest>): Promise<void> {
  return postSwMessage({ type: 'SYNC_DELTA', version });
}

function sendSwPruneStaleChunks(chunks?: readonly string[]): Promise<void> {
  if (!chunks || chunks.length === 0) return Promise.resolve();
  return postSwMessage({ type: 'PRUNE_STALE_CHUNKS', chunks });
}

export type UpdateCheckStatus = 'idle' | 'checking' | 'up_to_date' | 'available' | 'error';

export interface AppUpdateState {
  readonly currentBuildId: string;
  readonly remoteBuildId: string | null;
  readonly updateAvailable: boolean;
  readonly bannerDismissed: boolean;
  readonly status: UpdateCheckStatus;
  readonly checkForUpdate: (manual?: boolean) => Promise<boolean>;
  readonly applyUpdate: (beforeReload?: () => void) => Promise<void>;
  readonly dismissBanner: () => void;
}

const POLL_INTERVAL_MS = 3 * 60 * 1000; // Check every 3 minutes while active
const FOCUS_THROTTLE_MS = 30 * 1000; // At most once per 30s on focus/resume
const INITIAL_DELAY_MS = 2500;

function readCurrentBuildId(): string {
  return typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__.length > 0
    ? __APP_BUILD_ID__
    : 'dev';
}

/**
 * Periodically polls `./version.json` with `cache: 'no-store'` (bypassing GitHub Pages'
 * 10-minute HTTP cache) and coordinates with the Service Worker to incrementally pre-warm
 * ONLY newly changed JS chunks and media hashes before reloading.
 */
export function useAppUpdateCheck(): AppUpdateState {
  const currentBuildId = readCurrentBuildId();
  const [remoteBuildId, setRemoteBuildId] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [status, setStatus] = useState<UpdateCheckStatus>('idle');

  const lastCheckAtRef = useRef(0);
  const inFlightRef = useRef(false);
  const latestRemoteManifestRef = useRef<Partial<VersionManifest> | null>(null);
  const lastSyncedBuildIdRef = useRef<string | null>(null);

  const checkForUpdate = useCallback(
    async (manual = false): Promise<boolean> => {
      if (typeof window === 'undefined' || typeof fetch !== 'function') {
        return false;
      }
      if (!import.meta.env.PROD && !manual) {
        return false;
      }
      if (inFlightRef.current) {
        return false;
      }
      const now = Date.now();
      if (!manual && now - lastCheckAtRef.current < FOCUS_THROTTLE_MS) {
        return false;
      }

      inFlightRef.current = true;
      lastCheckAtRef.current = now;
      if (manual) {
        setStatus('checking');
      }

      try {
        const versionUrl = new URL('./version.json', window.location.href);
        versionUrl.searchParams.set('t', String(now));
        const res = await fetch(versionUrl.toString(), {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!res.ok) {
          if (manual) setStatus('error');
          return false;
        }
        const data = (await res.json()) as Partial<VersionManifest>;
        if (typeof data.buildId !== 'string' || data.buildId.length === 0) {
          if (manual) setStatus('error');
          return false;
        }

        latestRemoteManifestRef.current = data;
        setRemoteBuildId(data.buildId);

        const needsSwSync = lastSyncedBuildIdRef.current !== data.buildId;
        if (data.buildId !== currentBuildId) {
          // Phase 1 (add-only): pre-warm newly changed chunks & media once per newly detected buildId
          if (needsSwSync) {
            lastSyncedBuildIdRef.current = data.buildId;
            void sendSwDeltaSync(data);
          }
          setUpdateAvailable(true);
          setBannerDismissed(false);
          setStatus('available');
          return true;
        }

        // Same buildId: run initial baseline sync + stale chunk prune once per session (avoid redundant poll reloads)
        if (needsSwSync) {
          lastSyncedBuildIdRef.current = data.buildId;
          const syncPromise = sendSwDeltaSync(data);
          void syncPromise.then(() => sendSwPruneStaleChunks(data.chunks));
        }

        if (manual) {
          setStatus('up_to_date');
        }
        return false;
      } catch {
        if (manual) {
          setStatus('error');
        }
        return false;
      } finally {
        inFlightRef.current = false;
      }
    },
    [currentBuildId],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !import.meta.env.PROD) {
      return;
    }

    const initialTimer = window.setTimeout(() => {
      void checkForUpdate(false);
    }, INITIAL_DELAY_MS);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false);
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false);
      }
    };
    const onOnlineOrFocus = () => {
      void checkForUpdate(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onOnlineOrFocus);
    window.addEventListener('online', onOnlineOrFocus);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onOnlineOrFocus);
      window.removeEventListener('online', onOnlineOrFocus);
    };
  }, [checkForUpdate]);

  const applyUpdate = useCallback(async (beforeReload?: () => void) => {
    try {
      beforeReload?.();
    } catch {
      // Never block update reload if hook throws
    }
    if (typeof window === 'undefined') return;

    // Ensure delta chunks & changed media are warmed in SW cache before instant swap
    if (latestRemoteManifestRef.current) {
      await sendSwDeltaSync(latestRemoteManifestRef.current);
    }
    try {
      await fetch(window.location.href, { cache: 'reload' });
    } catch {
      // Proceed to reload even if pre-fetch fails
    }
    window.location.reload();
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  return {
    currentBuildId,
    remoteBuildId,
    updateAvailable,
    bannerDismissed,
    status,
    checkForUpdate,
    applyUpdate,
    dismissBanner,
  };
}
