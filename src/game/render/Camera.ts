import {
  CAMERA_FOLLOW_LERP,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
} from '@/config/constants';

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * 2D smooth follow camera with strict arena bounds clamping and exact
 * bidirectional screen <-> world coordinate conversion.
 */
export class Camera {
  x = 0;
  y = 0;
  shakeTimerSec = 0;
  shakeIntensity = 0;

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.shakeTimerSec = 0;
    this.shakeIntensity = 0;
  }

  snapTo(
    targetX: number,
    targetY: number,
    arenaWidth: number,
    arenaHeight: number,
  ): void {
    const clamped = this.computeTargetOrigin(
      targetX,
      targetY,
      arenaWidth,
      arenaHeight,
    );
    this.x = clamped.x;
    this.y = clamped.y;
  }

  follow(
    targetX: number,
    targetY: number,
    arenaWidth: number,
    arenaHeight: number,
    dtSec: number,
  ): void {
    const desired = this.computeTargetOrigin(
      targetX,
      targetY,
      arenaWidth,
      arenaHeight,
    );
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const alpha = 1 - Math.exp(-CAMERA_FOLLOW_LERP * safeDt);
    this.x += (desired.x - this.x) * alpha;
    this.y += (desired.y - this.y) * alpha;

    // Re-clamp to eliminate floating-point drift at world borders.
    const finalClamped = this.clampOrigin(this.x, this.y, arenaWidth, arenaHeight);
    this.x = finalClamped.x;
    this.y = finalClamped.y;
  }

  screenToWorld(canvasX: number, canvasY: number): WorldPoint {
    return {
      x: canvasX + this.x,
      y: canvasY + this.y,
    };
  }

  worldToScreen(worldX: number, worldY: number): WorldPoint {
    return {
      x: worldX - this.x,
      y: worldY - this.y,
    };
  }

  private computeTargetOrigin(
    targetX: number,
    targetY: number,
    arenaWidth: number,
    arenaHeight: number,
  ): WorldPoint {
    const rawX = targetX - CANVAS_WIDTH / 2;
    const rawY = targetY - CANVAS_HEIGHT / 2;
    return this.clampOrigin(rawX, rawY, arenaWidth, arenaHeight);
  }

  private clampOrigin(
    rawX: number,
    rawY: number,
    arenaWidth: number,
    arenaHeight: number,
  ): WorldPoint {
    const x =
      arenaWidth <= CANVAS_WIDTH
        ? (arenaWidth - CANVAS_WIDTH) / 2
        : Math.max(0, Math.min(arenaWidth - CANVAS_WIDTH, rawX));
    const y =
      arenaHeight <= CANVAS_HEIGHT
        ? (arenaHeight - CANVAS_HEIGHT) / 2
        : Math.max(0, Math.min(arenaHeight - CANVAS_HEIGHT, rawY));
    return {
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
    };
  }
}
