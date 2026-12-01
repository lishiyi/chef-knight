import {
  MOVE_SPEED_MULT_MAX,
  MOVE_SPEED_MULT_MIN,
  TIME_SCALE_OPTIONS,
} from '@/config/constants';
import { FEATURE_FLAG_META } from '@/config/featureFlags';
import type { ReadonlyGameSnapshot } from '@/game/core';
import type { DebugActions } from './debugActions';

interface DebugPanelProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly actions: DebugActions;
}

/**
 * Right-side collapsible developer debug panel toggled by F1 or Backquote (`).
 * First complete M4 edition: telemetry, combat survival, flow/timer/layer control,
 * resources/currencies, speed/timeScale, and Feature Flags.
 */
export function DebugPanel({
  open,
  onClose,
  snapshot,
  actions,
}: DebugPanelProps) {
  if (!open) {
    return null;
  }

  const { diagnostics, featureFlags, player, camera, arena, run } = snapshot;
  const validation = diagnostics.dataValidation;
  const inDungeon = snapshot.scene === 'dungeon';

  return (
    <aside
      data-testid="debug-panel"
      className="fixed top-3 right-3 bottom-3 z-50 flex w-80 flex-col overflow-hidden rounded-xl border border-amber-500/40 bg-stone-950/95 text-xs text-stone-200 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between border-b border-stone-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-semibold tracking-wide text-amber-300">
            Chef Knight Debug
          </span>
          <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
            F1 / `
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-1.5 py-0.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {/* Runtime Diagnostics & Spatial Telemetry */}
        <section className="space-y-1.5">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            引擎与状态监控
          </h3>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-stone-800 bg-stone-900/70 p-2 font-mono">
            <div>
              FPS: <span className="text-emerald-400">{diagnostics.fps}</span>
            </div>
            <div>
              FSM: <span className="text-amber-300">{snapshot.scene}</span>
            </div>
            <div data-testid="debug-hp">
              HP:{' '}
              <span className="text-rose-300">
                {player.hp}/{player.maxHp}
              </span>
            </div>
            <div data-testid="debug-kills">
              Kills: <span className="text-amber-200">{run.enemiesDefeated}</span>
            </div>
            <div data-testid="debug-layer">
              Layer: <span className="text-sky-300">{run.layerIndex}/4</span>
            </div>
            <div data-testid="debug-timer">
              Timer:{' '}
              <span className="text-amber-200">
                {run.timeRemainingSec.toFixed(1)}s
              </span>
            </div>
            <div data-testid="debug-enemies">
              Enemies: <span className="text-orange-300">{diagnostics.enemyCount}</span>
            </div>
            <div data-testid="debug-drops">
              Drops: <span className="text-emerald-300">{diagnostics.lootDropCount}</span>
            </div>
            <div data-testid="debug-chests">
              Chests: <span className="text-emerald-300">{diagnostics.chestCount}</span>
            </div>
            <div data-testid="debug-scrolls">
              Scrolls: <span className="text-violet-300">{diagnostics.scrollCount}</span>
            </div>
            <div data-testid="debug-cooking">
              Cook:{' '}
              <span className="text-amber-300">
                {snapshot.cooking.isCooking
                  ? `${Math.round(snapshot.cooking.progressRatio * 100)}%`
                  : 'Idle'}
              </span>
            </div>
            <div data-testid="debug-goblins">
              Goblins:{' '}
              <span className="text-emerald-300">
                {snapshot.cooking.queuedCustomers}
              </span>
            </div>
            <div className="col-span-2" data-testid="debug-player-pos">
              Player:{' '}
              <span className="text-sky-300">
                ({player.x.toFixed(1)}, {player.y.toFixed(1)})
              </span>
            </div>
            <div className="col-span-2" data-testid="debug-camera-pos">
              Camera:{' '}
              <span className="text-violet-300">
                ({camera.x}, {camera.y}) / {arena.width}×{arena.height}
              </span>
            </div>
            <div data-testid="debug-aim-deg">
              Aim: <span className="text-amber-200">{player.aimAngleDeg}°</span>
            </div>
            <div>
              Run Subs:{' '}
              <span className="text-stone-100">{diagnostics.runListenerCount}</span>
            </div>
            <div className="col-span-2">
              resetRun() 次数:{' '}
              <span className="text-sky-300">{diagnostics.runResetCount}</span>
            </div>
          </div>
        </section>

        {/* M4 Flow, Timer & Layer Control */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            流程与倒计时控制
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => actions.setTimerFrozen(!diagnostics.timerFrozen)}
              className={`rounded border px-2 py-1.5 text-[11px] transition ${
                diagnostics.timerFrozen
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-stone-700 bg-stone-900 text-stone-300'
              }`}
            >
              ❄️ 冻结倒计时: {diagnostics.timerFrozen ? '开' : '关'}
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.addRunTime(15)}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60 disabled:opacity-40"
            >
              ⏱ +15s 延长
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.skipToNextLayer()}
              className="rounded border border-sky-700/70 bg-sky-950/60 px-2 py-1.5 text-[11px] text-sky-200 transition hover:bg-sky-900/70 disabled:opacity-40"
            >
              ⬇️ 跳下一层 / 刷大宝箱
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.forceTimeout()}
              className="rounded border border-amber-700/70 bg-amber-950/60 px-2 py-1.5 text-[11px] text-amber-200 transition hover:bg-amber-900/70 disabled:opacity-40"
            >
              ⏹ 立即超时结算
            </button>
          </div>
        </section>

        {/* Combat Survival Controls */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            战斗与刷怪测试
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => actions.setGodMode(!diagnostics.godMode)}
              className={`rounded border px-2 py-1.5 text-[11px] transition ${
                diagnostics.godMode
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                  : 'border-stone-700 bg-stone-900 text-stone-300'
              }`}
            >
              🛡️ 无敌锁血: {diagnostics.godMode ? '开' : '关'}
            </button>
            <button
              type="button"
              onClick={() => actions.setOneHitKill(!diagnostics.oneHitKill)}
              className={`rounded border px-2 py-1.5 text-[11px] transition ${
                diagnostics.oneHitKill
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-stone-700 bg-stone-900 text-stone-300'
              }`}
            >
              ⚡ 一刀秒杀: {diagnostics.oneHitKill ? '开' : '关'}
            </button>
            <button
              type="button"
              onClick={() => actions.healPlayerFull()}
              className="rounded border border-rose-700/70 bg-rose-950/60 px-2 py-1.5 text-[11px] text-rose-200 transition hover:bg-rose-900/70"
            >
              ❤️ 一键满血
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.clearScreenEnemies()}
              className="rounded border border-orange-700/70 bg-orange-950/60 px-2 py-1.5 text-[11px] text-orange-200 transition hover:bg-orange-900/70 disabled:opacity-40"
            >
              💥 一键清屏
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.spawnEnemy('mushroom')}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60 disabled:opacity-40"
            >
              + 召唤蘑菇
            </button>
            <button
              type="button"
              disabled={!inDungeon}
              onClick={() => actions.spawnEnemy('tomato')}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60 disabled:opacity-40"
            >
              + 召唤番茄
            </button>
          </div>
        </section>

        {/* Resources, Currencies & Recipes */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            资源、三货币与菜谱
          </h3>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => actions.grantCurrency('gold', 50)}
              className="rounded border border-amber-700/60 bg-amber-950/40 px-1.5 py-1.5 text-[11px] text-amber-200 transition hover:bg-amber-900/50"
            >
              +50 🪙
            </button>
            <button
              type="button"
              onClick={() => actions.grantCurrency('greenGems', 5)}
              className="rounded border border-emerald-700/60 bg-emerald-950/40 px-1.5 py-1.5 text-[11px] text-emerald-200 transition hover:bg-emerald-900/50"
            >
              +5 💚
            </button>
            <button
              type="button"
              onClick={() => actions.grantCurrency('redGems', 5)}
              className="rounded border border-rose-700/60 bg-rose-950/40 px-1.5 py-1.5 text-[11px] text-rose-200 transition hover:bg-rose-900/50"
            >
              +5 ♦️
            </button>
            <button
              type="button"
              onClick={() => actions.grantIngredient('mushroom', 5)}
              className="rounded border border-stone-700 bg-stone-900 px-1.5 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60"
            >
              +5 🍄
            </button>
            <button
              type="button"
              onClick={() => actions.grantIngredient('tomato', 5)}
              className="rounded border border-stone-700 bg-stone-900 px-1.5 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60"
            >
              +5 🍅
            </button>
            <button
              type="button"
              onClick={() => actions.grantIngredient('spider_egg', 5)}
              className="rounded border border-stone-700 bg-stone-900 px-1.5 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60"
            >
              +5 🥚
            </button>
          </div>
          <button
            type="button"
            onClick={() => actions.unlockBiome1Recipes()}
            className="w-full rounded border border-violet-700/70 bg-violet-950/60 px-2 py-1.5 text-[11px] text-violet-200 transition hover:bg-violet-900/70"
          >
            📖 解锁 1 区全部菜谱（4 道）
          </button>
        </section>

        {/* Movement & TimeScale */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
              倍速、移速与重置
            </h3>
            <span className="font-mono text-amber-300">
              移速 {player.moveSpeedMult.toFixed(1)}x
            </span>
          </div>
          <input
            type="range"
            aria-label="移速倍率"
            min={MOVE_SPEED_MULT_MIN}
            max={MOVE_SPEED_MULT_MAX}
            step={0.5}
            value={player.moveSpeedMult}
            onChange={(e) => actions.setMoveSpeedMultiplier(Number(e.target.value))}
            className="w-full accent-amber-500"
          />
          <div className="grid grid-cols-4 gap-1">
            {TIME_SCALE_OPTIONS.map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => actions.setTimeScale(scale)}
                className={`rounded border px-2 py-1 font-mono transition ${
                  diagnostics.timeScale === scale
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-stone-700 bg-stone-900 text-stone-300 hover:border-stone-500'
                }`}
              >
                {scale}x
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => actions.togglePause(!diagnostics.paused)}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-stone-200 transition hover:border-amber-500/60"
            >
              {diagnostics.paused ? '▶ 继续循环' : '⏸ 暂停循环'}
            </button>
            <button
              type="button"
              onClick={() => actions.resetRun()}
              className="rounded border border-sky-700/70 bg-sky-950/60 px-2 py-1.5 text-sky-200 transition hover:bg-sky-900/70"
            >
              ↺ resetRun()
            </button>
          </div>

          <button
            type="button"
            onClick={() => actions.clearSave()}
            className="w-full rounded border border-rose-800/80 bg-rose-950/60 px-2 py-1.5 text-rose-200 transition hover:bg-rose-900/70"
          >
            🗑 清空本地存档（SaveManager.clear）
          </button>
        </section>

        {/* Data Validation */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
              src/data/ 校验
            </h3>
            <span
              className={
                validation.ok
                  ? 'rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-emerald-300'
                  : 'rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-rose-300'
              }
            >
              {validation.ok ? 'PASS' : `${validation.errors.length} ERRORS`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 rounded-lg border border-stone-800 bg-stone-900/70 p-2 font-mono text-[11px] text-stone-300">
            <div>Biomes: {validation.counts.biomes}</div>
            <div>Enemies: {validation.counts.enemies}</div>
            <div>Ingredients: {validation.counts.ingredients}</div>
            <div>Recipes: {validation.counts.recipes}</div>
            <div>Skill Nodes: {validation.counts.skillNodes}</div>
            <div>Signatures: {validation.counts.signatureSkills}</div>
            <div>Quests: {validation.counts.questTemplates}</div>
            <div>Achievements: {validation.counts.achievements}</div>
          </div>
        </section>

        {/* Feature Flags (v1.0 default all false) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
              Feature Flags（默认全关）
            </h3>
            <button
              type="button"
              onClick={() => actions.resetAllFeatureFlags()}
              className="text-[11px] text-amber-400 hover:underline"
            >
              全部关闭
            </button>
          </div>
          <div className="space-y-1.5">
            {FEATURE_FLAG_META.map((flag) => {
              const checked = featureFlags[flag.key];
              return (
                <label
                  key={flag.key}
                  className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-stone-800 bg-stone-900/60 p-2 hover:border-stone-700"
                >
                  <div>
                    <div className="font-medium text-stone-200">{flag.labelZh}</div>
                    <div className="text-[10px] text-stone-500">{flag.phase}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      actions.setFeatureFlag(flag.key, e.target.checked)
                    }
                    className="mt-0.5 accent-amber-500"
                  />
                </label>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}
