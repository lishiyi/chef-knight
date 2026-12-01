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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/82 p-4 backdrop-blur-sm"
    >
      <div className="ck-parchment flex w-full max-w-3xl flex-col items-center overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex w-full items-center justify-between px-6 py-3">
          <span className="text-sm font-black tracking-wide text-amber-200">
            📖 冒险序章 · Chef Knight
          </span>
          <span className="text-xs text-amber-100/80">
            无文字手绘分镜 · 为了家人的丰盛晚餐！
          </span>
        </div>

        <div className="flex w-full flex-col items-center p-5">
          <div className="w-full overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-lg">
            <img
              src={ART_ASSETS.introComic}
              alt="Chef Knight Opening 4-Panel Comic"
              className="block w-full object-cover"
            />
          </div>

          <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {INTRO_CAPTIONS.map((cap) => (
              <div
                key={cap}
                className="rounded-lg border border-[#a87c4f]/60 bg-[#fff9ec] px-2 py-1 text-center text-[11px] font-bold text-[#4a2b14]"
              >
                {cap}
              </div>
            ))}
          </div>

          <button
            type="button"
            data-testid="intro-comic-start-btn"
            onClick={onContinue}
            className="ck-gold-btn mt-4 rounded-xl px-7 py-2.5 text-sm font-black"
          >
            🍳 拿起锅铲，开始营业！
          </button>
        </div>
      </div>
    </div>
  );
}
