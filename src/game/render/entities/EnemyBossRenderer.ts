import {
  BIOME_BOSSES_BY_ID,
  CORE_SPRITES,
  ENEMIES_BY_ID,
  getBossActionSpriteUrl,
  getBossSpriteUrl,
  getEnemyActionSpriteUrl,
  getEnemySpriteUrl,
} from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { drawBossSkillTelegraph, drawEnemyChargeTelegraph } from '../BossTelegraphRenderer';
import { drawCachedLinearBand, type GradientStop, prefersReducedMotion } from '../gradientCache';
import type { CanvasRenderHelpers } from '../RenderContext';

const ELITE_CROWN_STOPS: readonly GradientStop[] = [
  [0, '#fef08a'],
  [0.55, '#facc15'],
  [1, '#d97706'],
];

/**
 * Renders dungeon enemies, golden elites, and biome bosses, preserving per-entity
 * facing hysteresis cache and zero-allocation animation loops.
 */
export class EnemyBossRenderer {
  private enemyAnimFacing = new WeakMap<EnemyEntity, 1 | -1>();

  constructor(private readonly h: CanvasRenderHelpers) {}

  clearTransientState(): void {
    this.enemyAnimFacing = new WeakMap<EnemyEntity, 1 | -1>();
  }

  drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: readonly EnemyEntity[],
    elapsedSec: number,
  ): void {
    for (let i = 0; i < enemies.length; i += 1) {
      this.drawSingleEnemy(ctx, enemies[i]!, elapsedSec);
    }
  }

  drawSingleEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, elapsedSec: number): void {
    const cullPad =
      enemy.telegraphKind === 'lunge' && enemy.telegraphRangePx
        ? Math.max(130, Math.min(360, enemy.telegraphRangePx + 48))
        : 130;
    if (!this.h.isInView(enemy.x, enemy.y, enemy.radius + cullPad)) return;
    const def = ENEMIES_BY_ID.get(enemy.defId);
    const bossDef = enemy.isBoss && enemy.bossId ? BIOME_BOSSES_BY_ID.get(enemy.bossId) : undefined;
    const baseSpriteUrl = bossDef ? getBossSpriteUrl(bossDef.id) : getEnemySpriteUrl(enemy.defId);
    const actionSpriteUrl = bossDef
      ? getBossActionSpriteUrl(bossDef.id)
      : getEnemyActionSpriteUrl(enemy.defId);
    const isFlashing = enemy.hitFlashTimerSec > 0;
    const isBossTelegraph = Boolean(bossDef) && enemy.bossSkillPhase === 'telegraph';
    const isBossExecuting = Boolean(bossDef) && enemy.bossSkillPhase === 'executing';
    const isChargingTelegraph = enemy.chargePhase === 'telegraph';
    const isActivelyCharging = enemy.chargePhase === 'dashing' || enemy.chargePhase === 'charging';
    const isEliteTelegraph = Boolean(enemy.isElite) && !bossDef && isChargingTelegraph;
    const isRogueliteLungeTelegraph =
      Boolean(enemy.rogueliteLungeActive) && !bossDef && isChargingTelegraph;
    const isRogueliteShotTelegraph =
      Boolean(enemy.rogueliteShotTelegraphActive) && !bossDef && !enemy.isElite;
    const phaseSeed = enemy.x * 0.03 + enemy.y * 0.02;

    const anim = def?.anim;
    let isFloater = enemy.defId === 'marshmallow_puff' || enemy.defId === 'ink_squid';
    let walkFreq: number;
    let walkWave: number;
    let hop: number;
    let tiltRad: number;
    let squashX: number;
    let squashY: number;
    let flipX: number;

    if (bossDef) {
      const netVx = enemy.vx - enemy.knockbackVx;
      let facing: 1 | -1 = this.enemyAnimFacing.get(enemy) ?? 1;
      if (netVx < -10) facing = -1;
      else if (netVx > 10) facing = 1;
      this.enemyAnimFacing.set(enemy, facing);
      flipX = facing;

      switch (bossDef.animStyle) {
        case 'royal_bounce': {
          walkFreq = 6.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 8.5;
          tiltRad = walkWave * 0.08;
          squashY = 0.91 + absW * 0.16;
          squashX = 2 - squashY;
          break;
        }
        case 'tentacle_glide': {
          isFloater = true;
          walkFreq = 4.6;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 7 + walkWave * 4.5;
          tiltRad = walkWave * 0.11;
          squashX = 0.95 + Math.abs(walkWave) * 0.1;
          squashY = 2 - squashX;
          break;
        }
        case 'heavy_stomp': {
          walkFreq = 5.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 4.2;
          tiltRad = walkWave * 0.09;
          squashY = 0.93 + absW * 0.11;
          squashX = 2 - squashY;
          break;
        }
        case 'ooze_surge': {
          walkFreq = 7.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 5.2;
          tiltRad = walkWave * 0.06;
          squashY = 0.87 + absW * 0.22;
          squashX = 2 - squashY;
          break;
        }
        case 'dragon_hover': {
          isFloater = true;
          walkFreq = 5.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 10 + walkWave * 5.6;
          tiltRad = walkWave * 0.09;
          squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
          squashX = 2 - squashY;
          break;
        }
        case 'yeti_lumber': {
          walkFreq = 5.0;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 4.8;
          tiltRad = walkWave * 0.105;
          squashY = 0.94 + absW * 0.1;
          squashX = 2 - squashY;
          break;
        }
        case 'queen_hover': {
          isFloater = true;
          walkFreq = 7.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 11 + Math.sin(elapsedSec * 4.8 + phaseSeed) * 5.2;
          tiltRad = walkWave * 0.08;
          squashY = 0.95 + Math.abs(walkWave) * 0.09;
          squashX = 2 - squashY;
          break;
        }
        case 'astral_float': {
          isFloater = true;
          walkFreq = 4.6;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 12 + walkWave * 6.0;
          tiltRad = Math.cos(elapsedSec * 3.8 + phaseSeed) * 0.07;
          squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
          squashX = 2 - squashY;
          break;
        }
      }

      if (isBossTelegraph) {
        // Charged windup squash + aggressive lean
        squashX = 1.14 + Math.sin(elapsedSec * 28) * 0.04;
        squashY = 0.88 - Math.sin(elapsedSec * 28) * 0.03;
        tiltRad = Math.sin(elapsedSec * 36) * 0.08;
      } else if (isBossExecuting) {
        squashX = 1.1;
        squashY = 0.92;
      } else if (isFlashing) {
        squashX = 1.16;
        squashY = 0.86;
        tiltRad = -0.11;
      }
    } else if (anim) {
      // Opt-in procedural animation for Fire & Ice monsters (facing hysteresis on net velocity)
      const netVx = enemy.vx - enemy.knockbackVx;
      let facing: 1 | -1 = this.enemyAnimFacing.get(enemy) ?? 1;
      if (netVx < -8) {
        facing = -1;
      } else if (netVx > 8) {
        facing = 1;
      }
      this.enemyAnimFacing.set(enemy, facing);
      flipX = anim.facesLeft ? -facing : facing;

      switch (anim.style) {
        case 'bounce_fiery': {
          walkFreq = 10.5;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 7.5;
          tiltRad = walkWave * 0.14;
          squashY = 0.92 + absW * 0.16;
          squashX = 2 - squashY;
          break;
        }
        case 'sizzle_pulse': {
          walkFreq = 7.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 2.4;
          tiltRad = Math.sin(elapsedSec * 10.2 + phaseSeed) * 0.08;
          squashY = 0.94 + Math.sin(elapsedSec * 14.8 + phaseSeed) * 0.08;
          squashX = 2 - squashY;
          break;
        }
        case 'hover_flap': {
          isFloater = true;
          walkFreq = 5.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 6.5 + walkWave * 4.8;
          tiltRad = walkWave * 0.1;
          squashY = 0.96 + Math.cos(elapsedSec * walkFreq + phaseSeed) * 0.06;
          squashX = 2 - squashY;
          break;
        }
        case 'jelly_squash': {
          walkFreq = 8.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 6.2;
          tiltRad = walkWave * 0.07;
          squashY = 0.86 + absW * 0.24;
          squashX = 2 - squashY;
          break;
        }
        case 'waddle_heavy': {
          walkFreq = 6.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 3.0;
          tiltRad = walkWave * 0.095;
          squashY = 0.95 + absW * 0.08;
          squashX = 2 - squashY;
          break;
        }
        case 'swim_glide': {
          isFloater = true;
          walkFreq = 6.8;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = 4.2 + Math.sin(elapsedSec * 4.8 + phaseSeed) * 3.0;
          tiltRad = Math.sin(elapsedSec * 8.6 + phaseSeed) * 0.15;
          squashX = 0.95 + absW * 0.1;
          squashY = 2 - squashX;
          break;
        }
        case 'hover_buzz': {
          isFloater = true;
          walkFreq = 11.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 7.0 + Math.sin(elapsedSec * 6.4 + phaseSeed) * 4.2;
          tiltRad = walkWave * 0.08;
          squashY = 0.96 + Math.abs(walkWave) * 0.08;
          squashX = 2 - squashY;
          break;
        }
        case 'roll_wobble': {
          walkFreq = 7.6;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 3.6;
          tiltRad = walkWave * 0.18;
          squashY = 0.93 + absW * 0.12;
          squashX = 2 - squashY;
          break;
        }
        case 'barrel_hop': {
          walkFreq = 6.6;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 6.8;
          tiltRad = walkWave * 0.11;
          squashY = 0.9 + absW * 0.18;
          squashX = 2 - squashY;
          break;
        }
        case 'star_float': {
          isFloater = true;
          walkFreq = 5.2;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 8.0 + walkWave * 4.6;
          tiltRad = Math.cos(elapsedSec * 4.2 + phaseSeed) * 0.1;
          squashY = 0.95 + Math.abs(walkWave) * 0.09;
          squashX = 2 - squashY;
          break;
        }
        case 'orb_pulse': {
          walkFreq = 6.0;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          const absW = Math.abs(walkWave);
          hop = absW * 2.8;
          tiltRad = walkWave * 0.07;
          squashY = 0.92 + Math.sin(elapsedSec * 8.4 + phaseSeed) * 0.1;
          squashX = 2 - squashY;
          break;
        }
        case 'phoenix_glide': {
          isFloater = true;
          walkFreq = 6.4;
          walkWave = Math.sin(elapsedSec * walkFreq + phaseSeed);
          hop = 8.5 + walkWave * 5.2;
          tiltRad = walkWave * 0.12;
          squashX = 0.96 + Math.abs(walkWave) * 0.09;
          squashY = 2 - squashX;
          break;
        }
      }

      if (isFlashing) {
        squashX = 1.18;
        squashY = 0.85;
        tiltRad = -0.14;
      }
    } else {
      // Archetype-specific procedural motion for Biomes 1-4 (preserved intact)
      const isHeavy =
        enemy.defId === 'pineapple_golem' ||
        enemy.defId === 'melon_boar' ||
        enemy.defId === 'gummy_knight';
      walkFreq = isHeavy ? 6.5 : isFloater ? 4.8 : 9.5;
      walkWave = enemy.moveSpeed > 0 || isFloater ? Math.sin(elapsedSec * walkFreq + phaseSeed) : 0;
      hop = isFloater ? 4.5 + walkWave * 3.2 : Math.abs(walkWave) * (isHeavy ? 2.4 : 4.2);
      tiltRad = isFlashing
        ? -0.14
        : isFloater
          ? walkWave * 0.08
          : enemy.moveSpeed > 0
            ? walkWave * (isHeavy ? 0.06 : 0.09)
            : 0;
      squashY = isFlashing
        ? 0.84
        : enemy.moveSpeed > 0
          ? 0.95 + Math.abs(walkWave) * (isHeavy ? 0.06 : 0.1)
          : 1 + Math.sin(elapsedSec * 3.5 + phaseSeed) * 0.035;
      squashX = 2 - squashY;
      if (def?.aiType === 'snapper') {
        if (isChargingTelegraph) {
          const telegraphDur = def.aiParams?.['telegraphSec'] ?? 0.85;
          const prog = Math.max(0, Math.min(1, 1 - enemy.aiTimerSec / Math.max(0.1, telegraphDur)));
          // Coils down & puffs wider while rapidly trembling before biting
          squashX = 1.08 + prog * 0.2 + Math.sin(elapsedSec * 36) * 0.05;
          squashY = 0.92 - prog * 0.14 - Math.sin(elapsedSec * 36) * 0.04;
          tiltRad = Math.sin(elapsedSec * 44) * (0.08 + prog * 0.08);
          hop = prog * 3.5;
        } else if (isActivelyCharging) {
          // Sudden upward lunging snap!
          squashX = 0.86;
          squashY = 1.24;
          hop = 11;
          tiltRad = 0.08;
        }
      }
      flipX = enemy.vx < -8 ? -1 : 1;
    }

    const reducedMotion = prefersReducedMotion();
    if (reducedMotion) {
      squashX = 1;
      squashY = 1;
      tiltRad = 0;
      hop = isFloater ? 5 : 0;
    } else if (!bossDef && def?.aiType !== 'snapper') {
      // Subtle anticipation compression (±5–6%) on charge windup and brief lunge stretch on dash
      if (isChargingTelegraph) {
        const coil = 0.055 + Math.sin(elapsedSec * 24 + phaseSeed) * 0.015;
        squashX *= 1 + coil;
        squashY *= 1 - coil;
      } else if (isActivelyCharging) {
        squashX *= 0.95;
        squashY *= 1.05;
      }
    }

    const speedSq = enemy.vx * enemy.vx + enemy.vy * enemy.vy;
    // Show expressive 2nd action frame on telegraph/charge/skill execution or brisk stride peak
    const wantActionFrame =
      actionSpriteUrl !== null &&
      (isBossTelegraph ||
        isBossExecuting ||
        isChargingTelegraph ||
        isActivelyCharging ||
        (speedSq > 400 && walkWave > 0.32) ||
        (enemy.moveSpeed === 0 && Math.sin(elapsedSec * 2.4 + phaseSeed) > 0.55));
    const activeSpriteUrl =
      wantActionFrame && this.h.assets.getReady(actionSpriteUrl) ? actionSpriteUrl : baseSpriteUrl;
    const img = this.h.assets.getReady(activeSpriteUrl);

    // Ground summoning ring & elastic pop-in during the first 0.32s after spawning
    const spawnAge = enemy.spawnAgeSec ?? 1;
    const isEmerging = spawnAge < 0.32;
    const emergeT = isEmerging ? Math.max(0, Math.min(1, spawnAge / 0.32)) : 1;
    const emergeScale = isEmerging ? 0.25 + (1 - (1 - emergeT) ** 3) * 0.75 : 1;

    ctx.save();
    if (isEmerging) {
      const ringR = enemy.radius * (0.7 + emergeT * 1.15);
      ctx.save();
      ctx.globalAlpha = (1 - emergeT) * 0.75;
      ctx.strokeStyle = bossDef?.auraColor ?? def?.visual.strokeColor ?? '#fde047';
      ctx.lineWidth = (bossDef ? 4.2 : 2.6) * (1 - emergeT * 0.5);
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y + enemy.radius * 0.92, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Soft grounded elliptical contact shadow via cached warm-ink sprite (shrinks smoothly with hop/hover height)
    const hopShrink = Math.max(0.74, 1 - hop * 0.022);
    this.h.drawSoftContactShadow(
      ctx,
      enemy.x,
      enemy.y + enemy.radius * 0.94,
      enemy.radius * 1.24 * hopShrink * emergeScale,
      enemy.radius * 0.44 * hopShrink * emergeScale,
      (isFloater ? 0.26 : 0.33) * (0.85 + 0.15 * hopShrink),
    );

    // Layer 4 Biome Boss: Double counter-rotating crimson & gold arcane boss ring + warm glow
    if (bossDef) {
      const bossPulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.8);
      const isBossEnraged = Boolean(enemy.bossEnraged);
      const bossGlow = this.h.getGlowSprite(bossDef.auraRgb);
      if (bossGlow) {
        const gr = enemy.radius * (2.5 + bossPulse * 0.25) * emergeScale;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = isBossTelegraph ? 0.58 : 0.38 + bossPulse * 0.14;
        ctx.drawImage(bossGlow, enemy.x - gr, enemy.y - gr, gr * 2, gr * 2);
        ctx.restore();
      }
      if (isBossEnraged) {
        const enragePulse = 0.5 + 0.5 * Math.sin(elapsedSec * 10.5);
        const enrageGlow = this.h.getGlowSprite('249,115,22');
        if (enrageGlow) {
          const egr = enemy.radius * (2.85 + enragePulse * 0.35) * emergeScale;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.34 + enragePulse * 0.24;
          ctx.drawImage(enrageGlow, enemy.x - egr, enemy.y - egr, egr * 2, egr * 2);
          ctx.restore();
        }
        ctx.save();
        ctx.translate(enemy.x, enemy.y + enemy.radius * 0.82);
        ctx.scale(1, 0.45);
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius * (1.82 + enragePulse * 0.14) * emergeScale, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(249, 115, 22, ${(0.55 + enragePulse * 0.38).toFixed(2)})`;
        ctx.lineWidth = 3.2 + enragePulse * 1.4;
        ctx.stroke();
        ctx.restore();
      }
      // Outer crimson dashed ring (clockwise)
      ctx.save();
      ctx.translate(enemy.x, enemy.y + enemy.radius * 0.82);
      ctx.scale(1, 0.45);
      ctx.rotate(elapsedSec * (isBossEnraged ? 1.45 : 0.85));
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius * (1.58 + bossPulse * 0.08) * emergeScale, 0, Math.PI * 2);
      ctx.strokeStyle = isBossTelegraph
        ? 'rgba(248, 113, 113, 0.95)'
        : isBossEnraged
          ? `rgba(249, 115, 22, ${(0.78 + bossPulse * 0.2).toFixed(2)})`
          : `rgba(239, 68, 68, ${(0.68 + bossPulse * 0.22).toFixed(2)})`;
      ctx.lineWidth = isBossEnraged ? 4.6 : 4;
      ctx.setLineDash([14, 7]);
      ctx.stroke();
      // Inner royal gold ring (counter-clockwise)
      ctx.rotate(-elapsedSec * (isBossEnraged ? 3.1 : 2.1));
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius * (1.26 + bossPulse * 0.05) * emergeScale, 0, Math.PI * 2);
      ctx.strokeStyle = isBossEnraged
        ? `rgba(251, 146, 60, ${(0.82 + bossPulse * 0.18).toFixed(2)})`
        : `rgba(250, 204, 21, ${(0.78 + bossPulse * 0.2).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      drawBossSkillTelegraph(ctx, enemy, bossDef, elapsedSec, this.h);
    } else if (enemy.isElite) {
      // Golden Elite Ingredient Monster: pulsing ground aura + slowly rotating dashed gold ring
      const elitePulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.2 + phaseSeed);
      const eliteGlow = this.h.getGlowSprite('250,204,21');
      if (eliteGlow) {
        const gr = enemy.radius * (2.25 + elitePulse * 0.25) * emergeScale;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.36 + elitePulse * 0.16;
        ctx.drawImage(eliteGlow, enemy.x - gr, enemy.y - gr, gr * 2, gr * 2);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(enemy.x, enemy.y + enemy.radius * 0.86);
      ctx.scale(1, 0.46);
      ctx.rotate(elapsedSec * 0.9 + phaseSeed);
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius * (1.34 + elitePulse * 0.08) * emergeScale, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.72 + elitePulse * 0.22).toFixed(2)})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([10, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if ((isChargingTelegraph || isRogueliteShotTelegraph) && !bossDef) {
      drawEnemyChargeTelegraph(ctx, enemy, def, elapsedSec, this.h);
    }

    if (img) {
      const sz = bossDef ? enemy.radius * 3.15 : enemy.radius * 3.45;
      const isEnragedPeakTelegraph =
        Boolean(bossDef) &&
        Boolean(enemy.bossEnraged) &&
        isBossTelegraph &&
        (enemy.bossSkillTimerSec ?? 1) <= 0.2;
      const shudderX = isEnragedPeakTelegraph
        ? Math.sin(elapsedSec * 74) * 4.5
        : isBossTelegraph || isEliteTelegraph || (isChargingTelegraph && def?.aiType === 'snapper')
          ? Math.sin(elapsedSec * 46) * 3.5
          : isRogueliteLungeTelegraph
            ? Math.sin(elapsedSec * 38) * 1.6
            : 0;

      // Motion afterimage ghosts during Boss charge dash, Spicy Elite lunge, or Roguelite Tier 2 lunge
      const isRogueliteMobDashing =
        Boolean(enemy.rogueliteLungeActive) &&
        !bossDef &&
        !enemy.isElite &&
        enemy.chargePhase === 'charging';
      if (
        ((bossDef && isBossExecuting) ||
          (enemy.isElite && !bossDef && enemy.chargePhase === 'charging') ||
          isRogueliteMobDashing) &&
        speedSq > 16000
      ) {
        for (let g = 2; g >= 1; g -= 1) {
          ctx.save();
          ctx.globalAlpha = isRogueliteMobDashing ? (g === 1 ? 0.18 : 0.09) : g === 1 ? 0.3 : 0.16;
          ctx.translate(
            enemy.x - enemy.chargeDirX * g * 20,
            enemy.y - enemy.chargeDirY * g * 20 + enemy.radius * 0.88 - hop,
          );
          ctx.scale(flipX * squashX * emergeScale, squashY * emergeScale);
          ctx.drawImage(img, -sz / 2, -sz * 0.8, sz, sz);
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(enemy.x + shudderX, enemy.y + enemy.radius * 0.88 - hop);
      ctx.rotate(tiltRad * flipX);
      ctx.scale(flipX * squashX * emergeScale, squashY * emergeScale);
      if (isEmerging) {
        ctx.globalAlpha = Math.min(1, 0.35 + emergeT * 0.75);
      }
      ctx.drawImage(img, -sz / 2, -sz * 0.8, sz, sz);
      if (isFlashing) {
        const sil = this.h.assets.getWhiteSilhouette(activeSpriteUrl);
        if (sil) {
          ctx.globalAlpha = 0.82;
          ctx.drawImage(sil, -sz / 2, -sz * 0.8, sz, sz);
        }
      }
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = isFlashing
        ? '#ffffff'
        : (bossDef?.auraColor ?? def?.visual.fillColor ?? '#ef4444');
      ctx.fill();
      ctx.lineWidth = bossDef ? 4 : 3;
      ctx.strokeStyle = '#2b1b12';
      ctx.stroke();
    }

    // Animated overhead crimson-gold "!" warning crest reserved for high-threat Carnivorous Plant, Golden Elite & Boss telegraph windups
    if (isBossTelegraph || isEliteTelegraph || (isChargingTelegraph && def?.aiType === 'snapper')) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
      const badgeY = enemy.y - (bossDef ? enemy.radius * 2.1 : enemy.radius * 2.25) - pulse * 6;
      const badgeScale = bossDef ? 1.18 + pulse * 0.14 : 1.02 + pulse * 0.14;
      ctx.save();
      ctx.translate(enemy.x, badgeY);
      ctx.scale(badgeScale, badgeScale);
      // Pointed bottom pointer
      ctx.beginPath();
      ctx.moveTo(-6, 11);
      ctx.lineTo(6, 11);
      ctx.lineTo(0, 19);
      ctx.closePath();
      ctx.fillStyle = '#e11d48';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();
      // Crimson warning emblem circle
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#ffe4e6';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }

    // Carnivorous Plant active snap-bite animation: dramatic ivory chomp jaws snapping shut!
    if (isActivelyCharging && !bossDef && def?.aiType === 'snapper') {
      const snapR = def.aiParams?.['snapRange'] ?? 84;
      const biteT = Math.max(0, Math.min(1, 1 - enemy.aiTimerSec / 0.28));
      const jawClose = Math.sin(Math.min(1, biteT * 1.35) * Math.PI * 0.5);
      const fade = Math.max(0, 1 - Math.max(0, (biteT - 0.35) / 0.65));
      const biteDecal = this.h.assets.getReady(CORE_SPRITES.telegraphSnapperBite);

      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.globalAlpha = fade * 0.92;
      if (biteDecal) {
        // Rapidly contracts the fang seal inward to simulate jaws clamping shut
        const clampScale = 1.05 - jawClose * 0.38;
        const sz = snapR * 2.15 * clampScale;
        ctx.drawImage(biteDecal, -sz / 2, -sz / 2, sz, sz);
      }
      // Upper & lower stylized ivory bite-arc jaws snapping together across the plant
      const jawGap = (1 - jawClose) * (snapR * 0.42);
      const jawSpan = snapR * 0.72;
      for (const dir of [-1, 1] as const) {
        ctx.save();
        ctx.translate(0, dir * (jawGap + 6));
        ctx.beginPath();
        ctx.moveTo(-jawSpan, 0);
        ctx.quadraticCurveTo(0, -dir * (snapR * 0.46), jawSpan, 0);
        ctx.strokeStyle = '#1b1416';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        // 5 sharp snapping fang triangles along the arc
        for (let f = -2; f <= 2; f += 1) {
          const fx = (f / 2.4) * jawSpan;
          const fy = -dir * (1 - (f * f) / 6.5) * (snapR * 0.24);
          ctx.beginPath();
          ctx.moveTo(fx - 7, fy);
          ctx.lineTo(fx + 7, fy);
          ctx.lineTo(fx, fy - dir * 18);
          ctx.closePath();
          ctx.fillStyle = '#fef9c3';
          ctx.strokeStyle = '#1b1416';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // Zero-GC elemental micro-particles (<=3 tiny dots) for Fire & Ice monsters
    if (anim && !bossDef && this.h.getGraphicsQuality() !== 'low') {
      const isFire =
        anim.style === 'bounce_fiery' ||
        anim.style === 'sizzle_pulse' ||
        anim.style === 'hover_flap';
      for (let p = 0; p < 3; p += 1) {
        const cycle = (elapsedSec * 1.45 + phaseSeed * 0.13 + p * 0.33) % 1;
        const px =
          enemy.x + Math.sin(elapsedSec * 2.8 + p * 2.1 + phaseSeed) * (enemy.radius * 0.78);
        const py = isFire
          ? enemy.y + enemy.radius * 0.25 - cycle * (enemy.radius * 1.65)
          : enemy.y - enemy.radius * 0.7 + cycle * (enemy.radius * 1.5);
        const alpha = Math.sin(cycle * Math.PI) * 0.82;
        if (alpha > 0.05) {
          ctx.fillStyle = isFire
            ? p === 0
              ? `rgba(254, 240, 138, ${alpha.toFixed(2)})`
              : `rgba(249, 115, 22, ${alpha.toFixed(2)})`
            : p === 0
              ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
              : `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, isFire ? 2.4 : 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Golden Elite overhead hand-drawn crown + rising golden star sparkles (Bosses wear bespoke crowns in their sprite art)
    if (enemy.isElite && !bossDef) {
      const crownBob = Math.sin(elapsedSec * 6.5 + phaseSeed) * 2.4;
      const crownX = enemy.x;
      const crownY = enemy.y - enemy.radius * 1.52 - hop + crownBob;
      const cw = Math.max(20, enemy.radius * 0.88);
      const ch = cw * 0.62;

      ctx.save();
      ctx.translate(crownX, crownY);
      ctx.scale(emergeScale, emergeScale);
      // Hand-drawn 3-peak golden crown with dark ink outline
      ctx.beginPath();
      ctx.moveTo(-cw * 0.5, ch * 0.42);
      ctx.lineTo(-cw * 0.62, -ch * 0.36);
      ctx.lineTo(-cw * 0.22, ch * 0.02);
      ctx.lineTo(0, -ch * 0.58);
      ctx.lineTo(cw * 0.22, ch * 0.02);
      ctx.lineTo(cw * 0.62, -ch * 0.36);
      ctx.lineTo(cw * 0.5, ch * 0.42);
      ctx.closePath();
      ctx.fillStyle = '#facc15';
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCachedLinearBand(
        ctx,
        -cw * 0.65,
        -ch * 0.6,
        cw * 1.3,
        ch * 1.05,
        'vertical',
        'elite_crown',
        ELITE_CROWN_STOPS,
        1,
      );
      ctx.restore();
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Crown base jewel band & 3 sparkling gems
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, ch * 0.16, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-cw * 0.28, ch * 0.19, 1.9, 0, Math.PI * 2);
      ctx.arc(cw * 0.28, ch * 0.19, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2 gently rising golden sparkle motes
      if (this.h.getGraphicsQuality() !== 'low') {
        for (let s = 0; s < 2; s += 1) {
          const cycle = (elapsedSec * 1.15 + phaseSeed * 0.2 + s * 0.5) % 1;
          const sx =
            enemy.x + Math.sin(elapsedSec * 3.1 + s * 3.2 + phaseSeed) * (enemy.radius * 0.95);
          const sy = enemy.y + enemy.radius * 0.3 - cycle * (enemy.radius * 2.1);
          const alpha = Math.sin(cycle * Math.PI) * 0.9;
          if (alpha > 0.08) {
            const r = 3.2;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.moveTo(sx, sy - r);
            ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
            ctx.lineTo(sx + r, sy);
            ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
            ctx.lineTo(sx, sy + r);
            ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
            ctx.lineTo(sx - r, sy);
            ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }

    // Cozy biome micro-behavior visual: Clam Snapper closed shell shield arc
    if (!bossDef && enemy.defId === 'clam_snapper' && enemy.shellClosed) {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y - hop, enemy.radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(
        enemy.x + enemy.radius * 0.9,
        enemy.y - enemy.radius * 0.9 - hop,
        8.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛡️', enemy.x + enemy.radius * 0.9, enemy.y - enemy.radius * 0.9 - hop);
    }

    // Sleek HP bar underneath enemy (Boss HP is rendered prominently in the top HUD Boss Bar)
    if (!bossDef && (enemy.isElite || enemy.hp < enemy.maxHp)) {
      const barW = Math.max(enemy.isElite ? 48 : 36, enemy.radius * 2.15);
      const barH = enemy.isElite ? 8.5 : 7;
      const bx = enemy.x - barW / 2;
      const by = enemy.y + enemy.radius + 11;
      const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

      ctx.fillStyle = enemy.isElite ? '#facc15' : '#1b1416';
      this.h.fillRoundedRect(
        ctx,
        bx - (enemy.isElite ? 2.2 : 1.5),
        by - (enemy.isElite ? 2.2 : 1.5),
        barW + (enemy.isElite ? 4.4 : 3),
        barH + (enemy.isElite ? 4.4 : 3),
        3.5,
      );
      if (enemy.isElite) {
        ctx.fillStyle = '#1b1416';
        this.h.fillRoundedRect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 2.5);
      }
      ctx.fillStyle = enemy.isElite ? '#f59e0b' : '#dc2626';
      this.h.fillRoundedRect(ctx, bx, by, Math.max(2, barW * ratio), barH, 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '800 9px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = enemy.isElite ? '#fef08a' : '#ffffff';
      ctx.fillText(String(Math.ceil(enemy.hp)), enemy.x, by + barH + 2);
    }
    ctx.restore();
  }
}
