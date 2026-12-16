import {
  BASE_LAYER_FLOOR_SPICE_CHANCE,
  BIG_CHEST_BASE_HP,
  ELITE_ENEMY_CONFIG,
  EMBER_CHARCOAL_CONFIG,
} from '@/config/constants';
import {
  BIOME_BOSS_BY_BIOME,
  BIOMES_BY_ID,
  type BiomeId,
  DUNGEON_DIFFICULTY_CONFIG,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  type LayerSpawnEntry,
  RECIPES,
} from '@/data';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  DungeonCurioKind,
  EnemyEntity,
  LayerPortalEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from '@/game/core/DungeonEntities';
import { TREASURE_ROOM_SPICE_CHANCE } from '@/game/core/EngineTypes';
import type { EventBus } from '@/game/core/EventBus';
import type { SceneLayout } from '@/game/core/SceneLayout';
import { distancePointToRect } from './MovementSystem';
import type { IGameSystem } from './types';

const SAFE_PLAYER_SPAWN_DIST_PX = 220;
const SAFE_OBJECT_PLAYER_DIST_PX = 160;
const INITIAL_WAVE_COUNT = 8;

export const DUNGEON_CURIO_KINDS: readonly DungeonCurioKind[] = [
  'ingredient_pot',
  'time_hourglass',
  'spice_barrel',
  'healing_soup_pot',
  'magnet_brazier',
  'chili_jar',
  'charcoal_kiln',
];

/** Progressive per-layer curio spawn chance: L1 15%, L2 20%, L3 25%, L4 30% (max 1 per layer). */
export function getLayerCurioSpawnChance(layerIndex: 1 | 2 | 3 | 4): number {
  switch (layerIndex) {
    case 1:
      return 0.15;
    case 2:
      return 0.2;
    case 3:
      return 0.25;
    case 4:
      return 0.3;
  }
}

/**
 * Data-driven dungeon spawner for enemies (including Golden Elite Ingredient Monsters),
 * destructible Green Gem chests, independent Seasoning Bag pickups, Recipe Scrolls,
 * biome-specific traps, descent portals, and Layer 4 Big Chests.
 */
export class SpawnSystem implements IGameSystem {
  readonly name = 'SpawnSystem';

  private spawnTimerSec = 0;
  private initialWaveSpawned = false;
  private entitySeq = 0;
  private elitesSpawnedThisLayer = 0;
  private regularSpawnsSinceLayerStart = 0;

  init(_eventBus: EventBus): void {
    // Driven explicitly by GameEngine during active dungeon frames.
  }

  update(_dtSec: number): void {
    // Handled via stepSpawning() in dungeon scene.
  }

  resetRun(): void {
    this.spawnTimerSec = 0;
    this.initialWaveSpawned = false;
    this.entitySeq = 0;
    this.elitesSpawnedThisLayer = 0;
    this.regularSpawnsSinceLayerStart = 0;
  }

  resetForNextLayer(): void {
    this.spawnTimerSec = 0;
    this.initialWaveSpawned = false;
    this.elitesSpawnedThisLayer = 0;
    this.regularSpawnsSinceLayerStart = 0;
  }

  dispose(): void {
    this.resetRun();
  }

