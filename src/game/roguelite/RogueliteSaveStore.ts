/**
 * Standalone lightweight persistence store for Roguelite mode ("Hearth Trial").
 *
 * Strictly isolated from mainline `SaveManager`:
 * - Uses its own dedicated localStorage key (`chef_knight_roguelite_v1`).
 * - Never reads, writes, or touches mainline S1/S2 save keys (`chef_knight_save_v1`).
 * - Provides full JSON fault tolerance and schema sanitization on load.
 */

import {
  CHEF_ARCHETYPES_BY_ID,
  type ChefArchetypeId,
  DEFAULT_CHEF_ARCHETYPE_ID,
  getRogueliteWaveConfig,
  getRogueliteWeaponCombatStyle,
  isRogueliteWeaponId,
  ROGUELITE_AUTO_MODULES_BY_ID,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS_BY_ID,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteCombatStyle,
  type RogueliteComputedStats,
  type RogueliteDefeatCause,
  type RogueliteEquippedModule,
  type RogueliteMetaState,
  type RogueliteModuleTier,
  type RogueliteRarity,
  type RogueliteRawStatSums,
  type RogueliteRunHistoryEntry,
  type RogueliteRunPhase,
  type RogueliteRunState,
  type RogueliteRunStats,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  type RogueliteWeaponId,
  WEAPON_MODS_BY_ID,
} from '@/data/roguelite';
import { BIOMES } from '@/data/stages';
import type { BiomeId } from '@/data/types';
import { DEFAULT_WEAPON_ID } from '@/data/weapons';
import { ROGUELITE_SHOP_SLOT_COUNT } from './rogueliteShopLogic';
import { computeRogueliteStats, ROGUELITE_BASE_STATS } from './rogueliteStats';

export const ROGUELITE_STORAGE_KEY = 'chef_knight_roguelite_v1';
export const ROGUELITE_SAVE_SCHEMA_VERSION = 1;
export const ROGUELITE_MAX_RUN_HISTORY = 20;

export interface RogueliteStorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RogueliteSaveEnvelope {
  readonly version: number;
  readonly meta: RogueliteMetaState;
  readonly activeRun: RogueliteRunState | null;
  readonly history: readonly RogueliteRunHistoryEntry[];
}

export interface RogueliteRunSummaryInput {
  readonly score: number;
  readonly highestWave: number;
  readonly cleared: boolean;
  readonly historyEntry?: RogueliteRunHistoryEntry;
}

export interface RogueliteRecordRunResult {
  readonly meta: RogueliteMetaState;
  readonly saved: boolean;
  readonly activeRunCleared: boolean;
}

type RogueliteLoadStatus = 'ok' | 'empty' | 'no_storage' | 'read_error' | 'parse_error';

interface RogueliteLoadOutcome {
  readonly status: RogueliteLoadStatus;
  readonly meta: RogueliteMetaState;
  readonly activeRun: RogueliteRunState | null;
  readonly history: readonly RogueliteRunHistoryEntry[];
}

const VALID_RARITIES = new Set<string>(ROGUELITE_RARITY_ORDER);
const VALID_BIOME_IDS = new Set<string>(BIOMES.map((b) => b.id));
const VALID_DEFEAT_CAUSES = new Set<string>(['enemy', 'projectile', 'trap', 'boss']);
const VALID_RESUMABLE_PHASES = new Set<string>(['combat', 'level_up', 'weapon_mod_pick', 'shop']);

function resolveDefaultStorage(): RogueliteStorageBackend | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function sanitizePosInt(value: unknown, fallback: number, max?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  const floored = Math.floor(value);
  return max !== undefined ? Math.min(max, floored) : floored;
}

function sanitizeIso(value: unknown): string {
  if (typeof value === 'string' && value.trim().length > 0 && value.length <= 64) {
    return value;
  }
  return new Date().toISOString();
}

function sanitizeRarity(value: unknown, fallback: RogueliteRarity = 'common'): RogueliteRarity {
  return typeof value === 'string' && VALID_RARITIES.has(value)
    ? (value as RogueliteRarity)
    : fallback;
}

function sanitizeHistoryCombatStyle(
  value: unknown,
  weaponId: RogueliteWeaponId,
): RogueliteCombatStyle {
  if (value === 'melee' || value === 'ranged') return value;
  return getRogueliteWeaponCombatStyle(weaponId);
}

function sanitizeTier(value: unknown, fallback: RogueliteModuleTier = 1): RogueliteModuleTier {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(1, Math.min(ROGUELITE_MAX_MODULE_TIER, Math.floor(value)));
  return clamped as RogueliteModuleTier;
}

