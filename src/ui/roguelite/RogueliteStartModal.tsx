import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_WEAPON_ID,
  getWeaponDef,
  getWeaponSpriteUrl,
  pickLocaleText,
  t,
  WEAPONS,
  type WeaponId,
} from '@/data';
import {
  DEFAULT_ROGUELITE_COMBAT_STYLE,
  getRogueliteAutoModuleDef,
  getRogueliteRangedWeaponProfile,
  getRogueliteWeaponModsForRun,
  ROGUELITE_RANGED_BASE_RANGE_PX,
  ROGUELITE_RANGED_DAMAGE_MULT,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteCombatStyle,
  type RogueliteMetaState,
  type RogueliteRunHistoryEntry,
} from '@/data/roguelite';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { ROGUELITE_MAX_RUN_HISTORY } from '@/game/roguelite/RogueliteSaveStore';
import {
  CrossedBladesIcon,
  HearthFlameIcon,
  MapScrollIcon,
  PadlockIcon,
  SynergyStarIcon,
  TempoHourglassIcon,
  TrophyCupIcon,
} from '@/ui/components/HandDrawnIcons';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';
import {
  formatCombatDuration,
  formatHistoryTimestamp,
  RogueliteRunSummaryBody,
  type RogueliteRunSummaryData,
} from './RogueliteRunSummaryBody';
import { ROGUELITE_RARITY_STYLES, RogueliteModuleIcon } from './rogueliteUiHelpers';

export interface RogueliteStartModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly compact?: boolean;
  readonly onStartRun: (weaponId: WeaponId, combatStyle: RogueliteCombatStyle) => void;
  readonly onResumeRun?: () => void;
  readonly onClose: () => void;
}

type StartModalTab = 'weapons' | 'history';

