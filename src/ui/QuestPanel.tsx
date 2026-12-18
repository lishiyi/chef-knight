import { memo, useCallback, useEffect, useRef } from 'react';
import { CORE_SPRITES, getCurrencySpriteUrl, QUEST_TEMPLATES_BY_ID, t } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { QuestPinIcon } from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface QuestPanelProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClaimQuest: (questId: string) => void;
  readonly onClose: () => void;
}

const CLAIM_BTN_SELECTOR = '[data-quest-claim-btn="true"]';

/**
 * Hand-drawn warm parchment Per-Run Refreshing Quests bounty board awarding Red Gems.
 */
export const QuestPanel = memo(function QuestPanel({
  open,
  snapshot,
  onClaimQuest,
  onClose,
}: QuestPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingClaimIndexRef = useRef<number | null>(null);

  useDialogA11y({ open, containerRef, onClose });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: CLAIM_BTN_SELECTOR,
    onCancel: onClose,
  });

  // Auto-focus first claimable button when opening the quest board via gamepad
  useEffect(() => {
    if (!open) {
      pendingClaimIndexRef.current = null;
      return;
    }
    if (snapshot.lastInputKind !== 'gamepad') {
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const firstClaimBtn = container.querySelector<HTMLElement>(CLAIM_BTN_SELECTOR);
    if (firstClaimBtn) {
      firstClaimBtn.focus({ preventScroll: true });
      firstClaimBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [open, snapshot.lastInputKind]);

  // After claiming a completed quest, automatically move focus to the next claimable button
  useEffect(() => {
    if (!open) return;
    const claimedIdx = pendingClaimIndexRef.current;
    if (claimedIdx === null) return;
    pendingClaimIndexRef.current = null;

    const container = containerRef.current;
    if (!container) return;

    const quests = snapshot.activeQuests;
    let nextQuestId: string | null = null;
    for (let offset = 0; offset < quests.length; offset += 1) {
      const candidate = quests[(claimedIdx + offset) % quests.length];
      if (candidate && candidate.progress >= candidate.target) {
        nextQuestId = candidate.questId;
        break;
      }
    }

    const nextBtn =
      (nextQuestId
        ? container.querySelector<HTMLElement>(
            `[data-quest-id="${CSS.escape(nextQuestId)}"][data-quest-claim-btn="true"]`,
          )
        : null) ?? container.querySelector<HTMLElement>(CLAIM_BTN_SELECTOR);

    if (nextBtn) {
      nextBtn.focus({ preventScroll: true });
      nextBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      const closeBtn = container.querySelector<HTMLElement>(
        '[data-testid="quest-modal-close-btn"]',
      );
      closeBtn?.focus({ preventScroll: true });
    }
  }, [open, snapshot.activeQuests]);

  const handleClaimClick = useCallback(
    (questId: string, questIndex: number) => {
      pendingClaimIndexRef.current = questIndex;
      onClaimQuest(questId);
    },
    [onClaimQuest],
  );

  if (!open) {
    return null;
  }

  const locale = snapshot.locale;
  const redGemUrl = getCurrencySpriteUrl('redGems');

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quest-modal-title"
      tabIndex={-1}
      data-testid="quest-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-4 backdrop-blur-sm"
    >
      <div className="ck-parchment ck-modal-panel-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <img
              src={CORE_SPRITES.stationQuestBoard}
              alt=""
              className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <div className="min-w-0 flex-1">
              <h2
                id="quest-modal-title"
                className="flex items-center gap-1.5 truncate text-sm font-black text-amber-200 sm:text-base"
              >
                <QuestPinIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(locale, 'quests_title')}</span>
              </h2>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-amber-100/80 sm:text-xs">
                <span className="truncate">{t(locale, 'quests_subtitle')}</span>
                <img src={redGemUrl} alt="" className="inline h-4 w-4 shrink-0 object-contain" />
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="quest-modal-close-btn"
            onClick={onClose}
            aria-label={t(locale, 'quests_close_aria')}
            title={t(locale, 'close_esc_title')}
            className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {snapshot.activeQuests.map((quest, questIndex) => {
            const tpl = QUEST_TEMPLATES_BY_ID.get(quest.templateId);
            const rawTpl =
              locale === 'en'
                ? (tpl?.titleTemplateEn ?? t(locale, 'quests_fallback_title'))
                : (tpl?.titleTemplateZh ?? t(locale, 'quests_fallback_title'));
            const title = rawTpl.replace('{target}', String(quest.target));
            const ratio = Math.max(
              0,
              Math.min(1, quest.target > 0 ? quest.progress / quest.target : 0),
            );
            const ready = quest.progress >= quest.target;

            return (
              <div
                key={quest.questId}
                data-testid={`quest-card-${quest.templateId}`}
                className={`ck-parchment-card rounded-2xl p-3.5 transition ${
                  ready ? 'border-[#be123c] bg-[#fff1f2]/95 ring-2 ring-rose-400/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-[#3b200c]">{title}</span>
                      <span className="rounded-md border border-[#8c5a32] bg-[#f3e1bc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6b4226]">
                        Lv.{quest.refreshTier + 1}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#5c361a] bg-[#e5d2ab]">
                        <div
                          className={`h-full transition-[width] ${
                            ready
                              ? 'bg-gradient-to-r from-rose-500 to-rose-400'
                              : 'bg-gradient-to-r from-amber-600 to-amber-400'
                          }`}
                          style={{ width: `${Math.round(ratio * 100)}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-bold text-[#5c361a]">
                        {quest.progress}/{quest.target}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {ready ? (
                      <button
                        type="button"
                        data-quest-claim-btn="true"
                        data-quest-id={quest.questId}
                        onClick={() => handleClaimClick(quest.questId, questIndex)}
                        className="ck-crimson-btn flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black shadow"
                      >
                        <span>
                          {t(locale, 'quests_claim')} +{quest.rewardRedGems}
                        </span>
                        <img src={redGemUrl} alt="Red Gem" className="h-4 w-4 object-contain" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-xl border-2 border-[#b98a5b] bg-[#f5e6c8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#9f1239]">
                        <span>+{quest.rewardRedGems}</span>
                        <img src={redGemUrl} alt="Red Gem" className="h-4 w-4 object-contain" />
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
});
