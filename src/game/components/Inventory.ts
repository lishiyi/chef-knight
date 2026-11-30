/** Ingredient & dish inventory component contract (implemented in M2/M3). */
export interface InventoryComponent {
  readonly items: Map<string, number>;
  readonly maxUniqueSlots: number;
}
