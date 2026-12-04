import {
  COMPACT_CONE_MAX_DEG,
  ELITE_ENEMY_CONFIG,
  LAYER_TRANSITION_IFRAMES_SEC,
  PLAYER_BASE_STATS,
} from '@/config/constants';
import {
  BIOME_BOSSES_BY_ID,
  DEFAULT_WEAPON_ID,
  ENEMIES_BY_ID,
  getWeaponDef,
  INGREDIENTS,
  INGREDIENTS_BY_ID,
  NEUTRAL_BLESSING_MODIFIERS,
  RECIPES_BY_ID,
  SIGNATURE_SKILLS_BY_ID,
  type AggregatedBlessingModifiers,
  type BiomeId,
  type BossId,
  type SignatureSkillId,
  type WeaponDef,
  type WeaponId,
} from '@/data';
import type { CombatComponent, HealthComponent } from '@/game/components';
import type {
  ActiveTrapEntity,
  DungeonChestEntity,
  DungeonCurioEntity,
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
import { getEnemyDeathSfx, type SfxKind } from '@/game/core/SoundManager';
import { SpatialHash } from '@/game/core/SpatialHash';
import {
  distancePointToRect,
  resolveCircleVsRect,
  type PlayerSpatialState,
} from './MovementSystem';
import type { ComputedStats } from './ProgressionSystem';
import type { IGameSystem } from './types';

const SLASH_EFFECT_DURATION_SEC = 0.16;
const ENEMY_HIT_FLASH_SEC = 0.1;
const ENEMY_KNOCKBACK_SPEED = 260;
const PLAYER_IFRAMES_SEC = 0.95;
const PLAYER_HIT_FLASH_SEC = 0.16;
const LOOT_POP_SETTLE_SEC = 0.16;
const LOOT_MAGNET_SPEED = 410;
const SPATULA_HIT_RADIUS = 18;
const ENEMY_SEPARATION_STRENGTH = 110;
const SEWER_STREAM_PUSH_SPEED = 145;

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
  const {
    targetX,
    targetY,
    targetRadius,
    originX,
    originY,
    aimAngleRad,
    arcDeg,
    range,
  } = options;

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
  const halfArcRad = ((arcDeg * Math.PI) / 180) / 2;
  const angularSlack = Math.asin(Math.min(1, targetRadius / dist));

  return delta <= halfArcRad + angularSlack;
}

export interface CombatStepCallbacks {
  readonly onLootPicked: (ingredientId: string, quantity: number) => void;
  readonly onEnemyDefeated: (
    enemyDefId: string,
    meta?: {
      readonly isElite: boolean;
      readonly isBoss?: boolean;
      readonly bossId?: BossId;
      readonly x: number;
      readonly y: number;
    },
  ) => void;
  readonly onTryConsumeShield?: () => boolean;
  readonly onChestOpened: (chest: DungeonChestEntity) => void;
  readonly onCurioOpened?: (curio: DungeonCurioEntity) => void;
  readonly onSpiceBagCollected?: (quantity: number) => void;
  readonly onScrollCollected: (recipeId: string) => void;
  readonly onSpawnerEmitChild: (parent: EnemyEntity) => void;
  readonly onSignatureTriggered: (skillId: SignatureSkillId) => void;
  readonly onWokFeverTriggered?: (durationSec: number) => void;
  readonly onPlaySfx: (kind: SfxKind, worldX?: number) => void;
  readonly onHitStop: (durationSec: number) => void;
  readonly onCameraShake: (intensity: number, durationSec: number) => void;
  readonly onDirectionalKick?: (dx: number, dy: number, magnitudePx: number) => void;
  readonly onSlashTrail?: (options: {
    x: number;
    y: number;
    aimAngleRad: number;
    arcRad: number;
    range: number;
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
      targetKey?: string;
      numericValue?: number;
      prefix?: string;
    },
  ) => void;
}

export interface CombatStepResult {
  readonly changed: boolean;
  readonly playerDefeated: boolean;
  readonly openedBigChest: boolean;
  readonly enteredDescentPortal: boolean;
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

  readonly enemies: EnemyEntity[] = [];
  readonly enemyProjectiles: EnemyProjectileEntity[] = [];
  readonly traps: ActiveTrapEntity[] = [];
  readonly lootDrops: LootDropEntity[] = [];
  readonly slashEffects: SlashArcEffect[] = [];
  readonly chests: DungeonChestEntity[] = [];
  readonly curios: DungeonCurioEntity[] = [];
  readonly scrolls: RecipeScrollEntity[] = [];
  readonly seasoningBags: SeasoningBagPickupEntity[] = [];
  readonly rollingPins: RollingPinProjectile[] = [];
  readonly lightningBolts: LightningBoltVisual[] = [];
  readonly thrownHammers: ThrownHammerProjectile[] = [];
  readonly hammerSlams: HammerSlamVisual[] = [];
  descentPortal: LayerPortalEntity | null = null;

  private eventBus: EventBus | null = null;
  private entitySeq = 0;
  private hitFlashEnabled = true;
  private readonly enemyGrid = new SpatialHash<EnemyEntity>(64);
  private readonly reusableSpatulaBuffer: OrbitingSpatulaPos[] = [];

  // Signature skill runtime timers & synergies
  private chainLightningCooldownSec = 0.8;
  private rollingPinCooldownSec = 1.2;
  private hammerCooldownSec = 1.6;
  private adrenalineTimerSec = 0;
  private spatulaAngleRad = 0;
  private activeMasterSpiceLevel = 0;
  private activeBlessings: AggregatedBlessingModifiers = NEUTRAL_BLESSING_MODIFIERS;
  private equippedWeapon: WeaponDef = getWeaponDef(DEFAULT_WEAPON_ID);
  private meleeSwingCount = 0;
  private readonly spatulaHitCooldowns = new Map<string, number>();

  // Wok Fever combo & burst runtime state (persists across layer transitions; resets per run)
  private comboCount = 0;
  private comboTimerSec = 0;
  private feverTimerSec = 0;
  private nextFeverThreshold = WOK_FEVER_FIRST_THRESHOLD;
  /** Brief sticky-honey puddle slow timer (Biome 7 boiling_wax_drop: -22% move speed, 0 dmg). */
  private playerTrapSlowTimerSec = 0;

  init(eventBus: EventBus): void {
    this.eventBus = eventBus;
  }

  update(_dtSec: number): void {
    // Driven via stepCombat() during active dungeon runs.
  }

  setHitFlashEnabled(enabled: boolean): void {
    this.hitFlashEnabled = enabled;
  }

  setActiveBlessings(blessings: AggregatedBlessingModifiers): void {
    this.activeBlessings = blessings;
  }

  setEquippedWeapon(weaponId: WeaponId): void {
    this.equippedWeapon = getWeaponDef(weaponId);
    if (this.comboCount === 0) {
      this.nextFeverThreshold = this.getFirstFeverThreshold();
    }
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
      callbacks.onFloatingText(
        originX,
        originY - 46,
        '🔥 猛火狂热！攻速+10% 移速+6%',
        '#fb923c',
        { isCrit: true },
      );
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
      'onChestOpened' | 'onPlaySfx' | 'onCameraShake' | 'onParticles' | 'onFloatingText' | 'onSpiceBagCollected'
    >,
  ): boolean {
    const bigChest = this.chests.find((c) => c.isBigChest && !c.opened);
    if (!bigChest) return false;
    bigChest.hp = 0;
    return this.openChest(bigChest, callbacks as CombatStepCallbacks);
  }

  getAdrenalineRemainingSec(): number {
    return this.adrenalineTimerSec;
  }

  /** Grants brief invulnerability during layer transitions (matches Steam QoL patch). */
  grantTransitionInvulnerability(
    durationSec: number = LAYER_TRANSITION_IFRAMES_SEC,
  ): void {
    this.playerHealth.invulnerableTimerSec = Math.max(
      this.playerHealth.invulnerableTimerSec,
      Math.max(0, durationSec),
    );
  }

  syncPlayerStats(
    stats: ComputedStats,
    damageDebugMult: number = 1,
    compactCone: boolean = false,
    layerDamageMult: number = 1,
    blessings: AggregatedBlessingModifiers = this.activeBlessings,
  ): void {
    this.activeBlessings = blessings;
    const weapon = this.equippedWeapon;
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

    let effectiveArc = weapon.forceFullCircle
      ? 360
      : Math.max(
          46,
          Math.min(360, stats.attackArcDeg + blessings.arcBonusDeg + weapon.arcDeltaDeg),
        );
    let compactDmgMult = 1;
    let compactRangeBonus = 0;
    if (compactCone && !weapon.forceFullCircle && effectiveArc > COMPACT_CONE_MAX_DEG) {
      const excessRatio = (effectiveArc - COMPACT_CONE_MAX_DEG) / 135;
      effectiveArc = COMPACT_CONE_MAX_DEG;
      compactDmgMult = 1 + excessRatio * 0.15;
      compactRangeBonus = Math.round(excessRatio * 10);
    } else if (weapon.forceFullCircle) {
      const investedArc = stats.attackArcDeg + blessings.arcBonusDeg;
      if (investedArc > COMPACT_CONE_MAX_DEG) {
        const excessRatio = Math.min(1.2, (investedArc - COMPACT_CONE_MAX_DEG) / 135);
        compactDmgMult = 1 + excessRatio * 0.12;
      }
    }

    this.playerCombat.damage = Math.max(
      1,
      Math.round(
        stats.damage *
          weapon.damageMult *
          compactDmgMult *
          Math.max(1, layerDamageMult) *
          Math.max(0.5, blessings.damageMult) *
          Math.max(0.25, damageDebugMult),
      ),
    );
    this.playerCombat.attackCooldownSec = Math.max(
      0.08,
      stats.attackCooldownSec /
        (Math.max(0.5, blessings.attackSpeedMult) * Math.max(0.5, weapon.attackSpeedMult)),
    );
    this.playerCombat.attackArcDeg = effectiveArc;
    this.playerCombat.attackRange = Math.max(
      52,
      stats.attackRange + compactRangeBonus + blessings.rangeBonusPx + weapon.rangeDeltaPx,
    );
  }

  /**
   * Collects every unpicked loot drop currently on the floor into inventory.
   * Called before layer transition or run settlement so zero ingredients are lost.
   */
  collectAllRemainingLoot(
    onLootPicked: (ingredientId: string, quantity: number) => void,
  ): number {
    let collectedCount = 0;
    for (let i = 0; i < this.lootDrops.length; i += 1) {
      const drop = this.lootDrops[i]!;
      onLootPicked(drop.ingredientId, drop.quantity);
      collectedCount += drop.quantity;
    }
    this.lootDrops.length = 0;
    return collectedCount;
  }

  /**
   * Finds the aim angle toward the nearest active enemy (or unbroken destructible chest)
   * within `maxRange`, powering optional smart auto-aim.
   */
  findNearestTargetAngle(
    originX: number,
    originY: number,
    maxRange: number,
  ): number | null {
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
    const regularChestMaxRange = Math.min(
      maxRange,
      this.playerCombat.attackRange + 38,
    );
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
    this.rollingPins.length = 0;
    this.lightningBolts.length = 0;
    this.thrownHammers.length = 0;
    this.hammerSlams.length = 0;
    this.spatulaHitCooldowns.clear();
    this.enemyGrid.clear();
    this.descentPortal = null;
    this.playerTrapSlowTimerSec = 0;
  }

