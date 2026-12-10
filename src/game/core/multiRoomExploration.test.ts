import { describe, expect, it, vi } from 'vitest';
import {
  ELITE_ENEMY_CONFIG,
  FIXED_TIMESTEP_SEC,
  HP_PER_CHEF_HAT,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import { SpawnSystem } from '@/game/systems/SpawnSystem';
import { createMemoryStorage } from '@/test/testHelpers';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EnemyEntity,
  RecipeScrollEntity,
  SeasoningBagPickupEntity,
} from './DungeonEntities';
import {
  MAX_SIDE_ROOMS_PER_LAYER,
  MIN_SIDE_ROOMS_PER_LAYER,
  ROOM_FIRST_VISIT_BONUS_SEC,
  ROOM_FIRST_VISIT_BONUS_TIERS_SEC,
  SANCTUARY_HEAL_HP,
  SANCTUARY_SHIELD_CAP,
  SIDE_ROOM_COUNT_THRESHOLDS,
  TREASURE_ROOM_SPICE_CHANCE,
} from './EngineTypes';
import { GameEngine } from './GameEngine';
import { SaveManager } from './SaveManager';
import { getDungeonRoomLayout, getRoomArrivalPoint, OPPOSITE_EXIT_DIRECTION } from './SceneLayout';

