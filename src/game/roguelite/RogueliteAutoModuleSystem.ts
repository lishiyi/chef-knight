/**
 * Independent off-hand auto-module & Goblin sous-chef summon simulation system
 * for Roguelite mode ("Hearth Trial").
 *
 * Drives all 8 auto-modules across Tiers 1–4 with Epic (Tier 4) special effects:
 * - mod_chain_lightning_stove (T4: final jump electric shockwave burst)
 * - mod_bouncing_rolling_pin (T4: wall bounces amplify damage +20% instead of decaying)
 * - mod_schnitzel_hammer (T4: slam clears enemy projectiles inside impact radius)
 * - mod_orbiting_spatulas (T4: shatters normal enemy projectiles on contact)
 * - mod_frost_shaved_ice (T4: frost shards burst into an ice shockwave after 2 hits or end of flight)
 * - mod_chili_turret_goblin (T4: homing fireballs explode in AoE + burn DoT)
 * - mod_soup_patrol_goblin (T4: wider scalding soup splash + burn DoT + stronger heal)
 * - mod_pepper_mortar_goblin (T4: mortar blast scatters 3 secondary micro pepper bomblets)
 *
 * Also advances friendly Roguelite projectiles (chili fireballs, frost shards,
 * Iron Spatula bouncing piercing pancakes, and Parry Wok Lid reflected enemy projectiles).
 * Zero React dependencies.
 */