  /**
   * Populates destructible Green Gem chests, independent Seasoning Bags, biome traps,
   * and optional uncollected Recipe Scroll.
   * Respects `excludedScrollRecipeIds` so a scroll missed earlier in the same run will not reappear until a later run.
   */
  populateLayerObjects(options: {
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    unlockedRecipes: readonly string[];
    excludedScrollRecipeIds?: ReadonlySet<string>;
    onScrollSpawned?: (recipeId: string) => void;
    scrollPityBonus?: number;
    onScrollOutcome?: (spawned: boolean) => void;
    chestSpawnBonus: number;
    greenGemMult: number;
    floorSpiceChanceBonus?: number;
    emberCharcoalDropBonusChance?: number;
    difficultyConfig?: DungeonDifficultyConfig;
    chests: DungeonChestEntity[];
    scrolls: RecipeScrollEntity[];
    traps: ActiveTrapEntity[];
    seasoningBags?: SeasoningBagPickupEntity[];
    curios?: DungeonCurioEntity[];
    rng?: () => number;
  }): void {
    const {
      biomeId,
      layerIndex,
      layout,
      playerX,
      playerY,
      unlockedRecipes,
      excludedScrollRecipeIds,
      onScrollSpawned,
      scrollPityBonus = 0,
      onScrollOutcome,
      chestSpawnBonus,
      greenGemMult,
      floorSpiceChanceBonus = 0,
      emberCharcoalDropBonusChance = 0,
      difficultyConfig,
      chests,
      scrolls,
      traps,
      seasoningBags,
      curios,
      rng = Math.random,
    } = options;

    chests.length = 0;
    scrolls.length = 0;
    traps.length = 0;
    if (seasoningBags) {
      seasoningBags.length = 0;
    }
    if (curios) {
      curios.length = 0;
    }

    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    if (!biome || !layer) return;

    const [minGems, maxGems] = layer.greenGemRange;
    const gemSpan = Math.max(0, maxGems - minGems);
    const wholeChestBonus = Math.floor(Math.max(0, chestSpawnBonus));
    const fracChestBonus = Math.max(0, chestSpawnBonus) - wholeChestBonus;
    const extraFractionalChest = fracChestBonus > 0 && rng() < fracChestBonus ? 1 : 0;
    const totalChests = Math.max(1, layer.chestCount + wholeChestBonus + extraFractionalChest);
    const chestHp = Math.round(24 * 1.9 ** (biome.order - 1));

    for (let i = 0; i < totalChests; i += 1) {
      const pos = this.findValidPoint(
        layout,
        24,
        playerX,
        playerY,
        SAFE_OBJECT_PLAYER_DIST_PX,
        rng,
      );
      this.entitySeq += 1;
      const baseGems = minGems + Math.floor(rng() * (gemSpan + 1));
      chests.push({
        id: `chest_${this.entitySeq}`,
        x: pos.x,
        y: pos.y,
        radius: 22,
        greenGems: Math.max(1, Math.round(baseGems * Math.max(1, greenGemMult))),
        isBigChest: false,
        hp: chestHp,
        maxHp: chestHp,
        hitFlashTimerSec: 0,
        opened: false,
      });
    }

    // Spawn occasional collectible Seasoning Bag on the dungeon floor (probabilistic + Spice Extraction Jar skill).
    // Strictly mutually exclusive: only when no floor spice bag spawns, roll fallback Ember Charcoal Chest (1–2 drop).
    if (seasoningBags) {
      let spawnedCharcoalChest = false;
      const floorSpiceChance = Math.min(
        0.95,
        BASE_LAYER_FLOOR_SPICE_CHANCE + Math.max(0, floorSpiceChanceBonus),
      );
      if (rng() < floorSpiceChance) {
        const pos = this.findValidPoint(
          layout,
          18,
          playerX,
          playerY,
          SAFE_OBJECT_PLAYER_DIST_PX,
          rng,
        );
        this.entitySeq += 1;
        seasoningBags.push({
          id: `spice_${this.entitySeq}`,
          x: pos.x,
          y: pos.y,
          radius: 16,
          quantity: 1,
          ageSec: 0,
          magnetized: false,
          collected: false,
        });
      } else if (rng() < EMBER_CHARCOAL_CONFIG.hubChestFallbackChance) {
        spawnedCharcoalChest = true;
        const pos = this.findValidPoint(
          layout,
          24,
          playerX,
          playerY,
          SAFE_OBJECT_PLAYER_DIST_PX,
          rng,
        );
        this.entitySeq += 1;
        const dropSpan = Math.max(
          0,
          EMBER_CHARCOAL_CONFIG.hubChestMaxDrop - EMBER_CHARCOAL_CONFIG.hubChestMinDrop,
        );
        const emberCharcoalDrop =
          EMBER_CHARCOAL_CONFIG.hubChestMinDrop + Math.floor(rng() * (dropSpan + 1));
        chests.push({
          id: `charcoal_chest_${this.entitySeq}`,
          x: pos.x,
          y: pos.y,
          radius: 22,
          greenGems: 0,
          isBigChest: false,
          chestKind: 'ember_charcoal_chest',
          emberCharcoalDrop,
          hp: chestHp,
          maxHp: chestHp,
          hitFlashTimerSec: 0,
          opened: false,
        });
      }

      // Ember Prospecting skill: independent rescue roll when no fallback charcoal chest spawned
      if (
        !spawnedCharcoalChest &&
        emberCharcoalDropBonusChance > 0 &&
        rng() < emberCharcoalDropBonusChance
      ) {
        const pos = this.findValidPoint(
          layout,
          24,
          playerX,
          playerY,
          SAFE_OBJECT_PLAYER_DIST_PX,
          rng,
        );
        this.entitySeq += 1;
        chests.push({
          id: `charcoal_chest_${this.entitySeq}`,
          x: pos.x,
          y: pos.y,
          radius: 22,
          greenGems: 0,
          isBigChest: false,
          chestKind: 'ember_charcoal_chest',
          emberCharcoalDrop: EMBER_CHARCOAL_CONFIG.hubBonusChestDrop,
          hp: chestHp,
          maxHp: chestHp,
          hitFlashTimerSec: 0,
          opened: false,
        });
      }
    }

    // Spawn biome-specific hub environmental hazards (side rooms always keep 0 traps):
    // - Biome 1 (none): zero floor traps (peaceful starter zone)
    // - Biome 2 (sewer_stream): wall-mounted pipes emitting rolling surge waves
    // - Biome 3 (venom_bulb): planted circular venom bulbs with telegraphed burst
    // - Biome 4-8: telegraphed circular ground hazards
    const trapDef = biome.trap;
    const extraHubTraps = difficultyConfig
      ? biome.order <= 3
        ? difficultyConfig.hubExtraTrapsEarly
        : difficultyConfig.hubExtraTrapsLate
      : 0;
    const effectiveTrapRadius = trapDef.radius * (difficultyConfig?.trapRadiusMult ?? 1);

    if (trapDef.mechanic === 'sewer_stream') {
      const streamCount = 2 + extraHubTraps;
      const waveLength =
        difficultyConfig?.sewerWaveLengthPx ?? DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx;
      const waveSpeed =
        difficultyConfig?.sewerWaveSpeedPxPerSec ??
        DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveSpeedPxPerSec;
      const floorMinX = layout.walkableMinX ?? layout.wallThickness;
      const floorMaxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
      const floorMinY = layout.walkableMinY ?? layout.wallThickness;
      const floorMaxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
      const innerW = Math.max(200, floorMaxX - floorMinX);
      const innerH = Math.max(180, floorMaxY - floorMinY);
      const usedHorizontalYs: number[] = [];
      let horizIndex = 0;

      for (let i = 0; i < streamCount; i += 1) {
        this.entitySeq += 1;
        // Track 0: top-wall vertical pipe; Track 1+: horizontal pipes alternating left/right spray
        const horizontal = i >= 1;
        let x: number;
        let y: number;
        let dirX: number;
        let dirY: number;
        let length: number;
        if (horizontal) {
          const spraysRight = horizIndex % 2 === 0;
          const mountDir = spraysRight ? 'west' : 'east';
          const allSideDoors = (layout.roomExits ?? []).filter(
            (d) => d.direction === 'west' || d.direction === 'east',
          );
          const mountDoors = allSideDoors.filter((d) => d.direction === mountDir);
          const hasDualMountDoors = mountDoors.some(
            (d) => d.wallSlot === 'top' || d.wallSlot === 'bottom',
          );
          const hasCenterMountDoor = mountDoors.some((d) => d.wallSlot === 'center');
          const candidateFracs = hasDualMountDoors
            ? horizIndex === 0
              ? [0.5, 0.38, 0.62, 0.36, 0.64]
              : [0.5, 0.62, 0.38, 0.64, 0.36]
            : hasCenterMountDoor
              ? horizIndex === 0
                ? [0.28, 0.74, 0.24, 0.78]
                : [0.74, 0.28, 0.78, 0.24]
              : horizIndex === 0
                ? [0.3, 0.5, 0.72, 0.38, 0.62]
                : [0.5, 0.72, 0.3, 0.62, 0.38];

          const minTrackSpacing = effectiveTrapRadius * 2 + 6;
          const clearsDoors = (candY: number, doors: typeof allSideDoors, margin: number) =>
            doors.every(
              (door) =>
                candY + effectiveTrapRadius + margin < door.y ||
                candY - effectiveTrapRadius - margin > door.y + door.height,
            );
          const clearsTracks = (candY: number) =>
            usedHorizontalYs.every((prevY) => Math.abs(candY - prevY) >= minTrackSpacing);

          x = spraysRight ? floorMinX : floorMaxX;
          y = floorMinY + innerH * candidateFracs[0]!;
          let found = false;

          // Pass 1: clear player spawn, ALL west/east doors, and existing horizontal tracks
          for (const frac of candidateFracs) {
            const candidateY = floorMinY + innerH * frac;
            if (
              Math.abs(candidateY - playerY) >= effectiveTrapRadius + 55 &&
              clearsDoors(candidateY, allSideDoors, 6) &&
              clearsTracks(candidateY)
            ) {
              y = candidateY;
              found = true;
              break;
            }
          }
          // Pass 2: clear player spawn, mount-wall doors, and existing horizontal tracks
          if (!found) {
            for (const frac of candidateFracs) {
              const candidateY = floorMinY + innerH * frac;
              if (
                Math.abs(candidateY - playerY) >= effectiveTrapRadius + 55 &&
                clearsDoors(candidateY, mountDoors, 6) &&
                clearsTracks(candidateY)
              ) {
                y = candidateY;
                found = true;
                break;
              }
            }
          }
          // Pass 3: clear mount-wall doors and existing horizontal tracks
          if (!found) {
            for (const frac of candidateFracs) {
              const candidateY = floorMinY + innerH * frac;
              if (clearsDoors(candidateY, mountDoors, 4) && clearsTracks(candidateY)) {
                y = candidateY;
                break;
              }
            }
          }

          usedHorizontalYs.push(y);
          horizIndex += 1;
          dirX = spraysRight ? 1 : -1;
          dirY = 0;
          length = Math.round(innerW);
        } else {
          const laneFrac = i === 0 ? 0.28 : 0.72;
          x = floorMinX + innerW * laneFrac;
          if (Math.abs(x - playerX) < effectiveTrapRadius + 55) {
            x = floorMinX + innerW * (laneFrac < 0.5 ? 0.74 : 0.26);
          }
          y = floorMinY;
          dirX = 0;
          dirY = 1;
          length = Math.round(innerH);
        }
        traps.push({
          id: `trap_${this.entitySeq}`,
          mechanic: 'sewer_stream',
          x,
          y,
          vx: 0,
          vy: 0,
          dirX,
          dirY,
          length,
          halfWidth: trapDef.radius,
          waveHeadDist: 0,
          waveLength,
          waveSpeed,
          radius: trapDef.radius,
          damage: trapDef.damage,
          color: trapDef.color,
          telegraphSec: trapDef.telegraphSec,
          activeSec: trapDef.activeSec,
          intervalSec: trapDef.intervalSec,
          phase: 'cooldown',
          phaseTimerSec: 1.6 + i * 1.5,
          hasFiredBurst: false,
        });
      }
    } else if (
      trapDef.mechanic === 'venom_bulb' ||
      trapDef.mechanic === 'falling_rock' ||
      trapDef.mechanic === 'lava_geyser' ||
      trapDef.mechanic === 'ice_spike_zone' ||
      trapDef.mechanic === 'boiling_wax_drop' ||
      trapDef.mechanic === 'starfall_beam'
    ) {
      const zoneCount = (layerIndex >= 3 ? 3 : 2) + extraHubTraps;
      const minPlayerDist = Math.max(SAFE_OBJECT_PLAYER_DIST_PX + 24, effectiveTrapRadius + 130);
      const minTrapSpacing = effectiveTrapRadius * 2 + 48;
      for (let i = 0; i < zoneCount; i += 1) {
        const pos = this.findValidTrapPoint(
          layout,
          effectiveTrapRadius,
          playerX,
          playerY,
          minPlayerDist,
          traps,
          minTrapSpacing,
          rng,
        );
        this.entitySeq += 1;
        traps.push({
          id: `trap_${this.entitySeq}`,
          mechanic: trapDef.mechanic,
          x: pos.x,
          y: pos.y,
          vx: 0,
          vy: 0,
          dirX: 0,
          dirY: 1,
          length: 0,
          halfWidth: trapDef.radius,
          radius: trapDef.radius,
          damage: trapDef.damage,
          color: trapDef.color,
          telegraphSec: trapDef.telegraphSec,
          activeSec: trapDef.activeSec,
          intervalSec: trapDef.intervalSec,
          phase: 'cooldown',
          phaseTimerSec: 1.3 + i * 1.45,
          hasFiredBurst: false,
        });
      }
    }

    // Roll for an uncollected biome Recipe Scroll:
    // - 100% guaranteed on first visit to a new biome when the player owns 0 recipes from that biome!
    // - Otherwise scales with layer chance + escalating pity bonus so scrolls never feel stingy.
    const eligibleScrollRecipes = RECIPES.filter(
      (r) =>
        r.unlockRule.type === 'scroll' &&
        r.unlockRule.biomeId === biomeId &&
        r.unlockRule.minLayer <= layerIndex &&
        !unlockedRecipes.includes(r.id) &&
        !(excludedScrollRecipeIds?.has(r.id) ?? false),
    );

    if (eligibleScrollRecipes.length > 0) {
      const ownsAnyInBiome = RECIPES.some(
        (r) => r.biomeId === biomeId && unlockedRecipes.includes(r.id),
      );
      const effectiveChance = ownsAnyInBiome
        ? Math.min(1, layer.scrollDropChance + Math.max(0, scrollPityBonus))
        : 1;

      if (rng() <= effectiveChance) {
        // Favor lowest-tier missing recipe first when guaranteeing a biome's starter scroll
        const sortedEligible = [...eligibleScrollRecipes].sort((a, b) => a.tier - b.tier);
        const chosen = ownsAnyInBiome
          ? sortedEligible[Math.floor(rng() * sortedEligible.length)]!
          : sortedEligible[0]!;
        const pos = this.findValidPoint(
          layout,
          20,
          playerX,
          playerY,
          SAFE_OBJECT_PLAYER_DIST_PX,
          rng,
        );
        this.entitySeq += 1;
        scrolls.push({
          id: `scroll_${this.entitySeq}`,
          recipeId: chosen.id,
          x: pos.x,
          y: pos.y,
          radius: 22,
          collected: false,
        });
        onScrollSpawned?.(chosen.id);
        onScrollOutcome?.(true);
      } else {
        onScrollOutcome?.(false);
      }
    }

    // Roll 1 optional smashable Dungeon Curio per layer with progressive L1-L4 chance (15%/20%/25%/30%)
    if (curios && rng() < getLayerCurioSpawnChance(layerIndex)) {
      this.spawnRandomCurio({
        layout,
        playerX,
        playerY,
        curios,
        rng,
      });
    }
  }

