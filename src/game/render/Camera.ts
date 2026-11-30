/**
 * 2D follow camera with arena clamping and micro screen-shake support.
 * Smooth follow & shake math activated in M1 & Phase 3.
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
}
