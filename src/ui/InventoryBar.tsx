import { INGREDIENTS_BY_ID } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface InventoryBarProps {
  readonly snapshot: ReadonlyGameSnapshot;
}

/**
 * Bottom-left persistent ingredient backpack bar.
 * Positioned at bottom-left so it never overlaps center interaction prompts or right DebugPanel.
 */
export function InventoryBar({ snapshot }: InventoryBarProps) {
  const entries = Object.entries(snapshot.inventory).filter(([, qty]) => qty > 0);
  if (entries.length === 0 || snapshot.scene === 'title') {
    return null;
  }

  return (
    <div
      data-testid="inventory-bar"
      className="pointer-events-auto fixed bottom-3 left-3 z-30 flex max-w-md flex-wrap items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/88 px-3 py-1.5 text-xs shadow-lg backdrop-blur"
    >
      <span className="font-semibold text-stone-400">🎒 食材</span>
      {entries.map(([ingredientId, qty]) => {
        const def = INGREDIENTS_BY_ID.get(ingredientId);
        return (
          <span
            key={ingredientId}
            data-testid={`inv-${ingredientId}`}
            className="flex items-center gap-1 rounded border border-stone-800 bg-stone-900 px-2 py-0.5 font-mono text-stone-200"
          >
            <span>{def?.visual.icon ?? '🧺'}</span>
            <span>{def?.nameZh ?? ingredientId}</span>
            <span className="font-semibold text-amber-300">×{qty}</span>
          </span>
        );
      })}
    </div>
  );
}
