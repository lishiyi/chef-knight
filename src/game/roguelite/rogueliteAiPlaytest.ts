/**
 * Headless Real-Kernel AI Playtest Bot & 24-Wave Telemetry Diagnostic System
 * for Roguelite mode ("Hearth Trial" / 灶火试炼).
 *
 * Pure TypeScript, zero DOM/React/Vitest dependencies.
 * Drives the real `GameEngine` via injected in-memory `SaveManager`, in-memory
 * `RogueliteSaveStore`, and deterministic seeded RNG without mutating mainline
 * save data or altering any gameplay balance constants.
 */
import { DEFAULT_WEAPON_ID, type WeaponId } from '@/data';
import {
  type ChefArchetypeId,
  DEFAULT_CHEF_ARCHETYPE_ID,
  getRogueliteAutoModuleDef,
  getRogueliteShopItemDef,
  getRogueliteWaveConfig,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteEquippedModule,
  type RogueliteLevelUpOption,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  type WeaponModDef,
} from '@/data/roguelite';
import { GameEngine } from '@/game/core/GameEngine';
import { SaveManager, type StorageBackend } from '@/game/core/SaveManager';
import { ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER } from './RogueliteAutoModuleSystem';
import { ROGUELITE_STORAGE_KEY, RogueliteSaveStore } from './RogueliteSaveStore';
import type {
  RogueliteArenaObservation,
  RogueliteSessionController,
} from './RogueliteSessionController';
import { ROGUELITE_STAT_CAPS, type RogueliteComputedStats } from './rogueliteStats';

export type RogueliteAiArchetype = 'balanced' | 'glass_cannon' | 'summoner';

