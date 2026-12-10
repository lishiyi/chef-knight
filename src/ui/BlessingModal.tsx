import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  BLESSING_CATEGORY_META,
  BLESSING_RARITY_META,
  BLESSING_SYNERGIES_BY_ID,
  BLESSINGS_BY_ID,
  type BlessingId,
  type BlessingRarity,
  findSynergyMatchForCandidate,
  formatBlessingDescZh,
  formatBlessingTitle,
  formatSynergyDescZh,
  getBlessingSpriteUrl,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  BlessingCategoryIcon,
  LinkChainIcon,
  SynergyEmblemIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
} from '@/ui/components/HandDrawnIcons';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface BlessingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onSelectBlessing: (blessingId: BlessingId) => void;
}

const RARITY_STYLES: Readonly<
  Record<
    BlessingRarity,
    {
      readonly cardBg: string;
      readonly border: string;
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
    cardBg: 'bg-gradient-to-b from-[#fbf1da] via-[#f4e4c1] to-[#e4caa0]',
    border:
      'border-[#8b6b46] hover:border-[#b48a54] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_14px_rgba(15,8,4,0.45)]',
    cornerColor: 'border-[#8b6b46]/70',
    badge: 'bg-[#6b533b] text-amber-50 border-[#3f2c1b]',
    haloBg: 'bg-[radial-gradient(circle,rgba(180,138,84,0.34)_0%,rgba(180,138,84,0)_70%)]',
    emblemGlow: 'drop-shadow-[0_5px_8px_rgba(59,35,20,0.42)]',
    titleColor: 'text-[#3b2314]',
    statHighlight: 'text-[#854d0e]',
    cta: 'bg-gradient-to-b from-[#8b6b46] to-[#5e4429] text-amber-50 border-[#2b180c]',
    shimmer: false,
  },
  uncommon: {
    cardBg: 'bg-gradient-to-b from-[#f5f3e6] via-[#e5effa] to-[#cfe0f5]',
    border:
      'border-[#2563eb] ring-1 ring-sky-300/60 hover:border-[#3b82f6] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_8px_18px_rgba(30,64,175,0.35)]',
    cornerColor: 'border-[#2563eb]/75',
    badge: 'bg-gradient-to-r from-[#2563eb] to-[#0284c7] text-white border-[#1e3a8a]',
    haloBg: 'bg-[radial-gradient(circle,rgba(56,189,248,0.46)_0%,rgba(37,99,235,0)_72%)]',
    emblemGlow: 'drop-shadow-[0_6px_14px_rgba(37,99,235,0.52)]',
    titleColor: 'text-[#1e3a8a]',
    statHighlight: 'text-[#1d4ed8]',
    cta: 'bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white border-[#172554]',
    shimmer: false,
  },
  rare: {
    cardBg: 'bg-gradient-to-b from-[#faf2f8] via-[#efe5fb] to-[#dfd0f7]',
    border:
      'border-[#9333ea] ring-2 ring-purple-300/60 hover:border-[#a855f7] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_8px_22px_rgba(126,34,206,0.42)]',
    cornerColor: 'border-[#9333ea]/80',
    badge: 'bg-gradient-to-r from-[#9333ea] to-[#7c3aed] text-white border-[#4c1d95]',
    haloBg: 'bg-[radial-gradient(circle,rgba(192,132,252,0.52)_0%,rgba(147,51,234,0)_72%)]',
    emblemGlow: 'drop-shadow-[0_6px_16px_rgba(147,51,234,0.58)]',
    titleColor: 'text-[#581c87]',
    statHighlight: 'text-[#7e22ce]',
    cta: 'bg-gradient-to-b from-[#a855f7] to-[#7e22ce] text-white border-[#3b0764]',
    shimmer: false,
  },
  epic: {
    cardBg: 'bg-gradient-to-b from-[#fff7df] via-[#fde3b4] to-[#f9c77e]',
    border:
      'border-[#ea580c] ring-2 ring-amber-300/90 hover:border-[#f97316] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_0_28px_rgba(249,115,22,0.55)]',
    cornerColor: 'border-[#c2410c]/90',
    badge: 'bg-gradient-to-r from-[#ea580c] via-[#f59e0b] to-[#ea580c] text-white border-[#7c2d12]',
    haloBg: 'bg-[radial-gradient(circle,rgba(251,191,36,0.68)_0%,rgba(234,88,12,0)_72%)]',
    emblemGlow: 'drop-shadow-[0_6px_18px_rgba(234,88,12,0.72)]',
    titleColor: 'text-[#9a3412]',
    statHighlight: 'text-[#c2410c]',
    cta: 'bg-gradient-to-b from-[#f59e0b] via-[#ea580c] to-[#b45309] text-white border-[#431407]',
    shimmer: true,
  },
};

