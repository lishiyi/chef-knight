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
 * Full 12 monster-exclusive ingredients (3 per biome × 4 biomes).
 * Each enemy in src/data/enemies.ts maps 1:1 to its exclusive guaranteed drop.
 */
export const INGREDIENTS: readonly IngredientDef[] = [
  // === Biome 1: Fungal Foyer (locked) ===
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
    dropWeight: 85,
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
    dropWeight: 65,
    maxStack: 999,
    visual: { color: '#e2e8f0', icon: '🥚' },
  },

  // === Biome 2: Seafood Sewers (主题补全项) ===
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
  {
    id: 'pearl_clam',
    name: 'Pearl Clam',
    nameZh: '珍珠蛤肉',
    biomeId: 'seafood_sewers',
    rarity: 'uncommon',
    tags: ['seafood', 'briny', 'biome_2'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#38bdf8', icon: '🦪' },
    isThemeSupplement: true,
  },
  {
    id: 'squid_ink',
    name: 'Squid Ink',
    nameZh: '鲜浓墨鱼',
    biomeId: 'seafood_sewers',
    rarity: 'rare',
    tags: ['seafood', 'savory', 'biome_2'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#818cf8', icon: '🦑' },
    isThemeSupplement: true,
  },

  // === Biome 3: Juicy Jungle (食人花对应掉落 + 主题补全项) ===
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
  {
    id: 'jungle_melon',
    name: 'Jungle Melon',
    nameZh: '多汁西瓜',
    biomeId: 'juicy_jungle',
    rarity: 'rare',
    tags: ['jungle', 'fruit', 'biome_3'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#f43f5e', icon: '🍉' },
    isThemeSupplement: true,
  },
  {
    id: 'golden_pineapple',
    name: 'Golden Pineapple',
    nameZh: '黄金菠萝',
    biomeId: 'juicy_jungle',
    rarity: 'rare',
    tags: ['jungle', 'sweet', 'biome_3'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#facc15', icon: '🍍' },
    isThemeSupplement: true,
  },

  // === Biome 4: Candy Caverns (主题补全项，呼应 It's Pizza Time) ===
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
  {
    id: 'frosting_cream',
    name: 'Frosting Cream',
    nameZh: '棉花糖霜',
    biomeId: 'candy_caverns',
    rarity: 'epic',
    tags: ['sweet', 'creamy', 'biome_4'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#f9a8d4', icon: '🧁' },
    isThemeSupplement: true,
  },
  {
    id: 'spicy_pepperoni',
    name: 'Spicy Pepperoni',
    nameZh: '炙烤香肠',
    biomeId: 'candy_caverns',
    rarity: 'epic',
    tags: ['savory', 'pizza', 'biome_4'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#f97316', icon: '🥓' },
    isThemeSupplement: true,
  },

  // === Biome 5: Sizzling Volcano ===
  {
    id: 'ghost_chili',
    name: 'Ghost Chili',
    nameZh: '地狱鬼椒',
    biomeId: 'sizzling_volcano',
    rarity: 'epic',
    tags: ['spice', 'spicy', 'fire', 'biome_5'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#ef4444', icon: '🌶️' },
  },
  {
    id: 'charred_steak',
    name: 'Charred Dragon Steak',
    nameZh: '炭烤龙排',
    biomeId: 'sizzling_volcano',
    rarity: 'epic',
    tags: ['meat', 'savory', 'fire', 'biome_5'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#b45309', icon: '🥩' },
  },
  {
    id: 'dragon_spice',
    name: 'Dragon Breath Spice',
    nameZh: '龙息香料',
    biomeId: 'sizzling_volcano',
    rarity: 'epic',
    tags: ['spice', 'smoky', 'fire', 'biome_5'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#f97316', icon: '🔥' },
  },

  // === Biome 6: Frostbite Freezer ===
  {
    id: 'glacial_mint',
    name: 'Glacial Mint',
    nameZh: '冰川薄荷',
    biomeId: 'frostbite_freezer',
    rarity: 'epic',
    tags: ['herb', 'chilled', 'ice', 'biome_6'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#2dd4bf', icon: '🌿' },
  },
  {
    id: 'frozen_berry',
    name: 'Frostbite Berry',
    nameZh: '冻霜浆果',
    biomeId: 'frostbite_freezer',
    rarity: 'epic',
    tags: ['fruit', 'sweet', 'ice', 'biome_6'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#3b82f6', icon: '🫐' },
  },
  {
    id: 'arctic_salmon',
    name: 'Arctic Salmon',
    nameZh: '极光三文鱼',
    biomeId: 'frostbite_freezer',
    rarity: 'epic',
    tags: ['seafood', 'savory', 'ice', 'biome_6'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#38bdf8', icon: '🐟' },
  },

  // === Biome 7: Amber Honey Cellar ===
  {
    id: 'golden_honey',
    name: 'Golden Honeycomb Nectar',
    nameZh: '百花金蜜',
    biomeId: 'amber_honey_cellar',
    rarity: 'epic',
    tags: ['sweet', 'amber', 'cellar', 'biome_7'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#f59e0b', icon: '🍯' },
  },
  {
    id: 'truffle_cheese',
    name: 'Black Truffle Cheese',
    nameZh: '黑松露芝士',
    biomeId: 'amber_honey_cellar',
    rarity: 'epic',
    tags: ['savory', 'cheese', 'cellar', 'biome_7'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#eab308', icon: '🧀' },
  },
  {
    id: 'amber_vintage',
    name: 'Century Amber Vintage',
    nameZh: '百年琥珀佳酿',
    biomeId: 'amber_honey_cellar',
    rarity: 'epic',
    tags: ['rich', 'vintage', 'cellar', 'biome_7'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#d97706', icon: '🍷' },
  },

  // === Biome 8: Starlight Royal Kitchen ===
  {
    id: 'stardust_sugar',
    name: 'Stardust Vanilla Sugar',
    nameZh: '星辉香草糖',
    biomeId: 'starlight_royal_kitchen',
    rarity: 'epic',
    tags: ['sweet', 'starlight', 'royal', 'biome_8'],
    dropWeight: 100,
    maxStack: 999,
    visual: { color: '#c084fc', icon: '✨' },
  },
  {
    id: 'astral_caviar',
    name: 'Astral Black Caviar',
    nameZh: '银河黑金鱼子',
    biomeId: 'starlight_royal_kitchen',
    rarity: 'epic',
    tags: ['seafood', 'savory', 'royal', 'biome_8'],
    dropWeight: 80,
    maxStack: 999,
    visual: { color: '#6366f1', icon: '🫧' },
  },
  {
    id: 'moonlight_egg',
    name: 'Moonlight Phoenix Egg',
    nameZh: '月光金凤蛋',
    biomeId: 'starlight_royal_kitchen',
    rarity: 'epic',
    tags: ['royal', 'celestial', 'biome_8'],
    dropWeight: 60,
    maxStack: 999,
    visual: { color: '#facc15', icon: '🥚' },
  },
];
