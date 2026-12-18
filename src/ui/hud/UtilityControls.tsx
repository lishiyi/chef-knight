import { memo } from 'react';
import { ACHIEVEMENTS, type ControlMode, type Locale, type TranslationKey, t } from '@/data';
import { HudFullscreenIcon, HudSettingsIcon, HudTrophyIcon } from './HudIcons';

const CONTROL_MODE_CYCLE: Record<
  ControlMode,
  {
    readonly labelKey: TranslationKey;
    readonly next: ControlMode;
    readonly titleKey: TranslationKey;
  }
> = {
  wasd_mouse: {
    labelKey: 'utility_ctrl_kb_mouse_label',
    next: 'mouse_only',
    titleKey: 'utility_ctrl_kb_mouse_title',
  },
  mouse_only: {
    labelKey: 'utility_ctrl_mouse_only_label',
    next: 'keyboard_only',
    titleKey: 'utility_ctrl_mouse_only_title',
  },
  keyboard_only: {
    labelKey: 'utility_ctrl_kb_only_label',
    next: 'wasd_mouse',
    titleKey: 'utility_ctrl_kb_only_title',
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
  const hideCompactDungeonControls = !isKitchenSize && isCompactLandscape;
  const btnPad = isKitchenSize
    ? isCompactLandscape
      ? 'h-8 px-2 text-xs'
      : 'h-10 px-3 text-sm'
    : isCompactLandscape
      ? 'h-8 px-2 text-xs'
      : 'h-9.5 px-2.5 text-[13px]';
  const iconSquareCls = isCompactLandscape
    ? 'flex h-8 w-8 items-center justify-center p-0'
    : isKitchenSize
      ? 'flex h-10 w-10 items-center justify-center p-0'
      : 'flex h-9.5 w-9.5 items-center justify-center p-0';
  const iconSizeCls = isCompactLandscape ? 'h-[17px] w-[17px] shrink-0' : 'h-5 w-5 shrink-0';
  const modeInfo = CONTROL_MODE_CYCLE[controlMode];

  return (
    <>
      {(!isCompactLandscape || isKitchenSize) && (
        <button
          type="button"
          data-testid="hud-achievements-btn"
          onClick={onOpenAchievements}
          className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-mono font-bold text-amber-200 ${
            isCompactLandscape ? iconSquareCls : `flex items-center gap-1.5 ${btnPad}`
          }`}
          title={t(locale, 'hud_achievements')}
          aria-label={t(locale, 'hud_achievements')}
        >
          <HudTrophyIcon className={iconSizeCls} />
          {!isCompactLandscape && (
            <span>
              {unlockedAchievementCount}/{ACHIEVEMENTS.length}
            </span>
          )}
        </button>
      )}

      {!hideCompactDungeonControls && (
        <button
          type="button"
          data-testid="hud-settings-btn"
          onClick={onOpenSettings}
          className={`ck-wood-btn shrink-0 rounded-xl font-bold ${iconSquareCls}`}
          title={t(locale, 'hud_settings')}
          aria-label={t(locale, 'hud_settings')}
        >
          <HudSettingsIcon className={iconSizeCls} />
        </button>
      )}

      {canFullscreen && onToggleFullscreen && (
        <button
          type="button"
          aria-pressed={isFullscreen}
          data-testid="hud-fullscreen-btn"
          onClick={onToggleFullscreen}
          className={`ck-wood-btn shrink-0 rounded-xl font-bold ${iconSquareCls}`}
          title={isFullscreen ? t(locale, 'hud_exit_fullscreen') : t(locale, 'hud_fullscreen')}
          aria-label={isFullscreen ? t(locale, 'hud_exit_fullscreen') : t(locale, 'hud_fullscreen')}
        >
          <HudFullscreenIcon
            isFullscreen={isFullscreen}
            className={isCompactLandscape ? 'h-4 w-4 shrink-0' : 'h-5 w-5 shrink-0'}
          />
        </button>
      )}

      {!isTouchDevice && !isCompactLandscape && (
        <button
          type="button"
          data-testid="hud-control-mode-btn"
          onClick={() => onSetControlMode(modeInfo.next)}
          className={`ck-wood-btn shrink-0 whitespace-nowrap rounded-xl font-bold ${btnPad}`}
          title={t(locale, modeInfo.titleKey)}
        >
          {t(locale, modeInfo.labelKey)}
        </button>
      )}

      {!isCompactLandscape && (
        <button
          type="button"
          aria-pressed={bgmEnabled && !muted}
          data-testid="hud-bgm-btn"
          onClick={onToggleBgm}
          className={`shrink-0 whitespace-nowrap rounded-xl font-black ${btnPad} ${
            bgmEnabled && !muted ? 'ck-gold-btn' : 'ck-wood-btn opacity-65 line-through'
          }`}
          title={t(locale, 'utility_bgm_title')}
        >
          {t(locale, 'utility_bgm_label')}
        </button>
      )}

      {!hideCompactDungeonControls && (
        <button
          type="button"
          aria-pressed={muted}
          data-testid="hud-mute-btn"
          data-muted={muted ? 'true' : 'false'}
          onClick={onToggleMuted}
          className={`shrink-0 rounded-xl ${iconSquareCls} ${
            muted ? 'ck-crimson-btn' : 'ck-wood-btn'
          }`}
          title={t(locale, 'settings_mute')}
          aria-label={t(locale, 'settings_mute')}
        >
          {muted ? (
            <svg
              viewBox="0 0 20 20"
              className={iconSizeCls}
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
              className={`${iconSizeCls} text-amber-200`}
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
      )}

      {debugEnabled && !isTouchDevice && !isCompactLandscape && (
        <button
          type="button"
          data-testid="hud-debug-btn"
          onClick={onToggleDebug}
          className={`ck-wood-btn shrink-0 rounded-xl font-mono font-bold ${btnPad}`}
          title={t(locale, 'utility_debug_title')}
        >
          F2
        </button>
      )}
    </>
  );
});
