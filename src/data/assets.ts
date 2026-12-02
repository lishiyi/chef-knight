import { ENEMIES } from './enemies';
import { INGREDIENTS } from './ingredients';
import { RECIPES } from './recipes';
import type { BiomeId, CurrencyType, SignatureSkillId } from './types';

function resolveBaseUrl(): string {
  const base =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function assetUrl(relativePath: string): string {
  const clean = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${resolveBaseUrl()}assets/${clean}`;
}

export const ART_ASSETS = {
  titleHero: assetUrl('art/title_hero.webp'),
  introComic: assetUrl('art/intro_comic.webp'),
  endingComic: assetUrl('art/ending_comic.webp'),
  kitchenBg: assetUrl('art/kitchen_bg.webp'),
} as const;

const BIOME_ART_KEYS: Record<BiomeId, string> = {
  fungal_foyer: 'fungal',
  seafood_sewers: 'seafood',
  juicy_jungle: 'jungle',
  candy_caverns: 'candy',
};

export function getBiomeBannerUrl(biomeId: BiomeId): string {
  return assetUrl(`art/biome_${BIOME_ART_KEYS[biomeId]}.webp`);
}

export function getBiomeFloorUrl(biomeId: BiomeId): string {
  return assetUrl(`art/floor_${BIOME_ART_KEYS[biomeId]}.webp`);
}

export function getBiomeObstacleSpriteUrl(biomeId: BiomeId): string {
  return assetUrl(`sprites/obstacle_${BIOME_ART_KEYS[biomeId]}.webp`);
}

export const CORE_SPRITES = {
  chefKnight: assetUrl('sprites/chef_knight.webp'),
  chefKnightWalk1: assetUrl('sprites/chef_knight_walk1.webp'),
  chefKnightWalk2: assetUrl('sprites/chef_knight_walk2.webp'),
  chefKnightAttack: assetUrl('sprites/chef_knight_attack.webp'),
  goblinCustomer: assetUrl('sprites/goblin_customer.webp'),
  goblinCustomerWalk: assetUrl('sprites/goblin_customer_walk.webp'),
  goblinCook: assetUrl('sprites/goblin_cook.webp'),
  goblinCookWork: assetUrl('sprites/goblin_cook_work.webp'),
  goblinWaiter: assetUrl('sprites/goblin_waiter.webp'),
  stationCauldron: assetUrl('sprites/station_cauldron.webp'),
  stationRamenCart: assetUrl('sprites/station_ramen_cart.webp'),
  stationRecipeBook: assetUrl('sprites/station_recipe_book.webp'),
  stationStoveTree: assetUrl('sprites/station_stove_tree.webp'),
  stationQuestBoard: assetUrl('sprites/station_quest_board.webp'),
  stationSeasoning: assetUrl('sprites/station_seasoning.webp'),
  stationDungeonArch: assetUrl('sprites/station_dungeon_arch.webp'),
  spiceBag: assetUrl('sprites/spice_bag.webp'),
  chestGreen: assetUrl('sprites/chest_green.webp'),
  chestGreenOpen: assetUrl('sprites/chest_green_open.webp'),
  chestBig: assetUrl('sprites/chest_big.webp'),
  chestBigCracked: assetUrl('sprites/chest_big_cracked.webp'),
  recipeScroll: assetUrl('sprites/recipe_scroll.webp'),
  portalDescent: assetUrl('sprites/portal_descent.webp'),
  heart: assetUrl('sprites/icon_heart.webp'),
} as const;

const CURRENCY_SPRITE_MAP: Record<CurrencyType, string> = {
  gold: assetUrl('sprites/currency_gold.webp'),
  greenGems: assetUrl('sprites/currency_green_gem.webp'),
  redGems: assetUrl('sprites/currency_red_gem.webp'),
};

export function getCurrencySpriteUrl(currency: CurrencyType): string {
  return CURRENCY_SPRITE_MAP[currency];
}

export function getSignatureSpriteUrl(skillId: SignatureSkillId): string {
  return assetUrl(`sprites/sig_${skillId}.webp`);
}

export function getEnemySpriteUrl(enemyId: string): string {
  return assetUrl(`sprites/enemy_${enemyId}.webp`);
}

export function getIngredientSpriteUrl(ingredientId: string): string {
  return assetUrl(`sprites/ing_${ingredientId}.webp`);
}

export function getDishSpriteUrl(recipeId: string): string {
  return assetUrl(`sprites/dish_${recipeId}.webp`);
}

const STATION_SPRITE_BY_OBSTACLE_ID: Readonly<Record<string, string>> = {
  station_cauldron: CORE_SPRITES.stationCauldron,
  station_serving_counter: CORE_SPRITES.stationRamenCart,
  station_recipe_book: CORE_SPRITES.stationRecipeBook,
  station_skill_stove: CORE_SPRITES.stationStoveTree,
  station_quest_board: CORE_SPRITES.stationQuestBoard,
  station_seasoning: CORE_SPRITES.stationSeasoning,
};

export function getStationSpriteUrl(obstacleId: string): string | null {
  return STATION_SPRITE_BY_OBSTACLE_ID[obstacleId] ?? null;
}

const SKILL_NODE_SPRITES: Readonly<Record<string, string>> = {
  top_sharp_spatula: CORE_SPRITES.chefKnight,
  top_wide_sweep: getSignatureSpriteUrl('spinning_spatulas'),
  top_quick_chop: getSignatureSpriteUrl('schnitzel_hammer'),
  top_hearty_apron: CORE_SPRITES.heart,
  top_cleaver_reach: getSignatureSpriteUrl('rolling_pin'),
  top_chef_fury: CORE_SPRITES.chefKnight,
  top_signature_mastery: getSignatureSpriteUrl('chain_lightning'),
  top_sig_chain_lightning: getSignatureSpriteUrl('chain_lightning'),
  top_sig_rolling_pin: getSignatureSpriteUrl('rolling_pin'),
  top_sig_schnitzel_hammer: getSignatureSpriteUrl('schnitzel_hammer'),
  top_sig_spinning_spatulas: getSignatureSpriteUrl('spinning_spatulas'),
  top_sig_lightning_arcs: getSignatureSpriteUrl('chain_lightning'),
  top_sig_rolling_turbo: getSignatureSpriteUrl('rolling_pin'),
  top_sig_hammer_quake: getSignatureSpriteUrl('schnitzel_hammer'),
  top_sig_spatula_storm: getSignatureSpriteUrl('spinning_spatulas'),
  right_extra_time: CORE_SPRITES.portalDescent,
  right_mob_density: getEnemySpriteUrl('mushroom'),
  right_fast_portal: CORE_SPRITES.portalDescent,
  right_extra_chests: CORE_SPRITES.chestGreen,
  right_golden_hour: CORE_SPRITES.portalDescent,
  left_gourmet_pricing: CURRENCY_SPRITE_MAP.gold,
  left_seasoning_station: CORE_SPRITES.stationSeasoning,
  left_gem_hunter: CURRENCY_SPRITE_MAP.greenGems,
  left_magnet_apron: getIngredientSpriteUrl('tomato'),
  left_gourmet_multiplier: getDishSpriteUrl('dungeon_feast_pizza'),
  left_bountiful_harvest: getIngredientSpriteUrl('golden_pineapple'),
  left_culinary_empire: CURRENCY_SPRITE_MAP.gold,
  bottom_high_heat: CORE_SPRITES.stationCauldron,
  bottom_goblin_cook: CORE_SPRITES.goblinCook,
  bottom_goblin_server: CORE_SPRITES.goblinWaiter,
  bottom_swift_boots: CORE_SPRITES.stationRamenCart,
  bottom_batch_cauldron: CORE_SPRITES.stationCauldron,
  bottom_express_counter: CORE_SPRITES.stationRamenCart,
  bottom_master_spice: CORE_SPRITES.spiceBag,
};

export function getSkillNodeSpriteUrl(nodeId: string): string {
  return SKILL_NODE_SPRITES[nodeId] ?? CORE_SPRITES.stationStoveTree;
}

/** Canonical list of all Canvas-rendered image URLs for eager preloading. */
export function getAllCanvasAssetUrls(): readonly string[] {
  return [
    ART_ASSETS.kitchenBg,
    getBiomeFloorUrl('fungal_foyer'),
    getBiomeFloorUrl('seafood_sewers'),
    getBiomeFloorUrl('juicy_jungle'),
    getBiomeFloorUrl('candy_caverns'),
    getBiomeObstacleSpriteUrl('fungal_foyer'),
    getBiomeObstacleSpriteUrl('seafood_sewers'),
    getBiomeObstacleSpriteUrl('juicy_jungle'),
    getBiomeObstacleSpriteUrl('candy_caverns'),
    ...Object.values(CORE_SPRITES),
    ...Object.values(CURRENCY_SPRITE_MAP),
    getSignatureSpriteUrl('chain_lightning'),
    getSignatureSpriteUrl('rolling_pin'),
    getSignatureSpriteUrl('schnitzel_hammer'),
    getSignatureSpriteUrl('spinning_spatulas'),
    ...ENEMIES.map((e) => getEnemySpriteUrl(e.id)),
    ...INGREDIENTS.map((i) => getIngredientSpriteUrl(i.id)),
    ...RECIPES.map((r) => getDishSpriteUrl(r.id)),
  ];
}
