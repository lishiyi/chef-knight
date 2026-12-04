import { memo } from 'react';
import type { ActiveBossSnapshot } from '@/game/core';

export interface BossHealthBarProps {
  readonly boss: ActiveBossSnapshot | null;
  readonly isCompactLandscape: boolean;
}

/** Dedicated Top-Center Layer 4 Biome Mini-Boss HP Bar (memoized to avoid unrelated HUD re-renders). */
export const BossHealthBar = memo(function BossHealthBar({
  boss,
  isCompactLandscape,
}: BossHealthBarProps) {
  if (!boss) return null;

  const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)));

  return (
    <div
      data-testid="hud-boss-bar"
      className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center px-3 ${
        isCompactLandscape
          ? 'top-[max(4.65rem,calc(env(safe-area-inset-top)+4.45rem))]'
          : 'top-[max(6.05rem,calc(env(safe-area-inset-top)+5.75rem))]'
      }`}
    >
      <div
        className={`flex w-full flex-col rounded-xl border bg-[#1a0d08]/55 shadow-md backdrop-blur-[2px] transition-colors ${
          boss.telegraphing ? 'border-rose-400/90 ring-1 ring-rose-500/60' : 'border-amber-400/45'
        } ${
          isCompactLandscape
            ? 'max-w-[240px] gap-0.5 px-2.5 py-0.5'
            : 'max-w-[340px] gap-0.5 px-3 py-1'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={`truncate font-black text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
              isCompactLandscape ? 'text-[10px]' : 'text-[11px]'
            }`}
          >
            👑 {boss.nameZh}
          </span>
          <span
            className={`shrink-0 font-mono font-black text-rose-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
              isCompactLandscape ? 'text-[9.5px]' : 'text-[10.5px]'
            }`}
          >
            {boss.hp} / {boss.maxHp}
          </span>
        </div>
        <div
          className={`w-full overflow-hidden rounded-full border border-[#2b1507]/80 bg-[#140a06]/70 ${
            isCompactLandscape ? 'h-1.5' : 'h-2'
          }`}
        >
          <div
            className={`h-full transition-[width] duration-100 ${
              boss.telegraphing
                ? 'bg-gradient-to-r from-[#f97316] via-[#ef4444] to-[#fde047]'
                : 'bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f59e0b]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
});
