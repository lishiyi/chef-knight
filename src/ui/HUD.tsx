import { BIOMES_BY_ID } from '@/data';
import type { GameSceneState, ReadonlyGameSnapshot } from '@/game/core';

interface HUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly debugOpen: boolean;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onToggleDebug: () => void;
}

/**
 * Top HUD overlay displaying three currencies (Gold / Green Gems / Red Gems),
 * scene status, and Phase 1 navigation shell (expanded in M1–M4).
 */
export function HUD({
  snapshot,
  debugOpen,
  onGoToScene,
  onToggleDebug,
}: HUDProps) {
  const biome = BIOMES_BY_ID.get(snapshot.run.biomeId);

  return (
    <header
      className={`pointer-events-none fixed top-0 left-0 z-30 flex items-center justify-between p-3 transition-[right] ${
        debugOpen ? 'right-[21.5rem]' : 'right-0'
      }`}
    >
      <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/85 px-3 py-1.5 text-xs backdrop-blur">
        <span className="font-semibold text-amber-300">
          {snapshot.scene === 'dungeon'
            ? `${biome?.nameZh ?? snapshot.run.biomeId} ${snapshot.run.layerIndex}/4`
            : `场景：${snapshot.scene.toUpperCase()}`}
        </span>
        <span className="text-stone-600">|</span>
        <span className="font-mono text-amber-200">
          🪙 {snapshot.currencies.gold}
        </span>
        <span className="font-mono text-emerald-300">
          💚 {snapshot.currencies.greenGems}
        </span>
        <span className="font-mono text-rose-300">
          ♦️ {snapshot.currencies.redGems}
        </span>
      </div>

      <div className="pointer-events-auto flex items-center gap-2">
        {snapshot.scene === 'kitchen' && (
          <button
            type="button"
            onClick={() => onGoToScene('dungeon')}
            className="rounded-lg border border-amber-500/60 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
          >
            ⚔️ 切至地牢骨架
          </button>
        )}
        {snapshot.scene === 'dungeon' && (
          <button
            type="button"
            onClick={() => onGoToScene('kitchen')}
            className="rounded-lg border border-stone-600 bg-stone-900/90 px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-amber-500/60"
          >
            🍲 返回厨房骨架
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDebug}
          className="rounded-lg border border-stone-700 bg-stone-950/85 px-2.5 py-1.5 font-mono text-xs text-stone-300 transition hover:border-amber-500/60 hover:text-amber-200"
        >
          Debug (F1)
        </button>
      </div>
    </header>
  );
}
