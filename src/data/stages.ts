import type { AchievementId, BiomeId } from './types';

export type TrapMechanic = 'periodic_zone' | 'moving_hazard' | 'projectile_burst';

export interface TrapDef {
  readonly id: string;
  readonly nameZh: string;
  readonly mechanic: TrapMechanic;
  readonly intervalSec: number;
  readonly telegraphSec: number;
  readonly activeSec: number;
  readonly damage: number;
  readonly radius: number;
  readonly color: string;
}

export interface LayerSpawnEntry {
  readonly enemyId: string;
  readonly weight: number;
}

export interface LayerDef {
  readonly layerIndex: 1 | 2 | 3 | 4;
  readonly spawnPool: readonly LayerSpawnEntry[];
  readonly baseSpawnIntervalSec: number;
  readonly maxConcurrentEnemies: number;
  /** Kill quota to open the descent portal (L1–L3) or spawn the Big Chest (L4). */
  readonly clearKillTarget: number;
  readonly chestCount: number;
  readonly greenGemRange: readonly [number, number];
  /** Chance to spawn an uncollected biome Recipe Scroll (missed scrolls reappear later). */
  readonly scrollDropChance: number;
  readonly hasBigChest: boolean;
}

export interface BiomeDef {
  readonly id: BiomeId;
  readonly order: 1 | 2 | 3 | 4;
  readonly name: string;
  readonly nameZh: string;
  readonly unlockByClearingBiome?: BiomeId;
  readonly arenaSize: { readonly width: number; readonly height: number };
  readonly palette: {
    readonly floor: string;
    readonly floorAlt: string;
    readonly wall: string;
    readonly accent: string;
  };
  readonly trap: TrapDef;
  readonly layers: readonly [LayerDef, LayerDef, LayerDef, LayerDef];
  readonly clearAchievementId: AchievementId;
}

/**
 * Full 4 Biomes × 4 Layers configuration using all 12 progressive enemies and 4 biome traps.
 */
