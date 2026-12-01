import { ART_ASSETS } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly onEnterKitchen: () => void;
  readonly onReplayIntro: () => void;
  readonly onResetSave: () => void;
}

/** Official cel-shaded Title Screen with metallic serving cloche & carved wooden shield crest (steam_header.jpg). */
export function TitleScreen({
  snapshot,
  onEnterKitchen,
  onReplayIntro,
  onResetSave,
}: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;
  const hasProgress = snapshot.hasExistingSaveProgress;

  return (
    <div className="pointer-events-auto relative flex h-full w-full flex-col items-center justify-between overflow-hidden py-7">
      {/* Full-bleed cel-shaded Chef Knight key art backdrop */}
      <img
        src={ART_ASSETS.titleHero}
        alt="Chef Knight Key Art"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#130e12]/55 via-[#130e12]/15 to-[#130e12]/88" />

      {/* Top-Center Iconic Metallic Serving Cloche & Gold-Trimmed Wooden Shield Logo */}
      <div className="relative z-10 mt-1 flex flex-col items-center">
        <div className="relative flex flex-col items-center">
          {/* Metallic silver cloche dome with golden sparkles */}
          <svg
            viewBox="0 0 360 120"
            className="h-24 w-72 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          >
            {/* Cloche top knob */}
            <circle cx="180" cy="22" r="12" fill="#9ea6b0" stroke="#1b1416" strokeWidth="5" />
            <circle cx="177" cy="18" r="4" fill="#e2e8f0" />
            {/* Rounded steel serving dome */}
            <path
              d="M52 114 C56 44 106 24 180 24 C254 24 304 44 308 114 Z"
              fill="#9ba3ad"
              stroke="#1b1416"
              strokeWidth="6"
            />
            <path
              d="M66 108 C72 52 116 34 180 34 C236 34 276 50 288 94 C264 58 226 44 176 44 C122 44 82 66 66 108 Z"
              fill="#cfd6de"
              opacity="0.72"
            />
            <ellipse cx="222" cy="48" rx="18" ry="6" transform="rotate(14 222 48)" fill="#ffffff" opacity="0.85" />
            {/* Warm gold sparkles */}
            <path d="M36 46 L40 34 L44 46 L56 50 L44 54 L40 66 L36 54 L24 50 Z" fill="#fde047" />
            <path d="M318 62 L321 52 L324 62 L334 65 L324 68 L321 78 L318 68 L308 65 Z" fill="#fb923c" />
          </svg>

          {/* Carved Wooden Shield Banner with Gold Rim */}
          <div className="-mt-11 flex flex-col items-center rounded-2xl border-[4px] border-[#f3c14b] bg-gradient-to-b from-[#8b5229] via-[#74411e] to-[#593014] px-9 py-3 text-center shadow-[0_0_0_4px_#1b1416,0_12px_28px_rgba(0,0,0,0.75)]">
            <h1 className="font-serif text-4xl font-black tracking-wide text-[#fcf2d6] drop-shadow-[0_3px_0_#1b1416]">
              CHEF KNIGHT
            </h1>
            <div className="mt-0.5 text-sm font-black tracking-[0.22em] text-[#fde68a] drop-shadow-[0_2px_0_#1b1416]">
              地 牢 大 厨
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Compact Wooden Tavern Play Panel */}
      <div className="relative z-10 flex w-full max-w-lg flex-col items-center px-4">
        <div className="ck-parchment flex w-full flex-col items-center rounded-3xl px-6 py-4 text-center">
          <p className="text-xs font-bold text-[#5c361a]">
            挥舞菜刀深入四大暗黑手绘地牢采集怪物食材，回地下厨房烹煮 16 道美味料理，点亮四向羊皮卷技能树！
          </p>

          <div className="mt-2.5 flex flex-wrap justify-center gap-2 font-mono text-[11px] font-bold">
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2.5 py-0.5 text-[#2b1507]">
              {counts.biomes} 区 · {counts.enemies} 怪 · {counts.recipes} 菜
            </span>
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2.5 py-0.5 text-[#2b1507]">
              技能卷 {counts.skillNodes} 节点
            </span>
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2.5 py-0.5 text-[#78350f]">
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

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onEnterKitchen}
              className="ck-gold-btn rounded-xl px-8 py-2.5 text-sm font-black tracking-wide"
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

          <p className="mt-2.5 text-[11px] font-medium text-[#6b4226]">
            WASD / 手柄移动 · 鼠标瞄准 ·{' '}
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
