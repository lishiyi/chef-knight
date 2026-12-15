/**
 * Headless Real-Kernel AI Playtest Bot & 24-Wave Telemetry Diagnostic System
 * for Roguelite mode ("Hearth Trial" / 灶火试炼).
 *
 * Pure TypeScript, zero DOM/React/Vitest dependencies.
 * Drives the real `GameEngine` via injected in-memory `SaveManager`, in-memory
 * `RogueliteSaveStore`, and deterministic seeded RNG without mutating mainline
 * save data or altering any gameplay balance constants.
 */
import { DEFAULT_WEAPON_ID, ENEMIES, type EnemyDef, type WeaponId } from '@/data';
import {
  type ChefArchetypeId,
  DEFAULT_CHEF_ARCHETYPE_ID,
  DEFAULT_ROGUELITE_COMBAT_STYLE,
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWaveConfig,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteCombatStyle,
  type RogueliteEquippedModule,
  type RogueliteLevelUpOption,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  type WeaponModDef,
} from '@/data/roguelite';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';
import type { RectObstacle } from '@/game/core/SceneLayout';
import { ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER } from './RogueliteAutoModuleSystem';
import { ROGUELITE_STORAGE_KEY, RogueliteSaveStore } from './RogueliteSaveStore';
import type {
  RogueliteArenaObservation,
  RogueliteSessionController,
} from './RogueliteSessionController';
import { countOwnedMythics } from './rogueliteShopLogic';
import { ROGUELITE_STAT_CAPS, type RogueliteComputedStats } from './rogueliteStats';

export type RogueliteAiArchetype = 'balanced' | 'glass_cannon' | 'summoner';

export interface RogueliteAiPlaytestOptions {
  readonly archetype: RogueliteAiArchetype;
  readonly weaponId?: WeaponId;
  readonly combatStyle?: RogueliteCombatStyle;
  readonly chefArchetypeId?: ChefArchetypeId;
  readonly seed?: number;
  /** Simulation timestep in seconds (default 1/30 for fast deterministic playtests). */
  readonly dtSec?: number;
  /** Recompute steering vector every N ticks (default 1 = 30Hz continuous steering). */
  readonly decisionIntervalTicks?: number;
  /** Optional wave limit for partial runs (default ROGUELITE_TOTAL_WAVES = 24). */
  readonly maxWave?: number;
}

export interface RogueliteWavePlaytestRecord {
  readonly wave: number;
  readonly stageIndex: number;
  readonly floorIndex: 1 | 2 | 3;
  readonly isBossWave: boolean;
  readonly survived: boolean;
  readonly kills: number;
  readonly normalEnemyKilledCount: number;
  readonly realNormalTtkSec: number | null;
  readonly bossKillTimeSec: number | null;
  readonly weaponDamage: number;
  readonly moduleDamage: number;
  readonly weaponDamageSharePct: number;
  readonly enemyBulletsFired: number;
  readonly enemyBulletsParried: number;
  readonly enemyBulletsCleared: number;
  readonly bulletMitigationPct: number;
  readonly playerHitsTaken: number;
  readonly playerDodges: number;
  readonly minHpRatio: number;
  readonly hpHealedBySoupAura: number;
  readonly hpHealedByLifesteal: number;
  readonly killGoldDropped: number;
  readonly killGoldCollected: number;
  readonly bountyPoolPayout: number;
  readonly shopEnterGold: number | null;
  readonly shopExitGold: number | null;
  readonly shopSpent: number;
  readonly shopBoughtCount: number;
  readonly shopRerollCount: number;
  readonly clearedInitial4Slots: boolean;
  readonly endLevel: number;
  readonly endHp: number;
  readonly endMaxHp: number;
}

export interface RoguelitePlaytestRunReport {
  readonly archetype: RogueliteAiArchetype;
  readonly weaponId: WeaponId;
  readonly combatStyle: RogueliteCombatStyle;
  readonly seed: number;
  readonly cleared: boolean;
  readonly reachedWave: number;
  readonly defeatWave: number | null;
  readonly totalKills: number;
  readonly bossesSlain: number;
  readonly finalLevel: number;
  readonly finalGold: number;
  readonly totalShopsVisited: number;
  readonly totalShopBought: number;
  readonly avgShopBuys: number;
  readonly shopFullClearCount: number;
  readonly wave12ShopEnterGold: number | null;
  readonly wave12ShopExitGold: number | null;
  readonly avgBossKillTimeSec: number | null;
  readonly minBossKillTimeSec: number | null;
  readonly overallNormalTtkSec: number | null;
  readonly minWaveNormalTtkSec: number | null;
  readonly totalWeaponDamage: number;
  readonly totalModuleDamage: number;
  readonly overallWeaponDamageSharePct: number;
  readonly totalBulletsFired: number;
  readonly totalBulletsParried: number;
  readonly totalBulletsCleared: number;
  readonly overallBulletMitigationPct: number;
  readonly totalHitsTaken: number;
  readonly totalDodges: number;
  readonly totalSoupHeal: number;
  readonly totalLifestealHeal: number;
  readonly totalModuleMerges: number;
  readonly totalShopLocks: number;
  readonly cappedStatsAtEnd: readonly string[];
  readonly cappedStatCount: number;
  readonly finalStats: RogueliteComputedStats;
  readonly finalModules: readonly RogueliteEquippedModule[];
  readonly finalOwnedItems: Readonly<Record<string, number>>;
  readonly finalWeaponModIds: readonly string[];
  readonly finalMythicCount: number;
  readonly warnings: readonly string[];
  readonly waves: readonly RogueliteWavePlaytestRecord[];
  readonly elapsedWallMs: number;
}

export interface SteeringVector2D {
  readonly x: number;
  readonly y: number;
}

// ===================== DETERMINISTIC HELPERS =====================

function createSeededRng(seed: number): () => number {
  let state = Math.abs(Math.floor(seed)) % 2147483647;
  if (state === 0) state = 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function createInMemoryStorage(): StorageBackend {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ===================== 17-WAY FORWARD-LOOKING HAZARD FIELD BRAIN =====================

const ENEMY_DEF_BY_ID: ReadonlyMap<string, EnemyDef> = new Map(ENEMIES.map((e) => [e.id, e]));

const NEAR_THREAT_RADIUS_PX = 280;
const NEAR_THREAT_RADIUS_SQ = NEAR_THREAT_RADIUS_PX * NEAR_THREAT_RADIUS_PX;
const NEAR_BODY_RADIUS_PX = 185;
const NEAR_BODY_RADIUS_SQ = NEAR_BODY_RADIUS_PX * NEAR_BODY_RADIUS_PX;
const BULLET_CPA_LOOKAHEAD_SEC = 0.55;
const WALL_MARGIN_PX = 68;
const CORNER_MARGIN_PX = 88;
const SOUP_AURA_HP_THRESHOLD = 0.8;
const SOUP_AURA_URGENT_HP_THRESHOLD = 0.5;
const DEFAULT_FALLBACK_MOVE_SPEED = 230;

/** 17 discrete candidate actions: standstill (0,0) + 16 unit directions every 22.5°. */
const CANDIDATE_DIRS: readonly SteeringVector2D[] = (() => {
  const dirs: SteeringVector2D[] = [{ x: 0, y: 0 }];
  for (let k = 0; k < 16; k += 1) {
    const angle = (k * Math.PI * 2) / 16;
    dirs.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  return dirs;
})();

const ROLLOUT_T0 = 0.1;
const ROLLOUT_T1 = 0.24;
const ROLLOUT_T2 = 0.42;
const ROLLOUT_W0 = 0.3;
const ROLLOUT_W1 = 0.4;
const ROLLOUT_W2 = 0.3;

// Module-level reusable scratch buffers (zero per-tick heap churn for fast 24-wave sims)
interface NearProjectileThreat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  weightMult: number;
}
interface BeamArmThreat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  len: number;
  halfW: number;
  coreHalfW: number;
}
interface RayCorridorThreat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  len: number;
  halfW: number;
  weight: number;
}
interface LungeCorridorThreat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  len: number;
  halfW: number;
  backMargin: number;
  severity: number;
}
interface CircleHazardThreat {
  x: number;
  y: number;
  radius: number;
  severity: number;
}
interface StreamCorridorThreat {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  length: number;
  halfW: number;
  isActive: boolean;
  head: number;
  waveLen: number;
  waveSpd: number;
  severity: number;
}
interface EnemyBodyThreat {
  x: number;
  y: number;
  safeR: number;
  severity: number;
}

const SCRATCH_PROJS: NearProjectileThreat[] = [];
const SCRATCH_BEAMS: BeamArmThreat[] = [];
const SCRATCH_RAYS: RayCorridorThreat[] = [];
const SCRATCH_LUNGES: LungeCorridorThreat[] = [];
const SCRATCH_CIRCLES: CircleHazardThreat[] = [];
const SCRATCH_STREAMS: StreamCorridorThreat[] = [];
const SCRATCH_BODIES: EnemyBodyThreat[] = [];
const SCRATCH_OBSTACLES: RectObstacle[] = [];
const SCRATCH_HAZARD_COSTS = new Float64Array(17);
const SCRATCH_P1X = new Float64Array(17);
const SCRATCH_P1Y = new Float64Array(17);
const SCRATCH_P2X = new Float64Array(17);
const SCRATCH_P2Y = new Float64Array(17);
const SCRATCH_P3X = new Float64Array(17);
const SCRATCH_P3Y = new Float64Array(17);
const SCRATCH_PT = { x: 0, y: 0 };

function segmentIntersectsRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let tMin = 0;
  let tMax = 1;
  if (Math.abs(dx) < 1e-6) {
    if (x0 < rx || x0 > rx + rw) return false;
  } else {
    const invDx = 1 / dx;
    let t1 = (rx - x0) * invDx;
    let t2 = (rx + rw - x0) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  if (Math.abs(dy) < 1e-6) {
    if (y0 < ry || y0 > ry + rh) return false;
  } else {
    const invDy = 1 / dy;
    let t1 = (ry - y0) * invDy;
    let t2 = (ry + rh - y0) * invDy;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  return true;
}

function clipRolloutPoint(
  x: number,
  y: number,
  radius: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  obstacles: readonly RectObstacle[],
  out: { x: number; y: number },
): void {
  let cx = clamp(x, minX, maxX);
  let cy = clamp(y, minY, maxY);
  const rSq = radius * radius;
  for (let i = 0; i < obstacles.length; i += 1) {
    const ob = obstacles[i]!;
    const closestX = clamp(cx, ob.x, ob.x + ob.width);
    const closestY = clamp(cy, ob.y, ob.y + ob.height);
    const dx = cx - closestX;
    const dy = cy - closestY;
    const dSq = dx * dx + dy * dy;
    if (dSq >= rSq) continue;
    if (dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = radius - d;
      cx += (dx / d) * push;
      cy += (dy / d) * push;
    } else {
      const dl = cx - ob.x;
      const dr = ob.x + ob.width - cx;
      const dt = cy - ob.y;
      const db = ob.y + ob.height - cy;
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) cx = ob.x - radius;
      else if (m === dr) cx = ob.x + ob.width + radius;
      else if (m === dt) cy = ob.y - radius;
      else cy = ob.y + ob.height + radius;
    }
  }
  out.x = clamp(cx, minX, maxX);
  out.y = clamp(cy, minY, maxY);
}

