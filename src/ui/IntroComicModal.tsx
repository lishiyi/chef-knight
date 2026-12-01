import { ART_ASSETS } from '@/data';

interface IntroComicModalProps {
  readonly open: boolean;
  readonly onContinue: () => void;
}

const INTRO_CAPTIONS = [
  '1. 家中开饭缺食材',
  '2. 背上锅铲闯地牢',
  '3. 哥布林小馆卖料理',
  '4. 目标：团圆披萨宴',
] as const;

/**
 * Hand-drawn 4-panel wordless opening storybook comic (intro_comic.jpg)
 * framed on warm cream parchment paper.
 */
export function IntroComicModal({ open, onContinue }: IntroComicModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="intro-comic-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/82 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[94dvh] w-full max-w-3xl flex-col items-center overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex w-full shrink-0 items-center justify-between px-4 py-2 sm:px-6 sm:py-3">
          <span className="text-xs font-black tracking-wide text-amber-200 sm:text-sm">
            📖 冒险序章 · Chef Knight
          </span>
          <span className="text-[11px] text-amber-100/80 sm:text-xs">
            无文字手绘分镜 · 为了家人的丰盛晚餐！
          </span>
        </div>

        <div className="flex w-full flex-1 flex-col items-center overflow-y-auto p-3 sm:p-5">
          <div className="w-full overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-lg">
            <img
              src={ART_ASSETS.introComic}
              alt="Chef Knight Opening 4-Panel Comic"
              className="mx-auto block max-h-[44dvh] w-full object-contain"
            />
          </div>

          <div className="mt-2 grid w-full grid-cols-2 gap-1.5 sm:mt-3 sm:grid-cols-4 sm:gap-2">
            {INTRO_CAPTIONS.map((cap) => (
              <div
                key={cap}
                className="rounded-lg border border-[#a87c4f]/60 bg-[#fff9ec] px-2 py-1 text-center text-[10px] font-bold text-[#4a2b14] sm:text-[11px]"
              >
                {cap}
              </div>
            ))}
          </div>

          <button
            type="button"
            data-testid="intro-comic-start-btn"
            onClick={onContinue}
            className="ck-gold-btn mt-2.5 shrink-0 rounded-xl px-6 py-2 text-xs font-black sm:mt-4 sm:px-7 sm:py-2.5 sm:text-sm"
          >
            🍳 拿起锅铲，开始营业！
          </button>
        </div>
      </div>
    </div>
  );
}
