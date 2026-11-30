import type { EnemyDropConfig } from '@/data';

/** Loot dropper component contract binding an entity to its data-driven drop config. */
export interface LootDropperComponent {
  readonly drop: EnemyDropConfig;
}
