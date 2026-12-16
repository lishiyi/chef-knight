import type { BlessingId } from './blessings';
import { BIOME_BOSSES, type BossId } from './bosses';
import { TROPHIES } from './collectibles';
import { ENEMIES } from './enemies';
import { INGREDIENTS } from './ingredients';
import { RECIPES } from './recipes';
import { BIOMES } from './stages';
import type { BiomeId, CurrencyType, SignatureSkillId } from './types';
import { WEAPONS, type WeaponId } from './weapons';

function resolveBaseUrl(): string {
  const base =
    typeof import.meta !== 'undefined' && typeof import.meta.env?.BASE_URL === 'string'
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
  sizzling_volcano: 'volcano',
  frostbite_freezer: 'freezer',
  amber_honey_cellar: 'honey',
  starlight_royal_kitchen: 'starlight',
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
  goblinCustomerV2: assetUrl('sprites/goblin_customer_v2.webp'),
  goblinCustomerV2Walk: assetUrl('sprites/goblin_customer_v2_walk.webp'),
  goblinCustomerV3: assetUrl('sprites/goblin_customer_v3.webp'),
  goblinCustomerV3Walk: assetUrl('sprites/goblin_customer_v3_walk.webp'),
  goblinCustomerV4: assetUrl('sprites/goblin_customer_v4.webp'),
  goblinCustomerV4Walk: assetUrl('sprites/goblin_customer_v4_walk.webp'),
  goblinVip: assetUrl('sprites/goblin_vip.webp'),
  goblinVipWalk: assetUrl('sprites/goblin_vip_walk.webp'),
  npcGourmetCritic: assetUrl('sprites/npc_gourmet_critic.webp'),
  npcGourmetCriticStar: assetUrl('sprites/npc_gourmet_critic_star.webp'),
  goblinCook: assetUrl('sprites/goblin_cook.webp'),
  goblinCookWork: assetUrl('sprites/goblin_cook_work.webp'),
  goblinWaiter: assetUrl('sprites/goblin_waiter.webp'),
  goblinWaiterWalk: assetUrl('sprites/goblin_waiter_walk.webp'),
  stationCauldron: assetUrl('sprites/station_cauldron.webp'),
  stationRamenCart: assetUrl('sprites/station_ramen_cart.webp'),
  stationPrepTable: assetUrl('sprites/station_prep_table.webp'),
  stationRecipeBook: assetUrl('sprites/station_recipe_book.webp'),
  stationStoveTree: assetUrl('sprites/station_stove_tree.webp'),
  stationQuestBoard: assetUrl('sprites/station_quest_board.webp'),
  stationSeasoning: assetUrl('sprites/station_seasoning.webp'),
  stationTrophyCabinet: assetUrl('sprites/station_trophy_cabinet.webp'),
  stationDungeonArch: assetUrl('sprites/station_dungeon_arch.webp'),
  trapSewerPipe: assetUrl('sprites/trap_sewer_pipe.webp'),
  trapSewerWave: assetUrl('sprites/trap_sewer_wave.webp'),
  trapVenomBulb: assetUrl('sprites/trap_venom_bulb.webp'),
  trapCandyBoulder: assetUrl('sprites/trap_candy_boulder.webp'),
  trapLavaGeyser: assetUrl('sprites/trap_lava_geyser.webp'),
  trapIceSpike: assetUrl('sprites/trap_ice_spike.webp'),
  trapWaxDrop: assetUrl('sprites/trap_wax_drop.webp'),
  trapStarfallBeam: assetUrl('sprites/trap_starfall_beam.webp'),
  achGrandGastronomist: assetUrl('sprites/ach_grand_gastronomist.webp'),
  achCelestialCulinaryGod: assetUrl('sprites/ach_celestial_culinary_god.webp'),
  achCurioGrandCurator: assetUrl('sprites/ach_curio_grand_curator.webp'),
  achCulinaryMasteryLegend: assetUrl('sprites/ach_culinary_mastery_legend.webp'),
  achCriticLegend: assetUrl('sprites/ach_critic_legend.webp'),
  achWeaponMasteryLegend: assetUrl('sprites/ach_weapon_mastery_legend.webp'),
  iconEndlessAbyss: assetUrl('sprites/icon_endless_abyss.webp'),
  carriedPlate: assetUrl('sprites/carried_plate.webp'),
  spiceBag: assetUrl('sprites/spice_bag.webp'),
  emberCharcoal: assetUrl('sprites/pickup_ember_charcoal.webp'),
  chestGreen: assetUrl('sprites/chest_green.webp'),
  chestGreenOpen: assetUrl('sprites/chest_green_open.webp'),
  chestBig: assetUrl('sprites/chest_big.webp'),
  chestBigCracked: assetUrl('sprites/chest_big_cracked.webp'),
  chestEmberCharcoal: assetUrl('sprites/chest_ember_charcoal.webp'),
  recipeScroll: assetUrl('sprites/recipe_scroll.webp'),
  portalDescent: assetUrl('sprites/portal_descent.webp'),
  heart: assetUrl('sprites/icon_heart.webp'),
  curioIngredientPot: assetUrl('sprites/curio_ingredient_pot.webp'),
  curioTimeHourglass: assetUrl('sprites/curio_time_hourglass.webp'),
  curioSpiceBarrel: assetUrl('sprites/curio_spice_barrel.webp'),
  curioHealingSoupPot: assetUrl('sprites/curio_healing_soup_pot.webp'),
  curioMagnetBrazier: assetUrl('sprites/curio_magnet_brazier.webp'),
  curioChiliJar: assetUrl('sprites/curio_chili_jar.webp'),
  curioCharcoalKiln: assetUrl('sprites/curio_charcoal_kiln.webp'),
  telegraphSnapperBite: assetUrl('sprites/telegraph_snapper_bite.webp'),
  telegraphDangerRune: assetUrl('sprites/telegraph_danger_rune.webp'),
  telegraphFrostRune: assetUrl('sprites/telegraph_frost_rune.webp'),
  telegraphChargeArrow: assetUrl('sprites/telegraph_charge_arrow.webp'),
  doorOpenTreasure: assetUrl('sprites/door_open_treasure.webp'),
  doorOpenCurio: assetUrl('sprites/door_open_curio.webp'),
  doorOpenLair: assetUrl('sprites/door_open_lair.webp'),
  doorReturnHub: assetUrl('sprites/door_return_hub.webp'),
  doorLockedBars: assetUrl('sprites/door_locked_bars.webp'),
  doorSealedStone: assetUrl('sprites/door_sealed_stone.webp'),
} as const;

