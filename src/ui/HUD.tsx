import {
  ACHIEVEMENTS,
  BIOMES_BY_ID,
  type ControlMode,
  type SignatureSkillId,
} from '@/data';
import type { GameSceneState, ReadonlyGameSnapshot } from '@/game/core';

interface HUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly debugOpen: boolean;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onOpenQuests: () => void;
  readonly onOpenSkillTree: () => void;
  readonly onOpenBiomes: () => void;
  readonly onOpenCooking: () => void;
  readonly onOpenAchievements: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleMuted: () => void;
  readonly onToggleBgm: () => void;
  readonly onToggleDebug: () => void;
}

const SIGNATURE_ICONS: Record<
  SignatureSkillId,
  { readonly icon: string; readonly label: string }
> = {
  chain_lightning: { icon: '⚡', label: '连锁闪电' },
  rolling_pin: { icon: '🥖', label: '擀面杖' },
  schnitzel_hammer: { icon: '🔨', label: '重锤' },
  spinning_spatulas: { icon: '🍳', label: '旋铲' },
};

const CONTROL_MODE_CYCLE: Record<
  ControlMode,
  { readonly label: string; readonly next: ControlMode; readonly title: string }
> = {
  wasd_mouse: {
    label: '键鼠',
    next: 'mouse_only',
    title: '当前：WASD 移动 + 鼠标瞄准（点击切换纯鼠标）',
  },
  mouse_only: {
    label: '纯鼠',
    next: 'keyboard_only',
    title: '当前：纯鼠标跟随移动（点击切换纯键盘）',
  },
  keyboard_only: {
    label: '纯键',
    next: 'wasd_mouse',
    title: '当前：纯键盘移动与自动转向 + Space/J 攻击（点击切换键鼠）',
  },
};

/**
 * Full v1.0 Top HUD overlay (3 currencies, countdown bar, layer progress, live signature
 * cooldowns, quests, skill tree, biome picker, achievements toast, layer banner, BGM/mute).
 */
