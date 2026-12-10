import { memo, useRef } from 'react';
import { type Locale, t } from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';

interface RotateOverlayProps {
  readonly locale: Locale;
  readonly onDismiss: () => void;
}

/**
 * Friendly landscape orientation prompt shown on portrait phones.
 * Includes a "Continue in portrait anyway" option so users are never hard-locked.
 */
export const RotateOverlay = memo(function RotateOverlay({
  locale,
  onDismiss,
}: RotateOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open: true, containerRef, onClose: onDismiss });

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-overlay-title"
      tabIndex={-1}
      data-testid="rotate-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/92 p-6 backdrop-blur-sm"
    >
      <div className="ck-parchment flex max-w-xs flex-col items-center rounded-3xl px-6 py-7 text-center">
        <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#3b2314] bg-amber-200/80 shadow-inner">
          <svg
            viewBox="0 0 48 48"
            className="h-10 w-10 animate-pulse text-[#5c2d0e]"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="14" y="6" width="20" height="32" rx="4" />
            <circle cx="24" cy="33" r="1.5" fill="currentColor" />
            <path d="M6 26a18 18 0 0 0 10 15" />
            <path d="M12 42l4-1-1-4" />
            <path d="M42 22A18 18 0 0 0 32 7" />
            <path d="M36 6l-4 1 1 4" />
          </svg>
        </div>

        <h2 id="rotate-overlay-title" className="text-lg font-black text-[#2b1507]">
          {t(locale, 'mobile_rotate_title')}
        </h2>
        <p className="mt-2 text-xs leading-relaxed font-bold text-[#6b4226]">
          {t(locale, 'mobile_rotate_desc')}
        </p>

        <button
          type="button"
          data-testid="rotate-overlay-dismiss"
          onClick={onDismiss}
          className="ck-wood-btn mt-5 rounded-xl px-4 py-2 text-xs font-bold"
        >
          {t(locale, 'mobile_rotate_continue')}
        </button>
      </div>
    </div>
  );
});