function evaluateSpatialHazardAtPoint(
  qx: number,
  qy: number,
  tSec: number,
  playerRadius: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): number {
  let cost = 0;

  // 1) Starlight Boss cross-beam corridors (instant-hit priority)
  for (let i = 0; i < SCRATCH_BEAMS.length; i += 1) {
    const b = SCRATCH_BEAMS[i]!;
    const relX = qx - b.x;
    const relY = qy - b.y;
    const along = relX * b.dx + relY * b.dy;
    if (along < -playerRadius * 0.5 || along > b.len + playerRadius + 12) continue;
    const perp = Math.abs(relX * -b.dy + relY * b.dx);
    if (perp >= b.halfW) continue;
    const frac = 1 - perp / b.halfW;
    cost += perp <= b.coreHalfW ? 320 + frac * 180 : frac * 165;
  }

  // 2) Telegraphed & executing lunges (Boss / Elite / Tier-2 mob / Charger)
  for (let i = 0; i < SCRATCH_LUNGES.length; i += 1) {
    const l = SCRATCH_LUNGES[i]!;
    const relX = qx - l.x;
    const relY = qy - l.y;
    const along = relX * l.dx + relY * l.dy;
    if (along < -l.backMargin || along > l.len + playerRadius + 24) continue;
    const perp = Math.abs(relX * -l.dy + relY * l.dx);
    if (perp >= l.halfW) continue;
    cost += l.severity * (0.45 + 0.55 * (1 - perp / l.halfW));
  }

  // 3) Locked fan / ring telegraph rays & imminent trap burst rays
  for (let i = 0; i < SCRATCH_RAYS.length; i += 1) {
    const ray = SCRATCH_RAYS[i]!;
    const relX = qx - ray.x;
    const relY = qy - ray.y;
    const along = relX * ray.dx + relY * ray.dy;
    if (along < -8 || along > ray.len) continue;
    const perp = Math.abs(relX * -ray.dy + relY * ray.dx);
    if (perp >= ray.halfW) continue;
    const distScale = along < 150 ? 1.15 : 0.9;
    cost += (1 - perp / ray.halfW) * ray.weight * distScale;
  }

  // 4) Circular AoEs, snappers, and circular traps
  for (let i = 0; i < SCRATCH_CIRCLES.length; i += 1) {
    const c = SCRATCH_CIRCLES[i]!;
    const dx = qx - c.x;
    const dy = qy - c.y;
    const dSq = dx * dx + dy * dy;
    if (dSq >= c.radius * c.radius) continue;
    const dist = Math.sqrt(dSq);
    cost += c.severity * (0.38 + 0.62 * (1 - dist / c.radius));
  }

  // 5) Sewer stream channels (with rolling wave lookahead)
  for (let i = 0; i < SCRATCH_STREAMS.length; i += 1) {
    const s = SCRATCH_STREAMS[i]!;
    const relX = qx - s.x;
    const relY = qy - s.y;
    const along = relX * s.dirX + relY * s.dirY;
    const segStart = s.isActive ? Math.max(0, s.head + s.waveSpd * tSec - s.waveLen) - 18 : -18;
    const segEnd = s.isActive
      ? Math.min(s.length, s.head + s.waveSpd * tSec + 85) + 18
      : s.length + 18;
    if (along < segStart || along > segEnd) continue;
    const perp = Math.abs(relX * -s.dirY + relY * s.dirX);
    if (perp >= s.halfW) continue;
    cost += s.severity * (0.4 + 0.6 * (1 - perp / s.halfW));
  }

  // 6) Nearby enemy personal space / contact damage
  for (let i = 0; i < SCRATCH_BODIES.length; i += 1) {
    const b = SCRATCH_BODIES[i]!;
    const dx = qx - b.x;
    const dy = qy - b.y;
    const dSq = dx * dx + dy * dy;
    if (dSq >= b.safeR * b.safeR) continue;
    const dist = Math.sqrt(dSq);
    cost += b.severity * (1 - dist / b.safeR);
  }

  // 7) Wall proximity + corner death-trap重罚 (keeps bot looping cleanly in open mid-arena)
  const dX = Math.min(qx - minX, maxX - qx);
  const dY = Math.min(qy - minY, maxY - qy);
  if (dX < WALL_MARGIN_PX) {
    const tx = (WALL_MARGIN_PX - dX) / WALL_MARGIN_PX;
    cost += tx * tx * 24 + tx * 5;
  }
  if (dY < WALL_MARGIN_PX) {
    const ty = (WALL_MARGIN_PX - dY) / WALL_MARGIN_PX;
    cost += ty * ty * 24 + ty * 5;
  }
  if (dX < CORNER_MARGIN_PX && dY < CORNER_MARGIN_PX) {
    const cx = (CORNER_MARGIN_PX - dX) / CORNER_MARGIN_PX;
    const cy = (CORNER_MARGIN_PX - dY) / CORNER_MARGIN_PX;
    cost += cx * cy * 62;
  }

  // 8) Solid obstacle hugging penalty
  const obsMargin = playerRadius + 22;
  const obsMarginSq = obsMargin * obsMargin;
  for (let i = 0; i < SCRATCH_OBSTACLES.length; i += 1) {
    const ob = SCRATCH_OBSTACLES[i]!;
    const closestX = clamp(qx, ob.x, ob.x + ob.width);
    const closestY = clamp(qy, ob.y, ob.y + ob.height);
    const dx = qx - closestX;
    const dy = qy - closestY;
    const dSq = dx * dx + dy * dy;
    if (dSq >= obsMarginSq) continue;
    const dist = Math.sqrt(dSq);
    const to = (obsMargin - dist) / obsMargin;
    cost += to * to * 18 + to * 4;
  }

  return cost;
}

/**
 * Computes an optimal movement steering vector `(vx, vy)` via 17-way forward-looking
 * hazard-field rollout (`16` unit directions every `22.5°` + standstill `(0, 0)`):
 * 1. Pre-filters nearby active threats in one pass (projectiles <= 280px, active/telegraphed
 *    traps, Boss star beams, locked fan/ring rays, lunges, snappers, nearby enemy bodies).
 * 2. Rolls out each candidate at `t = 0.10s, 0.24s, 0.42s` using real player `moveSpeed`
 *    clipped to walkable room bounds & solid obstacles.
 * 3. Scores `totalScore = objectiveUtility - hazardCost` with relative-velocity CPA bullet
 *    gap-threading (Boss bullets 1.45x & ignore pillars), corner anti-trap, crisis-priority
 *    down-weighting, open-center tangential kiting, Soup Patrol aura healing, pure gold pickup,
 *    and anti-jitter hysteresis from `prevSteer`.
 */
