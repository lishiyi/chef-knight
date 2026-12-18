import { KITCHEN_ARENA_SIZE, WALL_THICKNESS } from '@/config/constants';
import { BIOMES, BIOMES_BY_ID, type BiomeId, RECIPES } from '@/data';

export type InteractableKind =
  | 'dungeon_portal'
  | 'kitchen_exit'
  | 'cauldron'
  | 'recipe_book'
  | 'serving_counter'
  | 'seasoning_station'
  | 'trophy_cabinet'
  | 'weapon_rack'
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
  /** When false, zone remains in layout for proximity checks (e.g. auto-cook) without claiming interact focus. */
  readonly interactive?: boolean;
}

export type DungeonRoomKind = 'hub' | 'treasure' | 'curio' | 'lair' | 'sanctuary';

export type RoomExitDirection = 'north' | 'south' | 'east' | 'west';

export type RoomWallSlot = 'center' | 'top' | 'bottom';

export interface RoomExitDoor {
  readonly direction: RoomExitDirection;
  readonly wallSlot?: RoomWallSlot;
  readonly targetRoomId: string;
  readonly targetKind: DungeonRoomKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly icon: string;
  readonly labelZh: string;
}

export const OPPOSITE_EXIT_DIRECTION: Readonly<Record<RoomExitDirection, RoomExitDirection>> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

export const ROOM_KIND_META: Readonly<
  Record<
    DungeonRoomKind,
    {
      readonly icon: string;
      readonly name: string;
      readonly nameZh: string;
      readonly accentColor: string;
    }
  >
> = {
  hub: { icon: '⚔️', name: 'Main Hall', nameZh: '主战厅', accentColor: '#f59e0b' },
  treasure: { icon: '🎁', name: 'Treasure Vault', nameZh: '宝藏密室', accentColor: '#facc15' },
  curio: { icon: '✨', name: 'Curio Chamber', nameZh: '奇遇秘境', accentColor: '#38bdf8' },
  lair: { icon: '🥩', name: 'Rare Lair', nameZh: '奇珍巢穴', accentColor: '#fb7185' },
  sanctuary: { icon: '🍲', name: 'Broth Sanctuary', nameZh: '暖汤驿站', accentColor: '#34d399' },
};

export interface SceneLayout {
  readonly sceneId: 'kitchen' | 'dungeon';
  readonly biomeId?: BiomeId;
  readonly roomKind?: DungeonRoomKind;
  readonly roomExits?: readonly RoomExitDoor[];
  readonly titleZh: string;
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  /** Optional playable floor bounds matching painted wall margins. */
  readonly walkableMinX?: number;
  readonly walkableMaxX?: number;
  readonly walkableMinY?: number;
  readonly walkableMaxY?: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly floorColor: string;
  readonly floorAltColor: string;
  readonly wallColor: string;
  readonly accentColor: string;
  readonly obstacles: readonly RectObstacle[];
  readonly interactables: readonly InteractableZone[];
}

/**
 * Official 2.5D front-elevation dungeon kitchen station row (left -> right):
 * Red-Roof Food Cart -> Seasoning Table -> Prep Table -> Campfire Cauldron -> Recipe Book -> Upgrade Bench -> Dungeon Archway.
 * All station bases rest solidly at y = 562 well out onto the flagstone corridor floor (wall-floor seam is at y = 468).
 */
