import { memo, useEffect, useState } from 'react';
import {
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES_BY_ID,
} from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { getSeasoningMultiplier } from '@/game/systems';
import { HudBackpackIcon } from './hud/HudIcons';

interface InventoryBarProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly isTouchDevice?: boolean;
  readonly isCompactLandscape?: boolean;
  /** When true in mobile kitchen, renders as a relative flex item inside HUD's shared top-center bar. */
  readonly inlineKitchenPill?: boolean;
  /** When true in mobile dungeon, renders inside DungeonHUD's right-rail flex column below the minimap. */
  readonly inlineDungeonPill?: boolean;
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
 * Desktop: cozy bottom-left wooden pantry tray displaying cooked dishes (kitchen only) & ingredients.
 * Mobile / Touch / Compact Landscape: collapses into a tiny translucent corner Backpack badge
 * anchored away from bottom-center so the chef's lower combat & walkway vision is 100% unobstructed.
 */
export const InventoryBar = memo(
  function InventoryBar({
    snapshot,
    isTouchDevice = false,
    isCompactLandscape = false,
    inlineKitchenPill = false,
    inlineDungeonPill = false,
  }: InventoryBarProps) {
    const [drawerOpen, setDrawerOpen] = useState(false);

    // Auto-collapse drawer when switching scenes or opening modals
    useEffect(() => {
      setDrawerOpen(false);
    }, [snapshot.scene, snapshot.activeModal]);

    const ingredientEntries = Object.entries(snapshot.inventory).filter(([, qty]) => qty > 0);
    // Cooked dishes are only relevant in kitchen/result (cannot sell dishes inside a dungeon!)
    const showDishes = snapshot.scene !== 'dungeon';
    const dishEntries = showDishes
      ? Object.entries(snapshot.cookedDishes).filter(([, qty]) => qty > 0)
      : [];

    if (
      (ingredientEntries.length === 0 && dishEntries.length === 0) ||
      snapshot.scene === 'title'
    ) {
      return null;
    }

    const locale = snapshot.locale;
    const useCompactDrawer = isTouchDevice || isCompactLandscape;

    if (useCompactDrawer) {
      const totalIngredients = ingredientEntries.reduce((sum, [, q]) => sum + q, 0);
      const totalDishes = dishEntries.reduce((sum, [, q]) => sum + q, 0);
      const isDungeon = snapshot.scene === 'dungeon';

      return (
        <div
          data-testid="inventory-bar"
          className={`pointer-events-auto flex flex-col ${
            inlineDungeonPill
              ? 'relative z-30 shrink-0 items-end'
              : isDungeon
                ? 'fixed top-[max(5.55rem,calc(env(safe-area-inset-top)+5.35rem))] right-[max(0.5rem,env(safe-area-inset-right))] z-30 items-end'
                : inlineKitchenPill
                  ? 'relative z-30 shrink-0 items-center'
                  : 'fixed top-[max(3.35rem,calc(env(safe-area-inset-top)+3.05rem))] left-1/2 z-30 -translate-x-1/2 items-center'
          }`}
        >
          <button
            type="button"
            data-testid="inventory-toggle-btn"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#3b2314] bg-[#1e1513]/82 px-2.5 font-mono text-[11.5px] font-black text-amber-100 shadow-md backdrop-blur-xs transition active:scale-95"
            aria-expanded={drawerOpen}
            title={locale === 'en' ? 'Toggle Pantry / Bag' : '点击展开或收起背包'}
          >
            <span className="inline-flex items-center gap-1 tabular-nums">
              <HudBackpackIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{totalIngredients}</span>
            </span>
            {totalDishes > 0 && (
              <span className="border-l border-amber-200/30 pl-1.5 text-amber-300 tabular-nums">
                🍲 {totalDishes}
                {snapshot.cooking.seasonedDishCount > 0 ? '✨' : ''}
              </span>
            )}
            <span className="text-[9px] opacity-75">{drawerOpen ? '▲' : '▼'}</span>
          </button>

          {drawerOpen && (
            <div
              data-testid="inventory-popover"
              className={`${
                inlineKitchenPill
                  ? 'absolute top-full left-1/2 -translate-x-1/2'
                  : inlineDungeonPill
                    ? 'absolute top-full right-0'
                    : ''
              } mt-1.5 flex max-h-[52dvh] w-max max-w-[78vw] flex-col gap-1.5 overflow-y-auto rounded-2xl border-2 border-[#4a2d19] bg-[#1b120d]/92 p-2.5 text-xs shadow-2xl backdrop-blur-sm`}
            >
              {dishEntries.length > 0 && (
                <div data-testid="dishes-bar" className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-black text-amber-300">
                    <span>{locale === 'en' ? 'Cooked Dishes' : '待售料理'}</span>
                    {snapshot.cooking.seasonedDishCount > 0 && (
                      <span
                        data-testid="dishes-seasoned-badge"
                        className="rounded border border-amber-400/70 bg-amber-300/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-200"
                      >
                        ✨ ×{snapshot.cooking.seasonedDishCount} (
                        {Number(
                          getSeasoningMultiplier(snapshot.effectiveStats.masterSpiceLevel).toFixed(
                            2,
                          ),
                        )}
                        ×)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {dishEntries.map(([recipeId, qty]) => {
                      const def = RECIPES_BY_ID.get(recipeId);
                      const label = def ? pickLocaleText(locale, def.nameZh, def.name) : recipeId;
                      return (
                        <span
                          key={recipeId}
                          data-testid={`dish-${recipeId}`}
                          className="flex items-center gap-1 rounded-lg border border-[#4a2d19] bg-[#fcf4e1] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#3b200c]"
                        >
                          <img
                            src={getDishSpriteUrl(recipeId)}
                            alt={label}
                            className="h-3.5 w-3.5 object-contain"
                          />
                          <span>{label}</span>
                          <span className="text-[#b45309]">×{qty}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {ingredientEntries.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-black text-amber-200/85">
                    {locale === 'en' ? 'Ingredients Bag' : '食材篮'}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ingredientEntries.map(([ingredientId, qty]) => {
                      const def = INGREDIENTS_BY_ID.get(ingredientId);
                      const label = def
                        ? pickLocaleText(locale, def.nameZh, def.name)
                        : ingredientId;
                      return (
                        <span
                          key={ingredientId}
                          data-testid={`inv-${ingredientId}`}
                          className="flex items-center gap-1 rounded-lg border border-[#4a2d19] bg-[#fcf4e1] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#3b200c]"
                        >
                          <img
                            src={getIngredientSpriteUrl(ingredientId)}
                            alt={label}
                            className="h-3.5 w-3.5 object-contain"
                          />
                          <span>{label}</span>
                          <span className="text-[#9a3412]">×{qty}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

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
            <span className="shrink-0 font-bold text-amber-200">
              {locale === 'en' ? 'Dishes' : '待售料理'}
            </span>
            {snapshot.cooking.seasonedDishCount > 0 && (
              <span
                data-testid="dishes-seasoned-badge"
                className="shrink-0 rounded-lg border border-amber-400 bg-amber-300/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200"
              >
                ✨ {locale === 'en' ? 'Seasoned' : '已调味'} ×{snapshot.cooking.seasonedDishCount} (
                {Number(
                  getSeasoningMultiplier(snapshot.effectiveStats.masterSpiceLevel).toFixed(2),
                )}
                ×)
              </span>
            )}
            {dishEntries.map(([recipeId, qty]) => {
              const def = RECIPES_BY_ID.get(recipeId);
              const label = def ? pickLocaleText(locale, def.nameZh, def.name) : recipeId;
              return (
                <span
                  key={recipeId}
                  data-testid={`dish-${recipeId}`}
                  className="flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#3b200c]"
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
            <span className="shrink-0 font-bold text-amber-100/85">
              {locale === 'en' ? 'Ingredients' : '食材篮'}
            </span>
            {ingredientEntries.map(([ingredientId, qty]) => {
              const def = INGREDIENTS_BY_ID.get(ingredientId);
              const label = def ? pickLocaleText(locale, def.nameZh, def.name) : ingredientId;
              return (
                <span
                  key={ingredientId}
                  data-testid={`inv-${ingredientId}`}
                  className="flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2 py-0.5 font-mono text-[11px] font-bold text-[#3b200c]"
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
    prev.isTouchDevice === next.isTouchDevice &&
    prev.isCompactLandscape === next.isCompactLandscape &&
    prev.snapshot.scene === next.snapshot.scene &&
    prev.snapshot.activeModal === next.snapshot.activeModal &&
    prev.snapshot.locale === next.snapshot.locale &&
    prev.snapshot.cooking.seasonedDishCount === next.snapshot.cooking.seasonedDishCount &&
    shallowRecordEqual(prev.snapshot.inventory, next.snapshot.inventory) &&
    shallowRecordEqual(prev.snapshot.cookedDishes, next.snapshot.cookedDishes),
);