export interface RogueliteAiPlaytestOptions {
  readonly archetype: RogueliteAiArchetype;
  readonly weaponId?: WeaponId;
  readonly chefArchetypeId?: ChefArchetypeId;
  readonly seed?: number;
  /** Simulation timestep in seconds (default 1/30 for fast deterministic playtests). */
  readonly dtSec?: number;
  /** Recompute steering vector every N ticks (default 3). */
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

// ===================== STEERING POTENTIAL FIELD BRAIN =====================

const BULLET_SCAN_RADIUS_PX = 165;
const BULLET_LOOKAHEAD_SEC = 0.35;
const WALL_REPEL_MARGIN_PX = 58;
const SOUP_AURA_HP_THRESHOLD = 0.65;

/**
 * Computes a normalized movement steering vector `(vx, vy)` for the AI bot
 * using a layered potential field:
 * 1. Bullet avoidance repulsion (highest priority, 165px scan + 0.35s closest-approach prediction)
 * 2. Active/telegraphed trap avoidance + wall & obstacle repulsion (<58px inward push)
 * 3. Enemy kiting & optimal-range orbiting (prioritizes Boss on Boss waves)
 * 4. Soup Patrol goblin heal-aura attraction (when HP < 65%) & safe coin pickup attraction
 */
export function computeAiSteeringVector(
  obs: RogueliteArenaObservation,
  tickCount: number,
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

  let fx = 0;
  let fy = 0;
  let hasUrgentBullet = false;

  const minX = layout.walkableMinX ?? layout.wallThickness;
  const maxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
  const minY = layout.walkableMinY ?? layout.wallThickness;
  const maxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  // 1) Bullet avoidance repulsion (highest priority)
  for (let i = 0; i < enemyProjectiles.length; i += 1) {
    const proj = enemyProjectiles[i]!;
    const rx = proj.x - px;
    const ry = proj.y - py;
    const currDistSq = rx * rx + ry * ry;
    if (currDistSq > BULLET_SCAN_RADIUS_PX * BULLET_SCAN_RADIUS_PX) continue;

    const currDist = Math.sqrt(currDistSq);
    const vx = proj.vx;
    const vy = proj.vy;
    const v2 = vx * vx + vy * vy;

    // Closest point of approach within [0, 0.35s]
    const tClosest = v2 > 1e-3 ? clamp(-(rx * vx + ry * vy) / v2, 0, BULLET_LOOKAHEAD_SEC) : 0;
    const predDx = rx + vx * tClosest;
    const predDy = ry + vy * tClosest;
    const predDist = Math.hypot(predDx, predDy);

    const dangerRadius = player.radius + proj.radius + 36;
    if (currDist < 105 || predDist < dangerRadius) {
      hasUrgentBullet = true;
    }

    const effDist = Math.min(currDist, predDist);
    const proximity = clamp((BULLET_SCAN_RADIUS_PX - effDist) / BULLET_SCAN_RADIUS_PX, 0, 1);
    const urgencyBoost = predDist < dangerRadius ? 1.8 : 1.0;
    const weight = (proximity * proximity * 14 + proximity * 4) * urgencyBoost;

    // Push away from predicted closest approach point
    if (predDist > 1e-2) {
      fx += (-predDx / predDist) * weight * 0.55;
      fy += (-predDy / predDist) * weight * 0.55;
    } else if (currDist > 1e-2) {
      fx += (-rx / currDist) * weight * 0.55;
      fy += (-ry / currDist) * weight * 0.55;
    }

    // Perpendicular evasion vector relative to bullet trajectory (pick side away from bullet/wall)
    if (v2 > 1e-3) {
      const vLen = Math.sqrt(v2);
      const perpAX = -vy / vLen;
      const perpAY = vx / vLen;
      // Choose side that aligns with moving away from bullet path, breaking ties toward arena center
      const dotPath = perpAX * -predDx + perpAY * -predDy;
      const dotCenter = perpAX * (centerX - px) + perpAY * (centerY - py);
      const sign = Math.abs(dotPath) > 2 ? (dotPath >= 0 ? 1 : -1) : dotCenter >= 0 ? 1 : -1;
      fx += perpAX * sign * weight * 0.85;
      fy += perpAY * sign * weight * 0.85;
    }
  }

  // 2) Active / telegraphed trap repulsion (handles both circular traps and sewer_stream channels)
  for (let i = 0; i < traps.length; i += 1) {
    const trap = traps[i]!;
    if (trap.phase !== 'telegraph' && trap.phase !== 'active') continue;
    if (trap.mechanic === 'sewer_stream') {
      const relX = px - trap.x;
      const relY = py - trap.y;
      const along = relX * trap.dirX + relY * trap.dirY;
      const perpSigned = relX * -trap.dirY + relY * trap.dirX;
      const perpAbs = Math.abs(perpSigned);
      const avoidHalfW = trap.halfWidth + player.radius + 28;
      const head = trap.waveHeadDist ?? 0;
      const waveLen = trap.waveLength ?? 150;
      const segStart = trap.phase === 'active' ? Math.max(0, head - waveLen) - 16 : -16;
      const segEnd =
        trap.phase === 'active' ? Math.min(trap.length, head + 140) + 16 : trap.length + 16;
      if (along >= segStart && along <= segEnd && perpAbs < avoidHalfW) {
        const perpX = -trap.dirY;
        const perpY = trap.dirX;
        const dotCenter = perpX * (centerX - px) + perpY * (centerY - py);
        const sign =
          Math.abs(perpSigned) > 4 ? (perpSigned >= 0 ? 1 : -1) : dotCenter >= 0 ? 1 : -1;
        const ratio = (avoidHalfW - perpAbs) / avoidHalfW;
        const weight = (trap.phase === 'active' ? 14 : 9.5) * (0.45 + ratio);
        fx += perpX * sign * weight;
        fy += perpY * sign * weight;
      }
      continue;
    }
    const dx = px - trap.x;
    const dy = py - trap.y;
    const avoidR = trap.radius + 72;
    const dist = Math.hypot(dx, dy);
    if (dist < avoidR) {
      const ratio = (avoidR - dist) / avoidR;
      const weight = (trap.phase === 'active' ? 12 : 8) * (0.4 + ratio);
      if (dist > 1e-2) {
        fx += (dx / dist) * weight;
        fy += (dy / dist) * weight;
      } else {
        const toCx = centerX - px;
        const toCy = centerY - py;
        const cLen = Math.hypot(toCx, toCy) || 1;
        fx += (toCx / cLen) * weight;
        fy += (toCy / cLen) * weight;
      }
    }
  }

  // 2b) Wall & obstacle repulsion (<58px from room wall pushes inward)
  const dLeft = px - minX;
  const dRight = maxX - px;
  const dTop = py - minY;
  const dBottom = maxY - py;
  if (dLeft < WALL_REPEL_MARGIN_PX) {
    const t = clamp((WALL_REPEL_MARGIN_PX - dLeft) / WALL_REPEL_MARGIN_PX, 0, 1);
    fx += t * t * 9 + t * 3;
  }
  if (dRight < WALL_REPEL_MARGIN_PX) {
    const t = clamp((WALL_REPEL_MARGIN_PX - dRight) / WALL_REPEL_MARGIN_PX, 0, 1);
    fx -= t * t * 9 + t * 3;
  }
  if (dTop < WALL_REPEL_MARGIN_PX) {
    const t = clamp((WALL_REPEL_MARGIN_PX - dTop) / WALL_REPEL_MARGIN_PX, 0, 1);
    fy += t * t * 9 + t * 3;
  }
  if (dBottom < WALL_REPEL_MARGIN_PX) {
    const t = clamp((WALL_REPEL_MARGIN_PX - dBottom) / WALL_REPEL_MARGIN_PX, 0, 1);
    fy -= t * t * 9 + t * 3;
  }

  for (let i = 0; i < layout.obstacles.length; i += 1) {
    const ob = layout.obstacles[i]!;
    const closestX = clamp(px, ob.x, ob.x + ob.width);
    const closestY = clamp(py, ob.y, ob.y + ob.height);
    const dx = px - closestX;
    const dy = py - closestY;
    const dist = Math.hypot(dx, dy);
    const margin = player.radius + 26;
    if (dist < margin && dist > 1e-3) {
      const t = (margin - dist) / margin;
      fx += (dx / dist) * t * 5.5;
      fy += (dy / dist) * t * 5.5;
    }
  }

  // 3) Kiting, high-priority lateral lunge dodging, & offense vector (Boss priority on Boss waves)
  let primaryTarget = null as (typeof enemies)[number] | null;
  let primaryDist = Infinity;
  let bossTarget = null as (typeof enemies)[number] | null;
  let bossDist = Infinity;

  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i]!;
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - px;
    const dy = enemy.y - py;
    const dist = Math.hypot(dx, dy);
    if (enemy.isBoss) {
      bossTarget = enemy;
      bossDist = dist;
    }
    if (dist < primaryDist) {
      primaryDist = dist;
      primaryTarget = enemy;
    }

    const isTelegraphedLunge = enemy.telegraphKind === 'lunge';
    const isExecutingLunge = enemy.chargePhase === 'charging' || enemy.chargePhase === 'dashing';

