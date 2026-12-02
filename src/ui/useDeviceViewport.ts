import { useCallback, useEffect, useState } from 'react';

export interface DeviceViewportState {
  readonly width: number;
  readonly height: number;
  readonly isTouchDevice: boolean;
  readonly isPortrait: boolean;
  readonly isCompactLandscape: boolean;
  readonly isTablet: boolean;
  readonly canFullscreen: boolean;
  readonly isFullscreen: boolean;
  readonly toggleFullscreen: () => void;
}

function detectInitialTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return coarse || hasTouchPoints || 'ontouchstart' in window;
}

function detectCanFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(
    document.fullscreenEnabled ||
      typeof el.requestFullscreen === 'function' ||
      typeof el.webkitRequestFullscreen === 'function',
  );
}

function readFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Tracks viewport geometry, coarse-pointer / touch capability, portrait phone
 * orientation, compact landscape phones (height <= 520px), tablets, and Fullscreen API.
 */
export function useDeviceViewport(): DeviceViewportState {
  const [size, setSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(detectInitialTouch);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(readFullscreenActive);
  const canFullscreen = detectCanFullscreen();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateSize = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight });
    };
    const onTouchDetected = () => {
      setIsTouchDevice(true);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setIsTouchDevice(true);
      }
    };
    const onFullscreenChange = () => {
      setIsFullscreen(readFullscreenActive());
      updateSize();
    };

    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    window.addEventListener('touchstart', onTouchDetected, {
      passive: true,
      once: true,
    });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener(
      'webkitfullscreenchange',
      onFullscreenChange as EventListener,
    );

    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
      window.removeEventListener('touchstart', onTouchDetected);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener(
        'webkitfullscreenchange',
        onFullscreenChange as EventListener,
      );
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (typeof document.exitFullscreen === 'function') {
          void document.exitFullscreen().catch(() => {});
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          void doc.webkitExitFullscreen();
        }
      } else {
        const lockLandscape = () => {
          const orient = (
            screen as Screen & {
              orientation?: { lock?: (mode: string) => Promise<void> };
            }
          ).orientation;
          if (typeof orient?.lock === 'function') {
            void orient.lock('landscape').catch(() => {});
          }
        };
        if (typeof el.requestFullscreen === 'function') {
          void el
            .requestFullscreen()
            .then(lockLandscape)
            .catch(() => {});
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          void Promise.resolve(el.webkitRequestFullscreen())
            .then(lockLandscape)
            .catch(() => {});
        }
      }
    } catch {
      // Ignore fullscreen rejections on restricted mobile browsers
    }
  }, []);

  const isPortrait = size.height > size.width && size.width < 768;
  const isCompactLandscape =
    !isPortrait && (size.height <= 520 || (isTouchDevice && size.width <= 940));
  const isTablet = isTouchDevice && !isPortrait && !isCompactLandscape;

  return {
    width: size.width,
    height: size.height,
    isTouchDevice,
    isPortrait,
    isCompactLandscape,
    isTablet,
    canFullscreen,
    isFullscreen,
    toggleFullscreen,
  };
}