export function computeAiSteeringVector(
  obs: RogueliteArenaObservation,
  _tickCount: number,
  prevSteer?: SteeringVector2D,
): SteeringVector2D {
  const {
    player,
    layout,
    enemies,
    enemyProjectiles,
    traps,
    lootDrops,
    goblinSummons,
    attackRange,
  } = obs;
  const px = player.x;
  const py = player.y;
  const pr = player.radius;
  const moveSpeed =
    Number.isFinite(obs.moveSpeed) && obs.moveSpeed > 0
      ? obs.moveSpeed
      : DEFAULT_FALLBACK_MOVE_SPEED;

  const minX = Math.max(
    layout.wallThickness + pr,
    layout.walkableMinX !== undefined ? layout.walkableMinX + pr : layout.wallThickness + pr,
  );
  const maxX = Math.max(
    minX,
    Math.min(
      layout.width - layout.wallThickness - pr,
      layout.walkableMaxX !== undefined
        ? layout.walkableMaxX - pr
        : layout.width - layout.wallThickness - pr,
    ),
  );
  const minY = Math.max(
    layout.wallThickness + pr,
    layout.walkableMinY !== undefined ? layout.walkableMinY + pr : layout.wallThickness + pr,
  );
  const maxY = Math.max(
    minY,
    Math.min(
      layout.height - layout.wallThickness - pr,
      layout.walkableMaxY !== undefined
        ? layout.walkableMaxY - pr
        : layout.height - layout.wallThickness - pr,
    ),
  );
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  // Clear reusable threat buffers
  SCRATCH_PROJS.length = 0;
  SCRATCH_BEAMS.length = 0;
  SCRATCH_RAYS.length = 0;
  SCRATCH_LUNGES.length = 0;
  SCRATCH_CIRCLES.length = 0;
  SCRATCH_STREAMS.length = 0;
  SCRATCH_BODIES.length = 0;
  SCRATCH_OBSTACLES.length = 0;

  // Pre-collect solid obstacles
  for (let i = 0; i < layout.obstacles.length; i += 1) {
    const ob = layout.obstacles[i]!;
    if (ob.solid) SCRATCH_OBSTACLES.push(ob);
  }

  // Pre-filter nearby enemy projectiles (<= 280px)
  for (let i = 0; i < enemyProjectiles.length; i += 1) {
    const proj = enemyProjectiles[i]!;
    const rx = proj.x - px;
    const ry = proj.y - py;
    if (rx * rx + ry * ry > NEAR_THREAT_RADIUS_SQ) continue;

    let weightMult = proj.isBossProjectile ? 1.45 : 1.0;
    // Non-boss projectiles are blocked by solid pillars; Boss projectiles pierce internal pillars
    if (!proj.isBossProjectile && SCRATCH_OBSTACLES.length > 0) {
      let blocked = false;
      for (let o = 0; o < SCRATCH_OBSTACLES.length; o += 1) {
        const ob = SCRATCH_OBSTACLES[o]!;
        if (segmentIntersectsRect(proj.x, proj.y, px, py, ob.x, ob.y, ob.width, ob.height)) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        weightMult *= 0.3;
      }
    }
    SCRATCH_PROJS.push({
      x: proj.x,
      y: proj.y,
      vx: proj.vx,
      vy: proj.vy,
      radius: proj.radius,
      weightMult,
    });
  }

  // Pre-filter active / telegraphed traps
  for (let i = 0; i < traps.length; i += 1) {
    const trap = traps[i]!;
    if (trap.phase !== 'telegraph' && trap.phase !== 'active') continue;
    if (trap.mechanic === 'none' || trap.mechanic === 'carnivorous_ambush') continue;

    if (trap.mechanic === 'sewer_stream') {
      SCRATCH_STREAMS.push({
        x: trap.x,
        y: trap.y,
        dirX: trap.dirX,
        dirY: trap.dirY,
        length: trap.length,
        halfW: trap.halfWidth + pr + 26,
        isActive: trap.phase === 'active',
        head: trap.waveHeadDist ?? 0,
        waveLen: trap.waveLength ?? 150,
        waveSpd: trap.waveSpeed ?? 220,
        severity: trap.phase === 'active' ? 155 : 95,
      });
    } else {
      const dx = trap.x - px;
      const dy = trap.y - py;
      const avoidR = trap.radius + pr + 30;
      const scanR = avoidR + 140;
      if (dx * dx + dy * dy <= scanR * scanR) {
        SCRATCH_CIRCLES.push({
          x: trap.x,
          y: trap.y,
          radius: avoidR,
          severity: trap.phase === 'active' ? 145 : 95,
        });
      }
    }

    // Imminent trap burst rays during telegraph
    if (
      trap.phase === 'telegraph' &&
      trap.pendingBurst === true &&
      trap.pendingBurstAngles &&
      trap.pendingBurstAngles.length > 0 &&
      trap.phaseTimerSec <= 0.75
    ) {
      const dx = trap.x - px;
      const dy = trap.y - py;
      if (dx * dx + dy * dy <= NEAR_THREAT_RADIUS_SQ) {
        const dur = Math.max(0.15, trap.telegraphSec || 0.9);
        const prog = clamp(1 - trap.phaseTimerSec / dur, 0, 1);
        for (let k = 0; k < trap.pendingBurstAngles.length; k += 1) {
          const ang = trap.pendingBurstAngles[k]!;
          SCRATCH_RAYS.push({
            x: trap.x,
            y: trap.y,
            dx: Math.cos(ang),
            dy: Math.sin(ang),
            len: 230,
            halfW: pr + 14,
            weight: 38 * (0.5 + 0.8 * prog),
          });
        }
      }
    }
  }

  // Pre-filter enemies: telegraphs, beams, lunges, snappers, personal space, & focus target
  let primaryTarget = null as (typeof enemies)[number] | null;
  let primaryDist = Infinity;
  let bossTarget = null as (typeof enemies)[number] | null;
  let bossDist = Infinity;

  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i]!;
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - px;
    const dy = enemy.y - py;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);

    if (enemy.isBoss) {
      bossTarget = enemy;
      bossDist = dist;
    }
    if (dist < primaryDist) {
      primaryDist = dist;
      primaryTarget = enemy;
    }

    // A) 8-3 Starlight Maitre star_cross_beam telegraph
    const isStarBeamBoss =
      enemy.isBoss &&
      (enemy.bossPattern === 'star_cross_beam' || enemy.bossId === 'boss_starlight_maitre');
    if (isStarBeamBoss && enemy.bossSkillPhase === 'telegraph') {
      const armCount = enemy.bossBeamArmCount ?? 4;
      const beamLen = enemy.bossBeamLengthPx ?? 310;
      const crossBaseAngle = (enemy.bossSkillCount ?? 0) % 2 === 0 ? 0 : Math.PI / armCount;
      const halfW = 26 + pr + 14;
      const coreHalfW = 26 + pr + 4;
      for (let k = 0; k < armCount; k += 1) {
        const ang = crossBaseAngle + (k * Math.PI * 2) / armCount;
        SCRATCH_BEAMS.push({
          x: enemy.x,
          y: enemy.y,
          dx: Math.cos(ang),
          dy: Math.sin(ang),
          len: beamLen,
          halfW,
          coreHalfW,
        });
      }
    }

    // B) Locked fan / ring telegraph rays (Boss / Elite / Tier-3 ranged mobs)
    if (
      (enemy.telegraphKind === 'fan' || enemy.telegraphKind === 'ring') &&
      enemy.telegraphAngles &&
      enemy.telegraphAngles.length > 0 &&
      dist <= 440
    ) {
      const dur = Math.max(
        0.15,
        enemy.telegraphDurationSec ?? (enemy.isBoss ? 0.8 : enemy.isElite ? 0.65 : 0.45),
      );
      const rem = enemy.isBoss
        ? Math.max(0, enemy.bossSkillTimerSec ?? 0)
        : enemy.isElite
          ? Math.max(0, enemy.eliteAttackTimerSec ?? 0)
          : Math.max(0, enemy.rogueliteShotTelegraphSec ?? 0);
      const prog = clamp(1 - rem / dur, 0, 1);
      const roleMult = enemy.isBoss ? 1.35 : enemy.isElite ? 1.15 : 0.95;
      const rayWeight = 58 * (0.55 + 0.95 * prog) * roleMult;
      const rayHalfW = pr + (enemy.isBoss ? 18 : 14);
      for (let k = 0; k < enemy.telegraphAngles.length; k += 1) {
        const ang = enemy.telegraphAngles[k]!;
        SCRATCH_RAYS.push({
          x: enemy.x,
          y: enemy.y,
          dx: Math.cos(ang),
          dy: Math.sin(ang),
          len: 300,
          halfW: rayHalfW,
          weight: rayWeight,
        });
      }
    }

    // C) Telegraphed & executing lunges
    const isTelegraphedLunge = enemy.telegraphKind === 'lunge';
    const isExecutingLunge = enemy.chargePhase === 'charging' || enemy.chargePhase === 'dashing';
    const def =
      !enemy.isBoss && enemy.chargePhase === 'telegraph' && !enemy.telegraphKind
        ? ENEMY_DEF_BY_ID.get(enemy.defId)
        : undefined;
    const isLegacyChargerTelegraph = def?.aiType === 'charger';

    if (isTelegraphedLunge || isExecutingLunge || isLegacyChargerTelegraph) {
      let ldx = enemy.chargeDirX;
      let ldy = enemy.chargeDirY;
      if (enemy.telegraphAngles && enemy.telegraphAngles.length > 0) {
        const ang = enemy.telegraphAngles[0]!;
        ldx = Math.cos(ang);
        ldy = Math.sin(ang);
      } else {
        const dLen = Math.hypot(ldx, ldy);
        if (dLen > 1e-3) {
          ldx /= dLen;
          ldy /= dLen;
        } else if (dist > 1e-3) {
          ldx = -dx / dist;
          ldy = -dy / dist;
        } else {
          ldx = 1;
          ldy = 0;
        }
      }
      const lungeLen = enemy.telegraphRangePx ?? (enemy.isBoss ? 260 : enemy.isElite ? 175 : 135);
      const halfW = pr + enemy.radius + (enemy.isBoss ? 26 : 22);
      const severity =
        (isExecutingLunge ? 190 : 145) * (enemy.isBoss ? 1.35 : enemy.isElite ? 1.15 : 1.0);
      SCRATCH_LUNGES.push({
        x: enemy.x,
        y: enemy.y,
        dx: ldx,
        dy: ldy,
        len: lungeLen,
        halfW,
        backMargin: enemy.radius,
        severity,
      });
    }

    // D) Circular AoE telegraph & snapper bite zone
    if (enemy.telegraphKind === 'aoe') {
      SCRATCH_CIRCLES.push({
        x: enemy.x,
        y: enemy.y,
        radius: enemy.radius * 2.4 + pr + 14,
        severity: enemy.isBoss ? 175 : 130,
      });
    } else if (def?.aiType === 'snapper') {
      const snapR = (def.aiParams?.['snapRange'] ?? 84) + pr + 16;
      SCRATCH_CIRCLES.push({
        x: enemy.x,
        y: enemy.y,
        radius: snapR,
        severity: 145,
      });
    }

    // E) Nearby body / contact avoidance
    if (distSq <= NEAR_BODY_RADIUS_SQ) {
      const isActivelyAttacking =
        enemy.chargePhase === 'telegraph' ||
        enemy.chargePhase === 'charging' ||
        enemy.chargePhase === 'dashing' ||
        enemy.bossSkillPhase === 'telegraph' ||
        enemy.bossSkillPhase === 'executing';
      if (enemy.contactDamage > 0 || isActivelyAttacking) {
        SCRATCH_BODIES.push({
          x: enemy.x,
          y: enemy.y,
          safeR: pr + enemy.radius + (enemy.isBoss ? 44 : 30),
          severity: enemy.isBoss ? 90 : 54,
        });
      } else {
        SCRATCH_BODIES.push({
          x: enemy.x,
          y: enemy.y,
          safeR: pr + enemy.radius + 6,
          severity: 8,
        });
      }
    }
  }

  // Evaluate 3 rollout points + total hazard cost for all 17 candidates
  let minHazard = Infinity;
  for (let c = 0; c < CANDIDATE_DIRS.length; c += 1) {
    const dir = CANDIDATE_DIRS[c]!;
    const stepVx = dir.x * moveSpeed;
    const stepVy = dir.y * moveSpeed;

    clipRolloutPoint(
      px + stepVx * ROLLOUT_T0,
      py + stepVy * ROLLOUT_T0,
      pr,
      minX,
      maxX,
      minY,
      maxY,
      SCRATCH_OBSTACLES,
      SCRATCH_PT,
    );
    const p1x = SCRATCH_PT.x;
    const p1y = SCRATCH_PT.y;
    SCRATCH_P1X[c] = p1x;
    SCRATCH_P1Y[c] = p1y;

    clipRolloutPoint(
      px + stepVx * ROLLOUT_T1,
      py + stepVy * ROLLOUT_T1,
      pr,
      minX,
      maxX,
      minY,
      maxY,
      SCRATCH_OBSTACLES,
      SCRATCH_PT,
    );
    const p2x = SCRATCH_PT.x;
    const p2y = SCRATCH_PT.y;
    SCRATCH_P2X[c] = p2x;
    SCRATCH_P2Y[c] = p2y;

    clipRolloutPoint(
      px + stepVx * ROLLOUT_T2,
      py + stepVy * ROLLOUT_T2,
      pr,
      minX,
      maxX,
      minY,
      maxY,
      SCRATCH_OBSTACLES,
      SCRATCH_PT,
    );
    const p3x = SCRATCH_PT.x;
    const p3y = SCRATCH_PT.y;
    SCRATCH_P3X[c] = p3x;
    SCRATCH_P3Y[c] = p3y;

    // Effective velocity clipped by walls/obstacles so wall-blocked moves cannot fake bullet dodges
    const effVx = c === 0 ? 0 : (p2x - px) / ROLLOUT_T1;
    const effVy = c === 0 ? 0 : (p2y - py) / ROLLOUT_T1;

    let hazard = 0;

    // Relative-velocity CPA across all nearby projectiles (lookahead 0.55s)
    for (let i = 0; i < SCRATCH_PROJS.length; i += 1) {
      const proj = SCRATCH_PROJS[i]!;
      const rx = proj.x - px;
      const ry = proj.y - py;
      const rvx = proj.vx - effVx;
      const rvy = proj.vy - effVy;
      const rv2 = rvx * rvx + rvy * rvy;
      const tCpa =
        rv2 > 1e-3 ? clamp(-(rx * rvx + ry * rvy) / rv2, 0, BULLET_CPA_LOOKAHEAD_SEC) : 0;
      const cx = rx + rvx * tCpa;
      const cy = ry + rvy * tCpa;
      let bestDist = Math.hypot(cx, cy);

      // Also cross-check actual clipped position at t = 0.10s for immediate wall-slide impacts
      const d1 = Math.hypot(
        proj.x + proj.vx * ROLLOUT_T0 - p1x,
        proj.y + proj.vy * ROLLOUT_T0 - p1y,
      );
      let effectiveT = tCpa;
      if (d1 < bestDist) {
        bestDist = d1;
        effectiveT = ROLLOUT_T0;
      }

      const hitR = pr + proj.radius;
      const coreR = hitR + 6;
      const dangerR = hitR + 32;
      if (bestDist < dangerR) {
        const timeUrgency = 1.38 - 0.85 * (effectiveT / BULLET_CPA_LOOKAHEAD_SEC);
        if (bestDist <= coreR) {
          hazard += (135 + (coreR - bestDist) * 5.0) * timeUrgency * proj.weightMult;
        } else {
          const ratio = (dangerR - bestDist) / (dangerR - coreR);
          hazard += (ratio * ratio * 58 + ratio * 12) * timeUrgency * proj.weightMult;
        }
      }
    }

    // Spatial hazards averaged across the 3 forward rollout points
    hazard +=
      evaluateSpatialHazardAtPoint(p1x, p1y, ROLLOUT_T0, pr, minX, maxX, minY, maxY) * ROLLOUT_W0 +
      evaluateSpatialHazardAtPoint(p2x, p2y, ROLLOUT_T1, pr, minX, maxX, minY, maxY) * ROLLOUT_W1 +
      evaluateSpatialHazardAtPoint(p3x, p3y, ROLLOUT_T2, pr, minX, maxX, minY, maxY) * ROLLOUT_W2;

    // Penalize grinding face-first into a wall/obstacle when sliding options exist
    if (c > 0) {
      const movedDist = Math.hypot(p2x - px, p2y - py);
      if (movedDist < moveSpeed * ROLLOUT_T1 * 0.35) {
        hazard += 11;
      }
    }

    SCRATCH_HAZARD_COSTS[c] = hazard;
    if (hazard < minHazard) {
      minHazard = hazard;
    }
  }

  // Crisis priority down-weighting: survival always overrides offense/gold when threatened
  const standHazard = SCRATCH_HAZARD_COSTS[0]!;
  const crisisPressure = clamp(standHazard / 48, 0, 1);
  const objectiveScale = 1 - 0.82 * crisisPressure;

  // Prepare objective context
  const focusEnemy = bossTarget ?? primaryTarget;
  const focusDist = bossTarget ? bossDist : primaryDist;
  const hpRatio = obs.maxHp > 0 ? obs.hp / obs.maxHp : 1;

  let prevDirX = 0;
  let prevDirY = 0;
  let hasPrevDir = false;
  if (prevSteer) {
    const pLen = Math.hypot(prevSteer.x, prevSteer.y);
    if (pLen > 0.1) {
      prevDirX = prevSteer.x / pLen;
      prevDirY = prevSteer.y / pLen;
      hasPrevDir = true;
    }
  }

  // Precompute focus kiting tangent pointing toward open mid-arena space
  const isRangedStyle = obs.combatStyle === 'ranged';
  let lowRange = isRangedStyle ? Math.max(155, attackRange * 0.52) : attackRange * 0.72;
  let highRange = isRangedStyle ? Math.min(340, attackRange * 0.88) : attackRange * 0.95;
  let tanX = 0;
  let tanY = 0;
  let focusErr0 = 0;
  if (focusEnemy && focusDist > 1e-2) {
    const isBossTelegraphingOrExecuting =
      Boolean(focusEnemy.isBoss) &&
      (focusEnemy.bossSkillPhase === 'telegraph' || focusEnemy.bossSkillPhase === 'executing');
    if (isBossTelegraphingOrExecuting) {
      if (isRangedStyle) {
        lowRange = Math.max(lowRange, 200);
        highRange = Math.max(highRange, Math.min(380, attackRange * 0.96));
      } else {
        lowRange = Math.max(attackRange * 0.92, 138);
        highRange = Math.max(attackRange * 1.18, 182);
      }
    }
    focusErr0 =
      focusDist < lowRange
        ? lowRange - focusDist
        : focusDist > highRange
          ? focusDist - highRange
          : 0;

    const toEx = (focusEnemy.x - px) / focusDist;
    const toEy = (focusEnemy.y - py) / focusDist;
    const tAx = -toEy;
    const tAy = toEx;
    const dotCenter = tAx * (centerX - px) + tAy * (centerY - py);
    let sign = 1;
    if (Math.abs(dotCenter) > 28) {
      sign = dotCenter >= 0 ? 1 : -1;
    } else if (hasPrevDir) {
      const dotPrev = tAx * prevDirX + tAy * prevDirY;
      sign = dotPrev >= 0 ? 1 : -1;
    }
    tanX = tAx * sign;
    tanY = tAy * sign;
  }

  // Precompute nearest Soup Patrol goblin heal aura (active when hpRatio < 0.80)
  let nearestSoup = null as (typeof goblinSummons)[number] | null;
  let nearestSoupDist = Infinity;
  let soupHealRadius = 0;
  let soupWeight = 0;
  if (hpRatio < SOUP_AURA_HP_THRESHOLD && goblinSummons.length > 0) {
    for (let i = 0; i < goblinSummons.length; i += 1) {
      const s = goblinSummons[i]!;
      if (s.kind !== 'soup_patrol') continue;
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < nearestSoupDist) {
        nearestSoupDist = d;
        nearestSoup = s;
      }
    }
    if (nearestSoup) {
      soupHealRadius =
        nearestSoup.healRadiusPx ?? ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[nearestSoup.tier];
      soupWeight =
        hpRatio < SOUP_AURA_URGENT_HP_THRESHOLD
          ? 28 + (SOUP_AURA_URGENT_HP_THRESHOLD - hpRatio) * 38
          : 11 +
            ((SOUP_AURA_HP_THRESHOLD - hpRatio) /
              (SOUP_AURA_HP_THRESHOLD - SOUP_AURA_URGENT_HP_THRESHOLD)) *
              14;
    }
  }

  // Precompute nearest pure-gold drop (`rogueliteGold > 0` only; XP is granted directly on kill)
  let nearestGold = null as (typeof lootDrops)[number] | null;
  let nearestGoldDist = Infinity;
  if (lootDrops.length > 0) {
    for (let i = 0; i < lootDrops.length; i += 1) {
      const drop = lootDrops[i]!;
      if ((drop.rogueliteGold ?? 0) <= 0) continue;
      const d = Math.hypot(drop.x - px, drop.y - py);
      if (d < nearestGoldDist && d < 320) {
        nearestGoldDist = d;
        nearestGold = drop;
      }
    }
  }

  const moveStepRef = Math.max(18, moveSpeed * ROLLOUT_T1);
  const centerDist0 = Math.hypot(centerX - px, centerY - py);
  const soupCrisisScale = 1 - 0.55 * crisisPressure;

  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let c = 0; c < CANDIDATE_DIRS.length; c += 1) {
    const dir = CANDIDATE_DIRS[c]!;
    const p2x = SCRATCH_P2X[c]!;
    const p2y = SCRATCH_P2Y[c]!;
    const hazard = SCRATCH_HAZARD_COSTS[c]!;

    let objUtil = 0;

    // 1) Smart kiting & tangential strafing around focus enemy
    if (focusEnemy) {
      const d2 = Math.hypot(focusEnemy.x - p2x, focusEnemy.y - p2y);
      const err2 = d2 < lowRange ? lowRange - d2 : d2 > highRange ? d2 - highRange : 0;
      if (focusErr0 > 2) {
        objUtil += clamp((focusErr0 - err2) / moveStepRef, -1, 1) * 14.5;
      }
      if (err2 <= 4) {
        objUtil += 4.2;
      } else {
        objUtil += 4.2 * Math.exp(-err2 / 65);
      }

      // Tangential orbiting biased toward open mid-arena
      if (c > 0) {
        const dotTan = dir.x * tanX + dir.y * tanY;
        const orbitWeight = focusErr0 <= 24 ? 8.8 : 4.2;
        objUtil += dotTan * orbitWeight;
      }

      // Gentle bias toward open center when drifting near edges
      if (centerDist0 > 130) {
        const centerDist2 = Math.hypot(centerX - p2x, centerY - p2y);
        objUtil += clamp((centerDist0 - centerDist2) / moveStepRef, -1, 1) * 2.4;
      }
    } else if (!nearestSoup && centerDist0 > 55) {
      const centerDist2 = Math.hypot(centerX - p2x, centerY - p2y);
      objUtil += clamp((centerDist0 - centerDist2) / moveStepRef, -1, 1) * 5.0;
    }

    // 2) Low-priority pure gold pickup attraction
    if (nearestGold && nearestGoldDist > 8) {
      const dGold2 = Math.hypot(nearestGold.x - p2x, nearestGold.y - p2y);
      const goldWeight = hpRatio < SOUP_AURA_URGENT_HP_THRESHOLD ? 2.2 : 5.6;
      objUtil += clamp((nearestGoldDist - dGold2) / moveStepRef, -1, 1) * goldWeight;
    }

    // 3) Soup Patrol goblin heal-aura attraction (high priority when injured, still yielding to lethal hazards)
    let soupBonus = 0;
    if (nearestSoup) {
      const dSoup2 = Math.hypot(nearestSoup.x - p2x, nearestSoup.y - p2y);
      const innerR = soupHealRadius * 0.78;
      if (nearestSoupDist > innerR) {
        soupBonus += clamp((nearestSoupDist - dSoup2) / moveStepRef, -1, 1) * soupWeight;
      } else if (dSoup2 <= soupHealRadius * 0.9) {
        soupBonus += soupWeight * 0.55;
      } else {
        soupBonus -= soupWeight * 0.35;
      }
      soupBonus *= soupCrisisScale;
    }

    // 4) Anti-jitter hysteresis (decays under hazard so emergency dodges stay crisp)
    let hysteresis = 0;
    if (hasPrevDir && c > 0) {
      const dotPrev = dir.x * prevDirX + dir.y * prevDirY;
      hysteresis = (dotPrev * 2.1) / (1 + hazard * 0.04);
    } else if (c === 0 && focusEnemy) {
      // Slight bias against standing idle during combat unless standing still is genuinely safer
      hysteresis = -0.8;
    }

    const totalScore = objUtil * objectiveScale + soupBonus + hysteresis - hazard;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestIdx = c;
    }
  }

  return CANDIDATE_DIRS[bestIdx]!;
}

