import { useEffect, useRef, useState } from 'react';
import { pickLocaleText, t } from '@/data';
import {
  ROGUELITE_RARITY_META,
  type RogueliteRarity,
  type RogueliteStatDelta,
} from '@/data/roguelite';
import { getGamepadGlyphs, type ReadonlyGameSnapshot } from '@/game/core';
import { computeRogueliteStats } from '@/game/roguelite/rogueliteStats';
import {
  HearthFlameIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import '@/ui/BlessingModal.css';
import {
  formatStatDeltaEntries,
  formatStatPreviewPair,
  RogueliteStatDeltaIcon,
  UmamiCoinIcon,
} from './rogueliteUiHelpers';

export interface RogueliteLevelUpModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onSelectChoice: (choiceId: string) => void;
  readonly onReroll: () => void;
}

const LEVEL_UP_RARITY_STYLES: Readonly<
  Record<
    RogueliteRarity,
    {
      readonly cardBg: string;
      readonly cornerColor: string;
      readonly badge: string;
      readonly haloBg: string;
      readonly emblemGlow: string;
      readonly titleColor: string;
      readonly statHighlight: string;
      readonly cta: string;
      readonly shimmer: boolean;
    }
  >
> = {
  common: {
    cardBg: 'ck-bless-card-common',
    cornerColor: 'ck-bless-corner-common',
    badge: 'ck-bless-badge-common',
    haloBg: 'ck-bless-halo-common',
    emblemGlow: 'ck-bless-glow-common',
    titleColor: 'ck-bless-title-common',
    statHighlight: 'ck-bless-stat-common',
    cta: 'ck-bless-cta-common',
    shimmer: false,
  },
  uncommon: {
    cardBg: 'ck-bless-card-uncommon',
    cornerColor: 'ck-bless-corner-uncommon',
    badge: 'ck-bless-badge-uncommon',
    haloBg: 'ck-bless-halo-uncommon',
    emblemGlow: 'ck-bless-glow-uncommon',
    titleColor: 'ck-bless-title-uncommon',
    statHighlight: 'ck-bless-stat-uncommon',
    cta: 'ck-bless-cta-uncommon',
    shimmer: false,
  },
  rare: {
    cardBg: 'ck-bless-card-rare',
    cornerColor: 'ck-bless-corner-rare',
    badge: 'ck-bless-badge-rare',
    haloBg: 'ck-bless-halo-rare',
    emblemGlow: 'ck-bless-glow-rare',
    titleColor: 'ck-bless-title-rare',
    statHighlight: 'ck-bless-stat-rare',
    cta: 'ck-bless-cta-rare',
    shimmer: true,
  },
  epic: {
    cardBg: 'ck-bless-card-epic',
    cornerColor: 'ck-bless-corner-epic',
    badge: 'ck-bless-badge-epic',
    haloBg: 'ck-bless-halo-epic',
    emblemGlow: 'ck-bless-glow-epic',
    titleColor: 'ck-bless-title-epic',
    statHighlight: 'ck-bless-stat-epic',
    cta: 'ck-bless-cta-epic',
    shimmer: true,
  },
  mythic: {
    cardBg: 'ck-bless-card-mythic',
    cornerColor: 'ck-bless-corner-mythic',
    badge: 'ck-bless-badge-mythic',
    haloBg: 'ck-bless-halo-mythic',
    emblemGlow: 'ck-bless-glow-mythic',
    titleColor: 'ck-bless-title-mythic',
    statHighlight: 'ck-bless-stat-mythic',
    cta: 'ck-bless-cta-mythic',
    shimmer: true,
  },
};

/**
 * Roguelite 3-choice stat level-up altar modal with live Current -> Preview New stat comparison
 * and Umami Gold reroll support. Styled with the shared BlessingModal tarot visual language.
 */