const CURIO_SPRITE_MAP: Readonly<Record<string, string>> = {
  ingredient_pot: CORE_SPRITES.curioIngredientPot,
  time_hourglass: CORE_SPRITES.curioTimeHourglass,
  spice_barrel: CORE_SPRITES.curioSpiceBarrel,
  healing_soup_pot: CORE_SPRITES.curioHealingSoupPot,
  magnet_brazier: CORE_SPRITES.curioMagnetBrazier,
  chili_jar: CORE_SPRITES.curioChiliJar,
  charcoal_kiln: CORE_SPRITES.curioCharcoalKiln,
};

export function getCurioSpriteUrl(kind: string): string {
  return CURIO_SPRITE_MAP[kind] ?? CORE_SPRITES.curioIngredientPot;
}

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

export function getWeaponSpriteUrl(weaponId: WeaponId): string {
  return assetUrl(`sprites/weapon_${weaponId}.webp`);
}

export const ROGUELITE_EXCLUSIVE_WEAPON_SPRITES = {
  pepper_mill_blaster: assetUrl('sprites/weapon_pepper_mill_blaster.webp'),
  frost_spit_carbine: assetUrl('sprites/weapon_frost_spit_carbine.webp'),
} as const;

export type RogueliteExclusiveWeaponSpriteId = keyof typeof ROGUELITE_EXCLUSIVE_WEAPON_SPRITES;

export function getRogueliteExclusiveWeaponSpriteUrl(
  weaponId: RogueliteExclusiveWeaponSpriteId,
): string {
  return ROGUELITE_EXCLUSIVE_WEAPON_SPRITES[weaponId];
}

export function getEnemySpriteUrl(enemyId: string): string {
  return assetUrl(`sprites/enemy_${enemyId}.webp`);
}

export const ENEMY_ACTION_SPRITES: Readonly<Record<string, string>> = {
  mushroom: assetUrl('sprites/enemy_mushroom_action.webp'),
  clam_snapper: assetUrl('sprites/enemy_clam_snapper_action.webp'),
  pineapple_golem: assetUrl('sprites/enemy_pineapple_golem_action.webp'),
  gummy_knight: assetUrl('sprites/enemy_gummy_knight_action.webp'),
  chili_imp: assetUrl('sprites/enemy_chili_imp_action.webp'),
  snow_cone_yeti: assetUrl('sprites/enemy_snow_cone_yeti_action.webp'),
  oak_barrel_mimic: assetUrl('sprites/enemy_oak_barrel_mimic_action.webp'),
  celestial_phoenix_chick: assetUrl('sprites/enemy_celestial_phoenix_chick_action.webp'),
};