// ===================== ARCHETYPE BUILD EVALUATION =====================

interface StatWeightProfile {
  readonly maxHp: number;
  readonly hpRegenPerSec: number;
  readonly armor: number;
  readonly dodgePct: number;
  readonly flatDamage: number;
  readonly damagePct: number;
  readonly attackSpeedPct: number;
  readonly critChancePct: number;
  readonly critDamagePct: number;
  readonly lifestealPct: number;
  readonly moveSpeedPct: number;
  readonly attackRangePct: number;
  readonly pickupRadiusPct: number;
  readonly luck: number;
  readonly skillCooldownPct: number;
  readonly summonPowerPct: number;
  readonly shopDiscountPct: number;
  readonly enemyBulletSpeedPct: number;
}

interface WavePressureContext {
  readonly prevWaveMinHpRatio: number;
  readonly prevWaveHitsTaken: number;
  readonly prevBossKillTimeSec: number | null;
}

interface AdaptiveWeights {
  readonly survivalPressure: number;
  readonly defenseMult: number;
  readonly offenseMult: number;
  readonly economyMult: number;
}

function computeAdaptiveWeights(
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
  pressure: WavePressureContext,
): AdaptiveWeights {
  let rawPressure = 0;
  if (pressure.prevWaveMinHpRatio < 0.35 || pressure.prevWaveHitsTaken >= 6) {
    rawPressure += 0.72;
  } else if (pressure.prevWaveMinHpRatio < 0.5 || pressure.prevWaveHitsTaken >= 4) {
    rawPressure += 0.45;
  } else if (pressure.prevWaveMinHpRatio < 0.65 || pressure.prevWaveHitsTaken >= 3) {
    rawPressure += 0.2;
  }

  // Mid/late fragility guard (Wave >= 8)
  if (waveNumber >= 8) {
    const targetHp = archetype === 'glass_cannon' ? 78 + waveNumber * 4.2 : 95 + waveNumber * 7.2;
    const targetArmor =
      archetype === 'glass_cannon' ? 2 + waveNumber * 0.35 : 4 + waveNumber * 0.78;
    if (stats.maxHp < targetHp * 0.85) {
      rawPressure += stats.maxHp < targetHp * 0.65 ? 0.38 : 0.22;
    }
    if (stats.armor < targetArmor * 0.65) {
      rawPressure += 0.18;
    }
  }

  const maxPressure = archetype === 'glass_cannon' ? 0.62 : 1.0;
  const survivalPressure = clamp(rawPressure, 0, maxPressure);

  const defenseScale = archetype === 'glass_cannon' ? 0.6 : 0.9;
  const defenseMult = 1 + survivalPressure * defenseScale;

  let offenseMult = 1.0;
  let economyMult = 1.0;
  if (pressure.prevWaveMinHpRatio >= 0.78 && pressure.prevWaveHitsTaken <= 2) {
    offenseMult += 0.18;
    economyMult += 0.12;
  } else if (survivalPressure >= 0.55) {
    offenseMult -= 0.08;
  }
  if (pressure.prevBossKillTimeSec !== null && pressure.prevBossKillTimeSec > 34) {
    offenseMult += 0.18;
  }

  return {
    survivalPressure,
    defenseMult,
    offenseMult: clamp(offenseMult, 0.85, 1.38),
    economyMult,
  };
}

const STAT_WEIGHTS_BY_ARCHETYPE: Readonly<Record<RogueliteAiArchetype, StatWeightProfile>> = {
  balanced: {
    maxHp: 0.68,
    hpRegenPerSec: 6.8,
    armor: 3.8,
    dodgePct: 125,
    flatDamage: 3.5,
    damagePct: 102,
    attackSpeedPct: 95,
    critChancePct: 108,
    critDamagePct: 48,
    lifestealPct: 155,
    moveSpeedPct: 72,
    attackRangePct: 54,
    pickupRadiusPct: 22,
    luck: 0.95,
    skillCooldownPct: 46,
    summonPowerPct: 42,
    shopDiscountPct: 82,
    enemyBulletSpeedPct: -92,
  },
  glass_cannon: {
    maxHp: 0.22,
    hpRegenPerSec: 2.2,
    armor: 1.2,
    dodgePct: 52,
    flatDamage: 5.8,
    damagePct: 168,
    attackSpeedPct: 158,
    critChancePct: 185,
    critDamagePct: 100,
    lifestealPct: 110,
    moveSpeedPct: 58,
    attackRangePct: 48,
    pickupRadiusPct: 14,
    luck: 0.88,
    skillCooldownPct: 38,
    summonPowerPct: 32,
    shopDiscountPct: 62,
    enemyBulletSpeedPct: -48,
  },
  summoner: {
    maxHp: 0.72,
    hpRegenPerSec: 6.0,
    armor: 3.6,
    dodgePct: 120,
    flatDamage: 3.0,
    damagePct: 78,
    attackSpeedPct: 62,
    critChancePct: 72,
    critDamagePct: 34,
    lifestealPct: 100,
    moveSpeedPct: 78,
    attackRangePct: 38,
    pickupRadiusPct: 28,
    luck: 1.25,
    skillCooldownPct: 158,
    summonPowerPct: 152,
    shopDiscountPct: 105,
    enemyBulletSpeedPct: -96,
  },
};

const SPECIAL_EFFECT_BONUS: Readonly<
  Record<RogueliteAiArchetype, Readonly<Record<string, number>>>
> = {
  balanced: {
    burn_on_crit: 16,
    overheal_shield: 18,
    fatal_revive_once: 30,
    wave_clear_interest: 16,
    bounty_pool_boost: 10,
    free_first_reroll: 18,
    bullet_slow_aura: 18,
    trap_damage_halved: 12,
    reflect_projectile_on_slash: 24,
    shockwave_on_hit: 16,
    boss_execute_threshold: 28,
    mythic_crit_starburst: 38,
    mythic_phoenix_aegis: 44,
    mythic_summon_overdrive: 36,
    mythic_chrono_purge: 40,
  },
  glass_cannon: {
    burn_on_crit: 28,
    overheal_shield: 12,
    fatal_revive_once: 22,
    wave_clear_interest: 14,
    bounty_pool_boost: 8,
    free_first_reroll: 15,
    bullet_slow_aura: 10,
    trap_damage_halved: 6,
    reflect_projectile_on_slash: 12,
    shockwave_on_hit: 10,
    boss_execute_threshold: 40,
    mythic_crit_starburst: 52,
    mythic_phoenix_aegis: 34,
    mythic_summon_overdrive: 26,
    mythic_chrono_purge: 32,
  },
  summoner: {
    burn_on_crit: 12,
    overheal_shield: 15,
    fatal_revive_once: 28,
    wave_clear_interest: 20,
    bounty_pool_boost: 12,
    free_first_reroll: 22,
    bullet_slow_aura: 20,
    trap_damage_halved: 14,
    reflect_projectile_on_slash: 18,
    shockwave_on_hit: 20,
    boss_execute_threshold: 22,
    mythic_crit_starburst: 28,
    mythic_phoenix_aegis: 42,
    mythic_summon_overdrive: 58,
    mythic_chrono_purge: 42,
  },
};

const MODULE_BASE_PREFERENCE: Readonly<
  Record<RogueliteAiArchetype, Readonly<Record<RogueliteAutoModuleId, number>>>
> = {
  balanced: {
    mod_chain_lightning_stove: 22,
    mod_bouncing_rolling_pin: 18,
    mod_schnitzel_hammer: 19,
    mod_orbiting_spatulas: 21,
    mod_frost_shaved_ice: 23,
    mod_skewer_crossbow: 24,
    mod_chili_turret_goblin: 22,
    mod_soup_patrol_goblin: 28,
    mod_pepper_mortar_goblin: 22,
  },
  glass_cannon: {
    mod_chain_lightning_stove: 26,
    mod_bouncing_rolling_pin: 20,
    mod_schnitzel_hammer: 17,
    mod_orbiting_spatulas: 16,
    mod_frost_shaved_ice: 27,
    mod_skewer_crossbow: 28,
    mod_chili_turret_goblin: 25,
    mod_soup_patrol_goblin: 14,
    mod_pepper_mortar_goblin: 23,
  },
  summoner: {
    mod_chain_lightning_stove: 20,
    mod_bouncing_rolling_pin: 16,
    mod_schnitzel_hammer: 18,
    mod_orbiting_spatulas: 24,
    mod_frost_shaved_ice: 20,
    mod_skewer_crossbow: 22,
    mod_chili_turret_goblin: 40,
    mod_soup_patrol_goblin: 44,
    mod_pepper_mortar_goblin: 41,
  },
};

function capDecayFactor(current: number, cap: number, delta: number, isLowerCap = false): number {
  if (delta === 0) return 0;
  if (!isLowerCap) {
    if (delta > 0) {
      if (current >= cap - 1e-4) return 0;
      const room = cap - current;
      if (room < delta) return clamp(room / delta, 0, 1) * 0.7;
      if (current >= cap * 0.85) return 0.45;
    }
    return 1;
  }
  // Lower cap (e.g. enemyBulletSpeedMult decreasing toward minEnemyBulletSpeedMult)
  if (delta < 0) {
    if (current <= cap + 1e-4) return 0;
    const room = current - cap;
    if (room < Math.abs(delta)) return clamp(room / Math.abs(delta), 0, 1) * 0.7;
    if (current <= cap * 1.15) return 0.45;
  }
  return 1;
}

