import {
  DEFAULT_BGM_VOLUME,
  DEFAULT_MASTER_VOLUME,
  DEFAULT_SFX_VOLUME,
  MAX_ACTIVE_QUESTS,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  SAVE_THROTTLE_INTERVAL_SEC,
} from '@/config/constants';
import {
  type AchievementId,
  BIOME_BOSS_BY_BIOME,
  BIOMES_BY_ID,
  type BiomeId,
  CHARCOAL_EFFICIENCY_SKILL_ID,
  type ControlMode,
  type CurrencyType,
  computeUnlockedWeaponIds,
  DEFAULT_WEAPON_ID,
  type DungeonDifficulty,
  type GourmetCriticSaveState,
  type GraphicsQuality,
  type Locale,
  QUEST_TEMPLATES,
  RECIPES,
  RUSH_HEARTH_UNLOCK_SKILL_ID,
  SKILL_NODES_BY_ID,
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
}

export type SaveLoadOutcome = 'fresh' | 'loaded' | 'migrated' | 'recovered' | 'corrupted';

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

export function createDefaultSettings(): SaveSettings {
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
    screenShakeEnabled: true,
    hitFlashEnabled: true,
    highContrastOverlay: false,
    reducedPlayerVfx: false,
    compactDamageNumbers: false,
    graphicsQuality: 'high',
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
  private readonly storage: StorageBackend | null;
  private lastLoadOutcome: SaveLoadOutcome = 'fresh';
  private dirty = false;
  private dirtyTimerSec = 0;

  constructor(
    storageKey: string = SAVE_STORAGE_KEY,
    storage: StorageBackend | null = resolveDefaultStorage(),
  ) {
    this.storageKey = storageKey;
    this.backupKey = `${storageKey}:backup`;
    this.storage = storage;
  }

  getBackupKey(): string {
    return this.backupKey;
  }

  getLastLoadOutcome(): SaveLoadOutcome {
    return this.lastLoadOutcome;
  }

  isDirty(): boolean {
    return this.dirty;
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Flushes dirty save data on a 2.5s throttle to avoid per-kill localStorage stalls. */
  tickThrottle(dtSec: number, data: SaveData): boolean {
    if (!this.dirty) {
      return false;
    }
    this.dirtyTimerSec += dtSec;
    if (this.dirtyTimerSec >= SAVE_THROTTLE_INTERVAL_SEC) {
      return this.flushNow(data);
    }
    return false;
  }

  flushNow(data: SaveData): boolean {
    if (!this.dirty) {
      return false;
    }
    this.dirty = false;
    this.dirtyTimerSec = 0;
    return this.save(data);
  }

  load(): SaveData {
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
      const recovered = this.tryRecoverFromBackup();
      if (recovered) {
        return recovered;
      }
      this.lastLoadOutcome = 'fresh';
      return createDefaultSaveData();
    }

    const { data, migrated } = this.parseRawSave(raw);
    if (data) {
      this.lastLoadOutcome = migrated ? 'migrated' : 'loaded';
      if (migrated) {
        this.save(data);
      }
      return data;
    }

    this.backupCorruptRaw(raw);
    const recovered = this.tryRecoverFromBackup();
    if (recovered) {
      return recovered;
    }

    this.lastLoadOutcome = 'corrupted';
    return createDefaultSaveData();
  }

  save(data: SaveData): boolean {
    this.dirty = false;
    this.dirtyTimerSec = 0;
    if (!this.storage) {
      return false;
    }
    try {
      const payload: SaveData = {
        ...data,
        version: SAVE_SCHEMA_VERSION,
        updatedAtIso: new Date().toISOString(),
      };
      const serialized = JSON.stringify(payload);
      this.rotateValidPrimaryToBackup();
      this.storage.setItem(this.storageKey, serialized);
      return true;
    } catch {
      return false;
    }
  }

  clear(): SaveData {
    this.dirty = false;
    this.dirtyTimerSec = 0;
    try {
      this.storage?.removeItem(this.storageKey);
      this.storage?.removeItem(this.backupKey);
    } catch {
      // Ignore storage access errors in restricted browser modes.
    }
    this.lastLoadOutcome = 'fresh';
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
   * Never mutates primary or backup slots on invalid input.
   */
  importSaveString(raw: string): SaveImportResult {
    const parsed = this.parseExportedSave(raw);
    if (!parsed.data) {
      return { ok: false, error: parsed.error };
    }
    const saved = this.save(parsed.data);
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

  private parseRawSave(raw: string): { data: SaveData | null; migrated: boolean } {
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

    if (typeof outer !== 'object' || outer === null || Array.isArray(outer)) {
      return { data: null, error: 'invalid_schema' };
    }

    const record = outer as Record<string, unknown>;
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
      const { data } = this.parseRawSave(record.payload);
      if (!data) {
        return { data: null, error: 'invalid_schema' };
      }
      return { data };
    }

    // Legacy raw Base64 SaveData compatibility
    const { data } = this.migrateAndNormalize(outer);
    if (!data) {
      return { data: null, error: 'invalid_schema' };
    }
    return { data };
  }

  private rotateValidPrimaryToBackup(): void {
    if (!this.storage) return;
    try {
      const existingRaw = this.storage.getItem(this.storageKey);
      if (!existingRaw) return;
      const { data } = this.parseRawSave(existingRaw);
      if (data) {
        this.storage.setItem(this.backupKey, existingRaw);
      }
    } catch {
      // Never let backup rotation errors prevent writing the primary save slot.
    }
  }

  private tryRecoverFromBackup(): SaveData | null {
    if (!this.storage) return null;
    let backupRaw: string | null = null;
    try {
      backupRaw = this.storage.getItem(this.backupKey);
    } catch {
      return null;
    }
    if (!backupRaw) return null;

    const { data, migrated } = this.parseRawSave(backupRaw);
    if (!data) {
      return null;
    }

    try {
      const restoredRaw = migrated
        ? JSON.stringify({
            ...data,
            version: SAVE_SCHEMA_VERSION,
            updatedAtIso: new Date().toISOString(),
          })
        : backupRaw;
      this.storage.setItem(this.storageKey, restoredRaw);
    } catch {
      // Ignore storage write errors during recovery; still return recovered SaveData.
    }
    this.lastLoadOutcome = 'recovered';
    return data;
  }

  private backupCorruptRaw(raw: string): void {
    try {
      this.storage?.setItem(`${this.storageKey}_corrupt_${Date.now()}`, raw);
    } catch {
      // Ignore quota errors while backing up corrupt save.
    }
  }

  private migrateAndNormalize(value: unknown): { data: SaveData | null; migrated: boolean } {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { data: null, migrated: false };
    }

    let current = value as Record<string, unknown>;
    const rawVersion =
      typeof current.version === 'number' && Number.isInteger(current.version)
        ? current.version
        : null;

    if (rawVersion === null || rawVersion < 1 || rawVersion > SAVE_SCHEMA_VERSION) {
      return { data: null, migrated: false };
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
    const rawSettings =
      typeof current.settings === 'object' && current.settings !== null
        ? (current.settings as Partial<SaveSettings>)
        : {};
    const rawKeys =
      typeof rawSettings.keyBindings === 'object' && rawSettings.keyBindings !== null
        ? (rawSettings.keyBindings as Partial<KeyBindings>)
        : {};

    const rawEnemyKills =
      typeof current.enemyKillCounts === 'object' &&
      current.enemyKillCounts !== null &&
      !Array.isArray(current.enemyKillCounts)
        ? (current.enemyKillCounts as Record<string, unknown>)
        : {};
    const enemyKillCounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawEnemyKills)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        enemyKillCounts[k] = Math.floor(v);
      }
    }

    const rawBossKills =
      typeof current.bossKillCounts === 'object' &&
      current.bossKillCounts !== null &&
      !Array.isArray(current.bossKillCounts)
        ? (current.bossKillCounts as Record<string, unknown>)
        : {};
    const bossKillCounts: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawBossKills)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        bossKillCounts[k] = Math.floor(v);
      }
    }
    const clearedList = Array.isArray(current.clearedBiomes)
      ? (current.clearedBiomes as BiomeId[])
      : [];
    for (const clearedBiomeId of clearedList) {
      const boss = BIOME_BOSS_BY_BIOME.get(clearedBiomeId);
      if (boss && !bossKillCounts[boss.id]) {
        bossKillCounts[boss.id] = 1;
      }
    }

    const rawBestRecords =
      typeof current.biomeBestRecords === 'object' &&
      current.biomeBestRecords !== null &&
      !Array.isArray(current.biomeBestRecords)
        ? (current.biomeBestRecords as Record<string, unknown>)
        : {};
    const biomeBestRecords: Partial<Record<BiomeId, BiomeBestRecord>> = {};
    for (const [biomeKey, recRaw] of Object.entries(rawBestRecords)) {
      if (typeof recRaw === 'object' && recRaw !== null) {
        const recObj = recRaw as Record<string, unknown>;
        const bestRunKills =
          typeof recObj.bestRunKills === 'number' && Number.isFinite(recObj.bestRunKills)
            ? Math.max(0, Math.floor(recObj.bestRunKills))
            : 0;
        const bestClearRemainingSec =
          typeof recObj.bestClearRemainingSec === 'number' &&
          Number.isFinite(recObj.bestClearRemainingSec) &&
          recObj.bestClearRemainingSec >= 0
            ? recObj.bestClearRemainingSec
            : undefined;
        biomeBestRecords[biomeKey as BiomeId] =
          bestClearRemainingSec !== undefined
            ? { bestRunKills, bestClearRemainingSec }
            : { bestRunKills };
      }
    }

    const rawTotalRuns =
      typeof current.totalRunsCompleted === 'number' && Number.isFinite(current.totalRunsCompleted)
        ? Math.max(0, Math.floor(current.totalRunsCompleted))
        : 0;
    const businessDay =
      typeof current.businessDay === 'number' &&
      Number.isFinite(current.businessDay) &&
      current.businessDay >= 1
        ? Math.floor(current.businessDay)
        : Math.max(1, rawTotalRuns + 1);

    const sanitizePositiveIntMap = (rawMap: unknown): Record<string, number> => {
      const out: Record<string, number> = {};
      if (typeof rawMap === 'object' && rawMap !== null && !Array.isArray(rawMap)) {
        for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            out[k] = Math.floor(v);
          }
        }
      }
      return out;
    };
    const rawCollectedTrophies = sanitizePositiveIntMap(current.collectedTrophies);
    const collectedTrophies: Record<string, number> = {};
    for (const trophyId of Object.keys(rawCollectedTrophies)) {
      collectedTrophies[trophyId] = 1;
    }
    const trophyPityCounts = sanitizePositiveIntMap(current.trophyPityCounts);
    const recipeCookCounts = sanitizePositiveIntMap(current.recipeCookCounts);
    const weaponKillCounts = sanitizePositiveIntMap(current.weaponKillCounts);
    const rawRefinementMaterials = sanitizePositiveIntMap(current.weaponRefinementMaterials);
    const weaponRefinementMaterials: Record<string, number> = {};
    for (const wid of Object.keys(rawRefinementMaterials)) {
      if (WEAPONS_BY_ID.has(wid as WeaponId)) {
        weaponRefinementMaterials[wid] = 1;
      }
    }
    const rawRefinementPity = sanitizePositiveIntMap(current.weaponRefinementPityCounts);
    const weaponRefinementPityCounts: Record<string, number> = {};
    for (const [wid, count] of Object.entries(rawRefinementPity)) {
      if (WEAPONS_BY_ID.has(wid as WeaponId)) {
        weaponRefinementPityCounts[wid] = count;
      }
    }
    const rawRefinedWeapons = sanitizePositiveIntMap(current.refinedWeapons);
    const refinedWeapons: Record<string, number> = {};
    for (const wid of Object.keys(rawRefinedWeapons)) {
      if (WEAPONS_BY_ID.has(wid as WeaponId)) {
        refinedWeapons[wid] = 1;
      }
    }
    const dailyFeaturedWeaponClaimedDay =
      typeof current.dailyFeaturedWeaponClaimedDay === 'number' &&
      Number.isFinite(current.dailyFeaturedWeaponClaimedDay) &&
      current.dailyFeaturedWeaponClaimedDay > 0
        ? Math.floor(current.dailyFeaturedWeaponClaimedDay)
        : 0;
    const dailyFeaturedWeaponPromptedDay =
      typeof current.dailyFeaturedWeaponPromptedDay === 'number' &&
      Number.isFinite(current.dailyFeaturedWeaponPromptedDay) &&
      current.dailyFeaturedWeaponPromptedDay > 0
        ? Math.floor(current.dailyFeaturedWeaponPromptedDay)
        : 0;
    const dailyFeaturedWeaponPromptDisabled = Boolean(current.dailyFeaturedWeaponPromptDisabled);

    let gourmetCritic: GourmetCriticSaveState | null = null;
    if (
      typeof current.gourmetCritic === 'object' &&
      current.gourmetCritic !== null &&
      !Array.isArray(current.gourmetCritic)
    ) {
      const rawCritic = current.gourmetCritic as Record<string, unknown>;
      const rawItems = Array.isArray(rawCritic.items) ? rawCritic.items : [];
      const sanitizedItems = rawItems
        .filter(
          (entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null,
        )
        .map((entry) => ({
          recipeId: typeof entry.recipeId === 'string' ? entry.recipeId : '',
          sourceBiomeId: (typeof entry.sourceBiomeId === 'string'
            ? entry.sourceBiomeId
            : 'fungal_foyer') as BiomeId,
          requiredCount:
            typeof entry.requiredCount === 'number' &&
            Number.isFinite(entry.requiredCount) &&
            entry.requiredCount > 0
              ? Math.floor(entry.requiredCount)
              : 2,
          deliveredCount:
            typeof entry.deliveredCount === 'number' &&
            Number.isFinite(entry.deliveredCount) &&
            entry.deliveredCount >= 0
              ? Math.floor(entry.deliveredCount)
              : 0,
        }))
        .filter((item) => item.recipeId.length > 0);
      const visitSeq =
        typeof rawCritic.visitSeq === 'number' &&
        Number.isFinite(rawCritic.visitSeq) &&
        rawCritic.visitSeq >= 0
          ? Math.floor(rawCritic.visitSeq)
          : 0;
      const arrivedDay =
        typeof rawCritic.arrivedDay === 'number' &&
        Number.isFinite(rawCritic.arrivedDay) &&
        rawCritic.arrivedDay >= 0
          ? Math.floor(rawCritic.arrivedDay)
          : 0;
      const expiresAfterDay =
        typeof rawCritic.expiresAfterDay === 'number' &&
        Number.isFinite(rawCritic.expiresAfterDay) &&
        rawCritic.expiresAfterDay >= 0
          ? Math.floor(rawCritic.expiresAfterDay)
          : 0;
      const nextEligibleDay =
        typeof rawCritic.nextEligibleDay === 'number' &&
        Number.isFinite(rawCritic.nextEligibleDay) &&
        rawCritic.nextEligibleDay >= 0
          ? Math.floor(rawCritic.nextEligibleDay)
          : 0;
      gourmetCritic = {
        visitSeq,
        active: Boolean(rawCritic.active) && sanitizedItems.length > 0,
        arrivedDay,
        expiresAfterDay,
        nextEligibleDay,
        items: sanitizedItems,
      };
    }

    const criticReputationDishesRemaining =
      typeof current.criticReputationDishesRemaining === 'number' &&
      Number.isFinite(current.criticReputationDishesRemaining) &&
      current.criticReputationDishesRemaining > 0
        ? Math.min(10, Math.floor(current.criticReputationDishesRemaining))
        : 0;
    const criticReviewsCompleted =
      typeof current.criticReviewsCompleted === 'number' &&
      Number.isFinite(current.criticReviewsCompleted) &&
      current.criticReviewsCompleted > 0
        ? Math.floor(current.criticReviewsCompleted)
        : 0;

    const rawUnlockedWeapons = Array.isArray(current.unlockedWeapons)
      ? (current.unlockedWeapons.filter(
          (w): w is WeaponId => typeof w === 'string' && WEAPONS_BY_ID.has(w as WeaponId),
        ) as WeaponId[])
      : [];
    const unlockedWeapons = computeUnlockedWeaponIds(clearedList, rawUnlockedWeapons);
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
    const endgameTierNoticeSeen =
      typeof current.endgameTierNoticeSeen === 'boolean' ? current.endgameTierNoticeSeen : false;

    const rawCarriedDishes =
      typeof current.carriedDishes === 'object' &&
      current.carriedDishes !== null &&
      !Array.isArray(current.carriedDishes)
        ? (current.carriedDishes as Record<string, unknown>)
        : {};
    const carriedDishes: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawCarriedDishes)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        carriedDishes[k] = Math.floor(v);
      }
    }

    const rawUnlockedAchievements = Array.isArray(current.unlockedAchievements)
      ? (current.unlockedAchievements as unknown[])
      : [];
    const unlockedAchievements: AchievementId[] = [];
    for (const rawAch of rawUnlockedAchievements) {
      if (typeof rawAch !== 'string') continue;
      const mapped = (
        rawAch === 'its_pizza_time' ? 'candy_caverns_clear' : rawAch
      ) as AchievementId;
      if (!unlockedAchievements.includes(mapped)) {
        unlockedAchievements.push(mapped);
      }
    }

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

    const emberCharcoal =
      typeof current.emberCharcoal === 'number' &&
      Number.isFinite(current.emberCharcoal) &&
      current.emberCharcoal > 0
        ? Math.floor(current.emberCharcoal)
        : 0;

    const rawSkillLevels =
      typeof current.skillLevels === 'object' &&
      current.skillLevels !== null &&
      !Array.isArray(current.skillLevels)
        ? (current.skillLevels as Record<string, unknown>)
        : {};
    const skillLevels: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawSkillLevels)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        const node = SKILL_NODES_BY_ID.get(k);
        const floored = Math.floor(v);
        skillLevels[k] = node ? Math.min(node.maxLevel, floored) : floored;
      }
    }
    if (
      (skillLevels[CHARCOAL_EFFICIENCY_SKILL_ID] ?? 0) >= 1 &&
      (skillLevels[RUSH_HEARTH_UNLOCK_SKILL_ID] ?? 0) < 1
    ) {
      skillLevels[RUSH_HEARTH_UNLOCK_SKILL_ID] = 1;
    }

    const normalized: SaveData = {
      ...defaults,
      ...(current as unknown as SaveData),
      emberCharcoal,
      skillLevels,
      preferredDifficulty,
      spicyClearedBiomes,
      unlockedAchievements,
      carriedDishes,
      version: SAVE_SCHEMA_VERSION,
      businessDay,
      endgameTierNoticeSeen,
      equippedWeaponId,
      unlockedWeapons,
      pendingWeaponUnlocks,
      currencies: {
        ...defaults.currencies,
        ...(current.currencies as Partial<Record<CurrencyType, number>>),
      },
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
      settings: {
        ...defaults.settings,
        ...rawSettings,
        classicSharedTimer: true,
        reducedPlayerVfx:
          typeof rawSettings.reducedPlayerVfx === 'boolean'
            ? rawSettings.reducedPlayerVfx
            : defaults.settings.reducedPlayerVfx,
        compactDamageNumbers:
          typeof rawSettings.compactDamageNumbers === 'boolean'
            ? rawSettings.compactDamageNumbers
            : defaults.settings.compactDamageNumbers,
        masterVolume: clampUnit(rawSettings.masterVolume, defaults.settings.masterVolume),
        sfxVolume: clampUnit(rawSettings.sfxVolume, defaults.settings.sfxVolume),
        bgmVolume: clampUnit(rawSettings.bgmVolume, defaults.settings.bgmVolume),
        softCombatSfx:
          typeof rawSettings.softCombatSfx === 'boolean'
            ? rawSettings.softCombatSfx
            : defaults.settings.softCombatSfx,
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
        graphicsQuality:
          rawSettings.graphicsQuality === 'low' ||
          rawSettings.graphicsQuality === 'medium' ||
          rawSettings.graphicsQuality === 'high'
            ? rawSettings.graphicsQuality
            : defaults.settings.graphicsQuality,
        locale: rawSettings.locale === 'en' ? 'en' : 'zh',
        keyBindings: {
          ...DEFAULT_KEY_BINDINGS,
          ...rawKeys,
        },
      },
    };

    return { data: normalized, migrated };
  }

  private isValidSaveShape(value: Record<string, unknown>): boolean {
    return (
      value.version === SAVE_SCHEMA_VERSION &&
      typeof value.currencies === 'object' &&
      value.currencies !== null &&
      Array.isArray(value.unlockedBiomes) &&
      Array.isArray(value.unlockedRecipes)
    );
  }
}
