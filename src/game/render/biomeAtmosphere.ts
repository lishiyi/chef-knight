import type { BiomeId } from '@/data';
import { fillRoundedRect, strokeRoundedRect } from './drawPrimitives';

export interface BiomeLightSpec {
  readonly rgb: string;
  readonly radius: number;
  readonly baseAlpha: number;
  readonly flickerSpeed: number;
  readonly phaseStep: number;
  readonly positions: readonly (readonly [number, number])[];
}

export interface BiomeAtmosphereSpec {
  /** Ambient particle visual style rendered in drawBiomeAtmosphere. */
  readonly particleKind:
    | 'fungal_spores'
    | 'sewer_bubbles'
    | 'jungle_fireflies'
    | 'candy_sparkles'
    | 'volcano_embers'
    | 'freezer_snowflakes'
    | 'honey_pollen'
    | 'starlight_motes';
  /** Screen-space subtle color wash tint for Medium/High quality overlays. */
  readonly overlayTint: string;
  /** World-space additive torch/sluice/lava/aurora lighting points. */
  readonly lights: BiomeLightSpec;
  /** Fallback 3D pillar colors while WebP obstacle sprite preloads. */
  readonly obstacleFallback: {
    readonly baseColor: string;
    readonly topColor: string;
    readonly motif:
      | 'fungal'
      | 'seafood'
      | 'jungle'
      | 'candy'
      | 'volcano'
      | 'freezer'
      | 'honey'
      | 'starlight';
  };
}

/**
 * Exhaustive per-biome visual atmosphere, lighting, color-grade, and obstacle fallback registry.
 * Adding a new BiomeId enforces compile-time registration here so no biome silently falls back.
 */
export const BIOME_ATMOSPHERE_SPECS: Readonly<Record<BiomeId, BiomeAtmosphereSpec>> = {
  fungal_foyer: {
    particleKind: 'fungal_spores',
    overlayTint: 'rgba(168, 85, 247, 0.035)',
    lights: {
      rgb: '255,176,84',
      radius: 140,
      baseAlpha: 0.24,
      flickerSpeed: 8.2,
      phaseStep: 1.9,
      positions: [
        [0.19, 0.18],
        [0.33, 0.18],
        [0.62, 0.18],
        [0.79, 0.18],
      ],
    },
    obstacleFallback: {
      baseColor: '#533c2e',
      topColor: '#7c5d48',
      motif: 'fungal',
    },
  },
  seafood_sewers: {
    particleKind: 'sewer_bubbles',
    overlayTint: 'rgba(45, 212, 191, 0.045)',
    lights: {
      rgb: '52,211,153',
      radius: 175,
      baseAlpha: 0.22,
      flickerSpeed: 4.5,
      phaseStep: 2.2,
      positions: [
        [0.27, 0.26],
        [0.495, 0.26],
      ],
    },
    obstacleFallback: {
      baseColor: '#24464e',
      topColor: '#3b6d78',
      motif: 'seafood',
    },
  },
  juicy_jungle: {
    particleKind: 'jungle_fireflies',
    overlayTint: 'rgba(250, 204, 21, 0.04)',
    lights: {
      rgb: '251,191,36',
      radius: 145,
      baseAlpha: 0.23,
      flickerSpeed: 7.5,
      phaseStep: 1.7,
      positions: [
        [0.165, 0.165],
        [0.325, 0.165],
        [0.62, 0.165],
        [0.8, 0.165],
      ],
    },
    obstacleFallback: {
      baseColor: '#3f5228',
      topColor: '#637e3c',
      motif: 'jungle',
    },
  },
  candy_caverns: {
    particleKind: 'candy_sparkles',
    overlayTint: 'rgba(244, 114, 182, 0.045)',
    lights: {
      rgb: '244,114,182',
      radius: 130,
      baseAlpha: 0.2,
      flickerSpeed: 8.6,
      phaseStep: 1.5,
      positions: [
        [0.165, 0.17],
        [0.325, 0.17],
        [0.5, 0.17],
        [0.625, 0.17],
        [0.8, 0.17],
      ],
    },
    obstacleFallback: {
      baseColor: '#6b3a2e',
      topColor: '#a86452',
      motif: 'candy',
    },
  },
  sizzling_volcano: {
    particleKind: 'volcano_embers',
    overlayTint: 'rgba(249, 115, 22, 0.05)',
    lights: {
      rgb: '251,146,60',
      radius: 160,
      baseAlpha: 0.28,
      flickerSpeed: 9.8,
      phaseStep: 1.6,
      positions: [
        [0.18, 0.2],
        [0.36, 0.18],
        [0.64, 0.18],
        [0.82, 0.2],
      ],
    },
    obstacleFallback: {
      baseColor: '#3b1d17',
      topColor: '#693225',
      motif: 'volcano',
    },
  },
  frostbite_freezer: {
    particleKind: 'freezer_snowflakes',
    overlayTint: 'rgba(56, 189, 248, 0.045)',
    lights: {
      rgb: '125,211,252',
      radius: 155,
      baseAlpha: 0.24,
      flickerSpeed: 4.2,
      phaseStep: 2.0,
      positions: [
        [0.2, 0.19],
        [0.42, 0.17],
        [0.58, 0.17],
        [0.8, 0.19],
      ],
    },
    obstacleFallback: {
      baseColor: '#1e3a5f',
      topColor: '#3b6ea5',
      motif: 'freezer',
    },
  },
  amber_honey_cellar: {
    particleKind: 'honey_pollen',
    overlayTint: 'rgba(245, 158, 11, 0.045)',
    lights: {
      rgb: '251,191,36',
      radius: 165,
      baseAlpha: 0.26,
      flickerSpeed: 5.6,
      phaseStep: 1.8,
      positions: [
        [0.18, 0.16],
        [0.5, 0.14],
        [0.66, 0.14],
        [0.82, 0.16],
      ],
    },
    obstacleFallback: {
      baseColor: '#6e4514',
      topColor: '#b4761e',
      motif: 'honey',
    },
  },
  starlight_royal_kitchen: {
    particleKind: 'starlight_motes',
    overlayTint: 'rgba(139, 92, 246, 0.05)',
    lights: {
      rgb: '250,204,21',
      radius: 155,
      baseAlpha: 0.24,
      flickerSpeed: 5.0,
      phaseStep: 2.1,
      positions: [
        [0.15, 0.22],
        [0.45, 0.18],
        [0.69, 0.18],
        [0.88, 0.22],
      ],
    },
    obstacleFallback: {
      baseColor: '#2e1f63',
      topColor: '#4c3599',
      motif: 'starlight',
    },
  },
};

