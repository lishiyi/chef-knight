import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterKitchen: () => void;
}

/** Title screen shell (expanded in M4). */
export function TitleScreen({ snapshot, onEnterKitchen }: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;

  return (
    <div className="pointer-events-auto flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-stone-950/90 px-8 py-7 text-center shadow-2xl backdrop-blur">
      <div className="mb-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-0.5 text-xs font-medium text-amber-300">
        Phase 2 · M3 烹饪与卖菜闭环
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-amber-100">
        地牢大厨 · Chef Knight
      </h1>
      <p className="mt-2 max-w-md text-sm text-stone-400">
        打怪掉食材 → 回厨房大锅自动投料烹煮 → 菜谱书自由切换配方 → 端菜上柜台卖给排队哥布林赚金币！
      </p>

      <div className="mt-4 flex flex-wrap justify-center gap-2 font-mono text-xs text-stone-300">
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          Biomes: {counts.biomes}
        </span>
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          Enemies: {counts.enemies}
        </span>
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          Recipes: {counts.recipes}
        </span>
        <span
          className={`rounded border px-2.5 py-1 ${
            ok
              ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-300'
              : 'border-rose-700/60 bg-rose-950/50 text-rose-300'
          }`}
        >
          Data Check: {ok ? 'OK' : 'FAIL'}
        </span>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={onEnterKitchen}
          className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-stone-950 shadow transition hover:bg-amber-400"
        >
          进入大厨厨房
        </button>
      </div>
      <p className="mt-3 text-xs text-stone-500">
        按 <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">F1</kbd> 或{' '}
        <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">`</kbd>{' '}
        打开右侧 Debug 面板
      </p>
    </div>
  );
}