const KITCHEN_OBSTACLES: readonly RectObstacle[] = [
  {
    id: 'station_serving_counter',
    x: 68,
    y: 314,
    width: 274,
    height: 248,
    fillColor: '#713f12',
    strokeColor: '#fde047',
    labelZh: '哥布林售卖餐车',
    icon: '🪙',
    solid: true,
  },
  {
    id: 'station_seasoning',
    x: 378,
    y: 458,
    width: 112,
    height: 104,
    fillColor: '#5c3416',
    strokeColor: '#c084fc',
    labelZh: '秘制调味台',
    icon: '🌶️',
    solid: true,
  },
  {
    id: 'station_trophy_cabinet',
    x: 500,
    y: 404,
    width: 108,
    height: 158,
    fillColor: '#4a2a14',
    strokeColor: '#fbbf24',
    labelZh: '奇珍展示柜',
    icon: '🏆',
    solid: true,
  },
  {
    id: 'station_cauldron',
    x: 622,
    y: 386,
    width: 168,
    height: 176,
    fillColor: '#44403c',
    strokeColor: '#fb923c',
    labelZh: '烹饪大锅',
    icon: '🍲',
    solid: true,
  },
  {
    id: 'station_recipe_book',
    x: 810,
    y: 466,
    width: 92,
    height: 96,
    fillColor: '#4c1d95',
    strokeColor: '#c4b5fd',
    labelZh: '菜谱书',
    icon: '📖',
    solid: true,
  },
  {
    id: 'station_skill_stove',
    x: 924,
    y: 458,
    width: 104,
    height: 104,
    fillColor: '#3f2e2b',
    strokeColor: '#f59e0b',
    labelZh: '技能树工作台',
    icon: '🔥',
    solid: true,
  },
];

const CAULDRON_STATION = KITCHEN_OBSTACLES.find((o) => o.id === 'station_cauldron');

/** World-space anchor at the bottom-center of the kitchen cauldron for UI overlays (e.g. Harvest Rush button). */
export const KITCHEN_CAULDRON_ANCHOR = {
  x: CAULDRON_STATION ? CAULDRON_STATION.x + CAULDRON_STATION.width / 2 : 706,
  bottomY: CAULDRON_STATION ? CAULDRON_STATION.y + CAULDRON_STATION.height : 562,
} as const;

