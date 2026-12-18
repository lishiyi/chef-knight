import { useEffect, useRef, useState } from 'react';
import {
  BIOMES,
  BIOMES_BY_ID,
  type BiomeId,
  CORE_SPRITES,
  formatNumber,
  getCriticPermanentPriceBonus,
  getCurrencySpriteUrl,
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  getRecipeMastery,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES,
  RECIPES_BY_ID,
  t,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { getSeasoningMultiplier, MIN_COOK_DURATION_SEC } from '@/game/systems';
import {
  CookbookIcon,
  CriticMedalIcon,
  CrownEliteIcon,
  PadlockIcon,
  SynergyStarIcon,
  stripLeadingEmojiPrefix,
  TempoHourglassIcon,
} from '@/ui/components/HandDrawnIcons';
import { TouchInspectPopover } from '@/ui/components/TouchInspectPopover';
import { useDialogA11y } from '@/ui/useDialogA11y';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

interface CookingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onSelectRecipe: (recipeId: string) => void;
  readonly onClose: () => void;
}

function resolveTargetPageIdx(activeRecipeId: string, selectedBiomeId: BiomeId): number {
  const activeDef = RECIPES_BY_ID.get(activeRecipeId);
  const targetBiomeId = activeDef?.biomeId ?? selectedBiomeId;
  const idx = BIOMES.findIndex((b) => b.id === targetBiomeId);
  return Math.max(idx, 0);
}

/**
 * Illustrated Leather-Bound Parchment Cookbook modal (1 chapter per Biome),
 * displaying all plated dishes, 3-star Recipe Mastery badges & progress bars, and ingredient requirements.
 */
