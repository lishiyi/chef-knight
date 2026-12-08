import {
  type BiomeBossDef,
  type BossSkillPattern,
  CORE_SPRITES,
  DUNGEON_DIFFICULTY_CONFIG,
  type EnemyDef,
} from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { drawCachedLinearBand, drawCachedRadialGradient, type GradientStop } from './gradientCache';
import type { CanvasRenderHelpers } from './RenderContext';

const CHARGE_LANE_RED_STOPS: readonly GradientStop[] = [
  [0, 'rgba(239, 68, 68, 0)'],
  [0.16, 'rgba(239, 68, 68, 0.85)'],
  [0.5, 'rgba(251, 146, 60, 1)'],
  [0.84, 'rgba(239, 68, 68, 0.85)'],
  [1, 'rgba(239, 68, 68, 0)'],
];
const CHARGE_LANE_FROST_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0)'],
  [0.14, 'rgba(244, 63, 94, 0.92)'],
  [0.5, 'rgba(255, 228, 230, 0.96)'],
  [0.86, 'rgba(244, 63, 94, 0.92)'],
  [1, 'rgba(225, 29, 72, 0)'],
];
const CHARGE_PROG_RED_STOPS: readonly GradientStop[] = [
  [0, 'rgba(251, 146, 60, 0.12)'],
  [0.82, 'rgba(239, 68, 68, 0.78)'],
  [1, 'rgba(254, 240, 138, 1)'],
];
const CHARGE_PROG_FROST_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.16)'],
  [0.8, 'rgba(225, 29, 72, 0.84)'],
  [1, 'rgba(254, 240, 138, 1)'],
];
const STAR_CROSS_ARM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(244, 63, 94, 0)'],
  [0.16, 'rgba(244, 63, 94, 0.85)'],
  [0.5, 'rgba(254, 240, 138, 1)'],
  [0.84, 'rgba(244, 63, 94, 0.85)'],
  [1, 'rgba(244, 63, 94, 0)'],
];
const BARRAGE_LANE_WARM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(239, 68, 68, 0)'],
  [0.18, 'rgba(249, 115, 22, 0.82)'],
  [0.5, 'rgba(254, 240, 138, 0.98)'],
  [0.82, 'rgba(249, 115, 22, 0.82)'],
  [1, 'rgba(239, 68, 68, 0)'],
];
const BARRAGE_LANE_VIOLET_STOPS: readonly GradientStop[] = [
  [0, 'rgba(168, 85, 247, 0)'],
  [0.18, 'rgba(192, 38, 211, 0.84)'],
  [0.5, 'rgba(254, 240, 138, 0.98)'],
  [0.82, 'rgba(192, 38, 211, 0.84)'],
  [1, 'rgba(168, 85, 247, 0)'],
];
const STAR_CROSS_SLASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(168, 85, 247, 0)'],
  [0.22, 'rgba(192, 132, 252, 0.85)'],
  [0.5, 'rgba(254, 249, 195, 0.98)'],
  [0.78, 'rgba(192, 132, 252, 0.85)'],
  [1, 'rgba(168, 85, 247, 0)'],
];
const HONEY_RING_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.92)'],
  [0.55, 'rgba(225, 29, 72, 0.9)'],
  [0.88, 'rgba(159, 18, 57, 0.85)'],
  [1, 'rgba(136, 19, 55, 0)'],
];
const BOSS_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(239, 68, 68, 0.85)'],
  [0.75, 'rgba(220, 38, 38, 0.9)'],
  [1, 'rgba(220, 38, 38, 0.04)'],
];
const BOSS_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(254, 240, 138, 0.95)'],
  [0.76, 'rgba(249, 115, 22, 0.9)'],
  [1, 'rgba(249, 115, 22, 0)'],
];
const SNAPPER_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0.85)'],
  [0.75, 'rgba(159, 18, 57, 0.9)'],
  [1, 'rgba(159, 18, 57, 0.06)'],
];
const SNAPPER_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(254, 240, 138, 0.95)'],
  [0.72, 'rgba(244, 63, 94, 0.92)'],
  [1, 'rgba(244, 63, 94, 0)'],
];

