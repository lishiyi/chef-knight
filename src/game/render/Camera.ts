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
 * 2D smooth follow camera with strict arena bounds clamping, trauma-based
 * organic harmonic screen-shake, directional impact recoil kick, subtle
 * directional look-ahead, cinematic zoom pulses, and exact screen <-> world math.
 */
export class Camera {
  x = 0;
  y = 0;
  shakeTimerSec = 0;
  shakeDurationSec = 0;
  shakeIntensity = 0;
  private trauma = 0;
  private shakePhase = 0;
  private shakeAngleRad = 0;
  private kickX = 0;
  private kickY = 0;
  private lookAheadX = 0;
  private lookAheadY = 0;
  private targetLookAheadX = 0;
  private targetLookAheadY = 0;
  private zoom = 1;
  private zoomPulsePeak = 1;
  private zoomPulseTimerSec = 0;
  private zoomPulseDurationSec = 0;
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
      this.trauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.shakeAngleRad = 0;
      this.kickX = 0;
      this.kickY = 0;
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
    this.trauma = 0;
    this.shakePhase = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
    this.shakeAngleRad = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.lookAheadX = 0;
    this.lookAheadY = 0;
    this.targetLookAheadX = 0;
    this.targetLookAheadY = 0;
    this.zoom = 1;
    this.zoomPulsePeak = 1;
    this.zoomPulseTimerSec = 0;
    this.zoomPulseDurationSec = 0;
  }

  /**
   * Sets a gentle camera look-ahead offset (e.g. 26-34px along aim/movement direction)
   * so players spot traps, portals, and chests earlier in dungeon rooms.
   */
  setLookAhead(offsetX: number, offsetY: number): void {
    this.targetLookAheadX = Number.isFinite(offsetX)
      ? Math.max(-42, Math.min(42, offsetX))
      : 0;
    this.targetLookAheadY = Number.isFinite(offsetY)
      ? Math.max(-32, Math.min(32, offsetY))
      : 0;
  }

  /** Triggers a brief celebratory zoom pulse (e.g. Big Chest explosion). */
  triggerZoomPulse(peakZoom: number, durationSec: number): void {
    if (!Number.isFinite(peakZoom) || !Number.isFinite(durationSec)) return;
    this.zoomPulsePeak = Math.max(1, Math.min(1.16, peakZoom));
    this.zoomPulseDurationSec = Math.max(0.12, durationSec);
    this.zoomPulseTimerSec = this.zoomPulseDurationSec;
  }

  getZoom(): number {
    return this.zoom;
  }

  /**
   * Accumulates camera trauma (clamped 0..1) with quadratic falloff for organic shake.
   * Preserves legacy intensity/duration fields for compatibility with diagnostics & tests.
   */
  triggerShake(intensity: number, durationSec: number): void {
    if (!this.shakeEnabled) {
      return;
    }
    const clampedIntensity = Math.min(14, Math.max(0, intensity));
    if (clampedIntensity <= 0) {
      return;
    }
    const traumaAdd = Math.min(0.85, Math.sqrt(clampedIntensity / 14) * 0.72);
    this.trauma = Math.min(1, Math.max(this.trauma + traumaAdd * 0.6, traumaAdd));
    if (clampedIntensity >= this.shakeIntensity || this.shakeTimerSec <= 0) {
      this.shakeIntensity = clampedIntensity;
      this.shakeDurationSec = Math.max(0.06, durationSec);
      this.shakeTimerSec = this.shakeDurationSec;
    } else {
      this.shakeTimerSec = Math.max(
        this.shakeTimerSec,
        Math.max(0.06, durationSec) * 0.75,
      );
    }
  }

  /**
   * Applies a short directional recoil kick (e.g. along cleaver slash direction
   * or away from an impact) that springs smoothly back to zero.
   */
  triggerDirectionalKick(dirX: number, dirY: number, magnitudePx: number): void {
    if (!this.shakeEnabled || !Number.isFinite(magnitudePx) || magnitudePx <= 0) {
      return;
    }
    const len = Math.hypot(dirX, dirY);
    if (len <= 0.0001) {
      return;
    }
    const capped = Math.min(10, magnitudePx);
    this.kickX = Math.max(-12, Math.min(12, this.kickX + (dirX / len) * capped));
    this.kickY = Math.max(-12, Math.min(12, this.kickY + (dirY / len) * capped));
  }

  updateShake(dtSec: number): void {
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;

    // Smoothly advance zoom pulse envelope (sine arch 1 -> peak -> 1)
    if (this.zoomPulseTimerSec > 0 && this.zoomPulseDurationSec > 0) {
      this.zoomPulseTimerSec = Math.max(0, this.zoomPulseTimerSec - safeDt);
      const progress = 1 - this.zoomPulseTimerSec / this.zoomPulseDurationSec;
      const arch = Math.sin(progress * Math.PI);
      this.zoom = 1 + (this.zoomPulsePeak - 1) * arch;
    } else {
      this.zoom = 1;
    }

    if (!this.shakeEnabled) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.shakeAngleRad = 0;
      this.shakeIntensity = 0;
      this.trauma = 0;
      this.kickX = 0;
      this.kickY = 0;
      return;
    }

    // Exponential spring decay for directional recoil kick
    const kickDecay = Math.exp(-18 * safeDt);
    this.kickX *= kickDecay;
    this.kickY *= kickDecay;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;

    if (this.trauma <= 0.001 && this.shakeTimerSec <= 0) {
      this.shakeOffsetX = this.kickX;
      this.shakeOffsetY = this.kickY;
      this.shakeAngleRad = 0;
      this.shakeIntensity = 0;
      this.trauma = 0;
      return;
    }

    this.shakeTimerSec = Math.max(0, this.shakeTimerSec - safeDt);
    const decayRate =
      this.shakeDurationSec > 0 ? Math.max(2.2, 1.35 / this.shakeDurationSec) : 3.5;
    this.trauma = Math.max(0, this.trauma - decayRate * safeDt);
    if (this.shakeTimerSec <= 0 && this.trauma < 0.05) {
      this.trauma = 0;
    }

    this.shakePhase += safeDt;
    const shakeSq = this.trauma * this.trauma;
    const maxMag = Math.max(5.5, this.shakeIntensity);
    const mag = maxMag * shakeSq;

    // Multi-frequency layered harmonics produce smooth, weighty rumble instead of raw jitter
    const nx =
      Math.sin(this.shakePhase * 41.3) * 0.62 +
      Math.cos(this.shakePhase * 73.1 + 1.1) * 0.38;
    const ny =
      Math.cos(this.shakePhase * 37.7 + 0.5) * 0.62 +
      Math.sin(this.shakePhase * 67.9 + 2.3) * 0.38;
    const nr =
      Math.sin(this.shakePhase * 29.1 + 0.9) * 0.7 +
      Math.cos(this.shakePhase * 51.7) * 0.3;

    this.shakeOffsetX = nx * mag + this.kickX;
    this.shakeOffsetY = ny * mag + this.kickY;
    this.shakeAngleRad = nr * shakeSq * 0.011;
  }

  getRenderOrigin(): WorldPoint {
    return {
      x: this.x + this.shakeOffsetX,
      y: this.y + this.shakeOffsetY,
    };
  }

  getRenderRollRad(): number {
    return this.shakeEnabled ? this.shakeAngleRad : 0;
  }

  getTrauma(): number {
    return this.trauma;
  }

  snapTo(
    targetX: number,
    targetY: number,
    arenaWidth: number,
    arenaHeight: number,
  ): void {
    this.lookAheadX = 0;
    this.lookAheadY = 0;
    this.targetLookAheadX = 0;
    this.targetLookAheadY = 0;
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
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const lookAlpha = 1 - Math.exp(-5.5 * safeDt);
    this.lookAheadX += (this.targetLookAheadX - this.lookAheadX) * lookAlpha;
    this.lookAheadY += (this.targetLookAheadY - this.lookAheadY) * lookAlpha;

    const desired = this.computeTargetOrigin(
      targetX + this.lookAheadX,
      targetY + this.lookAheadY,
      arenaWidth,
      arenaHeight,
    );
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