  /**
   * Populates a dungeon side room ('treasure' | 'curio' | 'lair' | 'sanctuary') on first visit:
   * - treasure: 2 Green Gem chests + probabilistic Seasoning Bag (TREASURE_ROOM_SPICE_CHANCE) + 1 Golden Elite + 10 guards
   * - curio: 2 distinct smashable Dungeon Curios + 1 Golden Elite + 10 guards
   * - lair: 1 Golden Elite + 13 high-tier biome guards + 1 Green Gem chest
   * - sanctuary: 0 chests, 0 floor spice bags, 0 curios; 1 Golden Elite + 10 guards (5 high-tier + 5 regular)
   */
  populateSideRoomObjects(options: {
    roomKind: 'treasure' | 'curio' | 'lair' | 'sanctuary';
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    greenGemMult: number;
    enemies: EnemyEntity[];
    chests: DungeonChestEntity[];
    curios: DungeonCurioEntity[];
    seasoningBags: SeasoningBagPickupEntity[];
    onEliteSpawned?: (elite: EnemyEntity) => void;
    rng?: () => number;
  }): void {
    const {
      roomKind,
      biomeId,
      layerIndex,
      layout,
      playerX,
      playerY,
      greenGemMult,
      enemies,
      chests,
      curios,
      seasoningBags,
      onEliteSpawned,
      rng = Math.random,
    } = options;

    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    if (!biome || !layer) return;

    const [minGems, maxGems] = layer.greenGemRange;
    const gemSpan = Math.max(0, maxGems - minGems);
    const chestHp = Math.round(24 * 1.9 ** (biome.order - 1));

    const spawnChestHere = () => {
      const pos = this.findValidPoint(layout, 24, playerX, playerY, 130, rng);
      this.entitySeq += 1;
      const baseGems = minGems + Math.floor(rng() * (gemSpan + 1));
      chests.push({
        id: `chest_${this.entitySeq}`,
        x: pos.x,
        y: pos.y,
        radius: 22,
        greenGems: Math.max(1, Math.round(baseGems * Math.max(1, greenGemMult))),
        isBigChest: false,
        hp: chestHp,
        maxHp: chestHp,
        hitFlashTimerSec: 0,
        opened: false,
      });
    };

    const spawnGuard = (preferHighTier: boolean, isElite: boolean) => {
      let enemyId: string | null = null;
      if (preferHighTier && layer.spawnPool.length > 0) {
        // Pick from the upper half of the biome's spawn pool (T2 / T3 rare ingredients)
        const sortedPool = [...layer.spawnPool].sort((a, b) => {
          const hpA = ENEMIES_BY_ID.get(a.enemyId)?.maxHp ?? 0;
          const hpB = ENEMIES_BY_ID.get(b.enemyId)?.maxHp ?? 0;
          return hpB - hpA;
        });
        const topPool = sortedPool.slice(0, Math.min(2, sortedPool.length));
        enemyId = isElite
          ? this.pickEliteCandidateEnemyId(topPool, rng)
          : (topPool[Math.floor(rng() * topPool.length)]?.enemyId ?? null);
      } else {
        enemyId = isElite
          ? this.pickEliteCandidateEnemyId(layer.spawnPool, rng)
          : this.pickWeightedEnemyId(layer.spawnPool, rng);
      }
      if (!enemyId) return;
      const pos = this.findValidPoint(layout, 26, playerX, playerY, 150, rng);
      const spawned = this.spawnSpecificEnemy({
        enemyId,
        layout,
        playerX,
        playerY,
        enemies,
        overridePos: pos,
        isElite,
      });
      if (spawned && isElite) {
        onEliteSpawned?.(spawned);
      }
    };

    if (roomKind === 'treasure') {
      spawnChestHere();
      spawnChestHere();
      if (rng() < TREASURE_ROOM_SPICE_CHANCE) {
        const bagPos = this.findValidPoint(layout, 18, playerX, playerY, 130, rng);
        this.entitySeq += 1;
        seasoningBags.push({
          id: `spice_${this.entitySeq}`,
          x: bagPos.x,
          y: bagPos.y,
          radius: 16,
          quantity: 1,
          ageSec: 0,
          magnetized: false,
          collected: false,
        });
      } else if (rng() < EMBER_CHARCOAL_CONFIG.treasureChestFallbackChance) {
        const chestPos = this.findValidPoint(layout, 24, playerX, playerY, 130, rng);
        this.entitySeq += 1;
        chests.push({
          id: `charcoal_chest_${this.entitySeq}`,
          x: chestPos.x,
          y: chestPos.y,
          radius: 22,
          greenGems: 0,
          isBigChest: false,
          chestKind: 'ember_charcoal_chest',
          emberCharcoalDrop: EMBER_CHARCOAL_CONFIG.treasureChestDrop,
          hp: chestHp,
          maxHp: chestHp,
          hitFlashTimerSec: 0,
          opened: false,
        });
      }
      // 1 Elite + 10 Guards (11 total, biased toward mid/high-tier ingredients)
      spawnGuard(true, true);
      for (let i = 0; i < 6; i += 1) {
        spawnGuard(true, false);
      }
      for (let i = 0; i < 4; i += 1) {
        spawnGuard(false, false);
      }
    } else if (roomKind === 'curio') {
      // Pick 2 distinct curios so curio shrine rooms always feel rich and varied
      const pool = [...DUNGEON_CURIO_KINDS];
      for (let i = 0; i < 2 && pool.length > 0; i += 1) {
        const idx = Math.floor(rng() * pool.length);
        const kind = pool.splice(idx, 1)[0]!;
        const pos = this.findValidPoint(layout, 28, playerX, playerY, 130, rng);
        this.spawnRandomCurio({
          layout,
          playerX,
          playerY,
          curios,
          kind,
          overridePos: pos,
          rng,
        });
      }
      // 1 Elite + 10 Guards (11 total, half biased toward higher-tier ingredients)
      spawnGuard(false, true);
      for (let i = 0; i < 5; i += 1) {
        spawnGuard(true, false);
      }
      for (let i = 0; i < 5; i += 1) {
        spawnGuard(false, false);
      }
    } else if (roomKind === 'sanctuary') {
      // 'sanctuary': 0 chests, 0 floor spice bags, 0 curios; 1 Elite + 10 Guards (5 high-tier + 5 regular = 11 total)
      spawnGuard(false, true);
      for (let i = 0; i < 5; i += 1) {
        spawnGuard(true, false);
      }
      for (let i = 0; i < 5; i += 1) {
        spawnGuard(false, false);
      }
    } else {
      // 'lair': High-tier rare ingredient ambush room + 1 bonus chest (1 Elite + 13 High-Tier Guards = 14 total)
      spawnChestHere();
      spawnGuard(true, true);
      for (let i = 0; i < 13; i += 1) {
        spawnGuard(true, false);
      }
    }
  }

