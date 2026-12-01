import { ACHIEVEMENTS } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface AchievementsModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClose: () => void;
}

/** Displays all 9 original Steam achievements and unlock progress. */
export function AchievementsModal({
  open,
  snapshot,
  onClose,
}: AchievementsModalProps) {
  if (!open) {
    return null;
  }

  const unlockedCount = snapshot.unlockedAchievements.length;

  return (
    <div
      data-testid="achievements-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-stone-950 text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-amber-200">
              🏆 原版成就清单 · {unlockedCount}/{ACHIEVEMENTS.length}
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              对应 Steam 原版 9 项完整成就路径。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2 overflow-y-auto p-4">
          {ACHIEVEMENTS.map((ach) => {
            const done = snapshot.unlockedAchievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                data-testid={`ach-${ach.id}`}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                  done
                    ? 'border-amber-400/70 bg-amber-500/12'
                    : 'border-stone-800 bg-stone-900/60 opacity-65'
                }`}
              >
                <div>
                  <div className="font-semibold text-stone-100">
                    {done ? '🏆' : '🔒'} {ach.name}{' '}
                    <span className="text-stone-400">· {ach.nameZh}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-stone-400">
                    {ach.conditionZh}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10px] ${
                    done
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-stone-800 text-stone-500'
                  }`}
                >
                  {done ? '已解锁' : '未达成'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
