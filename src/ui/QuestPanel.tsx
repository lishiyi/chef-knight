import { QUEST_TEMPLATES_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface QuestPanelProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClaimQuest: (questId: string) => void;
  readonly onClose: () => void;
}

/**
 * 100% data-driven Refreshable Quests modal awarding Red Gems (src/data/quests.ts).
 */
export function QuestPanel({
  open,
  snapshot,
  onClaimQuest,
  onClose,
}: QuestPanelProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      data-testid="quest-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-rose-500/40 bg-stone-950 text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-rose-200">
              📜 阶段任务 · Refreshable Quests
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              完成任务领取红宝石（♦️），领取后自动刷新更高阶段的新任务。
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

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {snapshot.activeQuests.map((quest) => {
            const tpl = QUEST_TEMPLATES_BY_ID.get(quest.templateId);
            const title = (
              tpl?.titleTemplateZh ?? `完成目标 {target}`
            ).replace('{target}', String(quest.target));
            const ratio = Math.max(
              0,
              Math.min(1, quest.target > 0 ? quest.progress / quest.target : 0),
            );
            const ready = quest.progress >= quest.target;

            return (
              <div
                key={quest.questId}
                data-testid={`quest-card-${quest.templateId}`}
                className={`rounded-xl border p-3.5 transition ${
                  ready
                    ? 'border-rose-400 bg-rose-500/12'
                    : 'border-stone-800 bg-stone-900/70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-100">{title}</span>
                      <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
                        Lv.{quest.refreshTier + 1}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-800">
                        <div
                          className={`h-full transition-[width] ${
                            ready ? 'bg-rose-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${Math.round(ratio * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs text-stone-300">
                        {quest.progress}/{quest.target}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {ready ? (
                      <button
                        type="button"
                        onClick={() => onClaimQuest(quest.questId)}
                        className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white shadow transition hover:bg-rose-400"
                      >
                        领取 +{quest.rewardRedGems} ♦️
                      </button>
                    ) : (
                      <span className="inline-block rounded-lg border border-stone-800 bg-stone-950 px-2.5 py-1.5 font-mono text-xs text-rose-300">
                        +{quest.rewardRedGems} ♦️
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
