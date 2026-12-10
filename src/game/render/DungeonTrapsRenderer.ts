import { CORE_SPRITES } from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import { getSewerWaveSegment } from '@/game/systems/TrapSystem';
import type { AssetManager } from './AssetManager';
import {
  drawCachedEllipticalGradient,
  drawCachedLinearBand,
  drawCachedRadialGradient,
  type GradientStop,
} from './gradientCache';

const SEWER_TELEGRAPH_LANE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(220, 38, 38, 0)'],
  [0.16, 'rgba(239, 68, 68, 0.88)'],
  [0.5, 'rgba(255, 228, 230, 0.95)'],
  [0.84, 'rgba(239, 68, 68, 0.88)'],
  [1, 'rgba(220, 38, 38, 0)'],
];
const SEWER_MOUTH_SURGE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 241, 242, 0.95)'],
  [0.5, 'rgba(244, 63, 94, 0.72)'],
  [1, 'rgba(225, 29, 72, 0)'],
];
const SEWER_ACTIVE_LANE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(13, 148, 136, 0.25)'],
  [0.18, 'rgba(15, 118, 110, 0.78)'],
  [0.5, 'rgba(45, 212, 191, 0.88)'],
  [0.82, 'rgba(15, 118, 110, 0.78)'],
  [1, 'rgba(13, 148, 136, 0.25)'],
];
const VENOM_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0.84)'],
  [0.72, 'rgba(190, 18, 60, 0.9)'],
  [1, 'rgba(136, 19, 55, 0.06)'],
];
const VENOM_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.95)'],
  [0.68, 'rgba(244, 63, 94, 0.9)'],
  [1, 'rgba(225, 29, 72, 0)'],
];
const VENOM_BURST_STOPS: readonly GradientStop[] = [
  [0, 'rgba(217, 249, 157, 0.95)'],
  [0.45, 'rgba(132, 204, 22, 0.88)'],
  [0.8, 'rgba(192, 38, 211, 0.76)'],
  [1, 'rgba(134, 25, 143, 0)'],
];
const ROCK_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0.85)'],
  [0.75, 'rgba(159, 18, 57, 0.9)'],
  [1, 'rgba(159, 18, 57, 0.06)'],
];
const ROCK_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.92)'],
  [0.78, 'rgba(244, 63, 94, 0.92)'],
  [1, 'rgba(244, 63, 94, 0)'],
];
const ROCK_BEAM_STOPS: readonly GradientStop[] = [
  [0, 'rgba(244, 63, 94, 0)'],
  [0.55, 'rgba(244, 63, 94, 0.65)'],
  [1, 'rgba(255, 228, 230, 1)'],
];
const LAVA_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0.88)'],
  [0.65, 'rgba(185, 28, 28, 0.92)'],
  [1, 'rgba(136, 19, 55, 0.08)'],
];
const LAVA_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 241, 242, 1)'],
  [0.7, 'rgba(244, 63, 94, 0.88)'],
  [1, 'rgba(225, 29, 72, 0)'],
];
const LAVA_FALLBACK_STOPS: readonly GradientStop[] = [
  [0, '#fef08a'],
  [0.5, '#f97316'],
  [1, '#dc2626'],
];
const ICE_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.9)'],
  [0.64, 'rgba(225, 29, 72, 0.88)'],
  [1, 'rgba(159, 18, 57, 0.06)'],
];
const ICE_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 255, 255, 1)'],
  [0.72, 'rgba(244, 63, 94, 0.86)'],
  [1, 'rgba(244, 63, 94, 0)'],
];
const WAX_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.92)'],
  [0.64, 'rgba(225, 29, 72, 0.92)'],
  [1, 'rgba(136, 19, 55, 0.08)'],
];
const WAX_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 241, 242, 1)'],
  [0.72, 'rgba(244, 63, 94, 0.9)'],
  [1, 'rgba(190, 18, 60, 0)'],
];
const WAX_PUDDLE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(254, 240, 138, 0.88)'],
  [0.55, 'rgba(245, 158, 11, 0.84)'],
  [1, 'rgba(217, 119, 6, 0.76)'],
];
const STARFALL_WASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 228, 230, 0.92)'],
  [0.65, 'rgba(225, 29, 72, 0.92)'],
  [1, 'rgba(136, 19, 55, 0.08)'],
];
const STARFALL_CORE_STOPS: readonly GradientStop[] = [
  [0, 'rgba(255, 255, 255, 1)'],
  [0.7, 'rgba(244, 63, 94, 0.88)'],
  [1, 'rgba(225, 29, 72, 0)'],
];
const STARFALL_RAY_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0)'],
  [0.55, 'rgba(244, 63, 94, 0.72)'],
  [1, 'rgba(255, 241, 242, 1)'],
];
const STARFALL_SKY_STOPS: readonly GradientStop[] = [
  [0, 'rgba(168, 85, 247, 0)'],
  [0.25, 'rgba(192, 132, 252, 0.75)'],
  [0.5, 'rgba(254, 249, 195, 0.95)'],
  [0.75, 'rgba(192, 132, 252, 0.75)'],
  [1, 'rgba(168, 85, 247, 0)'],
];

const SPIKE_INK_STROKE = '#1b1416';
const SPIKE_FILL_BASE = '#f43f5e';
const SPIKE_FILL_HOT = '#fb7185';
const SPIKE_FILL_PEAK = '#fde047';
const SPIKE_CORE_WARM = '#fef08a';
const SPIKE_CORE_WHITE = '#ffffff';

const WAVE_FIN_INK_STROKE = '#0f4c5c';
const WAVE_FIN_FILL_BASE = '#2dd4bf';
const WAVE_FIN_FILL_BRIGHT = '#5eead4';
const WAVE_FIN_FOAM = '#f0fdfa';
const WAVE_FIN_BUBBLE_CYAN = '#99f6e4';
const WAVE_FIN_BUBBLE_WHITE = '#ffffff';

export interface TrapRenderHelpers {
  readonly assets: AssetManager;
  readonly getGlowSprite: (rgb: string) => HTMLCanvasElement | null;
}

