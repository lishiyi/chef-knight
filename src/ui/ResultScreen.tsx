import type { ReadonlyGameSnapshot } from '@/game/core';

interface ResultScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onReturnToKitchen: () => void;
}

/** Run settlement overlay shell (implemented in M4). */
export function ResultScreen({
  snapshot,
  onReturnToKitchen,
}: ResultScreenProps) {
  const summary = snapshot.lastRunSummary;

  return (
    <div className="pointer-events-auto flex w-full max-w-md flex-col items-center rounded-2xl border border-amber-500/40 bg-stone-950/95 p-6 text-center shadow-2xl backdrop-blur">
      <h2 className="text-xl font-bold text-amber-200">探险结算</h2>
      <p className="mt-1 text-xs text-stone-400">
        {summary
          ? `到达第 ${summary.reachedLayer} 层 · 击败 ${summary.enemiesDefeated} 怪 · 绿宝石 +${summary.greenGemsCollected}`
          : '本轮战利品已全额保留。'}
      </p>
      <button
        type="button"
        onClick={onReturnToKitchen}
        className="mt-5 rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 transition hover:bg-amber-400"
      >
        返回厨房
      </button>
    </div>
  );
}
