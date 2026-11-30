import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterKitchen: () => void;
}

/** Phase 1 minimal title shell (expanded in M4). */
export function TitleScreen({ snapshot, onEnterKitchen }: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;

  return (
    <div className="pointer-events-auto flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-stone-950/90 px-8 py-7 text-center shadow-2xl backdrop-blur">
      <div className="mb-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-0.5 text-xs font-medium text-amber-300">
        Phase 1 工程脚手架已就绪
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-amber-100">
        地牢大厨 · Chef Knight
      </h1>
      <p className="mt-2 max-w-md text-sm text-stone-400">
        1:1 原版架构底座：Canvas 2D 固定步长循环 + 纯 TS 核心层 + 100% 数据驱动配置 + React UI 解耦。
      </p>

      <div className="mt-4 flex flex-wrap justify-center gap-2 font-mono text-xs text-stone-300">
        <span className="rounded bg-stone-900 px-2.5 py-1 border border-stone-800">
          Biomes: {counts.biomes}
        </span>
        <span className="rounded bg-stone-900 px-2.5 py-1 border border-stone-800">
          Enemies: {counts.enemies}
        </span>
        <span className="rounded bg-stone-900 px-2.5 py-1 border border-stone-800">
          Recipes: {counts.recipes}
        </span>
        <span className="rounded bg-stone-900 px-2.5 py-1 border border-stone-800">
          Skill Nodes: {counts.skillNodes}
        </span>
        <span
          className={`rounded px-2.5 py-1 border ${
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
          进入厨房场景骨架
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
