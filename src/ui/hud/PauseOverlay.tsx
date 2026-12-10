import { memo, useRef } from 'react';
import { type Locale, t } from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

export interface PauseOverlayProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly onResume: () => void;
}

/** Dungeon Auto-Pause / Manual Pause Resume Overlay. */
export const PauseOverlay = memo(function PauseOverlay({
  open,
  locale,
  onResume,
}: PauseOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, onClose: onResume });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    onConfirm: onResume,
    onCancel: onResume,
    onStart: onResume,
  });

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-overlay-title"
      tabIndex={-1}
      data-testid="pause-overlay"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/65 p-4 backdrop-blur-xs"
    >
      <div className="ck-parchment flex max-w-sm flex-col items-center rounded-3xl px-7 py-6 text-center">
        <div id="pause-overlay-title" className="text-2xl font-black text-[#2b1507]">
          ⏸️ {t(locale, 'hud_paused_title')}
        </div>
        <p className="mt-2 text-xs font-bold text-[#6b4226]">{t(locale, 'hud_paused_desc')}</p>
        <button
          type="button"
          onClick={onResume}
          className="ck-gold-btn mt-4 rounded-xl px-7 py-2 text-sm font-black"
        >
          ▶ {t(locale, 'hud_resume')}
        </button>
      </div>
    </div>
  );
});