    // High-priority lateral dodge perpendicular to any telegraphed or executing lunge corridor
    if (isTelegraphedLunge || isExecutingLunge) {
      let dirX = enemy.chargeDirX;
      let dirY = enemy.chargeDirY;
      if (enemy.telegraphAngles && enemy.telegraphAngles.length > 0) {
        const ang = enemy.telegraphAngles[0]!;
        dirX = Math.cos(ang);
        dirY = Math.sin(ang);
      } else {
        const dLen = Math.hypot(dirX, dirY);
        if (dLen > 1e-3) {
          dirX /= dLen;
          dirY /= dLen;
        } else if (dist > 1e-3) {
          dirX = -dx / dist;
          dirY = -dy / dist;
        }
      }

      const relX = px - enemy.x;
      const relY = py - enemy.y;
      const along = relX * dirX + relY * dirY;
      const perpSigned = relX * -dirY + relY * dirX;
      const perpAbs = Math.abs(perpSigned);
      const lungeLen = enemy.telegraphRangePx ?? (enemy.isBoss ? 220 : enemy.isElite ? 165 : 130);
      const corridorHalfW = player.radius + enemy.radius + 26;

      if (
        along >= -enemy.radius &&
        along <= lungeLen + player.radius + 28 &&
        perpAbs <= corridorHalfW
      ) {
        hasUrgentBullet = true;
        const perpX = -dirY;
        const perpY = dirX;
        const dotCenter = perpX * (centerX - px) + perpY * (centerY - py);
        let sign = Math.abs(perpSigned) > 6 ? (perpSigned >= 0 ? 1 : -1) : dotCenter >= 0 ? 1 : -1;
        // Avoid dodging straight into a room wall when near the centerline of a lunge
        const probeX = px + perpX * sign * 52;
        const probeY = py + perpY * sign * 52;
        const hitsWall =
          probeX < minX + 18 || probeX > maxX - 18 || probeY < minY + 18 || probeY > maxY - 18;
        if (hitsWall && perpAbs < corridorHalfW * 0.5) {
          sign = -sign;
        }
        const urgency = 0.4 + 0.6 * (1 - perpAbs / corridorHalfW);
        const dodgeWeight = (isExecutingLunge ? 20 : 16) * (enemy.isBoss ? 1.25 : 1.0) * urgency;
        fx += perpX * sign * dodgeWeight;
        fy += perpY * sign * dodgeWeight;
      }
    }

    const isActivelyAttacking =
      enemy.chargePhase === 'telegraph' ||
      enemy.chargePhase === 'charging' ||
      enemy.chargePhase === 'dashing' ||
      enemy.bossSkillPhase === 'telegraph' ||
      enemy.bossSkillPhase === 'executing';

    if (enemy.contactDamage > 0 || isActivelyAttacking) {
      // Strong melee avoidance for enemies that deal contact damage or are actively attacking
      const personalSpace = player.radius + enemy.radius + 32;
      if (dist < personalSpace && dist > 1e-2) {
        const push = ((personalSpace - dist) / personalSpace) * (enemy.isBoss ? 7.5 : 4.5);
        fx += (-dx / dist) * push;
        fy += (-dy / dist) * push;
      }
    } else {
      // Peaceful 0-contact-damage mob: tiny anti-overlap nudge only, so AI closes in naturally
      const softSpace = player.radius + enemy.radius + 4;
      if (dist < softSpace && dist > 1e-2) {
        const push = ((softSpace - dist) / softSpace) * 0.75;
        fx += (-dx / dist) * push;
        fy += (-dy / dist) * push;
      }
    }
  }

  const focusEnemy = bossTarget ?? primaryTarget;
  const focusDist = bossTarget ? bossDist : primaryDist;
  const hpRatio = obs.maxHp > 0 ? obs.hp / obs.maxHp : 1;

  // 4a) Soup Patrol goblin heal-aura attraction when HP < 65%
  let seekingSoupAura = false;
  if (hpRatio < SOUP_AURA_HP_THRESHOLD && goblinSummons.length > 0) {
    let nearestSoup = null as (typeof goblinSummons)[number] | null;
    let nearestSoupDist = Infinity;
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
      const healRadius =
        nearestSoup.healRadiusPx ?? ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[nearestSoup.tier];
      const dx = nearestSoup.x - px;
      const dy = nearestSoup.y - py;
      if (nearestSoupDist > healRadius * 0.6) {
        seekingSoupAura = true;
        const pull = hpRatio < 0.45 ? 5.6 : 4.4;
        fx += (dx / nearestSoupDist) * pull;
        fy += (dy / nearestSoupDist) * pull;
      } else if (nearestSoupDist > 10) {
        // Already inside aura: softly orbit near center to keep healing while fighting
        seekingSoupAura = true;
        fx += (dx / nearestSoupDist) * 1.4;
        fy += (dy / nearestSoupDist) * 1.4;
      }
    }
  }

  if (focusEnemy && focusDist > 1e-2) {
    const toEx = (focusEnemy.x - px) / focusDist;
    const toEy = (focusEnemy.y - py) / focusDist;
    const lowRange = attackRange * 0.65;
    const highRange = attackRange * 0.95;
    const offenseScale = seekingSoupAura ? 0.55 : 1.0;

    if (focusDist < lowRange) {
      // Too close: back off / kite
      fx -= toEx * 3.2 * offenseScale;
      fy -= toEy * 3.2 * offenseScale;
    } else if (focusDist > highRange) {
      // Out of slash range: close in
      fx += toEx * 2.5 * offenseScale;
      fy += toEy * 2.5 * offenseScale;
    } else {
      // Sweet spot: strafe tangentially around target, periodically flipping orbit sense
      const orbitDir = Math.floor(tickCount / 120) % 2 === 0 ? 1 : -1;
      fx += -toEy * orbitDir * 2.2 * offenseScale;
      fy += toEx * orbitDir * 2.2 * offenseScale;
    }
  } else if (!seekingSoupAura) {
    // No enemies right now: drift gently toward arena center
    const toCx = centerX - px;
    const toCy = centerY - py;
    const cDist = Math.hypot(toCx, toCy);
    if (cDist > 60) {
      fx += (toCx / cDist) * 1.0;
      fy += (toCy / cDist) * 1.0;
    }
  }

  // 4b) Safe coin pickup attraction when no urgent bullets threaten the player
  if (!hasUrgentBullet && lootDrops.length > 0) {
    let nearestDrop = null as (typeof lootDrops)[number] | null;
    let nearestDropDist = Infinity;
    for (let i = 0; i < lootDrops.length; i += 1) {
      const drop = lootDrops[i]!;
      if ((drop.rogueliteGold ?? 0) <= 0 && (drop.rogueliteXp ?? 0) <= 0) continue;
      const d = Math.hypot(drop.x - px, drop.y - py);
      if (d < nearestDropDist) {
        nearestDropDist = d;
        nearestDrop = drop;
      }
    }
    if (nearestDrop && nearestDropDist > 6 && nearestDropDist < 340) {
      const dx = nearestDrop.x - px;
      const dy = nearestDrop.y - py;
      const weight = seekingSoupAura ? 0.6 : nearestDropDist < 180 ? 2.1 : 1.4;
      fx += (dx / nearestDropDist) * weight;
      fy += (dy / nearestDropDist) * weight;
    }
  }

  const len = Math.hypot(fx, fy);
  if (!Number.isFinite(len) || len < 0.05) {
    return { x: 0, y: 0 };
  }
  return { x: fx / len, y: fy / len };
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