  /** Spawns 1 one-slash smashable Dungeon Curio safely away from player, portal center, and obstacles. */
  spawnRandomCurio(options: {
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    curios: DungeonCurioEntity[];
    kind?: DungeonCurioKind;
    overridePos?: { readonly x: number; readonly y: number };
    rng?: () => number;
  }): DungeonCurioEntity {
    const { layout, playerX, playerY, curios, kind, overridePos, rng = Math.random } = options;
    const chosenKind =
      kind ??
      DUNGEON_CURIO_KINDS[Math.floor(rng() * DUNGEON_CURIO_KINDS.length)] ??
      'ingredient_pot';
    const pos =
      overridePos ??
      this.findValidPoint(layout, 28, playerX, playerY, SAFE_OBJECT_PLAYER_DIST_PX, rng);
    this.entitySeq += 1;
    const curio: DungeonCurioEntity = {
      id: `curio_${this.entitySeq}`,
      kind: chosenKind,
      x: pos.x,
      y: pos.y,
      radius: 24,
      hp: 1,
      maxHp: 1,
      hitFlashTimerSec: 0,
      opened: false,
    };
    curios.push(curio);
    return curio;
  }

  /** Spawns the golden Layer 4 Big Chest near arena center (1 HP when dropped by a defeated Biome Boss). */
  spawnBigChest(options: {
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    greenGemMult: number;
    chests: DungeonChestEntity[];
    overrideHp?: number;
    overridePos?: { readonly x: number; readonly y: number };
  }): DungeonChestEntity {
    const { biomeId, layerIndex, layout, greenGemMult, chests, overrideHp, overridePos } = options;
    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    const maxGems = layer ? layer.greenGemRange[1] : 4;
    const biomeOrder = biome?.order ?? 1;
    const bigHp =
      overrideHp !== undefined
        ? Math.max(1, Math.round(overrideHp))
        : Math.round(BIG_CHEST_BASE_HP * 2.2 ** (biomeOrder - 1));
    this.entitySeq += 1;
    const chest: DungeonChestEntity = {
      id: `big_chest_${this.entitySeq}`,
      x: overridePos?.x ?? layout.width / 2,
      y: overridePos?.y ?? layout.height / 2,
      radius: 32,
      greenGems: Math.max(3, Math.round(maxGems * 1.4 * Math.max(1, greenGemMult))),
      isBigChest: true,
      hp: bigHp,
      maxHp: bigHp,
      hitFlashTimerSec: 0,
      opened: false,
    };
    chests.push(chest);
    return chest;
  }

