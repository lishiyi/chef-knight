import { useEffect, useRef, useState } from 'react';
import {
  BIOMES_BY_ID,
  CORE_SPRITES,
  type DungeonDifficulty,
  formatNumber,
  getBiomeBannerUrl,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES_BY_ID,
  type TranslationKey,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot, RunEndReason } from '@/game/core';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface ResultScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly isTouchDevice?: boolean;
  readonly onReturnToKitchen: () => void;
  readonly onSelectDifficulty?: (difficulty: DungeonDifficulty) => void;
  readonly onTallyTick?: () => void;
}

const REASON_META: Record<
  RunEndReason,
  {
    readonly badgeKey: TranslationKey;
    readonly titleKey: TranslationKey;
    readonly badgeClass: string;
    readonly headerIcon: string;
  }
> = {
  biome_cleared: {
    badgeKey: 'result_badge_cleared',
    titleKey: 'result_title_cleared',
    badgeClass: 'border-[#b45309] bg-[#fef3c7] text-[#78350f]',
    headerIcon: CORE_SPRITES.chestBig,
  },
  timeout: {
    badgeKey: 'result_badge_timeout',
    titleKey: 'result_title_timeout',
    badgeClass: 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]',
    headerIcon: CORE_SPRITES.portalDescent,
  },
  player_ko: {
    badgeKey: 'result_badge_ko',
    titleKey: 'result_title_ko',
    badgeClass: 'border-[#be123c] bg-[#ffe4e6] text-[#881337]',
    headerIcon: CORE_SPRITES.heart,
  },
  manual_exit: {
    badgeKey: 'result_badge_manual',
    titleKey: 'result_title_manual',
    badgeClass: 'border-[#6b4226] bg-[#f3e1bc] text-[#3b200c]',
    headerIcon: CORE_SPRITES.stationCauldron,
  },
};

type DamageBucketKey = 'basic' | 'signature' | 'blessing' | 'other';

const DAMAGE_BUCKETS: ReadonlyArray<{
  readonly key: DamageBucketKey;
  readonly icon: string;
  readonly labelKey: TranslationKey;
  readonly barClass: string;
  readonly dotClass: string;
}> = [
  {
    key: 'basic',
    icon: '⚔️',
    labelKey: 'result_damage_basic',
    barClass: 'bg-[#d97706]',
    dotClass: 'bg-[#d97706]',
  },
  {
    key: 'signature',
    icon: '⚡',
    labelKey: 'result_damage_signature',
    barClass: 'bg-[#2563eb]',
    dotClass: 'bg-[#2563eb]',
  },
  {
    key: 'blessing',
    icon: '🔥',
    labelKey: 'result_damage_blessing',
    barClass: 'bg-[#9333ea]',
    dotClass: 'bg-[#9333ea]',
  },
  {
    key: 'other',
    icon: '💥',
    labelKey: 'result_damage_other',
    barClass: 'bg-[#64748b]',
    dotClass: 'bg-[#64748b]',
  },
];

