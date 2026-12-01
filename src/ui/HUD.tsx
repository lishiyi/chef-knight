import {
  ACHIEVEMENTS,
  BIOMES_BY_ID,
  CORE_SPRITES,
  formatNumber,
  getCurrencySpriteUrl,
  getSignatureSpriteUrl,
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

const SIGNATURE_LABELS: Record<SignatureSkillId, string> = {
  chain_lightning: '连锁闪电',
  rolling_pin: '擀面杖',
  schnitzel_hammer: '重锤',
  spinning_spatulas: '旋铲',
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
 * Cozy hand-drawn carved-wood & parchment HUD overlay with custom SVG icons for
 * currencies, Spice Bags, Gamepad indicator, HP heart, brass countdown timer,
 * 4 signature skill medallions, and a non-blocking 4-step Onboarding Guide Ribbon.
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
  if (snapshot.scene === 'title') {
    return null;
  }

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
  const showSpicePill =
    snapshot.cooking.seasoningUnlocked || snapshot.cooking.seasoningBags > 0;

  return (
    <>
      <header
        className={`pointer-events-none fixed top-0 left-0 z-30 flex items-start justify-between gap-2 p-3 transition-[right] ${
          debugOpen ? 'right-[21.5rem]' : 'right-0'
        }`}
      >
        {/* Left carved-wood status ribbon */}
        <div className="ck-wood-pill pointer-events-auto flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-xs whitespace-nowrap">
          <span className="font-black text-amber-200">
            {snapshot.scene === 'dungeon'
              ? `${activeBiome?.nameZh ?? snapshot.run.biomeId} ${snapshot.run.layerIndex}/4`
              : snapshot.scene === 'kitchen'
                ? '大厨厨房'
                : '结算账本'}
          </span>

          {snapshot.scene === 'dungeon' && (
            <>
              <span className="text-amber-200/35">|</span>
              <div
                data-testid="hud-hp"
                className="flex items-center gap-1 font-mono font-bold"
              >
                <img
                  src={CORE_SPRITES.heart}
                  alt="HP"
                  className="h-4 w-4 object-contain"
                />
                <div className="h-2.5 w-12 overflow-hidden rounded-full border border-[#2b180c] bg-[#2a150c]">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-red-400 transition-[width]"
                    style={{ width: `${Math.round(hpRatio * 100)}%` }}
                  />
                </div>
                <span className="text-rose-100">
                  {snapshot.player.hp}/{snapshot.player.maxHp}
                </span>
              </div>
              <span className="text-amber-200/35">|</span>
              <div
                data-testid="hud-kills"
                className="flex items-center gap-1.5 font-mono font-bold text-amber-100"
              >
                {snapshot.run.bigChestSpawned ? (
                  <span className="text-amber-300">👑 大宝箱已现</span>
                ) : snapshot.run.layerPortalOpen ? (
                  <span className="text-sky-300">🌀 传送门已开</span>
                ) : (
                  <>
                    <span>⚔️</span>
                    <div className="h-2.5 w-14 overflow-hidden rounded-full border border-[#2b180c] bg-[#2a150c]">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-[width]"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (snapshot.run.layerKills /
                                Math.max(1, snapshot.run.layerKillTarget)) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                    <span>
                      {snapshot.run.layerKills}/{snapshot.run.layerKillTarget}
                    </span>
                  </>
                )}
              </div>
            </>
          )}

          <span className="text-amber-200/35">|</span>
          <span
            data-testid="hud-gold"
            className="flex items-center gap-1 font-mono font-bold text-amber-200"
            title={`金币：${snapshot.currencies.gold}`}
          >
            <img
              src={getCurrencySpriteUrl('gold')}
              alt="Gold"
              className="h-4 w-4 object-contain"
            />
            {formatNumber(snapshot.currencies.gold)}
          </span>
          <span
            data-testid="hud-green-gems"
            className="flex items-center gap-1 font-mono font-bold text-emerald-300"
          >
            <img
              src={getCurrencySpriteUrl('greenGems')}
              alt="Green Gems"
              className="h-4 w-4 object-contain"
            />
            {formatNumber(snapshot.currencies.greenGems)}
          </span>
          <span
            data-testid="hud-red-gems"
            className="flex items-center gap-1 font-mono font-bold text-rose-300"
          >
            <img
              src={getCurrencySpriteUrl('redGems')}
              alt="Red Gems"
              className="h-4 w-4 object-contain"
            />
            {formatNumber(snapshot.currencies.redGems)}
          </span>
          {showSpicePill && (
            <span
              data-testid="hud-spice-bags"
              className="flex items-center gap-1 font-mono font-bold text-orange-300"
              title="秘制香料袋：在厨房调味台撒料可使每碗料理售价 ×3"
            >
              <img
                src={CORE_SPRITES.spiceBag}
                alt="Spice Bags"
                className="h-4 w-4 object-contain"
              />
              {snapshot.cooking.seasoningBags}
            </span>
          )}
          {snapshot.gamepadConnected && (
            <span
              data-testid="hud-gamepad-badge"
              className="rounded border border-amber-400/50 bg-amber-900/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-200"
              title="已连接手柄：左摇杆/十字键移动 · 右摇杆瞄准 · A/X/RB 攻击 · A 交互 · B 关闭"
            >
              🎮
            </span>
          )}
        </div>

        {/* Right wooden action buttons */}
        <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
          {snapshot.scene === 'kitchen' && (
            <>
              <button
                type="button"
                data-testid="hud-skill-tree-btn"
                onClick={onOpenSkillTree}
                className="ck-gold-btn flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black"
              >
                <img
                  src={CORE_SPRITES.stationStoveTree}
                  alt=""
                  className="h-4 w-4 object-contain"
                />
                <span>技能树</span>
              </button>
              <button
                type="button"
                data-testid="hud-biomes-btn"
                onClick={onOpenBiomes}
                className="ck-emerald-btn rounded-xl px-2.5 py-1 text-xs font-black"
              >
                ⚔️ {activeBiome?.nameZh ?? '下地牢'}
              </button>
              <button
                type="button"
                data-testid="hud-cooking-btn"
                onClick={onOpenCooking}
                className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold ${
                  snapshot.cooking.hasAlternativeCookableRecipe
                    ? 'ck-gold-btn animate-pulse font-black'
                    : 'ck-wood-btn'
                }`}
                title="打开大厨菜谱书，查看全部 16 道料理与切换当前烹饪菜谱"
              >
                <img
                  src={CORE_SPRITES.stationRecipeBook}
                  alt=""
                  className="h-4 w-4 object-contain"
                />
                <span>
                  {snapshot.cooking.hasAlternativeCookableRecipe
                    ? '可切菜谱'
                    : '菜谱'}
                </span>
              </button>
            </>
          )}

          {isPlayable && (
            <>
              <button
                type="button"
                data-testid="hud-quests-btn"
                onClick={onOpenQuests}
                className={`relative rounded-xl px-2 py-1 text-xs font-bold ${
                  snapshot.claimableQuestCount > 0
                    ? 'ck-crimson-btn'
                    : 'ck-wood-btn'
                }`}
              >
                📜 任务
                {snapshot.claimableQuestCount > 0 && (
                  <span
                    data-testid="hud-quests-badge"
                    className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[#4c0519] bg-amber-300 px-1 font-mono text-[10px] font-black text-[#4c0519]"
                  >
                    {snapshot.claimableQuestCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="hud-achievements-btn"
                onClick={onOpenAchievements}
                className="ck-wood-btn rounded-xl px-2 py-1 font-mono text-xs font-bold text-amber-200"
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
              className={`rounded-xl px-2 py-1 text-xs font-bold ${
                snapshot.autoAttack ? 'ck-gold-btn' : 'ck-wood-btn'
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
                className="ck-wood-btn rounded-xl px-2 py-1 text-xs font-bold"
                title={modeInfo.title}
              >
                {modeInfo.label}
              </button>

              <button
                type="button"
                data-testid="hud-bgm-btn"
                onClick={onToggleBgm}
                className={`rounded-xl px-2 py-1 font-mono text-[11px] font-black ${
                  snapshot.bgmEnabled && !snapshot.muted
                    ? 'ck-gold-btn'
                    : 'ck-wood-btn opacity-65 line-through'
                }`}
                title="切换场景背景音乐（厨房/地牢 Web Audio BGM）"
              >
                BGM
              </button>

              <button
                type="button"
                data-testid="hud-mute-btn"
                data-muted={snapshot.muted ? 'true' : 'false'}
                onClick={onToggleMuted}
                className={`flex items-center justify-center rounded-xl px-2 py-1 text-xs ${
                  snapshot.muted ? 'ck-crimson-btn' : 'ck-wood-btn'
                }`}
                title="切换全局音频静音"
                aria-label={snapshot.muted ? '取消静音' : '静音'}
              >
                {snapshot.muted ? (
                  <svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
                    <path d="M13 7.5l4 5m0-5l-4 5" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4 text-amber-200"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 8h3l4-3.5v11L6 12H3V8Z" fill="currentColor" />
                    <path d="M13.5 7.2a4 4 0 0 1 0 5.6" />
                    <path d="M15.8 5a7 7 0 0 1 0 10" />
                  </svg>
                )}
              </button>
            </>
          )}

          {snapshot.scene === 'dungeon' && (
            <button
              type="button"
              onClick={() => onGoToScene('kitchen')}
              className="ck-wood-btn rounded-xl px-2 py-1 text-xs font-bold"
            >
              🍲 厨房
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDebug}
            className="ck-wood-btn rounded-xl px-2 py-1 font-mono text-xs font-bold"
          >
            F1
          </button>
        </div>
      </header>

      {/* Dungeon Brass Kitchen Countdown Bar + 4 Illustrated Signature Skill Medallions */}
      {snapshot.scene === 'dungeon' && (
        <div
          data-testid="hud-timer"
          className={`pointer-events-none fixed top-14 left-0 z-30 flex flex-col items-center gap-1.5 px-4 transition-[right] ${
            debugOpen ? 'right-[21.5rem]' : 'right-0'
          }`}
        >
          <div className="ck-parchment flex w-76 items-center gap-2.5 rounded-2xl px-3 py-1.5 text-xs">
            <span
              className={`font-black ${
                lowTime ? 'animate-pulse text-rose-600' : 'text-[#78350f]'
              }`}
            >
              ⏱
            </span>
            <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-[#3b2314] bg-[#4a2b17]">
              <div
                className={`h-full transition-[width] ${
                  lowTime
                    ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                    : midTime
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                      : 'bg-gradient-to-r from-sky-500 to-cyan-300'
                }`}
                style={{ width: `${Math.round(timerRatio * 100)}%` }}
              />
            </div>
            <span
              className={`w-12 text-right font-mono font-black ${
                lowTime ? 'text-rose-700' : 'text-[#3b200c]'
              }`}
            >
              {snapshot.run.timeRemainingSec.toFixed(1)}s
            </span>
          </div>

          {snapshot.unlockedSignatureSkills.length > 0 && (
            <div
              data-testid="hud-signatures"
              className="ck-wood-pill flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px]"
            >
              {snapshot.unlockedSignatureSkills.map((sid) => {
                const cdRatio = snapshot.run.signatureCooldowns[sid] ?? 0;
                const readyPct = Math.round((1 - cdRatio) * 100);
                return (
                  <span
                    key={sid}
                    className="relative flex items-center gap-1 overflow-hidden rounded-lg border border-[#2b180c] bg-[#2a170c] px-2 py-0.5 font-bold text-amber-100"
                  >
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 bg-amber-500/35 transition-[width]"
                      style={{ width: `${readyPct}%` }}
                    />
                    <img
                      src={getSignatureSpriteUrl(sid)}
                      alt={SIGNATURE_LABELS[sid]}
                      className="relative z-10 h-4 w-4 object-contain"
                    />
                    <span className="relative z-10">{SIGNATURE_LABELS[sid]}</span>
                  </span>
                );
              })}
            </div>
          )}

          {snapshot.layerBanner && (
            <div
              data-testid="layer-banner"
              className="ck-parchment mt-1 rounded-full px-5 py-1 text-xs font-black tracking-wide text-[#5c2d0e]"
            >
              ⚔️ {snapshot.layerBanner.text}
            </div>
          )}
        </div>
      )}

      {/* Golden Parchment Achievement Unlocked Banner */}
      {snapshot.achievementToast && (
        <div
          data-testid="achievement-toast"
          className={`ck-parchment pointer-events-none fixed bottom-16 z-40 flex items-center gap-2.5 rounded-2xl px-4 py-2.5 transition-[right] ${
            debugOpen ? 'right-[21.75rem]' : 'right-4'
          }`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#3b2314] bg-amber-400 text-xl shadow-inner">
            🏆
          </span>
          <div>
            <div className="text-[10px] font-black tracking-wider text-[#9a3412] uppercase">
              成就解锁 · Achievement Unlocked
            </div>
            <div className="text-xs font-black text-[#2b1507]">
              {snapshot.achievementToast.name} · {snapshot.achievementToast.nameZh}
            </div>
          </div>
        </div>
      )}

      {/* Bottom contextual onboarding guide, transient notice, interaction prompt, and control hint */}
      {isPlayable && (
        <div className="pointer-events-none fixed right-0 bottom-3 left-0 z-30 flex flex-col items-center gap-1.5 px-4">
          {snapshot.onboardingHint && snapshot.activeModal === 'none' && (
            <div
              data-testid="onboarding-banner"
              className="ck-parchment rounded-full border-2 border-[#d97706] px-4 py-1 text-xs font-black text-[#78350f] shadow-lg"
            >
              {snapshot.onboardingHint}
            </div>
          )}

          {snapshot.uiNotice && (
            <div
              data-testid="ui-notice"
              className="ck-parchment rounded-xl px-4 py-1.5 text-xs font-bold text-[#3b200c]"
            >
              {snapshot.uiNotice.text}
            </div>
          )}

          {snapshot.nearbyInteractable ? (
            <div
              data-testid="interact-prompt"
              className="ck-wood-pill rounded-xl px-4 py-1.5 text-xs font-bold text-amber-100"
            >
              {snapshot.nearbyInteractable.icon}{' '}
              {snapshot.nearbyInteractable.promptZh}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-[#2b180c] bg-[#2a170c]/88 px-3.5 py-1 text-[11px] font-medium text-amber-100/85 shadow">
              {snapshot.scene === 'dungeon'
                ? 'WASD / 手柄移动 · 鼠标 / 右摇杆瞄准 · 跟着边缘箭头找卷轴与传送门 · 第 4 层大宝箱通关解锁下一区域'
                : '靠近大锅烹煮 · 解锁调味台撒香料 ×3 售价 · 拉面车柜台卖菜赚金币 · 走近或点击炉灶/任务板/地牢入口'}
            </div>
          )}
        </div>
      )}
    </>
  );
}