  /** Spawns biome environmental traps only (no chests/scrolls/curios) scaled by Roguelite trapDensityMult. */
  populateRogueliteTraps(options: {
    readonly biomeId: BiomeId;
    readonly layout: SceneLayout;
    readonly playerX: number;
    readonly playerY: number;
    readonly trapDensityMult: number;
    readonly difficultyConfig?: DungeonDifficultyConfig;
    readonly traps: ActiveTrapEntity[];
    readonly rng?: () => number;
  }): void {
    const {
      biomeId,
      layout,
      playerX,
      playerY,
      trapDensityMult,
      difficultyConfig,
      traps,
      rng = Math.random,
    } = options;
    traps.length = 0;

    const biome = BIOMES_BY_ID.get(biomeId);
    if (!biome) return;
    const trapDef = biome.trap;
    if (trapDef.mechanic === 'none' || trapDef.mechanic === 'carnivorous_ambush') {
      return;
    }

    const effectiveTrapRadius = trapDef.radius * (difficultyConfig?.trapRadiusMult ?? 1);
    const scaledCount = Math.max(1, Math.min(6, Math.round(2 * Math.max(0.5, trapDensityMult))));

    if (trapDef.mechanic === 'sewer_stream') {
      const waveLength =
        difficultyConfig?.sewerWaveLengthPx ?? DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveLengthPx;
      const waveSpeed =
        difficultyConfig?.sewerWaveSpeedPxPerSec ??
        DUNGEON_DIFFICULTY_CONFIG.relaxed.sewerWaveSpeedPxPerSec;
      const floorMinX = layout.walkableMinX ?? layout.wallThickness;
      const floorMaxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
      const floorMinY = layout.walkableMinY ?? layout.wallThickness;
      const floorMaxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
      const innerW = Math.max(200, floorMaxX - floorMinX);
      const innerH = Math.max(180, floorMaxY - floorMinY);
      for (let i = 0; i < scaledCount; i += 1) {
        this.entitySeq += 1;
        const horizontal = i % 2 === 1;
        const frac = (i + 1) / (scaledCount + 1);
        const x = horizontal ? (i % 4 === 1 ? floorMinX : floorMaxX) : floorMinX + innerW * frac;
        const y = horizontal ? floorMinY + innerH * frac : floorMinY;
        const dirX = horizontal ? (i % 4 === 1 ? 1 : -1) : 0;
        const dirY = horizontal ? 0 : 1;
        traps.push({
          id: `rl_trap_${this.entitySeq}`,
          mechanic: 'sewer_stream',
          x,
          y,
          vx: 0,
          vy: 0,
          dirX,
          dirY,
          length: Math.round(horizontal ? innerW : innerH),
          halfWidth: trapDef.radius,
          waveHeadDist: 0,
          waveLength,
          waveSpeed,
          radius: trapDef.radius,
          damage: trapDef.damage,
          color: trapDef.color,
          telegraphSec: trapDef.telegraphSec,
          activeSec: trapDef.activeSec,
          intervalSec: trapDef.intervalSec,
          phase: 'cooldown',
          phaseTimerSec: 1.8 + i * 1.4,
          hasFiredBurst: false,
        });
      }
      return;
    }

    const minPlayerDist = Math.max(SAFE_OBJECT_PLAYER_DIST_PX + 24, effectiveTrapRadius + 130);
    const minTrapSpacing = effectiveTrapRadius * 2 + 48;
    for (let i = 0; i < scaledCount; i += 1) {
      const pos = this.findValidTrapPoint(
        layout,
        effectiveTrapRadius,
        playerX,
        playerY,
        minPlayerDist,
        traps,
        minTrapSpacing,
        rng,
      );
      this.entitySeq += 1;
      traps.push({
        id: `rl_trap_${this.entitySeq}`,
        mechanic: trapDef.mechanic,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        dirX: 0,
        dirY: 1,
        length: 0,
        halfWidth: trapDef.radius,
        radius: trapDef.radius,
        damage: trapDef.damage,
        color: trapDef.color,
        telegraphSec: trapDef.telegraphSec,
        activeSec: trapDef.activeSec,
        intervalSec: trapDef.intervalSec,
        phase: 'cooldown',
        phaseTimerSec: 1.8 + i * 1.35,
        hasFiredBurst: false,
      });
    }
  }

