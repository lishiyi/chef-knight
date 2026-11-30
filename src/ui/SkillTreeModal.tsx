import type { ReadonlyGameSnapshot } from '@/game/core';

interface SkillTreeModalProps {
  readonly open: boolean;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onClose: () => void;
}

/** Four-way Stove Burner Skill Tree modal shell (implemented in Phase 3). */
export function SkillTreeModal({ open, onClose }: SkillTreeModalProps) {
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-stone-950 p-5 text-sm text-stone-200 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-amber-300">四向炉灶技能树 · Stove Skill Tree</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-0.5 text-stone-400 hover:bg-stone-800"
          >
            ✕
          </button>
        </div>
        <p className="mt-3 text-xs text-stone-400">
          Phase 1 占位骨架：Phase 3 将按 src/data/upgrades.ts 渲染四向炉灶节点与 4 大招牌技能。
        </p>
      </div>
    </div>
  );
}