/** Ground-pass dungeon environmental hazard rendering (drawn beneath entities). */
export function drawDungeonTraps(
  ctx: CanvasRenderingContext2D,
  traps: readonly ActiveTrapEntity[],
  elapsedSec: number,
  helpers: TrapRenderHelpers,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 12);
  for (const trap of traps) {
    if (trap.mechanic === 'sewer_stream') {
      drawSewerStreamTrap(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'active' && trap.pendingBurst && !trap.waveBurstFired) {
        drawSewerWaveFlankTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'venom_bulb') {
      drawVenomBulbGround(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'falling_rock') {
      drawFallingRockTrap(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'lava_geyser') {
      drawLavaGeyserGround(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'ice_spike_zone') {
      drawIceSpikeGround(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'boiling_wax_drop') {
      drawBoilingWaxGround(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    } else if (trap.mechanic === 'starfall_beam') {
      drawStarfallBeamGround(ctx, trap, elapsedSec, pulse, helpers);
      if (trap.phase === 'telegraph' && trap.pendingBurst) {
        drawFixedTrapBurstTelegraph(ctx, trap);
      }
    }
  }
}

/**
 * WYSIWYG cel-shaded rim nozzles & short concave energy spikes welded to the outer edge
 * (r = trap.radius) of fixed hub traps. Zero per-frame allocations (pure Canvas 2D paths).
 */
function drawFixedTrapBurstTelegraph(ctx: CanvasRenderingContext2D, trap: ActiveTrapEntity): void {
  const angles = trap.pendingBurstAngles;
  if (trap.pendingBurst !== true || !angles || angles.length === 0) return;

  const r = Math.max(12, trap.radius);
  const p = 1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));
  const tightenT = trap.phaseTimerSec <= 0.15 ? 1 - Math.max(0, trap.phaseTimerSec) / 0.15 : 0;

  // Stage 1 (p: 0 -> 0.55): soft nozzle nub swelling on the outer ring rim.
  // Stage 2 (p: 0.55 -> 1.0): smoothly stretches into a concave 48–52px flame/energy tooth.
  const isStage2 = p > 0.55;
  const t1 = Math.min(1, p / 0.55);
  const ease1 = 1 - (1 - t1) * (1 - t1);
  const t2 = isStage2 ? Math.min(1, (p - 0.55) / 0.45) : 0;
  const ease2 = t2 * t2 * (3 - 2 * t2);

  const spikeLen = isStage2 ? 12 + ease2 * 38 + tightenT * 2 : 3 + ease1 * 9;
  const rawHalfBaseW = isStage2 ? (12 + ease2 * 3.5) * (1 - tightenT * 0.16) : 7 + ease1 * 5;
  const halfArc = Math.min(0.42, rawHalfBaseW / r);
  const bx = r * Math.cos(halfArc);
  const by = r * Math.sin(halfArc);

  const bodyAlpha = isStage2 ? 0.94 + tightenT * 0.06 : 0.28 + ease1 * 0.66;
  const bodyFill = tightenT > 0.55 ? SPIKE_FILL_PEAK : p > 0.72 ? SPIKE_FILL_HOT : SPIKE_FILL_BASE;
  const coreFill = tightenT > 0.3 ? SPIKE_CORE_WHITE : SPIKE_CORE_WARM;
  const waistRatio = isStage2 ? 0.44 - tightenT * 0.13 : 0.78;
  const ctrlX = r + spikeLen * (isStage2 ? 0.34 : 0.58);
  const ctrlY = by * waistRatio;
  const tipX = r + spikeLen;

  const coreHalfArc = halfArc * (isStage2 ? 0.52 - tightenT * 0.08 : 0.5);
  const coreBx = (r + 1.5) * Math.cos(coreHalfArc);
  const coreBy = (r + 1.5) * Math.sin(coreHalfArc);
  const coreTipX = r + Math.max(2, spikeLen * (isStage2 ? 0.74 + tightenT * 0.14 : 0.62));
  const coreCtrlX = r + spikeLen * (isStage2 ? 0.28 : 0.45);
  const coreCtrlY = coreBy * (isStage2 ? 0.38 - tightenT * 0.1 : 0.68);

  ctx.save();
  ctx.translate(trap.x, trap.y);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < angles.length; i += 1) {
    const ang = angles[i]!;
    ctx.save();
    ctx.rotate(ang);

    // Outer cel-shaded nozzle/spike welded flush along arc r = trap.radius
    ctx.globalAlpha = bodyAlpha;
    ctx.beginPath();
    ctx.moveTo(bx, -by);
    ctx.quadraticCurveTo(ctrlX, -ctrlY, tipX, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    ctx.arc(0, 0, r, halfArc, -halfArc, true);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = SPIKE_INK_STROKE;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Inner bright warm-yellow / white energy core
    ctx.globalAlpha = isStage2 ? 0.85 + tightenT * 0.15 : 0.38 + ease1 * 0.44;
    ctx.beginPath();
    ctx.moveTo(coreBx, -coreBy);
    ctx.quadraticCurveTo(coreCtrlX, -coreCtrlY, coreTipX, 0);
    ctx.quadraticCurveTo(coreCtrlX, coreCtrlY, coreBx, coreBy);
    ctx.closePath();
    ctx.fillStyle = coreFill;
    ctx.fill();

    // Subtle crisp core spine highlight during stage 2 extension
    if (isStage2) {
      ctx.globalAlpha = 0.72 + tightenT * 0.28;
      ctx.strokeStyle = SPIKE_CORE_WHITE;
      ctx.lineWidth = 1.3 + tightenT * 0.6;
      ctx.beginPath();
      ctx.moveTo(r + 3, 0);
      ctx.lineTo(r + spikeLen * (0.64 + tightenT * 0.18), 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * WYSIWYG hand-drawn water splash fins & base foam bubbles growing on the moving flanks
 * of B2 sewer_stream during waveProgress in [0.24, 0.50). Zero per-frame allocations.
 */
function drawSewerWaveFlankTelegraph(ctx: CanvasRenderingContext2D, trap: ActiveTrapEntity): void {
  const angles = trap.pendingBurstAngles;
  if (trap.pendingBurst !== true || trap.waveBurstFired || !angles || angles.length === 0) return;

  const { segStart, segEnd, waveHeadDist, waveLength } = getSewerWaveSegment(trap);
  const totalTravel = trap.length + waveLength;
  if (totalTravel <= 0) return;
  const waveProgress = waveHeadDist / totalTravel;
  if (waveProgress < 0.24 || waveProgress >= 0.5) return;

  const segLen = Math.max(0, segEnd - segStart);
  if (segLen <= 1) return;

  const t = Math.max(0, Math.min(1, (waveProgress - 0.24) / 0.26));
  const easeT = t * t * (3 - 2 * t);
  const flowAngle = Math.atan2(trap.dirY, trap.dirX);
  const halfW = trap.halfWidth;
  const anchorX = segEnd - Math.min(16, segLen * 0.26);

  const finLen = 16 + easeT * 30;
  const finHalfW = 7.5 + easeT * 5.5;
  const finFill = t > 0.68 ? WAVE_FIN_FILL_BRIGHT : WAVE_FIN_FILL_BASE;
  const finAlpha = 0.72 + easeT * 0.26;
  const bubbleR1 = 2.2 + easeT * 2.2;
  const bubbleR2 = 1.6 + easeT * 1.8;

  ctx.save();
  ctx.translate(trap.x, trap.y);
  ctx.rotate(flowAngle);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < angles.length; i += 1) {
    const rawDiff = angles[i]! - flowAngle;
    const relAngle = Math.atan2(Math.sin(rawDiff), Math.cos(rawDiff));
    const side = relAngle < -0.01 ? -1 : relAngle > 0.01 ? 1 : 0;
    const anchorY = side * halfW * 0.86;
    const curl = -side * (2.4 + easeT * 3.4);

    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.rotate(relAngle);

    // Hand-drawn curved water-fin / splash horn pointing strictly along pendingBurstAngles[i]
    ctx.globalAlpha = finAlpha;
    ctx.beginPath();
    ctx.moveTo(0, -finHalfW);
    ctx.quadraticCurveTo(finLen * 0.42, -finHalfW * 0.56 + curl, finLen, 0);
    ctx.quadraticCurveTo(finLen * 0.44, finHalfW * 0.42 + curl * 0.55, 0, finHalfW);
    ctx.quadraticCurveTo(-3.5, 0, 0, -finHalfW);
    ctx.closePath();
    ctx.fillStyle = finFill;
    ctx.fill();
    ctx.strokeStyle = WAVE_FIN_INK_STROKE;
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // Bright white seafoam core highlight along the fin center
    const coreLen = finLen * (0.68 + easeT * 0.16);
    const coreHalfW = finHalfW * 0.44;
    ctx.globalAlpha = 0.76 + easeT * 0.24;
    ctx.beginPath();
    ctx.moveTo(2.5, -coreHalfW);
    ctx.quadraticCurveTo(coreLen * 0.46, -coreHalfW * 0.35 + curl * 0.65, coreLen, 0);
    ctx.quadraticCurveTo(coreLen * 0.46, coreHalfW * 0.35 + curl * 0.4, 2.5, coreHalfW);
    ctx.closePath();
    ctx.fillStyle = WAVE_FIN_FOAM;
    ctx.fill();

    // 2 small bright cyan / pure white foam bubbles swelling near the fin root
    const b1x = 4 + easeT * 5;
    const b1y = -side * (finHalfW * 0.78 + 2.4);
    ctx.globalAlpha = 0.84 + easeT * 0.16;
    ctx.beginPath();
    ctx.arc(b1x, b1y, bubbleR1, 0, Math.PI * 2);
    ctx.fillStyle = WAVE_FIN_BUBBLE_CYAN;
    ctx.fill();
    ctx.strokeStyle = WAVE_FIN_INK_STROKE;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const b2x = 10 + easeT * 8;
    const b2y = side * (finHalfW * 0.42 + 1.6);
    ctx.beginPath();
    ctx.arc(b2x, b2y, bubbleR2, 0, Math.PI * 2);
    ctx.fillStyle = WAVE_FIN_BUBBLE_WHITE;
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

/** Foreground pass drawn ABOVE player skills, lightning, and enemies so falling/erupting hazards always read clearly. */
export function drawDungeonOverheadTraps(
  ctx: CanvasRenderingContext2D,
  traps: readonly ActiveTrapEntity[],
  elapsedSec: number,
  helpers: TrapRenderHelpers,
): void {
  if (traps.length === 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 16);
  for (const trap of traps) {
    if (trap.phase === 'cooldown') continue;
    if (trap.mechanic === 'venom_bulb') {
      drawVenomBulbOverhead(ctx, trap, elapsedSec, pulse);
    } else if (trap.mechanic === 'falling_rock') {
      drawFallingRockTrapOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'lava_geyser') {
      drawLavaGeyserOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'ice_spike_zone') {
      drawIceSpikeOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'boiling_wax_drop') {
      drawBoilingWaxOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'starfall_beam') {
      drawStarfallBeamOverhead(ctx, trap, elapsedSec, pulse, helpers);
    }
  }
}

/** Biome 2: Hand-painted mossy cast-iron sewer sluice pipe spraying a jade-seafoam rushing torrent. */
function drawSewerStreamTrap(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const angle = Math.atan2(trap.dirY, trap.dirX);
  const halfW = trap.halfWidth;
  const len = trap.length;
  const pipeImg = helpers.assets.getReady(CORE_SPRITES.trapSewerPipe);
  const waveImg = helpers.assets.getReady(CORE_SPRITES.trapSewerWave);

  ctx.save();
  ctx.translate(trap.x, trap.y);
  ctx.rotate(angle);

  // 1) Diegetic jade-seafoam ripple telegraph (matching floor_seafood.webp mossy emerald water)
  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Soft feathered translucent jade-aqua mist lane (cached gradient band)
    const baseAlpha = 0.1 + progress * 0.16 + pulse * 0.04;
    drawCachedLinearBand(
      ctx,
      10,
      -halfW,
      Math.max(0, len - 10),
      halfW * 2,
      'vertical',
      'sewer_tel_lane',
      SEWER_TELEGRAPH_LANE_STOPS,
      baseAlpha * 1.15,
    );

    // Faint hand-painted wave ghost preview fading in as pressure builds
    if (waveImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(12, -halfW * 0.92, Math.max(0, len - 12), halfW * 1.84);
      ctx.clip();
      ctx.globalAlpha = 0.12 + progress * 0.22;
      const tileH = halfW * 1.95;
      const tileW = Math.round(tileH * (512 / 195));
      const scroll = (elapsedSec * (170 + progress * 140)) % tileW;
      for (let tx = -tileW + scroll; tx < len + tileW; tx += tileW) {
        ctx.drawImage(waveImg, tx, -tileH / 2, tileW, tileH);
      }
      ctx.restore();
    }

    // Gliding seafoam wave-crest chevrons indicating exact rush direction
    const spacing = 88;
    const scroll = (elapsedSec * (160 + progress * 130)) % spacing;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let wx = scroll; wx < len - 18; wx += spacing) {
      const edgeFade = Math.min(1, wx / 70, (len - wx) / 90);
      ctx.strokeStyle = `rgba(255, 228, 230, ${((0.42 + progress * 0.48) * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(wx - 12, -halfW * 0.56);
      ctx.quadraticCurveTo(wx + 13, 0, wx - 12, halfW * 0.56);
      ctx.stroke();
    }

    // Building seafoam pressure surge right at the cast-iron spout mouth
    const surgeLen = 28 + progress * 56;
    drawCachedEllipticalGradient(
      ctx,
      22 + surgeLen * 0.35,
      0,
      surgeLen * 0.72,
      halfW * (0.48 + progress * 0.42),
      'sewer_mouth_surge',
      SEWER_MOUTH_SURGE_STOPS,
      0.72 + progress * 0.26,
    );
  } else if (trap.phase === 'active') {
    const { segStart, segEnd, waveHeadDist } = getSewerWaveSegment(trap);
    const segLen = Math.max(0, segEnd - segStart);

    // Subtle channel trajectory guide along the full pipe track
    drawCachedLinearBand(
      ctx,
      10,
      -halfW * 0.72,
      Math.max(0, len - 10),
      halfW * 1.44,
      'vertical',
      'sewer_active_lane',
      SEWER_ACTIVE_LANE_STOPS,
      0.14,
    );
    ctx.save();
    ctx.strokeStyle = 'rgba(153, 246, 228, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(12, -halfW * 0.84);
    ctx.lineTo(len - 6, -halfW * 0.84);
    ctx.moveTo(12, halfW * 0.84);
    ctx.lineTo(len - 6, halfW * 0.84);
    ctx.stroke();
    ctx.restore();

    // Rolling surge wave segment [segStart, segEnd]
    if (segLen > 1) {
      drawCachedLinearBand(
        ctx,
        segStart,
        -halfW * 0.94,
        segLen,
        halfW * 1.88,
        'vertical',
        'sewer_active_lane',
        SEWER_ACTIVE_LANE_STOPS,
        0.96,
      );

      const capR = Math.min(halfW * 0.82, segLen * 0.45);
      if (waveImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(segStart, -halfW * 1.06, segLen, halfW * 2.12, capR);
        ctx.clip();
        const tileH = halfW * 2.12;
        const tileW = Math.round(tileH * (512 / 195));
        const scroll = (elapsedSec * 420) % tileW;
        ctx.globalAlpha = 0.96;
        for (let tx = segStart - tileW + scroll; tx < segEnd + tileW; tx += tileW) {
          ctx.drawImage(waveImg, tx, -tileH / 2, tileW, tileH);
        }
        ctx.restore();
      } else {
        // Fallback seafoam streaks clipped strictly within [segStart, segEnd]
        ctx.strokeStyle = 'rgba(240, 253, 250, 0.88)';
        ctx.lineCap = 'round';
        for (let lane = -2; lane <= 2; lane += 1) {
          const ly = (lane / 2.6) * (halfW - 8);
          ctx.lineWidth = lane === 0 ? 4 : 2.4;
          const x0 = segStart + 8;
          const x1 = segEnd - 8;
          if (x1 > x0) {
            ctx.beginPath();
            ctx.moveTo(x0, ly + Math.sin(elapsedSec * 10 + lane) * 2.5);
            ctx.lineTo(x1, ly + Math.cos(elapsedSec * 10 + lane) * 2.5);
            ctx.stroke();
          }
        }
      }

      // Crisp aqua-white wave body rim outline
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(segStart, -halfW * 0.92, segLen, halfW * 1.84, capR);
      ctx.strokeStyle = 'rgba(204, 251, 241, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();

      // Prominent white foam crest & spray droplets on the advancing wave head
      if (waveHeadDist <= len + 10) {
        const crestX = segEnd;
        const crestGlow = helpers.getGlowSprite('153,246,228');
        if (crestGlow) {
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.drawImage(crestGlow, crestX - halfW * 0.85, -halfW * 1.15, halfW * 1.7, halfW * 2.3);
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(crestX - Math.min(18, segLen * 0.35), -halfW * 0.86);
        ctx.quadraticCurveTo(crestX + 10, 0, crestX - Math.min(18, segLen * 0.35), halfW * 0.86);
        ctx.stroke();

        ctx.fillStyle = 'rgba(240, 253, 250, 0.94)';
        for (let d = 0; d < 6; d += 1) {
          const dt = (elapsedSec * 5.2 + d * 0.17) % 1;
          const dx = crestX - 4 + Math.sin(dt * Math.PI) * 14 - dt * 10;
          const dy = ((d - 2.5) / 2.6) * halfW * 0.88 + Math.sin(elapsedSec * 14 + d * 2.1) * 3;
          ctx.beginPath();
          ctx.arc(dx, dy, 2.6 + (1 - dt) * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // 2) Hand-painted mossy cast-iron sewer sluice pipe mounted on the arena wall
  if (pipeImg) {
    ctx.save();
    // Keep the top bronze turn-valve upright when spraying leftward (angle ≈ ±π)
    if (Math.cos(angle) < -0.25) {
      ctx.scale(1, -1);
    }
    const drawH = Math.max(58, halfW * 1.95);
    const drawW = Math.round(drawH * (256 / 173));
    const jitter = trap.phase === 'active' ? Math.sin(elapsedSec * 44) * 1.4 : 0;

    // Subtle glowing aqua pressure halo over the pipe spout during telegraph/active
    if (trap.phase === 'telegraph' || trap.phase === 'active') {
      const glow = helpers.getGlowSprite('45,212,191');
      if (glow) {
        ctx.save();
        ctx.globalAlpha = trap.phase === 'active' ? 0.55 : 0.25 + pulse * 0.25;
        ctx.drawImage(glow, -8, -drawH * 0.52, drawH * 1.04, drawH * 1.04);
        ctx.restore();
      }
    }

    ctx.drawImage(pipeImg, -drawW * 0.68 + jitter, -drawH * 0.54, drawW, drawH);
    ctx.restore();
  } else {
    // Lightweight fallback while WebP finishes loading
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-22, -halfW * 0.78, 30, halfW * 1.56, 7);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Biome 3 Ground Pass: hand-drawn jungle venom bulb (idle), crimson charge ring + swelling bulb (telegraph), and emerald/magenta split-recoil burst (active). */
function drawVenomBulbGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  const bulbImg = helpers.assets.getReady(CORE_SPRITES.trapVenomBulb);
  const spriteSize = Math.min(84, Math.max(60, r * 1.18));
  ctx.save();

  if (trap.phase === 'cooldown') {
    // Dormant jungle venom bulb with gentle ±4% breathing scale
    const breathe = 1 + Math.sin(elapsedSec * 3.0 + trap.x * 0.05) * 0.04;
    const idleGlow = helpers.getGlowSprite('132,204,22');
    if (idleGlow) {
      ctx.save();
      ctx.globalAlpha = 0.24 + 0.08 * Math.sin(elapsedSec * 3.0 + trap.y * 0.04);
      ctx.drawImage(idleGlow, trap.x - r * 0.65, trap.y - r * 0.65, r * 1.3, r * 1.3);
      ctx.restore();
    }

    if (bulbImg) {
      // Soft grounded shadow beneath the rosette leaves
      ctx.beginPath();
      ctx.ellipse(
        trap.x,
        trap.y + spriteSize * 0.22,
        spriteSize * 0.42 * breathe,
        spriteSize * 0.2 * breathe,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(10, 22, 12, 0.44)';
      ctx.fill();

      ctx.save();
      ctx.translate(trap.x, trap.y - 4);
      ctx.scale(breathe, breathe);
      ctx.drawImage(bulbImg, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
      ctx.restore();
    } else {
      // Fallback vector bulb while WebP finishes loading
      ctx.beginPath();
      ctx.ellipse(trap.x, trap.y + 5, 22 * breathe, 14 * breathe, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#14532d';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3f6212';
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.ellipse(
          trap.x + Math.cos(a) * 14,
          trap.y + 2 + Math.sin(a) * 9,
          8,
          4.5,
          a,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(trap.x, trap.y - 2, 13 * breathe, 0, Math.PI * 2);
      ctx.fillStyle = '#65a30d';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(trap.x - 3, trap.y - 5, 4.2 * breathe, 0, Math.PI * 2);
      ctx.fillStyle = '#d946ef';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(trap.x + 4, trap.y - 2, 2.6 * breathe, 0, Math.PI * 2);
      ctx.fillStyle = '#bef264';
      ctx.fill();
    }
  } else if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Crimson ground danger wash matching exact trap.radius
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'venom_wash',
      VENOM_WASH_STOPS,
      0.24 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding inner charge core filling toward exact perimeter
    const chargeR = Math.max(8, r * (0.18 + progress * 0.8));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'venom_core',
      VENOM_CORE_STOPS,
      0.26 + progress * 0.44,
    );

    const warnGlow = helpers.getGlowSprite('244,63,94');
    if (warnGlow) {
      ctx.save();
      ctx.globalAlpha = 0.34 + progress * 0.38;
      ctx.drawImage(warnGlow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    if (runeImg) {
      const sz = r * (2.16 + pulse * 0.05);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(elapsedSec * (0.85 + progress * 1.5));
      ctx.globalAlpha = Math.min(1, 0.72 + progress * 0.28);
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }

    // Crisp exact-radius crimson perimeter ring (1:1 hitbox boundary)
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = progress > 0.72 ? '#fef08a' : '#fb7185';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Swelling, high-frequency trembling venom bulb in the center
    const jitterX = Math.sin(elapsedSec * 52 + trap.y) * (1.1 + progress * 2.6);
    const jitterY = Math.cos(elapsedSec * 46 + trap.x) * (0.7 + progress * 1.5);
    if (bulbImg) {
      const swell = 1 + progress * 0.32 + Math.sin(elapsedSec * 38) * 0.04;
      const squash = Math.sin(elapsedSec * 44) * 0.035;

      // Bright magenta-rose cached warning halo around the swelling bulb
      const magentaGlow = helpers.getGlowSprite('232,121,249');
      if (magentaGlow) {
        const glowR = spriteSize * (0.68 + progress * 0.35);
        ctx.save();
        ctx.globalAlpha = 0.34 + progress * 0.44 + pulse * 0.1;
        ctx.drawImage(
          magentaGlow,
          trap.x + jitterX - glowR,
          trap.y + jitterY - 4 - glowR,
          glowR * 2,
          glowR * 2,
        );
        ctx.restore();
      }

      // Soft ground shadow beneath the swelling bulb
      ctx.beginPath();
      ctx.ellipse(
        trap.x + jitterX,
        trap.y + spriteSize * 0.22,
        spriteSize * 0.44 * swell,
        spriteSize * 0.21 * swell,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(20, 8, 22, 0.48)';
      ctx.fill();

      // Bright magenta-pink warning stroke ring hugging the pressurized bulb
      ctx.beginPath();
      ctx.arc(trap.x + jitterX, trap.y + jitterY - 4, spriteSize * 0.38 * swell, 0, Math.PI * 2);
      ctx.strokeStyle = progress > 0.72 ? '#fef08a' : '#e879f9';
      ctx.lineWidth = 2.6 + progress * 1.6;
      ctx.globalAlpha = 0.68 + pulse * 0.28;
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.translate(trap.x + jitterX, trap.y + jitterY - 4);
      ctx.scale(swell * (1 + squash), swell * (1 - squash));
      ctx.drawImage(bulbImg, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
      ctx.restore();
    } else {
      const swell = 1 + progress * 0.55 + Math.sin(elapsedSec * 36) * 0.08;
      ctx.beginPath();
      ctx.arc(trap.x + jitterX, trap.y - 2, 14 * swell, 0, Math.PI * 2);
      ctx.fillStyle = progress > 0.65 ? '#d946ef' : '#84cc16';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.6;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(trap.x + jitterX - 3, trap.y - 5, 5 * swell, 0, Math.PI * 2);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    }
  } else {
    // Active emerald + magenta juice burst puddle & split-recoil bulb
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const t = 1 - fade;

    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r * (0.94 + t * 0.14),
      'venom_burst',
      VENOM_BURST_STOPS,
      Math.min(1, fade * 1.35),
    );

    const burstGlow = helpers.getGlowSprite('163,230,53');
    if (burstGlow) {
      ctx.save();
      ctx.globalAlpha = 0.62 * Math.min(1, fade * 1.4);
      ctx.drawImage(burstGlow, trap.x - r * 1.35, trap.y - r * 1.35, r * 2.7, r * 2.7);
      ctx.restore();
    }

    // Dual emerald & magenta expanding shockwave rings
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r * (0.76 + t * 0.36), 0, Math.PI * 2);
    ctx.strokeStyle = '#a3e635';
    ctx.globalAlpha = fade * 0.94;
    ctx.lineWidth = 5.5 * fade + 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r * (0.58 + t * 0.44), 0, Math.PI * 2);
    ctx.strokeStyle = '#e879f9';
    ctx.globalAlpha = fade * 0.88;
    ctx.lineWidth = 3.5 * fade + 1;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (bulbImg) {
      // Snappy open-split pop & elastic recoil deformation
      const burstImpulse = Math.sin(Math.min(1, t * 3.0) * Math.PI);
      const recoilX = 1 + burstImpulse * 0.32 - t * 0.08;
      const recoilY = 1 - burstImpulse * 0.22 + t * 0.04;

      ctx.beginPath();
      ctx.ellipse(
        trap.x,
        trap.y + spriteSize * 0.22,
        spriteSize * 0.45 * recoilX,
        spriteSize * 0.2 * recoilY,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = 'rgba(12, 24, 14, 0.46)';
      ctx.fill();

      ctx.save();
      ctx.translate(trap.x, trap.y - 4);
      ctx.scale(recoilX, recoilY);
      ctx.drawImage(bulbImg, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
      ctx.restore();

      // Brief fluorescent venom crown flash ring right as the bulb pops open
      if (fade > 0.25) {
        ctx.beginPath();
        ctx.arc(trap.x, trap.y - 6, spriteSize * (0.28 + t * 0.35), 0, Math.PI * 2);
        ctx.strokeStyle = '#d9f99d';
        ctx.globalAlpha = fade * 0.82;
        ctx.lineWidth = 3.2 * fade;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Ground splatter venom droplets & spore dots radiating from the burst
    for (let i = 0; i < 6; i += 1) {
      const ang = (i * Math.PI) / 3 + 0.3 + (trap.y % 1);
      const dist = r * (0.34 + t * 0.72);
      const sx = trap.x + Math.cos(ang) * dist;
      const sy = trap.y + Math.sin(ang) * dist * 0.82;
      ctx.globalAlpha = fade * 0.88;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.4 + fade * 2.6, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? '#bef264' : '#f0abfc';
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Biome 3 Overhead Pass: warning "!" crest on telegraph & flying emerald/magenta juice droplets on burst. */
function drawVenomBulbOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Rising magenta & lime pressurized spore bubbles
    for (let k = 0; k < 4; k += 1) {
      const pt = (elapsedSec * 3.0 + k * 0.25) % 1;
      const px = trap.x + Math.sin(k * 2.4 + trap.x) * r * 0.36;
      const py = trap.y - 6 - pt * (36 + progress * 34);
      ctx.fillStyle =
        k % 2 === 0
          ? `rgba(190, 242, 100, ${((1 - pt) * 0.88).toFixed(2)})`
          : `rgba(232, 121, 249, ${((1 - pt) * 0.88).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 2.8 + (1 - pt) * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const badgeY = trap.y - 34 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#e11d48' : '#be123c';
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const t = 1 - fade;

    // Splattering emerald & magenta juice droplets arcing outward
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4 + (trap.x % 1);
      const dist = r * (0.24 + t * 0.96);
      const dx = trap.x + Math.cos(ang) * dist;
      const dy = trap.y + Math.sin(ang) * dist * 0.78 - Math.sin(t * Math.PI) * 30;
      ctx.globalAlpha = fade * 0.94;
      ctx.beginPath();
      ctx.arc(dx, dy, 3.2 + fade * 3.2, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? '#a3e635' : '#e879f9';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 1.6;
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Biome 4 Ground Pass: hand-painted crimson-gold rune impact decal + radial fill & growing drop shadow. */
function drawFallingRockTrap(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;

  ctx.save();
  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));
    const r = trap.radius;

    // Soft feathered crimson danger wash (cached radial sprite)
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'rock_wash',
      ROCK_WASH_STOPS,
      0.24 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding inner charge core fills toward the rune perimeter as impact nears
    const chargeR = Math.max(6, r * (0.16 + progress * 0.78));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'rock_core',
      ROCK_CORE_STOPS,
      0.24 + progress * 0.36,
    );

    const warnGlow = helpers.getGlowSprite('244,63,94');
    if (warnGlow) {
      ctx.save();
      ctx.globalAlpha = 0.36 + progress * 0.36;
      ctx.drawImage(warnGlow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    // Hand-painted crimson-gold rune decal (rotates smoothly, intensifies right before impact)
    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    if (runeImg) {
      const sz = r * (2.22 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(elapsedSec * (0.9 + progress * 1.4));
      ctx.globalAlpha = Math.min(1, 0.72 + progress * 0.28);
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = progress > 0.72 ? '#fef08a' : '#fb7185';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Growing dark boulder shadow directly beneath the falling rock
    ctx.beginPath();
    ctx.ellipse(
      trap.x,
      trap.y + 6,
      r * (0.24 + progress * 0.64),
      r * (0.16 + progress * 0.42),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = `rgba(14, 6, 14, ${(0.36 + progress * 0.44).toFixed(2)})`;
    ctx.fill();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    ctx.globalAlpha = fade * 0.72;
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 5, trap.radius * 0.92, trap.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 10, 24, 0.58)';
    ctx.fill();
  }
  ctx.restore();
}

function drawFallingRockTrapOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    const beamH = 320;
    const beamW = r * (0.52 + progress * 0.34);
    drawCachedLinearBand(
      ctx,
      trap.x - beamW,
      trap.y - beamH,
      beamW * 2,
      beamH,
      'vertical',
      'rock_beam',
      ROCK_BEAM_STOPS,
      0.22 + progress * 0.22,
    );

    for (let k = 0; k < 5; k += 1) {
      const pt = (elapsedSec * 2.8 + k * 0.2) % 1;
      const px = trap.x + Math.sin(k * 2.3 + trap.x) * r * 0.58;
      const py = trap.y - (1 - pt) * 180;
      ctx.strokeStyle = k % 2 === 0 ? 'rgba(254, 240, 138, 0.88)' : 'rgba(249, 168, 212, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px, py - 10);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    if (progress < 0.86) {
      const badgeY = trap.y - 22 - pulse * 5;
      const badgeScale = 0.92 + progress * 0.26 + pulse * 0.08;
      ctx.save();
      ctx.translate(trap.x, badgeY);
      ctx.scale(badgeScale, badgeScale);

      ctx.beginPath();
      ctx.moveTo(-7, 13);
      ctx.lineTo(7, 13);
      ctx.lineTo(0, 21);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = progress > 0.65 ? '#e11d48' : '#be123c';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }

    if (progress > 0.42) {
      const dropT = (progress - 0.42) / 0.58;
      const dropHeight = (1 - dropT * dropT) * 360;
      const rockY = trap.y - dropHeight;
      const spin = (1 - dropT) * 0.9 + Math.sin(trap.x) * 0.4;
      const boulderSize = r * (1.72 + dropT * 0.22);

      ctx.save();
      ctx.globalAlpha = Math.min(0.85, dropT * 0.95);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      for (let s = -1; s <= 1; s += 1) {
        const lx = trap.x + s * (r * 0.48);
        const ly = rockY - boulderSize * 0.25 - Math.abs(s) * 12;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - (34 + dropT * 38));
        ctx.stroke();
      }
      ctx.restore();

      drawCavernBoulderSprite(
        ctx,
        trap.x,
        rockY,
        boulderSize,
        spin,
        Math.min(1, 0.55 + dropT * 0.45),
        helpers,
      );
    }
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const t = 1 - fade;
    const shockR = r * (0.72 + t * 0.68);

    ctx.beginPath();
    ctx.arc(trap.x, trap.y, shockR, 0, Math.PI * 2);
    ctx.strokeStyle = '#ec4899';
    ctx.globalAlpha = fade * 0.95;
    ctx.lineWidth = 7 * fade + 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(trap.x, trap.y, shockR * 0.82, 0, Math.PI * 2);
    ctx.strokeStyle = '#fef9c3';
    ctx.globalAlpha = fade * 0.85;
    ctx.lineWidth = 3.5 * fade + 1;
    ctx.stroke();

    const shakeX = Math.sin(elapsedSec * 60) * 3.2 * fade;
    const boulderSize = r * (1.88 * (0.78 + fade * 0.22));
    drawCavernBoulderSprite(
      ctx,
      trap.x + shakeX,
      trap.y - 4 * fade,
      boulderSize,
      Math.sin(trap.x) * 0.3,
      fade,
      helpers,
    );

    for (let i = 0; i < 6; i += 1) {
      const ang = (i * Math.PI) / 3 + (trap.x % 1);
      const dist = r * (0.28 + t * 1.18);
      const fx = trap.x + Math.cos(ang) * dist;
      const fy = trap.y + Math.sin(ang) * dist * 0.72 - Math.sin(t * Math.PI) * 28;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(ang + t * 4.5);
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 2);
      ctx.lineTo(-1, 7);
      ctx.lineTo(-6, -1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#581c4f';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawCavernBoulderSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotationRad: number,
  alpha: number,
  helpers: TrapRenderHelpers,
): void {
  const img = helpers.assets.getReady(CORE_SPRITES.trapCandyBoulder);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.globalAlpha = alpha;

  const halo = helpers.getGlowSprite('244,114,182');
  if (halo) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.45;
    ctx.drawImage(halo, -size * 0.72, -size * 0.72, size * 1.44, size * 1.44);
    ctx.restore();
  }

  if (img) {
    ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
  } else {
    const r = size * 0.42;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.2);
    ctx.lineTo(-r * 0.45, -r * 0.82);
    ctx.lineTo(r * 0.35, -r * 0.78);
    ctx.lineTo(r * 0.88, -r * 0.15);
    ctx.lineTo(r * 0.68, r * 0.68);
    ctx.lineTo(-r * 0.15, r * 0.84);
    ctx.lineTo(-r * 0.78, r * 0.55);
    ctx.closePath();
    ctx.fillStyle = '#581c4f';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1b1416';
    ctx.stroke();
  }
  ctx.restore();
}

/** Biome 5 Ground Pass: hand-painted molten-gold rune vent decal + expanding magma core. */
function drawLavaGeyserGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Feathered molten ground heat wash (cached radial sprite)
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'lava_wash',
      LAVA_WASH_STOPS,
      0.25 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding bubbling magma core showing exact eruption timing
    const chargeR = Math.max(6, r * (0.18 + progress * 0.78));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'lava_core',
      LAVA_CORE_STOPS,
      0.28 + progress * 0.48,
    );

    const glow = helpers.getGlowSprite('244,63,94');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.34 + progress * 0.4;
      ctx.drawImage(glow, trap.x - r * 1.2, trap.y - r * 1.2, r * 2.4, r * 2.4);
      ctx.restore();
    }

    // Hand-painted fiery danger rune decal (replaces plain solid outline)
    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    if (runeImg) {
      const sz = r * (2.24 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(-elapsedSec * (0.85 + progress * 1.3));
      ctx.globalAlpha = Math.min(1, 0.76 + progress * 0.24);
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Crisp high-contrast bright crimson-white rim so lava geyser stands out from volcanic floor fissures
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r * (1.01 + pulse * 0.025), 0, Math.PI * 2);
    ctx.strokeStyle = progress > 0.7 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(254, 205, 211, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const glow = helpers.getGlowSprite('249,115,22');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.65 * Math.min(1, fade * 1.4);
      ctx.drawImage(glow, trap.x - r * 1.4, trap.y - r * 1.4, r * 2.8, r * 2.8);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 4, r * 0.96, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(234, 88, 12, ${(0.58 * Math.min(1, fade * 1.4)).toFixed(2)})`;
    ctx.fill();
  }

  ctx.restore();
}

/** Biome 5 Overhead Pass: telegraph "!" badge + erupting Lava Geyser sprite column. */
function drawLavaGeyserOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));
    // Rising danger ember wisps
    for (let k = 0; k < 4; k += 1) {
      const pt = (elapsedSec * 3.1 + k * 0.25) % 1;
      const px = trap.x + Math.sin(k * 2.1 + trap.x) * r * 0.48;
      const py = trap.y - pt * (45 + progress * 48);
      ctx.fillStyle = `rgba(254, 205, 211, ${((1 - pt) * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 3 + (1 - pt) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const badgeY = trap.y - 20 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#ef4444' : '#be123c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const eruptAlpha = Math.min(1, fade * 2.2);
    const img = helpers.assets.getReady(CORE_SPRITES.trapLavaGeyser);
    const w = r * 2.15;
    const h = r * (2.2 + 0.14 * Math.sin(elapsedSec * 32));
    ctx.globalAlpha = eruptAlpha;
    if (img) {
      ctx.drawImage(img, trap.x - w / 2, trap.y - h * 0.78, w, h);
    } else {
      drawCachedLinearBand(
        ctx,
        trap.x - r * 0.72,
        trap.y - h * 0.73,
        r * 1.44,
        h * 0.96,
        'vertical',
        'lava_fallback',
        LAVA_FALLBACK_STOPS,
        1,
      );
    }
  }

  ctx.restore();
}

/** Biome 6 Ground Pass: hand-painted crystalline frost rune WebP decal + high-contrast crimson danger ring. */
function drawIceSpikeGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // High-contrast crimson-rose danger wash against pale ice-blue floor
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'ice_wash',
      ICE_WASH_STOPS,
      0.28 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding crystalline danger core fills out toward the warning ring
    const chargeR = Math.max(6, r * (0.16 + progress * 0.78));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'ice_core',
      ICE_CORE_STOPS,
      0.3 + progress * 0.48,
    );

    const glow = helpers.getGlowSprite('244,63,94');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.36 + progress * 0.38;
      ctx.drawImage(glow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    // Hand-painted frost snowflake rune decal (retains icy theme inside the crimson danger ring)
    const frostRuneImg = helpers.assets.getReady(CORE_SPRITES.telegraphFrostRune);
    if (frostRuneImg) {
      const sz = r * (2.24 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(elapsedSec * (0.8 + progress * 1.2));
      ctx.globalAlpha = Math.min(1, 0.7 + progress * 0.25);
      ctx.drawImage(frostRuneImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }

    // High-contrast crimson-rose danger perimeter ring so telegraph pops unmistakably on ice floors
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r * (1.0 + pulse * 0.025), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(136, 19, 55, 0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = progress > 0.72 ? '#ffe4e6' : '#f43f5e';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    ctx.globalAlpha = Math.min(1, fade * 1.5);
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 4, r * 0.94, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fill();
  }

  ctx.restore();
}

/** Biome 6 Overhead Pass: high-contrast crimson warning badge + bursting crystalline Ice Spike sprite. */
function drawIceSpikeOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));
    const badgeY = trap.y - 20 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#e11d48' : '#be123c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffe4e6';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const t = 1 - fade;
    const popScale = Math.min(1, 0.45 + t * 5.2);
    const alpha = Math.min(1, fade * 2.4);
    const img = helpers.assets.getReady(CORE_SPRITES.trapIceSpike);
    const w = r * 2.08;
    const h = r * 2.08 * popScale;
    ctx.globalAlpha = alpha;
    if (img) {
      ctx.drawImage(img, trap.x - w / 2, trap.y - h * 0.78, w, h);
    } else {
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trap.x, trap.y - h * 0.75);
      ctx.lineTo(trap.x + r * 0.65, trap.y + r * 0.25);
      ctx.lineTo(trap.x - r * 0.65, trap.y + r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Crisp icy shatter glints
    for (let i = 0; i < 4; i += 1) {
      const ang = (i * Math.PI) / 2 + elapsedSec * 1.4;
      const dist = r * (0.35 + t * 0.85);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.beginPath();
      ctx.arc(
        trap.x + Math.cos(ang) * dist,
        trap.y - 12 + Math.sin(ang) * dist * 0.55,
        2.8,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Biome 7 Ground Pass: warm amber honeycomb ripple telegraph -> glossy golden lingering sticky honey puddle (-22% slow, 0 dmg). */
function drawBoilingWaxGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Warm golden-amber danger wash (cached radial sprite)
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'wax_wash',
      WAX_WASH_STOPS,
      0.25 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding molten wax core filling toward outer hexagonal ring
    const chargeR = Math.max(6, r * (0.18 + progress * 0.78));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'wax_core',
      WAX_CORE_STOPS,
      0.28 + progress * 0.48,
    );

    const glow = helpers.getGlowSprite('225,29,72');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.36 + progress * 0.4;
      ctx.drawImage(glow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    // Rotating high-contrast crimson-magenta hexagon warning border (pops against golden honeycomb floor)
    ctx.save();
    ctx.translate(trap.x, trap.y);
    ctx.rotate(elapsedSec * (0.75 + progress * 1.1));
    ctx.beginPath();
    for (let s = 0; s < 6; s += 1) {
      const ha = (s * Math.PI) / 3;
      const hx = Math.cos(ha) * r * (0.98 + pulse * 0.03);
      const hy = Math.sin(ha) * r * (0.98 + pulse * 0.03);
      if (s === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(136, 19, 55, 0.9)';
    ctx.lineWidth = 5.6;
    ctx.stroke();
    ctx.strokeStyle = progress > 0.72 ? '#ffe4e6' : '#f43f5e';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();

    // Growing dark crimson-plum shadow beneath falling drop
    ctx.beginPath();
    ctx.ellipse(
      trap.x,
      trap.y + 5,
      r * (0.2 + progress * 0.56),
      r * (0.14 + progress * 0.36),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = `rgba(76, 5, 25, ${(0.34 + progress * 0.38).toFixed(2)})`;
    ctx.fill();
  } else {
    // Lingering golden sticky honey puddle (clearly safe/sticky amber gloss, fading smoothly over 1.8s)
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const puddleAlpha = Math.min(0.86, fade * 1.65);
    ctx.globalAlpha = puddleAlpha;

    // Outer caramelized rim
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 3, r * 1.02, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(146, 64, 14, 0.82)';
    ctx.fill();

    // Glossy amber honey body (cached elliptical gradient)
    drawCachedEllipticalGradient(
      ctx,
      trap.x,
      trap.y + 2,
      r * 0.94,
      r * 0.65,
      'wax_puddle',
      WAX_PUDDLE_STOPS,
      1,
    );

    // Specular honey sheen arc + gently popping sticky bubbles
    ctx.beginPath();
    ctx.ellipse(trap.x - r * 0.28, trap.y - r * 0.14, r * 0.28, r * 0.11, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 251, 235, 0.58)';
    ctx.fill();

    for (let b = 0; b < 3; b += 1) {
      const bt = (elapsedSec * 1.6 + b * 0.33 + trap.x * 0.01) % 1;
      const bx = trap.x + Math.cos(b * 2.2 + trap.x) * r * 0.45;
      const by = trap.y + Math.sin(b * 2.2 + trap.y) * r * 0.25;
      const br = 2.4 + Math.sin(bt * Math.PI) * 3.2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Biome 7 Overhead Pass: high-contrast crimson badge + falling golden wax droplet + brief impact splash ring. */
function drawBoilingWaxOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  _elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    if (progress < 0.84) {
      const badgeY = trap.y - 22 - pulse * 4;
      ctx.save();
      ctx.translate(trap.x, badgeY);
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fillStyle = progress > 0.68 ? '#e11d48' : '#9f1239';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffe4e6';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }

    if (progress > 0.4) {
      const dropT = (progress - 0.4) / 0.6;
      const dropHeight = (1 - dropT * dropT) * 310;
      const dropY = trap.y - dropHeight;
      const img = helpers.assets.getReady(CORE_SPRITES.trapWaxDrop);
      const sz = r * (1.55 + dropT * 0.2);
      ctx.globalAlpha = Math.min(1, 0.55 + dropT * 0.45);
      if (img) {
        ctx.drawImage(img, trap.x - sz / 2, dropY - sz / 2, sz, sz);
      } else {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(trap.x, dropY, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Brief crimson-gold splash crown right after droplet lands (first 0.36s of activeSec)
    const elapsedActive = Math.max(0, trap.activeSec - trap.phaseTimerSec);
    if (elapsedActive < 0.36) {
      const splashT = elapsedActive / 0.36;
      const splashAlpha = 1 - splashT;
      ctx.globalAlpha = splashAlpha * 0.9;
      ctx.beginPath();
      ctx.ellipse(
        trap.x,
        trap.y,
        r * (0.62 + splashT * 0.62),
        r * (0.42 + splashT * 0.42),
        0,
        0,
        Math.PI * 2,
      );
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 5 * splashAlpha + 1;
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Biome 8 Ground Pass: royal indigo-violet & gold 8-point astral starfall circle + impact glow. */
function drawStarfallBeamGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Feathered royal violet-gold astral wash (cached radial sprite)
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      r,
      'starfall_wash',
      STARFALL_WASH_STOPS,
      0.25 + progress * 0.36 + pulse * 0.06,
    );

    // Expanding golden starlight charge core
    const chargeR = Math.max(6, r * (0.16 + progress * 0.8));
    drawCachedRadialGradient(
      ctx,
      trap.x,
      trap.y,
      chargeR,
      'starfall_core',
      STARFALL_CORE_STOPS,
      0.3 + progress * 0.5,
    );

    const glow = helpers.getGlowSprite('244,63,94');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.38 + progress * 0.4;
      ctx.drawImage(glow, trap.x - r * 1.24, trap.y - r * 1.24, r * 2.48, r * 2.48);
      ctx.restore();
    }

    // Rotating 8-point celestial star-sigil with high-contrast crimson danger outer ring
    ctx.save();
    ctx.translate(trap.x, trap.y);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.94)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.98 + pulse * 0.03), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = progress > 0.72 ? '#ffffff' : '#ffe4e6';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.rotate(elapsedSec * (0.9 + progress * 1.4));
    const sq = r * 0.7;
    ctx.strokeStyle = 'rgba(254, 205, 211, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-sq, -sq, sq * 2, sq * 2);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.92)';
    ctx.strokeRect(-sq, -sq, sq * 2, sq * 2);
    ctx.restore();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const glow = helpers.getGlowSprite('192,132,252');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.72 * Math.min(1, fade * 1.6);
      ctx.drawImage(glow, trap.x - r * 1.45, trap.y - r * 1.45, r * 2.9, r * 2.9);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 3, r * 0.96, r * 0.64, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(192, 132, 252, ${(0.55 * Math.min(1, fade * 1.6)).toFixed(2)})`;
    ctx.fill();
  }

  ctx.restore();
}

/** Biome 8 Overhead Pass: descending starlight guide ray + blazing hand-painted Starfall Beam pillar. */
function drawStarfallBeamOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 - Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)));

    // Thin vertical crimson lock-on guide ray descending from sky
    const rayH = 340;
    const rayW = 4 + progress * 16;
    drawCachedLinearBand(
      ctx,
      trap.x - rayW,
      trap.y - rayH,
      rayW * 2,
      rayH,
      'vertical',
      'starfall_ray',
      STARFALL_RAY_STOPS,
      0.28 + progress * 0.36,
    );

    // Spiraling crimson danger motes descending into target
    for (let k = 0; k < 4; k += 1) {
      const pt = (elapsedSec * 2.6 + k * 0.25) % 1;
      const px = trap.x + Math.sin(elapsedSec * 5 + k * 1.9) * r * 0.55 * (1 - pt * 0.5);
      const py = trap.y - (1 - pt) * 190;
      ctx.fillStyle = k % 2 === 0 ? 'rgba(255, 228, 230, 0.92)' : 'rgba(244, 63, 94, 0.92)';
      ctx.beginPath();
      ctx.arc(px, py, 2.8 + pt * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const badgeY = trap.y - 20 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#ef4444' : '#be123c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffe4e6';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(0, Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)));
    const beamAlpha = Math.min(1, fade * 2.2);
    const img = helpers.assets.getReady(CORE_SPRITES.trapStarfallBeam);
    const w = r * (2.15 + 0.08 * Math.sin(elapsedSec * 36));
    const h = r * 4.2;

    // Radiant sky-to-floor celestial beam halo behind sprite
    drawCachedLinearBand(
      ctx,
      trap.x - r * 0.8,
      trap.y - 360,
      r * 1.6,
      372,
      'horizontal',
      'starfall_sky',
      STARFALL_SKY_STOPS,
      beamAlpha * 0.72,
    );

    ctx.globalAlpha = beamAlpha;
    if (img) {
      ctx.drawImage(img, trap.x - w / 2, trap.y - h * 0.84, w, h);
    }

    // Orbiting star glints around pillar base
    for (let i = 0; i < 5; i += 1) {
      const ang = (i * Math.PI * 2) / 5 + elapsedSec * 4.5;
      const dist = r * (0.55 + 0.35 * (1 - fade));
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#e9d5ff';
      ctx.beginPath();
      ctx.arc(
        trap.x + Math.cos(ang) * dist,
        trap.y - 10 + Math.sin(ang) * dist * 0.45,
        3.2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}