function sanitizeStatDelta(raw: unknown): RogueliteStatDelta {
  if (!isPlainRecord(raw)) return {};
  const keys: ReadonlyArray<keyof RogueliteStatDelta> = [
    'maxHp',
    'hpRegenPerSec',
    'armor',
    'dodgePct',
    'flatDamage',
    'damagePct',
    'attackSpeedPct',
    'critChancePct',
    'critDamagePct',
    'lifestealPct',
    'moveSpeedPct',
    'attackRangePct',
    'pickupRadiusPct',
    'luck',
    'skillCooldownPct',
    'summonPowerPct',
    'shopDiscountPct',
    'enemyBulletSpeedPct',
  ];
  const out: Record<string, number> = {};
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val;
    }
  }
  return out as RogueliteStatDelta;
}

function sanitizeNonNegNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.round(value * 10) / 10;
}

function sanitizeFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function createEmptyRogueliteRunStats(): RogueliteRunStats {
  return {
    totalCombatSec: 0,
    eliteKills: 0,
    weaponDamage: 0,
    moduleDamage: 0,
    totalGoldEarned: 0,
    totalGoldSpent: 0,
    totalHitsTaken: 0,
    totalDodges: 0,
    totalHealing: 0,
    fastestBossKillSec: null,
    bossSpeedBonusGold: 0,
  };
}

export function sanitizeRogueliteRunStats(raw: unknown): RogueliteRunStats {
  if (!isPlainRecord(raw)) return createEmptyRogueliteRunStats();
  const rawFastest = raw.fastestBossKillSec;
  const fastestBossKillSec =
    typeof rawFastest === 'number' && Number.isFinite(rawFastest) && rawFastest > 0
      ? Math.round(rawFastest * 10) / 10
      : null;
  const defeatCause: RogueliteDefeatCause | undefined =
    typeof raw.defeatCause === 'string' && VALID_DEFEAT_CAUSES.has(raw.defeatCause)
      ? (raw.defeatCause as RogueliteDefeatCause)
      : undefined;
  return {
    totalCombatSec: sanitizeNonNegNumber(raw.totalCombatSec, 0),
    eliteKills: sanitizeNonNegInt(raw.eliteKills, 0),
    weaponDamage: sanitizeNonNegInt(raw.weaponDamage, 0),
    moduleDamage: sanitizeNonNegInt(raw.moduleDamage, 0),
    totalGoldEarned: sanitizeNonNegInt(raw.totalGoldEarned, 0),
    totalGoldSpent: sanitizeNonNegInt(raw.totalGoldSpent, 0),
    totalHitsTaken: sanitizeNonNegInt(raw.totalHitsTaken, 0),
    totalDodges: sanitizeNonNegInt(raw.totalDodges, 0),
    totalHealing: sanitizeNonNegInt(raw.totalHealing, 0),
    fastestBossKillSec,
    bossSpeedBonusGold: sanitizeNonNegInt(raw.bossSpeedBonusGold, 0),
    ...(defeatCause !== undefined ? { defeatCause } : {}),
  };
}

function sanitizeOwnedItems(raw: unknown): Record<string, number> {
  const ownedItems: Record<string, number> = {};
  if (isPlainRecord(raw)) {
    for (const [itemId, count] of Object.entries(raw)) {
      const def = ROGUELITE_SHOP_ITEMS_BY_ID.get(itemId);
      if (!def) continue;
      const safeCount = sanitizeNonNegInt(count, 0);
      if (safeCount > 0) {
        ownedItems[itemId] = Math.min(def.maxStacks, safeCount);
      }
    }
  }
  return ownedItems;
}

