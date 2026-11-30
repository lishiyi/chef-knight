/** Health component contract (implemented in M2). */
export interface HealthComponent {
  current: number;
  max: number;
  invulnerableTimerSec: number;
  hitFlashTimerSec: number;
}