export interface BossBarrageTelegraphSpec {
  readonly angles: readonly number[];
  readonly laneLen: number;
  readonly laneHalfW: number;
  readonly paletteKey: 'boss_barrage_warm' | 'boss_barrage_violet';
  readonly stops: readonly GradientStop[];
  readonly chevronRgb: string;
}

/**
 * Computes exact directional barrage telegraph lanes matching BossPatternSystem
 * for projectile bosses that otherwise only showed a radial ground rune.
 */
export function getBossBarrageTelegraphSpec(
  pattern: BossSkillPattern,
  aimAngle: number,
  skillCount: number,
): BossBarrageTelegraphSpec | null {
  switch (pattern) {
    case 'spore_ring': {
      const angles: number[] = [];
      for (let k = 0; k < 6; k += 1) {
        angles.push(aimAngle + (k * Math.PI * 2) / 6);
      }
      return {
        angles,
        laneLen: 230,
        laneHalfW: 14,
        paletteKey: 'boss_barrage_warm',
        stops: BARRAGE_LANE_WARM_STOPS,
        chevronRgb: '254, 240, 138',
      };
    }
    case 'ink_fan': {
      const count = 3;
      const spread = 0.72;
      const half = spread * 0.5;
      const angles: number[] = [];
      for (let k = 0; k < count; k += 1) {
        angles.push(aimAngle - half + (k / (count - 1)) * spread);
      }
      return {
        angles,
        laneLen: 260,
        laneHalfW: 15,
        paletteKey: 'boss_barrage_violet',
        stops: BARRAGE_LANE_VIOLET_STOPS,
        chevronRgb: '233, 213, 255',
      };
    }
    case 'hybrid_volley': {
      if (skillCount % 2 === 1) return null;
      const angles: number[] = [];
      for (let k = 0; k < 5; k += 1) {
        angles.push(aimAngle + (k * Math.PI * 2) / 5);
      }
      return {
        angles,
        laneLen: 235,
        laneHalfW: 14,
        paletteKey: 'boss_barrage_warm',
        stops: BARRAGE_LANE_WARM_STOPS,
        chevronRgb: '254, 240, 138',
      };
    }
    case 'flame_breath': {
      const count = 5;
      const spread = 1.05;
      const half = spread * 0.5;
      const angles: number[] = [];
      for (let k = 0; k < count; k += 1) {
        angles.push(aimAngle - half + (k / (count - 1)) * spread);
      }
      return {
        angles,
        laneLen: 265,
        laneHalfW: 15,
        paletteKey: 'boss_barrage_warm',
        stops: BARRAGE_LANE_WARM_STOPS,
        chevronRgb: '254, 215, 170',
      };
    }
    default:
      return null;
  }
}

/**
 * Renders Boss skill telegraphs & executing celestial cross beams using cached gradient
 * sprites (zero per-frame CanvasGradient allocations).
 */