export function HUD({
  snapshot,
  debugOpen,
  onGoToScene,
  onOpenQuests,
  onOpenSkillTree,
  onOpenBiomes,
  onOpenCooking,
  onOpenAchievements,
  onSetControlMode,
  onSetAutoAttack,
  onToggleMuted,
  onToggleBgm,
  onToggleDebug,
}: HUDProps) {
  const activeBiome = BIOMES_BY_ID.get(
    snapshot.scene === 'dungeon'
      ? snapshot.run.biomeId
      : snapshot.selectedBiomeId,
  );
  const isPlayable = snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon';
  const hpRatio =
    snapshot.player.maxHp > 0
      ? Math.max(0, Math.min(1, snapshot.player.hp / snapshot.player.maxHp))
      : 0;
  const timerRatio =
    snapshot.run.durationSec > 0
      ? Math.max(
          0,
          Math.min(1, snapshot.run.timeRemainingSec / snapshot.run.durationSec),
        )
      : 0;
  const lowTime = snapshot.run.timeRemainingSec <= 5;
  const midTime = snapshot.run.timeRemainingSec <= 10;
  const modeInfo = CONTROL_MODE_CYCLE[snapshot.controlMode];

  return (
    <>
      <header
        className={`pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-2 p-3 transition-[right] ${
          debugOpen ? 'right-[21.5rem]' : 'right-0'
        }`}
      >
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-700/80 bg-stone-950/88 px-2.5 py-1.5 text-xs whitespace-nowrap backdrop-blur">
          <span className="font-semibold text-amber-300">
            {snapshot.scene === 'dungeon'
              ? `${activeBiome?.nameZh ?? snapshot.run.biomeId} ${snapshot.run.layerIndex}/4`
              : snapshot.scene === 'kitchen'
                ? '大厨厨房'
                : `场景：${snapshot.scene.toUpperCase()}`}
          </span>

          {snapshot.scene === 'dungeon' && (
            <>
              <span className="text-stone-600">|</span>
              <div
                data-testid="hud-hp"
                className="flex items-center gap-1 font-mono"
              >
                <span className="text-rose-400">❤️</span>
                <div className="h-2 w-12 overflow-hidden rounded-full bg-stone-800">
                  <div
                    className="h-full bg-rose-500 transition-[width]"
                    style={{ width: `${Math.round(hpRatio * 100)}%` }}
                  />
                </div>
                <span className="text-rose-200">
                  {snapshot.player.hp}/{snapshot.player.maxHp}
                </span>
              </div>
              <span className="text-stone-600">|</span>
              <span data-testid="hud-kills" className="font-mono text-amber-200">
                {snapshot.run.bigChestSpawned
                  ? '👑 大宝箱已现'
                  : snapshot.run.layerPortalOpen
                    ? '🌀 传送门已开'
                    : `⚔️ ${snapshot.run.layerKills}/${snapshot.run.layerKillTarget}`}
              </span>
            </>
          )}

          <span className="text-stone-600">|</span>
          <span data-testid="hud-gold" className="font-mono text-amber-200">
            🪙 {snapshot.currencies.gold}
          </span>
          <span data-testid="hud-green-gems" className="font-mono text-emerald-300">
            💚 {snapshot.currencies.greenGems}
          </span>
          <span data-testid="hud-red-gems" className="font-mono text-rose-300">
            ♦️ {snapshot.currencies.redGems}
          </span>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
          {snapshot.scene === 'kitchen' && (
            <>
              <button
                type="button"
                data-testid="hud-skill-tree-btn"
                onClick={onOpenSkillTree}
                className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                🔥 技能树
              </button>
              <button
                type="button"
                data-testid="hud-biomes-btn"
                onClick={onOpenBiomes}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                ⚔️ {activeBiome?.nameZh ?? '下地牢'}
              </button>
              {snapshot.cooking.hasAlternativeCookableRecipe && (
                <button
                  type="button"
                  data-testid="hud-alt-recipe-btn"
                  onClick={onOpenCooking}
                  className="animate-pulse rounded-lg border border-violet-400/70 bg-violet-500/20 px-2 py-1.5 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/30"
                >
                  📖 可切菜谱
                </button>
              )}
            </>
          )}

          {isPlayable && (
            <>
              <button
                type="button"
                data-testid="hud-quests-btn"
                onClick={onOpenQuests}
                className={`relative rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                  snapshot.claimableQuestCount > 0
                    ? 'border-rose-400 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                    : 'border-stone-700 bg-stone-950/85 text-stone-200 hover:border-amber-500/60'
                }`}
              >
                📜 任务
                {snapshot.claimableQuestCount > 0 && (
                  <span
                    data-testid="hud-quests-badge"
                    className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white"
                  >
                    {snapshot.claimableQuestCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="hud-achievements-btn"
                onClick={onOpenAchievements}
                className="rounded-lg border border-stone-700 bg-stone-950/85 px-2 py-1.5 font-mono text-xs text-amber-200 transition hover:border-amber-500/60"
                title="查看 9 项原版成就进度"
              >
                🏆 {snapshot.unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </button>
            </>
          )}

          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onSetAutoAttack(!snapshot.autoAttack)}
              className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                snapshot.autoAttack
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : 'border-stone-700 bg-stone-950/85 text-stone-300 hover:border-amber-500/60'
              }`}
              title="开启后将按攻速自动挥砍"
            >
              🔪 自动: {snapshot.autoAttack ? '开' : '关'}
            </button>
          )}

          {isPlayable && (
            <>
              <button
                type="button"
                data-testid="hud-control-mode-btn"
                onClick={() => onSetControlMode(modeInfo.next)}
                className="rounded-lg border border-stone-700 bg-stone-950/85 px-2 py-1.5 text-xs text-stone-200 transition hover:border-amber-500/60"
                title={modeInfo.title}
              >
                {modeInfo.label}
              </button>

              <button
                type="button"
                data-testid="hud-bgm-btn"
                onClick={onToggleBgm}
                className={`rounded-lg border px-2 py-1.5 font-mono text-[11px] font-semibold transition ${
                  snapshot.bgmEnabled && !snapshot.muted
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-stone-800 bg-stone-950/85 text-stone-500 line-through hover:border-stone-600'
                }`}
                title="切换场景背景音乐（厨房/地牢 Web Audio BGM）"
              >
                BGM
              </button>

              <button
                type="button"
                data-testid="hud-mute-btn"
                onClick={onToggleMuted}
                className="rounded-lg border border-stone-700 bg-stone-950/85 px-1.5 py-1.5 text-xs text-stone-200 transition hover:border-amber-500/60"
                title="切换全局音频静音"
              >
                {snapshot.muted ? '🔇' : '🔊'}
              </button>
            </>
          )}

          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onGoToScene('kitchen')}
              className="rounded-lg border border-stone-600 bg-stone-900/90 px-2 py-1.5 text-xs font-medium text-stone-200 transition hover:border-amber-500/60"
            >
              🍲 厨房
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDebug}
            className="rounded-lg border border-stone-700 bg-stone-950/85 px-2 py-1.5 font-mono text-xs text-stone-300 transition hover:border-amber-500/60 hover:text-amber-200"
          >
            F1
          </button>
        </div>
      </header>

      {/* Dungeon Countdown Bar + Active Signature Skills with Live Cooldown Fill */}
      {snapshot.scene === 'dungeon' && (
        <div
          data-testid="hud-timer"
          className={`pointer-events-none fixed top-14 left-0 z-30 flex flex-col items-center gap-1.5 px-4 transition-[right] ${
            debugOpen ? 'right-[21.5rem]' : 'right-0'
          }`}
        >
          <div className="flex w-72 items-center gap-2.5 rounded-xl border border-stone-700/80 bg-stone-950/88 px-3 py-1.5 text-xs shadow-lg backdrop-blur">
            <span
              className={
                lowTime ? 'animate-pulse text-rose-400' : 'text-amber-300'
              }
            >
              ⏱
            </span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-800">
              <div
                className={`h-full transition-[width] ${
                  lowTime
                    ? 'bg-rose-500'
                    : midTime
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                }`}
                style={{ width: `${Math.round(timerRatio * 100)}%` }}
              />
            </div>
            <span
              className={`w-12 text-right font-mono font-bold ${
                lowTime ? 'text-rose-300' : 'text-stone-100'
              }`}
            >
              {snapshot.run.timeRemainingSec.toFixed(1)}s
            </span>
          </div>

          {snapshot.unlockedSignatureSkills.length > 0 && (
            <div
              data-testid="hud-signatures"
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-stone-950/85 px-2.5 py-1 text-[11px] backdrop-blur"
            >
              {snapshot.unlockedSignatureSkills.map((sid) => {
                const cdRatio = snapshot.run.signatureCooldowns[sid] ?? 0;
                const readyPct = Math.round((1 - cdRatio) * 100);
                return (
                  <span
                    key={sid}
                    className="relative overflow-hidden rounded border border-amber-500/30 bg-stone-900 px-2 py-0.5 text-amber-100"
                  >
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 bg-amber-500/25 transition-[width]"
                      style={{ width: `${readyPct}%` }}
                    />
                    <span className="relative z-10">
                      {SIGNATURE_ICONS[sid].icon} {SIGNATURE_ICONS[sid].label}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {snapshot.layerBanner && (
            <div
              data-testid="layer-banner"
              className="mt-1 rounded-full border border-sky-400/60 bg-stone-950/90 px-4 py-1 text-xs font-bold tracking-wide text-sky-200 shadow-lg backdrop-blur"
            >
              ⚔️ {snapshot.layerBanner.text}
            </div>
          )}
        </div>
      )}

      {/* Steam-style Golden Achievement Unlocked Toast (independent from transient notices) */}
      {snapshot.achievementToast && (
        <div
          data-testid="achievement-toast"
          className={`pointer-events-none fixed bottom-16 z-40 flex items-center gap-2.5 rounded-xl border-2 border-amber-400 bg-stone-950/95 px-4 py-2.5 shadow-[0_0_24px_rgba(245,158,11,0.35)] backdrop-blur transition-[right] ${
            debugOpen ? 'right-[21.75rem]' : 'right-4'
          }`}
        >
          <span className="text-2xl">🏆</span>
          <div>
            <div className="text-[10px] font-bold tracking-wider text-amber-400 uppercase">
              成就解锁 · Achievement Unlocked
            </div>
            <div className="text-xs font-bold text-amber-100">
              {snapshot.achievementToast.name} · {snapshot.achievementToast.nameZh}
            </div>
          </div>
        </div>
      )}

      {/* Bottom contextual interaction prompt, transient notice, and control hint */}
      {isPlayable && (
        <div className="pointer-events-none fixed right-0 bottom-3 left-0 z-30 flex flex-col items-center gap-2 px-4">
          {snapshot.uiNotice && (
            <div
              data-testid="ui-notice"
              className="rounded-xl border border-amber-400/60 bg-stone-950/92 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur"
            >
              {snapshot.uiNotice.text}
            </div>
          )}

          {snapshot.nearbyInteractable ? (
            <div
              data-testid="interact-prompt"
              className="rounded-xl border border-sky-400/60 bg-stone-950/90 px-4 py-2 text-xs font-semibold text-sky-100 shadow-lg backdrop-blur"
            >
              {snapshot.nearbyInteractable.icon}{' '}
              {snapshot.nearbyInteractable.promptZh}
            </div>
          ) : (
            <div className="rounded-lg border border-stone-800/80 bg-stone-950/75 px-3 py-1 text-[11px] text-stone-400 backdrop-blur">
              {snapshot.scene === 'dungeon'
                ? '左键 / Space / J 挥砍 · 跟着边缘箭头找卷轴与传送门 · 第 4 层大宝箱通关解锁下一区域'
                : '靠近大锅烹煮 · 柜台卖菜赚金币 · 走近或点击炉灶/任务板/地牢入口交互'}
            </div>
          )}
        </div>
      )}
    </>
  );
}
