import { memo } from 'react';
import { t } from '@/data';
import type { ColdGameSnapshot, GameEngine, HotGameSnapshot } from '@/game/core';
import { useEngineColdSlice, useEngineHotSlice } from '@/ui/useEngineStore';

export interface BossHealthBarProps {
  readonly engine: GameEngine;
  readonly isCompactLandscape: boolean;
}

const selectActiveBoss = (hot: HotGameSnapshot) => hot.run.activeBoss;
const selectLocale = (cold: ColdGameSnapshot) => cold.locale;

/** Dedicated Top-Center Layer 4 Biome Mini-Boss HP Bar subscribing only to activeBoss & locale. */
export const BossHealthBar = memo(function BossHealthBar({
  engine,
  isCompactLandscape,
}: BossHealthBarProps) {
  const boss = useEngineHotSlice(engine, selectActiveBoss);
  const locale = useEngineColdSlice(engine, selectLocale);
  if (!boss) return null;

  const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)));

  return (
    <div
      data-testid="hud-boss-bar"
      className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center px-3 ${
        isCompactLandscape
          ? 'top-[max(4.9rem,calc(env(safe-area-inset-top)+4.7rem))]'
          : 'top-[max(7.15rem,calc(env(safe-area-inset-top)+6.85rem))]'
      }`}
    >
      <div
        className={`flex w-full flex-col rounded-xl border bg-[#1a0d08]/55 shadow-md backdrop-blur-[2px] transition-colors ${
          boss.telegraphing
            ? 'border-rose-400/90 ring-1 ring-rose-500/60'
            : boss.enraged
              ? 'border-orange-400/95 ring-1 ring-red-500/75 shadow-[0_0_12px_rgba(239,68,68,0.45)] animate-pulse'
              : 'border-amber-400/45'
        } ${
          isCompactLandscape
            ? 'max-w-[240px] gap-0.5 px-2.5 py-0.5'
            : 'max-w-[400px] gap-1 px-4 py-1.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`truncate font-black text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                isCompactLandscape ? 'text-[10px]' : 'text-sm'
              }`}
            >
              👑 {boss.nameZh}
            </span>
            {boss.enraged ? (
              <span
                data-testid="boss-enraged-badge"
                className={`shrink-0 rounded-full border border-orange-300/80 bg-gradient-to-r from-red-700/95 to-orange-600/95 font-black text-amber-50 shadow-sm ${
                  isCompactLandscape ? 'px-1.5 py-0.25 text-[8.5px]' : 'px-2 py-0.5 text-[11px]'
                }`}
              >
                {t(locale, 'boss_enraged_badge')}
              </span>
            ) : null}
          </div>
          <span
            className={`shrink-0 font-mono font-black text-rose-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
              isCompactLandscape ? 'text-[9.5px]' : 'text-xs'
            }`}
          >
            {boss.hp} / {boss.maxHp}
          </span>
        </div>
        <div
          className={`w-full overflow-hidden rounded-full border border-[#2b1507]/80 bg-[#140a06]/70 ${
            isCompactLandscape ? 'h-1.5' : 'h-2.5'
          }`}
        >
          <div
            className={`h-full transition-[width] duration-100 ${
              boss.telegraphing
                ? 'bg-gradient-to-r from-[#f97316] via-[#ef4444] to-[#fde047]'
                : boss.enraged
                  ? 'bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#fb923c]'
                  : 'bg-gradient-to-r from-[#991b1b] via-[#dc2626] to-[#f59e0b]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
});
