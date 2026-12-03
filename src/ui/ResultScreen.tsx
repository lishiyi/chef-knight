import { useEffect, useRef, useState } from 'react';
import {
  BIOMES_BY_ID,
  CORE_SPRITES,
  getBiomeBannerUrl,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES_BY_ID,
} from '@/data';
import type { ReadonlyGameSnapshot, RunEndReason } from '@/game/core';

interface ResultScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onReturnToKitchen: () => void;
  readonly onRetryDungeon: () => void;
  readonly onOpenSkillTree?: () => void;
  readonly onOpenQuests?: () => void;
  readonly onTallyTick?: () => void;
}

const REASON_META: Record<
  RunEndReason,
  {
    readonly badge: string;
    readonly title: string;
    readonly badgeClass: string;
    readonly headerIcon: string;
  }
> = {
  biome_cleared: {
    badge: '👑 区域通关',
    title: '满载而归！成功开启第 4 层大宝箱',
    badgeClass: 'border-[#b45309] bg-[#fef3c7] text-[#78350f]',
    headerIcon: CORE_SPRITES.chestBig,
  },
  timeout: {
    badge: '⏱ 时间耗尽',
    title: '探险倒计时结束，战利品已全额带回',
    badgeClass: 'border-[#0369a1] bg-[#e0f2fe] text-[#0c4a6e]',
    headerIcon: CORE_SPRITES.portalDescent,
  },
  player_ko: {
    badge: '❤️ 体力耗尽',
    title: '紧急撤回厨房，本轮战利品全额保留',
    badgeClass: 'border-[#be123c] bg-[#ffe4e6] text-[#881337]',
    headerIcon: CORE_SPRITES.heart,
  },
  manual_exit: {
    badge: '🚪 主动撤离',
    title: '提前返回厨房准备烹饪',
    badgeClass: 'border-[#6b4226] bg-[#f3e1bc] text-[#3b200c]',
    headerIcon: CORE_SPRITES.stationCauldron,
  },
};

