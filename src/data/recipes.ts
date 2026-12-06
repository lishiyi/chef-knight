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
 * Full 16 original-scale recipes (4 dishes × 4 Biomes, Tiers 1..16).
 * Tier 1 Mushroom Soup is locked starter; Tiers 2–16 unlock via biome Recipe Scrolls.
 */
export const RECIPES: readonly RecipeDef[] = [
  // === Biome 1: Fungal Foyer (T1–T4) ===
  {
    id: 'mushroom_soup',
    name: 'Mushroom Soup',
    nameZh: '蘑菇汤',
    tier: 1,
    biomeId: 'fungal_foyer',
    ingredients: [{ ingredientId: 'mushroom', quantity: 2 }],
    cookTimeSec: 2.5,
    sellPriceGold: 5,
    unlockRule: { type: 'starter' },
    visual: { color: '#b45309', icon: '🍲' },
  },
  {
    id: 'tomato_broth',
    name: 'Tomato Broth',
    nameZh: '番茄浓汤',
    tier: 2,
    biomeId: 'fungal_foyer',
    ingredients: [{ ingredientId: 'tomato', quantity: 2 }],
    cookTimeSec: 3.0,
    sellPriceGold: 10,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 1 },
    visual: { color: '#dc2626', icon: '🥣' },
    isThemeSupplement: true,
  },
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
    sellPriceGold: 20,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 2 },
    visual: { color: '#ea580c', icon: '🥘' },
    isThemeSupplement: true,
  },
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
    sellPriceGold: 36,
    unlockRule: { type: 'scroll', biomeId: 'fungal_foyer', minLayer: 3 },
    visual: { color: '#eab308', icon: '🍳' },
    isThemeSupplement: true,
  },

  // === Biome 2: Seafood Sewers (T5–T8 · 主题补全项) ===
  {
    id: 'garlic_shrimp_bowl',
    name: 'Garlic Shrimp Bowl',
    nameZh: '蒜香鲜虾碗',
    tier: 5,
    biomeId: 'seafood_sewers',
    ingredients: [{ ingredientId: 'sewer_shrimp', quantity: 2 }],
    cookTimeSec: 3.2,
    sellPriceGold: 40,
    unlockRule: { type: 'scroll', biomeId: 'seafood_sewers', minLayer: 1 },
    visual: { color: '#fb923c', icon: '🍤' },
    isThemeSupplement: true,
  },
  {
    id: 'pearl_clam_chowder',
    name: 'Pearl Clam Chowder',
    nameZh: '珍珠蛤蜊浓汤',
    tier: 6,
    biomeId: 'seafood_sewers',
    ingredients: [
      { ingredientId: 'pearl_clam', quantity: 2 },
      { ingredientId: 'sewer_shrimp', quantity: 1 },
    ],
    cookTimeSec: 3.6,
    sellPriceGold: 58,
    unlockRule: { type: 'scroll', biomeId: 'seafood_sewers', minLayer: 2 },
    visual: { color: '#38bdf8', icon: '🫕' },
    isThemeSupplement: true,
  },
  {
    id: 'squid_ink_risotto',
    name: 'Squid Ink Risotto',
    nameZh: '墨鱼汁烩饭',
    tier: 7,
    biomeId: 'seafood_sewers',
    ingredients: [
      { ingredientId: 'squid_ink', quantity: 2 },
      { ingredientId: 'sewer_shrimp', quantity: 1 },
    ],
    cookTimeSec: 4.0,
    sellPriceGold: 80,
    unlockRule: { type: 'scroll', biomeId: 'seafood_sewers', minLayer: 3 },
    visual: { color: '#6366f1', icon: '🍛' },
    isThemeSupplement: true,
  },
  {
    id: 'sewer_bouillabaisse',
    name: 'Grand Seafood Hotpot',
    nameZh: '海鲜至尊砂锅',
    tier: 8,
    biomeId: 'seafood_sewers',
    ingredients: [
      { ingredientId: 'sewer_shrimp', quantity: 2 },
      { ingredientId: 'pearl_clam', quantity: 2 },
      { ingredientId: 'squid_ink', quantity: 1 },
    ],
    cookTimeSec: 4.5,
    sellPriceGold: 108,
    unlockRule: { type: 'scroll', biomeId: 'seafood_sewers', minLayer: 4 },
    visual: { color: '#0ea5e9', icon: '🦞' },
    isThemeSupplement: true,
  },

  // === Biome 3: Juicy Jungle (T9–T12 · 主题补全项) ===
  {
    id: 'nectar_glaze_salad',
    name: 'Nectar Glaze Salad',
    nameZh: '花蜜鲜果沙拉',
    tier: 9,
    biomeId: 'juicy_jungle',
    ingredients: [{ ingredientId: 'venus_nectar', quantity: 2 }],
    cookTimeSec: 3.5,
    sellPriceGold: 122,
    unlockRule: { type: 'scroll', biomeId: 'juicy_jungle', minLayer: 1 },
    visual: { color: '#4ade80', icon: '🥗' },
    isThemeSupplement: true,
  },
  {
    id: 'chilled_melon_sorbet',
    name: 'Chilled Melon Sorbet',
    nameZh: '冰镇西瓜雪葩',
    tier: 10,
    biomeId: 'juicy_jungle',
    ingredients: [
      { ingredientId: 'jungle_melon', quantity: 2 },
      { ingredientId: 'venus_nectar', quantity: 1 },
    ],
    cookTimeSec: 3.8,
    sellPriceGold: 168,
    unlockRule: { type: 'scroll', biomeId: 'juicy_jungle', minLayer: 2 },
    visual: { color: '#f43f5e', icon: '🍧' },
    isThemeSupplement: true,
  },
  {
    id: 'golden_pineapple_curry',
    name: 'Golden Pineapple Curry',
    nameZh: '黄金菠萝炒饭',
    tier: 11,
    biomeId: 'juicy_jungle',
    ingredients: [
      { ingredientId: 'golden_pineapple', quantity: 2 },
      { ingredientId: 'venus_nectar', quantity: 1 },
    ],
    cookTimeSec: 4.2,
    sellPriceGold: 226,
    unlockRule: { type: 'scroll', biomeId: 'juicy_jungle', minLayer: 3 },
    visual: { color: '#facc15', icon: '🍱' },
    isThemeSupplement: true,
  },
  {
    id: 'tropical_feast_platter',
    name: 'Tropical Feast Platter',
    nameZh: '多汁丛林水果拼盘',
    tier: 12,
    biomeId: 'juicy_jungle',
    ingredients: [
      { ingredientId: 'venus_nectar', quantity: 2 },
      { ingredientId: 'jungle_melon', quantity: 2 },
      { ingredientId: 'golden_pineapple', quantity: 2 },
    ],
    cookTimeSec: 4.8,
    sellPriceGold: 302,
    unlockRule: { type: 'scroll', biomeId: 'juicy_jungle', minLayer: 4 },
    visual: { color: '#84cc16', icon: '🍹' },
    isThemeSupplement: true,
  },

  // === Biome 4: Candy Caverns (T13–T16 · 主题补全项，终极披萨呼应 It's Pizza Time) ===
  {
    id: 'glazed_sugar_donut',
    name: 'Glazed Sugar Donut',
    nameZh: '糖霜甜甜圈',
    tier: 13,
    biomeId: 'candy_caverns',
    ingredients: [{ ingredientId: 'sugar_dough', quantity: 2 }],
    cookTimeSec: 3.8,
    sellPriceGold: 380,
    unlockRule: { type: 'scroll', biomeId: 'candy_caverns', minLayer: 1 },
    visual: { color: '#f472b6', icon: '🍩' },
    isThemeSupplement: true,
  },
  {
    id: 'cloud_frosting_cake',
    name: 'Cloud Frosting Cake',
    nameZh: '云朵棉花糖蛋糕',
    tier: 14,
    biomeId: 'candy_caverns',
    ingredients: [
      { ingredientId: 'frosting_cream', quantity: 2 },
      { ingredientId: 'sugar_dough', quantity: 1 },
    ],
    cookTimeSec: 4.2,
    sellPriceGold: 515,
    unlockRule: { type: 'scroll', biomeId: 'candy_caverns', minLayer: 2 },
    visual: { color: '#ec4899', icon: '🎂' },
    isThemeSupplement: true,
  },
  {
    id: 'cavern_pepperoni_calzone',
    name: 'Cavern Pepperoni Calzone',
    nameZh: '洞窟炙烤香肠卷',
    tier: 15,
    biomeId: 'candy_caverns',
    ingredients: [
      { ingredientId: 'spicy_pepperoni', quantity: 2 },
      { ingredientId: 'sugar_dough', quantity: 2 },
      { ingredientId: 'frosting_cream', quantity: 1 },
    ],
    cookTimeSec: 4.6,
    sellPriceGold: 685,
    unlockRule: { type: 'scroll', biomeId: 'candy_caverns', minLayer: 3 },
    visual: { color: '#f97316', icon: '🌮' },
    isThemeSupplement: true,
  },
  {
    id: 'dungeon_feast_pizza',
    name: "Chef's Dungeon Feast Pizza",
    nameZh: '地牢大厨团圆披萨',
    tier: 16,
    biomeId: 'candy_caverns',
    ingredients: [
      { ingredientId: 'sugar_dough', quantity: 2 },
      { ingredientId: 'spicy_pepperoni', quantity: 2 },
      { ingredientId: 'frosting_cream', quantity: 2 },
    ],
    cookTimeSec: 5.0,
    sellPriceGold: 900,
    unlockRule: { type: 'scroll', biomeId: 'candy_caverns', minLayer: 4 },
    visual: { color: '#fbbf24', icon: '🍕' },
    isThemeSupplement: true,
  },

  // === Biome 5: Sizzling Volcano (T17–T20 · 100% Biome-5 self-contained) ===
  {
    id: 'chili_oil_noodles',
    name: 'Chili Oil Noodles',
    nameZh: '红油鬼椒面',
    tier: 17,
    biomeId: 'sizzling_volcano',
    ingredients: [{ ingredientId: 'ghost_chili', quantity: 3 }],
    cookTimeSec: 4.2,
    sellPriceGold: 1520,
    unlockRule: { type: 'scroll', biomeId: 'sizzling_volcano', minLayer: 1 },
    visual: { color: '#ef4444', icon: '🍜' },
  },
  {
    id: 'volcano_steak_skillet',
    name: 'Volcano Steak Skillet',
    nameZh: '炽焰铁板牛排',
    tier: 18,
    biomeId: 'sizzling_volcano',
    ingredients: [
      { ingredientId: 'charred_steak', quantity: 3 },
      { ingredientId: 'ghost_chili', quantity: 1 },
    ],
    cookTimeSec: 4.6,
    sellPriceGold: 1860,
    unlockRule: { type: 'scroll', biomeId: 'sizzling_volcano', minLayer: 2 },
    visual: { color: '#ea580c', icon: '🥩' },
  },
  {
    id: 'dragon_breath_hotpot',
    name: 'Dragon Breath Hotpot',
    nameZh: '龙息熔岩火锅',
    tier: 19,
    biomeId: 'sizzling_volcano',
    ingredients: [
      { ingredientId: 'dragon_spice', quantity: 2 },
      { ingredientId: 'charred_steak', quantity: 2 },
      { ingredientId: 'ghost_chili', quantity: 2 },
    ],
    cookTimeSec: 5.0,
    sellPriceGold: 2200,
    unlockRule: { type: 'scroll', biomeId: 'sizzling_volcano', minLayer: 3 },
    visual: { color: '#f97316', icon: '🍲' },
  },
  {
    id: 'magma_bbq_feast',
    name: 'Magma BBQ Feast',
    nameZh: '火山炙烤全席',
    tier: 20,
    biomeId: 'sizzling_volcano',
    ingredients: [
      { ingredientId: 'ghost_chili', quantity: 3 },
      { ingredientId: 'charred_steak', quantity: 3 },
      { ingredientId: 'dragon_spice', quantity: 2 },
    ],
    cookTimeSec: 5.4,
    sellPriceGold: 3200,
    unlockRule: { type: 'scroll', biomeId: 'sizzling_volcano', minLayer: 4 },
    visual: { color: '#f59e0b', icon: '🍖' },
  },

  // === Biome 6: Frostbite Freezer (T21–T24 · 100% Biome-6 self-contained) ===
  {
    id: 'mint_shaved_ice',
    name: 'Glacial Mint Shaved Ice',
    nameZh: '冰川薄荷绵绵冰',
    tier: 21,
    biomeId: 'frostbite_freezer',
    ingredients: [{ ingredientId: 'glacial_mint', quantity: 3 }],
    cookTimeSec: 4.4,
    sellPriceGold: 4050,
    unlockRule: { type: 'scroll', biomeId: 'frostbite_freezer', minLayer: 1 },
    visual: { color: '#2dd4bf', icon: '🍧' },
  },
  {
    id: 'berry_parfait_tower',
    name: 'Frostberry Parfait Tower',
    nameZh: '冻霜浆果圣代塔',
    tier: 22,
    biomeId: 'frostbite_freezer',
    ingredients: [
      { ingredientId: 'frozen_berry', quantity: 3 },
      { ingredientId: 'glacial_mint', quantity: 1 },
    ],
    cookTimeSec: 4.8,
    sellPriceGold: 4800,
    unlockRule: { type: 'scroll', biomeId: 'frostbite_freezer', minLayer: 2 },
    visual: { color: '#3b82f6', icon: '🍨' },
  },
  {
    id: 'arctic_salmon_sashimi',
    name: 'Arctic Salmon Sashimi',
    nameZh: '极光三文鱼刺身',
    tier: 23,
    biomeId: 'frostbite_freezer',
    ingredients: [
      { ingredientId: 'arctic_salmon', quantity: 3 },
      { ingredientId: 'glacial_mint', quantity: 3 },
    ],
    cookTimeSec: 5.2,
    sellPriceGold: 6900,
    unlockRule: { type: 'scroll', biomeId: 'frostbite_freezer', minLayer: 3 },
    visual: { color: '#38bdf8', icon: '🍣' },
  },
  {
    id: 'glacial_royal_banquet',
    name: 'Glacial Royal Banquet',
    nameZh: '极地冰霜御宴',
    tier: 24,
    biomeId: 'frostbite_freezer',
    ingredients: [
      { ingredientId: 'arctic_salmon', quantity: 3 },
      { ingredientId: 'frozen_berry', quantity: 3 },
      { ingredientId: 'glacial_mint', quantity: 2 },
    ],
    cookTimeSec: 5.8,
    sellPriceGold: 7950,
    unlockRule: { type: 'scroll', biomeId: 'frostbite_freezer', minLayer: 4 },
    visual: { color: '#60a5fa', icon: '🍽️' },
  },

  // === Biome 7: Amber Honey Cellar (T25–T28 · 100% Biome-7 self-contained) ===
  {
    id: 'honey_toast_brick',
    name: 'Golden Honey Toast Brick',
    nameZh: '金蜜厚吐司砖',
    tier: 25,
    biomeId: 'amber_honey_cellar',
    ingredients: [{ ingredientId: 'golden_honey', quantity: 4 }],
    cookTimeSec: 4.6,
    sellPriceGold: 11600,
    unlockRule: { type: 'scroll', biomeId: 'amber_honey_cellar', minLayer: 1 },
    visual: { color: '#f59e0b', icon: '🍞' },
  },
  {
    id: 'truffle_cheese_gratin',
    name: 'Truffle Cheese Gratin',
    nameZh: '黑松露芝士焗烤',
    tier: 26,
    biomeId: 'amber_honey_cellar',
    ingredients: [
      { ingredientId: 'truffle_cheese', quantity: 4 },
      { ingredientId: 'golden_honey', quantity: 2 },
    ],
    cookTimeSec: 5.0,
    sellPriceGold: 14900,
    unlockRule: { type: 'scroll', biomeId: 'amber_honey_cellar', minLayer: 2 },
    visual: { color: '#eab308', icon: '🧀' },
  },
  {
    id: 'amber_braised_foie',
    name: 'Amber Vintage Braised Foie',
    nameZh: '琥珀佳酿慢炖鹅肝',
    tier: 27,
    biomeId: 'amber_honey_cellar',
    ingredients: [
      { ingredientId: 'amber_vintage', quantity: 4 },
      { ingredientId: 'truffle_cheese', quantity: 4 },
    ],
    cookTimeSec: 5.4,
    sellPriceGold: 19300,
    unlockRule: { type: 'scroll', biomeId: 'amber_honey_cellar', minLayer: 3 },
    visual: { color: '#d97706', icon: '🍖' },
  },
  {
    id: 'royal_cellar_feast',
    name: 'Royal Cellar Golden Feast',
    nameZh: '皇家酒窖黄金颂宴',
    tier: 28,
    biomeId: 'amber_honey_cellar',
    ingredients: [
      { ingredientId: 'golden_honey', quantity: 4 },
      { ingredientId: 'truffle_cheese', quantity: 3 },
      { ingredientId: 'amber_vintage', quantity: 3 },
    ],
    cookTimeSec: 6.0,
    sellPriceGold: 22000,
    unlockRule: { type: 'scroll', biomeId: 'amber_honey_cellar', minLayer: 4 },
    visual: { color: '#fbbf24', icon: '🍯' },
  },

  // === Biome 8: Starlight Royal Kitchen (T29–T32 · 100% Biome-8 self-contained) ===
  {
    id: 'stardust_souffle',
    name: 'Stardust Cloud Souffle',
    nameZh: '星尘云朵舒芙蕾',
    tier: 29,
    biomeId: 'starlight_royal_kitchen',
    ingredients: [{ ingredientId: 'stardust_sugar', quantity: 4 }],
    cookTimeSec: 4.8,
    sellPriceGold: 31800,
    unlockRule: { type: 'scroll', biomeId: 'starlight_royal_kitchen', minLayer: 1 },
    visual: { color: '#c084fc', icon: '🧁' },
  },
  {
    id: 'astral_caviar_tart',
    name: 'Astral Black Caviar Tart',
    nameZh: '银河黑金鱼子塔',
    tier: 30,
    biomeId: 'starlight_royal_kitchen',
    ingredients: [
      { ingredientId: 'astral_caviar', quantity: 4 },
      { ingredientId: 'stardust_sugar', quantity: 2 },
    ],
    cookTimeSec: 5.2,
    sellPriceGold: 43500,
    unlockRule: { type: 'scroll', biomeId: 'starlight_royal_kitchen', minLayer: 2 },
    visual: { color: '#6366f1', icon: '🥧' },
  },
  {
    id: 'moonlight_phoenix_custard',
    name: 'Moonlight Phoenix Custard',
    nameZh: '月光凤蛋金丝盅',
    tier: 31,
    biomeId: 'starlight_royal_kitchen',
    ingredients: [
      { ingredientId: 'moonlight_egg', quantity: 4 },
      { ingredientId: 'astral_caviar', quantity: 4 },
    ],
    cookTimeSec: 5.6,
    sellPriceGold: 58800,
    unlockRule: { type: 'scroll', biomeId: 'starlight_royal_kitchen', minLayer: 3 },
    visual: { color: '#facc15', icon: '🍮' },
  },
  {
    id: 'starlight_imperial_banquet',
    name: 'Starlight Imperial Banquet',
    nameZh: '星辉御膳传说席',
    tier: 32,
    biomeId: 'starlight_royal_kitchen',
    ingredients: [
      { ingredientId: 'stardust_sugar', quantity: 4 },
      { ingredientId: 'astral_caviar', quantity: 3 },
      { ingredientId: 'moonlight_egg', quantity: 3 },
    ],
    cookTimeSec: 6.2,
    sellPriceGold: 69000,
    unlockRule: { type: 'scroll', biomeId: 'starlight_royal_kitchen', minLayer: 4 },
    visual: { color: '#a855f7', icon: '👑' },
  },
];