export const BIOMES: readonly BiomeDef[] = [
  {
    id: 'fungal_foyer',
    order: 1,
    name: 'Fungal Foyer',
    nameZh: '菌菇前厅',
    arenaSize: { width: 1440, height: 960 },
    palette: {
      floor: '#2b241f',
      floorAlt: '#332a24',
      wall: '#4d3b2e',
      accent: '#d97757',
    },
    trap: {
      id: 'spore_puff',
      nameZh: '孢子毒雾菌',
      mechanic: 'periodic_zone',
      intervalSec: 5.5,
      telegraphSec: 1.2,
      activeSec: 1.8,
      damage: 10,
      radius: 56,
      color: '#a855f7',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [
          { enemyId: 'mushroom', weight: 80 },
          { enemyId: 'tomato', weight: 20 },
        ],
        baseSpawnIntervalSec: 1.4,
        maxConcurrentEnemies: 14,
        clearKillTarget: 10,
        chestCount: 1,
        greenGemRange: [1, 2],
        scrollDropChance: 0.4,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'mushroom', weight: 55 },
          { enemyId: 'tomato', weight: 45 },
        ],
        baseSpawnIntervalSec: 1.2,
        maxConcurrentEnemies: 18,
        clearKillTarget: 14,
        chestCount: 1,
        greenGemRange: [1, 3],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'mushroom', weight: 35 },
          { enemyId: 'tomato', weight: 45 },
          { enemyId: 'spider_eggs', weight: 20 },
        ],
        baseSpawnIntervalSec: 1.05,
        maxConcurrentEnemies: 22,
        clearKillTarget: 18,
        chestCount: 2,
        greenGemRange: [2, 3],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'mushroom', weight: 25 },
          { enemyId: 'tomato', weight: 45 },
          { enemyId: 'spider_eggs', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.95,
        maxConcurrentEnemies: 26,
        clearKillTarget: 22,
        chestCount: 2,
        greenGemRange: [2, 4],
        scrollDropChance: 0.6,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'fungal_foyer_clear',
  },
  {
    id: 'seafood_sewers',
    order: 2,
    name: 'Seafood Sewers',
    nameZh: '海鲜下水道',
    unlockByClearingBiome: 'fungal_foyer',
    arenaSize: { width: 1520, height: 1020 },
    palette: {
      floor: '#16262e',
      floorAlt: '#1b313b',
      wall: '#2c4a57',
      accent: '#38bdf8',
    },
    trap: {
      id: 'sewer_geyser',
      nameZh: '暗流喷泉',
      mechanic: 'periodic_zone',
      intervalSec: 4.8,
      telegraphSec: 1.0,
      activeSec: 1.5,
      damage: 16,
      radius: 62,
      color: '#06b6d4',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [
          { enemyId: 'sewer_prawn', weight: 70 },
          { enemyId: 'clam_snapper', weight: 30 },
        ],
        baseSpawnIntervalSec: 1.3,
        maxConcurrentEnemies: 16,
        clearKillTarget: 14,
        chestCount: 1,
        greenGemRange: [2, 4],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'sewer_prawn', weight: 45 },
          { enemyId: 'clam_snapper', weight: 40 },
          { enemyId: 'ink_squid', weight: 15 },
        ],
        baseSpawnIntervalSec: 1.15,
        maxConcurrentEnemies: 20,
        clearKillTarget: 18,
        chestCount: 2,
        greenGemRange: [3, 5],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'sewer_prawn', weight: 35 },
          { enemyId: 'clam_snapper', weight: 35 },
          { enemyId: 'ink_squid', weight: 30 },
        ],
        baseSpawnIntervalSec: 1.0,
        maxConcurrentEnemies: 24,
        clearKillTarget: 22,
        chestCount: 2,
        greenGemRange: [3, 6],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'sewer_prawn', weight: 30 },
          { enemyId: 'clam_snapper', weight: 35 },
          { enemyId: 'ink_squid', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.9,
        maxConcurrentEnemies: 28,
        clearKillTarget: 26,
        chestCount: 3,
        greenGemRange: [4, 7],
        scrollDropChance: 0.65,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'seafood_sewers_clear',
  },
  {
    id: 'juicy_jungle',
    order: 3,
    name: 'Juicy Jungle',
    nameZh: '多汁丛林',
    unlockByClearingBiome: 'seafood_sewers',
    arenaSize: { width: 1600, height: 1080 },
    palette: {
      floor: '#1a2e1a',
      floorAlt: '#213821',
      wall: '#365314',
      accent: '#84cc16',
    },
    trap: {
      id: 'thorn_burst',
      nameZh: '荆棘弹射花苞',
      mechanic: 'projectile_burst',
      intervalSec: 4.5,
      telegraphSec: 1.0,
      activeSec: 1.2,
      damage: 20,
      radius: 52,
      color: '#84cc16',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [
          { enemyId: 'carnivorous_plant', weight: 65 },
          { enemyId: 'melon_boar', weight: 35 },
        ],
        baseSpawnIntervalSec: 1.25,
        maxConcurrentEnemies: 18,
        clearKillTarget: 16,
        chestCount: 2,
        greenGemRange: [4, 6],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'carnivorous_plant', weight: 45 },
          { enemyId: 'melon_boar', weight: 40 },
          { enemyId: 'pineapple_golem', weight: 15 },
        ],
        baseSpawnIntervalSec: 1.1,
        maxConcurrentEnemies: 22,
        clearKillTarget: 20,
        chestCount: 2,
        greenGemRange: [5, 8],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'carnivorous_plant', weight: 35 },
          { enemyId: 'melon_boar', weight: 35 },
          { enemyId: 'pineapple_golem', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.95,
        maxConcurrentEnemies: 26,
        clearKillTarget: 24,
        chestCount: 3,
        greenGemRange: [6, 9],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'carnivorous_plant', weight: 30 },
          { enemyId: 'melon_boar', weight: 35 },
          { enemyId: 'pineapple_golem', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.85,
        maxConcurrentEnemies: 30,
        clearKillTarget: 28,
        chestCount: 3,
        greenGemRange: [7, 11],
        scrollDropChance: 0.65,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'juicy_jungle_clear',
  },
  {
    id: 'candy_caverns',
    order: 4,
    name: 'Candy Caverns',
    nameZh: '糖果洞窟',
    unlockByClearingBiome: 'juicy_jungle',
    arenaSize: { width: 1680, height: 1120 },
    palette: {
      floor: '#331b2b',
      floorAlt: '#3f2136',
      wall: '#6b2149',
      accent: '#f472b6',
    },
    trap: {
      id: 'caramel_wave',
      nameZh: '滚烫焦糖浪',
      mechanic: 'moving_hazard',
      intervalSec: 4.2,
      telegraphSec: 0.9,
      activeSec: 1.8,
      damage: 26,
      radius: 68,
      color: '#f59e0b',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [
          { enemyId: 'gummy_knight', weight: 65 },
          { enemyId: 'marshmallow_puff', weight: 35 },
        ],
        baseSpawnIntervalSec: 1.2,
        maxConcurrentEnemies: 20,
        clearKillTarget: 18,
        chestCount: 2,
        greenGemRange: [6, 10],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'gummy_knight', weight: 45 },
          { enemyId: 'marshmallow_puff', weight: 40 },
          { enemyId: 'pepperoni_slime', weight: 15 },
        ],
        baseSpawnIntervalSec: 1.05,
        maxConcurrentEnemies: 24,
        clearKillTarget: 22,
        chestCount: 3,
        greenGemRange: [8, 12],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'gummy_knight', weight: 35 },
          { enemyId: 'marshmallow_puff', weight: 35 },
          { enemyId: 'pepperoni_slime', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.9,
        maxConcurrentEnemies: 28,
        clearKillTarget: 26,
        chestCount: 3,
        greenGemRange: [10, 14],
        scrollDropChance: 0.6,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'gummy_knight', weight: 30 },
          { enemyId: 'marshmallow_puff', weight: 35 },
          { enemyId: 'pepperoni_slime', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.8,
        maxConcurrentEnemies: 32,
        clearKillTarget: 32,
        chestCount: 4,
        greenGemRange: [12, 18],
        scrollDropChance: 0.75,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'its_pizza_time',
  },
];
