/**
 * Core engine, viewport, and Phase 0 baseline constants.
 * Gameplay tuning values live in src/data/; this file only holds
 * structural/simulation constants and initial base stat defaults.
 */

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const FIXED_TIMESTEP_SEC = 1 / 60;
export const MAX_FRAME_DELTA_SEC = 0.1;
export const TILE_SIZE = 48;
export const WALL_THICKNESS = 48;

export const KITCHEN_ARENA_SIZE = {
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
} as const;

/** Max number of carried dishes visually stacked above the chef's head in the kitchen. */
export const MAX_CARRIED_DISH_STACK_DISPLAY = 10;

export const CAMERA_FOLLOW_LERP = 10;
export const MOUSE_FOLLOW_DEADZONE_PX = 14;
export const MOVE_SPEED_MULT_MIN = 0.5;
export const MOVE_SPEED_MULT_MAX = 5;

export const SAVE_STORAGE_KEY = 'chef_knight_save_v1';
export const CRASH_REPORT_STORAGE_KEY = 'chef_knight_last_crash_v1';
export const SAVE_SCHEMA_VERSION = 6;
export const SAVE_THROTTLE_INTERVAL_SEC = 2.5;
export const SAVE_MAX_RETRY_ATTEMPTS = 5;
export const SAVE_RETRY_BASE_DELAY_SEC = 2.5;
export const SAVE_RETRY_MAX_DELAY_SEC = 60;
export const SAVE_EXHAUSTED_PROBE_INTERVAL_SEC = 60;
export const MAX_CORRUPT_SAVE_BACKUPS = 3;

/** Phase 0 locked baseline: initial dungeon layer timer is 30 seconds (resets per layer). */
export const INITIAL_RUN_DURATION_SEC = 30;

/** Max cone angle when Compact Cone mode is enabled (excess converts to damage & reach). */
export const COMPACT_CONE_MAX_DEG = 210;

/** Layer 4 Big Chest base HP (scales exponentially across biomes). */
export const BIG_CHEST_BASE_HP = 120;

/** Default Web Audio volume levels (0..1). */
export const DEFAULT_MASTER_VOLUME = 0.85;
export const DEFAULT_SFX_VOLUME = 1.0;
export const DEFAULT_BGM_VOLUME = 0.7;

/** Discrete Chef-Hat health unit (80 base HP = 4 Chef Hats; 1 hazard hit = 1 Chef Hat = 20 HP). */
export const HP_PER_CHEF_HAT = 20;
/** Half Chef-Hat health unit (10 HP; Iron Apron grants +1 half hat per level). */
export const HP_PER_HALF_CHEF_HAT = HP_PER_CHEF_HAT / 2;

/** Fixed base post-hit player invulnerability duration (decoupled from Iron Apron skill level). */
export const BASE_PLAYER_HIT_IFRAMES_SEC = 0.7;

/** Brief invulnerability granted on layer transitions (matches official Steam QoL patch). */
export const LAYER_TRANSITION_IFRAMES_SEC = 1.5;

/** Golden Elite Ingredient Monster tuning (zero extra contact damage; burst ingredients + probabilistic spice bag + bonus gems). */
export const ELITE_ENEMY_CONFIG = {
  hpMult: 2.5,
  radiusMult: 1.32,
  speedMult: 1.08,
  knockbackResist: 0.5,
  ingredientBurstCount: 2,
  killQuotaValue: 2,
  bonusSpiceBags: 1,
  bonusSpiceChance: 0.65,
  bonusGreenGemsBase: 1,
  bonusGreenGemsLate: 2,
  bonusGreenGemsLateMinBiomeOrder: 7,
  earlyRollChance: 0.14,
  secondRollChance: 0.1,
  guaranteedAfterSpawns: 3,
} as const;

/** Normal dungeon monster base ingredient drop probability (Golden Elites & Bosses always guarantee burst drops). */
export const BASE_ENEMY_INGREDIENT_DROP_CHANCE = 0.42;
/** Maximum normal monster single-orb drop probability from skills + blessings. */
export const MAX_NORMAL_ENEMY_DROP_CHANCE = 0.8;

/** Base probability for a regular defeated monster to drop a dungeon Spice Bag (disabled). */
export const BASE_ENEMY_SPICE_DROP_CHANCE = 0;
/** Per-layer probability to spawn 1 loose Seasoning Bag on the dungeon floor. */
export const BASE_LAYER_FLOOR_SPICE_CHANCE = 0.33;

/** Ember Charcoal & Kitchen Rush fuel tuning (single source of truth). */
export const EMBER_CHARCOAL_CONFIG = {
  rushCookingSpeedMult: 2.0,
  baseDurationPerCharcoalSec: 1.0,
  durationBonusPerSkillLevel: 0.25,
  dropBonusChancePerSkillLevel: 0.08,
  bossBonusDropRolls: 2,
  hubBonusChestDrop: 1,
  eliteFallbackChance: 0.8,
  hubChestFallbackChance: 0.7,
  hubChestMinDrop: 1,
  hubChestMaxDrop: 3,
  treasureChestFallbackChance: 0.75,
  treasureChestDrop: 2,
  curioDrop: 2,
} as const;

/** Goblin Waiter movement & service action timing tuning (single source of truth). */
export const GOBLIN_WAITER_CONFIG = {
  /** Legacy base movement speed (px/s) before the baseline rebalance. */
  legacyBaseWalkSpeedPxPerSec: 180,
  /** Base speed scale applied at Swift Serving Lv 0 (35% slower than legacy). */
  baseWalkSpeedScale: 0.65,
  /** Effective base movement speed (px/s) at Swift Serving Lv 0 (180 * 0.65 = 117). */
  baseWalkSpeedPxPerSec: 117,
  /** Maximum clamped waiter movement speed (px/s). */
  maxWalkSpeedPxPerSec: 420,
  /** Additional waiter movement & serving speed bonus per level of `bottom_swift_serving` (+10%/lv). */
  swiftServingSpeedBonusPerLevel: 0.1,
  /** Base pickup pause at cauldron (seconds) before dividing by `goblinServerSpeedMult`. */
  basePickupDelaySec: 0.22,
  /** Base standby wait at cauldron when active cook is in progress (seconds). */
  baseWaitCookDelaySec: 0.14,
  /** Base post-delivery pause at counter (seconds) before dividing by `goblinServerSpeedMult`. */
  baseDeliverDelaySec: 0.24,
  /** Base hold pause at counter while waiting for a customer (seconds). */
  baseHoldAtCartDelaySec: 0.16,
} as const;

/** Phase 0 locked baseline: starter player combat & survivability stats. */
export const PLAYER_BASE_STATS = {
  maxHp: 4 * HP_PER_CHEF_HAT,
  moveSpeed: 220,
  radius: 18,
  baseDamage: 10,
  attackCooldownSec: 0.6,
  attackArcDeg: 70,
  attackRange: 92,
  pickupRadius: 96,
} as const;

export const MAX_ACTIVE_QUESTS = 3;

export const TIME_SCALE_OPTIONS = [0.5, 1, 2, 4] as const;
export type TimeScaleOption = (typeof TIME_SCALE_OPTIONS)[number];
