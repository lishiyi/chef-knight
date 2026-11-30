import type { BiomeId } from './types';

export type EnemyAiType =
  | 'chase'
  | 'stationary_spawner'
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
  /** 3 progressive enemy tiers per biome (12 total in Phase 3). */
  readonly tierInBiome: 1 | 2 | 3;
  readonly maxHp: number;
  readonly moveSpeed: number;
  readonly contactDamage: number;
  readonly radius: number;
  readonly aiType: EnemyAiType;
  readonly aiParams?: Readonly<Record<string, number>>;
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
 * Phase 1 seed enemy roster:
 * - Biome 1 (Fungal Foyer): full 3 locked enemies (Mushroom HP 20, Tomato HP 40, Spider Eggs).
 * - Biomes 2–4: 1 representative enemy per biome (including locked Carnivorous Plant in Biome 3)
 *   so all 4 biome stage configs pass strict referential integrity; Phase 3 completes all 12.
 */
export const ENEMIES: readonly EnemyDef[] = [
  // --- Biome 1: Fungal Foyer (locked) ---
  {
    id: 'mushroom',
    name: 'Mushroom',
    nameZh: '蘑菇怪',
    biomeId: 'fungal_foyer',
    tierInBiome: 1,
    maxHp: 20, // ~2 hits at base damage 10
    moveSpeed: 72,
    contactDamage: 8,
    radius: 17,
    aiType: 'chase',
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
    moveSpeed: 84,
    contactDamage: 12,
    radius: 20,
    aiType: 'chase',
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
    contactDamage: 10,
    radius: 22,
    aiType: 'stationary_spawner',
    aiParams: { spawnIntervalSec: 4.5, maxChildren: 3 },
    guaranteedDrop: { ingredientId: 'spider_egg', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#cbd5e1', strokeColor: '#475569', icon: '🕸️' },
  },

  // --- Biome 2: Seafood Sewers (主题补全项 · Phase 3 扩充至 3 种) ---
  {
    id: 'sewer_prawn',
    name: 'Sewer Prawn',
    nameZh: '水道巨虾',
    biomeId: 'seafood_sewers',
    tierInBiome: 1,
    maxHp: 85,
    moveSpeed: 98,
    contactDamage: 16,
    radius: 20,
    aiType: 'charger',
    aiParams: { chargeCooldownSec: 3.0, chargeSpeedMult: 2.2 },
    guaranteedDrop: { ingredientId: 'sewer_shrimp', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#ea580c', strokeColor: '#fed7aa', icon: '🦐' },
    isThemeSupplement: true,
  },

  // --- Biome 3: Juicy Jungle (locked Carnivorous Plant; Phase 3 adds 2 more) ---
  {
    id: 'carnivorous_plant',
    name: 'Carnivorous Plant',
    nameZh: '食人花',
    biomeId: 'juicy_jungle',
    tierInBiome: 1,
    maxHp: 140,
    moveSpeed: 40,
    contactDamage: 20,
    radius: 23,
    aiType: 'ranged_spitter',
    aiParams: { fireCooldownSec: 2.4, projectileSpeed: 210, projectileDamage: 14 },
    guaranteedDrop: { ingredientId: 'venus_nectar', minQty: 1, maxQty: 1 },
    visual: { fillColor: '#16a34a', strokeColor: '#bef264', icon: '🪴' },
  },

  // --- Biome 4: Candy Caverns (主题补全项 · Phase 3 扩充至 3 种) ---
  {
    id: 'gummy_knight',
    name: 'Gummy Knight',
    nameZh: '软糖骑士',
    biomeId: 'candy_caverns',
    tierInBiome: 1,
    maxHp: 220,
    moveSpeed: 105,
    contactDamage: 26,
    radius: 22,
    aiType: 'chase',
    guaranteedDrop: { ingredientId: 'sugar_dough', minQty: 1, maxQty: 2 },
    visual: { fillColor: '#ec4899', strokeColor: '#fbcfe8', icon: '🍬' },
    isThemeSupplement: true,
  },
];
