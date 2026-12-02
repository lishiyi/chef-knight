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
 * 2D smooth follow camera with strict arena bounds clamping, micro screen-shake,
 * and exact bidirectional screen <-> world coordinate conversion.
 */
export class Camera {
  x = 0;
  y = 0;
  shakeTimerSec = 0;
  shakeDurationSec = 0;
  shakeIntensity = 0;
  private viewWidth = CANVAS_WIDTH;
  private viewHeight = CANVAS_HEIGHT;
  private shakeEnabled = true;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  setViewportSize(width: number, height: number): void {
    if (Number.isFinite(width) && width > 0) {
      this.viewWidth = width;
    }
    if (Number.isFinite(height) && height > 0) {
      this.viewHeight = height;
    }
  }

  getViewportWidth(): number {
    return this.viewWidth;
  }

  getViewportHeight(): number {
    return this.viewHeight;
  }

  setShakeEnabled(enabled: boolean): void {
    this.shakeEnabled = enabled;
    if (!enabled) {
      this.shakeTimerSec = 0;
      this.shakeIntensity = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  isShakeEnabled(): boolean {
    return this.shakeEnabled;
  }

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.shakeTimerSec = 0;
    this.shakeDurationSec = 0;
    this.shakeIntensity = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  triggerShake(intensity: number, durationSec: number): void {
    if (!this.shakeEnabled) {
      return;
    }
    if (intensity >= this.shakeIntensity || this.shakeTimerSec <= 0) {
      this.shakeIntensity = Math.min(14, Math.max(0, intensity));
      this.shakeDurationSec = Math.max(0.05, durationSec);
      this.shakeTimerSec = this.shakeDurationSec;
    }
  }

  updateShake(dtSec: number): void {
    if (!this.shakeEnabled || this.shakeTimerSec <= 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.shakeIntensity = 0;
      return;
    }
    this.shakeTimerSec = Math.max(0, this.shakeTimerSec - dtSec);
    const decay =
      this.shakeDurationSec > 0 ? this.shakeTimerSec / this.shakeDurationSec : 0;
    const mag = this.shakeIntensity * decay;
    this.shakeOffsetX = (Math.random() * 2 - 1) * mag;
    this.shakeOffsetY = (Math.random() * 2 - 1) * mag;
  }

  getRenderOrigin(): WorldPoint {
    return {
      x: this.x + this.shakeOffsetX,
      y: this.y + this.shakeOffsetY,
    };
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
    const rawX = targetX - this.viewWidth / 2;
    const rawY = targetY - this.viewHeight / 2;
    return this.clampOrigin(rawX, rawY, arenaWidth, arenaHeight);
  }

  private clampOrigin(
    rawX: number,
    rawY: number,
    arenaWidth: number,
    arenaHeight: number,
  ): WorldPoint {
    const x =
      arenaWidth <= this.viewWidth
        ? (arenaWidth - this.viewWidth) / 2
        : Math.max(0, Math.min(arenaWidth - this.viewWidth, rawX));
    const y =
      arenaHeight <= this.viewHeight
        ? (arenaHeight - this.viewHeight) / 2
        : Math.max(0, Math.min(arenaHeight - this.viewHeight, rawY));
    return {
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
    };
  }
}