/**
 * Hearth Trial (Roguelite) launch & match history modal.
 * Provides two header tabs:
 * 1. Weapons: select 1 of 6 kitchen weapons locked for the run + personal best records.
 * 2. Match History: reverse-chronological archive of up to 20 finished runs with full detail replay.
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
  const [combatStyle, setCombatStyle] = useState<RogueliteCombatStyle>(
    DEFAULT_ROGUELITE_COMBAT_STYLE,
  );
  const [activeTab, setActiveTab] = useState<StartModalTab>('weapons');
  const [selectedHistoryRunId, setSelectedHistoryRunId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab('weapons');
      setSelectedHistoryRunId(null);
    }
  }, [open]);

  const history = snapshot.rogueliteCold.history;
  const selectedHistoryEntry = useMemo<RogueliteRunHistoryEntry | null>(() => {
    if (!selectedHistoryRunId) return null;
    return history.find((entry) => entry.runId === selectedHistoryRunId) ?? null;
  }, [history, selectedHistoryRunId]);

  const handleBackOrClose = () => {
    if (activeTab === 'history' && selectedHistoryEntry) {
      setSelectedHistoryRunId(null);
      return;
    }
    onClose();
  };

  const handleSwitchTab = (nextTab: StartModalTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'weapons') {
      setSelectedHistoryRunId(null);
    }
  };

  useDialogA11y({ open, containerRef, onClose: handleBackOrClose });
  useGamepadNavigation({
    enabled: open,
    containerRef,
    autoFocusSelector:
      activeTab === 'weapons'
        ? `[data-testid="roguelite-weapon-card-${selectedWeaponId}"]`
        : selectedHistoryEntry
          ? '[data-testid="roguelite-history-back-btn"]'
          : history.length > 0
            ? `[data-testid="roguelite-history-entry-${history[0]!.runId}"]`
            : '[data-testid="roguelite-start-tab-weapons"]',
    onCancel: handleBackOrClose,
    onPrevTab: () => handleSwitchTab('weapons'),
    onNextTab: () => handleSwitchTab('history'),
    onStart: activeTab === 'weapons' ? () => onStartRun(selectedWeaponId, combatStyle) : undefined,
  });

  const selectedHistorySummary = useMemo<RogueliteRunSummaryData | null>(() => {
    if (!selectedHistoryEntry) return null;
    return {
      cleared: selectedHistoryEntry.cleared,
      score: selectedHistoryEntry.score,
      reachedWave: selectedHistoryEntry.reachedWave,
      totalWaves: ROGUELITE_TOTAL_WAVES,
      stageIndex: selectedHistoryEntry.stageIndex,
      floorIndex: selectedHistoryEntry.floorIndex,
      biomeId: selectedHistoryEntry.biomeId,
      weaponId: selectedHistoryEntry.weaponId,
      level: selectedHistoryEntry.level,
      totalKills: selectedHistoryEntry.totalKills,
      bossesSlain: selectedHistoryEntry.bossesSlain,
      equippedModules: selectedHistoryEntry.equippedModules,
      weaponModIds: selectedHistoryEntry.weaponModIds,
      ownedItems: selectedHistoryEntry.ownedItems,
      runStats: selectedHistoryEntry.runStats,
      finalStats: selectedHistoryEntry.finalStats,
      finishedAtIso: selectedHistoryEntry.finishedAtIso,
    };
  }, [selectedHistoryEntry]);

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

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Weapons / Match History Tab Switcher */}
            <div
              role="tablist"
              aria-label={t(locale, 'rl_start_title')}
              className="flex items-center rounded-xl border border-amber-400/45 bg-[#241209]/90 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'weapons'}
                data-testid="roguelite-start-tab-weapons"
                onClick={() => handleSwitchTab('weapons')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition sm:text-xs ${
                  activeTab === 'weapons'
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#2b1507] shadow-sm'
                    : 'text-amber-200/85 hover:text-amber-100'
                }`}
              >
                <CrossedBladesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'rl_start_tab_weapons')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                data-testid="roguelite-start-tab-history"
                onClick={() => handleSwitchTab('history')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition sm:text-xs ${
                  activeTab === 'history'
                    ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#2b1507] shadow-sm'
                    : 'text-amber-200/85 hover:text-amber-100'
                }`}
              >
                <MapScrollIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(locale, 'rl_start_tab_history', { count: history.length })}</span>
              </button>
            </div>

            <div
              data-testid="roguelite-start-records"
              className="hidden items-center gap-2 rounded-xl border border-amber-400/40 bg-[#241209]/85 px-2.5 py-1 font-mono text-[10px] font-black text-amber-200 sm:flex sm:text-xs"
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

        {/* Main Content Area */}
        {activeTab === 'weapons' ? (
          <div
            data-gp-scroll="true"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4 [@media(max-height:480px)]:p-2"
          >
            {/* Combat Style Selector: Melee Cleave vs Ranged Volley */}
            <div className="mb-2.5 grid grid-cols-2 gap-2 sm:mb-3 sm:gap-2.5 [@media(max-height:480px)]:mb-1.5 [@media(max-height:480px)]:gap-1.5">
              <button
                type="button"
                data-testid="roguelite-style-melee"
                aria-pressed={combatStyle === 'melee'}
                onClick={() => setCombatStyle('melee')}
                className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left transition [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 ${
                  combatStyle === 'melee'
                    ? 'border-[#d97706] bg-gradient-to-r from-[#fffbeb] to-[#fef3c7] ring-2 ring-amber-400/85 shadow-sm'
                    : 'border-[#b0895c] bg-[#fff9ec]/85 hover:border-[#d97706]/75'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6 ${
                    combatStyle === 'melee'
                      ? 'border-amber-500 bg-amber-100'
                      : 'border-[#c5a47e] bg-[#f7ebd1]'
                  }`}
                >
                  <CrossedBladesIcon className="h-4.5 w-4.5 [@media(max-height:480px)]:h-3.5 [@media(max-height:480px)]:w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[#3b200c] sm:text-sm">
                    {t(locale, 'rl_start_style_melee_title')}
                  </div>
                  <div className="truncate text-[10px] font-bold text-[#7c5130] sm:text-[11px]">
                    {t(locale, 'rl_start_style_melee_desc')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid="roguelite-style-ranged"
                aria-pressed={combatStyle === 'ranged'}
                onClick={() => setCombatStyle('ranged')}
                className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left transition [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1 ${
                  combatStyle === 'ranged'
                    ? 'border-sky-600 bg-gradient-to-r from-[#f0f9ff] to-[#e0f2fe] ring-2 ring-sky-400/90 shadow-sm'
                    : 'border-[#b0895c] bg-[#fff9ec]/85 hover:border-sky-500/75'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6 ${
                    combatStyle === 'ranged'
                      ? 'border-sky-500 bg-sky-100'
                      : 'border-[#c5a47e] bg-[#f7ebd1]'
                  }`}
                >
                  <SynergyStarIcon className="h-4.5 w-4.5 hue-rotate-[165deg] brightness-110 [@media(max-height:480px)]:h-3.5 [@media(max-height:480px)]:w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-black text-[#0c4a6e] sm:text-sm">
                    {t(locale, 'rl_start_style_ranged_title')}
                  </div>
                  <div className="truncate text-[10px] font-bold text-sky-900/80 sm:text-[11px]">
                    {t(locale, 'rl_start_style_ranged_desc')}
                  </div>
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 [@media(max-height:480px)]:grid-cols-3 [@media(max-height:480px)]:gap-1.5">
              {WEAPONS.map((w) => {
                const isSelected = selectedWeaponId === w.id;
                const mods = getRogueliteWeaponModsForRun(w.id, combatStyle);
                const hasMods = mods.length > 0;
                const rangedProfile = getRogueliteRangedWeaponProfile(w.id);
                const isRanged = combatStyle === 'ranged';
                const rangedEffectiveRange = Math.round(
                  ROGUELITE_RANGED_BASE_RANGE_PX * rangedProfile.rangeMult,
                );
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
                        ? isRanged
                          ? 'border-sky-600 bg-gradient-to-b from-[#f0f9ff] to-[#e0f2fe] ring-2 ring-sky-400/90 shadow-[0_6px_20px_rgba(2,132,199,0.24)]'
                          : 'border-[#d97706] bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] ring-2 ring-amber-400/90 shadow-[0_6px_20px_rgba(217,119,6,0.28)]'
                        : 'border-[#b0895c] bg-[#fff9ec] hover:border-[#d97706]/80 hover:bg-[#fffdf6]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 p-1.5 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9 ${
                              isSelected
                                ? isRanged
                                  ? 'border-sky-500 bg-sky-100'
                                  : 'border-amber-500 bg-amber-100'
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
                          className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black text-white shadow-xs ${
                            isRanged
                              ? 'border-sky-600/80 bg-gradient-to-r from-sky-600 to-cyan-500'
                              : 'border-orange-500/80 bg-gradient-to-r from-orange-500 to-amber-500'
                          }`}
                        >
                          <SynergyStarIcon className="h-3 w-3 shrink-0" />
                          <span>
                            {t(
                              locale,
                              isRanged
                                ? 'rl_start_ranged_mods_badge'
                                : 'rl_start_spatula_mods_badge',
                            )}
                          </span>
                        </div>
                      )}

                      <p
                        className={`mt-1.5 line-clamp-2 text-[11px] leading-snug font-bold [@media(max-height:480px)]:text-[10px] ${
                          isRanged ? 'text-sky-950' : 'text-[#5c361a]'
                        }`}
                      >
                        {isRanged ? t(locale, rangedProfile.descKey) : w.passiveDescZh}
                      </p>
                    </div>

                    {/* Compact Weapon Feel Stats */}
                    <div className="mt-2 flex items-center justify-between gap-1 rounded-xl border border-[#d6b98c] bg-[#f8eed6]/80 px-2 py-1 font-mono text-[10px] font-black text-[#4a2b13]">
                      <span>
                        {t(locale, 'rl_start_stat_damage')} ×
                        {(isRanged
                          ? w.damageMult * rangedProfile.damageMult * ROGUELITE_RANGED_DAMAGE_MULT
                          : w.damageMult
                        ).toFixed(2)}
                      </span>
                      <span>
                        {t(locale, 'rl_start_stat_speed')} ×{w.attackSpeedMult.toFixed(2)}
                      </span>
                      <span>
                        {t(locale, 'rl_start_stat_range')}{' '}
                        {isRanged
                          ? `${rangedEffectiveRange}px`
                          : w.rangeDeltaPx >= 0
                            ? `+${w.rangeDeltaPx}`
                            : w.rangeDeltaPx}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : selectedHistoryEntry && selectedHistorySummary ? (
          /* Match History Detail View */
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#d6b98c] bg-[#f7ebd1] px-3.5 py-2 sm:px-5 [@media(max-height:480px)]:py-1.5">
              <button
                type="button"
                data-testid="roguelite-history-back-btn"
                onClick={() => setSelectedHistoryRunId(null)}
                className="ck-wood-btn inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-black text-amber-100"
              >
                <span>← {t(locale, 'rl_history_back_to_list')}</span>
              </button>
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-black ${
                    selectedHistoryEntry.cleared
                      ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                      : 'border-rose-500 bg-rose-100 text-rose-900'
                  }`}
                >
                  {t(
                    locale,
                    selectedHistoryEntry.cleared
                      ? 'rl_history_outcome_victory'
                      : 'rl_history_outcome_defeat',
                  )}
                </span>
                <span className="truncate text-xs font-black text-[#3b200c] sm:text-sm">
                  {t(locale, 'rl_history_detail_title')}
                </span>
              </div>
              <span className="hidden shrink-0 font-mono text-[11px] font-bold text-[#7c5130] sm:inline">
                {formatHistoryTimestamp(selectedHistoryEntry.finishedAtIso, locale)}
              </span>
            </div>
            <div
              data-gp-scroll="true"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 [@media(max-height:480px)]:p-2"
            >
              <RogueliteRunSummaryBody
                locale={locale}
                data={selectedHistorySummary}
                compact={compact}
                testIdPrefix="roguelite-history-detail"
              />
            </div>
          </div>
        ) : (
          /* Match History List View (up to 20 reverse-chronological runs) */
          <div
            data-gp-scroll="true"
            data-testid="roguelite-history-list"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-4 [@media(max-height:480px)]:p-2"
          >
            {history.length === 0 ? (
              <div
                data-testid="roguelite-history-empty"
                className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#c5a47e] bg-[#fff9ec]/70 p-6 text-center"
              >
                <MapScrollIcon className="h-10 w-10 opacity-75" />
                <div className="text-sm font-black text-[#4a2b13]">
                  {t(locale, 'rl_history_empty_title')}
                </div>
                <p className="max-w-md text-xs font-bold text-[#7c5130]">
                  {t(locale, 'rl_history_empty_desc', { max: ROGUELITE_MAX_RUN_HISTORY })}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-bold text-[#7c5130]">
                  {t(locale, 'rl_history_count_hint', { max: ROGUELITE_MAX_RUN_HISTORY })}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 [@media(max-height:480px)]:grid-cols-2">
                  {history.map((entry) => {
                    const weaponDef = getWeaponDef(entry.weaponId);
                    const weaponName = pickLocaleText(locale, weaponDef.nameZh, weaponDef.name);
                    return (
                      <button
                        key={entry.runId}
                        type="button"
                        data-testid={`roguelite-history-entry-${entry.runId}`}
                        data-outcome={entry.cleared ? 'victory' : 'defeat'}
                        onClick={() => setSelectedHistoryRunId(entry.runId)}
                        className={`flex flex-col gap-1.5 rounded-2xl border-2 p-2.5 text-left transition hover:brightness-[0.98] active:scale-[0.99] ${
                          entry.cleared
                            ? 'border-emerald-600/75 bg-gradient-to-br from-[#f0fdf4] via-[#fffdf6] to-[#fef9c3]/70'
                            : 'border-[#c5a47e] bg-[#fff9ec]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${
                                entry.cleared
                                  ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                                  : 'border-rose-500 bg-rose-100 text-rose-900'
                              }`}
                            >
                              {t(
                                locale,
                                entry.cleared
                                  ? 'rl_history_outcome_victory'
                                  : 'rl_history_outcome_defeat',
                              )}
                            </span>
                            <img
                              src={getWeaponSpriteUrl(entry.weaponId)}
                              alt={weaponName}
                              draggable={false}
                              className="h-6 w-6 shrink-0 object-contain"
                            />
                            <span className="truncate text-xs font-black text-[#3b200c]">
                              {weaponName}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] font-bold text-[#7c5130]">
                            {formatHistoryTimestamp(entry.finishedAtIso, locale)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[#d6b98c]/85 bg-[#f8eed6]/80 px-2 py-1 font-mono text-[10.5px] font-black text-[#4a2b13] tabular-nums">
                          <span>
                            {entry.stageIndex}-{entry.floorIndex}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[#b45309]">
                            <TrophyCupIcon className="h-3 w-3 shrink-0" />
                            {entry.score.toLocaleString()}
                          </span>
                          <span>Lv.{entry.level}</span>
                          <span className="inline-flex items-center gap-0.5 text-[#6b4226]">
                            <TempoHourglassIcon className="h-3 w-3 shrink-0" />
                            {formatCombatDuration(entry.runStats.totalCombatSec)}
                          </span>
                        </div>

                        {/* Equipped Off-hand Modules Preview Strip */}
                        {entry.equippedModules.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {entry.equippedModules.map((mod) => {
                              const def = getRogueliteAutoModuleDef(mod.moduleId);
                              const rarity = def?.tiers[mod.tier]?.rarity ?? 'common';
                              const style = ROGUELITE_RARITY_STYLES[rarity];
                              return (
                                <span
                                  key={mod.instanceId}
                                  title={
                                    def ? `${t(locale, def.nameKey)} T${mod.tier}` : mod.moduleId
                                  }
                                  className={`relative inline-flex h-7 w-7 items-center justify-center rounded-lg border ${style.cardBorder} ${style.cardBg}`}
                                >
                                  <RogueliteModuleIcon
                                    moduleId={mod.moduleId}
                                    className="h-4.5 w-4.5"
                                  />
                                  <span className="absolute -right-0.5 -bottom-0.5 rounded bg-[#2b1507]/90 px-0.5 font-mono text-[8px] leading-tight font-black text-amber-200">
                                    T{mod.tier}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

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
              onClick={() => onStartRun(selectedWeaponId, combatStyle)}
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