function scoreStatDelta(
  delta: RogueliteStatDelta | undefined,
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
  adaptive: AdaptiveWeights,
  combatStyle: RogueliteCombatStyle = DEFAULT_ROGUELITE_COMBAT_STYLE,
): number {
  if (!delta) return 0;
  const w = STAT_WEIGHTS_BY_ARCHETYPE[archetype];
  const isRanged = combatStyle === 'ranged';
  const lateEconomyDecay = waveNumber >= 19 ? 0.25 : waveNumber >= 15 ? 0.55 : 1.0;
  const negDefensePenaltyMult = 1 + adaptive.survivalPressure * 0.85;
  let score = 0;

  if (delta.maxHp) {
    const lowHpBoost =
      stats.maxHp < 78 && delta.maxHp > 0
        ? 1.55
        : archetype !== 'glass_cannon' && waveNumber >= 12 && stats.maxHp < 220 && delta.maxHp > 0
          ? 1.35
          : 1.0;
    const mult = delta.maxHp > 0 ? lowHpBoost * adaptive.defenseMult : negDefensePenaltyMult;
    score += delta.maxHp * w.maxHp * mult;
  }
  if (delta.hpRegenPerSec) {
    const mult = delta.hpRegenPerSec > 0 ? adaptive.defenseMult : negDefensePenaltyMult;
    score += delta.hpRegenPerSec * w.hpRegenPerSec * mult;
  }
  if (delta.armor) {
    const decay = capDecayFactor(
      stats.armorDamageReduction,
      ROGUELITE_STAT_CAPS.maxArmorReduction,
      delta.armor > 0 ? 0.04 : 0,
    );
    const mult = delta.armor > 0 ? decay * adaptive.defenseMult : negDefensePenaltyMult;
    score += delta.armor * w.armor * mult;
  }
  if (delta.dodgePct) {
    const decay = capDecayFactor(stats.dodgePct, ROGUELITE_STAT_CAPS.maxDodgePct, delta.dodgePct);
    const mult = delta.dodgePct > 0 ? decay * adaptive.defenseMult : negDefensePenaltyMult;
    score += delta.dodgePct * w.dodgePct * mult;
  }
  if (delta.flatDamage) {
    score += delta.flatDamage * w.flatDamage * (delta.flatDamage > 0 ? adaptive.offenseMult : 1);
  }
  if (delta.damagePct) {
    score += delta.damagePct * w.damagePct * (delta.damagePct > 0 ? adaptive.offenseMult : 1);
  }
  if (delta.attackSpeedPct) {
    const decay = capDecayFactor(
      stats.attackSpeedMult,
      ROGUELITE_STAT_CAPS.maxAttackSpeedMult,
      delta.attackSpeedPct,
    );
    score +=
      delta.attackSpeedPct *
      w.attackSpeedPct *
      (isRanged ? 1.15 : 1) *
      (delta.attackSpeedPct > 0 ? decay * adaptive.offenseMult : 1);
  }
  if (delta.critChancePct) {
    const decay = capDecayFactor(
      stats.critChancePct,
      ROGUELITE_STAT_CAPS.maxCritChancePct,
      delta.critChancePct,
    );
    score +=
      delta.critChancePct *
      w.critChancePct *
      (isRanged ? 1.15 : 1) *
      (delta.critChancePct > 0 ? decay * adaptive.offenseMult : 1);
  }
  if (delta.critDamagePct) {
    const decay = capDecayFactor(
      stats.critDamageMult,
      ROGUELITE_STAT_CAPS.maxCritDamageMult,
      delta.critDamagePct,
    );
    const critSynergy = 0.65 + stats.critChancePct * 1.4;
    score +=
      delta.critDamagePct *
      w.critDamagePct *
      decay *
      critSynergy *
      (delta.critDamagePct > 0 ? adaptive.offenseMult : 1);
  }
  if (delta.lifestealPct) {
    const decay = capDecayFactor(
      stats.lifestealPct,
      ROGUELITE_STAT_CAPS.maxLifestealPct,
      delta.lifestealPct,
    );
    const mult = delta.lifestealPct > 0 ? decay * adaptive.defenseMult : 1;
    score += delta.lifestealPct * w.lifestealPct * mult;
  }
  if (delta.moveSpeedPct) {
    const decay = capDecayFactor(
      stats.moveSpeedMult,
      ROGUELITE_STAT_CAPS.maxMoveSpeedMult,
      delta.moveSpeedPct,
    );
    const moveDefenseBoost =
      delta.moveSpeedPct > 0 && stats.moveSpeedMult < 1.25
        ? 1 + adaptive.survivalPressure * 0.4
        : 1;
    score += delta.moveSpeedPct * w.moveSpeedPct * (isRanged ? 1.12 : 1) * decay * moveDefenseBoost;
  }
  if (delta.attackRangePct) {
    const decay = capDecayFactor(
      stats.attackRangeMult,
      ROGUELITE_STAT_CAPS.maxAttackRangeMult,
      delta.attackRangePct,
    );
    score += delta.attackRangePct * w.attackRangePct * (isRanged ? 1.4 : 1) * decay;
  }
  if (delta.pickupRadiusPct) {
    const decay = capDecayFactor(
      stats.pickupRadiusMult,
      ROGUELITE_STAT_CAPS.maxPickupRadiusMult,
      delta.pickupRadiusPct,
    );
    score += delta.pickupRadiusPct * w.pickupRadiusPct * decay;
  }
  if (delta.luck) {
    score += delta.luck * w.luck * lateEconomyDecay * adaptive.economyMult;
  }
  if (delta.skillCooldownPct) {
    const decay = capDecayFactor(
      stats.skillCooldownPct,
      ROGUELITE_STAT_CAPS.maxSkillCooldownPct,
      delta.skillCooldownPct,
    );
    score += delta.skillCooldownPct * w.skillCooldownPct * decay;
  }
  if (delta.summonPowerPct) {
    score += delta.summonPowerPct * w.summonPowerPct * adaptive.offenseMult;
  }
  if (delta.shopDiscountPct) {
    const decay = capDecayFactor(
      stats.shopDiscountPct,
      ROGUELITE_STAT_CAPS.maxShopDiscountPct,
      delta.shopDiscountPct,
    );
    score +=
      delta.shopDiscountPct * w.shopDiscountPct * decay * lateEconomyDecay * adaptive.economyMult;
  }
  if (delta.enemyBulletSpeedPct) {
    const decay = capDecayFactor(
      stats.enemyBulletSpeedMult,
      ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult,
      delta.enemyBulletSpeedPct,
      true,
    );
    const bulletDefMult = delta.enemyBulletSpeedPct < 0 ? adaptive.defenseMult : 1;
    score += delta.enemyBulletSpeedPct * w.enemyBulletSpeedPct * decay * bulletDefMult;
  }

  return score;
}

function scoreLevelUpOption(
  opt: RogueliteLevelUpOption,
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
  adaptive: AdaptiveWeights,
  combatStyle: RogueliteCombatStyle = DEFAULT_ROGUELITE_COMBAT_STYLE,
): number {
  const rarityTieBreaker =
    opt.rarity === 'epic' ? 3 : opt.rarity === 'rare' ? 2 : opt.rarity === 'uncommon' ? 1 : 0;
  return (
    scoreStatDelta(opt.statDelta, archetype, stats, waveNumber, adaptive, combatStyle) +
    rarityTieBreaker
  );
}

function pickWeaponMod(
  choices: readonly WeaponModDef[],
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
  adaptive: AdaptiveWeights,
  combatStyle: RogueliteCombatStyle = DEFAULT_ROGUELITE_COMBAT_STYLE,
): WeaponModDef | null {
  if (choices.length === 0) return null;
  const preferredOrder: Record<RogueliteAiArchetype, readonly string[]> =
    combatStyle === 'ranged'
      ? {
          glass_cannon: [
            'wmod_ranged_multishot',
            'wmod_ranged_ricochet',
            'wmod_ranged_pierce_burn',
          ],
          balanced: ['wmod_ranged_multishot', 'wmod_ranged_pierce_burn', 'wmod_ranged_ricochet'],
          summoner: ['wmod_ranged_pierce_burn', 'wmod_ranged_multishot', 'wmod_ranged_ricochet'],
        }
      : {
          glass_cannon: [
            'wmod_spatula_flame_stirfry',
            'wmod_spatula_ricochet_pancake',
            'wmod_spatula_heavy_parry',
          ],
          balanced: [
            'wmod_spatula_heavy_parry',
            'wmod_spatula_flame_stirfry',
            'wmod_spatula_ricochet_pancake',
          ],
          summoner: [
            'wmod_spatula_heavy_parry',
            'wmod_spatula_flame_stirfry',
            'wmod_spatula_ricochet_pancake',
          ],
        };
  for (const modId of preferredOrder[archetype]) {
    const found = choices.find((m) => m.id === modId);
    if (found) return found;
  }
  let best = choices[0]!;
  let bestScore = -Infinity;
  for (const mod of choices) {
    const s = scoreStatDelta(mod.statDelta, archetype, stats, waveNumber, adaptive, combatStyle);
    if (s > bestScore) {
      bestScore = s;
      best = mod;
    }
  }
  return best;
}

interface EvaluatedShopOffer {
  readonly offer: RogueliteShopOffer;
  readonly score: number;
  readonly triggersMerge: boolean;
  readonly canBuyNow: boolean;
  readonly canSlot: boolean;
  readonly isKeySurvival: boolean;
}