export interface RecipeMasteryTierDef {
  readonly stars: 1 | 2 | 3;
  readonly threshold: number;
  readonly bonusPct: number;
  readonly labelZh: string;
  readonly frameTone: 'bronze' | 'silver' | 'gold';
}

export const RECIPE_MASTERY_TIERS: readonly RecipeMasteryTierDef[] = [
  { stars: 1, threshold: 50, bonusPct: 0.05, labelZh: '1★ 熟手', frameTone: 'bronze' },
  { stars: 2, threshold: 200, bonusPct: 0.1, labelZh: '2★ 匠心', frameTone: 'silver' },
  { stars: 3, threshold: 600, bonusPct: 0.15, labelZh: '3★ 宗师', frameTone: 'gold' },
] as const;

export interface RecipeMasteryInfo {
  readonly cookCount: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly bonusPct: number;
  readonly priceMult: number;
  readonly tierLabelZh: string;
  readonly frameTone: 'none' | 'bronze' | 'silver' | 'gold';
  readonly nextThreshold: number | null;
  readonly prevThreshold: number;
  readonly progressRatio: number;
}

/**
 * Computes permanent Recipe Mastery tier & restrained dish price bonus
 * (+5% at 50 bowls, +10% at 200 bowls, +15% at 600 bowls).
 */