export function getEnemyActionSpriteUrl(enemyId: string): string | null {
  return ENEMY_ACTION_SPRITES[enemyId] ?? null;
}

export function getBossSpriteUrl(bossId: BossId): string {
  return assetUrl(`sprites/${bossId}.webp`);
}

export function getBossActionSpriteUrl(bossId: BossId): string {
  return assetUrl(`sprites/${bossId}_action.webp`);
}

export const DEFAULT_BGM_TRACK_BEATS = 32;

export interface BgmTrackSpec {
  readonly key:
    | 'kitchen'
    | 'fungal'
    | 'seafood'
    | 'jungle'
    | 'candy'
    | 'volcano'
    | 'freezer'
    | 'honey'
    | 'starlight'
    | 'urgent'
    | 'boss';
  readonly url: string;
  readonly loopDurationSec: number;
  /** Total musical beats in one seamless loop (defaults to DEFAULT_BGM_TRACK_BEATS = 32 for 8-bar loops). */
  readonly beats?: number;
  /** Optional bar-aligned entry beat offsets (e.g. [0, 16]) to alternate phrase starts on fresh runs / breathing returns. */
  readonly entryBeats?: readonly number[];
}

/** Studio-rendered acoustic multi-instrument seamless loop tracks (exact 8-bar and 32-bar loop durations). */
export const BGM_TRACKS: Readonly<Record<BgmTrackSpec['key'], BgmTrackSpec>> = {
  kitchen: {
    key: 'kitchen',
    url: assetUrl('audio/bgm_kitchen.mp3'),
    loopDurationSec: 96.3797,
    beats: 164,
    entryBeats: [0, 16, 112, 136],
  },
  fungal: {
    key: 'fungal',
    url: assetUrl('audio/bgm_fungal.mp3'),
    loopDurationSec: 80.026,
    beats: 160,
    entryBeats: [0, 28, 68, 128],
  },
  seafood: {
    key: 'seafood',
    url: assetUrl('audio/bgm_seafood.mp3'),
    loopDurationSec: 71.9856,
    beats: 144,
    entryBeats: [0, 32, 68, 96],
  },
  jungle: {
    key: 'jungle',
    url: assetUrl('audio/bgm_jungle.mp3'),
    loopDurationSec: 78.6818,
    beats: 160,
    entryBeats: [0, 48, 76, 112],
  },
  candy: {
    key: 'candy',
    url: assetUrl('audio/bgm_candy.mp3'),
    loopDurationSec: 79.974,
    beats: 160,
    entryBeats: [0, 32, 88, 128],
  },
  volcano: {
    key: 'volcano',
    url: assetUrl('audio/bgm_volcano.mp3'),
    loopDurationSec: 81.2393,
    beats: 176,
    entryBeats: [0, 32, 96, 128],
  },
  freezer: {
    key: 'freezer',
    url: assetUrl('audio/bgm_freezer.mp3'),
    loopDurationSec: 65.4514,
    beats: 120,
    entryBeats: [0, 32, 64, 96],
  },
  honey: {
    key: 'honey',
    url: assetUrl('audio/bgm_honey.mp3'),
    loopDurationSec: 79.988,
    beats: 160,
    entryBeats: [0, 32, 80, 120],
  },
  starlight: {
    key: 'starlight',
    url: assetUrl('audio/bgm_starlight.mp3'),
    loopDurationSec: 70.5901,
    beats: 160,
    entryBeats: [0, 32, 80, 128],
  },
  urgent: {
    key: 'urgent',
    url: assetUrl('audio/bgm_urgent.mp3'),
    loopDurationSec: 12.8005,
    beats: 32,
  },
  boss: {
    key: 'boss',
    url: assetUrl('audio/bgm_boss.mp3'),
    loopDurationSec: 61.7152,
    beats: 144,
  },
};

const BIOME_BGM_TRACK_MAP: Readonly<Record<BiomeId, BgmTrackSpec>> = {
  fungal_foyer: BGM_TRACKS.fungal,
  seafood_sewers: BGM_TRACKS.seafood,
  juicy_jungle: BGM_TRACKS.jungle,
  candy_caverns: BGM_TRACKS.candy,
  sizzling_volcano: BGM_TRACKS.volcano,
  frostbite_freezer: BGM_TRACKS.freezer,
  amber_honey_cellar: BGM_TRACKS.honey,
  starlight_royal_kitchen: BGM_TRACKS.starlight,
};

