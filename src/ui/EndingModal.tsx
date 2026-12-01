import { ART_ASSETS } from '@/data';

interface EndingModalProps {
  readonly open: boolean;
  readonly onContinueEndless: () => void;
}

const ENDING_CAPTIONS = [
  '1. 满载四区奇珍食材',
  '2. 猛火抛面施展厨艺',
  '3. 终极地牢披萨出炉',
  '4. 全家烛光欢聚一堂',
] as const;

/**
 * Hand-drawn 4-panel Family Reunion Ending comic (ending_comic.jpg)
 * triggered on first Candy Caverns Layer 4 clear ("It's Pizza Time").
 */
export function EndingModal({ open, onContinueEndless }: EndingModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="ending-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/85 p-4 backdrop-blur-sm"
    >
      <div className="ck-parchment flex w-full max-w-3xl flex-col items-center overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex w-full items-center justify-between px-6 py-3">
          <span className="text-sm font-black tracking-wide text-amber-200">
            🍕 It&apos;s Pizza Time · 团圆结局
          </span>
          <span className="text-xs text-amber-100/85">
            地牢大厨的丰盛团圆宴！
          </span>
        </div>

        <div className="flex w-full flex-col items-center p-5">
          <div className="w-full overflow-hidden rounded-2xl border-[3px] border-[#3b2314] bg-[#f8edd5] shadow-lg">
            <img
              src={ART_ASSETS.endingComic}
              alt="Chef Knight Family Reunion Ending Comic"
              className="block w-full object-cover"
            />
          </div>

          <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {ENDING_CAPTIONS.map((cap) => (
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
            onClick={onContinueEndless}
            className="ck-gold-btn mt-4 rounded-xl px-7 py-2.5 text-sm font-black"
          >
            🎉 继续无限游玩
          </button>
        </div>
      </div>
    </div>
  );
}
