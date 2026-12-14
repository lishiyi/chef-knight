import {
  type BiomeBossDef,
  type BossSkillPattern,
  DUNGEON_DIFFICULTY_CONFIG,
  type EnemyDef,
} from '@/data';
import type { EnemyEntity } from '@/game/core/DungeonEntities';
import { drawCachedLinearBand, type GradientStop } from './gradientCache';
import type { CanvasRenderHelpers } from './RenderContext';

const BARRAGE_LANE_RED_STOPS: readonly GradientStop[] = [
  [0, 'rgba(220, 38, 38, 0)'],
  [0.16, 'rgba(239, 68, 68, 0.9)'],
  [0.5, 'rgba(255, 228, 230, 0.98)'],
  [0.84, 'rgba(239, 68, 68, 0.9)'],
  [1, 'rgba(220, 38, 38, 0)'],
];

const STAR_CROSS_SLASH_STOPS: readonly GradientStop[] = [
  [0, 'rgba(225, 29, 72, 0)'],
  [0.2, 'rgba(244, 63, 94, 0.92)'],
  [0.5, 'rgba(255, 241, 242, 0.98)'],
  [0.8, 'rgba(244, 63, 94, 0.92)'],
  [1, 'rgba(225, 29, 72, 0)'],
];

export interface CelTelegraphPalette {
  readonly ink: string;
  readonly inkWidth: number;
  readonly ringOuter: string;
  readonly ringInner: string;
  readonly ringGoldAccent: string | null;
  readonly bodyBase: string;
  readonly bodyHot: string;
  readonly bodyPeak: string;
  readonly coreWarm: string;
  readonly corePeak: string;
  readonly laneFill: string;
  readonly laneProgress: string;
  readonly sectorFill: string;
  readonly isBoss: boolean;
  readonly isEnraged: boolean;
}

const ELITE_PALETTE: CelTelegraphPalette = {
  ink: '#451a03',
  inkWidth: 1.9,
  ringOuter: '#ea580c',
  ringInner: '#fb923c',
  ringGoldAccent: '#facc15',
  bodyBase: '#f97316',
  bodyHot: '#ea580c',
  bodyPeak: '#fb923c',
  coreWarm: '#fde68a',
  corePeak: '#fffbeb',
  laneFill: '#f97316',
  laneProgress: '#ea580c',
  sectorFill: '#f97316',
  isBoss: false,
  isEnraged: false,
};

const BOSS_PALETTE: CelTelegraphPalette = {
  ink: '#2b0812',
  inkWidth: 2.35,
  ringOuter: '#dc2626',
  ringInner: '#fb923c',
  ringGoldAccent: null,
  bodyBase: '#dc2626',
  bodyHot: '#e11d48',
  bodyPeak: '#f97316',
  coreWarm: '#ffedd5',
  corePeak: '#fff7ed',
  laneFill: '#dc2626',
  laneProgress: '#e11d48',
  sectorFill: '#dc2626',
  isBoss: true,
  isEnraged: false,
};

const BOSS_ENRAGED_PALETTE: CelTelegraphPalette = {
  ink: '#1c040b',
  inkWidth: 2.6,
  ringOuter: '#b91c1c',
  ringInner: '#f97316',
  ringGoldAccent: null,
  bodyBase: '#b91c1c',
  bodyHot: '#e11d48',
  bodyPeak: '#fb923c',
  coreWarm: '#ffffff',
  corePeak: '#ffffff',
  laneFill: '#b91c1c',
  laneProgress: '#e11d48',
  sectorFill: '#e11d48',
  isBoss: true,
  isEnraged: true,
};

const ROGUELITE_MOB_LUNGE_PALETTE: CelTelegraphPalette = {
  ink: '#7c2d12',
  inkWidth: 1.15,
  ringOuter: '#fb923c',
  ringInner: '#fed7aa',
  ringGoldAccent: null,
  bodyBase: '#fdba74',
  bodyHot: '#fb923c',
  bodyPeak: '#fdba74',
  coreWarm: '#fef3c7',
  corePeak: '#fffbeb',
  laneFill: '#fdba74',
  laneProgress: '#fb923c',
  sectorFill: '#fdba74',
  isBoss: false,
  isEnraged: false,
};

/** Reusable scratch buffer used only as fallback if telegraphAngles was not pre-populated. */
const FALLBACK_ANGLES: number[] = [];

export interface BossBarrageTelegraphSpec {
  readonly angles: readonly number[];
  readonly laneLen: number;
  readonly laneHalfW: number;
  readonly paletteKey: 'boss_barrage_red';
  readonly stops: readonly GradientStop[];
  readonly chevronRgb: string;
}

/**
 * Computes directional barrage telegraph angles matching BossPatternSystem base patterns.
 * Preserved for backward-compatible contract tests; runtime rendering consumes pre-locked
 * `enemy.telegraphAngles` directly for 100% WYSIWYG parity across difficulties & Phase 2.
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
        paletteKey: 'boss_barrage_red',
        stops: BARRAGE_LANE_RED_STOPS,
        chevronRgb: '255, 228, 230',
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
        paletteKey: 'boss_barrage_red',
        stops: BARRAGE_LANE_RED_STOPS,
        chevronRgb: '255, 228, 230',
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
        paletteKey: 'boss_barrage_red',
        stops: BARRAGE_LANE_RED_STOPS,
        chevronRgb: '255, 228, 230',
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
        paletteKey: 'boss_barrage_red',
        stops: BARRAGE_LANE_RED_STOPS,
        chevronRgb: '255, 228, 230',
      };
    }
    default:
      return null;
  }
}

/** Draws a rounded capsule path centered at (0, 0) extending along +X to (len, 0). */
function traceCapsulePath(ctx: CanvasRenderingContext2D, len: number, halfW: number): void {
  const safeLen = Math.max(1, len);
  ctx.beginPath();
  ctx.arc(0, 0, halfW, Math.PI * 0.5, Math.PI * 1.5, false);
  ctx.lineTo(safeLen, -halfW);
  ctx.arc(safeLen, 0, halfW, -Math.PI * 0.5, Math.PI * 0.5, false);
  ctx.closePath();
}