function sanitizeEquippedModules(raw: unknown): RogueliteEquippedModule[] {
  const equippedModules: RogueliteEquippedModule[] = [];
  if (!Array.isArray(raw)) return equippedModules;
  const usedInstanceIds = new Set<string>();
  const usedSlots = new Set<number>();
  for (const entry of raw) {
    if (equippedModules.length >= ROGUELITE_MAX_MODULE_SLOTS) break;
    if (!isPlainRecord(entry)) continue;
    if (
      typeof entry.moduleId !== 'string' ||
      !ROGUELITE_AUTO_MODULES_BY_ID.has(entry.moduleId as RogueliteAutoModuleId)
    ) {
      continue;
    }
    const rawInstanceId =
      typeof entry.instanceId === 'string' && entry.instanceId.trim().length > 0
        ? entry.instanceId.trim()
        : '';
    let instanceId = rawInstanceId;
    if (!instanceId || usedInstanceIds.has(instanceId)) {
      let suffix = equippedModules.length + 1;
      instanceId = `${entry.moduleId}_${suffix}`;
      while (usedInstanceIds.has(instanceId)) {
        suffix += 1;
        instanceId = `${entry.moduleId}_${suffix}`;
      }
    }
    usedInstanceIds.add(instanceId);

    const rawSlot = entry.slotIndex;
    const validSlot =
      typeof rawSlot === 'number' &&
      Number.isInteger(rawSlot) &&
      rawSlot >= 0 &&
      rawSlot < ROGUELITE_MAX_MODULE_SLOTS &&
      !usedSlots.has(rawSlot)
        ? rawSlot
        : undefined;
    if (validSlot !== undefined) {
      usedSlots.add(validSlot);
    }

    equippedModules.push({
      instanceId,
      moduleId: entry.moduleId as RogueliteAutoModuleId,
      tier: sanitizeTier(entry.tier, 1),
      ...(validSlot !== undefined ? { slotIndex: validSlot } : {}),
    });
  }
  return equippedModules;
}

function sanitizeWeaponModIds(raw: unknown): string[] {
  const weaponModIds: string[] = [];
  if (!Array.isArray(raw)) return weaponModIds;
  const seen = new Set<string>();
  for (const modId of raw) {
    if (typeof modId === 'string' && WEAPON_MODS_BY_ID.has(modId) && !seen.has(modId)) {
      seen.add(modId);
      weaponModIds.push(modId);
    }
  }
  return weaponModIds;
}

function sanitizeRawStatSums(raw: unknown, fallback: RogueliteRawStatSums): RogueliteRawStatSums {
  if (!isPlainRecord(raw)) return { ...fallback };
  return {
    maxHp: sanitizeFiniteNumber(raw.maxHp, fallback.maxHp),
    hpRegenPerSec: sanitizeFiniteNumber(raw.hpRegenPerSec, fallback.hpRegenPerSec),
    armor: sanitizeFiniteNumber(raw.armor, fallback.armor),
    dodgePct: sanitizeFiniteNumber(raw.dodgePct, fallback.dodgePct),
    flatDamage: sanitizeFiniteNumber(raw.flatDamage, fallback.flatDamage),
    damagePct: sanitizeFiniteNumber(raw.damagePct, fallback.damagePct),
    attackSpeedPct: sanitizeFiniteNumber(raw.attackSpeedPct, fallback.attackSpeedPct),
    critChancePct: sanitizeFiniteNumber(raw.critChancePct, fallback.critChancePct),
    critDamagePct: sanitizeFiniteNumber(raw.critDamagePct, fallback.critDamagePct),
    lifestealPct: sanitizeFiniteNumber(raw.lifestealPct, fallback.lifestealPct),
    moveSpeedPct: sanitizeFiniteNumber(raw.moveSpeedPct, fallback.moveSpeedPct),
    attackRangePct: sanitizeFiniteNumber(raw.attackRangePct, fallback.attackRangePct),
    pickupRadiusPct: sanitizeFiniteNumber(raw.pickupRadiusPct, fallback.pickupRadiusPct),
    luck: sanitizeFiniteNumber(raw.luck, fallback.luck),
    skillCooldownPct: sanitizeFiniteNumber(raw.skillCooldownPct, fallback.skillCooldownPct),
    summonPowerPct: sanitizeFiniteNumber(raw.summonPowerPct, fallback.summonPowerPct),
    shopDiscountPct: sanitizeFiniteNumber(raw.shopDiscountPct, fallback.shopDiscountPct),
    enemyBulletSpeedPct: sanitizeFiniteNumber(
      raw.enemyBulletSpeedPct,
      fallback.enemyBulletSpeedPct,
    ),
  };
}