import type { BiomeId } from '@/data';
import {
  getRogueliteAutoModuleDef,
  getRogueliteRangedWeaponProfile,
  type RogueliteEquippedModule,
  type RogueliteModuleCooldownSnapshot,
  type RogueliteModuleTier,
  type RogueliteRangedVisualStyle,
  type RogueliteWeaponId,
} from '@/data/roguelite';
import type {
  EnemyProjectileEntity,
  HammerSlamVisual,
  LightningBoltVisual,
  OrbitingSpatulaPos,
  RollingPinProjectile,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { CombatStepCallbacks, CombatSystem } from '@/game/systems/CombatSystem';
import {
  distancePointToRect,
  type PlayerSpatialState,
  resolveCircleVsRect,
} from '@/game/systems/MovementSystem';
import type { RogueliteComputedStats } from './rogueliteStats';

const SPATULA_HIT_RADIUS = 19;
const PIN_PAD = 18;

/** Lifetime (seconds) of a Roguelite Iron Spatula bouncing pancake projectile. */
export const ROGUELITE_PANCAKE_LIFETIME_SEC = 1.45;
/** Max wall bounces for a Roguelite Iron Spatula bouncing pancake projectile. */
export const ROGUELITE_PANCAKE_MAX_BOUNCES = 1;
/** Max concurrent active bouncing pancake projectiles allowed on screen at once. */
export const ROGUELITE_MAX_ACTIVE_PANCAKES = 4;
/** Max concurrent active ranged primary projectiles allowed on screen at once. */
export const ROGUELITE_MAX_ACTIVE_RANGED_PRIMARY = 42;

/** Global cooldown for Tier 4 orbiting spatula projectile shattering. */
export const ROGUELITE_ORBIT_SHATTER_COOLDOWN_SEC = 1.85;
/** Shorter global cooldown for Tier 5 Mythic orbiting spatula projectile shattering. */
export const ROGUELITE_ORBIT_SHATTER_COOLDOWN_T5_SEC = 1.1;

/** Mythic Chronos Spice Hourglass automatic chrono pulse interval (seconds). */
export const ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC = 4.8;
/** Mythic Chronos Spice Hourglass bullet-clear radius (px). */
export const ROGUELITE_MYTHIC_CHRONO_PURGE_RADIUS_PX = 185;
/** Max non-Boss enemy projectiles cleared per Chronos Spice Hourglass pulse. */
export const ROGUELITE_MYTHIC_CHRONO_PURGE_MAX_BULLETS = 5;
/** Mythic Grand Brigade Bell extra cooldown multiplier & summon/module damage multiplier. */
export const ROGUELITE_MYTHIC_OVERDRIVE_CD_MULT = 0.86;
export const ROGUELITE_MYTHIC_OVERDRIVE_DMG_MULT = 1.15;

/** Pressure Relief Valve inner bullet-clear radius (px). */
export const ROGUELITE_SHOCKWAVE_CLEAR_RADIUS_PX = 105;

/** Max non-Boss enemy projectiles cleared per Pressure Relief Valve shockwave. */
export const ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS = 4;

/** Bonus scaling multiplier applied to summonPowerMult (> 1) for goblin_summon modules. */
export const ROGUELITE_GOBLIN_SUMMON_POWER_SCALING = 1.35;

/**
 * Computes effective summon damage multiplier for goblin_summon modules.
 * Amplifies positive summonPowerMult bonuses without inflating signature_auto modules.
 */
export function computeGoblinSummonPowerMult(baseSummonPowerMult: number): number {
  return baseSummonPowerMult > 1
    ? 1 + (baseSummonPowerMult - 1) * ROGUELITE_GOBLIN_SUMMON_POWER_SCALING
    : baseSummonPowerMult;
}

/** Soup Pot Goblin proximity heal aura radius (px) by tier. */
export const ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER: Readonly<Record<RogueliteModuleTier, number>> = {
  1: 128,
  2: 142,
  3: 158,
  4: 175,
  5: 192,
};

/** Soup Pot Goblin proximity heal rate (HP/sec) by tier while player stands inside aura. */
export const ROGUELITE_SOUP_HEAL_RATE_BY_TIER: Readonly<Record<RogueliteModuleTier, number>> = {
  1: 1.6,
  2: 2.5,
  3: 3.6,
  4: 5.0,
  5: 6.2,
};

export interface RogueliteGoblinSummonEntity {
  readonly id: string;
  readonly moduleInstanceId: string;
  readonly kind: 'chili_turret' | 'soup_patrol' | 'pepper_mortar';
  readonly tier: RogueliteModuleTier;
  x: number;
  y: number;
  facingLeft: boolean;
  actionTimerSec: number;
  animPhaseSec: number;
  patrolAngleRad: number;
  healRadiusPx?: number;
  playerInHealAura?: boolean;
  healCarry?: number;
}

export interface RogueliteFriendlyProjectile {
  readonly id: string;
  readonly kind:
    | 'chili_fireball'
    | 'bouncing_pancake'
    | 'reflected_bullet'
    | 'frost_shard'
    | 'ranged_primary'
    | 'skewer_bolt';
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly radius: number;
  damage: number;
  remainingSec: number;
  bouncesRemaining: number;
  readonly piercing: boolean;
  piercesRemaining?: number;
  readonly maxPierceCount?: number;
  readonly critChance?: number;
  readonly critMult?: number;
  readonly knockSpeed?: number;
  readonly homingTurnRateRad?: number;
  readonly applyBurnOnHit?: boolean;
  readonly rangedVisualStyle?: RogueliteRangedVisualStyle;
  readonly tier?: RogueliteModuleTier;
  readonly color: string;
  readonly hitEnemyIds: Set<string>;
  frostBurstTriggered?: boolean;
  boltBurstTriggered?: boolean;
}

interface ModuleCooldownState {
  remainingSec: number;
  maxSec: number;
}

interface TieredRollingPin extends RollingPinProjectile {
  readonly tier: RogueliteModuleTier;
}

interface TieredThrownHammer extends ThrownHammerProjectile {
  readonly tier: RogueliteModuleTier;
}

export interface RogueliteAutoModuleStepOptions {
  readonly dtSec: number;
  readonly layout: SceneLayout;
  readonly player: Readonly<PlayerSpatialState>;
  readonly biomeId: BiomeId;
  readonly equippedModules: readonly RogueliteEquippedModule[];
  readonly stats: RogueliteComputedStats;
  readonly combatSystem: CombatSystem;
  readonly callbacks: CombatStepCallbacks;
  readonly onHealPlayer: (amount: number) => void;
  readonly onBulletsCleared?: (count: number) => void;
  readonly onChronoPurgePulse?: () => void;
  readonly rng?: () => number;
}

export class RogueliteAutoModuleSystem {
  readonly rollingPins: TieredRollingPin[] = [];
  readonly lightningBolts: LightningBoltVisual[] = [];
  readonly thrownHammers: TieredThrownHammer[] = [];
  readonly hammerSlams: HammerSlamVisual[] = [];
  readonly goblinSummons: RogueliteGoblinSummonEntity[] = [];
  readonly friendlyProjectiles: RogueliteFriendlyProjectile[] = [];

  private readonly moduleCooldowns = new Map<string, ModuleCooldownState>();
  private readonly spatulaHitCooldowns = new Map<string, number>();
  private readonly reusableSpatulaBuffer: OrbitingSpatulaPos[] = [];
  private readonly reusableOrbitMeta: Array<OrbitingSpatulaPos & { tier: RogueliteModuleTier }> =
    [];
  private spatulaAngleRad = 0;
  private orbitShatterCooldownSec = 0;
  private chronoPurgeTimerSec = ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC;
  private entitySeq = 0;
  private summonSyncKey = '';

  clearWaveEntities(): void {
    this.rollingPins.length = 0;
    this.lightningBolts.length = 0;
    this.thrownHammers.length = 0;
    this.hammerSlams.length = 0;
    this.goblinSummons.length = 0;
    this.friendlyProjectiles.length = 0;
    this.spatulaHitCooldowns.clear();
    this.orbitShatterCooldownSec = 0;
    this.chronoPurgeTimerSec = ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC;
    this.summonSyncKey = '';
  }

  reset(): void {
    this.clearWaveEntities();
    this.moduleCooldowns.clear();
    this.spatulaAngleRad = 0;
    this.entitySeq = 0;
  }

  private nextId(prefix: string): string {
    this.entitySeq += 1;
    return `rl_${prefix}_${this.entitySeq}`;
  }

  /** Reduces remaining cooldowns on all active modules (e.g. triggered by crit proc items). */
  reduceAllCooldowns(seconds: number): void {
    if (seconds <= 0) return;
    for (const state of this.moduleCooldowns.values()) {
      state.remainingSec = Math.max(0, state.remainingSec - seconds);
    }
  }

  /** Launches friendly ranged primary weapon shots tailored to the 3 ranged roguelite weapons + active ranged mods. */
  spawnRangedPrimaryShots(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly weaponId: RogueliteWeaponId;
    readonly baseDamage: number;
    readonly critChance: number;
    readonly critMult: number;
    readonly effectiveRange: number;
    readonly activeEffects: ReadonlySet<string>;
  }): void {
    const { player, weaponId, baseDamage, critChance, critMult, effectiveRange, activeEffects } =
      options;
    const profile = getRogueliteRangedWeaponProfile(weaponId);
    const hasMultishot = activeEffects.has('ranged_multishot');
    const hasPierceBurn = activeEffects.has('ranged_pierce_burn');
    const hasRicochet = activeEffects.has('ranged_ricochet');

    const speed = profile.projectileSpeed;
    const lifeSec = Math.max(0.28, effectiveRange / Math.max(120, speed));
    const maxPierceCount = profile.pierceCount + (hasPierceBurn ? 2 : 0);
    const bouncesRemaining = hasRicochet ? 1 : 0;
    const primaryDamage = Math.max(1, Math.round(baseDamage * profile.damageMult));
    const baseAngle = player.aimAngleRad;
    const cosA = Math.cos(baseAngle);
    const sinA = Math.sin(baseAngle);
    const perpX = -sinA;
    const perpY = cosA;

    const pushShot = (
      angleRad: number,
      damage: number,
      lateralOffsetPx: number,
      radiusScale = 1,
    ) => {
      let activeRangedCount = 0;
      for (const p of this.friendlyProjectiles) {
        if (p.kind === 'ranged_primary') activeRangedCount += 1;
      }
      while (activeRangedCount >= ROGUELITE_MAX_ACTIVE_RANGED_PRIMARY) {
        const oldestIdx = this.friendlyProjectiles.findIndex((p) => p.kind === 'ranged_primary');
        if (oldestIdx < 0) break;
        this.friendlyProjectiles.splice(oldestIdx, 1);
        activeRangedCount -= 1;
      }

      const vx = Math.cos(angleRad) * speed;
      const vy = Math.sin(angleRad) * speed;
      this.friendlyProjectiles.push({
        id: this.nextId('ranged'),
        kind: 'ranged_primary',
        x: player.x + Math.cos(angleRad) * (player.radius + 10) + perpX * lateralOffsetPx,
        y: player.y + Math.sin(angleRad) * (player.radius + 10) + perpY * lateralOffsetPx,
        vx,
        vy,
        radius: Math.max(6, Math.round(profile.projectileRadius * radiusScale)),
        damage: Math.max(1, Math.round(damage)),
        remainingSec: lifeSec,
        bouncesRemaining,
        piercing: maxPierceCount > 0,
        piercesRemaining: maxPierceCount,
        maxPierceCount,
        critChance,
        critMult,
        knockSpeed: profile.knockSpeed,
        homingTurnRateRad: profile.homingTurnRateRad,
        applyBurnOnHit: hasPierceBurn,
        rangedVisualStyle: profile.visualStyle,
        color: profile.color,
        hitEnemyIds: new Set(),
      });
    };

    if (profile.projectileCount >= 2) {
      const offset = profile.parallelOffsetPx ?? 9;
      pushShot(baseAngle, primaryDamage, -offset);
      pushShot(baseAngle, primaryDamage, offset);
    } else {
      pushShot(baseAngle, primaryDamage, 0);
    }

    // Ranged Weapon Mod #1 (Twin Volley): +2 angled side bolts at 55% damage
    if (hasMultishot) {
      const sideDamage = Math.max(1, Math.round(primaryDamage * 0.55));
      const spreadRad = 0.19;
      pushShot(baseAngle - spreadRad, sideDamage, 0, 0.85);
      pushShot(baseAngle + spreadRad, sideDamage, 0, 0.85);
    }
  }

  /** Launches a piercing, wall-bouncing hot iron pancake (Iron Spatula Weapon Mod #3). */
  spawnBouncingPancake(player: Readonly<PlayerSpatialState>, damage: number): void {
    let activePancakeCount = 0;
    for (const proj of this.friendlyProjectiles) {
      if (proj.kind === 'bouncing_pancake') activePancakeCount += 1;
    }
    while (activePancakeCount >= ROGUELITE_MAX_ACTIVE_PANCAKES) {
      const oldestIdx = this.friendlyProjectiles.findIndex((p) => p.kind === 'bouncing_pancake');
      if (oldestIdx < 0) break;
      this.friendlyProjectiles.splice(oldestIdx, 1);
      activePancakeCount -= 1;
    }

    const speed = 440;
    const angle = player.aimAngleRad;
    this.friendlyProjectiles.push({
      id: this.nextId('pancake'),
      kind: 'bouncing_pancake',
      x: player.x + Math.cos(angle) * (player.radius + 14),
      y: player.y + Math.sin(angle) * (player.radius + 14),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 14,
      damage: Math.max(1, Math.round(damage)),
      remainingSec: ROGUELITE_PANCAKE_LIFETIME_SEC,
      bouncesRemaining: ROGUELITE_PANCAKE_MAX_BOUNCES,
      piercing: true,
      color: '#38bdf8',
      hitEnemyIds: new Set(),
    });
  }

  /** Converts a parried enemy projectile into a high-speed reflected friendly shot (Parry Wok Lid). */
  spawnReflectedProjectile(proj: EnemyProjectileEntity, aimAngleRad: number, damage: number): void {
    const origSpeed = Math.hypot(proj.vx, proj.vy);
    const speed = Math.max(360, origSpeed * 1.45);
    this.friendlyProjectiles.push({
      id: this.nextId('reflect'),
      kind: 'reflected_bullet',
      x: proj.x,
      y: proj.y,
      vx: Math.cos(aimAngleRad) * speed,
      vy: Math.sin(aimAngleRad) * speed,
      radius: Math.max(9, proj.radius),
      damage: Math.max(1, Math.round(damage)),
      remainingSec: 1.8,
      bouncesRemaining: 0,
      piercing: false,
      color: '#38bdf8',
      hitEnemyIds: new Set(),
    });
  }

  /** Releases a radial knockback & bullet-clearing shockwave on player hit/dodge (Pressure Relief Valve). */
  triggerShockwaveBurst(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly damage: number;
    readonly biomeId: BiomeId;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
    readonly onBulletsCleared?: (count: number) => void;
    readonly rng?: () => number;
  }): void {
    const {
      player,
      damage,
      biomeId,
      combatSystem,
      callbacks,
      onBulletsCleared,
      rng = Math.random,
    } = options;
    const radius = 165;
    callbacks.onShockwave?.({
      x: player.x,
      y: player.y,
      radius,
      color: '#38bdf8',
      durationSec: 0.32,
    });
    callbacks.onParticles?.({
      x: player.x,
      y: player.y,
      color: '#7dd3fc',
      count: 18,
      speed: 220,
      size: 5,
      lifeSec: 0.38,
      shape: 'spark',
    });
    callbacks.onPlaySfx('hammer', player.x, { volumeScale: 0.72, pitchScale: 1.25 });

    // Clear up to ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS nearest non-Boss projectiles in inner relief zone
    const clearCandidates: Array<{ proj: EnemyProjectileEntity; dist: number }> = [];
    for (let i = 0; i < combatSystem.enemyProjectiles.length; i += 1) {
      const p = combatSystem.enemyProjectiles[i]!;
      if (p.destructible === false || p.isBossProjectile) continue;
      const dist = Math.hypot(p.x - player.x, p.y - player.y);
      if (dist <= ROGUELITE_SHOCKWAVE_CLEAR_RADIUS_PX + p.radius) {
        clearCandidates.push({ proj: p, dist });
      }
    }
    let clearedCount = 0;
    if (clearCandidates.length > 0) {
      clearCandidates.sort((a, b) => a.dist - b.dist);
      const toRemove = new Set<EnemyProjectileEntity>();
      const limit = Math.min(ROGUELITE_SHOCKWAVE_CLEAR_MAX_BULLETS, clearCandidates.length);
      for (let i = 0; i < limit; i += 1) {
        toRemove.add(clearCandidates[i]!.proj);
      }
      for (let i = combatSystem.enemyProjectiles.length - 1; i >= 0; i -= 1) {
        if (toRemove.has(combatSystem.enemyProjectiles[i]!)) {
          const last = combatSystem.enemyProjectiles.pop()!;
          if (i < combatSystem.enemyProjectiles.length) {
            combatSystem.enemyProjectiles[i] = last;
          }
          clearedCount += 1;
        }
      }
    }
    if (clearedCount > 0) {
      onBulletsCleared?.(clearedCount);
    }

    const hitIds: string[] = [];
    for (const enemy of combatSystem.enemies) {
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= radius + enemy.radius) {
        hitIds.push(enemy.id);
      }
    }
    for (const eid of hitIds) {
      const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
      if (idx === -1) continue;
      combatSystem.applyRogueliteDamageToEnemy({
        enemyIndex: idx,
        damage: Math.max(1, Math.round(damage)),
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: 320,
        biomeId,
        textColor: '#7dd3fc',
        isSignature: true,
        callbacks,
        rng,
      });
    }
  }

  /** Releases a cool star-blue starburst AoE around a critically struck target (Starfire Crown Wok). */
  triggerMythicCritStarburst(options: {
    readonly targetX: number;
    readonly targetY: number;
    readonly damage: number;
    readonly biomeId: BiomeId;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
    readonly rng?: () => number;
  }): void {
    const {
      targetX,
      targetY,
      damage,
      biomeId,
      combatSystem,
      callbacks,
      rng = Math.random,
    } = options;
    const radius = 96;
    const burstDamage = Math.max(4, Math.round(damage * 0.45));
    callbacks.onShockwave?.({
      x: targetX,
      y: targetY,
      radius,
      color: '#38bdf8',
      durationSec: 0.28,
    });
    callbacks.onParticles?.({
      x: targetX,
      y: targetY,
      color: '#bae6fd',
      count: 14,
      speed: 195,
      size: 4.2,
      lifeSec: 0.34,
      shape: 'spark',
    });
    callbacks.onParticles?.({
      x: targetX,
      y: targetY,
      color: '#fde68a',
      count: 6,
      speed: 145,
      size: 3.2,
      lifeSec: 0.28,
      shape: 'spark',
    });
    callbacks.onPlaySfx('lightning', targetX, { volumeScale: 0.46, pitchScale: 1.38 });

    const hitIds: string[] = [];
    for (const enemy of combatSystem.enemies) {
      if (Math.hypot(enemy.x - targetX, enemy.y - targetY) <= radius + enemy.radius) {
        hitIds.push(enemy.id);
      }
    }
    for (const eid of hitIds) {
      const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
      if (idx === -1) continue;
      combatSystem.applyRogueliteDamageToEnemy({
        enemyIndex: idx,
        damage: burstDamage,
        sourceX: targetX,
        sourceY: targetY,
        knockSpeed: 95,
        biomeId,
        textColor: '#7dd3fc',
        isSignature: true,
        suppressChainSplash: true,
        callbacks,
        rng,
      });
    }
  }

  /** Releases an ice-blue chrono pulse clearing up to 5 nearby non-Boss bullets and granting a temporal shield (Chronos Spice Hourglass). */
  private triggerMythicChronoPurge(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
    readonly onBulletsCleared?: (count: number) => void;
    readonly onChronoPurgePulse?: () => void;
  }): void {
    const { player, combatSystem, callbacks, onBulletsCleared, onChronoPurgePulse } = options;
    onChronoPurgePulse?.();
    callbacks.onShockwave?.({
      x: player.x,
      y: player.y,
      radius: ROGUELITE_MYTHIC_CHRONO_PURGE_RADIUS_PX,
      color: '#38bdf8',
      durationSec: 0.34,
    });
    callbacks.onParticles?.({
      x: player.x,
      y: player.y,
      color: '#bae6fd',
      count: 14,
      speed: 180,
      size: 4,
      lifeSec: 0.32,
      shape: 'spark',
    });

    const clearCandidates: Array<{ proj: EnemyProjectileEntity; dist: number }> = [];
    for (let i = 0; i < combatSystem.enemyProjectiles.length; i += 1) {
      const p = combatSystem.enemyProjectiles[i]!;
      if (p.destructible === false || p.isBossProjectile) continue;
      const dist = Math.hypot(p.x - player.x, p.y - player.y);
      if (dist <= ROGUELITE_MYTHIC_CHRONO_PURGE_RADIUS_PX + p.radius) {
        clearCandidates.push({ proj: p, dist });
      }
    }
    let clearedCount = 0;
    if (clearCandidates.length > 0) {
      clearCandidates.sort((a, b) => a.dist - b.dist);
      const toRemove = new Set<EnemyProjectileEntity>();
      const limit = Math.min(ROGUELITE_MYTHIC_CHRONO_PURGE_MAX_BULLETS, clearCandidates.length);
      for (let i = 0; i < limit; i += 1) {
        toRemove.add(clearCandidates[i]!.proj);
      }
      for (let i = combatSystem.enemyProjectiles.length - 1; i >= 0; i -= 1) {
        if (toRemove.has(combatSystem.enemyProjectiles[i]!)) {
          const last = combatSystem.enemyProjectiles.pop()!;
          if (i < combatSystem.enemyProjectiles.length) {
            combatSystem.enemyProjectiles[i] = last;
          }
          clearedCount += 1;
        }
      }
    }
    if (clearedCount > 0) {
      onBulletsCleared?.(clearedCount);
      callbacks.onPlaySfx('shield_block', player.x, { volumeScale: 0.55, pitchScale: 1.28 });
    }
  }

  getOrbitingSpatulas(
    playerX: number,
    playerY: number,
    equippedModules: readonly RogueliteEquippedModule[],
  ): readonly OrbitingSpatulaPos[] {
    this.computeOrbitSpatulasInternal(playerX, playerY, equippedModules);
    return this.reusableSpatulaBuffer;
  }

  getCooldownSnapshots(
    equippedModules: readonly RogueliteEquippedModule[],
  ): readonly RogueliteModuleCooldownSnapshot[] {
    return equippedModules.map((mod) => {
      const state = this.moduleCooldowns.get(mod.instanceId);
      const ratio =
        state && state.maxSec > 0 ? Math.max(0, Math.min(1, state.remainingSec / state.maxSec)) : 0;
      return {
        instanceId: mod.instanceId,
        moduleId: mod.moduleId,
        tier: mod.tier,
        cooldownRatio: Math.round(ratio * 100) / 100,
      };
    });
  }

  private computeOrbitSpatulasInternal(
    playerX: number,
    playerY: number,
    equippedModules: readonly RogueliteEquippedModule[],
  ): void {
    this.reusableSpatulaBuffer.length = 0;
    this.reusableOrbitMeta.length = 0;

    let slotOffset = 0;
    for (const mod of equippedModules) {
      if (mod.moduleId !== 'mod_orbiting_spatulas') continue;
      const def = getRogueliteAutoModuleDef(mod.moduleId);
      const spec = def?.tiers[mod.tier];
      if (!spec) continue;
      const count = spec.projectileOrUnitCount;
      const orbitRadius = spec.rangePx;
      for (let i = 0; i < count; i += 1) {
        const angleRad = this.spatulaAngleRad + slotOffset + (i * Math.PI * 2) / count;
        const pos = {
          x: playerX + Math.cos(angleRad) * orbitRadius,
          y: playerY + Math.sin(angleRad) * orbitRadius,
          angleRad,
        };
        this.reusableSpatulaBuffer.push(pos);
        this.reusableOrbitMeta.push({ ...pos, tier: mod.tier });
      }
      slotOffset += 0.55;
    }
  }

  private resolveSafeSummonPosition(
    originX: number,
    originY: number,
    baseAngle: number,
    baseDist: number,
    layout: SceneLayout,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
  ): { x: number; y: number } {
    const summonRadius = 22;
    const angleOffsets = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, Math.PI];
    const isClear = (cx: number, cy: number): boolean => {
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(cx, cy, obs) < summonRadius) {
          return false;
        }
      }
      return true;
    };

    for (const offset of angleOffsets) {
      const a = baseAngle + offset;
      const candX = Math.max(minX, Math.min(maxX, originX + Math.cos(a) * baseDist));
      const candY = Math.max(minY, Math.min(maxY, originY + Math.sin(a) * baseDist));
      if (isClear(candX, candY)) {
        return { x: candX, y: candY };
      }
    }

    // Fallback: clamp and push out of any overlapping solid obstacle
    const pos = {
      x: Math.max(minX, Math.min(maxX, originX + Math.cos(baseAngle) * baseDist)),
      y: Math.max(minY, Math.min(maxY, originY + Math.sin(baseAngle) * baseDist)),
    };
    for (let iter = 0; iter < 2; iter += 1) {
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        resolveCircleVsRect(pos, summonRadius, obs);
      }
      pos.x = Math.max(minX, Math.min(maxX, pos.x));
      pos.y = Math.max(minY, Math.min(maxY, pos.y));
    }
    return pos;
  }

  private ensureGoblinSummonsSynced(
    equippedModules: readonly RogueliteEquippedModule[],
    player: Readonly<PlayerSpatialState>,
    layout: SceneLayout,
    rng: () => number = Math.random,
  ): void {
    const keyParts: string[] = [];
    const pendingSummons: Array<{
      readonly moduleInstanceId: string;
      readonly kind: 'chili_turret' | 'soup_patrol' | 'pepper_mortar';
      readonly tier: RogueliteModuleTier;
    }> = [];
    for (const mod of equippedModules) {
      if (
        mod.moduleId !== 'mod_chili_turret_goblin' &&
        mod.moduleId !== 'mod_soup_patrol_goblin' &&
        mod.moduleId !== 'mod_pepper_mortar_goblin'
      ) {
        continue;
      }
      keyParts.push(`${mod.instanceId}:${mod.moduleId}:${mod.tier}`);
      const def = getRogueliteAutoModuleDef(mod.moduleId);
      const spec = def?.tiers[mod.tier];
      if (!spec) continue;
      const kind: 'chili_turret' | 'soup_patrol' | 'pepper_mortar' =
        mod.moduleId === 'mod_chili_turret_goblin'
          ? 'chili_turret'
          : mod.moduleId === 'mod_pepper_mortar_goblin'
            ? 'pepper_mortar'
            : 'soup_patrol';
      for (let i = 0; i < spec.projectileOrUnitCount; i += 1) {
        pendingSummons.push({
          moduleInstanceId: mod.instanceId,
          kind,
          tier: mod.tier,
        });
      }
    }
    const nextKey = keyParts.join('|');
    if (nextKey === this.summonSyncKey) return;
    this.summonSyncKey = nextKey;
    this.goblinSummons.length = 0;

    const walkMinX = layout.walkableMinX ?? layout.wallThickness;
    const walkMaxX = layout.walkableMaxX ?? layout.width - layout.wallThickness;
    const walkMinY = layout.walkableMinY ?? layout.wallThickness;
    const walkMaxY = layout.walkableMaxY ?? layout.height - layout.wallThickness;
    const minX = walkMinX + 34;
    const maxX = walkMaxX - 34;
    const minY = walkMinY + 34;
    const maxY = walkMaxY - 34;
    const safeMinX = Math.min(maxX, Math.max(minX, walkMinX + 72));
    const safeMaxX = Math.max(safeMinX, Math.min(maxX, walkMaxX - 72));
    const safeMinY = Math.min(maxY, Math.max(minY, walkMinY + 72));
    const safeMaxY = Math.max(safeMinY, Math.min(maxY, walkMaxY - 72));

    const isClearOfObstacles = (cx: number, cy: number): boolean => {
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(cx, cy, obs) < 32) {
          return false;
        }
      }
      return true;
    };
    const isClearOfSummons = (cx: number, cy: number): boolean => {
      for (const existing of this.goblinSummons) {
        if (Math.hypot(cx - existing.x, cy - existing.y) < 95) {
          return false;
        }
      }
      return true;
    };

    for (let unitOrdinal = 0; unitOrdinal < pendingSummons.length; unitOrdinal += 1) {
      const entry = pendingSummons[unitOrdinal]!;
      let chosen: { x: number; y: number } | null = null;

      for (let attempt = 0; attempt < 28; attempt += 1) {
        const cx = safeMinX + rng() * Math.max(1, safeMaxX - safeMinX);
        const cy = safeMinY + rng() * Math.max(1, safeMaxY - safeMinY);
        if (!isClearOfObstacles(cx, cy)) continue;
        if (!isClearOfSummons(cx, cy)) continue;
        if (Math.hypot(cx - player.x, cy - player.y) < 100) continue;
        chosen = { x: cx, y: cy };
        break;
      }

      if (!chosen) {
        for (let attempt = 0; attempt < 16; attempt += 1) {
          const cx = safeMinX + rng() * Math.max(1, safeMaxX - safeMinX);
          const cy = safeMinY + rng() * Math.max(1, safeMaxY - safeMinY);
          if (!isClearOfObstacles(cx, cy)) continue;
          if (!isClearOfSummons(cx, cy)) continue;
          chosen = { x: cx, y: cy };
          break;
        }
      }

      const fallbackAngle = rng() * Math.PI * 2;
      const fallbackDist = 125 + rng() * 55;
      const pos =
        chosen ??
        this.resolveSafeSummonPosition(
          player.x,
          player.y,
          fallbackAngle,
          fallbackDist,
          layout,
          minX,
          maxX,
          minY,
          maxY,
        );
      const angle = Math.atan2(pos.y - player.y, pos.x - player.x);
      this.goblinSummons.push({
        id: this.nextId(entry.kind),
        moduleInstanceId: entry.moduleInstanceId,
        kind: entry.kind,
        tier: entry.tier,
        x: pos.x,
        y: pos.y,
        facingLeft: Math.cos(angle) < 0,
        actionTimerSec: 0.4 + unitOrdinal * 0.15,
        animPhaseSec: unitOrdinal * 0.7,
        patrolAngleRad: angle,
        ...(entry.kind === 'soup_patrol'
          ? {
              healRadiusPx: ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[entry.tier],
              playerInHealAura: false,
              healCarry: 0,
            }
          : {}),
      });
    }
  }

  step(options: RogueliteAutoModuleStepOptions): boolean {
    const {
      dtSec,
      layout,
      player,
      biomeId,
      equippedModules,
      stats,
      combatSystem,
      callbacks,
      onBulletsCleared,
      onChronoPurgePulse,
      rng = Math.random,
    } = options;

    let changed = false;

    if (this.orbitShatterCooldownSec > 0) {
      this.orbitShatterCooldownSec = Math.max(0, this.orbitShatterCooldownSec - dtSec);
    }

    const hasSummonOverdrive = stats.activeSpecialEffects.includes('mythic_summon_overdrive');
    const overdriveCdMult = hasSummonOverdrive ? ROGUELITE_MYTHIC_OVERDRIVE_CD_MULT : 1;
    const overdriveDmgMult = hasSummonOverdrive ? ROGUELITE_MYTHIC_OVERDRIVE_DMG_MULT : 1;

    // Mythic Chronos Spice Hourglass: periodic ice-blue bullet-clearing & temporal-shield wave
    if (stats.activeSpecialEffects.includes('mythic_chrono_purge')) {
      this.chronoPurgeTimerSec -= dtSec;
      if (this.chronoPurgeTimerSec <= 0) {
        this.chronoPurgeTimerSec = ROGUELITE_MYTHIC_CHRONO_PURGE_COOLDOWN_SEC;
        this.triggerMythicChronoPurge({
          player,
          combatSystem,
          callbacks,
          onBulletsCleared,
          onChronoPurgePulse,
        });
        changed = true;
      }
    }

    // Decay transient visual effects
    for (let i = this.lightningBolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.lightningBolts[i]!;
      bolt.remainingSec -= dtSec;
      if (bolt.remainingSec <= 0) {
        this.lightningBolts.splice(i, 1);
      }
    }
    for (let i = this.hammerSlams.length - 1; i >= 0; i -= 1) {
      const slam = this.hammerSlams[i]!;
      slam.elapsedSec += dtSec;
      if (slam.elapsedSec >= slam.durationSec) {
        this.hammerSlams.splice(i, 1);
      }
    }
    for (const [key, rem] of this.spatulaHitCooldowns.entries()) {
      if (rem - dtSec <= 0) {
        this.spatulaHitCooldowns.delete(key);
      } else {
        this.spatulaHitCooldowns.set(key, rem - dtSec);
      }
    }

    // Prune stale module cooldown keys
    const activeIds = new Set(equippedModules.map((m) => m.instanceId));
    for (const key of this.moduleCooldowns.keys()) {
      if (!activeIds.has(key)) {
        this.moduleCooldowns.delete(key);
      }
    }

    this.ensureGoblinSummonsSynced(equippedModules, player, layout, rng);

    // 1) Tick active cooldown-driven signature auto modules
    let hasOrbitSpatula = false;
    let highestOrbitTier: RogueliteModuleTier = 1;
    for (const mod of equippedModules) {
      const def = getRogueliteAutoModuleDef(mod.moduleId);
      const spec = def?.tiers[mod.tier];
      if (!def || !spec) continue;

      if (mod.moduleId === 'mod_orbiting_spatulas') {
        hasOrbitSpatula = true;
        if (mod.tier > highestOrbitTier) highestOrbitTier = mod.tier;
        continue;
      }
      if (def.kind === 'goblin_summon') {
        continue;
      }

      const effectiveCd = Math.max(
        0.22,
        spec.cooldownSec * stats.skillCooldownMult * overdriveCdMult,
      );
      let cdState = this.moduleCooldowns.get(mod.instanceId);
      if (!cdState) {
        cdState = { remainingSec: Math.min(0.45, effectiveCd * 0.35), maxSec: effectiveCd };
        this.moduleCooldowns.set(mod.instanceId, cdState);
      }
      cdState.maxSec = effectiveCd;
      cdState.remainingSec = Math.max(0, cdState.remainingSec - dtSec);
      if (cdState.remainingSec > 0) continue;

      const baseModuleDamage = Math.max(
        1,
        Math.round(stats.finalDamage * spec.damageMult * stats.summonPowerMult * overdriveDmgMult),
      );

      if (mod.moduleId === 'mod_chain_lightning_stove') {
        const fired = this.fireChainLightning({
          player,
          biomeId,
          tier: mod.tier,
          damage: baseModuleDamage,
          maxJumps: spec.projectileOrUnitCount,
          rangePx: spec.rangePx,
          combatSystem,
          callbacks,
          rng,
        });
        if (fired) {
          cdState.remainingSec = effectiveCd;
          changed = true;
        }
      } else if (mod.moduleId === 'mod_bouncing_rolling_pin') {
        this.fireRollingPins({
          player,
          tier: mod.tier,
          count: spec.projectileOrUnitCount,
          damage: baseModuleDamage,
          maxDist: spec.rangePx * (mod.tier >= 5 ? 1.18 : 1.0),
          combatSystem,
          callbacks,
        });
        cdState.remainingSec = effectiveCd;
        changed = true;
      } else if (mod.moduleId === 'mod_schnitzel_hammer') {
        this.fireSchnitzelHammers({
          player,
          layout,
          tier: mod.tier,
          count: spec.projectileOrUnitCount,
          damage: baseModuleDamage,
          radius: spec.rangePx,
          combatSystem,
          callbacks,
          rng,
        });
        cdState.remainingSec = effectiveCd;
        changed = true;
      } else if (mod.moduleId === 'mod_frost_shaved_ice') {
        this.fireFrostShards({
          player,
          tier: mod.tier,
          count: spec.projectileOrUnitCount,
          damage: baseModuleDamage,
          rangePx: spec.rangePx,
          combatSystem,
          callbacks,
        });
        cdState.remainingSec = effectiveCd;
        changed = true;
      } else if (mod.moduleId === 'mod_skewer_crossbow') {
        const fired = this.fireSkewerCrossbow({
          player,
          tier: mod.tier,
          count: spec.projectileOrUnitCount,
          damage: baseModuleDamage,
          rangePx: spec.rangePx,
          critChance: stats.critChancePct,
          critMult: stats.critDamageMult,
          combatSystem,
          callbacks,
        });
        if (fired) {
          cdState.remainingSec = effectiveCd;
          changed = true;
        }
      }
    }

    // 2) Step orbiting spatulas (+ Tier 4 Epic / Tier 5 Mythic bullet-shattering!)
    if (hasOrbitSpatula) {
      const angSpeed = 3.6 + (highestOrbitTier - 1) * 0.55;
      this.spatulaAngleRad = (this.spatulaAngleRad + angSpeed * dtSec) % (Math.PI * 2);
      this.computeOrbitSpatulasInternal(player.x, player.y, equippedModules);

      const primarySpec =
        getRogueliteAutoModuleDef('mod_orbiting_spatulas')?.tiers[highestOrbitTier];
      const orbitDamage = Math.max(
        1,
        Math.round(
          stats.finalDamage *
            (primarySpec?.damageMult ?? 0.16) *
            stats.summonPowerMult *
            overdriveDmgMult,
        ),
      );
      const orbitHitCd = Math.max(0.16, (primarySpec?.cooldownSec ?? 0.65) * overdriveCdMult);

      for (const sp of this.reusableOrbitMeta) {
        // Tier 4+ special: orbiting spatulas shatter up to 1 normal enemy projectile per cooldown (shorter CD at T5)!
        if (sp.tier >= 4 && this.orbitShatterCooldownSec <= 0) {
          for (let pIdx = combatSystem.enemyProjectiles.length - 1; pIdx >= 0; pIdx -= 1) {
            const proj = combatSystem.enemyProjectiles[pIdx]!;
            if (proj.destructible === false || proj.isBossProjectile) continue;
            if (Math.hypot(proj.x - sp.x, proj.y - sp.y) <= SPATULA_HIT_RADIUS + proj.radius + 6) {
              const last = combatSystem.enemyProjectiles.pop()!;
              if (pIdx < combatSystem.enemyProjectiles.length) {
                combatSystem.enemyProjectiles[pIdx] = last;
              }
              this.orbitShatterCooldownSec =
                sp.tier >= 5
                  ? ROGUELITE_ORBIT_SHATTER_COOLDOWN_T5_SEC
                  : ROGUELITE_ORBIT_SHATTER_COOLDOWN_SEC;
              onBulletsCleared?.(1);
              callbacks.onShockwave?.({
                x: proj.x,
                y: proj.y,
                radius: sp.tier >= 5 ? 34 : 26,
                color: sp.tier >= 5 ? '#f0abfc' : '#7dd3fc',
                durationSec: 0.18,
              });
              callbacks.onParticles?.({
                x: proj.x,
                y: proj.y,
                color: sp.tier >= 5 ? '#fef9c3' : '#e0f2fe',
                count: sp.tier >= 5 ? 6 : 4,
                speed: 140,
                size: 3,
                lifeSec: 0.2,
                shape: 'spark',
              });
              callbacks.onPlaySfx('shield_block', proj.x, { volumeScale: 0.38, pitchScale: 1.0 });
              changed = true;
              break;
            }
          }
        }

        for (let eIdx = combatSystem.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
          const enemy = combatSystem.enemies[eIdx];
          if (!enemy || this.spatulaHitCooldowns.has(enemy.id)) continue;
          if (Math.hypot(enemy.x - sp.x, enemy.y - sp.y) <= SPATULA_HIT_RADIUS + enemy.radius) {
            this.spatulaHitCooldowns.set(enemy.id, orbitHitCd);
            combatSystem.applyRogueliteDamageToEnemy({
              enemyIndex: eIdx,
              damage: orbitDamage,
              sourceX: player.x,
              sourceY: player.y,
              knockSpeed: 60,
              biomeId,
              textColor: sp.tier >= 4 ? '#38bdf8' : '#a7f3d0',
              isSignature: true,
              callbacks,
              rng,
            });
            changed = true;
          }
        }
      }
    }

    // 3) Step Goblin Sous-Chef Summons (Chili Turret, Soup Patrol & Pepper Mortar)
    if (this.stepGoblinSummons(options)) {
      changed = true;
    }

    // 4) Advance bouncing rolling pins
    if (this.stepRollingPins(dtSec, layout, biomeId, combatSystem, callbacks, rng)) {
      changed = true;
    }

    // 5) Advance parabolic thrown hammers & pepper mortar shells
    if (
      this.stepThrownHammers(dtSec, layout, biomeId, combatSystem, callbacks, rng, onBulletsCleared)
    ) {
      changed = true;
    }

    // 6) Advance friendly projectiles (chili fireballs, frost shards, bouncing pancakes, reflected bullets)
    if (this.stepFriendlyProjectiles(dtSec, layout, biomeId, combatSystem, callbacks, rng)) {
      changed = true;
    }

    return changed;
  }

  private fireChainLightning(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly biomeId: BiomeId;
    readonly tier: RogueliteModuleTier;
    readonly damage: number;
    readonly maxJumps: number;
    readonly rangePx: number;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
    readonly rng: () => number;
  }): boolean {
    const { player, biomeId, tier, damage, maxJumps, rangePx, combatSystem, callbacks, rng } =
      options;
    const points: Array<{ x: number; y: number }> = [{ x: player.x, y: player.y }];
    const struckIds = new Set<string>();
    let curX = player.x;
    let curY = player.y;

    for (let jump = 0; jump < maxJumps; jump += 1) {
      let bestIdx = -1;
      let bestDist = rangePx;
      for (let i = 0; i < combatSystem.enemies.length; i += 1) {
        const cand = combatSystem.enemies[i]!;
        if (struckIds.has(cand.id)) continue;
        const d = Math.hypot(cand.x - curX, cand.y - curY);
        if (d <= bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;
      const target = combatSystem.enemies[bestIdx]!;
      struckIds.add(target.id);
      curX = target.x;
      curY = target.y;
      points.push({ x: curX, y: curY });
      combatSystem.applyRogueliteDamageToEnemy({
        enemyIndex: bestIdx,
        damage,
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: 105,
        biomeId,
        textColor: tier >= 4 ? '#818cf8' : '#38bdf8',
        isSignature: true,
        callbacks,
        rng,
      });
    }

    if (points.length <= 1) return false;

    // Tier 4 Epic / Tier 5 Mythic special: final jump explodes in an electric arc shockwave (+ extra thunderburst at T5)
    if (tier >= 4) {
      const endPt = points[points.length - 1]!;
      const burstRadius = tier >= 5 ? 124 : 88;
      const burstDmg = Math.max(1, Math.round(damage * (tier >= 5 ? 0.55 : 0.45)));
      callbacks.onShockwave?.({
        x: endPt.x,
        y: endPt.y,
        radius: burstRadius,
        color: tier >= 5 ? '#f0abfc' : '#60a5fa',
        durationSec: tier >= 5 ? 0.34 : 0.28,
      });
      const hitIds: string[] = [];
      for (const enemy of combatSystem.enemies) {
        if (Math.hypot(enemy.x - endPt.x, enemy.y - endPt.y) <= burstRadius + enemy.radius) {
          hitIds.push(enemy.id);
        }
      }
      for (const eid of hitIds) {
        const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
        if (idx === -1) continue;
        combatSystem.applyRogueliteDamageToEnemy({
          enemyIndex: idx,
          damage: burstDmg,
          sourceX: endPt.x,
          sourceY: endPt.y,
          knockSpeed: 90,
          biomeId,
          textColor: tier >= 5 ? '#f0abfc' : '#818cf8',
          isSignature: true,
          callbacks,
          rng,
        });
      }
      // Tier 5 Mythic awakening: trigger an extra high-damage secondary thunderburst
      if (tier >= 5) {
        const thunderDmg = Math.max(1, Math.round(damage * 0.65));
        callbacks.onShockwave?.({
          x: endPt.x,
          y: endPt.y,
          radius: 92,
          color: '#fde047',
          durationSec: 0.26,
        });
        callbacks.onParticles?.({
          x: endPt.x,
          y: endPt.y,
          color: '#f8fafc',
          count: 14,
          speed: 210,
          size: 4.5,
          lifeSec: 0.32,
          shape: 'spark',
        });
        const secondaryIds: string[] = [];
        for (const enemy of combatSystem.enemies) {
          if (Math.hypot(enemy.x - endPt.x, enemy.y - endPt.y) <= 92 + enemy.radius) {
            secondaryIds.push(enemy.id);
          }
        }
        for (const eid of secondaryIds) {
          const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
          if (idx === -1) continue;
          combatSystem.applyRogueliteDamageToEnemy({
            enemyIndex: idx,
            damage: thunderDmg,
            sourceX: endPt.x,
            sourceY: endPt.y,
            knockSpeed: 110,
            biomeId,
            textColor: '#fde047',
            isSignature: true,
            callbacks,
            rng,
          });
        }
      }
    }

    this.lightningBolts.push({
      points,
      remainingSec: 0.24,
      durationSec: 0.24,
    });
    callbacks.onPlaySfx('lightning', player.x);
    return true;
  }

  private fireRollingPins(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly tier: RogueliteModuleTier;
    readonly count: number;
    readonly damage: number;
    readonly maxDist: number;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
  }): void {
    const { player, tier, count, damage, maxDist, combatSystem, callbacks } = options;
    const nearestAngle =
      combatSystem.findNearestTargetAngle(player.x, player.y, 620) ?? player.aimAngleRad;
    const speed = 370 + (tier - 1) * 28 + (tier >= 5 ? 45 : 0);
    const halfWidth = 40 + (tier - 1) * 5;
    const spread = count > 1 ? 0.34 : 0;

    for (let i = 0; i < count; i += 1) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const angle = nearestAngle + t * spread;
      this.rollingPins.push({
        id: this.nextId('pin'),
        x: player.x + Math.cos(angle) * 26,
        y: player.y + Math.sin(angle) * 26,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        angleRad: angle,
        halfWidth,
        damage,
        traveledDist: 0,
        maxDist,
        hitEnemyIds: new Set(),
        tier,
      });
    }
    callbacks.onPlaySfx('rolling_pin', player.x);
  }

  private fireSchnitzelHammers(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly layout: SceneLayout;
    readonly tier: RogueliteModuleTier;
    readonly count: number;
    readonly damage: number;
    readonly radius: number;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
    readonly rng: () => number;
  }): void {
    const { player, layout, tier, count, damage, radius, combatSystem, callbacks, rng } = options;
    const candidates: Array<{ x: number; y: number }> = [];
    for (const enemy of combatSystem.enemies) {
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 340) {
        candidates.push({ x: enemy.x, y: enemy.y });
      }
    }

    const margin = layout.wallThickness + 28;
    for (let i = 0; i < count; i += 1) {
      let targetX: number;
      let targetY: number;
      if (candidates.length > 0) {
        const pickedIdx = Math.floor(rng() * candidates.length);
        const picked = candidates.splice(pickedIdx, 1)[0]!;
        targetX = picked.x;
        targetY = picked.y;
      } else {
        const angle = rng() * Math.PI * 2;
        const dist = 120 + rng() * 110;
        targetX = player.x + Math.cos(angle) * dist;
        targetY = player.y + Math.sin(angle) * dist;
      }
      targetX = Math.max(margin, Math.min(layout.width - margin, targetX));
      targetY = Math.max(margin, Math.min(layout.height - margin, targetY));

      this.thrownHammers.push({
        id: this.nextId('hammer'),
        startX: player.x,
        startY: player.y,
        targetX,
        targetY,
        x: player.x,
        y: player.y,
        arcHeight: 0,
        spinRad: i * 1.4,
        elapsedSec: 0,
        flightDurationSec: 0.68 + i * 0.12,
        radius,
        damage,
        knockbackForce: 290,
        tier,
      });
    }
    callbacks.onPlaySfx('swing', player.x);
  }

  private fireFrostShards(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly tier: RogueliteModuleTier;
    readonly count: number;
    readonly damage: number;
    readonly rangePx: number;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
  }): void {
    const { player, tier, count, damage, rangePx, combatSystem, callbacks } = options;
    const centerAngle =
      combatSystem.findNearestTargetAngle(player.x, player.y, rangePx + 140) ?? player.aimAngleRad;
    const speed = 460 + (tier - 1) * 28;
    const lifeSec = Math.max(0.32, rangePx / speed);
    const spreadRad = count <= 3 ? 0.44 : count <= 5 ? 0.62 : count <= 7 ? 0.78 : 0.94;
    const shardColor = tier >= 5 ? '#f0abfc' : tier >= 4 ? '#67e8f9' : '#7dd3fc';

    for (let i = 0; i < count; i += 1) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const angle = centerAngle + t * spreadRad;
      this.friendlyProjectiles.push({
        id: this.nextId('frost'),
        kind: 'frost_shard',
        x: player.x + Math.cos(angle) * (player.radius + 10),
        y: player.y + Math.sin(angle) * (player.radius + 10),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 8,
        damage,
        remainingSec: lifeSec,
        bouncesRemaining: 0,
        piercing: true,
        tier,
        color: shardColor,
        hitEnemyIds: new Set(),
        frostBurstTriggered: false,
      });
    }
    callbacks.onParticles?.({
      x: player.x + Math.cos(centerAngle) * (player.radius + 8),
      y: player.y + Math.sin(centerAngle) * (player.radius + 8),
      color: '#bae6fd',
      count: 6,
      speed: 120,
      size: 3.2,
      lifeSec: 0.22,
      shape: 'spark',
    });
    callbacks.onPlaySfx('swing_light', player.x, { volumeScale: 0.45, pitchScale: 1.55 });
  }

  private fireSkewerCrossbow(options: {
    readonly player: Readonly<PlayerSpatialState>;
    readonly tier: RogueliteModuleTier;
    readonly count: number;
    readonly damage: number;
    readonly rangePx: number;
    readonly critChance: number;
    readonly critMult: number;
    readonly combatSystem: CombatSystem;
    readonly callbacks: CombatStepCallbacks;
  }): boolean {
    const { player, tier, count, damage, rangePx, critChance, critMult, combatSystem, callbacks } =
      options;
    const targetAngle = combatSystem.findNearestTargetAngle(player.x, player.y, rangePx + 40);
    if (targetAngle === null) return false;

    const speed = 680 + (tier - 1) * 40;
    const lifeSec = Math.max(0.35, rangePx / speed);
    const spreadRad = count >= 4 ? 0.14 : count >= 3 ? 0.11 : count === 2 ? 0.065 : 0;
    const boltColor = tier >= 5 ? '#fde047' : tier >= 4 ? '#67e8f9' : '#38bdf8';
    const boltPierceCount = tier >= 5 ? 2 : 1;

    for (let i = 0; i < count; i += 1) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const angle = targetAngle + t * spreadRad;
      const forwardStagger = i * 9;
      this.friendlyProjectiles.push({
        id: this.nextId('skewer'),
        kind: 'skewer_bolt',
        x: player.x + Math.cos(angle) * (player.radius + 10 + forwardStagger),
        y: player.y + Math.sin(angle) * (player.radius + 10 + forwardStagger),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 7,
        damage,
        remainingSec: lifeSec,
        bouncesRemaining: 0,
        piercing: true,
        piercesRemaining: boltPierceCount,
        maxPierceCount: boltPierceCount,
        critChance,
        critMult,
        tier,
        color: boltColor,
        hitEnemyIds: new Set(),
        boltBurstTriggered: false,
      });
    }

    callbacks.onParticles?.({
      x: player.x + Math.cos(targetAngle) * (player.radius + 10),
      y: player.y + Math.sin(targetAngle) * (player.radius + 10),
      color: '#bae6fd',
      count: 4,
      speed: 135,
      size: 2.6,
      lifeSec: 0.16,
      shape: 'spark',
    });
    callbacks.onPlaySfx('swing_light', player.x, { volumeScale: 0.4, pitchScale: 1.72 });
    return true;
  }

  private triggerSkewerBoltBurst(
    proj: RogueliteFriendlyProjectile,
    burstDmg: number,
    biomeId: BiomeId,
    combatSystem: CombatSystem,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): void {
    proj.boltBurstTriggered = true;
    const isT5 = (proj.tier ?? 1) >= 5;
    const burstRadius = isT5 ? 78 : 62;
    callbacks.onShockwave?.({
      x: proj.x,
      y: proj.y,
      radius: burstRadius,
      color: isT5 ? '#fde047' : '#67e8f9',
      durationSec: isT5 ? 0.24 : 0.2,
    });
    callbacks.onParticles?.({
      x: proj.x,
      y: proj.y,
      color: '#e0f2fe',
      count: 7,
      speed: 155,
      size: 3.0,
      lifeSec: 0.22,
      shape: 'spark',
    });
    const hitIds: string[] = [];
    for (const enemy of combatSystem.enemies) {
      if (Math.hypot(enemy.x - proj.x, enemy.y - proj.y) <= burstRadius + enemy.radius) {
        hitIds.push(enemy.id);
      }
    }
    for (const eid of hitIds) {
      const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
      if (idx === -1) continue;
      combatSystem.applyRogueliteDamageToEnemy({
        enemyIndex: idx,
        damage: Math.max(1, burstDmg),
        sourceX: proj.x,
        sourceY: proj.y,
        knockSpeed: 70,
        biomeId,
        textColor: '#67e8f9',
        isSignature: true,
        damageCategory: 'signature',
        callbacks,
        rng,
      });
    }
  }

  private triggerFrostShardWave(
    proj: RogueliteFriendlyProjectile,
    biomeId: BiomeId,
    combatSystem: CombatSystem,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): void {
    proj.frostBurstTriggered = true;
    const isT5 = (proj.tier ?? 1) >= 5;
    const waveRadius = isT5 ? 90 : 64;
    const waveDmg = Math.max(1, Math.round(proj.damage * (isT5 ? 0.55 : 0.4)));
    callbacks.onShockwave?.({
      x: proj.x,
      y: proj.y,
      radius: waveRadius,
      color: isT5 ? '#f0abfc' : '#67e8f9',
      durationSec: isT5 ? 0.28 : 0.24,
    });
    callbacks.onParticles?.({
      x: proj.x,
      y: proj.y,
      color: '#e0f2fe',
      count: 9,
      speed: 145,
      size: 3.6,
      lifeSec: 0.26,
      shape: 'spark',
    });
    const hitIds: string[] = [];
    for (const enemy of combatSystem.enemies) {
      if (Math.hypot(enemy.x - proj.x, enemy.y - proj.y) <= waveRadius + enemy.radius) {
        hitIds.push(enemy.id);
      }
    }
    for (const eid of hitIds) {
      const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
      if (idx === -1) continue;
      combatSystem.applyRogueliteDamageToEnemy({
        enemyIndex: idx,
        damage: waveDmg,
        sourceX: proj.x,
        sourceY: proj.y,
        knockSpeed: 85,
        biomeId,
        textColor: '#67e8f9',
        isSignature: true,
        callbacks,
        rng,
      });
    }
  }

  private stepGoblinSummons(options: RogueliteAutoModuleStepOptions): boolean {
    const {
      dtSec,
      layout,
      player,
      biomeId,
      equippedModules,
      stats,
      combatSystem,
      callbacks,
      onHealPlayer,
      rng = Math.random,
    } = options;

    let changed = false;

    for (const summon of this.goblinSummons) {
      const mod = equippedModules.find((m) => m.instanceId === summon.moduleInstanceId);
      if (!mod) continue;
      const def = getRogueliteAutoModuleDef(mod.moduleId);
      const spec = def?.tiers[mod.tier];
      if (!spec) continue;

      summon.animPhaseSec += dtSec;
      const hasOverdrive = stats.activeSpecialEffects.includes('mythic_summon_overdrive');
      const overdriveCdMult = hasOverdrive ? ROGUELITE_MYTHIC_OVERDRIVE_CD_MULT : 1;
      const overdriveDmgMult = hasOverdrive ? ROGUELITE_MYTHIC_OVERDRIVE_DMG_MULT : 1;
      const effectiveCd = Math.max(
        0.24,
        spec.cooldownSec * stats.skillCooldownMult * overdriveCdMult,
      );
      summon.actionTimerSec = Math.max(0, summon.actionTimerSec - dtSec);

      const cdState = this.moduleCooldowns.get(mod.instanceId);
      if (!cdState) {
        this.moduleCooldowns.set(mod.instanceId, {
          remainingSec: summon.actionTimerSec,
          maxSec: effectiveCd,
        });
      } else {
        cdState.maxSec = effectiveCd;
        cdState.remainingSec = Math.min(cdState.remainingSec, summon.actionTimerSec);
      }

      const summonDmg = Math.max(
        1,
        Math.round(
          stats.finalDamage *
            spec.damageMult *
            computeGoblinSummonPowerMult(stats.summonPowerMult) *
            overdriveDmgMult,
        ),
      );

      if (summon.kind === 'chili_turret') {
        // Stationary turret goblin: aim & launch homing chili fireball at nearest enemy in range
        if (summon.actionTimerSec <= 0) {
          let bestIdx = -1;
          let bestDist = spec.rangePx;
          for (let i = 0; i < combatSystem.enemies.length; i += 1) {
            const e = combatSystem.enemies[i]!;
            const d = Math.hypot(e.x - summon.x, e.y - summon.y);
            if (d <= bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          if (bestIdx !== -1) {
            const target = combatSystem.enemies[bestIdx]!;
            const angle = Math.atan2(target.y - summon.y, target.x - summon.x);
            summon.facingLeft = Math.cos(angle) < 0;
            const speed = 355 + (summon.tier - 1) * 24;
            this.friendlyProjectiles.push({
              id: this.nextId('chili'),
              kind: 'chili_fireball',
              x: summon.x,
              y: summon.y - 6,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              radius: 9,
              damage: summonDmg,
              remainingSec: 2.0,
              bouncesRemaining: 0,
              piercing: false,
              tier: summon.tier,
              color: summon.tier >= 4 ? '#0284c7' : '#38bdf8',
              hitEnemyIds: new Set(),
            });
            summon.actionTimerSec = effectiveCd;
            this.moduleCooldowns.set(mod.instanceId, {
              remainingSec: effectiveCd,
              maxSec: effectiveCd,
            });
            callbacks.onPlaySfx('swing', summon.x, { volumeScale: 0.42, pitchScale: 1.45 });
            changed = true;
          }
        }
      } else if (summon.kind === 'pepper_mortar') {
        // Stationary mortar goblin: lobs high-arc cool-violet pepper bombs over obstacles onto dense enemy clusters
        if (summon.actionTimerSec <= 0) {
          const inRangeIndices: number[] = [];
          for (let i = 0; i < combatSystem.enemies.length; i += 1) {
            const e = combatSystem.enemies[i]!;
            if (Math.hypot(e.x - summon.x, e.y - summon.y) <= spec.rangePx) {
              inRangeIndices.push(i);
            }
          }
          if (inRangeIndices.length > 0) {
            let bestTarget = combatSystem.enemies[inRangeIndices[0]!]!;
            let bestClusterScore = -1;
            for (const candIdx of inRangeIndices) {
              const cand = combatSystem.enemies[candIdx]!;
              let neighbors = 0;
              for (const other of combatSystem.enemies) {
                if (Math.hypot(other.x - cand.x, other.y - cand.y) <= 92) {
                  neighbors += 1;
                }
              }
              const score = neighbors + rng() * 0.45;
              if (score > bestClusterScore) {
                bestClusterScore = score;
                bestTarget = cand;
              }
            }
            const walkMinX = (layout.walkableMinX ?? layout.wallThickness) + 22;
            const walkMaxX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - 22;
            const walkMinY = (layout.walkableMinY ?? layout.wallThickness) + 22;
            const walkMaxY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - 22;
            const targetX = Math.max(walkMinX, Math.min(walkMaxX, bestTarget.x));
            const targetY = Math.max(walkMinY, Math.min(walkMaxY, bestTarget.y));
            summon.facingLeft = targetX < summon.x;
            const blastRadius = 74 + (summon.tier - 1) * 10;
            this.thrownHammers.push({
              id: this.nextId('mortar'),
              startX: summon.x,
              startY: summon.y - 6,
              targetX,
              targetY,
              x: summon.x,
              y: summon.y - 6,
              arcHeight: 0,
              spinRad: rng() * Math.PI * 2,
              elapsedSec: 0,
              flightDurationSec: 0.62,
              radius: blastRadius,
              damage: summonDmg,
              knockbackForce: 195,
              tier: summon.tier,
              visualKind: 'pepper_mortar',
              color: summon.tier >= 4 ? '#67e8f9' : '#a78bfa',
            });
            summon.actionTimerSec = effectiveCd;
            this.moduleCooldowns.set(mod.instanceId, {
              remainingSec: effectiveCd,
              maxSec: effectiveCd,
            });
            callbacks.onParticles?.({
              x: summon.x,
              y: summon.y - 12,
              color: '#c4b5fd',
              count: 3,
              speed: 90,
              size: 2.4,
              lifeSec: 0.22,
              shape: 'spark',
            });
            callbacks.onPlaySfx('swing', summon.x, { volumeScale: 0.4, pitchScale: 1.28 });
            changed = true;
          }
        }
      } else {
        // Stationary soup pot goblin: holds deployed position, provides proximity heal aura, and splashes scalding broth AoE
        const healRadius = summon.healRadiusPx ?? ROGUELITE_SOUP_HEAL_RADIUS_BY_TIER[summon.tier];
        summon.healRadiusPx = healRadius;
        const inAura = Math.hypot(player.x - summon.x, player.y - summon.y) <= healRadius;
        summon.playerInHealAura = inAura;
        if (inAura) {
          const baseRate = ROGUELITE_SOUP_HEAL_RATE_BY_TIER[summon.tier];
          const effectiveHealRate = baseRate * (1 + Math.max(0, stats.summonPowerMult - 1) * 0.3);
          summon.healCarry = (summon.healCarry ?? 0) + effectiveHealRate * dtSec;
          const whole = Math.floor(summon.healCarry);
          if (whole >= 1) {
            summon.healCarry -= whole;
            const prevHp = combatSystem.playerHealth.current;
            onHealPlayer(whole);
            if (combatSystem.playerHealth.current > prevHp) {
              const healed = Math.max(1, Math.round(combatSystem.playerHealth.current - prevHp));
              callbacks.onFloatingText(
                player.x,
                player.y - player.radius - 18,
                `+${healed} 💚`,
                '#5eead4',
                { durationSec: 0.75 },
              );
              callbacks.onParticles?.({
                x: player.x,
                y: player.y - 6,
                color: '#5eead4',
                count: 5,
                speed: 75,
                size: 3.5,
                lifeSec: 0.35,
                shape: 'steam',
              });
            }
            changed = true;
          }
        }

        let nearestEnemyX: number | null = null;
        let nearestDist = Infinity;
        for (const enemy of combatSystem.enemies) {
          const d = Math.hypot(enemy.x - summon.x, enemy.y - summon.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearestEnemyX = enemy.x;
          }
        }
        if (nearestEnemyX !== null) {
          summon.facingLeft = nearestEnemyX < summon.x;
        }

        if (summon.actionTimerSec <= 0) {
          summon.actionTimerSec = effectiveCd;
          this.moduleCooldowns.set(mod.instanceId, {
            remainingSec: effectiveCd,
            maxSec: effectiveCd,
          });
          const splashRadius = Math.round(
            Math.min(
              summon.tier >= 5 ? 185 : 145,
              spec.rangePx * (summon.tier >= 5 ? 0.48 : 0.45),
            ) * (summon.tier >= 5 ? 1.38 : summon.tier >= 4 ? 1.25 : 1),
          );
          callbacks.onShockwave?.({
            x: summon.x,
            y: summon.y,
            radius: splashRadius,
            color: summon.tier >= 5 ? '#fde047' : '#2dd4bf',
            durationSec: 0.3,
          });
          callbacks.onParticles?.({
            x: summon.x,
            y: summon.y,
            color: '#99f6e4',
            count: 10,
            speed: 130,
            size: 4,
            lifeSec: 0.32,
            shape: 'steam',
          });

          const hitIds: string[] = [];
          for (const enemy of combatSystem.enemies) {
            if (Math.hypot(enemy.x - summon.x, enemy.y - summon.y) <= splashRadius + enemy.radius) {
              hitIds.push(enemy.id);
            }
          }
          for (const eid of hitIds) {
            const idx = combatSystem.enemies.findIndex((e) => e.id === eid);
            if (idx === -1) continue;
            combatSystem.applyRogueliteDamageToEnemy({
              enemyIndex: idx,
              damage: summonDmg,
              sourceX: summon.x,
              sourceY: summon.y,
              knockSpeed: 125,
              biomeId,
              textColor: '#5eead4',
              isSignature: true,
              applyBurnSec: summon.tier >= 5 ? 3.2 : summon.tier >= 4 ? 2.5 : undefined,
              applyBurnDps:
                summon.tier >= 5
                  ? Math.max(3, Math.round(summonDmg * 0.45))
                  : summon.tier >= 4
                    ? Math.max(2, Math.round(summonDmg * 0.35))
                    : undefined,
              callbacks,
              rng,
            });
          }

          changed = true;
        }
      }
    }

    return changed;
  }

  private stepRollingPins(
    dtSec: number,
    layout: SceneLayout,
    biomeId: BiomeId,
    combatSystem: CombatSystem,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    let changed = false;
    const minX = (layout.walkableMinX ?? layout.wallThickness) + PIN_PAD;
    const maxX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - PIN_PAD;
    const minY = (layout.walkableMinY ?? layout.wallThickness) + PIN_PAD;
    const maxY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - PIN_PAD;

    for (let i = this.rollingPins.length - 1; i >= 0; i -= 1) {
      const pin = this.rollingPins[i]!;
      const dx = pin.vx * dtSec;
      const dy = pin.vy * dtSec;
      pin.x += dx;
      pin.y += dy;
      pin.traveledDist += Math.hypot(dx, dy);

      let bounced = false;
      if (pin.x < minX || pin.x > maxX) {
        pin.vx = -pin.vx;
        pin.x = Math.max(minX, Math.min(maxX, pin.x));
        bounced = true;
      }
      if (pin.y < minY || pin.y > maxY) {
        pin.vy = -pin.vy;
        pin.y = Math.max(minY, Math.min(maxY, pin.y));
        bounced = true;
      }
      for (const obs of layout.obstacles) {
        if (!obs.solid) continue;
        if (distancePointToRect(pin.x, pin.y, obs) <= PIN_PAD) {
          const cx = obs.x + obs.width / 2;
          const cy = obs.y + obs.height / 2;
          const overlapX = obs.width / 2 + PIN_PAD - Math.abs(pin.x - cx);
          const overlapY = obs.height / 2 + PIN_PAD - Math.abs(pin.y - cy);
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
        // Tier 5 Mythic: +30% bounce amplification; Tier 4 Epic: +20% instead of decaying
        pin.damage =
          pin.tier >= 5
            ? Math.max(1, Math.round(pin.damage * 1.3))
            : pin.tier >= 4
              ? Math.max(1, Math.round(pin.damage * 1.2))
              : Math.max(1, Math.round(pin.damage * 0.72));
        pin.hitEnemyIds.clear();
        callbacks.onPlaySfx('hit', pin.x, { volumeScale: 0.6 });
        callbacks.onParticles?.({
          x: pin.x,
          y: pin.y,
          color: pin.tier >= 5 ? '#fde047' : pin.tier >= 4 ? '#60a5fa' : '#7dd3fc',
          count: pin.tier >= 5 ? 14 : pin.tier >= 4 ? 10 : 6,
          speed: 145,
          size: 4,
          lifeSec: 0.25,
          shape: 'spark',
        });
      }

      for (let eIdx = combatSystem.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const enemy = combatSystem.enemies[eIdx];
        if (!enemy || pin.hitEnemyIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - pin.x, enemy.y - pin.y) <= pin.halfWidth + enemy.radius) {
          pin.hitEnemyIds.add(enemy.id);
          combatSystem.applyRogueliteDamageToEnemy({
            enemyIndex: eIdx,
            damage: pin.damage,
            sourceX: pin.x - pin.vx * 0.05,
            sourceY: pin.y - pin.vy * 0.05,
            knockSpeed: 130,
            biomeId,
            textColor: '#93c5fd',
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

    return changed;
  }

  private stepThrownHammers(
    dtSec: number,
    layout: SceneLayout,
    biomeId: BiomeId,
    combatSystem: CombatSystem,
    callbacks: CombatStepCallbacks,
    rng: () => number,
    onBulletsCleared?: (count: number) => void,
  ): boolean {
    let changed = false;
    const walkMinX = (layout.walkableMinX ?? layout.wallThickness) + 22;
    const walkMaxX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - 22;
    const walkMinY = (layout.walkableMinY ?? layout.wallThickness) + 22;
    const walkMaxY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - 22;

    for (let hIdx = this.thrownHammers.length - 1; hIdx >= 0; hIdx -= 1) {
      const hammer = this.thrownHammers[hIdx]!;
      const isMortar =
        hammer.visualKind === 'pepper_mortar' || hammer.visualKind === 'pepper_bomblet';
      const isBomblet = hammer.visualKind === 'pepper_bomblet';
      hammer.elapsedSec += dtSec;
      const t = Math.min(1, hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec));
      hammer.x = hammer.startX + (hammer.targetX - hammer.startX) * t;
      hammer.y = hammer.startY + (hammer.targetY - hammer.startY) * t;
      hammer.arcHeight = Math.sin(t * Math.PI) * (isBomblet ? 48 : isMortar ? 116 : 102);
      hammer.spinRad += dtSec * (isMortar ? 8.5 : 11);

      if (t >= 1) {
        this.thrownHammers.splice(hIdx, 1);
        const sx = hammer.targetX;
        const sy = hammer.targetY;

        if (isMortar) {
          callbacks.onShockwave?.({
            x: sx,
            y: sy,
            radius: Math.round(hammer.radius * 0.82),
            color: isBomblet ? '#67e8f9' : '#a78bfa',
            durationSec: isBomblet ? 0.16 : 0.22,
          });
          callbacks.onParticles?.({
            x: sx,
            y: sy,
            color: isBomblet ? '#bae6fd' : '#c4b5fd',
            count: isBomblet ? 4 : 6,
            speed: isBomblet ? 95 : 120,
            size: isBomblet ? 2.2 : 3.0,
            lifeSec: isBomblet ? 0.18 : 0.24,
            shape: 'spark',
          });
          const hitIds: string[] = [];
          for (const enemy of combatSystem.enemies) {
            if (Math.hypot(enemy.x - sx, enemy.y - sy) <= hammer.radius + enemy.radius) {
              hitIds.push(enemy.id);
            }
          }
          for (const eid of hitIds) {
            const eIdx = combatSystem.enemies.findIndex((e) => e.id === eid);
            if (eIdx === -1) continue;
            combatSystem.applyRogueliteDamageToEnemy({
              enemyIndex: eIdx,
              damage: hammer.damage,
              sourceX: sx,
              sourceY: sy,
              knockSpeed: hammer.knockbackForce,
              biomeId,
              textColor: isBomblet ? '#67e8f9' : '#c4b5fd',
              isSignature: true,
              callbacks,
              rng,
            });
          }
          if (!isBomblet) {
            callbacks.onPlaySfx('hammer', sx, { volumeScale: 0.32, pitchScale: 1.32 });
          }

          // Tier 4 Epic (3 bomblets) / Tier 5 Mythic (4 bomblets) Pepper Mortar Goblin scatter
          if (hammer.visualKind === 'pepper_mortar' && hammer.tier >= 4) {
            const isT5Mortar = hammer.tier >= 5;
            const bombletCount = isT5Mortar ? 4 : 3;
            const subDamage = Math.max(1, Math.round(hammer.damage * (isT5Mortar ? 0.42 : 0.35)));
            const baseAngle = rng() * Math.PI * 2;
            for (let b = 0; b < bombletCount; b += 1) {
              const bAngle = baseAngle + (b * Math.PI * 2) / bombletCount;
              const bDist = (isT5Mortar ? 62 : 56) + rng() * 18;
              const bx = Math.max(walkMinX, Math.min(walkMaxX, sx + Math.cos(bAngle) * bDist));
              const by = Math.max(walkMinY, Math.min(walkMaxY, sy + Math.sin(bAngle) * bDist));
              this.thrownHammers.push({
                id: this.nextId('mortar_sub'),
                startX: sx,
                startY: sy,
                targetX: bx,
                targetY: by,
                x: sx,
                y: sy,
                arcHeight: 0,
                spinRad: b * 2.1,
                elapsedSec: 0,
                flightDurationSec: 0.34,
                radius: isT5Mortar ? 56 : 48,
                damage: subDamage,
                knockbackForce: 110,
                tier: 1,
                visualKind: 'pepper_bomblet',
                color: isT5Mortar ? '#f0abfc' : '#67e8f9',
              });
            }
          }

          changed = true;
          continue;
        }

        this.hammerSlams.push({
          x: sx,
          y: sy,
          radius: hammer.radius,
          elapsedSec: 0,
          durationSec: 0.45,
        });

        // Tier 4 Epic (2 bullets) / Tier 5 Mythic (4 bullets): hammer slam shatters non-boss enemy bullets inside impact zone
        if (hammer.tier >= 4) {
          const bulletClearCap = hammer.tier >= 5 ? 4 : 2;
          let clearedCount = 0;
          for (
            let pIdx = combatSystem.enemyProjectiles.length - 1;
            pIdx >= 0 && clearedCount < bulletClearCap;
            pIdx -= 1
          ) {
            const proj = combatSystem.enemyProjectiles[pIdx]!;
            if (proj.destructible === false || proj.isBossProjectile) continue;
            if (Math.hypot(proj.x - sx, proj.y - sy) <= hammer.radius + proj.radius) {
              const last = combatSystem.enemyProjectiles.pop()!;
              if (pIdx < combatSystem.enemyProjectiles.length) {
                combatSystem.enemyProjectiles[pIdx] = last;
              }
              clearedCount += 1;
            }
          }
          if (clearedCount > 0) {
            onBulletsCleared?.(clearedCount);
          }
          if (hammer.tier >= 5) {
            callbacks.onShockwave?.({
              x: sx,
              y: sy,
              radius: hammer.radius,
              color: '#fde047',
              durationSec: 0.3,
            });
          }
        }

        const hitIds: string[] = [];
        for (const enemy of combatSystem.enemies) {
          if (Math.hypot(enemy.x - sx, enemy.y - sy) <= hammer.radius + enemy.radius) {
            hitIds.push(enemy.id);
          }
        }
        for (const eid of hitIds) {
          const eIdx = combatSystem.enemies.findIndex((e) => e.id === eid);
          if (eIdx === -1) continue;
          combatSystem.applyRogueliteDamageToEnemy({
            enemyIndex: eIdx,
            damage: hammer.damage,
            sourceX: sx,
            sourceY: sy,
            knockSpeed: hammer.knockbackForce,
            biomeId,
            textColor: '#60a5fa',
            isSignature: true,
            callbacks,
            rng,
          });
        }
        callbacks.onPlaySfx('hammer', sx);
        callbacks.onCameraShake(6.5, 0.2);
        callbacks.onParticles?.({
          x: sx,
          y: sy,
          color: '#38bdf8',
          count: 16,
          speed: 205,
          size: 5,
          lifeSec: 0.42,
          shape: 'spark',
        });
        changed = true;
      }
    }
    return changed;
  }

  private stepFriendlyProjectiles(
    dtSec: number,
    layout: SceneLayout,
    biomeId: BiomeId,
    combatSystem: CombatSystem,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): boolean {
    let changed = false;
    const minX = (layout.walkableMinX ?? layout.wallThickness) + 10;
    const maxX = (layout.walkableMaxX ?? layout.width - layout.wallThickness) - 10;
    const minY = (layout.walkableMinY ?? layout.wallThickness) + 10;
    const maxY = (layout.walkableMaxY ?? layout.height - layout.wallThickness) - 10;

    for (let i = this.friendlyProjectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.friendlyProjectiles[i]!;
      proj.remainingSec -= dtSec;

      // Gentle homing steering for Chili Turret fireballs & homing ranged primary weapons (Starlight Ladle)
      const homingTurnRate =
        proj.kind === 'chili_fireball'
          ? 4.2
          : proj.kind === 'ranged_primary' && (proj.homingTurnRateRad ?? 0) > 0
            ? (proj.homingTurnRateRad ?? 0)
            : 0;
      if (homingTurnRate > 0 && combatSystem.enemies.length > 0) {
        const homingMaxRange = proj.kind === 'ranged_primary' ? 440 : 380;
        let bestEnemy: (typeof combatSystem.enemies)[number] | null = null;
        let bestDist = Infinity;
        for (let eIdx = 0; eIdx < combatSystem.enemies.length; eIdx += 1) {
          const cand = combatSystem.enemies[eIdx]!;
          if (proj.hitEnemyIds.has(cand.id)) continue;
          const d = Math.hypot(cand.x - proj.x, cand.y - proj.y);
          if (d < bestDist) {
            bestDist = d;
            bestEnemy = cand;
          }
        }
        if (bestEnemy && bestDist > 1 && bestDist <= homingMaxRange) {
          const speed = Math.hypot(proj.vx, proj.vy);
          const curAngle = Math.atan2(proj.vy, proj.vx);
          const targetAngle = Math.atan2(bestEnemy.y - proj.y, bestEnemy.x - proj.x);
          let diff = targetAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = homingTurnRate * dtSec;
          const nextAngle = curAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
          proj.vx = Math.cos(nextAngle) * speed;
          proj.vy = Math.sin(nextAngle) * speed;
        }
      }

      proj.x += proj.vx * dtSec;
      proj.y += proj.vy * dtSec;

      // Wall bounce or expiration
      let hitWall = false;
      let bounced = false;
      if (proj.x < minX || proj.x > maxX) {
        if (proj.bouncesRemaining > 0) {
          proj.vx = -proj.vx;
          proj.x = Math.max(minX, Math.min(maxX, proj.x));
          proj.bouncesRemaining -= 1;
          proj.hitEnemyIds.clear();
          bounced = true;
          callbacks.onPlaySfx('hit', proj.x, { volumeScale: 0.45, pitchScale: 1.3 });
        } else {
          hitWall = true;
        }
      }
      if (!hitWall && (proj.y < minY || proj.y > maxY)) {
        if (proj.bouncesRemaining > 0) {
          proj.vy = -proj.vy;
          proj.y = Math.max(minY, Math.min(maxY, proj.y));
          proj.bouncesRemaining -= 1;
          proj.hitEnemyIds.clear();
          bounced = true;
          callbacks.onPlaySfx('hit', proj.x, { volumeScale: 0.45, pitchScale: 1.3 });
        } else {
          hitWall = true;
        }
      }
      if (bounced && proj.kind === 'bouncing_pancake') {
        callbacks.onShockwave?.({
          x: proj.x,
          y: proj.y,
          radius: 26,
          color: '#38bdf8',
          durationSec: 0.16,
        });
        callbacks.onParticles?.({
          x: proj.x,
          y: proj.y,
          color: '#e0f2fe',
          count: 6,
          speed: 140,
          size: 3.2,
          lifeSec: 0.22,
          shape: 'spark',
        });
      } else if (bounced && proj.kind === 'ranged_primary') {
        proj.piercesRemaining = Math.max(1, proj.maxPierceCount ?? 1);
        proj.remainingSec = Math.max(proj.remainingSec, 0.38);
        callbacks.onParticles?.({
          x: proj.x,
          y: proj.y,
          color: '#bae6fd',
          count: 4,
          speed: 130,
          size: 2.8,
          lifeSec: 0.18,
          shape: 'spark',
        });
      }

      if (hitWall || proj.remainingSec <= 0) {
        if (proj.kind === 'frost_shard' && (proj.tier ?? 1) >= 4 && !proj.frostBurstTriggered) {
          this.triggerFrostShardWave(proj, biomeId, combatSystem, callbacks, rng);
          changed = true;
        }
        this.friendlyProjectiles.splice(i, 1);
        continue;
      }

      // Enemy collision
      let consumed = false;
      for (let eIdx = combatSystem.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const enemy = combatSystem.enemies[eIdx];
        if (!enemy || proj.hitEnemyIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - proj.x, enemy.y - proj.y) <= proj.radius + enemy.radius) {
          const hitEnemyId = enemy.id;
          proj.hitEnemyIds.add(hitEnemyId);

          if (proj.kind === 'ranged_primary') {
            const didCrit =
              (proj.critChance ?? 0) > 0 &&
              (proj.critMult ?? 1) > 1 &&
              rng() < (proj.critChance ?? 0);
            const hitDamage = didCrit
              ? Math.max(1, Math.round(proj.damage * (proj.critMult ?? 1.5)))
              : proj.damage;
            combatSystem.applyRogueliteDamageToEnemy({
              enemyIndex: eIdx,
              damage: hitDamage,
              sourceX: proj.x - proj.vx * 0.04,
              sourceY: proj.y - proj.vy * 0.04,
              knockSpeed: proj.knockSpeed ?? 95,
              biomeId,
              textColor: didCrit ? '#fb923c' : proj.color,
              isSignature: false,
              isCrit: didCrit,
              skipCritRoll: true,
              isRangedPrimary: true,
              damageCategory: 'basic',
              applyBurnSec: proj.applyBurnOnHit ? 2.5 : undefined,
              applyBurnDps: proj.applyBurnOnHit
                ? Math.max(2, Math.round(hitDamage * 0.25))
                : undefined,
              callbacks,
              rng,
            });
            callbacks.onParticles?.({
              x: proj.x,
              y: proj.y,
              color: '#bae6fd',
              count: 3,
              speed: 105,
              size: 2.6,
              lifeSec: 0.16,
              shape: 'spark',
            });
            changed = true;
            if ((proj.piercesRemaining ?? 0) > 0) {
              proj.piercesRemaining = (proj.piercesRemaining ?? 1) - 1;
              continue;
            }
            if (proj.bouncesRemaining > 0) {
              proj.bouncesRemaining -= 1;
              proj.piercesRemaining = Math.max(1, proj.maxPierceCount ?? 1);
              proj.remainingSec = Math.max(proj.remainingSec, 0.42);
              const speed = Math.max(240, Math.hypot(proj.vx, proj.vy));
              let nextAngle = Math.atan2(proj.vy, proj.vx) + Math.PI * 0.78;
              let bestDist = 300;
              for (const other of combatSystem.enemies) {
                if (other.id === hitEnemyId || other.hp <= 0) continue;
                const d = Math.hypot(other.x - proj.x, other.y - proj.y);
                if (d > 4 && d < bestDist) {
                  bestDist = d;
                  nextAngle = Math.atan2(other.y - proj.y, other.x - proj.x);
                }
              }
              proj.vx = Math.cos(nextAngle) * speed;
              proj.vy = Math.sin(nextAngle) * speed;
              proj.hitEnemyIds.clear();
              proj.hitEnemyIds.add(hitEnemyId);
              callbacks.onParticles?.({
                x: proj.x,
                y: proj.y,
                color: '#e0f2fe',
                count: 5,
                speed: 140,
                size: 2.8,
                lifeSec: 0.18,
                shape: 'spark',
              });
              callbacks.onPlaySfx('hit', proj.x, { volumeScale: 0.35, pitchScale: 1.45 });
              break;
            }
            consumed = true;
            break;
          }

          if (proj.kind === 'skewer_bolt') {
            const didCrit =
              (proj.critChance ?? 0) > 0 &&
              (proj.critMult ?? 1) > 1 &&
              rng() < (proj.critChance ?? 0);
            const hitDamage = didCrit
              ? Math.max(1, Math.round(proj.damage * (proj.critMult ?? 1.5)))
              : proj.damage;
            combatSystem.applyRogueliteDamageToEnemy({
              enemyIndex: eIdx,
              damage: hitDamage,
              sourceX: proj.x - proj.vx * 0.04,
              sourceY: proj.y - proj.vy * 0.04,
              knockSpeed: 75,
              biomeId,
              textColor: didCrit ? '#67e8f9' : proj.color,
              isSignature: true,
              isCrit: didCrit,
              skipCritRoll: true,
              damageCategory: 'signature',
              callbacks,
              rng,
            });
            callbacks.onParticles?.({
              x: proj.x,
              y: proj.y,
              color: '#bae6fd',
              count: 3,
              speed: 110,
              size: 2.4,
              lifeSec: 0.16,
              shape: 'spark',
            });
            if (
              (proj.tier ?? 1) >= 4 &&
              !proj.boltBurstTriggered &&
              (didCrit || proj.hitEnemyIds.size >= 2)
            ) {
              const burstRatio = (proj.tier ?? 1) >= 5 ? 0.65 : 0.45;
              this.triggerSkewerBoltBurst(
                proj,
                Math.max(1, Math.round(hitDamage * burstRatio)),
                biomeId,
                combatSystem,
                callbacks,
                rng,
              );
            }
            changed = true;
            if ((proj.piercesRemaining ?? 0) > 0) {
              proj.piercesRemaining = (proj.piercesRemaining ?? 1) - 1;
              continue;
            }
            consumed = true;
            break;
          }

          const isTier4Chili = proj.kind === 'chili_fireball' && (proj.tier ?? 1) >= 4;
          const isTier5Chili = proj.kind === 'chili_fireball' && (proj.tier ?? 1) >= 5;
          const isWeaponModProjectile = proj.kind === 'bouncing_pancake';
          combatSystem.applyRogueliteDamageToEnemy({
            enemyIndex: eIdx,
            damage: proj.damage,
            sourceX: proj.x - proj.vx * 0.04,
            sourceY: proj.y - proj.vy * 0.04,
            knockSpeed:
              proj.kind === 'bouncing_pancake' ? 140 : proj.kind === 'frost_shard' ? 75 : 120,
            biomeId,
            textColor: proj.color,
            isSignature: true,
            damageCategory: isWeaponModProjectile ? 'basic' : 'signature',
            applyBurnSec: isTier5Chili ? 3.5 : isTier4Chili ? 2.5 : undefined,
            applyBurnDps: isTier5Chili
              ? Math.max(3, Math.round(proj.damage * 0.45))
              : isTier4Chili
                ? Math.max(2, Math.round(proj.damage * 0.3))
                : undefined,
            callbacks,
            rng,
          });

          if (proj.kind === 'bouncing_pancake') {
            callbacks.onParticles?.({
              x: proj.x,
              y: proj.y,
              color: '#bae6fd',
              count: 4,
              speed: 120,
              size: 3.2,
              lifeSec: 0.22,
              shape: 'spark',
            });
          } else if (proj.kind === 'frost_shard') {
            callbacks.onParticles?.({
              x: proj.x,
              y: proj.y,
              color: '#bae6fd',
              count: 3,
              speed: 90,
              size: 3,
              lifeSec: 0.2,
              shape: 'spark',
            });
            if ((proj.tier ?? 1) >= 4 && !proj.frostBurstTriggered && proj.hitEnemyIds.size >= 2) {
              this.triggerFrostShardWave(proj, biomeId, combatSystem, callbacks, rng);
            }
          }

          // Tier 4 Epic / Tier 5 Mythic Chili Turret AoE splash
          if (isTier4Chili) {
            const splashRadius = isTier5Chili ? 82 : 56;
            const splashDmg = Math.max(1, Math.round(proj.damage * (isTier5Chili ? 0.72 : 0.55)));
            callbacks.onShockwave?.({
              x: proj.x,
              y: proj.y,
              radius: splashRadius,
              color: isTier5Chili ? '#fde047' : '#38bdf8',
              durationSec: isTier5Chili ? 0.28 : 0.24,
            });
            for (let sIdx = combatSystem.enemies.length - 1; sIdx >= 0; sIdx -= 1) {
              const other = combatSystem.enemies[sIdx];
              if (!other || proj.hitEnemyIds.has(other.id)) continue;
              if (Math.hypot(other.x - proj.x, other.y - proj.y) <= splashRadius + other.radius) {
                combatSystem.applyRogueliteDamageToEnemy({
                  enemyIndex: sIdx,
                  damage: splashDmg,
                  sourceX: proj.x,
                  sourceY: proj.y,
                  knockSpeed: 90,
                  biomeId,
                  textColor: isTier5Chili ? '#fde047' : '#7dd3fc',
                  isSignature: true,
                  applyBurnSec: isTier5Chili ? 2.8 : undefined,
                  applyBurnDps: isTier5Chili
                    ? Math.max(2, Math.round(splashDmg * 0.35))
                    : undefined,
                  callbacks,
                  rng,
                });
              }
            }
          }

          changed = true;
          if (!proj.piercing) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.friendlyProjectiles.splice(i, 1);
      }
    }

    return changed;
  }
}
