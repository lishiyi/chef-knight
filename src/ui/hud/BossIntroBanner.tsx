import { type CSSProperties, memo, useEffect, useRef, useState } from 'react';
import {
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSSES,
  type BiomeId,
  type BossId,
  getBossSpriteUrl,
  type Locale,
  t,
} from '@/data';
import type { ActiveBossSnapshot, GameSceneState } from '@/game/core';

export interface BossIntroBannerProps {
  readonly boss: ActiveBossSnapshot | null;
  readonly biomeId: BiomeId;
  readonly layerIndex: 1 | 2 | 3 | 4;
  readonly runActive: boolean;
  readonly scene: GameSceneState;
  readonly enemiesDefeated: number;
  readonly isCompactLandscape: boolean;
  readonly locale?: Locale;
}

interface ActiveBannerState {
  readonly seq: number;
  readonly bossId: BossId | null;
  readonly bossName: string;
  readonly auraRgb: string;
}

const FULL_DURATION_MS = 950;
const REDUCED_MOTION_DURATION_MS = 550;

/**
 * Non-blocking storybook diagonal pennant banner triggered once per Boss encounter
 * when transitioning from no alive Boss to an alive Boss in the current run/layer.
 */
export const BossIntroBanner = memo(function BossIntroBanner({
  boss,
  biomeId,
  layerIndex,
  runActive,
  scene,
  enemiesDefeated,
  isCompactLandscape,
  locale = 'zh',
}: BossIntroBannerProps) {
  const [banner, setBanner] = useState<ActiveBannerState | null>(null);
  const shownKeysRef = useRef<Set<string>>(new Set());
  const prevAliveRef = useRef(false);
  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRunRef = useRef({
    scene,
    runActive,
    biomeId,
    layerIndex,
    enemiesDefeated,
  });

  useEffect(() => {
    const prev = prevRunRef.current;
    const isRunReset =
      scene !== 'dungeon' ||
      !runActive ||
      prev.scene !== scene ||
      !prev.runActive ||
      prev.biomeId !== biomeId ||
      layerIndex < prev.layerIndex ||
      enemiesDefeated < prev.enemiesDefeated;

    prevRunRef.current = {
      scene,
      runActive,
      biomeId,
      layerIndex,
      enemiesDefeated,
    };

    if (isRunReset) {
      shownKeysRef.current.clear();
      prevAliveRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setBanner(null);
      if (scene !== 'dungeon' || !runActive) {
        return;
      }
    }

    const isBossAlive = boss !== null && boss.hp > 0;
    const wasAlive = prevAliveRef.current;
    prevAliveRef.current = isBossAlive;

    if (!wasAlive && isBossAlive && boss) {
      const bossDef =
        BIOME_BOSSES.find((b) => b.nameZh === boss.nameZh) ??
        BIOME_BOSS_BY_BIOME.get(biomeId) ??
        null;
      const encounterKey = `${biomeId}:${layerIndex}:${bossDef?.id ?? boss.nameZh}`;
      if (shownKeysRef.current.has(encounterKey)) {
        return;
      }
      shownKeysRef.current.add(encounterKey);

      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const durationMs = prefersReduced ? REDUCED_MOTION_DURATION_MS : FULL_DURATION_MS;

      seqRef.current += 1;
      setBanner({
        seq: seqRef.current,
        bossId: bossDef?.id ?? null,
        bossName: boss.nameZh,
        auraRgb: bossDef?.auraRgb ?? '245,158,11',
      });

      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setBanner(null);
      }, durationMs);
    }
  }, [boss, biomeId, layerIndex, runActive, scene, enemiesDefeated]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    },
    [],
  );

  if (!banner) return null;

  const spriteUrl = banner.bossId ? getBossSpriteUrl(banner.bossId) : null;

  return (
    <div
      key={banner.seq}
      data-testid="boss-intro-banner"
      aria-hidden="true"
      className={`pointer-events-none fixed right-0 left-0 z-30 flex justify-center overflow-visible select-none ${
        isCompactLandscape
          ? 'top-[max(7.1rem,calc(env(safe-area-inset-top)+6.8rem))] px-4'
          : 'top-[max(11.35rem,calc(env(safe-area-inset-top)+11rem))] px-6'
      }`}
    >
      <div
        className={`ck-boss-intro-ribbon ck-boss-intro-band pointer-events-none relative flex items-center justify-center overflow-hidden rounded-sm ${
          isCompactLandscape
            ? 'h-13 w-full max-w-[340px] gap-3 px-4'
            : 'h-20 w-full max-w-[520px] gap-4 px-7'
        }`}
        style={{ '--ck-boss-aura-rgb': banner.auraRgb } as CSSProperties}
      >
        {/* Subtle inset warm-gold hairline rails */}
        <span
          className="pointer-events-none absolute inset-x-3 top-1.5 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute inset-x-3 bottom-1.5 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
          aria-hidden="true"
        />

        {/* Left: Zoomed & Cropped Boss Sprite Silhouette Medallion */}
        {spriteUrl && (
          <div
            className={`ck-boss-intro-left pointer-events-none relative shrink-0 overflow-hidden rounded-xl border-2 border-amber-300/80 bg-[#1a0b09]/85 shadow-[inset_0_0_12px_rgba(0,0,0,0.75),0_2px_8px_rgba(0,0,0,0.55)] ${
              isCompactLandscape ? 'h-10 w-12' : 'h-15 w-18'
            }`}
          >
            <img
              src={spriteUrl}
              alt=""
              draggable={false}
              className="pointer-events-none h-full w-full scale-135 object-contain object-center drop-shadow-[0_0_8px_rgba(251,191,36,0.55)]"
            />
          </div>
        )}

        {/* Right: Storybook Ink-Stroked Boss Name & Subtitle */}
        <div className="ck-boss-intro-right pointer-events-none flex min-w-0 flex-col items-start text-left">
          <span
            className={`font-black tracking-[0.18em] text-amber-300 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
              isCompactLandscape ? 'text-[9.5px] leading-tight' : 'text-xs leading-tight'
            }`}
          >
            {t(locale, 'boss_intro_subtitle')}
          </span>
          <span
            className={`ck-boss-intro-title-stroke truncate font-serif font-black tracking-wide text-[#fff8e7] ${
              isCompactLandscape ? 'text-base leading-tight' : 'text-2xl leading-tight'
            }`}
          >
            {banner.bossName}
          </span>
        </div>
      </div>
    </div>
  );
});
