import {
  BASE_ENEMY_INGREDIENT_DROP_CHANCE,
  BASE_ENEMY_SPICE_DROP_CHANCE,
  BASE_PLAYER_HIT_IFRAMES_SEC,
  ELITE_ENEMY_CONFIG,
  EMBER_CHARCOAL_CONFIG,
  HP_PER_CHEF_HAT,
  LAYER_TRANSITION_IFRAMES_SEC,
  MAX_FRAME_DELTA_SEC,
  MAX_NORMAL_ENEMY_DROP_CHANCE,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import {
  type AggregatedBlessingModifiers,
  BIOME_BOSSES_BY_ID,
  BIOMES_BY_ID,
  type BiomeId,
  type BossId,
  DEFAULT_DUNGEON_DIFFICULTY,
  DEFAULT_WEAPON_ID,
  type DungeonDifficulty,
  type DungeonDifficultyConfig,
  ENEMIES_BY_ID,
  getCurrencySpriteUrl,
  getDifficultyConfig,
  getWeaponActiveMasteryBonus,
  getWeaponDef,
  INGREDIENTS,
  INGREDIENTS_BY_ID,
  type Locale,
  NEUTRAL_BLESSING_MODIFIERS,
  RECIPES_BY_ID,
  type SignatureSkillId,
  t,
  type WeaponDef,
  type WeaponId,
} from '@/data';
import {
  getRogueliteWeaponDef,
  ROGUELITE_RANGED_DAMAGE_MULT,
  ROGUELITE_RANGED_LIFESTEAL_MULT,
  type RogueliteCombatStyle,
  type RogueliteWeaponId,
} from '@/data/roguelite';
import type { CombatComponent, HealthComponent } from '@/game/components';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
  EmberCharcoalPickupEntity,
  EnemyEntity,
  EnemyProjectileEntity,
  HammerSlamVisual,
  LayerPortalEntity,
  LightningBoltVisual,
  LootDropEntity,
  OrbitingSpatulaPos,
  RecipeScrollEntity,
  RollingPinProjectile,
  SeasoningBagPickupEntity,
  SlashArcEffect,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { EventBus } from '@/game/core/EventBus';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { DamageSourceCategory, RunDamageBreakdown } from '@/game/core/Snapshot';
import {
  getEnemyDeathSfx,
  getWeaponSwingSfx,
  type PlaySfxOptions,
  type SfxKind,
} from '@/game/core/SoundManager';
import { SpatialHash } from '@/game/core/SpatialHash';
import { emitBossProjectileFan, setActiveBossDifficulty } from './BossPatternSystem';
import {
  computeEffectivePlayerCombatStats,
  isCircleInWeaponGeometry,
  resolveWeaponHitGeometry,
  type WeaponHitGeometry,
} from './combatFormulas';
import { type RogueliteLungeConfig, updateEnemiesAI } from './EnemyAISystem';
import {
  distancePointToRect,
  type PlayerSpatialState,
  resolveCircleVsRect,
} from './MovementSystem';
import type { ComputedStats } from './ProgressionSystem';
import { SignatureSkillSystem, type SignatureStepHost } from './SignatureSkillSystem';
import { type TrapBurstRoomState, updateActiveTraps } from './TrapSystem';
import type { IGameSystem } from './types';

const SLASH_EFFECT_DURATION_SEC = 0.16;
const ENEMY_HIT_FLASH_SEC = 0.1;
const MAX_COMBAT_STEP_TOTAL_DT_SEC = 10;
const ENEMY_KNOCKBACK_SPEED = 260;
export const PLAYER_IFRAMES_SEC = BASE_PLAYER_HIT_IFRAMES_SEC;
export const PLAYER_HIT_FLASH_SEC = 0.26;
export const PLAYER_HIT_STOP_SEC = 0.05;
export const PLAYER_HIT_SHAKE_INTENSITY = 9;
export const PLAYER_HIT_SHAKE_DURATION_SEC = 0.24;
export const PLAYER_DAMAGE_VIGNETTE_SEC = 0.35;
/** Roguelite Brotato-style lifesteal: max 1 HP procs per primary melee sweep. */
export const ROGUELITE_LIFESTEAL_SWING_CAP = 2;
/** Roguelite lifesteal internal cooldown in seconds after healing. */
export const ROGUELITE_LIFESTEAL_COOLDOWN_SEC = 0.12;
/** Roguelite off-hand auto-module lifesteal proc chance multiplier (20% of primary). */
export const ROGUELITE_MODULE_LIFESTEAL_MULT = 0.2;
/** Roguelite non-boss projectile base damage scaling factor before wave enemyDamageMult. */
export const ROGUELITE_HAZARD_DAMAGE_BASE_MULT = 0.65;
/** Minimum scaled non-boss projectile damage in Roguelite mode (before armor/shield). */
export const ROGUELITE_HAZARD_DAMAGE_MIN = 10;
/** Roguelite trap base damage scaling factor before wave enemyDamageMult (above normal bullets, below Boss). */
export const ROGUELITE_TRAP_DAMAGE_BASE_MULT = 1.0;
/** Minimum scaled trap damage in Roguelite mode (before armor/halving). */
export const ROGUELITE_TRAP_DAMAGE_MIN = 15;
/** Roguelite Boss projectile base damage scaling factor before wave enemyDamageMult (skips 0.65x cut). */
export const ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT = 1.25;
/** Minimum scaled Boss projectile damage in Roguelite mode (before armor/shield). */
export const ROGUELITE_BOSS_PROJECTILE_DAMAGE_MIN = 18;
/** Roguelite Boss direct skill (charge slam / cross beam) damage scaling factor before wave enemyDamageMult. */
export const ROGUELITE_BOSS_DIRECT_DAMAGE_MULT = 1.55;
/** Minimum scaled Boss direct skill damage in Roguelite mode (before armor/shield). */
export const ROGUELITE_BOSS_DIRECT_DAMAGE_MIN = 22;
/** Roguelite invulnerability duration after a successful dodge. */
export const ROGUELITE_DODGE_IFRAMES_SEC = 0.22;
/** Roguelite invulnerability duration after overheal shield absorbs an entire hit. */
export const ROGUELITE_SHIELD_ABSORB_IFRAMES_SEC = 0.3;
/** Roguelite Parry Wok Lid internal cooldown (independent of attack speed). */
export const ROGUELITE_PARRY_COOLDOWN_SEC = 3.0;
/** Max enemy projectiles reflected per Parry Wok Lid slash. */
export const ROGUELITE_PARRY_MAX_BULLETS = 1;
/** Max distance from player center to parry an enemy projectile. */
export const ROGUELITE_PARRY_MAX_RANGE_PX = 86;
/** Roguelite Blazing Chili Oil burn-on-crit base & per-extra-stack scaling. */
export const ROGUELITE_BURN_ON_CRIT_BASE_RATIO = 0.2;
export const ROGUELITE_BURN_ON_CRIT_STACK_RATIO = 0.1;
export const ROGUELITE_BURN_ON_CRIT_BASE_SEC = 3.0;
export const ROGUELITE_BURN_ON_CRIT_STACK_SEC = 0.5;
/** Roguelite Iron Spatula heavy parry clear internal cooldown (independent of attack speed). */
export const ROGUELITE_SPATULA_CLEAR_COOLDOWN_SEC = 3.4;
/** Max enemy projectiles cleared per Iron Spatula heavy parry slash. */
export const ROGUELITE_SPATULA_CLEAR_MAX_BULLETS = 2;
/** Max distance from player center for Iron Spatula heavy parry bullet clear. */
export const ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX = 84;
/** Total non-Boss enemy projectiles mitigated (reflected + cleared) in a single slash. */
export const ROGUELITE_SLASH_BULLET_MITIGATION_CAP = 2;
/** Roguelite Pressure Relief Valve shockwave_on_hit internal cooldown. */
export const ROGUELITE_SHOCKWAVE_ON_HIT_COOLDOWN_SEC = 4.5;
/** Roguelite Mythic Starfire Crown Wok crit starburst internal cooldown. */
export const ROGUELITE_MYTHIC_STARBURST_COOLDOWN_SEC = 0.65;
/** Roguelite Iron Spatula ricochet pancake triggers on every Nth melee swing. */
export const ROGUELITE_SPATULA_PANCAKE_SWING_INTERVAL = 3;
/** Roguelite Iron Spatula ricochet pancake damage ratio relative to primary melee damage. */
export const ROGUELITE_SPATULA_PANCAKE_DAMAGE_RATIO = 0.42;
const LOOT_POP_SETTLE_SEC = 0.16;
const PICKUP_SCATTER_DELAY_SEC = 0.36;
const LOOT_MAGNET_SPEED = 410;
const VICTORY_LOOT_VACUUM_SPEED = 1150;

/**
 * Computes fixed post-hit player invulnerability duration after applying difficulty scaling
 * with a safe minimum floor (decoupled from Iron Apron skill level).
 */
export function computeEffectiveHitIframes(
  baseIframesSec: number,
  config: DungeonDifficultyConfig,
): number {
  if (config.playerIframesMult === 1) {
    return baseIframesSec;
  }
  return Math.max(config.playerIframesMinSec, baseIframesSec * config.playerIframesMult);
}

export const WOK_FEVER_COMBO_WINDOW_SEC = 3.2;
export const WOK_FEVER_FIRST_THRESHOLD = 15;
export const WOK_FEVER_STEP_THRESHOLD = 25;
export const WOK_FEVER_DURATION_SEC = 5.0;
export const WOK_FEVER_ATK_SPEED_BONUS = 0.1;
export const WOK_FEVER_MOVE_SPEED_BONUS = 0.06;

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Pure geometric intersection check between a circular target and a sweeping attack cone.
 */
export function isCircleInCone(options: {
  targetX: number;
  targetY: number;
  targetRadius: number;
  originX: number;
  originY: number;
  aimAngleRad: number;
  arcDeg: number;
  range: number;
}): boolean {
  const { targetX, targetY, targetRadius, originX, originY, aimAngleRad, arcDeg, range } = options;

  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);

  if (dist > range + targetRadius) {
    return false;
  }
  if (arcDeg >= 355 || dist <= targetRadius + 4) {
    return true;
  }

  const angleToTarget = Math.atan2(dy, dx);
  const delta = Math.abs(normalizeAngleRad(angleToTarget - aimAngleRad));
  const halfArcRad = (arcDeg * Math.PI) / 180 / 2;
  const angularSlack = Math.asin(Math.min(1, targetRadius / dist));

  return delta <= halfArcRad + angularSlack;
}

export interface CombatStepCallbacks {
  readonly onLootPicked: (ingredientId: string, quantity: number) => void;
  readonly onEnemyDefeated: (
    enemyDefId: string,
    meta?: {
      readonly enemyId?: string;
      readonly isElite: boolean;
      readonly isBoss?: boolean;
      readonly bossId?: BossId;
      readonly x: number;
      readonly y: number;
    },
  ) => void;
  readonly onTryConsumeShield?: () => boolean;
  readonly onPlayerDamaged?: (
    amount: number,
    remainingHp: number,
    source?: 'enemy' | 'projectile' | 'trap' | 'boss',
  ) => void;
  readonly onChestOpened: (chest: DungeonChestEntity) => void;
  readonly onCurioOpened?: (curio: DungeonCurioEntity) => void;
  readonly onSpiceBagCollected?: (quantity: number) => void;
  readonly onEmberCharcoalCollected?: (quantity: number) => void;
  readonly onScrollCollected: (recipeId: string) => void;
  readonly onSpawnerEmitChild: (parent: EnemyEntity) => void;
  readonly onSignatureTriggered: (skillId: SignatureSkillId) => void;
  readonly onWokFeverTriggered?: (durationSec: number) => void;
  readonly onPlaySfx: (kind: SfxKind, worldX?: number, options?: PlaySfxOptions) => void;
  readonly onHitStop: (durationSec: number) => void;
  readonly onCameraShake: (intensity: number, durationSec: number) => void;
  readonly onDirectionalKick?: (dx: number, dy: number, magnitudePx: number) => void;
  readonly onSlashTrail?: (options: {
    x: number;
    y: number;
    aimAngleRad: number;
    arcRad: number;
    range: number;
    color?: string;
    shape?: 'cone' | 'corridor' | 'circle';
    corridorHalfWidth?: number;
    isCrit?: boolean;
  }) => void;
  readonly onDecal?: (options: {
    x: number;
    y: number;
    radius: number;
    color: string;
    kind: 'splat' | 'scorch' | 'crack' | 'sugar';
  }) => void;
  readonly onShockwave?: (options: {
    x: number;
    y: number;
    radius: number;
    color: string;
    durationSec?: number;
  }) => void;
  readonly onTrapPushPlayer?: (dx: number, dy: number) => void;
  readonly onParticles?: (options: {
    x: number;
    y: number;
    color: string;
    count?: number;
    speed?: number;
    size?: number;
    lifeSec?: number;
    shape?: 'circle' | 'spark' | 'crumb' | 'ring' | 'steam' | 'confetti';
  }) => void;
  readonly onFloatingText: (
    x: number,
    y: number,
    text: string,
    color: string,
    meta?: {
      isCrit?: boolean;
      isPlayerDamage?: boolean;
      durationSec?: number;
      scale?: number;
      targetKey?: string;
      numericValue?: number;
      prefix?: string;
      iconUrl?: string;
    },
  ) => void;
}

export interface CombatStepResult {
  readonly changed: boolean;
  readonly playerDefeated: boolean;
  readonly openedBigChest: boolean;
  readonly enteredDescentPortal: boolean;
}

export interface RogueliteCombatContext {
  readonly combatStyle: RogueliteCombatStyle;
  readonly rogueliteWeaponId?: RogueliteWeaponId;
  readonly weaponDamageMult?: number;
  readonly weaponAttackSpeedMult?: number;
  readonly weaponSfxPitchMult?: number;
  readonly stageIndex: number;
  readonly damageTakenMult: number;
  readonly dodgePct: number;
  readonly lifestealPct: number;
  readonly enemyBulletSpeedMult: number;
  /** Wave enemy damage multiplier used to scale mainline-fixed trap & projectile hazards. */
  readonly enemyDamageMult: number;
  readonly activeEffects: ReadonlySet<string>;
  /** Owned stack count for stack-scaling `burn_on_crit` (Blazing Chili Oil Jar). */
  readonly burnOnCritStacks?: number;
  readonly difficultyConfigOverride?: DungeonDifficultyConfig;
  readonly onRangedPrimaryFired?: (
    player: Readonly<PlayerSpatialState>,
    weaponId: RogueliteWeaponId,
    baseDamage: number,
    critChance: number,
    critMult: number,
    effectiveRange: number,
  ) => void;
  readonly onRangedPrimaryHit?: (enemy: EnemyEntity, damage: number, isCrit: boolean) => void;
  readonly onCritHit?: (enemy: EnemyEntity, damage: number) => void;
  readonly onMythicCritStarburst?: (enemy: EnemyEntity, damage: number) => void;
  readonly onDamageDealt?: (category: DamageSourceCategory, dealtDamage: number) => void;
  readonly onLifestealHeal?: (rawHealAmount: number) => void;
  readonly onEnemyKilledSpawnDrop: (enemy: EnemyEntity, rng: () => number) => void;
  readonly onRogueliteLootPicked: (gold: number, xp: number, x: number, y: number) => void;
  readonly onBulletClearedBySpatula?: (x: number, y: number) => void;
  readonly onBulletReflectedBySlash?: (
    proj: EnemyProjectileEntity,
    aimAngleRad: number,
    bulletIndexInSwing?: number,
  ) => void;
  readonly onSpatulaPancakeFired?: (player: Readonly<PlayerSpatialState>, damage: number) => void;
  readonly onPlayerDodged?: () => void;
  readonly onObserveEnemyProjectiles?: (projectiles: readonly EnemyProjectileEntity[]) => void;
  readonly onPlayerDodgedOrHitShockwave?: (
    player: Readonly<PlayerSpatialState>,
    wasDodge: boolean,
  ) => void;
  readonly onTryAbsorbShieldHp?: (incomingAmount: number) => number;
  readonly onTryFatalRevive?: (player: Readonly<PlayerSpatialState>) => boolean;
  readonly onTryMythicPhoenixAegis?: (
    player: Readonly<PlayerSpatialState>,
    clearedBulletCount: number,
  ) => boolean;
}

/**
 * Full CombatSystem:
 * - Sweeping cone attacks with optional Compact Cone conversion (210° cap -> bonus damage & reach)
 * - 64px SpatialHash grid for O(n) enemy separation & fast neighbor lookups
 * - All Enemy AI archetypes (wander, stationary_spawner, snapper, ranged_spitter, charger)
 * - All 4 Biome Traps & 4 Signature Skills (passive Chain Lightning, bouncing Rolling Pin, Hammer, Spatulas)
 * - Destructible Layer 4 Big Chest with biome-scaled HP & auto-loot vacuum on layer transition
 */
export class CombatSystem implements IGameSystem {
  readonly name = 'CombatSystem';

  readonly playerHealth: HealthComponent = {
    current: PLAYER_BASE_STATS.maxHp,
    max: PLAYER_BASE_STATS.maxHp,
    invulnerableTimerSec: 0,
    damageInvulnerableTimerSec: 0,
    hitFlashTimerSec: 0,
  };

  readonly playerCombat: CombatComponent = {
    damage: PLAYER_BASE_STATS.baseDamage,
    attackCooldownSec: PLAYER_BASE_STATS.attackCooldownSec,
    cooldownRemainingSec: 0,
    attackArcDeg: PLAYER_BASE_STATS.attackArcDeg,
    attackRange: PLAYER_BASE_STATS.attackRange,
    aimAngleRad: -Math.PI / 2,
  };

  /** Signature skill base damage (excludes basic-attack-only bonuses: Weapon Mastery, Trophy sets, weapon.damageMult, compactCone, slash blessings). */
  private playerSignatureBaseDamage: number = PLAYER_BASE_STATS.baseDamage;

  /** Canonical WYSIWYG hitbox geometry shared 1:1 with WeaponVfxRenderer ground indicator. */
  playerHitGeometry: WeaponHitGeometry = resolveWeaponHitGeometry({
    weapon: getWeaponDef(DEFAULT_WEAPON_ID),
    effectiveArcDeg: PLAYER_BASE_STATS.attackArcDeg,
    effectiveRange: PLAYER_BASE_STATS.attackRange,
    investedArcDeg: PLAYER_BASE_STATS.attackArcDeg,
  });

  readonly enemies: EnemyEntity[] = [];
  readonly enemyProjectiles: EnemyProjectileEntity[] = [];
  readonly traps: ActiveTrapEntity[] = [];
  readonly lootDrops: LootDropEntity[] = [];
  readonly slashEffects: SlashArcEffect[] = [];
  readonly chests: DungeonChestEntity[] = [];
  readonly curios: DungeonCurioEntity[] = [];
  readonly scrolls: RecipeScrollEntity[] = [];
  readonly seasoningBags: SeasoningBagPickupEntity[] = [];
  readonly emberCharcoalDrops: EmberCharcoalPickupEntity[] = [];
  private readonly signatureSkills = new SignatureSkillSystem();
  readonly rollingPins: RollingPinProjectile[] = this.signatureSkills.rollingPins;
  readonly lightningBolts: LightningBoltVisual[] = this.signatureSkills.lightningBolts;
  readonly thrownHammers: ThrownHammerProjectile[] = this.signatureSkills.thrownHammers;
  readonly hammerSlams: HammerSlamVisual[] = this.signatureSkills.hammerSlams;
  descentPortal: LayerPortalEntity | null = null;