function sanitizeRogueliteComputedStats(
  raw: unknown,
  fallback: RogueliteComputedStats,
): RogueliteComputedStats {
  if (!isPlainRecord(raw)) return fallback;
  const activeSpecialEffects = Array.isArray(raw.activeSpecialEffects)
    ? raw.activeSpecialEffects.filter((e): e is string => typeof e === 'string')
    : [...fallback.activeSpecialEffects];
  return {
    maxHp: sanitizePosInt(raw.maxHp, fallback.maxHp),
    hpRegenPerSec: sanitizeFiniteNumber(raw.hpRegenPerSec, fallback.hpRegenPerSec),
    armor: sanitizeFiniteNumber(raw.armor, fallback.armor),
    armorDamageReduction: sanitizeFiniteNumber(
      raw.armorDamageReduction,
      fallback.armorDamageReduction,
    ),
    damageTakenMult: sanitizeFiniteNumber(raw.damageTakenMult, fallback.damageTakenMult),
    dodgePct: sanitizeFiniteNumber(raw.dodgePct, fallback.dodgePct),
    flatDamage: sanitizeFiniteNumber(raw.flatDamage, fallback.flatDamage),
    damageMult: sanitizeFiniteNumber(raw.damageMult, fallback.damageMult),
    finalDamage: sanitizeFiniteNumber(raw.finalDamage, fallback.finalDamage),
    attackSpeedMult: sanitizeFiniteNumber(raw.attackSpeedMult, fallback.attackSpeedMult),
    attackSpeed: sanitizeFiniteNumber(raw.attackSpeed, fallback.attackSpeed),
    critChancePct: sanitizeFiniteNumber(raw.critChancePct, fallback.critChancePct),
    critDamageMult: sanitizeFiniteNumber(raw.critDamageMult, fallback.critDamageMult),
    lifestealPct: sanitizeFiniteNumber(raw.lifestealPct, fallback.lifestealPct),
    moveSpeedMult: sanitizeFiniteNumber(raw.moveSpeedMult, fallback.moveSpeedMult),
    moveSpeed: sanitizeFiniteNumber(raw.moveSpeed, fallback.moveSpeed),
    attackRangeMult: sanitizeFiniteNumber(raw.attackRangeMult, fallback.attackRangeMult),
    attackRange: sanitizeFiniteNumber(raw.attackRange, fallback.attackRange),
    pickupRadiusMult: sanitizeFiniteNumber(raw.pickupRadiusMult, fallback.pickupRadiusMult),
    pickupRadius: sanitizeFiniteNumber(raw.pickupRadius, fallback.pickupRadius),
    luck: sanitizeFiniteNumber(raw.luck, fallback.luck),
    skillCooldownPct: sanitizeFiniteNumber(raw.skillCooldownPct, fallback.skillCooldownPct),
    skillCooldownMult: sanitizeFiniteNumber(raw.skillCooldownMult, fallback.skillCooldownMult),
    summonPowerMult: sanitizeFiniteNumber(raw.summonPowerMult, fallback.summonPowerMult),
    shopDiscountPct: sanitizeFiniteNumber(raw.shopDiscountPct, fallback.shopDiscountPct),
    enemyBulletSpeedMult: sanitizeFiniteNumber(
      raw.enemyBulletSpeedMult,
      fallback.enemyBulletSpeedMult,
    ),
    activeSpecialEffects,
    rawDeltas: sanitizeRawStatSums(raw.rawDeltas, fallback.rawDeltas),
  };
}