/** Draws the ground charge ring at radius `rStart` matching Elite vs Boss visual hierarchy. */
function drawCelGroundChargeRing(
  ctx: CanvasRenderingContext2D,
  rStart: number,
  progress: number,
  tightenT: number,
  palette: CelTelegraphPalette,
): void {
  const p = Math.max(0, Math.min(1, progress));
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (palette.isBoss) {
    // Bold double-layer molten crimson-orange charge ring for Bosses
    const outerR = rStart + 2.5;
    ctx.globalAlpha = 0.52 + p * 0.38;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = palette.isEnraged ? 7.2 : 6.4;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.72 + p * 0.28;
    ctx.strokeStyle = palette.ringOuter;
    ctx.lineWidth = palette.isEnraged ? 4.2 : 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner molten highlight ring
    ctx.globalAlpha = 0.65 + p * 0.35;
    ctx.strokeStyle = tightenT > 0.3 ? palette.corePeak : palette.ringInner;
    ctx.lineWidth = 2.0 + tightenT * 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, rStart - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Golden Elite: thin golden outer rim + amber-red charge ring
    ctx.globalAlpha = 0.55 + p * 0.35;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, rStart, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.76 + p * 0.24;
    ctx.strokeStyle = palette.ringOuter;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, rStart, 0, Math.PI * 2);
    ctx.stroke();

    if (palette.ringGoldAccent) {
      ctx.globalAlpha = 0.72 + p * 0.28;
      ctx.strokeStyle = palette.ringGoldAccent;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, rStart + 2.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/**
 * Style A cel-shaded real-distance lunge lane ('lunge'):
 * Rounded translucent capsule extending from entity center to exact clipped `rangePx`,
 * with advancing charge fill, 2–3 scrolling hand-drawn chevrons, dark ink border, and crisp end arc.
 */
export function drawCelLungeLane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  rangePx: number,
  halfWidth: number,
  progress: number,
  remainingSec: number,
  elapsedSec: number,
  palette: CelTelegraphPalette,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const tightenT = remainingSec <= 0.15 ? 1 - Math.max(0, remainingSec) / 0.15 : 0;
  const jitterT =
    palette.isEnraged && remainingSec <= 0.2 ? 1 - Math.max(0, remainingSec) / 0.2 : 0;
  const jitterY = jitterT > 0 ? Math.sin(elapsedSec * 76) * 2.2 * jitterT : 0;
  const safeRange = Math.max(12, rangePx);
  const halfW = Math.max(12, halfWidth);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (jitterY !== 0) {
    ctx.translate(0, jitterY);
  }
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1) Translucent base lane capsule
  traceCapsulePath(ctx, safeRange, halfW);
  ctx.globalAlpha = 0.16 + p * 0.14;
  ctx.fillStyle = palette.laneFill;
  ctx.fill();

  // 2) Advancing charge fill (back -> front with p)
  const progLen = Math.max(halfW * 0.25, safeRange * (0.12 + p * 0.88));
  traceCapsulePath(ctx, progLen, halfW * 0.84);
  ctx.globalAlpha = 0.2 + p * 0.28 + tightenT * 0.12;
  ctx.fillStyle = tightenT > 0.5 ? palette.bodyPeak : palette.laneProgress;
  ctx.fill();

  // 3) 2–3 smoothly scrolling hand-drawn speed chevrons
  const chevronCount = safeRange >= 165 ? 3 : safeRange >= 68 ? 2 : 1;
  const usableStart = halfW * 0.28;
  const usableSpan = Math.max(20, safeRange - halfW * 0.45);
  const chevHalfH = Math.min(halfW * 0.62, 19);
  const chevDepth = Math.min(15, chevHalfH * 0.85);
  const chevThick = Math.max(5.5, chevDepth * 0.48);

  for (let c = 0; c < chevronCount; c += 1) {
    const phase = (c / chevronCount + p * 0.95 + elapsedSec * 0.55) % 1;
    const cx = usableStart + phase * usableSpan;
    const edgeFade = Math.min(1, phase * 4.5, (1 - phase) * 4.2);
    if (edgeFade <= 0.05) continue;

    ctx.globalAlpha = (0.58 + p * 0.36) * edgeFade;
    ctx.beginPath();
    ctx.moveTo(cx + chevDepth, 0);
    ctx.quadraticCurveTo(
      cx + chevDepth * 0.15,
      -chevHalfH * 0.55,
      cx - chevDepth * 0.55,
      -chevHalfH,
    );
    ctx.lineTo(cx - chevDepth * 0.55 - chevThick, -chevHalfH * 0.78);
    ctx.quadraticCurveTo(cx - chevThick * 0.35, -chevHalfH * 0.22, cx + chevDepth - chevThick, 0);
    ctx.quadraticCurveTo(
      cx - chevThick * 0.35,
      chevHalfH * 0.22,
      cx - chevDepth * 0.55 - chevThick,
      chevHalfH * 0.78,
    );
    ctx.lineTo(cx - chevDepth * 0.55, chevHalfH);
    ctx.quadraticCurveTo(cx + chevDepth * 0.15, chevHalfH * 0.55, cx + chevDepth, 0);
    ctx.closePath();
    ctx.fillStyle = tightenT > 0.35 ? palette.corePeak : palette.coreWarm;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = Math.max(1.5, palette.inkWidth * 0.8);
    ctx.stroke();
  }

  // 4) Hand-drawn dark ink outer border around the exact swept lunge capsule
  traceCapsulePath(ctx, safeRange, halfW);
  ctx.globalAlpha = 0.74 + p * 0.24;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = palette.inkWidth + 0.5;
  ctx.stroke();

  // Inner bright contour + crisp semicircular endpoint cutoff highlight
  ctx.globalAlpha = 0.65 + p * 0.35;
  ctx.strokeStyle = palette.ringGoldAccent ?? palette.ringInner;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -halfW + 2);
  ctx.lineTo(safeRange, -halfW + 2);
  ctx.arc(safeRange, 0, halfW - 2, -Math.PI * 0.5, Math.PI * 0.5, false);
  ctx.lineTo(0, halfW - 2);
  ctx.stroke();

  // Endpoint cap bright arc so safe step-out boundary reads instantly
  ctx.globalAlpha = 0.78 + tightenT * 0.22;
  ctx.strokeStyle = palette.corePeak;
  ctx.lineWidth = 2.2 + tightenT * 1.1;
  ctx.beginPath();
  ctx.arc(safeRange, 0, halfW, -Math.PI * 0.48, Math.PI * 0.48, false);
  ctx.stroke();

  ctx.restore();
}

