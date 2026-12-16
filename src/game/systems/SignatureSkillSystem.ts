import {
  type AggregatedBlessingModifiers,
  type BiomeId,
  SIGNATURE_SKILL_TUNING,
  SIGNATURE_SKILLS_BY_ID,
  type SignatureSkillId,
} from '@/data';
import type {
  DungeonChestEntity,
  EnemyEntity,
  HammerSlamVisual,
  LightningBoltVisual,
  OrbitingSpatulaPos,
  RollingPinProjectile,
  SlashArcEffect,
  ThrownHammerProjectile,
} from '@/game/core/DungeonEntities';
import type { SceneLayout } from '@/game/core/SceneLayout';
import type { DamageSourceCategory } from '@/game/core/Snapshot';
import { type CombatStepCallbacks, isCircleInCone } from './CombatSystem';
import { resolveEffectiveSignatureCooldown } from './combatFormulas';
import { distancePointToRect, type PlayerSpatialState } from './MovementSystem';
import type { ComputedStats } from './ProgressionSystem';

const SLASH_EFFECT_DURATION_SEC = 0.16;
const SPATULA_HIT_RADIUS = 18;
export const ROLLING_PIN_BOUNCE_COOLDOWN_SEC = 0.12;
export const ROLLING_PIN_MAX_BOUNCES = 8;

export type SignatureDamageEnemyFn = (options: {
  enemyIndex: number;
  damage: number;
  sourceX: number;
  sourceY: number;
  knockSpeed: number;
  biomeId: BiomeId;
  dropRateMult: number;
  textColor: string;
  isSignature?: boolean;
  damageCategory?: DamageSourceCategory;
  suppressChainSplash?: boolean;
  callbacks: CombatStepCallbacks;
  rng: () => number;
}) => void;

export interface SignatureStepHost {
  readonly enemies: readonly EnemyEntity[];
  readonly chests: readonly DungeonChestEntity[];
  readonly slashEffects: SlashArcEffect[];
  readonly playerDamage: number;
  readonly playerAttackRange: number;
  readonly hitFlashEnabled: boolean;
  readonly activeBlessings: AggregatedBlessingModifiers;
  readonly nextEntityId: (prefix: string) => string;
  readonly damageChest: (
    chest: DungeonChestEntity,
    damage: number,
    oneHitKill: boolean,
    callbacks: CombatStepCallbacks,
  ) => boolean;
  readonly damageEnemy: SignatureDamageEnemyFn;
}

/**
 * Encapsulates all 4 Signature Skills (Chain Lightning, Rolling Pin, Schnitzel Hammer,
 * Spinning Spatulas), Grand Blade synergy waves, cooldowns, and active projectiles.
 */
export class SignatureSkillSystem {
  readonly rollingPins: RollingPinProjectile[] = [];
  readonly lightningBolts: LightningBoltVisual[] = [];
  readonly thrownHammers: ThrownHammerProjectile[] = [];
  readonly hammerSlams: HammerSlamVisual[] = [];

  private readonly reusableSpatulaBuffer: OrbitingSpatulaPos[] = [];
  private readonly spatulaHitCooldowns = new Map<string, number>();

  private chainLightningCooldownSec = 0.8;
  private rollingPinCooldownSec = 1.2;
  private hammerCooldownSec = 1.6;
  private castStaggerTimerSec = 0;
  private adrenalineTimerSec = 0;
  private spatulaAngleRad = 0;

  clearLayerEntities(): void {
    this.rollingPins.length = 0;
    this.lightningBolts.length = 0;
    this.thrownHammers.length = 0;
    this.hammerSlams.length = 0;
    this.spatulaHitCooldowns.clear();
    this.castStaggerTimerSec = 0;
  }

  resetRun(): void {
    this.clearLayerEntities();
    this.chainLightningCooldownSec = 0.8;
    this.rollingPinCooldownSec = 1.2;
    this.hammerCooldownSec = 1.6;
    this.castStaggerTimerSec = 0;
    this.adrenalineTimerSec = 0;
    this.spatulaAngleRad = 0;
  }

  /** Resets all active signature skill cooldown timers to 0 so they fire immediately on next combat frame. */
  resetCooldowns(): void {
    this.chainLightningCooldownSec = 0;
    this.rollingPinCooldownSec = 0;
    this.hammerCooldownSec = 0;
    this.castStaggerTimerSec = 0;
  }