export function sanitizeRogueliteHistoryEntry(raw: unknown): RogueliteRunHistoryEntry | null {
  if (!isPlainRecord(raw)) return null;
  if (typeof raw.runId !== 'string' || raw.runId.trim().length === 0) return null;

  const reachedWave = sanitizePosInt(raw.reachedWave, 1, ROGUELITE_TOTAL_WAVES);
  const waveCfg = getRogueliteWaveConfig(reachedWave);
  const stageIndex = sanitizePosInt(raw.stageIndex, waveCfg.stageIndex, 8);
  const rawFloor = raw.floorIndex;
  const floorIndex: 1 | 2 | 3 =
    rawFloor === 1 || rawFloor === 2 || rawFloor === 3 ? rawFloor : waveCfg.floorIndex;
  const biomeId: BiomeId =
    typeof raw.biomeId === 'string' && VALID_BIOME_IDS.has(raw.biomeId)
      ? (raw.biomeId as BiomeId)
      : waveCfg.biomeId;
  const weaponId: RogueliteWeaponId =
    typeof raw.weaponId === 'string' && isRogueliteWeaponId(raw.weaponId)
      ? raw.weaponId
      : DEFAULT_WEAPON_ID;

  const ownedItems = sanitizeOwnedItems(raw.ownedItems);
  const equippedModules = sanitizeEquippedModules(raw.equippedModules);
  const weaponModIds = sanitizeWeaponModIds(raw.weaponModIds);
  const cleared = Boolean(raw.cleared);
  const rawStats = sanitizeRogueliteRunStats(raw.runStats);
  const runStats: RogueliteRunStats = cleared
    ? {
        totalCombatSec: rawStats.totalCombatSec,
        eliteKills: rawStats.eliteKills,
        weaponDamage: rawStats.weaponDamage,
        moduleDamage: rawStats.moduleDamage,
        totalGoldEarned: rawStats.totalGoldEarned,
        totalGoldSpent: rawStats.totalGoldSpent,
        totalHitsTaken: rawStats.totalHitsTaken,
        totalDodges: rawStats.totalDodges,
        totalHealing: rawStats.totalHealing,
        fastestBossKillSec: rawStats.fastestBossKillSec,
        bossSpeedBonusGold: rawStats.bossSpeedBonusGold,
      }
    : rawStats;
  const fallbackStats = computeRogueliteStats({
    ownedItems,
    equippedModules,
    weaponModIds,
  });

  return {
    runId: raw.runId.trim(),
    finishedAtIso: sanitizeIso(raw.finishedAtIso),
    cleared,
    reachedWave,
    stageIndex,
    floorIndex,
    biomeId,
    weaponId,
    combatStyle: sanitizeHistoryCombatStyle(raw.combatStyle, weaponId),
    level: sanitizePosInt(raw.level, 1),
    score: sanitizeNonNegInt(raw.score, 0),
    totalKills: sanitizeNonNegInt(raw.totalKills, 0),
    bossesSlain: sanitizeNonNegInt(raw.bossesSlain, 0),
    equippedModules,
    weaponModIds,
    ownedItems,
    runStats,
    finalStats: sanitizeRogueliteComputedStats(raw.finalStats, fallbackStats),
  };
}

function sanitizeRogueliteHistory(raw: unknown): RogueliteRunHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: RogueliteRunHistoryEntry[] = [];
  for (const item of raw) {
    if (entries.length >= ROGUELITE_MAX_RUN_HISTORY) break;
    const sanitized = sanitizeRogueliteHistoryEntry(item);
    if (sanitized) {
      entries.push(sanitized);
    }
  }
  return entries;
}

export function createDefaultRogueliteMeta(): RogueliteMetaState {
  return {
    version: ROGUELITE_SAVE_SCHEMA_VERSION,
    updatedAtIso: new Date().toISOString(),
    bestScore: 0,
    highestWave: 0,
    totalClears: 0,
    totalRuns: 0,
  };
}

export function sanitizeRogueliteMeta(raw: unknown): RogueliteMetaState {
  const fallback = createDefaultRogueliteMeta();
  if (!isPlainRecord(raw)) return fallback;
  return {
    version: ROGUELITE_SAVE_SCHEMA_VERSION,
    updatedAtIso: sanitizeIso(raw.updatedAtIso),
    bestScore: sanitizeNonNegInt(raw.bestScore, 0),
    highestWave: Math.min(ROGUELITE_TOTAL_WAVES, sanitizeNonNegInt(raw.highestWave, 0)),
    totalClears: sanitizeNonNegInt(raw.totalClears, 0),
    totalRuns: sanitizeNonNegInt(raw.totalRuns, 0),
  };
}

