import { BIOMES_BY_ID, INGREDIENTS_BY_ID, RECIPES_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot, RunEndReason } from '@/game/core';

interface ResultScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onReturnToKitchen: () => void;
  readonly onRetryDungeon: () => void;
}

const REASON_META: Record<
  RunEndReason,
  { readonly badge: string; readonly title: string; readonly accent: string }
> = {
  biome_cleared: {
    badge: '👑 区域通关',
    title: '满载而归！成功开启第 4 层大宝箱',
    accent: 'border-amber-400 text-amber-200',
  },
  timeout: {
    badge: '⏱ 时间耗尽',
    title: '探险倒计时结束，战利品已全额带回',
    accent: 'border-sky-400/70 text-sky-200',
  },
  player_ko: {
    badge: '❤️ 体力耗尽',
    title: '紧急撤回厨房，本轮战利品全额保留',
    accent: 'border-rose-400/70 text-rose-200',
  },
  manual_exit: {
    badge: '🚪 主动撤离',
    title: '提前返回厨房准备烹饪',
    accent: 'border-stone-500 text-stone-200',
  },
};

/** Full v1.0 single-run settlement overlay showing loot, gems, scrolls, newly unlocked biome, and quest alerts. */
export function ResultScreen({
  snapshot,
  onReturnToKitchen,
  onRetryDungeon,
}: ResultScreenProps) {
  const summary = snapshot.lastRunSummary;
  const meta = REASON_META[summary?.reason ?? 'timeout'];
  const biome = summary ? BIOMES_BY_ID.get(summary.biomeId) : null;
  const newlyUnlockedBiome = summary?.newlyUnlockedBiomeId
    ? BIOMES_BY_ID.get(summary.newlyUnlockedBiomeId)
    : null;
  const nextTargetBiome = BIOMES_BY_ID.get(snapshot.selectedBiomeId);
  const collectedEntries = summary
    ? Object.entries(summary.collectedIngredients).filter(([, qty]) => qty > 0)
    : [];

  return (
    <div
      data-testid="result-screen"
      className={`pointer-events-auto flex w-full max-w-md flex-col items-center rounded-2xl border bg-stone-950/95 p-6 text-center shadow-2xl backdrop-blur ${meta.accent}`}
    >
      <span className="rounded-full border border-current/40 bg-stone-900 px-3 py-0.5 text-xs font-semibold">
        {meta.badge}
      </span>
      <h2 className="mt-2 text-lg font-bold text-stone-100">{meta.title}</h2>

      {newlyUnlockedBiome && (
        <div
          data-testid="result-biome-unlocked"
          className="mt-3 w-full rounded-xl border border-amber-400/70 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200"
        >
          🎉 已解锁新生态区域：{newlyUnlockedBiome.order}.{' '}
          {newlyUnlockedBiome.nameZh}（{newlyUnlockedBiome.name}）！
        </div>
      )}

      {summary && (
        <div className="mt-4 w-full space-y-3 text-left">
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-stone-800 bg-stone-900/70 p-3 text-center font-mono text-xs">
            <div>
              <div className="text-[10px] text-stone-400">到达进度</div>
              <div className="mt-0.5 font-bold text-amber-200">
                {biome?.nameZh ?? summary.biomeId} {summary.reachedLayer}/4
              </div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">击败怪物</div>
              <div className="mt-0.5 font-bold text-stone-100">
                ⚔️ {summary.enemiesDefeated}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-stone-400">获得绿宝石</div>
              <div className="mt-0.5 font-bold text-emerald-300">
                💚 +{summary.greenGemsCollected}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-stone-800 bg-stone-900/50 p-3">
            <div className="text-xs font-semibold text-stone-400">
              本轮收集食材（已自动入包）
            </div>
            {collectedEntries.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {collectedEntries.map(([id, qty]) => {
                  const def = INGREDIENTS_BY_ID.get(id);
                  return (
                    <span
                      key={id}
                      className="rounded border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-xs text-stone-200"
                    >
                      {def?.visual.icon ?? '🧺'} {def?.nameZh ?? id} ×{qty}
                    </span>
                  );
                })}
              </div>
            ) : (
              <div className="mt-1.5 text-xs text-stone-500">本轮未拾取到食材</div>
            )}
          </div>

          {summary.unlockedRecipeIds.length > 0 && (
            <div className="rounded-xl border border-violet-500/40 bg-violet-950/30 p-3">
              <div className="text-xs font-semibold text-violet-200">
                📜 新解锁菜谱卷轴
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {summary.unlockedRecipeIds.map((rid) => {
                  const rec = RECIPES_BY_ID.get(rid);
                  return (
                    <span
                      key={rid}
                      className="rounded border border-violet-500/50 bg-stone-950 px-2 py-0.5 text-xs text-violet-100"
                    >
                      {rec?.visual.icon ?? '🍲'} {rec?.nameZh ?? rid}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {snapshot.claimableQuestCount > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
              ♦️ 有 <span className="font-bold">{snapshot.claimableQuestCount}</span>{' '}
              个阶段任务已完成，回厨房打开任务板即可领取红宝石！
            </div>
          )}
        </div>
      )}

      <div className="mt-6 flex w-full gap-3">
        <button
          type="button"
          onClick={onReturnToKitchen}
          className="flex-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 shadow transition hover:bg-amber-400"
        >
          🍲 返回厨房煮菜
        </button>
        <button
          type="button"
          onClick={onRetryDungeon}
          className="rounded-lg border border-stone-700 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-stone-200 transition hover:border-amber-500/60"
        >
          ⚔️ {nextTargetBiome ? `出征：${nextTargetBiome.nameZh}` : '再来一局'}
        </button>
      </div>
    </div>
  );
}
