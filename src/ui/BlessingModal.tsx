import { useEffect } from 'react';
import {
  BLESSING_CATEGORY_META,
  BLESSING_RARITY_META,
  BLESSINGS_BY_ID,
  formatBlessingTitle,
  getBlessingSpriteUrl,
  type BlessingId,
  type BlessingRarity,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface BlessingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly onSelectBlessing: (blessingId: BlessingId) => void;
}

const RARITY_STYLES: Readonly<
  Record<
    BlessingRarity,
    {
      readonly cardBg: string;
      readonly border: string;
      readonly badge: string;
      readonly emblemGlow: string;
      readonly titleColor: string;
      readonly cta: string;
      readonly shimmer: boolean;
    }
  >
> = {
  common: {
    cardBg: 'bg-gradient-to-b from-[#faf8f5] to-[#e7e5e4]',
    border: 'border-[#78716c] hover:border-[#57534e]',
    badge: 'bg-[#78716c] text-white border-[#44403c]',
    emblemGlow: 'drop-shadow-[0_4px_8px_rgba(68,64,60,0.35)]',
    titleColor: 'text-[#292524]',
    cta: 'bg-gradient-to-b from-[#78716c] to-[#57534e] text-white border-[#292524]',
    shimmer: false,
  },
  uncommon: {
    cardBg: 'bg-gradient-to-b from-[#eff6ff] to-[#dbeafe]',
    border: 'border-[#2563eb] ring-1 ring-blue-400/40 hover:border-[#1d4ed8]',
    badge: 'bg-[#2563eb] text-white border-[#1e3a8a]',
    emblemGlow: 'drop-shadow-[0_4px_12px_rgba(37,99,235,0.45)]',
    titleColor: 'text-[#1e3a8a]',
    cta: 'bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white border-[#1e3a8a]',
    shimmer: false,
  },
  rare: {
    cardBg: 'bg-gradient-to-b from-[#faf5ff] to-[#ede9fe]',
    border: 'border-[#9333ea] ring-2 ring-purple-400/45 hover:border-[#7e22ce]',
    badge: 'bg-[#9333ea] text-white border-[#581c87]',
    emblemGlow: 'drop-shadow-[0_4px_14px_rgba(147,51,234,0.5)]',
    titleColor: 'text-[#581c87]',
    cta: 'bg-gradient-to-b from-[#a855f7] to-[#7e22ce] text-white border-[#581c87]',
    shimmer: false,
  },
  epic: {
    cardBg: 'bg-gradient-to-b from-[#fff7ed] via-[#ffedd5] to-[#fed7aa]',
    border:
      'border-[#ea580c] ring-2 ring-orange-400/75 shadow-[0_0_24px_rgba(234,88,12,0.45)] hover:border-[#c2410c]',
    badge:
      'bg-gradient-to-r from-[#ea580c] to-[#f97316] text-white border-[#7c2d12]',
    emblemGlow: 'drop-shadow-[0_4px_16px_rgba(234,88,12,0.65)]',
    titleColor: 'text-[#9a3412]',
    cta: 'bg-gradient-to-b from-[#f97316] to-[#c2410c] text-white border-[#7c2d12]',
    shimmer: true,
  },
};

/**
 * Between-Layer Temporary Stove Blessing 3-choice modal.
 * Freezes dungeon countdown until the player selects one of the 3 rarity-scaled cards.
 */
export function BlessingModal({
  open,
  snapshot,
  compact = false,
  onSelectBlessing,
}: BlessingModalProps) {
  const choices = snapshot.run.pendingBlessingChoices;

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

  return (
    <div
      data-testid="blessing-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#120905]/75 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        className={`ck-parchment flex w-full flex-col overflow-hidden rounded-3xl ${
          compact ? 'max-w-[740px]' : 'max-w-[820px]'
        }`}
      >
        <div
          className={`ck-wood-header flex items-center justify-between ${
            compact ? 'px-4 py-2' : 'px-6 py-3.5'
          }`}
        >
          <div className="flex items-center gap-2">
            <img
              src={getBlessingSpriteUrl('blessing_fierce_flame')}
              alt=""
              className={compact ? 'h-5 w-5 object-contain' : 'h-7 w-7 object-contain'}
            />
            <h2
              className={`font-black tracking-wide text-amber-100 ${
                compact ? 'text-sm' : 'text-lg'
              }`}
            >
              灶火祝福
            </h2>
          </div>
          <span
            className={`rounded-full border border-amber-300/40 bg-[#2b1507]/70 font-mono font-black text-amber-200 ${
              compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
            }`}
          >
            第 {snapshot.run.layerIndex}/4 层
          </span>
        </div>

        <div
          className={`grid grid-cols-3 ${
            compact ? 'gap-2.5 p-3' : 'gap-4 p-5'
          }`}
        >
          {choices.map((choice, idx) => {
            const def = BLESSINGS_BY_ID.get(choice.id);
            if (!def) return null;
            const tier = def.tiers[choice.rarity];
            const rarityMeta = BLESSING_RARITY_META[choice.rarity];
            const catMeta = BLESSING_CATEGORY_META[def.category];
            const style = RARITY_STYLES[choice.rarity];
            const title = formatBlessingTitle(def, choice.rarity);

            return (
              <button
                key={choice.id}
                type="button"
                data-testid={`blessing-card-${idx}`}
                data-blessing-id={choice.id}
                data-blessing-rarity={choice.rarity}
                onClick={() => onSelectBlessing(choice.id)}
                className={`group relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-[3px] text-center transition-transform duration-150 hover:-translate-y-1 active:translate-y-0 ${
                  style.cardBg
                } ${style.border} ${
                  compact ? 'min-h-[215px] p-2.5' : 'min-h-[290px] p-4'
                }`}
              >
                {style.shimmer && (
                  <span className="ck-trophy-shimmer" aria-hidden="true" />
                )}

                {/* Top Rarity & Category Row */}
                <div className="relative z-10 flex w-full items-center justify-between gap-1">
                  <span
                    className={`rounded-full border font-black ${style.badge} ${
                      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    {choice.rarity === 'epic' ? `★ ${rarityMeta.labelZh}` : rarityMeta.labelZh}
                  </span>
                  <span
                    className={`font-bold text-[#6b4226] ${
                      compact ? 'text-[10px]' : 'text-[11px]'
                    }`}
                  >
                    {catMeta.labelZh}
                  </span>
                </div>

                {/* Bespoke Hand-Painted WebP Emblem + Title + Effect */}
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-1.5 py-1.5">
                  <img
                    src={getBlessingSpriteUrl(choice.id)}
                    alt={title}
                    className={`object-contain transition-transform duration-150 group-hover:scale-110 ${
                      style.emblemGlow
                    } ${compact ? 'h-16 w-16' : 'h-24 w-24'}`}
                  />
                  <div
                    className={`font-black leading-tight ${style.titleColor} ${
                      compact ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {title}
                  </div>
                  <p
                    className={`font-bold leading-snug text-[#4a2c16] ${
                      compact ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    {tier.descZh}
                  </p>
                </div>

                {/* CTA Footer */}
                <div
                  className={`relative z-10 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-b-[3px] font-black shadow-xs ${
                    style.cta
                  } ${compact ? 'py-1 text-xs' : 'py-2 text-sm'}`}
                >
                  <span>选择</span>
                  {!compact && (
                    <span className="rounded bg-black/25 px-1.5 py-px font-mono text-[10px]">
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