function evaluateShopOffer(params: {
  readonly offer: RogueliteShopOffer;
  readonly archetype: RogueliteAiArchetype;
  readonly combatStyle: RogueliteCombatStyle;
  readonly stats: RogueliteComputedStats;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly gold: number;
  readonly waveNumber: number;
  readonly adaptive: AdaptiveWeights;
}): EvaluatedShopOffer {
  const {
    offer,
    archetype,
    combatStyle,
    stats,
    equippedModules,
    ownedItems,
    gold,
    waveNumber,
    adaptive,
  } = params;

  if (offer.purchased) {
    return {
      offer,
      score: -999,
      triggersMerge: false,
      canBuyNow: false,
      canSlot: false,
      isKeySurvival: false,
    };
  }

  if (offer.offerType === 'module' && offer.tier) {
    const moduleId = offer.refId as RogueliteAutoModuleId;
    const moduleTier = offer.tier;
    const def = getRogueliteAutoModuleDef(moduleId);
    const tierSpec = def?.tiers[moduleTier];
    const hasMatch = equippedModules.some(
      (m) =>
        m.moduleId === moduleId && m.tier === moduleTier && moduleTier < ROGUELITE_MAX_MODULE_TIER,
    );
    const canSlot = equippedModules.length < ROGUELITE_MAX_MODULE_SLOTS || hasMatch;
    const canBuyNow = canSlot && gold >= offer.price;

    let score = MODULE_BASE_PREFERENCE[archetype][moduleId] ?? 20;
    if (combatStyle === 'ranged' && moduleId === 'mod_skewer_crossbow') {
      score += 7;
    }
    // Natural tier scaling across all archetypes (no hard T3/T4 bans)
    const tierStepBonus = archetype === 'summoner' ? 24 : archetype === 'balanced' ? 16 : 14;
    score += (moduleTier - 1) * tierStepBonus;

    // Passive stat delta on T2+ modules
    if (tierSpec?.statDelta) {
      score += scoreStatDelta(
        tierSpec.statDelta,
        archetype,
        stats,
        waveNumber,
        adaptive,
        combatStyle,
      );
    }

    // Prioritize securing at least 1 Soup Patrol goblin for sustain, amplified under pressure
    const soupCount = equippedModules.filter((m) => m.moduleId === 'mod_soup_patrol_goblin').length;
    let isKeySurvival = false;
    if (moduleId === 'mod_soup_patrol_goblin') {
      if (soupCount === 0) {
        isKeySurvival = archetype !== 'glass_cannon' || adaptive.survivalPressure >= 0.4;
        score +=
          (archetype === 'summoner' ? 38 : archetype === 'balanced' ? 24 : 6) +
          adaptive.survivalPressure * (archetype === 'glass_cannon' ? 16 : 30);
      } else if (hasMatch) {
        isKeySurvival = adaptive.survivalPressure >= 0.45;
        score += adaptive.survivalPressure * 14;
      }
    }

    // Reward 2-to-1 merge upgrades cleanly across all archetypes (highest for summoner, T4->T5 Mythic peak)
    if (hasMatch) {
      const mergeTierBonus =
        moduleTier === 4 ? 46 : moduleTier === 3 ? 34 : moduleTier === 2 ? 24 : 16;
      const archetypeMergeBase = archetype === 'summoner' ? 54 : archetype === 'balanced' ? 24 : 20;
      score += archetypeMergeBase + mergeTierBonus;
    } else {
      // Soft slot-shape preferences without ever crippling builds or forbidding merges/T3/T4 upgrades
      if (archetype === 'balanced') {
        if (equippedModules.length < 3) {
          score += 8;
        } else if (
          equippedModules.length >= 5 &&
          !(moduleId === 'mod_soup_patrol_goblin' && soupCount === 0)
        ) {
          score -= 28;
        }
      } else if (archetype === 'glass_cannon') {
        // Glass cannon likes 2-4 strong DPS modules while preserving empty-slot weapon damage bonus
        if (equippedModules.length >= 4) {
          score -= 34;
        } else if (equippedModules.length >= 3 && moduleTier === 1) {
          score -= 14;
        }
      }
    }

    return { offer, score, triggersMerge: hasMatch, canBuyNow, canSlot, isKeySurvival };
  }

  // Item offer
  const itemDef = getRogueliteShopItemDef(offer.refId);
  if (!itemDef) {
    return {
      offer,
      score: -999,
      triggersMerge: false,
      canBuyNow: false,
      canSlot: false,
      isKeySurvival: false,
    };
  }
  const owned = ownedItems[itemDef.id] ?? 0;
  const canSlot = owned < itemDef.maxStacks;
  const canBuyNow = canSlot && gold >= offer.price;

  let score = scoreStatDelta(
    itemDef.statDelta,
    archetype,
    stats,
    waveNumber,
    adaptive,
    combatStyle,
  );
  let isKeySurvival = false;
  if (itemDef.specialEffectId) {
    let fxBonus = SPECIAL_EFFECT_BONUS[archetype][itemDef.specialEffectId] ?? 6;
    if (itemDef.specialEffectId === 'reflect_projectile_on_slash' && combatStyle === 'ranged') {
      fxBonus *= 0.2;
    }
    if (
      itemDef.specialEffectId === 'fatal_revive_once' ||
      itemDef.specialEffectId === 'mythic_phoenix_aegis'
    ) {
      fxBonus += adaptive.survivalPressure * 28;
      isKeySurvival = true;
    } else if (
      itemDef.specialEffectId === 'bullet_slow_aura' ||
      itemDef.specialEffectId === 'mythic_chrono_purge'
    ) {
      fxBonus += adaptive.survivalPressure * 18;
      isKeySurvival = adaptive.survivalPressure >= 0.4;
    } else if (itemDef.specialEffectId === 'trap_damage_halved') {
      fxBonus += adaptive.survivalPressure * 14;
    } else if (
      itemDef.specialEffectId === 'overheal_shield' ||
      itemDef.specialEffectId === 'reflect_projectile_on_slash'
    ) {
      fxBonus += adaptive.survivalPressure * 12;
    } else if (
      itemDef.specialEffectId === 'boss_execute_threshold' ||
      itemDef.specialEffectId === 'mythic_crit_starburst'
    ) {
      fxBonus *= adaptive.offenseMult;
    } else if (itemDef.specialEffectId === 'mythic_summon_overdrive') {
      fxBonus += equippedModules.length * 4;
    }

    const economyFxDecay =
      (itemDef.specialEffectId === 'wave_clear_interest' ||
        itemDef.specialEffectId === 'free_first_reroll' ||
        itemDef.specialEffectId === 'bounty_pool_boost') &&
      waveNumber >= 19
        ? 0.2
        : 1.0;
    const alreadyHasFx = stats.activeSpecialEffects.includes(itemDef.specialEffectId);
    const stacksScaleFx =
      itemDef.specialEffectId === 'wave_clear_interest' ||
      itemDef.specialEffectId === 'burn_on_crit';
    score += fxBonus * economyFxDecay * (alreadyHasFx && !stacksScaleFx ? 0.3 : 1.0);
  }

  return { offer, score, triggersMerge: false, canBuyNow, canSlot, isKeySurvival };
}

function resolvePostWavePhase(params: {
  readonly engine: GameEngine;
  readonly ctrl: RogueliteSessionController;
  readonly archetype: RogueliteAiArchetype;
  readonly combatStyle: RogueliteCombatStyle;
  readonly waveNumber: number;
  readonly pressure: WavePressureContext;
}): {
  readonly shopEnterGold: number | null;
  readonly shopExitGold: number | null;
  readonly shopSpent: number;
  readonly shopBoughtCount: number;
  readonly shopRerollCount: number;
  readonly clearedInitial4Slots: boolean;
  readonly mergesTriggered: number;
  readonly locksToggled: number;
} {
  const { engine, ctrl, archetype, combatStyle, waveNumber, pressure } = params;

  // 1) Level-up choices (may queue multiple level-ups)
  const lowLevelUpScoreThreshold = archetype === 'glass_cannon' ? 14 : 11;
  let safety = 0;
  while (ctrl.getPhase() === 'level_up' && safety < 32) {
    safety += 1;
    let snap = engine.getSnapshot();
    let choices = snap.rogueliteCold.pendingLevelUpChoices;
    if (choices.length === 0) break;

    const stats = snap.rogueliteCold.computedStats;
    const adaptive = computeAdaptiveWeights(archetype, stats, waveNumber, pressure);
    let best = choices[0]!;
    let bestScore = scoreLevelUpOption(best, archetype, stats, waveNumber, adaptive, combatStyle);
    for (let i = 1; i < choices.length; i += 1) {
      const s = scoreLevelUpOption(
        choices[i]!,
        archetype,
        stats,
        waveNumber,
        adaptive,
        combatStyle,
      );
      if (s > bestScore) {
        bestScore = s;
        best = choices[i]!;
      }
    }

    // Reroll once per level-up if all 3 choices score low and gold is plentiful
    const rerollCost = snap.rogueliteCold.levelUpRerollCost;
    if (
      bestScore < lowLevelUpScoreThreshold &&
      rerollCost > 0 &&
      snap.rogueliteHot.gold >= rerollCost * 3
    ) {
      if (engine.rerollRogueliteLevelUp()) {
        snap = engine.getSnapshot();
        choices = snap.rogueliteCold.pendingLevelUpChoices;
        if (choices.length > 0) {
          best = choices[0]!;
          bestScore = scoreLevelUpOption(best, archetype, stats, waveNumber, adaptive, combatStyle);
          for (let i = 1; i < choices.length; i += 1) {
            const s = scoreLevelUpOption(
              choices[i]!,
              archetype,
              stats,
              waveNumber,
              adaptive,
              combatStyle,
            );
            if (s > bestScore) {
              bestScore = s;
              best = choices[i]!;
            }
          }
        }
      }
    }

    if (!engine.selectRogueliteLevelUp(best.id)) {
      break;
    }
  }

  // 2) Exclusive weapon mod pick (Waves 6 & 15)
  if (ctrl.getPhase() === 'weapon_mod_pick') {
    const snap = engine.getSnapshot();
    const adaptive = computeAdaptiveWeights(
      archetype,
      snap.rogueliteCold.computedStats,
      waveNumber,
      pressure,
    );
    const picked = pickWeaponMod(
      snap.rogueliteCold.pendingWeaponModChoices,
      archetype,
      snap.rogueliteCold.computedStats,
      waveNumber,
      adaptive,
      combatStyle,
    );
    if (picked) {
      engine.selectRogueliteWeaponMod(picked.id);
    }
  }

  // 3) Shop phase
  if (ctrl.getPhase() !== 'shop') {
    return {
      shopEnterGold: null,
      shopExitGold: null,
      shopSpent: 0,
      shopBoughtCount: 0,
      shopRerollCount: 0,
      clearedInitial4Slots: false,
      mergesTriggered: 0,
      locksToggled: 0,
    };
  }

  const initialSnap = engine.getSnapshot();
  const shopEnterGold = initialSnap.rogueliteHot.gold;
  let shopSpent = 0;
  let shopBoughtCount = 0;
  let shopRerollCount = 0;
  let clearedInitial4Slots = false;
  let mergesTriggered = 0;
  let locksToggled = 0;

  const isFinalShop = waveNumber >= ROGUELITE_TOTAL_WAVES - 1;
  const baseMaxRerolls = archetype === 'summoner' ? 3 : 2;
  const maxRerolls =
    isFinalShop || (waveNumber >= 14 && shopEnterGold >= 220) ? baseMaxRerolls + 1 : baseMaxRerolls;
  const baseMinBuyScore = archetype === 'glass_cannon' ? 10 : archetype === 'summoner' ? 11 : 8;
  const lockScoreThreshold = archetype === 'summoner' ? 38 : 32;

  for (let pass = 0; pass <= maxRerolls; pass += 1) {
    // Greedily purchase valuable affordable offers on the current shelf
    for (let buyStep = 0; buyStep < 6; buyStep += 1) {
      const snap = engine.getSnapshot();
      const gold = snap.rogueliteHot.gold;
      const cold = snap.rogueliteCold;
      const adaptive = computeAdaptiveWeights(archetype, cold.computedStats, waveNumber, pressure);

      const evaluated = cold.shopOffers.map((offer) =>
        evaluateShopOffer({
          offer,
          archetype,
          combatStyle,
          stats: cold.computedStats,
          equippedModules: cold.equippedModules,
          ownedItems: cold.ownedItems,
          gold,
          waveNumber,
          adaptive,
        }),
      );

      // When 6 module slots are full, allow replacing a weak T1 non-goblin module if a high-value
      // preferred module is blocked on the shelf (primarily for summoner, or soup goblin under pressure)
      if (cold.equippedModules.length >= ROGUELITE_MAX_MODULE_SLOTS) {
        const blockedUpgrade = evaluated.find(
          (e) =>
            !e.offer.purchased &&
            e.offer.offerType === 'module' &&
            !e.canSlot &&
            gold >= e.offer.price &&
            ((archetype === 'summoner' &&
              (e.offer.refId === 'mod_chili_turret_goblin' ||
                e.offer.refId === 'mod_soup_patrol_goblin' ||
                e.offer.refId === 'mod_pepper_mortar_goblin')) ||
              (e.isKeySurvival && e.offer.refId === 'mod_soup_patrol_goblin')),
        );
        if (blockedUpgrade) {
          const sellIdx = cold.equippedModules.findIndex(
            (m) =>
              m.tier === 1 &&
              m.moduleId !== 'mod_chili_turret_goblin' &&
              m.moduleId !== 'mod_soup_patrol_goblin' &&
              m.moduleId !== 'mod_pepper_mortar_goblin',
          );
          if (sellIdx >= 0) {
            engine.sellRogueliteModule(sellIdx);
            continue;
          }
        }
      }

      const effectiveMinBuyScore = isFinalShop
        ? 2
        : pass > 0 && gold >= 140
          ? Math.max(4, baseMinBuyScore - 3)
          : baseMinBuyScore;

      const buyable = evaluated
        .filter((e) => e.canBuyNow && e.score >= effectiveMinBuyScore)
        .sort((a, b) => {
          if (a.triggersMerge !== b.triggersMerge && archetype === 'summoner') {
            return a.triggersMerge ? -1 : 1;
          }
          const priceScale = 1 + waveNumber * 0.1;
          const effA =
            a.score +
            (a.triggersMerge ? 14 : 0) +
            (a.score / Math.max(24, a.offer.price / priceScale)) * 18;
          const effB =
            b.score +
            (b.triggersMerge ? 14 : 0) +
            (b.score / Math.max(24, b.offer.price / priceScale)) * 18;
          return effB - effA;
        });

      const pick = buyable[0];
      if (!pick) break;

      const prevModCount = cold.equippedModules.length;
      const prevTierSum = cold.equippedModules.reduce((acc, m) => acc + m.tier, 0);
      const price = pick.offer.price;
      const bought = engine.buyRogueliteShopOffer(pick.offer.slotIndex);
      if (!bought) break;

      shopSpent += price;
      shopBoughtCount += 1;
      if (pick.offer.offerType === 'module') {
        const afterMods = engine.getSnapshot().rogueliteCold.equippedModules;
        const afterTierSum = afterMods.reduce((acc, m) => acc + m.tier, 0);
        if (afterMods.length <= prevModCount && afterTierSum >= prevTierSum) {
          mergesTriggered += 1;
        }
      }
    }

    const postBuySnap = engine.getSnapshot();
    const offersAfterBuy = postBuySnap.rogueliteCold.shopOffers;

    // Check whether the initial 4-slot shelf was completely cleared before any reroll
    if (pass === 0) {
      clearedInitial4Slots =
        offersAfterBuy.length === 4 && offersAfterBuy.every((o) => o.purchased);
    }

    // Lock high-value unaffordable offers (merges, key survival/legendary items) for next wave
    if (!isFinalShop) {
      const maxLocks = archetype === 'summoner' ? 2 : 1;
      let currentLocked = offersAfterBuy.filter((o) => !o.purchased && o.locked).length;
      if (currentLocked < maxLocks) {
        const adaptive = computeAdaptiveWeights(
          archetype,
          postBuySnap.rogueliteCold.computedStats,
          waveNumber,
          pressure,
        );
        const lockCandidates = offersAfterBuy
          .map((offer) =>
            evaluateShopOffer({
              offer,
              archetype,
              combatStyle,
              stats: postBuySnap.rogueliteCold.computedStats,
              equippedModules: postBuySnap.rogueliteCold.equippedModules,
              ownedItems: postBuySnap.rogueliteCold.ownedItems,
              gold: postBuySnap.rogueliteHot.gold,
              waveNumber,
              adaptive,
            }),
          )
          .filter(
            (e) =>
              !e.offer.purchased &&
              !e.offer.locked &&
              e.canSlot &&
              postBuySnap.rogueliteHot.gold < e.offer.price &&
              e.score >= 22 &&
              (e.triggersMerge ||
                e.isKeySurvival ||
                e.offer.rarity === 'epic' ||
                e.offer.rarity === 'mythic' ||
                e.score >= lockScoreThreshold),
          )
          .sort((a, b) => b.score - a.score);

        for (const cand of lockCandidates) {
          if (currentLocked >= maxLocks) break;
          if (engine.toggleRogueliteShopLock(cand.offer.slotIndex)) {
            currentLocked += 1;
            locksToggled += 1;
          }
        }
      }
    }

    if (pass >= maxRerolls) break;
    const preRerollSnap = engine.getSnapshot();
    const rerollCost = preRerollSnap.rogueliteCold.rerollCost;
    const goldNow = preRerollSnap.rogueliteHot.gold;
    const unlockedSlots = preRerollSnap.rogueliteCold.shopOffers.filter((o) => !o.locked).length;
    if (unlockedSlots === 0) break;

    const minReserveAfterReroll = isFinalShop
      ? 18
      : waveNumber <= 5
        ? Math.max(22, Math.round(18 + waveNumber * 2.2))
        : Math.max(24, Math.round(20 + waveNumber * 2.4));
    const maxRerollGoldShare = isFinalShop ? 0.5 : waveNumber <= 5 ? 0.34 : 0.4;
    const shouldReroll =
      rerollCost === 0 ||
      (goldNow >= rerollCost + minReserveAfterReroll && rerollCost <= goldNow * maxRerollGoldShare);
    if (!shouldReroll) break;

    if (engine.rerollRogueliteShop()) {
      shopSpent += rerollCost;
      shopRerollCount += 1;
    } else {
      break;
    }
  }

  // Final-shop / surplus-gold sweep: avoid carrying large dead gold stacks when net-positive upgrades exist
  const sweepThreshold = isFinalShop ? 0 : 120;
  if (engine.getSnapshot().rogueliteHot.gold > sweepThreshold) {
    for (let step = 0; step < 3; step += 1) {
      const fallbackSnap = engine.getSnapshot();
      const gold = fallbackSnap.rogueliteHot.gold;
      if (gold <= sweepThreshold) break;
      const adaptive = computeAdaptiveWeights(
        archetype,
        fallbackSnap.rogueliteCold.computedStats,
        waveNumber,
        pressure,
      );
      const fallbackPick = fallbackSnap.rogueliteCold.shopOffers
        .map((offer) =>
          evaluateShopOffer({
            offer,
            archetype,
            combatStyle,
            stats: fallbackSnap.rogueliteCold.computedStats,
            equippedModules: fallbackSnap.rogueliteCold.equippedModules,
            ownedItems: fallbackSnap.rogueliteCold.ownedItems,
            gold,
            waveNumber,
            adaptive,
          }),
        )
        .filter((e) => e.canBuyNow && e.score >= (isFinalShop ? 1 : 6))
        .sort((a, b) => b.score - a.score)[0];
      if (!fallbackPick || !engine.buyRogueliteShopOffer(fallbackPick.offer.slotIndex)) break;
      shopSpent += fallbackPick.offer.price;
      shopBoughtCount += 1;
    }
  }

  const exitSnap = engine.getSnapshot();
  const shopExitGold = exitSnap.rogueliteHot.gold;
  engine.startNextRogueliteWave();

  return {
    shopEnterGold,
    shopExitGold,
    shopSpent,
    shopBoughtCount,
    shopRerollCount,
    clearedInitial4Slots,
    mergesTriggered,
    locksToggled,
  };
}

