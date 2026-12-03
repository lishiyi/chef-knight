import { useEffect, useState } from 'react';
import {
  BIOMES,
  BIOMES_BY_ID,
  CORE_SPRITES,
  formatNumber,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  RECIPES,
  RECIPES_BY_ID,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface CookingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onSelectRecipe: (recipeId: string) => void;
  readonly onClose: () => void;
}

/**
 * Four-Page Leather-Bound Parchment Cookbook modal (1 page per Biome, matching Steam Chef Knight),
 * displaying all 16 bespoke hand-drawn plated dishes and ingredient requirements with page-turn controls.
 */
export function CookingModal({
  open,
  snapshot,
  onSelectRecipe,
  onClose,
}: CookingModalProps) {
  const { cooking, inventory, unlockedRecipes, effectiveStats } = snapshot;

  const [pageIdx, setPageIdx] = useState<number>(0);

  // Sync initial page to the currently active recipe's biome whenever the cookbook opens
  useEffect(() => {
    if (!open) return;
    const activeDef = RECIPES_BY_ID.get(cooking.activeRecipeId);
    const targetBiomeId = activeDef?.biomeId ?? snapshot.selectedBiomeId;
    const idx = BIOMES.findIndex((b) => b.id === targetBiomeId);
    if (idx >= 0) {
      setPageIdx(idx);
    }
  }, [open, cooking.activeRecipeId, snapshot.selectedBiomeId]);

  if (!open) {
    return null;
  }

  const boilingRecipe = cooking.cookingRecipeId
    ? RECIPES_BY_ID.get(cooking.cookingRecipeId)
    : null;

  const currentBiome = BIOMES[pageIdx] ?? BIOMES[0]!;
  const biomeRecipes = RECIPES.filter(
    (r) => r.biomeId === currentBiome.id,
  ).sort((a, b) => a.tier - b.tier);
  const biomeUnlocked = biomeRecipes.filter((r) =>
    unlockedRecipes.includes(r.id),
  ).length;

  const spiceMult = 3 + (effectiveStats.masterSpiceLevel ?? 0) * 0.5;
  const leftRecipes = biomeRecipes.slice(0, 2);
  const rightRecipes = biomeRecipes.slice(2);

  const renderRecipeCard = (recipe: (typeof biomeRecipes)[number]) => {
    const isUnlocked = unlockedRecipes.includes(recipe.id);
    const isSelected = cooking.activeRecipeId === recipe.id;
    const isFeatured =
      isUnlocked && cooking.featuredRecipeId === recipe.id;
    const affordable = recipe.ingredients.every(
      (req) => (inventory[req.ingredientId] ?? 0) >= req.quantity,
    );
    const baseEffGold = Math.max(
      1,
      Math.round(recipe.sellPriceGold * effectiveStats.dishPriceMult),
    );
    const effGold = isFeatured
      ? Math.max(
          1,
          Math.round(recipe.sellPriceGold * effectiveStats.dishPriceMult * 1.8),
        )
      : baseEffGold;
    const effTime = Math.max(
      0.25,
      recipe.cookTimeSec / effectiveStats.cookSpeedMult,
    );

    return (
      <div
        key={recipe.id}
        data-testid={`recipe-card-${recipe.id}`}
        data-featured={isFeatured ? 'true' : 'false'}
        className={`ck-parchment-card flex flex-col justify-between gap-2 rounded-2xl p-2.5 transition sm:p-3 ${
          isSelected
            ? '!border-[#d97706] !bg-[#fff6d6] ring-2 ring-amber-400/60'
            : isFeatured
              ? '!border-[#ea580c] !bg-[#fff7ed] ring-1 ring-orange-400/55'
              : isUnlocked
                ? ''
                : 'opacity-60'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#4a2d19] bg-[#f3e1bc] p-1">
            <img
              src={getDishSpriteUrl(recipe.id)}
              alt={recipe.nameZh}
              className={`h-full w-full object-contain ${
                !isUnlocked ? 'grayscale brightness-75' : ''
              }`}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-sm font-black text-[#2b1507]">
                {recipe.nameZh}
              </span>
              <span className="rounded bg-[#e7d6b4] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6b4226]">
                T{recipe.tier}
              </span>
              {isFeatured && (
                <span
                  data-testid="featured-recipe-badge"
                  className="rounded-full border border-[#c2410c] bg-gradient-to-r from-amber-300 to-orange-300 px-1.5 py-0.5 text-[10px] font-black text-[#7c2d12]"
                >
                  👑 ×1.8
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-black ${
                  isFeatured
                    ? 'border-[#c2410c] bg-[#ffedd5] text-[#9a3412]'
                    : 'border-[#b45309] bg-[#fef3c7] text-[#92400e]'
                }`}
              >
                <img
                  src={getCurrencySpriteUrl('gold')}
                  alt=""
                  className="h-3.5 w-3.5 object-contain"
                />
                {formatNumber(effGold)}
                {effGold > recipe.sellPriceGold && (
                  <span className="ml-0.5 text-[10px] text-[#8c6b4a] line-through">
                    {formatNumber(
                      isFeatured ? baseEffGold : recipe.sellPriceGold,
                    )}
                  </span>
                )}
              </span>
              <span className="font-mono text-[11px] font-bold text-[#6b4226]">
                ⏱ {effTime.toFixed(1)}s
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#dcc196] pt-2">
          <div className="flex flex-wrap gap-1 text-[10.5px]">
            {recipe.ingredients.map((req) => {
              const ing = INGREDIENTS_BY_ID.get(req.ingredientId);
              const ingBiome = ing
                ? BIOMES_BY_ID.get(ing.biomeId)
                : null;
              const owned = inventory[req.ingredientId] ?? 0;
              const enough = owned >= req.quantity;
              return (
                <span
                  key={req.ingredientId}
                  title={
                    ingBiome
                      ? `产出区域：${ingBiome.nameZh}`
                      : undefined
                  }
                  className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 font-mono font-bold ${
                    enough
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                      : 'border-[#be123c] bg-[#ffe4e6] text-[#881337]'
                  }`}
                >
                  <img
                    src={getIngredientSpriteUrl(req.ingredientId)}
                    alt=""
                    className="h-3.5 w-3.5 object-contain"
                  />
                  {ing?.nameZh ?? req.ingredientId} {owned}/{req.quantity}
                </span>
              );
            })}
          </div>

          <div className="shrink-0">
            {!isUnlocked ? (
              <span className="inline-block rounded-xl border border-[#a87c4f] bg-[#e7d6b4] px-2 py-1 text-[10.5px] font-bold text-[#6b4226]">
                🔒{' '}
                {recipe.unlockRule.type === 'scroll'
                  ? `L${recipe.unlockRule.minLayer}+ 卷轴`
                  : '卷轴解锁'}
              </span>
            ) : isSelected ? (
              <span className="inline-block rounded-xl border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-1 text-[11px] font-black text-[#92400e]">
                ✓ 当前选用
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelectRecipe(recipe.id)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-black ${
                  affordable ? 'ck-emerald-btn' : 'ck-wood-btn'
                }`}
              >
                {affordable ? '切换并可煮' : '切换此菜'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="cooking-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[93dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-[4px] border-[#4b2812] shadow-2xl">
        {/* Leather-Bound Book Cover Header */}
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <img
              src={CORE_SPRITES.stationRecipeBook}
              alt=""
              className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-black text-amber-200 sm:text-base">
                📖 大厨菜谱书 · Illustrated Cookbook（{unlockedRecipes.length}/
                {RECIPES.length}）
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-amber-100/80 sm:text-xs">
                售价已含 {Math.round(effectiveStats.dishPriceMult * 100)}% 炉灶溢价
                {effectiveStats.cauldronBatchSize > 1
                  ? ` · 每锅出 ${effectiveStats.cauldronBatchSize} 碗`
                  : ''}
                {effectiveStats.seasoningUnlocked
                  ? ` · ✨ 调味台撒料 ×${spiceMult} 售价`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="cooking-modal-close-btn"
            onClick={onClose}
            aria-label="关闭菜谱书"
            title="关闭 (Esc)"
            className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl"
          >
            ✕
          </button>
        </div>

        {/* 6-Chapter Bookmark Tabs (clean 3x2 on mobile, full 6-column bar on desktop with zero clipping) */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b-2 border-[#c29760] bg-[#e9d4aa] px-2.5 py-1.5 sm:grid-cols-6 sm:gap-1.5 sm:px-3.5 sm:py-2">
          {BIOMES.map((biome, idx) => {
            const pageRecipes = RECIPES.filter((r) => r.biomeId === biome.id);
            const unlockedCount = pageRecipes.filter((r) =>
              unlockedRecipes.includes(r.id),
            ).length;
            const hasCookable = pageRecipes.some(
              (r) =>
                unlockedRecipes.includes(r.id) &&
                r.ingredients.every(
                  (req) => (inventory[req.ingredientId] ?? 0) >= req.quantity,
                ),
            );
            const hasFeatured = pageRecipes.some(
              (r) => r.id === cooking.featuredRecipeId,
            );
            const active = idx === pageIdx;
            return (
              <button
                key={biome.id}
                type="button"
                data-testid={`cookbook-tab-${biome.id}`}
                onClick={() => setPageIdx(idx)}
                className={`relative flex min-w-0 items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-1 text-[10.5px] font-black transition sm:py-1.5 sm:text-[11px] ${
                  active
                    ? 'border-[#3b2314] bg-[#fff8e6] text-[#2b1507] shadow-sm'
                    : 'border-transparent bg-[#dcc493]/75 text-[#6b4226] hover:bg-[#e8d6b0]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full border border-[#2b180c]"
                  style={{ backgroundColor: biome.palette.accent }}
                />
                <span className="truncate">
                  {biome.order}.{biome.nameZh}
                </span>
                <span className="shrink-0 font-mono text-[9.5px] opacity-75">
                  {unlockedCount}/{pageRecipes.length}
                </span>
                {hasFeatured && (
                  <span
                    className="shrink-0 text-[10px]"
                    title="本页含今日热门料理 ×1.8 售价"
                  >
                    👑
                  </span>
                )}
                {hasCookable && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 ring-1 ring-emerald-200"
                    title="本页有可立即烹煮的料理"
                  />
                )}
              </button>
            );
          })}
        </div>

        {boilingRecipe && (
          <div className="flex shrink-0 items-center gap-2 border-b-2 border-[#c29760] bg-[#fef3c7] px-4 py-1.5 text-xs font-bold text-[#9a3412] sm:px-5">
            <img
              src={getDishSpriteUrl(boilingRecipe.id)}
              alt=""
              className="h-5 w-5 object-contain"
            />
            <span>
              大锅正在烹煮「{boilingRecipe.nameZh}」（
              {Math.round(cooking.progressRatio * 100)}%），切换配方将在本锅完成后生效。
            </span>
          </div>
        )}

        {/* Open Double-Spread Illustrated Flip-Book Pages */}
        <div
          key={currentBiome.id}
          className="relative min-h-0 flex-1 overflow-y-auto bg-[#f6e8c8] p-3 sm:p-4"
        >
          {/* Decorative crimson bookmark ribbon tucked at the center spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 hidden h-6 w-3.5 -translate-x-1/2 rounded-b-sm border-x border-b border-[#5b1111] bg-gradient-to-b from-[#b91c1c] to-[#dc2626] shadow-sm sm:block"
          />

          <div className="mb-2.5 flex items-center justify-between border-b-2 border-dashed border-[#c29760] pb-1.5">
            <div className="flex items-center gap-2 text-xs font-black text-[#3b200c]">
              <span
                className="inline-block h-3 w-3 rounded-full border border-[#2b180c]"
                style={{ backgroundColor: currentBiome.palette.accent }}
              />
              <span>
                第 {currentBiome.order} 章 · {currentBiome.nameZh}
              </span>
              <span className="font-mono text-[10px] font-semibold text-[#7c5130]">
                {currentBiome.name}
              </span>
            </div>
            <span className="rounded bg-[#5c361a] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              本章已收录 {biomeUnlocked}/{biomeRecipes.length}
            </span>
          </div>

          {/* Two-Page Open Spread with stitched center book spine on landscape/desktop */}
          <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
            {/* Subtle parchment spine shadow divider on 2-page spread */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 hidden w-4 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#7c4c24]/22 to-transparent sm:block"
            />

            {/* Left Page (Foundation & Mid-tier dishes) */}
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#d6b685] bg-[#fbf1da]/90 p-2.5 shadow-inner">
              <div className="flex items-center justify-between border-b border-[#dfc49a] pb-1 text-[10px] font-bold text-[#7c5130]">
                <span>🍳 招牌入门料理</span>
                <span className="font-mono">P.{pageIdx * 2 + 1}</span>
              </div>
              {leftRecipes.map(renderRecipeCard)}
            </div>

            {/* Right Page (Signature & Feast-tier dishes) */}
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[#d6b685] bg-[#fbf1da]/90 p-2.5 shadow-inner">
              <div className="flex items-center justify-between border-b border-[#dfc49a] pb-1 text-[10px] font-bold text-[#7c5130]">
                <span>👑 宫廷进阶佳肴</span>
                <span className="font-mono">P.{pageIdx * 2 + 2}</span>
              </div>
              {rightRecipes.map(renderRecipeCard)}
            </div>
          </div>
        </div>

        {/* Flip-Book Page Turn Footer */}
        <div className="flex shrink-0 items-center justify-between border-t-2 border-[#c29760] bg-[#e9d4aa] px-4 py-2 text-xs font-black text-[#4a2b14]">
          <button
            type="button"
            data-testid="cookbook-prev-page"
            disabled={pageIdx <= 0}
            onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
            className={`rounded-xl px-3.5 py-1.5 ${
              pageIdx <= 0
                ? 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#9b7c54]'
                : 'ck-wood-btn'
            }`}
          >
            ◀ 上一页
          </button>
          <div className="flex items-center gap-2 font-mono text-xs font-black text-[#5c361a]">
            <span>
              第 {pageIdx + 1} / {BIOMES.length} 章
            </span>
            <span className="hidden text-[10px] font-bold text-[#855a34] sm:inline">
              (P.{pageIdx * 2 + 1}–{pageIdx * 2 + 2})
            </span>
          </div>
          <button
            type="button"
            data-testid="cookbook-next-page"
            disabled={pageIdx >= BIOMES.length - 1}
            onClick={() => setPageIdx((p) => Math.min(BIOMES.length - 1, p + 1))}
            className={`rounded-xl px-3.5 py-1.5 ${
              pageIdx >= BIOMES.length - 1
                ? 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#9b7c54]'
                : 'ck-wood-btn'
            }`}
          >
            下一页 ▶
          </button>
        </div>
      </div>
    </div>
  );
}
