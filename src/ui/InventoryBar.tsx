import { memo, useEffect, useRef, useState } from 'react';
import {
  getDishSpriteUrl,
  getIngredientSpriteUrl,
  INGREDIENTS_BY_ID,
  pickLocaleText,
  RECIPES_BY_ID,
  t,
} from '@/data';
import type { GameEngine, ReadonlyGameSnapshot } from '@/game/core';
import { getSeasoningMultiplier } from '@/game/systems';
import { SoupPotIcon, SynergyStarIcon } from '@/ui/components/HandDrawnIcons';
import { useEngineShallowSlice } from '@/ui/useEngineStore';
import { HudBackpackIcon } from './hud/HudIcons';

interface InventoryBarProps {
  readonly engine: GameEngine;
  readonly isTouchDevice?: boolean;
  readonly isCompactLandscape?: boolean;
  /** When true in mobile kitchen, renders as a relative flex item inside HUD's shared top-center bar. */
  readonly inlineKitchenPill?: boolean;
  /** When true in mobile dungeon, renders inside DungeonHUD's right-rail flex column below the minimap. */
  readonly inlineDungeonPill?: boolean;
}

const selectInventoryBarState = (s: ReadonlyGameSnapshot) => ({
  scene: s.scene,
  activeModal: s.activeModal,
  locale: s.locale,
  inventory: s.inventory,
  cookedDishes: s.cookedDishes,
  seasonedDishCount: s.cooking.seasonedDishCount,
  masterSpiceLevel: s.effectiveStats.masterSpiceLevel,
});

/**
 * Desktop: cozy bottom-left collapsible wooden ingredient basket button (expands upward on click so
 * large ingredient lists never obstruct combat or kitchen vision), plus cooked dishes tray in kitchen.
 * Mobile / Touch / Compact Landscape: collapses into a tiny translucent corner Backpack badge
 * anchored away from bottom-center so the chef's lower combat & walkway vision is 100% unobstructed.
 */