/** Splits numeric tokens (+16%, -10%, 2 层, +0.35s, ×1.6) for crisp emphasis inside blessing cards. */
function renderHighlightedEffect(text: string, highlightClass: string): ReactNode {
  const regex = /([+-]?\d+(?:\.\d+)?(?:%|s|px|°)?|×\d+(?:\.\d+)?)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className={`font-black ${highlightClass}`}>
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

/**
 * Between-Layer Temporary Stove Blessing 3-choice altar modal.
 * Styled as a dark-walnut hearth altar presenting 3 hand-painted tarot-like parchment cards.
 * Freezes dungeon countdown until the player selects one of the 3 rarity-scaled cards.
 */
export function BlessingModal({
  open,
  snapshot,
  compact = false,
  isTouchDevice = false,
  onSelectBlessing,
}: BlessingModalProps) {
  const locale = snapshot.locale;
  const choices = snapshot.run.pendingBlessingChoices;
  const activeBlessings = snapshot.run.activeBlessings;
  const activeSynergyIds = snapshot.run.activeSynergyIds;
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [flashingSynergyIds, setFlashingSynergyIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const seenSynergyIdsRef = useRef<Set<string>>(new Set());
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showGpHighlight = snapshot.lastInputKind === 'gamepad' || snapshot.gamepadConnected;

  useEffect(() => {
    if (open) {
      setFocusedIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (activeSynergyIds.length === 0) {
      seenSynergyIdsRef.current.clear();
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setFlashingSynergyIds(new Set());
      return;
    }

    if (!open) return;

    const newlyAdded = activeSynergyIds.filter((id) => !seenSynergyIdsRef.current.has(id));
    if (newlyAdded.length === 0) return;

    for (const id of newlyAdded) {
      seenSynergyIdsRef.current.add(id);
    }
    setFlashingSynergyIds(new Set(newlyAdded));
    if (flashTimerRef.current !== null) {
      clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null;
      setFlashingSynergyIds(new Set());
    }, 650);
  }, [open, activeSynergyIds]);

  useEffect(
    () => () => {
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    },
    [],
  );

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
      if (chosen) {
        onSelectBlessing(chosen.id);
      }
    },
  });

  useEffect(() => {
    if (!open || choices.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === '1' && choices[0]) {
        event.preventDefault();
        onSelectBlessing(choices[0].id);
      } else if (event.key === '2' && choices[1]) {
        event.preventDefault();
        onSelectBlessing(choices[1].id);
      } else if (event.key === '3' && choices[2]) {
        event.preventDefault();
        onSelectBlessing(choices[2].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, choices, onSelectBlessing]);

  if (!open || choices.length === 0) {
    return null;
  }

  const highlightedPartnerIds = new Set<BlessingId>();
  for (const choice of choices) {
    const match = findSynergyMatchForCandidate(choice.id, activeBlessings);
    if (match) {
      highlightedPartnerIds.add(match.pair[0] === choice.id ? match.pair[1] : match.pair[0]);
    }
  }

  return (
    <div
      data-testid="blessing-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/82 p-2.5 backdrop-blur-sm sm:p-5"
    >
      <div
        data-testid="blessing-modal-panel"
        className={`relative flex w-full flex-col overflow-hidden rounded-3xl border-[3px] border-[#8b5a2b] bg-gradient-to-b from-[#3b2112] via-[#2a170c] to-[#1e1008] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(251,191,36,0.35)] ${
          compact ? 'max-w-[760px]' : 'max-w-[860px]'
        }`}
      >
        {/* Warm Hearth Altar Header */}
        <div
          className={`relative flex items-center justify-between overflow-hidden border-b-2 border-[#6b4226] bg-gradient-to-r from-[#4a2611] via-[#693215] to-[#4a2611] ${
            compact ? 'px-4 py-2' : 'px-6 py-3.5'
          }`}
        >
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.28),transparent_70%)]"
            aria-hidden="true"
          />
          <div className="relative z-10 flex items-center gap-2.5">
            <div
              className={`flex items-center justify-center rounded-xl border-2 border-amber-400/70 bg-[#2b1507]/85 shadow-inner ${
                compact ? 'h-7 w-7 p-0.5' : 'h-10 w-10 p-1'
              }`}
            >
              <img
                src={getBlessingSpriteUrl('blessing_fierce_flame')}
                alt=""
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <h2
                className={`font-black tracking-wide text-amber-100 drop-shadow ${
                  compact ? 'text-sm' : 'text-xl'
                }`}
              >
                灶火赐福
              </h2>
              {!compact && (
                <p className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200/80">
                  <TempoHourglassIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>倒计时已暂停 · 择一灶火之力助战深层地牢</span>
                </p>
              )}
            </div>
          </div>
          <span
            className={`relative z-10 rounded-full border-2 border-amber-400/60 bg-[#1e0f07]/85 font-mono font-black text-amber-200 shadow-inner ${
              compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3.5 py-1 text-xs'
            }`}
          >
            第 {snapshot.run.layerIndex}/4 层
          </span>
        </div>

        {/* 3 Hand-Painted Parchment Tarot Cards */}
        <div className={`grid grid-cols-3 ${compact ? 'gap-2.5 p-3' : 'gap-4 p-5'}`}>
          {choices.map((choice, idx) => {
            const def = BLESSINGS_BY_ID.get(choice.id);
            if (!def) return null;
            const rarityMeta = BLESSING_RARITY_META[choice.rarity];
            const catMeta = BLESSING_CATEGORY_META[def.category];
            const style = RARITY_STYLES[choice.rarity];
            const title = formatBlessingTitle(def, choice.rarity);
            const synergyMatch = findSynergyMatchForCandidate(choice.id, activeBlessings);
            const synergyMatchCopy = synergyMatch
              ? formatSynergyDescZh(synergyMatch, snapshot.run.biomeId)
              : null;
            const synergyPartnerId = synergyMatch
              ? synergyMatch.pair[0] === choice.id
                ? synergyMatch.pair[1]
                : synergyMatch.pair[0]
              : null;
            const synergyPartnerDef = synergyPartnerId
              ? BLESSINGS_BY_ID.get(synergyPartnerId)
              : null;
            const effectLines = formatBlessingDescZh(def, choice.rarity, snapshot.run.biomeId)
              .split('·')
              .map((line) => line.trim())
              .filter(Boolean);

            return (
              <button
                key={choice.id}
                type="button"
                data-testid={`blessing-card-${idx}`}
                data-blessing-id={choice.id}
                data-blessing-rarity={choice.rarity}
                data-synergy-match={synergyMatch?.id ?? ''}
                onClick={() => onSelectBlessing(choice.id)}
                onMouseEnter={() => setFocusedIdx(idx)}
                style={{ animationDelay: `${idx * 55}ms` }}
                className={`ck-blessing-card-enter group relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-[3px] text-center transition-all duration-150 hover:-translate-y-1.5 hover:brightness-[1.03] active:translate-y-0 ${
                  style.cardBg
                } ${style.border} ${
                  synergyMatch
                    ? 'border-[#d97706] ring-2 ring-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.72)]'
                    : ''
                } ${showGpHighlight && focusedIdx === idx ? 'ck-gp-focus -translate-y-1.5' : ''} ${
                  compact ? 'min-h-[218px] p-2.5' : 'min-h-[318px] p-4'
                }`}
              >
                {synergyMatch && (
                  <span
                    data-testid="blessing-synergy-gold-frame"
                    className="ck-synergy-gold-frame z-20"
                    aria-hidden="true"
                  />
                )}
                {(style.shimmer || synergyMatch) && (
                  <span className="ck-trophy-shimmer" aria-hidden="true" />
                )}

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

                {/* Top Rarity & Category Row */}
                <div className="relative z-10 flex w-full items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full border font-black shadow-xs ${style.badge} ${
                      compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    {choice.rarity === 'epic' && (
                      <SynergyStarIcon
                        className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'}
                      />
                    )}
                    <span>{rarityMeta.labelZh}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border border-[#8b6b46]/40 bg-[#3b2314]/10 font-bold text-[#5c361a] ${
                      compact ? 'px-1.5 py-px text-[9px]' : 'px-2 py-0.5 text-[11px]'
                    }`}
                  >
                    <BlessingCategoryIcon
                      category={def.category}
                      className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    />
                    <span>{catMeta.labelZh}</span>
                  </span>
                </div>

                {/* Hand-Drawn Gold Synergy Ready Badge */}
                {synergyMatch && (
                  <div
                    data-testid="blessing-synergy-match-badge"
                    className={`relative z-10 mt-1 flex w-full items-center justify-center gap-1 rounded-full border-2 border-[#3b200c] bg-gradient-to-r from-[#fef08a] via-[#fbbf24] to-[#f59e0b] font-black whitespace-nowrap text-[#3b1b06] shadow-[0_2px_0_#3b200c,0_0_12px_rgba(251,191,36,0.65)] ${
                      compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    <SynergyStarIcon
                      className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    />
                    <span>{t(locale, 'blessing_synergy_ready_badge')}</span>
                    <span className="opacity-65">·</span>
                    <SynergyEmblemIcon
                      synergyId={synergyMatch.id}
                      className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
                    />
                    <span>{synergyMatch.nameZh}</span>
                  </div>
                )}

                {/* Radiant Emblem Medallion + Title + Structured Effects */}
                <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-center gap-1.5 py-1.5">
                  <div
                    className={`relative flex items-center justify-center rounded-full ${style.haloBg} ${
                      compact ? (synergyMatch ? 'h-12 w-12' : 'h-18 w-18') : 'h-24 w-24'
                    }`}
                  >
                    <img
                      src={getBlessingSpriteUrl(choice.id)}
                      alt={title}
                      draggable={false}
                      className={`object-contain transition-transform duration-200 group-hover:scale-110 ${
                        style.emblemGlow
                      } ${compact ? (synergyMatch ? 'h-10 w-10' : 'h-16 w-16') : 'h-20 w-20'}`}
                    />
                  </div>
                  <div
                    className={`font-black leading-tight tracking-tight ${style.titleColor} ${
                      compact ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {title}
                  </div>
                  <div className="flex w-full flex-col gap-1 px-0.5">
                    {effectLines.map((line, lIdx) => (
                      <div
                        key={lIdx}
                        className={`rounded-lg border border-[#8b6b46]/25 bg-[#fffaf0]/65 px-2 font-bold leading-snug text-[#422512] ${
                          compact ? 'py-0.5 text-[10px]' : 'py-1 text-xs'
                        }`}
                      >
                        {renderHighlightedEffect(line, style.statHighlight)}
                      </div>
                    ))}
                    {synergyMatch && synergyMatchCopy && (
                      <div
                        data-testid="blessing-synergy-effect"
                        className={`rounded-lg border border-amber-500/80 bg-amber-100/95 font-black leading-snug text-[#92400e] shadow-xs ${
                          compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[11px]'
                        }`}
                      >
                        {synergyPartnerDef && (
                          <div
                            className={`mb-0.5 inline-flex flex-wrap items-center justify-center gap-1 font-bold text-[#9a3412] ${
                              compact ? 'text-[9px]' : 'text-[10px]'
                            }`}
                          >
                            <LinkChainIcon className="h-3 w-3 shrink-0" />
                            <span>搭档</span>
                            <span className="rounded bg-amber-300/90 px-1.5 py-px font-black text-[#451a03] ring-1 ring-[#92400e]/35">
                              {synergyPartnerDef.nameZh}
                            </span>
                          </div>
                        )}
                        <div>
                          {compact ? (
                            <span className="inline-flex items-center justify-center gap-0.5">
                              <SynergyStarIcon className="h-3 w-3 shrink-0" />
                              <span>{synergyMatchCopy.shortDescZh}</span>
                            </span>
                          ) : (
                            renderHighlightedEffect(synergyMatchCopy.descZh, 'text-[#c2410c]')
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Embossed Tactile CTA Footer */}
                <div
                  className={`relative z-10 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-b-[4px] font-black shadow-sm transition-transform group-hover:brightness-110 ${
                    style.cta
                  } ${compact ? 'py-1 text-xs' : 'py-2 text-sm'}`}
                >
                  <span>{synergyMatch ? '觉醒连携' : '接受赐福'}</span>
                  {!compact && !isTouchDevice && (
                    <span className="rounded border border-white/25 bg-black/30 px-1.5 py-px font-mono text-[10px]">
                      {idx + 1}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Active Run Blessings & Synergies Strip */}
        {activeBlessings.length > 0 && (
          <div
            data-testid="blessing-modal-active-strip"
            className={`flex flex-wrap items-center justify-center gap-1.5 border-t border-[#6b4226]/70 bg-[#1a0e07]/90 ${
              compact ? 'px-3 py-1.5' : 'px-5 py-2.5'
            }`}
          >
            <span className="text-[11px] font-bold text-amber-200/75">本局已获赐福：</span>
            {activeBlessings.map((entry) => {
              const bDef = BLESSINGS_BY_ID.get(entry.id);
              if (!bDef) return null;
              const isPartnerHighlight = highlightedPartnerIds.has(entry.id);
              return (
                <span
                  key={entry.id}
                  data-synergy-partner={isPartnerHighlight ? 'true' : 'false'}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    isPartnerHighlight
                      ? 'border-amber-300 bg-amber-900/80 text-amber-50 ring-1 ring-amber-300/75 shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                      : 'border-amber-500/45 bg-[#3b2112]/90 text-amber-100'
                  }`}
                >
                  <img
                    src={getBlessingSpriteUrl(entry.id)}
                    alt=""
                    draggable={false}
                    className="h-3.5 w-3.5 object-contain"
                  />
                  <span>{formatBlessingTitle(bDef, entry.rarity)}</span>
                </span>
              );
            })}
            {activeSynergyIds.map((synId) => {
              const syn = BLESSING_SYNERGIES_BY_ID.get(synId);
              if (!syn) return null;
              const synCopy = formatSynergyDescZh(syn, snapshot.run.biomeId);
              const isFlashing = flashingSynergyIds.has(syn.id);
              return (
                <span
                  key={syn.id}
                  data-testid="blessing-modal-active-synergy"
                  data-synergy-flash={isFlashing ? 'true' : 'false'}
                  title={`连携效果·${syn.nameZh}：${synCopy.descZh}`}
                  className={`inline-flex items-center gap-1 rounded-full border border-amber-300 bg-gradient-to-r from-amber-700 to-orange-700 px-2.5 py-0.5 text-[11px] font-black text-amber-50 shadow-sm ${
                    isFlashing ? 'ck-synergy-badge-flash' : ''
                  }`}
                >
                  <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>连携：</span>
                  <SynergyEmblemIcon synergyId={syn.id} className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {syn.nameZh}
                    {!compact && (
                      <span className="ml-1 font-bold text-amber-200">
                        （{synCopy.shortDescZh}）
                      </span>
                    )}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
