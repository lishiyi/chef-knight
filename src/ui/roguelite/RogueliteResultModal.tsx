import { useRef } from 'react';
import {
  BLESSINGS_BY_ID,
  CORE_SPRITES,
  getBlessingSpriteUrl,
  getWeaponDef,
  getWeaponSpriteUrl,
  pickLocaleText,
  t,
} from '@/data';
import { getRogueliteAutoModuleDef, getWeaponModDef } from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import {
  BossHornIcon,
  CrossedBladesIcon,
  HearthFlameIcon,
  SynergyStarIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import { RogueliteModuleIcon } from './rogueliteUiHelpers';

export interface RogueliteResultModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly returnTarget: 'title' | 'kitchen';
  readonly onPlayAgain: () => void;
  readonly onExit: () => void;
}

/**
 * Settlement modal shown upon clearing Wave 8-3 (victory) or losing all HP (defeat).
 * Displays final score, wave reached, kills/bosses slain, build summary, and Replay / Exit actions.
 */
export function RogueliteResultModal({
  open,
  snapshot,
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

  if (!open) return null;

  const locale = snapshot.locale;
  const rl = snapshot.rogueliteCold;
  const isVictory = rl.phase === 'victory';
  const weaponDef = getWeaponDef(rl.weaponId);
  const weaponName = pickLocaleText(locale, weaponDef.nameZh, weaponDef.name);
  const totalItems = Object.values(rl.ownedItems).reduce((sum, n) => sum + n, 0);
  const isNewBestScore = rl.score > 0 && rl.score >= rl.meta.bestScore;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="roguelite-result-title"
      tabIndex={-1}
      data-testid="roguelite-result-modal"
      data-outcome={isVictory ? 'victory' : 'defeat'}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#0f0704]/86 p-2.5 backdrop-blur-sm sm:p-5"
    >
      <div className="ck-parchment flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-[3px] border-[#b45309] text-center shadow-[0_24px_70px_rgba(0,0,0,0.88)]">
        {/* Header */}
        <div className="ck-wood-header flex shrink-0 flex-col items-center px-5 py-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {isVictory ? (
              <TrophyCupIcon className="h-7 w-7" />
            ) : (
              <img src={CORE_SPRITES.heart} alt="" className="h-6 w-6 object-contain opacity-80" />
            )}
            <span
              className={`rounded-full border-2 px-3 py-0.5 text-xs font-black shadow-sm ${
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
                className="rounded-full border-2 border-amber-500 bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-xs font-black text-[#78350f]"
              >
                {t(locale, 'rl_result_new_best_score')}
              </span>
            )}
          </div>
          <h2 id="roguelite-result-title" className="mt-1.5 text-lg font-black text-amber-100">
            {t(locale, isVictory ? 'rl_result_victory_title' : 'rl_result_defeat_title')}
          </h2>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-3.5 text-left">
          {/* 4-metric Summary Grid */}
          <div className="ck-parchment-card grid grid-cols-2 gap-2 rounded-2xl p-3 text-center font-mono sm:grid-cols-4">
            <div>
              <div className="text-[10px] font-bold text-[#7c5130]">
                {t(locale, 'rl_result_score_label')}
              </div>
              <div
                data-testid="roguelite-result-score"
                className="mt-0.5 text-base font-black text-[#b45309] tabular-nums"
              >
                {rl.score}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#7c5130]">
                {t(locale, 'rl_result_wave_label')}
              </div>
              <div
                data-testid="roguelite-result-wave"
                className="mt-0.5 text-base font-black text-[#3b200c] tabular-nums"
              >
                {rl.stageIndex}-{rl.floorIndex} ({rl.currentWave}/{rl.totalWaves})
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#7c5130]">
                {t(locale, 'rl_result_kills_label')}
              </div>
              <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-base font-black text-[#3b200c] tabular-nums">
                <CrossedBladesIcon className="h-3.5 w-3.5" />
                <span>{rl.totalKills}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#7c5130]">
                {t(locale, 'rl_result_bosses_label')}
              </div>
              <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-base font-black text-[#9a3412] tabular-nums">
                <BossHornIcon className="h-3.5 w-3.5" />
                <span>{rl.bossesSlain}</span>
              </div>
            </div>
          </div>

          {/* Build Summary */}
          <div className="ck-parchment-card flex flex-col gap-2 rounded-2xl p-3">
            <div className="flex items-center justify-between text-xs font-black text-[#5c361a]">
              <span>{t(locale, 'rl_result_build_summary')}</span>
              <span className="font-mono text-[11px] text-[#7c5130]">
                {t(locale, 'rl_result_items_count', { count: totalItems })}
              </span>
            </div>

            {/* Locked Weapon */}
            <div className="flex items-center gap-2 rounded-xl border border-[#c5a47e] bg-[#fffaf0] px-2.5 py-1.5">
              <img
                src={getWeaponSpriteUrl(rl.weaponId)}
                alt={weaponName}
                draggable={false}
                className="h-7 w-7 object-contain"
              />
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'rl_result_weapon_label')}
                </div>
                <div className="text-xs font-black text-[#3b200c]">{weaponName}</div>
              </div>
            </div>

            {/* Equipped Modules */}
            {rl.equippedModules.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'rl_result_modules_label')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rl.equippedModules.map((mod) => {
                    const def = getRogueliteAutoModuleDef(mod.moduleId);
                    return (
                      <span
                        key={mod.instanceId}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#b0895c] bg-[#fffaf0] px-2 py-0.5 text-[11px] font-bold text-[#3b200c]"
                      >
                        <RogueliteModuleIcon moduleId={mod.moduleId} className="h-4 w-4" />
                        <span>{def ? t(locale, def.nameKey) : mod.moduleId}</span>
                        <span className="font-mono text-[10px] font-black text-[#b45309]">
                          T{mod.tier}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Weapon Mods */}
            {rl.weaponModIds.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'rl_result_mods_label')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rl.weaponModIds.map((modId) => {
                    const mod = getWeaponModDef(modId);
                    if (!mod) return null;
                    return (
                      <span
                        key={mod.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-400 bg-orange-50 px-2 py-0.5 text-[11px] font-black text-orange-900"
                      >
                        <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(locale, mod.nameKey)}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Hearth Blessings */}
            {rl.hearthBlessings.length > 0 && (
              <div>
                <div className="mb-1 text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'rl_result_blessings_label')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rl.hearthBlessings.map((entry, idx) => {
                    const bDef = BLESSINGS_BY_ID.get(entry.blessingId);
                    if (!bDef) return null;
                    return (
                      <span
                        key={`${entry.blessingId}_${idx}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/70 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-950"
                      >
                        <img
                          src={getBlessingSpriteUrl(entry.blessingId)}
                          alt=""
                          draggable={false}
                          className="h-3.5 w-3.5 object-contain"
                        />
                        <span>{bDef.nameZh}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="flex shrink-0 items-center gap-2.5 border-t-2 border-[#b0895c] bg-[#f3e4c3] px-5 py-3">
          <button
            type="button"
            data-testid="roguelite-result-exit-btn"
            onClick={onExit}
            className="ck-wood-btn flex-1 rounded-xl py-2.5 text-xs font-black text-amber-100 sm:text-sm"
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
            className="ck-gold-btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black sm:text-sm"
          >
            <HearthFlameIcon className="h-4 w-4 shrink-0" />
            <span>{t(locale, 'rl_result_retry_btn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