export function drawBossSkillTelegraph(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  bossDef: BiomeBossDef,
  elapsedSec: number,
  helpers: CanvasRenderHelpers,
): void {
  const isBossTelegraph = enemy.bossSkillPhase === 'telegraph';

  if (isBossTelegraph) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
    const bossTelegraphDur = Math.max(0.15, bossDef.telegraphSec ?? 0.8);
    const bossProg = Math.max(
      0,
      Math.min(1, 1 - (enemy.bossSkillTimerSec ?? 0) / bossTelegraphDur),
    );
    const isFrostBoss = bossDef.pattern === 'frost_charge';
    const isChargeTelegraph =
      bossDef.pattern === 'charge_slam' ||
      bossDef.pattern === 'frost_charge' ||
      (bossDef.pattern === 'hybrid_volley' && (enemy.bossSkillCount ?? 0) % 2 === 1);

    if (isChargeTelegraph) {
      const angle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
      const laneLen = 285;
      const laneHalfW = enemy.radius * 0.84;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(angle);

      const laneAlpha = 0.16 + bossProg * 0.25 + pulse * 0.05;
      drawCachedLinearBand(
        ctx,
        0,
        -laneHalfW,
        laneLen,
        laneHalfW * 2,
        'vertical',
        isFrostBoss ? 'boss_lane_frost' : 'boss_lane_red',
        isFrostBoss ? CHARGE_LANE_FROST_STOPS : CHARGE_LANE_RED_STOPS,
        laneAlpha,
      );

      const fillLen = Math.max(24, laneLen * (0.14 + bossProg * 0.86));
      drawCachedLinearBand(
        ctx,
        0,
        -laneHalfW * 0.78,
        fillLen,
        laneHalfW * 1.56,
        'horizontal',
        isFrostBoss ? 'boss_prog_frost' : 'boss_prog_red',
        isFrostBoss ? CHARGE_PROG_FROST_STOPS : CHARGE_PROG_RED_STOPS,
        0.34 + bossProg * 0.42,
      );

      const arrowImg = helpers.assets.getReady(CORE_SPRITES.telegraphChargeArrow);
      const arrowSz = Math.min(laneHalfW * 1.65, 68);
      const spacing = 78;
      const scroll = (elapsedSec * (175 + bossProg * 140)) % spacing;
      for (let ax = scroll + 14; ax < laneLen - 12; ax += spacing) {
        const edgeFade = Math.min(1, ax / 52, (laneLen - ax) / 56);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (0.58 + bossProg * 0.42) * edgeFade));
        if (arrowImg) {
          ctx.drawImage(arrowImg, ax - arrowSz / 2, -arrowSz / 2, arrowSz, arrowSz);
        } else {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(ax + 14, 0);
          ctx.lineTo(ax - 8, -14);
          ctx.lineTo(ax - 2, 0);
          ctx.lineTo(ax - 8, 14);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      if (arrowImg) {
        const tipSz = arrowSz * (1.06 + pulse * 0.08);
        ctx.globalAlpha = 0.86 + pulse * 0.14;
        ctx.drawImage(arrowImg, laneLen - tipSz * 0.65, -tipSz / 2, tipSz, tipSz);
      }
      ctx.restore();
    } else if (bossDef.pattern === 'star_cross_beam') {
      const crossBaseAngle = (enemy.bossSkillCount ?? 0) % 2 === 0 ? 0 : Math.PI / 4;
      const beamLen = 310;
      const beamHalfW = 26;
      const armAlpha = 0.18 + bossProg * 0.34 + pulse * 0.06;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      for (let k = 0; k < 4; k += 1) {
        ctx.save();
        ctx.rotate(crossBaseAngle + (k * Math.PI) / 2);
        drawCachedLinearBand(
          ctx,
          10,
          -beamHalfW,
          beamLen - 10,
          beamHalfW * 2,
          'vertical',
          'boss_star_cross_arm',
          STAR_CROSS_ARM_STOPS,
          armAlpha,
        );

        const progLen = Math.max(20, beamLen * (0.15 + bossProg * 0.85));
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.45 + bossProg * 0.5).toFixed(2)})`;
        ctx.lineWidth = 2.5 + bossProg * 2;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(progLen, 0);
        ctx.stroke();

        const sp = 74;
        const sc = (elapsedSec * (150 + bossProg * 120)) % sp;
        ctx.strokeStyle = `rgba(233, 213, 255, ${(0.45 + bossProg * 0.45).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        for (let ax = sc + 24; ax < beamLen - 14; ax += sp) {
          ctx.beginPath();
          ctx.moveTo(ax - 8, -10);
          ctx.lineTo(ax + 6, 0);
          ctx.lineTo(ax - 8, 10);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    } else if (bossDef.pattern === 'honey_barrage') {
      const warnR = enemy.radius * 2.2;
      const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
      const ringOffset = (enemy.bossSkillCount ?? 0) % 2 === 0 ? aimAngle : aimAngle + Math.PI / 6;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);

      drawCachedRadialGradient(
        ctx,
        0,
        0,
        warnR,
        'boss_honey_ring',
        HONEY_RING_STOPS,
        0.22 + bossProg * 0.28 + pulse * 0.05,
      );

      ctx.save();
      ctx.rotate(elapsedSec * 0.85);
      ctx.beginPath();
      for (let s = 0; s < 6; s += 1) {
        const ha = (s * Math.PI) / 3;
        const hx = Math.cos(ha) * warnR * 0.92;
        const hy = Math.sin(ha) * warnR * 0.92;
        if (s === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(136, 19, 55, ${(0.72 + bossProg * 0.25).toFixed(2)})`;
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = `rgba(244, 63, 94, ${(0.72 + bossProg * 0.28).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();

      for (let k = 0; k < 6; k += 1) {
        const a = ringOffset + (k * Math.PI) / 3;
        const r0 = enemy.radius * 1.1;
        const r1 = warnR * (1.1 + bossProg * 0.35);
        ctx.strokeStyle = `rgba(136, 19, 55, ${(0.65 + bossProg * 0.3).toFixed(2)})`;
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 228, 230, ${(0.7 + bossProg * 0.3).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r1, Math.sin(a) * r1, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r1, Math.sin(a) * r1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      const warnR = enemy.radius * 2.15;
      ctx.save();
      drawCachedRadialGradient(
        ctx,
        enemy.x,
        enemy.y,
        warnR,
        'boss_radial_wash',
        BOSS_WASH_STOPS,
        0.18 + bossProg * 0.28 + pulse * 0.05,
      );

      const chargeR = Math.max(enemy.radius * 0.4, warnR * (0.2 + bossProg * 0.78));
      drawCachedRadialGradient(
        ctx,
        enemy.x,
        enemy.y,
        chargeR,
        'boss_radial_core',
        BOSS_CORE_STOPS,
        0.2 + bossProg * 0.36,
      );

      const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
      const barrageSpec = getBossBarrageTelegraphSpec(
        bossDef.pattern,
        aimAngle,
        enemy.bossSkillCount ?? 0,
      );
      if (barrageSpec) {
        const startR = enemy.radius * 0.65;
        const laneAlpha = 0.16 + bossProg * 0.32 + pulse * 0.06;
        const progLen =
          startR + Math.max(16, (barrageSpec.laneLen - startR) * (0.15 + bossProg * 0.85));
        const sp = 66;
        const sc = (elapsedSec * (145 + bossProg * 115)) % sp;

        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        for (const angle of barrageSpec.angles) {
          ctx.save();
          ctx.rotate(angle);
          drawCachedLinearBand(
            ctx,
            startR,
            -barrageSpec.laneHalfW,
            barrageSpec.laneLen - startR,
            barrageSpec.laneHalfW * 2,
            'vertical',
            barrageSpec.paletteKey,
            barrageSpec.stops,
            laneAlpha,
          );

          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.45 + bossProg * 0.5).toFixed(2)})`;
          ctx.lineWidth = 2 + bossProg * 1.6;
          ctx.beginPath();
          ctx.moveTo(startR, 0);
          ctx.lineTo(progLen, 0);
          ctx.stroke();

          ctx.strokeStyle = `rgba(${barrageSpec.chevronRgb}, ${(0.45 + bossProg * 0.45).toFixed(2)})`;
          ctx.lineWidth = 2;
          for (let ax = startR + sc + 14; ax < barrageSpec.laneLen - 10; ax += sp) {
            ctx.beginPath();
            ctx.moveTo(ax - 6, -7);
            ctx.lineTo(ax + 5, 0);
            ctx.lineTo(ax - 6, 7);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      const runeUrl = isFrostBoss
        ? CORE_SPRITES.telegraphFrostRune
        : CORE_SPRITES.telegraphDangerRune;
      const runeImg = helpers.assets.getReady(runeUrl);
      if (runeImg) {
        const sz = warnR * (2.22 + pulse * 0.06);
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(elapsedSec * (0.95 + bossProg * 1.4));
        ctx.globalAlpha = Math.min(1, 0.74 + bossProg * 0.26);
        ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
      ctx.restore();
    }
  } else if (enemy.bossSkillPhase === 'executing' && bossDef.pattern === 'star_cross_beam') {
    const crossFade = Math.max(0, Math.min(1, (enemy.bossSkillTimerSec ?? 0) / 0.48));
    const firedIdx = Math.max(0, (enemy.bossSkillCount ?? 1) - 1);
    const crossBaseAngle = firedIdx % 2 === 0 ? 0 : Math.PI / 4;
    const beamLen = 310;
    const beamHalfW = 26 * (0.55 + crossFade * 0.55);
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    for (let k = 0; k < 4; k += 1) {
      ctx.save();
      ctx.rotate(crossBaseAngle + (k * Math.PI) / 2);
      drawCachedLinearBand(
        ctx,
        0,
        -beamHalfW,
        beamLen,
        beamHalfW * 2,
        'vertical',
        'boss_star_cross_slash',
        STAR_CROSS_SLASH_STOPS,
        crossFade,
      );
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Renders non-boss enemy attack telegraphs (Biome 3 Carnivorous Snapper bite zone
 * and charger ground danger runes) using cached radial gradient sprites.
 */
export function drawEnemyChargeTelegraph(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  def: EnemyDef | undefined,
  elapsedSec: number,
  helpers: CanvasRenderHelpers,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 24);
  if (enemy.isElite && !enemy.isBoss && enemy.eliteAttackMode) {
    const angle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
    if (enemy.eliteAttackMode === 'lunge') {
      const telegraphDur = Math.max(0.15, DUNGEON_DIFFICULTY_CONFIG.spicy.eliteLungeTelegraphSec);
      const prog = Math.max(0, Math.min(1, 1 - (enemy.eliteAttackTimerSec ?? 0) / telegraphDur));
      const laneLen = 190;
      const laneHalfW = enemy.radius * 0.92;

      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(angle);

      drawCachedLinearBand(
        ctx,
        0,
        -laneHalfW,
        laneLen,
        laneHalfW * 2,
        'vertical',
        'boss_lane_red',
        CHARGE_LANE_RED_STOPS,
        0.22 + prog * 0.32 + pulse * 0.06,
      );

      const fillLen = Math.max(20, laneLen * (0.14 + prog * 0.86));
      drawCachedLinearBand(
        ctx,
        0,
        -laneHalfW * 0.76,
        fillLen,
        laneHalfW * 1.52,
        'horizontal',
        'boss_prog_red',
        CHARGE_PROG_RED_STOPS,
        0.38 + prog * 0.44,
      );

      ctx.strokeStyle = `rgba(254, 240, 138, ${(0.55 + prog * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(0, -laneHalfW);
      ctx.lineTo(laneLen, -laneHalfW);
      ctx.moveTo(0, laneHalfW);
      ctx.lineTo(laneLen, laneHalfW);
      ctx.stroke();
      ctx.setLineDash([]);

      const arrowImg = helpers.assets.getReady(CORE_SPRITES.telegraphChargeArrow);
      const arrowSz = Math.min(laneHalfW * 1.5, 52);
      const spacing = 64;
      const scroll = (elapsedSec * (165 + prog * 130)) % spacing;
      for (let ax = scroll + 12; ax < laneLen - 10; ax += spacing) {
        const edgeFade = Math.min(1, ax / 40, (laneLen - ax) / 44);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (0.62 + prog * 0.38) * edgeFade));
        if (arrowImg) {
          ctx.drawImage(arrowImg, ax - arrowSz / 2, -arrowSz / 2, arrowSz, arrowSz);
        } else {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(ax + 12, 0);
          ctx.lineTo(ax - 7, -11);
          ctx.lineTo(ax - 2, 0);
          ctx.lineTo(ax - 7, 11);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Golden Elite ranged shot telegraph: warning ring + glowing aim line
    const telegraphDur = Math.max(0.15, DUNGEON_DIFFICULTY_CONFIG.spicy.eliteShotTelegraphSec);
    const prog = Math.max(0, Math.min(1, 1 - (enemy.eliteAttackTimerSec ?? 0) / telegraphDur));
    const warnR = enemy.radius * 1.95;

    drawCachedRadialGradient(
      ctx,
      enemy.x,
      enemy.y,
      warnR,
      'boss_radial_wash',
      BOSS_WASH_STOPS,
      0.2 + prog * 0.3 + pulse * 0.05,
    );

    const glow = helpers.getGlowSprite('249,115,22');
    if (glow) {
      const gr = warnR * (1.1 + pulse * 0.08);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 + prog * 0.34;
      ctx.drawImage(glow, enemy.x - gr, enemy.y - gr, gr * 2, gr * 2);
      ctx.restore();
    }

    const ringR = warnR * (1.08 - prog * 0.22);
    ctx.save();
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(239, 68, 68, ${(0.72 + prog * 0.26).toFixed(2)})`;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.62 + prog * 0.36).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    const startR = enemy.radius * 0.6;
    const aimLen = 220;
    const progLen = startR + Math.max(16, (aimLen - startR) * (0.18 + prog * 0.82));
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(angle);
    drawCachedLinearBand(
      ctx,
      startR,
      -10,
      aimLen - startR,
      20,
      'vertical',
      'boss_barrage_warm',
      BARRAGE_LANE_WARM_STOPS,
      0.24 + prog * 0.38 + pulse * 0.06,
    );
    ctx.strokeStyle = `rgba(254, 240, 138, ${(0.58 + prog * 0.42).toFixed(2)})`;
    ctx.lineWidth = 2.2 + prog * 1.4;
    ctx.beginPath();
    ctx.moveTo(startR, 0);
    ctx.lineTo(progLen, 0);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(progLen, 0, 4 + pulse * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (def?.aiType === 'snapper') {
    const snapR = def.aiParams?.['snapRange'] ?? 84;
    const telegraphDur = Math.max(0.15, def.aiParams?.['telegraphSec'] ?? 0.85);
    const prog = Math.max(0, Math.min(1, 1 - enemy.aiTimerSec / telegraphDur));

    drawCachedRadialGradient(
      ctx,
      enemy.x,
      enemy.y,
      snapR,
      'snapper_bite_wash',
      SNAPPER_WASH_STOPS,
      0.24 + prog * 0.34 + pulse * 0.06,
    );

    const chargeR = Math.max(enemy.radius * 0.45, snapR * (0.2 + prog * 0.78));
    drawCachedRadialGradient(
      ctx,
      enemy.x,
      enemy.y,
      chargeR,
      'snapper_bite_core',
      SNAPPER_CORE_STOPS,
      0.26 + prog * 0.42,
    );

    const glow = helpers.getGlowSprite('244,63,94');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.34 + prog * 0.36 + pulse * 0.1;
      ctx.drawImage(glow, enemy.x - snapR * 1.15, enemy.y - snapR * 1.15, snapR * 2.3, snapR * 2.3);
      ctx.restore();
    }

    const biteDecal = helpers.assets.getReady(CORE_SPRITES.telegraphSnapperBite);
    if (biteDecal) {
      const tighten = 1.06 - prog * 0.08 + pulse * 0.03;
      const sz = snapR * 2.18 * tighten;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(elapsedSec * (0.75 + prog * 1.65));
      ctx.globalAlpha = Math.min(1, 0.76 + prog * 0.24);
      ctx.drawImage(biteDecal, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  } else {
    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    const warnR = enemy.radius + 14;
    if (runeImg) {
      const sz = warnR * (2.2 + pulse * 0.08);
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(elapsedSec * 1.8);
      ctx.globalAlpha = 0.8 + pulse * 0.2;
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, warnR, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
}