  /** Spawns the Layer 4 Biome Mini-Boss guarding the Golden Big Chest. */
  spawnBiomeBoss(options: {
    biomeId: BiomeId;
    layout: SceneLayout;
    enemies: EnemyEntity[];
    overridePos?: { readonly x: number; readonly y: number };
    hpMult?: number;
    damageMult?: number;
    /** Optional exact max HP override (used by Roguelite standalone curve; mainline omits this). */
    overrideMaxHp?: number;
    /** Optional exact contact damage override (used by Roguelite; mainline omits this). */
    overrideContactDamage?: number;
  }): EnemyEntity | null {
    const {
      biomeId,
      layout,
      enemies,
      overridePos,
      hpMult = 1,
      damageMult = 1,
      overrideMaxHp,
      overrideContactDamage,
    } = options;
    const bossDef = BIOME_BOSS_BY_BIOME.get(biomeId);
    if (!bossDef) {
      return null;
    }

    const minX = (layout.walkableMinX ?? layout.wallThickness) + bossDef.radius + 24;
    const maxX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - bossDef.radius - 24;
    const minY = (layout.walkableMinY ?? layout.wallThickness) + bossDef.radius + 24;
    const maxY =
      (layout.walkableMaxY ?? layout.height - layout.wallThickness) - bossDef.radius - 24;
    const cx = Math.max(minX, Math.min(maxX, overridePos?.x ?? layout.width / 2));
    const cy = Math.max(minY, Math.min(maxY, overridePos?.y ?? layout.height * 0.52));

    const scaledMaxHp =
      overrideMaxHp !== undefined
        ? Math.max(20, Math.round(overrideMaxHp))
        : hpMult === 1
          ? bossDef.maxHp
          : Math.max(20, Math.round(bossDef.maxHp * hpMult));
    const scaledContactDmg =
      overrideContactDamage !== undefined
        ? Math.max(0, Math.round(overrideContactDamage))
        : damageMult === 1
          ? 0
          : Math.max(0, Math.round(12 * damageMult));

    this.entitySeq += 1;
    const boss: EnemyEntity = {
      id: `boss_${this.entitySeq}`,
      defId: bossDef.lootEnemyId,
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius: bossDef.radius,
      hp: scaledMaxHp,
      maxHp: scaledMaxHp,
      contactDamage: scaledContactDmg,
      moveSpeed: bossDef.moveSpeed,
      hitFlashTimerSec: 0,
      aiTimerSec: 1.1,
      spawnedChildrenCount: 0,
      chargePhase: 'idle',
      chargeDirX: 0,
      chargeDirY: 1,
      spawnAgeSec: 0,
      isBoss: true,
      bossId: bossDef.id,
      bossName: bossDef.name,
      bossNameZh: bossDef.nameZh,
      bossPattern: bossDef.pattern,
      bossSkillPhase: 'idle',
      bossSkillTimerSec: 1.2,
      bossSkillCooldownSec: bossDef.cooldownSec,
      bossSkillCount: 0,
    };

    enemies.push(boss);
    return boss;
  }

  /** Creates a large center-arena portal leading to the next dungeon layer with anti-accidental entry grace & channel ring. */
  createDescentPortal(options: { layout: SceneLayout; targetLayer: 2 | 3 | 4 }): LayerPortalEntity {
    const { layout, targetLayer } = options;
    const minX = layout.walkableMinX ?? layout.wallThickness;
    const maxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
    const minY = layout.walkableMinY ?? layout.wallThickness;
    const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
    this.entitySeq += 1;
    return {
      id: `portal_${this.entitySeq}`,
      x: Math.round((minX + maxX) / 2),
      y: Math.round((minY + maxY) / 2),
      radius: 46,
      targetLayer,
      spawnGraceSec: 0.8,
      channelSec: 0,
      channelRequiredSec: 0.45,
    };
  }