export function getBgmTrackSpec(
  mode: 'none' | 'title' | 'kitchen' | 'dungeon' | 'result',
  biomeId: BiomeId = 'fungal_foyer',
  urgent: boolean = false,
  bossActive: boolean = false,
): BgmTrackSpec | null {
  if (mode === 'none') return null;
  if (mode === 'kitchen' || mode === 'title' || mode === 'result') return BGM_TRACKS.kitchen;
  if (bossActive) return BGM_TRACKS.boss;
  if (urgent) return BGM_TRACKS.urgent;
  return BIOME_BGM_TRACK_MAP[biomeId] ?? BGM_TRACKS.fungal;
}

export function getIngredientSpriteUrl(ingredientId: string): string {
  return assetUrl(`sprites/ing_${ingredientId}.webp`);
}

export function getDishSpriteUrl(recipeId: string): string {
  return assetUrl(`sprites/dish_${recipeId}.webp`);
}

const ACHIEVEMENT_SPRITE_MAP: Readonly<Record<string, string>> = {
  fungal_foyer_clear: getEnemySpriteUrl('mushroom'),
  seafood_sewers_clear: getEnemySpriteUrl('clam_snapper'),
  juicy_jungle_clear: getEnemySpriteUrl('pineapple_golem'),
  candy_caverns_clear: getEnemySpriteUrl('pepperoni_slime'),
  sizzling_volcano_clear: getEnemySpriteUrl('ember_dragonet'),
  frostbite_freezer_clear: getEnemySpriteUrl('frost_salmon'),
  amber_honey_cellar_clear: getEnemySpriteUrl('oak_barrel_mimic'),
  starlight_royal_kitchen_clear: getEnemySpriteUrl('celestial_phoenix_chick'),
  grand_reunion_feast: getDishSpriteUrl('starlight_imperial_banquet'),
  master_chef: CORE_SPRITES.stationStoveTree,
  grand_gastronomist: CORE_SPRITES.achGrandGastronomist,
  celestial_culinary_god: CORE_SPRITES.achCelestialCulinaryGod,
  arsenal_master: getWeaponSpriteUrl('starlight_ladle'),
  bolt_of_lightning: getSignatureSpriteUrl('chain_lightning'),
  they_see_me_rollin: getSignatureSpriteUrl('rolling_pin'),
  hammer_down: getSignatureSpriteUrl('schnitzel_hammer'),
  horizontally_spinning_chef: getSignatureSpriteUrl('spinning_spatulas'),
  curio_grand_curator: CORE_SPRITES.achCurioGrandCurator,
  culinary_mastery_legend: CORE_SPRITES.achCulinaryMasteryLegend,
  critic_legend: CORE_SPRITES.achCriticLegend,
  weapon_mastery_legend: CORE_SPRITES.achWeaponMasteryLegend,
  weapon_refinement_first: getWeaponSpriteUrl('cast_iron_wok'),
  weapon_refinement_legend: getWeaponSpriteUrl('starlight_ladle'),
};

export function getAchievementSpriteUrl(achievementId: string): string {
  return ACHIEVEMENT_SPRITE_MAP[achievementId] ?? CORE_SPRITES.chestBig;
}

const STATION_SPRITE_BY_OBSTACLE_ID: Readonly<Record<string, string>> = {
  station_cauldron: CORE_SPRITES.stationCauldron,
  station_serving_counter: CORE_SPRITES.stationRamenCart,
  station_recipe_book: CORE_SPRITES.stationRecipeBook,
  station_skill_stove: CORE_SPRITES.stationStoveTree,
  station_quest_board: CORE_SPRITES.stationQuestBoard,
  station_seasoning: CORE_SPRITES.stationSeasoning,
  station_trophy_cabinet: CORE_SPRITES.stationTrophyCabinet,
};

export function getStationSpriteUrl(obstacleId: string): string | null {
  return STATION_SPRITE_BY_OBSTACLE_ID[obstacleId] ?? null;
}

export function getTrophySpriteUrl(trophyId: string): string {
  return assetUrl(`sprites/${trophyId}.webp`);
}

