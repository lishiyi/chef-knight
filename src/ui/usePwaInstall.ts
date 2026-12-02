import { useCallback, useEffect, useState } from 'react';

export type InstallPlatform = 'ios' | 'android' | 'desktop';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaInstallState {
  readonly isStandalone: boolean;
  readonly platform: InstallPlatform;
  readonly canNativeInstall: boolean;
  readonly dismissed: boolean;
  readonly triggerNativeInstall: () => Promise<boolean>;
  readonly dismiss: () => void;
}

const DISMISS_SESSION_KEY = 'ck_a2hs_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  const mqStandalone =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches);
  return Boolean(mqStandalone || nav.standalone === true);
}

function detectPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
  if (isIos) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function readInitialDismissed(): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(DISMISS_SESSION_KEY) === '1'
    );
  } catch {
    return false;
  }
}

/**
 * Tracks standalone PWA launch status, mobile OS platform (iOS/iPadOS vs Android),
 * native Chromium beforeinstallprompt availability, and session dismissal state.
 */
export function usePwaInstall(): PwaInstallState {
  const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone);
  const [platform] = useState<InstallPlatform>(detectPlatform);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(readInitialDismissed);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = () => {
      setIsStandalone(detectStandalone());
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    mq?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
      mq?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const triggerNativeInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsStandalone(true);
        return true;
      }
    } catch {
      // Ignore user cancellation or browser prompt errors
    }
    return false;
  }, [deferredPrompt]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors in restricted private browsing
    }
  }, []);

  return {
    isStandalone,
    platform,
    canNativeInstall: deferredPrompt !== null,
    dismissed,
    triggerNativeInstall,
    dismiss,
  };
}