  stepSpawning(options: {
    dtSec: number;
    biomeId: BiomeId;
    layerIndex: 1 | 2 | 3 | 4;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    spawnDensityMult: number;
    extraElitesPerLayer?: number;
    enemies: EnemyEntity[];
    onEliteSpawned?: (enemy: EnemyEntity) => void;
    rng?: () => number;
  }): void {
    const {
      dtSec,
      biomeId,
      layerIndex,
      layout,
      playerX,
      playerY,
      spawnDensityMult,
      extraElitesPerLayer = 0,
      enemies,
      onEliteSpawned,
      rng = Math.random,
    } = options;

    const biome = BIOMES_BY_ID.get(biomeId);
    const layer = biome?.layers[layerIndex - 1];
    if (!layer || layer.spawnPool.length === 0) {
      return;
    }

    const density = Math.max(0.5, spawnDensityMult);
    const concurrentMult = Math.min(1.6, 1 + Math.max(0, density - 1) * 0.5);
    const maxConcurrent = Math.round(layer.maxConcurrentEnemies * concurrentMult);
    const effectiveInterval = Math.max(0.26, layer.baseSpawnIntervalSec / density);

    if (!this.initialWaveSpawned) {
      this.initialWaveSpawned = true;
      const count = Math.min(Math.round(INITIAL_WAVE_COUNT * Math.min(2, density)), maxConcurrent);
      for (let i = 0; i < count; i += 1) {
        const enemyId = this.pickWeightedEnemyId(layer.spawnPool, rng);
        if (enemyId) {
          this.spawnSpecificEnemy({
            enemyId,
            layout,
            playerX,
            playerY,
            enemies,
            rng,
          });
        }
      }
      this.spawnTimerSec = effectiveInterval;
      return;
    }

    this.spawnTimerSec -= dtSec;
    if (this.spawnTimerSec > 0) {
      return;
    }

    this.spawnTimerSec = effectiveInterval;
    if (enemies.length >= maxConcurrent) {
      return;
    }

    this.regularSpawnsSinceLayerStart += 1;

    // Roll for a Golden Elite Ingredient Monster (max 1 active at once; guaranteed 1 per layer, boosted by Golden Bait blessing)
    const maxElitesForLayer = (layerIndex >= 3 ? 2 : 1) + Math.max(0, extraElitesPerLayer);
    const hasActiveElite = enemies.some((e) => e.isElite);
    let spawnAsElite = false;
    if (!hasActiveElite && this.elitesSpawnedThisLayer < maxElitesForLayer) {
      if (this.elitesSpawnedThisLayer === 0) {
        spawnAsElite =
          this.regularSpawnsSinceLayerStart >= ELITE_ENEMY_CONFIG.guaranteedAfterSpawns ||
          rng() < ELITE_ENEMY_CONFIG.earlyRollChance;
      } else {
        const boostChance = extraElitesPerLayer > 0 ? 0.35 : ELITE_ENEMY_CONFIG.secondRollChance;
        spawnAsElite = rng() < boostChance;
      }
    }

    const enemyId = spawnAsElite
      ? this.pickEliteCandidateEnemyId(layer.spawnPool, rng)
      : this.pickWeightedEnemyId(layer.spawnPool, rng);
    if (enemyId) {
      const spawned = this.spawnSpecificEnemy({
        enemyId,
        layout,
        playerX,
        playerY,
        enemies,
        isElite: spawnAsElite,
        rng,
      });
      if (spawned && spawnAsElite) {
        this.elitesSpawnedThisLayer += 1;
        onEliteSpawned?.(spawned);
      }
    }
  }

  spawnSpecificEnemy(options: {
    enemyId: string;
    layout: SceneLayout;
    playerX: number;
    playerY: number;
    enemies: EnemyEntity[];
    overridePos?: { readonly x: number; readonly y: number };
    isElite?: boolean;
    hpMult?: number;
    damageMult?: number;
    /** Optional exact max HP override (used by Roguelite standalone curve; mainline omits this). */
    overrideMaxHp?: number;
    /** Optional exact contact damage override (used by Roguelite; mainline omits this). */
    overrideContactDamage?: number;
    rng?: () => number;
  }): EnemyEntity | null {
    const {
      enemyId,
      layout,
      playerX,
      playerY,
      enemies,
      overridePos,
      isElite = false,
      hpMult = 1,
      damageMult = 1,
      overrideMaxHp,
      overrideContactDamage,
      rng = Math.random,
    } = options;

    const def = ENEMIES_BY_ID.get(enemyId);
    if (!def) {
      return null;
    }

    const radius = isElite ? Math.round(def.radius * ELITE_ENEMY_CONFIG.radiusMult) : def.radius;
    const baseMaxHp = isElite
      ? Math.max(def.maxHp + 10, Math.round(def.maxHp * ELITE_ENEMY_CONFIG.hpMult))
      : def.maxHp;
    const maxHp =
      overrideMaxHp !== undefined
        ? Math.max(1, Math.round(overrideMaxHp))
        : hpMult === 1
          ? baseMaxHp
          : Math.max(4, Math.round(baseMaxHp * hpMult));
    const contactDamage =
      overrideContactDamage !== undefined
        ? Math.max(0, Math.round(overrideContactDamage))
        : damageMult === 1
          ? def.contactDamage
          : Math.max(0, Math.round(def.contactDamage * damageMult));
    const moveSpeed = isElite
      ? Math.round(def.moveSpeed * ELITE_ENEMY_CONFIG.speedMult)
      : def.moveSpeed;

    const pos =
      overridePos ??
      this.findValidPoint(layout, radius, playerX, playerY, SAFE_PLAYER_SPAWN_DIST_PX, rng);

    this.entitySeq += 1;
    const wanderAngle = rng() * Math.PI * 2;
    const initialAiTimer =
      def.aiType === 'wander'
        ? (def.aiParams?.['changeDirSec'] ?? 2.0) * (0.4 + rng() * 0.6)
        : def.aiType === 'ranged_spitter'
          ? (def.aiParams?.['fireCooldownSec'] ?? 2.4) * (0.6 + rng() * 0.4)
          : def.aiType === 'charger'
            ? (def.aiParams?.['chargeCooldownSec'] ?? 2.8) * (0.6 + rng() * 0.4)
            : (def.aiParams?.['spawnIntervalSec'] ?? 4.5) * (0.6 + rng() * 0.4);

    const entity: EnemyEntity = {
      id: `enemy_${this.entitySeq}`,
      defId: def.id,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      radius,
      hp: maxHp,
      maxHp,
      contactDamage,
      moveSpeed,
      hitFlashTimerSec: 0,
      aiTimerSec: initialAiTimer,
      spawnedChildrenCount: 0,
      chargePhase: 'idle',
      chargeDirX: def.aiType === 'wander' ? Math.cos(wanderAngle) : 0,
      chargeDirY: def.aiType === 'wander' ? Math.sin(wanderAngle) : 0,
      spawnAgeSec: 0,
      ...(isElite ? { isElite: true } : {}),
    };

    enemies.push(entity);
    return entity;
  }

