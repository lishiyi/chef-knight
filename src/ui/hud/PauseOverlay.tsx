import { memo, useRef } from 'react';
import { type Locale, t } from '@/data';
import { PauseBarsIcon, PlayTriangleIcon } from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import { HudSettingsIcon } from './HudIcons';

export interface PauseOverlayProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly bgmEnabled: boolean;
  readonly muted: boolean;
  readonly onResume: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleMuted: () => void;
  readonly onOpenSettings: () => void;
}

/** Dungeon Auto-Pause / Manual Pause Resume Overlay with quick audio & settings controls. */
export const PauseOverlay = memo(function PauseOverlay({
  open,
  locale,
  bgmEnabled,
  muted,
  onResume,
  onToggleBgm,
  onToggleMuted,
  onOpenSettings,
}: PauseOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, onClose: onResume });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: '[data-testid="pause-resume-btn"]',
    onCancel: onResume,
    onStart: onResume,
  });

  if (!open) return null;

  const bgmActive = bgmEnabled && !muted;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-overlay-title"
      tabIndex={-1}
      data-testid="pause-overlay"
      className="ck-modal-backdrop-enter pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/65 p-3 backdrop-blur-xs"
    >
      <div className="ck-parchment ck-modal-panel-enter flex w-full max-w-sm flex-col items-center rounded-3xl px-6 py-5 text-center [@media(max-height:480px)]:rounded-2xl [@media(max-height:480px)]:px-5 [@media(max-height:480px)]:py-3.5">
        <div
          id="pause-overlay-title"
          className="inline-flex items-center justify-center gap-2 text-xl font-black text-[#2b1507] sm:text-2xl [@media(max-height:480px)]:text-lg"
        >
          <PauseBarsIcon className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
          <span>{t(locale, 'hud_paused_title')}</span>
        </div>
        <p className="mt-1.5 text-xs font-bold text-[#6b4226]">{t(locale, 'hud_paused_desc')}</p>

        <button
          type="button"
          data-testid="pause-resume-btn"
          onClick={onResume}
          className="ck-gold-btn mt-4 inline-flex w-full max-w-[220px] items-center justify-center gap-1.5 rounded-xl px-7 py-2 text-sm font-black [@media(max-height:480px)]:mt-3 [@media(max-height:480px)]:py-1.5"
        >
          <PlayTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{t(locale, 'hud_resume')}</span>
        </button>

        <fieldset
          aria-label={t(locale, 'pause_audio_settings_aria')}
          className="mt-3 flex w-full flex-wrap items-center justify-center gap-2 border-t border-[#c8a878]/80 pt-3 [@media(max-height:480px)]:mt-2.5 [@media(max-height:480px)]:pt-2.5"
        >
          <button
            type="button"
            data-testid="pause-bgm-btn"
            aria-pressed={bgmActive}
            data-bgm-enabled={bgmEnabled ? 'true' : 'false'}
            onClick={onToggleBgm}
            className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black transition ${
              bgmActive ? 'ck-gold-btn' : 'ck-wood-btn opacity-75'
            }`}
          >
            <span>{t(locale, bgmActive ? 'pause_bgm_on' : 'pause_bgm_off')}</span>
          </button>

          <button
            type="button"
            data-testid="pause-mute-btn"
            aria-pressed={muted}
            data-muted={muted ? 'true' : 'false'}
            onClick={onToggleMuted}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition ${
              muted ? 'ck-crimson-btn' : 'ck-wood-btn'
            }`}
          >
            {muted ? (
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
                <path d="M13 7.5l4 5m0-5l-4 5" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 shrink-0 text-amber-200"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
                <path d="M13.5 7.2a4 4 0 0 1 0 5.6" />
                <path d="M15.8 5a7 7 0 0 1 0 10" />
              </svg>
            )}
            <span>{t(locale, muted ? 'pause_sound_muted' : 'pause_sound_on')}</span>
          </button>

          <button
            type="button"
            data-testid="pause-settings-btn"
            onClick={onOpenSettings}
            className="ck-wood-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black"
          >
            <HudSettingsIcon className="h-4 w-4 shrink-0" />
            <span>{t(locale, 'pause_open_settings')}</span>
          </button>
        </fieldset>
      </div>
    </div>
  );
});