export function sanitizeRogueliteRunState(raw: unknown): RogueliteRunState | null {
  if (!isPlainRecord(raw)) return null;
  if (typeof raw.runId !== 'string' || raw.runId.trim().length === 0) return null;

  const archetypeId: ChefArchetypeId =
    typeof raw.archetypeId === 'string' &&
    CHEF_ARCHETYPES_BY_ID.has(raw.archetypeId as ChefArchetypeId)
      ? (raw.archetypeId as ChefArchetypeId)
      : DEFAULT_CHEF_ARCHETYPE_ID;

  const weaponId: RogueliteWeaponId =
    typeof raw.weaponId === 'string' && isRogueliteWeaponId(raw.weaponId)
      ? raw.weaponId
      : DEFAULT_WEAPON_ID;

  // Terminal phases ('victory' / 'defeat') are finished runs and must never resume as active checkpoints.
  if (raw.phase === 'victory' || raw.phase === 'defeat') return null;

  // Legacy v1.0 saves paused on 'blessing_pick' gracefully downgrade to 'shop'
  const phase: RogueliteRunPhase =
    raw.phase === 'blessing_pick'
      ? 'shop'
      : typeof raw.phase === 'string' && VALID_RESUMABLE_PHASES.has(raw.phase)
        ? (raw.phase as RogueliteRunPhase)
        : 'combat';

  const ownedItems = sanitizeOwnedItems(raw.ownedItems);
  const equippedModules = sanitizeEquippedModules(raw.equippedModules);
  const weaponModIds = sanitizeWeaponModIds(raw.weaponModIds);

  // Legacy v1.0 saves may include `hearthBlessings`; safely ignored on load.

  const levelUpStatDeltas: RogueliteStatDelta[] = [];
  if (Array.isArray(raw.levelUpStatDeltas)) {
    for (const delta of raw.levelUpStatDeltas) {
      if (isPlainRecord(delta)) {
        levelUpStatDeltas.push(sanitizeStatDelta(delta));
      }
    }
  }

  const shopOffers: RogueliteShopOffer[] = [];
  if (Array.isArray(raw.shopOffers)) {
    const usedOfferSlots = new Set<number>();
    for (const entry of raw.shopOffers) {
      if (shopOffers.length >= ROGUELITE_SHOP_SLOT_COUNT) break;
      if (!isPlainRecord(entry)) continue;
      const offerType =
        entry.offerType === 'module' ? 'module' : entry.offerType === 'item' ? 'item' : null;
      if (!offerType || typeof entry.refId !== 'string') continue;
      if (offerType === 'item' && !ROGUELITE_SHOP_ITEMS_BY_ID.has(entry.refId)) continue;
      if (
        offerType === 'module' &&
        !ROGUELITE_AUTO_MODULES_BY_ID.has(entry.refId as RogueliteAutoModuleId)
      ) {
        continue;
      }
      let slotIndex: number;
      if (
        typeof entry.slotIndex === 'number' &&
        Number.isFinite(entry.slotIndex) &&
        entry.slotIndex >= 0
      ) {
        slotIndex = Math.floor(entry.slotIndex);
        if (slotIndex >= ROGUELITE_SHOP_SLOT_COUNT || usedOfferSlots.has(slotIndex)) {
          continue;
        }
      } else {
        let nextFree = -1;
        for (let s = 0; s < ROGUELITE_SHOP_SLOT_COUNT; s += 1) {
          if (!usedOfferSlots.has(s)) {
            nextFree = s;
            break;
          }
        }
        if (nextFree === -1) continue;
        slotIndex = nextFree;
      }
      usedOfferSlots.add(slotIndex);
      shopOffers.push({
        slotIndex,
        offerType,
        refId: entry.refId,
        rarity: sanitizeRarity(entry.rarity, 'common'),
        tier: offerType === 'module' ? sanitizeTier(entry.tier, 1) : undefined,
        price: Math.max(1, sanitizeNonNegInt(entry.price, 1)),
        locked: Boolean(entry.locked),
        purchased: Boolean(entry.purchased),
      });
    }
  }

  const computedMaxHp = computeRogueliteStats({
    archetypeId,
    levelUpStatDeltas,
    ownedItems,
    equippedModules,
    weaponModIds,
  }).maxHp;
  const fallbackHp = Math.min(computedMaxHp, ROGUELITE_BASE_STATS.maxHp);
  const rawHp =
    typeof raw.currentHp === 'number' && Number.isFinite(raw.currentHp)
      ? Math.min(computedMaxHp, Math.max(0, Math.round(raw.currentHp)))
      : fallbackHp;

  return {
    runId: raw.runId.trim(),
    version: ROGUELITE_SAVE_SCHEMA_VERSION,
    startedAtIso: sanitizeIso(raw.startedAtIso),
    updatedAtIso: sanitizeIso(raw.updatedAtIso),
    archetypeId,
    weaponId,
    // Single source of truth: always derive combatStyle from weaponId (auto-heals legacy saves)
    combatStyle: getRogueliteWeaponCombatStyle(weaponId),
    currentWave: sanitizePosInt(raw.currentWave, 1, ROGUELITE_TOTAL_WAVES),
    phase,
    level: sanitizePosInt(raw.level, 1),
    xp: sanitizeNonNegInt(raw.xp, 0),
    gold: sanitizeNonNegInt(raw.gold, 0),
    leftoverBountyPool: sanitizeNonNegInt(raw.leftoverBountyPool, 0),
    currentHp: rawHp,
    rerollCountThisShop: sanitizeNonNegInt(raw.rerollCountThisShop, 0),
    levelUpStatDeltas,
    ownedItems,
    equippedModules,
    weaponModIds,
    shopOffers,
    totalKills: sanitizeNonNegInt(raw.totalKills, 0),
    bossesSlain: sanitizeNonNegInt(raw.bossesSlain, 0),
    score: sanitizeNonNegInt(raw.score, 0),
    ...(raw.bossesSinceLastMythic !== undefined
      ? { bossesSinceLastMythic: sanitizeNonNegInt(raw.bossesSinceLastMythic, 0) }
      : {}),
    runStats: sanitizeRogueliteRunStats(raw.runStats),
  };
}

