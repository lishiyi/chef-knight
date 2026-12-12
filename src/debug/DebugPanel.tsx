import { MOVE_SPEED_MULT_MAX, MOVE_SPEED_MULT_MIN, TIME_SCALE_OPTIONS } from '@/config/constants';
import { FEATURE_FLAG_META } from '@/config/featureFlags';
import { ACHIEVEMENTS, BIOMES, getCurrencySpriteUrl, RECIPES } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import type { DebugActions } from './debugActions';
import './debug.css';

interface DebugPanelProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly snapshot: ReadonlyGameSnapshot;
  readonly actions: DebugActions;
}

/**
 * Complete Phase 3 Developer Debug Panel toggled via F1 or Backquote (`).
 * Covers combat survival, resource/recipe/currency injection, biome/layer/timer flow,
 * real-time tuning sliders (damage/speed/drop-rate), 9-achievement tracker, and Feature Flags.
 */
export function DebugPanel({ open, onClose, snapshot, actions }: DebugPanelProps) {
  if (!open) {
    return null;
  }

  const {
    diagnostics,
    featureFlags,
    player,
    camera,
    arena,
    run,
    effectiveStats,
    rogueliteCold,
    rogueliteHot,
  } = snapshot;
  const validation = diagnostics.dataValidation;
  const inDungeon = snapshot.scene === 'dungeon';
  const inRoguelite = snapshot.scene === 'roguelite' && rogueliteCold.active;

  return (
    <aside
      data-testid="debug-panel"
      className="fixed top-3 right-3 bottom-3 z-[60] flex w-80 flex-col overflow-hidden rounded-xl border border-amber-500/40 bg-stone-950/95 text-xs text-stone-200 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between border-b border-stone-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-semibold tracking-wide text-amber-300">Chef Knight Debug</span>
          <span className="rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
            v1.2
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
        {/* Roguelite ("Hearth Trial") Debug Section — visible only when roguelite mode is active */}
        {inRoguelite && (
          <section
            data-testid="debug-roguelite-section"
            className="space-y-2 rounded-lg border border-orange-500/50 bg-orange-950/30 p-2.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold tracking-wider text-orange-300 uppercase">
                🔥 灶火试炼 · 肉鸽调试
              </h3>
              <span
                data-testid="debug-rl-wave-status"
                className="rounded bg-orange-900/70 px-1.5 py-0.5 font-mono text-[10px] text-amber-200"
              >
                {rogueliteCold.stageIndex}-{rogueliteCold.floorIndex} ({rogueliteCold.currentWave}/
                {rogueliteCold.totalWaves}) · {rogueliteCold.phase}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px] text-amber-100/90">
              <div data-testid="debug-rl-gold">鲜味币: {rogueliteHot.gold}</div>
              <div>
                计时: {rogueliteHot.waveTimeRemainingSec.toFixed(1)}s / Lv.{rogueliteHot.level}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="debug-rl-add-gold"
                onClick={() => actions.grantRogueliteGold(500)}
                className="rounded border border-amber-500/70 bg-amber-950/70 px-2 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-900/70"
              >
                +500 鲜味币
              </button>
              <button
                type="button"
                data-testid="debug-rl-finish-wave"
                disabled={rogueliteCold.phase !== 'combat'}
                onClick={() => actions.finishRogueliteWave(true)}
                className="rounded border border-emerald-500/70 bg-emerald-950/70 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-900/70 disabled:opacity-40"
              >
                ⚡ 秒结当前波次
              </button>
              <button
                type="button"
                data-testid="debug-rl-jump-1-3"
                onClick={() => actions.jumpRogueliteWave(3)}
                className="rounded border border-rose-600/70 bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200 transition hover:bg-rose-900/70"
              >
                👹 跳 1-3 Boss
              </button>
              <button
                type="button"
                data-testid="debug-rl-jump-2-3"
                onClick={() => actions.jumpRogueliteWave(6)}
                className="rounded border border-rose-600/70 bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200 transition hover:bg-rose-900/70"
              >
                👹 跳 2-3 Boss
              </button>
              <button
                type="button"
                data-testid="debug-rl-jump-8-3"
                onClick={() => actions.jumpRogueliteWave(24)}
                className="col-span-2 rounded border border-purple-500/70 bg-purple-950/60 px-2 py-1 text-[11px] font-semibold text-purple-200 transition hover:bg-purple-900/70"
              >
                👑 跳 8-3 终局 Boss (第24波)
              </button>
              <button
                type="button"
                data-testid="debug-rl-add-levelup"
                onClick={() => actions.grantRogueliteLevelUp()}
                className="col-span-2 rounded border border-amber-400/70 bg-amber-950/70 px-2 py-1.5 text-[11px] font-semibold text-amber-100 transition hover:bg-amber-900/70"
              >
                ⬆️ +1 试炼升级（待选）
              </button>
              <button
                type="button"
                data-testid="debug-rl-open-weapon-mod"
                onClick={() => actions.openRogueliteWeaponMod()}
                className="col-span-2 rounded border border-orange-500/70 bg-orange-950/70 px-2 py-1.5 text-[11px] font-semibold text-orange-200 transition hover:bg-orange-900/70"
              >
                🔧 触发铁铸锅铲改造 3 选 1
              </button>
              <button
                type="button"
                data-testid="debug-rl-freeze-timer"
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
                data-testid="debug-rl-god-mode"
                onClick={() => actions.setGodMode(!diagnostics.godMode)}
                className={`rounded border px-2 py-1.5 text-[11px] transition ${
                  diagnostics.godMode
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-stone-700 bg-stone-900 text-stone-300'
                }`}
              >
                🛡️ 无敌: {diagnostics.godMode ? '开' : '关'}
              </button>
            </div>
          </section>
        )}

        {/* Runtime Telemetry */}
        <section className="space-y-1.5">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">引擎与状态监控</h3>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-stone-800 bg-stone-900/70 p-2 font-mono text-[11px]">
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
              Timer: <span className="text-amber-200">{run.timeRemainingSec.toFixed(1)}s</span>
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
            <div>
              Traps/Proj:{' '}
              <span className="text-purple-300">
                {diagnostics.trapCount}/{diagnostics.projectileCount}
              </span>
            </div>
            <div data-testid="debug-cooking">
              Cook:{' '}
              <span className="text-amber-300">
                {snapshot.cooking.isCooking
                  ? `${Math.round(snapshot.cooking.progressRatio * 100)}%`
                  : 'Idle'}
              </span>
            </div>
            <div data-testid="debug-achievements">
              Ach:{' '}
              <span className="text-amber-300">
                {snapshot.unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </span>
            </div>
            <div className="col-span-2 text-stone-300">
              Stats: DMG {effectiveStats.damage} · Arc {effectiveStats.attackArcDeg}° · Dur{' '}
              {effectiveStats.runDurationSec}s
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
              Resets: <span className="text-sky-300">{diagnostics.runResetCount}</span>
            </div>
          </div>
        </section>

        {/* Biomes & Flow Control */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
              生态区域与流程控制
            </h3>
            <button
              type="button"
              data-testid="debug-unlock-all-biomes"
              onClick={() => actions.unlockAllBiomes()}
              className="text-[11px] text-sky-400 hover:underline"
            >
              解锁全 {BIOMES.length} 区
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {BIOMES.map((biome) => (
              <button
                key={biome.id}
                type="button"
                data-testid={`debug-biome-${biome.id}`}
                onClick={() => {
                  actions.unlockAllBiomes();
                  actions.enterBiome(biome.id);
                }}
                className="rounded border border-stone-700 bg-stone-900 px-2 py-1 text-[11px] text-stone-200 transition hover:border-sky-400"
              >
                {biome.order}. {biome.nameZh}
              </button>
            ))}
          </div>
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
              data-testid="debug-force-timeout"
              disabled={!inDungeon}
              onClick={() => actions.forceTimeout()}
              className="rounded border border-amber-700/70 bg-amber-950/60 px-2 py-1.5 text-[11px] text-amber-200 transition hover:bg-amber-900/70 disabled:opacity-40"
            >
              ⏹ 立即超时结算
            </button>
          </div>
        </section>

        {/* Combat Controls */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">战斗与刷怪测试</h3>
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
              data-testid="debug-heal-player"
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
              data-testid="debug-damage-player"
              disabled={!inDungeon}
              onClick={() => actions.damagePlayer()}
              className="rounded border border-rose-500/70 bg-rose-950/70 px-2 py-1.5 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-900/70 disabled:opacity-40"
            >
              💔 模拟受击 (-1帽)
            </button>
            <button
              type="button"
              data-testid="debug-grant-shield"
              disabled={!inDungeon}
              onClick={() => actions.grantShield(1)}
              className="rounded border border-sky-500/70 bg-sky-950/70 px-2 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-900/70 disabled:opacity-40"
            >
              🛡️ +1 铁围裙护盾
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
              onClick={() => actions.spawnEnemy('carnivorous_plant')}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-[11px] text-stone-200 transition hover:border-amber-500/60 disabled:opacity-40"
            >
              + 召唤食人花
            </button>
            <button
              type="button"
              data-testid="debug-spawn-elite"
              disabled={!inDungeon}
              onClick={() => actions.spawnEliteEnemy()}
              className="col-span-2 rounded border border-amber-500/70 bg-amber-950/60 px-2 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-900/70 disabled:opacity-40"
            >
              👑 召唤精英食材怪
            </button>
            <button
              type="button"
              data-testid="debug-open-blessing"
              disabled={!inDungeon}
              onClick={() => actions.openBlessingChoice()}
              className="rounded border border-purple-500/70 bg-purple-950/60 px-2 py-1.5 text-[11px] font-bold text-purple-200 transition hover:bg-purple-900/70 disabled:opacity-40"
            >
              🔥 灶火祝福三选一
            </button>
            <button
              type="button"
              data-testid="debug-spawn-boss"
              disabled={!inDungeon}
              onClick={() => actions.spawnBoss()}
              className="rounded border border-rose-500/70 bg-rose-950/60 px-2 py-1.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-900/70 disabled:opacity-40"
            >
              👹 召唤生态头领
            </button>
            <button
              type="button"
              data-testid="debug-spawn-curio"
              disabled={!inDungeon}
              onClick={() => actions.spawnCurio()}
              className="rounded border border-teal-500/70 bg-teal-950/60 px-2 py-1.5 text-[11px] font-bold text-teal-200 transition hover:bg-teal-900/70 disabled:opacity-40"
            >
              ✨ 召唤随机奇遇
            </button>
            <button
              type="button"
              data-testid="debug-spawn-vip"
              disabled={snapshot.scene !== 'kitchen'}
              onClick={() => actions.spawnVipCustomer()}
              className="rounded border border-yellow-500/70 bg-yellow-950/60 px-2 py-1.5 text-[11px] font-bold text-yellow-200 transition hover:bg-yellow-900/70 disabled:opacity-40"
            >
              👑 召唤 VIP 食客
            </button>
            <button
              type="button"
              data-testid="debug-open-synergy"
              disabled={!inDungeon}
              onClick={() => actions.openSynergyOffer()}
              className="rounded border border-orange-500/70 bg-orange-950/60 px-2 py-1.5 text-[11px] font-bold text-orange-200 transition hover:bg-orange-900/70 disabled:opacity-40"
            >
              ✨ 羁绊共鸣抽卡
            </button>
            <button
              type="button"
              data-testid="debug-spawn-critic"
              disabled={snapshot.scene !== 'kitchen'}
              onClick={() => actions.triggerCriticVisit()}
              className="rounded border border-amber-500/70 bg-amber-950/60 px-2 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-900/70 disabled:opacity-40"
            >
              🎩 召唤美食评论家
            </button>
          </div>
        </section>

        {/* Resources, Currencies, Recipes & Skill Tree */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            资源、三货币、料理与技能树
          </h3>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => actions.grantCurrency('gold', 200)}
              className="rounded border border-amber-700/60 bg-amber-950/40 px-1.5 py-1.5 text-[11px] text-amber-200"
            >
              +200 🪙
            </button>
            <button
              type="button"
              onClick={() => actions.grantCurrency('greenGems', 10)}
              className="flex items-center justify-center gap-1 rounded border border-emerald-700/60 bg-emerald-950/40 px-1.5 py-1.5 text-[11px] text-emerald-200"
            >
              <span>+10</span>
              <img
                src={getCurrencySpriteUrl('greenGems')}
                alt="绿宝石"
                className="h-3.5 w-3.5 object-contain"
              />
            </button>
            <button
              type="button"
              onClick={() => actions.grantCurrency('redGems', 10)}
              className="rounded border border-rose-700/60 bg-rose-950/40 px-1.5 py-1.5 text-[11px] text-rose-200"
            >
              +10 ♦️
            </button>
            <button
              type="button"
              data-testid="debug-grant-10b-gold"
              onClick={() => actions.grantCurrency('gold', 10_000_000_000)}
              className="rounded border border-amber-500/70 bg-amber-900/50 px-1.5 py-1.5 text-[11px] font-semibold text-amber-100"
            >
              +10B 🪙
            </button>
            <button
              type="button"
              onClick={() => actions.grantSpiceBags(5)}
              className="rounded border border-orange-600/60 bg-orange-950/50 px-1.5 py-1.5 text-[11px] text-orange-200"
            >
              +5 🌶️ 香料
            </button>
            <button
              type="button"
              onClick={() => actions.craftCurrentDishInstant()}
              className="rounded border border-amber-600/60 bg-amber-950/50 px-1.5 py-1.5 text-[11px] text-amber-200"
            >
              🍲 直出当前菜
            </button>
            <button
              type="button"
              data-testid="debug-grant-ember-charcoal"
              onClick={() => actions.grantEmberCharcoal(10)}
              className="col-span-3 rounded border border-orange-500/70 bg-orange-950/60 px-1.5 py-1 text-[11px] font-medium text-orange-200 transition hover:bg-orange-900/70"
            >
              +10 🔥 炽焰炭晶
            </button>
            <button
              type="button"
              onClick={() => actions.grantIngredient('mushroom', 5)}
              className="col-span-3 rounded border border-stone-700 bg-stone-900 px-1.5 py-1 text-[11px] text-stone-200"
            >
              +5 🍄 蘑菇
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="debug-unlock-all-recipes"
              onClick={() => actions.unlockAllRecipes()}
              className="rounded border border-violet-700/70 bg-violet-950/60 px-2 py-1.5 text-[11px] text-violet-200 transition hover:bg-violet-900/70"
            >
              📖 解锁全 {RECIPES.length} 菜
            </button>
            <button
              type="button"
              data-testid="debug-max-skills"
              onClick={() => actions.maxAllSkills()}
              className="rounded border border-amber-500/70 bg-amber-950/60 px-2 py-1.5 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-900/70"
            >
              🔥 满级技能树
            </button>
            <button
              type="button"
              data-testid="debug-unlock-weapons"
              onClick={() => actions.unlockAllWeapons()}
              className="col-span-2 rounded border border-sky-600/70 bg-sky-950/60 px-2 py-1.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-900/70"
            >
              ⚔️ 解锁全部 6 把兵器
            </button>
          </div>
        </section>

        {/* Live Tuning Sliders & TimeScale */}
        <section className="space-y-2">
          <h3 className="font-semibold tracking-wider text-stone-400 uppercase">
            实时调参滑块与倍速
          </h3>
          <div className="space-y-1.5">
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-stone-400">移速倍率</span>
              <span className="text-amber-300">{player.moveSpeedMult.toFixed(1)}x</span>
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
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-stone-400">伤害倍率</span>
              <span className="text-rose-300">{diagnostics.damageMult.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              aria-label="伤害倍率"
              min={0.5}
              max={10}
              step={0.5}
              value={diagnostics.damageMult}
              onChange={(e) => actions.setDamageMultiplier(Number(e.target.value))}
              className="w-full accent-rose-500"
            />
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-stone-400">食材掉率倍率</span>
              <span className="text-emerald-300">{diagnostics.dropRateMult.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              aria-label="掉率倍率"
              min={1}
              max={5}
              step={0.5}
              value={diagnostics.dropRateMult}
              onChange={(e) => actions.setDropRateMultiplier(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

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
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1.5 text-stone-200"
            >
              {diagnostics.paused ? '▶ 继续循环' : '⏸ 暂停循环'}
            </button>
            <button
              type="button"
              onClick={() => actions.resetRun()}
              className="rounded border border-sky-700/70 bg-sky-950/60 px-2 py-1.5 text-sky-200"
            >
              ↺ resetRun()
            </button>
          </div>

          <button
            type="button"
            onClick={() => actions.clearSave()}
            className="w-full rounded border border-rose-800/80 bg-rose-950/60 px-2 py-1.5 text-rose-200"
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
                    onChange={(e) => actions.setFeatureFlag(flag.key, e.target.checked)}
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
