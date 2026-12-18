import { HP_PER_CHEF_HAT } from '@/config/constants';
import type { AchievementId, BiomeId } from './types';

export type TrapMechanic =
  | 'none'
  | 'sewer_stream'
  | 'carnivorous_ambush'
  | 'venom_bulb'
  | 'falling_rock'
  | 'lava_geyser'
  | 'ice_spike_zone'
  | 'boiling_wax_drop'
  | 'starfall_beam';

export interface TrapDef {
  readonly id: string;
  readonly name: string;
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
  readonly order: number;
  readonly name: string;
  readonly nameZh: string;
  readonly unlockByClearingBiome?: BiomeId;
  readonly arenaSize: { readonly width: number; readonly height: number };
  /** Optional ratio of room height occupied by top painted wall (defaults to 0.245). */
  readonly walkableMinYRatio?: number;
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
 * Full 6 Biomes × 4 Layers configuration (extensible cleanly up to 10 biomes):
 * 1) Fungal Foyer: peaceful breezy starter zone (no damaging floor traps)
 * 2) Seafood Sewers: wall-mounted periodic Sewer Streams
 * 3) Juicy Jungle: snapping Carnivorous Plants (no bullet-hell floor turrets)
 * 4) Candy Caverns: telegraphed Falling Cavern Rocks / Crystal Boulders
 * 5) Sizzling Volcano: telegraphed Lava Geysers
 * 6) Frostbite Freezer: telegraphed Ice Spike Zones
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
      id: 'none',
      name: 'None (Safe Starter Zone)',
      nameZh: '无（安全新手区）',
      mechanic: 'none',
      intervalSec: 0,
      telegraphSec: 0,
      activeSec: 0,
      damage: 0,
      radius: 0,
      color: '#a855f7',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'mushroom', weight: 100 }],
        baseSpawnIntervalSec: 1.05,
        maxConcurrentEnemies: 16,
        clearKillTarget: 14,
        chestCount: 1,
        greenGemRange: [1, 1],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'mushroom', weight: 55 },
          { enemyId: 'tomato', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.94,
        maxConcurrentEnemies: 20,
        clearKillTarget: 20,
        chestCount: 1,
        greenGemRange: [1, 2],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'mushroom', weight: 35 },
          { enemyId: 'tomato', weight: 35 },
          { enemyId: 'spider_eggs', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.84,
        maxConcurrentEnemies: 24,
        clearKillTarget: 25,
        chestCount: 1,
        greenGemRange: [1, 2],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'mushroom', weight: 30 },
          { enemyId: 'tomato', weight: 35 },
          { enemyId: 'spider_eggs', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.75,
        maxConcurrentEnemies: 28,
        clearKillTarget: 30,
        chestCount: 1,
        greenGemRange: [2, 2],
        scrollDropChance: 0.65,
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
    walkableMinYRatio: 0.255,
    palette: {
      floor: '#16262e',
      floorAlt: '#1b313b',
      wall: '#2c4a57',
      accent: '#38bdf8',
    },
    trap: {
      id: 'sewer_stream',
      name: 'Sewer Geyser Stream',
      nameZh: '下水道喷涌水流',
      mechanic: 'sewer_stream',
      intervalSec: 7.4,
      telegraphSec: 1.25,
      activeSec: 1.05,
      damage: HP_PER_CHEF_HAT,
      radius: 30,
      color: '#06b6d4',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'sewer_prawn', weight: 100 }],
        baseSpawnIntervalSec: 0.9,
        maxConcurrentEnemies: 18,
        clearKillTarget: 22,
        chestCount: 1,
        greenGemRange: [1, 2],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'sewer_prawn', weight: 55 },
          { enemyId: 'clam_snapper', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.78,
        maxConcurrentEnemies: 22,
        clearKillTarget: 29,
        chestCount: 1,
        greenGemRange: [2, 2],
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
        baseSpawnIntervalSec: 0.7,
        maxConcurrentEnemies: 26,
        clearKillTarget: 37,
        chestCount: 2,
        greenGemRange: [2, 2],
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
        baseSpawnIntervalSec: 0.62,
        maxConcurrentEnemies: 31,
        clearKillTarget: 44,
        chestCount: 2,
        greenGemRange: [2, 3],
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
      id: 'venom_bulb',
      name: 'Jungle Venom Bulb',
      nameZh: '丛林毒汁花苞',
      mechanic: 'venom_bulb',
      intervalSec: 5.2,
      telegraphSec: 1.15,
      activeSec: 0.75,
      damage: HP_PER_CHEF_HAT,
      radius: 56,
      color: '#a3e635',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'carnivorous_plant', weight: 100 }],
        baseSpawnIntervalSec: 0.8,
        maxConcurrentEnemies: 24,
        clearKillTarget: 37,
        chestCount: 2,
        greenGemRange: [1, 2],
        scrollDropChance: 0.45,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'carnivorous_plant', weight: 50 },
          { enemyId: 'melon_boar', weight: 50 },
        ],
        baseSpawnIntervalSec: 0.7,
        maxConcurrentEnemies: 28,
        clearKillTarget: 47,
        chestCount: 2,
        greenGemRange: [2, 2],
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
        baseSpawnIntervalSec: 0.62,
        maxConcurrentEnemies: 32,
        clearKillTarget: 58,
        chestCount: 2,
        greenGemRange: [2, 3],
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
        baseSpawnIntervalSec: 0.55,
        maxConcurrentEnemies: 36,
        clearKillTarget: 69,
        chestCount: 3,
        greenGemRange: [2, 3],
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
      id: 'falling_rock',
      name: 'Cavern Falling Rocks',
      nameZh: '洞窟落石',
      mechanic: 'falling_rock',
      intervalSec: 4.8,
      telegraphSec: 1.15,
      activeSec: 0.75,
      damage: HP_PER_CHEF_HAT,
      radius: 58,
      color: '#f472b6',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'gummy_knight', weight: 100 }],
        baseSpawnIntervalSec: 0.72,
        maxConcurrentEnemies: 28,
        clearKillTarget: 53,
        chestCount: 2,
        greenGemRange: [2, 2],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'gummy_knight', weight: 55 },
          { enemyId: 'marshmallow_puff', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.64,
        maxConcurrentEnemies: 32,
        clearKillTarget: 66,
        chestCount: 2,
        greenGemRange: [2, 3],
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
        baseSpawnIntervalSec: 0.56,
        maxConcurrentEnemies: 37,
        clearKillTarget: 79,
        chestCount: 3,
        greenGemRange: [2, 3],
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
        baseSpawnIntervalSec: 0.5,
        maxConcurrentEnemies: 42,
        clearKillTarget: 92,
        chestCount: 3,
        greenGemRange: [2, 3],
        scrollDropChance: 0.75,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'candy_caverns_clear',
  },
  {
    id: 'sizzling_volcano',
    order: 5,
    name: 'Sizzling Volcano',
    nameZh: '炽焰铁板熔炉',
    unlockByClearingBiome: 'candy_caverns',
    arenaSize: { width: 1720, height: 1140 },
    palette: {
      floor: '#261a16',
      floorAlt: '#32211b',
      wall: '#522518',
      accent: '#f97316',
    },
    trap: {
      id: 'lava_geyser',
      name: 'Lava Geyser Vent',
      nameZh: '熔岩喷涌口',
      mechanic: 'lava_geyser',
      intervalSec: 4.8,
      telegraphSec: 1.35,
      activeSec: 1.1,
      damage: HP_PER_CHEF_HAT,
      radius: 68,
      color: '#facc15',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'chili_imp', weight: 100 }],
        baseSpawnIntervalSec: 0.58,
        maxConcurrentEnemies: 32,
        clearKillTarget: 69,
        chestCount: 2,
        greenGemRange: [2, 3],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'chili_imp', weight: 55 },
          { enemyId: 'lava_steak', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.52,
        maxConcurrentEnemies: 36,
        clearKillTarget: 85,
        chestCount: 2,
        greenGemRange: [2, 3],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'chili_imp', weight: 35 },
          { enemyId: 'lava_steak', weight: 35 },
          { enemyId: 'ember_dragonet', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.46,
        maxConcurrentEnemies: 42,
        clearKillTarget: 102,
        chestCount: 3,
        greenGemRange: [3, 4],
        scrollDropChance: 0.6,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'chili_imp', weight: 30 },
          { enemyId: 'lava_steak', weight: 35 },
          { enemyId: 'ember_dragonet', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.41,
        maxConcurrentEnemies: 46,
        clearKillTarget: 120,
        chestCount: 3,
        greenGemRange: [3, 4],
        scrollDropChance: 0.75,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'sizzling_volcano_clear',
  },
  {
    id: 'frostbite_freezer',
    order: 6,
    name: 'Frostbite Freezer',
    nameZh: '霜雪冰窖',
    unlockByClearingBiome: 'sizzling_volcano',
    arenaSize: { width: 1760, height: 1160 },
    palette: {
      floor: '#152232',
      floorAlt: '#1b2c42',
      wall: '#2c4a6b',
      accent: '#38bdf8',
    },
    trap: {
      id: 'ice_spike_zone',
      name: 'Frost Spike Array',
      nameZh: '霜晶地刺阵',
      mechanic: 'ice_spike_zone',
      intervalSec: 4.6,
      telegraphSec: 1.3,
      activeSec: 1.0,
      damage: HP_PER_CHEF_HAT,
      radius: 68,
      color: '#f43f5e',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'ice_cube_slime', weight: 100 }],
        baseSpawnIntervalSec: 0.5,
        maxConcurrentEnemies: 36,
        clearKillTarget: 74,
        chestCount: 2,
        greenGemRange: [2, 3],
        scrollDropChance: 0.5,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'ice_cube_slime', weight: 55 },
          { enemyId: 'snow_cone_yeti', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.44,
        maxConcurrentEnemies: 40,
        clearKillTarget: 91,
        chestCount: 3,
        greenGemRange: [3, 4],
        scrollDropChance: 0.55,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'ice_cube_slime', weight: 35 },
          { enemyId: 'snow_cone_yeti', weight: 35 },
          { enemyId: 'frost_salmon', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.39,
        maxConcurrentEnemies: 45,
        clearKillTarget: 110,
        chestCount: 3,
        greenGemRange: [3, 5],
        scrollDropChance: 0.6,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'ice_cube_slime', weight: 30 },
          { enemyId: 'snow_cone_yeti', weight: 35 },
          { enemyId: 'frost_salmon', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.35,
        maxConcurrentEnemies: 50,
        clearKillTarget: 131,
        chestCount: 3,
        greenGemRange: [4, 5],
        scrollDropChance: 0.75,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'frostbite_freezer_clear',
  },
  {
    id: 'amber_honey_cellar',
    order: 7,
    name: 'Amber Honey Cellar',
    nameZh: '琥珀蜂巢酒窖',
    unlockByClearingBiome: 'frostbite_freezer',
    arenaSize: { width: 1800, height: 1180 },
    walkableMinYRatio: 0.36,
    palette: {
      floor: '#2b1e10',
      floorAlt: '#382714',
      wall: '#5c3c18',
      accent: '#f59e0b',
    },
    trap: {
      id: 'boiling_wax_drop',
      name: 'Boiling Wax Drops',
      nameZh: '滚烫蜂蜡滴落',
      mechanic: 'boiling_wax_drop',
      intervalSec: 4.5,
      telegraphSec: 1.25,
      activeSec: 1.8,
      damage: HP_PER_CHEF_HAT,
      radius: 72,
      color: '#e11d48',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'honey_bee_pup', weight: 100 }],
        baseSpawnIntervalSec: 0.44,
        maxConcurrentEnemies: 38,
        clearKillTarget: 79,
        chestCount: 2,
        greenGemRange: [3, 4],
        scrollDropChance: 0.52,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'honey_bee_pup', weight: 55 },
          { enemyId: 'aged_cheese_wheel', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.39,
        maxConcurrentEnemies: 42,
        clearKillTarget: 97,
        chestCount: 3,
        greenGemRange: [3, 5],
        scrollDropChance: 0.58,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'honey_bee_pup', weight: 35 },
          { enemyId: 'aged_cheese_wheel', weight: 35 },
          { enemyId: 'oak_barrel_mimic', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.35,
        maxConcurrentEnemies: 47,
        clearKillTarget: 116,
        chestCount: 3,
        greenGemRange: [4, 6],
        scrollDropChance: 0.64,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'honey_bee_pup', weight: 30 },
          { enemyId: 'aged_cheese_wheel', weight: 35 },
          { enemyId: 'oak_barrel_mimic', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.31,
        maxConcurrentEnemies: 52,
        clearKillTarget: 138,
        chestCount: 3,
        greenGemRange: [4, 6],
        scrollDropChance: 0.78,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'amber_honey_cellar_clear',
  },
  {
    id: 'starlight_royal_kitchen',
    order: 8,
    name: 'Starlight Royal Kitchen',
    nameZh: '星辉御膳殿',
    unlockByClearingBiome: 'amber_honey_cellar',
    arenaSize: { width: 1840, height: 1200 },
    walkableMinYRatio: 0.38,
    palette: {
      floor: '#1a1535',
      floorAlt: '#221c47',
      wall: '#3b2e73',
      accent: '#c084fc',
    },
    trap: {
      id: 'starfall_beam',
      name: 'Starfall Beam Array',
      nameZh: '星陨流光阵',
      mechanic: 'starfall_beam',
      intervalSec: 4.4,
      telegraphSec: 1.2,
      activeSec: 1.05,
      damage: HP_PER_CHEF_HAT,
      radius: 76,
      color: '#e9d5ff',
    },
    layers: [
      {
        layerIndex: 1,
        spawnPool: [{ enemyId: 'star_puff_sprite', weight: 100 }],
        baseSpawnIntervalSec: 0.37,
        maxConcurrentEnemies: 42,
        clearKillTarget: 80,
        chestCount: 3,
        greenGemRange: [3, 5],
        scrollDropChance: 0.52,
        hasBigChest: false,
      },
      {
        layerIndex: 2,
        spawnPool: [
          { enemyId: 'star_puff_sprite', weight: 55 },
          { enemyId: 'astral_caviar_shell', weight: 45 },
        ],
        baseSpawnIntervalSec: 0.32,
        maxConcurrentEnemies: 46,
        clearKillTarget: 98,
        chestCount: 3,
        greenGemRange: [4, 6],
        scrollDropChance: 0.58,
        hasBigChest: false,
      },
      {
        layerIndex: 3,
        spawnPool: [
          { enemyId: 'star_puff_sprite', weight: 35 },
          { enemyId: 'astral_caviar_shell', weight: 35 },
          { enemyId: 'celestial_phoenix_chick', weight: 30 },
        ],
        baseSpawnIntervalSec: 0.28,
        maxConcurrentEnemies: 50,
        clearKillTarget: 117,
        chestCount: 3,
        greenGemRange: [4, 6],
        scrollDropChance: 0.65,
        hasBigChest: false,
      },
      {
        layerIndex: 4,
        spawnPool: [
          { enemyId: 'star_puff_sprite', weight: 30 },
          { enemyId: 'astral_caviar_shell', weight: 35 },
          { enemyId: 'celestial_phoenix_chick', weight: 35 },
        ],
        baseSpawnIntervalSec: 0.24,
        maxConcurrentEnemies: 56,
        clearKillTarget: 138,
        chestCount: 3,
        greenGemRange: [5, 7],
        scrollDropChance: 0.8,
        hasBigChest: true,
      },
    ],
    clearAchievementId: 'starlight_royal_kitchen_clear',
  },
];
