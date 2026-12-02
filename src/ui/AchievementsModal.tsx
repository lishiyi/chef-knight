import { ACHIEVEMENTS, CORE_SPRITES, getAchievementSpriteUrl } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface AchievementsModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClose: () => void;
}

/** Cozy parchment ledger displaying all 9 original Steam achievements and unlock progress. */
export function AchievementsModal({
  open,
  snapshot,
  onClose,
}: AchievementsModalProps) {
  if (!open) {
    return null;
  }

  const unlockedCount = snapshot.unlockedAchievements.length;
  const pct = Math.round((unlockedCount / Math.max(1, ACHIEVEMENTS.length)) * 100);

  return (
    <div
      data-testid="achievements-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-4 backdrop-blur-sm"
    >
      <div className="ck-parchment flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <img
              src={CORE_SPRITES.chefKnight}
              alt=""
              className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-black text-amber-200 sm:text-base">
                🏆 大厨荣誉册 · {unlockedCount}/{ACHIEVEMENTS.length}
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-amber-100/80 sm:text-xs">
                对应 Steam 原版 9 项完整成就路径（达成度 {pct}%）。
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="achievements-close-btn"
            onClick={onClose}
            aria-label="关闭成就"
            title="关闭 (Esc)"
            className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
          >
            ✕
          </button>
        </div>

        <div className="border-b-2 border-[#d4b88c] bg-[#f4e4c4] px-5 py-2.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#5c361a] bg-[#e2cba1]">
            <div
              className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300 transition-[width]"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="space-y-2.5 overflow-y-auto p-4">
          {ACHIEVEMENTS.map((ach) => {
            const done = snapshot.unlockedAchievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                data-testid={`ach-${ach.id}`}
                className={`ck-parchment-card flex items-center justify-between gap-3 rounded-2xl p-3 text-xs transition ${
                  done
                    ? 'border-[#b45309] bg-[#fffbeb] ring-1 ring-amber-400/60'
                    : 'opacity-75 saturate-75'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 shadow-inner ${
                      done
                        ? 'border-[#b45309] bg-gradient-to-b from-amber-100 to-amber-300'
                        : 'border-[#9c7852] bg-[#e8d5b0]'
                    }`}
                  >
                    <img
                      src={getAchievementSpriteUrl(ach.id)}
                      alt=""
                      className={`h-7 w-7 object-contain ${done ? '' : 'opacity-45 grayscale'}`}
                    />
                    <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#3b2314] bg-[#fffbeb] text-[9px]">
                      {done ? '🏆' : '🔒'}
                    </span>
                  </div>
                  <div>
                    <div className="font-black text-[#3b200c]">
                      {ach.name}{' '}
                      <span className="font-bold text-[#7c5130]">
                        · {ach.nameZh}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-[#6b4226]">
                      {ach.conditionZh}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    done
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                      : 'border-[#a6835c] bg-[#efe0bf] text-[#7c5130]'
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