export function drawBiomeAtmosphereParticle(
  ctx: CanvasRenderingContext2D,
  kind: BiomeAtmosphereSpec['particleKind'],
  px: number,
  py: number,
  r: number,
  twinkle: number,
  index: number,
): void {
  if (kind === 'fungal_spores') {
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.28 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(254, 249, 195, ${(0.65 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'sewer_bubbles') {
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.42 * twinkle).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, r + 1.2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'jungle_fireflies') {
    ctx.fillStyle = `rgba(190, 242, 100, ${(0.35 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r + 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.8 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'volcano_embers') {
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.42 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r + 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(254, 240, 138, ${(0.88 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'freezer_snowflakes') {
    ctx.strokeStyle = `rgba(224, 242, 254, ${(0.65 * twinkle).toFixed(2)})`;
    ctx.lineWidth = 1.4;
    const s = r + 1.4;
    ctx.beginPath();
    ctx.moveTo(px - s, py);
    ctx.lineTo(px + s, py);
    ctx.moveTo(px, py - s);
    ctx.lineTo(px, py + s);
    ctx.moveTo(px - s * 0.65, py - s * 0.65);
    ctx.lineTo(px + s * 0.65, py + s * 0.65);
    ctx.moveTo(px + s * 0.65, py - s * 0.65);
    ctx.lineTo(px - s * 0.65, py + s * 0.65);
    ctx.stroke();
  } else if (kind === 'honey_pollen') {
    ctx.fillStyle = `rgba(245, 158, 11, ${(0.36 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r + 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(254, 243, 199, ${(0.85 * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'starlight_motes') {
    ctx.fillStyle =
      index % 2 === 0
        ? `rgba(250, 204, 21, ${(0.76 * twinkle).toFixed(2)})`
        : `rgba(192, 132, 252, ${(0.72 * twinkle).toFixed(2)})`;
    const s = r + 2.0;
    ctx.beginPath();
    ctx.moveTo(px, py - s);
    ctx.lineTo(px + s * 0.3, py - s * 0.3);
    ctx.lineTo(px + s, py);
    ctx.lineTo(px + s * 0.3, py + s * 0.3);
    ctx.lineTo(px, py + s);
    ctx.lineTo(px - s * 0.3, py + s * 0.3);
    ctx.lineTo(px - s, py);
    ctx.lineTo(px - s * 0.3, py - s * 0.3);
    ctx.closePath();
    ctx.fill();
  } else {
    // Candy Caverns: cute twinkling pastel pink & sugar-white 4-point sparkles
    ctx.fillStyle =
      index % 2 === 0
        ? `rgba(249, 168, 212, ${(0.62 * twinkle).toFixed(2)})`
        : `rgba(255, 255, 255, ${(0.58 * twinkle).toFixed(2)})`;
    const s = r + 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py - s);
    ctx.lineTo(px + s * 0.35, py - s * 0.35);
    ctx.lineTo(px + s, py);
    ctx.lineTo(px + s * 0.35, py + s * 0.35);
    ctx.lineTo(px, py + s);
    ctx.lineTo(px - s * 0.35, py + s * 0.35);
    ctx.lineTo(px - s, py);
    ctx.lineTo(px - s * 0.35, py - s * 0.35);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawFallbackObstaclePillar(
  ctx: CanvasRenderingContext2D,
  biomeId: BiomeId,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const spec = BIOME_ATMOSPHERE_SPECS[biomeId].obstacleFallback;
  ctx.save();
  // Grounded drop shadow
  ctx.fillStyle = 'rgba(20, 12, 8, 0.48)';
  fillRoundedRect(ctx, x + 7, y + 10, w, h, 14);

  // Lower front rock/block skirt
  ctx.fillStyle = spec.baseColor;
  fillRoundedRect(ctx, x, y, w, h, 14);

  // Raised sunlit top plateau
  ctx.fillStyle = spec.topColor;
  fillRoundedRect(ctx, x + 4, y + 4, w - 8, h - 18, 10);

  // Soft warm specular sheen on top-left corner
  ctx.fillStyle = 'rgba(255, 248, 230, 0.2)';
  fillRoundedRect(ctx, x + 9, y + 8, w - 22, (h - 22) * 0.42, 6);

  if (spec.motif === 'candy') {
    ctx.fillStyle = '#f9a8d4';
    fillRoundedRect(ctx, x + 6, y + 5, w - 12, h * 0.48, 9);
    ctx.beginPath();
    ctx.arc(x + w * 0.28, y + h * 0.52, 8, 0, Math.PI);
    ctx.arc(x + w * 0.55, y + h * 0.55, 10, 0, Math.PI);
    ctx.arc(x + w * 0.78, y + h * 0.5, 7, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#3b1f1a';
    ctx.lineWidth = 2.5;
    strokeRoundedRect(ctx, x + 6, y + 5, w - 12, h * 0.48, 9);
    const sprinkles: [number, number, string][] = [
      [0.25, 0.22, '#fef08a'],
      [0.52, 0.18, '#38bdf8'],
      [0.74, 0.28, '#4ade80'],
      [0.38, 0.36, '#fb923c'],
      [0.64, 0.4, '#fef08a'],
    ];
    for (const [sx, sy, col] of sprinkles) {
      ctx.fillStyle = col;
      ctx.fillRect(x + w * sx - 3, y + h * sy - 1.5, 7, 3.5);
    }
  } else if (spec.motif === 'seafood') {
    ctx.strokeStyle = '#183036';
    ctx.lineWidth = 3;
    for (let gx = x + 18; gx <= x + w - 18; gx += 16) {
      ctx.beginPath();
      ctx.moveTo(gx, y + 12);
      ctx.lineTo(gx, y + h - 22);
      ctx.stroke();
    }
    ctx.fillStyle = '#94a3b8';
    const rivets: readonly [number, number][] = [
      [x + 12, y + 12],
      [x + w - 12, y + 12],
      [x + 12, y + h - 22],
      [x + w - 12, y + h - 22],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.motif === 'jungle') {
    ctx.strokeStyle = '#2b3d17';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * 0.42);
    ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.28, x + w - 12, y + h * 0.46);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.3, y + 14, 9, 5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.68, y + 18, 8, 4.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.motif === 'volcano') {
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y + h * 0.28);
    ctx.lineTo(x + w * 0.48, y + h * 0.45);
    ctx.lineTo(x + w * 0.78, y + h * 0.3);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (spec.motif === 'freezer') {
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * 0.24);
    ctx.lineTo(x + w * 0.55, y + 10);
    ctx.lineTo(x + w - 12, y + h * 0.36);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(43, 27, 18, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.22, y + h * 0.32);
    ctx.lineTo(x + w * 0.48, y + h * 0.44);
    ctx.lineTo(x + w * 0.62, y + h * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.26, y + 13, 11, 5.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.72, y + h - 24, 9, 4.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#2b1b12';
  ctx.lineWidth = 4.5;
  strokeRoundedRect(ctx, x, y, w, h, 14);
  ctx.restore();
}
