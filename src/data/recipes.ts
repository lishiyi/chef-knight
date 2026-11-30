import type { BiomeId } from './types';

export interface RecipeIngredientReq {
  readonly ingredientId: string;
  readonly quantity: number;
}

export type RecipeUnlockRule =
  | { readonly type: 'starter' }
  | {
      readonly type: 'scroll';
      readonly biomeId: BiomeId;
      readonly minLayer: 1 | 2 | 3 | 4;
    };

export interface RecipeDef {
  readonly id: string;
  readonly name: string;
  readonly nameZh: string;
  /** 1..16 ascending tier; cauldron auto-selects highest unlocked recipe. */
  readonly tier: number;
  readonly biomeId: BiomeId;
  readonly ingredients: readonly RecipeIngredientReq[];
  readonly cookTimeSec: number;
  readonly sellPriceGold: number;
  readonly unlockRule: RecipeUnlockRule;
  readonly visual: {
    readonly color: string;
    readonly icon: string;
  };
  /** Marks themed defaults created for items not explicitly named in public docs. */
  readonly isThemeSupplement?: boolean;
}

/**
 * Phase 1–2 MVP seed recipes (Biome 1: 4 dishes, starting with locked Mushroom Soup).
 * Phase 3 expands this table cleanly to all 16 original dishes across 4 biomes.
 */
export const RECIPES: readonly RecipeDef[] = [
  // Starter dish (Phase 0 locked baseline: 2 Mushrooms, 2.5s, 10 Gold)
  {
    id: 'mushroom_soup',
    name: 'Mushroom Soup',
    nameZh: '蘑菇汤',
    tier: 1,
    biomeId: 'fungal_foyer',
    ingredients: [{ ingredientId: 'mushroom', quantity: 2 }],
    cookTimeSec: 2.5,
    sellPriceGold: 10,
    unlockRule: { type: 'starter' },
    visual: { color: '#b45309', icon: '🍲' },
  },
  // 主题补全项：用于 M3 菜谱书切换与多配方烹煮验收
  {
    id: 'tomato_broth',
    name: 'Tomato Broth',
    nameZh: '番茄浓汤',
    tier: 2,
    biomeId: 'fungal_foyer',
    ingredients: [{ ingredientId: 'tomato', quantity: 2 }],
    cookTimeSec: 3.0,
    sellPriceGold: 18,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 1 },
    visual: { color: '#dc2626', icon: '🥣' },
    isThemeSupplement: true,
  },
  // 主题补全项
  {
    id: 'fungal_skillet',
    name: 'Fungal Tomato Skillet',
    nameZh: '菌菇番茄煎锅',
    tier: 3,
    biomeId: 'fungal_foyer',
    ingredients: [
      { ingredientId: 'mushroom', quantity: 2 },
      { ingredientId: 'tomato', quantity: 2 },
    ],
    cookTimeSec: 3.5,
    sellPriceGold: 32,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 2 },
    visual: { color: '#ea580c', icon: '🥘' },
    isThemeSupplement: true,
  },
  // 主题补全项
  {
    id: 'arachnid_omelette',
    name: 'Spider Egg Omelette',
    nameZh: '蛛卵嫩煎蛋',
    tier: 4,
    biomeId: 'fungal_foyer',
    ingredients: [
      { ingredientId: 'spider_egg', quantity: 2 },
      { ingredientId: 'mushroom', quantity: 1 },
      { ingredientId: 'tomato', quantity: 1 },
    ],
    cookTimeSec: 4.0,
    sellPriceGold: 52,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 3 },
    visual: { color: '#eab308', icon: '🍳' },
    isThemeSupplement: true,
  },
];