/**
 * Isolated persistence wrapper for Roguelite mode ("Hearth Trial").
 */
export class RogueliteSaveStore {
  private readonly storageKey: string;
  private readonly storage: RogueliteStorageBackend | null;
  private cachedRawStr: string | null = null;
  private cachedMeta: RogueliteMetaState | null = null;
  private cachedHistory: readonly RogueliteRunHistoryEntry[] | null = null;
  private readonly settledRunIds = new Set<string>();

  constructor(
    storageKey: string = ROGUELITE_STORAGE_KEY,
    storage: RogueliteStorageBackend | null = resolveDefaultStorage(),
  ) {
    this.storageKey = storageKey;
    this.storage = storage;
  }

  getStorageKey(): string {
    return this.storageKey;
  }

  private clearCache(): void {
    this.cachedRawStr = null;
    this.cachedMeta = null;
    this.cachedHistory = null;
  }

  private loadInternal(includeActiveRun: boolean): RogueliteLoadOutcome {
    if (!this.storage) {
      return {
        status: 'no_storage',
        meta: createDefaultRogueliteMeta(),
        activeRun: null,
        history: [],
      };
    }

    let rawStr: string | null = null;
    try {
      rawStr = this.storage.getItem(this.storageKey);
    } catch {
      return {
        status: 'read_error',
        meta: createDefaultRogueliteMeta(),
        activeRun: null,
        history: [],
      };
    }
    if (!rawStr) {
      this.clearCache();
      return {
        status: 'empty',
        meta: createDefaultRogueliteMeta(),
        activeRun: null,
        history: [],
      };
    }

    // Fast path: unchanged raw payload skips JSON.parse & 20-entry history re-sanitization
    if (
      !includeActiveRun &&
      rawStr === this.cachedRawStr &&
      this.cachedMeta !== null &&
      this.cachedHistory !== null
    ) {
      return {
        status: 'ok',
        meta: this.cachedMeta,
        activeRun: null,
        history: this.cachedHistory,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawStr);
    } catch {
      return {
        status: 'parse_error',
        meta: createDefaultRogueliteMeta(),
        activeRun: null,
        history: [],
      };
    }
    if (!isPlainRecord(parsed)) {
      return {
        status: 'parse_error',
        meta: createDefaultRogueliteMeta(),
        activeRun: null,
        history: [],
      };
    }

    let meta: RogueliteMetaState;
    let history: readonly RogueliteRunHistoryEntry[];
    if (rawStr === this.cachedRawStr && this.cachedMeta !== null && this.cachedHistory !== null) {
      meta = this.cachedMeta;
      history = this.cachedHistory;
    } else {
      meta = sanitizeRogueliteMeta(parsed.meta);
      history = sanitizeRogueliteHistory(parsed.history);
      this.cachedRawStr = rawStr;
      this.cachedMeta = meta;
      this.cachedHistory = history;
    }

    let activeRun: RogueliteRunState | null = null;
    if (includeActiveRun) {
      activeRun = sanitizeRogueliteRunState(parsed.activeRun);
      if (activeRun && this.settledRunIds.has(activeRun.runId)) {
        activeRun = null;
      }
    }

    return {
      status: 'ok',
      meta,
      activeRun,
      history,
    };
  }

  load(): RogueliteSaveEnvelope {
    const loaded = this.loadInternal(true);
    return {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: loaded.meta,
      activeRun: loaded.activeRun,
      history: loaded.history,
    };
  }

  loadMeta(): RogueliteMetaState {
    return this.loadInternal(false).meta;
  }

  loadActiveRun(): RogueliteRunState | null {
    return this.loadInternal(true).activeRun;
  }

  loadHistory(): readonly RogueliteRunHistoryEntry[] {
    return this.loadInternal(false).history;
  }

  private writeEnvelope(envelope: RogueliteSaveEnvelope): boolean {
    if (!this.storage) return false;
    let serialized: string;
    try {
      serialized = JSON.stringify(envelope);
      this.storage.setItem(this.storageKey, serialized);
    } catch {
      return false;
    }
    this.cachedRawStr = serialized;
    this.cachedMeta = envelope.meta;
    this.cachedHistory = envelope.history;
    return true;
  }