export function getRecipeMastery(cookCount: number): RecipeMasteryInfo {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(cookCount) ? cookCount : 0));
  let matched: RecipeMasteryTierDef | null = null;
  let nextTier: RecipeMasteryTierDef | null = null;

  for (const tier of RECIPE_MASTERY_TIERS) {
    if (safeCount >= tier.threshold) {
      matched = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  const stars: 0 | 1 | 2 | 3 = matched ? matched.stars : 0;
  const bonusPct = matched ? matched.bonusPct : 0;
  const prevThreshold = matched ? matched.threshold : 0;
  const nextThreshold = nextTier ? nextTier.threshold : null;
  const progressRatio =
    nextThreshold === null
      ? 1
      : Math.max(
          0,
          Math.min(1, (safeCount - prevThreshold) / Math.max(1, nextThreshold - prevThreshold)),
        );

  return {
    cookCount: safeCount,
    stars,
    bonusPct,
    priceMult: 1 + bonusPct,
    tierLabelZh: matched ? matched.labelZh : '初学',
    frameTone: matched ? matched.frameTone : 'none',
    nextThreshold,
    prevThreshold,
    progressRatio,
  };
}

export const RECIPE_MASTERY_MAX_STARS = 3;

export function areAllRecipesMaxMastered(
  recipeCookCounts: Readonly<Record<string, number>>,
): boolean {
  if (RECIPES.length === 0) return false;
  for (const recipe of RECIPES) {
    if (getRecipeMastery(recipeCookCounts[recipe.id] ?? 0).stars < RECIPE_MASTERY_MAX_STARS) {
      return false;
    }
  }
  return true;
}
