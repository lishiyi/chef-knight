interface IntroComicModalProps {
  readonly open: boolean;
  readonly onContinue: () => void;
}

/**
 * Light 4-panel wordless opening comic matching the Family Reunion Ending
 * (Phase 0 §2.1: cooking at home -> missing ingredients -> goblin dungeon hunt -> dream feast).
 */
export function IntroComicModal({ open, onContinue }: IntroComicModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="intro-comic-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-xl flex-col items-center rounded-2xl border-2 border-amber-400/80 bg-stone-950 p-6 text-center shadow-2xl">
        <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-0.5 text-xs font-bold text-amber-300">
          📖 冒险序章 · Chef Knight
        </span>
        <h2 className="mt-2 text-2xl font-bold text-amber-100">
          为了家人的丰盛晚餐，出发！
        </h2>
        <p className="mt-1 text-xs text-stone-400">
          家中厨房缺少地牢珍稀食材——拿起锅铲深入四大生态洞窟，顺便在哥布林小馆卖菜筹资变强！
        </p>

        <div className="mt-5 grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/85 p-3">
            <span className="text-3xl">🏠🍲❓</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              1. 开饭缺食材
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/85 p-3">
            <span className="text-3xl">👨‍🍳⚔️🍄</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              2. 下地牢狩猎
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-stone-800 bg-stone-900/85 p-3">
            <span className="text-3xl">🍲🪙👺</span>
            <span className="mt-2 text-[11px] font-medium text-stone-300">
              3. 卖菜点炉灶
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-amber-500/40 bg-amber-950/30 p-3">
            <span className="text-3xl">🍕❤️🏠</span>
            <span className="mt-2 text-[11px] font-semibold text-amber-200">
              4. 团圆披萨宴
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="intro-comic-start-btn"
          onClick={onContinue}
          className="mt-6 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-stone-950 shadow transition hover:bg-amber-400"
        >
          🍳 拿起锅铲，开始营业！
        </button>
      </div>
    </div>
  );
}