export function getKitchenLayout(
  selectedBiomeId: BiomeId = 'fungal_foyer',
  unlockedBiomeCount: number = 1,
  seasoningUnlocked: boolean = false,
  rushUnlocked: boolean = false,
): SceneLayout {
  const biome = BIOMES_BY_ID.get(selectedBiomeId);
  const biomeLabel = biome ? `${biome.nameZh}（${biome.name}）` : '菌菇前厅（Fungal Foyer）';
  const portalPrompt =
    unlockedBiomeCount > 1
      ? `按 E 或点击选择出征区域（当前：${biome?.nameZh ?? selectedBiomeId}，已解锁 ${unlockedBiomeCount}/${BIOMES.length} 区）`
      : `按 E 或点击进入${biomeLabel}`;

  return {
    sceneId: 'kitchen',
    titleZh: '大厨厨房 · Kitchen Hub',
    width: KITCHEN_ARENA_SIZE.width,
    height: KITCHEN_ARENA_SIZE.height,
    wallThickness: WALL_THICKNESS,
    walkableMinY: 564,
    walkableMaxY: 668,
    spawnX: 540,
    spawnY: 618,
    floorColor: '#342e38',
    floorAltColor: '#3d3642',
    wallColor: '#252126',
    accentColor: '#f59e0b',
    obstacles: KITCHEN_OBSTACLES,
    interactables: [
      {
        id: 'zone_serving_counter',
        kind: 'serving_counter',
        labelZh: '哥布林售卖餐车',
        promptZh: '携带料理靠近餐车自动售卖给哥布林（按 E 或点击上菜）',
        x: 68,
        y: 314,
        width: 274,
        height: 256,
        interactRadius: 92,
        accentColor: '#fde047',
        icon: '🪙',
      },
      {
        id: 'zone_seasoning',
        kind: 'seasoning_station',
        labelZh: seasoningUnlocked ? '秘制调味台' : '秘制调味台（待解锁）',
        promptZh: seasoningUnlocked
          ? '端着料理靠近自动撒紫色香料袋，使料理售价直接 ×2！（按 E 或点击手动撒料）'
          : '在技能树左侧解锁「秘制调味台」，即可消耗香料袋让料理售价 ×2',
        x: 378,
        y: 458,
        width: 112,
        height: 110,
        interactRadius: 88,
        accentColor: '#c084fc',
        icon: '🌶️',
      },
      {
        id: 'zone_trophy_cabinet',
        kind: 'trophy_cabinet',
        labelZh: '奇珍展示柜',
        promptZh: '按 E 或点击陈列柜，欣赏精英与首领稀世藏品及全局小加成',
        x: 500,
        y: 404,
        width: 108,
        height: 164,
        interactRadius: 84,
        accentColor: '#fbbf24',
        icon: '🏆',
      },
      {
        id: 'zone_cauldron',
        kind: 'cauldron',
        labelZh: '旺火大锅',
        promptZh: '按 E 或点击大锅开启旺火或添炭（路过自动烹煮）',
        x: 622,
        y: 386,
        width: 168,
        height: 184,
        interactRadius: 94,
        accentColor: '#fb923c',
        icon: '🔥',
        interactive: rushUnlocked,
      },
      {
        id: 'zone_recipe_book',
        kind: 'recipe_book',
        labelZh: '菜谱书',
        promptZh: `按 E 或点击打开菜谱书切换 ${RECIPES.length} 道料理`,
        x: 810,
        y: 466,
        width: 92,
        height: 102,
        interactRadius: 88,
        accentColor: '#c4b5fd',
        icon: '📖',
      },
      {
        id: 'zone_skill_tree',
        kind: 'skill_tree',
        labelZh: '技能树羊皮卷',
        promptZh: '按 E 或点击展开四向技能树羊皮卷永久强化',
        x: 924,
        y: 458,
        width: 104,
        height: 110,
        interactRadius: 88,
        accentColor: '#f59e0b',
        icon: '🔥',
      },
      {
        id: 'zone_weapon_rack',
        kind: 'weapon_rack',
        labelZh: '大厨兵器架',
        promptZh: '点击墙上兵器架或左侧兵器徽章，自由切换 6 把特色厨具兵器',
        x: 858,
        y: 274,
        width: 168,
        height: 152,
        interactRadius: 68,
        accentColor: '#fbbf24',
        icon: '⚔️',
      },
      {
        id: 'zone_dungeon_portal',
        kind: 'dungeon_portal',
        labelZh: biome ? `出征 · ${biome.nameZh}` : '地牢石门',
        promptZh: portalPrompt,
        x: 1060,
        y: 344,
        width: 154,
        height: 220,
        interactRadius: 96,
        accentColor: biome?.palette.accent ?? '#38bdf8',
        icon: '⚔️',
      },
    ],
  };
}

/**
 * Returns the kitchen arrival coordinate directly in front of the dungeon portal archway
 * for when the chef returns from a dungeon run (either directly or via the result screen).
 */
export function getKitchenDungeonReturnSpawn(layout: SceneLayout): {
  readonly x: number;
  readonly y: number;
} {
  const portal = layout.interactables.find((z) => z.kind === 'dungeon_portal');
  return {
    x: portal ? Math.round(portal.x + portal.width / 2) : layout.spawnX,
    y: layout.spawnY,
  };
}

/**
 * Builds a data-driven dungeon arena layout from src/data/stages.ts.
 * Varies obstacle layout across layers 1–4 so each descent layer offers distinct navigation & kiting geometry.
 */
