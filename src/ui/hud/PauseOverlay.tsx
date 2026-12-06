import { memo, useRef } from 'react';
import { type Locale, t } from '@/data';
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
      data-testid="pause-overlay"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/65 p-4 backdrop-blur-xs"
    >
      <div className="ck-parchment flex max-w-sm flex-col items-center rounded-3xl px-7 py-6 text-center">
        <div className="text-2xl font-black text-[#2b1507]">⏸️ {t(locale, 'hud_paused_title')}</div>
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
