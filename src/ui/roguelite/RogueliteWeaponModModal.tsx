import { useEffect, useRef, useState } from 'react';
import { pickLocaleText, t } from '@/data';
import {
  getRogueliteWeaponDef,
  getRogueliteWeaponSpriteUrl,
  ROGUELITE_RARITY_META,
} from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { SynergyStarIcon } from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import '@/ui/BlessingModal.css';
import { formatStatDeltaEntries, RogueliteWeaponModIcon } from './rogueliteUiHelpers';

export interface RogueliteWeaponModModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly isTouchDevice?: boolean;
  readonly onSelectWeaponMod: (modId: string) => void;
}

/**
 * Exclusive Weapon Modification 3-choice altar modal (awarded at Waves 2-3 & 5-3).
 * Harmonized with BlessingModal's dark-walnut hearth altar & tarot parchment aesthetic.
 */
export function RogueliteWeaponModModal({
  open,
  snapshot,
  compact = false,
  isTouchDevice = false,
  onSelectWeaponMod,
}: RogueliteWeaponModModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);

  const rl = snapshot.rogueliteCold;
  const choices = rl.pendingWeaponModChoices;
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
      if (chosen) onSelectWeaponMod(chosen.id);
    },
  });

  useEffect(() => {
    if (!open || choices.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === '1' && choices[0]) {
        event.preventDefault();
        onSelectWeaponMod(choices[0].id);
      } else if (event.key === '2' && choices[1]) {
        event.preventDefault();
        onSelectWeaponMod(choices[1].id);
      } else if (event.key === '3' && choices[2]) {
        event.preventDefault();
        onSelectWeaponMod(choices[2].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, choices, onSelectWeaponMod]);

  if (!open || choices.length === 0) return null;

  const weaponDef = getRogueliteWeaponDef(rl.weaponId);
  const weaponName = weaponDef.nameKey
    ? t(locale, weaponDef.nameKey)
    : pickLocaleText(locale, weaponDef.nameZh, weaponDef.name);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-wmod-title"
      tabIndex={-1}
      data-testid="roguelite-weapon-mod-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/84 p-2.5 backdrop-blur-sm sm:p-5"
    >
      <div
        className={`relative flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-3xl border-[3px] border-[#d97706] bg-gradient-to-b from-[#3b2112] via-[#2a170c] to-[#1e1008] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(251,191,36,0.35)] ${
          compact ? 'max-w-[760px]' : 'max-w-[860px]'
        }`}
      >
        {/* Hearth Forge Header */}
        <div
          className={`relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b-2 border-[#6b4226] bg-gradient-to-r from-[#4a2611] via-[#7c2d12] to-[#4a2611] ${
            compact ? 'px-4 py-2' : 'px-6 py-3.5'
          }`}
        >
          <div className="relative z-10 flex min-w-0 items-center gap-2.5">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/80 bg-[#2b1507]/90 shadow-inner ${
                compact ? 'h-8 w-8 p-1' : 'h-11 w-11 p-1.5'
              }`}
            >
              <img
                src={getRogueliteWeaponSpriteUrl(rl.weaponId)}
                alt={weaponName}
                draggable={false}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="roguelite-wmod-title"
                className={`truncate font-black tracking-wide text-amber-100 drop-shadow ${
                  compact ? 'text-sm' : 'text-xl'
                }`}
              >
                {t(locale, 'rl_wmod_title')}
              </h2>
              {!compact && (
                <p className="truncate text-[11px] font-bold text-amber-200/85">
                  {t(
                    locale,
                    rl.combatStyle === 'ranged' ? 'rl_wmod_subtitle_ranged' : 'rl_wmod_subtitle',
                  )}
                </p>
              )}
            </div>
          </div>
          <span className="relative z-10 shrink-0 rounded-full border-2 border-amber-400/70 bg-[#1e0f07]/85 px-3 py-1 font-mono text-xs font-black text-amber-200">
            {t(locale, 'rl_wmod_wave_badge', { stage: rl.stageIndex, floor: rl.floorIndex })}
          </span>
        </div>

        {/* 3 Exclusive Mod Tarot Cards */}
        <div
          className={`grid min-h-0 flex-1 overflow-y-auto ${
            compact
              ? 'grid-cols-3 gap-2.5 p-3'
              : 'grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-5'
          }`}
        >
          {choices.map((mod, idx) => {
            const deltaEntries = formatStatDeltaEntries(mod.statDelta, locale);
            const rarityLabel = t(locale, ROGUELITE_RARITY_META[mod.rarity].labelKey);
            return (
              <button
                key={mod.id}
                type="button"
                data-testid={`roguelite-weapon-mod-card-${idx}`}
                data-mod-id={mod.id}
                onClick={() => onSelectWeaponMod(mod.id)}
                onMouseEnter={() => setFocusedIdx(idx)}
                style={{ animationDelay: `${idx * 55}ms` }}
                className={`ck-blessing-card-enter ck-bless-card-mythic group relative flex flex-col items-center justify-between overflow-hidden rounded-2xl border-[3px] text-center transition-all duration-150 hover:-translate-y-1.5 hover:brightness-[1.03] active:translate-y-0 ${
                  showGpHighlight && focusedIdx === idx ? 'ck-gp-focus -translate-y-1.5' : ''
                } ${compact ? 'min-h-[210px] p-2.5' : 'min-h-[300px] p-4'}`}
              >
                <span className="ck-trophy-shimmer" aria-hidden="true" />

                {/* Ornamental Inner Corner Filigree */}
                <span
                  className="ck-bless-corner-mythic pointer-events-none absolute top-1.5 left-1.5 h-3 w-3 rounded-tl-md border-t-2 border-l-2"
                  aria-hidden="true"
                />
                <span
                  className="ck-bless-corner-mythic pointer-events-none absolute top-1.5 right-1.5 h-3 w-3 rounded-tr-md border-t-2 border-r-2"
                  aria-hidden="true"
                />
                <span
                  className="ck-bless-corner-mythic pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 rounded-bl-md border-b-2 border-l-2"
                  aria-hidden="true"
                />
                <span
                  className="ck-bless-corner-mythic pointer-events-none absolute right-1.5 bottom-1.5 h-3 w-3 rounded-br-md border-r-2 border-b-2"
                  aria-hidden="true"
                />

                <div className="relative z-10 flex w-full items-center justify-between gap-1">
                  <span
                    className={`ck-bless-badge-mythic inline-flex shrink-0 items-center gap-0.5 rounded-full border font-black shadow-xs ${
                      compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
                    }`}
                  >
                    <SynergyStarIcon
                      className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'}
                    />
                    <span>{rarityLabel}</span>
                  </span>
                  <span className="truncate rounded-full border border-fuchsia-700/35 bg-[#fffaf0]/80 px-2 py-0.5 text-[10px] font-black text-[#701a75]">
                    {weaponName}
                  </span>
                </div>

                <div className="relative z-10 my-2 flex w-full flex-1 flex-col items-center justify-center gap-2">
                  <div
                    className={`ck-bless-halo-mythic flex items-center justify-center rounded-full ${
                      compact ? 'h-14 w-14' : 'h-20 w-20'
                    }`}
                  >
                    <RogueliteWeaponModIcon
                      specialEffectId={mod.specialEffectId}
                      className={compact ? 'h-9 w-9' : 'h-12 w-12'}
                    />
                  </div>
                  <div
                    className={`ck-bless-title-mythic font-black leading-tight ${
                      compact ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {t(locale, mod.nameKey)}
                  </div>
                  <p
                    className={`rounded-lg border border-[#8b6b46]/25 bg-[#fffaf0]/75 px-2.5 py-1.5 font-bold leading-snug text-[#422512] ${
                      compact ? 'text-[10px]' : 'text-xs'
                    }`}
                  >
                    {t(locale, mod.descKey)}
                  </p>
                  {deltaEntries.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {deltaEntries.map((entry) => (
                        <span
                          key={entry.key}
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-black ${
                            entry.isBeneficial
                              ? 'border-emerald-600/50 bg-emerald-50 text-emerald-800'
                              : 'border-rose-500/50 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {entry.label} {entry.valueText}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`ck-bless-cta-mythic relative z-10 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-b-[4px] font-black shadow-sm ${
                    compact ? 'py-1 text-xs' : 'py-2 text-sm'
                  }`}
                >
                  <span>{t(locale, 'rl_wmod_select_btn')}</span>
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
      </div>
    </div>
  );
}
