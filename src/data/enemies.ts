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

export interface EnemyDef {
  readonly id: string;
  readonly name: string;
  readonly nameZh: string;
  readonly biomeId: BiomeId;
  /** 3 progressive enemy tiers per biome (12 total). */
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

  // === Biome 2: Seafood Sewers (peaceful seafood creatures; Sewer Geyser is the hazard) ===
  {
    id: 'sewer_prawn',
    name: 'Sewer Prawn',
    nameZh: '水道巨虾',
    biomeId: 'seafood_sewers',
    tierInBiome: 1,
    maxHp: 75,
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
    maxHp: 115,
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
    maxHp: 95,
    moveSpeed: 48,
    contactDamage: 0,
    radius: 21,
    aiType: 'ranged_spitter',
    aiParams: { fireCooldownSec: 3.1, projectileSpeed: 175, projectileDamage: 8 },
    guaranteedDrop: { ingredientId: 'squid_ink', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#4338ca', strokeColor: '#c7d2fe', icon: '🦑' },
    isThemeSupplement: true,
  },

  // === Biome 3: Juicy Jungle (locked snapping Carnivorous Plant + dynamic fruit creatures) ===
  {
    id: 'carnivorous_plant',
    name: 'Carnivorous Plant',
    nameZh: '食人花',
    biomeId: 'juicy_jungle',
    tierInBiome: 1,
    maxHp: 135,
    moveSpeed: 0,
    contactDamage: 0,
    radius: 22,
    aiType: 'snapper',
    aiParams: { snapRange: 84, telegraphSec: 0.65, cooldownSec: 2.4, snapDamage: 12 },
    guaranteedDrop: { ingredientId: 'venus_nectar', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#16a34a', strokeColor: '#bef264', icon: '🪴' },
  },
  {
    id: 'melon_boar',
    name: 'Melon Boar',
    nameZh: '西瓜野猪',
    biomeId: 'juicy_jungle',
    tierInBiome: 2,
    maxHp: 165,
    moveSpeed: 56,
    contactDamage: 0,
    radius: 22,
    aiType: 'charger',
    aiParams: {
      chargeCooldownSec: 3.2,
      telegraphSec: 0.55,
      dashDurationSec: 0.35,
      chargeSpeedMult: 2.2,
    },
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
    maxHp: 210,
    moveSpeed: 40,
    contactDamage: 0,
    radius: 25,
    aiType: 'wander',
    aiParams: { herdPull: 0.42, changeDirSec: 2.4 },
    guaranteedDrop: { ingredientId: 'golden_pineapple', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#ca8a04', strokeColor: '#fef08a', icon: '🍍' },
    isThemeSupplement: true,
  },

  // === Biome 4: Candy Caverns (light bullet-hell dessert creatures + Caramel Wave) ===
  {
    id: 'gummy_knight',
    name: 'Gummy Knight',
    nameZh: '软糖骑士',
    biomeId: 'candy_caverns',
    tierInBiome: 1,
    maxHp: 215,
    moveSpeed: 54,
    contactDamage: 0,
    radius: 21,
    aiType: 'charger',
    aiParams: {
      chargeCooldownSec: 3.0,
      telegraphSec: 0.5,
      dashDurationSec: 0.36,
      chargeSpeedMult: 2.25,
    },
    guaranteedDrop: { ingredientId: 'sugar_dough', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ec4899', strokeColor: '#fbcfe8', icon: '🍬' },
    isThemeSupplement: true,
  },
  {
    id: 'marshmallow_puff',
    name: 'Marshmallow Puff',
    nameZh: '棉花糖炮手',
    biomeId: 'candy_caverns',
    tierInBiome: 2,
    maxHp: 235,
    moveSpeed: 46,
    contactDamage: 0,
    radius: 23,
    aiType: 'ranged_spitter',
    aiParams: { fireCooldownSec: 2.5, projectileSpeed: 195, projectileDamage: 12 },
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
    maxHp: 280,
    moveSpeed: 56,
    contactDamage: 0,
    radius: 24,
    aiType: 'wander',
    aiParams: { herdPull: 0.44, changeDirSec: 1.7 },
    guaranteedDrop: { ingredientId: 'spicy_pepperoni', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#ea580c', strokeColor: '#fde047', icon: '🍕' },
    isThemeSupplement: true,
  },
];