export const InventoryBar = memo(function InventoryBar({
  engine,
  isTouchDevice = false,
  isCompactLandscape = false,
  inlineKitchenPill = false,
  inlineDungeonPill = false,
}: InventoryBarProps) {
  const {
    scene,
    activeModal,
    locale,
    inventory,
    cookedDishes,
    seasonedDishCount,
    masterSpiceLevel,
  } = useEngineShallowSlice(engine, selectInventoryBarState, 'any');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const lastCollapseKeyRef = useRef(`${scene}:${activeModal}`);
  const basketContainerRef = useRef<HTMLDivElement>(null);

  // Auto-collapse drawer when switching scenes or opening modals
  useEffect(() => {
    const nextKey = `${scene}:${activeModal}`;
    if (lastCollapseKeyRef.current !== nextKey) {
      lastCollapseKeyRef.current = nextKey;
      setDrawerOpen(false);
    }
  }, [scene, activeModal]);

  // Collapse open ingredient basket on outside pointerdown or Escape key
  useEffect(() => {
    if (!drawerOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const container = basketContainerRef.current;
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setDrawerOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setDrawerOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [drawerOpen]);

  const ingredientEntries = Object.entries(inventory).filter(([, qty]) => qty > 0);
  // Cooked dishes are only relevant in kitchen/result (cannot sell dishes inside a dungeon!)
  const showDishes = scene !== 'dungeon';
  const dishEntries = showDishes ? Object.entries(cookedDishes).filter(([, qty]) => qty > 0) : [];

  if ((ingredientEntries.length === 0 && dishEntries.length === 0) || scene === 'title') {
    return null;
  }

  const totalIngredients = ingredientEntries.reduce((sum, [, q]) => sum + q, 0);
  const useCompactDrawer = isTouchDevice || isCompactLandscape;

  if (useCompactDrawer) {
    const totalDishes = dishEntries.reduce((sum, [, q]) => sum + q, 0);
    const isDungeon = scene === 'dungeon';

    return (
      <div
        ref={basketContainerRef}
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
            <span className="inline-flex items-center gap-0.5 border-l border-amber-200/30 pl-1.5 text-amber-300 tabular-nums">
              <SoupPotIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{totalDishes}</span>
              {seasonedDishCount > 0 && <SynergyStarIcon className="h-3 w-3 shrink-0" />}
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
                  {seasonedDishCount > 0 && (
                    <span
                      data-testid="dishes-seasoned-badge"
                      className="inline-flex items-center gap-0.5 rounded border border-amber-400/70 bg-amber-300/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-200"
                    >
                      <SynergyStarIcon className="h-2.5 w-2.5 shrink-0" />
                      <span>
                        ×{seasonedDishCount} (
                        {Number(getSeasoningMultiplier(masterSpiceLevel).toFixed(2))}
                        ×)
                      </span>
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
                    const label = def ? pickLocaleText(locale, def.nameZh, def.name) : ingredientId;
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
      className="pointer-events-auto fixed bottom-3.5 left-3.5 z-30 flex max-w-xl flex-col items-start gap-2"
    >
      {dishEntries.length > 0 && (
        <div
          data-testid="dishes-bar"
          className="ck-wood-pill flex flex-wrap items-center gap-2 rounded-xl px-3.5 py-2 text-[13px]"
        >
          <span className="shrink-0 font-bold text-amber-200">
            {locale === 'en' ? 'Dishes' : '待售料理'}
          </span>
          {seasonedDishCount > 0 && (
            <span
              data-testid="dishes-seasoned-badge"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-amber-300/20 px-2 py-0.5 font-mono text-xs font-black text-amber-200"
            >
              <SynergyStarIcon className="h-3.5 w-3.5 shrink-0" />
              <span>
                {locale === 'en' ? 'Seasoned' : '已调味'} ×{seasonedDishCount} (
                {Number(getSeasoningMultiplier(masterSpiceLevel).toFixed(2))}
                ×)
              </span>
            </span>
          )}
          {dishEntries.map(([recipeId, qty]) => {
            const def = RECIPES_BY_ID.get(recipeId);
            const label = def ? pickLocaleText(locale, def.nameZh, def.name) : recipeId;
            return (
              <span
                key={recipeId}
                data-testid={`dish-${recipeId}`}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2.5 py-0.5 font-mono text-xs font-bold text-[#3b200c]"
              >
                <img
                  src={getDishSpriteUrl(recipeId)}
                  alt={label}
                  className="h-5 w-5 object-contain"
                />
                <span>{label}</span>
                <span className="text-[#b45309]">×{qty}</span>
              </span>
            );
          })}
        </div>
      )}

      {ingredientEntries.length > 0 && (
        <div ref={basketContainerRef} className="flex flex-col items-start gap-1.5">
          {drawerOpen && (
            <div
              data-testid="inventory-popover"
              className="ck-wood-pill flex max-h-[42vh] flex-col gap-2 overflow-y-auto rounded-xl px-3.5 py-2.5 text-[13px] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-4 border-b border-amber-200/20 pb-1.5">
                <div className="flex items-center gap-2 font-bold text-amber-100">
                  <HudBackpackIcon className="h-4 w-4 shrink-0" />
                  <span>{locale === 'en' ? 'Ingredients Bag' : '食材篮'}</span>
                  <span className="font-mono text-xs font-normal text-amber-200/80 tabular-nums">
                    {t(locale, 'inventory_summary', {
                      types: ingredientEntries.length,
                      total: totalIngredients,
                    })}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="inventory-close-btn"
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md border border-amber-200/30 bg-[#2b180c]/70 text-xs font-black text-amber-100 transition hover:bg-[#2b180c]"
                  aria-label={locale === 'en' ? 'Collapse Ingredients Bag' : '收起食材篮'}
                  title={locale === 'en' ? 'Collapse' : '收起'}
                >
                  ×
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {ingredientEntries.map(([ingredientId, qty]) => {
                  const def = INGREDIENTS_BY_ID.get(ingredientId);
                  const label = def ? pickLocaleText(locale, def.nameZh, def.name) : ingredientId;
                  return (
                    <span
                      key={ingredientId}
                      data-testid={`inv-${ingredientId}`}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-[#3b2314] bg-[#fcf4e1] px-2.5 py-0.5 font-mono text-xs font-bold text-[#3b200c]"
                    >
                      <img
                        src={getIngredientSpriteUrl(ingredientId)}
                        alt={label}
                        className="h-5 w-5 object-contain"
                      />
                      <span>{label}</span>
                      <span className="text-[#9a3412]">×{qty}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="inventory-toggle-btn"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="ck-wood-btn flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold shadow-lg"
            aria-expanded={drawerOpen}
            title={t(locale, 'inventory_toggle_title')}
          >
            <HudBackpackIcon className="h-4 w-4 shrink-0" />
            <span>{locale === 'en' ? 'Ingredients' : '食材篮'}</span>
            <span className="rounded-md bg-[#2b180c]/75 px-1.5 py-0.5 font-mono text-xs font-black text-amber-300 tabular-nums">
              {totalIngredients}
            </span>
            <span className="text-[10px] opacity-80">{drawerOpen ? '▼' : '▲'}</span>
          </button>
        </div>
      )}
    </div>
  );
});