/** Hand-drawn warm parchment settlement ledger showing rolling loot tally, gems, scrolls, newly unlocked biome art, and quest alerts. */
export function ResultScreen({
  snapshot,
  onReturnToKitchen,
  onRetryDungeon,
  onOpenSkillTree,
  onOpenQuests,
  onTallyTick,
}: ResultScreenProps) {
  const summary = snapshot.lastRunSummary;
  const meta = REASON_META[summary?.reason ?? 'timeout'];
  const biome = summary ? BIOMES_BY_ID.get(summary.biomeId) : null;
  const newlyUnlockedBiome = summary?.newlyUnlockedBiomeId
    ? BIOMES_BY_ID.get(summary.newlyUnlockedBiomeId)
    : null;
  const nextTargetBiome = BIOMES_BY_ID.get(snapshot.selectedBiomeId);
  const collectedEntries = summary
    ? Object.entries(summary.collectedIngredients).filter(([, qty]) => qty > 0)
    : [];
  const totalIngredients = collectedEntries.reduce((acc, [, q]) => acc + q, 0);

  // Smooth ease-out count-up roll animation (0 -> 1 over ~720ms) with pentatonic audio ticks
  const [tallyProgress, setTallyProgress] = useState(1);
  const onTallyTickRef = useRef(onTallyTick);
  onTallyTickRef.current = onTallyTick;

  const summaryKey = summary
    ? `${summary.biomeId}:${summary.reachedLayer}:${summary.enemiesDefeated}:${summary.greenGemsCollected}:${summary.spiceBagsCollected}:${totalIngredients}`
    : 'none';

  useEffect(() => {
    if (!summary) {
      setTallyProgress(1);
      return;
    }
    const hasNumbers =
      summary.enemiesDefeated > 0 ||
      summary.greenGemsCollected > 0 ||
      summary.spiceBagsCollected > 0 ||
      totalIngredients > 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hasNumbers || prefersReduced || typeof requestAnimationFrame !== 'function') {
      setTallyProgress(1);
      return;
    }

    setTallyProgress(0);
    const durationMs = 720;
    const startMs = performance.now();
    let lastTickMs = -1000;
    let tickCount = 0;
    let rafId = 0;

    const step = (now: number) => {
      const raw = Math.min(1, Math.max(0, (now - startMs) / durationMs));
      const eased = 1 - Math.pow(1 - raw, 3);
      setTallyProgress(eased);

      if (raw < 0.96 && tickCount < 5 && now - lastTickMs >= 120) {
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
    return () => cancelAnimationFrame(rafId);
  }, [summaryKey, summary, totalIngredients]);

  const rollInt = (target: number): number =>
    tallyProgress >= 0.999 ? target : Math.round(target * tallyProgress);

  return (
    <div
      data-testid="result-screen"
      className="ck-parchment pointer-events-auto flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-3xl text-center"
    >
      {/* Carved-wood ribbon header */}
      <div className="ck-wood-header flex flex-col items-center px-5 py-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <img
            src={meta.headerIcon}
            alt=""
            className="h-7 w-7 object-contain"
          />
          <span
            className={`rounded-full border-2 px-3 py-0.5 text-xs font-black shadow-sm ${meta.badgeClass}`}
          >
            {meta.badge}
          </span>
          {(summary?.newClearTimeRecord || summary?.newKillsRecord) && (
            <span
              data-testid="result-new-record-badge"
              className="rounded-full border-2 border-[#b45309] bg-gradient-to-r from-amber-300 to-yellow-200 px-2.5 py-0.5 text-xs font-black text-[#78350f] shadow-sm"
            >
              🏅 新纪录
            </span>
          )}
        </div>
        <h2 className="mt-2 text-base font-black text-amber-100">
          {meta.title}
        </h2>
      </div>

      <div className="flex flex-col items-center p-5">
        {newlyUnlockedBiome && (
          <div
            data-testid="result-biome-unlocked"
            className="relative mb-3.5 w-full overflow-hidden rounded-2xl border-2 border-[#b45309] shadow-md"
          >
            <img
              src={getBiomeBannerUrl(newlyUnlockedBiome.id)}
              alt={newlyUnlockedBiome.nameZh}
              className="h-20 w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1e1108]/92 via-[#1e1108]/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 px-3 py-2 text-left text-xs font-black text-amber-200 drop-shadow">
              🎉 已解锁新生态区域：{newlyUnlockedBiome.order}.{' '}
              {newlyUnlockedBiome.nameZh}（{newlyUnlockedBiome.name}）！
            </div>
          </div>
        )}

        {summary && (
          <div className="w-full space-y-3 text-left">
            <div className="ck-parchment-card grid grid-cols-3 gap-2 rounded-2xl p-3 text-center font-mono text-xs">
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  到达进度
                </div>
                <div className="mt-1 font-black text-[#3b200c]">
                  {biome?.nameZh ?? summary.biomeId} {summary.reachedLayer}/4
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-[#7c5130]">
                  击败怪物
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
                  获得绿宝石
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

            <div className="ck-parchment-card rounded-2xl p-3">
              <div className="flex items-center justify-between text-xs font-black text-[#5c361a]">
                <span>
                  🧺 本轮收集食材
                  {totalIngredients > 0 && (
                    <span className="ml-1 font-mono text-[11px] tabular-nums text-[#9a3412]">
                      (共 {rollInt(totalIngredients)} 份)
                    </span>
                  )}
                </span>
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
                    +{rollInt(summary.spiceBagsCollected)} 香料袋
                  </span>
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
                          {def?.nameZh ?? id} ×{Math.max(1, rollInt(qty))}
                        </span>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-1.5 text-xs font-medium text-[#8c6440]">
                  本轮未拾取到食材
                </div>
              )}
            </div>

            {summary.unlockedRecipeIds.length > 0 && (
              <div className="rounded-2xl border-2 border-[#7e22ce]/55 bg-[#f3e8ff] p-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#581c87]">
                  <img
                    src={CORE_SPRITES.recipeScroll}
                    alt=""
                    className="h-4 w-4 object-contain"
                  />
                  <span>新解锁菜谱卷轴</span>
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
                        <span>{rec?.nameZh ?? rid}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {snapshot.claimableQuestCount > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#be123c]/60 bg-[#ffe4e6] px-3 py-2 text-xs font-bold text-[#881337]">
                <div className="flex items-center gap-2">
                  <img
                    src={getCurrencySpriteUrl('redGems')}
                    alt=""
                    className="h-4 w-4 shrink-0 object-contain"
                  />
                  <span>
                    有 <span className="font-black">{snapshot.claimableQuestCount}</span>{' '}
                    个阶段委托可领红宝石！
                  </span>
                </div>
                {onOpenQuests && (
                  <button
                    type="button"
                    data-testid="result-quick-quests"
                    onClick={onOpenQuests}
                    className="ck-crimson-btn shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-black"
                  >
                    ♦️ 立即领取
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {(snapshot.affordableSkillCount > 0 && onOpenSkillTree) && (
          <button
            type="button"
            data-testid="result-quick-skills"
            onClick={onOpenSkillTree}
            className="ck-emerald-btn mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
          >
            <img
              src={CORE_SPRITES.stationStoveTree}
              alt=""
              className="h-4 w-4 object-contain"
            />
            <span>🔥 炉灶有 {snapshot.affordableSkillCount} 项可升级，直达技能树</span>
          </button>
        )}

        <div className="mt-4 flex w-full gap-3">
          <button
            type="button"
            onClick={onReturnToKitchen}
            className="ck-gold-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
          >
            <img
              src={CORE_SPRITES.stationCauldron}
              alt=""
              className="h-5 w-5 object-contain"
            />
            <span>返回厨房煮菜</span>
          </button>
          <button
            type="button"
            onClick={onRetryDungeon}
            className="ck-wood-btn rounded-xl px-3.5 py-2.5 text-xs font-bold"
          >
            ⚔️ {nextTargetBiome ? `出征：${nextTargetBiome.nameZh}` : '再来一局'}
          </button>
        </div>
      </div>
    </div>
  );
}