  private eventBus: EventBus | null = null;
  private entitySeq = 0;
  private hitFlashEnabled = true;
  private locale: Locale = 'zh';
  private readonly enemyGrid = new SpatialHash<EnemyEntity>(64);

  private activeBlessings: AggregatedBlessingModifiers = NEUTRAL_BLESSING_MODIFIERS;
  private difficulty: DungeonDifficulty = DEFAULT_DUNGEON_DIFFICULTY;
  private difficultyConfig: DungeonDifficultyConfig = getDifficultyConfig(
    DEFAULT_DUNGEON_DIFFICULTY,
  );
  private ingredientDropCarryFrac = 0;
  private skillBasicCritChance = 0;
  private skillBasicCritMult = 1;
  private skillEliteBossDamageMult = 1;
  private skillSpiceDropChanceBonus = 0;
  private skillEmberCharcoalDropBonus = 0;
  private equippedWeapon: WeaponDef = getWeaponDef(DEFAULT_WEAPON_ID);
  private meleeSwingCount = 0;
  private equippedWeaponKills = 0;
  private equippedWeaponRefined = false;

  // Wok Fever combo & burst runtime state (persists across layer transitions; resets per run)
  private comboCount = 0;
  private comboTimerSec = 0;
  private feverTimerSec = 0;
  private nextFeverThreshold = WOK_FEVER_FIRST_THRESHOLD;
  /** Brief sticky-honey puddle slow timer (Biome 7 boiling_wax_drop: -22% move speed, 0 dmg). */
  private playerTrapSlowTimerSec = 0;
  /** Room-level shared cooldown throttling hub trap burst scheduling (reset on room/layer change). */
  private readonly trapBurstState: TrapBurstRoomState = { trapBurstCooldownSec: 0 };

  // Pre-allocated mutable per-run damage breakdown accumulator (zero per-hit heap allocations)
  private readonly damageBreakdown = {
    basic: 0,
    signature: 0,
    blessing: 0,
    other: 0,
  };

  /** Optional Roguelite combat hook context (null in mainline mode — zero mainline overhead). */
  private rogueliteCtx: RogueliteCombatContext | null = null;
  private rogueliteLifestealCooldownSec = 0;
  private rogueliteSwingLifestealHeals = 0;
  private rogueliteSweepCanLifesteal = true;
  private rogueliteParryCooldownSec = 0;
  private rogueliteSpatulaClearCooldownSec = 0;
  private rogueliteShockwaveOnHitCooldownSec = 0;
  private rogueliteMythicStarburstCooldownSec = 0;

  init(eventBus: EventBus): void {
    this.eventBus = eventBus;
  }

  setRogueliteContext(ctx: RogueliteCombatContext | null): void {
    this.rogueliteCtx = ctx;
    this.difficultyConfig = ctx?.difficultyConfigOverride ?? getDifficultyConfig(this.difficulty);
    setActiveBossDifficulty(this.difficultyConfig);
  }

  getActiveDifficultyConfig(): DungeonDifficultyConfig {
    return this.difficultyConfig;
  }

  getRogueliteContext(): RogueliteCombatContext | null {
    return this.rogueliteCtx;
  }

  /** Spawns a magnetic Roguelite gold+XP pickup reusing existing ingredient icon visuals. */
  spawnRogueliteLootDrop(options: {
    readonly ingredientId: string;
    readonly x: number;
    readonly y: number;
    readonly gold: number;
    readonly xp: number;
    readonly rng?: () => number;
  }): LootDropEntity {
    const rng = options.rng ?? Math.random;
    const angle = rng() * Math.PI * 2;
    const popSpeed = 85 + rng() * 55;
    this.entitySeq += 1;
    const drop: LootDropEntity = {
      id: `rl_loot_${this.entitySeq}`,
      ingredientId: options.ingredientId,
      quantity: Math.max(1, Math.round(options.gold)),
      x: options.x,
      y: options.y,
      vx: Math.cos(angle) * popSpeed,
      vy: Math.sin(angle) * popSpeed,
      ageSec: 0,
      magnetized: false,
      rogueliteGold: Math.max(0, Math.round(options.gold)),
      rogueliteXp: Math.max(0, Math.round(options.xp)),
    };
    this.lootDrops.push(drop);
    return drop;
  }

  /** Routes Roguelite auto-module & summon damage through the unified enemy damage/death pipeline. */
  applyRogueliteDamageToEnemy(options: {
    readonly enemyIndex: number;
    readonly damage: number;
    readonly sourceX: number;
    readonly sourceY: number;
    readonly knockSpeed: number;
    readonly biomeId: BiomeId;
    readonly textColor?: string;
    readonly isSignature?: boolean;
    readonly isCrit?: boolean;
    readonly skipCritRoll?: boolean;
    readonly isRangedPrimary?: boolean;
    readonly damageCategory?: DamageSourceCategory;
    readonly suppressChainSplash?: boolean;
    readonly applyBurnSec?: number;
    readonly applyBurnDps?: number;
    readonly callbacks: CombatStepCallbacks;
    readonly rng?: () => number;
  }): { killed: boolean; enemy: EnemyEntity | null } {
    if (options.enemyIndex < 0 || options.enemyIndex >= this.enemies.length) {
      return { killed: false, enemy: null };
    }
    const target = this.enemies[options.enemyIndex]!;
    if (options.applyBurnSec && options.applyBurnSec > 0 && options.applyBurnDps) {
      target.burnTimerSec = Math.max(target.burnTimerSec ?? 0, options.applyBurnSec);
      target.burnDps = Math.max(target.burnDps ?? 0, options.applyBurnDps);
    }
    return this.damageEnemy({
      enemyIndex: options.enemyIndex,
      damage: options.damage,
      sourceX: options.sourceX,
      sourceY: options.sourceY,
      knockSpeed: options.knockSpeed,
      biomeId: options.biomeId,
      dropRateMult: 1,
      textColor: options.textColor ?? '#38bdf8',
      isSignature: options.isSignature ?? true,
      isCrit: options.isCrit ?? false,
      skipCritRoll: options.skipCritRoll ?? false,
      isRangedPrimary: options.isRangedPrimary ?? false,
      damageCategory: options.damageCategory ?? 'signature',
      suppressChainSplash: options.suppressChainSplash ?? false,
      callbacks: options.callbacks,
      rng: options.rng ?? Math.random,
    });
  }

  resetDamageBreakdown(): void {
    this.damageBreakdown.basic = 0;
    this.damageBreakdown.signature = 0;
    this.damageBreakdown.blessing = 0;
    this.damageBreakdown.other = 0;
  }

  getDamageBreakdown(): RunDamageBreakdown {
    const basic = Math.max(0, Math.round(this.damageBreakdown.basic));
    const signature = Math.max(0, Math.round(this.damageBreakdown.signature));
    const blessing = Math.max(0, Math.round(this.damageBreakdown.blessing));
    const other = Math.max(0, Math.round(this.damageBreakdown.other));
    return {
      basic,
      signature,
      blessing,
      other,
      total: basic + signature + blessing + other,
    };
  }

  update(_dtSec: number): void {
    // Driven via stepCombat() during active dungeon runs.
  }

  setHitFlashEnabled(enabled: boolean): void {
    this.hitFlashEnabled = enabled;
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
  }

  setActiveBlessings(blessings: AggregatedBlessingModifiers): void {
    this.activeBlessings = blessings;
  }

  setDifficulty(difficulty: DungeonDifficulty): void {
    this.difficulty = difficulty;
    this.difficultyConfig = getDifficultyConfig(difficulty);
    setActiveBossDifficulty(difficulty);
  }

  getDifficulty(): DungeonDifficulty {
    return this.difficulty;
  }

  setEquippedWeapon(
    weaponId: WeaponId,
    options?: { readonly kills?: number; readonly refined?: boolean },
  ): void {
    this.equippedWeapon = getWeaponDef(weaponId);
    this.equippedWeaponKills = Math.max(0, Math.floor(options?.kills ?? 0));
    this.equippedWeaponRefined = Boolean(options?.refined);
    if (this.comboCount === 0) {
      this.nextFeverThreshold = this.getFirstFeverThreshold();
    }
  }

  setEquippedWeaponProgress(kills: number, refined: boolean): void {
    this.equippedWeaponKills = Math.max(0, Math.floor(kills));
    this.equippedWeaponRefined = refined;
  }

  isEquippedWeaponRefined(): boolean {
    return this.equippedWeaponRefined;
  }

  getEquippedWeapon(): WeaponDef {
    return this.equippedWeapon;
  }

  getFirstFeverThreshold(): number {
    return Math.max(
      5,
      WOK_FEVER_FIRST_THRESHOLD - (this.equippedWeapon.feverThresholdReduction ?? 0),
    );
  }

  getComboWindowSec(): number {
    return WOK_FEVER_COMBO_WINDOW_SEC + (this.equippedWeapon.comboWindowBonusSec ?? 0);
  }

  getComboCount(): number {
    return this.comboCount;
  }

  getFeverRemainingSec(): number {
    return this.feverTimerSec;
  }

  /** Returns 0.78 while stepping inside a Biome 7 lingering sticky honey puddle, else 1.0. */
  getPlayerTrapSpeedMult(): number {
    return this.playerTrapSlowTimerSec > 0 ? 0.78 : 1;
  }

  /** Ignites Wok Fever (+10% attack speed, +6% move speed) with fiery shockwave feedback. */
  triggerWokFever(
    durationSec: number = WOK_FEVER_DURATION_SEC,
    originX?: number,
    originY?: number,
    callbacks?: Pick<
      CombatStepCallbacks,
      'onPlaySfx' | 'onShockwave' | 'onParticles' | 'onFloatingText' | 'onWokFeverTriggered'
    >,
  ): void {
    this.feverTimerSec = Math.max(this.feverTimerSec, durationSec);
    callbacks?.onWokFeverTriggered?.(durationSec);
    if (callbacks && originX !== undefined && originY !== undefined) {
      callbacks.onPlaySfx('crit', originX);
      callbacks.onShockwave?.({
        x: originX,
        y: originY,
        radius: 95,
        color: '#f97316',
        durationSec: 0.34,
      });
      callbacks.onParticles?.({
        x: originX,
        y: originY,
        color: '#fb923c',
        count: 18,
        speed: 190,
        size: 5.5,
        lifeSec: 0.45,
        shape: 'spark',
      });
      callbacks.onFloatingText(originX, originY - 46, '🔥 猛火狂热！攻速+10% 移速+6%', '#fb923c', {
        isCrit: true,
      });
    }
  }

  private registerComboKill(
    increment: number,
    x: number,
    y: number,
    callbacks: CombatStepCallbacks,
  ): void {
    this.comboCount += Math.max(1, increment);
    this.comboTimerSec = this.getComboWindowSec();
    if (this.comboCount >= this.nextFeverThreshold) {
      while (this.comboCount >= this.nextFeverThreshold) {
        this.nextFeverThreshold += WOK_FEVER_STEP_THRESHOLD;
      }
      this.triggerWokFever(WOK_FEVER_DURATION_SEC, x, y, callbacks);
    }
  }

  healPlayerAmount(amount: number): number {
    if (amount <= 0) return 0;
    const prev = this.playerHealth.current;
    this.playerHealth.current = Math.min(this.playerHealth.max, prev + amount);
    return this.playerHealth.current - prev;
  }

  /** Auto-cracks any unopened Layer 4 Big Chest (anti-frustration protection on timeout after boss defeat). */
  forceOpenUnopenedBigChest(
    callbacks: Pick<
      CombatStepCallbacks,
      | 'onChestOpened'
      | 'onPlaySfx'
      | 'onCameraShake'
      | 'onParticles'
      | 'onFloatingText'
      | 'onSpiceBagCollected'
    >,
  ): boolean {
    const bigChest = this.chests.find((c) => c.isBigChest && !c.opened);
    if (!bigChest) return false;
    bigChest.hp = 0;
    return this.openChest(bigChest, callbacks as CombatStepCallbacks);
  }

  getAdrenalineRemainingSec(): number {
    return this.signatureSkills.getAdrenalineRemainingSec();
  }

  /** Grants brief invulnerability during layer transitions (matches Steam QoL patch). */
  grantTransitionInvulnerability(durationSec: number = LAYER_TRANSITION_IFRAMES_SEC): void {
    this.playerHealth.invulnerableTimerSec = Math.max(
      this.playerHealth.invulnerableTimerSec,
      Math.max(0, durationSec),
    );
    this.playerHealth.damageInvulnerableTimerSec = 0;
    this.playerHealth.hitFlashTimerSec = 0;
  }

  syncPlayerStats(
    stats: ComputedStats,
    damageDebugMult: number = 1,
    compactCone: boolean = false,
    layerDamageMult: number = 1,
    blessings: AggregatedBlessingModifiers = this.activeBlessings,
  ): void {
    this.activeBlessings = blessings;
    this.skillBasicCritChance = stats.basicCritChance;
    this.skillBasicCritMult = stats.basicCritMult;
    this.skillEliteBossDamageMult = stats.eliteBossDamageMult;
    this.skillSpiceDropChanceBonus = stats.spiceDropChanceBonus;
    this.skillEmberCharcoalDropBonus = stats.emberCharcoalDropBonusChance;
    const prevMax = this.playerHealth.max;
    this.playerHealth.max = stats.maxHp;
    if (stats.maxHp > prevMax) {
      this.playerHealth.current = Math.min(
        stats.maxHp,
        this.playerHealth.current + (stats.maxHp - prevMax),
      );
    } else if (this.playerHealth.current > stats.maxHp) {
      this.playerHealth.current = stats.maxHp;
    }

    const activeMastery = getWeaponActiveMasteryBonus(
      this.equippedWeapon.id,
      this.equippedWeaponKills,
    );
    const rl = this.rogueliteCtx;
    let effectiveWeapon = this.equippedWeapon;
    if (rl !== null) {
      const rlDef = getRogueliteWeaponDef(rl.rogueliteWeaponId ?? this.equippedWeapon.id);
      effectiveWeapon = {
        ...this.equippedWeapon,
        damageMult: rl.weaponDamageMult ?? rlDef.damageMult,
        attackSpeedMult: rl.weaponAttackSpeedMult ?? rlDef.attackSpeedMult,
        rangeDeltaPx: rlDef.rangeDeltaPx,
        arcDeltaDeg: rlDef.arcDeltaDeg,
        forceFullCircle: rlDef.forceFullCircle,
        knockbackMult: rlDef.knockbackMult,
      };
    }
    const effective = computeEffectivePlayerCombatStats({
      stats,
      weapon: effectiveWeapon,
      blessings,
      layerDamageMult,
      compactCone,
      damageDebugMult,
      weaponActiveMasteryDamagePct: activeMastery.damageBonusPct,
      weaponActiveMasteryRangePx: activeMastery.rangeBonusPx,
      weaponActiveMasteryArcDeg: activeMastery.arcBonusDeg,
      isWeaponRefined: this.equippedWeaponRefined,
    });
    this.playerCombat.damage = effective.damage;
    this.playerSignatureBaseDamage = effective.signatureDamage;
    this.playerCombat.attackCooldownSec = effective.attackCooldownSec;
    this.playerCombat.attackArcDeg = effective.attackArcDeg;
    this.playerCombat.attackRange = effective.attackRange;
    this.playerHitGeometry = effective.hitGeometry;
  }

  getPlayerSignatureBaseDamage(): number {
    return this.playerSignatureBaseDamage;
  }

  private isRogueliteLootDrop(drop: Readonly<LootDropEntity>): boolean {
    return drop.rogueliteGold !== undefined || drop.rogueliteXp !== undefined;
  }

