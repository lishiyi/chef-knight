import type { BossId, BossSkillPattern, TrapMechanic, WeaponId } from '@/data';

/**
 * Pure TypeScript runtime entity definitions for active dungeon runs.
 * Cleared completely on GameEngine.resetRun().
 */

export type EnemyTelegraphKind = 'lunge' | 'fan' | 'ring' | 'aoe';

export interface EnemyEntity {
  readonly id: string;
  readonly defId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockbackVx: number;
  knockbackVy: number;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
  readonly contactDamage: number;
  readonly moveSpeed: number;
  hitFlashTimerSec: number;
  aiTimerSec: number;
  spawnedChildrenCount: number;
  chargePhase: 'idle' | 'telegraph' | 'dashing' | 'charging';
  chargeDirX: number;
  chargeDirY: number;
  /** Biome 2 Clam Snapper periodic defensive shell state. */
  shellClosed?: boolean;
  shellCycleSec?: number;
  /** Biome 2 Ink Squid brief flee burst timer after being hit. */
  inkDashSec?: number;
  /** Biome 2-4 periodic cozy micro-behavior timer (trot burst, ink puff, sparkle, sizzle). */
  microBehaviorTimerSec?: number;
  /** Elapsed time since spawn for smooth ground-emergence summoning ring animation. */
  spawnAgeSec?: number;
  /** True for high-value Golden Elite Ingredient Monsters (larger, crowned, burst loot). */
  readonly isElite?: boolean;
  /** Spicy Golden Elite telegraphed attack mode ('lunge' in Biomes 1-3, 'shot' in Biomes 4-8). */
  eliteAttackMode?: 'lunge' | 'shot';
  eliteAttackCooldownSec?: number;
  eliteAttackTimerSec?: number;
  eliteAttackHitPlayer?: boolean;
  /** True for Layer 4 Biome Mini-Boss guarding the Golden Big Chest. */
  readonly isBoss?: boolean;
  readonly bossId?: BossId;
  readonly bossName?: string;
  readonly bossNameZh?: string;
  readonly bossPattern?: BossSkillPattern;
  bossSkillPhase?: 'idle' | 'telegraph' | 'executing';
  bossSkillTimerSec?: number;
  bossSkillCooldownSec?: number;
  bossSkillCount?: number;
  /** True once a Layer 4 Boss has entered Spicy Enraged Phase 2 (<= 50% HP). */
  bossEnraged?: boolean;
  /** True when a Boss has finished a charge/slam and is telegraphing its follow-up volley (Roguelite). */
  bossPendingSlamVolley?: boolean;
  /** Optional Roguelite Starlight Maitre beam arm count override (defaults to 4 when omitted). */
  bossBeamArmCount?: number;
  /** Optional Roguelite Starlight Maitre beam reach override in px (defaults to 310 when omitted). */
  bossBeamLengthPx?: number;
  /** WYSIWYG telegraph category pre-locked when entering telegraph phase. */
  telegraphKind?: EnemyTelegraphKind;
  /** Pre-locked absolute firing angles (rad) for fan/ring volleys, or locked lunge heading [angle]. */
  telegraphAngles?: number[];
  /** Real lunge displacement (px) clipped to walkable room bounds (used by 'lunge' telegraphs). */
  telegraphRangePx?: number;
  /** Total duration (sec) of the current telegraph windup for normalized progress p in [0, 1]. */
  telegraphDurationSec?: number;
  /** Smooth animated pull state triggered by Magnet Brazier curio. */
  magnetPullTimerSec?: number;
  magnetPullDurationSec?: number;
  magnetPullStartX?: number;
  magnetPullStartY?: number;
  magnetPullTargetX?: number;
  magnetPullTargetY?: number;
  /** Optional Roguelite burn DoT timer & DPS (unused in mainline mode). */
  burnTimerSec?: number;
  burnDps?: number;
  burnTickCarry?: number;
  /** Optional Roguelite normal-mob ranged shot cooldown timer (unused in mainline mode). */
  rogueliteShotCooldownSec?: number;
  /** Optional Roguelite normal-mob ranged shot telegraph windup timer & active flag (unused in mainline mode). */
  rogueliteShotTelegraphSec?: number;
  rogueliteShotTelegraphActive?: boolean;
  /** Optional Roguelite tier-2 normal-mob telegraphed lunge state (unused in mainline mode). */
  rogueliteLungeCooldownSec?: number;
  rogueliteLungeTimerSec?: number;
  rogueliteLungeHitPlayer?: boolean;
  rogueliteLungeActive?: boolean;
}

export interface EnemyProjectileEntity {
  readonly id: string;
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
  readonly damage: number;
  readonly color: string;
  remainingSec: number;
  /** True for non-boss destructible/reflectable projectiles in Roguelite mode (defaults to true when omitted). */
  readonly destructible?: boolean;
  /** True when emitted by a Biome Boss (used exclusively by Roguelite Boss damage calibration). */
  readonly isBossProjectile?: boolean;
}

