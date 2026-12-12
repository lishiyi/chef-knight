/**
 * Standalone lightweight persistence store for Roguelite mode ("Hearth Trial").
 *
 * Strictly isolated from mainline `SaveManager`:
 * - Uses its own dedicated localStorage key (`chef_knight_roguelite_v1`).
 * - Never reads, writes, or touches mainline S1/S2 save keys (`chef_knight_save_v1`).
 * - Provides full JSON fault tolerance and schema sanitization on load.
 */
import { BLESSINGS_BY_ID, type BlessingId } from '@/data/blessings';
import {
  CHEF_ARCHETYPES_BY_ID,
  type ChefArchetypeId,
  DEFAULT_CHEF_ARCHETYPE_ID,
  ROGUELITE_AUTO_MODULES_BY_ID,
  ROGUELITE_MAX_MODULE_SLOTS,
  ROGUELITE_MAX_MODULE_TIER,
  ROGUELITE_RARITY_ORDER,
  ROGUELITE_SHOP_ITEMS_BY_ID,
  ROGUELITE_TOTAL_WAVES,
  type RogueliteAutoModuleId,
  type RogueliteEquippedModule,
  type RogueliteHearthBlessingEntry,
  type RogueliteMetaState,
  type RogueliteModuleTier,
  type RogueliteRarity,
  type RogueliteRunPhase,
  type RogueliteRunState,
  type RogueliteShopOffer,
  type RogueliteStatDelta,
  WEAPON_MODS_BY_ID,
} from '@/data/roguelite';
import { DEFAULT_WEAPON_ID, WEAPONS_BY_ID, type WeaponId } from '@/data/weapons';
import { ROGUELITE_SHOP_SLOT_COUNT } from './rogueliteShopLogic';
import { ROGUELITE_BASE_STATS } from './rogueliteStats';

export const ROGUELITE_STORAGE_KEY = 'chef_knight_roguelite_v1';
export const ROGUELITE_SAVE_SCHEMA_VERSION = 1;

export interface RogueliteStorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RogueliteSaveEnvelope {
  readonly version: number;
  readonly meta: RogueliteMetaState;
  readonly activeRun: RogueliteRunState | null;
}

export interface RogueliteRunSummaryInput {
  readonly score: number;
  readonly highestWave: number;
  readonly cleared: boolean;
}

const VALID_RARITIES = new Set<string>(ROGUELITE_RARITY_ORDER);
const VALID_PHASES = new Set<string>([
  'combat',
  'level_up',
  'blessing_pick',
  'weapon_mod_pick',
  'shop',
  'victory',
  'defeat',
]);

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

  const weaponId: WeaponId =
    typeof raw.weaponId === 'string' && WEAPONS_BY_ID.has(raw.weaponId as WeaponId)
      ? (raw.weaponId as WeaponId)
      : DEFAULT_WEAPON_ID;

  const phase: RogueliteRunPhase =
    typeof raw.phase === 'string' && VALID_PHASES.has(raw.phase)
      ? (raw.phase as RogueliteRunPhase)
      : 'combat';

  const ownedItems: Record<string, number> = {};
  if (isPlainRecord(raw.ownedItems)) {
    for (const [itemId, count] of Object.entries(raw.ownedItems)) {
      const def = ROGUELITE_SHOP_ITEMS_BY_ID.get(itemId);
      if (!def) continue;
      const safeCount = sanitizeNonNegInt(count, 0);
      if (safeCount > 0) {
        ownedItems[itemId] = Math.min(def.maxStacks, safeCount);
      }
    }
  }

  const equippedModules: RogueliteEquippedModule[] = [];
  if (Array.isArray(raw.equippedModules)) {
    const usedInstanceIds = new Set<string>();
    const usedSlots = new Set<number>();
    for (const entry of raw.equippedModules) {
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
  }

  const weaponModIds: string[] = [];
  if (Array.isArray(raw.weaponModIds)) {
    const seen = new Set<string>();
    for (const modId of raw.weaponModIds) {
      if (typeof modId === 'string' && WEAPON_MODS_BY_ID.has(modId) && !seen.has(modId)) {
        seen.add(modId);
        weaponModIds.push(modId);
      }
    }
  }

  const hearthBlessings: RogueliteHearthBlessingEntry[] = [];
  if (Array.isArray(raw.hearthBlessings)) {
    for (const entry of raw.hearthBlessings) {
      if (!isPlainRecord(entry)) continue;
      if (
        typeof entry.blessingId !== 'string' ||
        !BLESSINGS_BY_ID.has(entry.blessingId as BlessingId)
      ) {
        continue;
      }
      hearthBlessings.push({
        blessingId: entry.blessingId as BlessingId,
        rarity: sanitizeRarity(entry.rarity, 'common'),
        statDelta: sanitizeStatDelta(entry.statDelta),
      });
    }
  }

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
      const slotIndex = sanitizeNonNegInt(entry.slotIndex, shopOffers.length);
      if (slotIndex >= ROGUELITE_SHOP_SLOT_COUNT) continue;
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

  const rawHp =
    typeof raw.currentHp === 'number' && Number.isFinite(raw.currentHp)
      ? Math.max(0, Math.round(raw.currentHp))
      : ROGUELITE_BASE_STATS.maxHp;

  return {
    runId: raw.runId.trim(),
    version: ROGUELITE_SAVE_SCHEMA_VERSION,
    startedAtIso: sanitizeIso(raw.startedAtIso),
    updatedAtIso: sanitizeIso(raw.updatedAtIso),
    archetypeId,
    weaponId,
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
    hearthBlessings,
    shopOffers,
    totalKills: sanitizeNonNegInt(raw.totalKills, 0),
    bossesSlain: sanitizeNonNegInt(raw.bossesSlain, 0),
    score: sanitizeNonNegInt(raw.score, 0),
  };
}