// ===================== STAT CAP & WARNING DIAGNOSTICS =====================

export function detectCappedRogueliteStats(stats: RogueliteComputedStats): readonly string[] {
  const capped: string[] = [];
  const eps = 1e-4;
  if (stats.dodgePct >= ROGUELITE_STAT_CAPS.maxDodgePct - eps) capped.push('dodgePct');
  if (stats.critChancePct >= ROGUELITE_STAT_CAPS.maxCritChancePct - eps) {
    capped.push('critChancePct');
  }
  if (stats.critDamageMult >= ROGUELITE_STAT_CAPS.maxCritDamageMult - eps) {
    capped.push('critDamageMult');
  }
  if (stats.lifestealPct >= ROGUELITE_STAT_CAPS.maxLifestealPct - eps) {
    capped.push('lifestealPct');
  }
  if (stats.skillCooldownPct >= ROGUELITE_STAT_CAPS.maxSkillCooldownPct - eps) {
    capped.push('skillCooldownPct');
  }
  if (stats.attackSpeedMult >= ROGUELITE_STAT_CAPS.maxAttackSpeedMult - eps) {
    capped.push('attackSpeedMult');
  }
  if (stats.moveSpeedMult >= ROGUELITE_STAT_CAPS.maxMoveSpeedMult - eps) {
    capped.push('moveSpeedMult');
  }
  if (stats.attackRangeMult >= ROGUELITE_STAT_CAPS.maxAttackRangeMult - eps) {
    capped.push('attackRangeMult');
  }
  if (stats.pickupRadiusMult >= ROGUELITE_STAT_CAPS.maxPickupRadiusMult - eps) {
    capped.push('pickupRadiusMult');
  }
  if (stats.shopDiscountPct >= ROGUELITE_STAT_CAPS.maxShopDiscountPct - eps) {
    capped.push('shopDiscountPct');
  }
  if (stats.enemyBulletSpeedMult <= ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult + eps) {
    capped.push('enemyBulletSpeedMult');
  }
  if (stats.armorDamageReduction >= ROGUELITE_STAT_CAPS.maxArmorReduction - eps) {
    capped.push('armorDamageReduction');
  }
  return capped;
}

// ===================== MAIN HEADLESS RUNNER =====================

export function runRogueliteAiPlaytest(
  options: RogueliteAiPlaytestOptions,
): RoguelitePlaytestRunReport {
  const startedWallMs = Date.now();
  const archetype = options.archetype;
  const weaponId: WeaponId = options.weaponId ?? DEFAULT_WEAPON_ID;
  const combatStyle: RogueliteCombatStyle = options.combatStyle ?? DEFAULT_ROGUELITE_COMBAT_STYLE;
  const chefArchetypeId: ChefArchetypeId = options.chefArchetypeId ?? DEFAULT_CHEF_ARCHETYPE_ID;
  const seed = options.seed ?? 1337;
  const dtSec = options.dtSec ?? 1 / 30;
  const decisionIntervalTicks = Math.max(1, Math.floor(options.decisionIntervalTicks ?? 1));
  const maxWave = Math.max(
    1,
    Math.min(ROGUELITE_TOTAL_WAVES, options.maxWave ?? ROGUELITE_TOTAL_WAVES),
  );

  const origRandom = Math.random;
  Math.random = createSeededRng(seed);

  const saveManager = new SaveManager('chef_knight_ai_playtest_mainline', createInMemoryStorage());
  const rlStore = new RogueliteSaveStore(ROGUELITE_STORAGE_KEY, createInMemoryStorage());
  const engine = new GameEngine(saveManager, rlStore);

  try {
    engine.updateSettings({
      autoAttack: true,
      autoAim: true,
      muted: true,
      bgmEnabled: false,
    });

    if (!engine.startRogueliteRun(weaponId, chefArchetypeId, combatStyle)) {
      throw new Error(`Failed to start roguelite run for weapon=${weaponId} style=${combatStyle}`);
    }

    const ctrl = engine.getRogueliteController();
    const waveRecords: RogueliteWavePlaytestRecord[] = [];
    let totalModuleMerges = 0;
    let totalShopLocks = 0;
    let defeatWave: number | null = null;
    let reachedWave = 1;
    let lastBossKillTimeSec: number | null = null;

    for (let waveNum = 1; waveNum <= maxWave; waveNum += 1) {
      reachedWave = waveNum;
      const waveCfg = getRogueliteWaveConfig(waveNum);
      const maxTicks = Math.ceil((waveCfg.durationSec * 2.5 + 16) / dtSec);

      let tick = 0;
      let minHpRatio = 1;
      let prevSteer: SteeringVector2D = { x: 0, y: 0 };

      while (ctrl.getPhase() === 'combat' && tick < maxTicks) {
        const hot = ctrl.buildHotSnapshot();
        if (hot.maxHp > 0) {
          const ratio = clamp(hot.hp / hot.maxHp, 0, 1);
          if (ratio < minHpRatio) minHpRatio = ratio;
        }
        if (hot.bossVictoryActive && hot.bossVictoryRewardCollected) {
          prevSteer = { x: 0, y: 0 };
          engine.input.setTouchMoveAxis(0, 0);
          if (engine.dismissRogueliteBossRewardToast()) {
            break;
          }
        } else if (hot.waveClearActive) {
          prevSteer = { x: 0, y: 0 };
          engine.input.setTouchMoveAxis(0, 0);
        } else if (tick % decisionIntervalTicks === 0) {
          const obs = ctrl.getArenaObservation();
          const steer = computeAiSteeringVector(obs, tick, prevSteer);
          prevSteer = steer;
          engine.input.setTouchMoveAxis(steer.x, steer.y);
        }
        engine.stepSimulationForTest(dtSec);
        tick += 1;
      }

      engine.input.setTouchMoveAxis(0, 0);

      const phaseAfterCombat = ctrl.getPhase();
      const survived = phaseAfterCombat !== 'defeat';
      if (!survived) {
        minHpRatio = 0;
      }
      const telemetry = ctrl.getWaveTelemetry();
      if (telemetry.bossKillElapsedSec !== null && Number.isFinite(telemetry.bossKillElapsedSec)) {
        lastBossKillTimeSec = telemetry.bossKillElapsedSec;
      } else if (waveCfg.isBossWave && survived) {
        // Boss survived until wave timer expired: signal DPS pressure to post-wave build brain
        lastBossKillTimeSec = waveCfg.durationSec;
      }
      const postCombatSnap = engine.getSnapshot();
      const waveKills = postCombatSnap.rogueliteHot.waveKills;

      const realNormalTtkSec =
        telemetry.normalEnemyKilledCount > 0
          ? telemetry.normalEnemyAliveTimeSumSec / telemetry.normalEnemyKilledCount
          : null;
      const bulletMitigationPct =
        telemetry.enemyBulletsFired > 0
          ? (telemetry.enemyBulletsParried + telemetry.enemyBulletsCleared) /
            telemetry.enemyBulletsFired
          : 0;
      const totalTrackedDamage = telemetry.weaponDamage + telemetry.moduleDamage;
      const weaponDamageSharePct =
        totalTrackedDamage > 0 ? telemetry.weaponDamage / totalTrackedDamage : 0;

      const wavePressure: WavePressureContext = {
        prevWaveMinHpRatio: minHpRatio,
        prevWaveHitsTaken: telemetry.playerHitsTaken,
        prevBossKillTimeSec: lastBossKillTimeSec,
      };

      let shopOutcome = {
        shopEnterGold: null as number | null,
        shopExitGold: null as number | null,
        shopSpent: 0,
        shopBoughtCount: 0,
        shopRerollCount: 0,
        clearedInitial4Slots: false,
        mergesTriggered: 0,
        locksToggled: 0,
      };

      if (survived && phaseAfterCombat !== 'victory' && waveNum < maxWave) {
        shopOutcome = resolvePostWavePhase({
          engine,
          ctrl,
          archetype,
          combatStyle,
          waveNumber: waveNum,
          pressure: wavePressure,
        });
        totalModuleMerges += shopOutcome.mergesTriggered;
        totalShopLocks += shopOutcome.locksToggled;
      } else if (
        survived &&
        phaseAfterCombat !== 'victory' &&
        waveNum === maxWave &&
        maxWave < ROGUELITE_TOTAL_WAVES
      ) {
        // Still resolve level-ups / weapon mods / shop for partial-run diagnostics
        shopOutcome = resolvePostWavePhase({
          engine,
          ctrl,
          archetype,
          combatStyle,
          waveNumber: waveNum,
          pressure: wavePressure,
        });
        totalModuleMerges += shopOutcome.mergesTriggered;
        totalShopLocks += shopOutcome.locksToggled;
      }

      const endSnap = engine.getSnapshot();
      waveRecords.push({
        wave: waveNum,
        stageIndex: waveCfg.stageIndex,
        floorIndex: waveCfg.floorIndex,
        isBossWave: waveCfg.isBossWave,
        survived,
        kills: waveKills,
        normalEnemyKilledCount: telemetry.normalEnemyKilledCount,
        realNormalTtkSec,
        bossKillTimeSec: telemetry.bossKillElapsedSec,
        weaponDamage: telemetry.weaponDamage,
        moduleDamage: telemetry.moduleDamage,
        weaponDamageSharePct,
        enemyBulletsFired: telemetry.enemyBulletsFired,
        enemyBulletsParried: telemetry.enemyBulletsParried,
        enemyBulletsCleared: telemetry.enemyBulletsCleared,
        bulletMitigationPct,
        playerHitsTaken: telemetry.playerHitsTaken,
        playerDodges: telemetry.playerDodges,
        minHpRatio,
        hpHealedBySoupAura: telemetry.hpHealedBySoupAura,
        hpHealedByLifesteal: telemetry.hpHealedByLifesteal,
        killGoldDropped: telemetry.killGoldDropped,
        killGoldCollected: telemetry.killGoldCollected,
        bountyPoolPayout: telemetry.bountyPoolPayout,
        shopEnterGold: shopOutcome.shopEnterGold,
        shopExitGold: shopOutcome.shopExitGold,
        shopSpent: shopOutcome.shopSpent,
        shopBoughtCount: shopOutcome.shopBoughtCount,
        shopRerollCount: shopOutcome.shopRerollCount,
        clearedInitial4Slots: shopOutcome.clearedInitial4Slots,
        endLevel: endSnap.rogueliteHot.level,
        endHp: endSnap.rogueliteHot.hp,
        endMaxHp: endSnap.rogueliteHot.maxHp,
      });

      if (!survived) {
        defeatWave = waveNum;
        break;
      }
      if (ctrl.getPhase() === 'victory') {
        break;
      }
    }

    const finalSnap = engine.getSnapshot();
    const finalCold = finalSnap.rogueliteCold;
    const finalHot = finalSnap.rogueliteHot;

    const cleared =
      defeatWave === null && (finalCold.phase === 'victory' || reachedWave >= maxWave);

    const visitedShops = waveRecords.filter((w) => w.shopEnterGold !== null);
    const totalShopBought = visitedShops.reduce((acc, w) => acc + w.shopBoughtCount, 0);
    const avgShopBuys = visitedShops.length > 0 ? totalShopBought / visitedShops.length : 0;
    const shopFullClearCount = visitedShops.filter((w) => w.clearedInitial4Slots).length;
    const wave12 = waveRecords.find((w) => w.wave === 12);

    const bossKillTimes = waveRecords
      .map((w) => w.bossKillTimeSec)
      .filter((t): t is number => t !== null && Number.isFinite(t));
    const avgBossKillTimeSec =
      bossKillTimes.length > 0
        ? bossKillTimes.reduce((acc, t) => acc + t, 0) / bossKillTimes.length
        : null;
    const minBossKillTimeSec = bossKillTimes.length > 0 ? Math.min(...bossKillTimes) : null;

    let normalAliveSum = 0;
    let normalKilledTotal = 0;
    let minWaveNormalTtkSec: number | null = null;
    let totalWeaponDamage = 0;
    let totalModuleDamage = 0;
    let totalBulletsFired = 0;
    let totalBulletsParried = 0;
    let totalBulletsCleared = 0;
    let totalHitsTaken = 0;
    let totalDodges = 0;
    let totalSoupHeal = 0;
    let totalLifestealHeal = 0;
    let anyHighBulletClearWave = false;

    for (const w of waveRecords) {
      if (w.realNormalTtkSec !== null && w.normalEnemyKilledCount > 0) {
        normalAliveSum += w.realNormalTtkSec * w.normalEnemyKilledCount;
        normalKilledTotal += w.normalEnemyKilledCount;
        if (w.normalEnemyKilledCount >= 5) {
          if (minWaveNormalTtkSec === null || w.realNormalTtkSec < minWaveNormalTtkSec) {
            minWaveNormalTtkSec = w.realNormalTtkSec;
          }
        }
      }
      totalWeaponDamage += w.weaponDamage;
      totalModuleDamage += w.moduleDamage;
      totalBulletsFired += w.enemyBulletsFired;
      totalBulletsParried += w.enemyBulletsParried;
      totalBulletsCleared += w.enemyBulletsCleared;
      if (w.enemyBulletsFired >= 20 && w.bulletMitigationPct > 0.45) {
        anyHighBulletClearWave = true;
      }
      totalHitsTaken += w.playerHitsTaken;
      totalDodges += w.playerDodges;
      totalSoupHeal += w.hpHealedBySoupAura;
      totalLifestealHeal += w.hpHealedByLifesteal;
    }

    const overallNormalTtkSec = normalKilledTotal > 0 ? normalAliveSum / normalKilledTotal : null;
    const totalTrackedDamage = totalWeaponDamage + totalModuleDamage;
    const overallWeaponDamageSharePct =
      totalTrackedDamage > 0 ? totalWeaponDamage / totalTrackedDamage : 0;
    const overallBulletMitigationPct =
      totalBulletsFired > 0 ? (totalBulletsParried + totalBulletsCleared) / totalBulletsFired : 0;

    const cappedStatsAtEnd = detectCappedRogueliteStats(finalCold.computedStats);

    const warnings: string[] = [];
    if (shopFullClearCount > 0) {
      warnings.push('[WARN: SHOP_FULL_CLEAR]');
    }
    if (overallBulletMitigationPct > 0.45 || anyHighBulletClearWave) {
      warnings.push('[WARN: BULLET_CLEAR>45%]');
    }
    if (cappedStatsAtEnd.length >= 3) {
      warnings.push('[WARN: STAT_CAPS>=3]');
    }
    if (minBossKillTimeSec !== null && minBossKillTimeSec < 15) {
      warnings.push('[WARN: BOSS_MELT<15s]');
    }
    if (minWaveNormalTtkSec !== null && minWaveNormalTtkSec < 0.25) {
      warnings.push('[WARN: MOB_INSTA_KILL<0.25s]');
    }

    return {
      archetype,
      weaponId,
      combatStyle,
      seed,
      cleared,
      reachedWave,
      defeatWave,
      totalKills: finalCold.totalKills,
      bossesSlain: finalCold.bossesSlain,
      finalLevel: finalHot.level,
      finalGold: finalHot.gold,
      totalShopsVisited: visitedShops.length,
      totalShopBought,
      avgShopBuys,
      shopFullClearCount,
      wave12ShopEnterGold: wave12?.shopEnterGold ?? null,
      wave12ShopExitGold: wave12?.shopExitGold ?? null,
      avgBossKillTimeSec,
      minBossKillTimeSec,
      overallNormalTtkSec,
      minWaveNormalTtkSec,
      totalWeaponDamage,
      totalModuleDamage,
      overallWeaponDamageSharePct,
      totalBulletsFired,
      totalBulletsParried,
      totalBulletsCleared,
      overallBulletMitigationPct,
      totalHitsTaken,
      totalDodges,
      totalSoupHeal,
      totalLifestealHeal,
      totalModuleMerges,
      totalShopLocks,
      cappedStatsAtEnd,
      cappedStatCount: cappedStatsAtEnd.length,
      finalStats: finalCold.computedStats,
      finalModules: finalCold.equippedModules,
      finalOwnedItems: finalCold.ownedItems,
      finalWeaponModIds: finalCold.weaponModIds,
      finalMythicCount: countOwnedMythics(
        finalCold.ownedItems,
        finalCold.equippedModules,
        finalCold.weaponModIds,
      ),
      warnings,
      waves: waveRecords,
      elapsedWallMs: Date.now() - startedWallMs,
    };
  } finally {
    engine.destroy();
    Math.random = origRandom;
  }
}

