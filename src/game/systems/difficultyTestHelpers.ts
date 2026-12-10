import { HP_PER_CHEF_HAT } from '@/config/constants';
import { BIOME_BOSSES_BY_ID, type BossId } from '@/data';
import type { ActiveTrapEntity, EnemyEntity } from '@/game/core/DungeonEntities';
import { GameEngine } from '@/game/core/GameEngine';
import { createDefaultSaveData, type SaveData, SaveManager } from '@/game/core/SaveManager';
import type { PlayerSpatialState } from '@/game/systems/MovementSystem';
import { createMemoryStorage } from '@/test/testHelpers';

export function createSeededEngine(overrides: Partial<SaveData> = {}): GameEngine {
  const storage = createMemoryStorage();
  const saveManager = new SaveManager('chef_knight_difficulty_test', storage);
  saveManager.save({
    ...createDefaultSaveData(),
    ...overrides,
  });
  const engine = new GameEngine(saveManager);
  engine.goToScene('kitchen');
  return engine;
}

export function createSamplePlayer(
  overrides: Partial<PlayerSpatialState> = {},
): PlayerSpatialState {
  return {
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    radius: 18,
    aimAngleRad: 0,
    isMoving: false,
    mouseWorldX: 140,
    mouseWorldY: 100,
    ...overrides,
  };
}

export function createSampleTrap(overrides: Partial<ActiveTrapEntity> = {}): ActiveTrapEntity {
  return {
    id: 'trap_test_1',
    mechanic: 'falling_rock',
    x: 320,
    y: 260,
    vx: 0,
    vy: 0,
    dirX: 0,
    dirY: 1,
    length: 0,
    halfWidth: 58,
    radius: 58,
    damage: HP_PER_CHEF_HAT,
    color: '#f472b6',
    telegraphSec: 1.15,
    activeSec: 0.75,
    intervalSec: 4.8,
    phase: 'cooldown',
    phaseTimerSec: 2.0,
    hasFiredBurst: false,
    ...overrides,
  };
}

export function createSampleBoss(bossId: BossId): EnemyEntity {
  const def = BIOME_BOSSES_BY_ID.get(bossId)!;
  return {
    id: `test_${bossId}`,
    defId: def.lootEnemyId,
    x: 400,
    y: 300,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: def.radius,
    hp: def.maxHp,
    maxHp: def.maxHp,
    moveSpeed: def.moveSpeed,
    contactDamage: 0,
    aiTimerSec: 0,
    spawnedChildrenCount: 0,
    hitFlashTimerSec: 0,
    chargePhase: 'idle',
    chargeDirX: 1,
    chargeDirY: 0,
    isBoss: true,
    bossId,
    bossNameZh: def.nameZh,
    bossSkillPhase: 'telegraph',
    bossSkillTimerSec: 0.05,
    bossSkillCount: 0,
  };
}

export function createSampleMob(overrides: Partial<EnemyEntity> = {}): EnemyEntity {
  return {
    id: 'test_mob_1',
    defId: 'mushroom',
    x: 300,
    y: 300,
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    radius: 22,
    hp: 120,
    maxHp: 120,
    moveSpeed: 50,
    contactDamage: 0,
    aiTimerSec: 2,
    spawnedChildrenCount: 0,
    hitFlashTimerSec: 0,
    chargePhase: 'idle',
    chargeDirX: 1,
    chargeDirY: 0,
    isElite: true,
    ...overrides,
  };
}