/**
 * Isolated persistence wrapper for Roguelite mode ("Hearth Trial").
 */
export class RogueliteSaveStore {
  private readonly storageKey: string;
  private readonly storage: RogueliteStorageBackend | null;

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

  load(): RogueliteSaveEnvelope {
    const emptyEnvelope: RogueliteSaveEnvelope = {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: createDefaultRogueliteMeta(),
      activeRun: null,
    };
    if (!this.storage) return emptyEnvelope;

    let rawStr: string | null = null;
    try {
      rawStr = this.storage.getItem(this.storageKey);
    } catch {
      return emptyEnvelope;
    }
    if (!rawStr) return emptyEnvelope;

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawStr);
    } catch {
      return emptyEnvelope;
    }
    if (!isPlainRecord(parsed)) return emptyEnvelope;

    return {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: sanitizeRogueliteMeta(parsed.meta),
      activeRun: sanitizeRogueliteRunState(parsed.activeRun),
    };
  }

  loadMeta(): RogueliteMetaState {
    return this.load().meta;
  }

  loadActiveRun(): RogueliteRunState | null {
    return this.load().activeRun;
  }

  private writeEnvelope(envelope: RogueliteSaveEnvelope): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }

  saveActiveRun(run: RogueliteRunState | null): boolean {
    const current = this.load();
    const sanitizedRun = run ? sanitizeRogueliteRunState(run) : null;
    return this.writeEnvelope({
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: current.meta,
      activeRun: sanitizedRun,
    });
  }

  clearActiveRun(): boolean {
    return this.saveActiveRun(null);
  }

  /**
   * Records a finished run into persistent RogueliteMetaState (bestScore, highestWave,
   * totalClears, totalRuns) and clears the active run checkpoint.
   */
  recordRunFinished(summary: RogueliteRunSummaryInput): RogueliteMetaState {
    const current = this.load();
    const safeScore = sanitizeNonNegInt(summary.score, 0);
    const safeWave = Math.min(ROGUELITE_TOTAL_WAVES, sanitizeNonNegInt(summary.highestWave, 0));

    const nextMeta: RogueliteMetaState = {
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      updatedAtIso: new Date().toISOString(),
      bestScore: Math.max(current.meta.bestScore, safeScore),
      highestWave: Math.max(current.meta.highestWave, safeWave),
      totalClears: current.meta.totalClears + (summary.cleared ? 1 : 0),
      totalRuns: current.meta.totalRuns + 1,
    };

    this.writeEnvelope({
      version: ROGUELITE_SAVE_SCHEMA_VERSION,
      meta: nextMeta,
      activeRun: null,
    });

    return nextMeta;
  }

  resetAll(): boolean {
    if (!this.storage) return false;
    try {
      this.storage.removeItem(this.storageKey);
      return true;
    } catch {
      return false;
    }
  }
}