/**
 * Low-noise lunge lane exclusively for Roguelite Tier-2 mob chargers:
 * muted warm-amber palette, reduced opacity, thin outline, at most 1 soft unstroked
 * direction chevron, and capsule axis shortened by `halfW` so the front arc terminates
 * accurately at `rangePx` without visually over-extending past actual lunge travel.
 */
export function drawSubtleMobLungeLane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  rangePx: number,
  halfWidth: number,
  progress: number,
  elapsedSec: number,
  palette: CelTelegraphPalette,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const halfW = Math.max(9, halfWidth);
  const capsuleLen = Math.max(12, rangePx - halfW);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1) Subtle translucent base lane capsule
  traceCapsulePath(ctx, capsuleLen, halfW);
  ctx.globalAlpha = 0.07 + p * 0.08;
  ctx.fillStyle = palette.laneFill;
  ctx.fill();

  // 2) Soft advancing charge fill
  const progLen = Math.max(halfW * 0.25, capsuleLen * (0.12 + p * 0.88));
  traceCapsulePath(ctx, progLen, halfW * 0.82);
  ctx.globalAlpha = 0.09 + p * 0.14;
  ctx.fillStyle = palette.laneProgress;
  ctx.fill();

  // 3) At most 1 small soft direction chevron (alpha <= 0.42, no dark ink stroke)
  const usableStart = halfW * 0.25;
  const usableSpan = Math.max(12, capsuleLen - halfW * 0.45);
  const phase = (0.18 + p * 0.72 + elapsedSec * 0.35) % 1;
  const cx = usableStart + phase * usableSpan;
  const edgeFade = Math.min(1, phase * 4.0, (1 - phase) * 3.8);
  if (edgeFade > 0.08) {
    const chevHalfH = Math.min(halfW * 0.52, 8.5);
    const chevDepth = Math.min(9.5, chevHalfH * 0.95);
    const chevThick = Math.max(3.2, chevDepth * 0.44);
    ctx.globalAlpha = Math.min(0.42, (0.24 + p * 0.18) * edgeFade);
    ctx.beginPath();
    ctx.moveTo(cx + chevDepth, 0);
    ctx.quadraticCurveTo(
      cx + chevDepth * 0.15,
      -chevHalfH * 0.55,
      cx - chevDepth * 0.55,
      -chevHalfH,
    );
    ctx.lineTo(cx - chevDepth * 0.55 - chevThick, -chevHalfH * 0.78);
    ctx.quadraticCurveTo(cx - chevThick * 0.35, -chevHalfH * 0.22, cx + chevDepth - chevThick, 0);
    ctx.quadraticCurveTo(
      cx - chevThick * 0.35,
      chevHalfH * 0.22,
      cx - chevDepth * 0.55 - chevThick,
      chevHalfH * 0.78,
    );
    ctx.lineTo(cx - chevDepth * 0.55, chevHalfH);
    ctx.quadraticCurveTo(cx + chevDepth * 0.15, chevHalfH * 0.55, cx + chevDepth, 0);
    ctx.closePath();
    ctx.fillStyle = palette.coreWarm;
    ctx.fill();
  }

  // 4) Thin subtle outer outline only (no bright inner contour or endpoint highlight arc)
  traceCapsulePath(ctx, capsuleLen, halfW);
  ctx.globalAlpha = 0.28 + p * 0.16;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = palette.inkWidth;
  ctx.stroke();

  ctx.restore();
}

/**
 * Low-noise fan cone telegraph exclusively for normal ranged mobs (e.g. Roguelite Tier-3 shooters):
 * warm apricot/light-orange palette, short cones (~34-38px), soft translucency with no heavy dark
 * border or high-saturation red fill, growing smoothly from the mob's perimeter as progress p -> 1.
 */