  private clearBossProjectiles(): void {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i -= 1) {
      if (this.enemyProjectiles[i]?.isBossProjectile) {
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  /**
   * Collects every unpicked loot drop currently on the floor into inventory.
   * Called before layer transition or run settlement so zero ingredients are lost.
   */
  collectAllRemainingLoot(onLootPicked: (ingredientId: string, quantity: number) => void): number {
    let collectedCount = 0;
    for (let i = 0; i < this.lootDrops.length; i += 1) {
      const drop = this.lootDrops[i]!;
      if (this.isRogueliteLootDrop(drop)) {
        if (this.rogueliteCtx) {
          const gold = drop.rogueliteGold ?? 0;
          const xp = drop.rogueliteXp ?? 0;
          this.rogueliteCtx.onRogueliteLootPicked(gold, xp, drop.x, drop.y);
          collectedCount += drop.quantity;
        }
        continue;
      }
      onLootPicked(drop.ingredientId, drop.quantity);
      collectedCount += drop.quantity;
    }
    this.lootDrops.length = 0;
    return collectedCount;
  }

  /**
   * Collects every unpicked Seasoning Bag currently on the floor.
   */
  collectAllRemainingSpiceBags(onSpiceBagCollected: (quantity: number) => void): number {
    let collectedCount = 0;
    for (let i = 0; i < this.seasoningBags.length; i += 1) {
      const bag = this.seasoningBags[i]!;
      if (bag.collected || bag.quantity <= 0) continue;
      bag.collected = true;
      onSpiceBagCollected(bag.quantity);
      collectedCount += bag.quantity;
    }
    this.seasoningBags.length = 0;
    return collectedCount;
  }

  /**
   * Collects every unpicked Ember Charcoal pickup currently on the floor.
   */
  collectAllRemainingEmberCharcoal(onEmberCharcoalCollected: (quantity: number) => void): number {
    let collectedCount = 0;
    for (let i = 0; i < this.emberCharcoalDrops.length; i += 1) {
      const drop = this.emberCharcoalDrops[i]!;
      if (drop.collected || drop.quantity <= 0) continue;
      drop.collected = true;
      onEmberCharcoalCollected(drop.quantity);
      collectedCount += drop.quantity;
    }
    this.emberCharcoalDrops.length = 0;
    return collectedCount;
  }

  /**
   * Collects every unpicked Recipe Scroll currently on the floor.
   */
  collectAllRemainingScrolls(onScrollCollected: (recipeId: string) => void): number {
    let collectedCount = 0;
    for (let i = 0; i < this.scrolls.length; i += 1) {
      const scroll = this.scrolls[i]!;
      if (scroll.collected) continue;
      scroll.collected = true;
      onScrollCollected(scroll.recipeId);
      collectedCount += 1;
    }
    this.scrolls.length = 0;
    return collectedCount;
  }

  /**
   * Finds the aim angle toward the nearest active enemy (or unbroken destructible chest)
   * within `maxRange`, powering optional smart auto-aim.
   */
  findNearestTargetAngle(originX: number, originY: number, maxRange: number): number | null {
    let bestDistSq = maxRange * maxRange;
    let bestX = 0;
    let bestY = 0;
    let found = false;

    for (let i = 0; i < this.enemies.length; i += 1) {
      const e = this.enemies[i]!;
      const dx = e.x - originX;
      const dy = e.y - originY;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = e.x;
        bestY = e.y;
        found = true;
      }
    }

    // Also auto-aim unopened destructible chests (Big Chest at full range; regular chests within reach)
    const regularChestMaxRange = Math.min(maxRange, this.playerCombat.attackRange + 38);
    for (let i = 0; i < this.chests.length; i += 1) {
      const c = this.chests[i]!;
      if (c.opened) continue;
      const dx = c.x - originX;
      const dy = c.y - originY;
      const dSq = dx * dx + dy * dy;
      const limitSq = c.isBigChest
        ? bestDistSq
        : Math.min(bestDistSq, regularChestMaxRange * regularChestMaxRange);
      if (dSq < limitSq) {
        bestDistSq = dSq;
        bestX = c.x;
        bestY = c.y;
        found = true;
      }
    }

    const curioLimitSq = regularChestMaxRange * regularChestMaxRange;
    for (let i = 0; i < this.curios.length; i += 1) {
      const curio = this.curios[i]!;
      if (curio.opened) continue;
      const dx = curio.x - originX;
      const dy = curio.y - originY;
      const dSq = dx * dx + dy * dy;
      if (dSq < Math.min(bestDistSq, curioLimitSq)) {
        bestDistSq = dSq;
        bestX = curio.x;
        bestY = curio.y;
        found = true;
      }
    }

    if (!found) {
      return null;
    }
    return Math.atan2(bestY - originY, bestX - originX);
  }

  clearLayerEntities(): void {
    this.enemies.length = 0;
    this.enemyProjectiles.length = 0;
    this.traps.length = 0;
    this.lootDrops.length = 0;
    this.slashEffects.length = 0;
    this.chests.length = 0;
    this.curios.length = 0;
    this.scrolls.length = 0;
    this.seasoningBags.length = 0;
    this.emberCharcoalDrops.length = 0;
    this.signatureSkills.clearLayerEntities();
    this.enemyGrid.clear();
    this.descentPortal = null;
    this.playerTrapSlowTimerSec = 0;
    this.trapBurstState.trapBurstCooldownSec = 0;
    this.rogueliteLifestealCooldownSec = 0;
    this.rogueliteSwingLifestealHeals = 0;
    this.rogueliteSweepCanLifesteal = true;
    this.rogueliteParryCooldownSec = 0;
    this.rogueliteSpatulaClearCooldownSec = 0;
    this.rogueliteShockwaveOnHitCooldownSec = 0;
    this.rogueliteMythicStarburstCooldownSec = 0;
  }

  resetRun(): void {
    this.clearLayerEntities();
    this.activeBlessings = NEUTRAL_BLESSING_MODIFIERS;
    this.ingredientDropCarryFrac = 0;
    this.meleeSwingCount = 0;
    this.entitySeq = 0;
    this.signatureSkills.resetRun();
    this.comboCount = 0;
    this.comboTimerSec = 0;
    this.feverTimerSec = 0;
    this.nextFeverThreshold = this.getFirstFeverThreshold();
    this.resetDamageBreakdown();

    this.playerHealth.current = this.playerHealth.max;
    this.playerHealth.invulnerableTimerSec = 0;
    this.playerHealth.damageInvulnerableTimerSec = 0;
    this.playerHealth.hitFlashTimerSec = 0;
    this.playerCombat.cooldownRemainingSec = 0;
  }

  dispose(): void {
    this.resetRun();
    this.eventBus = null;
  }

  healPlayerFull(): void {
    this.playerHealth.current = this.playerHealth.max;
  }

  /** Resets all unlocked signature skill cooldown timers to 0 (used by Warm Soup Sanctuary). */
  resetSignatureCooldowns(): void {
    this.signatureSkills.resetCooldowns();
  }

  getSignatureCooldownRatios(
    unlocked: readonly SignatureSkillId[],
    signatureCooldownMult: number = 1,
    rollingTurboLevel: number = 0,
  ): Readonly<Record<SignatureSkillId, number>> {
    return this.signatureSkills.getCooldownRatios(
      unlocked,
      signatureCooldownMult,
      rollingTurboLevel,
    );
  }

  getOrbitingSpatulas(
    playerX: number,
    playerY: number,
    unlocked: readonly SignatureSkillId[],
    signatureMasteryLevel: number = 0,
    spatulaStormLevel: number = 0,
  ): readonly OrbitingSpatulaPos[] {
    return this.signatureSkills.getOrbitingSpatulas(
      playerX,
      playerY,
      unlocked,
      signatureMasteryLevel,
      spatulaStormLevel,
    );
  }

  clearAllEnemies(options: {
    biomeId: BiomeId;
    dropRateMult?: number;
    callbacks: Pick<CombatStepCallbacks, 'onEnemyDefeated' | 'onFloatingText'>;
    rng?: () => number;
  }): number {
    const { biomeId, dropRateMult = 1, callbacks, rng = Math.random } = options;
    const defeatedCount = this.enemies.length;
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      this.enemies.splice(i, 1);
      callbacks.onFloatingText(enemy.x, enemy.y - enemy.radius - 6, `${enemy.hp}`, '#fef08a');
      this.eventBus?.emit('enemy:killed', {
        enemyId: enemy.defId,
        biomeId,
        x: enemy.x,
        y: enemy.y,
      });
      if (enemy.isBoss) {
        this.spawnBossLootBurst(enemy, dropRateMult, rng);
      } else if (enemy.isElite) {
        this.spawnEliteLootBurst(enemy, dropRateMult, rng);
      } else {
        this.spawnGuaranteedDrop(enemy, dropRateMult, rng);
      }
      callbacks.onEnemyDefeated(enemy.defId, {
        enemyId: enemy.id,
        isElite: Boolean(enemy.isElite),
        isBoss: Boolean(enemy.isBoss),
        bossId: enemy.bossId,
        x: enemy.x,
        y: enemy.y,
      });
    }
    this.clearBossProjectiles();
    return defeatedCount;
  }

  stepCombat(options: {
    dtSec: number;
    layout: SceneLayout;
    player: Readonly<PlayerSpatialState>;
    stats: ComputedStats;
    attackRequested: boolean;
    biomeId: BiomeId;
    godMode: boolean;
    oneHitKill: boolean;
    dropRateMult: number;
    difficulty?: DungeonDifficulty;
    blessings?: AggregatedBlessingModifiers;
    victoryLootVacuum?: boolean;
    callbacks: CombatStepCallbacks;
    rng?: () => number;
  }): CombatStepResult {
    const rawDtSec = options.dtSec;
    if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
      return {
        changed: false,
        playerDefeated: false,
        openedBigChest: false,
        enteredDescentPortal: false,
      };
    }

    const totalDtSec = Math.min(rawDtSec, MAX_COMBAT_STEP_TOTAL_DT_SEC);
    if (totalDtSec <= MAX_FRAME_DELTA_SEC) {
      return this.stepCombatSingleTick(options, totalDtSec);
    }

    let changed = false;
    let playerDefeated = false;
    let openedBigChest = false;
    let enteredDescentPortal = false;
    let remaining = totalDtSec;
    let isFirst = true;
    while (remaining > 1e-9) {
      const subDt = Math.min(MAX_FRAME_DELTA_SEC, remaining);
      remaining -= subDt;
      const tickRes = this.stepCombatSingleTick(
        isFirst ? options : { ...options, attackRequested: false },
        subDt,
      );
      isFirst = false;
      if (tickRes.changed) changed = true;
      if (tickRes.playerDefeated) playerDefeated = true;
      if (tickRes.openedBigChest) openedBigChest = true;
      if (tickRes.enteredDescentPortal) enteredDescentPortal = true;
      if (playerDefeated || enteredDescentPortal) break;
    }

