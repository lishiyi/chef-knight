import { KITCHEN_ARENA_SIZE, WALL_THICKNESS } from '@/config/constants';
import { BIOMES_BY_ID, type BiomeId } from '@/data';

export type InteractableKind =
  | 'dungeon_portal'
  | 'kitchen_exit'
  | 'cauldron'
  | 'recipe_book'
  | 'serving_counter'
  | 'seasoning_station'
  | 'skill_tree'
  | 'quest_board';

export interface RectObstacle {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fillColor: string;
  readonly strokeColor: string;
  readonly labelZh?: string;
  readonly icon?: string;
  readonly solid: boolean;
}

export interface InteractableZone {
  readonly id: string;
  readonly kind: InteractableKind;
  readonly labelZh: string;
  readonly promptZh: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly interactRadius: number;
  readonly accentColor: string;
  readonly icon: string;
}

export interface SceneLayout {
  readonly sceneId: 'kitchen' | 'dungeon';
  readonly biomeId?: BiomeId;
  readonly titleZh: string;
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly floorColor: string;
  readonly floorAltColor: string;
  readonly wallColor: string;
  readonly accentColor: string;
  readonly obstacles: readonly RectObstacle[];
  readonly interactables: readonly InteractableZone[];
}

const KITCHEN_OBSTACLES: readonly RectObstacle[] = [
  {
    id: 'station_cauldron',
    x: 240,
    y: 280,
    width: 112,
    height: 112,
    fillColor: '#44403c',
    strokeColor: '#fb923c',
    labelZh: '烹饪大锅',
    icon: '🍲',
    solid: true,
  },
  {
    id: 'station_recipe_book',
    x: 376,
    y: 304,
    width: 68,
    height: 68,
    fillColor: '#4c1d95',
    strokeColor: '#c4b5fd',
    labelZh: '菜谱书',
    icon: '📖',
    solid: true,
  },
  {
    id: 'station_serving_counter',
    x: 880,
    y: 260,
    width: 190,
    height: 84,
    fillColor: '#713f12',
    strokeColor: '#fde047',
    labelZh: '哥布林售卖柜台',
    icon: '🪙',
    solid: true,
  },
  {
    id: 'station_skill_stove',
    x: 230,
    y: 510,
    width: 124,
    height: 92,
    fillColor: '#3f2e2b',
    strokeColor: '#f43f5e',
    labelZh: '四向炉灶技能树',
    icon: '🔥',
    solid: true,
  },
  {
    id: 'station_seasoning',
    x: 590,
    y: 514,
    width: 100,
    height: 84,
    fillColor: '#5c3416',
    strokeColor: '#fbbf24',
    labelZh: '秘制调味台',
    icon: '🌶️',
    solid: true,
  },
  {
    id: 'station_quest_board',
    x: 916,
    y: 510,
    width: 132,
    height: 92,
    fillColor: '#3b2429',
    strokeColor: '#fb7185',
    labelZh: '红宝石任务板',
    icon: '📜',
    solid: true,
  },
];