const STAT_WEIGHTS_BY_ARCHETYPE: Readonly<Record<RogueliteAiArchetype, StatWeightProfile>> = {
  balanced: {
    maxHp: 0.62,
    hpRegenPerSec: 6.5,
    armor: 3.4,
    dodgePct: 120,
    flatDamage: 3.2,
    damagePct: 95,
    attackSpeedPct: 90,
    critChancePct: 105,
    critDamagePct: 45,
    lifestealPct: 145,
    moveSpeedPct: 65,
    attackRangePct: 50,
    pickupRadiusPct: 24,
    luck: 0.9,
    skillCooldownPct: 16,
    summonPowerPct: 10,
    shopDiscountPct: 80,
    enemyBulletSpeedPct: -85,
  },
  glass_cannon: {
    maxHp: 0.16,
    hpRegenPerSec: 1.8,
    armor: 0.9,
    dodgePct: 40,
    flatDamage: 5.8,
    damagePct: 165,
    attackSpeedPct: 155,
    critChancePct: 185,
    critDamagePct: 98,
    lifestealPct: 85,
    moveSpeedPct: 48,
    attackRangePct: 42,
    pickupRadiusPct: 14,
    luck: 0.85,
    skillCooldownPct: 20,
    summonPowerPct: 10,
    shopDiscountPct: 60,
    enemyBulletSpeedPct: -35,
  },
  summoner: {
    maxHp: 0.68,
    hpRegenPerSec: 5.5,
    armor: 3.2,
    dodgePct: 115,
    flatDamage: 2.8,
    damagePct: 75,
    attackSpeedPct: 55,
    critChancePct: 70,
    critDamagePct: 30,
    lifestealPct: 90,
    moveSpeedPct: 75,
    attackRangePct: 35,
    pickupRadiusPct: 32,
    luck: 1.25,
    skillCooldownPct: 155,
    summonPowerPct: 145,
    shopDiscountPct: 105,
    enemyBulletSpeedPct: -90,
  },
};

const SPECIAL_EFFECT_BONUS: Readonly<
  Record<RogueliteAiArchetype, Readonly<Record<string, number>>>
> = {
  balanced: {
    burn_on_crit: 14,
    overheal_shield: 16,
    fatal_revive_once: 26,
    wave_clear_interest: 16,
    bounty_pool_boost: 10,
    free_first_reroll: 16,
    bullet_slow_aura: 14,
    trap_damage_halved: 10,
    reflect_projectile_on_slash: 22,
    shockwave_on_hit: 16,
    boss_execute_threshold: 24,
  },
  glass_cannon: {
    burn_on_crit: 26,
    overheal_shield: 10,
    fatal_revive_once: 16,
    wave_clear_interest: 14,
    bounty_pool_boost: 8,
    free_first_reroll: 14,
    bullet_slow_aura: 6,
    trap_damage_halved: 4,
    reflect_projectile_on_slash: 10,
    shockwave_on_hit: 8,
    boss_execute_threshold: 38,
  },
  summoner: {
    burn_on_crit: 12,
    overheal_shield: 12,
    fatal_revive_once: 22,
    wave_clear_interest: 20,
    bounty_pool_boost: 12,
    free_first_reroll: 22,
    bullet_slow_aura: 16,
    trap_damage_halved: 12,
    reflect_projectile_on_slash: 16,
    shockwave_on_hit: 20,
    boss_execute_threshold: 18,
  },
};

const MODULE_BASE_PREFERENCE: Readonly<
  Record<RogueliteAiArchetype, Readonly<Record<RogueliteAutoModuleId, number>>>
