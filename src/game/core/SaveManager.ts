import {
  DEFAULT_BGM_VOLUME,
  DEFAULT_MASTER_VOLUME,
  DEFAULT_SFX_VOLUME,
  MAX_ACTIVE_QUESTS,
  MAX_CORRUPT_SAVE_BACKUPS,
  SAVE_EXHAUSTED_PROBE_INTERVAL_SEC,
  SAVE_MAX_RETRY_ATTEMPTS,
  SAVE_RETRY_BASE_DELAY_SEC,
  SAVE_RETRY_MAX_DELAY_SEC,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  SAVE_THROTTLE_INTERVAL_SEC,
} from '@/config/constants';
import {
  ACHIEVEMENTS_BY_ID,
  type AchievementId,
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES_BY_ID,
  BIOMES_BY_ID,
  type BiomeId,
  CHARCOAL_EFFICIENCY_SKILL_ID,
  type ControlMode,
  type CurrencyType,
  computeUnlockedWeaponIds,
  DEFAULT_WEAPON_ID,
  type DungeonDifficulty,
  ENEMIES_BY_ID,
  type GourmetCriticSaveState,
  type GraphicsQuality,
  INGREDIENTS_BY_ID,
  type Locale,
  QUEST_TEMPLATES,
  QUEST_TEMPLATES_BY_ID,
  RECIPES,
  RECIPES_BY_ID,
  RUSH_HEARTH_UNLOCK_SKILL_ID,
  SKILL_NODES_BY_ID,
  TROPHIES_BY_ID,
  WEAPONS_BY_ID,
  type WeaponId,
} from '@/data';

export interface ActiveQuestState {
  readonly questId: string;
  readonly templateId: string;
  readonly target: number;
  readonly progress: number;
  readonly refreshTier: number;
  readonly rewardRedGems: number;
}

export interface KeyBindings {
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  attack: string;
  interact: string;
}

export const DEFAULT_KEY_BINDINGS: Readonly<KeyBindings> = Object.freeze({
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  attack: 'Space',
  interact: 'KeyE',
});

export interface SaveSettings {
  controlMode: ControlMode;
  autoAttack: boolean;
  autoAim: boolean;
  compactCone: boolean;
  classicSharedTimer: boolean;
  muted: boolean;
  bgmEnabled: boolean;
  masterVolume: number;
  sfxVolume: number;
  bgmVolume: number;
  softCombatSfx: boolean;
  screenShakeEnabled: boolean;
  hitFlashEnabled: boolean;
  highContrastOverlay: boolean;
  reducedPlayerVfx: boolean;
  compactDamageNumbers: boolean;
  graphicsQuality: GraphicsQuality;
  hapticsEnabled: boolean;
  touchLeftHanded: boolean;
  touchShowIdleGuide: boolean;
  touchJoystickScale: number;
  gamepadDeadzone: number;
  locale: Locale;
  keyBindings: KeyBindings;
}

export interface BiomeBestRecord {
  bestClearRemainingSec?: number;
  bestRunKills: number;
}

export interface SaveData {
  version: number;
  updatedAtIso: string;
  currencies: Record<CurrencyType, number>;
  inventory: Record<string, number>;
  cookedDishes: Record<string, number>;
  /** Dishes picked up from the cauldron and currently stacked on the chef's head (unlimited stack). */
  carriedDishes: Record<string, number>;
  /** Spice bags found in dungeon chests/drops for 3x dish seasoning. */
  seasoningBags: number;
  /** Number of currently carried dishes already enhanced with 3x seasoning. */
  seasonedDishCount: number;
  /** Ember Charcoal fuel crystals collected in dungeons to ignite and stoke Kitchen Rush. */
  emberCharcoal: number;
  unlockedBiomes: BiomeId[];
  clearedBiomes: BiomeId[];
  /** Preferred dungeon difficulty; null follows DEFAULT_DUNGEON_DIFFICULTY. */
  preferredDifficulty: DungeonDifficulty | null;
  /** Biomes cleared (Layer 4 Boss victory) on 'spicy' difficulty. */
  spicyClearedBiomes: BiomeId[];
  selectedBiomeId: BiomeId;
  unlockedRecipes: string[];
  selectedRecipeId: string;
  skillLevels: Record<string, number>;
  activeQuests: ActiveQuestState[];
  unlockedAchievements: AchievementId[];
  totalRunsCompleted: number;
  /** Tavern business day counter (starts at Day 1; increments +1 each time player enters a dungeon). */
  businessDay: number;
  introSeen: boolean;
  endingSeen: boolean;
  lateTierNoticeSeen: boolean;
  endgameTierNoticeSeen: boolean;
  /** Currently equipped weapon ID from Chef Arsenal ("大厨兵器架"). */
  equippedWeaponId: WeaponId;
  /** All unlocked weapon IDs (auto-synced with clearedBiomes on load & clear). */
  unlockedWeapons: WeaponId[];
  /** Newly unlocked weapon IDs queued to celebrate when returning to the Kitchen. */
  pendingWeaponUnlocks: WeaponId[];
  /** Lifetime kill counts for regular monsters (bestiary tracking). */
  enemyKillCounts: Record<string, number>;
  /** Lifetime defeat counts for Layer 4 Biome Mini-Bosses (bestiary tracking). */
  bossKillCounts: Record<string, number>;
  /** Personal best clear remaining time and single-run kills per biome. */
  biomeBestRecords: Partial<Record<BiomeId, BiomeBestRecord>>;
  /** Collected unique rare elite/boss trophies (trophyId -> 1). */
  collectedTrophies: Record<string, number>;
  /** Hidden bad-luck protection miss counters per trophyId (resets on drop). */
  trophyPityCounts: Record<string, number>;
  /** Lifetime cooked bowl counts per recipeId for 3-star Recipe Mastery. */
  recipeCookCounts: Record<string, number>;
  /** Lifetime kill counts per weaponId (enemies + bosses) for 3-star Weapon Mastery. */
  weaponKillCounts: Record<string, number>;
  /** Collected Boss-dropped exclusive refinement materials keyed by WeaponId (1 = owned). */
  weaponRefinementMaterials: Record<string, number>;
  /** Hidden bad-luck protection miss counters for refinement materials keyed by WeaponId. */
  weaponRefinementPityCounts: Record<string, number>;
  /** Refined (awakened) weapons keyed by WeaponId (1 = refined). */
  refinedWeapons: Record<string, number>;
  /** Last businessDay on which the player claimed the daily featured weapon bonus spice bag. */
  dailyFeaturedWeaponClaimedDay: number;
  /** Last businessDay on which the expedition-map featured-weapon switch prompt was shown. */
  dailyFeaturedWeaponPromptedDay: number;
  /** Permanently disables the expedition-map featured-weapon switch reminder when set. */
  dailyFeaturedWeaponPromptDisabled: boolean;
  /** Persistent 3-business-day Gourmet Critic specialty order & cooldown state. */
  gourmetCritic: GourmetCriticSaveState | null;
  /** Remaining dishes boosted by +30% 3-star Gourmet Critic reputation tips (max 3). */
  criticReputationDishesRemaining: number;
  /** Lifetime 3-star Gourmet Critic reviews completed. */
  criticReviewsCompleted: number;
  settings: SaveSettings;
}

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length?: number;
  key?(index: number): string | null;
}

export interface StorageEventSource {
  addEventListener(type: 'storage', listener: (event: StorageEvent) => void): void;
  removeEventListener(type: 'storage', listener: (event: StorageEvent) => void): void;
}

export interface SaveWriteOptions {
  readonly preservePreImportBackup?: boolean;
}

export type SaveLoadOutcome =
  | 'fresh'
  | 'loaded'
  | 'migrated'
  | 'recovered'
  | 'corrupted'
  | 'future_version';

export interface SavePersistenceStatus {
  readonly loadOutcome: SaveLoadOutcome;
  readonly readOnlyFutureVersion: boolean;
  readonly detectedFutureVersion: number | null;
  readonly readOnlyCrossTabConflict: boolean;
  readonly writeFailureCount: number;
  readonly retryExhausted: boolean;
  readonly lastWriteError: string | null;
  readonly writeFailureNoticeSeq: number;
}

export interface SaveImportResult {
  readonly ok: boolean;
  readonly error?: string;
}

