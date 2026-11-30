import type { ReadonlyGameSnapshot } from '@/game/core';

interface CookingModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClose: () => void;
}

/** Recipe Book & Cauldron modal shell (implemented in M3). */
export function CookingModal({ open, onClose }: CookingModalProps) {
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-stone-950 p-5 text-sm text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-amber-300">菜谱书 · Recipe Book</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-0.5 text-stone-400 hover:bg-stone-800"
          >
            ✕
          </button>
        </div>
        <p className="mt-3 text-xs text-stone-400">
          Phase 1 占位骨架：M3 将接入 CookingSystem 与 src/data/recipes.ts 通用菜谱切换。
        </p>
      </div>
    </div>
  );
}
