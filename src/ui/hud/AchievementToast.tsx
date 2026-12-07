import { memo } from 'react';
import {
  getAchievementSpriteUrl,
  getBlessingSpriteUrl,
  getTrophySpriteUrl,
  getWeaponSpriteUrl,
} from '@/data';
import type {
  AchievementToastSnapshot,
  ActiveModalKind,
  GameSceneState,
  SynergyToastSnapshot,
  TrophyToastSnapshot,
  UiNoticeSnapshot,
} from '@/game/core';

export interface AchievementToastProps {
  readonly scene: GameSceneState;
  readonly activeModal: ActiveModalKind;
  readonly debugOpen: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly hasSignatureSkills: boolean;
  readonly achievementToast: AchievementToastSnapshot | null;
  readonly trophyFlashRatio: number;
  readonly trophyToast: TrophyToastSnapshot | null;
  readonly synergyToast: SynergyToastSnapshot | null;
  readonly onboardingHint: string | null;
  readonly uiNotice: UiNoticeSnapshot | null;
  readonly nearbyInteractable: {
    readonly icon: string;
    readonly labelZh: string;
    readonly promptZh: string;
  } | null;
  readonly gamepadConfirmGlyph?: string | null;
  readonly onInteract?: () => void;
}

/**
 * Memoized celebration toasts (Achievement, Trophy/Refinement Drop + Flash, Blessing Synergy)
 * and contextual onboarding/notice/interact ribbon.
 */