    return {
      changed,
      playerDefeated,
      openedBigChest,
      enteredDescentPortal,
    };
  }

  private stepCombatSingleTick(
    options: {
      dtSec: number;
      layout: SceneLayout;
      player: Readonly<PlayerSpatialState>;
      stats: ComputedStats;
      attackRequested: boolean;
      biomeId: BiomeId;
      godMode: boolean;
      oneHitKill: boolean;
      dropRateMult: number;
      difficulty?: DungeonDifficulty;
      blessings?: AggregatedBlessingModifiers;
      victoryLootVacuum?: boolean;
      callbacks: CombatStepCallbacks;
      rng?: () => number;
    },
    dtSec: number,
  ): CombatStepResult {
    const {
      layout,
      player,
      stats,
      attackRequested,
      biomeId,
      godMode,
      oneHitKill,
      dropRateMult,
      difficulty,
      blessings = this.activeBlessings,
      victoryLootVacuum = false,
      callbacks,
      rng = Math.random,
    } = options;

    if (difficulty !== undefined && difficulty !== this.difficulty) {
      this.setDifficulty(difficulty);
    }
    this.activeBlessings = blessings;
    let changed = false;
    let playerDefeated = false;
    this.playerCombat.aimAngleRad = player.aimAngleRad;

    const effectiveDropMult = Math.max(
      0.5,
      dropRateMult + stats.ingredientDropBonus + blessings.dropBonus,
    );
    const effectivePickupRadius = stats.pickupRadius + blessings.pickupRadiusBonusPx;
    const effectiveStatsForSig: ComputedStats =
      blessings.sigCdMult !== 1 || blessings.sigPowerMult !== 1
        ? {
            ...stats,
            signatureCooldownMult: Math.max(
              0.05,
              stats.signatureCooldownMult * blessings.sigCdMult,
            ),
            signaturePowerMult: stats.signaturePowerMult * blessings.sigPowerMult,
          }
        : stats;

    this.signatureSkills.tickTimers(dtSec);
    if (this.feverTimerSec > 0) {
      this.feverTimerSec = Math.max(0, this.feverTimerSec - dtSec);
    }
    if (this.comboTimerSec > 0) {
      this.comboTimerSec = Math.max(0, this.comboTimerSec - dtSec);
      if (this.comboTimerSec <= 0 && this.comboCount > 0) {
        this.comboCount = 0;
        this.nextFeverThreshold = this.getFirstFeverThreshold();
        changed = true;
      }
    }

    if (this.playerCombat.cooldownRemainingSec > 0) {
      const cdRate =
        (this.signatureSkills.getAdrenalineRemainingSec() > 0 ? 1.15 : 1) *
        (this.feverTimerSec > 0 ? 1 + WOK_FEVER_ATK_SPEED_BONUS : 1);
      this.playerCombat.cooldownRemainingSec = Math.max(
        0,
        this.playerCombat.cooldownRemainingSec - dtSec * cdRate,
      );
    }
    if (this.rogueliteLifestealCooldownSec > 0) {
      this.rogueliteLifestealCooldownSec = Math.max(0, this.rogueliteLifestealCooldownSec - dtSec);
    }
    if (this.rogueliteParryCooldownSec > 0) {
      this.rogueliteParryCooldownSec = Math.max(0, this.rogueliteParryCooldownSec - dtSec);
    }
    if (this.rogueliteSpatulaClearCooldownSec > 0) {
      this.rogueliteSpatulaClearCooldownSec = Math.max(
        0,
        this.rogueliteSpatulaClearCooldownSec - dtSec,
      );
    }
    if (this.rogueliteShockwaveOnHitCooldownSec > 0) {
      this.rogueliteShockwaveOnHitCooldownSec = Math.max(
        0,
        this.rogueliteShockwaveOnHitCooldownSec - dtSec,
      );
    }
    if (this.rogueliteMythicStarburstCooldownSec > 0) {
      this.rogueliteMythicStarburstCooldownSec = Math.max(
        0,
        this.rogueliteMythicStarburstCooldownSec - dtSec,
      );
    }
    if (this.playerHealth.invulnerableTimerSec > 0) {
      this.playerHealth.invulnerableTimerSec = Math.max(
        0,
        this.playerHealth.invulnerableTimerSec - dtSec,
      );
    }
    if (this.playerHealth.damageInvulnerableTimerSec > 0) {
      this.playerHealth.damageInvulnerableTimerSec = Math.max(
        0,
        this.playerHealth.damageInvulnerableTimerSec - dtSec,
      );
    }
    if (this.playerHealth.hitFlashTimerSec > 0) {
      this.playerHealth.hitFlashTimerSec = Math.max(0, this.playerHealth.hitFlashTimerSec - dtSec);
    }

    // Decay transient visual effects
    for (let i = this.slashEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.slashEffects[i]!;
      fx.elapsedSec += dtSec;
      if (fx.elapsedSec >= fx.durationSec) this.slashEffects.splice(i, 1);
    }

    // 1) Player sweeping-cone attack (+ smash open chests + multi-kill sweep crit)
    let openedBigChest = false;
    if (attackRequested && this.playerCombat.cooldownRemainingSec <= 0) {
      if (
        this.executeSweepAttack(
          player,
          layout,
          biomeId,
          effectiveStatsForSig.unlockedSignatureSkills,
          effectiveStatsForSig.signaturePowerMult,
          oneHitKill,
          effectiveDropMult,
          callbacks,
          rng,
        )
      ) {
        openedBigChest = true;
      }
      changed = true;
    }

    // 2) Active & passive Signature Skills (mainline only; Roguelite uses RogueliteAutoModuleSystem)
    if (!this.rogueliteCtx) {
      const sigRes = this.updateSignatureSkills(
        dtSec,
        layout,
        player,
        biomeId,
        effectiveStatsForSig,
        oneHitKill,
        effectiveDropMult,
        callbacks,
        rng,
      );
      if (sigRes.changed) {
        changed = true;
      }
      if (sigRes.openedBigChest) {
        openedBigChest = true;
      }
    } else if (
      this.updateRogueliteEnemyBurnDot(dtSec, biomeId, effectiveDropMult, callbacks, rng)
    ) {
      changed = true;
    }

    const biomeOrder = BIOMES_BY_ID.get(biomeId)?.order ?? 1;

    // 3) Biome-specific environmental hazards (sewer_stream, venom_bulb, falling_rock, etc.)
    if (this.updateTraps(dtSec, layout, player, godMode, biomeOrder, callbacks, rng)) {
      playerDefeated = true;
      changed = true;
    }

    // 4) Enemy AI (peaceful wander/herd, spawner, snapping plant, ranged, charger, Layer 4 Boss + biome quirks)
    if (this.updateEnemies(dtSec, layout, player, godMode, biomeOrder, callbacks, rng)) {
      playerDefeated = true;
      changed = true;
    }

    // 4b) Optional read-only roguelite telemetry hook to observe newly spawned projectiles before step removal
    this.rogueliteCtx?.onObserveEnemyProjectiles?.(this.enemyProjectiles);

    // 5) Environmental & enemy projectiles
    if (this.updateEnemyProjectiles(dtSec, layout, player, godMode, callbacks)) {
      playerDefeated = true;
      changed = true;
    }

    // 6) Magnetized loot drops
    if (
      this.updateLootDrops(
        dtSec,
        layout,
        player,
        effectivePickupRadius,
        callbacks,
        victoryLootVacuum,
      )
    ) {
      changed = true;
    }

    // 7) Destructible dungeon chests (both regular & Layer 4 Big Chest must be broken by attacks/skills)
    for (const chest of this.chests) {
      if (chest.hitFlashTimerSec > 0) {
        chest.hitFlashTimerSec = Math.max(0, chest.hitFlashTimerSec - dtSec);
      }
    }

    // 7b) Independent collectible purple Seasoning Bags on the dungeon floor
    const pickupPopDecay = Math.exp(-6.5 * dtSec);
    for (let i = this.seasoningBags.length - 1; i >= 0; i -= 1) {
      const bag = this.seasoningBags[i]!;
      if (bag.collected) {
        this.seasoningBags.splice(i, 1);
        continue;
      }
      bag.ageSec += dtSec;
      const canPickUp = bag.ageSec >= (bag.pickupDelaySec ?? 0);
      if (!bag.magnetized && (bag.vx || bag.vy)) {
        bag.x += (bag.vx ?? 0) * dtSec;
        bag.y += (bag.vy ?? 0) * dtSec;
        bag.vx = (bag.vx ?? 0) * pickupPopDecay;
        bag.vy = (bag.vy ?? 0) * pickupPopDecay;
        if (Math.hypot(bag.vx, bag.vy) < 4) {
          bag.vx = 0;
          bag.vy = 0;
        }
        this.clampCircleInArena(bag, bag.radius, layout);
      }
      const dx = player.x - bag.x;
      const dy = player.y - bag.y;
      const dist = Math.hypot(dx, dy);
      if (
        canPickUp &&
        (dist <= Math.max(effectivePickupRadius, 92) ||
          (victoryLootVacuum && bag.ageSec >= LOOT_POP_SETTLE_SEC))
      ) {
        bag.magnetized = true;
      }
      if (bag.magnetized && dist > 1e-3) {
        const pullSpeed = victoryLootVacuum ? VICTORY_LOOT_VACUUM_SPEED : LOOT_MAGNET_SPEED;
        const pull = Math.min(dist, pullSpeed * dtSec);
        bag.x += (dx / dist) * pull;
        bag.y += (dy / dist) * pull;
      }
      const postDist = Math.hypot(player.x - bag.x, player.y - bag.y);
      if (canPickUp && postDist <= player.radius + bag.radius + 8) {
        bag.collected = true;
        this.seasoningBags.splice(i, 1);
        changed = true;
        callbacks.onSpiceBagCollected?.(bag.quantity);
        callbacks.onPlaySfx('pickup');
        callbacks.onParticles?.({
          x: bag.x,
          y: bag.y,
          color: '#c084fc',
          count: 14,
          speed: 150,
          size: 4.5,
          lifeSec: 0.42,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 18,
          `+${bag.quantity} 🌶️ 香料袋`,
          '#d8b4fe',
        );
      }
    }

    // 7c) Independent collectible Ember Charcoal pickups on the dungeon floor
    for (let i = this.emberCharcoalDrops.length - 1; i >= 0; i -= 1) {
      const drop = this.emberCharcoalDrops[i]!;
      if (drop.collected) {
        this.emberCharcoalDrops.splice(i, 1);
        continue;
      }
      drop.ageSec += dtSec;
      const canPickUp = drop.ageSec >= (drop.pickupDelaySec ?? 0);
      if (!drop.magnetized && (drop.vx || drop.vy)) {
        drop.x += (drop.vx ?? 0) * dtSec;
        drop.y += (drop.vy ?? 0) * dtSec;
        drop.vx = (drop.vx ?? 0) * pickupPopDecay;
        drop.vy = (drop.vy ?? 0) * pickupPopDecay;
        if (Math.hypot(drop.vx, drop.vy) < 4) {
          drop.vx = 0;
          drop.vy = 0;
        }
        this.clampCircleInArena(drop, drop.radius, layout);
      }
      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const dist = Math.hypot(dx, dy);
      if (
        canPickUp &&
        (dist <= Math.max(effectivePickupRadius, 92) ||
          (victoryLootVacuum && drop.ageSec >= LOOT_POP_SETTLE_SEC))
      ) {
        drop.magnetized = true;
      }
      if (drop.magnetized && dist > 1e-3) {
        const pullSpeed = victoryLootVacuum ? VICTORY_LOOT_VACUUM_SPEED : LOOT_MAGNET_SPEED;
        const pull = Math.min(dist, pullSpeed * dtSec);
        drop.x += (dx / dist) * pull;
        drop.y += (dy / dist) * pull;
      }
      const postDist = Math.hypot(player.x - drop.x, player.y - drop.y);
      if (canPickUp && postDist <= player.radius + drop.radius + 8) {
        drop.collected = true;
        this.emberCharcoalDrops.splice(i, 1);
        changed = true;
        callbacks.onEmberCharcoalCollected?.(drop.quantity);
        callbacks.onPlaySfx('pickup');
        callbacks.onParticles?.({
          x: drop.x,
          y: drop.y,
          color: '#fb923c',
          count: 14,
          speed: 150,
          size: 4.5,
          lifeSec: 0.42,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 18,
          `+${drop.quantity} 🔥 炽焰炭晶`,
          '#fdba74',
        );
      }
    }

    // 8) Recipe Scrolls
    for (let i = this.scrolls.length - 1; i >= 0; i -= 1) {
      const scroll = this.scrolls[i]!;
      if (scroll.collected) continue;
      if (victoryLootVacuum) {
        scroll.magnetized = true;
      }
      if (scroll.magnetized) {
        const dx = player.x - scroll.x;
        const dy = player.y - scroll.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1e-3) {
          const pull = Math.min(dist, VICTORY_LOOT_VACUUM_SPEED * dtSec);
          scroll.x += (dx / dist) * pull;
          scroll.y += (dy / dist) * pull;
        }
      }
      const dist = Math.hypot(player.x - scroll.x, player.y - scroll.y);
      if (dist <= player.radius + scroll.radius + 10) {
        scroll.collected = true;
        this.scrolls.splice(i, 1);
        changed = true;
        callbacks.onScrollCollected(scroll.recipeId);
        callbacks.onPlaySfx('chest');
        callbacks.onParticles?.({
          x: scroll.x,
          y: scroll.y,
          color: '#c4b5fd',
          count: 16,
          speed: 160,
          size: 5,
          lifeSec: 0.5,
          shape: 'spark',
        });
        const recipe = RECIPES_BY_ID.get(scroll.recipeId);
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 20,
          `📜 解锁 ${recipe?.nameZh ?? scroll.recipeId}!`,
          '#c4b5fd',
        );
      }
    }

    // 9) Layer Descent Portal with anti-accidental spawn grace + 0.45s stand-in-ring channel
    let enteredDescentPortal = false;
    if (this.descentPortal) {
      const portal = this.descentPortal;
      if (portal.spawnGraceSec > 0) {
        portal.spawnGraceSec = Math.max(0, portal.spawnGraceSec - dtSec);
      } else {
        const dist = Math.hypot(player.x - portal.x, player.y - portal.y);
        if (dist <= player.radius + portal.radius + 6) {
          portal.channelSec = Math.min(portal.channelRequiredSec, portal.channelSec + dtSec);
          if (portal.channelSec >= portal.channelRequiredSec) {
            enteredDescentPortal = true;
          }
          changed = true;
        } else if (portal.channelSec > 0) {
          portal.channelSec = Math.max(0, portal.channelSec - dtSec * 1.8);
          changed = true;
        }
      }
    }

    return {
      changed,
      playerDefeated,
      openedBigChest,
      enteredDescentPortal,
    };
  }

  /**
   * Applies attack/skill damage to any dungeon chest (both regular Green Gem chests
   * and Layer 4 Big Chests must be broken down to 0 HP, matching Steam Chef Knight).
   */
  private damageChest(
    chest: DungeonChestEntity,
    damage: number,
    oneHitKill: boolean,
    callbacks: CombatStepCallbacks,
  ): boolean {
    if (chest.opened) return false;
    if (oneHitKill) {
      chest.hp = 0;
      return this.openChest(chest, callbacks);
    }

    const applied = Math.max(1, Math.round(damage));
    chest.hp = Math.max(0, chest.hp - applied);
    if (this.hitFlashEnabled) {
      chest.hitFlashTimerSec = ENEMY_HIT_FLASH_SEC;
    }
    callbacks.onFloatingText(
      chest.x,
      chest.y - chest.radius - 12,
      `${applied}`,
      chest.isBigChest ? '#fde047' : '#86efac',
      { targetKey: chest.id, numericValue: applied, prefix: '' },
    );
    callbacks.onParticles?.({
      x: chest.x,
      y: chest.y,
      color: chest.isBigChest ? '#fde047' : '#4ade80',
      count: 6,
      speed: 130,
      size: 4,
      lifeSec: 0.25,
      shape: 'spark',
    });

    if (chest.hp <= 0) {
      return this.openChest(chest, callbacks);
    }
    callbacks.onPlaySfx('hit', chest.x);
    callbacks.onCameraShake(chest.isBigChest ? 2.4 : 1.5, 0.08);
    return false;
  }

  /** Spawns scattered purple Seasoning Bags onto the floor with outward pop velocity and brief settle delay. */
  spawnScatteredSpiceBags(
    originX: number,
    originY: number,
    count: number,
    rng: () => number = Math.random,
  ): void {
    const total = Math.max(0, Math.floor(count));
    if (total <= 0) return;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < total; i += 1) {
      this.entitySeq += 1;
      const angle = baseAngle + (Math.PI * 2 * i) / Math.max(1, total) + (rng() - 0.5) * 0.45;
      const speed = 240 + rng() * 95;
      this.seasoningBags.push({
        id: `spice_drop_${this.entitySeq}`,
        x: originX + Math.cos(angle) * 8,
        y: originY + Math.sin(angle) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 16,
        quantity: 1,
        ageSec: 0,
        pickupDelaySec: PICKUP_SCATTER_DELAY_SEC,
        magnetized: false,
        collected: false,
      });
    }
  }

  /** Spawns scattered Ember Charcoal crystals onto the floor with outward pop velocity and brief settle delay. */
  spawnScatteredEmberCharcoal(
    originX: number,
    originY: number,
    count: number,
    rng: () => number = Math.random,
  ): void {
    const total = Math.max(0, Math.floor(count));
    if (total <= 0) return;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < total; i += 1) {
      this.entitySeq += 1;
      const angle = baseAngle + (Math.PI * 2 * i) / Math.max(1, total) + (rng() - 0.5) * 0.45;
      const speed = 240 + rng() * 95;
      this.emberCharcoalDrops.push({
        id: `charcoal_${this.entitySeq}`,
        kind: 'ember_charcoal',
        x: originX + Math.cos(angle) * 8,
        y: originY + Math.sin(angle) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 16,
        quantity: 1,
        ageSec: 0,
        pickupDelaySec: PICKUP_SCATTER_DELAY_SEC,
        magnetized: false,
        collected: false,
      });
    }
  }

  private openChest(
    chest: DungeonChestEntity,
    callbacks: CombatStepCallbacks,
    rng: () => number = Math.random,
  ): boolean {
    if (chest.opened) return false;
    chest.opened = true;
    chest.hp = 0;
    if (chest.chestKind === 'ember_charcoal_chest') {
      const dropCount = Math.max(1, Math.floor(chest.emberCharcoalDrop ?? 1));
      this.spawnScatteredEmberCharcoal(chest.x, chest.y, dropCount, rng);
      callbacks.onChestOpened(chest);
      callbacks.onPlaySfx('chest', chest.x);
      callbacks.onShockwave?.({
        x: chest.x,
        y: chest.y,
        radius: 64,
        color: '#f97316',
        durationSec: 0.28,
      });
      callbacks.onDecal?.({
        x: chest.x,
        y: chest.y + chest.radius * 0.45,
        radius: 22,
        color: '#ea580c',
        kind: 'crack',
      });
      callbacks.onParticles?.({
        x: chest.x,
        y: chest.y,
        color: '#fb923c',
        count: 16,
        speed: 155,
        size: 4.8,
        lifeSec: 0.5,
        shape: 'spark',
      });
      callbacks.onFloatingText(
        chest.x,
        chest.y - chest.radius - 12,
        `🔥 掉落 ×${dropCount} 炽焰炭晶`,
        '#fdba74',
        { isCrit: true },
      );
      return false;
    }
    callbacks.onChestOpened(chest);
    callbacks.onPlaySfx('chest', chest.x);
    callbacks.onShockwave?.({
      x: chest.x,
      y: chest.y,
      radius: chest.isBigChest ? 96 : 56,
      color: chest.isBigChest ? '#fde047' : '#4ade80',
      durationSec: chest.isBigChest ? 0.36 : 0.24,
    });
    callbacks.onDecal?.({
      x: chest.x,
      y: chest.y + chest.radius * 0.45,
      radius: chest.isBigChest ? 34 : 20,
      color: chest.isBigChest ? '#f59e0b' : '#22c55e',
      kind: 'crack',
    });
    callbacks.onParticles?.({
      x: chest.x,
      y: chest.y,
      color: chest.isBigChest ? '#fde047' : '#4ade80',
      count: chest.isBigChest ? 24 : 12,
      speed: chest.isBigChest ? 210 : 140,
      size: chest.isBigChest ? 6 : 4.5,
      lifeSec: 0.55,
      shape: chest.isBigChest ? 'confetti' : 'spark',
    });
    this.eventBus?.emit('chest:opened', {
      greenGems: chest.greenGems,
      isBigChest: chest.isBigChest,
    });
    callbacks.onFloatingText(
      chest.x,
      chest.y - chest.radius - 10,
      chest.isBigChest ? `👑 大宝箱 +${chest.greenGems}` : `+${chest.greenGems}`,
      '#4ade80',
      { isCrit: chest.isBigChest, iconUrl: getCurrencySpriteUrl('greenGems') },
    );
    if (chest.isBigChest) {
      this.spawnScatteredSpiceBags(chest.x, chest.y, 1, rng);
      callbacks.onFloatingText(chest.x, chest.y - chest.radius - 30, '🌶️ 掉落香料袋', '#d8b4fe');
    }
    return chest.isBigChest;
  }

  private spawnBiomeRandomIngredients(
    originX: number,
    originY: number,
    biomeId: BiomeId,
    count: number,
    rng: () => number,
  ): void {
    const pool = INGREDIENTS.filter((ing) => ing.biomeId === biomeId);
    const list = pool.length > 0 ? pool : INGREDIENTS;
    for (let i = 0; i < count; i += 1) {
      const chosen = list[Math.floor(rng() * list.length)] ?? list[0];
      if (!chosen) continue;
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (rng() - 0.5) * 0.45;
      const speed = 135 + rng() * 65;
      this.entitySeq += 1;
      this.lootDrops.push({
        id: `curio_loot_${this.entitySeq}`,
        ingredientId: chosen.id,
        quantity: this.scaleIngredientDropQuantity(1),
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        ageSec: 0,
        magnetized: false,
      });
    }
  }

  /** Smashes a 1-HP Dungeon Curio in a single slash and immediately resolves its themed reward. */
  smashCurio(
    curio: DungeonCurioEntity,
    biomeId: BiomeId,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number = Math.random,
    playerPos?: { readonly x: number; readonly y: number; readonly radius?: number },
    layout?: SceneLayout,
  ): boolean {
    if (curio.opened) return false;
    curio.opened = true;
    curio.hp = 0;

    switch (curio.kind) {
      case 'ingredient_pot': {
        this.spawnBiomeRandomIngredients(curio.x, curio.y, biomeId, 4, rng);
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 76,
          color: '#fbbf24',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#fde047',
          count: 18,
          speed: 175,
          size: 5,
          lifeSec: 0.48,
          shape: 'confetti',
        });
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 14,
          '🏺 +4 本区食材！',
          '#fde047',
          { isCrit: true },
        );
        break;
      }
      case 'time_hourglass': {
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 82,
          color: '#38bdf8',
          durationSec: 0.32,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#7dd3fc',
          count: 16,
          speed: 165,
          size: 5,
          lifeSec: 0.48,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 14,
          '⏳ +5s 倒计时！',
          '#7dd3fc',
          { isCrit: true },
        );
        break;
      }
      case 'spice_barrel': {
        this.spawnScatteredSpiceBags(curio.x, curio.y, 2, rng);
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 76,
          color: '#c084fc',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#d8b4fe',
          count: 18,
          speed: 170,
          size: 5,
          lifeSec: 0.48,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 14,
          '🌶️ 掉落 ×2 香料袋！',
          '#d8b4fe',
          {
            isCrit: true,
          },
        );
        break;
      }
      case 'charcoal_kiln': {
        const dropCount = EMBER_CHARCOAL_CONFIG.curioDrop;
        this.spawnScatteredEmberCharcoal(curio.x, curio.y, dropCount, rng);
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 78,
          color: '#f97316',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#fb923c',
          count: 20,
          speed: 175,
          size: 5.2,
          lifeSec: 0.5,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 14,
          `🔥 掉落 ×${dropCount} 炽焰炭晶！`,
          '#fdba74',
          { isCrit: true },
        );
        break;
      }
      case 'healing_soup_pot': {
        const healed = this.healPlayerAmount(HP_PER_CHEF_HAT);
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 78,
          color: healed > 0 ? '#4ade80' : '#fbbf24',
          durationSec: 0.3,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: healed > 0 ? '#86efac' : '#fde047',
          count: 16,
          speed: 160,
          size: 5,
          lifeSec: 0.45,
          shape: 'spark',
        });
        if (healed > 0) {
          callbacks.onFloatingText(
            curio.x,
            curio.y - curio.radius - 14,
            '🍲 回复 +1 生命！',
            '#86efac',
            { isCrit: true },
          );
        } else {
          this.spawnBiomeRandomIngredients(curio.x, curio.y, biomeId, 3, rng);
          callbacks.onFloatingText(
            curio.x,
            curio.y - curio.radius - 14,
            '🍲 满血转 +3 食材！',
            '#fde047',
            { isCrit: true },
          );
        }
        break;
      }
      case 'magnet_brazier': {
        const lootPicked = this.collectAllRemainingLoot(callbacks.onLootPicked);
        let spicePicked = 0;
        for (const bag of this.seasoningBags) {
          if (!bag.collected) {
            bag.collected = true;
            spicePicked += bag.quantity;
            callbacks.onSpiceBagCollected?.(bag.quantity);
          }
        }
        for (const drop of this.emberCharcoalDrops) {
          if (!drop.collected) {
            drop.collected = true;
            spicePicked += drop.quantity;
            callbacks.onEmberCharcoalCollected?.(drop.quantity);
          }
        }
        // Smoothly pull all living enemies in the room toward the player over 0.36s.
        // Peaceful (0 contactDamage) monsters are pulled right onto/around the chef for satisfying cleaves.
        const targetX = playerPos?.x ?? curio.x;
        const targetY = playerPos?.y ?? curio.y;
        const playerRadius = playerPos?.radius ?? 20;
        const minX = layout ? (layout.walkableMinX ?? layout.wallThickness) : -Infinity;
        const maxX = layout
          ? (layout.walkableMaxX ?? layout.width - layout.wallThickness)
          : Infinity;
        const minY = layout ? (layout.walkableMinY ?? layout.wallThickness) : -Infinity;
        const maxY = layout
          ? (layout.walkableMaxY ?? layout.height - layout.wallThickness)
          : Infinity;
        const pullDurationSec = 0.36;
        let pulledCount = 0;
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0) continue;
          const dx = targetX - enemy.x;
          const dy = targetY - enemy.y;
          const dist = Math.hypot(dx, dy);
          const stopDist =
            enemy.contactDamage > 0
              ? Math.max(62, playerRadius + enemy.radius + 18)
              : Math.max(22, playerRadius + enemy.radius * 0.35);
          if (dist <= stopDist) continue;
          const maxPull = enemy.isBoss ? 110 : 240;
          const pullDist = Math.min(maxPull, dist - stopDist);
          if (pullDist <= 1) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const destX = Math.max(
            minX + enemy.radius,
            Math.min(maxX - enemy.radius, enemy.x + nx * pullDist),
          );
          const destY = Math.max(
            minY + enemy.radius,
            Math.min(maxY - enemy.radius, enemy.y + ny * pullDist),
          );
          enemy.magnetPullStartX = enemy.x;
          enemy.magnetPullStartY = enemy.y;
          enemy.magnetPullTargetX = destX;
          enemy.magnetPullTargetY = destY;
          enemy.magnetPullDurationSec = pullDurationSec;
          enemy.magnetPullTimerSec = pullDurationSec;
          pulledCount += 1;
          callbacks.onParticles?.({
            x: enemy.x,
            y: enemy.y,
            color: '#5eead4',
            count: 6,
            speed: 105,
            size: 3.6,
            lifeSec: 0.34,
            shape: 'spark',
          });
        }
        callbacks.onPlaySfx('chest', curio.x);
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: 190,
          color: '#2dd4bf',
          durationSec: 0.42,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#5eead4',
          count: 20,
          speed: 195,
          size: 5,
          lifeSec: 0.5,
          shape: 'spark',
        });
        const totalLoot = lootPicked + spicePicked;
        const summary =
          totalLoot > 0 && pulledCount > 0
            ? `🧲 磁力聚怪 + 吸取 +${totalLoot}！`
            : totalLoot > 0
              ? `🧲 全图吸取 +${totalLoot}！`
              : pulledCount > 0
                ? `🧲 磁力聚怪 ×${pulledCount}！`
                : '🧲 磁力吸尘波！';
        callbacks.onFloatingText(curio.x, curio.y - curio.radius - 14, summary, '#5eead4', {
          isCrit: true,
        });
        break;
      }
      case 'chili_jar': {
        const blastRadius = 170;
        const blastDmg = Math.max(1, Math.round(this.playerCombat.damage * 2.5));
        callbacks.onPlaySfx('crit', curio.x);
        callbacks.onCameraShake(4.2, 0.18);
        callbacks.onDecal?.({
          x: curio.x,
          y: curio.y + 6,
          radius: 56,
          color: '#ef4444',
          kind: 'scorch',
        });
        callbacks.onShockwave?.({
          x: curio.x,
          y: curio.y,
          radius: blastRadius,
          color: '#f97316',
          durationSec: 0.36,
        });
        callbacks.onParticles?.({
          x: curio.x,
          y: curio.y,
          color: '#fb923c',
          count: 26,
          speed: 230,
          size: 6,
          lifeSec: 0.52,
          shape: 'spark',
        });
        for (let idx = this.enemies.length - 1; idx >= 0; idx -= 1) {
          const enemy = this.enemies[idx]!;
          if (Math.hypot(enemy.x - curio.x, enemy.y - curio.y) <= blastRadius + enemy.radius) {
            this.damageEnemy({
              enemyIndex: idx,
              damage: blastDmg,
              sourceX: curio.x,
              sourceY: curio.y,
              knockSpeed: 240,
              biomeId,
              dropRateMult,
              textColor: '#fb923c',
              isCrit: true,
              damageCategory: 'other',
              suppressChainSplash: true,
              callbacks,
              rng,
            });
          }
        }
        this.triggerWokFever(WOK_FEVER_DURATION_SEC, curio.x, curio.y, callbacks);
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 18,
          '🔥 辣椒爆破·猛火狂热！',
          '#fb923c',
          { isCrit: true },
        );
        break;
      }
    }

    callbacks.onCameraShake(2.2, 0.1);
    callbacks.onCurioOpened?.(curio);
    return true;
  }

  private updateRogueliteEnemyBurnDot(
    dtSec: number,
    biomeId: BiomeId,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    let changed = false;
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (!enemy?.burnTimerSec || enemy.burnTimerSec <= 0 || !enemy.burnDps) continue;
      enemy.burnTimerSec = Math.max(0, enemy.burnTimerSec - dtSec);
      const raw = (enemy.burnTickCarry ?? 0) + enemy.burnDps * dtSec;
      const tickDmg = Math.floor(raw);
      enemy.burnTickCarry = raw - tickDmg;
      if (tickDmg > 0) {
        this.damageEnemy({
          enemyIndex: i,
          damage: tickDmg,
          sourceX: enemy.x,
          sourceY: enemy.y,
          knockSpeed: 0,
          biomeId,
          dropRateMult,
          textColor: '#fb923c',
          isSignature: true,
          damageCategory: 'other',
          suppressChainSplash: true,
          callbacks,
          rng,
        });
        changed = true;
      }
    }
    return changed;
  }

  damagePlayer(
    amount: number,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: Pick<
      CombatStepCallbacks,
      | 'onTryConsumeShield'
      | 'onPlayerDamaged'
      | 'onPlaySfx'
      | 'onHitStop'
      | 'onCameraShake'
      | 'onShockwave'
      | 'onParticles'
      | 'onFloatingText'
    >,
    source: 'enemy' | 'projectile' | 'trap' = 'enemy',
    isBossSource = false,
  ): boolean {
    if (amount <= 0 || godMode || this.playerHealth.invulnerableTimerSec > 0) {
      return false;
    }
    const rl = this.rogueliteCtx;
    let finalAmount = amount;
    const hitIframes = computeEffectiveHitIframes(
      BASE_PLAYER_HIT_IFRAMES_SEC + Math.max(0, this.activeBlessings.hitIframesBonusSec),
      this.difficultyConfig,
    );

    if (rl) {
      if (source === 'projectile' && isBossSource) {
        finalAmount = Math.max(
          ROGUELITE_BOSS_PROJECTILE_DAMAGE_MIN,
          Math.round(finalAmount * ROGUELITE_BOSS_PROJECTILE_DAMAGE_MULT * rl.enemyDamageMult),
        );
      } else if (source === 'trap') {
        finalAmount = Math.max(
          ROGUELITE_TRAP_DAMAGE_MIN,
          Math.round(finalAmount * ROGUELITE_TRAP_DAMAGE_BASE_MULT * rl.enemyDamageMult),
        );
      } else if (source === 'projectile') {
        finalAmount = Math.max(
          ROGUELITE_HAZARD_DAMAGE_MIN,
          Math.round(finalAmount * ROGUELITE_HAZARD_DAMAGE_BASE_MULT * rl.enemyDamageMult),
        );
      }
      if (source === 'trap' && rl.activeEffects.has('trap_damage_halved')) {
        finalAmount = Math.max(1, Math.round(finalAmount * 0.5));
      }
      if (rl.dodgePct > 0 && Math.random() < rl.dodgePct) {
        rl.onPlayerDodged?.();
        this.playerHealth.invulnerableTimerSec = Math.min(ROGUELITE_DODGE_IFRAMES_SEC, hitIframes);
        this.playerHealth.damageInvulnerableTimerSec = 0;
        callbacks.onPlaySfx('shield_block', player.x);
        callbacks.onFloatingText(player.x, player.y - player.radius - 16, '💨 闪避！', '#38bdf8', {
          durationSec: 0.75,
        });
        if (
          rl.activeEffects.has('shockwave_on_hit') &&
          this.rogueliteShockwaveOnHitCooldownSec <= 0
        ) {
          this.rogueliteShockwaveOnHitCooldownSec = ROGUELITE_SHOCKWAVE_ON_HIT_COOLDOWN_SEC;
          rl.onPlayerDodgedOrHitShockwave?.(player, true);
        }
        return false;
      }
      finalAmount = Math.max(1, Math.round(finalAmount * rl.damageTakenMult));
      if (rl.onTryAbsorbShieldHp) {
        finalAmount = rl.onTryAbsorbShieldHp(finalAmount);
        if (finalAmount <= 0) {
          this.playerHealth.invulnerableTimerSec = Math.min(
            ROGUELITE_SHIELD_ABSORB_IFRAMES_SEC,
            hitIframes,
          );
          this.playerHealth.damageInvulnerableTimerSec = 0;
          callbacks.onPlaySfx('shield_block', player.x);
          callbacks.onShockwave?.({
            x: player.x,
            y: player.y,
            radius: 48,
            color: '#38bdf8',
            durationSec: 0.25,
          });
          callbacks.onFloatingText(
            player.x,
            player.y - player.radius - 16,
            '🛡️ 护盾吸收',
            '#7dd3fc',
            { durationSec: 0.8 },
          );
          return false;
        }
      }
      if (
        this.playerHealth.current - finalAmount <= 0 &&
        rl.activeEffects.has('fatal_revive_once') &&
        rl.onTryFatalRevive?.(player)
      ) {
        this.enemyProjectiles.length = 0;
        this.playerHealth.invulnerableTimerSec = 1.6;
        this.playerHealth.damageInvulnerableTimerSec = 0;
        callbacks.onPlaySfx('upgrade', player.x);
        callbacks.onShockwave?.({
          x: player.x,
          y: player.y,
          radius: 195,
          color: '#fde047',
          durationSec: 0.48,
        });
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 24,
          '🧁 救急舒芙蕾！锁血清弹',
          '#fde047',
          { isCrit: true, durationSec: 1.35 },
        );
        return false;
      }
      if (
        this.playerHealth.current - finalAmount <= 0 &&
        rl.activeEffects.has('mythic_phoenix_aegis')
      ) {
        let nonBossCleared = 0;
        for (let i = 0; i < this.enemyProjectiles.length; i += 1) {
          if (!this.enemyProjectiles[i]!.isBossProjectile) nonBossCleared += 1;
        }
        if (rl.onTryMythicPhoenixAegis?.(player, nonBossCleared)) {
          for (let i = this.enemyProjectiles.length - 1; i >= 0; i -= 1) {
            if (!this.enemyProjectiles[i]!.isBossProjectile) {
              const last = this.enemyProjectiles.pop()!;
              if (i < this.enemyProjectiles.length) {
                this.enemyProjectiles[i] = last;
              }
            }
          }
          this.playerHealth.invulnerableTimerSec = 2.5;
          this.playerHealth.damageInvulnerableTimerSec = 0;
          callbacks.onPlaySfx('upgrade', player.x, { pitchScale: 1.15 });
          callbacks.onShockwave?.({
            x: player.x,
            y: player.y,
            radius: 215,
            color: '#fde047',
            durationSec: 0.52,
          });
          callbacks.onParticles?.({
            x: player.x,
            y: player.y,
            color: '#f0abfc',
            count: 20,
            speed: 220,
            size: 5,
            lifeSec: 0.45,
            shape: 'spark',
          });
          callbacks.onFloatingText(
            player.x,
            player.y - player.radius - 26,
            t(this.locale, 'rl_phoenix_aegis_float'),
            '#fde047',
            { isCrit: true, durationSec: 1.45 },
          );
          return false;
        }
      }
    }

    if (callbacks.onTryConsumeShield?.()) {
      this.playerHealth.invulnerableTimerSec = hitIframes;
      this.playerHealth.damageInvulnerableTimerSec = 0;
      callbacks.onPlaySfx('shield_block', player.x);
      callbacks.onShockwave?.({
        x: player.x,
        y: player.y,
        radius: 52,
        color: '#38bdf8',
        durationSec: 0.3,
      });
      callbacks.onParticles?.({
        x: player.x,
        y: player.y,
        color: '#7dd3fc',
        count: 16,
        speed: 190,
        size: 5,
        lifeSec: 0.4,
        shape: 'spark',
      });
      callbacks.onFloatingText(
        player.x,
        player.y - player.radius - 16,
        t(this.locale, 'shield_block_floating'),
        '#7dd3fc',
        {
          isCrit: true,
          durationSec: 0.85,
        },
      );
      return false;
    }
    this.playerHealth.current = Math.max(0, this.playerHealth.current - finalAmount);
    this.playerHealth.invulnerableTimerSec = hitIframes;
    this.playerHealth.damageInvulnerableTimerSec = hitIframes;
    if (this.hitFlashEnabled) {
      this.playerHealth.hitFlashTimerSec = PLAYER_HIT_FLASH_SEC;
    }
    callbacks.onPlaySfx('hurt');
    callbacks.onHitStop(PLAYER_HIT_STOP_SEC);
    callbacks.onCameraShake(PLAYER_HIT_SHAKE_INTENSITY, PLAYER_HIT_SHAKE_DURATION_SEC);
    callbacks.onShockwave?.({
      x: player.x,
      y: player.y,
      radius: 54,
      color: '#ff3b5c',
      durationSec: 0.24,
    });
    callbacks.onParticles?.({
      x: player.x,
      y: player.y,
      color: '#ff3b5c',
      count: 14,
      speed: 185,
      size: 5.5,
      lifeSec: 0.38,
      shape: 'spark',
    });
    callbacks.onParticles?.({
      x: player.x,
      y: player.y,
      color: '#fff1f2',
      count: 8,
      speed: 135,
      size: 4,
      lifeSec: 0.26,
      shape: 'spark',
    });
    callbacks.onFloatingText(
      player.x,
      player.y - player.radius - 16,
      `-${finalAmount}`,
      '#ff3b5c',
      {
        isPlayerDamage: true,
        durationSec: 1.0,
        scale: 1.38,
      },
    );
    const resolvedSource: 'enemy' | 'projectile' | 'trap' | 'boss' = isBossSource ? 'boss' : source;
    callbacks.onPlayerDamaged?.(finalAmount, this.playerHealth.current, resolvedSource);
    if (
      rl?.activeEffects.has('shockwave_on_hit') &&
      this.playerHealth.current > 0 &&
      this.rogueliteShockwaveOnHitCooldownSec <= 0
    ) {
      this.rogueliteShockwaveOnHitCooldownSec = ROGUELITE_SHOCKWAVE_ON_HIT_COOLDOWN_SEC;
      rl.onPlayerDodgedOrHitShockwave?.(player, false);
    }
    return this.playerHealth.current <= 0;
  }

  private damageEnemy(options: {
    enemyIndex: number;
    damage: number;
    sourceX: number;
    sourceY: number;
    knockSpeed: number;
    biomeId: BiomeId;
    dropRateMult: number;
    textColor?: string;
    isSignature?: boolean;
    isCrit?: boolean;
    skipCritRoll?: boolean;
    isRangedPrimary?: boolean;
    damageCategory?: DamageSourceCategory;
    suppressChainSplash?: boolean;
    callbacks: CombatStepCallbacks;
    rng: () => number;
  }): { killed: boolean; enemy: EnemyEntity } {
    const {
      enemyIndex,
      damage,
      sourceX,
      sourceY,
      knockSpeed,
      biomeId,
      dropRateMult,
      textColor = '#fef08a',
      isSignature = false,
      isCrit = false,
      skipCritRoll = false,
      isRangedPrimary = false,
      damageCategory,
      suppressChainSplash = false,
      callbacks,
      rng,
    } = options;
    const enemy = this.enemies[enemyIndex]!;
    const enemyDef = ENEMIES_BY_ID.get(enemy.defId);

    // Biome 2 Clam Snapper: closed shell reduces normal melee damage by 35%; Signature Skills crack it open!
    let appliedDamage = damage;
    let displayColor = textColor;
    let finalCrit = isCrit;

    // Boss-Slayer Cleaver skill + Hunter Instinct blessing: bonus damage vs Elites & Biome Bosses
    // Elite Magnet blessing: bonus damage specifically vs Golden Elites (non-Boss)
    const totalEliteBossMult =
      Math.max(1, this.activeBlessings.eliteBossDamageMult) *
      Math.max(1, this.skillEliteBossDamageMult) *
      (enemy.isElite && !enemy.isBoss ? Math.max(1, this.activeBlessings.eliteDamageMult) : 1);
    if ((enemy.isElite || enemy.isBoss) && totalEliteBossMult > 1) {
      appliedDamage = Math.max(1, Math.round(appliedDamage * totalEliteBossMult));
    }

    // Critical Cleaver skill + Crit Sear blessing: melee/basic attack critical strike roll (never applies to Signature Skills)
    const combinedCritChance = Math.min(
      0.9,
      Math.max(0, this.activeBlessings.critChance) + Math.max(0, this.skillBasicCritChance),
    );
    const combinedCritMult =
      this.skillBasicCritMult > 1
        ? this.skillBasicCritMult + Math.max(0, this.activeBlessings.critMult - 1)
        : Math.max(1, this.activeBlessings.critMult);
    if (
      !isSignature &&
      !skipCritRoll &&
      !suppressChainSplash &&
      combinedCritChance > 0 &&
      combinedCritMult > 1 &&
      rng() < combinedCritChance
    ) {
      finalCrit = true;
      appliedDamage = Math.max(1, Math.round(appliedDamage * combinedCritMult));
      displayColor = '#fb923c';
    }

    if (enemy.defId === 'clam_snapper' && enemy.shellClosed && !enemy.isBoss) {
      if (isSignature) {
        enemy.shellClosed = false;
        enemy.shellCycleSec = 0;
        callbacks.onFloatingText(enemy.x, enemy.y - enemy.radius - 22, '💥 破壳！', '#38bdf8');
      } else {
        appliedDamage = Math.max(1, Math.round(appliedDamage * 0.65));
        displayColor = '#93c5fd';
      }
    }

    const dealtDamage = Math.min(Math.max(0, enemy.hp), Math.max(0, appliedDamage));
    if (dealtDamage > 0) {
      const resolvedCategory: DamageSourceCategory =
        damageCategory ?? (isSignature ? 'signature' : 'other');
      this.damageBreakdown[resolvedCategory] += dealtDamage;
      this.rogueliteCtx?.onDamageDealt?.(resolvedCategory, dealtDamage);
    }

    enemy.hp -= appliedDamage;
    if (this.hitFlashEnabled) {
      enemy.hitFlashTimerSec = ENEMY_HIT_FLASH_SEC;
    }

    const rl = this.rogueliteCtx;
    if (rl) {
      if (dealtDamage > 0 && !suppressChainSplash) {
        if (rl.lifestealPct > 0) {
          if (isRangedPrimary) {
            if (
              this.rogueliteLifestealCooldownSec <= 0 &&
              rng() < rl.lifestealPct * ROGUELITE_RANGED_LIFESTEAL_MULT
            ) {
              this.rogueliteLifestealCooldownSec = ROGUELITE_LIFESTEAL_COOLDOWN_SEC;
              rl.onLifestealHeal?.(1);
            }
          } else {
            const isPrimaryHit = damageCategory === 'basic' && !isSignature;
            if (isPrimaryHit) {
              if (
                this.rogueliteSweepCanLifesteal &&
                this.rogueliteSwingLifestealHeals < ROGUELITE_LIFESTEAL_SWING_CAP &&
                rng() < rl.lifestealPct
              ) {
                this.rogueliteSwingLifestealHeals += 1;
                rl.onLifestealHeal?.(1);
              }
            } else if (
              damageCategory === 'signature' &&
              this.rogueliteLifestealCooldownSec <= 0 &&
              rng() < rl.lifestealPct * ROGUELITE_MODULE_LIFESTEAL_MULT
            ) {
              this.rogueliteLifestealCooldownSec = ROGUELITE_LIFESTEAL_COOLDOWN_SEC;
              rl.onLifestealHeal?.(1);
            }
          }
        }
        if (finalCrit) {
          if (rl.activeEffects.has('burn_on_crit')) {
            const burnStacks = Math.max(1, rl.burnOnCritStacks ?? 1);
            const burnDurationSec =
              ROGUELITE_BURN_ON_CRIT_BASE_SEC + (burnStacks - 1) * ROGUELITE_BURN_ON_CRIT_STACK_SEC;
            const burnRatio =
              ROGUELITE_BURN_ON_CRIT_BASE_RATIO +
              (burnStacks - 1) * ROGUELITE_BURN_ON_CRIT_STACK_RATIO;
            enemy.burnTimerSec = Math.max(enemy.burnTimerSec ?? 0, burnDurationSec);
            enemy.burnDps = Math.max(
              enemy.burnDps ?? 0,
              Math.max(2, Math.round(appliedDamage * burnRatio)),
            );
          }
          rl.onCritHit?.(enemy, appliedDamage);
        }
        if (isRangedPrimary) {
          rl.onRangedPrimaryHit?.(enemy, appliedDamage, finalCrit);
        }
        if (
          finalCrit &&
          rl.activeEffects.has('mythic_crit_starburst') &&
          this.rogueliteMythicStarburstCooldownSec <= 0
        ) {
          this.rogueliteMythicStarburstCooldownSec = ROGUELITE_MYTHIC_STARBURST_COOLDOWN_SEC;
          rl.onMythicCritStarburst?.(enemy, appliedDamage);
        }
      }
      if (enemy.hp > 0 && rl.activeEffects.has('boss_execute_threshold')) {
        const executeThreshold = enemy.isBoss ? 0.1 : 0.15;
        if (enemy.hp <= enemy.maxHp * executeThreshold) {
          enemy.hp = 0;
          callbacks.onFloatingText(enemy.x, enemy.y - enemy.radius - 26, '✨ 斩杀！', '#fde047', {
            isCrit: true,
          });
        }
      }
    }

    const dx = enemy.x - sourceX;
    const dy = enemy.y - sourceY;
    const dist = Math.hypot(dx, dy);
    let effectiveKnock =
      enemy.moveSpeed <= 0
        ? knockSpeed * 0.15
        : enemyDef?.aiType === 'wander'
          ? Math.min(knockSpeed * 0.28, 85)
          : knockSpeed;
    if (enemy.isBoss || enemy.isElite) {
      effectiveKnock = 0;
    }

    // Blessing: Ember Splash hot-oil AoE burst on hit (+ Thunder Oil synergy: 100% on crit, +25% radius)
    // If 0 secondary targets are within splashRadius, converts into a direct burn on the primary target (when alive).
    const thunderOilProc = finalCrit && this.activeBlessings.critGuaranteedSplash;
    let pendingSoloBurnDmg = 0;
    if (
      !suppressChainSplash &&
      (thunderOilProc ||
        (this.activeBlessings.splashChance > 0 && rng() < this.activeBlessings.splashChance))
    ) {
      const splashDmg = Math.max(
        1,
        Math.round(appliedDamage * Math.max(0.25, this.activeBlessings.splashRatio)),
      );
      const splashRadius = Math.round(84 * Math.max(1, this.activeBlessings.splashRadiusMult));
      if (thunderOilProc) {
        callbacks.onShockwave?.({
          x: enemy.x,
          y: enemy.y,
          radius: Math.round(splashRadius * 0.85),
          color: '#7dd3fc',
          durationSec: 0.2,
        });
      }
      callbacks.onParticles?.({
        x: enemy.x,
        y: enemy.y,
        color: thunderOilProc ? '#fde047' : '#fb923c',
        count: thunderOilProc ? 11 : 7,
        speed: thunderOilProc ? 175 : 145,
        size: thunderOilProc ? 4.5 : 4,
        lifeSec: 0.32,
        shape: 'spark',
      });
      let secondaryHitCount = 0;
      for (let otherIdx = this.enemies.length - 1; otherIdx >= 0; otherIdx -= 1) {
        const other = this.enemies[otherIdx];
        if (!other || other === enemy || other.id === enemy.id) continue;
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= splashRadius + other.radius) {
          secondaryHitCount += 1;
          this.damageEnemy({
            enemyIndex: otherIdx,
            damage: splashDmg,
            sourceX: enemy.x,
            sourceY: enemy.y,
            knockSpeed: 70,
            biomeId,
            dropRateMult,
            textColor: thunderOilProc ? '#fde047' : '#fdba74',
            damageCategory: 'blessing',
            suppressChainSplash: true,
            callbacks,
            rng,
          });
        }
      }
      if (secondaryHitCount === 0 && enemy.hp > 0) {
        pendingSoloBurnDmg = splashDmg;
      }
    }

    // Biome 3 Melon Boar: bouncy melon roll on hit + bowling splash into adjacent monsters!
    if (enemy.defId === 'melon_boar' && !enemy.isBoss && enemy.hp > 0) {
      effectiveKnock = Math.max(effectiveKnock, 195);
      if (!suppressChainSplash && dist > 1e-4) {
        const rollX = enemy.x + (dx / dist) * 46;
        const rollY = enemy.y + (dy / dist) * 46;
        for (let otherIdx = this.enemies.length - 1; otherIdx >= 0; otherIdx -= 1) {
          const other = this.enemies[otherIdx];
          if (!other || other === enemy || other.id === enemy.id) continue;
          if (Math.hypot(other.x - rollX, other.y - rollY) <= 58) {
            this.damageEnemy({
              enemyIndex: otherIdx,
              damage: Math.max(1, Math.round(appliedDamage * 0.35)),
              sourceX: enemy.x,
              sourceY: enemy.y,
              knockSpeed: 120,
              biomeId,
              dropRateMult,
              textColor: '#86efac',
              damageCategory: 'other',
              suppressChainSplash: true,
              callbacks,
              rng,
            });
            break;
          }
        }
      }
    }

    // Biome 2 Ink Squid: squirts ink & darts away briefly on hit!
    if (
      enemy.defId === 'ink_squid' &&
      !enemy.isBoss &&
      enemy.hp > 0 &&
      (enemy.inkDashSec ?? 0) <= 0
    ) {
      enemy.inkDashSec = 0.55;
      if (dist > 1e-4) {
        enemy.chargeDirX = dx / dist;
        enemy.chargeDirY = dy / dist;
      }
      callbacks.onParticles?.({
        x: enemy.x,
        y: enemy.y,
        color: '#312e81',
        count: 9,
        speed: 130,
        size: 5.5,
        lifeSec: 0.4,
        shape: 'circle',
      });
    }

    if (enemy.isBoss || enemy.isElite) {
      enemy.knockbackVx = 0;
      enemy.knockbackVy = 0;
    } else if (effectiveKnock > 0 && dist > 1e-4) {
      enemy.knockbackVx = (dx / dist) * effectiveKnock;
      enemy.knockbackVy = (dy / dist) * effectiveKnock;
    }

    this.eventBus?.emit('combat:hit', {
      targetId: enemy.id,
      damage: appliedDamage,
      x: enemy.x,
      y: enemy.y,
    });
    callbacks.onFloatingText(
      enemy.x,
      enemy.y - enemy.radius - 6,
      finalCrit ? `${appliedDamage}!` : `${appliedDamage}`,
      displayColor,
      {
        isCrit: finalCrit,
        targetKey: enemy.id,
        numericValue: appliedDamage,
        prefix: '',
      },
    );

    if (enemy.hp <= 0) {
      const deadX = enemy.x;
      const deadY = enemy.y;
      const deadDefId = enemy.defId;
      const wasElite = Boolean(enemy.isElite);
      const wasBoss = Boolean(enemy.isBoss);
      const deadBossId = enemy.bossId;
      const idxNow = this.enemies.indexOf(enemy);
      if (idxNow >= 0) {
        this.enemies.splice(idxNow, 1);
      }
      if (wasBoss && !this.enemies.some((e) => e.isBoss && e.hp > 0)) {
        this.clearBossProjectiles();
      }
      this.eventBus?.emit('enemy:killed', {
        enemyId: deadDefId,
        biomeId,
        x: deadX,
        y: deadY,
      });
      if (wasBoss && !rl) {
        this.spawnBossLootBurst(enemy, dropRateMult, rng);
      }
      callbacks.onEnemyDefeated(deadDefId, {
        enemyId: enemy.id,
        isElite: wasElite,
        isBoss: wasBoss,
        bossId: deadBossId,
        x: deadX,
        y: deadY,
      });
      callbacks.onPlaySfx(getEnemyDeathSfx(deadDefId), deadX, {
        weaponId: this.equippedWeapon.id,
        hitTier: wasElite ? 'elite_kill' : 'normal_kill',
      });
      if (wasElite) {
        callbacks.onPlaySfx('kill_elite', deadX, {
          weaponId: this.equippedWeapon.id,
          hitTier: 'elite_kill',
        });
      }
      if (this.hitFlashEnabled) {
        callbacks.onHitStop(wasBoss ? 0.085 : wasElite ? 0.055 : 0.032);
      }
      callbacks.onCameraShake(
        wasBoss ? 7.5 : wasElite ? 5.2 : 3.2,
        wasBoss ? 0.24 : wasElite ? 0.16 : 0.1,
      );
      const splatColor = enemyDef?.visual.fillColor ?? enemyDef?.visual.strokeColor ?? '#fef08a';
      callbacks.onDecal?.({
        x: deadX,
        y: deadY + enemy.radius * 0.45,
        radius: Math.max(14, enemy.radius * (wasBoss ? 1.35 : wasElite ? 1.15 : 0.95)),
        color: splatColor,
        kind: deadDefId === 'gummy_knight' || deadDefId === 'marshmallow_puff' ? 'sugar' : 'splat',
      });
      if (wasBoss) {
        callbacks.onShockwave?.({
          x: deadX,
          y: deadY,
          radius: Math.max(26, enemy.radius * 3.2),
          color: '#fb923c',
          durationSec: 0.48,
        });
      }
      callbacks.onParticles?.({
        x: deadX,
        y: deadY,
        color: splatColor,
        count: 11,
        speed: 165,
        size: 5,
        lifeSec: 0.44,
        shape: 'crumb',
      });

      if (wasBoss) {
        callbacks.onParticles?.({
          x: deadX,
          y: deadY,
          color: '#fde047',
          count: 34,
          speed: 260,
          size: 7,
          lifeSec: 0.68,
          shape: 'confetti',
        });
        callbacks.onFloatingText(deadX, deadY - enemy.radius - 28, '👑 头领击破！', '#fde047', {
          isCrit: true,
        });
      } else if (wasElite) {
        callbacks.onParticles?.({
          x: deadX,
          y: deadY,
          color: '#fde047',
          count: 22,
          speed: 225,
          size: 6,
          lifeSec: 0.58,
          shape: 'spark',
        });
        callbacks.onFloatingText(deadX, deadY - enemy.radius - 24, '👑 精英大爆！', '#fde047', {
          isCrit: true,
        });
      }

      if (rl) {
        rl.onEnemyKilledSpawnDrop(enemy, rng);
      } else if (wasElite) {
        this.spawnEliteLootBurst(enemy, dropRateMult + this.activeBlessings.eliteDropBonus, rng);
        // Blessing: Elite Magnet guaranteed bonus biome ingredients on elite defeat
        const extraEliteIngredients = Math.max(
          0,
          Math.floor(this.activeBlessings.eliteBonusIngredients),
        );
        for (let i = 0; i < extraEliteIngredients; i += 1) {
          this.spawnGuaranteedDrop(enemy, 1, rng, undefined, undefined, true);
        }
        // Blessing: Golden Garnish also rolls for +1 bonus ingredient drop on elite kills
        if (
          this.activeBlessings.doubleDropChance > 0 &&
          rng() < this.activeBlessings.doubleDropChance
        ) {
          this.spawnGuaranteedDrop(enemy, 1, rng, undefined, undefined, true);
        }
      } else if (!wasBoss) {
        this.spawnGuaranteedDrop(enemy, dropRateMult, rng);
        // Blessing: Golden Garnish chance for bonus double ingredient drop
        if (
          this.activeBlessings.doubleDropChance > 0 &&
          rng() < this.activeBlessings.doubleDropChance
        ) {
          this.spawnGuaranteedDrop(enemy, 1, rng, undefined, undefined, true);
        }
      }

      // Biome 4 Gummy Knight: bursts into pastel sugar sparkles & pops a bonus sugar_dough drop!
      if (deadDefId === 'gummy_knight') {
        callbacks.onParticles?.({
          x: deadX,
          y: deadY,
          color: '#f9a8d4',
          count: 14,
          speed: 175,
          size: 5,
          lifeSec: 0.45,
          shape: 'spark',
        });
        if (!rl && rng() < 0.45) {
          this.spawnGuaranteedDrop(enemy, 1, rng, undefined, undefined, true);
          callbacks.onFloatingText(deadX, deadY - enemy.radius - 26, '🍬 分裂加料！', '#f9a8d4');
        }
      }

      // Biome 4 Pepperoni Slime: sizzling spicy oil splash damages surrounding enemies!
      if (deadDefId === 'pepperoni_slime' && !suppressChainSplash) {
        const splashDmg = Math.max(1, Math.round(this.playerCombat.damage * 0.45));
        callbacks.onDecal?.({
          x: deadX,
          y: deadY + 6,
          radius: 42,
          color: '#f97316',
          kind: 'scorch',
        });
        callbacks.onShockwave?.({
          x: deadX,
          y: deadY,
          radius: 112,
          color: '#f97316',
          durationSec: 0.28,
        });
        callbacks.onParticles?.({
          x: deadX,
          y: deadY,
          color: '#f97316',
          count: 16,
          speed: 190,
          size: 5.5,
          lifeSec: 0.42,
          shape: 'spark',
        });
        callbacks.onFloatingText(deadX, deadY - enemy.radius - 24, '🔥 热油溅射！', '#fb923c');
        for (let sIdx = this.enemies.length - 1; sIdx >= 0; sIdx -= 1) {
          const nearby = this.enemies[sIdx]!;
          if (Math.hypot(nearby.x - deadX, nearby.y - deadY) <= 115 + nearby.radius) {
            this.damageEnemy({
              enemyIndex: sIdx,
              damage: splashDmg,
              sourceX: deadX,
              sourceY: deadY,
              knockSpeed: 140,
              biomeId,
              dropRateMult,
              textColor: '#fb923c',
              damageCategory: 'other',
              suppressChainSplash: true,
              callbacks,
              rng,
            });
          }
        }
      }

      // Base chance + Spice Extraction Jar skill bonus for defeated monsters to drop a dungeon Spice Bag
      if (!rl) {
        const spiceKillChance = Math.min(
          0.5,
          BASE_ENEMY_SPICE_DROP_CHANCE + Math.max(0, this.skillSpiceDropChanceBonus),
        );
        if (rng() < spiceKillChance) {
          callbacks.onSpiceBagCollected?.(1);
          callbacks.onFloatingText(deadX, deadY - enemy.radius - 24, '+1 🌶️ 香料袋', '#fbbf24');
        }
      }

      // Wok Fever combo counter (+1 normal / +2 elite / +3 boss)
      const comboInc = wasBoss ? 3 : wasElite ? 2 : 1;
      this.registerComboKill(comboInc, deadX, deadY, callbacks);

      return { killed: true, enemy };
    }

    callbacks.onPlaySfx(finalCrit ? 'crit' : 'hit', enemy.x, {
      weaponId: this.equippedWeapon.id,
      hitTier: finalCrit ? 'crit_hit' : 'normal_hit',
    });
    callbacks.onParticles?.({
      x: enemy.x,
      y: enemy.y,
      color: finalCrit ? '#fde047' : displayColor,
      count: finalCrit ? 9 : 5,
      speed: finalCrit ? 170 : 115,
      size: finalCrit ? 4.5 : 3.5,
      lifeSec: 0.24,
      shape: 'spark',
    });

    if (pendingSoloBurnDmg > 0 && enemy.hp > 0) {
      const currentPrimaryIdx = this.enemies.indexOf(enemy);
      if (currentPrimaryIdx !== -1) {
        callbacks.onParticles?.({
          x: enemy.x,
          y: enemy.y,
          color: thunderOilProc ? '#fde047' : '#fb923c',
          count: thunderOilProc ? 10 : 7,
          speed: 135,
          size: 4,
          lifeSec: 0.3,
          shape: 'spark',
        });
        callbacks.onFloatingText(
          enemy.x,
          enemy.y - enemy.radius - 26,
          `🔥 ${pendingSoloBurnDmg}`,
          thunderOilProc ? '#fde047' : '#fb923c',
        );
        const burnResult = this.damageEnemy({
          enemyIndex: currentPrimaryIdx,
          damage: pendingSoloBurnDmg,
          sourceX: enemy.x,
          sourceY: enemy.y,
          knockSpeed: 0,
          biomeId,
          dropRateMult,
          textColor: thunderOilProc ? '#fde047' : '#fdba74',
          damageCategory: 'blessing',
          suppressChainSplash: true,
          callbacks,
          rng,
        });
        return { killed: burnResult.killed, enemy };
      }
    }

    return { killed: false, enemy };
  }

  private executeSweepAttack(
    player: Readonly<PlayerSpatialState>,
    layout: SceneLayout,
    biomeId: BiomeId,
    _unlockedSignatures: readonly SignatureSkillId[],
    _signaturePowerMult: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    const weapon = this.equippedWeapon;
    const isRefined = this.equippedWeaponRefined;
    const isFever = this.feverTimerSec > 0;
    const rl = this.rogueliteCtx;
    this.playerCombat.cooldownRemainingSec = this.playerCombat.attackCooldownSec;
    this.meleeSwingCount += 1;

    // Roguelite ranged combat style: fire friendly ranged primary projectiles instead of melee cleave
    if (rl?.combatStyle === 'ranged') {
      const rlWeaponId = rl.rogueliteWeaponId ?? weapon.id;
      const rlSfxPitch = rl.weaponSfxPitchMult ?? getRogueliteWeaponDef(rlWeaponId).sfxPitchMult;
      callbacks.onPlaySfx('swing_light', player.x, {
        volumeScale: 0.45,
        pitchScale: 1.24 * rlSfxPitch,
        weaponId: weapon.id,
      });
      const rangedBaseDamage = Math.max(
        1,
        Math.round(this.playerCombat.damage * ROGUELITE_RANGED_DAMAGE_MULT),
      );
      const critChance = Math.min(
        0.9,
        Math.max(0, this.activeBlessings.critChance) + Math.max(0, this.skillBasicCritChance),
      );
      const critMult =
        this.skillBasicCritMult > 1
          ? this.skillBasicCritMult + Math.max(0, this.activeBlessings.critMult - 1)
          : Math.max(1, this.activeBlessings.critMult);
      rl.onRangedPrimaryFired?.(
        player,
        rlWeaponId,
        rangedBaseDamage,
        critChance,
        critMult,
        this.playerCombat.attackRange,
      );
      return false;
    }

    this.rogueliteSwingLifestealHeals = 0;
    this.rogueliteSweepCanLifesteal = this.rogueliteLifestealCooldownSec <= 0;
    const isMeleeStyle = rl !== null && rl.combatStyle === 'melee';
    const hasSpatulaClearBullets = isMeleeStyle && rl.activeEffects.has('spatula_clear_bullets');
    const hasSpatulaFlameDot = isMeleeStyle && rl.activeEffects.has('spatula_flame_dot');
    const hasSpatulaPancake = isMeleeStyle && rl.activeEffects.has('spatula_bouncing_pancake');
    const isSpatulaFlameWhirlwind = hasSpatulaFlameDot && this.meleeSwingCount % 3 === 0;
    const isBlazingWhirlwind =
      isSpatulaFlameWhirlwind ||
      (this.activeBlessings.blazingWhirlwindEvery > 0 &&
        this.meleeSwingCount % this.activeBlessings.blazingWhirlwindEvery === 0);
    const effectiveRange = isSpatulaFlameWhirlwind
      ? Math.round(this.playerCombat.attackRange * 1.25)
      : isBlazingWhirlwind
        ? this.playerCombat.attackRange + 18
        : this.playerCombat.attackRange;
    const baseGeometry: WeaponHitGeometry = this.playerHitGeometry;
    const effectiveGeometry: WeaponHitGeometry = isBlazingWhirlwind
      ? {
          kind: 'circle',
          range: effectiveRange,
          arcDeg: 360,
          corridorHalfWidth: 0,
        }
      : baseGeometry;
    const effectiveArcDeg = effectiveGeometry.arcDeg;
    callbacks.onPlaySfx(isBlazingWhirlwind ? 'crit' : getWeaponSwingSfx(weapon.id), player.x, {
      weaponId: weapon.id,
    });

    this.slashEffects.push({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcDeg: effectiveArcDeg,
      range: effectiveGeometry.range,
      elapsedSec: 0,
      durationSec: isBlazingWhirlwind ? SLASH_EFFECT_DURATION_SEC * 1.4 : SLASH_EFFECT_DURATION_SEC,
      weaponId: weapon.id,
      isRefined,
      isFever,
      hitShape: effectiveGeometry.kind,
      corridorHalfWidth: effectiveGeometry.corridorHalfWidth,
      swingFlip: this.meleeSwingCount % 2 === 0 ? 1 : -1,
    });

    if (isBlazingWhirlwind) {
      callbacks.onShockwave?.({
        x: player.x,
        y: player.y,
        radius: effectiveRange,
        color: '#f97316',
        durationSec: 0.32,
      });
      callbacks.onParticles?.({
        x: player.x,
        y: player.y,
        color: '#fb923c',
        count: 16,
        speed: 195,
        size: 5,
        lifeSec: 0.36,
        shape: 'spark',
      });
      callbacks.onFloatingText(
        player.x,
        player.y - player.radius - 28,
        isSpatulaFlameWhirlwind ? '🔥 烈焰翻炒！' : '🔥 烈火旋斩！',
        '#fb923c',
        { isCrit: true },
      );
    }

    // Roguelite weapon mod & item hooks on enemy projectiles inside swing geometry
    if (rl) {
      const canReflect =
        rl.activeEffects.has('reflect_projectile_on_slash') && this.rogueliteParryCooldownSec <= 0;
      const canClear = hasSpatulaClearBullets && this.rogueliteSpatulaClearCooldownSec <= 0;
      if (canReflect || canClear) {
        const maxRange = Math.max(
          canReflect ? ROGUELITE_PARRY_MAX_RANGE_PX : 0,
          canClear ? ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX : 0,
        );
        const candidates: Array<{ proj: EnemyProjectileEntity; dist: number }> = [];
        for (let pIdx = 0; pIdx < this.enemyProjectiles.length; pIdx += 1) {
          const proj = this.enemyProjectiles[pIdx]!;
          if (proj.destructible === false || proj.isBossProjectile) continue;
          const dist = Math.hypot(proj.x - player.x, proj.y - player.y);
          if (dist > maxRange) continue;
          const inArc = isCircleInWeaponGeometry({
            targetX: proj.x,
            targetY: proj.y,
            targetRadius: proj.radius,
            originX: player.x,
            originY: player.y,
            aimAngleRad: player.aimAngleRad,
            geometry: effectiveGeometry,
          });
          if (!inArc) continue;
          candidates.push({ proj, dist });
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => a.dist - b.dist);
          const handled = new Set<EnemyProjectileEntity>();
          if (canReflect) {
            let reflectedCount = 0;
            for (const cand of candidates) {
              if (
                reflectedCount >= ROGUELITE_PARRY_MAX_BULLETS ||
                handled.size >= ROGUELITE_SLASH_BULLET_MITIGATION_CAP
              ) {
                break;
              }
              if (cand.dist > ROGUELITE_PARRY_MAX_RANGE_PX) break;
              handled.add(cand.proj);
              const bulletIndexInSwing = reflectedCount;
              reflectedCount += 1;
              rl.onBulletReflectedBySlash?.(cand.proj, player.aimAngleRad, bulletIndexInSwing);
            }
            if (reflectedCount > 0) {
              this.rogueliteParryCooldownSec = ROGUELITE_PARRY_COOLDOWN_SEC;
            }
          }
          if (canClear) {
            let clearedCount = 0;
            for (const cand of candidates) {
              if (handled.has(cand.proj)) continue;
              if (
                clearedCount >= ROGUELITE_SPATULA_CLEAR_MAX_BULLETS ||
                handled.size >= ROGUELITE_SLASH_BULLET_MITIGATION_CAP
              ) {
                break;
              }
              if (cand.dist > ROGUELITE_SPATULA_CLEAR_MAX_RANGE_PX) break;
              handled.add(cand.proj);
              clearedCount += 1;
              rl.onBulletClearedBySpatula?.(cand.proj.x, cand.proj.y);
            }
            if (clearedCount > 0) {
              this.rogueliteSpatulaClearCooldownSec = ROGUELITE_SPATULA_CLEAR_COOLDOWN_SEC;
            }
          }
          if (handled.size > 0) {
            for (let pIdx = this.enemyProjectiles.length - 1; pIdx >= 0; pIdx -= 1) {
              if (handled.has(this.enemyProjectiles[pIdx]!)) {
                const last = this.enemyProjectiles.pop()!;
                if (pIdx < this.enemyProjectiles.length) {
                  this.enemyProjectiles[pIdx] = last;
                }
              }
            }
          }
        }
      }
      if (
        hasSpatulaPancake &&
        this.meleeSwingCount % ROGUELITE_SPATULA_PANCAKE_SWING_INTERVAL === 0
      ) {
        rl.onSpatulaPancakeFired?.(
          player,
          Math.max(
            1,
            Math.round(this.playerCombat.damage * ROGUELITE_SPATULA_PANCAKE_DAMAGE_RATIO),
          ),
        );
      }
    }

    let openedBigChest = false;

    // Sweeping attacks open regular chests and chip away Layer 4 Big Chest HP!
    for (const chest of this.chests) {
      if (chest.opened) continue;
      if (
        isCircleInWeaponGeometry({
          targetX: chest.x,
          targetY: chest.y,
          targetRadius: chest.radius,
          originX: player.x,
          originY: player.y,
          aimAngleRad: player.aimAngleRad,
          geometry: effectiveGeometry,
        })
      ) {
        if (this.damageChest(chest, this.playerCombat.damage, oneHitKill, callbacks)) {
          openedBigChest = true;
        }
      }
    }

    // Sweeping attacks instantly crack 1-HP Random Dungeon Curios!
    for (const curio of this.curios) {
      if (curio.opened) continue;
      if (
        isCircleInWeaponGeometry({
          targetX: curio.x,
          targetY: curio.y,
          targetRadius: curio.radius,
          originX: player.x,
          originY: player.y,
          aimAngleRad: player.aimAngleRad,
          geometry: effectiveGeometry,
        })
      ) {
        this.smashCurio(curio, biomeId, dropRateMult, callbacks, rng, player, layout);
      }
    }

    // Identify all enemies inside the exact weapon hit geometry first to reward herding with a 1.25x Multi-Hit Cleave Crit!
    const hitIndices: number[] = [];
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      const hit = isCircleInWeaponGeometry({
        targetX: enemy.x,
        targetY: enemy.y,
        targetRadius: enemy.radius,
        originX: player.x,
        originY: player.y,
        aimAngleRad: player.aimAngleRad,
        geometry: effectiveGeometry,
      });
      if (hit) {
        hitIndices.push(i);
      }
    }

    const isMultiCleave = hitIndices.length >= 3;
    const bonusMult =
      (isMultiCleave ? 0.25 : 0) +
      (isBlazingWhirlwind ? this.activeBlessings.blazingWhirlwindDmgBonus : 0);
    const sweepDmg = Math.round(this.playerCombat.damage * (1 + bonusMult));

    callbacks.onSlashTrail?.({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcRad: (effectiveArcDeg * Math.PI) / 180,
      range: effectiveGeometry.range,
      color: isBlazingWhirlwind
        ? '#fb923c'
        : isRefined
          ? weapon.refinement.accentColor
          : weapon.visual.primaryColor,
      shape: effectiveGeometry.kind,
      corridorHalfWidth: effectiveGeometry.corridorHalfWidth,
      isCrit: isMultiCleave || isBlazingWhirlwind || isFever,
    });

    if (hitIndices.length > 0) {
      callbacks.onDirectionalKick?.(
        Math.cos(player.aimAngleRad),
        Math.sin(player.aimAngleRad),
        isMultiCleave || isBlazingWhirlwind ? 5.2 : 2.6,
      );
    }

    if (isMultiCleave) {
      callbacks.onFloatingText(
        player.x + Math.cos(player.aimAngleRad) * 44,
        player.y + Math.sin(player.aimAngleRad) * 44 - 22,
        `🔥 横扫 ×${hitIndices.length}！`,
        '#fbbf24',
        { isCrit: true },
      );
      callbacks.onParticles?.({
        x: player.x + Math.cos(player.aimAngleRad) * 52,
        y: player.y + Math.sin(player.aimAngleRad) * 52,
        color: '#fde047',
        count: 10,
        speed: 170,
        size: 4.5,
        lifeSec: 0.3,
        shape: 'spark',
      });
    }

    const baseKnockSpeed =
      (isBlazingWhirlwind ? ENEMY_KNOCKBACK_SPEED * 1.25 : ENEMY_KNOCKBACK_SPEED) *
      weapon.knockbackMult;

    // Track farthest sweet-spot hit for Refined Skewer Lance spark splash
    let sweetSpotImpact: { x: number; y: number; dist: number } | null = null;

    // Process from highest index downward; guard against nested splash removals cleanly by ID
    const targetIds = hitIndices.map((idx) => this.enemies[idx]!.id);
    for (const targetId of targetIds) {
      const idx = this.enemies.findIndex((e) => e.id === targetId);
      if (idx === -1) continue;
      const enemy = this.enemies[idx]!;
      let targetBonusPct = 0;
      if (weapon.eliteBossBonusPct && (enemy.isElite || enemy.isBoss)) {
        targetBonusPct += weapon.eliteBossBonusPct;
      }
      if (weapon.sweetSpotBonusPct) {
        const distToEnemy = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (distToEnemy >= effectiveRange * 0.62) {
          targetBonusPct += weapon.sweetSpotBonusPct;
          if (!sweetSpotImpact || distToEnemy > sweetSpotImpact.dist) {
            sweetSpotImpact = { x: enemy.x, y: enemy.y, dist: distToEnemy };
          }
        }
      }
      const dmg = oneHitKill
        ? enemy.maxHp
        : Math.max(1, Math.round(sweepDmg * (1 + targetBonusPct)));
      if (hasSpatulaFlameDot) {
        enemy.burnTimerSec = Math.max(enemy.burnTimerSec ?? 0, 3.0);
        enemy.burnDps = Math.max(
          enemy.burnDps ?? 0,
          Math.max(2, Math.round(this.playerCombat.damage * 0.35)),
        );
      }
      this.damageEnemy({
        enemyIndex: idx,
        damage: dmg,
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: baseKnockSpeed,
        biomeId,
        dropRateMult,
        textColor: isBlazingWhirlwind
          ? '#fb923c'
          : targetBonusPct > 0 || isMultiCleave
            ? '#fde047'
            : weapon.visual.primaryColor,
        isCrit: isMultiCleave || isBlazingWhirlwind || targetBonusPct > 0,
        damageCategory: 'basic',
        callbacks,
        rng,
      });
    }

    // Weapon every-Nth-swing special proc (Twin Whisks cyclone / Starlight Ladle piercing wave)
    if (weapon.procEveryNthSwing && this.meleeSwingCount % weapon.procEveryNthSwing.every === 0) {
      const proc = weapon.procEveryNthSwing;
      const isWhiskRefined = isRefined && proc.kind === 'whisk_cyclone';
      const isStarlightRefined = isRefined && proc.kind === 'starlight_wave';
      const procRangeMult = isWhiskRefined
        ? proc.rangeMult * 1.06
        : isStarlightRefined
          ? proc.rangeMult * 1.12
          : proc.rangeMult;
      const procDmgMult = isWhiskRefined ? 0.56 : isStarlightRefined ? 0.54 : proc.damageMult;
      const procRange = Math.round(effectiveRange * procRangeMult);
      const procArcDeg = proc.kind === 'whisk_cyclone' ? 360 : isStarlightRefined ? 136 : 115;
      const procDmg = Math.max(1, Math.round(this.playerCombat.damage * procDmgMult));

      this.slashEffects.push({
        x: player.x,
        y: player.y,
        aimAngleRad: player.aimAngleRad,
        arcDeg: procArcDeg,
        range: procRange,
        elapsedSec: 0,
        durationSec: SLASH_EFFECT_DURATION_SEC * (isRefined ? 1.55 : 1.35),
        weaponId: weapon.id,
        isWeaponProc: true,
        isRefined,
        isFever,
        refinedProcKind: isWhiskRefined
          ? 'whisk_twin_cyclone'
          : isStarlightRefined
            ? 'starlight_cascade'
            : undefined,
      });

      callbacks.onShockwave?.({
        x: player.x,
        y: player.y,
        radius: procRange * (proc.kind === 'whisk_cyclone' ? 0.95 : 0.72),
        color: isRefined ? weapon.refinement.accentColor : weapon.visual.secondaryColor,
        durationSec: isRefined ? 0.34 : 0.28,
      });
      callbacks.onParticles?.({
        x:
          proc.kind === 'starlight_wave'
            ? player.x + Math.cos(player.aimAngleRad) * (procRange * 0.45)
            : player.x,
        y:
          proc.kind === 'starlight_wave'
            ? player.y + Math.sin(player.aimAngleRad) * (procRange * 0.45)
            : player.y,
        color: isRefined ? weapon.refinement.accentColor : weapon.visual.primaryColor,
        count: isRefined ? 14 : 10,
        speed: isRefined ? 195 : 175,
        size: 4.5,
        lifeSec: 0.34,
        shape: 'spark',
      });

      const procTargets: string[] = [];
      for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = this.enemies[i]!;
        if (
          isCircleInCone({
            targetX: enemy.x,
            targetY: enemy.y,
            targetRadius: enemy.radius,
            originX: player.x,
            originY: player.y,
            aimAngleRad: player.aimAngleRad,
            arcDeg: procArcDeg,
            range: procRange,
          })
        ) {
          procTargets.push(enemy.id);
        }
      }
      for (const tid of procTargets) {
        const idx = this.enemies.findIndex((e) => e.id === tid);
        if (idx === -1) continue;
        const enemy = this.enemies[idx]!;
        // Refined Twin Whisks subtly nudges non-boss/non-elite outer mobs slightly inward into the twin cyclone
        if (isWhiskRefined && !enemy.isBoss && !enemy.isElite) {
          const dx = player.x - enemy.x;
          const dy = player.y - enemy.y;
          const dist = Math.hypot(dx, dy);
          const minSafeDist = player.radius + enemy.radius + 10;
          if (dist > minSafeDist + 6) {
            const pull = Math.min(4, dist - minSafeDist);
            enemy.x += (dx / dist) * pull;
            enemy.y += (dy / dist) * pull;
          }
        }
        this.damageEnemy({
          enemyIndex: idx,
          damage: oneHitKill ? enemy.maxHp : procDmg,
          sourceX: player.x,
          sourceY: player.y,
          knockSpeed: isStarlightRefined
            ? ENEMY_KNOCKBACK_SPEED * 0.45
            : ENEMY_KNOCKBACK_SPEED * 0.65,
          biomeId,
          dropRateMult,
          textColor: isRefined ? weapon.refinement.accentColor : weapon.visual.primaryColor,
          isCrit: true,
          damageCategory: 'basic',
          callbacks,
          rng,
        });
      }
    }

    // Refined weapon exclusive basic-attack evolutions (spatula, cleaver, lance, wok)
    if (isRefined) {
      if (weapon.id === 'iron_spatula' && this.meleeSwingCount % 3 === 0) {
        // Refined Spatula: every 3rd swing projects an extended blazing wok-heat wave (+28px, 0.26x dmg)
        const waveRange = effectiveRange + 28;
        const waveArc = 95;
        const waveDmg = Math.max(1, Math.round(this.playerCombat.damage * 0.26));
        this.slashEffects.push({
          x: player.x,
          y: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: waveArc,
          range: waveRange,
          elapsedSec: 0,
          durationSec: SLASH_EFFECT_DURATION_SEC * 1.45,
          weaponId: weapon.id,
          isWeaponProc: true,
          isRefined: true,
          isFever,
          refinedProcKind: 'spatula_wave',
        });
        callbacks.onParticles?.({
          x: player.x + Math.cos(player.aimAngleRad) * (waveRange * 0.55),
          y: player.y + Math.sin(player.aimAngleRad) * (waveRange * 0.55),
          color: '#fbbf24',
          count: 8,
          speed: 165,
          size: 4,
          lifeSec: 0.28,
          shape: 'spark',
        });
        const waveTargets: string[] = [];
        for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
          const enemy = this.enemies[i]!;
          if (
            isCircleInCone({
              targetX: enemy.x,
              targetY: enemy.y,
              targetRadius: enemy.radius,
              originX: player.x,
              originY: player.y,
              aimAngleRad: player.aimAngleRad,
              arcDeg: waveArc,
              range: waveRange,
            })
          ) {
            waveTargets.push(enemy.id);
          }
        }
        for (const tid of waveTargets) {
          const idx = this.enemies.findIndex((e) => e.id === tid);
          if (idx === -1) continue;
          const enemy = this.enemies[idx]!;
          this.damageEnemy({
            enemyIndex: idx,
            damage: oneHitKill ? enemy.maxHp : waveDmg,
            sourceX: player.x,
            sourceY: player.y,
            knockSpeed: ENEMY_KNOCKBACK_SPEED * 0.72,
            biomeId,
            dropRateMult,
            textColor: '#fde047',
            isCrit: false,
            damageCategory: 'basic',
            callbacks,
            rng,
          });
        }
      } else if (weapon.id === 'butcher_cleaver') {
        // Refined Cleaver: every chop sends a narrow molten ground-cleave fissure (+34px reach, 0.14x tremor dmg)
        const fissureRange = effectiveRange + 34;
        const fissureGeom: WeaponHitGeometry = {
          kind: 'corridor',
          range: fissureRange,
          arcDeg: 28,
          corridorHalfWidth: 16,
        };
        const fissureDmg = Math.max(1, Math.round(this.playerCombat.damage * 0.14));
        this.slashEffects.push({
          x: player.x,
          y: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: 28,
          range: fissureRange,
          elapsedSec: 0,
          durationSec: SLASH_EFFECT_DURATION_SEC * 1.4,
          weaponId: weapon.id,
          isWeaponProc: true,
          isRefined: true,
          isFever,
          refinedProcKind: 'cleaver_fissure',
          hitShape: 'corridor',
          corridorHalfWidth: 16,
        });
        const fissureTargets: string[] = [];
        for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
          const enemy = this.enemies[i]!;
          if (
            isCircleInWeaponGeometry({
              targetX: enemy.x,
              targetY: enemy.y,
              targetRadius: enemy.radius,
              originX: player.x,
              originY: player.y,
              aimAngleRad: player.aimAngleRad,
              geometry: fissureGeom,
            })
          ) {
            fissureTargets.push(enemy.id);
          }
        }
        for (const tid of fissureTargets) {
          const idx = this.enemies.findIndex((e) => e.id === tid);
          if (idx === -1) continue;
          const enemy = this.enemies[idx]!;
          this.damageEnemy({
            enemyIndex: idx,
            damage: oneHitKill ? enemy.maxHp : fissureDmg,
            sourceX: player.x,
            sourceY: player.y,
            knockSpeed: ENEMY_KNOCKBACK_SPEED * 0.4,
            biomeId,
            dropRateMult,
            textColor: '#fb7185',
            isCrit: false,
            damageCategory: 'basic',
            callbacks,
            rng,
          });
        }
      } else if (weapon.id === 'skewer_lance' && sweetSpotImpact) {
        // Refined Skewer Lance: sweet-spot hits trigger an 8-point blazing spark splash (radius 64px, 0.24x dmg)
        const splashRadius = 64;
        const splashDmg = Math.max(1, Math.round(this.playerCombat.damage * 0.24));
        this.slashEffects.push({
          x: player.x,
          y: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: 360,
          range: splashRadius,
          elapsedSec: 0,
          durationSec: SLASH_EFFECT_DURATION_SEC * 1.35,
          weaponId: weapon.id,
          isWeaponProc: true,
          isRefined: true,
          isFever,
          refinedProcKind: 'lance_spark_burst',
          impactX: sweetSpotImpact.x,
          impactY: sweetSpotImpact.y,
        });
        callbacks.onParticles?.({
          x: sweetSpotImpact.x,
          y: sweetSpotImpact.y,
          color: '#fef08a',
          count: 8,
          speed: 155,
          size: 4,
          lifeSec: 0.26,
          shape: 'spark',
        });
        const splashTargets: string[] = [];
        for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
          const enemy = this.enemies[i]!;
          if (
            Math.hypot(enemy.x - sweetSpotImpact.x, enemy.y - sweetSpotImpact.y) <=
            splashRadius + enemy.radius
          ) {
            splashTargets.push(enemy.id);
          }
        }
        for (const tid of splashTargets) {
          const idx = this.enemies.findIndex((e) => e.id === tid);
          if (idx === -1) continue;
          const enemy = this.enemies[idx]!;
          this.damageEnemy({
            enemyIndex: idx,
            damage: oneHitKill ? enemy.maxHp : splashDmg,
            sourceX: sweetSpotImpact.x,
            sourceY: sweetSpotImpact.y,
            knockSpeed: ENEMY_KNOCKBACK_SPEED * 0.35,
            biomeId,
            dropRateMult,
            textColor: '#fef08a',
            isCrit: true,
            damageCategory: 'basic',
            callbacks,
            rng,
          });
        }
      } else if (weapon.id === 'cast_iron_wok' && this.meleeSwingCount % 3 === 0) {
        // Refined Cast-Iron Wok: every 3rd slam triggers an outer molten aftershock ring (+22px, 0.40x dmg)
        const aftershockRange = effectiveRange + 22;
        const aftershockDmg = Math.max(1, Math.round(this.playerCombat.damage * 0.4));
        this.slashEffects.push({
          x: player.x,
          y: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: 360,
          range: aftershockRange,
          elapsedSec: 0,
          durationSec: SLASH_EFFECT_DURATION_SEC * 1.5,
          weaponId: weapon.id,
          isWeaponProc: true,
          isRefined: true,
          isFever,
          refinedProcKind: 'wok_aftershock',
        });
        callbacks.onShockwave?.({
          x: player.x,
          y: player.y,
          radius: aftershockRange,
          color: '#fb923c',
          durationSec: 0.32,
        });
        callbacks.onParticles?.({
          x: player.x,
          y: player.y,
          color: '#fdba74',
          count: 12,
          speed: 185,
          size: 4.5,
          lifeSec: 0.32,
          shape: 'spark',
        });
        const ringTargets: string[] = [];
        for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
          const enemy = this.enemies[i]!;
          if (
            Math.hypot(enemy.x - player.x, enemy.y - player.y) <=
            aftershockRange + enemy.radius
          ) {
            ringTargets.push(enemy.id);
          }
        }
        for (const tid of ringTargets) {
          const idx = this.enemies.findIndex((e) => e.id === tid);
          if (idx === -1) continue;
          const enemy = this.enemies[idx]!;
          this.damageEnemy({
            enemyIndex: idx,
            damage: oneHitKill ? enemy.maxHp : aftershockDmg,
            sourceX: player.x,
            sourceY: player.y,
            knockSpeed: 0,
            biomeId,
            dropRateMult,
            textColor: '#fb923c',
            isCrit: true,
            damageCategory: 'basic',
            callbacks,
            rng,
          });
        }
      }
    }

    if (this.rogueliteSwingLifestealHeals > 0) {
      this.rogueliteLifestealCooldownSec = ROGUELITE_LIFESTEAL_COOLDOWN_SEC;
    }

    return openedBigChest;
  }

  private nextEntityId(prefix: string): string {
    this.entitySeq += 1;
    return `${prefix}_${this.entitySeq}`;
  }

  private createSignatureHost(): SignatureStepHost {
    return {
      enemies: this.enemies,
      chests: this.chests,
      slashEffects: this.slashEffects,
      playerDamage: this.playerSignatureBaseDamage,
      playerAttackRange: this.playerCombat.attackRange,
      hitFlashEnabled: this.hitFlashEnabled,
      activeBlessings: this.activeBlessings,
      nextEntityId: (prefix) => this.nextEntityId(prefix),
      damageChest: (chest, damage, oneHitKill, callbacks) =>
        this.damageChest(chest, damage, oneHitKill, callbacks),
      damageEnemy: (opts) => this.damageEnemy(opts),
    };
  }

  private updateSignatureSkills(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    stats: ComputedStats,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): { changed: boolean; openedBigChest: boolean } {
    return this.signatureSkills.update({
      host: this.createSignatureHost(),
      dtSec,
      layout,
      player,
      biomeId,
      stats,
      oneHitKill,
      dropRateMult,
      callbacks,
      rng,
    });
  }

  private updateTraps(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    biomeOrder: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    if (this.playerTrapSlowTimerSec > 0) {
      this.playerTrapSlowTimerSec = Math.max(0, this.playerTrapSlowTimerSec - dtSec);
    }
    const isHubRoom = layout.roomKind === 'hub';
    const hasActiveBoss = this.enemies.some((e) => e.isBoss && e.hp > 0);
    return updateActiveTraps(this.traps, {
      dtSec,
      layout,
      player,
      godMode,
      difficultyConfig: this.difficultyConfig,
      biomeOrder,
      isHubRoom,
      hasActiveBoss,
      currentEnemyProjectileCount: this.enemyProjectiles.length,
      getEnemyProjectileCount: () => this.enemyProjectiles.length,
      trapBurstState: this.trapBurstState,
      emitTrapProjectile: (spec) => {
        this.enemyProjectiles.push({
          id: this.nextEntityId('trap_proj'),
          x: spec.x,
          y: spec.y,
          vx: spec.vx,
          vy: spec.vy,
          radius: spec.radius,
          damage: spec.damage,
          color: spec.color,
          remainingSec: spec.remainingSec,
        });
      },
      callbacks,
      rng,
      damagePlayer: (amount) => this.damagePlayer(amount, player, godMode, callbacks, 'trap'),
      applyPlayerTrapSlow: (durationSec) => {
        this.playerTrapSlowTimerSec = Math.max(this.playerTrapSlowTimerSec, durationSec);
      },
    });
  }

  private updateEnemyProjectiles(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
  ): boolean {
    let defeated = false;
    const rl = this.rogueliteCtx;
    const baseSpeedMult = rl ? rl.enemyBulletSpeedMult : 1;
    const hasSlowAura = Boolean(rl?.activeEffects.has('bullet_slow_aura'));
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i -= 1) {
      if (i >= this.enemyProjectiles.length) {
        i = this.enemyProjectiles.length;
        continue;
      }
      const proj = this.enemyProjectiles[i];
      if (!proj) continue;
      let speedMult = baseSpeedMult;
      if (hasSlowAura && Math.hypot(player.x - proj.x, player.y - proj.y) <= 190) {
        speedMult *= 0.75;
      }
      proj.x += proj.vx * dtSec * speedMult;
      proj.y += proj.vy * dtSec * speedMult;
      proj.remainingSec -= dtSec;

      const outOfBounds =
        proj.x < layout.wallThickness ||
        proj.x > layout.width - layout.wallThickness ||
        proj.y < layout.wallThickness ||
        proj.y > layout.height - layout.wallThickness;

      let hitWall = outOfBounds;
      const ignoreInternalObstacles = rl !== null && Boolean(proj.isBossProjectile);
      if (!hitWall && !ignoreInternalObstacles) {
        for (const obs of layout.obstacles) {
          if (obs.solid && distancePointToRect(proj.x, proj.y, obs) <= proj.radius) {
            hitWall = true;
            break;
          }
        }
      }

      if (proj.remainingSec <= 0 || hitWall) {
        const last = this.enemyProjectiles.pop()!;
        if (i < this.enemyProjectiles.length) {
          this.enemyProjectiles[i] = last;
        }
        continue;
      }

      if (Math.hypot(player.x - proj.x, player.y - proj.y) <= player.radius + proj.radius) {
        const last = this.enemyProjectiles.pop()!;
        if (i < this.enemyProjectiles.length) {
          this.enemyProjectiles[i] = last;
        }
        if (
          this.damagePlayer(
            proj.damage,
            player,
            godMode,
            callbacks,
            'projectile',
            Boolean(proj.isBossProjectile),
          )
        ) {
          defeated = true;
        }
      }
    }
    return defeated;
  }

  private scaleIngredientDropQuantity(baseQuantity: number): number {
    const mult = this.difficultyConfig.ingredientDropMult;
    if (mult === 1 || baseQuantity <= 0) {
      return baseQuantity;
    }
    const raw = baseQuantity * mult + this.ingredientDropCarryFrac;
    const granted = Math.floor(raw + 1e-9);
    this.ingredientDropCarryFrac = Math.max(0, raw - granted);
    return granted;
  }

  private spawnGuaranteedDrop(
    enemy: EnemyEntity,
    dropRateMult: number,
    rng: () => number,
    overrideAngle?: number,
    overridePopSpeed?: number,
    forceGuaranteed: boolean = false,
  ): void {
    const def = ENEMIES_BY_ID.get(enemy.defId);
    if (!def) return;

    const { ingredientId, minQty, maxQty, dropChance } = def.guaranteedDrop;
    let quantity: number;
    if (forceGuaranteed) {
      const span = Math.max(0, maxQty - minQty);
      quantity = Math.max(1, minQty + Math.floor(rng() * (span + 1)));
    } else {
      const baseChance = dropChance ?? BASE_ENEMY_INGREDIENT_DROP_CHANCE;
      const rawChance =
        dropRateMult >= 1
          ? baseChance + (dropRateMult - 1)
          : baseChance * Math.max(0, dropRateMult);
      const effectiveChance = Math.min(MAX_NORMAL_ENEMY_DROP_CHANCE, rawChance);
      if (rng() >= effectiveChance) return;
      const span = Math.max(0, maxQty - minQty);
      const baseQty = minQty + Math.floor(rng() * (span + 1));
      // Only debug multipliers pushing well past normal gameplay add stack qty onto the same orb
      const debugExtra = dropRateMult >= 2.5 ? Math.floor(dropRateMult - 1.5) : 0;
      quantity = baseQty + debugExtra;
    }
    quantity = this.scaleIngredientDropQuantity(quantity);
    if (quantity <= 0) return;

    const angle = overrideAngle ?? rng() * Math.PI * 2;
    const popSpeed = overridePopSpeed ?? 95 + rng() * 55;
    this.entitySeq += 1;
    this.lootDrops.push({
      id: `loot_${this.entitySeq}`,
      ingredientId,
      quantity,
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(angle) * popSpeed,
      vy: Math.sin(angle) * popSpeed,
      ageSec: 0,
      magnetized: false,
    });
  }

  /** Bursts radial ingredient drops + probabilistic Seasoning Bag pickup when a Golden Elite falls. */
  private spawnEliteLootBurst(enemy: EnemyEntity, dropRateMult: number, rng: () => number): void {
    const burstCount = ELITE_ENEMY_CONFIG.ingredientBurstCount;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < burstCount; i += 1) {
      const fanAngle = baseAngle + (i * Math.PI * 2) / burstCount + (rng() - 0.5) * 0.35;
      const popSpeed = 120 + rng() * 55;
      this.spawnGuaranteedDrop(enemy, dropRateMult, rng, fanAngle, popSpeed, true);
    }

    if (ELITE_ENEMY_CONFIG.bonusSpiceBags > 0 && rng() < ELITE_ENEMY_CONFIG.bonusSpiceChance) {
      this.entitySeq += 1;
      const spiceAngle = baseAngle + Math.PI / burstCount;
      this.seasoningBags.push({
        id: `elite_spice_${this.entitySeq}`,
        x: enemy.x + Math.cos(spiceAngle) * 18,
        y: enemy.y + Math.sin(spiceAngle) * 18,
        radius: 16,
        quantity: ELITE_ENEMY_CONFIG.bonusSpiceBags,
        ageSec: 0,
        magnetized: false,
        collected: false,
      });
    } else if (rng() < EMBER_CHARCOAL_CONFIG.eliteFallbackChance) {
      this.entitySeq += 1;
      const charcoalAngle = baseAngle + Math.PI / burstCount;
      this.emberCharcoalDrops.push({
        id: `elite_charcoal_${this.entitySeq}`,
        kind: 'ember_charcoal',
        x: enemy.x + Math.cos(charcoalAngle) * 18,
        y: enemy.y + Math.sin(charcoalAngle) * 18,
        radius: 16,
        quantity: 1,
        ageSec: 0,
        magnetized: false,
        collected: false,
      });
    }

    if (this.skillEmberCharcoalDropBonus > 0 && rng() < this.skillEmberCharcoalDropBonus) {
      this.entitySeq += 1;
      const bonusAngle = baseAngle - Math.PI / burstCount;
      this.emberCharcoalDrops.push({
        id: `elite_charcoal_bonus_${this.entitySeq}`,
        kind: 'ember_charcoal',
        x: enemy.x + Math.cos(bonusAngle) * 22,
        y: enemy.y + Math.sin(bonusAngle) * 22,
        radius: 16,
        quantity: 1,
        ageSec: 0,
        magnetized: false,
        collected: false,
      });
    }
  }

  /** Bursts 5 radial high-tier ingredients + 2 guaranteed Seasoning Bags when a Layer 4 Biome Boss falls. */
  private spawnBossLootBurst(enemy: EnemyEntity, dropRateMult: number, rng: () => number): void {
    const bossDef = enemy.bossId ? BIOME_BOSSES_BY_ID.get(enemy.bossId) : null;
    const burstCount = bossDef?.burstIngredientCount ?? 5;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < burstCount; i += 1) {
      const fanAngle = baseAngle + (i * Math.PI * 2) / burstCount + (rng() - 0.5) * 0.22;
      const popSpeed = 145 + rng() * 65;
      this.spawnGuaranteedDrop(enemy, dropRateMult, rng, fanAngle, popSpeed, true);
    }

    const spiceCount = bossDef?.bonusSpiceBags ?? 2;
    for (let s = 0; s < spiceCount; s += 1) {
      this.entitySeq += 1;
      const a = baseAngle + ((s + 0.5) * Math.PI * 2) / Math.max(1, spiceCount);
      this.seasoningBags.push({
        id: `boss_spice_${this.entitySeq}`,
        x: enemy.x + Math.cos(a) * 28,
        y: enemy.y + Math.sin(a) * 28,
        radius: 16,
        quantity: 1,
        ageSec: 0,
        magnetized: false,
        collected: false,
      });
    }

    if (this.skillEmberCharcoalDropBonus > 0) {
      let bossBonusCharcoal = 0;
      for (let r = 0; r < EMBER_CHARCOAL_CONFIG.bossBonusDropRolls; r += 1) {
        if (rng() < this.skillEmberCharcoalDropBonus) {
          bossBonusCharcoal += 1;
        }
      }
      if (bossBonusCharcoal > 0) {
        this.spawnScatteredEmberCharcoal(enemy.x, enemy.y, bossBonusCharcoal, rng);
      }
    }
  }

  private updateEnemies(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    biomeOrder: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    const rl = this.rogueliteCtx;
    const rogueliteShooterConfig = rl
      ? {
          enabled: true,
          stageIndex: rl.stageIndex,
          bulletDamage: 17,
          bulletSpeed: 205 + rl.stageIndex * 9,
          maxRoomProjectiles: Math.min(36, 18 + rl.stageIndex * 2),
        }
      : undefined;
    const rogueliteLungeConfig: RogueliteLungeConfig | undefined = rl
      ? {
          enabled: true,
          stageIndex: rl.stageIndex,
          triggerRangePx: 215,
          telegraphSec: Math.max(0.52, 0.66 - (rl.stageIndex - 1) * 0.02),
          lungeDurationSec: 0.28,
          lungeSpeed: Math.min(430, 335 + (rl.stageIndex - 1) * 14),
          cooldownSec: Math.max(2.6, 3.6 - (rl.stageIndex - 1) * 0.14),
          initialDelaySec: 1.0,
          damage: Math.max(6, Math.round(14 * rl.enemyDamageMult)),
          maxConcurrentChargers: rl.stageIndex >= 6 ? 4 : rl.stageIndex >= 3 ? 3 : 2,
          activeMeleeDamageMult: rl.enemyDamageMult,
          bossDirectDamageMult: ROGUELITE_BOSS_DIRECT_DAMAGE_MULT * rl.enemyDamageMult,
          bossDirectDamageMin: ROGUELITE_BOSS_DIRECT_DAMAGE_MIN,
        }
      : undefined;
    return updateEnemiesAI({
      dtSec,
      layout,
      player,
      enemies: this.enemies,
      enemyProjectiles: this.enemyProjectiles,
      enemyGrid: this.enemyGrid,
      godMode,
      difficultyConfig: this.difficultyConfig,
      biomeOrder,
      rogueliteShooterConfig,
      rogueliteLungeConfig,
      fireProjectileFan: (source, centerAngleRad, count, spreadRad, speed, damage, color) => {
        emitBossProjectileFan(
          this.enemyProjectiles,
          () => this.nextEntityId('elite_proj'),
          source,
          centerAngleRad,
          count,
          spreadRad,
          speed,
          damage,
          color,
        );
      },
      callbacks,
      rng,
      nextEntityId: (prefix) => this.nextEntityId(prefix),
      damagePlayer: (amount, isBossSource) =>
        this.damagePlayer(amount, player, godMode, callbacks, 'enemy', Boolean(isBossSource)),
      clampCircleInArena: (body, radius, l) => this.clampCircleInArena(body, radius, l),
    });
  }

  private updateLootDrops(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    pickupRadius: number,
    callbacks: CombatStepCallbacks,
    victoryLootVacuum: boolean = false,
  ): boolean {
    let pickedAny = false;
    const popDecay = Math.exp(-8 * dtSec);

    for (let i = this.lootDrops.length - 1; i >= 0; i -= 1) {
      const drop = this.lootDrops[i]!;
      drop.ageSec += dtSec;

      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const dist = Math.hypot(dx, dy);

      if (drop.ageSec >= LOOT_POP_SETTLE_SEC && (dist <= pickupRadius || victoryLootVacuum)) {
        drop.magnetized = true;
      }

      if (drop.magnetized && dist > 1e-3) {
        const pullSpeed = victoryLootVacuum ? VICTORY_LOOT_VACUUM_SPEED : LOOT_MAGNET_SPEED;
        drop.vx = (dx / dist) * pullSpeed;
        drop.vy = (dy / dist) * pullSpeed;
      } else {
        drop.vx *= popDecay;
        drop.vy *= popDecay;
      }

      drop.x += drop.vx * dtSec;
      drop.y += drop.vy * dtSec;
      this.clampCircleInArena(drop, 12, layout);

      const postDist = Math.hypot(player.x - drop.x, player.y - drop.y);
      if (drop.ageSec >= LOOT_POP_SETTLE_SEC && postDist <= player.radius + 14) {
        const last = this.lootDrops.pop()!;
        if (i < this.lootDrops.length) {
          this.lootDrops[i] = last;
        }
        if (this.isRogueliteLootDrop(drop)) {
          if (this.rogueliteCtx) {
            const gold = drop.rogueliteGold ?? 0;
            const xp = drop.rogueliteXp ?? 0;
            this.rogueliteCtx.onRogueliteLootPicked(gold, xp, drop.x, drop.y);
            callbacks.onPlaySfx('pickup');
            pickedAny = true;
          }
        } else {
          callbacks.onLootPicked(drop.ingredientId, drop.quantity);
          callbacks.onPlaySfx('pickup');
          const ing = INGREDIENTS_BY_ID.get(drop.ingredientId);
          callbacks.onFloatingText(
            player.x,
            player.y - player.radius - 16,
            `+${drop.quantity} ${ing?.visual.icon ?? '🧺'}`,
            '#86efac',
          );
          pickedAny = true;
        }
      }
    }

    return pickedAny;
  }

  private clampCircleInArena(
    pos: { x: number; y: number },
    radius: number,
    layout: SceneLayout,
  ): void {
    const minX = Math.max(
      layout.wallThickness + radius,
      (layout.walkableMinX ?? layout.wallThickness) + radius,
    );
    const maxX = Math.max(
      minX,
      Math.min(
        layout.width - layout.wallThickness - radius,
        (layout.walkableMaxX ?? layout.width - layout.wallThickness) - radius,
      ),
    );
    const minY = Math.max(
      layout.wallThickness + radius,
      (layout.walkableMinY ?? layout.wallThickness) + radius,
    );
    const maxY = Math.max(
      minY,
      Math.min(
        layout.height - layout.wallThickness - radius,
        (layout.walkableMaxY ?? layout.height - layout.wallThickness) - radius,
      ),
    );

    for (const obstacle of layout.obstacles) {
      if (!obstacle.solid) continue;
      resolveCircleVsRect(pos, radius, obstacle);
    }
    pos.x = Math.max(minX, Math.min(maxX, Number.isFinite(pos.x) ? pos.x : minX));
    pos.y = Math.max(minY, Math.min(maxY, Number.isFinite(pos.y) ? pos.y : minY));
  }
}
