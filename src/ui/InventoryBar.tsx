import { INGREDIENTS_BY_ID, RECIPES_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface InventoryBarProps {
  readonly snapshot: ReadonlyGameSnapshot;
}

/**
 * Bottom-left persistent backpack displaying both raw ingredients and cooked dishes.
 */
export function InventoryBar({ snapshot }: InventoryBarProps) {
  const ingredientEntries = Object.entries(snapshot.inventory).filter(
    ([, qty]) => qty > 0,
  );
  const dishEntries = Object.entries(snapshot.cookedDishes).filter(
    ([, qty]) => qty > 0,
  );

  if (
    (ingredientEntries.length === 0 && dishEntries.length === 0) ||
    snapshot.scene === 'title'
  ) {
    return null;
  }

  return (
    <div
      data-testid="inventory-bar"
      className="pointer-events-auto fixed bottom-3 left-3 z-30 flex max-w-lg flex-col gap-1.5"
    >
      {dishEntries.length > 0 && (
        <div
          data-testid="dishes-bar"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-500/60 bg-stone-950/90 px-3 py-1.5 text-xs shadow-lg backdrop-blur"
        >
          <span className="font-semibold text-amber-300">🍽️ 待售料理</span>
          {dishEntries.map(([recipeId, qty]) => {
            const def = RECIPES_BY_ID.get(recipeId);
            return (
              <span
                key={recipeId}
                data-testid={`dish-${recipeId}`}
                className="flex items-center gap-1 rounded border border-amber-700/60 bg-amber-950/50 px-2 py-0.5 font-mono text-amber-100"
              >
                <span>{def?.visual.icon ?? '🍲'}</span>
                <span>{def?.nameZh ?? recipeId}</span>
                <span className="font-semibold text-amber-300">×{qty}</span>
              </span>
            );
          })}
        </div>
      )}

      {ingredientEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/88 px-3 py-1.5 text-xs shadow-lg backdrop-blur">
          <span className="font-semibold text-stone-400">🎒 食材</span>
          {ingredientEntries.map(([ingredientId, qty]) => {
            const def = INGREDIENTS_BY_ID.get(ingredientId);
            return (
              <span
                key={ingredientId}
                data-testid={`inv-${ingredientId}`}
                className="flex items-center gap-1 rounded border border-stone-800 bg-stone-900 px-2 py-0.5 font-mono text-stone-200"
              >
                <span>{def?.visual.icon ?? '🧺'}</span>
                <span>{def?.nameZh ?? ingredientId}</span>
                <span className="font-semibold text-amber-300">×{qty}</span>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
