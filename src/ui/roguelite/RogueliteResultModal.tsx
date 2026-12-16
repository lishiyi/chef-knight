import { useMemo, useRef } from 'react';
import { CORE_SPRITES, t } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { ROGUELITE_MAX_RUN_HISTORY } from '@/game/roguelite/RogueliteSaveStore';
import { HearthFlameIcon, MapScrollIcon, TrophyCupIcon } from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import { RogueliteRunSummaryBody, type RogueliteRunSummaryData } from './RogueliteRunSummaryBody';

export interface RogueliteResultModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly returnTarget: 'title' | 'kitchen';
  readonly onPlayAgain: () => void;
  readonly onExit: () => void;
}

/**
 * Detailed settlement modal shown upon clearing Wave 8-3 (victory) or losing all HP (defeat).
 * Renders the shared 4-section `RogueliteRunSummaryBody` (overview, telemetry & damage split,
 * final stats grid, and full build showcase) with gamepad navigation & right-stick scrolling.
 */
export function RogueliteResultModal({
  open,
  snapshot,
  compact = false,
  returnTarget,
  onPlayAgain,
  onExit,
}: RogueliteResultModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useDialogA11y({ open, containerRef, closeOnEscape: false });
  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: '[data-testid="roguelite-result-retry-btn"]',
    onCancel: onExit,
  });

  const rl = snapshot.rogueliteCold;
  const isVictory = rl.phase === 'victory';
  const isNewBestScore = rl.score > 0 && rl.score >= rl.meta.bestScore;

  const summaryData = useMemo<RogueliteRunSummaryData>(
    () => ({
      cleared: isVictory,
      score: rl.score,
      isNewBestScore,
      reachedWave: rl.currentWave,
      totalWaves: rl.totalWaves,
      stageIndex: rl.stageIndex,
      floorIndex: rl.floorIndex,
      biomeId: rl.biomeId,
      weaponId: rl.weaponId,
      level: rl.level,
      totalKills: rl.totalKills,
      bossesSlain: rl.bossesSlain,
      equippedModules: rl.equippedModules,
      weaponModIds: rl.weaponModIds,
      ownedItems: rl.ownedItems,
      runStats: rl.runStats,
      finalStats: rl.computedStats,
    }),
    [isNewBestScore, isVictory, rl],
  );

  if (!open) return null;

  const locale = snapshot.locale;
  const historyCount = rl.history.length;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-result-title"
      tabIndex={-1}
      data-testid="roguelite-result-modal"
      data-outcome={isVictory ? 'victory' : 'defeat'}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/86 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-[3px] border-[#b45309] text-center shadow-[0_24px_70px_rgba(0,0,0,0.88)] sm:rounded-3xl">
        {/* Header */}
        <div className="ck-wood-header flex shrink-0 flex-col items-center px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:480px)]:py-1.5">
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            {isVictory ? (
              <TrophyCupIcon className="h-6 w-6 sm:h-7 sm:w-7 [@media(max-height:480px)]:h-5 [@media(max-height:480px)]:w-5" />
            ) : (
              <img
                src={CORE_SPRITES.heart}
                alt=""
                className="h-5.5 w-5.5 object-contain opacity-80 [@media(max-height:480px)]:h-4.5 [@media(max-height:480px)]:w-4.5"
              />
            )}
            <span
              className={`rounded-full border-2 px-2.5 py-0.5 text-[11px] font-black shadow-sm sm:px-3 sm:text-xs ${
                isVictory
                  ? 'border-[#b45309] bg-[#fef3c7] text-[#78350f]'
                  : 'border-[#be123c] bg-[#ffe4e6] text-[#881337]'
              }`}
            >
              {t(locale, isVictory ? 'rl_result_victory_badge' : 'rl_result_defeat_badge')}
            </span>
            {isNewBestScore && (
              <span
                data-testid="roguelite-result-new-best"
                className="rounded-full border-2 border-amber-500 bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-[11px] font-black text-[#78350f] sm:text-xs"
              >
                {t(locale, 'rl_result_new_best_score')}
              </span>
            )}
            {historyCount > 0 && (
              <span
                data-testid="roguelite-result-history-saved"
                className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-[#241209]/85 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200/95"
              >
                <MapScrollIcon className="h-3 w-3 shrink-0" />
                <span>
                  {t(locale, 'rl_result_saved_history_badge', {
                    count: historyCount,
                    max: ROGUELITE_MAX_RUN_HISTORY,
                  })}
                </span>
              </span>
            )}
          </div>
          <h2
            id="roguelite-result-title"
            className="mt-1 text-base font-black text-amber-100 sm:text-lg [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-sm"
          >
            {t(locale, isVictory ? 'rl_result_victory_title' : 'rl_result_defeat_title')}
          </h2>
        </div>

        {/* Scrollable 4-section Summary Body */}
        <div
          data-gp-scroll="true"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2.5 sm:px-5 sm:py-3.5 [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-2"
        >
          <RogueliteRunSummaryBody
            locale={locale}
            data={summaryData}
            compact={compact}
            testIdPrefix="roguelite-result"
          />
        </div>

        {/* Footer Buttons */}
        <div className="flex shrink-0 items-center gap-2.5 border-t-2 border-[#b0895c] bg-[#f3e4c3] px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:480px)]:py-1.5">
          <button
            type="button"
            data-testid="roguelite-result-exit-btn"
            onClick={onExit}
            className="ck-wood-btn flex-1 rounded-xl py-2 text-xs font-black text-amber-100 sm:py-2.5 sm:text-sm [@media(max-height:480px)]:py-1.5"
          >
            {t(
              locale,
              returnTarget === 'kitchen'
                ? 'rl_result_return_kitchen_btn'
                : 'rl_result_return_title_btn',
            )}
          </button>
          <button
            type="button"
            data-testid="roguelite-result-retry-btn"
            onClick={onPlayAgain}
            className="ck-gold-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black sm:py-2.5 sm:text-sm [@media(max-height:480px)]:py-1.5"
          >
            <HearthFlameIcon className="h-4 w-4 shrink-0" />
            <span>{t(locale, 'rl_result_retry_btn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
