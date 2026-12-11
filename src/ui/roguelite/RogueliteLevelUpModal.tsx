import { useEffect, useRef, useState } from 'react';
import { pickLocaleText, t } from '@/data';
import { ROGUELITE_RARITY_META, type RogueliteStatDelta } from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { computeRogueliteStats } from '@/game/roguelite/rogueliteStats';
import { SynergyStarIcon, TempoHourglassIcon } from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import {
  formatComputedStatForKey,
  formatStatDeltaEntries,
  ROGUELITE_RARITY_STYLES,
  RogueliteStatDeltaIcon,
} from './rogueliteUiHelpers';

export interface RogueliteLevelUpModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onSelectChoice: (choiceId: string) => void;
}

/**
 * Roguelite 4-choice stat level-up modal with live Current -> Preview New stat comparison.
 */
export function RogueliteLevelUpModal({
  open,
  snapshot,
  compact = false,
  isTouchDevice = false,
  onSelectChoice,
}: RogueliteLevelUpModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);

  const rl = snapshot.rogueliteCold;
  const choices = rl.pendingLevelUpChoices;
  const locale = snapshot.locale;
  const showGpHighlight = snapshot.lastInputKind === 'gamepad' || snapshot.gamepadConnected;

  useDialogA11y({ open: open && choices.length > 0, containerRef, closeOnEscape: false });

  useEffect(() => {
    if (open) setFocusedIdx(0);
  }, [open]);

  useGamepadNavigation({
    enabled: open && choices.length > 0,
    onDirection: (dx, dy) => {
      const delta = dx !== 0 ? Math.sign(dx) : Math.sign(dy);
      if (delta !== 0 && choices.length > 0) {
        setFocusedIdx((prev) => (prev + delta + choices.length) % choices.length);
      }
    },
    onConfirm: () => {
      const chosen = choices[focusedIdx] ?? choices[0];
      if (chosen) onSelectChoice(chosen.id);
    },
  });

  useEffect(() => {
    if (!open || choices.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const num = Number(event.key);
      if (num >= 1 && num <= choices.length) {
        const chosen = choices[num - 1];
        if (chosen) {
          event.preventDefault();
          onSelectChoice(chosen.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, choices, onSelectChoice]);

  if (!open || choices.length === 0) return null;

  const currentStats = rl.computedStats;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-levelup-title"
      tabIndex={-1}
      data-testid="roguelite-levelup-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/82 p-2.5 backdrop-blur-sm sm:p-5"
    >
      <div className="ck-parchment flex max-h-[95dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#b45309] shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        {/* Header */}
        <div className="ck-wood-header flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3 [@media(max-height:480px)]:py-1.5">
          <div className="min-w-0">
            <h2
              id="roguelite-levelup-title"
              className="truncate text-base font-black text-amber-100 sm:text-lg"
            >
              {t(locale, 'rl_levelup_title')}
            </h2>
            {!compact && (
              <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200/80">
                <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'rl_levelup_subtitle')}</span>
              </p>
            )}
          </div>
          {rl.pendingLevelUps > 1 && (
            <span className="shrink-0 rounded-full border border-amber-300/70 bg-amber-900/90 px-2.5 py-0.5 font-mono text-xs font-black text-amber-100">
              {t(locale, 'rl_levelup_remaining', { count: rl.pendingLevelUps })}
            </span>
          )}
        </div>

        {/* 4 Stat Upgrade Cards */}
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5 overflow-y-auto p-3 sm:grid-cols-4 sm:gap-3.5 sm:p-4 [@media(max-height:480px)]:grid-cols-4 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-2.5">
          {choices.map((choice, idx) => {
            const style = ROGUELITE_RARITY_STYLES[choice.rarity];
            const rarityLabel = t(locale, ROGUELITE_RARITY_META[choice.rarity].labelKey);
            const title = pickLocaleText(locale, choice.titleZh, choice.titleEn);
            const desc = pickLocaleText(locale, choice.descZh, choice.descEn);
            const deltaEntries = formatStatDeltaEntries(choice.statDelta, locale);

            const exactPreview = computeRogueliteStats({
              extraDeltas: [currentStats.rawDeltas as RogueliteStatDelta, choice.statDelta],
            });

            return (
              <button
                key={choice.id}
                type="button"
                data-testid={`roguelite-levelup-card-${idx}`}
                data-choice-id={choice.id}
                onClick={() => onSelectChoice(choice.id)}
                onMouseEnter={() => setFocusedIdx(idx)}
                className={`group flex flex-col items-center justify-between rounded-2xl border-2 p-2.5 text-center transition hover:-translate-y-1 hover:brightness-[1.02] active:translate-y-0 sm:p-3.5 [@media(max-height:480px)]:p-2 ${
                  style.cardBorder
                } ${style.cardBg} ${style.glowClass} ${
                  showGpHighlight && focusedIdx === idx
                    ? 'ck-gp-focus -translate-y-1 ring-2 ring-amber-400'
                    : ''
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-black ${style.badgeClass}`}
                  >
                    {choice.rarity === 'epic' && <SynergyStarIcon className="h-2.5 w-2.5" />}
                    <span>{rarityLabel}</span>
                  </span>
                  {!compact && !isTouchDevice && (
                    <span className="rounded border border-[#8b6b46]/40 bg-[#3b2314]/10 px-1.5 py-px font-mono text-[10px] font-black text-[#5c361a]">
                      {idx + 1}
                    </span>
                  )}
                </div>

                <div className="my-2 flex flex-col items-center gap-1.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#b0895c]/60 bg-white/80 shadow-inner [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9">
                    <RogueliteStatDeltaIcon
                      delta={choice.statDelta}
                      className="h-7 w-7 [@media(max-height:480px)]:h-5.5 [@media(max-height:480px)]:w-5.5"
                    />
                  </div>
                  <div className="text-sm font-black text-[#3b200c] sm:text-base">{title}</div>
                  <div className="text-xs font-black text-[#b45309]">{desc}</div>
                </div>

                {/* Current -> Preview New Value */}
                <div className="mb-2 flex w-full flex-col gap-1">
                  {deltaEntries.map((entry) => {
                    const beforeVal = formatComputedStatForKey(currentStats, entry.key);
                    const afterVal = formatComputedStatForKey(exactPreview, entry.key);
                    return (
                      <div
                        key={entry.key}
                        className="flex items-center justify-between gap-1 rounded-lg border border-[#c5a47e]/60 bg-white/75 px-2 py-1 font-mono text-[10.5px] font-bold text-[#4a2b13]"
                      >
                        <span className="truncate">{entry.label}</span>
                        <span className="shrink-0">
                          <span className="text-[#7c5130]">{beforeVal}</span>
                          <span className="mx-1 text-[#b45309]">→</span>
                          <span className="font-black text-emerald-700">{afterVal}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="ck-gold-btn w-full rounded-xl py-1.5 text-xs font-black">
                  {t(locale, 'rl_levelup_select_btn')}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
