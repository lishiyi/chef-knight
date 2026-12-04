import { memo } from 'react';
import { ACHIEVEMENTS, type ControlMode, type Locale, t } from '@/data';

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

export interface UtilityControlsProps {
  readonly size: 'kitchen' | 'dungeon';
  readonly locale: Locale;
  readonly unlockedAchievementCount: number;
  readonly controlMode: ControlMode;
  readonly bgmEnabled: boolean;
  readonly muted: boolean;
  readonly debugEnabled: boolean;
  readonly isTouchDevice: boolean;
  readonly isCompactLandscape: boolean;
  readonly canFullscreen: boolean;
  readonly isFullscreen: boolean;
  readonly onOpenAchievements: () => void;
  readonly onOpenSettings: () => void;
  readonly onToggleFullscreen?: () => void;
  readonly onSetControlMode: (mode: ControlMode) => void;
  readonly onToggleBgm: () => void;
  readonly onToggleMuted: () => void;
  readonly onToggleDebug: () => void;
}

export const UtilityControls = memo(function UtilityControls({
  size,
  locale,
  unlockedAchievementCount,
  controlMode,
  bgmEnabled,
  muted,
  debugEnabled,
  isTouchDevice,
  isCompactLandscape,
  canFullscreen,
  isFullscreen,
  onOpenAchievements,
  onOpenSettings,
  onToggleFullscreen,
  onSetControlMode,
  onToggleBgm,
  onToggleMuted,
  onToggleDebug,
}: UtilityControlsProps) {
  const isKitchenSize = size === 'kitchen';
  const btnPad = isKitchenSize
    ? isCompactLandscape
      ? 'px-1.5 py-1 text-[11px]'
      : 'px-2.5 py-1.5 text-xs'
    : 'px-2 py-1 text-xs';
  const modeInfo = CONTROL_MODE_CYCLE[controlMode];

  return (
    <>
      {(!isCompactLandscape || isKitchenSize) && (
        <button
          type="button"
          data-testid="hud-achievements-btn"
          onClick={onOpenAchievements}
          className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-mono font-bold text-amber-200 ${btnPad}`}
          title={t(locale, 'hud_achievements')}
        >
          {isCompactLandscape ? '🏆' : `🏆 ${unlockedAchievementCount}/${ACHIEVEMENTS.length}`}
        </button>
      )}

      <button
        type="button"
        data-testid="hud-settings-btn"
        onClick={onOpenSettings}
        className={`ck-wood-btn shrink-0 rounded-xl font-bold ${btnPad}`}
        title={t(locale, 'hud_settings')}
      >
        ⚙️
      </button>

      {canFullscreen && onToggleFullscreen && (
        <button
          type="button"
          data-testid="hud-fullscreen-btn"
          onClick={onToggleFullscreen}
          className={`ck-wood-btn shrink-0 rounded-xl font-bold ${btnPad}`}
          title={isFullscreen ? t(locale, 'hud_exit_fullscreen') : t(locale, 'hud_fullscreen')}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? '🗗' : '⛶'}
        </button>
      )}

      {!isTouchDevice && !isCompactLandscape && (
        <button
          type="button"
          data-testid="hud-control-mode-btn"
          onClick={() => onSetControlMode(modeInfo.next)}
          className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-bold ${btnPad}`}
          title={modeInfo.title}
        >
          {modeInfo.label}
        </button>
      )}

      {!isCompactLandscape && (
        <button
          type="button"
          data-testid="hud-bgm-btn"
          onClick={onToggleBgm}
          className={`shrink-0 whitespace-nowrap rounded-xl font-black ${btnPad} ${
            bgmEnabled && !muted ? 'ck-gold-btn' : 'ck-wood-btn opacity-65 line-through'
          }`}
          title="背景音乐"
        >
          音乐
        </button>
      )}

      <button
        type="button"
        data-testid="hud-mute-btn"
        data-muted={muted ? 'true' : 'false'}
        onClick={onToggleMuted}
        className={`flex shrink-0 items-center justify-center rounded-xl ${btnPad} ${
          muted ? 'ck-crimson-btn' : 'ck-wood-btn'
        }`}
        title={t(locale, 'settings_mute')}
        aria-label={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? (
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

      {debugEnabled && !isTouchDevice && !isCompactLandscape && (
        <button
          type="button"
          data-testid="hud-debug-btn"
          onClick={onToggleDebug}
          className={`ck-wood-btn shrink-0 rounded-xl font-mono font-bold ${btnPad}`}
          title="调试面板 (` / F2)"
        >
          F2
        </button>
      )}
    </>
  );
});
