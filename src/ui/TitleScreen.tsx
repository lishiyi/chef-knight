import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterKitchen: () => void;
  readonly onReplayIntro: () => void;
  readonly onResetSave: () => void;
}

/** v1.0-clone-baseline Title screen supporting continue, intro comic replay, and fresh save reset. */
export function TitleScreen({
  snapshot,
  onEnterKitchen,
  onReplayIntro,
  onResetSave,
}: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;
  const hasProgress = snapshot.hasExistingSaveProgress;

  return (
    <div className="pointer-events-auto flex flex-col items-center justify-center rounded-2xl border border-amber-500/35 bg-stone-950/92 px-8 py-7 text-center shadow-2xl backdrop-blur">
      <div className="mb-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-0.5 text-xs font-semibold text-amber-300">
        v1.0-clone-baseline · 原版 1:1 完整复刻
      </div>
      <h1 className="text-3xl font-bold tracking-tight text-amber-100">
        地牢大厨 · Chef Knight
      </h1>
      <p className="mt-2 max-w-md text-sm text-stone-400">
        4 大生态区域 × 4 层、12 种怪物与专属食材、16 道料理、四向炉灶技能树、4 大招牌技能、哥布林厨师帮手、双场景配乐与 9 项原版成就完整还原。
      </p>

      <div className="mt-4 flex flex-wrap justify-center gap-2 font-mono text-xs text-stone-300">
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          {counts.biomes} 区 · {counts.enemies} 怪 · {counts.recipes} 菜
        </span>
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          炉灶树 {counts.skillNodes} 节点
        </span>
        <span className="rounded border border-stone-800 bg-stone-900 px-2.5 py-1">
          成就 {snapshot.unlockedAchievements.length}/{counts.achievements}
        </span>
        <span
          className={`rounded border px-2.5 py-1 ${
            ok
              ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-300'
              : 'border-rose-700/60 bg-rose-950/50 text-rose-300'
          }`}
        >
          Data: {ok ? 'OK' : 'FAIL'}
        </span>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onEnterKitchen}
          className="rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-semibold text-stone-950 shadow transition hover:bg-amber-400"
        >
          {hasProgress ? '继续大厨冒险' : '进入大厨厨房'}
        </button>
        {snapshot.introSeen && (
          <button
            type="button"
            onClick={onReplayIntro}
            className="rounded-lg border border-stone-700 bg-stone-900 px-4 py-2.5 text-xs font-medium text-stone-200 transition hover:border-amber-500/60"
          >
            📖 重看序章漫画
          </button>
        )}
        {hasProgress && (
          <button
            type="button"
            onClick={onResetSave}
            className="rounded-lg border border-rose-800/70 bg-rose-950/50 px-4 py-2.5 text-xs font-medium text-rose-200 transition hover:bg-rose-900/60"
          >
            清空存档重开
          </button>
        )}
      </div>
      <p className="mt-3 text-xs text-stone-500">
        WASD 移动 · 左键 / <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">Space</kbd> 挥砍 ·{' '}
        <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">E</kbd> 交互 ·{' '}
        <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">F1</kbd> /{' '}
        <kbd className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-stone-300">`</kbd> 调试面板
      </p>
    </div>
  );
}