export interface ActiveTrapEntity {
  readonly id: string;
  readonly mechanic: TrapMechanic;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Unit flow direction for wall-mounted `sewer_stream` channels. */
  dirX: number;
  dirY: number;
  /** Channel reach length for `sewer_stream`. */
  length: number;
  /** Channel half-width for `sewer_stream`. */
  halfWidth: number;
  /** Current advancing wave head distance along the `sewer_stream` channel (px from spout). */
  waveHeadDist?: number;
  /** Segment length (px) of the rolling `sewer_stream` surge wave. */
  waveLength?: number;
  /** Advancement speed (px/s) of the rolling `sewer_stream` surge wave. */
  waveSpeed?: number;
  readonly radius: number;
  readonly damage: number;
  readonly color: string;
  readonly telegraphSec: number;
  readonly activeSec: number;
  readonly intervalSec: number;
  phase: 'cooldown' | 'telegraph' | 'active';
  phaseTimerSec: number;
  hasFiredBurst: boolean;
  /** Counts completed trap burst volleys for alternating odd/even angular offsets. */
  burstCycleCount?: number;
  /** Deduplication guard ensuring a single `sewer_stream` wave fires its midpoint bubble burst at most once. */
  waveBurstFired?: boolean;
  /** True when this trap is scheduled to emit burst projectiles on its current telegraph/wave pass (WYSIWYG). */
  pendingBurst?: boolean;
  /** Pre-locked world-space emission angles (rad) matching the upcoming burst volley. */
  pendingBurstAngles?: number[];
}

export interface LootDropEntity {
  readonly id: string;
  readonly ingredientId: string;
  readonly quantity: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageSec: number;
  magnetized: boolean;
  /** Optional Roguelite pickup payload (when present, grants Umami Gold & XP instead of mainline ingredients). */
  readonly rogueliteGold?: number;
  readonly rogueliteXp?: number;
}

export interface DungeonChestEntity {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly greenGems: number;
  readonly isBigChest: boolean;
  readonly chestKind?: 'gem' | 'ember_charcoal_chest';
  readonly emberCharcoalDrop?: number;
  hp: number;
  readonly maxHp: number;
  hitFlashTimerSec: number;
  opened: boolean;
}

export interface RecipeScrollEntity {
  readonly id: string;
  readonly recipeId: string;
  x: number;
  y: number;
  readonly radius: number;
  magnetized?: boolean;
  collected: boolean;
}

export interface SeasoningBagPickupEntity {
  readonly id: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  readonly radius: number;
  readonly quantity: number;
  ageSec: number;
  pickupDelaySec?: number;
  magnetized: boolean;
  collected: boolean;
}

export interface EmberCharcoalPickupEntity {
  readonly id: string;
  readonly kind: 'ember_charcoal';
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  readonly radius: number;
  readonly quantity: number;
  ageSec: number;
  pickupDelaySec?: number;
  magnetized: boolean;
  collected: boolean;
}

export type DungeonCurioKind =
  | 'ingredient_pot'
  | 'time_hourglass'
  | 'spice_barrel'
  | 'healing_soup_pot'
  | 'magnet_brazier'
  | 'chili_jar'
  | 'charcoal_kiln';

export interface DungeonCurioEntity {
  readonly id: string;
  readonly kind: DungeonCurioKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  hp: number;
  readonly maxHp: number;
  hitFlashTimerSec: number;
  opened: boolean;
}

export interface LayerPortalEntity {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly targetLayer: 2 | 3 | 4;
  /** Brief grace timer after spawning so players walking past center don't accidentally exit early. */
  spawnGraceSec: number;
  /** Accumulated stand-in-ring channel progress (0..channelRequiredSec). */
  channelSec: number;
  readonly channelRequiredSec: number;
}

export interface SlashArcEffect {
  readonly x: number;
  readonly y: number;
  readonly aimAngleRad: number;
  readonly arcDeg: number;
  readonly range: number;
  elapsedSec: number;
  readonly durationSec: number;
  readonly weaponId?: WeaponId;
  readonly isWeaponProc?: boolean;
  readonly isRefined?: boolean;
  readonly isFever?: boolean;
  readonly refinedProcKind?: import('@/data').WeaponRefinedProcKind;
  readonly impactX?: number;
  readonly impactY?: number;
  readonly hitShape?: 'cone' | 'corridor' | 'circle';
  readonly corridorHalfWidth?: number;
  readonly swingFlip?: 1 | -1;
}

export interface RollingPinProjectile {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angleRad: number;
  readonly halfWidth: number;
  damage: number;
  traveledDist: number;
  readonly maxDist: number;
  readonly hitEnemyIds: Set<string>;
  bounceCooldownSec?: number;
  bounceCount?: number;
}

export interface LightningBoltVisual {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  remainingSec: number;
  readonly durationSec: number;
}

export interface ThrownHammerProjectile {
  readonly id: string;
  readonly startX: number;
  readonly startY: number;
  readonly targetX: number;
  readonly targetY: number;
  x: number;
  y: number;
  arcHeight: number;
  spinRad: number;
  elapsedSec: number;
  readonly flightDurationSec: number;
  readonly radius: number;
  readonly damage: number;
  readonly knockbackForce: number;
  /** Optional visual archetype for parabolic projectiles (defaults to Schnitzel Hammer). */
  readonly visualKind?: 'hammer' | 'pepper_mortar' | 'pepper_bomblet';
  /** Optional cool-tone accent color for non-hammer parabolic projectiles. */
  readonly color?: string;
}

export interface HammerSlamVisual {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  elapsedSec: number;
  readonly durationSec: number;
}

export interface OrbitingSpatulaPos {
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
}