export const AchievementToast = memo(function AchievementToast({
  scene,
  activeModal,
  debugOpen,
  isTouchDevice,
  isCompactLandscape,
  hasSignatureSkills,
  achievementToast,
  trophyFlashRatio,
  trophyToast,
  synergyToast,
  onboardingHint,
  uiNotice,
  nearbyInteractable,
  gamepadConfirmGlyph = null,
  onInteract,
}: AchievementToastProps) {
  const isPlayable = scene === 'kitchen' || scene === 'dungeon';

  return (
    <>
      {achievementToast && (
        <div
          data-testid="achievement-toast"
          className={`ck-trophy-banner pointer-events-none fixed bottom-16 z-40 flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-2.5 transition-[right] ${
            debugOpen ? 'right-[21.75rem]' : 'right-4'
          }`}
        >
          <span className="ck-trophy-shimmer" aria-hidden="true" />
          <div className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] to-[#f59e0b] shadow-inner">
            <img
              src={getAchievementSpriteUrl(achievementToast.achievementId)}
              alt=""
              className="h-8 w-8 object-contain drop-shadow"
            />
            <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#78350f] bg-[#fffbeb] text-[10px] shadow">
              🏆
            </span>
          </div>
          <div className="relative z-10">
            <div className="text-[10px] font-black tracking-wider text-[#9a3412]">✨ 成就解锁</div>
            <div className="text-xs font-black text-[#2b1507]">{achievementToast.nameZh}</div>
          </div>
        </div>
      )}

      {trophyFlashRatio > 0.01 && (
        <div
          data-testid="trophy-flash-overlay"
          aria-hidden="true"
          style={{
            opacity: Math.min(1, trophyFlashRatio * 0.9),
            background:
              'radial-gradient(circle at 50% 42%, rgba(254, 240, 138, 0.34) 0%, rgba(251, 191, 36, 0.22) 48%, rgba(245, 158, 11, 0.38) 100%)',
          }}
          className="pointer-events-none fixed inset-0 z-35 transition-opacity duration-75"
        />
      )}

      {trophyToast && (
        <div
          data-testid="trophy-toast"
          data-toast-kind={trophyToast.kind ?? 'trophy'}
          className={`pointer-events-none fixed right-0 left-0 z-40 flex justify-center px-3 ${
            isCompactLandscape
              ? 'top-[max(3.2rem,calc(env(safe-area-inset-top)+2.95rem))]'
              : 'top-[4.4rem]'
          }`}
        >
          <div className="ck-trophy-banner relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-amber-300 px-4 py-2.5 shadow-[0_0_32px_rgba(251,191,36,0.72),0_12px_30px_rgba(0,0,0,0.55)]">
            <span className="ck-trophy-shimmer" aria-hidden="true" />
            <div className="relative z-10 flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] via-[#fde047] to-[#f59e0b] p-1 shadow-[0_0_18px_rgba(250,204,21,0.85)]">
              <img
                src={
                  trophyToast.kind === 'refinement' && trophyToast.weaponId
                    ? getWeaponSpriteUrl(trophyToast.weaponId)
                    : getTrophySpriteUrl(trophyToast.trophyId)
                }
                alt=""
                className="h-full w-full object-contain drop-shadow"
              />
              <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#78350f] bg-[#fffbeb] text-[10px] shadow">
                {trophyToast.kind === 'refinement' ? '⚒️' : trophyToast.isBoss ? '👑' : '🏆'}
              </span>
            </div>
            <div className="relative z-10 min-w-0">
              <div className="text-[10.5px] font-black tracking-wider text-[#9a3412]">
                {trophyToast.kind === 'refinement'
                  ? '✨ 稀世精炼秘材入手！'
                  : trophyToast.biomeSetCompletedNameZh
                    ? `👑 「${trophyToast.biomeSetCompletedNameZh}」4/4 全藏金框点亮！`
                    : trophyToast.isNew
                      ? '✨ 稀世奇珍入柜！'
                      : '✨ 再获稀世奇珍！'}
              </div>
              <div className="truncate text-sm font-black text-[#2b1507]">{trophyToast.nameZh}</div>
              <div className="text-[10.5px] font-bold text-[#78350f]">
                {trophyToast.kind === 'refinement'
                  ? `源自 ${trophyToast.sourceNameZh} · 返回厨房兵器架即可精炼觉醒`
                  : trophyToast.biomeSetCompletedNameZh
                    ? '套装祝福激活：全局伤害 +2% · 菜价 +1% · 时长 +1s · +2% 烹煮'
                    : `源自 ${trophyToast.sourceNameZh} · 已陈列至厨房奇珍展示柜`}
              </div>
            </div>
          </div>
        </div>
      )}

      {synergyToast && (
        <div
          data-testid="synergy-toast"
          className={`pointer-events-none fixed right-0 left-0 z-40 flex justify-center px-3 ${
            isCompactLandscape
              ? 'top-[max(4.0rem,calc(env(safe-area-inset-top)+3.6rem))]'
              : 'top-[6.2rem]'
          }`}
        >
          <div className="ck-trophy-banner relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-amber-400 px-4 py-2.5 shadow-[0_0_30px_rgba(251,146,60,0.7),0_12px_28px_rgba(0,0,0,0.55)]">
            <span className="ck-trophy-shimmer" aria-hidden="true" />
            <div className="relative z-10 flex shrink-0 items-center -space-x-2">
              {synergyToast.pair.map((bid) => (
                <div
                  key={bid}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#78350f] bg-gradient-to-b from-[#fef9c3] via-[#fde047] to-[#f59e0b] p-1 shadow"
                >
                  <img
                    src={getBlessingSpriteUrl(bid)}
                    alt=""
                    className="h-full w-full object-contain drop-shadow"
                  />
                </div>
              ))}
            </div>
            <div className="relative z-10 min-w-0">
              <div className="text-[10.5px] font-black tracking-wider text-[#9a3412]">
                ✨ 灶火羁绊觉醒！
              </div>
              <div className="truncate text-sm font-black text-[#2b1507]">
                {synergyToast.icon} {synergyToast.nameZh}
              </div>
              <div className="truncate text-[10.5px] font-bold text-[#78350f]">
                {synergyToast.shortDescZh}
              </div>
            </div>
          </div>
        </div>
      )}

      {isPlayable && (
        <div
          className={`pointer-events-none fixed right-0 left-0 z-30 flex flex-col items-center gap-1 px-4 ${
            scene === 'dungeon'
              ? isCompactLandscape
                ? hasSignatureSkills
                  ? 'bottom-[max(3.3rem,calc(env(safe-area-inset-bottom)+3.1rem))]'
                  : 'bottom-[max(0.85rem,calc(env(safe-area-inset-bottom)+0.65rem))]'
                : isTouchDevice
                  ? hasSignatureSkills
                    ? 'bottom-[max(3.6rem,calc(env(safe-area-inset-bottom)+3.35rem))]'
                    : 'bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+1rem))]'
                  : hasSignatureSkills
                    ? 'bottom-[4.75rem]'
                    : 'bottom-4'
              : isTouchDevice || isCompactLandscape
                ? 'top-[max(5.5rem,calc(env(safe-area-inset-top)+5.2rem))]'
                : 'bottom-11'
          }`}
        >
          {onboardingHint && activeModal === 'none' && (
            <div
              data-testid="onboarding-banner"
              className={`max-w-[min(90vw,34rem)] rounded-full px-3.5 py-0.5 text-center text-[11px] font-black shadow-md sm:px-4 sm:py-1 sm:text-xs ${
                scene === 'dungeon'
                  ? 'border border-amber-400/50 bg-[#1c1009]/68 text-amber-100 backdrop-blur-[2px]'
                  : 'ck-parchment border-2 border-[#d97706] text-[#78350f]'
              }`}
            >
              {onboardingHint}
            </div>
          )}

          {uiNotice && (
            <div
              data-testid="ui-notice"
              className={`max-w-[min(90vw,34rem)] rounded-xl px-3.5 py-1 text-center text-[11px] font-bold shadow-md sm:px-4 sm:py-1.5 sm:text-xs ${
                scene === 'dungeon'
                  ? 'border border-amber-400/45 bg-[#1c1009]/72 text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] backdrop-blur-[2px]'
                  : 'ck-parchment text-[#3b200c]'
              }`}
            >
              {uiNotice.text}
            </div>
          )}

          {nearbyInteractable && !isTouchDevice && (
            <div
              data-testid="interact-prompt"
              className="ck-wood-pill rounded-xl px-4 py-1 text-xs font-bold text-amber-100"
            >
              {nearbyInteractable.icon}{' '}
              {gamepadConfirmGlyph
                ? nearbyInteractable.promptZh.replace(/按\s*E/g, `按 [${gamepadConfirmGlyph}]`)
                : nearbyInteractable.promptZh}
            </div>
          )}
          {/* On touch devices, TouchJoystick renders the dedicated thumb Interact medallion; keep interact-prompt only as a non-kitchen fallback */}
          {nearbyInteractable && isTouchDevice && scene !== 'kitchen' && onInteract && (
            <button
              type="button"
              data-testid="interact-prompt"
              onClick={onInteract}
              className="ck-gold-btn pointer-events-auto rounded-full px-3 py-0.5 text-[11px] font-black shadow-md"
            >
              {nearbyInteractable.icon} {nearbyInteractable.labelZh}
            </button>
          )}
        </div>
      )}
    </>
  );
});
