import { BIOMES_BY_ID, type ControlMode } from '@/data';
import type { GameSceneState, ReadonlyGameSnapshot } from '@/game/core';

interface HUDProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly debugOpen: boolean;
  readonly onGoToScene: (scene: GameSceneState) => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onSetAutoAttack: (enabled: boolean) => void;
  readonly onToggleDebug: () => void;
}

/**
 * Top HUD overlay + bottom contextual interaction prompt for M2.
 */
export function HUD({
  snapshot,
  debugOpen,
  onGoToScene,
  onSetControlMode,
  onSetAutoAttack,
  onToggleDebug,
}: HUDProps) {
  const biome = BIOMES_BY_ID.get(snapshot.run.biomeId);
  const isPlayable = snapshot.scene === 'kitchen' || snapshot.scene === 'dungeon';
  const hpRatio =
    snapshot.player.maxHp > 0
      ? Math.max(0, Math.min(1, snapshot.player.hp / snapshot.player.maxHp))
      : 0;

  return (
    <>
      <header
        className={`pointer-events-none fixed top-0 left-0 z-30 flex items-center justify-between gap-2 p-3 transition-[right] ${
          debugOpen ? 'right-[21.5rem]' : 'right-0'
        }`}
      >
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/85 px-3 py-1.5 text-xs backdrop-blur">
          <span className="font-semibold text-amber-300">
            {snapshot.scene === 'dungeon'
              ? `${biome?.nameZh ?? snapshot.run.biomeId} ${snapshot.run.layerIndex}/4`
              : snapshot.scene === 'kitchen'
                ? '大厨厨房 · Kitchen'
                : `场景：${snapshot.scene.toUpperCase()}`}
          </span>

          {snapshot.scene === 'dungeon' && (
            <>
              <span className="text-stone-600">|</span>
              <div
                data-testid="hud-hp"
                className="flex items-center gap-1.5 font-mono"
              >
                <span className="text-rose-400">❤️</span>
                <div className="h-2.5 w-20 overflow-hidden rounded-full bg-stone-800">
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
                ⚔️ 击败 {snapshot.run.enemiesDefeated}
              </span>
            </>
          )}

          <span className="text-stone-600">|</span>
          <span data-testid="hud-gold" className="font-mono text-amber-200">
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
          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onSetAutoAttack(!snapshot.autoAttack)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
                snapshot.autoAttack
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : 'border-stone-700 bg-stone-950/85 text-stone-300 hover:border-amber-500/60'
              }`}
              title="开启后将按攻速自动挥砍"
            >
              🔪 自动挥砍: {snapshot.autoAttack ? '开' : '关'}
            </button>
          )}
          {isPlayable && (
            <button
              type="button"
              onClick={() =>
                onSetControlMode(
                  snapshot.controlMode === 'wasd_mouse'
                    ? 'mouse_only'
                    : 'wasd_mouse',
                )
              }
              className="rounded-lg border border-stone-700 bg-stone-950/85 px-2.5 py-1.5 text-xs text-stone-200 transition hover:border-amber-500/60"
              title="切换移动方式（键鼠 / 纯鼠标跟随）"
            >
              {snapshot.controlMode === 'wasd_mouse'
                ? '⌨️ 键鼠模式'
                : '🖱️ 纯鼠标模式'}
            </button>
          )}
          {snapshot.scene === 'kitchen' && (
            <button
              type="button"
              onClick={() => onGoToScene('dungeon')}
              className="rounded-lg border border-amber-500/60 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
            >
              ⚔️ 下地牢（菌菇前厅）
            </button>
          )}
          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onGoToScene('kitchen')}
              className="rounded-lg border border-stone-600 bg-stone-900/90 px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-amber-500/60"
            >
              🍲 返回厨房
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
                ? '左键点击 / 按住扇形挥砍（可开自动挥砍）· 击杀蘑菇/番茄拾取专属食材 · E 或点击返回厨房'
                : snapshot.controlMode === 'wasd_mouse'
                  ? 'WASD / 方向键移动 · 鼠标瞄准 · E 或点击工位/地牢入口'
                  : '纯鼠标模式：主角平滑跟随光标移动 · E 或点击工位/地牢入口'}
            </div>
          )}
        </div>
      )}
    </>
  );
}