export function getKitchenLayout(
  selectedBiomeId: BiomeId = 'fungal_foyer',
  unlockedBiomeCount: number = 1,
  seasoningUnlocked: boolean = false,
): SceneLayout {
  const biome = BIOMES_BY_ID.get(selectedBiomeId);
  const biomeLabel = biome ? `${biome.nameZh}（${biome.name}）` : '菌菇前厅（Fungal Foyer）';
  const portalPrompt =
    unlockedBiomeCount > 1
      ? `按 E 或点击选择出征区域（当前：${biome?.nameZh ?? selectedBiomeId}，已解锁 ${unlockedBiomeCount}/4 区）`
      : `按 E 或点击进入${biomeLabel}`;

  return {
    sceneId: 'kitchen',
    titleZh: '大厨厨房 · Kitchen Hub',
    width: KITCHEN_ARENA_SIZE.width,
    height: KITCHEN_ARENA_SIZE.height,
    wallThickness: WALL_THICKNESS,
    spawnX: KITCHEN_ARENA_SIZE.width / 2,
    spawnY: 420,
    floorColor: '#2c221b',
    floorAltColor: '#342820',
    wallColor: '#523b2c',
    accentColor: '#f59e0b',
    obstacles: KITCHEN_OBSTACLES,
    interactables: [
      {
        id: 'zone_dungeon_portal',
        kind: 'dungeon_portal',
        labelZh: biome ? `出征 · ${biome.nameZh}` : '地牢入口',
        promptZh: portalPrompt,
        x: KITCHEN_ARENA_SIZE.width / 2 - 96,
        y: WALL_THICKNESS + 4,
        width: 192,
        height: 64,
        interactRadius: 56,
        accentColor: biome?.palette.accent ?? '#38bdf8',
        icon: '⚔️',
      },
      {
        id: 'zone_cauldron',
        kind: 'cauldron',
        labelZh: '烹饪大锅',
        promptZh: '靠近自动投料烹煮（按 E 或点击手动开煮）',
        x: 240,
        y: 280,
        width: 112,
        height: 112,
        interactRadius: 56,
        accentColor: '#fb923c',
        icon: '🍲',
      },
      {
        id: 'zone_recipe_book',
        kind: 'recipe_book',
        labelZh: '菜谱书',
        promptZh: '按 E 或点击打开菜谱书切换 16 道料理',
        x: 376,
        y: 304,
        width: 68,
        height: 68,
        interactRadius: 46,
        accentColor: '#c4b5fd',
        icon: '📖',
      },
      {
        id: 'zone_serving_counter',
        kind: 'serving_counter',
        labelZh: '哥布林售卖柜台',
        promptZh: '携带料理靠近自动售卖给哥布林（按 E 或点击上菜）',
        x: 880,
        y: 260,
        width: 190,
        height: 84,
        interactRadius: 62,
        accentColor: '#fde047',
        icon: '🪙',
      },
      {
        id: 'zone_skill_tree',
        kind: 'skill_tree',
        labelZh: '四向炉灶技能树',
        promptZh: '按 E 或点击打开四向炉灶技能树永久强化',
        x: 230,
        y: 510,
        width: 124,
        height: 92,
        interactRadius: 52,
        accentColor: '#f59e0b',
        icon: '🔥',
      },
      {
        id: 'zone_seasoning',
        kind: 'seasoning_station',
        labelZh: seasoningUnlocked ? '秘制调味台' : '秘制调味台（待解锁）',
        promptZh: seasoningUnlocked
          ? '端着料理靠近自动撒香料袋，使料理售价直接 ×3！（按 E 或点击手动撒料）'
          : '在四向炉灶技能树左侧解锁「秘制调味台」，即可消耗香料袋让料理售价 ×3',
        x: 590,
        y: 514,
        width: 100,
        height: 84,
        interactRadius: 56,
        accentColor: '#fbbf24',
        icon: '🌶️',
      },
      {
        id: 'zone_quest_board',
        kind: 'quest_board',
        labelZh: '红宝石任务板',
        promptZh: '按 E 或点击打开可刷新任务面板领取红宝石',
        x: 916,
        y: 510,
        width: 132,
        height: 92,
        interactRadius: 52,
        accentColor: '#fb7185',
        icon: '📜',
      },
    ],
  };
}

/**
 * Builds a data-driven dungeon arena layout from src/data/stages.ts.
 * Includes symmetric stone pillars for verifying circle-vs-AABB sliding collision.
 */
export function getDungeonLayout(biomeId: BiomeId): SceneLayout {
  const biome = BIOMES_BY_ID.get(biomeId);
  const width = biome?.arenaSize.width ?? 1440;
  const height = biome?.arenaSize.height ?? 960;
  const palette = biome?.palette ?? {
    floor: '#2b241f',
    floorAlt: '#332a24',
    wall: '#4d3b2e',
    accent: '#d97757',
  };

  const cx = width / 2;
  const cy = height / 2;
  const pillarSize = 76;
  const offsetX = Math.round(width * 0.22);
  const offsetY = Math.round(height * 0.2);

  const pillars: RectObstacle[] = [
    {
      id: 'pillar_nw',
      x: cx - offsetX - pillarSize / 2,
      y: cy - offsetY - pillarSize / 2,
      width: pillarSize,
      height: pillarSize,
      fillColor: palette.wall,
      strokeColor: palette.accent,
      solid: true,
    },
    {
      id: 'pillar_ne',
      x: cx + offsetX - pillarSize / 2,
      y: cy - offsetY - pillarSize / 2,
      width: pillarSize,
      height: pillarSize,
      fillColor: palette.wall,
      strokeColor: palette.accent,
      solid: true,
    },
    {
      id: 'pillar_sw',
      x: cx - offsetX - pillarSize / 2,
      y: cy + offsetY - pillarSize / 2,
      width: pillarSize,
      height: pillarSize,
      fillColor: palette.wall,
      strokeColor: palette.accent,
      solid: true,
    },
    {
      id: 'pillar_se',
      x: cx + offsetX - pillarSize / 2,
      y: cy + offsetY - pillarSize / 2,
      width: pillarSize,
      height: pillarSize,
      fillColor: palette.wall,
      strokeColor: palette.accent,
      solid: true,
    },
  ];

  return {
    sceneId: 'dungeon',
    biomeId,
    titleZh: biome ? `${biome.nameZh} · ${biome.name}` : biomeId,
    width,
    height,
    wallThickness: WALL_THICKNESS,
    spawnX: cx,
    spawnY: WALL_THICKNESS + 115,
    floorColor: palette.floor,
    floorAltColor: palette.floorAlt,
    wallColor: palette.wall,
    accentColor: palette.accent,
    obstacles: pillars,
    interactables: [
      {
        id: 'zone_kitchen_exit',
        kind: 'kitchen_exit',
        labelZh: '撤离入口',
        promptZh: '按 E 或点击返回厨房',
        x: cx - 76,
        y: WALL_THICKNESS + 4,
        width: 152,
        height: 54,
        interactRadius: 52,
        accentColor: '#fbbf24',
        icon: '🚪',
      },
    ],
  };
}
