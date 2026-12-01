import { useCallback, useEffect, useRef, useState } from 'react';

export interface VersionManifest {
  readonly buildId: string;
  readonly builtAt: string;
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
 * 10-minute HTTP cache) so open browser tabs and iOS/Android Home Screen PWAs detect
 * new deployments automatically and can update with one tap without losing save data.
 */
export function useAppUpdateCheck(): AppUpdateState {
  const currentBuildId = readCurrentBuildId();
  const [remoteBuildId, setRemoteBuildId] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [status, setStatus] = useState<UpdateCheckStatus>('idle');

  const lastCheckAtRef = useRef(0);
  const inFlightRef = useRef(false);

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

        setRemoteBuildId(data.buildId);
        if (data.buildId !== currentBuildId) {
          setUpdateAvailable(true);
          setBannerDismissed(false);
          setStatus('available');
          return true;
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

    // Force browser HTTP cache to revalidate index.html even inside GitHub Pages' 10-min max-age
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
