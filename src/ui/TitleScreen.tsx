import { ART_ASSETS, CORE_SPRITES } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterKitchen: () => void;
  readonly onReplayIntro: () => void;
  readonly onResetSave: () => void;
}

/** Cozy hand-drawn illustrated Title Screen backed by title_hero.jpg key art. */
export function TitleScreen({
  snapshot,
  onEnterKitchen,
  onReplayIntro,
  onResetSave,
}: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;
  const hasProgress = snapshot.hasExistingSaveProgress;

  return (
    <div className="pointer-events-auto relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* Full-bleed hand-drawn Chef Knight key art backdrop */}
      <img
        src={ART_ASSETS.titleHero}
        alt="Chef Knight Key Art"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#1a0f08]/92 via-[#1a0f08]/30 to-[#1a0f08]/60" />

      {/* Center-bottom warm wooden tavern signboard & play controls */}
      <div className="relative z-10 mt-auto mb-7 flex w-full max-w-xl flex-col items-center px-4">
        <div className="ck-parchment relative flex w-full flex-col items-center rounded-3xl px-7 py-5 text-center">
          {/* Decorative wooden header badge */}
          <div className="ck-wood-pill -mt-9 mb-2 flex items-center gap-2 rounded-full px-4 py-1 text-xs font-bold tracking-wide text-amber-200">
            <img
              src={CORE_SPRITES.chefKnight}
              alt=""
              className="h-5 w-5 object-contain"
            />
            <span>v1.0 原版手绘 1:1 复刻 · Chef Knight</span>
          </div>

          <h1 className="text-3xl font-black tracking-tight text-[#3b200c] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
            地牢大厨 · Chef Knight
          </h1>
          <p className="mt-1.5 max-w-md text-xs font-medium text-[#6b4226]">
            挥舞锅铲深入四大手绘洞窟采集怪物食材，回温馨哥布林小馆烹煮 16 道美味料理，点亮四向铸铁炉灶技能树！
          </p>

          <div className="mt-3 flex flex-wrap justify-center gap-2 font-mono text-[11px] font-bold">
            <span className="rounded-lg border-2 border-[#5c361a] bg-[#f3e1bc] px-2.5 py-0.5 text-[#3b200c]">
              {counts.biomes} 区 · {counts.enemies} 怪 · {counts.recipes} 菜
            </span>
            <span className="rounded-lg border-2 border-[#5c361a] bg-[#f3e1bc] px-2.5 py-0.5 text-[#3b200c]">
              炉灶树 {counts.skillNodes} 节点
            </span>
            <span className="rounded-lg border-2 border-[#5c361a] bg-[#f3e1bc] px-2.5 py-0.5 text-[#78350f]">
              🏆 成就 {snapshot.unlockedAchievements.length}/{counts.achievements}
            </span>
            <span
              className={`rounded-lg border-2 px-2.5 py-0.5 ${
                ok
                  ? 'border-[#166534] bg-[#dcfce7] text-[#14532d]'
                  : 'border-[#991b1b] bg-[#fee2e2] text-[#7f1d1d]'
              }`}
            >
              Data: {ok ? 'OK' : 'FAIL'}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onEnterKitchen}
              className="ck-gold-btn rounded-xl px-7 py-2.5 text-sm font-black tracking-wide"
            >
              {hasProgress ? '继续大厨冒险' : '进入大厨厨房'}
            </button>
            {snapshot.introSeen && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="ck-wood-btn rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                📖 重看序章漫画
              </button>
            )}
            {hasProgress && (
              <button
                type="button"
                onClick={onResetSave}
                className="ck-crimson-btn rounded-xl px-4 py-2.5 text-xs font-bold"
              >
                清空存档重开
              </button>
            )}
          </div>

          <p className="mt-3 text-[11px] font-medium text-[#7c5130]">
            WASD 移动 · 左键 /{' '}
            <kbd className="rounded border border-[#8c5a32] bg-[#fff8e7] px-1.5 py-0.5 font-mono text-[#3b200c]">
              Space
            </kbd>{' '}
            挥砍 ·{' '}
            <kbd className="rounded border border-[#8c5a32] bg-[#fff8e7] px-1.5 py-0.5 font-mono text-[#3b200c]">
              E
            </kbd>{' '}
            交互 ·{' '}
            <kbd className="rounded border border-[#8c5a32] bg-[#fff8e7] px-1.5 py-0.5 font-mono text-[#3b200c]">
              F1
            </kbd>{' '}
            调试面板
          </p>
        </div>
      </div>
    </div>
  );
}
