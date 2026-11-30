import type { BiomeId, Rarity } from './types';

export interface IngredientDef {
  readonly id: string;
  readonly name: string;
  readonly nameZh: string;
  readonly biomeId: BiomeId;
  readonly rarity: Rarity;
  /** Semantic tags for data-driven queries & future Phase 4 flavor synergies. */
  readonly tags: readonly string[];
  readonly dropWeight: number;
  readonly maxStack: number;
  readonly visual: {
    readonly color: string;
    readonly icon: string;
  };
  /** Marks themed defaults created for items not explicitly named in public docs. */
  readonly isThemeSupplement?: boolean;
}

/**
 * Phase 1 seed ingredients:
 * - Biome 1 (Fungal Foyer) complete 3 exclusive monster drops (locked).
 * - Biomes 2–4 representative skeleton entries so stages/enemies validate cleanly;
 *   Phase 3 expands to the full 12 monster-exclusive ingredients.
 */
export const INGREDIENTS: readonly IngredientDef[] = [
  // --- Biome 1: Fungal Foyer (locked) ---
  {
    id: 'mushroom',
    name: 'Mushroom',
    nameZh: '菌菇',
    biomeId: 'fungal_foyer',
    rarity: 'common',
    tags: ['fungus', 'savory', 'biome_1'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#d97757', icon: '🍄' },
  },
  {
    id: 'tomato',
    name: 'Tomato',
    nameZh: '番茄',
    biomeId: 'fungal_foyer',
    rarity: 'common',
    tags: ['produce', 'tangy', 'biome_1'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#ef4444', icon: '🍅' },
  },
  {
    id: 'spider_egg',
    name: 'Spider Egg',
    nameZh: '蜘蛛卵',
    biomeId: 'fungal_foyer',
    rarity: 'uncommon',
    tags: ['protein', 'rich', 'biome_1'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#e2e8f0', icon: '🥚' },
  },

  // --- Biome 2: Seafood Sewers (主题补全项 · Phase 3 扩充至 3 种) ---
  {
    id: 'sewer_shrimp',
    name: 'Sewer Shrimp',
    nameZh: '水道鲜虾',
    biomeId: 'seafood_sewers',
    rarity: 'uncommon',
    tags: ['seafood', 'umami', 'biome_2'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#fb923c', icon: '🦐' },
    isThemeSupplement: true,
  },

  // --- Biome 3: Juicy Jungle (主题补全项 · 对应原版食人花，Phase 3 扩充至 3 种) ---
  {
    id: 'venus_nectar',
    name: 'Venus Nectar',
    nameZh: '食人花蜜',
    biomeId: 'juicy_jungle',
    rarity: 'rare',
    tags: ['jungle', 'juicy', 'biome_3'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#4ade80', icon: '🌺' },
    isThemeSupplement: true,
  },

  // --- Biome 4: Candy Caverns (主题补全项 · Phase 3 扩充至 3 种) ---
  {
    id: 'sugar_dough',
    name: 'Sugar Dough',
    nameZh: '糖霜面团',
    biomeId: 'candy_caverns',
    rarity: 'epic',
    tags: ['sweet', 'bakery', 'biome_4'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#f472b6', icon: '🍬' },
    isThemeSupplement: true,
  },
];
