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

export const CAMERA_FOLLOW_LERP = 10;
export const MOUSE_FOLLOW_DEADZONE_PX = 14;
export const MOVE_SPEED_MULT_MIN = 0.5;
export const MOVE_SPEED_MULT_MAX = 5;

export const SAVE_STORAGE_KEY = 'chef_knight_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

/** Phase 0 locked baseline: initial dungeon run timer is 30 seconds. */
export const INITIAL_RUN_DURATION_SEC = 30;

/** Phase 0 locked baseline: starter player combat & survivability stats. */
export const PLAYER_BASE_STATS = {
  maxHp: 100,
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
