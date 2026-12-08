import type { BiomeId } from './types';

export type EnemyAiType =
  | 'wander'
  | 'chase'
  | 'stationary_spawner'
  | 'snapper'
  | 'ranged_spitter'
  | 'charger';

export interface EnemyDropConfig {
  /** Exclusive ingredient dropped by this monster (probabilistic on regular kills, guaranteed on elite/boss bursts). */
  readonly ingredientId: string;
  readonly minQty: number;
  readonly maxQty: number;
  /** Optional per-enemy base drop probability (defaults to BASE_ENEMY_INGREDIENT_DROP_CHANCE). */
  readonly dropChance?: number;
}

export type EnemyAnimStyle =
  | 'bounce_fiery'
  | 'sizzle_pulse'
  | 'hover_flap'
  | 'jelly_squash'
  | 'waddle_heavy'
  | 'swim_glide'
  | 'hover_buzz'
  | 'roll_wobble'
  | 'barrel_hop'
  | 'star_float'
  | 'orb_pulse'
  | 'phoenix_glide';

export interface EnemyDef {
  readonly id: string;
  readonly name: string;
  readonly nameZh: string;
  readonly biomeId: BiomeId;
  /** 3 progressive enemy tiers per biome (18 total across 6 biomes). */
  readonly tierInBiome: 1 | 2 | 3;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly contactDamage: number;
  readonly radius: number;
  readonly aiType: EnemyAiType;
  readonly aiParams?: Readonly<Record<string, number>>;
  /** Optional data-driven child enemy ID for `stationary_spawner` archetypes. */
  readonly spawnChildEnemyId?: string;
  readonly guaranteedDrop: EnemyDropConfig;
  readonly visual: {
    readonly fillColor: string;
    readonly strokeColor: string;
    readonly icon: string;
  };
  /** Optional opt-in procedural animation profile (enabled for Fire & Ice monsters). */
  readonly anim?: {
    readonly style: EnemyAnimStyle;
    readonly facesLeft?: boolean;
  };
  /** Marks themed defaults created for items not explicitly named in public docs. */
  readonly isThemeSupplement?: boolean;
}

/**
 * Full 12 original-scale enemies (3 tiers × 4 Biomes).
 * Original Chef Knight fidelity: monsters are cozy harvestable creatures that wander/herd
 * without dealing contact damage; only Biome 3's Carnivorous Plant snaps with clear telegraphing.
 */
