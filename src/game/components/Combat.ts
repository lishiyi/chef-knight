/** Combat & sweeping-cone attack component contract (implemented in M2). */
export interface CombatComponent {
  damage: number;
  attackCooldownSec: number;
  cooldownRemainingSec: number;
  attackArcDeg: number;
  attackRange: number;
  aimAngleRad: number;
}
