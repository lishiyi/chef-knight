interface EndingModalProps {
  readonly open: boolean;
  readonly onContinueEndless: () => void;
}

/**
 * Cozy 4-panel comic-inspired reunion ending card triggered on first
 * Candy Caverns Layer 4 clear ("It's Pizza Time"), followed by endless play.
 */
export function EndingModal({ open, onContinueEndless }: EndingModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="ending-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-xl flex-col items-center rounded-2xl border-2 border-amber-400 bg-stone-950 p-6 text-center shadow-2xl">
        <span className="rounded-full border border-amber-400/60 bg-amber-500/15 px-3 py-0.5 text-xs font-bold text-amber-300">
          🍕 It&apos;s Pizza Time · 团圆结局
        </span>
        <h2 className="mt-2 text-2xl font-bold text-amber-100">
          地牢大厨的丰盛团圆宴！
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          集齐四大生态洞窟珍稀食材后，大厨骑士终于为家人端上了热气腾腾的终极地牢盛宴披萨。
        </p>

        {/* Light 4-panel wordless comic story strip */}
        <div className="mt-5 grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <span className="text-3xl">🍄🦐🌺🍬</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              集齐四区奇珍
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <span className="text-3xl">👨‍🍳🔥🍳</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              猛火烹制盛宴
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/80 p-3">
            <span className="text-3xl">🍕✨🍲</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              团圆披萨出炉
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-amber-500/40 bg-amber-950/30 p-3">
            <span className="text-3xl">🏠❤️👨‍👩‍👧‍👦</span>
            <span className="mt-2 text-[11px] font-semibold text-amber-200">
              全家欢聚一堂
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onContinueEndless}
          className="mt-6 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-stone-950 shadow transition hover:bg-amber-400"
        >
          🎉 继续无限游玩
        </button>
      </div>
    </div>
  );
}
