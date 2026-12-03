import type { BiomeId } from './types';

export type EnemyAiType =
  | 'wander'
  | 'chase'
  | 'stationary_spawner'
  | 'snapper'
  | 'ranged_spitter'
  | 'charger';

export interface EnemyDropConfig {
  /** Locked rule: every monster reliably drops its exclusive ingredient. */
  readonly ingredientId: string;
  readonly minQty: number;
  readonly maxQty: number;
}

export type EnemyAnimStyle =
  | 'bounce_fiery'
  | 'sizzle_pulse'
  | 'hover_flap'
  | 'jelly_squash'
  | 'waddle_heavy'
  | 'swim_glide';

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
  // === Biome 1: Fungal Foyer (locked — 100% peaceful starter monsters) ===
  {
    id: 'mushroom',
    name: 'Mushroom',
    nameZh: '蘑菇怪',
    biomeId: 'fungal_foyer',
    tierInBiome: 1,
    maxHp: 20, // ~2 hits at base damage 10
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
    maxHp: 40, // ~4 hits at base damage 10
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
    maxHp: 50,
    moveSpeed: 0,
    contactDamage: 0,
    radius: 22,
    aiType: 'stationary_spawner',
    aiParams: { spawnIntervalSec: 4.5, maxChildren: 3 },
    spawnChildEnemyId: 'mushroom',
    guaranteedDrop: { ingredientId: 'spider_egg', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#cbd5e1', strokeColor: '#475569', icon: '🕸️' },
  },

  // === Biome 2: Seafood Sewers (peaceful seafood creatures; Sewer Stream is the hazard) ===
  {
    id: 'sewer_prawn',
    name: 'Sewer Prawn',
    nameZh: '水道巨虾',
    biomeId: 'seafood_sewers',
    tierInBiome: 1,
    maxHp: 110,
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
    maxHp: 165,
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
    guaranteedDrop: { ingredientId: 'squid_ink', minQty: 1, maxQty: 2 },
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
    maxHp: 290,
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
    maxHp: 380,
    moveSpeed: 42,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 2.4 },
    guaranteedDrop: { ingredientId: 'golden_pineapple', minQty: 1, maxQty: 2 },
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
    maxHp: 520,
    moveSpeed: 62,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'sugar_dough', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ec4899', strokeColor: '#fbcfe8', icon: '🍬' },
    isThemeSupplement: true,
  },
  {
    id: 'marshmallow_puff',
    name: 'Marshmallow Puff',
    nameZh: '棉花糖软怪',
    biomeId: 'candy_caverns',
    tierInBiome: 2,
    maxHp: 640,
    moveSpeed: 54,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.5 },
    guaranteedDrop: { ingredientId: 'frosting_cream', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#f472b6', strokeColor: '#ffffff', icon: '🧁' },
    isThemeSupplement: true,
  },
  {
    id: 'pepperoni_slime',
    name: 'Pepperoni Slime',
    nameZh: '炙烤香肠史莱姆',
    biomeId: 'candy_caverns',
    tierInBiome: 3,
    maxHp: 780,
    moveSpeed: 58,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.44, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'spicy_pepperoni', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#ea580c', strokeColor: '#fde047', icon: '🍕' },
    isThemeSupplement: true,
  },

  // === Biome 5: Sizzling Volcano (1150–1800 HP · cozy wander + opt-in animations) ===
  {
    id: 'chili_imp',
    name: 'Chili Imp',
    nameZh: '赤焰辣椒妖',
    biomeId: 'sizzling_volcano',
    tierInBiome: 1,
    maxHp: 1150,
    moveSpeed: 64,
    contactDamage: 0,
    radius: 20,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 1.4 },
    guaranteedDrop: { ingredientId: 'ghost_chili', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ef4444', strokeColor: '#fde047', icon: '🌶️' },
    anim: { style: 'bounce_fiery' },
  },
  {
    id: 'lava_steak',
    name: 'Lava Sizzle Steak',
    nameZh: '熔岩炙烤牛排怪',
    biomeId: 'sizzling_volcano',
    tierInBiome: 2,
    maxHp: 1450,
    moveSpeed: 44,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 2.3 },
    guaranteedDrop: { ingredientId: 'charred_steak', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#9a3412', strokeColor: '#fb923c', icon: '🥩' },
    anim: { style: 'sizzle_pulse' },
  },
  {
    id: 'ember_dragonet',
    name: 'Ember Dragonet',
    nameZh: '余烬火龙仔',
    biomeId: 'sizzling_volcano',
    tierInBiome: 3,
    maxHp: 1800,
    moveSpeed: 56,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.38, changeDirSec: 1.9 },
    guaranteedDrop: { ingredientId: 'dragon_spice', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#b45309', strokeColor: '#fde047', icon: '🐉' },
    anim: { style: 'hover_flap' },
  },

  // === Biome 6: Frostbite Freezer (2100–3300 HP · cozy wander + opt-in animations) ===
  {
    id: 'ice_cube_slime',
    name: 'Ice Cube Slime',
    nameZh: '方冰块史莱姆',
    biomeId: 'frostbite_freezer',
    tierInBiome: 1,
    maxHp: 2100,
    moveSpeed: 50,
    contactDamage: 0,
    radius: 21,
    aiType: 'wander',
    aiParams: { herdPull: 0.4, changeDirSec: 1.8 },
    guaranteedDrop: { ingredientId: 'glacial_mint', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#38bdf8', strokeColor: '#e0f2fe', icon: '🧊' },
    anim: { style: 'jelly_squash' },
  },
  {
    id: 'snow_cone_yeti',
    name: 'Snow Cone Yeti',
    nameZh: '刨冰雪怪',
    biomeId: 'frostbite_freezer',
    tierInBiome: 2,
    maxHp: 2650,
    moveSpeed: 40,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.35, changeDirSec: 2.5 },
    guaranteedDrop: { ingredientId: 'frozen_berry', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#60a5fa', strokeColor: '#ffffff', icon: '⛄' },
    anim: { style: 'waddle_heavy' },
  },
  {
    id: 'frost_salmon',
    name: 'Arctic Frost Salmon',
    nameZh: '极地冰鲑鱼',
    biomeId: 'frostbite_freezer',
    tierInBiome: 3,
    maxHp: 3300,
    moveSpeed: 62,
    contactDamage: 0,
    radius: 23,
    aiType: 'wander',
    aiParams: { herdPull: 0.36, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'arctic_salmon', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#0ea5e9', strokeColor: '#bae6fd', icon: '🐟' },
    anim: { style: 'swim_glide', facesLeft: true },
  },
];