const SKILL_NODE_SPRITES: Readonly<Record<string, string>> = {
  top_sharp_spatula: getWeaponSpriteUrl('iron_spatula'),
  top_wide_sweep: getBlessingSpriteUrl('blessing_wide_cleave'),
  top_quick_chop: getBlessingSpriteUrl('blessing_swift_chop'),
  top_hearty_apron: assetUrl('sprites/skill_hearty_apron.webp'),
  top_cleaver_reach: getWeaponSpriteUrl('butcher_cleaver'),
  top_chef_fury: getBlessingSpriteUrl('blessing_fierce_flame'),
  top_obsidian_cleaver: assetUrl('sprites/skill_crit_cleaver.webp'),
  top_starlight_cleaver: assetUrl('sprites/skill_boss_slayer_cleaver.webp'),
  top_signature_mastery: getBlessingSpriteUrl('blessing_signature_overclock'),
  top_sig_chain_lightning: getSignatureSpriteUrl('chain_lightning'),
  top_sig_rolling_pin: getSignatureSpriteUrl('rolling_pin'),
  top_sig_schnitzel_hammer: getSignatureSpriteUrl('schnitzel_hammer'),
  top_sig_spinning_spatulas: getSignatureSpriteUrl('spinning_spatulas'),
  top_sig_lightning_arcs: getSignatureSpriteUrl('chain_lightning'),
  top_sig_rolling_turbo: getSignatureSpriteUrl('rolling_pin'),
  top_sig_hammer_quake: getSignatureSpriteUrl('schnitzel_hammer'),
  top_sig_spatula_storm: getSignatureSpriteUrl('spinning_spatulas'),
  right_extra_time: CORE_SPRITES.curioTimeHourglass,
  right_mob_density: getEnemySpriteUrl('mushroom'),
  right_fast_portal: CORE_SPRITES.portalDescent,
  right_extra_chests: CORE_SPRITES.chestGreen,
  right_golden_hour: assetUrl('sprites/skill_golden_morale.webp'),
  right_portal_surge: CORE_SPRITES.iconEndlessAbyss,
  left_gourmet_pricing: CURRENCY_SPRITE_MAP.gold,
  left_seasoning_station: CORE_SPRITES.stationSeasoning,
  left_gem_hunter: CURRENCY_SPRITE_MAP.greenGems,
  left_magnet_apron: assetUrl('sprites/skill_magnet_apron.webp'),
  left_bountiful_harvest: getBlessingSpriteUrl('blessing_bountiful_pot'),
  left_culinary_empire: CORE_SPRITES.goblinVip,
  left_royal_tip_jar: assetUrl('sprites/skill_spice_jar.webp'),
  bottom_high_heat: CORE_SPRITES.stationCauldron,
  rush_hearth_unlock: getBlessingSpriteUrl('blessing_crit_sear'),
  bottom_harvest_rush: getBlessingSpriteUrl('blessing_crit_sear'),
  bottom_ember_prospecting: CORE_SPRITES.emberCharcoal,
  bottom_goblin_cook: CORE_SPRITES.goblinCook,
  bottom_goblin_server: CORE_SPRITES.goblinWaiter,
  bottom_swift_serving: assetUrl('sprites/skill_swift_boots.webp'),
  bottom_swift_boots: assetUrl('sprites/skill_swift_boots.webp'),
  bottom_express_counter: CORE_SPRITES.stationRamenCart,
  bottom_master_spice: CORE_SPRITES.spiceBag,
  bottom_master_flame: assetUrl('sprites/skill_twin_frost_fire.webp'),
  bottom_pressure_lid: assetUrl('sprites/skill_pressure_lid.webp'),
};

export function getBlessingSpriteUrl(blessingId: BlessingId): string {
  return assetUrl(`sprites/${blessingId}.webp`);
}

export function getSkillNodeSpriteUrl(nodeId: string): string {
  return SKILL_NODE_SPRITES[nodeId] ?? CORE_SPRITES.stationStoveTree;
}

let cachedCoreCanvasAssetUrls: readonly string[] | null = null;
const cachedBiomeCanvasAssetUrls = new Map<BiomeId, readonly string[]>();
const cachedBiomeCanvasAssetUrlSets = new Map<BiomeId, ReadonlySet<string>>();
let cachedAllCanvasAssetUrls: readonly string[] | null = null;