// ===================== REPORT FORMATTER =====================

function fmtNum(val: number | null, decimals = 2): string {
  if (val === null || !Number.isFinite(val)) return '-';
  return val.toFixed(decimals);
}

function fmtPct(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0.0%';
  return `${(ratio * 100).toFixed(1)}%`;
}

/**
 * Formats one or more playtest run reports into a readable Markdown/ASCII
 * telemetry summary table + per-wave diagnostic breakdown with warning tags.
 */
export function formatRoguelitePlaytestReport(
  reports: readonly RoguelitePlaytestRunReport[],
): string {
  const lines: string[] = [];
  lines.push('================================================================================');
  lines.push('  CHEF KNIGHT · HEARTH TRIAL (v1.5-B) HEADLESS AI PLAYTEST DIAGNOSTIC REPORT');
  lines.push('================================================================================');
  lines.push('');

  // 1) Cross-run comparison matrix
  lines.push('### Run Summary Matrix');
  lines.push(
    '| Archetype | Weapon | Style | Seed | Result | Kills | Lv | Mythics | AvgBuy | Shops4/4 | W12 In/Out | AvgBoss(s) | MinTTK(s) | WpnDmg% | BulClr% | SoupHeal | LSHeal | Caps | WallMs | Warnings |',
  );
  lines.push(
    '| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  );
  for (const r of reports) {
    const resultStr = r.cleared
      ? `CLEAR(W${r.reachedWave})`
      : `DEAD(W${r.defeatWave ?? r.reachedWave})`;
    const w12Str =
      r.wave12ShopEnterGold !== null
        ? `${r.wave12ShopEnterGold}/${r.wave12ShopExitGold ?? 0}`
        : '-';
    const warnStr = r.warnings.length > 0 ? r.warnings.join(' ') : 'OK';
    lines.push(
      `| ${r.archetype} | ${r.weaponId} | ${r.combatStyle} | ${r.seed} | ${resultStr} | ${r.totalKills} | ${r.finalLevel} | ${r.finalMythicCount} | ${fmtNum(r.avgShopBuys, 2)} | ${r.shopFullClearCount}/${r.totalShopsVisited} | ${w12Str} | ${fmtNum(r.avgBossKillTimeSec, 1)} | ${fmtNum(r.minWaveNormalTtkSec, 2)} | ${fmtPct(r.overallWeaponDamageSharePct)} | ${fmtPct(r.overallBulletMitigationPct)} | ${Math.round(r.totalSoupHeal)} | ${Math.round(r.totalLifestealHeal)} | ${r.cappedStatCount} | ${r.elapsedWallMs} | ${warnStr} |`,
    );
  }
  lines.push('');

  // 2) Per-run detail & 24-wave telemetry table
  for (const r of reports) {
    const modsSummary =
      r.finalModules.length > 0
        ? r.finalModules.map((m) => `${m.moduleId.replace('mod_', '')}:T${m.tier}`).join(', ')
        : 'none';
    const wMods = r.finalWeaponModIds.length > 0 ? r.finalWeaponModIds.join(', ') : 'none';
    const capsStr = r.cappedStatsAtEnd.length > 0 ? r.cappedStatsAtEnd.join(', ') : 'none';

    lines.push(
      `#### [${r.archetype} | ${r.weaponId} | ${r.combatStyle} | seed=${r.seed}] ${r.cleared ? 'CLEARED' : `DEFEAT@W${r.defeatWave}`} | Warnings: ${r.warnings.length > 0 ? r.warnings.join(' ') : 'NONE'}`,
    );
    lines.push(
      `- Final Stats: HP=${r.finalStats.maxHp}, DMG=${r.finalStats.finalDamage.toFixed(1)}, AS=${r.finalStats.attackSpeed.toFixed(2)}/s, Crit=${fmtPct(r.finalStats.critChancePct)}×${r.finalStats.critDamageMult.toFixed(2)}, Armor=${r.finalStats.armor} (${fmtPct(r.finalStats.armorDamageReduction)}), Dodge=${fmtPct(r.finalStats.dodgePct)}, LS=${fmtPct(r.finalStats.lifestealPct)}, CDR=${fmtPct(r.finalStats.skillCooldownPct)}, Summon=${r.finalStats.summonPowerMult.toFixed(2)}x`,
    );
    lines.push(`- Capped Stats (${r.cappedStatCount}): ${capsStr}`);
    lines.push(
      `- Weapon Mods: ${wMods} | Modules (${r.finalModules.length}, merges=${r.totalModuleMerges}, locks=${r.totalShopLocks}): ${modsSummary}`,
    );
    lines.push('');
    lines.push(
      '| W | Kills | TTK(s) | Boss(s) | MinHP% | WpnDmg% | Bul(F/P/C Clr%) | Hit/Ddg | Soup/LS | Gold(Drop/Col/Bnty) | Shop(In/Sp/Buy/4?) | Lv |',
    );
    lines.push('| ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- | ---: |');
    for (const w of r.waves) {
      const bulStr = `${w.enemyBulletsFired}/${w.enemyBulletsParried}/${w.enemyBulletsCleared} (${fmtPct(w.bulletMitigationPct)})`;
      const shopStr =
        w.shopEnterGold !== null
          ? `${w.shopEnterGold}/${w.shopSpent}/${w.shopBoughtCount}/${w.clearedInitial4Slots ? 'Y' : 'N'}`
          : '-';
      lines.push(
        `| ${w.wave}${w.isBossWave ? '*' : ''} | ${w.kills} | ${fmtNum(w.realNormalTtkSec, 2)} | ${fmtNum(w.bossKillTimeSec, 1)} | ${fmtPct(w.minHpRatio)} | ${fmtPct(w.weaponDamageSharePct)} | ${bulStr} | ${w.playerHitsTaken}/${w.playerDodges} | ${Math.round(w.hpHealedBySoupAura)}/${Math.round(w.hpHealedByLifesteal)} | ${w.killGoldDropped}/${w.killGoldCollected}/${w.bountyPoolPayout} | ${shopStr} | ${w.endLevel} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
