import { memo } from 'react';
import { type Locale, t } from '@/data';
import type { GameSceneState } from '@/game/core';

interface UpdateBannerProps {
  readonly locale: Locale;
  readonly onUpdateNow: () => void;
  readonly onDismiss: () => void;
}

/**
 * Only allow update prompts on the Title screen and in the Kitchen.
 * Suppresses prompts throughout Dungeon runs (even when paused) and Result screens
 * so combat is never interrupted; pending updates are surfaced once back in the Kitchen.
 */
export function canShowUpdateBanner(scene: GameSceneState): boolean {
  return scene === 'title' || scene === 'kitchen';
}

/**
 * Non-intrusive golden parchment banner displayed on Title / Kitchen
 * whenever a newer GitHub Pages deployment is detected via `./version.json`.
 */
export const UpdateBanner = memo(function UpdateBanner({
  locale,
  onUpdateNow,
  onDismiss,
}: UpdateBannerProps) {
  return (
    <div
      data-testid="update-banner"
      className="ck-safe-top pointer-events-none fixed top-2 right-0 left-0 z-50 flex justify-center px-3"
    >
      <div className="ck-parchment pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#d97706] px-3.5 py-2 text-xs shadow-2xl">
        <span className="font-black text-[#5c2d0e]">✨ {t(locale, 'update_banner_title')}</span>
        <button
          type="button"
          data-testid="update-banner-apply-btn"
          onClick={onUpdateNow}
          className="ck-gold-btn rounded-xl px-3 py-1 text-xs font-black"
        >
          {t(locale, 'update_banner_btn')}
        </button>
        <button
          type="button"
          data-testid="update-banner-dismiss-btn"
          onClick={onDismiss}
          className="ck-wood-btn rounded-xl px-2.5 py-1 text-[11px] font-bold"
        >
          {t(locale, 'update_banner_later')}
        </button>
      </div>
    </div>
  );
});
