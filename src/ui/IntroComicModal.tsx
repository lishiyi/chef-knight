import { ART_ASSETS } from '@/data';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface IntroComicModalProps {
  readonly open: boolean;
  readonly onContinue: () => void;
}

const INTRO_CAPTIONS = [
  '1. 家中开饭缺食材',
  '2. 背上锅铲闯地牢',
  '3. 哥布林小馆卖料理',
  '4. 目标：八境团圆宴',
] as const;

/**
 * Hand-drawn 4-panel wordless opening storybook comic (intro_comic.jpg)
 * framed on warm cream parchment paper.
 */
export function IntroComicModal({ open, onContinue }: IntroComicModalProps) {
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
      data-testid="intro-comic-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/82 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl sm:max-h-[94dvh] sm:rounded-3xl [@media(max-height:500px)]:max-w-4xl">
        <div className="ck-wood-header flex w-full shrink-0 items-center justify-between gap-2 px-4 py-2 sm:px-6 sm:py-3 [@media(max-height:500px)]:py-1.5">
          <span className="truncate text-xs font-black tracking-wide text-amber-200 sm:text-sm">
            📖 冒险序章
          </span>
          <span className="truncate text-[10px] text-amber-100/80 sm:text-xs">
            为了家人的丰盛晚餐！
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
              {INTRO_CAPTIONS.map((cap) => (
                <div
                  key={cap}
                  className="rounded-lg border border-[#a87c4f]/60 bg-[#fff9ec] px-1.5 py-1 text-center text-[10px] leading-tight font-bold text-[#4a2b14] sm:px-2 sm:text-[11px] [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5 [@media(max-height:500px)]:text-left"
                >
                  {cap}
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
                🍳 拿起锅铲，开始营业！
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
