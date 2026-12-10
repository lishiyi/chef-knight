import { useRef } from 'react';
import { ART_ASSETS, type Locale, type TranslationKey, t } from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface IntroComicModalProps {
  readonly open: boolean;
  readonly locale?: Locale;
  readonly onContinue: () => void;
}

const INTRO_CAPTION_KEYS: readonly TranslationKey[] = [
  'intro_panel_1',
  'intro_panel_2',
  'intro_panel_3',
  'intro_panel_4',
];

/**
 * Hand-drawn 4-panel wordless opening storybook comic (intro_comic.jpg)
 * framed on warm cream parchment paper.
 */
export function IntroComicModal({ open, locale = 'zh', onContinue }: IntroComicModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, onClose: onContinue });

  useGamepadNavigation({
    enabled: open,
    onConfirm: onContinue,
    onCancel: onContinue,
    onStart: onContinue,
  });

  if (!open) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-comic-modal-title"
      tabIndex={-1}
      data-testid="intro-comic-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/82 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl sm:max-h-[94dvh] sm:rounded-3xl [@media(max-height:500px)]:max-w-4xl">
        <div className="ck-wood-header flex w-full shrink-0 items-center justify-between gap-2 px-4 py-2 sm:px-6 sm:py-3 [@media(max-height:500px)]:py-1.5">
          <span
            id="intro-comic-modal-title"
            className="truncate text-xs font-black tracking-wide text-amber-200 sm:text-sm"
          >
            {t(locale, 'intro_badge')}
          </span>
          <span className="truncate text-[10px] text-amber-100/80 sm:text-xs">
            {t(locale, 'intro_title')}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3 sm:p-5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:overflow-hidden [@media(max-height:500px)]:p-2.5">
          {/* Full-width 4-panel hand-drawn comic (fills 100% cleanly on both desktop vertical & phone landscape) */}
          <div className="w-full overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-lg [@media(max-height:500px)]:flex [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:items-center [@media(max-height:500px)]:justify-center">
            <img
              src={ART_ASSETS.introComic}
              alt="Chef Knight Opening 4-Panel Comic"
              className="block h-auto w-full object-cover [@media(max-height:500px)]:h-full [@media(max-height:500px)]:w-full [@media(max-height:500px)]:object-contain"
            />
          </div>

          <div className="flex flex-col gap-2.5 [@media(max-height:500px)]:w-48 [@media(max-height:500px)]:shrink-0 [@media(max-height:500px)]:justify-between">
            <div className="grid w-full grid-cols-4 gap-1.5 sm:gap-2 [@media(max-height:500px)]:grid-cols-1 [@media(max-height:500px)]:gap-1.5">
              {INTRO_CAPTION_KEYS.map((key) => (
                <div
                  key={key}
                  className="rounded-lg border border-[#a87c4f]/60 bg-[#fff9ec] px-1.5 py-1 text-center text-[10px] leading-tight font-bold text-[#4a2b14] sm:px-2 sm:text-[11px] [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5 [@media(max-height:500px)]:text-left"
                >
                  {t(locale, key)}
                </div>
              ))}
            </div>

            <div className="flex shrink-0 justify-center pt-0.5 [@media(max-height:500px)]:pt-0">
              <button
                type="button"
                data-testid="intro-comic-start-btn"
                onClick={onContinue}
                className="ck-gold-btn rounded-xl px-6 py-2 text-xs font-black sm:px-7 sm:py-2.5 sm:text-sm [@media(max-height:500px)]:w-full [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-2"
              >
                {t(locale, 'intro_start_btn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
