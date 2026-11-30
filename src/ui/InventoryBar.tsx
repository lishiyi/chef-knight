import { INGREDIENTS_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface InventoryBarProps {
  readonly snapshot: ReadonlyGameSnapshot;
}

/** Bottom ingredient inventory bar shell (populated via loot drops in M2/M3). */
export function InventoryBar({ snapshot }: InventoryBarProps) {
  const entries = Object.entries(snapshot.inventory).filter(([, qty]) => qty > 0);
  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/85 px-3 py-1.5 text-xs backdrop-blur">
      {entries.map(([ingredientId, qty]) => {
        const def = INGREDIENTS_BY_ID.get(ingredientId);
        return (
          <span
            key={ingredientId}
            className="flex items-center gap-1 rounded bg-stone-900 px-2 py-0.5 font-mono text-stone-200"
          >
            <span>{def?.visual.icon ?? '🧺'}</span>
            <span>{def?.nameZh ?? ingredientId}</span>
            <span className="text-amber-300">×{qty}</span>
          </span>
        );
      })}
    </div>
  );
}