/** Hand-drawn warm parchment settlement ledger showing rolling loot tally, gems, scrolls, and newly unlocked biome art. */
export function ResultScreen({
  snapshot,
  isTouchDevice = false,
  onReturnToKitchen,
  onSelectDifficulty,
  onTallyTick,
}: ResultScreenProps) {
  const locale = snapshot.locale;
  const summary = snapshot.lastRunSummary;
  const meta = REASON_META[summary?.reason ?? 'timeout'];
  const biome = summary ? BIOMES_BY_ID.get(summary.biomeId) : null;
  const newlyUnlockedBiome = summary?.newlyUnlockedBiomeId
    ? BIOMES_BY_ID.get(summary.newlyUnlockedBiomeId)
    : null;
  const collectedEntries = summary
    ? Object.entries(summary.collectedIngredients).filter(([, qty]) => qty > 0)
    : [];
  const totalIngredients = collectedEntries.reduce((acc, [, q]) => acc + q, 0);
  const breakdown = summary?.damageBreakdown;
  const damageEntries =
    breakdown && breakdown.total > 0
      ? DAMAGE_BUCKETS.map((bucket) => {
          const amount = breakdown[bucket.key];
          const pct = Math.round((amount / breakdown.total) * 100);
          return { ...bucket, amount, pct };
        }).filter((entry) => entry.amount > 0)
      : [];
  const mvpEntry = damageEntries.reduce<(typeof damageEntries)[number] | null>(
    (best, entry) => (!best || entry.amount > best.amount ? entry : best),
    null,
  );

  // Smooth ease-out count-up roll animation (0 -> 1 over 0.48s) with pentatonic audio ticks
  const [tallyProgress, setTallyProgress] = useState(1);
  const onTallyTickRef = useRef(onTallyTick);
  onTallyTickRef.current = onTallyTick;

  useEffect(() => {
    if (!summary) {
      setTallyProgress(1);
      return;
    }
    const hasNumbers =
      summary.enemiesDefeated > 0 ||
      summary.elitesDefeated > 0 ||
      summary.greenGemsCollected > 0 ||
      summary.spiceBagsCollected > 0 ||
      summary.emberCharcoalGained > 0 ||
      totalIngredients > 0 ||
      summary.damageBreakdown.total > 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hasNumbers || prefersReduced || typeof requestAnimationFrame !== 'function') {
      setTallyProgress(1);
      return;
    }

    setTallyProgress(0);
    const durationMs = 480;
    const startMs = performance.now();
    let lastTickMs = -1000;
    let tickCount = 0;
    let rafId = 0;
    let cancelled = false;

    const step = (now: number) => {
      if (cancelled) return;
      const raw = Math.min(1, Math.max(0, (now - startMs) / durationMs));
      const eased = 1 - (1 - raw) ** 3;
      setTallyProgress(eased);

      if (raw < 0.95 && tickCount < 4 && now - lastTickMs >= 95) {
        lastTickMs = now;
        tickCount += 1;
        onTallyTickRef.current?.();
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setTallyProgress(1);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [summary, totalIngredients]);

  // Desktop keyboard shortcut: press Space to return to kitchen
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code !== 'Space' && event.key !== ' ') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      onReturnToKitchen();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onReturnToKitchen]);

  const containerRef = useRef<HTMLDivElement>(null);

  useGamepadNavigation({
    enabled: snapshot.scene === 'result' && snapshot.activeModal === 'none',
    containerRef,
    onConfirm: onReturnToKitchen,
    onCancel: onReturnToKitchen,
    onStart: onReturnToKitchen,
  });

  const rollInt = (target: number): number => {
    if (target <= 0 || tallyProgress >= 0.999) return target;
    return Math.round(target * tallyProgress);
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-screen-title"
      tabIndex={-1}
      data-testid="result-screen"
      className="ck-parchment pointer-events-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl text-center"
    >
      {/* Carved-wood ribbon header */}
      <div className="ck-wood-header flex shrink-0 flex-col items-center px-5 py-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <img src={meta.headerIcon} alt="" className="h-7 w-7 object-contain" />
          <span
            className={`rounded-full border-2 px-3 py-0.5 text-xs font-black shadow-sm ${meta.badgeClass}`}
          >
            {t(locale, meta.badgeKey)}
          </span>
          {summary?.difficulty === 'relaxed' && (
            <span
              data-testid="result-difficulty-badge"
              title={t(locale, 'difficulty_relaxed_tooltip')}
              className="rounded-full border-2 border-emerald-900 bg-emerald-600 px-2.5 py-0.5 text-xs font-black text-white shadow-sm"
            >
              {t(locale, 'difficulty_relaxed_badge')}
            </span>
          )}
          {(summary?.newClearTimeRecord || summary?.newKillsRecord) && (
            <span
              data-testid="result-new-record-badge"
              className="rounded-full border-2 border-[#b45309] bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-xs font-black text-[#78350f] shadow-sm"
            >
              {t(locale, 'result_new_record')}
            </span>
          )}
        </div>
        <h2 id="result-screen-title" className="mt-1.5 text-base font-black text-amber-100">
          {t(locale, meta.titleKey)}
        </h2>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 pt-3.5 pb-2">
        {newlyUnlockedBiome && (
          <div
            data-testid="result-biome-unlocked"
            className="relative mb-3 w-full shrink-0 overflow-hidden rounded-2xl border-2 border-[#b45309] shadow-md"
          >
            <img
              src={getBiomeBannerUrl(newlyUnlockedBiome.id)}
              alt={pickLocaleText(locale, newlyUnlockedBiome.nameZh, newlyUnlockedBiome.name)}
              className="h-20 w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1e1108]/92 via-[#1e1108]/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-3 py-2 text-left text-xs font-black text-amber-200 drop-shadow">
              {t(locale, 'result_biome_unlocked', {
                order: newlyUnlockedBiome.order,
                biome: pickLocaleText(locale, newlyUnlockedBiome.nameZh, newlyUnlockedBiome.name),
                trap: pickLocaleText(
                  locale,
                  newlyUnlockedBiome.trap.nameZh,
                  newlyUnlockedBiome.trap.name,
                ),
              })}
            </div>
          </div>
        )}

        {summary && (
          <div className="w-full space-y-2.5 text-left">
            <div className="ck-parchment-card grid grid-cols-3 gap-2 rounded-2xl p-2.5 text-center font-mono text-xs">
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'result_stat_progress')}
                </div>
                <div className="mt-1 font-black text-[#3b200c]">
                  {biome ? pickLocaleText(locale, biome.nameZh, biome.name) : summary.biomeId}{' '}
                  {summary.reachedLayer}/4
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'result_stat_kills')}
                </div>
                <div
                  data-testid="result-enemies-defeated"
                  className="mt-1 flex items-center justify-center gap-1 font-black tabular-nums text-[#3b200c]"
                >
                  <span>⚔️ {rollInt(summary.enemiesDefeated)}</span>
                  {summary.elitesDefeated > 0 && (
                    <span
                      data-testid="result-elites-defeated"
                      className="rounded-md border border-[#b45309] bg-[#fef3c7] px-1 py-0.2 text-[10px] font-black text-[#92400e]"
                    >
                      👑×{rollInt(summary.elitesDefeated)}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  {t(locale, 'result_stat_green_gems')}
                </div>
                <div
                  data-testid="result-green-gems"
                  className="mt-1 flex items-center justify-center gap-1 font-black tabular-nums text-[#15803d]"
                >
                  <img
                    src={getCurrencySpriteUrl('greenGems')}
                    alt=""
                    className="h-4 w-4 object-contain"
                  />
                  <span>+{rollInt(summary.greenGemsCollected)}</span>
                </div>
              </div>
            </div>

            {breakdown && breakdown.total > 0 && (
              <div
                data-testid="result-damage-breakdown"
                className="ck-parchment-card rounded-2xl px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-black text-[#5c361a]">
                  <span className="flex items-center gap-1">
                    <span>📊 {t(locale, 'result_damage_title')}</span>
                    <span className="font-mono text-[10px] font-bold tabular-nums text-[#8c6440]">
                      ({formatNumber(rollInt(breakdown.total))})
                    </span>
                  </span>
                  {mvpEntry && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#b45309] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-black text-[#92400e]">
                      <span>🏆 {t(locale, 'result_damage_mvp')}</span>
                      <span>
                        {mvpEntry.icon} {t(locale, mvpEntry.labelKey)}
                      </span>
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-[#e6d5b8] ring-1 ring-[#a6835c]/40">
                  {damageEntries.map((entry) => (
                    <div
                      key={entry.key}
                      className={`h-full ${entry.barClass} transition-[width] duration-300`}
                      style={{ width: `${(entry.amount / breakdown.total) * 100}%` }}
                      title={`${t(locale, entry.labelKey)} ${entry.pct}% (${formatNumber(entry.amount)})`}
                    />
                  ))}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums">
                  {damageEntries.map((entry) => {
                    const isMvp = mvpEntry?.key === entry.key;
                    return (
                      <span
                        key={entry.key}
                        className={`inline-flex items-center gap-1 ${
                          isMvp
                            ? 'rounded-md border border-[#d97706]/60 bg-[#fef3c7]/80 px-1.5 py-0.5 font-black text-[#78350f]'
                            : 'font-bold text-[#5c361a]'
                        }`}
                      >
                        <span className={`h-2 w-2 shrink-0 rounded-full ${entry.dotClass}`} />
                        <span>
                          {entry.icon} {t(locale, entry.labelKey)}
                        </span>
                        <span className="text-[#9a3412]">{entry.pct}%</span>
                        <span className="text-[#7c5130]">
                          {formatNumber(rollInt(entry.amount))}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="ck-parchment-card rounded-2xl p-2.5">
              <div className="flex items-center justify-between text-xs font-black text-[#5c361a]">
                <span>
                  {t(locale, 'result_ingredients_title')}
                  {totalIngredients > 0 && (
                    <span className="ml-1 font-mono text-[11px] tabular-nums text-[#9a3412]">
                      {t(locale, 'result_ingredients_total', {
                        count: rollInt(totalIngredients),
                      })}
                    </span>
                  )}
                </span>
                {(summary.spiceBagsCollected > 0 || summary.emberCharcoalGained > 0) && (
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {summary.emberCharcoalGained > 0 && (
                      <span
                        data-testid="result-ember-charcoal"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#ea580c] bg-[#ffedd5] px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-[#9a3412]"
                      >
                        <img
                          src={CORE_SPRITES.emberCharcoal}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        +{rollInt(summary.emberCharcoalGained)} {t(locale, 'ember_charcoal_name')}
                      </span>
                    )}
                    {summary.spiceBagsCollected > 0 && (
                      <span
                        data-testid="result-spice-bags"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d97706] bg-[#fef3c7] px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-[#92400e]"
                      >
                        <img
                          src={CORE_SPRITES.spiceBag}
                          alt=""
                          className="h-3.5 w-3.5 object-contain"
                        />
                        {t(locale, 'result_spice_bags', {
                          count: rollInt(summary.spiceBagsCollected),
                        })}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {collectedEntries.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {collectedEntries.map(([id, qty]) => {
                    const def = INGREDIENTS_BY_ID.get(id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#a6835c] bg-[#fffaf0] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#3b200c]"
                      >
                        <img
                          src={getIngredientSpriteUrl(id)}
                          alt=""
                          className="h-4 w-4 object-contain"
                        />
                        <span>
                          {def ? pickLocaleText(locale, def.nameZh, def.name) : id} ×
                          {Math.max(1, rollInt(qty))}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-1.5 text-xs font-medium text-[#8c6440]">
                  {t(locale, 'result_no_ingredients')}
                </div>
              )}
            </div>

            {summary.unlockedRecipeIds.length > 0 && (
              <div className="rounded-2xl border-2 border-[#7e22ce]/55 bg-[#f3e8ff] p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#581c87]">
                  <img src={CORE_SPRITES.recipeScroll} alt="" className="h-4 w-4 object-contain" />
                  <span>{t(locale, 'result_new_scrolls')}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {summary.unlockedRecipeIds.map((rid) => {
                    const rec = RECIPES_BY_ID.get(rid);
                    return (
                      <span
                        key={rid}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#a855f7] bg-white px-2 py-0.5 text-xs font-bold text-[#581c87]"
                      >
                        <img
                          src={getDishSpriteUrl(rid)}
                          alt=""
                          className="h-4 w-4 object-contain"
                        />
                        <span>{rec ? pickLocaleText(locale, rec.nameZh, rec.name) : rid}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {summary.reason === 'player_ko' &&
              summary.difficulty === 'spicy' &&
              onSelectDifficulty && (
                <div
                  data-testid="result-casual-guidance"
                  className="rounded-2xl border border-emerald-600/45 bg-emerald-50/90 px-3 py-2 text-left text-[11px] text-emerald-950"
                >
                  {snapshot.preferredDifficulty !== 'relaxed' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 leading-snug font-bold">
                        {t(locale, 'result_defeated_casual_hint')}
                      </span>
                      <button
                        type="button"
                        data-testid="result-switch-casual-btn"
                        onClick={() => onSelectDifficulty('relaxed')}
                        className="shrink-0 rounded-xl border border-emerald-800/70 bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white shadow-sm transition hover:bg-emerald-700"
                      >
                        {t(locale, 'result_defeated_switch_casual_btn')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        data-testid="result-switched-casual-state"
                        className="min-w-0 flex-1 leading-snug font-black text-emerald-800"
                      >
                        {t(locale, 'result_defeated_switched_casual')}
                      </span>
                      <button
                        type="button"
                        data-testid="result-undo-standard-btn"
                        onClick={() => onSelectDifficulty('spicy')}
                        className="shrink-0 rounded-lg border border-emerald-700/40 bg-white/80 px-2 py-0.5 text-[10.5px] font-bold text-emerald-900 transition hover:bg-emerald-100"
                      >
                        {t(locale, 'result_defeated_undo_standard_btn')}
                      </button>
                    </div>
                  )}
                </div>
              )}
          </div>
        )}
      </div>

      <div className="flex w-full shrink-0 px-5 pt-2 pb-4">
        <button
          type="button"
          onClick={onReturnToKitchen}
          className="ck-gold-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
        >
          <img src={CORE_SPRITES.stationCauldron} alt="" className="h-5 w-5 object-contain" />
          <span>{t(locale, 'result_return_kitchen_short')}</span>
          {!isTouchDevice && (
            <span className="rounded border border-[#78350f]/35 bg-[#78350f]/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-[#5c361a]">
              Space
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