/** Core assets needed immediately on boot (title + kitchen + chef + weapons + shared dungeon props). */
export function getCoreCanvasAssetUrls(): readonly string[] {
  if (cachedCoreCanvasAssetUrls) {
    return cachedCoreCanvasAssetUrls;
  }
  cachedCoreCanvasAssetUrls = Object.freeze([
    ART_ASSETS.kitchenBg,
    ...Object.values(CORE_SPRITES),
    ...Object.values(CURRENCY_SPRITE_MAP),
    getSignatureSpriteUrl('chain_lightning'),
    getSignatureSpriteUrl('rolling_pin'),
    getSignatureSpriteUrl('schnitzel_hammer'),
    getSignatureSpriteUrl('spinning_spatulas'),
    ...WEAPONS.map((w) => getWeaponSpriteUrl(w.id)),
    ...Object.values(ROGUELITE_EXCLUSIVE_WEAPON_SPRITES),
  ]);
  return cachedCoreCanvasAssetUrls;
}

/** Biome-specific assets loaded on demand for the active biome and idle-warmed for other unlocked biomes (memoized per biome). */
export function getBiomeCanvasAssetUrls(biomeId: BiomeId): readonly string[] {
  const cached = cachedBiomeCanvasAssetUrls.get(biomeId);
  if (cached) {
    return cached;
  }
  const urls: string[] = [
    getBiomeBannerUrl(biomeId),
    getBiomeFloorUrl(biomeId),
    getBiomeObstacleSpriteUrl(biomeId),
  ];
  for (const enemy of ENEMIES) {
    if (enemy.biomeId !== biomeId) continue;
    urls.push(getEnemySpriteUrl(enemy.id));
    const actionUrl = getEnemyActionSpriteUrl(enemy.id);
    if (actionUrl) urls.push(actionUrl);
  }
  for (const boss of BIOME_BOSSES) {
    if (boss.biomeId !== biomeId) continue;
    urls.push(getBossSpriteUrl(boss.id));
    urls.push(getBossActionSpriteUrl(boss.id));
  }
  for (const ing of INGREDIENTS) {
    if (ing.biomeId !== biomeId) continue;
    urls.push(getIngredientSpriteUrl(ing.id));
  }
  for (const rec of RECIPES) {
    if (rec.biomeId !== biomeId) continue;
    urls.push(getDishSpriteUrl(rec.id));
  }
  for (const trophy of TROPHIES) {
    if (trophy.biomeId !== biomeId) continue;
    urls.push(getTrophySpriteUrl(trophy.id));
  }
  const frozen = Object.freeze(urls);
  cachedBiomeCanvasAssetUrls.set(biomeId, frozen);
  return frozen;
}

/** O(1) memoized URL membership set for a biome's canvas assets. */
export function getBiomeCanvasAssetUrlSet(biomeId: BiomeId): ReadonlySet<string> {
  let cached = cachedBiomeCanvasAssetUrlSets.get(biomeId);
  if (!cached) {
    cached = new Set(getBiomeCanvasAssetUrls(biomeId));
    cachedBiomeCanvasAssetUrlSets.set(biomeId, cached);
  }
  return cached;
}

/** Canonical list of all Canvas-rendered image URLs (union of core + all 8 biomes, memoized). */
export function getAllCanvasAssetUrls(): readonly string[] {
  if (cachedAllCanvasAssetUrls) {
    return cachedAllCanvasAssetUrls;
  }
  cachedAllCanvasAssetUrls = Object.freeze([
    ART_ASSETS.kitchenBg,
    ...BIOMES.map((b) => getBiomeFloorUrl(b.id)),
    ...BIOMES.map((b) => getBiomeObstacleSpriteUrl(b.id)),
    ...Object.values(CORE_SPRITES),
    ...Object.values(CURRENCY_SPRITE_MAP),
    getSignatureSpriteUrl('chain_lightning'),
    getSignatureSpriteUrl('rolling_pin'),
    getSignatureSpriteUrl('schnitzel_hammer'),
    getSignatureSpriteUrl('spinning_spatulas'),
    ...WEAPONS.map((w) => getWeaponSpriteUrl(w.id)),
    ...Object.values(ROGUELITE_EXCLUSIVE_WEAPON_SPRITES),
    ...ENEMIES.map((e) => getEnemySpriteUrl(e.id)),
    ...Object.values(ENEMY_ACTION_SPRITES),
    ...BIOME_BOSSES.map((b) => getBossSpriteUrl(b.id)),
    ...BIOME_BOSSES.map((b) => getBossActionSpriteUrl(b.id)),
    ...INGREDIENTS.map((i) => getIngredientSpriteUrl(i.id)),
    ...RECIPES.map((r) => getDishSpriteUrl(r.id)),
    ...TROPHIES.map((t) => getTrophySpriteUrl(t.id)),
  ]);
  return cachedAllCanvasAssetUrls;
}