  getAdrenalineRemainingSec(): number {
    return this.adrenalineTimerSec;
  }

  tickTimers(dtSec: number): void {
    if (this.adrenalineTimerSec > 0) {
      this.adrenalineTimerSec = Math.max(0, this.adrenalineTimerSec - dtSec);
    }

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
  }

  getCooldownRatios(
    unlocked: readonly SignatureSkillId[],
    signatureCooldownMult: number = 1,
    rollingTurboLevel: number = 0,
  ): Readonly<Record<SignatureSkillId, number>> {
    const pinTurboCdMult = Math.max(0.55, 1 - Math.max(0, rollingTurboLevel) * 0.12);
    const lightningMax = resolveEffectiveSignatureCooldown({
      baseCooldownSec: SIGNATURE_SKILLS_BY_ID.get('chain_lightning')?.baseCooldownSec ?? 3.0,
      rawTotalCooldownMult: signatureCooldownMult,
    }).cooldownSec;
    const pinMax = resolveEffectiveSignatureCooldown({
      baseCooldownSec: SIGNATURE_SKILLS_BY_ID.get('rolling_pin')?.baseCooldownSec ?? 6.5,
      rawTotalCooldownMult: signatureCooldownMult,
      extraSkillCooldownMult: pinTurboCdMult,
      minCooldownSec: SIGNATURE_SKILL_TUNING.rollingPinMinCooldownSec,
    }).cooldownSec;
    const hammerMax = resolveEffectiveSignatureCooldown({
      baseCooldownSec: SIGNATURE_SKILLS_BY_ID.get('schnitzel_hammer')?.baseCooldownSec ?? 7.5,
      rawTotalCooldownMult: signatureCooldownMult,
    }).cooldownSec;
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

  /** Grand Blade synergy: launches an extra forward cleave wave whenever a signature skill fires. */
  private fireGrandBladeWave(
    host: SignatureStepHost,
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    powerMult: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): void {
    const ratio = host.activeBlessings.grandBladeWavePowerRatio;
    if (ratio <= 0) return;

    const waveRange = Math.round(host.playerAttackRange * 1.45);
    const waveArcDeg = 140;
    const waveDmg = Math.max(1, Math.round(host.playerDamage * Math.max(1, powerMult) * ratio));

    host.slashEffects.push({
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
      color: '#7dd3fc',
      shape: 'cone',
      isCrit: true,
    });
    callbacks.onShockwave?.({
      x: player.x + Math.cos(player.aimAngleRad) * 42,
      y: player.y + Math.sin(player.aimAngleRad) * 42,
      radius: waveRange * 0.72,
      color: '#38bdf8',
      durationSec: 0.28,
    });
    callbacks.onFloatingText(player.x, player.y - player.radius - 34, '🌀 宽刃剑气！', '#7dd3fc', {
      isCrit: true,
    });

    const hitIds: string[] = [];
    for (const enemy of host.enemies) {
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
      const idx = host.enemies.findIndex((e) => e.id === tid);
      if (idx === -1) continue;
      const enemy = host.enemies[idx]!;
      host.damageEnemy({
        enemyIndex: idx,
        damage: oneHitKill ? enemy.maxHp : waveDmg,
        sourceX: player.x,
        sourceY: player.y,
        knockSpeed: 150,
        biomeId,
        dropRateMult,
        textColor: '#7dd3fc',
        isSignature: true,
        damageCategory: 'blessing',
        suppressChainSplash: true,
        callbacks,
        rng,
      });
    }
  }

  private triggerPassiveChainLightning(
    host: SignatureStepHost,
    player: Readonly<PlayerSpatialState>,
    biomeId: BiomeId,
    signaturePowerMult: number,
    rawTotalCooldownMult: number,
    signatureMasteryLevel: number,
    lightningArcsLevel: number,
    oneHitKill: boolean,
    dropRateMult: number,
    callbacks: CombatStepCallbacks,
    rng: () => number,
  ): 0 | 1 | 2 {
    const sig = SIGNATURE_SKILLS_BY_ID.get('chain_lightning');
    const arcLv = Math.max(0, lightningArcsLevel);
    const maxJumps = Math.min(
      9,
      (sig?.params['chainCount'] ?? 5) + Math.floor(Math.max(0, signatureMasteryLevel) / 2) + arcLv,
    );
    const chainRange = (sig?.params['chainRange'] ?? 210) + arcLv * 18;
    const triggerRange = sig?.params['triggerRange'] ?? 240;

    let firstIdx = -1;
    let firstDist = triggerRange;
    for (let i = 0; i < host.enemies.length; i += 1) {
      const candidate = host.enemies[i]!;
      const d = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (d <= firstDist) {
        firstDist = d;
        firstIdx = i;
      }
    }

    let openedBigChest = false;
    let chestTarget: DungeonChestEntity | undefined;
    for (let i = 0; i < host.chests.length; i += 1) {
      const c = host.chests[i]!;
      if (!c.opened && Math.hypot(c.x - player.x, c.y - player.y) <= triggerRange) {
        chestTarget = c;
        break;
      }
    }

    if (firstIdx === -1 && !chestTarget) {
      return 0;
    }

    const resolved = resolveEffectiveSignatureCooldown({
      baseCooldownSec: sig?.baseCooldownSec ?? 3.0,
      rawTotalCooldownMult,
    });
    const baseDmg = Math.max(
      1,
      Math.round(
        host.playerDamage *
          (sig?.damageMultiplier ?? 0.627) *
          Math.max(1, signaturePowerMult) *
          resolved.overflowPowerMult *
          (1 + arcLv * 0.08),
      ),
    );

    const points: { x: number; y: number }[] = [{ x: player.x, y: player.y }];
    let curX = player.x;
    let curY = player.y;
    const struckIds = new Set<string>();

    if (firstIdx !== -1) {
      for (let jump = 0; jump < maxJumps; jump += 1) {
        let bestIdx = -1;
        let bestDist = jump === 0 ? triggerRange : chainRange;
        for (let i = 0; i < host.enemies.length; i += 1) {
          const candidate = host.enemies[i]!;
          if (struckIds.has(candidate.id)) continue;
          const d = Math.hypot(candidate.x - curX, candidate.y - curY);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        const target = host.enemies[bestIdx]!;
        struckIds.add(target.id);
        points.push({ x: target.x, y: target.y });
        curX = target.x;
        curY = target.y;

        host.damageEnemy({
          enemyIndex: bestIdx,
          damage: oneHitKill ? target.maxHp : baseDmg,
          sourceX: player.x,
          sourceY: player.y,
          knockSpeed: 120,
          biomeId,
          dropRateMult,
          textColor: '#38bdf8',
          isSignature: true,
          damageCategory: 'signature',
          callbacks,
          rng,
        });
      }
    }

    if (chestTarget && Math.hypot(chestTarget.x - curX, chestTarget.y - curY) <= chainRange + 60) {
      points.push({ x: chestTarget.x, y: chestTarget.y });
      if (host.damageChest(chestTarget, baseDmg, oneHitKill, callbacks)) {
        openedBigChest = true;
      }
    }

    if (points.length <= 1) {
      return 0;
    }

    this.chainLightningCooldownSec = resolved.cooldownSec;
    this.castStaggerTimerSec = SIGNATURE_SKILL_TUNING.castStaggerSec;
    this.lightningBolts.push({
      points,
      remainingSec: 0.24,
      durationSec: 0.24,
    });
    callbacks.onPlaySfx('lightning');
    callbacks.onSignatureTriggered('chain_lightning');
    return openedBigChest ? 2 : 1;
  }

  update(options: {
    readonly host: SignatureStepHost;
    readonly dtSec: number;
    readonly layout: SceneLayout;
    readonly player: Readonly<PlayerSpatialState>;
    readonly biomeId: BiomeId;
    readonly stats: ComputedStats;
    readonly oneHitKill: boolean;
    readonly dropRateMult: number;
    readonly callbacks: CombatStepCallbacks;
    readonly rng: () => number;
  }): { changed: boolean; openedBigChest: boolean } {
    const {
      host,
      dtSec,
      layout,
      player,
      biomeId,
      stats,
      oneHitKill,
      dropRateMult,
      callbacks,
      rng,
    } = options;

    this.castStaggerTimerSec = Math.max(0, this.castStaggerTimerSec - dtSec);

    let changed = false;
    let openedBigChest = false;
    const unlocked = stats.unlockedSignatureSkills;
    const powerMult = Math.max(1, stats.signaturePowerMult);
    const rawCdMult = stats.signatureCooldownMult;
    const mastery = Math.max(0, stats.signatureMasteryLevel);
    const lightningArcsLv = Math.max(0, stats.lightningArcsLevel);
    const rollingTurboLv = Math.max(0, stats.rollingTurboLevel);
    const hammerQuakeLv = Math.max(0, stats.hammerQuakeLevel);
    const spatulaStormLv = Math.max(0, stats.spatulaStormLevel);

    // Signature Skill #1: Chain Lightning
    if (unlocked.includes('chain_lightning')) {
      this.chainLightningCooldownSec = Math.max(0, this.chainLightningCooldownSec - dtSec);
      if (this.chainLightningCooldownSec <= 0 && this.castStaggerTimerSec <= 0) {
        const res = this.triggerPassiveChainLightning(
          host,
          player,
          biomeId,
          powerMult,
          rawCdMult,
          mastery,
          lightningArcsLv,
          oneHitKill,
          dropRateMult,
          callbacks,
          rng,
        );
        if (res > 0) {
          this.fireGrandBladeWave(
            host,
            player,
            biomeId,
            powerMult,
            oneHitKill,
            dropRateMult,
            callbacks,
            rng,
          );
          changed = true;
          if (res === 2) {
            openedBigChest = true;
          }
        }
      }
    }

    // Signature Skill #2: Rolling Pin
    if (unlocked.includes('rolling_pin')) {
      this.rollingPinCooldownSec = Math.max(0, this.rollingPinCooldownSec - dtSec);
      if (this.rollingPinCooldownSec <= 0 && this.castStaggerTimerSec <= 0) {
        const sig = SIGNATURE_SKILLS_BY_ID.get('rolling_pin');
        const turboCdMult = Math.max(0.55, 1 - rollingTurboLv * 0.12);
        const resolved = resolveEffectiveSignatureCooldown({
          baseCooldownSec: sig?.baseCooldownSec ?? 6.5,
          rawTotalCooldownMult: rawCdMult,
          extraSkillCooldownMult: turboCdMult,
          minCooldownSec: SIGNATURE_SKILL_TUNING.rollingPinMinCooldownSec,
        });
        this.rollingPinCooldownSec = resolved.cooldownSec;
        this.castStaggerTimerSec = SIGNATURE_SKILL_TUNING.castStaggerSec;
        const speed = (sig?.params['speed'] ?? 360) * (1 + rollingTurboLv * 0.08);
        const width = ((sig?.params['width'] ?? 88) + mastery * 12) * (1 + rollingTurboLv * 0.22);
        const maxDist = (sig?.params['travelDistance'] ?? 760) + mastery * 60 + rollingTurboLv * 90;
        const dmg = Math.max(
          1,
          Math.round(
            host.playerDamage *
              (sig?.damageMultiplier ?? 1.04) *
              powerMult *
              resolved.overflowPowerMult,
          ),
        );

        this.rollingPins.push({
          id: host.nextEntityId('pin'),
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
          bounceCooldownSec: 0,
          bounceCount: 0,
        });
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
          host,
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
      pin.bounceCooldownSec = Math.max(0, (pin.bounceCooldownSec ?? 0) - dtSec);
      const prevX = pin.x;
      const prevY = pin.y;
      const dx = pin.vx * dtSec;
      const dy = pin.vy * dtSec;
      pin.x += dx;
      pin.y += dy;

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
          pin.x = Math.max(minPinX, Math.min(maxPinX, pin.x));
          pin.y = Math.max(minPinY, Math.min(maxPinY, pin.y));
          bounced = true;
          break;
        }
      }
      pin.traveledDist += Math.hypot(pin.x - prevX, pin.y - prevY);

      let expiredFromBounces = false;
      if (bounced) {
        pin.angleRad = Math.atan2(pin.vy, pin.vx);
        if ((pin.bounceCooldownSec ?? 0) <= 0) {
          const nextBounces = (pin.bounceCount ?? 0) + 1;
          if (nextBounces > ROLLING_PIN_MAX_BOUNCES) {
            expiredFromBounces = true;
          } else {
            pin.bounceCount = nextBounces;
            pin.bounceCooldownSec = ROLLING_PIN_BOUNCE_COOLDOWN_SEC;
            pin.damage = Math.max(1, Math.round(pin.damage * 0.65));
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
        }
      }
      if (expiredFromBounces) {
        this.rollingPins.splice(i, 1);
        continue;
      }

      for (const chest of host.chests) {
        if (chest.opened) continue;
        if (pin.hitEnemyIds.has(chest.id)) continue;
        if (Math.hypot(chest.x - pin.x, chest.y - pin.y) <= pin.halfWidth + chest.radius) {
          pin.hitEnemyIds.add(chest.id);
          if (host.damageChest(chest, pin.damage, oneHitKill, callbacks)) {
            openedBigChest = true;
          }
          changed = true;
        }
      }

      for (let eIdx = host.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
        const enemy = host.enemies[eIdx];
        if (!enemy || pin.hitEnemyIds.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - pin.x, enemy.y - pin.y) <= pin.halfWidth + enemy.radius) {
          pin.hitEnemyIds.add(enemy.id);
          host.damageEnemy({
            enemyIndex: eIdx,
            damage: oneHitKill ? enemy.maxHp : pin.damage,
            sourceX: pin.x - pin.vx * 0.05,
            sourceY: pin.y - pin.vy * 0.05,
            knockSpeed: 310,
            biomeId,
            dropRateMult,
            textColor: '#fdba74',
            isSignature: true,
            damageCategory: 'signature',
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

    // Signature Skill #3: Schnitzel Hammer
    if (unlocked.includes('schnitzel_hammer')) {
      this.hammerCooldownSec = Math.max(0, this.hammerCooldownSec - dtSec);
      if (this.hammerCooldownSec <= 0 && this.castStaggerTimerSec <= 0) {
        const sig = SIGNATURE_SKILLS_BY_ID.get('schnitzel_hammer');
        const resolved = resolveEffectiveSignatureCooldown({
          baseCooldownSec: sig?.baseCooldownSec ?? 7.5,
          rawTotalCooldownMult: rawCdMult,
        });
        this.hammerCooldownSec = resolved.cooldownSec;
        this.castStaggerTimerSec = SIGNATURE_SKILL_TUNING.castStaggerSec;
        const radius = Math.round(
          ((sig?.params['radius'] ?? 135) + mastery * 6) * (1 + hammerQuakeLv * 0.14),
        );
        const knock = sig?.params['knockbackForce'] ?? 320;
        const dmg = Math.max(
          1,
          Math.round(
            host.playerDamage *
              (sig?.damageMultiplier ?? 1.2) *
              powerMult *
              resolved.overflowPowerMult *
              (1 + hammerQuakeLv * 0.08),
          ),
        );

        const candidates: { x: number; y: number }[] = [];
        for (const e of host.enemies) {
          if (Math.hypot(e.x - player.x, e.y - player.y) <= 440) {
            candidates.push({ x: e.x, y: e.y });
          }
        }
        if (candidates.length === 0) {
          for (const c of host.chests) {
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

          this.thrownHammers.push({
            id: host.nextEntityId('hammer'),
            startX: player.x,
            startY: player.y,
            targetX,
            targetY,
            x: player.x,
            y: player.y,
            arcHeight: 0,
            spinRad: tIdx * 1.4,
            elapsedSec: 0,
            flightDurationSec: 0.72 + tIdx * 0.14,
            radius,
            damage: dmg,
            knockbackForce: knock,
          });
        }
        callbacks.onPlaySfx('swing');
        callbacks.onSignatureTriggered('schnitzel_hammer');
        this.fireGrandBladeWave(
          host,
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

    // Advance in-flight Thrown Schnitzel Hammers along parabolic arc
    for (let hIdx = this.thrownHammers.length - 1; hIdx >= 0; hIdx -= 1) {
      const hammer = this.thrownHammers[hIdx]!;
      hammer.elapsedSec += dtSec;
      const t = Math.min(1, hammer.elapsedSec / Math.max(0.05, hammer.flightDurationSec));
      hammer.x = hammer.startX + (hammer.targetX - hammer.startX) * t;
      hammer.y = hammer.startY + (hammer.targetY - hammer.startY) * t;
      hammer.arcHeight = Math.sin(t * Math.PI) * 108;
      hammer.spinRad += dtSec * 11;

      if (t >= 1) {
        this.thrownHammers.splice(hIdx, 1);
        const sx = hammer.targetX;
        const sy = hammer.targetY;
        this.hammerSlams.push({
          x: sx,
          y: sy,
          radius: hammer.radius,
          elapsedSec: 0,
          durationSec: 0.48,
        });

        for (const chest of host.chests) {
          if (chest.opened) continue;
          if (Math.hypot(chest.x - sx, chest.y - sy) <= hammer.radius + chest.radius) {
            if (host.damageChest(chest, hammer.damage, oneHitKill, callbacks)) {
              openedBigChest = true;
            }
          }
        }

        const slamTargetIds: string[] = [];
        for (const enemy of host.enemies) {
          if (Math.hypot(enemy.x - sx, enemy.y - sy) <= hammer.radius + enemy.radius) {
            slamTargetIds.push(enemy.id);
          }
        }
        for (const tid of slamTargetIds) {
          const eIdx = host.enemies.findIndex((e) => e.id === tid);
          if (eIdx === -1) continue;
          const enemy = host.enemies[eIdx]!;
          host.damageEnemy({
            enemyIndex: eIdx,
            damage: oneHitKill ? enemy.maxHp : hammer.damage,
            sourceX: sx,
            sourceY: sy,
            knockSpeed: hammer.knockbackForce,
            biomeId,
            dropRateMult,
            textColor: '#fb923c',
            isSignature: true,
            damageCategory: 'signature',
            callbacks,
            rng,
          });
        }

        callbacks.onPlaySfx('hammer', sx);
        callbacks.onCameraShake(7.5, 0.22);
        callbacks.onDecal?.({
          x: sx,
          y: sy + 4,
          radius: hammer.radius * 0.52,
          color: '#f97316',
          kind: 'crack',
        });
        if (host.hitFlashEnabled) {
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

    // Signature Skill #4: Spinning Spatulas
    if (unlocked.includes('spinning_spatulas')) {
      const sig = SIGNATURE_SKILLS_BY_ID.get('spinning_spatulas');
      const angSpeed = (sig?.params['angularSpeedRad'] ?? 3.8) * (1 + spatulaStormLv * 0.2);
      const hitCd = sig?.params['hitCooldownSec'] ?? 0.42;
      const dmg = Math.max(
        1,
        Math.round(host.playerDamage * (sig?.damageMultiplier ?? 0.29) * powerMult),
      );

      this.spatulaAngleRad = (this.spatulaAngleRad + angSpeed * dtSec) % (Math.PI * 2);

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
        for (const chest of host.chests) {
          if (chest.opened) continue;
          if (this.spatulaHitCooldowns.has(chest.id)) continue;
          if (Math.hypot(chest.x - sp.x, chest.y - sp.y) <= SPATULA_HIT_RADIUS + chest.radius) {
            this.spatulaHitCooldowns.set(chest.id, hitCd);
            if (host.damageChest(chest, dmg, oneHitKill, callbacks)) {
              openedBigChest = true;
            }
            changed = true;
          }
        }

        const targetIds: string[] = [];
        for (let eIdx = host.enemies.length - 1; eIdx >= 0; eIdx -= 1) {
          const enemy = host.enemies[eIdx];
          if (!enemy || this.spatulaHitCooldowns.has(enemy.id)) continue;
          if (Math.hypot(enemy.x - sp.x, enemy.y - sp.y) <= SPATULA_HIT_RADIUS + enemy.radius) {
            targetIds.push(enemy.id);
          }
        }
        for (const tid of targetIds) {
          if (this.spatulaHitCooldowns.has(tid)) continue;
          const eIdx = host.enemies.findIndex((e) => e.id === tid);
          if (eIdx === -1) continue;
          const enemy = host.enemies[eIdx]!;
          this.spatulaHitCooldowns.set(enemy.id, hitCd);
          host.damageEnemy({
            enemyIndex: eIdx,
            damage: oneHitKill ? enemy.maxHp : dmg,
            sourceX: player.x,
            sourceY: player.y,
            knockSpeed: 165,
            biomeId,
            dropRateMult,
            textColor: '#a7f3d0',
            isSignature: true,
            damageCategory: 'signature',
            callbacks,
            rng,
          });
          callbacks.onSignatureTriggered('spinning_spatulas');
          changed = true;
        }
      }
    }

    return { changed, openedBigChest };
  }
}