export function RogueliteLevelUpModal({
  open,
  snapshot,
  compact = false,
  isTouchDevice = false,
  onSelectChoice,
  onReroll,
}: RogueliteLevelUpModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);

  const rl = snapshot.rogueliteCold;
  const gold = snapshot.rogueliteHot.gold;
  const choices = rl.pendingLevelUpChoices;
  const locale = snapshot.locale;
  const rerollCost = rl.levelUpRerollCost;
  const canReroll = gold >= rerollCost;
  const showGpHighlight = snapshot.lastInputKind === 'gamepad' || snapshot.gamepadConnected;
  const gpGlyphs = getGamepadGlyphs(snapshot.gamepadLayout);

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
    onSecondary: () => {
      if (canReroll) {
        onReroll();
      }
    },
  });

  useEffect(() => {
    if (!open || choices.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const num = Number(event.key);
      if (num >= 1 && num <= choices.length) {
        const chosen = choices[num - 1];
        if (chosen) {
          event.preventDefault();
          onSelectChoice(chosen.id);
        }
        return;
      }
      if ((event.key === 'r' || event.key === 'R') && canReroll) {
        event.preventDefault();
        onReroll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, choices, canReroll, onSelectChoice, onReroll]);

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
      <div
        data-testid="roguelite-levelup-panel"
        className={`relative flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-3xl border-[3px] border-[#8b5a2b] bg-gradient-to-b from-[#3b2112] via-[#2a170c] to-[#1e1008] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(251,191,36,0.35)] ${
          compact ? 'max-w-[760px]' : 'max-w-[860px]'
        }`}
      >
        {/* Warm Hearth Altar Header */}
        <div
          className={`relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b-2 border-[#6b4226] bg-gradient-to-r from-[#4a2611] via-[#693215] to-[#4a2611] ${
            compact ? 'px-4 py-2' : 'px-6 py-3.5'
          }`}
        >
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.28),transparent_70%)]"
            aria-hidden="true"
          />

          <div className="relative z-10 flex min-w-0 items-center gap-2.5">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/70 bg-[#2b1507]/85 shadow-inner ${
                compact ? 'h-7 w-7 p-1' : 'h-10 w-10 p-1.5'
              }`}
            >
              <HearthFlameIcon className="h-full w-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="roguelite-levelup-title"
                  className={`truncate font-black tracking-wide text-amber-100 drop-shadow ${
                    compact ? 'text-sm' : 'text-xl'
                  }`}
                >
                  {t(locale, 'rl_levelup_title')}
                </h2>
                {rl.pendingLevelUps > 1 && (
                  <span
                    data-testid="roguelite-levelup-remaining"
                    className={`shrink-0 rounded-full border border-amber-300/75 bg-amber-900/90 font-mono font-black text-amber-100 shadow-inner ${
                      compact ? 'px-2 py-px text-[10px]' : 'px-2.5 py-0.5 text-xs'
                    }`}
                  >
                    {t(locale, 'rl_levelup_remaining', { count: rl.pendingLevelUps })}
                  </span>
                )}
              </div>
              {!compact && (
                <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200/80">
                  <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t(locale, 'rl_levelup_subtitle')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Right: Umami Gold Balance + Reroll Button */}
          <div className="relative z-10 flex shrink-0 items-center gap-2">
            <div
              data-testid="roguelite-levelup-gold"
              className={`inline-flex items-center gap-1 rounded-full border-2 border-amber-400/60 bg-[#1e0f07]/85 font-mono font-black text-amber-200 tabular-nums shadow-inner ${
                compact ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm'
              }`}
            >
              <UmamiCoinIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              <span>{gold}</span>
            </div>

            <button
              type="button"
              data-testid="roguelite-levelup-reroll-btn"
              disabled={!canReroll}
              title={t(locale, 'rl_levelup_reroll_title')}
              onClick={onReroll}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-b-[3px] font-black transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${
                canReroll
                  ? 'border-[#3b1b06] bg-gradient-to-b from-[#fbbf24] via-[#f59e0b] to-[#d97706] text-[#3b1b06] shadow-[0_2px_0_#3b1b06] hover:brightness-110'
                  : 'border-[#4a2b13] bg-[#2a170c] text-amber-200/60'
              } ${compact ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'}`}
            >
              <span>{t(locale, 'rl_levelup_reroll_btn')}</span>
              <span className="inline-flex items-center gap-0.5 rounded-md bg-black/20 px-1.5 py-px font-mono tabular-nums">
                <UmamiCoinIcon className="h-3 w-3" />
                <span>{rerollCost}</span>
              </span>
              {!isTouchDevice && (!compact || showGpHighlight) && (
                <span
                  data-testid="roguelite-levelup-reroll-key"
                  className="rounded border border-black/25 bg-black/15 px-1 py-px font-mono text-[10px]"
                >
                  {showGpHighlight ? gpGlyphs.secondary : 'R'}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 3 Hand-Painted Parchment Tarot Cards */}
        <div
          className={`grid min-h-0 flex-1 overflow-y-auto ${
            compact
              ? 'grid-cols-3 gap-2.5 p-2.5'
              : 'grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-5'
          }`}
        >
          {choices.map((choice, idx) => {
            const style = LEVEL_UP_RARITY_STYLES[choice.rarity];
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
                data-choice-rarity={choice.rarity}
                onClick={() => onSelectChoice(choice.id)}
                onMouseEnter={() => setFocusedIdx(idx)}
                style={{ animationDelay: `${idx * 55}ms` }}
                className={`ck-blessing-card-enter group relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-[3px] text-center transition-all duration-150 hover:-translate-y-1.5 hover:brightness-[1.03] active:translate-y-0 ${
                  style.cardBg
                } ${showGpHighlight && focusedIdx === idx ? 'ck-gp-focus -translate-y-1.5' : ''} ${
                  compact ? 'min-h-[206px] p-2.5' : 'min-h-[304px] p-4'
                }`}
              >
                {style.shimmer && <span className="ck-trophy-shimmer" aria-hidden="true" />}

                {/* Ornamental Inner Corner Filigree */}
                <span
                  className={`pointer-events-none absolute top-1.5 left-1.5 h-3 w-3 rounded-tl-md border-t-2 border-l-2 ${style.cornerColor}`}
                  aria-hidden="true"
                />
                <span
                  className={`pointer-events-none absolute top-1.5 right-1.5 h-3 w-3 rounded-tr-md border-t-2 border-r-2 ${style.cornerColor}`}
                  aria-hidden="true"
                />
                <span
                  className={`pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 rounded-bl-md border-b-2 border-l-2 ${style.cornerColor}`}
                  aria-hidden="true"
                />
                <span
                  className={`pointer-events-none absolute right-1.5 bottom-1.5 h-3 w-3 rounded-br-md border-r-2 border-b-2 ${style.cornerColor}`}
                  aria-hidden="true"
                />

                {/* Top Rarity Row */}
                <div className="relative z-10 flex w-full items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full border font-black shadow-xs ${style.badge} ${
                      compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    {(choice.rarity === 'epic' || choice.rarity === 'mythic') && (
                      <SynergyStarIcon
                        className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'}
                      />
                    )}
                    <span>{rarityLabel}</span>
                  </span>
                </div>

                {/* Radiant Emblem Medallion + Title + Stat Gain + Live Before -> After Bar */}
                <div
                  className={`relative z-10 flex w-full flex-1 flex-col items-center justify-center ${
                    compact ? 'gap-1 py-1' : 'gap-2 py-2'
                  }`}
                >
                  <div
                    className={`relative flex items-center justify-center rounded-full ${style.haloBg} ${
                      compact ? 'h-12 w-12' : 'h-20 w-20'
                    }`}
                  >
                    <RogueliteStatDeltaIcon
                      delta={choice.statDelta}
                      className={`transition-transform duration-200 group-hover:scale-110 ${
                        style.emblemGlow
                      } ${compact ? 'h-8 w-8' : 'h-12 w-12'}`}
                    />
                  </div>
                  <div
                    className={`font-black leading-tight tracking-tight ${style.titleColor} ${
                      compact ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {title}
                  </div>
                  <div
                    className={`font-black leading-snug ${style.statHighlight} ${
                      compact ? 'text-xs' : 'text-sm'
                    }`}
                  >
                    {desc}
                  </div>

                  {/* Current -> Preview New Value Comparison */}
                  <div className="flex w-full flex-col gap-1 px-0.5">
                    {deltaEntries.map((entry) => {
                      const { beforeVal, afterVal } = formatStatPreviewPair(
                        currentStats,
                        exactPreview,
                        entry.key,
                      );
                      return (
                        <div
                          key={entry.key}
                          className={`flex items-center justify-between gap-1 rounded-lg border border-[#8b6b46]/30 bg-[#fffaf0]/80 font-mono font-bold text-[#422512] ${
                            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
                          }`}
                        >
                          <span className="truncate">{entry.label}</span>
                          <span className="shrink-0 tabular-nums">
                            <span className="text-[#7c5130]">{beforeVal}</span>
                            <span className="mx-1 text-[#b45309]">→</span>
                            <span className="font-black text-emerald-700">{afterVal}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Embossed Tactile CTA Footer */}
                <div
                  className={`relative z-10 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-b-[4px] font-black shadow-sm transition-transform group-hover:brightness-110 ${
                    style.cta
                  } ${compact ? 'py-1 text-xs' : 'py-2 text-sm'}`}
                >
                  <span>{t(locale, 'rl_levelup_select_btn')}</span>
                  {showGpHighlight
                    ? focusedIdx === idx && (
                        <span
                          data-testid={`roguelite-levelup-confirm-glyph-${idx}`}
                          className="rounded border border-white/30 bg-black/35 px-1.5 py-px font-mono text-[10px]"
                        >
                          {gpGlyphs.confirm}
                        </span>
                      )
                    : !compact &&
                      !isTouchDevice && (
                        <span className="rounded border border-white/25 bg-black/30 px-1.5 py-px font-mono text-[10px]">
                          {idx + 1}
                        </span>
                      )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
