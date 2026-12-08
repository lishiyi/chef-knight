/** Health component contract (implemented in M2). */
export interface HealthComponent {
  current: number;
  max: number;
  invulnerableTimerSec: number;
  /** Remaining post-damage i-frames (only set on real HP loss, not layer transitions or shield blocks). */
  damageInvulnerableTimerSec: number;
  hitFlashTimerSec: number;
}
