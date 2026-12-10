import { useRef } from 'react';
import { ART_ASSETS, type Locale, type TranslationKey, t } from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface EndingModalProps {
  readonly open: boolean;
  readonly locale?: Locale;
  readonly onContinueEndless: () => void;
}

const ENDING_CAPTION_KEYS: readonly TranslationKey[] = [
  'ending_panel_1',
  'ending_panel_2',
  'ending_panel_3',
  'ending_panel_4',
];

/**
 * Hand-drawn 4-panel Family Reunion Ending comic (ending_comic.webp)
 * triggered when the player hosts the Grand Family Reunion Feast in the Kitchen
 * after clearing all available biomes and gathering 1 rare T3 ingredient per biome.
 */
export function EndingModal({ open, locale = 'zh', onContinueEndless }: EndingModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, onClose: onContinueEndless });

  useGamepadNavigation({
    enabled: open,
    onConfirm: onContinueEndless,
    onCancel: onContinueEndless,
    onStart: onContinueEndless,
  });

  if (!open) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ending-modal-title"
      tabIndex={-1}
      data-testid="ending-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/85 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl sm:max-h-[94dvh] sm:rounded-3xl [@media(max-height:500px)]:max-w-4xl">
        <div className="ck-wood-header flex w-full shrink-0 items-center justify-between gap-2 px-4 py-2 sm:px-6 sm:py-3 [@media(max-height:500px)]:py-1.5">
          <span
            id="ending-modal-title"
            className="truncate text-xs font-black tracking-wide text-amber-200 sm:text-sm"
          >
            {t(locale, 'ending_badge')}
          </span>
          <span className="truncate text-[10px] text-amber-100/85 sm:text-xs">
            {t(locale, 'ending_title')}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3 sm:p-5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:overflow-hidden [@media(max-height:500px)]:p-2.5">
          <div className="w-full overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-lg [@media(max-height:500px)]:flex [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:items-center [@media(max-height:500px)]:justify-center">
            <img
              src={ART_ASSETS.endingComic}
              alt="Chef Knight Family Reunion Ending Comic"
              className="block h-auto w-full object-cover [@media(max-height:500px)]:h-full [@media(max-height:500px)]:w-full [@media(max-height:500px)]:object-contain"
            />
          </div>

          <div className="flex flex-col gap-2.5 [@media(max-height:500px)]:w-48 [@media(max-height:500px)]:shrink-0 [@media(max-height:500px)]:justify-between">
            <div className="grid w-full grid-cols-4 gap-1.5 sm:gap-2 [@media(max-height:500px)]:grid-cols-1 [@media(max-height:500px)]:gap-1.5">
              {ENDING_CAPTION_KEYS.map((key) => (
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
                onClick={onContinueEndless}
                className="ck-gold-btn rounded-xl px-6 py-2 text-xs font-black sm:px-7 sm:py-2.5 sm:text-sm [@media(max-height:500px)]:w-full [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-2"
              >
                {t(locale, 'ending_continue_btn')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
