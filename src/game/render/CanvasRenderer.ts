import { CANVAS_HEIGHT, CANVAS_WIDTH, TILE_SIZE } from '@/config/constants';
import { BIOMES_BY_ID, type BiomeId } from '@/data';
import type { GameSceneState } from '@/game/core/EventBus';
import { Camera } from './Camera';
import { EffectsRenderer } from './EffectsRenderer';

export interface ScaffoldRenderState {
  readonly scene: GameSceneState;
  readonly biomeId: BiomeId;
  readonly fps: number;
  readonly timeScale: number;
}

/**
 * Pure HTML5 Canvas 2D renderer (zero React dependencies).
 * In Phase 1, renders a warm dark scaffold grid so the canvas lifecycle and
 * fixed-timestep loop can be verified cleanly without prematurely adding M1 gameplay.
 */
export class CanvasRenderer {
  readonly camera = new Camera();
  readonly effects = new EffectsRenderer();

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext('2d');
  }

  detach(): void {
    this.canvas = null;
    this.ctx = null;
    this.camera.reset();
    this.effects.clear();
  }

  renderScaffold(state: ScaffoldRenderState): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }

    const biome = BIOMES_BY_ID.get(state.biomeId);
    const floorColor =
      state.scene === 'kitchen' ? '#2c231c' : (biome?.palette.floor ?? '#241e1a');
    const gridColor =
      state.scene === 'kitchen'
        ? 'rgba(245, 198, 122, 0.08)'
        : 'rgba(255, 255, 255, 0.05)';

    ctx.fillStyle = floorColor;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle tile grid matching TILE_SIZE
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_WIDTH; x += TILE_SIZE) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
    }
    for (let y = 0; y <= CANVAS_HEIGHT; y += TILE_SIZE) {
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
    }
    ctx.stroke();

    // Subtle border frame
    ctx.strokeStyle = biome?.palette.accent ?? '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, CANVAS_WIDTH - 4, CANVAS_HEIGHT - 4);

    // Center Phase 1 diagnostic watermark
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(254, 243, 199, 0.9)';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Chef Knight · Phase 1 Scaffold (${state.scene.toUpperCase()})`,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2 - 18,
    );

    ctx.fillStyle = 'rgba(214, 211, 209, 0.72)';
    ctx.font = '500 15px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `Canvas 2D ${CANVAS_WIDTH}×${CANVAS_HEIGHT} · Biome: ${biome?.nameZh ?? state.biomeId} · ${state.fps} FPS · ${state.timeScale}x`,
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT / 2 + 20,
    );
    ctx.restore();
  }
}
