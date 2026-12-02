import { memo } from 'react';
import { ART_ASSETS, t } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';

interface TitleScreenProps {
  readonly snapshot: ReadonlyGameSnapshot;
  readonly isTouchDevice?: boolean;
  readonly isCompactLandscape?: boolean;
  readonly showInstallPrompt?: boolean;
  readonly canNativeInstall?: boolean;
  readonly onNativeInstall?: () => void;
  readonly onOpenInstallGuide?: () => void;
  readonly onDismissInstallPrompt?: () => void;
  readonly onEnterKitchen: () => void;
  readonly onReplayIntro: () => void;
  readonly onOpenSettings: () => void;
  readonly onResetSave: () => void;
}

/** Official cel-shaded Title Screen with metallic serving cloche & carved wooden shield crest. */
export const TitleScreen = memo(function TitleScreen({
  snapshot,
  isTouchDevice = false,
  isCompactLandscape = false,
  showInstallPrompt = false,
  canNativeInstall = false,
  onNativeInstall,
  onOpenInstallGuide,
  onDismissInstallPrompt,
  onEnterKitchen,
  onReplayIntro,
  onOpenSettings,
  onResetSave,
}: TitleScreenProps) {
  const { counts, ok } = snapshot.diagnostics.dataValidation;
  const hasProgress = snapshot.hasExistingSaveProgress;
  const locale = snapshot.locale;

  return (
    <div
      className={`ck-safe-top ck-safe-bottom ck-safe-sides pointer-events-auto relative flex h-full w-full flex-col items-center justify-between overflow-hidden ${
        isCompactLandscape ? 'py-1.5' : 'py-5 sm:py-7'
      }`}
    >
      {/* Full-bleed cel-shaded Chef Knight key art backdrop */}
      <img
        src={ART_ASSETS.titleHero}
        alt="Chef Knight Key Art"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#130e12]/55 via-[#130e12]/15 to-[#130e12]/88" />

      {/* Top-Center Iconic Metallic Serving Cloche & Gold-Trimmed Wooden Shield Logo */}
      <div
        className={`relative z-10 flex flex-col items-center ${
          isCompactLandscape ? '-mt-2 scale-75' : 'mt-1'
        }`}
      >
        <div className="relative flex flex-col items-center">
          {/* Metallic silver cloche dome with golden sparkles */}
          <svg
            viewBox="0 0 360 120"
            className="h-24 w-72 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          >
            <circle cx="180" cy="22" r="12" fill="#9ea6b0" stroke="#1b1416" strokeWidth="5" />
            <circle cx="177" cy="18" r="4" fill="#e2e8f0" />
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
            <path d="M36 46 L40 34 L44 46 L56 50 L44 54 L40 66 L36 54 L24 50 Z" fill="#fde047" />
            <path d="M318 62 L321 52 L324 62 L334 65 L324 68 L321 78 L318 68 L308 65 Z" fill="#fb923c" />
          </svg>

          {/* Carved Wooden Shield Banner with Gold Rim */}
          <div className="-mt-11 flex flex-col items-center rounded-2xl border-[4px] border-[#f3c14b] bg-gradient-to-b from-[#8b5229] via-[#74411e] to-[#593014] px-9 py-3 text-center shadow-[0_0_0_4px_#1b1416,0_12px_28px_rgba(0,0,0,0.75)]">
            <h1 className="font-serif text-4xl font-black tracking-wide text-[#fcf2d6] drop-shadow-[0_3px_0_#1b1416]">
              CHEF KNIGHT
            </h1>
            <div className="mt-0.5 text-sm font-black tracking-[0.22em] text-[#fde68a] drop-shadow-[0_2px_0_#1b1416]">
              {t(locale, 'app_subtitle')}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Compact Wooden Tavern Play Panel + Add-to-Home-Screen Tip */}
      <div className="relative z-10 flex w-full max-w-lg flex-col items-center gap-2 px-3">
        {showInstallPrompt && onOpenInstallGuide && (
          <div
            data-testid="a2hs-title-banner"
            className={`ck-wood-pill flex w-full items-center justify-between gap-2 rounded-2xl text-left shadow-xl ${
              isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <img
                src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
                alt="Chef Knight App Icon"
                className={`shrink-0 rounded-[22%] border border-amber-300/50 object-cover shadow-md ${
                  isCompactLandscape ? 'h-8 w-8' : 'h-10 w-10'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-black text-amber-200 sm:text-xs">
                  {t(locale, 'a2hs_banner_title')}
                </div>
                {!isCompactLandscape && (
                  <div className="truncate text-[10px] font-medium text-amber-100/80">
                    {t(locale, 'a2hs_banner_desc')}
                  </div>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {canNativeInstall && onNativeInstall && (
                <button
                  type="button"
                  data-testid="a2hs-banner-install-btn"
                  onClick={onNativeInstall}
                  className="ck-gold-btn whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-black"
                >
                  {t(locale, 'a2hs_install_now')}
                </button>
              )}
              <button
                type="button"
                data-testid="a2hs-banner-guide-btn"
                onClick={onOpenInstallGuide}
                className="ck-gold-btn whitespace-nowrap rounded-xl px-2.5 py-1 text-[11px] font-black"
              >
                ❓ {t(locale, 'a2hs_how_to')}
              </button>
              {onDismissInstallPrompt && (
                <button
                  type="button"
                  data-testid="a2hs-banner-dismiss-btn"
                  onClick={onDismissInstallPrompt}
                  className="rounded-lg px-1.5 py-1 text-xs font-bold text-amber-200/75 hover:bg-amber-200/15 hover:text-amber-100"
                  aria-label="Dismiss"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}

        <div
          className={`ck-parchment flex w-full flex-col items-center rounded-3xl text-center ${
            isCompactLandscape ? 'px-4 py-2' : 'px-6 py-4'
          }`}
        >
          {!isCompactLandscape && (
            <p className="text-xs font-bold text-[#5c361a]">
              {t(locale, 'title_tagline')}
            </p>
          )}

          <div
            className={`flex flex-wrap justify-center gap-1.5 font-mono text-[11px] font-bold ${
              isCompactLandscape ? 'mt-0.5' : 'mt-2.5 gap-2'
            }`}
          >
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2 py-0.5 text-[#2b1507]">
              {counts.biomes} {locale === 'en' ? 'Biomes' : '区'} · {counts.enemies}{' '}
              {locale === 'en' ? 'Foes' : '怪'} · {counts.recipes}{' '}
              {locale === 'en' ? 'Dishes' : '菜'}
            </span>
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2 py-0.5 text-[#2b1507]">
              {locale === 'en' ? 'Skills' : '技能卷'} {counts.skillNodes}
            </span>
            <span className="rounded-lg border-2 border-[#3b2314] bg-[#f3e1bc] px-2 py-0.5 text-[#78350f]">
              🏆 {snapshot.unlockedAchievements.length}/{counts.achievements}
            </span>
            {!isCompactLandscape && (
              <span
                className={`rounded-lg border-2 px-2.5 py-0.5 ${
                  ok
                    ? 'border-[#166534] bg-[#dcfce7] text-[#14532d]'
                    : 'border-[#991b1b] bg-[#fee2e2] text-[#7f1d1d]'
                }`}
              >
                Data: {ok ? 'OK' : 'FAIL'}
              </span>
            )}
          </div>

          <div
            className={`flex flex-wrap items-center justify-center gap-2 ${
              isCompactLandscape ? 'mt-1.5' : 'mt-3.5 gap-2.5'
            }`}
          >
            <button
              type="button"
              onClick={onEnterKitchen}
              className={`ck-gold-btn rounded-xl font-black tracking-wide ${
                isCompactLandscape ? 'px-5 py-1.5 text-xs' : 'px-7 py-2.5 text-sm'
              }`}
            >
              {hasProgress ? t(locale, 'title_continue') : t(locale, 'title_enter')}
            </button>
            <button
              type="button"
              data-testid="title-settings-btn"
              onClick={onOpenSettings}
              className={`ck-wood-btn rounded-xl font-bold ${
                isCompactLandscape ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs'
              }`}
            >
              {t(locale, 'title_settings')}
            </button>
            {snapshot.introSeen && (
              <button
                type="button"
                onClick={onReplayIntro}
                className={`ck-wood-btn rounded-xl font-bold ${
                  isCompactLandscape ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-xs'
                }`}
              >
                {t(locale, 'title_replay_intro')}
              </button>
            )}
            {hasProgress && (
              <button
                type="button"
                onClick={onResetSave}
                className={`ck-crimson-btn rounded-xl font-bold ${
                  isCompactLandscape ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-xs'
                }`}
              >
                {t(locale, 'title_reset_save')}
              </button>
            )}
          </div>

          <p
            className={`text-[11px] font-medium text-[#6b4226] ${
              isCompactLandscape ? 'mt-1 text-[10px]' : 'mt-2.5'
            }`}
          >
            {isTouchDevice
              ? `${t(locale, 'touch_joystick_hint')} · ${t(locale, 'touch_interact_hint')}`
              : t(locale, 'title_controls_hint')}
          </p>
        </div>
      </div>
    </div>
  );
});