  /** Prefers mobile enemy archetypes when selecting an elite target (excludes stationary spawners unless no mobile foes exist). */
  pickEliteCandidateEnemyId(pool: readonly LayerSpawnEntry[], rng: () => number): string | null {
    const mobilePool = pool.filter((entry) => {
      const def = ENEMIES_BY_ID.get(entry.enemyId);
      return def !== undefined && def.aiType !== 'stationary_spawner';
    });
    return this.pickWeightedEnemyId(mobilePool.length > 0 ? mobilePool : pool, rng);
  }

  private pickWeightedEnemyId(pool: readonly LayerSpawnEntry[], rng: () => number): string | null {
    let totalWeight = 0;
    for (const entry of pool) {
      totalWeight += Math.max(0, entry.weight);
    }
    if (totalWeight <= 0) {
      return pool[0]?.enemyId ?? null;
    }

    let roll = rng() * totalWeight;
    for (const entry of pool) {
      roll -= Math.max(0, entry.weight);
      if (roll <= 0) {
        return entry.enemyId;
      }
    }
    return pool[pool.length - 1]?.enemyId ?? null;
  }

  private findValidTrapPoint(
    layout: SceneLayout,
    effectiveRadius: number,
    playerX: number,
    playerY: number,
    minPlayerDist: number,
    existingTraps: readonly ActiveTrapEntity[],
    minTrapSpacing: number,
    rng: () => number,
  ): { x: number; y: number } {
    const margin = layout.wallThickness + effectiveRadius + 18;
    const minX = Math.max(
      margin,
      (layout.walkableMinX ?? layout.wallThickness) + effectiveRadius + 12,
    );
    const maxX = Math.max(
      minX,
      Math.min(
        layout.width - margin,
        (layout.walkableMaxX ?? layout.width - layout.wallThickness) - effectiveRadius - 12,
      ),
    );
    const minY = Math.max(
      margin,
      (layout.walkableMinY ?? layout.wallThickness) + effectiveRadius + 12,
    );
    const maxY = Math.max(
      minY,
      Math.min(
        layout.height - margin,
        (layout.walkableMaxY ?? layout.height - layout.wallThickness) - effectiveRadius - 12,
      ),
    );

    const doorClearance = effectiveRadius + 56;
    const obstacleClearance = effectiveRadius + 16;

    const isValid = (x: number, y: number): boolean => {
      if (Math.hypot(x - playerX, y - playerY) < minPlayerDist) {
        return false;
      }
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(x, y, obs) < obstacleClearance) {
          return false;
        }
      }
      if (layout.roomExits) {
        for (const door of layout.roomExits) {
          if (distancePointToRect(x, y, door) < doorClearance) {
            return false;
          }
        }
      }
      for (const other of existingTraps) {
        if (Math.hypot(x - other.x, y - other.y) < minTrapSpacing) {
          return false;
        }
      }
      return true;
    };

    for (let attempt = 0; attempt < 48; attempt += 1) {
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);
      if (isValid(x, y)) {
        return { x, y };
      }
    }

    // Deterministic grid scan fallback (also guards constant-RNG tests)
    let bestPoint: { x: number; y: number } | null = null;
    let bestScore = -Infinity;
    const cols = 6;
    const rows = 5;
    for (let r = 0; r < rows; r += 1) {
      const fy = rows > 1 ? r / (rows - 1) : 0.5;
      const y = minY + fy * (maxY - minY);
      for (let c = 0; c < cols; c += 1) {
        const fx = cols > 1 ? c / (cols - 1) : 0.5;
        const x = minX + fx * (maxX - minX);
        if (isValid(x, y)) {
          return { x, y };
        }
        let minClear = Math.hypot(x - playerX, y - playerY) - minPlayerDist;
        for (const door of layout.roomExits ?? []) {
          minClear = Math.min(minClear, distancePointToRect(x, y, door) - doorClearance);
        }
        for (const other of existingTraps) {
          minClear = Math.min(minClear, Math.hypot(x - other.x, y - other.y) - minTrapSpacing);
        }
        if (minClear > bestScore) {
          bestScore = minClear;
          bestPoint = { x, y };
        }
      }
    }

    return (
      bestPoint ?? {
        x: playerX < layout.width / 2 ? maxX - 44 : minX + 44,
        y: playerY < layout.height / 2 ? maxY - 44 : minY + 44,
      }
    );
  }

  private findValidPoint(
    layout: SceneLayout,
    radius: number,
    playerX: number,
    playerY: number,
    minPlayerDist: number,
    rng: () => number,
  ): { x: number; y: number } {
    const margin = layout.wallThickness + radius + 18;
    const minX = Math.max(margin, (layout.walkableMinX ?? layout.wallThickness) + radius + 12);
    const maxX = Math.max(
      minX,
      Math.min(
        layout.width - margin,
        (layout.walkableMaxX ?? layout.width - layout.wallThickness) - radius - 12,
      ),
    );
    const minY = Math.max(margin, (layout.walkableMinY ?? layout.wallThickness) + radius + 12);
    const maxY = Math.max(
      minY,
      Math.min(
        layout.height - margin,
        (layout.walkableMaxY ?? layout.height - layout.wallThickness) - radius - 12,
      ),
    );

    for (let attempt = 0; attempt < 28; attempt += 1) {
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);

      if (Math.hypot(x - playerX, y - playerY) < minPlayerDist) {
        continue;
      }

      let blocked = false;
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(x, y, obs) < radius + 12) {
          blocked = true;
          break;
        }
      }
      if (!blocked && layout.roomExits) {
        for (const door of layout.roomExits) {
          if (distancePointToRect(x, y, door) < radius + 44) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) {
        return { x, y };
      }
    }

    const fallbackX = playerX < layout.width / 2 ? maxX - 44 : minX + 44;
    const fallbackY = playerY < layout.height / 2 ? maxY - 44 : minY + 44;
    return { x: fallbackX, y: fallbackY };
  }
}