  resetRun(): void {
    this.clearLayerEntities();
    this.activeBlessings = NEUTRAL_BLESSING_MODIFIERS;
    this.meleeSwingCount = 0;
    this.entitySeq = 0;
    this.chainLightningCooldownSec = 0.8;
    this.rollingPinCooldownSec = 1.2;
    this.hammerCooldownSec = 1.6;
    this.adrenalineTimerSec = 0;
    this.spatulaAngleRad = 0;
    this.comboCount = 0;
    this.comboTimerSec = 0;
    this.feverTimerSec = 0;
    this.nextFeverThreshold = this.getFirstFeverThreshold();

    this.playerHealth.current = this.playerHealth.max;
    this.playerHealth.invulnerableTimerSec = 0;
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

  getSignatureCooldownRatios(
    unlocked: readonly SignatureSkillId[],
    signatureCooldownMult: number = 1,
    rollingTurboLevel: number = 0,
  ): Readonly<Record<SignatureSkillId, number>> {
    const cdMult = Math.max(0.45, signatureCooldownMult);
    const pinTurboCdMult = Math.max(0.55, 1 - Math.max(0, rollingTurboLevel) * 0.12);
    const lightningMax =
      (SIGNATURE_SKILLS_BY_ID.get('chain_lightning')?.baseCooldownSec ?? 2.2) *
      cdMult;
    const pinMax =
      (SIGNATURE_SKILLS_BY_ID.get('rolling_pin')?.baseCooldownSec ?? 4.5) *
      cdMult *
      pinTurboCdMult;
    const hammerMax =
      (SIGNATURE_SKILLS_BY_ID.get('schnitzel_hammer')?.baseCooldownSec ?? 5.5) *
      cdMult;
    return {
      chain_lightning: unlocked.includes('chain_lightning')
        ? Math.max(0, Math.min(1, this.chainLightningCooldownSec / lightningMax))
        : 0,
      rolling_pin: unlocked.includes('rolling_pin')
        ? Math.max(0, Math.min(1, this.rollingPinCooldownSec / pinMax))
        : 0,
      schnitzel_hammer: unlocked.includes('schnitzel_hammer')
        ? Math.max(0, Math.min(1, this.hammerCooldownSec / hammerMax))
        : 0,
      spinning_spatulas: 0,
    };
  }

  getOrbitingSpatulas(
    playerX: number,
    playerY: number,
    unlocked: readonly SignatureSkillId[],
    signatureMasteryLevel: number = 0,
    spatulaStormLevel: number = 0,
  ): readonly OrbitingSpatulaPos[] {
    this.reusableSpatulaBuffer.length = 0;
    if (!unlocked.includes('spinning_spatulas')) {
      return this.reusableSpatulaBuffer;
    }
    const def = SIGNATURE_SKILLS_BY_ID.get('spinning_spatulas');
    const baseCount = def?.params['spatulaCount'] ?? 2;
    const count = Math.min(
      6,
      baseCount +
        Math.floor(Math.max(0, signatureMasteryLevel) / 2) +
        Math.max(0, spatulaStormLevel),
    );
    const radius = def?.params['orbitRadius'] ?? 72;
    for (let i = 0; i < count; i += 1) {
      const a = this.spatulaAngleRad + (i * Math.PI * 2) / count;
      this.reusableSpatulaBuffer.push({
        x: playerX + Math.cos(a) * radius,
        y: playerY + Math.sin(a) * radius,
        angleRad: a,
      });
    }
    return this.reusableSpatulaBuffer;
  }

  clearAllEnemies(options: {
    biomeId: BiomeId;
    dropRateMult?: number;
    callbacks: Pick<
      CombatStepCallbacks,
      'onEnemyDefeated' | 'onFloatingText'
    >;
    rng?: () => number;
  }): number {
    const { biomeId, dropRateMult = 1, callbacks, rng = Math.random } = options;
    const defeatedCount = this.enemies.length;
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      this.enemies.splice(i, 1);
      callbacks.onFloatingText(
        enemy.x,
        enemy.y - enemy.radius - 6,
        `-${enemy.hp}`,
        '#fef08a',
      );
      this.eventBus?.emit('enemy:killed', {
        enemyId: enemy.defId,
        biomeId,
        x: enemy.x,
        y: enemy.y,
      });
      callbacks.onEnemyDefeated(enemy.defId, {
        isElite: Boolean(enemy.isElite),
        isBoss: Boolean(enemy.isBoss),
        bossId: enemy.bossId,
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
    }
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
    blessings?: AggregatedBlessingModifiers;
    callbacks: CombatStepCallbacks;
    rng?: () => number;
  }): CombatStepResult {
    const {
      dtSec,
      layout,
      player,
      stats,
      attackRequested,
      biomeId,
      godMode,
      oneHitKill,
      dropRateMult,
      blessings = this.activeBlessings,
      callbacks,
      rng = Math.random,
    } = options;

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
              0.35,
              stats.signatureCooldownMult * blessings.sigCdMult,
            ),
            signaturePowerMult: stats.signaturePowerMult * blessings.sigPowerMult,
          }
        : stats;