export function getDungeonLayout(biomeId: BiomeId, layerIndex: 1 | 2 | 3 | 4 = 1): SceneLayout {
  const biome = BIOMES_BY_ID.get(biomeId);
  const width = biome?.arenaSize.width ?? 1440;
  const height = biome?.arenaSize.height ?? 960;
  const palette = biome?.palette ?? {
    floor: '#2b241f',
    floorAlt: '#332a24',
    wall: '#4d3b2e',
    accent: '#d97757',
  };

  // Exact inner cobblestone floor edges measured from hand-painted dungeon rooms:
  // Left/right painted stone walls occupy ~10.5% each side; top wall+torches ~24.5–25.5%; bottom wall ~15%.
  const walkableMinX = Math.round(width * 0.105);
  const walkableMaxX = Math.round(width * 0.895);
  const walkableMinY = Math.round(height * (biome?.walkableMinYRatio ?? 0.245));
  const walkableMaxY = Math.round(height * 0.85);
  const floorWidth = walkableMaxX - walkableMinX;
  const floorHeight = walkableMaxY - walkableMinY;
  const cx = Math.round((walkableMinX + walkableMaxX) / 2);
  const cy = Math.round((walkableMinY + walkableMaxY) / 2);
  const makeObstacle = (id: string, x: number, y: number, w: number, h: number): RectObstacle => ({
    id,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(w),
    height: Math.round(h),
    fillColor: palette.wall,
    strokeColor: palette.accent,
    solid: true,
  });

  const pillars: RectObstacle[] = [];
  const pillarSize = 76;
  const offsetX = Math.round(floorWidth * 0.25);
  const offsetY = Math.round(floorHeight * 0.25);

  if (layerIndex === 1) {
    // Layer 1: Classic 4 corner pillars with wide open center
    pillars.push(
      makeObstacle(
        'pillar_nw',
        cx - offsetX - pillarSize / 2,
        cy - offsetY - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
      makeObstacle(
        'pillar_ne',
        cx + offsetX - pillarSize / 2,
        cy - offsetY - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
      makeObstacle(
        'pillar_sw',
        cx - offsetX - pillarSize / 2,
        cy + offsetY - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
      makeObstacle(
        'pillar_se',
        cx + offsetX - pillarSize / 2,
        cy + offsetY - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
    );
  } else if (layerIndex === 2) {
    // Layer 2: Twin horizontal stone baffles + flanking north cover pillars (keeps spawn & center portal wide open)
    const barW = Math.round(floorWidth * 0.16);
    const barH = 64;
    const flankX = Math.round(floorWidth * 0.22);
    pillars.push(
      makeObstacle('baffle_left', cx - floorWidth * 0.3 - barW / 2, cy - barH / 2, barW, barH),
      makeObstacle('baffle_right', cx + floorWidth * 0.3 - barW / 2, cy - barH / 2, barW, barH),
      makeObstacle(
        'pillar_nw',
        cx - flankX - pillarSize / 2,
        cy + offsetY * 1.05 - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
      makeObstacle(
        'pillar_ne',
        cx + flankX - pillarSize / 2,
        cy + offsetY * 1.05 - pillarSize / 2,
        pillarSize,
        pillarSize,
      ),
    );
  } else if (layerIndex === 3) {
    // Layer 3: Staggered diamond arena with 6 cover stones keeping generous clearance around center portal & spawn
    const s = 64;
    pillars.push(
      makeObstacle('diag_nw', cx - floorWidth * 0.3 - s / 2, cy - floorHeight * 0.26 - s / 2, s, s),
      makeObstacle('diag_ne', cx + floorWidth * 0.3 - s / 2, cy - floorHeight * 0.26 - s / 2, s, s),
      makeObstacle('diag_w', cx - floorWidth * 0.2 - s / 2, cy + floorHeight * 0.05 - s / 2, s, s),
      makeObstacle('diag_e', cx + floorWidth * 0.2 - s / 2, cy - floorHeight * 0.05 - s / 2, s, s),
      makeObstacle('diag_sw', cx - floorWidth * 0.3 - s / 2, cy + floorHeight * 0.27 - s / 2, s, s),
      makeObstacle('diag_se', cx + floorWidth * 0.3 - s / 2, cy + floorHeight * 0.27 - s / 2, s, s),
    );
  } else {
    // Layer 4: Grand octagonal perimeter leaving a spacious central chamber for the Big Chest
    const s = 72;
    const rx = Math.round(floorWidth * 0.33);
    const ry = Math.round(floorHeight * 0.3);
    pillars.push(
      makeObstacle('ring_nw', cx - rx - s / 2, cy - ry - s / 2, s, s),
      makeObstacle('ring_ne', cx + rx - s / 2, cy - ry - s / 2, s, s),
      makeObstacle('ring_sw', cx - rx - s / 2, cy + ry - s / 2, s, s),
      makeObstacle('ring_se', cx + rx - s / 2, cy + ry - s / 2, s, s),
    );
  }

  return {
    sceneId: 'dungeon',
    biomeId,
    roomKind: 'hub',
    roomExits: [],
    titleZh: biome ? `${biome.nameZh} · ${biome.name}` : biomeId,
    width,
    height,
    wallThickness: WALL_THICKNESS,
    walkableMinX,
    walkableMaxX,
    walkableMinY,
    walkableMaxY,
    spawnX: cx,
    spawnY: Math.round(walkableMinY + 96),
    floorColor: palette.floor,
    floorAltColor: palette.floorAlt,
    wallColor: palette.wall,
    accentColor: palette.accent,
    obstacles: pillars,
    interactables: [],
  };
}

/**
 * Builds a doorway hitbox flush with one of the 4 cardinal walkable room walls.
 * Supports vertical dual-door slots ('top' at 0.22 and 'bottom' at 0.78 of walkable height) on West/East walls.
 */
export function buildRoomExitDoor(options: {
  readonly layout: Pick<
    SceneLayout,
    | 'width'
    | 'height'
    | 'wallThickness'
    | 'walkableMinX'
    | 'walkableMaxX'
    | 'walkableMinY'
    | 'walkableMaxY'
  >;
  readonly direction: RoomExitDirection;
  readonly wallSlot?: RoomWallSlot;
  readonly targetRoomId: string;
  readonly targetKind: DungeonRoomKind;
}): RoomExitDoor {
  const { layout, direction, targetRoomId, targetKind } = options;
  const wallSlot: RoomWallSlot = options.wallSlot ?? 'center';
  const minX = layout.walkableMinX ?? layout.wallThickness;
  const maxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
  const minY = layout.walkableMinY ?? layout.wallThickness;
  const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
  const floorHeight = maxY - minY;
  const cx = Math.round((minX + maxX) / 2);
  const cy =
    wallSlot === 'top'
      ? Math.round(minY + floorHeight * 0.22)
      : wallSlot === 'bottom'
        ? Math.round(minY + floorHeight * 0.78)
        : Math.round((minY + maxY) / 2);

  const meta = ROOM_KIND_META[targetKind];
  const icon = targetKind === 'hub' ? '↩️' : meta.icon;
  const labelZh = targetKind === 'hub' ? '返回主厅' : meta.nameZh;

  const doorSpan = 132;
  const doorDepth = 36;
  if (direction === 'north') {
    return {
      direction,
      wallSlot,
      targetRoomId,
      targetKind,
      x: Math.round(cx - doorSpan / 2),
      y: Math.round(minY - 12),
      width: doorSpan,
      height: doorDepth,
      icon,
      labelZh,
    };
  }
  if (direction === 'south') {
    return {
      direction,
      wallSlot,
      targetRoomId,
      targetKind,
      x: Math.round(cx - doorSpan / 2),
      y: Math.round(maxY - doorDepth + 12),
      width: doorSpan,
      height: doorDepth,
      icon,
      labelZh,
    };
  }
  if (direction === 'west') {
    return {
      direction,
      wallSlot,
      targetRoomId,
      targetKind,
      x: Math.round(minX - 12),
      y: Math.round(cy - doorSpan / 2),
      width: doorDepth,
      height: doorSpan,
      icon,
      labelZh,
    };
  }
  return {
    direction,
    wallSlot,
    targetRoomId,
    targetKind,
    x: Math.round(maxX - doorDepth + 12),
    y: Math.round(cy - doorSpan / 2),
    width: doorDepth,
    height: doorSpan,
    icon,
    labelZh,
  };
}

/**
 * Builds a dungeon room layout (either the main hub arena or a compact side chamber)
 * equipped with West/East exit doors (single centered or dual top/bottom slots).
 */
export function getDungeonRoomLayout(options: {
  readonly biomeId: BiomeId;
  readonly layerIndex: 1 | 2 | 3 | 4;
  readonly roomKind: DungeonRoomKind;
  readonly exitSpecs: readonly {
    readonly direction: RoomExitDirection;
    readonly wallSlot?: RoomWallSlot;
    readonly targetRoomId: string;
    readonly targetKind: DungeonRoomKind;
  }[];
}): SceneLayout {
  const { biomeId, layerIndex, roomKind, exitSpecs } = options;
  if (roomKind === 'hub') {
    const base = getDungeonLayout(biomeId, layerIndex);
    const roomExits = exitSpecs.map((spec) => buildRoomExitDoor({ layout: base, ...spec }));
    return {
      ...base,
      roomKind: 'hub',
      roomExits,
    };
  }

  const biome = BIOMES_BY_ID.get(biomeId);
  const width = 1120;
  const height = 780;
  const palette = biome?.palette ?? {
    floor: '#2b241f',
    floorAlt: '#332a24',
    wall: '#4d3b2e',
    accent: '#d97757',
  };
  const walkableMinX = Math.round(width * 0.105);
  const walkableMaxX = Math.round(width * 0.895);
  const walkableMinY = Math.round(height * (biome?.walkableMinYRatio ?? 0.245));
  const walkableMaxY = Math.round(height * 0.85);
  const floorWidth = walkableMaxX - walkableMinX;
  const floorHeight = walkableMaxY - walkableMinY;
  const cx = Math.round((walkableMinX + walkableMaxX) / 2);
  const cy = Math.round((walkableMinY + walkableMaxY) / 2);
  const pSize = 64;
  const ox = Math.round(floorWidth * 0.28);
  const oy = Math.round(floorHeight * 0.25);

  const sanctuarySize = 56;
  const sanctuaryOx = Math.round(floorWidth * 0.34);
  const sanctuaryOy = Math.round(floorHeight * 0.3);

  const obstacles: RectObstacle[] =
    roomKind === 'sanctuary'
      ? [
          {
            id: 'side_pillar_nw',
            x: Math.round(cx - sanctuaryOx - sanctuarySize / 2),
            y: Math.round(cy - sanctuaryOy - sanctuarySize / 2),
            width: sanctuarySize,
            height: sanctuarySize,
            fillColor: palette.wall,
            strokeColor: '#34d399',
            solid: true,
          },
          {
            id: 'side_pillar_ne',
            x: Math.round(cx + sanctuaryOx - sanctuarySize / 2),
            y: Math.round(cy - sanctuaryOy - sanctuarySize / 2),
            width: sanctuarySize,
            height: sanctuarySize,
            fillColor: palette.wall,
            strokeColor: '#34d399',
            solid: true,
          },
          {
            id: 'side_pillar_sw',
            x: Math.round(cx - sanctuaryOx - sanctuarySize / 2),
            y: Math.round(cy + sanctuaryOy - sanctuarySize / 2),
            width: sanctuarySize,
            height: sanctuarySize,
            fillColor: palette.wall,
            strokeColor: '#34d399',
            solid: true,
          },
          {
            id: 'side_pillar_se',
            x: Math.round(cx + sanctuaryOx - sanctuarySize / 2),
            y: Math.round(cy + sanctuaryOy - sanctuarySize / 2),
            width: sanctuarySize,
            height: sanctuarySize,
            fillColor: palette.wall,
            strokeColor: '#34d399',
            solid: true,
          },
        ]
      : roomKind === 'curio'
        ? [
            {
              id: 'side_pillar_nw',
              x: Math.round(cx - ox - pSize / 2),
              y: Math.round(cy - oy - pSize / 2),
              width: pSize,
              height: pSize,
              fillColor: palette.wall,
              strokeColor: palette.accent,
              solid: true,
            },
            {
              id: 'side_pillar_se',
              x: Math.round(cx + ox - pSize / 2),
              y: Math.round(cy + oy - pSize / 2),
              width: pSize,
              height: pSize,
              fillColor: palette.wall,
              strokeColor: palette.accent,
              solid: true,
            },
          ]
        : [
            {
              id: 'side_pillar_ne',
              x: Math.round(cx + ox - pSize / 2),
              y: Math.round(cy - oy - pSize / 2),
              width: pSize,
              height: pSize,
              fillColor: palette.wall,
              strokeColor: palette.accent,
              solid: true,
            },
            {
              id: 'side_pillar_sw',
              x: Math.round(cx - ox - pSize / 2),
              y: Math.round(cy + oy - pSize / 2),
              width: pSize,
              height: pSize,
              fillColor: palette.wall,
              strokeColor: palette.accent,
              solid: true,
            },
          ];

  const meta = ROOM_KIND_META[roomKind];
  const baseSide: SceneLayout = {
    sceneId: 'dungeon',
    biomeId,
    roomKind,
    roomExits: [],
    titleZh: `${biome?.nameZh ?? biomeId} · ${meta.nameZh}`,
    width,
    height,
    wallThickness: WALL_THICKNESS,
    walkableMinX,
    walkableMaxX,
    walkableMinY,
    walkableMaxY,
    spawnX: cx,
    spawnY: cy,
    floorColor: palette.floor,
    floorAltColor: palette.floorAlt,
    wallColor: palette.wall,
    accentColor: meta.accentColor,
    obstacles,
    interactables: [],
  };

  const roomExits = exitSpecs.map((spec) => buildRoomExitDoor({ layout: baseSide, ...spec }));
  return {
    ...baseSide,
    roomExits,
  };
}

/**
 * Computes a safe interior arrival point inside `targetLayout` when entering
 * via an exit pointing in `travelDirection` (e.g., walking through an east exit
 * places the player just inside the west edge of the destination room, aligned
 * with the reciprocal door's vertical slot when `sourceRoomId` is provided).
 */
export function getRoomArrivalPoint(
  targetLayout: SceneLayout,
  travelDirection: RoomExitDirection,
  sourceRoomId?: string,
): { readonly x: number; readonly y: number } {
  const minX = targetLayout.walkableMinX ?? targetLayout.wallThickness;
  const maxX = targetLayout.walkableMaxX ?? targetLayout.width - targetLayout.wallThickness;
  const minY = targetLayout.walkableMinY ?? targetLayout.wallThickness;
  const maxY = targetLayout.walkableMaxY ?? targetLayout.height - targetLayout.wallThickness;
  const cx = Math.round((minX + maxX) / 2);
  const cy = Math.round((minY + maxY) / 2);
  const inset = 64;

  const reciprocalDoor = sourceRoomId
    ? targetLayout.roomExits?.find((door) => door.targetRoomId === sourceRoomId)
    : undefined;
  const doorCx = reciprocalDoor
    ? Math.max(
        minX + 32,
        Math.min(maxX - 32, Math.round(reciprocalDoor.x + reciprocalDoor.width / 2)),
      )
    : cx;
  const doorCy = reciprocalDoor
    ? Math.max(
        minY + 32,
        Math.min(maxY - 32, Math.round(reciprocalDoor.y + reciprocalDoor.height / 2)),
      )
    : cy;

  switch (travelDirection) {
    case 'north':
      return { x: doorCx, y: Math.round(maxY - inset) };
    case 'south':
      return { x: doorCx, y: Math.round(minY + inset) };
    case 'west':
      return { x: Math.round(maxX - inset), y: doorCy };
    case 'east':
      return { x: Math.round(minX + inset), y: doorCy };
  }
}
