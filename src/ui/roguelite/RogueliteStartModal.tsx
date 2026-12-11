import { useRef, useState } from 'react';
import {
  DEFAULT_WEAPON_ID,
  getWeaponSpriteUrl,
  pickLocaleText,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import { getWeaponModsForWeapon, type RogueliteMetaState } from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  CrossedBladesIcon,
  HearthFlameIcon,
  PadlockIcon,
  SynergyStarIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

export interface RogueliteStartModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly onStartRun: (weaponId: WeaponId) => void;
  readonly onResumeRun?: () => void;
  readonly onClose: () => void;
}

/**
 * Hearth Trial (Roguelite) weapon selection modal.
 * Displays all 6 kitchen weapons (locked for the duration of the run), highlights
 * Forged Iron Spatula's exclusive weapon mods, and shows personal best wave & score.
 */
export function RogueliteStartModal({
  open,
  snapshot,
  compact = false,
  onStartRun,
  onResumeRun,
  onClose,
}: RogueliteStartModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedWeaponId, setSelectedWeaponId] = useState<WeaponId>(DEFAULT_WEAPON_ID);

  useDialogA11y({ open, containerRef, onClose });
  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector: `[data-testid="roguelite-weapon-card-${selectedWeaponId}"]`,
    onCancel: onClose,
    onStart: () => onStartRun(selectedWeaponId),
  });

  if (!open) return null;

  const locale = snapshot.locale;
  const meta: RogueliteMetaState = snapshot.rogueliteCold.meta;
  const hasResumable = snapshot.rogueliteCold.hasResumableRun;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-start-modal-title"
      tabIndex={-1}
      data-testid="roguelite-start-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#120804]/82 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[96dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-[3px] border-[#c2410c] sm:max-h-[92dvh] sm:rounded-3xl">
        {/* Carved Wood & Flame Header */}
        <div className="ck-wood-header flex shrink-0 flex-wrap items-center justify-between gap-2 px-3.5 py-2 sm:px-5 sm:py-3 [@media(max-height:480px)]:py-1.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-amber-400/80 bg-[#2a1208] shadow-inner [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7">
              <HearthFlameIcon className="h-5.5 w-5.5 [@media(max-height:480px)]:h-4 [@media(max-height:480px)]:w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="roguelite-start-modal-title"
                className="truncate text-sm font-black text-amber-100 sm:text-lg"
              >
                {t(locale, 'rl_start_title')}
              </h2>
              {!compact && (
                <p className="truncate text-[11px] font-bold text-amber-200/80">
                  {t(locale, 'rl_start_subtitle')}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div
              data-testid="roguelite-start-records"
              className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#241209]/85 px-2.5 py-1 font-mono text-[10px] font-black text-amber-200 sm:text-xs"
            >
              <span className="inline-flex items-center gap-1">
                <TrophyCupIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {t(locale, 'rl_start_best_wave')}: {meta.highestWave}/24
                </span>
              </span>
              <span className="opacity-45">|</span>
              <span>
                {t(locale, 'rl_start_best_score')}: {meta.bestScore}
              </span>
              {!compact && meta.totalClears > 0 && (
                <>
                  <span className="opacity-45">|</span>
                  <span>
                    {t(locale, 'rl_start_total_clears')}: {meta.totalClears}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              data-testid="roguelite-start-close-btn"
              onClick={onClose}
              aria-label={t(locale, 'rl_start_close_aria')}
              title={t(locale, 'close_esc_title')}
              className="ck-wood-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base leading-none font-black text-amber-100"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 6 Weapon Cards Grid */}
        <div
          data-gp-scroll="true"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4 [@media(max-height:480px)]:p-2"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3 [@media(max-height:480px)]:grid-cols-3 [@media(max-height:480px)]:gap-1.5">
            {WEAPONS.map((w) => {
              const isSelected = selectedWeaponId === w.id;
              const mods = getWeaponModsForWeapon(w.id);
              const hasMods = mods.length > 0;
              const name = pickLocaleText(locale, w.nameZh, w.name);

              return (
                <button
                  key={w.id}
                  type="button"
                  data-testid={`roguelite-weapon-card-${w.id}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedWeaponId(w.id)}
                  className={`group relative flex flex-col justify-between rounded-2xl border-2 p-2.5 text-left transition sm:p-3 [@media(max-height:480px)]:p-2 ${
                    isSelected
                      ? 'border-[#d97706] bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] ring-2 ring-amber-400/90 shadow-[0_6px_20px_rgba(217,119,6,0.28)]'
                      : 'border-[#b0895c] bg-[#fff9ec] hover:border-[#d97706]/80 hover:bg-[#fffdf6]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9 ${
                            isSelected
                              ? 'border-amber-500 bg-amber-100'
                              : 'border-[#c5a47e] bg-[#f7ebd1]'
                          }`}
                        >
                          <img
                            src={getWeaponSpriteUrl(w.id)}
                            alt={name}
                            draggable={false}
                            className="h-full w-full object-contain transition-transform group-hover:scale-110"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-black text-[#3b200c]">{name}</div>
                          <div className="truncate text-[10.5px] font-bold text-[#7c5130]">
                            {w.taglineZh}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#8b6b46]/60 bg-[#f3e1bc] px-1.5 py-0.5 text-[9.5px] font-black text-[#5c361a]">
                        <PadlockIcon className="h-2.5 w-2.5 shrink-0" />
                        <span>{t(locale, 'rl_start_weapon_locked_badge')}</span>
                      </span>
                    </div>

                    {hasMods && (
                      <div
                        data-testid={`roguelite-weapon-mods-badge-${w.id}`}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-orange-500/80 bg-gradient-to-r from-orange-500 to-amber-500 px-2 py-0.5 text-[10px] font-black text-white shadow-xs"
                      >
                        <SynergyStarIcon className="h-3 w-3 shrink-0" />
                        <span>{t(locale, 'rl_start_spatula_mods_badge')}</span>
                      </div>
                    )}

                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug font-bold text-[#5c361a] [@media(max-height:480px)]:text-[10px]">
                      {w.passiveDescZh}
                    </p>
                  </div>

                  {/* Compact Weapon Feel Stats */}
                  <div className="mt-2 flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c] bg-[#f8eed6]/80 px-2 py-1 font-mono text-[10px] font-black text-[#4a2b13]">
                    <span>
                      {t(locale, 'rl_start_stat_damage')} ×{w.damageMult.toFixed(2)}
                    </span>
                    <span>
                      {t(locale, 'rl_start_stat_speed')} ×{w.attackSpeedMult.toFixed(2)}
                    </span>
                    <span>
                      {t(locale, 'rl_start_stat_range')}{' '}
                      {w.rangeDeltaPx >= 0 ? `+${w.rangeDeltaPx}` : w.rangeDeltaPx}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 border-[#b0895c] bg-[#f3e4c3] px-4 py-2.5 sm:px-5 [@media(max-height:480px)]:py-1.5">
          <div className="text-[11px] font-bold text-[#6b4226]">
            {t(locale, 'rl_biome_card_isolation_note')}
          </div>
          <div className="flex items-center gap-2">
            {hasResumable && onResumeRun && (
              <button
                type="button"
                data-testid="roguelite-start-resume-btn"
                onClick={onResumeRun}
                className="ck-wood-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black text-amber-100 [@media(max-height:480px)]:py-1.5"
              >
                <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'rl_start_resume_btn')}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="roguelite-start-confirm-btn"
              onClick={() => onStartRun(selectedWeaponId)}
              className="ck-gold-btn inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black sm:text-sm [@media(max-height:480px)]:py-1.5"
            >
              <CrossedBladesIcon className="h-4 w-4 shrink-0" />
              <span>{t(locale, 'rl_start_launch_btn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
