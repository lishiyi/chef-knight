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
 * Open Leather-Bound Parchment Cookbook modal (src/data/recipes.ts), displaying
 * all 16 bespoke hand-drawn plated dishes and ingredient illustrations grouped by Biome.
 */
export function CookingModal({
  open,
  snapshot,
  onSelectRecipe,
  onClose,
}: CookingModalProps) {
  if (!open) {
    return null;
  }

  const { cooking, inventory, unlockedRecipes, effectiveStats } = snapshot;
  const boilingRecipe = cooking.cookingRecipeId
    ? RECIPES_BY_ID.get(cooking.cookingRecipeId)
    : null;

  return (
    <div
      data-testid="cooking-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#140b06]/78 p-4 backdrop-blur-sm"
    >
      <div className="ck-parchment flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl">
        <div className="ck-wood-header flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <img
              src={CORE_SPRITES.stationRecipeBook}
              alt=""
              className="h-9 w-9 object-contain"
            />
            <div>
              <h2 className="text-base font-black text-amber-200">
                📖 大厨菜谱书 · Recipe Book（{unlockedRecipes.length}/
                {RECIPES.length}）
              </h2>
              <p className="mt-0.5 text-xs text-amber-100/80">
                售价已含 {Math.round(effectiveStats.dishPriceMult * 100)}% 炉灶溢价
                {effectiveStats.cauldronBatchSize > 1
                  ? ` · 每锅出 ${effectiveStats.cauldronBatchSize} 碗`
                  : ''}
                {effectiveStats.seasoningUnlocked
                  ? ' · ✨ 调味台撒料 ×3 售价'
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm font-black text-amber-200 transition hover:bg-[#3b2212]"
          >
            ✕
          </button>
        </div>

        {boilingRecipe && (
          <div className="flex items-center gap-2 border-b-2 border-[#c29760] bg-[#fef3c7] px-5 py-2 text-xs font-bold text-[#9a3412]">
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

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {BIOMES.map((biome) => {
            const biomeRecipes = RECIPES.filter((r) => r.biomeId === biome.id).sort(
              (a, b) => a.tier - b.tier,
            );
            const biomeUnlocked = biomeRecipes.filter((r) =>
              unlockedRecipes.includes(r.id),
            ).length;

            return (
              <section key={biome.id} className="space-y-2">
                <div className="flex items-center justify-between border-b-2 border-[#c29760] pb-1">
                  <div className="flex items-center gap-2 text-xs font-black text-[#3b200c]">
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-[#2b180c]"
                      style={{ backgroundColor: biome.palette.accent }}
                    />
                    <span>
                      {biome.order}. {biome.nameZh}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#7c5130]">
                      {biome.name}
                    </span>
                  </div>
                  <span className="rounded bg-[#5c361a] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    已解锁 {biomeUnlocked}/{biomeRecipes.length}
                  </span>
                </div>

                {biomeRecipes.map((recipe) => {
                  const isUnlocked = unlockedRecipes.includes(recipe.id);
                  const isSelected = cooking.activeRecipeId === recipe.id;
                  const affordable = recipe.ingredients.every(
                    (req) => (inventory[req.ingredientId] ?? 0) >= req.quantity,
                  );
                  const effGold = Math.max(
                    1,
                    Math.round(recipe.sellPriceGold * effectiveStats.dishPriceMult),
                  );
                  const effTime = Math.max(
                    0.25,
                    recipe.cookTimeSec / effectiveStats.cookSpeedMult,
                  );

                  return (
                    <div
                      key={recipe.id}
                      data-testid={`recipe-card-${recipe.id}`}
                      className={`ck-parchment-card flex items-center justify-between gap-3 rounded-2xl p-3 transition ${
                        isSelected
                          ? '!border-[#d97706] !bg-[#fff6d6] ring-2 ring-amber-400/60'
                          : isUnlocked
                            ? ''
                            : 'opacity-60'
                      }`}
                    >
                      <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border-2 border-[#4a2d19] bg-[#f3e1bc] p-1">
                        <img
                          src={getDishSpriteUrl(recipe.id)}
                          alt={recipe.nameZh}
                          className={`h-full w-full object-contain ${
                            !isUnlocked ? 'grayscale brightness-75' : ''
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-[#2b1507]">
                            {recipe.nameZh}
                          </span>
                          <span className="rounded bg-[#e7d6b4] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6b4226]">
                            T{recipe.tier}
                          </span>
                          <span className="flex items-center gap-1 rounded border border-[#b45309] bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#92400e]">
                            <img
                              src={getCurrencySpriteUrl('gold')}
                              alt=""
                              className="h-3.5 w-3.5 object-contain"
                            />
                            {formatNumber(effGold)}
                            {effGold > recipe.sellPriceGold && (
                              <span className="ml-0.5 text-[10px] text-[#8c6b4a] line-through">
                                {formatNumber(recipe.sellPriceGold)}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[#6b4226]">
                            ⏱ {effTime.toFixed(1)}s
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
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
                                className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono font-bold ${
                                  enough
                                    ? 'border-[#15803d] bg-[#dcfce7] text-[#14532d]'
                                    : 'border-[#be123c] bg-[#ffe4e6] text-[#881337]'
                                }`}
                              >
                                <img
                                  src={getIngredientSpriteUrl(req.ingredientId)}
                                  alt=""
                                  className="h-4 w-4 object-contain"
                                />
                                {ing?.nameZh ?? req.ingredientId} {owned}/
                                {req.quantity}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!isUnlocked ? (
                          <span className="inline-block rounded-xl border border-[#a87c4f] bg-[#e7d6b4] px-2.5 py-1.5 text-[11px] font-bold text-[#6b4226]">
                            🔒{' '}
                            {recipe.unlockRule.type === 'scroll'
                              ? `L${recipe.unlockRule.minLayer}+ 卷轴`
                              : '卷轴解锁'}
                          </span>
                        ) : isSelected ? (
                          <span className="inline-block rounded-xl border-2 border-[#b45309] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#92400e]">
                            ✓ 当前选用
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(recipe.id)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                              affordable ? 'ck-emerald-btn' : 'ck-wood-btn'
                            }`}
                          >
                            {affordable ? '切换并可煮' : '切换此菜'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