export function CookingModal({ open, snapshot, onSelectRecipe, onClose }: CookingModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { cooking, inventory, unlockedRecipes, effectiveStats, recipeCookCounts, locale } =
    snapshot;

  const [pageIdx, setPageIdx] = useState<number>(() =>
    resolveTargetPageIdx(cooking.activeRecipeId, snapshot.selectedBiomeId),
  );

  // Sync page to the currently active recipe's biome whenever the cookbook opens
  useEffect(() => {
    if (!open) return;
    setPageIdx(resolveTargetPageIdx(cooking.activeRecipeId, snapshot.selectedBiomeId));
  }, [open, cooking.activeRecipeId, snapshot.selectedBiomeId]);

  useDialogA11y({ open, containerRef, onClose });

  useGamepadNavigation({
    enabled: open,
    containerRef,
    onPrevTab: () => setPageIdx((prev) => (prev - 1 + BIOMES.length) % BIOMES.length),
    onNextTab: () => setPageIdx((prev) => (prev + 1) % BIOMES.length),
    onCancel: onClose,
  });

  if (!open) {
    return null;
  }

  const boilingRecipe = cooking.cookingRecipeId ? RECIPES_BY_ID.get(cooking.cookingRecipeId) : null;

  const currentBiome = BIOMES[pageIdx] ?? BIOMES[0]!;
  const biomeRecipes = RECIPES.filter((r) => r.biomeId === currentBiome.id).sort(
    (a, b) => a.tier - b.tier,
  );
  const biomeUnlocked = biomeRecipes.filter((r) => unlockedRecipes.includes(r.id)).length;

  const spiceMult = getSeasoningMultiplier(effectiveStats.masterSpiceLevel);
  const criticPermBonus = getCriticPermanentPriceBonus(snapshot.gourmetCritic.reviewsCompleted);
  const criticPermBonusPct = Math.round(criticPermBonus * 100);
  const totalDishPriceMult = effectiveStats.dishPriceMult * (1 + criticPermBonus);
  // Interleave left (T1/T2) & right (T3/T4) into 2x2 rows so every row & card aligns with uniform height
  const spreadRecipes = [biomeRecipes[0], biomeRecipes[2], biomeRecipes[1], biomeRecipes[3]].filter(
    (r): r is (typeof biomeRecipes)[number] => Boolean(r),
  );

  const renderRecipeCard = (recipe: (typeof biomeRecipes)[number]) => {
    const isUnlocked = unlockedRecipes.includes(recipe.id);
    const isSelected = cooking.activeRecipeId === recipe.id;
    const isFeatured = isUnlocked && cooking.featuredRecipeId === recipe.id;
    const cookCount = recipeCookCounts[recipe.id] ?? 0;
    const mastery = getRecipeMastery(cookCount);
    const affordable = recipe.ingredients.every(
      (req) => (inventory[req.ingredientId] ?? 0) >= req.quantity,
    );
    const baseEffGold = Math.max(
      1,
      Math.round(recipe.sellPriceGold * totalDishPriceMult * mastery.priceMult),
    );
    const effGold = isFeatured
      ? Math.max(1, Math.round(recipe.sellPriceGold * totalDishPriceMult * mastery.priceMult * 1.5))
      : baseEffGold;
    const effTime = Math.max(
      MIN_COOK_DURATION_SEC,
      recipe.cookTimeSec / effectiveStats.cookSpeedMult,
    );

    const masteryCardBorder =
      mastery.frameTone === 'gold'
        ? '!border-[#ca8a04] shadow-[inset_0_0_0_1px_rgba(250,204,21,0.55)]'
        : mastery.frameTone === 'silver'
          ? '!border-[#64748b] shadow-[inset_0_0_0_1px_rgba(203,213,225,0.55)]'
          : mastery.frameTone === 'bronze'
            ? '!border-[#b45309] shadow-[inset_0_0_0_1px_rgba(217,119,6,0.35)]'
            : '';

    const masteryBadgeStyle =
      mastery.frameTone === 'gold'
        ? 'border-[#a16207] bg-gradient-to-r from-amber-300 to-yellow-200 text-[#713f12]'
        : mastery.frameTone === 'silver'
          ? 'border-[#475569] bg-gradient-to-r from-slate-200 to-slate-100 text-[#1e293b]'
          : 'border-[#9a3412] bg-gradient-to-r from-amber-200 to-orange-200 text-[#7c2d12]';

    const masteryDishFrame =
      mastery.frameTone === 'gold'
        ? 'border-[#ca8a04] bg-gradient-to-b from-[#fef9c3] to-[#fde68a]'
        : mastery.frameTone === 'silver'
          ? 'border-[#64748b] bg-gradient-to-b from-[#f8fafc] to-[#e2e8f0]'
          : mastery.frameTone === 'bronze'
            ? 'border-[#b45309] bg-gradient-to-b from-[#ffedd5] to-[#fed7aa]'
            : 'border-[#4a2d19] bg-[#f3e1bc]';

    const recipeName = pickLocaleText(locale, recipe.nameZh, recipe.name);

    return (
      <div
        key={recipe.id}
        data-testid={`recipe-card-${recipe.id}`}
        data-featured={isFeatured ? 'true' : 'false'}
        data-mastery-stars={String(mastery.stars)}
        className={`ck-parchment-card flex h-full flex-col justify-between gap-1.5 rounded-2xl p-2.5 transition sm:p-3 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:rounded-xl [@media(max-height:480px)]:p-2 ${
          isSelected
            ? '!border-[#d97706] !bg-[#fff6d6] ring-2 ring-amber-400/60'
            : isFeatured
              ? '!border-[#ea580c] !bg-[#fff7ed] ring-1 ring-orange-400/55'
              : isUnlocked
                ? masteryCardBorder
                : 'opacity-60'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 p-1 sm:h-12 sm:w-12 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-9 [@media(max-height:480px)]:rounded-lg [@media(max-height:480px)]:p-0.5 ${masteryDishFrame}`}
          >
            <img
              src={getDishSpriteUrl(recipe.id)}
              alt={recipeName}
              className={`h-full w-full object-contain ${
                !isUnlocked ? 'grayscale brightness-75' : ''
              }`}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1 [@media(max-height:480px)]:space-y-0.5">
            <div
              data-testid={`recipe-title-row-${recipe.id}`}
              className="flex flex-nowrap items-center gap-1"
            >
              <span className="min-w-0 truncate text-xs font-black text-[#2b1507] sm:text-sm [@media(max-height:480px)]:text-[11.5px]">
                {recipeName}
              </span>
              {isUnlocked && mastery.stars > 0 && (
                <span
                  data-testid={`recipe-mastery-badge-${recipe.id}`}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9.5px] font-black leading-none [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:text-[8.5px] ${masteryBadgeStyle}`}
                  title={t(locale, 'cookbook_mastery_title', {
                    count: mastery.cookCount,
                    pct: Math.round(mastery.bonusPct * 100),
                  })}
                >
                  {'★'.repeat(mastery.stars)} +{Math.round(mastery.bonusPct * 100)}%
                </span>
              )}
            </div>

            <div
              data-testid={`recipe-price-row-${recipe.id}`}
              className="flex flex-nowrap items-center gap-1 sm:gap-1.5"
            >
              <span
                className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[11px] font-black [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[10px] ${
                  isFeatured
                    ? 'border-[#c2410c] bg-[#ffedd5] text-[#9a3412]'
                    : 'border-[#b45309] bg-[#fef3c7] text-[#92400e]'
                }`}
              >
                <img
                  src={getCurrencySpriteUrl('gold')}
                  alt=""
                  className="h-3.5 w-3.5 object-contain [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3"
                />
                {formatNumber(effGold)}
                {effGold > recipe.sellPriceGold && (
                  <span className="ml-0.5 text-[9.5px] text-[#8c6b4a] line-through [@media(max-height:480px)]:hidden">
                    {formatNumber(isFeatured ? baseEffGold : recipe.sellPriceGold)}
                  </span>
                )}
              </span>
              {isFeatured && (
                <span
                  data-testid="featured-recipe-badge"
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[#c2410c] bg-gradient-to-r from-amber-300 to-orange-300 px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#7c2d12] [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:text-[8.5px]"
                >
                  <CrownEliteIcon className="h-3 w-3 shrink-0" />
                  <span>×1.5</span>
                </span>
              )}
              <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-mono text-[10.5px] font-bold text-[#6b4226] [@media(max-height:480px)]:text-[9.5px]">
                <TempoHourglassIcon className="h-3 w-3 shrink-0" />
                <span>{effTime.toFixed(1)}s</span>
              </span>
            </div>

            {isUnlocked && (
              <div className="flex items-center gap-1.5 [@media(max-height:480px)]:hidden">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full border border-[#c29760]/70 bg-[#e6d3ad]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      mastery.stars >= 3
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                        : mastery.stars === 2
                          ? 'bg-gradient-to-r from-slate-500 to-slate-400'
                          : 'bg-gradient-to-r from-amber-700 to-amber-500'
                    }`}
                    style={{ width: `${Math.round(mastery.progressRatio * 100)}%` }}
                  />
                </div>
                <span className="shrink-0 font-mono text-[9.5px] font-bold text-[#6b4226]">
                  {mastery.nextThreshold !== null
                    ? t(locale, 'cookbook_mastery_progress', {
                        count: mastery.cookCount,
                        next: mastery.nextThreshold,
                      })
                    : t(locale, 'cookbook_mastery_max', { count: mastery.cookCount })}
                </span>
              </div>
            )}
          </div>

          {/* Inline action button on right of top row on short mobile landscape so bottom ingredient row stays 1 clean line */}
          <div className="hidden shrink-0 [@media(max-height:480px)]:block">
            {!isUnlocked ? (
              <span className="inline-flex items-center gap-0.5 rounded-lg border border-[#a87c4f] bg-[#e7d6b4] px-1.5 py-0.5 text-[10px] font-bold text-[#6b4226]">
                <PadlockIcon className="h-3 w-3 shrink-0" />
                <span>{stripLeadingEmojiPrefix(t(locale, 'cookbook_locked_short'))}</span>
              </span>
            ) : isSelected ? (
              <span className="inline-block rounded-lg border-2 border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#92400e]">
                {t(locale, 'cookbook_selected_short')}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelectRecipe(recipe.id)}
                className={`rounded-lg px-2 py-1 text-[10px] font-black ${
                  affordable ? 'ck-emerald-btn' : 'ck-wood-btn'
                }`}
              >
                {affordable
                  ? t(locale, 'cookbook_switch_cookable_short')
                  : t(locale, 'cookbook_switch_short')}
              </button>
            )}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-1.5 border-t border-[#dcc196] pt-1.5 [@media(max-height:480px)]:pt-1">
          <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[10.5px] [@media(max-height:480px)]:flex-nowrap [@media(max-height:480px)]:overflow-x-auto">
            {recipe.ingredients.map((req) => {
              const ing = INGREDIENTS_BY_ID.get(req.ingredientId);
              const ingBiome = ing ? BIOMES_BY_ID.get(ing.biomeId) : null;
              const ingName = ing ? pickLocaleText(locale, ing.nameZh, ing.name) : req.ingredientId;
              const biomeName = ingBiome
                ? pickLocaleText(locale, ingBiome.nameZh, ingBiome.name)
                : null;
              const owned = inventory[req.ingredientId] ?? 0;
              const enough = owned >= req.quantity;
              const sourceText = biomeName
                ? t(locale, 'cookbook_ingredient_source_title', { biome: biomeName })
                : null;
              return (
                <TouchInspectPopover
                  key={req.ingredientId}
                  triggerTestId={`recipe-ingredient-${recipe.id}-${req.ingredientId}`}
                  popoverTestId={`recipe-ingredient-popover-${recipe.id}-${req.ingredientId}`}
                  ariaLabel={
                    sourceText ? `${ingName} (${owned}/${req.quantity}) · ${sourceText}` : ingName
                  }
                  preferredPlacement="top"
                  content={
                    sourceText ? (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-black text-amber-200">
                          <img
                            src={getIngredientSpriteUrl(req.ingredientId)}
                            alt=""
                            className="h-4 w-4 shrink-0 object-contain"
                          />
                          <span>{ingName}</span>
                          <span className="ml-auto font-mono text-[10px] text-amber-300">
                            {owned}/{req.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10.5px] font-bold text-amber-100/95">
                          {ingBiome && (
                            <span
                              className="inline-block h-2 w-2 shrink-0 rounded-full border border-amber-200/70"
                              style={{ backgroundColor: ingBiome.palette.accent }}
                            />
                          )}
                          <span>{sourceText}</span>
                        </div>
                      </div>
                    ) : null
                  }
                  className={`flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg border px-1.5 py-0.5 font-mono font-bold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-amber-500 [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0 [@media(max-height:480px)]:text-[9.5px] ${
                    enough
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                      : 'border-[#be123c] bg-[#ffe4e6] text-[#881337]'
                  }`}
                >
                  <img
                    src={getIngredientSpriteUrl(req.ingredientId)}
                    alt=""
                    className="h-3.5 w-3.5 object-contain [@media(max-height:480px)]:h-3 [@media(max-height:480px)]:w-3"
                  />
                  <span>{ingName}</span>
                  <span>
                    {owned}/{req.quantity}
                  </span>
                </TouchInspectPopover>
              );
            })}
          </div>

          <div className="shrink-0 [@media(max-height:480px)]:hidden">
            {!isUnlocked ? (
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#a87c4f] bg-[#e7d6b4] px-2 py-1 text-[10.5px] font-bold text-[#6b4226]">
                <PadlockIcon className="h-3 w-3 shrink-0" />
                <span>
                  {recipe.unlockRule.type === 'scroll'
                    ? t(locale, 'cookbook_locked_layer_scroll', {
                        layer: recipe.unlockRule.minLayer,
                      })
                    : t(locale, 'cookbook_locked_scroll')}
                </span>
              </span>
            ) : isSelected ? (
              <span className="inline-block rounded-xl border-2 border-[#b45309] bg-[#fef3c7] px-2.5 py-1 text-[11px] font-black text-[#92400e]">
                {t(locale, 'cookbook_selected_full')}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelectRecipe(recipe.id)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-black ${
                  affordable ? 'ck-emerald-btn' : 'ck-wood-btn'
                }`}
              >
                {affordable
                  ? t(locale, 'cookbook_switch_cookable_full')
                  : t(locale, 'cookbook_switch_full')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const currentBiomeName = pickLocaleText(locale, currentBiome.nameZh, currentBiome.name);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cooking-modal-title"
      tabIndex={-1}
      data-testid="cooking-modal"
      className="ck-modal-backdrop-enter fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-1.5 backdrop-blur-sm sm:p-3 [@media(max-height:480px)]:p-1"
    >
      <div
        data-testid="cooking-modal-book"
        className="ck-parchment ck-modal-panel-enter flex h-[min(580px,90dvh)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-[3.5px] border-[#4b2812] shadow-2xl sm:rounded-3xl [@media(max-height:480px)]:h-[92dvh] [@media(max-height:480px)]:max-w-[640px]"
      >
        {/* Leather-Bound Book Cover Header */}
        <div className="ck-wood-header flex shrink-0 flex-nowrap items-center justify-between gap-2 px-3.5 py-2 sm:px-5 sm:py-2.5 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <img
              src={CORE_SPRITES.stationRecipeBook}
              alt=""
              className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9 [@media(max-height:480px)]:h-6 [@media(max-height:480px)]:w-6"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <h2
                  id="cooking-modal-title"
                  className="inline-flex items-center gap-1.5 truncate text-sm font-black text-amber-200 sm:text-base [@media(max-height:480px)]:text-xs"
                >
                  <CookbookIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {stripLeadingEmojiPrefix(
                      t(locale, 'cookbook_title', {
                        unlocked: unlockedRecipes.length,
                        total: RECIPES.length,
                      }),
                    )}
                  </span>
                </h2>
                <p className="inline-flex flex-wrap items-center gap-x-1 truncate text-[10.5px] text-amber-100/80 sm:text-xs [@media(max-height:480px)]:text-[10px]">
                  <span>
                    {t(locale, 'cookbook_stove_bonus', {
                      pct: Math.round(effectiveStats.dishPriceMult * 100),
                    })}
                  </span>
                  {criticPermBonusPct > 0 && (
                    <span className="inline-flex items-center gap-0.5">
                      <span>·</span>
                      <CriticMedalIcon className="h-3 w-3 shrink-0" />
                      <span>
                        {stripLeadingEmojiPrefix(
                          t(locale, 'cookbook_critic_bonus', { pct: criticPermBonusPct }).replace(
                            /^\s*·\s*/,
                            '',
                          ),
                        )}
                      </span>
                    </span>
                  )}
                  {effectiveStats.cauldronBatchSize > 1 && (
                    <span>
                      {t(locale, 'cookbook_batch_size', {
                        count: effectiveStats.cauldronBatchSize,
                      })}
                    </span>
                  )}
                  {effectiveStats.seasoningUnlocked && (
                    <span className="inline-flex items-center gap-0.5">
                      <span>·</span>
                      <SynergyStarIcon className="h-3 w-3 shrink-0" />
                      <span>
                        {stripLeadingEmojiPrefix(
                          t(locale, 'cookbook_seasoning_mult', { mult: spiceMult }).replace(
                            /^\s*·\s*/,
                            '',
                          ),
                        )}
                      </span>
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="cooking-modal-close-btn"
            onClick={onClose}
            aria-label={t(locale, 'cookbook_close_aria')}
            title={t(locale, 'close_esc_title')}
            className="ck-wood-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg leading-none font-black text-amber-100 sm:h-10 sm:w-10 sm:text-xl [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8 [@media(max-height:480px)]:text-base"
          >
            ✕
          </button>
        </div>

        {/* Chapter Bookmark Tabs */}
        <div
          role="tablist"
          aria-label={t(locale, 'hud_recipes')}
          className="grid shrink-0 grid-cols-4 gap-1 border-b-2 border-[#c29760] bg-[#e9d4aa] px-2.5 py-1.5 sm:gap-1.5 sm:px-3.5 sm:py-2 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1"
        >
          {BIOMES.map((biome, idx) => {
            const pageRecipes = RECIPES.filter((r) => r.biomeId === biome.id);
            const unlockedCount = pageRecipes.filter((r) => unlockedRecipes.includes(r.id)).length;
            const hasCookable = pageRecipes.some(
              (r) =>
                unlockedRecipes.includes(r.id) &&
                r.ingredients.every((req) => (inventory[req.ingredientId] ?? 0) >= req.quantity),
            );
            const hasFeatured = pageRecipes.some((r) => r.id === cooking.featuredRecipeId);
            const active = idx === pageIdx;
            return (
              <button
                key={biome.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`cookbook-tab-${biome.id}`}
                onClick={() => setPageIdx(idx)}
                className={`relative flex min-w-0 items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-1 text-[10.5px] font-black transition sm:py-1.5 sm:text-[11px] [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:rounded-lg [@media(max-height:480px)]:px-1 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[9.5px] ${
                  active
                    ? 'border-[#3b2314] bg-[#fff8e6] text-[#2b1507] shadow-sm'
                    : 'border-transparent bg-[#dcc493]/75 text-[#6b4226] hover:bg-[#e8d6b0]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full border border-[#2b180c] [@media(max-height:480px)]:h-1.5 [@media(max-height:480px)]:w-1.5"
                  style={{ backgroundColor: biome.palette.accent }}
                />
                <span className="truncate">{pickLocaleText(locale, biome.nameZh, biome.name)}</span>
                <span className="shrink-0 font-mono text-[9.5px] opacity-75 [@media(max-height:480px)]:text-[8.5px]">
                  {unlockedCount}/{pageRecipes.length}
                </span>
                {hasFeatured && (
                  <span
                    className="inline-flex shrink-0 items-center"
                    title={t(locale, 'cookbook_tab_featured_title')}
                  >
                    <CrownEliteIcon className="h-3 w-3 shrink-0" />
                  </span>
                )}
                {hasCookable && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 ring-1 ring-emerald-200"
                    title={t(locale, 'cookbook_tab_cookable_title')}
                  />
                )}
              </button>
            );
          })}
        </div>

        {boilingRecipe && (
          <div className="flex shrink-0 items-center gap-2 border-b-2 border-[#c29760] bg-[#fef3c7] px-3.5 py-1 text-[11px] font-bold text-[#9a3412] sm:px-5 sm:py-1.5 sm:text-xs">
            <img
              src={getDishSpriteUrl(boilingRecipe.id)}
              alt=""
              className="h-4 w-4 object-contain sm:h-5 sm:w-5"
            />
            <span className="truncate">
              {t(locale, 'cookbook_boiling_banner', {
                dish: pickLocaleText(locale, boilingRecipe.nameZh, boilingRecipe.name),
                pct: Math.round(cooking.progressRatio * 100),
              })}
            </span>
          </div>
        )}

        {/* Open Double-Spread Illustrated Flip-Book Pages (locked 2x2 grid so every chapter has identical outer book size & card alignment) */}
        <div
          key={currentBiome.id}
          className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f6e8c8] p-2.5 sm:p-4 [@media(max-height:480px)]:p-2"
        >
          {/* Decorative crimson bookmark ribbon tucked at the center spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 hidden h-6 w-3.5 -translate-x-1/2 rounded-b-sm border-x border-b border-[#5b1111] bg-gradient-to-b from-[#b91c1c] to-[#dc2626] shadow-sm sm:block [@media(max-height:480px)]:hidden"
          />

          <div className="mb-2.5 flex shrink-0 items-center justify-between border-b-2 border-dashed border-[#c29760] pb-1.5 [@media(max-height:480px)]:hidden">
            <div className="flex items-center gap-2 text-xs font-black text-[#3b200c]">
              <span
                className="inline-block h-3 w-3 rounded-full border border-[#2b180c]"
                style={{ backgroundColor: currentBiome.palette.accent }}
              />
              <span>
                {t(locale, 'cookbook_chapter_heading', {
                  order: currentBiome.order,
                  biome: currentBiomeName,
                })}
              </span>
            </div>
            <span className="rounded bg-[#5c361a] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              {t(locale, 'cookbook_chapter_collected', {
                unlocked: biomeUnlocked,
                total: biomeRecipes.length,
              })}
            </span>
          </div>

          {/* Uniform 2x2 Equal-Height Spread Grid (fits all 4 dishes cleanly on mobile landscape & aligns perfectly on desktop) */}
          <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 sm:grid-rows-2 sm:gap-3 sm:overflow-hidden [@media(max-height:480px)]:grid-cols-2 [@media(max-height:480px)]:grid-rows-2 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:overflow-hidden">
            {/* Subtle parchment spine shadow divider down the center */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 hidden w-4 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#7c4c24]/18 to-transparent sm:block"
            />
            {spreadRecipes.map(renderRecipeCard)}
          </div>
        </div>

        {/* Flip-Book Page Turn Footer */}
        <div className="flex shrink-0 items-center justify-between border-t-2 border-[#c29760] bg-[#e9d4aa] px-3.5 py-1.5 text-xs font-black text-[#4a2b14] sm:px-4 sm:py-2 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1">
          <button
            type="button"
            data-testid="cookbook-prev-page"
            disabled={pageIdx <= 0}
            onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
            className={`rounded-xl px-3 py-1 sm:px-3.5 sm:py-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
              pageIdx <= 0
                ? 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#9b7c54]'
                : 'ck-wood-btn'
            }`}
          >
            {t(locale, 'cookbook_prev_page')}
          </button>
          <div className="font-mono text-xs font-black text-[#5c361a] [@media(max-height:480px)]:text-[11px]">
            {t(locale, 'cookbook_footer_chapter', {
              page: pageIdx + 1,
              total: BIOMES.length,
              biome: currentBiomeName,
            })}
          </div>
          <button
            type="button"
            data-testid="cookbook-next-page"
            disabled={pageIdx >= BIOMES.length - 1}
            onClick={() => setPageIdx((p) => Math.min(BIOMES.length - 1, p + 1))}
            className={`rounded-xl px-3 py-1 sm:px-3.5 sm:py-1.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-[11px] ${
              pageIdx >= BIOMES.length - 1
                ? 'cursor-not-allowed border border-[#b89b72] bg-[#e5d5b3] text-[#9b7c54]'
                : 'ck-wood-btn'
            }`}
          >
            {t(locale, 'cookbook_next_page')}
          </button>
        </div>
      </div>
    </div>
  );
}