  saveActiveRun(run: RogueliteRunState | null): boolean {
    const sanitizedRun = run !== null ? sanitizeRogueliteRunState(run) : null;
    if (run !== null && sanitizedRun === null) {
      return false;
    }

    const current = this.loadInternal(false);
    if (current.status !== 'ok' && current.status !== 'empty') {
      return false;
    }

    const written = this.writeEnvelope({
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: current.meta,
      activeRun: sanitizedRun,
      history: current.history,
    });
    if (written && sanitizedRun !== null) {
      this.settledRunIds.delete(sanitizedRun.runId);
    }
    return written;
  }

  clearActiveRun(): boolean {
    return this.saveActiveRun(null);
  }

  /**
   * Records a finished run into persistent RogueliteMetaState (bestScore, highestWave,
   * totalClears, totalRuns), prepends an optional run history entry (FIFO capped at
   * ROGUELITE_MAX_RUN_HISTORY), and clears the active run checkpoint.
   */
  recordRunFinished(summary: RogueliteRunSummaryInput): RogueliteRecordRunResult {
    const current = this.loadInternal(true);
    const safeScore = sanitizeNonNegInt(summary.score, 0);
    const safeWave = Math.min(ROGUELITE_TOTAL_WAVES, sanitizeNonNegInt(summary.highestWave, 0));
    const sanitizedEntry = summary.historyEntry
      ? sanitizeRogueliteHistoryEntry(summary.historyEntry)
      : null;

    // Abort write on read/parse error to avoid wiping existing persisted meta & history
    if (current.status !== 'ok' && current.status !== 'empty') {
      if (sanitizedEntry) {
        this.settledRunIds.add(sanitizedEntry.runId);
      }
      const fallbackBase = this.cachedMeta ?? current.meta;
      return {
        meta: {
          version: ROGUELITE_SAVE_SCHEMA_VERSION,
          updatedAtIso: new Date().toISOString(),
          bestScore: Math.max(fallbackBase.bestScore, safeScore),
          highestWave: Math.max(fallbackBase.highestWave, safeWave),
          totalClears: fallbackBase.totalClears + (summary.cleared ? 1 : 0),
          totalRuns: fallbackBase.totalRuns + 1,
        },
        saved: false,
        activeRunCleared: false,
      };
    }

    const nextMeta: RogueliteMetaState = {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      updatedAtIso: new Date().toISOString(),
      bestScore: Math.max(current.meta.bestScore, safeScore),
      highestWave: Math.max(current.meta.highestWave, safeWave),
      totalClears: current.meta.totalClears + (summary.cleared ? 1 : 0),
      totalRuns: current.meta.totalRuns + 1,
    };

    const nextHistory = sanitizedEntry
      ? [sanitizedEntry, ...current.history].slice(0, ROGUELITE_MAX_RUN_HISTORY)
      : current.history;

    const fullSaved = this.writeEnvelope({
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: nextMeta,
      activeRun: null,
      history: nextHistory,
    });
    if (fullSaved) {
      return {
        meta: nextMeta,
        saved: true,
        activeRunCleared: true,
      };
    }

    // Degraded fallback 1: drop newly appended history entry while preserving meta & existing history
    let activeRunCleared = current.activeRun === null;
    if (!activeRunCleared && sanitizedEntry !== null) {
      activeRunCleared = this.writeEnvelope({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: nextMeta,
        activeRun: null,
        history: current.history,
      });
    }
    // Degraded fallback 2: minimal clear envelope (meta + activeRun: null + empty history) for tight quotas
    if (!activeRunCleared && current.history.length > 0) {
      activeRunCleared = this.writeEnvelope({
        version: ROGUELITE_SAVE_SCHEMA_VERSION,
        meta: nextMeta,
        activeRun: null,
        history: [],
      });
    }
    // In-memory tombstone so even if storage.setItem unconditionally throws, loadActiveRun() won't resurrect this run
    if (!activeRunCleared) {
      if (current.activeRun) {
        this.settledRunIds.add(current.activeRun.runId);
      }
      if (sanitizedEntry) {
        this.settledRunIds.add(sanitizedEntry.runId);
      }
    }

    return {
      meta: nextMeta,
      saved: false,
      activeRunCleared,
    };
  }

  resetAll(): boolean {
    if (!this.storage) return false;
    try {
      this.storage.removeItem(this.storageKey);
      this.clearCache();
      this.settledRunIds.clear();
      return true;
    } catch {
      return false;
    }
  }
}