function createStarterQuests(): ActiveQuestState[] {
  return QUEST_TEMPLATES.slice(0, MAX_ACTIVE_QUESTS).map((tpl, idx) => ({
    questId: `${tpl.id}_0_${idx}`,
    templateId: tpl.id,
    target: tpl.baseTarget,
    progress: 0,
    refreshTier: 0,
    rewardRedGems: tpl.rewardRedGems,
  }));
}

/** Detects touch/mobile devices (coarse pointer, touch points, or touch events) while returning false in headless Node. */
export function isTouchMobileEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints = typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0;
  return coarse || hasTouchPoints || 'ontouchstart' in window;
}

/** Returns true when the OS/browser prefers reduced motion, or false in headless Node. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Returns 'medium' for fresh launches on touch/mobile devices and 'high' on desktop/headless environments. */
export function getDefaultGraphicsQuality(): GraphicsQuality {
  return isTouchMobileEnvironment() ? 'medium' : 'high';
}

export function createDefaultSettings(): SaveSettings {
  const reducedMotion = prefersReducedMotion();
  return {
    controlMode: 'wasd_mouse',
    autoAttack: true,
    autoAim: true,
    compactCone: true,
    classicSharedTimer: true,
    muted: false,
    bgmEnabled: true,
    masterVolume: DEFAULT_MASTER_VOLUME,
    sfxVolume: DEFAULT_SFX_VOLUME,
    bgmVolume: DEFAULT_BGM_VOLUME,
    softCombatSfx: false,
    screenShakeEnabled: !reducedMotion,
    hitFlashEnabled: !reducedMotion,
    highContrastOverlay: false,
    reducedPlayerVfx: false,
    compactDamageNumbers: false,
    graphicsQuality: getDefaultGraphicsQuality(),
    hapticsEnabled: true,
    touchLeftHanded: false,
    touchShowIdleGuide: true,
    touchJoystickScale: 1,
    gamepadDeadzone: 0.18,
    locale: 'zh',
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

export function createDefaultSaveData(): SaveData {
  const starterRecipes = RECIPES.filter((r) => r.unlockRule.type === 'starter').map((r) => r.id);
  const defaultRecipeId = starterRecipes[0] ?? 'mushroom_soup';

  return {
    version: SAVE_SCHEMA_VERSION,
    updatedAtIso: new Date().toISOString(),
    currencies: {
      gold: 0,
      greenGems: 0,
      redGems: 0,
    },
    inventory: {},
    cookedDishes: {},
    carriedDishes: {},
    seasoningBags: 0,
    seasonedDishCount: 0,
    emberCharcoal: 0,
    unlockedBiomes: ['fungal_foyer'],
    clearedBiomes: [],
    preferredDifficulty: null,
    spicyClearedBiomes: [],
    selectedBiomeId: 'fungal_foyer',
    unlockedRecipes: starterRecipes.length > 0 ? starterRecipes : [defaultRecipeId],
    selectedRecipeId: defaultRecipeId,
    skillLevels: {},
    activeQuests: createStarterQuests(),
    unlockedAchievements: [],
    totalRunsCompleted: 0,
    businessDay: 1,
    introSeen: false,
    endingSeen: false,
    lateTierNoticeSeen: false,
    endgameTierNoticeSeen: false,
    equippedWeaponId: DEFAULT_WEAPON_ID,
    unlockedWeapons: [DEFAULT_WEAPON_ID],
    pendingWeaponUnlocks: [],
    enemyKillCounts: {},
    bossKillCounts: {},
    biomeBestRecords: {},
    collectedTrophies: {},
    trophyPityCounts: {},
    recipeCookCounts: {},
    weaponKillCounts: {},
    weaponRefinementMaterials: {},
    weaponRefinementPityCounts: {},
    refinedWeapons: {},
    dailyFeaturedWeaponClaimedDay: 0,
    dailyFeaturedWeaponPromptedDay: 0,
    dailyFeaturedWeaponPromptDisabled: false,
    gourmetCritic: null,
    criticReputationDishesRemaining: 0,
    criticReviewsCompleted: 0,
    settings: createDefaultSettings(),
  };
}

function resolveDefaultStorage(): StorageBackend | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function sanitizeNonNegativeInt(value: unknown, fallback: number = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

function sanitizePositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
  return Math.floor(value);
}

function sanitizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function sanitizeKeyBinding(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 32 ? trimmed : fallback;
}

function sanitizePositiveIntMap(
  rawMap: unknown,
  allowedKeys?: ReadonlyMap<string, unknown> | ReadonlySet<string>,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof rawMap !== 'object' || rawMap === null || Array.isArray(rawMap)) {
    return out;
  }
  for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
    if (allowedKeys && !allowedKeys.has(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseIsoTimestampMs(value: unknown): number | null {
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function utf8ToBase64(text: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf-8').toString('base64');
  }
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToUtf8(encoded: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(encoded, 'base64').toString('utf-8');
  }
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

const SAVE_EXPORT_ENVELOPE_FORMAT = 'ck_save_v1';

interface SaveExportEnvelope {
  readonly format: typeof SAVE_EXPORT_ENVELOPE_FORMAT;
  readonly schemaVersion: number;
  readonly checksum: string;
  readonly payload: string;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

type SaveMigrator = (raw: Record<string, unknown>) => Record<string, unknown>;

/** Historical v4 maxLevel caps for kept skill nodes that changed cap in v5 (proportional remap). */
const LEGACY_V4_KEPT_MAX_LEVELS: Readonly<Record<string, number>> = {
  top_sharp_spatula: 28,
  top_obsidian_cleaver: 24,
  top_wide_sweep: 10,
  top_quick_chop: 8,
  top_hearty_apron: 4,
  top_cleaver_reach: 5,
  top_chef_fury: 22,
  top_signature_mastery: 8,
  top_starlight_cleaver: 15,
  right_extra_time: 9,
  right_portal_surge: 5,
  right_mob_density: 10,
  right_fast_portal: 5,
  right_extra_chests: 2,
  right_golden_hour: 3,
  left_gourmet_pricing: 21,
  left_royal_tip_jar: 8,
  left_gem_hunter: 6,
  left_bountiful_harvest: 8,
  left_magnet_apron: 4,
  left_culinary_empire: 22,
  bottom_high_heat: 18,
  bottom_master_flame: 4,
  bottom_goblin_cook: 2,
  bottom_swift_boots: 4,
  bottom_goblin_server: 3,
  bottom_express_counter: 8,
  bottom_master_spice: 7,
  bottom_pressure_lid: 4,
};

/** Historical v4 cost estimates for the 6 deleted duplicate nodes so veteran players receive full currency refunds. */
const LEGACY_V4_REMOVED_NODE_REFUNDS: Readonly<
  Record<
    string,
    {
      readonly baseGold: number;
      readonly growth: number;
      readonly greenBase: number;
      readonly greenStep: number;
      readonly redUnlock?: number;
    }
  >
> = {
  right_endless_hourglass: {
    baseGold: 10_120_000,
    growth: 1.45,
    greenBase: 19,
    greenStep: 2,
    redUnlock: 2,
  },
  left_gourmet_multiplier: {
    baseGold: 4_000,
    growth: 1.85,
    greenBase: 6,
    greenStep: 2,
    redUnlock: 1,
  },
  left_royal_banquet_seal: {
    baseGold: 8_740_000,
    growth: 1.35,
    greenBase: 21,
    greenStep: 2,
    redUnlock: 3,
  },
  bottom_batch_cauldron: {
    baseGold: 16_000,
    growth: 2.22,
    greenBase: 7,
    greenStep: 3,
    redUnlock: 1,
  },
  bottom_auto_bellows: {
    baseGold: 528_000,
    growth: 1.48,
    greenBase: 17,
    greenStep: 2,
  },
  bottom_astral_wok: {
    baseGold: 9_660_000,
    growth: 1.43,
    greenBase: 19,
    greenStep: 2,
    redUnlock: 3,
  },
};

function migrateSkillLevelsV4ToV5(
  rawLevels: unknown,
  rawCurrencies: unknown,
): {
  skillLevels: Record<string, number>;
  currencies: Record<CurrencyType, number>;
} {
  const prevLevels =
    typeof rawLevels === 'object' && rawLevels !== null && !Array.isArray(rawLevels)
      ? (rawLevels as Record<string, unknown>)
      : {};
  const prevCurrencies =
    typeof rawCurrencies === 'object' && rawCurrencies !== null && !Array.isArray(rawCurrencies)
      ? (rawCurrencies as Record<string, unknown>)
      : {};

  const currencies: Record<CurrencyType, number> = {
    gold:
      typeof prevCurrencies.gold === 'number' && Number.isFinite(prevCurrencies.gold)
        ? Math.max(0, Math.floor(prevCurrencies.gold))
        : 0,
    greenGems:
      typeof prevCurrencies.greenGems === 'number' && Number.isFinite(prevCurrencies.greenGems)
        ? Math.max(0, Math.floor(prevCurrencies.greenGems))
        : 0,
    redGems:
      typeof prevCurrencies.redGems === 'number' && Number.isFinite(prevCurrencies.redGems)
        ? Math.max(0, Math.floor(prevCurrencies.redGems))
        : 0,
  };

  const skillLevels: Record<string, number> = {};
  for (const [nodeId, rawVal] of Object.entries(prevLevels)) {
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal <= 0) continue;
    const oldLv = Math.floor(rawVal);

    const removedSpec = LEGACY_V4_REMOVED_NODE_REFUNDS[nodeId];
    if (removedSpec) {
      const cappedRefundLv = Math.min(24, oldLv);
      for (let i = 0; i < cappedRefundLv; i += 1) {
        currencies.gold += Math.round(removedSpec.baseGold * removedSpec.growth ** i);
        currencies.greenGems += Math.round(removedSpec.greenBase + i * removedSpec.greenStep);
        if (i === 0 && removedSpec.redUnlock) {
          currencies.redGems += removedSpec.redUnlock;
        }
      }
      continue;
    }

    const node = SKILL_NODES_BY_ID.get(nodeId);
    if (!node) continue;

    const oldMax = LEGACY_V4_KEPT_MAX_LEVELS[nodeId] ?? node.maxLevel;
    if (oldMax === node.maxLevel) {
      skillLevels[nodeId] = Math.min(node.maxLevel, oldLv);
    } else {
      const clampedOld = Math.min(oldMax, oldLv);
      const mapped = Math.round((clampedOld * node.maxLevel) / oldMax);
      skillLevels[nodeId] = Math.min(node.maxLevel, Math.max(1, mapped));
    }
  }

  return { skillLevels, currencies };
}

/**
 * Monotone purchasing-power compression for v5 -> v6 gold curve smoothing:
 * - Preserves early-game gold (<= 500G) 1:1 so new players feel zero disruption.
 * - Smoothly compresses inflated mid/late-game gold via `500 + (gold - 500) ** 0.56`
 *   so veteran saves keep proportional purchasing power under the smoothed Plan A economy.
 */
export function migrateGoldV5ToV6(rawGold: number): number {
  if (!Number.isFinite(rawGold) || rawGold <= 0) return 0;
  const gold = Math.floor(rawGold);
  if (gold <= 500) return gold;
  return Math.round(500 + (gold - 500) ** 0.56);
}

/**
 * Forward schema migration chain: migrates v1 -> v2 -> v3 -> v4 -> v5 -> v6 without losing any player progress.
 */
const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigrator>> = {
  1: (raw) => {
    const prevSettings =
      typeof raw.settings === 'object' && raw.settings !== null
        ? (raw.settings as Record<string, unknown>)
        : {};
    return {
      ...raw,
      version: 2,
      settings: {
        ...createDefaultSettings(),
        ...prevSettings,
        keyBindings: {
          ...DEFAULT_KEY_BINDINGS,
          ...(typeof prevSettings.keyBindings === 'object' && prevSettings.keyBindings !== null
            ? (prevSettings.keyBindings as Record<string, unknown>)
            : {}),
        },
      },
    };
  },
  2: (raw) => ({
    ...raw,
    version: 3,
    lateTierNoticeSeen:
      typeof raw.lateTierNoticeSeen === 'boolean' ? raw.lateTierNoticeSeen : false,
  }),
  3: (raw) => ({
    ...raw,
    version: 4,
    endgameTierNoticeSeen:
      typeof raw.endgameTierNoticeSeen === 'boolean' ? raw.endgameTierNoticeSeen : false,
    equippedWeaponId:
      typeof raw.equippedWeaponId === 'string' &&
      WEAPONS_BY_ID.has(raw.equippedWeaponId as WeaponId)
        ? (raw.equippedWeaponId as WeaponId)
        : DEFAULT_WEAPON_ID,
    unlockedWeapons: Array.isArray(raw.unlockedWeapons) ? raw.unlockedWeapons : [DEFAULT_WEAPON_ID],
  }),
  4: (raw) => {
    const migrated = migrateSkillLevelsV4ToV5(raw.skillLevels, raw.currencies);
    return {
      ...raw,
      version: 5,
      skillLevels: migrated.skillLevels,
      currencies: migrated.currencies,
    };
  },
  5: (raw) => {
    const prevCurrencies =
      typeof raw.currencies === 'object' &&
      raw.currencies !== null &&
      !Array.isArray(raw.currencies)
        ? (raw.currencies as Record<string, unknown>)
        : {};
    const rawGold =
      typeof prevCurrencies.gold === 'number' && Number.isFinite(prevCurrencies.gold)
        ? prevCurrencies.gold
        : 0;
    return {
      ...raw,
      version: 6,
      currencies: {
        ...prevCurrencies,
        gold: migrateGoldV5ToV6(rawGold),
      },
    };
  },
};

/**
 * Encapsulates localStorage persistence with version migration chain,
 * corrupt-save backup protection, Base64 export/import, and throttled dirty flushing.
 */
export class SaveManager {
  private readonly storageKey: string;
  private readonly backupKey: string;
  private readonly preImportBackupKey: string;
  private readonly storage: StorageBackend | null;
  private lastLoadOutcome: SaveLoadOutcome = 'fresh';
  private dirty = false;
  private dirtyTimerSec = 0;
  private readOnlyFutureVersion = false;
  private detectedFutureVersion: number | null = null;
  private readOnlyCrossTabConflict = false;
  private crossTabConflictDetectedAtIso: string | null = null;
  private lastKnownUpdatedAtMs = 0;
  private consecutiveWriteFailures = 0;
  private retryDelaySec = 0;
  private retryExhausted = false;
  private lastWriteError: string | null = null;
  private writeFailureNoticeSeq = 0;
  private lastVerifiedPrimaryRaw: string | null = null;
  private lastCorruptBackupTs = 0;
  private readonly trackedCorruptKeys: string[] = [];
  private statusChangeListener: ((status: SavePersistenceStatus) => void) | null = null;
  private conflictListener: ((detectedUpdatedAtIso: string) => void) | null = null;
  private storageEventTarget: StorageEventSource | null = null;

  constructor(
    storageKey: string = SAVE_STORAGE_KEY,
    storage: StorageBackend | null = resolveDefaultStorage(),
  ) {
    this.storageKey = storageKey;
    this.backupKey = `${storageKey}:backup`;
    this.preImportBackupKey = `${storageKey}:preimport`;
    this.storage = storage;
  }

  getBackupKey(): string {
    return this.backupKey;
  }

  getPreImportBackupKey(): string {
    return this.preImportBackupKey;
  }

  getLastLoadOutcome(): SaveLoadOutcome {
    return this.lastLoadOutcome;
  }

  isReadOnlyFutureVersion(): boolean {
    return this.readOnlyFutureVersion;
  }

  getDetectedFutureVersion(): number | null {
    return this.detectedFutureVersion;
  }

  isReadOnlyCrossTabConflict(): boolean {
    return this.readOnlyCrossTabConflict;
  }

  getCrossTabConflictDetectedAtIso(): string | null {
    return this.crossTabConflictDetectedAtIso;
  }

  getConsecutiveWriteFailures(): number {
    return this.consecutiveWriteFailures;
  }

  getLastWriteError(): string | null {
    return this.lastWriteError;
  }

  isRetryExhausted(): boolean {
    return this.retryExhausted;
  }

  getPersistenceStatus(): SavePersistenceStatus {
    return {
      loadOutcome: this.lastLoadOutcome,
      readOnlyFutureVersion: this.readOnlyFutureVersion,
      detectedFutureVersion: this.detectedFutureVersion,
      readOnlyCrossTabConflict: this.readOnlyCrossTabConflict,
      writeFailureCount: this.consecutiveWriteFailures,
      retryExhausted: this.retryExhausted,
      lastWriteError: this.lastWriteError,
      writeFailureNoticeSeq: this.writeFailureNoticeSeq,
    };
  }

  setStatusChangeListener(listener: ((status: SavePersistenceStatus) => void) | null): void {
    this.statusChangeListener = listener;
  }

  setConflictListener(listener: ((detectedUpdatedAtIso: string) => void) | null): void {
    this.conflictListener = listener;
  }

  startCrossTabMonitoring(
    target: StorageEventSource | null = typeof window !== 'undefined' ? window : null,
  ): void {
    if (this.storageEventTarget === target && target !== null) {
      return;
    }
    this.stopCrossTabMonitoring();
    if (!target) {
      return;
    }
    this.storageEventTarget = target;
    target.addEventListener('storage', this.handleStorageEvent);
  }

  stopCrossTabMonitoring(): void {
    if (!this.storageEventTarget) {
      return;
    }
    this.storageEventTarget.removeEventListener('storage', this.handleStorageEvent);
    this.storageEventTarget = null;
  }

  isDirty(): boolean {
    return this.dirty;
  }

  markDirty(): void {
    if (this.isReadOnly()) {
      return;
    }
    this.dirty = true;
  }

  /**
   * Flushes dirty save data on a 2.5s throttle, exponential backoff after write failures,
   * and a low-frequency 60s probe once retry attempts are exhausted.
   */
  tickThrottle(dtSec: number, data: SaveData): boolean {
    if (this.isReadOnly() || !this.dirty) {
      return false;
    }
    this.dirtyTimerSec += dtSec;
    const intervalSec = this.retryExhausted
      ? SAVE_EXHAUSTED_PROBE_INTERVAL_SEC
      : this.consecutiveWriteFailures > 0
        ? this.retryDelaySec
        : SAVE_THROTTLE_INTERVAL_SEC;
    if (this.dirtyTimerSec >= intervalSec) {
      return this.flushNow(data);
    }
    return false;
  }

  flushNow(data: SaveData): boolean {
    if (this.isReadOnly() || !this.dirty) {
      return false;
    }
    return this.save(data);
  }

  load(): SaveData {
    this.readOnlyFutureVersion = false;
    this.detectedFutureVersion = null;
    this.readOnlyCrossTabConflict = false;
    this.crossTabConflictDetectedAtIso = null;
    this.lastKnownUpdatedAtMs = 0;
    this.lastVerifiedPrimaryRaw = null;

    if (!this.storage) {
      this.lastLoadOutcome = 'fresh';
      return createDefaultSaveData();
    }
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.storageKey);
    } catch {
      raw = null;
    }

    if (!raw) {
      const backupRes = this.tryRecoverFromBackup();
      if (backupRes.futureVersion !== undefined) {
        return this.enterFutureVersionReadOnly(backupRes.futureVersion);
      }
      if (backupRes.data) {
        return backupRes.data;
      }
      this.lastLoadOutcome = 'fresh';
      return createDefaultSaveData();
    }

    const parsed = this.parseRawSave(raw);
    if (parsed.futureVersion !== undefined) {
      return this.enterFutureVersionReadOnly(parsed.futureVersion);
    }
    if (parsed.data) {
      this.lastLoadOutcome = parsed.migrated ? 'migrated' : 'loaded';
      this.lastKnownUpdatedAtMs = parseIsoTimestampMs(parsed.data.updatedAtIso) ?? 0;
      this.lastVerifiedPrimaryRaw = raw;
      if (parsed.migrated) {
        this.save(parsed.data, { preservePreImportBackup: true });
      }
      return parsed.data;
    }

    this.backupCorruptRaw(raw);
    const backupRes = this.tryRecoverFromBackup();
    if (backupRes.futureVersion !== undefined) {
      return this.enterFutureVersionReadOnly(backupRes.futureVersion);
    }
    if (backupRes.data) {
      return backupRes.data;
    }

    this.lastLoadOutcome = 'corrupted';
    return createDefaultSaveData();
  }

  save(data: SaveData, options?: SaveWriteOptions): boolean {
    if (this.isReadOnly()) {
      this.dirty = false;
      this.dirtyTimerSec = 0;
      return false;
    }
    if (!this.storage) {
      this.dirty = false;
      this.dirtyTimerSec = 0;
      return false;
    }

    let existingRaw: string | null = null;
    let existingPrimaryValid = false;
    try {
      existingRaw = this.storage.getItem(this.storageKey);
    } catch {
      existingRaw = null;
    }

    if (existingRaw !== null) {
      if (this.lastVerifiedPrimaryRaw !== null && existingRaw === this.lastVerifiedPrimaryRaw) {
        existingPrimaryValid = true;
      } else {
        const existingParsed = this.parseRawSave(existingRaw);
        if (existingParsed.futureVersion !== undefined) {
          this.enterFutureVersionReadOnly(existingParsed.futureVersion);
          return false;
        }
        if (existingParsed.data) {
          existingPrimaryValid = true;
          const existingMs = parseIsoTimestampMs(existingParsed.data.updatedAtIso);
          if (
            (existingMs !== null && existingMs > this.lastKnownUpdatedAtMs) ||
            this.lastVerifiedPrimaryRaw !== null
          ) {
            this.enterCrossTabConflict(existingParsed.data.updatedAtIso);
            return false;
          }
        }
      }
    }

    try {
      const nowMs = Date.now();
      const writeMs = nowMs > this.lastKnownUpdatedAtMs ? nowMs : this.lastKnownUpdatedAtMs + 1;
      const payload: SaveData = {
        ...data,
        version: SAVE_SCHEMA_VERSION,
        updatedAtIso: new Date(writeMs).toISOString(),
      };
      const serialized = JSON.stringify(payload);
      this.rotateValidPrimaryToBackup(existingRaw, existingPrimaryValid);
      this.writePrimaryWithQuotaRecovery(serialized);
      if (options?.preservePreImportBackup && existingRaw !== null && existingPrimaryValid) {
        try {
          this.storage.setItem(this.preImportBackupKey, existingRaw);
        } catch {
          // Never fail a successful primary write if pre-import snapshot cannot be stored.
        }
      }
      this.dirty = false;
      this.dirtyTimerSec = 0;
      this.lastVerifiedPrimaryRaw = serialized;
      this.lastKnownUpdatedAtMs = writeMs;
      if (
        this.consecutiveWriteFailures > 0 ||
        this.retryExhausted ||
        this.lastWriteError !== null
      ) {
        this.consecutiveWriteFailures = 0;
        this.retryDelaySec = 0;
        this.retryExhausted = false;
        this.lastWriteError = null;
        this.notifyStatusChange();
      }
      return true;
    } catch (err) {
      // Preserve dirty flag so unsaved progress is never silently lost on quota/write errors.
      this.dirty = true;
      this.dirtyTimerSec = 0;
      this.consecutiveWriteFailures += 1;
      this.writeFailureNoticeSeq += 1;
      this.lastWriteError =
        err instanceof Error ? err.name || err.message || 'StorageWriteError' : String(err);
      if (this.consecutiveWriteFailures <= SAVE_MAX_RETRY_ATTEMPTS) {
        this.retryDelaySec = Math.min(
          SAVE_RETRY_MAX_DELAY_SEC,
          SAVE_RETRY_BASE_DELAY_SEC * 2 ** (this.consecutiveWriteFailures - 1),
        );
        this.retryExhausted = false;
      } else {
        this.retryExhausted = true;
      }
      this.notifyStatusChange();
      return false;
    }
  }

  clear(): SaveData {
    if (this.isReadOnly()) {
      this.dirty = false;
      this.dirtyTimerSec = 0;
      return createDefaultSaveData();
    }
    this.dirty = false;
    this.dirtyTimerSec = 0;
    this.lastVerifiedPrimaryRaw = null;
    this.lastKnownUpdatedAtMs = 0;
    const hadError =
      this.consecutiveWriteFailures > 0 || this.retryExhausted || this.lastWriteError !== null;
    this.consecutiveWriteFailures = 0;
    this.retryDelaySec = 0;
    this.retryExhausted = false;
    this.lastWriteError = null;
    try {
      this.storage?.removeItem(this.storageKey);
      this.storage?.removeItem(this.backupKey);
      this.storage?.removeItem(this.preImportBackupKey);
    } catch {
      // Ignore storage access errors in restricted browser modes.
    }
    this.lastLoadOutcome = 'fresh';
    if (hadError) {
      this.notifyStatusChange();
    }
    return createDefaultSaveData();
  }

  /**
   * Purely exports a versioned Base64 JSON envelope with an FNV-1a checksum.
   * When `data` is omitted, reads the current persisted save without mutating storage.
   */
  exportSaveString(data?: SaveData): string {
    const source = data ?? this.readCurrentDataForExport();
    const payload: SaveData = {
      ...source,
      version: SAVE_SCHEMA_VERSION,
      updatedAtIso: new Date().toISOString(),
    };
    const payloadJson = JSON.stringify(payload);
    const envelope: SaveExportEnvelope = {
      format: SAVE_EXPORT_ENVELOPE_FORMAT,
      schemaVersion: SAVE_SCHEMA_VERSION,
      checksum: fnv1aHex(payloadJson),
      payload: payloadJson,
    };
    return utf8ToBase64(JSON.stringify(envelope));
  }

  /**
   * Validates an exported save string (checksum + schema/migration) before persisting.
   * Never mutates primary or backup slots on invalid input or in future-version read-only mode.
   */
  importSaveString(raw: string): SaveImportResult {
    if (this.readOnlyFutureVersion) {
      return { ok: false, error: 'read_only_future_version' };
    }
    if (this.readOnlyCrossTabConflict) {
      return { ok: false, error: 'read_only_cross_tab_conflict' };
    }
    const parsed = this.parseExportedSave(raw);
    if (!parsed.data) {
      return { ok: false, error: parsed.error };
    }
    const saved = this.save(parsed.data, { preservePreImportBackup: true });
    if (!saved) {
      return { ok: false, error: 'storage_write_failed' };
    }
    return { ok: true };
  }

  /** Serializes SaveData into a portable Base64 string for cross-device backup. */
  exportBase64(data: SaveData): string {
    return this.exportSaveString(data);
  }

  /** Validates, migrates, and normalizes an imported Base64 save string. */
  importBase64(encoded: string): SaveData | null {
    return this.parseExportedSave(encoded).data;
  }

  private isReadOnly(): boolean {
    return this.readOnlyFutureVersion || this.readOnlyCrossTabConflict;
  }

  private readonly handleStorageEvent = (event: StorageEvent): void => {
    if (this.isReadOnly()) return;
    if (event.key !== this.storageKey || !event.newValue) return;
    if (this.lastVerifiedPrimaryRaw !== null && event.newValue === this.lastVerifiedPrimaryRaw) {
      return;
    }
    const incomingIso = this.extractUpdatedAtIso(event.newValue);
    const incomingMs = parseIsoTimestampMs(incomingIso);
    if (incomingIso && incomingMs !== null && incomingMs > this.lastKnownUpdatedAtMs) {
      this.enterCrossTabConflict(incomingIso);
    }
  };

  private extractUpdatedAtIso(raw: string): string | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        isPlainRecord(parsed) &&
        typeof parsed.updatedAtIso === 'string' &&
        parsed.updatedAtIso.length > 0
      ) {
        return parsed.updatedAtIso;
      }
    } catch {
      // Ignore malformed payloads from unrelated/corrupted writes.
    }
    return null;
  }

  private enterCrossTabConflict(detectedUpdatedAtIso: string): void {
    const alreadyInConflict = this.readOnlyCrossTabConflict;
    this.readOnlyCrossTabConflict = true;
    this.crossTabConflictDetectedAtIso = detectedUpdatedAtIso;
    this.dirty = false;
    this.dirtyTimerSec = 0;
    if (!alreadyInConflict) {
      if (this.conflictListener) {
        try {
          this.conflictListener(detectedUpdatedAtIso);
        } catch {
          // Never allow conflict callbacks to disrupt save manager state.
        }
      }
      this.notifyStatusChange();
    }
  }

  private enterFutureVersionReadOnly(version: number): SaveData {
    this.readOnlyFutureVersion = true;
    this.detectedFutureVersion = version;
    this.lastLoadOutcome = 'future_version';
    this.dirty = false;
    this.dirtyTimerSec = 0;
    this.lastVerifiedPrimaryRaw = null;
    this.notifyStatusChange();
    return createDefaultSaveData();
  }

  private notifyStatusChange(): void {
    if (!this.statusChangeListener) return;
    try {
      this.statusChangeListener(this.getPersistenceStatus());
    } catch {
      // Never allow UI status callbacks to disrupt save persistence.
    }
  }

  private readCurrentDataForExport(): SaveData {
    if (!this.storage) {
      return createDefaultSaveData();
    }
    for (const key of [this.storageKey, this.backupKey]) {
      try {
        const raw = this.storage.getItem(key);
        if (!raw) continue;
        const { data } = this.parseRawSave(raw);
        if (data) return data;
      } catch {
        // Ignore read errors and fall through.
      }
    }
    return createDefaultSaveData();
  }

  private parseRawSave(raw: string): {
    data: SaveData | null;
    migrated: boolean;
    futureVersion?: number;
  } {
    try {
      const parsed: unknown = JSON.parse(raw);
      return this.migrateAndNormalize(parsed);
    } catch {
      return { data: null, migrated: false };
    }
  }

  private parseExportedSave(
    raw: string,
  ): { data: SaveData; error?: undefined } | { data: null; error: string } {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { data: null, error: 'empty' };
    }

    let outer: unknown;
    try {
      const decoded = base64ToUtf8(trimmed);
      outer = JSON.parse(decoded);
    } catch {
      if (trimmed.startsWith('{')) {
        try {
          outer = JSON.parse(trimmed);
        } catch {
          return { data: null, error: 'invalid_json' };
        }
      } else {
        return { data: null, error: 'invalid_encoding' };
      }
    }

    if (!isPlainRecord(outer)) {
      return { data: null, error: 'invalid_schema' };
    }

    const record = outer;
    if (record.format === SAVE_EXPORT_ENVELOPE_FORMAT) {
      if (
        typeof record.payload !== 'string' ||
        typeof record.checksum !== 'string' ||
        typeof record.schemaVersion !== 'number'
      ) {
        return { data: null, error: 'invalid_envelope' };
      }
      if (fnv1aHex(record.payload) !== record.checksum) {
        return { data: null, error: 'checksum_mismatch' };
      }
      if (Number.isInteger(record.schemaVersion) && record.schemaVersion > SAVE_SCHEMA_VERSION) {
        return { data: null, error: 'future_version' };
      }
      const parsed = this.parseRawSave(record.payload);
      if (parsed.futureVersion !== undefined) {
        return { data: null, error: 'future_version' };
      }
      if (!parsed.data) {
        return { data: null, error: 'invalid_schema' };
      }
      return { data: parsed.data };
    }

    // Legacy raw Base64 SaveData compatibility
    const parsed = this.migrateAndNormalize(outer);
    if (parsed.futureVersion !== undefined) {
      return { data: null, error: 'future_version' };
    }
    if (!parsed.data) {
      return { data: null, error: 'invalid_schema' };
    }
    return { data: parsed.data };
  }

  private rotateValidPrimaryToBackup(
    existingRaw: string | null,
    existingPrimaryValid: boolean,
  ): void {
    if (!this.storage || !existingRaw || !existingPrimaryValid) return;
    try {
      this.storage.setItem(this.backupKey, existingRaw);
    } catch {
      // Never let backup rotation errors prevent writing the primary save slot.
    }
  }

  private isQuotaExceededError(err: unknown): boolean {
    if (typeof err !== 'object' || err === null) return false;
    const maybeErr = err as { name?: unknown; code?: unknown };
    return (
      maybeErr.name === 'QuotaExceededError' ||
      maybeErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      maybeErr.code === 22 ||
      maybeErr.code === 1014
    );
  }

  private pruneOldestCorruptBackup(): boolean {
    if (!this.storage) return false;
    const existing = this.listCorruptBackupKeys();
    if (existing.length === 0) return false;
    const oldestKey = existing[0]!;
    try {
      this.storage.removeItem(oldestKey);
    } catch {
      return false;
    }
    const idx = this.trackedCorruptKeys.indexOf(oldestKey);
    if (idx !== -1) {
      this.trackedCorruptKeys.splice(idx, 1);
    }
    return true;
  }

  private writePrimaryWithQuotaRecovery(serialized: string): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.storageKey, serialized);
    } catch (err) {
      if (this.isQuotaExceededError(err) && this.pruneOldestCorruptBackup()) {
        this.storage.setItem(this.storageKey, serialized);
        return;
      }
      throw err;
    }
  }

  private tryRecoverFromBackup(): { data: SaveData | null; futureVersion?: number } {
    if (!this.storage) return { data: null };
    let backupRaw: string | null = null;
    try {
      backupRaw = this.storage.getItem(this.backupKey);
    } catch {
      return { data: null };
    }
    if (!backupRaw) return { data: null };

    const { data, migrated, futureVersion } = this.parseRawSave(backupRaw);
    if (futureVersion !== undefined) {
      return { data: null, futureVersion };
    }
    if (!data) {
      return { data: null };
    }

    const restoredUpdatedAtIso = migrated ? new Date().toISOString() : data.updatedAtIso;
    try {
      const restoredRaw = migrated
        ? JSON.stringify({
            ...data,
            version: SAVE_SCHEMA_VERSION,
            updatedAtIso: restoredUpdatedAtIso,
          })
        : backupRaw;
      this.storage.setItem(this.storageKey, restoredRaw);
      this.lastVerifiedPrimaryRaw = restoredRaw;
    } catch {
      // Ignore storage write errors during recovery; still return recovered SaveData.
    }
    this.lastKnownUpdatedAtMs = parseIsoTimestampMs(restoredUpdatedAtIso) ?? 0;
    this.lastLoadOutcome = 'recovered';
    return { data };
  }

  private listCorruptBackupKeys(): string[] {
    const prefix = `${this.storageKey}_corrupt_`;
    const keys = new Set<string>();
    if (
      this.storage &&
      typeof this.storage.length === 'number' &&
      typeof this.storage.key === 'function'
    ) {
      try {
        for (let i = 0; i < this.storage.length; i += 1) {
          const k = this.storage.key(i);
          if (typeof k === 'string' && k.startsWith(prefix)) {
            keys.add(k);
          }
        }
      } catch {
        // Fall through to tracked keys if storage enumeration is unavailable.
      }
    }
    for (const k of this.trackedCorruptKeys) {
      if (!k.startsWith(prefix)) continue;
      try {
        if (this.storage?.getItem(k) !== null) {
          keys.add(k);
        }
      } catch {
        // Ignore read errors while checking tracked keys.
      }
    }
    const parseTimestamp = (key: string): number => {
      const parsed = Number(key.slice(prefix.length));
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return Array.from(keys).sort((a, b) => {
      const diff = parseTimestamp(a) - parseTimestamp(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
  }

  private backupCorruptRaw(raw: string): void {
    if (!this.storage) return;
    const prefix = `${this.storageKey}_corrupt_`;
    try {
      const existing = this.listCorruptBackupKeys();
      const maxExistingBeforeWrite = Math.max(0, MAX_CORRUPT_SAVE_BACKUPS - 1);
      const overflow = existing.length - maxExistingBeforeWrite;
      if (overflow > 0) {
        for (let i = 0; i < overflow; i += 1) {
          const oldKey = existing[i]!;
          try {
            this.storage.removeItem(oldKey);
          } catch {
            // Ignore removal errors while pruning oldest corrupt backups.
          }
          const idx = this.trackedCorruptKeys.indexOf(oldKey);
          if (idx !== -1) {
            this.trackedCorruptKeys.splice(idx, 1);
          }
        }
      }
      const now = Date.now();
      const ts = now > this.lastCorruptBackupTs ? now : this.lastCorruptBackupTs + 1;
      this.lastCorruptBackupTs = ts;
      const key = `${prefix}${ts}`;
      this.storage.setItem(key, raw);
      this.trackedCorruptKeys.push(key);
    } catch {
      // Ignore quota errors while backing up corrupt save.
    }
  }

  private migrateAndNormalize(value: unknown): {
    data: SaveData | null;
    migrated: boolean;
    futureVersion?: number;
  } {
    if (!isPlainRecord(value)) {
      return { data: null, migrated: false };
    }

    let current = value;
    const rawVersion =
      typeof current.version === 'number' && Number.isInteger(current.version)
        ? current.version
        : null;

    if (rawVersion === null || rawVersion < 1) {
      return { data: null, migrated: false };
    }
    if (rawVersion > SAVE_SCHEMA_VERSION) {
      return { data: null, migrated: false, futureVersion: rawVersion };
    }

    let migrated = false;
    let ver = rawVersion;
    while (ver < SAVE_SCHEMA_VERSION) {
      const migrator = SAVE_MIGRATIONS[ver];
      if (!migrator) {
        return { data: null, migrated: false };
      }
      current = migrator(current);
      ver += 1;
      migrated = true;
    }

    if (!this.isValidSaveShape(current)) {
      return { data: null, migrated: false };
    }

    const defaults = createDefaultSaveData();
    const rawCurrencies = isPlainRecord(current.currencies) ? current.currencies : {};
    const currencies: Record<CurrencyType, number> = {
      gold: sanitizeNonNegativeInt(rawCurrencies.gold, defaults.currencies.gold),
      greenGems: sanitizeNonNegativeInt(rawCurrencies.greenGems, defaults.currencies.greenGems),
      redGems: sanitizeNonNegativeInt(rawCurrencies.redGems, defaults.currencies.redGems),
    };

    const inventory = sanitizePositiveIntMap(current.inventory, INGREDIENTS_BY_ID);
    const cookedDishes = sanitizePositiveIntMap(current.cookedDishes, RECIPES_BY_ID);
    const carriedDishes = sanitizePositiveIntMap(current.carriedDishes, RECIPES_BY_ID);
    let totalCarriedDishes = 0;
    for (const qty of Object.values(carriedDishes)) {
      totalCarriedDishes += qty;
    }

    const seasoningBags = sanitizeNonNegativeInt(current.seasoningBags, 0);
    const seasonedDishCount = Math.min(
      totalCarriedDishes,
      sanitizeNonNegativeInt(current.seasonedDishCount, 0),
    );
    const emberCharcoal = sanitizeNonNegativeInt(current.emberCharcoal, 0);

    const unlockedBiomesSet = new Set<BiomeId>(['fungal_foyer']);
    if (Array.isArray(current.unlockedBiomes)) {
      for (const entry of current.unlockedBiomes) {
        if (typeof entry === 'string' && BIOMES_BY_ID.has(entry as BiomeId)) {
          unlockedBiomesSet.add(entry as BiomeId);
        }
      }
    }
    const unlockedBiomes = Array.from(unlockedBiomesSet);

    const clearedBiomesSet = new Set<BiomeId>();
    if (Array.isArray(current.clearedBiomes)) {
      for (const entry of current.clearedBiomes) {
        if (typeof entry === 'string' && BIOMES_BY_ID.has(entry as BiomeId)) {
          clearedBiomesSet.add(entry as BiomeId);
        }
      }
    }
    const clearedBiomes = Array.from(clearedBiomesSet);

    const preferredDifficulty: DungeonDifficulty | null =
      current.preferredDifficulty === 'relaxed' || current.preferredDifficulty === 'spicy'
        ? current.preferredDifficulty
        : null;

    const spicyClearedBiomes: BiomeId[] = Array.isArray(current.spicyClearedBiomes)
      ? Array.from(
          new Set(
            current.spicyClearedBiomes.filter(
              (id): id is BiomeId => typeof id === 'string' && BIOMES_BY_ID.has(id as BiomeId),
            ),
          ),
        )
      : [];

    const selectedBiomeId: BiomeId =
      typeof current.selectedBiomeId === 'string' &&
      unlockedBiomesSet.has(current.selectedBiomeId as BiomeId)
        ? (current.selectedBiomeId as BiomeId)
        : (unlockedBiomes[0] ?? 'fungal_foyer');

    const unlockedRecipesSet = new Set<string>();
    if (Array.isArray(current.unlockedRecipes)) {
      for (const entry of current.unlockedRecipes) {
        if (typeof entry === 'string' && RECIPES_BY_ID.has(entry)) {
          unlockedRecipesSet.add(entry);
        }
      }
    }
    const unlockedRecipes =
      unlockedRecipesSet.size > 0 ? Array.from(unlockedRecipesSet) : [...defaults.unlockedRecipes];
    const selectedRecipeId =
      typeof current.selectedRecipeId === 'string' &&
      unlockedRecipes.includes(current.selectedRecipeId)
        ? current.selectedRecipeId
        : (unlockedRecipes[0] ?? defaults.selectedRecipeId);

    const rawSkillLevels = isPlainRecord(current.skillLevels) ? current.skillLevels : {};
    const skillLevels: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawSkillLevels)) {
      const node = SKILL_NODES_BY_ID.get(k);
      if (!node) continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        skillLevels[k] = Math.min(node.maxLevel, Math.floor(v));
      }
    }
    if (
      (skillLevels[CHARCOAL_EFFICIENCY_SKILL_ID] ?? 0) >= 1 &&
      (skillLevels[RUSH_HEARTH_UNLOCK_SKILL_ID] ?? 0) < 1
    ) {
      skillLevels[RUSH_HEARTH_UNLOCK_SKILL_ID] = 1;
    }

    let activeQuests: ActiveQuestState[];
    if (Array.isArray(current.activeQuests)) {
      activeQuests = [];
      for (let idx = 0; idx < current.activeQuests.length; idx += 1) {
        if (activeQuests.length >= MAX_ACTIVE_QUESTS) break;
        const entry = current.activeQuests[idx];
        if (!isPlainRecord(entry) || typeof entry.templateId !== 'string') continue;
        const tpl = QUEST_TEMPLATES_BY_ID.get(entry.templateId);
        if (!tpl) continue;
        const refreshTier = sanitizeNonNegativeInt(entry.refreshTier, 0);
        const target = sanitizePositiveInt(entry.target, tpl.baseTarget);
        const progress = sanitizeNonNegativeInt(entry.progress, 0);
        const rewardRedGems = sanitizePositiveInt(entry.rewardRedGems, tpl.rewardRedGems);
        const questId =
          typeof entry.questId === 'string' && entry.questId.trim().length > 0
            ? entry.questId.trim()
            : `${tpl.id}_${refreshTier}_${idx}`;
        activeQuests.push({
          questId,
          templateId: tpl.id,
          target,
          progress,
          refreshTier,
          rewardRedGems,
        });
      }
    } else {
      activeQuests = defaults.activeQuests;
    }

    const rawUnlockedAchievements = Array.isArray(current.unlockedAchievements)
      ? current.unlockedAchievements
      : [];
    const unlockedAchievements: AchievementId[] = [];
    for (const rawAch of rawUnlockedAchievements) {
      if (typeof rawAch !== 'string') continue;
      const mapped = (
        rawAch === 'its_pizza_time' ? 'candy_caverns_clear' : rawAch
      ) as AchievementId;
      if (!ACHIEVEMENTS_BY_ID.has(mapped)) continue;
      if (!unlockedAchievements.includes(mapped)) {
        unlockedAchievements.push(mapped);
      }
    }

    const totalRunsCompleted = sanitizeNonNegativeInt(current.totalRunsCompleted, 0);
    const businessDay = sanitizePositiveInt(
      current.businessDay,
      Math.max(1, totalRunsCompleted + 1),
    );

    const enemyKillCounts = sanitizePositiveIntMap(current.enemyKillCounts, ENEMIES_BY_ID);
    const bossKillCounts = sanitizePositiveIntMap(current.bossKillCounts, BIOME_BOSSES_BY_ID);
    for (const clearedBiomeId of clearedBiomes) {
      const boss = BIOME_BOSS_BY_BIOME.get(clearedBiomeId);
      if (boss && !bossKillCounts[boss.id]) {
        bossKillCounts[boss.id] = 1;
      }
    }

    const rawBestRecords = isPlainRecord(current.biomeBestRecords) ? current.biomeBestRecords : {};
    const biomeBestRecords: Partial<Record<BiomeId, BiomeBestRecord>> = {};
    for (const [biomeKey, recRaw] of Object.entries(rawBestRecords)) {
      if (!BIOMES_BY_ID.has(biomeKey as BiomeId)) continue;
      if (!isPlainRecord(recRaw)) continue;
      const bestRunKills = sanitizeNonNegativeInt(recRaw.bestRunKills, 0);
      const bestClearRemainingSec =
        typeof recRaw.bestClearRemainingSec === 'number' &&
        Number.isFinite(recRaw.bestClearRemainingSec) &&
        recRaw.bestClearRemainingSec >= 0
          ? recRaw.bestClearRemainingSec
          : undefined;
      biomeBestRecords[biomeKey as BiomeId] =
        bestClearRemainingSec !== undefined
          ? { bestRunKills, bestClearRemainingSec }
          : { bestRunKills };
    }

    const rawCollectedTrophies = sanitizePositiveIntMap(current.collectedTrophies, TROPHIES_BY_ID);
    const collectedTrophies: Record<string, number> = {};
    for (const trophyId of Object.keys(rawCollectedTrophies)) {
      collectedTrophies[trophyId] = 1;
    }
    const trophyPityCounts = sanitizePositiveIntMap(current.trophyPityCounts, TROPHIES_BY_ID);
    const recipeCookCounts = sanitizePositiveIntMap(current.recipeCookCounts, RECIPES_BY_ID);
    const weaponKillCounts = sanitizePositiveIntMap(current.weaponKillCounts, WEAPONS_BY_ID);

    const rawRefinementMaterials = sanitizePositiveIntMap(
      current.weaponRefinementMaterials,
      WEAPONS_BY_ID,
    );
    const weaponRefinementMaterials: Record<string, number> = {};
    for (const wid of Object.keys(rawRefinementMaterials)) {
      weaponRefinementMaterials[wid] = 1;
    }
    const weaponRefinementPityCounts = sanitizePositiveIntMap(
      current.weaponRefinementPityCounts,
      WEAPONS_BY_ID,
    );
    const rawRefinedWeapons = sanitizePositiveIntMap(current.refinedWeapons, WEAPONS_BY_ID);
    const refinedWeapons: Record<string, number> = {};
    for (const wid of Object.keys(rawRefinedWeapons)) {
      refinedWeapons[wid] = 1;
    }

    const dailyFeaturedWeaponClaimedDay = sanitizeNonNegativeInt(
      current.dailyFeaturedWeaponClaimedDay,
      0,
    );
    const dailyFeaturedWeaponPromptedDay = sanitizeNonNegativeInt(
      current.dailyFeaturedWeaponPromptedDay,
      0,
    );
    const dailyFeaturedWeaponPromptDisabled = sanitizeBoolean(
      current.dailyFeaturedWeaponPromptDisabled,
      false,
    );

    let gourmetCritic: GourmetCriticSaveState | null = null;
    if (isPlainRecord(current.gourmetCritic)) {
      const rawCritic = current.gourmetCritic;
      const rawItems = Array.isArray(rawCritic.items) ? rawCritic.items : [];
      const sanitizedItems = rawItems
        .filter((entry): entry is Record<string, unknown> => isPlainRecord(entry))
        .flatMap((entry) => {
          if (typeof entry.recipeId !== 'string') return [];
          const recipe = RECIPES_BY_ID.get(entry.recipeId);
          if (!recipe) return [];
          const sourceBiomeId: BiomeId =
            typeof entry.sourceBiomeId === 'string' &&
            BIOMES_BY_ID.has(entry.sourceBiomeId as BiomeId)
              ? (entry.sourceBiomeId as BiomeId)
              : recipe.biomeId;
          const requiredCount = sanitizePositiveInt(entry.requiredCount, 2);
          const deliveredCount = Math.min(
            requiredCount,
            sanitizeNonNegativeInt(entry.deliveredCount, 0),
          );
          return [
            {
              recipeId: recipe.id,
              sourceBiomeId,
              requiredCount,
              deliveredCount,
            },
          ];
        });
      const visitSeq = sanitizeNonNegativeInt(rawCritic.visitSeq, 0);
      const arrivedDay = sanitizeNonNegativeInt(rawCritic.arrivedDay, 0);
      const expiresAfterDay = sanitizeNonNegativeInt(rawCritic.expiresAfterDay, 0);
      const nextEligibleDay = sanitizeNonNegativeInt(rawCritic.nextEligibleDay, 0);
      gourmetCritic = {
        visitSeq,
        active: sanitizeBoolean(rawCritic.active, false) && sanitizedItems.length > 0,
        arrivedDay,
        expiresAfterDay,
        nextEligibleDay,
        items: sanitizedItems,
      };
    }

    const criticReputationDishesRemaining = Math.min(
      10,
      sanitizeNonNegativeInt(current.criticReputationDishesRemaining, 0),
    );
    const criticReviewsCompleted = sanitizeNonNegativeInt(current.criticReviewsCompleted, 0);

    const rawUnlockedWeapons = Array.isArray(current.unlockedWeapons)
      ? (current.unlockedWeapons.filter(
          (w): w is WeaponId => typeof w === 'string' && WEAPONS_BY_ID.has(w as WeaponId),
        ) as WeaponId[])
      : [];
    const unlockedWeapons = computeUnlockedWeaponIds(clearedBiomes, rawUnlockedWeapons);
    const pendingWeaponUnlocks = Array.isArray(current.pendingWeaponUnlocks)
      ? Array.from(
          new Set(
            current.pendingWeaponUnlocks.filter(
              (w): w is WeaponId =>
                typeof w === 'string' &&
                WEAPONS_BY_ID.has(w as WeaponId) &&
                unlockedWeapons.includes(w as WeaponId),
            ),
          ),
        )
      : [];
    const rawEquippedWeapon =
      typeof current.equippedWeaponId === 'string' &&
      WEAPONS_BY_ID.has(current.equippedWeaponId as WeaponId)
        ? (current.equippedWeaponId as WeaponId)
        : DEFAULT_WEAPON_ID;
    const equippedWeaponId: WeaponId = unlockedWeapons.includes(rawEquippedWeapon)
      ? rawEquippedWeapon
      : DEFAULT_WEAPON_ID;

    const rawSettings = isPlainRecord(current.settings) ? current.settings : {};
    const rawKeys = isPlainRecord(rawSettings.keyBindings) ? rawSettings.keyBindings : {};
    const controlMode: ControlMode =
      rawSettings.controlMode === 'wasd_mouse' ||
      rawSettings.controlMode === 'mouse_only' ||
      rawSettings.controlMode === 'keyboard_only'
        ? rawSettings.controlMode
        : defaults.settings.controlMode;

    const settings: SaveSettings = {
      controlMode,
      autoAttack: sanitizeBoolean(rawSettings.autoAttack, defaults.settings.autoAttack),
      autoAim: sanitizeBoolean(rawSettings.autoAim, defaults.settings.autoAim),
      compactCone: sanitizeBoolean(rawSettings.compactCone, defaults.settings.compactCone),
      classicSharedTimer: true,
      muted: sanitizeBoolean(rawSettings.muted, defaults.settings.muted),
      bgmEnabled: sanitizeBoolean(rawSettings.bgmEnabled, defaults.settings.bgmEnabled),
      masterVolume: clampUnit(rawSettings.masterVolume, defaults.settings.masterVolume),
      sfxVolume: clampUnit(rawSettings.sfxVolume, defaults.settings.sfxVolume),
      bgmVolume: clampUnit(rawSettings.bgmVolume, defaults.settings.bgmVolume),
      softCombatSfx: sanitizeBoolean(rawSettings.softCombatSfx, defaults.settings.softCombatSfx),
      screenShakeEnabled: sanitizeBoolean(
        rawSettings.screenShakeEnabled,
        defaults.settings.screenShakeEnabled,
      ),
      hitFlashEnabled: sanitizeBoolean(
        rawSettings.hitFlashEnabled,
        defaults.settings.hitFlashEnabled,
      ),
      highContrastOverlay: sanitizeBoolean(
        rawSettings.highContrastOverlay,
        defaults.settings.highContrastOverlay,
      ),
      reducedPlayerVfx: sanitizeBoolean(
        rawSettings.reducedPlayerVfx,
        defaults.settings.reducedPlayerVfx,
      ),
      compactDamageNumbers: sanitizeBoolean(
        rawSettings.compactDamageNumbers,
        defaults.settings.compactDamageNumbers,
      ),
      graphicsQuality:
        rawSettings.graphicsQuality === 'low' ||
        rawSettings.graphicsQuality === 'medium' ||
        rawSettings.graphicsQuality === 'high'
          ? rawSettings.graphicsQuality
          : defaults.settings.graphicsQuality,
      hapticsEnabled: sanitizeBoolean(rawSettings.hapticsEnabled, defaults.settings.hapticsEnabled),
      touchLeftHanded: sanitizeBoolean(
        rawSettings.touchLeftHanded,
        defaults.settings.touchLeftHanded,
      ),
      touchShowIdleGuide: sanitizeBoolean(
        rawSettings.touchShowIdleGuide,
        defaults.settings.touchShowIdleGuide,
      ),
      touchJoystickScale:
        typeof rawSettings.touchJoystickScale === 'number' &&
        Number.isFinite(rawSettings.touchJoystickScale)
          ? Math.max(0.85, Math.min(1.25, rawSettings.touchJoystickScale))
          : defaults.settings.touchJoystickScale,
      gamepadDeadzone:
        typeof rawSettings.gamepadDeadzone === 'number' &&
        Number.isFinite(rawSettings.gamepadDeadzone)
          ? Math.max(0.08, Math.min(0.35, rawSettings.gamepadDeadzone))
          : defaults.settings.gamepadDeadzone,
      locale: rawSettings.locale === 'en' ? 'en' : 'zh',
      keyBindings: {
        moveUp: sanitizeKeyBinding(rawKeys.moveUp, DEFAULT_KEY_BINDINGS.moveUp),
        moveDown: sanitizeKeyBinding(rawKeys.moveDown, DEFAULT_KEY_BINDINGS.moveDown),
        moveLeft: sanitizeKeyBinding(rawKeys.moveLeft, DEFAULT_KEY_BINDINGS.moveLeft),
        moveRight: sanitizeKeyBinding(rawKeys.moveRight, DEFAULT_KEY_BINDINGS.moveRight),
        attack: sanitizeKeyBinding(rawKeys.attack, DEFAULT_KEY_BINDINGS.attack),
        interact: sanitizeKeyBinding(rawKeys.interact, DEFAULT_KEY_BINDINGS.interact),
      },
    };

    const updatedAtIso =
      typeof current.updatedAtIso === 'string' &&
      current.updatedAtIso.length > 0 &&
      current.updatedAtIso.length <= 64
        ? current.updatedAtIso
        : defaults.updatedAtIso;

    // Construct SaveData strictly from validated fields — never spread untrusted input.
    const normalized: SaveData = {
      version: SAVE_SCHEMA_VERSION,
      updatedAtIso,
      currencies,
      inventory,
      cookedDishes,
      carriedDishes,
      seasoningBags,
      seasonedDishCount,
      emberCharcoal,
      unlockedBiomes,
      clearedBiomes,
      preferredDifficulty,
      spicyClearedBiomes,
      selectedBiomeId,
      unlockedRecipes,
      selectedRecipeId,
      skillLevels,
      activeQuests,
      unlockedAchievements,
      totalRunsCompleted,
      businessDay,
      introSeen: sanitizeBoolean(current.introSeen, defaults.introSeen),
      endingSeen: sanitizeBoolean(current.endingSeen, defaults.endingSeen),
      lateTierNoticeSeen: sanitizeBoolean(current.lateTierNoticeSeen, defaults.lateTierNoticeSeen),
      endgameTierNoticeSeen: sanitizeBoolean(
        current.endgameTierNoticeSeen,
        defaults.endgameTierNoticeSeen,
      ),
      equippedWeaponId,
      unlockedWeapons,
      pendingWeaponUnlocks,
      enemyKillCounts,
      bossKillCounts,
      biomeBestRecords,
      collectedTrophies,
      trophyPityCounts,
      recipeCookCounts,
      weaponKillCounts,
      weaponRefinementMaterials,
      weaponRefinementPityCounts,
      refinedWeapons,
      dailyFeaturedWeaponClaimedDay,
      dailyFeaturedWeaponPromptedDay,
      dailyFeaturedWeaponPromptDisabled,
      gourmetCritic,
      criticReputationDishesRemaining,
      criticReviewsCompleted,
      settings,
    };

    return { data: normalized, migrated };
  }

  private isValidSaveShape(value: Record<string, unknown>): boolean {
    return (
      value.version === SAVE_SCHEMA_VERSION &&
      isPlainRecord(value.currencies) &&
      Array.isArray(value.unlockedBiomes) &&
      Array.isArray(value.unlockedRecipes)
    );
  }
}
