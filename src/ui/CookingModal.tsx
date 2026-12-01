import { BIOMES, BIOMES_BY_ID, INGREDIENTS_BY_ID, RECIPES, RECIPES_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface CookingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onSelectRecipe: (recipeId: string) => void;
  readonly onClose: () => void;
}

/**
 * 100% data-driven Recipe Book modal (src/data/recipes.ts), grouped by the 4 Biomes
 * and displaying live effective sell prices & cook times after Stove Skill Tree bonuses.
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
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-stone-950 text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-amber-200">
              📖 菜谱书 · Recipe Book（{unlockedRecipes.length}/{RECIPES.length}）
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              大锅默认选中最高阶已解锁菜谱；缺料时可在此切换其他已解锁配方（售价已含{' '}
              {Math.round(effectiveStats.dishPriceMult * 100)}% 炉灶溢价）。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          >
            ✕
          </button>
        </div>

        {boilingRecipe && (
          <div className="border-b border-amber-500/20 bg-amber-950/30 px-5 py-2 text-xs text-amber-200">
            🔥 当前大锅正在烹煮「{boilingRecipe.visual.icon} {boilingRecipe.nameZh}」（
            {Math.round(cooking.progressRatio * 100)}%），切换配方将在本锅完成后生效。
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
                <div className="flex items-center justify-between border-b border-stone-800/80 pb-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-200">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: biome.palette.accent }}
                    />
                    <span>
                      {biome.order}. {biome.nameZh}
                    </span>
                    <span className="font-mono text-[10px] font-normal text-stone-500">
                      {biome.name}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-stone-400">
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
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/12'
                          : isUnlocked
                            ? 'border-stone-800 bg-stone-900/70 hover:border-stone-700'
                            : 'border-stone-800/60 bg-stone-950/60 opacity-55'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xl">{recipe.visual.icon}</span>
                          <span className="font-semibold text-stone-100">
                            {recipe.nameZh}
                          </span>
                          <span className="font-mono text-[11px] text-stone-500">
                            T{recipe.tier}
                          </span>
                          <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                            🪙 {effGold}
                            {effGold > recipe.sellPriceGold && (
                              <span className="ml-1 text-[10px] text-stone-500 line-through">
                                {recipe.sellPriceGold}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[11px] text-stone-400">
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
                                className={`rounded border px-2 py-0.5 font-mono ${
                                  enough
                                    ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-300'
                                    : 'border-rose-800/60 bg-rose-950/40 text-rose-300'
                                }`}
                              >
                                {ing?.visual.icon ?? '🧺'}{' '}
                                {ing?.nameZh ?? req.ingredientId} {owned}/
                                {req.quantity}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!isUnlocked ? (
                          <span className="inline-block rounded-lg border border-stone-800 bg-stone-900 px-2.5 py-1.5 text-[11px] text-stone-500">
                            🔒{' '}
                            {recipe.unlockRule.type === 'scroll'
                              ? `L${recipe.unlockRule.minLayer}+ 卷轴`
                              : '卷轴解锁'}
                          </span>
                        ) : isSelected ? (
                          <span className="inline-block rounded-lg border border-amber-400/70 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200">
                            ✓ 当前选用
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(recipe.id)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              affordable
                                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                : 'border-stone-700 bg-stone-800 text-stone-200 hover:border-amber-500/60'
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