> = {
  balanced: {
    mod_chain_lightning_stove: 16,
    mod_bouncing_rolling_pin: 14,
    mod_schnitzel_hammer: 15,
    mod_orbiting_spatulas: 18,
    mod_frost_shaved_ice: 17,
    mod_chili_turret_goblin: 16,
    mod_soup_patrol_goblin: 20,
    mod_pepper_mortar_goblin: 17,
  },
  glass_cannon: {
    mod_chain_lightning_stove: 20,
    mod_bouncing_rolling_pin: 18,
    mod_schnitzel_hammer: 15,
    mod_orbiting_spatulas: 14,
    mod_frost_shaved_ice: 21,
    mod_chili_turret_goblin: 19,
    mod_soup_patrol_goblin: 10,
    mod_pepper_mortar_goblin: 18,
  },
  summoner: {
    mod_chain_lightning_stove: 20,
    mod_bouncing_rolling_pin: 16,
    mod_schnitzel_hammer: 18,
    mod_orbiting_spatulas: 24,
    mod_frost_shaved_ice: 18,
    mod_chili_turret_goblin: 38,
    mod_soup_patrol_goblin: 40,
    mod_pepper_mortar_goblin: 39,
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
): number {
  if (!delta) return 0;
  const w = STAT_WEIGHTS_BY_ARCHETYPE[archetype];
  const lateEconomyDecay = waveNumber >= 19 ? 0.25 : waveNumber >= 15 ? 0.55 : 1.0;
  let score = 0;

  if (delta.maxHp) {
    // Low HP boosts survival weight slightly even for glass cannon; balanced shores up late-game HP
    const lowHpBoost =
      stats.maxHp < 70 && delta.maxHp > 0
        ? 1.5
        : archetype === 'balanced' && waveNumber >= 14 && stats.maxHp < 220 && delta.maxHp > 0
          ? 1.55
          : 1.0;
    score += delta.maxHp * w.maxHp * lowHpBoost;
  }
  if (delta.hpRegenPerSec) {
    score += delta.hpRegenPerSec * w.hpRegenPerSec;
  }
  if (delta.armor) {
    const decay = capDecayFactor(
      stats.armorDamageReduction,
      ROGUELITE_STAT_CAPS.maxArmorReduction,
      delta.armor > 0 ? 0.04 : 0,
    );
    const lateArmorBoost =
      archetype === 'balanced' && waveNumber >= 14 && stats.armor < 24 && delta.armor > 0
        ? 1.55
        : 1.0;
    score += delta.armor * w.armor * (delta.armor > 0 ? decay * lateArmorBoost : 1);
  }
  if (delta.dodgePct) {
    const decay = capDecayFactor(stats.dodgePct, ROGUELITE_STAT_CAPS.maxDodgePct, delta.dodgePct);
    score += delta.dodgePct * w.dodgePct * decay;
  }
  const lateBalancedDmgDecay =
    archetype === 'balanced' && waveNumber >= 18 && stats.finalDamage >= 100 ? 0.45 : 1.0;
  if (delta.flatDamage) {
    score += delta.flatDamage * w.flatDamage * (delta.flatDamage > 0 ? lateBalancedDmgDecay : 1);
  }
  if (delta.damagePct) {
    score += delta.damagePct * w.damagePct * (delta.damagePct > 0 ? lateBalancedDmgDecay : 1);
  }
  if (delta.attackSpeedPct) {
    const decay = capDecayFactor(
      stats.attackSpeedMult,
      ROGUELITE_STAT_CAPS.maxAttackSpeedMult,
      delta.attackSpeedPct,
    );
    score += delta.attackSpeedPct * w.attackSpeedPct * decay;
  }
  if (delta.critChancePct) {
    const critCap = archetype === 'balanced' ? 0.4 : ROGUELITE_STAT_CAPS.maxCritChancePct;
    const decay = capDecayFactor(stats.critChancePct, critCap, delta.critChancePct);
    score += delta.critChancePct * w.critChancePct * decay;
  }
  if (delta.critDamagePct) {
    const decay = capDecayFactor(
      stats.critDamageMult,
      ROGUELITE_STAT_CAPS.maxCritDamageMult,
      delta.critDamagePct,
    );
    // Crit damage scales with actual crit chance
    const critSynergy = 0.65 + stats.critChancePct * 1.4;
    score += delta.critDamagePct * w.critDamagePct * decay * critSynergy;
  }
  if (delta.lifestealPct) {
    const decay = capDecayFactor(
      stats.lifestealPct,
      ROGUELITE_STAT_CAPS.maxLifestealPct,
      delta.lifestealPct,
    );
    score += delta.lifestealPct * w.lifestealPct * decay;
  }
  if (delta.moveSpeedPct) {
    const decay = capDecayFactor(
      stats.moveSpeedMult,
      ROGUELITE_STAT_CAPS.maxMoveSpeedMult,
      delta.moveSpeedPct,
    );
    score += delta.moveSpeedPct * w.moveSpeedPct * decay;
  }
  if (delta.attackRangePct) {
    const decay = capDecayFactor(
      stats.attackRangeMult,
      ROGUELITE_STAT_CAPS.maxAttackRangeMult,
      delta.attackRangePct,
    );
    score += delta.attackRangePct * w.attackRangePct * decay;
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
    score += delta.luck * w.luck * lateEconomyDecay;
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
    score += delta.summonPowerPct * w.summonPowerPct;
  }
  if (delta.shopDiscountPct) {
    const decay = capDecayFactor(
      stats.shopDiscountPct,
      ROGUELITE_STAT_CAPS.maxShopDiscountPct,
      delta.shopDiscountPct,
    );
    score += delta.shopDiscountPct * w.shopDiscountPct * decay * lateEconomyDecay;
  }
  if (delta.enemyBulletSpeedPct) {
    const decay = capDecayFactor(
      stats.enemyBulletSpeedMult,
      ROGUELITE_STAT_CAPS.minEnemyBulletSpeedMult,
      delta.enemyBulletSpeedPct,
      true,
    );
    score += delta.enemyBulletSpeedPct * w.enemyBulletSpeedPct * decay;
  }

  return score;
}

function scoreLevelUpOption(
  opt: RogueliteLevelUpOption,
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
): number {
  const rarityTieBreaker =
    opt.rarity === 'epic' ? 3 : opt.rarity === 'rare' ? 2 : opt.rarity === 'uncommon' ? 1 : 0;
  return scoreStatDelta(opt.statDelta, archetype, stats, waveNumber) + rarityTieBreaker;
}

function pickWeaponMod(
  choices: readonly WeaponModDef[],
  archetype: RogueliteAiArchetype,
  stats: RogueliteComputedStats,
  waveNumber: number,
): WeaponModDef | null {
  if (choices.length === 0) return null;
  const preferredOrder: Record<RogueliteAiArchetype, readonly string[]> = {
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
    const s = scoreStatDelta(mod.statDelta, archetype, stats, waveNumber);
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
}

function evaluateShopOffer(params: {
  readonly offer: RogueliteShopOffer;
  readonly archetype: RogueliteAiArchetype;
  readonly stats: RogueliteComputedStats;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly ownedItems: Readonly<Record<string, number>>;
  readonly gold: number;
  readonly waveNumber: number;
}): EvaluatedShopOffer {
  const { offer, archetype, stats, equippedModules, ownedItems, gold, waveNumber } = params;

  if (offer.purchased) {
    return { offer, score: -999, triggersMerge: false, canBuyNow: false, canSlot: false };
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

    let score = MODULE_BASE_PREFERENCE[archetype][moduleId] ?? 18;
    // Tier scaling value (summoner heavily prioritizes high-tier modules; balanced/glass_cannon focus on main weapon)
    score += (moduleTier - 1) * (archetype === 'summoner' ? 24 : archetype === 'balanced' ? 8 : 6);

    // Passive stat delta on T2+ modules
    if (tierSpec?.statDelta) {
      score += scoreStatDelta(tierSpec.statDelta, archetype, stats, waveNumber);
    }

    // Encourage balanced & summoner to pick up at least one soup goblin early
    const soupCount = equippedModules.filter((m) => m.moduleId === 'mod_soup_patrol_goblin').length;
    if (moduleId === 'mod_soup_patrol_goblin' && soupCount === 0) {
      score += archetype === 'summoner' ? 35 : archetype === 'balanced' ? 14 : 0;
    }

    // Encourage 2-to-1 merge upgrades (massive for summoner, modest for balanced/glass_cannon)
    if (hasMatch) {
      const mergeTierBonus = moduleTier === 3 ? 24 : moduleTier === 2 ? 16 : 10;
      score += (archetype === 'summoner' ? 60 : archetype === 'balanced' ? 10 : 6) + mergeTierBonus;
    }

    // Balanced keeps focus on main weapon + <=3 T1/T2/T3 support modules rather than rushing T4 slots
    if (archetype === 'balanced' && equippedModules.length >= 3 && !hasMatch) {
      score -= 80;
    }
    if (archetype === 'balanced' && equippedModules.length >= 4) {
      score -= 80;
    }
    if (
      archetype === 'balanced' &&
      (moduleTier >= 3 || equippedModules.some((m) => m.moduleId === moduleId && m.tier >= 3))
    ) {
      score -= 150;
    }

    // Glass cannon prefers keeping slots open for empty-slot weapon damage
    if (archetype === 'glass_cannon' && equippedModules.length >= 2 && !hasMatch) {
      score -= 80;
    }
    if (archetype === 'glass_cannon' && equippedModules.length >= 3) {
      score -= 80;
    }
    if (archetype === 'glass_cannon' && moduleTier >= 3) {
      score -= 150;
    }

    // Balanced aims for ~2-3 early support modules over a 24-wave run
    if (archetype === 'balanced' && equippedModules.length < 2) {
      score += 6;
    }

    return { offer, score, triggersMerge: hasMatch, canBuyNow, canSlot };
  }

  // Item offer
  const itemDef = getRogueliteShopItemDef(offer.refId);
  if (!itemDef) {
    return { offer, score: -999, triggersMerge: false, canBuyNow: false, canSlot: false };
  }
  const owned = ownedItems[itemDef.id] ?? 0;
  const canSlot = owned < itemDef.maxStacks;
  const canBuyNow = canSlot && gold >= offer.price;

  let score = scoreStatDelta(itemDef.statDelta, archetype, stats, waveNumber);
  if (itemDef.specialEffectId) {
    const fxBonus = SPECIAL_EFFECT_BONUS[archetype][itemDef.specialEffectId] ?? 6;
    const economyFxDecay =
      (itemDef.specialEffectId === 'wave_clear_interest' ||
        itemDef.specialEffectId === 'free_first_reroll' ||
        itemDef.specialEffectId === 'bounty_pool_boost') &&
      waveNumber >= 19
        ? 0.2
        : 1.0;
    // Duplicate specialEffectId gives reduced marginal bonus
    const alreadyHasFx = stats.activeSpecialEffects.includes(itemDef.specialEffectId);
    score += fxBonus * economyFxDecay * (alreadyHasFx ? 0.3 : 1.0);
  }

  return { offer, score, triggersMerge: false, canBuyNow, canSlot };
}

function resolvePostWavePhase(params: {
  readonly engine: GameEngine;
  readonly ctrl: RogueliteSessionController;
  readonly archetype: RogueliteAiArchetype;
  readonly waveNumber: number;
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
  const { engine, ctrl, archetype, waveNumber } = params;

  // 1) Level-up choices (may queue multiple level-ups)
  const lowLevelUpScoreThreshold = archetype === 'glass_cannon' ? 14 : 11;
  let safety = 0;
  while (ctrl.getPhase() === 'level_up' && safety < 32) {
    safety += 1;
    let snap = engine.getSnapshot();
    let choices = snap.rogueliteCold.pendingLevelUpChoices;
    if (choices.length === 0) break;

    const stats = snap.rogueliteCold.computedStats;
    let best = choices[0]!;
    let bestScore = scoreLevelUpOption(best, archetype, stats, waveNumber);
    for (let i = 1; i < choices.length; i += 1) {
      const s = scoreLevelUpOption(choices[i]!, archetype, stats, waveNumber);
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
          bestScore = scoreLevelUpOption(best, archetype, stats, waveNumber);
          for (let i = 1; i < choices.length; i += 1) {
            const s = scoreLevelUpOption(choices[i]!, archetype, stats, waveNumber);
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
    const picked = pickWeaponMod(
      snap.rogueliteCold.pendingWeaponModChoices,
      archetype,
      snap.rogueliteCold.computedStats,
      waveNumber,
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

  const maxRerolls = archetype === 'summoner' ? 3 : 2;
  const minBuyScore = archetype === 'glass_cannon' ? 12 : archetype === 'summoner' ? 14 : 7;
  const lockScoreThreshold = archetype === 'summoner' ? 42 : 34;

  for (let pass = 0; pass <= maxRerolls + (archetype === 'balanced' ? 1 : 0); pass += 1) {
    // Greedily purchase valuable affordable offers on the current shelf
    for (let buyStep = 0; buyStep < 6; buyStep += 1) {
      const snap = engine.getSnapshot();
      const gold = snap.rogueliteHot.gold;
      const cold = snap.rogueliteCold;

      const evaluated = cold.shopOffers.map((offer) =>
        evaluateShopOffer({
          offer,
          archetype,
          stats: cold.computedStats,
          equippedModules: cold.equippedModules,
          ownedItems: cold.ownedItems,
          gold,
          waveNumber,
        }),
      );

      // For summoner with full 6 slots, if a high-tier/goblin module is on shelf and affordable
      // and we hold a weaker T1 non-goblin module, sell that T1 module to make room
      if (archetype === 'summoner' && cold.equippedModules.length >= ROGUELITE_MAX_MODULE_SLOTS) {
        const blockedGoblin = evaluated.find(
          (e) =>
            !e.offer.purchased &&
            e.offer.offerType === 'module' &&
            !e.canSlot &&
            gold >= e.offer.price &&
            (e.offer.refId === 'mod_chili_turret_goblin' ||
              e.offer.refId === 'mod_soup_patrol_goblin' ||
              e.offer.refId === 'mod_pepper_mortar_goblin'),
        );
        if (blockedGoblin) {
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

      const effectiveMinBuyScore =
        archetype === 'balanced' && pass > 0 ? Math.min(minBuyScore, 5) : minBuyScore;
      const buyable = evaluated
        .filter((e) => e.canBuyNow && e.score >= effectiveMinBuyScore)
        .sort((a, b) => {
          // Always prioritize 2-to-1 merges first for summoner; balanced/glass_cannon rank by score & efficiency
          if (archetype === 'summoner' && a.triggersMerge !== b.triggersMerge) {
            return a.triggersMerge ? -1 : 1;
          }
          const priceScale = archetype === 'balanced' ? 1 + waveNumber * 0.14 : 1;
          const effWeight = archetype === 'balanced' ? (waveNumber >= 12 ? 70 : 28) : 12;
          const effA = a.score + (a.score / Math.max(18, a.offer.price / priceScale)) * effWeight;
          const effB = b.score + (b.score / Math.max(18, b.offer.price / priceScale)) * effWeight;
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
        // A 2-to-1 merge reduces count relative to prev+1 while advancing tier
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

    // Lock high-value unaffordable offers (Rare/Epic or mergeable modules) for next wave
    const maxLocks = archetype === 'summoner' ? 2 : 1;
    let currentLocked = offersAfterBuy.filter((o) => !o.purchased && o.locked).length;
    if (currentLocked < maxLocks) {
      const lockCandidates = offersAfterBuy
        .map((offer) =>
          evaluateShopOffer({
            offer,
            archetype,
            stats: postBuySnap.rogueliteCold.computedStats,
            equippedModules: postBuySnap.rogueliteCold.equippedModules,
            ownedItems: postBuySnap.rogueliteCold.ownedItems,
            gold: postBuySnap.rogueliteHot.gold,
            waveNumber,
          }),
        )
        .filter(
          (e) =>
            !e.offer.purchased &&
            !e.offer.locked &&
            e.canSlot &&
            postBuySnap.rogueliteHot.gold < e.offer.price &&
            !(
              archetype !== 'summoner' &&
              e.offer.offerType === 'module' &&
              ((e.offer.tier ?? 1) >= 3 || postBuySnap.rogueliteCold.equippedModules.length >= 3)
            ) &&
            (e.triggersMerge ||
              e.offer.rarity === 'rare' ||
              e.offer.rarity === 'epic' ||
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

    // Decide whether to reroll shop (allow 1 bonus early/mid reroll for balanced when < 2 buys)
    const effectiveMaxRerolls =
      archetype === 'balanced' && shopBoughtCount < 2 && waveNumber <= 11
        ? maxRerolls + 1
        : maxRerolls;
    if (pass >= effectiveMaxRerolls) break;
    const preRerollSnap = engine.getSnapshot();
    const rerollCost = preRerollSnap.rogueliteCold.rerollCost;
    const goldNow = preRerollSnap.rogueliteHot.gold;
    const unlockedUnpurchased = preRerollSnap.rogueliteCold.shopOffers.filter(
      (o) => !o.locked,
    ).length;
    if (unlockedUnpurchased === 0) break;

    const minReserveAfterReroll =
      archetype === 'balanced'
        ? Math.max(14, Math.round(14 + waveNumber * 1.5))
        : Math.max(18, Math.round(20 + waveNumber * 2.5));
    const shouldReroll =
      rerollCost === 0 ||
      (goldNow >= rerollCost + minReserveAfterReroll && goldNow >= rerollCost * 2);
    if (!shouldReroll) break;

    if (engine.rerollRogueliteShop()) {
      shopSpent += rerollCost;
      shopRerollCount += 1;
    } else {
      break;
    }
  }

  // If balanced is leaving a shop with < 2 buys, grab affordable net-positive stat items instead of idling gold
  if (archetype === 'balanced' && shopBoughtCount < 2) {
    for (let step = 0; step < 2 - shopBoughtCount; step += 1) {
      const fallbackSnap = engine.getSnapshot();
      const fallbackItem = fallbackSnap.rogueliteCold.shopOffers
        .filter(
          (o) =>
            !o.purchased && o.offerType === 'item' && fallbackSnap.rogueliteHot.gold >= o.price,
        )
        .map((offer) =>
          evaluateShopOffer({
            offer,
            archetype,
            stats: fallbackSnap.rogueliteCold.computedStats,
            equippedModules: fallbackSnap.rogueliteCold.equippedModules,
            ownedItems: fallbackSnap.rogueliteCold.ownedItems,
            gold: fallbackSnap.rogueliteHot.gold,
            waveNumber,
          }),
        )
        .filter((e) => e.canBuyNow && e.score >= 0)
        .sort((a, b) => b.score - a.score)[0];
      if (!fallbackItem || !engine.buyRogueliteShopOffer(fallbackItem.offer.slotIndex)) break;
      shopSpent += fallbackItem.offer.price;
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
  const chefArchetypeId: ChefArchetypeId = options.chefArchetypeId ?? DEFAULT_CHEF_ARCHETYPE_ID;
  const seed = options.seed ?? 1337;
  const dtSec = options.dtSec ?? 1 / 30;
  const decisionIntervalTicks = Math.max(1, Math.floor(options.decisionIntervalTicks ?? 3));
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

    if (!engine.startRogueliteRun(weaponId, chefArchetypeId)) {
      throw new Error(`Failed to start roguelite run for weapon=${weaponId}`);
    }

    const ctrl = engine.getRogueliteController();
    const waveRecords: RogueliteWavePlaytestRecord[] = [];
    let totalModuleMerges = 0;
    let totalShopLocks = 0;
    let defeatWave: number | null = null;
    let reachedWave = 1;

    for (let waveNum = 1; waveNum <= maxWave; waveNum += 1) {
      reachedWave = waveNum;
      const waveCfg = getRogueliteWaveConfig(waveNum);
      const maxTicks = Math.ceil((waveCfg.durationSec * 2.5 + 16) / dtSec);

      let tick = 0;
      while (ctrl.getPhase() === 'combat' && tick < maxTicks) {
        const hot = ctrl.buildHotSnapshot();
        if (hot.bossVictoryActive && hot.bossVictoryRewardCollected) {
          engine.input.setTouchMoveAxis(0, 0);
          if (engine.dismissRogueliteBossRewardToast()) {
            break;
          }
        } else if (hot.waveClearActive) {
          engine.input.setTouchMoveAxis(0, 0);
        } else if (tick % decisionIntervalTicks === 0) {
          const obs = ctrl.getArenaObservation();
          const steer = computeAiSteeringVector(obs, tick);
          engine.input.setTouchMoveAxis(steer.x, steer.y);
        }
        engine.stepSimulationForTest(dtSec);
        tick += 1;
      }

      engine.input.setTouchMoveAxis(0, 0);

      const phaseAfterCombat = ctrl.getPhase();
      const survived = phaseAfterCombat !== 'defeat';
      const telemetry = ctrl.getWaveTelemetry();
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
          waveNumber: waveNum,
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
          waveNumber: waveNum,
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
  lines.push('  CHEF KNIGHT · HEARTH TRIAL (v1.2-Sim) HEADLESS AI PLAYTEST DIAGNOSTIC REPORT');
  lines.push('================================================================================');
  lines.push('');

  // 1) Cross-run comparison matrix
  lines.push('### Run Summary Matrix');
  lines.push(
    '| Archetype | Weapon | Seed | Result | Kills | Lv | AvgBuy | Shops4/4 | W12 In/Out | AvgBoss(s) | MinTTK(s) | WpnDmg% | BulClr% | SoupHeal | LSHeal | Caps | WallMs | Warnings |',
  );
  lines.push(
    '| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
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
      `| ${r.archetype} | ${r.weaponId} | ${r.seed} | ${resultStr} | ${r.totalKills} | ${r.finalLevel} | ${fmtNum(r.avgShopBuys, 2)} | ${r.shopFullClearCount}/${r.totalShopsVisited} | ${w12Str} | ${fmtNum(r.avgBossKillTimeSec, 1)} | ${fmtNum(r.minWaveNormalTtkSec, 2)} | ${fmtPct(r.overallWeaponDamageSharePct)} | ${fmtPct(r.overallBulletMitigationPct)} | ${Math.round(r.totalSoupHeal)} | ${Math.round(r.totalLifestealHeal)} | ${r.cappedStatCount} | ${r.elapsedWallMs} | ${warnStr} |`,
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
      `#### [${r.archetype} | ${r.weaponId} | seed=${r.seed}] ${r.cleared ? 'CLEARED' : `DEFEAT@W${r.defeatWave}`} | Warnings: ${r.warnings.length > 0 ? r.warnings.join(' ') : 'NONE'}`,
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
      '| W | Kills | TTK(s) | Boss(s) | WpnDmg% | Bul(F/P/C Clr%) | Hit/Ddg | Soup/LS | Gold(Drop/Col/Bnty) | Shop(In/Sp/Buy/4?) | Lv |',
    );
    lines.push('| ---: | ---: | ---: | ---: | ---: | --- | --- | --- | --- | --- | ---: |');
    for (const w of r.waves) {
      const bulStr = `${w.enemyBulletsFired}/${w.enemyBulletsParried}/${w.enemyBulletsCleared} (${fmtPct(w.bulletMitigationPct)})`;
      const shopStr =
        w.shopEnterGold !== null
          ? `${w.shopEnterGold}/${w.shopSpent}/${w.shopBoughtCount}/${w.clearedInitial4Slots ? 'Y' : 'N'}`
          : '-';
      lines.push(
        `| ${w.wave}${w.isBossWave ? '*' : ''} | ${w.kills} | ${fmtNum(w.realNormalTtkSec, 2)} | ${fmtNum(w.bossKillTimeSec, 1)} | ${fmtPct(w.weaponDamageSharePct)} | ${bulStr} | ${w.playerHitsTaken}/${w.playerDodges} | ${Math.round(w.hpHealedBySoupAura)}/${Math.round(w.hpHealedByLifesteal)} | ${w.killGoldDropped}/${w.killGoldCollected}/${w.bountyPoolPayout} | ${shopStr} | ${w.endLevel} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