export function drawSubtleMobFanCones(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rStart: number,
  angles: readonly number[],
  progress: number,
  maxConeLen: number,
  palette: CelTelegraphPalette,
): void {
  const count = angles.length;
  if (count === 0) return;

  const p = Math.max(0, Math.min(1, progress));
  const ease = 1 - (1 - p) * (1 - p);
  const coneLen = 6 + ease * Math.max(8, maxConeLen - 6);

  let minGap = Math.PI;
  for (let i = 1; i < count; i += 1) {
    const gap = Math.abs(angles[i]! - angles[i - 1]!);
    if (gap > 1e-4 && gap < minGap) {
      minGap = gap;
    }
  }
  const baseHalfW = count > 1 ? 6.5 : 8.2;
  const maxSafeHalfArc = count >= 2 ? minGap * 0.3 : 0.34;
  const halfArc = Math.min(
    maxSafeHalfArc,
    (baseHalfW * (0.65 + ease * 0.35)) / Math.max(12, rStart),
  );

  const bx = rStart * Math.cos(halfArc);
  const by = rStart * Math.sin(halfArc);
  const ctrlX = rStart + coneLen * 0.42;
  const ctrlY = by * 0.56;
  const tipX = rStart + coneLen;

  const coreHalfArc = halfArc * 0.48;
  const coreBx = (rStart + 1) * Math.cos(coreHalfArc);
  const coreBy = (rStart + 1) * Math.sin(coreHalfArc);
  const coreTipX = rStart + Math.max(3, coneLen * 0.72);
  const coreCtrlX = rStart + coneLen * 0.32;
  const coreCtrlY = coreBy * 0.52;

  ctx.save();
  ctx.translate(x, y);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < count; i += 1) {
    const a = angles[i]!;
    ctx.save();
    ctx.rotate(a);

    // 1) Soft warm apricot cone body
    ctx.beginPath();
    ctx.moveTo(bx, -by);
    ctx.quadraticCurveTo(ctrlX, -ctrlY, tipX, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    ctx.arc(0, 0, rStart, halfArc, -halfArc, true);
    ctx.closePath();
    ctx.globalAlpha = 0.17 + p * 0.23;
    ctx.fillStyle = p > 0.72 ? palette.bodyHot : palette.bodyBase;
    ctx.fill();

    // 2) Subtle inner warm highlight core
    ctx.beginPath();
    ctx.moveTo(coreBx, -coreBy);
    ctx.quadraticCurveTo(coreCtrlX, -coreCtrlY, coreTipX, 0);
    ctx.quadraticCurveTo(coreCtrlX, coreCtrlY, coreBx, coreBy);
    ctx.closePath();
    ctx.globalAlpha = 0.2 + p * 0.24;
    ctx.fillStyle = palette.coreWarm;
    ctx.fill();

    // 3) Hairline soft perimeter accent (no thick black border)
    ctx.beginPath();
    ctx.moveTo(bx, -by);
    ctx.quadraticCurveTo(ctrlX, -ctrlY, tipX, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    ctx.globalAlpha = 0.22 + p * 0.16;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Style A cel-shaded rim-welded concave energy cones ('fan'):
 * Strictly 1 cone per locked projectile angle, growing outward from `rStart` with zero center occlusion.
 */
export function drawCelFanCones(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rStart: number,
  angles: readonly number[],
  progress: number,
  remainingSec: number,
  elapsedSec: number,
  maxConeLen: number,
  palette: CelTelegraphPalette,
): void {
  const count = angles.length;
  if (count === 0) return;

  const p = Math.max(0, Math.min(1, progress));
  const tightenT = remainingSec <= 0.15 ? 1 - Math.max(0, remainingSec) / 0.15 : 0;
  const jitterT =
    palette.isEnraged && remainingSec <= 0.2 ? 1 - Math.max(0, remainingSec) / 0.2 : 0;

  // Two-stage charge animation: Stage 1 (0 -> 0.45) rim nubs, Stage 2 (0.45 -> 1.0) full stretch + core
  const isStage2 = p > 0.45;
  const t1 = Math.min(1, p / 0.45);
  const ease1 = 1 - (1 - t1) * (1 - t1);
  const t2 = isStage2 ? Math.min(1, (p - 0.45) / 0.55) : 0;
  const ease2 = t2 * t2 * (3 - 2 * t2);

  const stage1MaxLen = maxConeLen * 0.24;
  const coneLen = isStage2
    ? stage1MaxLen + ease2 * (maxConeLen - stage1MaxLen) + tightenT * 3
    : 4 + ease1 * (stage1MaxLen - 4);

  // Adaptive base half-arc: shrinks slightly with denser fans so safe gaps between cones stay crisp
  let minGap = Math.PI;
  let minAng = angles[0]!;
  let maxAng = angles[0]!;
  for (let i = 0; i < count; i += 1) {
    const a = angles[i]!;
    if (a < minAng) minAng = a;
    if (a > maxAng) maxAng = a;
    if (i > 0) {
      const gap = Math.abs(a - angles[i - 1]!);
      if (gap > 1e-4 && gap < minGap) minGap = gap;
    }
  }

  const baseTargetHalfW = palette.isBoss ? (count >= 6 ? 11.5 : 14.5) : count > 1 ? 11 : 13.5;
  const rawHalfW = isStage2
    ? (baseTargetHalfW * 0.78 + ease2 * (baseTargetHalfW * 0.22)) * (1 - tightenT * 0.18)
    : baseTargetHalfW * (0.48 + ease1 * 0.3);
  const maxSafeHalfArc = count >= 2 ? minGap * 0.34 : 0.42;
  const halfArc = Math.min(maxSafeHalfArc, rawHalfW / Math.max(14, rStart));

  const bx = rStart * Math.cos(halfArc);
  const by = rStart * Math.sin(halfArc);
  const waistRatio = isStage2 ? 0.42 - tightenT * 0.12 : 0.76;
  const ctrlX = rStart + coneLen * (isStage2 ? 0.34 : 0.56);
  const ctrlY = by * waistRatio;
  const tipX = rStart + coneLen;

  const coreHalfArc = halfArc * (isStage2 ? 0.52 - tightenT * 0.08 : 0.48);
  const coreBx = (rStart + 1.5) * Math.cos(coreHalfArc);
  const coreBy = (rStart + 1.5) * Math.sin(coreHalfArc);
  const coreTipX = rStart + Math.max(3, coneLen * (isStage2 ? 0.76 + tightenT * 0.14 : 0.6));
  const coreCtrlX = rStart + coneLen * (isStage2 ? 0.28 : 0.44);
  const coreCtrlY = coreBy * (isStage2 ? 0.38 - tightenT * 0.1 : 0.66);

  const bodyAlpha = isStage2 ? 0.92 + tightenT * 0.08 : 0.34 + ease1 * 0.58;
  const bodyFill = tightenT > 0.5 ? palette.bodyPeak : p > 0.7 ? palette.bodyHot : palette.bodyBase;
  const coreFill = tightenT > 0.25 ? palette.corePeak : palette.coreWarm;

  ctx.save();
  ctx.translate(x, y);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Faint short-radius sector wash for multi-shot fans (count >= 3, strictly alpha <= 0.10)
  if (count >= 3 && maxAng - minAng > 0.04 && maxAng - minAng < Math.PI * 1.8) {
    const padAng = halfArc * 0.7;
    const washOuterR = rStart + coneLen * 0.84;
    ctx.globalAlpha = Math.min(0.1, 0.04 + p * 0.06);
    ctx.fillStyle = palette.sectorFill;
    ctx.beginPath();
    ctx.arc(0, 0, washOuterR, minAng - padAng, maxAng + padAng, false);
    ctx.arc(0, 0, rStart, maxAng + padAng, minAng - padAng, true);
    ctx.closePath();
    ctx.fill();
  }

  // Ground charge ring at rStart
  drawCelGroundChargeRing(ctx, rStart, p, tightenT, palette);

  // 1 projectile = 1 concave cel-shaded energy cone welded onto rStart
  for (let i = 0; i < count; i += 1) {
    const jitterAng = jitterT > 0 ? Math.sin(elapsedSec * 72 + i * 2.1) * 0.028 * jitterT : 0;
    const jitterLen = jitterT > 0 ? Math.cos(elapsedSec * 64 + i * 1.7) * 3.0 * jitterT : 0;
    const ang = angles[i]! + jitterAng;

    ctx.save();
    ctx.rotate(ang);

    ctx.globalAlpha = bodyAlpha;
    ctx.beginPath();
    ctx.moveTo(bx, -by);
    ctx.quadraticCurveTo(ctrlX, -ctrlY, tipX + jitterLen, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    ctx.arc(0, 0, rStart, halfArc, -halfArc, true);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = palette.inkWidth;
    ctx.stroke();

    // Inner bright energy core
    ctx.globalAlpha = isStage2 ? 0.86 + tightenT * 0.14 : 0.36 + ease1 * 0.44;
    ctx.beginPath();
    ctx.moveTo(coreBx, -coreBy);
    ctx.quadraticCurveTo(coreCtrlX, -coreCtrlY, coreTipX + jitterLen * 0.8, 0);
    ctx.quadraticCurveTo(coreCtrlX, coreCtrlY, coreBx, coreBy);
    ctx.closePath();
    ctx.fillStyle = coreFill;
    ctx.fill();

    // Crisp spine highlight during Stage 2
    if (isStage2) {
      ctx.globalAlpha = 0.72 + tightenT * 0.28;
      ctx.strokeStyle = palette.corePeak;
      ctx.lineWidth = 1.4 + tightenT * 0.7;
      ctx.beginPath();
      ctx.moveTo(rStart + 3, 0);
      ctx.lineTo(rStart + (coneLen + jitterLen) * (0.64 + tightenT * 0.18), 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Style A cel-shaded 360° radial short spikes ('ring'):
 * Draws a 360° charge halo at `rStart` with N equal-count radial short spikes matching `angles`.
 */
export function drawCelRingSpikes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rStart: number,
  angles: readonly number[],
  progress: number,
  remainingSec: number,
  elapsedSec: number,
  maxSpikeLen: number,
  palette: CelTelegraphPalette,
): void {
  const count = angles.length;
  if (count === 0) return;

  const p = Math.max(0, Math.min(1, progress));
  const tightenT = remainingSec <= 0.15 ? 1 - Math.max(0, remainingSec) / 0.15 : 0;
  const jitterT =
    palette.isEnraged && remainingSec <= 0.2 ? 1 - Math.max(0, remainingSec) / 0.2 : 0;

  const isStage2 = p > 0.45;
  const t1 = Math.min(1, p / 0.45);
  const ease1 = 1 - (1 - t1) * (1 - t1);
  const t2 = isStage2 ? Math.min(1, (p - 0.45) / 0.55) : 0;
  const ease2 = t2 * t2 * (3 - 2 * t2);

  const stage1MaxLen = maxSpikeLen * 0.26;
  const spikeLen = isStage2
    ? stage1MaxLen + ease2 * (maxSpikeLen - stage1MaxLen) + tightenT * 2.5
    : 3.5 + ease1 * (stage1MaxLen - 3.5);

  const stepAngle = (Math.PI * 2) / Math.max(4, count);
  const rawHalfW = isStage2 ? (11 + ease2 * 2.5) * (1 - tightenT * 0.18) : 6.5 + ease1 * 4.5;
  const halfArc = Math.min(stepAngle * 0.32, rawHalfW / Math.max(16, rStart));

  const bx = rStart * Math.cos(halfArc);
  const by = rStart * Math.sin(halfArc);
  const waistRatio = isStage2 ? 0.44 - tightenT * 0.14 : 0.76;
  const ctrlX = rStart + spikeLen * (isStage2 ? 0.34 : 0.56);
  const ctrlY = by * waistRatio;
  const tipX = rStart + spikeLen;

  const coreHalfArc = halfArc * (isStage2 ? 0.5 - tightenT * 0.08 : 0.46);
  const coreBx = (rStart + 1.5) * Math.cos(coreHalfArc);
  const coreBy = (rStart + 1.5) * Math.sin(coreHalfArc);
  const coreTipX = rStart + Math.max(2.5, spikeLen * (isStage2 ? 0.74 + tightenT * 0.14 : 0.58));
  const coreCtrlX = rStart + spikeLen * (isStage2 ? 0.28 : 0.44);
  const coreCtrlY = coreBy * (isStage2 ? 0.38 - tightenT * 0.1 : 0.66);

  const bodyAlpha = isStage2 ? 0.93 + tightenT * 0.07 : 0.32 + ease1 * 0.6;
  const bodyFill = tightenT > 0.5 ? palette.bodyPeak : p > 0.7 ? palette.bodyHot : palette.bodyBase;
  const coreFill = tightenT > 0.25 ? palette.corePeak : palette.coreWarm;

  ctx.save();
  ctx.translate(x, y);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 360° ground charge halo
  drawCelGroundChargeRing(ctx, rStart, p, tightenT, palette);

  // N equal-count radial short spikes strictly aligned to telegraphAngles
  for (let i = 0; i < count; i += 1) {
    const jitterAng = jitterT > 0 ? Math.sin(elapsedSec * 74 + i * 2.3) * 0.024 * jitterT : 0;
    const jitterLen = jitterT > 0 ? Math.cos(elapsedSec * 66 + i * 1.9) * 2.6 * jitterT : 0;
    const ang = angles[i]! + jitterAng;

    ctx.save();
    ctx.rotate(ang);

    ctx.globalAlpha = bodyAlpha;
    ctx.beginPath();
    ctx.moveTo(bx, -by);
    ctx.quadraticCurveTo(ctrlX, -ctrlY, tipX + jitterLen, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
    ctx.arc(0, 0, rStart, halfArc, -halfArc, true);
    ctx.closePath();
    ctx.fillStyle = bodyFill;
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = palette.inkWidth;
    ctx.stroke();

    ctx.globalAlpha = isStage2 ? 0.86 + tightenT * 0.14 : 0.36 + ease1 * 0.44;
    ctx.beginPath();
    ctx.moveTo(coreBx, -coreBy);
    ctx.quadraticCurveTo(coreCtrlX, -coreCtrlY, coreTipX + jitterLen * 0.8, 0);
    ctx.quadraticCurveTo(coreCtrlX, coreCtrlY, coreBx, coreBy);
    ctx.closePath();
    ctx.fillStyle = coreFill;
    ctx.fill();

    if (isStage2) {
      ctx.globalAlpha = 0.74 + tightenT * 0.26;
      ctx.strokeStyle = palette.corePeak;
      ctx.lineWidth = 1.3 + tightenT * 0.6;
      ctx.beginPath();
      ctx.moveTo(rStart + 2.5, 0);
      ctx.lineTo(rStart + (spikeLen + jitterLen) * (0.62 + tightenT * 0.18), 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Style A cel-shaded circular ground AoE telegraph ('aoe' / snapper bite zone).
 */
export function drawCelAoeRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  remainingSec: number,
  palette: CelTelegraphPalette,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const tightenT = remainingSec <= 0.15 ? 1 - Math.max(0, remainingSec) / 0.15 : 0;
  const safeR = Math.max(14, radius);
  const chargeR = Math.max(8, safeR * (0.18 + p * 0.82));

  ctx.save();
  ctx.translate(x, y);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer translucent danger zone
  ctx.globalAlpha = 0.16 + p * 0.14;
  ctx.fillStyle = palette.laneFill;
  ctx.beginPath();
  ctx.arc(0, 0, safeR, 0, Math.PI * 2);
  ctx.fill();

  // Inner expanding charge circle
  ctx.globalAlpha = 0.18 + p * 0.24 + tightenT * 0.12;
  ctx.fillStyle = palette.laneProgress;
  ctx.beginPath();
  ctx.arc(0, 0, chargeR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp cel-shaded dark ink outer ring + bright inner rim
  ctx.globalAlpha = 0.78 + p * 0.22;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = palette.inkWidth + 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, safeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.74 + tightenT * 0.26;
  ctx.strokeStyle = tightenT > 0.35 ? palette.corePeak : palette.ringInner;
  ctx.lineWidth = 1.8 + tightenT * 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, safeR - 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/** Populates `FALLBACK_ANGLES` without allocations if an entity entered telegraph without locked angles. */
function populateFallbackBossAngles(
  enemy: EnemyEntity,
  bossDef: BiomeBossDef,
): 'lunge' | 'fan' | 'ring' {
  FALLBACK_ANGLES.length = 0;
  const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
  const skillCount = enemy.bossSkillCount ?? 0;

  switch (bossDef.pattern) {
    case 'charge_slam':
    case 'frost_charge':
      FALLBACK_ANGLES.push(aimAngle);
      return 'lunge';
    case 'hybrid_volley':
      if (skillCount % 2 === 1) {
        FALLBACK_ANGLES.push(aimAngle);
        return 'lunge';
      }
      for (let k = 0; k < 5; k += 1) {
        FALLBACK_ANGLES.push(aimAngle + (k * Math.PI * 2) / 5);
      }
      return 'ring';
    case 'ink_fan': {
      for (let k = 0; k < 3; k += 1) {
        FALLBACK_ANGLES.push(aimAngle - 0.36 + (k / 2) * 0.72);
      }
      return 'fan';
    }
    case 'flame_breath': {
      for (let k = 0; k < 5; k += 1) {
        FALLBACK_ANGLES.push(aimAngle - 0.525 + (k / 4) * 1.05);
      }
      return 'fan';
    }
    case 'honey_barrage': {
      const offset = skillCount % 2 === 0 ? aimAngle : aimAngle + Math.PI / 6;
      for (let k = 0; k < 6; k += 1) {
        FALLBACK_ANGLES.push(offset + (k * Math.PI * 2) / 6);
      }
      return 'ring';
    }
    case 'star_cross_beam': {
      const base = skillCount % 2 === 0 ? 0 : Math.PI / 4;
      for (let k = 0; k < 4; k += 1) {
        FALLBACK_ANGLES.push(base + (k * Math.PI * 2) / 4);
      }
      return 'ring';
    }
    case 'spore_ring':
    default:
      for (let k = 0; k < 6; k += 1) {
        FALLBACK_ANGLES.push(aimAngle + (k * Math.PI * 2) / 6);
      }
      return 'ring';
  }
}

/**
 * Renders Boss WYSIWYG Style A cel-shaded telegraphs (lunge lanes, fan cones, ring spikes,
 * star-cross beam zones) & executing celestial cross beams with zero per-frame allocations.
 */
export function drawBossSkillTelegraph(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  bossDef: BiomeBossDef,
  elapsedSec: number,
  _helpers: CanvasRenderHelpers,
): void {
  const isBossTelegraph = enemy.bossSkillPhase === 'telegraph';

  if (isBossTelegraph) {
    const telegraphDur = Math.max(0.15, enemy.telegraphDurationSec ?? bossDef.telegraphSec ?? 0.8);
    const remainingSec = Math.max(0, enemy.bossSkillTimerSec ?? 0);
    const bossProg = Math.max(0, Math.min(1, 1 - remainingSec / telegraphDur));
    const palette = enemy.bossEnraged ? BOSS_ENRAGED_PALETTE : BOSS_PALETTE;
    const rStart = enemy.radius + 10;

    const hasLocked = Boolean(enemy.telegraphAngles && enemy.telegraphAngles.length > 0);
    const kind = enemy.telegraphKind ?? populateFallbackBossAngles(enemy, bossDef);
    const angles = hasLocked ? enemy.telegraphAngles! : FALLBACK_ANGLES;

    if (bossDef.pattern === 'star_cross_beam') {
      // Exact instant-damage cross-beam bands (default 4 arms / 310px; Roguelite 4 or 6 arms / 360px)
      const armCount = enemy.bossBeamArmCount ?? 4;
      const crossBaseAngle = (enemy.bossSkillCount ?? 0) % 2 === 0 ? 0 : Math.PI / armCount;
      const beamLen = enemy.bossBeamLengthPx ?? 310;
      const beamHalfW = 26;
      for (let k = 0; k < armCount; k += 1) {
        drawCelLungeLane(
          ctx,
          enemy.x,
          enemy.y,
          crossBaseAngle + (k * Math.PI * 2) / armCount,
          beamLen,
          beamHalfW,
          bossProg,
          remainingSec,
          elapsedSec,
          palette,
        );
      }
      // Plus exact WYSIWYG ring spikes for the simultaneous projectile ring
      drawCelRingSpikes(
        ctx,
        enemy.x,
        enemy.y,
        rStart,
        angles,
        bossProg,
        remainingSec,
        elapsedSec,
        46,
        palette,
      );
      return;
    }

    if (kind === 'lunge') {
      const aimAngle = angles[0] ?? Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
      const fallbackDist = Math.max(260, enemy.moveSpeed * 4.4) * 0.48;
      const rangePx = enemy.telegraphRangePx ?? fallbackDist;
      drawCelLungeLane(
        ctx,
        enemy.x,
        enemy.y,
        aimAngle,
        rangePx,
        enemy.radius * 0.92,
        bossProg,
        remainingSec,
        elapsedSec,
        palette,
      );
    } else if (kind === 'fan') {
      const maxConeLen = angles.length >= 6 ? 68 : 78;
      drawCelFanCones(
        ctx,
        enemy.x,
        enemy.y,
        rStart,
        angles,
        bossProg,
        remainingSec,
        elapsedSec,
        maxConeLen,
        palette,
      );
    } else if (kind === 'aoe') {
      drawCelAoeRing(ctx, enemy.x, enemy.y, enemy.radius * 2.2, bossProg, remainingSec, palette);
    } else {
      // 'ring'
      drawCelRingSpikes(
        ctx,
        enemy.x,
        enemy.y,
        rStart,
        angles,
        bossProg,
        remainingSec,
        elapsedSec,
        48,
        palette,
      );
    }
  } else if (enemy.bossSkillPhase === 'executing' && bossDef.pattern === 'star_cross_beam') {
    const crossFade = Math.max(0, Math.min(1, (enemy.bossSkillTimerSec ?? 0) / 0.48));
    const firedIdx = Math.max(0, (enemy.bossSkillCount ?? 1) - 1);
    const armCount = enemy.bossBeamArmCount ?? 4;
    const crossBaseAngle = firedIdx % 2 === 0 ? 0 : Math.PI / armCount;
    const beamLen = enemy.bossBeamLengthPx ?? 310;
    const beamHalfW = 26 * (0.55 + crossFade * 0.55);
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    for (let k = 0; k < armCount; k += 1) {
      ctx.save();
      ctx.rotate(crossBaseAngle + (k * Math.PI * 2) / armCount);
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
 * Renders non-boss enemy attack telegraphs (Golden Elite lunge lanes & fan cones,
 * plus legacy snapper/charger AoE zones) in unified Style A cel-shaded language.
 */
export function drawEnemyChargeTelegraph(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  def: EnemyDef | undefined,
  elapsedSec: number,
  _helpers: CanvasRenderHelpers,
): void {
  if (enemy.isElite && !enemy.isBoss && enemy.eliteAttackMode) {
    const isLunge = enemy.telegraphKind === 'lunge' || enemy.eliteAttackMode === 'lunge';
    const fallbackDur = isLunge
      ? DUNGEON_DIFFICULTY_CONFIG.spicy.eliteLungeTelegraphSec
      : DUNGEON_DIFFICULTY_CONFIG.spicy.eliteShotTelegraphSec;
    const telegraphDur = Math.max(0.15, enemy.telegraphDurationSec ?? fallbackDur);
    const remainingSec = Math.max(0, enemy.eliteAttackTimerSec ?? 0);
    const prog = Math.max(0, Math.min(1, 1 - remainingSec / telegraphDur));

    const hasLocked = Boolean(enemy.telegraphAngles && enemy.telegraphAngles.length > 0);
    const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);

    if (isLunge) {
      const lockedAngle = hasLocked ? enemy.telegraphAngles![0]! : aimAngle;
      const fallbackDist =
        DUNGEON_DIFFICULTY_CONFIG.spicy.eliteLungeSpeed *
        DUNGEON_DIFFICULTY_CONFIG.spicy.eliteLungeDurationSec;
      const rangePx = enemy.telegraphRangePx ?? fallbackDist;
      drawCelLungeLane(
        ctx,
        enemy.x,
        enemy.y,
        lockedAngle,
        rangePx,
        enemy.radius * 0.92,
        prog,
        remainingSec,
        elapsedSec,
        ELITE_PALETTE,
      );
      return;
    }

    // Golden Elite ranged shot telegraph: rim-welded cel-shaded energy cones (1 or 3 exact cones)
    let angles: readonly number[];
    if (hasLocked) {
      angles = enemy.telegraphAngles!;
    } else {
      FALLBACK_ANGLES.length = 0;
      FALLBACK_ANGLES.push(aimAngle);
      angles = FALLBACK_ANGLES;
    }
    const maxConeLen = angles.length > 1 ? 60 : 72;
    drawCelFanCones(
      ctx,
      enemy.x,
      enemy.y,
      enemy.radius + 7,
      angles,
      prog,
      remainingSec,
      elapsedSec,
      maxConeLen,
      ELITE_PALETTE,
    );
    return;
  }

  if (
    !enemy.isBoss &&
    !enemy.isElite &&
    enemy.rogueliteLungeActive &&
    enemy.telegraphKind === 'lunge'
  ) {
    const telegraphDur = Math.max(0.15, enemy.telegraphDurationSec ?? 0.6);
    const remainingSec = Math.max(0, enemy.rogueliteLungeTimerSec ?? 0);
    const prog = Math.max(0, Math.min(1, 1 - remainingSec / telegraphDur));
    const hasLocked = Boolean(enemy.telegraphAngles && enemy.telegraphAngles.length > 0);
    const aimAngle = Math.atan2(enemy.chargeDirY, enemy.chargeDirX);
    const lockedAngle = hasLocked ? enemy.telegraphAngles![0]! : aimAngle;
    const rangePx = enemy.telegraphRangePx ?? 100;
    drawSubtleMobLungeLane(
      ctx,
      enemy.x,
      enemy.y,
      lockedAngle,
      rangePx,
      Math.max(9, enemy.radius * 0.56),
      prog,
      elapsedSec,
      ROGUELITE_MOB_LUNGE_PALETTE,
    );
    return;
  }

  if (
    !enemy.isBoss &&
    !enemy.isElite &&
    enemy.rogueliteShotTelegraphActive &&
    enemy.telegraphKind === 'fan' &&
    enemy.telegraphAngles &&
    enemy.telegraphAngles.length > 0
  ) {
    const telegraphDur = Math.max(0.15, enemy.telegraphDurationSec ?? 0.45);
    const remainingSec = Math.max(0, enemy.rogueliteShotTelegraphSec ?? 0);
    const prog = Math.max(0, Math.min(1, 1 - remainingSec / telegraphDur));
    const angles = enemy.telegraphAngles;
    const maxConeLen = angles.length > 1 ? 34 : 38;
    drawSubtleMobFanCones(
      ctx,
      enemy.x,
      enemy.y,
      enemy.radius + 5,
      angles,
      prog,
      maxConeLen,
      ROGUELITE_MOB_LUNGE_PALETTE,
    );
    return;
  }

  if (def?.aiType === 'snapper') {
    const snapR = def.aiParams?.['snapRange'] ?? 84;
    const telegraphDur = Math.max(0.15, def.aiParams?.['telegraphSec'] ?? 0.85);
    const remainingSec = Math.max(0, enemy.aiTimerSec);
    const prog = Math.max(0, Math.min(1, 1 - remainingSec / telegraphDur));
    drawCelAoeRing(ctx, enemy.x, enemy.y, snapR, prog, remainingSec, BOSS_PALETTE);
  } else {
    const warnR = enemy.radius + 14;
    const remainingSec = Math.max(0, enemy.aiTimerSec);
    const prog = Math.max(0, Math.min(1, 1 - remainingSec / 0.42));
    drawCelAoeRing(ctx, enemy.x, enemy.y, warnR, prog, remainingSec, ELITE_PALETTE);
  }
}
