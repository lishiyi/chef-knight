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
  readonly onOpenAchievements: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleMuted: () => void;
  readonly onToggleDebug: () => void;
}

const SIGNATURE_ICONS: Record<SignatureSkillId, { readonly icon: string; readonly label: string }> = {
  chain_lightning: { icon: '⚡', label: '连锁闪电' },
  rolling_pin: { icon: '🥖', label: '擀面杖' },
  schnitzel_hammer: { icon: '🔨', label: '重锤' },
  spinning_spatulas: { icon: '🍳', label: '旋铲' },
};

/**
 * Full v1.0 Top HUD overlay (3 currencies, countdown bar, layer progress, signature badges,
 * quests, skill tree, biome picker, achievements, mute) + bottom contextual prompt.
 */
export function HUD({
  snapshot,
  debugOpen,
  onGoToScene,
  onOpenQuests,
  onOpenSkillTree,
  onOpenBiomes,
  onOpenAchievements,
  onSetControlMode,
  onSetAutoAttack,
  onToggleMuted,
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
                <div className="h-2 w-14 overflow-hidden rounded-full bg-stone-800">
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

        <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1.5 whitespace-nowrap">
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
                onClick={() =>
                  onSetControlMode(
                    snapshot.controlMode === 'wasd_mouse'
                      ? 'mouse_only'
                      : 'wasd_mouse',
                  )
                }
                className="rounded-lg border border-stone-700 bg-stone-950/85 px-2 py-1.5 text-xs text-stone-200 transition hover:border-amber-500/60"
                title="切换移动方式（键鼠 / 纯鼠标跟随）"
              >
                {snapshot.controlMode === 'wasd_mouse' ? '键鼠' : '纯鼠'}
              </button>

              <button
                type="button"
                data-testid="hud-mute-btn"
                onClick={onToggleMuted}
                className="rounded-lg border border-stone-700 bg-stone-950/85 px-2 py-1.5 text-xs text-stone-200 transition hover:border-amber-500/60"
                title="切换 Web Audio 音效静音"
              >
                {snapshot.muted ? '🔇' : '🔊'}
              </button>
            </>
          )}

          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onGoToScene('kitchen')}
              className="rounded-lg border border-stone-600 bg-stone-900/90 px-2.5 py-1.5 text-xs font-medium text-stone-200 transition hover:border-amber-500/60"
            >
              🍲 返回厨房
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

      {/* Dungeon Countdown Bar + Active Signature Skills strip */}
      {snapshot.scene === 'dungeon' && (
        <div
          data-testid="hud-timer"
          className={`pointer-events-none fixed top-14 left-0 z-30 flex flex-col items-center gap-1.5 px-4 transition-[right] ${
            debugOpen ? 'right-[21.5rem]' : 'right-0'
          }`}
        >
          <div className="flex w-72 items-center gap-2.5 rounded-xl border border-stone-700/80 bg-stone-950/88 px-3 py-1.5 text-xs shadow-lg backdrop-blur">
            <span className={lowTime ? 'animate-pulse text-rose-400' : 'text-amber-300'}>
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
              {snapshot.unlockedSignatureSkills.map((sid) => (
                <span
                  key={sid}
                  className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-200"
                >
                  {SIGNATURE_ICONS[sid].icon} {SIGNATURE_ICONS[sid].label}
                </span>
              ))}
            </div>
          )}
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
                ? '躲避区域机关与弹幕 · 聚怪清群开启下层传送门 · 第 4 层大宝箱解锁下一生态区域'
                : '靠近大锅烹煮 · 端至柜台卖给哥布林 · 点击🔥技能树永久强化与雇佣哥布林帮手'}
            </div>
          )}
        </div>
      )}
    </>
  );
}