    if (this.adrenalineTimerSec > 0) {
      this.adrenalineTimerSec = Math.max(0, this.adrenalineTimerSec - dtSec);
    }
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
        (this.adrenalineTimerSec > 0 ? 1.15 : 1) *
        (this.feverTimerSec > 0 ? 1 + WOK_FEVER_ATK_SPEED_BONUS : 1);
      this.playerCombat.cooldownRemainingSec = Math.max(
        0,
        this.playerCombat.cooldownRemainingSec - dtSec * cdRate,
      );
    }
    if (this.playerHealth.invulnerableTimerSec > 0) {
      this.playerHealth.invulnerableTimerSec = Math.max(
        0,
        this.playerHealth.invulnerableTimerSec - dtSec,
      );
    }
    if (this.playerHealth.hitFlashTimerSec > 0) {
      this.playerHealth.hitFlashTimerSec = Math.max(
        0,
        this.playerHealth.hitFlashTimerSec - dtSec,
      );
    }

    // Decay transient visual effects
    for (let i = this.slashEffects.length - 1; i >= 0; i -= 1) {
      const fx = this.slashEffects[i]!;
      fx.elapsedSec += dtSec;
      if (fx.elapsedSec >= fx.durationSec) this.slashEffects.splice(i, 1);
    }
    for (let i = this.lightningBolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.lightningBolts[i]!;
      bolt.remainingSec -= dtSec;
      if (bolt.remainingSec <= 0) this.lightningBolts.splice(i, 1);
    }
    for (let i = this.hammerSlams.length - 1; i >= 0; i -= 1) {
      const slam = this.hammerSlams[i]!;
      slam.elapsedSec += dtSec;
      if (slam.elapsedSec >= slam.durationSec) this.hammerSlams.splice(i, 1);
    }

    this.activeMasterSpiceLevel = Math.max(0, stats.masterSpiceLevel);

    // 1) Player sweeping-cone attack (+ smash open chests + multi-kill sweep crit)
    let openedBigChest = false;
    if (attackRequested && this.playerCombat.cooldownRemainingSec <= 0) {
      if (
        this.executeSweepAttack(
          player,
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

    // 2) Active & passive Signature Skills (Chain Lightning, Rolling Pin + Adrenaline, Twin Hammer, Spatulas)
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

    // 3) Biome-specific environmental hazards (sewer_stream, falling_rock)
    if (this.updateTraps(dtSec, layout, player, godMode, callbacks, rng)) {
      playerDefeated = true;
      changed = true;
    }

    // 4) Enemy AI (peaceful wander/herd, spawner, snapping plant, ranged, charger, Layer 4 Boss + biome quirks)
    if (this.updateEnemies(dtSec, layout, player, godMode, callbacks, rng)) {
      playerDefeated = true;
      changed = true;
    }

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
    for (let i = this.seasoningBags.length - 1; i >= 0; i -= 1) {
      const bag = this.seasoningBags[i]!;
      if (bag.collected) {
        this.seasoningBags.splice(i, 1);
        continue;
      }
      bag.ageSec += dtSec;
      const dx = player.x - bag.x;
      const dy = player.y - bag.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= Math.max(effectivePickupRadius, 92)) {
        bag.magnetized = true;
      }
      if (bag.magnetized && dist > 1e-3) {
        const pull = Math.min(dist, LOOT_MAGNET_SPEED * dtSec);
        bag.x += (dx / dist) * pull;
        bag.y += (dy / dist) * pull;
      }
      if (dist <= player.radius + bag.radius + 8) {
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

    // 8) Recipe Scrolls
    for (let i = this.scrolls.length - 1; i >= 0; i -= 1) {
      const scroll = this.scrolls[i]!;
      if (scroll.collected) continue;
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
          portal.channelSec = Math.min(
            portal.channelRequiredSec,
            portal.channelSec + dtSec,
          );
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
      `-${applied}`,
      chest.isBigChest ? '#fde047' : '#86efac',
      { targetKey: chest.id, numericValue: applied, prefix: '-' },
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

  private openChest(
    chest: DungeonChestEntity,
    callbacks: CombatStepCallbacks,
  ): boolean {
    if (chest.opened) return false;
    chest.opened = true;
    chest.hp = 0;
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
      chest.isBigChest
        ? `👑 大宝箱 +${chest.greenGems} 💚`
        : `+${chest.greenGems} 💚`,
      '#4ade80',
      { isCrit: chest.isBigChest },
    );
    if (chest.isBigChest) {
      callbacks.onSpiceBagCollected?.(2);
      callbacks.onFloatingText(
        chest.x,
        chest.y - chest.radius - 30,
        '+2 🌶️ 香料袋',
        '#d8b4fe',
      );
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
        quantity: 1,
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
        callbacks.onSpiceBagCollected?.(2);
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
          '🌶️ +2 香料袋！',
          '#d8b4fe',
          { isCrit: true },
        );
        break;
      }
      case 'healing_soup_pot': {
        const healed = this.healPlayerAmount(25);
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
        const summary =
          lootPicked + spicePicked > 0
            ? `🧲 全图吸取 +${lootPicked + spicePicked}！`
            : '🧲 磁力吸尘波！';
        callbacks.onFloatingText(
          curio.x,
          curio.y - curio.radius - 14,
          summary,
          '#5eead4',
          { isCrit: true },
        );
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
          if (
            Math.hypot(enemy.x - curio.x, enemy.y - curio.y) <=
            blastRadius + enemy.radius
          ) {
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

  private damagePlayer(
    amount: number,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
  ): boolean {
    if (amount <= 0 || godMode || this.playerHealth.invulnerableTimerSec > 0) {
      return false;
    }
    if (callbacks.onTryConsumeShield?.()) {
      this.playerHealth.invulnerableTimerSec = PLAYER_IFRAMES_SEC;
      callbacks.onPlaySfx('crit', player.x);
      callbacks.onShockwave?.({
        x: player.x,
        y: player.y,
        radius: 44,
        color: '#38bdf8',
        durationSec: 0.28,
      });
      callbacks.onParticles?.({
        x: player.x,
        y: player.y,
        color: '#7dd3fc',
        count: 14,
        speed: 170,
        size: 5,
        lifeSec: 0.4,
        shape: 'spark',
      });
      callbacks.onFloatingText(
        player.x,
        player.y - player.radius - 14,
        '🛡️ 护盾格挡！',
        '#7dd3fc',
        { isCrit: true },
      );
      return false;
    }
    this.playerHealth.current = Math.max(0, this.playerHealth.current - amount);
    this.playerHealth.invulnerableTimerSec = PLAYER_IFRAMES_SEC;
    if (this.hitFlashEnabled) {
      this.playerHealth.hitFlashTimerSec = PLAYER_HIT_FLASH_SEC;
    }
    callbacks.onPlaySfx('hurt');
    callbacks.onCameraShake(5, 0.16);
    callbacks.onParticles?.({
      x: player.x,
      y: player.y,
      color: '#fb7185',
      count: 10,
      speed: 145,
      size: 4.5,
      lifeSec: 0.35,
      shape: 'spark',
    });
    callbacks.onFloatingText(
      player.x,
      player.y - player.radius - 10,
      `-${amount}`,
      '#fda4af',
    );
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

    // Blessing: Hunter Instinct bonus damage vs Elites & Biome Bosses
    if (
      (enemy.isElite || enemy.isBoss) &&
      this.activeBlessings.eliteBossDamageMult > 1
    ) {
      appliedDamage = Math.max(
        1,
        Math.round(appliedDamage * this.activeBlessings.eliteBossDamageMult),
      );
    }

    // Blessing: Crit Sear melee/hit critical strike roll
    if (
      !finalCrit &&
      !suppressChainSplash &&
      this.activeBlessings.critChance > 0 &&
      rng() < this.activeBlessings.critChance
    ) {
      finalCrit = true;
      appliedDamage = Math.max(
        1,
        Math.round(appliedDamage * this.activeBlessings.critMult),
      );
      displayColor = '#fb923c';
    }

    if (enemy.defId === 'clam_snapper' && enemy.shellClosed && !enemy.isBoss) {
      if (isSignature) {
        enemy.shellClosed = false;
        enemy.shellCycleSec = 0;
        callbacks.onFloatingText(
          enemy.x,
          enemy.y - enemy.radius - 22,
          '💥 破壳！',
          '#38bdf8',
        );
      } else {
        appliedDamage = Math.max(1, Math.round(appliedDamage * 0.65));
        displayColor = '#93c5fd';
      }
    }

    enemy.hp -= appliedDamage;
    if (this.hitFlashEnabled) {
      enemy.hitFlashTimerSec = ENEMY_HIT_FLASH_SEC;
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
    if (enemy.isBoss) {
      effectiveKnock *= 0.2;
    } else if (enemy.isElite) {
      effectiveKnock *= ELITE_ENEMY_CONFIG.knockbackResist;
    }

    // Blessing: Ember Splash hot-oil AoE burst on hit (+ Thunder Oil synergy: 100% on crit, +25% radius)
    const thunderOilProc = finalCrit && this.activeBlessings.critGuaranteedSplash;
    if (
      !suppressChainSplash &&
      (thunderOilProc ||
        (this.activeBlessings.splashChance > 0 &&
          rng() < this.activeBlessings.splashChance))
    ) {
      const splashDmg = Math.max(
        1,
        Math.round(
          appliedDamage * Math.max(0.25, this.activeBlessings.splashRatio),
        ),
      );
      const splashRadius = Math.round(
        84 * Math.max(1, this.activeBlessings.splashRadiusMult),
      );
      if (thunderOilProc) {
        callbacks.onShockwave?.({
          x: enemy.x,
          y: enemy.y,
          radius: splashRadius,
          color: '#eab308',
          durationSec: 0.26,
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
      for (let otherIdx = this.enemies.length - 1; otherIdx >= 0; otherIdx -= 1) {
        if (otherIdx === enemyIndex) continue;
        const other = this.enemies[otherIdx];
        if (!other) continue;
        if (
          Math.hypot(other.x - enemy.x, other.y - enemy.y) <=
          splashRadius + other.radius
        ) {
          this.damageEnemy({
            enemyIndex: otherIdx,
            damage: splashDmg,
            sourceX: enemy.x,
            sourceY: enemy.y,
            knockSpeed: 70,
            biomeId,
            dropRateMult,
            textColor: thunderOilProc ? '#fde047' : '#fdba74',
            suppressChainSplash: true,
            callbacks,
            rng,
          });
        }
      }
    }

    // Biome 3 Melon Boar: bouncy melon roll on hit + bowling splash into adjacent monsters!
    if (enemy.defId === 'melon_boar' && !enemy.isBoss && enemy.hp > 0) {
      effectiveKnock = Math.max(effectiveKnock, 195);
      if (!suppressChainSplash && dist > 1e-4) {
        const rollX = enemy.x + (dx / dist) * 46;
        const rollY = enemy.y + (dy / dist) * 46;
        for (let otherIdx = this.enemies.length - 1; otherIdx >= 0; otherIdx -= 1) {
          if (otherIdx === enemyIndex) continue;
          const other = this.enemies[otherIdx]!;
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
    if (enemy.defId === 'ink_squid' && !enemy.isBoss && enemy.hp > 0 && (enemy.inkDashSec ?? 0) <= 0) {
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

    if (dist > 1e-4) {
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
      finalCrit ? `-${appliedDamage}!` : `-${appliedDamage}`,
      displayColor,
      {
        isCrit: finalCrit,
        targetKey: enemy.id,
        numericValue: appliedDamage,
        prefix: '-',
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
      this.eventBus?.emit('enemy:killed', {
        enemyId: deadDefId,
        biomeId,
        x: deadX,
        y: deadY,
      });
      callbacks.onEnemyDefeated(deadDefId, {
        isElite: wasElite,
        isBoss: wasBoss,
        bossId: deadBossId,
        x: deadX,
        y: deadY,
      });
      callbacks.onPlaySfx(getEnemyDeathSfx(deadDefId), deadX);
      if (wasBoss || wasElite) {
        callbacks.onPlaySfx('chest', deadX);
      }
      if (this.hitFlashEnabled) {
        callbacks.onHitStop(wasBoss ? 0.085 : wasElite ? 0.055 : 0.032);
      }
      callbacks.onCameraShake(
        wasBoss ? 7.5 : wasElite ? 5.2 : 3.2,
        wasBoss ? 0.24 : wasElite ? 0.16 : 0.1,
      );
      const splatColor =
        enemyDef?.visual.fillColor ?? enemyDef?.visual.strokeColor ?? '#fef08a';
      callbacks.onDecal?.({
        x: deadX,
        y: deadY + enemy.radius * 0.45,
        radius: Math.max(14, enemy.radius * (wasBoss ? 1.35 : wasElite ? 1.15 : 0.95)),
        color: splatColor,
        kind:
          deadDefId === 'gummy_knight' || deadDefId === 'marshmallow_puff'
            ? 'sugar'
            : 'splat',
      });
      callbacks.onShockwave?.({
        x: deadX,
        y: deadY,
        radius: Math.max(26, enemy.radius * (wasBoss ? 3.2 : wasElite ? 2.4 : 1.9)),
        color: wasBoss ? '#fb923c' : wasElite ? '#facc15' : (enemyDef?.visual.strokeColor ?? '#fef08a'),
        durationSec: wasBoss ? 0.48 : wasElite ? 0.34 : 0.22,
      });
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
        callbacks.onFloatingText(
          deadX,
          deadY - enemy.radius - 28,
          '👑 头领击破！',
          '#fde047',
          { isCrit: true },
        );
        this.spawnBossLootBurst(enemy, dropRateMult, rng);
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
        callbacks.onFloatingText(
          deadX,
          deadY - enemy.radius - 24,
          '👑 精英大爆！',
          '#fde047',
          { isCrit: true },
        );
        this.spawnEliteLootBurst(
          enemy,
          dropRateMult + this.activeBlessings.eliteDropBonus,
          rng,
        );
      } else {
        this.spawnGuaranteedDrop(enemy, dropRateMult, rng);
        // Blessing: Golden Garnish chance for bonus double ingredient drop
        if (
          this.activeBlessings.doubleDropChance > 0 &&
          rng() < this.activeBlessings.doubleDropChance
        ) {
          this.spawnGuaranteedDrop(enemy, 1, rng);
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
        if (rng() < 0.45) {
          this.spawnGuaranteedDrop(enemy, 1, rng);
          callbacks.onFloatingText(
            deadX,
            deadY - enemy.radius - 26,
            '🍬 分裂加料！',
            '#f9a8d4',
          );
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
        callbacks.onFloatingText(
          deadX,
          deadY - enemy.radius - 24,
          '🔥 热油溅射！',
          '#fb923c',
        );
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
              suppressChainSplash: true,
              callbacks,
              rng,
            });
          }
        }
      }

      // Bonus chance for defeated monsters to drop a dungeon Spice Bag (scales +30%/lv with Master Spice)
      const spiceDropChance = 0.12 * (1 + 0.3 * this.activeMasterSpiceLevel);
      if (rng() < spiceDropChance) {
        callbacks.onSpiceBagCollected?.(1);
        callbacks.onFloatingText(
          deadX,
          deadY - enemy.radius - 24,
          '+1 🌶️ 香料袋',
          '#fbbf24',
        );
      }

      // Wok Fever combo counter (+1 normal / +2 elite / +3 boss)
      const comboInc = wasBoss ? 3 : wasElite ? 2 : 1;
      this.registerComboKill(comboInc, deadX, deadY, callbacks);

      return { killed: true, enemy };
    }

    callbacks.onPlaySfx(isCrit ? 'crit' : 'hit', enemy.x);
    callbacks.onParticles?.({
      x: enemy.x,
      y: enemy.y,
      color: isCrit ? '#fde047' : displayColor,
      count: isCrit ? 9 : 5,
      speed: isCrit ? 170 : 115,
      size: isCrit ? 4.5 : 3.5,
      lifeSec: 0.24,
      shape: 'spark',
    });
    return { killed: false, enemy };
  }

  private executeSweepAttack(
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    _unlockedSignatures: readonly SignatureSkillId[],
    _signaturePowerMult: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    const weapon = this.equippedWeapon;
    this.playerCombat.cooldownRemainingSec = this.playerCombat.attackCooldownSec;
    this.meleeSwingCount += 1;
    const isBlazingWhirlwind =
      this.activeBlessings.blazingWhirlwindEvery > 0 &&
      this.meleeSwingCount % this.activeBlessings.blazingWhirlwindEvery === 0;
    const effectiveArcDeg = isBlazingWhirlwind
      ? 360
      : this.playerCombat.attackArcDeg;
    const effectiveRange = isBlazingWhirlwind
      ? this.playerCombat.attackRange + 18
      : this.playerCombat.attackRange;
    callbacks.onPlaySfx(isBlazingWhirlwind ? 'crit' : 'swing', player.x);

    this.slashEffects.push({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcDeg: effectiveArcDeg,
      range: effectiveRange,
      elapsedSec: 0,
      durationSec: isBlazingWhirlwind
        ? SLASH_EFFECT_DURATION_SEC * 1.4
        : SLASH_EFFECT_DURATION_SEC,
      weaponId: weapon.id,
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
        '🔥 烈火旋斩！',
        '#fb923c',
        { isCrit: true },
      );
    }

    let openedBigChest = false;

    // Sweeping attacks open regular chests and chip away Layer 4 Big Chest HP!
    for (const chest of this.chests) {
      if (chest.opened) continue;
      if (
        isCircleInCone({
          targetX: chest.x,
          targetY: chest.y,
          targetRadius: chest.radius,
          originX: player.x,
          originY: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: effectiveArcDeg,
          range: effectiveRange,
        })
      ) {
        if (
          this.damageChest(chest, this.playerCombat.damage, oneHitKill, callbacks)
        ) {
          openedBigChest = true;
        }
      }
    }

    // Sweeping attacks instantly crack 1-HP Random Dungeon Curios!
    for (const curio of this.curios) {
      if (curio.opened) continue;
      if (
        isCircleInCone({
          targetX: curio.x,
          targetY: curio.y,
          targetRadius: curio.radius,
          originX: player.x,
          originY: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: effectiveArcDeg,
          range: effectiveRange,
        })
      ) {
        this.smashCurio(curio, biomeId, dropRateMult, callbacks, rng);
      }
    }

    // Identify all enemies inside the sweep cone first to reward herding with a 1.25x Multi-Hit Cleave Crit!
    const hitIndices: number[] = [];
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      const hit = isCircleInCone({
        targetX: enemy.x,
        targetY: enemy.y,
        targetRadius: enemy.radius,
        originX: player.x,
        originY: player.y,
        aimAngleRad: player.aimAngleRad,
        arcDeg: effectiveArcDeg,
        range: effectiveRange,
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
      range: effectiveRange,
      isCrit: isMultiCleave || isBlazingWhirlwind,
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
        }
      }
      const dmg = oneHitKill
        ? enemy.maxHp
        : Math.max(1, Math.round(sweepDmg * (1 + targetBonusPct)));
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
        callbacks,
        rng,
      });
    }

    // Weapon every-Nth-swing special proc (Twin Whisks cyclone / Starlight Ladle piercing wave)
    if (
      weapon.procEveryNthSwing &&
      this.meleeSwingCount % weapon.procEveryNthSwing.every === 0
    ) {
      const proc = weapon.procEveryNthSwing;
      const procRange = Math.round(effectiveRange * proc.rangeMult);
      const procArcDeg = proc.kind === 'whisk_cyclone' ? 360 : 115;
      const procDmg = Math.max(1, Math.round(this.playerCombat.damage * proc.damageMult));

      this.slashEffects.push({
        x: player.x,
        y: player.y,
        aimAngleRad: player.aimAngleRad,
        arcDeg: procArcDeg,
        range: procRange,
        elapsedSec: 0,
        durationSec: SLASH_EFFECT_DURATION_SEC * 1.35,
        weaponId: weapon.id,
        isWeaponProc: true,
      });

      callbacks.onShockwave?.({
        x: player.x,
        y: player.y,
        radius: procRange * (proc.kind === 'whisk_cyclone' ? 0.95 : 0.72),
        color: weapon.visual.secondaryColor,
        durationSec: 0.28,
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
        color: weapon.visual.primaryColor,
        count: 10,
        speed: 175,
        size: 4.5,
        lifeSec: 0.3,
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
        this.damageEnemy({
          enemyIndex: idx,
          damage: oneHitKill ? enemy.maxHp : procDmg,
          sourceX: player.x,
          sourceY: player.y,
          knockSpeed: ENEMY_KNOCKBACK_SPEED * 0.65,
          biomeId,
          dropRateMult,
          textColor: weapon.visual.primaryColor,
          isCrit: true,
          callbacks,
          rng,
        });
      }
    }

    return openedBigChest;
  }

  /** Grand Blade synergy: launches an extra forward cleave wave whenever a signature skill fires. */
  private fireGrandBladeWave(
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    powerMult: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): void {
    const ratio = this.activeBlessings.grandBladeWavePowerRatio;
    if (ratio <= 0) return;

    const waveRange = Math.round(this.playerCombat.attackRange * 1.45);
    const waveArcDeg = 140;
    const waveDmg = Math.max(
      1,
      Math.round(this.playerCombat.damage * Math.max(1, powerMult) * ratio),
    );

    this.slashEffects.push({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcDeg: waveArcDeg,
      range: waveRange,
      elapsedSec: 0,
      durationSec: SLASH_EFFECT_DURATION_SEC * 1.35,
    });
    callbacks.onSlashTrail?.({
      x: player.x,
      y: player.y,
      aimAngleRad: player.aimAngleRad,
      arcRad: (waveArcDeg * Math.PI) / 180,
      range: waveRange,
      isCrit: true,
    });
    callbacks.onShockwave?.({
      x: player.x + Math.cos(player.aimAngleRad) * 42,
      y: player.y + Math.sin(player.aimAngleRad) * 42,
      radius: waveRange * 0.72,
      color: '#38bdf8',
      durationSec: 0.28,
    });
    callbacks.onFloatingText(
      player.x,
      player.y - player.radius - 34,
      '🌀 宽刃剑气！',
      '#7dd3fc',
      { isCrit: true },
    );

    const hitIds: string[] = [];
    for (const enemy of this.enemies) {
      if (
        isCircleInCone({
          targetX: enemy.x,
          targetY: enemy.y,
          targetRadius: enemy.radius,
          originX: player.x,
          originY: player.y,
          aimAngleRad: player.aimAngleRad,
          arcDeg: waveArcDeg,
          range: waveRange,
        })
      ) {
        hitIds.push(enemy.id);
      }
    }
    for (const tid of hitIds) {
      const idx = this.enemies.findIndex((e) => e.id === tid);
      if (idx === -1) continue;
      const enemy = this.enemies[idx]!;
      this.damageEnemy({
        enemyIndex: idx,
        damage: oneHitKill ? enemy.maxHp : waveDmg,
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: 150,
        biomeId,
        dropRateMult,
        textColor: '#7dd3fc',
        isSignature: true,
        suppressChainSplash: true,
        callbacks,
        rng,
      });
    }
  }

  private triggerPassiveChainLightning(
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    signaturePowerMult: number,
    signatureMasteryLevel: number,
    lightningArcsLevel: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): { triggered: boolean; openedBigChest: boolean } {
    const sig = SIGNATURE_SKILLS_BY_ID.get('chain_lightning');
    const arcLv = Math.max(0, lightningArcsLevel);
    const maxJumps =
      (sig?.params['chainCount'] ?? 5) +
      Math.max(0, signatureMasteryLevel) +
      arcLv * 2;
    const chainRange = (sig?.params['chainRange'] ?? 210) + arcLv * 18;
    const triggerRange = sig?.params['triggerRange'] ?? 240;
    const baseDmg = Math.max(
      1,
      Math.round(
        this.playerCombat.damage *
          (sig?.damageMultiplier ?? 0.55) *
          Math.max(1, signaturePowerMult) *
          (1 + arcLv * 0.12),
      ),
    );

    // Find nearest initial target (enemy or unbroken Big Chest) around player
    let firstIdx = -1;
    let firstDist = triggerRange;
    for (let i = 0; i < this.enemies.length; i += 1) {
      const candidate = this.enemies[i]!;
      const d = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (d <= firstDist) {
        firstDist = d;
        firstIdx = i;
      }
    }

    let openedBigChest = false;
    const chestTarget = this.chests.find(
      (c) =>
        !c.opened &&
        Math.hypot(c.x - player.x, c.y - player.y) <= triggerRange,
    );

    if (firstIdx === -1 && !chestTarget) {
      return { triggered: false, openedBigChest: false };
    }

    const points: { x: number; y: number }[] = [{ x: player.x, y: player.y }];
    let curX = player.x;
    let curY = player.y;
    const struckIds = new Set<string>();

    if (firstIdx !== -1) {
      for (let jump = 0; jump < maxJumps; jump += 1) {
        let bestIdx = -1;
        let bestDist = jump === 0 ? triggerRange : chainRange;
        for (let i = 0; i < this.enemies.length; i += 1) {
          const candidate = this.enemies[i]!;
          if (struckIds.has(candidate.id)) continue;
          const d = Math.hypot(candidate.x - curX, candidate.y - curY);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        const target = this.enemies[bestIdx]!;
        struckIds.add(target.id);
        points.push({ x: target.x, y: target.y });
        curX = target.x;
        curY = target.y;

        this.damageEnemy({
          enemyIndex: bestIdx,
          damage: oneHitKill ? target.maxHp : baseDmg,
          sourceX: player.x,
          sourceY: player.y,
          knockSpeed: 120,
          biomeId,
          dropRateMult,
          textColor: '#38bdf8',
          isSignature: true,
          callbacks,
          rng,
        });
      }
    }

    if (chestTarget && Math.hypot(chestTarget.x - curX, chestTarget.y - curY) <= chainRange + 60) {
      points.push({ x: chestTarget.x, y: chestTarget.y });
      if (this.damageChest(chestTarget, baseDmg, oneHitKill, callbacks)) {
        openedBigChest = true;
      }
    }

    if (points.length <= 1) {
      return { triggered: false, openedBigChest: false };
    }

    this.lightningBolts.push({
      points,
      remainingSec: 0.24,
      durationSec: 0.24,
    });
    callbacks.onPlaySfx('lightning');
    callbacks.onSignatureTriggered('chain_lightning');
    return { triggered: true, openedBigChest };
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
    let changed = false;
    let openedBigChest = false;
    const unlocked = stats.unlockedSignatureSkills;
    const powerMult = Math.max(1, stats.signaturePowerMult);
    const cdMult = Math.max(0.45, stats.signatureCooldownMult);
    const mastery = Math.max(0, stats.signatureMasteryLevel);
    const lightningArcsLv = Math.max(0, stats.lightningArcsLevel);
    const rollingTurboLv = Math.max(0, stats.rollingTurboLevel);
    const hammerQuakeLv = Math.max(0, stats.hammerQuakeLevel);
    const spatulaStormLv = Math.max(0, stats.spatulaStormLevel);

    // Signature Skill #1: Chain Lightning (true passive periodic auto-arc; mastery +1 jump, lightningArcs +2 jumps & +25% dmg/lv!)
    if (unlocked.includes('chain_lightning')) {
      this.chainLightningCooldownSec = Math.max(
        0,
        this.chainLightningCooldownSec - dtSec,
      );
      if (this.chainLightningCooldownSec <= 0) {
        const res = this.triggerPassiveChainLightning(
          player,
          biomeId,
          powerMult,
          mastery,
          lightningArcsLv,
          oneHitKill,
          dropRateMult,
          callbacks,
          rng,
        );
        if (res.triggered) {
          const sig = SIGNATURE_SKILLS_BY_ID.get('chain_lightning');
          this.chainLightningCooldownSec = (sig?.baseCooldownSec ?? 2.2) * cdMult;
          this.fireGrandBladeWave(
            player,
            biomeId,
            powerMult,
            oneHitKill,
            dropRateMult,
            callbacks,
            rng,
          );
          changed = true;
          if (res.openedBigChest) {
            openedBigChest = true;
          }
        }
      }
    }

    // Signature Skill #2: Rolling Pin (wall-bouncing + triggers Adrenaline Boost; rollingTurbo boosts width, CD & Adrenaline duration!)
    if (unlocked.includes('rolling_pin')) {
      this.rollingPinCooldownSec -= dtSec;
      if (this.rollingPinCooldownSec <= 0) {
        const sig = SIGNATURE_SKILLS_BY_ID.get('rolling_pin');
        const turboCdMult = Math.max(0.55, 1 - rollingTurboLv * 0.12);
        this.rollingPinCooldownSec =
          (sig?.baseCooldownSec ?? 4.5) * cdMult * turboCdMult;
        const speed = (sig?.params['speed'] ?? 360) * (1 + rollingTurboLv * 0.08);
        const width =
          ((sig?.params['width'] ?? 88) + mastery * 12) *
          (1 + rollingTurboLv * 0.22);
        const maxDist =
          (sig?.params['travelDistance'] ?? 760) +
          mastery * 60 +
          rollingTurboLv * 90;
        const dmg = Math.max(
          1,
          Math.round(
            this.playerCombat.damage * (sig?.damageMultiplier ?? 1.6) * powerMult,
          ),
        );

        this.entitySeq += 1;
        this.rollingPins.push({
          id: `pin_${this.entitySeq}`,
          x: player.x + Math.cos(player.aimAngleRad) * 28,
          y: player.y + Math.sin(player.aimAngleRad) * 28,
          vx: Math.cos(player.aimAngleRad) * speed,
          vy: Math.sin(player.aimAngleRad) * speed,
          angleRad: player.aimAngleRad,
          halfWidth: width / 2,
          damage: dmg,
          traveledDist: 0,
          maxDist,
          hitEnemyIds: new Set(),
        });
        // Original Chef Knight synergy: throwing Rolling Pin grants Adrenaline Boost (+0.8s/lv with Rolling Turbo!)
        const adrenalineSec = 3.0 + rollingTurboLv * 0.8;
        this.adrenalineTimerSec = Math.max(this.adrenalineTimerSec, adrenalineSec);
        callbacks.onFloatingText(
          player.x,
          player.y - player.radius - 22,
          '⚡ 肾上腺素加速！',
          '#fde047',
        );
        callbacks.onPlaySfx('rolling_pin');
        callbacks.onSignatureTriggered('rolling_pin');
        this.fireGrandBladeWave(
          player,
          biomeId,
          powerMult,
          oneHitKill,
          dropRateMult,
          callbacks,
          rng,
        );
        changed = true;
      }
    }

    // Advance active Rolling Pin projectiles with arena wall & pillar bouncing
    const pinPad = 18;
    const minPinX = (layout.walkableMinX ?? layout.wallThickness) + pinPad;
    const maxPinX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - pinPad;
    const minPinY = (layout.walkableMinY ?? layout.wallThickness) + pinPad;
    const maxPinY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - pinPad;

    for (let i = this.rollingPins.length - 1; i >= 0; i -= 1) {
      const pin = this.rollingPins[i]!;
      const dx = pin.vx * dtSec;
      const dy = pin.vy * dtSec;
      pin.x += dx;
      pin.y += dy;
      pin.traveledDist += Math.hypot(dx, dy);

      let bounced = false;
      if (pin.x < minPinX || pin.x > maxPinX) {
        pin.vx = -pin.vx;
        pin.x = Math.max(minPinX, Math.min(maxPinX, pin.x));
        bounced = true;
      }
      if (pin.y < minPinY || pin.y > maxPinY) {
        pin.vy = -pin.vy;
        pin.y = Math.max(minPinY, Math.min(maxPinY, pin.y));
        bounced = true;
      }
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(pin.x, pin.y, obs) <= pinPad) {
          const cx = obs.x + obs.width / 2;
          const cy = obs.y + obs.height / 2;
          const overlapX = obs.width / 2 + pinPad - Math.abs(pin.x - cx);
          const overlapY = obs.height / 2 + pinPad - Math.abs(pin.y - cy);
          if (overlapX < overlapY) {
            pin.vx = -pin.vx;
            pin.x += pin.x < cx ? -overlapX : overlapX;
          } else {
            pin.vy = -pin.vy;
            pin.y += pin.y < cy ? -overlapY : overlapY;
          }
          bounced = true;
          break;
        }
      }
      if (bounced) {
        pin.angleRad = Math.atan2(pin.vy, pin.vx);
        pin.hitEnemyIds.clear();
        callbacks.onPlaySfx('hit');
        callbacks.onParticles?.({
          x: pin.x,
          y: pin.y,
          color: '#fbbf24',
          count: 7,
          speed: 140,
          size: 4,
          lifeSec: 0.25,
          shape: 'spark',
        });
      }

      for (const chest of this.chests) {
        if (chest.opened) continue;
        if (pin.hitEnemyIds.has(chest.id)) continue;
        if (Math.hypot(chest.x - pin.x, chest.y - pin.y) <= pin.halfWidth + chest.radius) {
          pin.hitEnemyIds.add(chest.id);
          if (this.damageChest(chest, pin.damage, oneHitKill, callbacks)) {
            openedBigChest = true;
          }
          changed = true;
        }
      }

      for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const enemy = this.enemies[eIdx]!;
        if (pin.hitEnemyIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - pin.x, enemy.y - pin.y) <= pin.halfWidth + enemy.radius) {
          pin.hitEnemyIds.add(enemy.id);
          this.damageEnemy({
            enemyIndex: eIdx,
            damage: oneHitKill ? enemy.maxHp : pin.damage,
            sourceX: pin.x - pin.vx * 0.05,
            sourceY: pin.y - pin.vy * 0.05,
            knockSpeed: 310,
            biomeId,
            dropRateMult,
            textColor: '#fdba74',
            isSignature: true,
            callbacks,
            rng,
          });
          changed = true;
        }
      }

      if (pin.traveledDist >= pin.maxDist) {
        this.rollingPins.splice(i, 1);
      }
    }

    // Signature Skill #3: Schnitzel Hammer (parabolic throw -> heavy AoE; hammerQuake boosts radius +24%/lv & dmg +30%/lv; Lv3 throws 2!)
    if (unlocked.includes('schnitzel_hammer')) {
      this.hammerCooldownSec -= dtSec;
      if (this.hammerCooldownSec <= 0) {
        const sig = SIGNATURE_SKILLS_BY_ID.get('schnitzel_hammer');
        this.hammerCooldownSec = (sig?.baseCooldownSec ?? 5.5) * cdMult;
        const radius = Math.round(
          ((sig?.params['radius'] ?? 135) + mastery * 8) *
            (1 + hammerQuakeLv * 0.24),
        );
        const knock = sig?.params['knockbackForce'] ?? 320;
        const dmg = Math.max(
          1,
          Math.round(
            this.playerCombat.damage *
              (sig?.damageMultiplier ?? 1.05) *
              powerMult *
              (1 + hammerQuakeLv * 0.12),
          ),
        );

        const candidates: { x: number; y: number }[] = [];
        for (const e of this.enemies) {
          if (Math.hypot(e.x - player.x, e.y - player.y) <= 440) {
            candidates.push({ x: e.x, y: e.y });
          }
        }
        if (candidates.length === 0) {
          for (const c of this.chests) {
            if (!c.opened && Math.hypot(c.x - player.x, c.y - player.y) <= 440) {
              candidates.push({ x: c.x, y: c.y });
            }
          }
        }

        const throwCount = mastery >= 3 || hammerQuakeLv >= 3 ? 2 : 1;
        const margin = layout.wallThickness + 28;
        for (let tIdx = 0; tIdx < throwCount; tIdx += 1) {
          let targetX: number;
          let targetY: number;
          if (candidates.length > 0) {
            const pickedIdx = Math.floor(rng() * candidates.length);
            const picked = candidates.splice(pickedIdx, 1)[0]!;
            targetX = picked.x;
            targetY = picked.y;
          } else {
            const angle = rng() * Math.PI * 2;
            const dist = 130 + rng() * 110;
            targetX = player.x + Math.cos(angle) * dist;
            targetY = player.y + Math.sin(angle) * dist;
          }

          targetX = Math.max(margin, Math.min(layout.width - margin, targetX));
          targetY = Math.max(margin, Math.min(layout.height - margin, targetY));

          this.entitySeq += 1;
          this.thrownHammers.push({
            id: `hammer_${this.entitySeq}`,
            startX: player.x,
            startY: player.y,
            targetX,
            targetY,
            x: player.x,
            y: player.y,
            arcHeight: 0,
            spinRad: tIdx * 1.4,
            elapsedSec: 0,
            flightDurationSec: 0.4 + tIdx * 0.08,
            radius,
            damage: dmg,
            knockbackForce: knock,
          });
        }
        callbacks.onPlaySfx('swing');
        callbacks.onSignatureTriggered('schnitzel_hammer');
        this.fireGrandBladeWave(
          player,
          biomeId,
          powerMult,
          oneHitKill,
          dropRateMult,
          callbacks,
          rng,
        );
        changed = true;
      }
    }

    // Advance in-flight Thrown Schnitzel Hammers along parabolic arc -> detonate on landing
    for (let hIdx = this.thrownHammers.length - 1; hIdx >= 0; hIdx -= 1) {
      const hammer = this.thrownHammers[hIdx]!;
      hammer.elapsedSec += dtSec;
      const t = Math.min(1, hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec));
      hammer.x = hammer.startX + (hammer.targetX - hammer.startX) * t;
      hammer.y = hammer.startY + (hammer.targetY - hammer.startY) * t;
      hammer.arcHeight = Math.sin(t * Math.PI) * 96;
      hammer.spinRad += dtSec * 16;

      if (t >= 1) {
        this.thrownHammers.splice(hIdx, 1);
        const sx = hammer.targetX;
        const sy = hammer.targetY;
        this.hammerSlams.push({
          x: sx,
          y: sy,
          radius: hammer.radius,
          elapsedSec: 0,
          durationSec: 0.34,
        });

        for (const chest of this.chests) {
          if (chest.opened) continue;
          if (Math.hypot(chest.x - sx, chest.y - sy) <= hammer.radius + chest.radius) {
            if (this.damageChest(chest, hammer.damage, oneHitKill, callbacks)) {
              openedBigChest = true;
            }
          }
        }

        const slamTargetIds: string[] = [];
        for (const enemy of this.enemies) {
          if (Math.hypot(enemy.x - sx, enemy.y - sy) <= hammer.radius + enemy.radius) {
            slamTargetIds.push(enemy.id);
          }
        }
        for (const tid of slamTargetIds) {
          const eIdx = this.enemies.findIndex((e) => e.id === tid);
          if (eIdx === -1) continue;
          const enemy = this.enemies[eIdx]!;
          this.damageEnemy({
            enemyIndex: eIdx,
            damage: oneHitKill ? enemy.maxHp : hammer.damage,
            sourceX: sx,
            sourceY: sy,
            knockSpeed: hammer.knockbackForce,
            biomeId,
            dropRateMult,
            textColor: '#fb923c',
            isSignature: true,
            callbacks,
            rng,
          });
        }

        callbacks.onPlaySfx('hammer', sx);
        callbacks.onCameraShake(7.5, 0.22);
        callbacks.onShockwave?.({
          x: sx,
          y: sy,
          radius: hammer.radius * 1.1,
          color: '#fb923c',
          durationSec: 0.34,
        });
        callbacks.onDecal?.({
          x: sx,
          y: sy + 4,
          radius: hammer.radius * 0.52,
          color: '#f97316',
          kind: 'crack',
        });
        if (this.hitFlashEnabled) {
          callbacks.onHitStop(0.042);
        }
        callbacks.onParticles?.({
          x: sx,
          y: sy,
          color: '#fb923c',
          count: 18,
          speed: 220,
          size: 5.5,
          lifeSec: 0.45,
          shape: 'spark',
        });
        changed = true;
      }
    }

    // Signature Skill #4: Spinning Spatulas (passive orbiting blades; spatulaStorm adds +1 blade & +20% spin speed/lv!)
    if (unlocked.includes('spinning_spatulas')) {
      const sig = SIGNATURE_SKILLS_BY_ID.get('spinning_spatulas');
      const angSpeed =
        (sig?.params['angularSpeedRad'] ?? 3.8) * (1 + spatulaStormLv * 0.2);
      const hitCd = sig?.params['hitCooldownSec'] ?? 0.35;
      const dmg = Math.max(
        1,
        Math.round(
          this.playerCombat.damage * (sig?.damageMultiplier ?? 0.7) * powerMult,
        ),
      );

      this.spatulaAngleRad =
        (this.spatulaAngleRad + angSpeed * dtSec) % (Math.PI * 2);

      for (const [eid, rem] of this.spatulaHitCooldowns.entries()) {
        if (rem - dtSec <= 0) {
          this.spatulaHitCooldowns.delete(eid);
        } else {
          this.spatulaHitCooldowns.set(eid, rem - dtSec);
        }
      }

      const spatulas = this.getOrbitingSpatulas(
        player.x,
        player.y,
        unlocked,
        mastery,
        spatulaStormLv,
      );
      for (const sp of spatulas) {
        for (const chest of this.chests) {
          if (chest.opened) continue;
          if (this.spatulaHitCooldowns.has(chest.id)) continue;
          if (
            Math.hypot(chest.x - sp.x, chest.y - sp.y) <=
            SPATULA_HIT_RADIUS + chest.radius
          ) {
            this.spatulaHitCooldowns.set(chest.id, hitCd);
            if (this.damageChest(chest, dmg, oneHitKill, callbacks)) {
              openedBigChest = true;
            }
            changed = true;
          }
        }

        for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
          const enemy = this.enemies[eIdx]!;
          if (this.spatulaHitCooldowns.has(enemy.id)) continue;
          if (
            Math.hypot(enemy.x - sp.x, enemy.y - sp.y) <=
            SPATULA_HIT_RADIUS + enemy.radius
          ) {
            this.spatulaHitCooldowns.set(enemy.id, hitCd);
            this.damageEnemy({
              enemyIndex: eIdx,
              damage: oneHitKill ? enemy.maxHp : dmg,
              sourceX: player.x,
              sourceY: player.y,
              knockSpeed: 165,
              biomeId,
              dropRateMult,
              textColor: '#a7f3d0',
              isSignature: true,
              callbacks,
              rng,
            });
            callbacks.onSignatureTriggered('spinning_spatulas');
            changed = true;
          }
        }
      }
    }

    return { changed, openedBigChest };
  }

  private updateTraps(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    if (this.playerTrapSlowTimerSec > 0) {
      this.playerTrapSlowTimerSec = Math.max(0, this.playerTrapSlowTimerSec - dtSec);
    }
    let defeated = false;
    for (const trap of this.traps) {
      if (trap.mechanic === 'none' || trap.mechanic === 'carnivorous_ambush') {
        continue;
      }

      trap.phaseTimerSec -= dtSec;
      if (trap.phase === 'cooldown' && trap.phaseTimerSec <= 0) {
        trap.phase = 'telegraph';
        trap.phaseTimerSec = trap.telegraphSec;
        trap.hasFiredBurst = false;

        // Dynamic floor hazards pick a fresh walkable target near the player's zone each cycle
        if (
          trap.mechanic === 'falling_rock' ||
          trap.mechanic === 'lava_geyser' ||
          trap.mechanic === 'ice_spike_zone' ||
          trap.mechanic === 'boiling_wax_drop' ||
          trap.mechanic === 'starfall_beam'
        ) {
          const pad = trap.radius + 16;
          const minX = (layout.walkableMinX ?? layout.wallThickness) + pad;
          const maxX = Math.max(
            minX + 1,
            (layout.walkableMaxX ?? layout.width - layout.wallThickness) - pad,
          );
          const minY = (layout.walkableMinY ?? layout.wallThickness) + pad;
          const maxY = Math.max(
            minY + 1,
            (layout.walkableMaxY ?? layout.height - layout.wallThickness) - pad,
          );
          const offsetAngle = rng() * Math.PI * 2;
          const offsetDist =
            trap.mechanic === 'lava_geyser'
              ? 85 + rng() * 220
              : 70 + rng() * 210;
          const candX = player.x + Math.cos(offsetAngle) * offsetDist;
          const candY = player.y + Math.sin(offsetAngle) * offsetDist;
          trap.x = Math.max(minX, Math.min(maxX, candX));
          trap.y = Math.max(minY, Math.min(maxY, candY));
        }
      } else if (trap.phase === 'telegraph' && trap.phaseTimerSec <= 0) {
        trap.phase = 'active';
        trap.phaseTimerSec = trap.activeSec;
      } else if (trap.phase === 'active' && trap.phaseTimerSec <= 0) {
        trap.phase = 'cooldown';
        trap.phaseTimerSec = Math.max(
          1.2,
          trap.intervalSec - trap.telegraphSec - trap.activeSec,
        );
      }

      if (trap.phase !== 'active') {
        continue;
      }

      if (trap.mechanic === 'sewer_stream') {
        // Check if player overlaps the oriented rectangular water lane from (x, y) along (dirX, dirY)
        const relX = player.x - trap.x;
        const relY = player.y - trap.y;
        const along = relX * trap.dirX + relY * trap.dirY;
        const perp = Math.abs(relX * -trap.dirY + relY * trap.dirX);
        if (
          along >= -player.radius * 0.4 &&
          along <= trap.length + player.radius * 0.4 &&
          perp <= trap.halfWidth + player.radius * 0.45
        ) {
          // Gentle downstream water current push (matches original Sewer Stream feel)
          callbacks.onTrapPushPlayer?.(
            trap.dirX * SEWER_STREAM_PUSH_SPEED * dtSec,
            trap.dirY * SEWER_STREAM_PUSH_SPEED * dtSec,
          );
          if (
            trap.damage > 0 &&
            this.damagePlayer(trap.damage, player, godMode, callbacks)
          ) {
            defeated = true;
          }
        }
      } else if (trap.mechanic === 'falling_rock') {
        // Single crisp boulder slam upon impact with crystal debris & camera shake
        if (!trap.hasFiredBurst) {
          trap.hasFiredBurst = true;
          callbacks.onPlaySfx('hammer');
          callbacks.onCameraShake(5.4, 0.22);
          callbacks.onParticles?.({
            x: trap.x,
            y: trap.y,
            color: '#f472b6',
            count: 20,
            speed: 215,
            size: 6,
            lifeSec: 0.48,
            shape: 'spark',
          });
          if (trap.damage > 0) {
            const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
            if (dist <= trap.radius + player.radius * 0.5) {
              if (this.damagePlayer(trap.damage, player, godMode, callbacks)) {
                defeated = true;
              }
            }
          }
        }
      } else if (trap.mechanic === 'lava_geyser') {
        // Biome 5 Lava Geyser: bursts upward with molten sparks, stays hazardous during active window (25 dmg = 1 hat)
        if (!trap.hasFiredBurst) {
          trap.hasFiredBurst = true;
          callbacks.onPlaySfx('hammer', trap.x);
          callbacks.onCameraShake(4.4, 0.18);
          callbacks.onParticles?.({
            x: trap.x,
            y: trap.y,
            color: '#f97316',
            count: 18,
            speed: 200,
            size: 5.5,
            lifeSec: 0.46,
            shape: 'spark',
          });
        }
        if (trap.damage > 0) {
          const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
          if (dist <= trap.radius + player.radius * 0.45) {
            if (this.damagePlayer(trap.damage, player, godMode, callbacks)) {
              defeated = true;
            }
          }
        }
      } else if (trap.mechanic === 'ice_spike_zone') {
        // Biome 6 Ice Spike Zone: shatters upward from frost runes, deals strictly 25 dmg (1 hat) during active window
        if (!trap.hasFiredBurst) {
          trap.hasFiredBurst = true;
          callbacks.onPlaySfx('crit', trap.x);
          callbacks.onCameraShake(3.8, 0.16);
          callbacks.onParticles?.({
            x: trap.x,
            y: trap.y,
            color: '#7dd3fc',
            count: 16,
            speed: 190,
            size: 5,
            lifeSec: 0.42,
            shape: 'spark',
          });
        }
        if (trap.damage > 0) {
          const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
          if (dist <= trap.radius + player.radius * 0.45) {
            if (this.damagePlayer(trap.damage, player, godMode, callbacks)) {
              defeated = true;
            }
          }
        }
      } else if (trap.mechanic === 'boiling_wax_drop') {
        // Biome 7 Boiling Wax Drop: discrete 25-HP splash on initial impact, then lingers as a harmless -22% sticky honey puddle
        const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
        if (!trap.hasFiredBurst) {
          trap.hasFiredBurst = true;
          callbacks.onPlaySfx('kill_splash', trap.x);
          callbacks.onCameraShake(3.6, 0.16);
          callbacks.onShockwave?.({
            x: trap.x,
            y: trap.y,
            radius: trap.radius * 1.15,
            color: '#fbbf24',
            durationSec: 0.3,
          });
          callbacks.onParticles?.({
            x: trap.x,
            y: trap.y,
            color: '#fbbf24',
            count: 18,
            speed: 185,
            size: 5.5,
            lifeSec: 0.44,
            shape: 'circle',
          });
          if (trap.damage > 0 && dist <= trap.radius + player.radius * 0.45) {
            if (this.damagePlayer(trap.damage, player, godMode, callbacks)) {
              defeated = true;
            }
          }
        }
        // Lingering golden honey puddle applies gentle -22% move slow with ZERO extra damage
        if (dist <= trap.radius + player.radius * 0.4) {
          this.playerTrapSlowTimerSec = Math.max(this.playerTrapSlowTimerSec, 0.16);
        }
      } else if (trap.mechanic === 'starfall_beam') {
        // Biome 8 Starfall Beam: celestial star-pillar descends after astral rune telegraph (strictly 25 dmg = 1 hat)
        if (!trap.hasFiredBurst) {
          trap.hasFiredBurst = true;
          callbacks.onPlaySfx('crit', trap.x);
          callbacks.onCameraShake(4.2, 0.18);
          callbacks.onShockwave?.({
            x: trap.x,
            y: trap.y,
            radius: trap.radius * 1.25,
            color: '#c084fc',
            durationSec: 0.34,
          });
          callbacks.onParticles?.({
            x: trap.x,
            y: trap.y,
            color: '#fde047',
            count: 20,
            speed: 210,
            size: 5,
            lifeSec: 0.46,
            shape: 'spark',
          });
        }
        if (trap.damage > 0) {
          const dist = Math.hypot(player.x - trap.x, player.y - trap.y);
          if (dist <= trap.radius + player.radius * 0.42) {
            if (this.damagePlayer(trap.damage, player, godMode, callbacks)) {
              defeated = true;
            }
          }
        }
      }
    }
    return defeated;
  }

  private updateEnemyProjectiles(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
  ): boolean {
    let defeated = false;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.enemyProjectiles[i]!;
      proj.x += proj.vx * dtSec;
      proj.y += proj.vy * dtSec;
      proj.remainingSec -= dtSec;

      const outOfBounds =
        proj.x < layout.wallThickness ||
        proj.x > layout.width - layout.wallThickness ||
        proj.y < layout.wallThickness ||
        proj.y > layout.height - layout.wallThickness;

      let hitWall = outOfBounds;
      if (!hitWall) {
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
        if (this.damagePlayer(proj.damage, player, godMode, callbacks)) {
          defeated = true;
        }
      }
    }
    return defeated;
  }

  private spawnGuaranteedDrop(
    enemy: EnemyEntity,
    dropRateMult: number,
    rng: () => number,
    overrideAngle?: number,
    overridePopSpeed?: number,
  ): void {
    const def = ENEMIES_BY_ID.get(enemy.defId);
    if (!def) return;

    const { ingredientId, minQty, maxQty } = def.guaranteedDrop;
    const span = Math.max(0, maxQty - minQty);
    const baseQty = minQty + Math.floor(rng() * (span + 1));
    const bonusWhole = Math.floor(Math.max(0, dropRateMult - 1));
    const bonusFrac = Math.max(0, dropRateMult - 1) - bonusWhole;
    const quantity = baseQty + bonusWhole + (rng() < bonusFrac ? 1 : 0);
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

  /** Bursts 3 radial ingredient drops + 1 guaranteed Seasoning Bag pickup when a Golden Elite falls. */
  private spawnEliteLootBurst(
    enemy: EnemyEntity,
    dropRateMult: number,
    rng: () => number,
  ): void {
    const burstCount = ELITE_ENEMY_CONFIG.ingredientBurstCount;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < burstCount; i += 1) {
      const fanAngle = baseAngle + (i * Math.PI * 2) / burstCount + (rng() - 0.5) * 0.35;
      const popSpeed = 120 + rng() * 55;
      this.spawnGuaranteedDrop(enemy, dropRateMult, rng, fanAngle, popSpeed);
    }

    if (ELITE_ENEMY_CONFIG.bonusSpiceBags > 0) {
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
    }
  }

  /** Bursts 5 radial high-tier ingredients + 2 guaranteed Seasoning Bags when a Layer 4 Biome Boss falls. */
  private spawnBossLootBurst(
    enemy: EnemyEntity,
    dropRateMult: number,
    rng: () => number,
  ): void {
    const bossDef = enemy.bossId ? BIOME_BOSSES_BY_ID.get(enemy.bossId) : null;
    const burstCount = bossDef?.burstIngredientCount ?? 5;
    const baseAngle = rng() * Math.PI * 2;
    for (let i = 0; i < burstCount; i += 1) {
      const fanAngle = baseAngle + (i * Math.PI * 2) / burstCount + (rng() - 0.5) * 0.22;
      const popSpeed = 145 + rng() * 65;
      this.spawnGuaranteedDrop(enemy, dropRateMult, rng, fanAngle, popSpeed);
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
  }

  private fireBossProjectileRing(
    boss: EnemyEntity,
    count: number,
    speed: number,
    damage: number,
    color: string,
    startAngleRad: number,
  ): void {
    for (let k = 0; k < count; k += 1) {
      const a = startAngleRad + (k * Math.PI * 2) / count;
      this.entitySeq += 1;
      this.enemyProjectiles.push({
        id: `boss_proj_${this.entitySeq}`,
        x: boss.x + Math.cos(a) * (boss.radius * 0.6),
        y: boss.y + Math.sin(a) * (boss.radius * 0.6),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 10,
        damage,
        color,
        remainingSec: 3.1,
      });
    }
  }

  private fireBossProjectileFan(
    boss: EnemyEntity,
    centerAngleRad: number,
    count: number,
    spreadRad: number,
    speed: number,
    damage: number,
    color: string,
  ): void {
    const half = count > 1 ? spreadRad * 0.5 : 0;
    for (let k = 0; k < count; k += 1) {
      const t = count > 1 ? k / (count - 1) : 0.5;
      const a = centerAngleRad - half + t * spreadRad;
      this.entitySeq += 1;
      this.enemyProjectiles.push({
        id: `boss_proj_${this.entitySeq}`,
        x: boss.x + Math.cos(a) * (boss.radius * 0.65),
        y: boss.y + Math.sin(a) * (boss.radius * 0.65),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 10,
        damage,
        color,
        remainingSec: 2.9,
      });
    }
  }

  private updateEnemies(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    godMode: boolean,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    const knockbackDecay = Math.exp(-12 * dtSec);
    const count = this.enemies.length;
    let defeated = false;

    // Rebuild 64px SpatialHash once per step for O(n) neighbor separation
    this.enemyGrid.rebuild(this.enemies);

    for (let i = 0; i < count; i += 1) {
      const enemy = this.enemies[i]!;
      const def = ENEMIES_BY_ID.get(enemy.defId);
      if (enemy.spawnAgeSec !== undefined && enemy.spawnAgeSec < 1) {
        enemy.spawnAgeSec += dtSec;
      }
      if (enemy.hitFlashTimerSec > 0) {
        enemy.hitFlashTimerSec = Math.max(0, enemy.hitFlashTimerSec - dtSec);
      }

      const toPlayerX = player.x - enemy.x;
      const toPlayerY = player.y - enemy.y;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerY);

      let desiredVx = 0;
      let desiredVy = 0;

      // === Layer 4 Biome Mini-Boss 3-phase skill AI (idle -> telegraph -> executing) ===
      if (enemy.isBoss && enemy.bossId) {
        const bossDef = BIOME_BOSSES_BY_ID.get(enemy.bossId);
        const phase = enemy.bossSkillPhase ?? 'idle';
        const timer = (enemy.bossSkillTimerSec ?? 1.2) - dtSec;
        enemy.bossSkillTimerSec = timer;
        const pattern = bossDef?.pattern ?? 'spore_ring';
        const skillDmg = bossDef?.skillDamage ?? 25;
        const projColor = bossDef?.projectileColor ?? '#fde047';
        const skillIdx = enemy.bossSkillCount ?? 0;

        const isChargeSkill =
          pattern === 'charge_slam' ||
          pattern === 'frost_charge' ||
          (pattern === 'hybrid_volley' && skillIdx % 2 === 1);

        if (phase === 'idle') {
          enemy.chargePhase = 'idle';
          // Regal medium-range stalking orbit around the chef
          if (distToPlayer > 1e-3) {
            if (distToPlayer > 175) {
              desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
              desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
            } else if (distToPlayer < 105) {
              desiredVx = (-toPlayerX / distToPlayer) * enemy.moveSpeed * 0.45;
              desiredVy = (-toPlayerY / distToPlayer) * enemy.moveSpeed * 0.45;
            } else {
              // Gentle lateral strut
              const side = skillIdx % 2 === 0 ? 1 : -1;
              desiredVx = (-toPlayerY / distToPlayer) * enemy.moveSpeed * 0.55 * side;
              desiredVy = (toPlayerX / distToPlayer) * enemy.moveSpeed * 0.55 * side;
            }
          }

          if (timer <= 0 && distToPlayer > 1e-3) {
            enemy.bossSkillPhase = 'telegraph';
            enemy.chargePhase = 'telegraph';
            enemy.bossSkillTimerSec = bossDef?.telegraphSec ?? 0.8;
            enemy.chargeDirX = toPlayerX / distToPlayer;
            enemy.chargeDirY = toPlayerY / distToPlayer;
            callbacks.onPlaySfx('timer_tick', enemy.x);
          }
        } else if (phase === 'telegraph') {
          // Hold position while flashing clear telegraph warning on ground
          if (timer <= 0) {
            enemy.bossSkillPhase = 'executing';
            enemy.chargePhase = isChargeSkill ? 'dashing' : 'idle';
            enemy.bossSkillCount = skillIdx + 1;
            const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);

            if (pattern === 'spore_ring') {
              this.fireBossProjectileRing(enemy, 6, 175, skillDmg, projColor, aimAngle);
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.5,
                color: projColor,
                durationSec: 0.34,
              });
              callbacks.onPlaySfx('kill_pop', enemy.x);
              enemy.bossSkillTimerSec = 0.42;
            } else if (pattern === 'ink_fan') {
              this.fireBossProjectileFan(enemy, aimAngle, 3, 0.72, 195, skillDmg, projColor);
              callbacks.onPlaySfx('kill_splash', enemy.x);
              // Side-glide away briefly
              enemy.chargeDirX = -Math.sin(aimAngle);
              enemy.chargeDirY = Math.cos(aimAngle);
              enemy.bossSkillTimerSec = 0.44;
            } else if (pattern === 'flame_breath') {
              this.fireBossProjectileFan(enemy, aimAngle, 5, 1.05, 210, skillDmg, projColor);
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.3,
                color: '#fb923c',
                durationSec: 0.32,
              });
              callbacks.onPlaySfx('hammer', enemy.x);
              enemy.bossSkillTimerSec = 0.45;
            } else if (pattern === 'hybrid_volley' && !isChargeSkill) {
              this.fireBossProjectileRing(enemy, 5, 195, skillDmg, projColor, aimAngle);
              callbacks.onPlaySfx('kill_pop', enemy.x);
              enemy.bossSkillTimerSec = 0.42;
            } else if (pattern === 'honey_barrage') {
              // Biome 7 Boss (Honey Queen): 6 controllable amber honey-wax orbs in alternating weave + golden shockwave
              const ringOffset = skillIdx % 2 === 0 ? aimAngle : aimAngle + Math.PI / 6;
              this.fireBossProjectileRing(enemy, 6, 172, skillDmg, projColor, ringOffset);
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.55,
                color: '#fbbf24',
                durationSec: 0.34,
              });
              callbacks.onParticles?.({
                x: enemy.x,
                y: enemy.y,
                color: '#fbbf24',
                count: 16,
                speed: 175,
                size: 5,
                lifeSec: 0.42,
                shape: 'circle',
              });
              callbacks.onPlaySfx('kill_splash', enemy.x);
              // Gentle regal hover side-glide
              const side = skillIdx % 2 === 0 ? 1 : -1;
              enemy.chargeDirX = -Math.sin(aimAngle) * side;
              enemy.chargeDirY = Math.cos(aimAngle) * side;
              enemy.bossSkillTimerSec = 0.46;
            } else if (pattern === 'star_cross_beam') {
              // Biome 8 Boss (Starlight Maitre): 4-arm alternating + / × celestial cross slash (310px, 25 HP) + 4 trailing star orbs
              const crossBaseAngle = skillIdx % 2 === 0 ? 0 : Math.PI / 4;
              const beamLen = 310;
              const beamHalfW = 26;
              let hitByCross = false;
              for (let k = 0; k < 4; k += 1) {
                const a = crossBaseAngle + (k * Math.PI) / 2;
                const ca = Math.cos(a);
                const sa = Math.sin(a);
                const along = toPlayerX * ca + toPlayerY * sa;
                const perp = Math.abs(toPlayerX * -sa + toPlayerY * ca);
                if (
                  along >= -player.radius * 0.3 &&
                  along <= beamLen + player.radius * 0.4 &&
                  perp <= beamHalfW + player.radius * 0.4
                ) {
                  hitByCross = true;
                }
              }
              if (hitByCross) {
                if (this.damagePlayer(skillDmg, player, godMode, callbacks)) {
                  defeated = true;
                }
              }
              this.fireBossProjectileRing(enemy, 4, 165, skillDmg, projColor, crossBaseAngle);
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.8,
                color: '#c084fc',
                durationSec: 0.38,
              });
              callbacks.onParticles?.({
                x: enemy.x,
                y: enemy.y,
                color: '#fde047',
                count: 22,
                speed: 225,
                size: 5,
                lifeSec: 0.48,
                shape: 'spark',
              });
              callbacks.onCameraShake(4.4, 0.16);
              callbacks.onPlaySfx('crit', enemy.x);
              enemy.bossSkillTimerSec = 0.48;
            } else {
              // Charge slam / frost charge / hybrid charge dash
              callbacks.onPlaySfx('rolling_pin', enemy.x);
              enemy.bossSkillTimerSec = 0.48;
            }
          }
        } else {
          // Executing phase
          if (isChargeSkill) {
            const dashSpeed = Math.max(260, enemy.moveSpeed * 4.4);
            desiredVx = enemy.chargeDirX * dashSpeed;
            desiredVy = enemy.chargeDirY * dashSpeed;
            // Charge impact deals single 25-HP hit (1 Chef Hat) with i-frames
            if (distToPlayer <= player.radius + enemy.radius + 4) {
              if (this.damagePlayer(skillDmg, player, godMode, callbacks)) {
                defeated = true;
              }
            }
          } else if (pattern === 'ink_fan' || pattern === 'honey_barrage') {
            desiredVx = enemy.chargeDirX * enemy.moveSpeed * 1.75;
            desiredVy = enemy.chargeDirY * enemy.moveSpeed * 1.75;
          }

          if (timer <= 0) {
            if (pattern === 'charge_slam') {
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.6,
                color: projColor,
                durationSec: 0.32,
              });
              callbacks.onCameraShake(4.2, 0.14);
            } else if (pattern === 'frost_charge') {
              const a = Math.atan2(toPlayerY, toPlayerX);
              this.fireBossProjectileRing(enemy, 6, 185, skillDmg, projColor, a);
              callbacks.onShockwave?.({
                x: enemy.x,
                y: enemy.y,
                radius: enemy.radius * 2.5,
                color: projColor,
                durationSec: 0.34,
              });
            }
            enemy.bossSkillPhase = 'idle';
            enemy.chargePhase = 'idle';
            enemy.bossSkillTimerSec = bossDef?.cooldownSec ?? 2.5;
          }
        }
      } else {
        // Cozy biome micro-behavior 1: Clam Snapper cycles its shell shut briefly every 4.5s
        if (enemy.defId === 'clam_snapper') {
          const nextCycle = ((enemy.shellCycleSec ?? rng() * 4.5) + dtSec) % 4.5;
          enemy.shellCycleSec = nextCycle;
          enemy.shellClosed = nextCycle >= 3.1;
        }

        // Cozy biome micro-behaviors (zero contact damage, purely lively biome personality!)
        if (enemy.defId === 'ink_squid') {
          const nextT = (enemy.microBehaviorTimerSec ?? 2.2 + rng() * 2.2) - dtSec;
          if (nextT <= 0 && (enemy.inkDashSec ?? 0) <= 0 && distToPlayer < 250 && distToPlayer > 1e-3) {
            enemy.microBehaviorTimerSec = 4.2 + rng() * 1.2;
            enemy.inkDashSec = 0.42;
            const sideSign = rng() < 0.5 ? 1 : -1;
            enemy.chargeDirX = (-toPlayerY / distToPlayer) * sideSign;
            enemy.chargeDirY = (toPlayerX / distToPlayer) * sideSign;
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#4338ca',
              count: 7,
              speed: 105,
              size: 4.5,
              lifeSec: 0.36,
              shape: 'circle',
            });
          } else {
            enemy.microBehaviorTimerSec = nextT;
          }
        } else if (enemy.defId === 'melon_boar') {
          const nextT = (enemy.microBehaviorTimerSec ?? 2.0 + rng() * 2.0) - dtSec;
          if (nextT <= 0 && (enemy.inkDashSec ?? 0) <= 0) {
            enemy.microBehaviorTimerSec = 3.8 + rng() * 1.1;
            enemy.inkDashSec = 0.45;
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y + enemy.radius * 0.5,
              color: '#4ade80',
              count: 6,
              speed: 95,
              size: 4,
              lifeSec: 0.32,
              shape: 'circle',
            });
          } else {
            enemy.microBehaviorTimerSec = nextT;
          }
        } else if (enemy.defId === 'pineapple_golem') {
          const nextT = (enemy.microBehaviorTimerSec ?? 2.5 + rng() * 2.5) - dtSec;
          if (nextT <= 0) {
            enemy.microBehaviorTimerSec = 4.8 + rng() * 1.2;
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y - enemy.radius * 0.4,
              color: '#facc15',
              count: 8,
              speed: 110,
              size: 4,
              lifeSec: 0.42,
              shape: 'spark',
            });
          } else {
            enemy.microBehaviorTimerSec = nextT;
          }
        } else if (enemy.defId === 'pepperoni_slime') {
          const nextT = (enemy.microBehaviorTimerSec ?? 0.5 + rng() * 0.6) - dtSec;
          if (nextT <= 0) {
            enemy.microBehaviorTimerSec = 0.85 + rng() * 0.45;
            callbacks.onParticles?.({
              x: enemy.x + (rng() - 0.5) * enemy.radius,
              y: enemy.y - 4,
              color: '#fb923c',
              count: 3,
              speed: 65,
              size: 3.2,
              lifeSec: 0.32,
              shape: 'spark',
            });
          } else {
            enemy.microBehaviorTimerSec = nextT;
          }
        }

        // Cozy biome micro-behavior burst: Ink Squid side-zip / flee jet, Melon Boar playful trot
        if ((enemy.inkDashSec ?? 0) > 0) {
          enemy.inkDashSec = Math.max(0, (enemy.inkDashSec ?? 0) - dtSec);
          const burstMult = enemy.defId === 'melon_boar' ? 2.0 : 2.3;
          const dashSpeed = Math.max(85, enemy.moveSpeed) * burstMult;
          desiredVx = enemy.chargeDirX * dashSpeed;
          desiredVy = enemy.chargeDirY * dashSpeed;
        } else if (def?.aiType === 'wander') {
        // Cozy herding creature behavior: wanders gently and drifts into clusters around the chef
        // across medium-long range (64..480px) so players spend time sweeping instead of chasing corners.
        const changeSec = def.aiParams?.['changeDirSec'] ?? 2.0;
        const herdPull = def.aiParams?.['herdPull'] ?? 0.36;
        enemy.aiTimerSec -= dtSec;
        const headingLen = Math.hypot(enemy.chargeDirX, enemy.chargeDirY);
        if (enemy.aiTimerSec <= 0 || headingLen < 0.1) {
          enemy.aiTimerSec = changeSec * (0.65 + rng() * 0.7);
          const a = rng() * Math.PI * 2;
          enemy.chargeDirX = Math.cos(a);
          enemy.chargeDirY = Math.sin(a);
        }

        // Bounce wander heading gently away from arena walls
        const pad = enemy.radius + 24;
        const minWanderX = (layout.walkableMinX ?? layout.wallThickness) + pad;
        const maxWanderX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - pad;
        const minWanderY = (layout.walkableMinY ?? layout.wallThickness) + pad;
        const maxWanderY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - pad;
        if (enemy.x < minWanderX && enemy.chargeDirX < 0) {
          enemy.chargeDirX = Math.abs(enemy.chargeDirX);
        } else if (enemy.x > maxWanderX && enemy.chargeDirX > 0) {
          enemy.chargeDirX = -Math.abs(enemy.chargeDirX);
        }
        if (enemy.y < minWanderY && enemy.chargeDirY < 0) {
          enemy.chargeDirY = Math.abs(enemy.chargeDirY);
        } else if (enemy.y > maxWanderY && enemy.chargeDirY > 0) {
          enemy.chargeDirY = -Math.abs(enemy.chargeDirY);
        }

        let dirX = enemy.chargeDirX;
        let dirY = enemy.chargeDirY;
        if (distToPlayer > 64 && distToPlayer < 480) {
          const pullBoost = distToPlayer > 280 ? herdPull * 1.45 : herdPull;
          dirX += (toPlayerX / distToPlayer) * pullBoost;
          dirY += (toPlayerY / distToPlayer) * pullBoost;
        }
        const norm = Math.hypot(dirX, dirY);
        if (norm > 1e-3 && enemy.moveSpeed > 0) {
          desiredVx = (dirX / norm) * enemy.moveSpeed;
          desiredVy = (dirY / norm) * enemy.moveSpeed;
        }
      } else if (def?.aiType === 'snapper') {
        // Biome 3 Carnivorous Plant: rooted in place, telegraphing an unmistakable vine-fang bite zone
        // before snapping shut on players lingering inside close biting range.
        const snapRange = def.aiParams?.['snapRange'] ?? 84;
        const telegraphSec = def.aiParams?.['telegraphSec'] ?? 0.85;
        const cooldownSec = def.aiParams?.['cooldownSec'] ?? 2.5;
        const snapDamage = def.aiParams?.['snapDamage'] ?? 25;

        enemy.aiTimerSec = Math.max(0, enemy.aiTimerSec - dtSec);
        if (enemy.chargePhase === 'idle') {
          if (enemy.aiTimerSec <= 0 && distToPlayer <= snapRange) {
            enemy.chargePhase = 'telegraph';
            enemy.aiTimerSec = telegraphSec;
          }
        } else if (enemy.chargePhase === 'telegraph') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'dashing';
            enemy.aiTimerSec = 0.28;
            callbacks.onPlaySfx('hit', enemy.x);
            callbacks.onShockwave?.({
              x: enemy.x,
              y: enemy.y,
              radius: snapRange,
              color: '#f43f5e',
              durationSec: 0.24,
            });
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#bef264',
              count: 10,
              speed: 145,
              size: 4.5,
              lifeSec: 0.28,
              shape: 'spark',
            });
            callbacks.onParticles?.({
              x: enemy.x,
              y: enemy.y,
              color: '#fb7185',
              count: 8,
              speed: 120,
              size: 4,
              lifeSec: 0.26,
              shape: 'crumb',
            });
            if (distToPlayer <= snapRange + 6) {
              if (this.damagePlayer(snapDamage, player, godMode, callbacks)) {
                defeated = true;
              }
            }
          }
        } else if (enemy.chargePhase === 'dashing') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'idle';
            enemy.aiTimerSec = cooldownSec;
          }
        }
      } else if (def?.aiType === 'stationary_spawner') {
        const maxChildren = def.aiParams?.['maxChildren'] ?? 3;
        const interval = def.aiParams?.['spawnIntervalSec'] ?? 4.5;
        enemy.aiTimerSec -= dtSec;
        if (enemy.aiTimerSec <= 0 && enemy.spawnedChildrenCount < maxChildren) {
          enemy.aiTimerSec = interval;
          enemy.spawnedChildrenCount += 1;
          callbacks.onSpawnerEmitChild(enemy);
        }
      } else if (def?.aiType === 'ranged_spitter') {
        const fireCd = def.aiParams?.['fireCooldownSec'] ?? 2.4;
        const projSpeed = def.aiParams?.['projectileSpeed'] ?? 205;
        const projDmg = def.aiParams?.['projectileDamage'] ?? 14;
        if (distToPlayer > 220 && enemy.moveSpeed > 0) {
          desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
          desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
        }
        enemy.aiTimerSec -= dtSec;
        if (enemy.aiTimerSec <= 0 && distToPlayer > 1e-3 && distToPlayer < 480) {
          enemy.aiTimerSec = fireCd;
          this.entitySeq += 1;
          this.enemyProjectiles.push({
            id: `proj_${this.entitySeq}`,
            x: enemy.x,
            y: enemy.y,
            vx: (toPlayerX / distToPlayer) * projSpeed,
            vy: (toPlayerY / distToPlayer) * projSpeed,
            radius: 7,
            damage: projDmg,
            color: def.visual.strokeColor,
            remainingSec: 2.5,
          });
        }
      } else if (def?.aiType === 'charger') {
        const chargeCd = def.aiParams?.['chargeCooldownSec'] ?? 2.8;
        const telegraphSec = def.aiParams?.['telegraphSec'] ?? 0.42;
        const dashSec = def.aiParams?.['dashDurationSec'] ?? 0.38;
        const dashMult = def.aiParams?.['chargeSpeedMult'] ?? 2.3;

        enemy.aiTimerSec -= dtSec;
        if (enemy.chargePhase === 'idle') {
          if (distToPlayer > 1e-3) {
            desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
            desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
          }
          if (enemy.aiTimerSec <= 0 && distToPlayer > 60 && distToPlayer < 360) {
            enemy.chargePhase = 'telegraph';
            enemy.aiTimerSec = telegraphSec;
            enemy.chargeDirX = toPlayerX / distToPlayer;
            enemy.chargeDirY = toPlayerY / distToPlayer;
          }
        } else if (enemy.chargePhase === 'telegraph') {
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'dashing';
            enemy.aiTimerSec = dashSec;
          }
        } else if (enemy.chargePhase === 'dashing') {
          desiredVx = enemy.chargeDirX * enemy.moveSpeed * dashMult;
          desiredVy = enemy.chargeDirY * enemy.moveSpeed * dashMult;
          if (enemy.aiTimerSec <= 0) {
            enemy.chargePhase = 'idle';
            enemy.aiTimerSec = chargeCd;
          }
        }
      } else if (distToPlayer > 1e-3 && enemy.moveSpeed > 0) {
        desiredVx = (toPlayerX / distToPlayer) * enemy.moveSpeed;
        desiredVy = (toPlayerY / distToPlayer) * enemy.moveSpeed;
      }
      }

      let sepX = 0;
      let sepY = 0;
      if (enemy.moveSpeed > 0 && enemy.chargePhase !== 'dashing') {
        const searchRadius = enemy.radius * 2 + 16;
        this.enemyGrid.queryRadius(enemy.x, enemy.y, searchRadius, (j, other) => {
          if (i === j) return;
          const dx = enemy.x - other.x;
          const dy = enemy.y - other.y;
          const minSep = enemy.radius + other.radius + 6;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1e-6 && distSq < minSep * minSep) {
            const dist = Math.sqrt(distSq);
            const strength = (minSep - dist) / minSep;
            sepX += (dx / dist) * strength * ENEMY_SEPARATION_STRENGTH;
            sepY += (dy / dist) * strength * ENEMY_SEPARATION_STRENGTH;
          }
        });
      }

      enemy.vx = desiredVx + sepX + enemy.knockbackVx;
      enemy.vy = desiredVy + sepY + enemy.knockbackVy;
      enemy.knockbackVx *= knockbackDecay;
      enemy.knockbackVy *= knockbackDecay;

      enemy.x += enemy.vx * dtSec;
      enemy.y += enemy.vy * dtSec;
      this.clampCircleInArena(enemy, enemy.radius, layout);

      const contactDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
      const minContact = player.radius + enemy.radius - 2;
      if (contactDist < minContact) {
        if (contactDist > 1e-4 && enemy.moveSpeed > 0) {
          const push = minContact - contactDist;
          enemy.x -= ((player.x - enemy.x) / contactDist) * push;
          enemy.y -= ((player.y - enemy.y) / contactDist) * push;
        }
        if (
          enemy.contactDamage > 0 &&
          this.damagePlayer(enemy.contactDamage, player, godMode, callbacks)
        ) {
          defeated = true;
        }
      }
    }

    return defeated;
  }

  private updateLootDrops(
    dtSec: number,
    layout: SceneLayout,
    player: Readonly<PlayerSpatialState>,
    pickupRadius: number,
    callbacks: CombatStepCallbacks,
  ): boolean {
    let pickedAny = false;
    const popDecay = Math.exp(-8 * dtSec);

    for (let i = this.lootDrops.length - 1; i >= 0; i -= 1) {
      const drop = this.lootDrops[i]!;
      drop.ageSec += dtSec;

      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const dist = Math.hypot(dx, dy);

      if (drop.ageSec >= LOOT_POP_SETTLE_SEC && dist <= pickupRadius) {
        drop.magnetized = true;
      }

      if (drop.magnetized && dist > 1e-3) {
        drop.vx = (dx / dist) * LOOT_MAGNET_SPEED;
        drop.vy = (dy / dist) * LOOT_MAGNET_SPEED;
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
