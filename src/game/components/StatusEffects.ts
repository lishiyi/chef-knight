/** Timed status effects / buffs component contract (cleared on resetRun). */
export interface StatusEffectEntry {
  readonly id: string;
  remainingSec: number;
  magnitude: number;
}

export interface StatusEffectsComponent {
  readonly active: Map<string, StatusEffectEntry>;
}
