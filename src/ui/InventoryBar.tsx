import { memo } from 'react';
import {
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES_BY_ID,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface InventoryBarProps {
  readonly snapshot: ReadonlyGameSnapshot;
}

function shallowRecordEqual(
  a: Readonly<Record<string, number>>,
  b: Readonly<Record<string, number>>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i += 1) {
    const k = keysA[i]!;
    if (a[k] !== b[k]) return false;
  }
  return true;
}

/**
 * Bottom-left cozy wooden pantry tray displaying hand-drawn cooked dishes & raw ingredients.
 * Custom memo comparator prevents redundant re-renders during 20Hz dungeon timer ticks.
 */
export const InventoryBar = memo(
  function InventoryBar({ snapshot }: InventoryBarProps) {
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

    const locale = snapshot.locale;

    return (
      <div
        data-testid="inventory-bar"
        className="pointer-events-auto fixed bottom-3 left-3 z-30 flex max-w-lg flex-col gap-1.5"
      >
        {dishEntries.length > 0 && (
          <div
            data-testid="dishes-bar"
            className="ck-wood-pill flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
          >
            <span className="font-bold text-amber-200">
              {locale === 'en' ? 'Dishes' : '待售料理'}
            </span>
            {snapshot.cooking.seasonedDishCount > 0 && (
              <span
                data-testid="dishes-seasoned-badge"
                className="rounded-lg border border-amber-400 bg-amber-300/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200"
              >
                ✨ {locale === 'en' ? 'Seasoned' : '已调味'} ×
                {snapshot.cooking.seasonedDishCount} (3×)
              </span>
            )}
            {dishEntries.map(([recipeId, qty]) => {
              const def = RECIPES_BY_ID.get(recipeId);
              const label = def
                ? pickLocaleText(locale, def.nameZh, def.name)
                : recipeId;
              return (
                <span
                  key={recipeId}
                  data-testid={`dish-${recipeId}`}
                  className="flex items-center gap-1 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#3b200c]"
                >
                  <img
                    src={getDishSpriteUrl(recipeId)}
                    alt={label}
                    className="h-4 w-4 object-contain"
                  />
                  <span>{label}</span>
                  <span className="text-[#b45309]">×{qty}</span>
                </span>
              );
            })}
          </div>
        )}

        {ingredientEntries.length > 0 && (
          <div className="ck-wood-pill flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs">
            <span className="font-bold text-amber-100/85">
              {locale === 'en' ? 'Ingredients' : '食材篮'}
            </span>
            {ingredientEntries.map(([ingredientId, qty]) => {
              const def = INGREDIENTS_BY_ID.get(ingredientId);
              const label = def
                ? pickLocaleText(locale, def.nameZh, def.name)
                : ingredientId;
              return (
                <span
                  key={ingredientId}
                  data-testid={`inv-${ingredientId}`}
                  className="flex items-center gap-1 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#3b200c]"
                >
                  <img
                    src={getIngredientSpriteUrl(ingredientId)}
                    alt={label}
                    className="h-4 w-4 object-contain"
                  />
                  <span>{label}</span>
                  <span className="text-[#9a3412]">×{qty}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.snapshot.scene === next.snapshot.scene &&
    prev.snapshot.locale === next.snapshot.locale &&
    prev.snapshot.cooking.seasonedDishCount ===
      next.snapshot.cooking.seasonedDishCount &&
    shallowRecordEqual(prev.snapshot.inventory, next.snapshot.inventory) &&
    shallowRecordEqual(prev.snapshot.cookedDishes, next.snapshot.cookedDishes),
);