export const ENEMIES: readonly EnemyDef[] = [
  // === Biome 1: Fungal Foyer (locked — breezy peaceful starter monsters) ===
  {
    id: 'mushroom',
    name: 'Mushroom',
    nameZh: '蘑菇怪',
    biomeId: 'fungal_foyer',
    tierInBiome: 1,
    maxHp: 20,
    moveSpeed: 34,
    contactDamage: 0,
    radius: 17,
    aiType: 'wander',
    aiParams: { herdPull: 0.45, changeDirSec: 2.2 },
    guaranteedDrop: { ingredientId: 'mushroom', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#c26a4a', strokeColor: '#fde68a', icon: '🍄' },
  },
  {
    id: 'tomato',
    name: 'Tomato',
    nameZh: '番茄怪',
    biomeId: 'fungal_foyer',
    tierInBiome: 2,
    maxHp: 34,
    moveSpeed: 38,
    contactDamage: 0,
    radius: 20,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 2.0 },
    guaranteedDrop: { ingredientId: 'tomato', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#dc2626', strokeColor: '#fca5a5', icon: '🍅' },
  },
  {
    id: 'spider_eggs',
    name: 'Spider Eggs',
    nameZh: '蜘蛛卵囊',
    biomeId: 'fungal_foyer',
    tierInBiome: 3,
    maxHp: 42,
    moveSpeed: 40,
    contactDamage: 0,
    radius: 22,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.9 },
    guaranteedDrop: { ingredientId: 'spider_egg', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#cbd5e1', strokeColor: '#475569', icon: '🕸️' },
  },

  // === Biome 2: Seafood Sewers (peaceful seafood creatures; Sewer Stream is the hazard) ===
  {
    id: 'sewer_prawn',
    name: 'Sewer Prawn',
    nameZh: '水道巨虾',
    biomeId: 'seafood_sewers',
    tierInBiome: 1,
    maxHp: 85,
    moveSpeed: 52,
    contactDamage: 0,
    radius: 19,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 1.8 },
    guaranteedDrop: { ingredientId: 'sewer_shrimp', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ea580c', strokeColor: '#fed7aa', icon: '🦐' },
    isThemeSupplement: true,
  },
  {
    id: 'clam_snapper',
    name: 'Clam Snapper',
    nameZh: '铁壳蛤蜊',
    biomeId: 'seafood_sewers',
    tierInBiome: 2,
    maxHp: 120,
    moveSpeed: 36,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.32, changeDirSec: 2.6 },
    guaranteedDrop: { ingredientId: 'pearl_clam', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#0284c7', strokeColor: '#bae6fd', icon: '🦪' },
    isThemeSupplement: true,
  },
  {
    id: 'ink_squid',
    name: 'Ink Squid',
    nameZh: '墨汁乌贼',
    biomeId: 'seafood_sewers',
    tierInBiome: 3,
    maxHp: 145,
    moveSpeed: 58,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.34, changeDirSec: 1.4 },
    guaranteedDrop: { ingredientId: 'squid_ink', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#4338ca', strokeColor: '#c7d2fe', icon: '🦑' },
    isThemeSupplement: true,
  },

  // === Biome 3: Juicy Jungle (locked snapping Carnivorous Plant + peaceful fruit creatures) ===
  {
    id: 'carnivorous_plant',
    name: 'Carnivorous Plant',
    nameZh: '食人花',
    biomeId: 'juicy_jungle',
    tierInBiome: 1,
    maxHp: 220,
    moveSpeed: 0,
    contactDamage: 0,
    radius: 22,
    aiType: 'snapper',
    aiParams: { snapRange: 84, telegraphSec: 0.85, cooldownSec: 2.5, snapDamage: 25 },
    guaranteedDrop: { ingredientId: 'venus_nectar', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#16a34a', strokeColor: '#bef264', icon: '🪴' },
  },
  {
    id: 'melon_boar',
    name: 'Melon Boar',
    nameZh: '西瓜野猪',
    biomeId: 'juicy_jungle',
    tierInBiome: 2,
    maxHp: 285,
    moveSpeed: 64,
    contactDamage: 0,
    radius: 22,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'jungle_melon', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#e11d48', strokeColor: '#86efac', icon: '🍉' },
    isThemeSupplement: true,
  },
  {
    id: 'pineapple_golem',
    name: 'Pineapple Golem',
    nameZh: '菠萝巨像',
    biomeId: 'juicy_jungle',
    tierInBiome: 3,
    maxHp: 345,
    moveSpeed: 42,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 2.4 },
    guaranteedDrop: { ingredientId: 'golden_pineapple', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ca8a04', strokeColor: '#fef08a', icon: '🍍' },
    isThemeSupplement: true,
  },

  // === Biome 4: Candy Caverns (peaceful dessert creatures; Falling Cavern Rocks are the hazard) ===
  {
    id: 'gummy_knight',
    name: 'Gummy Knight',
    nameZh: '软糖骑士',
    biomeId: 'candy_caverns',
    tierInBiome: 1,
    maxHp: 480,
    moveSpeed: 62,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'sugar_dough', minQty: 1, maxQty: 1, dropChance: 0.28 },
    visual: { fillColor: '#ec4899', strokeColor: '#fbcfe8', icon: '🍬' },
    isThemeSupplement: true,
  },
  {
    id: 'marshmallow_puff',
    name: 'Marshmallow Puff',
    nameZh: '棉花糖软怪',
    biomeId: 'candy_caverns',
    tierInBiome: 2,
    maxHp: 610,
    moveSpeed: 54,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'frosting_cream', minQty: 1, maxQty: 1, dropChance: 0.28 },
    visual: { fillColor: '#f472b6', strokeColor: '#ffffff', icon: '🧁' },
    isThemeSupplement: true,
  },
  {
    id: 'pepperoni_slime',
    name: 'Pepperoni Slime',
    nameZh: '炙烤香肠史莱姆',
    biomeId: 'candy_caverns',
    tierInBiome: 3,
    maxHp: 740,
    moveSpeed: 58,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.44, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'spicy_pepperoni', minQty: 1, maxQty: 1, dropChance: 0.28 },
    visual: { fillColor: '#ea580c', strokeColor: '#fde047', icon: '🍕' },
    isThemeSupplement: true,
  },

  // === Biome 5: Sizzling Volcano (1060–1610 HP · cozy wander + opt-in animations) ===
  {
    id: 'chili_imp',
    name: 'Chili Imp',
    nameZh: '赤焰辣椒妖',
    biomeId: 'sizzling_volcano',
    tierInBiome: 1,
    maxHp: 1060,
    moveSpeed: 64,
    contactDamage: 0,
    radius: 20,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 1.4 },
    guaranteedDrop: { ingredientId: 'ghost_chili', minQty: 1, maxQty: 1, dropChance: 0.15 },
    visual: { fillColor: '#ef4444', strokeColor: '#fde047', icon: '🌶️' },
    anim: { style: 'bounce_fiery' },
  },
  {
    id: 'lava_steak',
    name: 'Lava Sizzle Steak',
    nameZh: '熔岩炙烤牛排怪',
    biomeId: 'sizzling_volcano',
    tierInBiome: 2,
    maxHp: 1330,
    moveSpeed: 44,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 2.3 },
    guaranteedDrop: { ingredientId: 'charred_steak', minQty: 1, maxQty: 1, dropChance: 0.15 },
    visual: { fillColor: '#9a3412', strokeColor: '#fb923c', icon: '🥩' },
    anim: { style: 'sizzle_pulse' },
  },
  {
    id: 'ember_dragonet',
    name: 'Ember Dragonet',
    nameZh: '余烬火龙仔',
    biomeId: 'sizzling_volcano',
    tierInBiome: 3,
    maxHp: 1610,
    moveSpeed: 56,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.9 },
    guaranteedDrop: { ingredientId: 'dragon_spice', minQty: 1, maxQty: 1, dropChance: 0.15 },
    visual: { fillColor: '#b45309', strokeColor: '#fde047', icon: '🐉' },
    anim: { style: 'hover_flap' },
  },

  // === Biome 6: Frostbite Freezer (2180–3280 HP · cozy wander + opt-in animations) ===
  {
    id: 'ice_cube_slime',
    name: 'Ice Cube Slime',
    nameZh: '方冰块史莱姆',
    biomeId: 'frostbite_freezer',
    tierInBiome: 1,
    maxHp: 2180,
    moveSpeed: 50,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.8 },
    guaranteedDrop: { ingredientId: 'glacial_mint', minQty: 1, maxQty: 1, dropChance: 0.11 },
    visual: { fillColor: '#38bdf8', strokeColor: '#e0f2fe', icon: '🧊' },
    anim: { style: 'jelly_squash' },
  },
  {
    id: 'snow_cone_yeti',
    name: 'Snow Cone Yeti',
    nameZh: '刨冰雪怪',
    biomeId: 'frostbite_freezer',
    tierInBiome: 2,
    maxHp: 2700,
    moveSpeed: 40,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.35, changeDirSec: 2.5 },
    guaranteedDrop: { ingredientId: 'frozen_berry', minQty: 1, maxQty: 1, dropChance: 0.11 },
    visual: { fillColor: '#60a5fa', strokeColor: '#ffffff', icon: '⛄' },
    anim: { style: 'waddle_heavy' },
  },
  {
    id: 'frost_salmon',
    name: 'Arctic Frost Salmon',
    nameZh: '极地冰鲑鱼',
    biomeId: 'frostbite_freezer',
    tierInBiome: 3,
    maxHp: 3280,
    moveSpeed: 62,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'arctic_salmon', minQty: 1, maxQty: 1, dropChance: 0.11 },
    visual: { fillColor: '#0ea5e9', strokeColor: '#bae6fd', icon: '🐟' },
    anim: { style: 'swim_glide', facesLeft: true },
  },

  // === Biome 7: Amber Honey Cellar (3850–5700 HP · cozy wander + opt-in animations) ===
  {
    id: 'honey_bee_pup',
    name: 'Honey Bee Pup',
    nameZh: '蜜蜡蜂宝',
    biomeId: 'amber_honey_cellar',
    tierInBiome: 1,
    maxHp: 3850,
    moveSpeed: 58,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'golden_honey', minQty: 1, maxQty: 1, dropChance: 0.09 },
    visual: { fillColor: '#f59e0b', strokeColor: '#fef08a', icon: '🐝' },
    anim: { style: 'hover_buzz' },
  },
  {
    id: 'aged_cheese_wheel',
    name: 'Aged Truffle Cheese Wheel',
    nameZh: '陈酿芝士怪',
    biomeId: 'amber_honey_cellar',
    tierInBiome: 2,
    maxHp: 4750,
    moveSpeed: 46,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 2.1 },
    guaranteedDrop: { ingredientId: 'truffle_cheese', minQty: 1, maxQty: 1, dropChance: 0.09 },
    visual: { fillColor: '#eab308', strokeColor: '#fde68a', icon: '🧀' },
    anim: { style: 'roll_wobble' },
  },
  {
    id: 'oak_barrel_mimic',
    name: 'Oak Barrel Mimic',
    nameZh: '橡木酒桶精',
    biomeId: 'amber_honey_cellar',
    tierInBiome: 3,
    maxHp: 5700,
    moveSpeed: 44,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 2.3 },
    guaranteedDrop: { ingredientId: 'amber_vintage', minQty: 1, maxQty: 1, dropChance: 0.09 },
    visual: { fillColor: '#b45309', strokeColor: '#fcd34d', icon: '🛢️' },
    anim: { style: 'barrel_hop' },
  },

  // === Biome 8: Starlight Royal Kitchen (6250–9050 HP · cozy wander + opt-in animations) ===
  {
    id: 'star_puff_sprite',
    name: 'Stardust Puff Sprite',
    nameZh: '星尘泡芙灵',
    biomeId: 'starlight_royal_kitchen',
    tierInBiome: 1,
    maxHp: 6250,
    moveSpeed: 56,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.6 },
    guaranteedDrop: { ingredientId: 'stardust_sugar', minQty: 1, maxQty: 1, dropChance: 0.06 },
    visual: { fillColor: '#c084fc', strokeColor: '#fef08a', icon: '🌟' },
    anim: { style: 'star_float' },
  },
  {
    id: 'astral_caviar_shell',
    name: 'Astral Caviar Shell',
    nameZh: '银河鱼子蚌',
    biomeId: 'starlight_royal_kitchen',
    tierInBiome: 2,
    maxHp: 7650,
    moveSpeed: 42,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.35, changeDirSec: 2.2 },
    guaranteedDrop: { ingredientId: 'astral_caviar', minQty: 1, maxQty: 1, dropChance: 0.06 },
    visual: { fillColor: '#6366f1', strokeColor: '#c7d2fe', icon: '🦪' },
    anim: { style: 'orb_pulse' },
  },
  {
    id: 'celestial_phoenix_chick',
    name: 'Celestial Phoenix Chick',
    nameZh: '煌金琉璃凤雏',
    biomeId: 'starlight_royal_kitchen',
    tierInBiome: 3,
    maxHp: 9050,
    moveSpeed: 60,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'moonlight_egg', minQty: 1, maxQty: 1, dropChance: 0.06 },
    visual: { fillColor: '#7c3aed', strokeColor: '#fde047', icon: '🦚' },
    anim: { style: 'phoenix_glide' },
  },
];