describe('Multi-Room Dungeon Exploration (1–4 West/East Side Rooms, Dual Slots & Diminishing Time Bonus)', () => {
  it('deterministically generates 1, 2, 3, and 4 West/East side rooms (never 0 or north/south) with 4 distinct non-repeating room types and non-overlapping dual doors', () => {
    const engine = new GameEngine(new SaveManager('test_multiroom_counts', createMemoryStorage()));
    engine.setGodMode(true);
    engine.goToScene('kitchen');

    expect(ROOM_FIRST_VISIT_BONUS_TIERS_SEC).toEqual([4, 3, 2, 1]);
    expect(ROOM_FIRST_VISIT_BONUS_SEC).toBe(4);

    // Compute midpoint roll for each threshold bucket so we never hardcode tunable thresholds
    const bucketRolls = SIDE_ROOM_COUNT_THRESHOLDS.map((upper, idx) => {
      const lower = idx === 0 ? 0 : SIDE_ROOM_COUNT_THRESHOLDS[idx - 1]!;
      return (lower + upper) / 2;
    });

    for (let idx = 0; idx < bucketRolls.length; idx += 1) {
      const expectedCount = MIN_SIDE_ROOMS_PER_LAYER + idx;
      const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(bucketRolls[idx]!);
      try {
        engine.goToScene('dungeon');
      } finally {
        rngSpy.mockRestore();
      }

      const exits = engine.getCurrentRoomExits();
      const snap = engine.getSnapshot();
      expect(exits).toHaveLength(expectedCount);
      expect(exits.length).toBeGreaterThanOrEqual(MIN_SIDE_ROOMS_PER_LAYER);
      expect(exits.length).toBeLessThanOrEqual(MAX_SIDE_ROOMS_PER_LAYER);
      expect(snap.run.roomMap.rooms).toHaveLength(1 + expectedCount);

      // Strictly West/East walls only; never north or south; unique slot IDs; never duplicate room kinds
      const ids = new Set<string>();
      const sideKinds = new Set(exits.map((d) => d.targetKind));
      expect(sideKinds.size).toBe(expectedCount);
      for (const door of exits) {
        expect(door.direction === 'west' || door.direction === 'east').toBe(true);
        expect(door.direction).not.toBe('north');
        expect(door.direction).not.toBe('south');
        expect(ids.has(door.targetRoomId)).toBe(false);
        ids.add(door.targetRoomId);
      }

      if (expectedCount === 1) {
        expect(exits[0]?.wallSlot).toBe('center');
      } else if (expectedCount === 2) {
        expect(exits.every((d) => d.wallSlot === 'center')).toBe(true);
        expect(sideKinds.has('treasure')).toBe(true);
        expect(sideKinds.has('curio')).toBe(true);
      } else if (expectedCount === 3) {
        expect(sideKinds.has('treasure')).toBe(true);
        expect(sideKinds.has('curio')).toBe(true);
        expect(sideKinds.has('lair') || sideKinds.has('sanctuary')).toBe(true);
        const hasDualWall =
          exits.some((d) => d.wallSlot === 'top') && exits.some((d) => d.wallSlot === 'bottom');
        expect(hasDualWall).toBe(true);
      } else if (expectedCount === 4) {
        expect(sideKinds).toEqual(new Set(['treasure', 'curio', 'lair', 'sanctuary']));
        const westDoors = exits.filter((d) => d.direction === 'west');
        const eastDoors = exits.filter((d) => d.direction === 'east');
        expect(westDoors).toHaveLength(2);
        expect(eastDoors).toHaveLength(2);
        expect(new Set(exits.map((d) => d.targetRoomId))).toEqual(
          new Set(['west_top', 'west_bottom', 'east_top', 'east_bottom']),
        );

        // Verify same-wall dual doors have ample non-overlapping vertical clearance (hitbox + 112px sprite)
        for (const pair of [westDoors, eastDoors]) {
          const [topDoor, bottomDoor] = [...pair].sort((a, b) => a.y - b.y);
          expect(topDoor).toBeDefined();
          expect(bottomDoor).toBeDefined();
          const hitboxGap = bottomDoor!.y - (topDoor!.y + topDoor!.height);
          expect(hitboxGap).toBeGreaterThanOrEqual(150);
          const topCy = topDoor!.y + topDoor!.height / 2;
          const bottomCy = bottomDoor!.y + bottomDoor!.height / 2;
          expect(bottomCy - topCy).toBeGreaterThanOrEqual(280);
        }

        // Layer 2–4 Fisher-Yates shuffle on a 4-room layer also yields all 4 distinct room types
        const l2Spy = vi.spyOn(Math, 'random').mockReturnValue(bucketRolls[3]!);
        try {
          expect(engine.skipToNextLayer()).toBe(true);
        } finally {
          l2Spy.mockRestore();
        }
        const l2Exits = engine.getCurrentRoomExits();
        expect(l2Exits).toHaveLength(4);
        expect(new Set(l2Exits.map((d) => d.targetKind))).toEqual(
          new Set(['treasure', 'curio', 'lair', 'sanctuary']),
        );
      }

      engine.goToScene('kitchen');
    }

    // Even extreme edge roll 0.0 never yields 0 rooms
    const zeroRollSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      engine.goToScene('dungeon');
    } finally {
      zeroRollSpy.mockRestore();
    }
    expect(engine.getCurrentRoomExits().length).toBeGreaterThanOrEqual(MIN_SIDE_ROOMS_PER_LAYER);

    engine.destroy();
  });

  it('enforces diminishing [4, 3, 2, 1]s first-visit bonus, removes clear bounties, independently seals dual-wall doors, and aligns return arrival Y', () => {
    const engine = new GameEngine(
      new SaveManager('test_multiroom_4room_loop', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');

    // Force a 4-room roll (midpoint of the last cumulative threshold bucket)
    const fourRoomRoll = (SIDE_ROOM_COUNT_THRESHOLDS[2]! + SIDE_ROOM_COUNT_THRESHOLDS[3]!) / 2;
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(fourRoomRoll);
    try {
      engine.goToScene('dungeon');
    } finally {
      rngSpy.mockRestore();
    }

    const hubExits = engine.getCurrentRoomExits();
    expect(hubExits).toHaveLength(MAX_SIDE_ROOMS_PER_LAYER);
    expect(new Set(hubExits.map((d) => d.targetKind))).toEqual(
      new Set(['treasure', 'curio', 'lair', 'sanctuary']),
    );

    const doorById = new Map(hubExits.map((door) => [door.targetRoomId, door]));
    const visitOrder = ['west_top', 'west_bottom', 'east_top', 'east_bottom'] as const;

    for (let i = 0; i < visitOrder.length; i += 1) {
      const roomId = visitOrder[i]!;
      const door = doorById.get(roomId)!;
      const expectedBonus = ROOM_FIRST_VISIT_BONUS_TIERS_SEC[i]!;

      const timeBefore = engine.getSnapshot().run.timeRemainingSec;
      expect(engine.enterRoomById(roomId)).toBe(true);

      const inSide = engine.getSnapshot();
      expect(inSide.run.roomMap.currentRoomId).toBe(roomId);
      expect(inSide.run.roomMap.roomsExplored).toBe(i + 1);
      expect(inSide.run.timeRemainingSec).toBeCloseTo(timeBefore + expectedBonus, 2);

      // Timer stays frozen during the 0.18s room transition fade
      const frozenTime = inSide.run.timeRemainingSec;
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(frozenTime, 4);

      // Side room has 1 centered return door, locked while guards live
      const sideExits = engine.getCurrentRoomExits();
      expect(sideExits).toHaveLength(1);
      expect(sideExits[0]?.wallSlot).toBe('center');
      const returnDir = OPPOSITE_EXIT_DIRECTION[door.direction];
      expect(sideExits[0]?.direction).toBe(returnDir);
      expect(engine.getSnapshot().run.roomMap.doorsLocked).toBe(true);
      expect(engine.enterAdjacentRoom(returnDir)).toBe(false);

      // Clear guards: return door unlocks with clean unlock banner, NO extra clear bounty (gems/spice/direct ingredients)
      const beforeClear = engine.getSnapshot();
      const totalCollectedBefore = Object.values(beforeClear.run.collectedIngredients).reduce(
        (sum, qty) => sum + qty,
        0,
      );
      engine.clearScreenEnemies();
      const afterClear = engine.getSnapshot();
      expect(afterClear.diagnostics.enemyCount).toBe(0);
      expect(afterClear.run.roomMap.doorsLocked).toBe(false);
      if (door.targetKind === 'sanctuary') {
        expect(afterClear.layerBanner?.text).toContain('暖汤补给');
      } else {
        expect(afterClear.layerBanner?.text).toContain('返回主厅之门已开启');
      }
      expect(afterClear.layerBanner?.text).not.toContain('密室全清');
      // Only the 1 Golden Elite inside each side room awards bonusGreenGemsBase on Biome 1 (no +2 treasure bounty)
      expect(afterClear.currencies.greenGems).toBe(
        beforeClear.currencies.greenGems + ELITE_ENEMY_CONFIG.bonusGreenGemsBase,
      );
      // No +1 spice bag curio clear bounty
      expect(afterClear.cooking.seasoningBags).toBe(beforeClear.cooking.seasoningBags);
      // No +4 direct high-tier ingredient lair clear bounty
      const totalCollectedAfter = Object.values(afterClear.run.collectedIngredients).reduce(
        (sum, qty) => sum + qty,
        0,
      );
      expect(totalCollectedAfter).toBe(totalCollectedBefore);

      // Return to Hub: player lands aligned with this specific slotted door's Y, and ONLY this room seals
      expect(engine.enterAdjacentRoom(returnDir)).toBe(true);
      const backInHub = engine.getSnapshot();
      expect(backInHub.run.roomMap.currentRoomId).toBe('hub');
      const expectedDoorCy = Math.round(door.y + door.height / 2);
      expect(Math.abs(backInHub.player.y - expectedDoorCy)).toBeLessThanOrEqual(2);

      // Sealed room cannot be re-entered; remaining unsealed room on the same wall stays open
      const sealedCell = backInHub.run.roomMap.rooms.find((r) => r.id === roomId);
      expect(sealedCell?.sealed).toBe(true);
      expect(engine.enterRoomById(roomId)).toBe(false);
      if (roomId === 'west_top') {
        const sibling = backInHub.run.roomMap.rooms.find((r) => r.id === 'west_bottom');
        expect(sibling?.sealed).toBe(false);
        // enterAdjacentRoom('west') should skip sealed west_top and still allow entering west_bottom
        const westTimeBefore = engine.getSnapshot().run.timeRemainingSec;
        expect(engine.enterAdjacentRoom('west')).toBe(true);
        expect(engine.getSnapshot().run.roomMap.currentRoomId).toBe('west_bottom');
        // Continue the loop from west_bottom cleanly by advancing index!
        expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(
          westTimeBefore + ROOM_FIRST_VISIT_BONUS_TIERS_SEC[1]!,
          2,
        );
        // Clear & return from west_bottom right here and verify its bottom Y alignment
        engine.clearScreenEnemies();
        expect(engine.enterAdjacentRoom('east')).toBe(true);
        const afterWestBottom = engine.getSnapshot();
        const bottomDoor = doorById.get('west_bottom')!;
        expect(
          Math.abs(afterWestBottom.player.y - Math.round(bottomDoor.y + bottomDoor.height / 2)),
        ).toBeLessThanOrEqual(2);
        expect(afterWestBottom.run.roomMap.rooms.find((r) => r.id === 'west_bottom')?.sealed).toBe(
          true,
        );
        // Both west doors sealed -> enterAdjacentRoom('west') now returns false
        expect(engine.enterAdjacentRoom('west')).toBe(false);
        i += 1; // skip west_bottom since we already completed it via enterAdjacentRoom('west')
      }
    }

    // Advancing to Layer 2 resets the per-layer diminishing bonus tier back to tier 0 (+4s)
    expect(engine.skipToNextLayer()).toBe(true);
    const l2Exits = engine.getCurrentRoomExits();
    expect(l2Exits.length).toBeGreaterThanOrEqual(MIN_SIDE_ROOMS_PER_LAYER);
    const l2TimeBefore = engine.getSnapshot().run.timeRemainingSec;
    expect(engine.enterRoomById(l2Exits[0]!.targetRoomId)).toBe(true);
    expect(engine.getSnapshot().run.timeRemainingSec).toBeCloseTo(
      l2TimeBefore + ROOM_FIRST_VISIT_BONUS_TIERS_SEC[0],
      2,
    );

    engine.destroy();
  });

  it('populates Warm Soup Sanctuary with 0 loot props + 1 Elite & 10 Guards, and grants one-time +50 HP (capped), +1 shield (capped at 3), and signature cooldown reset on clear', () => {
    // 1) Direct SpawnSystem verification for sanctuary room spec
    const spawner = new SpawnSystem();
    const sanctuaryLayout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 2,
      roomKind: 'sanctuary',
      exitSpecs: [
        { direction: 'east', wallSlot: 'center', targetRoomId: 'hub', targetKind: 'hub' },
      ],
    });
    const enemies: EnemyEntity[] = [];
    const chests: DungeonChestEntity[] = [];
    const curios: DungeonCurioEntity[] = [];
    const seasoningBags: SeasoningBagPickupEntity[] = [];
    spawner.populateSideRoomObjects({
      roomKind: 'sanctuary',
      biomeId: 'fungal_foyer',
      layerIndex: 2,
      layout: sanctuaryLayout,
      playerX: sanctuaryLayout.spawnX,
      playerY: sanctuaryLayout.spawnY,
      greenGemMult: 1,
      enemies,
      chests,
      curios,
      seasoningBags,
      rng: () => 0.3,
    });
    expect(chests).toHaveLength(0);
    expect(seasoningBags).toHaveLength(0);
    expect(curios).toHaveLength(0);
    expect(enemies).toHaveLength(11);
    expect(enemies.filter((e) => e.isElite)).toHaveLength(1);
    expect(enemies.filter((e) => !e.isElite)).toHaveLength(10);

    // Verify sanctuary layout keeps central cauldron area clear of pillar obstacles
    const centerMinX = sanctuaryLayout.walkableMinX ?? sanctuaryLayout.wallThickness;
    const centerMaxX =
      sanctuaryLayout.walkableMaxX ?? sanctuaryLayout.width - sanctuaryLayout.wallThickness;
    const centerMinY = sanctuaryLayout.walkableMinY ?? sanctuaryLayout.wallThickness;
    const centerMaxY =
      sanctuaryLayout.walkableMaxY ?? sanctuaryLayout.height - sanctuaryLayout.wallThickness;
    const roomCx = (centerMinX + centerMaxX) / 2;
    const roomCy = (centerMinY + centerMaxY) / 2;
    for (const obs of sanctuaryLayout.obstacles) {
      const obsCx = obs.x + obs.width / 2;
      const obsCy = obs.y + obs.height / 2;
      expect(Math.hypot(obsCx - roomCx, obsCy - roomCy)).toBeGreaterThanOrEqual(200);
    }

    // 2) End-to-end GameEngine verification: heal +50 (clamped at maxHp), shield +1 (clamped at SANCTUARY_SHIELD_CAP), signature CD reset, one-time only
    const engine = new GameEngine(new SaveManager('test_sanctuary_e2e', createMemoryStorage()));
    engine.setAutoAttack(false);
    engine.goToScene('kitchen');

    const fourRoomRoll = (SIDE_ROOM_COUNT_THRESHOLDS[2]! + SIDE_ROOM_COUNT_THRESHOLDS[3]!) / 2;
    const enterFourRoomLayer = (action: () => void) => {
      const spy = vi.spyOn(Math, 'random').mockReturnValue(fourRoomRoll);
      try {
        action();
      } finally {
        spy.mockRestore();
      }
    };

    enterFourRoomLayer(() => {
      engine.goToScene('dungeon');
    });

    // Take 3 hazard hits (-75 HP) with base skills before unlocking signature skills
    engine.clearScreenEnemies();
    const baseMaxHp = engine.getSnapshot().player.maxHp;
    expect(baseMaxHp).toBe(PLAYER_BASE_STATS.maxHp);
    const combatForHits = (
      engine as unknown as {
        combatSystem: {
          enemyProjectiles: Array<{
            id: string;
            x: number;
            y: number;
            vx: number;
            vy: number;
            radius: number;
            damage: number;
            color: string;
            remainingSec: number;
          }>;
        };
      }
    ).combatSystem;
    for (let hit = 0; hit < 3; hit += 1) {
      // Wait for transition / post-hit invulnerability to expire before applying next hit
      for (let tick = 0; tick < 90; tick += 1) {
        engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
      }
      const p = engine.getSnapshot().player;
      combatForHits.enemyProjectiles.push({
        id: `test_hit_${hit}`,
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        radius: 14,
        damage: HP_PER_CHEF_HAT,
        color: '#ef4444',
        remainingSec: 0.5,
      });
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const damagedHp = engine.getSnapshot().player.hp;
    expect(damagedHp).toBe(baseMaxHp - 3 * HP_PER_CHEF_HAT);

    // Unlock all signature skills & 160 maxHp (preserves missing HP delta of 60 -> 100/160)
    engine.maxAllSkills();
    const maxHp = engine.getSnapshot().player.maxHp;
    expect(maxHp).toBeGreaterThan(baseMaxHp);

    const l1SanctuaryDoor = engine.getCurrentRoomExits().find((d) => d.targetKind === 'sanctuary');
    expect(l1SanctuaryDoor).toBeDefined();
    expect(engine.enterRoomById(l1SanctuaryDoor!.targetRoomId)).toBe(true);

    // Step briefly inside sanctuary so unlocked signature skills fire and enter active cooldown > 0
    for (let tick = 0; tick < 20; tick += 1) {
      engine.stepSimulationForTest(FIXED_TIMESTEP_SEC);
    }
    const beforeSanctuaryClear = engine.getSnapshot();
    expect(beforeSanctuaryClear.player.hp).toBe(maxHp - 3 * HP_PER_CHEF_HAT);
    expect(beforeSanctuaryClear.run.shieldCharges).toBe(0);
    expect(
      beforeSanctuaryClear.run.signatureCooldowns.chain_lightning +
        beforeSanctuaryClear.run.signatureCooldowns.rolling_pin +
        beforeSanctuaryClear.run.signatureCooldowns.schnitzel_hammer,
    ).toBeGreaterThan(0);

    // Clear sanctuary -> +SANCTUARY_HEAL_HP (+40 = 2 Chef Hats), shield +1, signature cooldowns all 0
    expect(SANCTUARY_HEAL_HP).toBe(2 * HP_PER_CHEF_HAT);
    engine.clearScreenEnemies();
    const afterSanctuaryClear = engine.getSnapshot();
    const expectedAfterFirstHeal = beforeSanctuaryClear.player.hp + SANCTUARY_HEAL_HP;
    expect(afterSanctuaryClear.player.hp).toBe(expectedAfterFirstHeal);
    expect(afterSanctuaryClear.run.shieldCharges).toBe(1);
    expect(afterSanctuaryClear.run.signatureCooldowns.chain_lightning).toBe(0);
    expect(afterSanctuaryClear.run.signatureCooldowns.rolling_pin).toBe(0);
    expect(afterSanctuaryClear.run.signatureCooldowns.schnitzel_hammer).toBe(0);
    expect(afterSanctuaryClear.layerBanner?.text).toContain('暖汤补给');

    // One-time guard: spawning and clearing another enemy inside the same sanctuary must NOT grant reward twice
    engine.spawnDebugEnemy('mushroom', {
      x: afterSanctuaryClear.player.x + 80,
      y: afterSanctuaryClear.player.y,
    });
    engine.clearScreenEnemies();
    const afterSecondClear = engine.getSnapshot();
    expect(afterSecondClear.player.hp).toBe(expectedAfterFirstHeal);
    expect(afterSecondClear.run.shieldCharges).toBe(1);
    expect(afterSecondClear.layerBanner?.text).not.toContain('暖汤补给');

    // Clear 3 more sanctuaries across Layers 2, 3, 4: HP clamps at maxHp & shield clamps at SANCTUARY_SHIELD_CAP (3)
    for (let nextLayer = 2; nextLayer <= 4; nextLayer += 1) {
      enterFourRoomLayer(() => {
        expect(engine.skipToNextLayer()).toBe(true);
      });
      const door = engine.getCurrentRoomExits().find((d) => d.targetKind === 'sanctuary');
      expect(door).toBeDefined();
      expect(engine.enterRoomById(door!.targetRoomId)).toBe(true);
      engine.clearScreenEnemies();
    }
    const afterFourSanctuaries = engine.getSnapshot();
    expect(afterFourSanctuaries.player.hp).toBe(maxHp);
    expect(afterFourSanctuaries.run.shieldCharges).toBe(SANCTUARY_SHIELD_CAP);

    engine.destroy();
  });

  it('respects TREASURE_ROOM_SPICE_CHANCE and keeps Biome 2 sewer_stream clear of dual West doors', () => {
    const spawner = new SpawnSystem();
    const treasureLayout = getDungeonRoomLayout({
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      roomKind: 'treasure',
      exitSpecs: [
        { direction: 'east', wallSlot: 'center', targetRoomId: 'hub', targetKind: 'hub' },
      ],
    });

    const lowRngBags: SeasoningBagPickupEntity[] = [];
    spawner.populateSideRoomObjects({
      roomKind: 'treasure',
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: treasureLayout,
      playerX: treasureLayout.spawnX,
      playerY: treasureLayout.spawnY,
      greenGemMult: 1,
      enemies: [] as EnemyEntity[],
      chests: [] as DungeonChestEntity[],
      curios: [] as DungeonCurioEntity[],
      seasoningBags: lowRngBags,
      rng: () => Math.max(0, TREASURE_ROOM_SPICE_CHANCE - 0.1),
    });
    expect(lowRngBags).toHaveLength(1);

    const highRngBags: SeasoningBagPickupEntity[] = [];
    spawner.populateSideRoomObjects({
      roomKind: 'treasure',
      biomeId: 'fungal_foyer',
      layerIndex: 1,
      layout: treasureLayout,
      playerX: treasureLayout.spawnX,
      playerY: treasureLayout.spawnY,
      greenGemMult: 1,
      enemies: [] as EnemyEntity[],
      chests: [] as DungeonChestEntity[],
      curios: [] as DungeonCurioEntity[],
      seasoningBags: highRngBags,
      rng: () => Math.min(0.99, TREASURE_ROOM_SPICE_CHANCE + 0.1),
    });
    expect(highRngBags).toHaveLength(0);

    // Verify Biome 2 sewer_stream horizontal pipe clears dual West doors and getRoomArrivalPoint aligns with slotted doors
    const sewerHub = getDungeonRoomLayout({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      roomKind: 'hub',
      exitSpecs: [
        { direction: 'west', wallSlot: 'top', targetRoomId: 'west_top', targetKind: 'treasure' },
        { direction: 'west', wallSlot: 'bottom', targetRoomId: 'west_bottom', targetKind: 'curio' },
        { direction: 'east', wallSlot: 'top', targetRoomId: 'east_top', targetKind: 'lair' },
        {
          direction: 'east',
          wallSlot: 'bottom',
          targetRoomId: 'east_bottom',
          targetKind: 'treasure',
        },
      ],
    });
    const traps: ActiveTrapEntity[] = [];
    spawner.populateLayerObjects({
      biomeId: 'seafood_sewers',
      layerIndex: 1,
      layout: sewerHub,
      playerX: sewerHub.spawnX,
      playerY: sewerHub.spawnY,
      unlockedRecipes: [],
      chestSpawnBonus: 0,
      greenGemMult: 1,
      chests: [] as DungeonChestEntity[],
      scrolls: [] as RecipeScrollEntity[],
      traps,
      rng: () => 0.5,
    });
    const horizStream = traps.find((t) => t.mechanic === 'sewer_stream' && t.dirX === 1);
    expect(horizStream).toBeDefined();
    for (const door of sewerHub.roomExits ?? []) {
      const overlapsY =
        horizStream!.y + horizStream!.radius >= door.y &&
        horizStream!.y - horizStream!.radius <= door.y + door.height;
      expect(overlapsY).toBe(false);
    }

    const westTopDoor = sewerHub.roomExits!.find((d) => d.targetRoomId === 'west_top')!;
    const arrivalFromWestTop = getRoomArrivalPoint(sewerHub, 'east', 'west_top');
    expect(arrivalFromWestTop.y).toBe(Math.round(westTopDoor.y + westTopDoor.height / 2));
  });

  it('opens hub descent portal when kill quota is reached inside a side room and locks exits during Layer 4 Boss fight', () => {
    const engine = new GameEngine(
      new SaveManager('test_multiroom_boss_portal', createMemoryStorage()),
    );
    engine.setGodMode(true);
    engine.goToScene('kitchen');
    engine.goToScene('dungeon');

    const firstDoor = engine.getCurrentRoomExits()[0]!;
    expect(firstDoor).toBeDefined();
    expect(engine.enterRoomById(firstDoor.targetRoomId)).toBe(true);

    // Spawn & defeat enough enemies inside the side room to reach L1 kill quota
    const target = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < target; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 560, y: 400 });
    }
    engine.clearScreenEnemies();

    // Portal opens in Hub and is flagged on the minimap while player is still in side room
    const afterQuota = engine.getSnapshot();
    expect(afterQuota.run.layerPortalOpen).toBe(true);
    const hubCell = afterQuota.run.roomMap.rooms.find((r) => r.id === 'hub');
    expect(hubCell?.hasPortalOrBoss).toBe(true);

    // Advance to Layer 4 and spawn Boss -> doors lock during Boss fight
    expect(engine.skipToNextLayer()).toBe(true); // L2
    expect(engine.skipToNextLayer()).toBe(true); // L3
    expect(engine.skipToNextLayer()).toBe(true); // L4
    expect(engine.getSnapshot().run.roomMap.currentRoomId).toBe('hub');
    expect(engine.getSnapshot().run.roomMap.doorsLocked).toBe(false);

    // Trigger Boss spawn via kill quota on Layer 4
    const l4Target = engine.getSnapshot().run.layerKillTarget;
    for (let i = 0; i < l4Target; i += 1) {
      engine.spawnDebugEnemy('mushroom', { x: 640, y: 420 });
    }
    engine.clearScreenEnemies();

    const bossSnap = engine.getSnapshot();
    expect(bossSnap.run.activeBoss).not.toBeNull();
    expect(bossSnap.run.roomMap.doorsLocked).toBe(true);
    expect(engine.enterAdjacentRoom('west')).toBe(false);
    expect(engine.enterAdjacentRoom('east')).toBe(false);

    // Defeating the Boss keeps Layer 4 side-room doors locked & seals all side rooms into closed doors
    engine.clearScreenEnemies();
    const afterBossSnap = engine.getSnapshot();
    expect(afterBossSnap.run.activeBoss).toBeNull();
    expect(afterBossSnap.run.roomMap.doorsLocked).toBe(true);
    for (const room of afterBossSnap.run.roomMap.rooms) {
      if (room.id !== 'hub') {
        expect(room.sealed).toBe(true);
      }
    }
    expect(engine.enterAdjacentRoom('west')).toBe(false);
    expect(engine.enterAdjacentRoom('east')).toBe(false);

    engine.destroy();
  });
});
