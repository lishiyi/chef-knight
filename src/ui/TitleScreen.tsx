import { memo, useRef } from 'react';
import { ART_ASSETS, t } from '@/data';
import type { ReadonlyGameSnapshot } from '@/game/core';
import { HearthFlameIcon } from '@/ui/components/HandDrawnIcons';
import { useGamepadNavigation } from '@/ui/useGamepadNavigation';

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
  readonly onOpenRogueliteStart?: () => void;
  readonly onResumeRoguelite?: () => void;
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
  onOpenRogueliteStart,
  onResumeRoguelite,
  onReplayIntro,
  onOpenSettings,
  onResetSave,
}: TitleScreenProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { counts } = snapshot.diagnostics.dataValidation;
  const hasProgress = snapshot.hasExistingSaveProgress;
  const hasRogueliteSave = snapshot.rogueliteCold.hasResumableRun;
  const locale = snapshot.locale;

  useGamepadNavigation({
    enabled: snapshot.scene === 'title' && snapshot.activeModal === 'none',
    containerRef,
    autoFocusSelector: '[data-testid="title-play-btn"]',
    onStart: onEnterKitchen,
  });

  return (
    <div
      ref={containerRef}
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
      <div className="absolute inset-0 bg-gradient-to-b from-[#130e12]/50 via-[#130e12]/10 to-[#130e12]/85" />

      {/* Top-Center Iconic Metallic Serving Cloche & Gold-Trimmed Wooden Shield Logo */}
      <div
        className={`relative z-10 flex flex-col items-center ${
          isCompactLandscape ? '-mt-2 scale-75' : 'mt-1'
        }`}
      >
        <div className="relative flex flex-col items-center">
          {/* Metallic silver cloche dome perched cleanly ABOVE the wooden shield banner */}
          <svg
            viewBox="0 0 360 112"
            className="h-20 w-64 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] sm:h-22 sm:w-72"
            aria-hidden="true"
          >
            <circle cx="180" cy="20" r="12" fill="#cbd5e1" stroke="#1b1416" strokeWidth="5" />
            <circle cx="176" cy="16" r="4" fill="#ffffff" />
            <path
              d="M52 104 C56 38 106 20 180 20 C254 20 304 38 308 104 Z"
              fill="#9ba3ad"
              stroke="#1b1416"
              strokeWidth="6"
            />
            <path
              d="M68 98 C74 46 116 30 180 30 C236 30 276 46 288 86 C264 52 226 40 176 40 C122 40 84 60 68 98 Z"
              fill="#e2e8f0"
              opacity="0.78"
            />
            <ellipse
              cx="222"
              cy="44"
              rx="18"
              ry="6"
              transform="rotate(14 222 44)"
              fill="#ffffff"
              opacity="0.9"
            />
            <rect
              x="40"
              y="96"
              width="280"
              height="12"
              rx="6"
              fill="#f3c14b"
              stroke="#1b1416"
              strokeWidth="4.5"
            />
            <path d="M34 42 L38 30 L42 42 L54 46 L42 50 L38 62 L34 50 L22 46 Z" fill="#fde047" />
            <path
              d="M322 54 L325 44 L328 54 L338 57 L328 60 L325 70 L322 60 L312 57 Z"
              fill="#fb923c"
            />
          </svg>

          {/* Carved Wooden Shield Banner with Gold Rim (sits cleanly below the cloche brim) */}
          <div className="-mt-2 flex flex-col items-center rounded-2xl border-[4px] border-[#f3c14b] bg-gradient-to-b from-[#8b5229] via-[#74411e] to-[#593014] px-9 py-2.5 text-center shadow-[0_0_0_4px_#1b1416,0_12px_28px_rgba(0,0,0,0.75)]">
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
              {t(locale, 'title_tagline')
                .replace('{biomes}', String(counts.biomes))
                .replace('{recipes}', String(counts.recipes))}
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
          </div>

          <div
            className={`flex flex-wrap items-center justify-center gap-2 ${
              isCompactLandscape ? 'mt-1.5' : 'mt-3.5 gap-2.5'
            }`}
          >
            <button
              type="button"
              data-testid="title-enter-btn"
              onClick={onEnterKitchen}
              className={`ck-gold-btn rounded-xl font-black tracking-wide ${
                isCompactLandscape ? 'px-5 py-1.5 text-xs' : 'px-7 py-2.5 text-sm'
              }`}
            >
              {hasProgress ? t(locale, 'title_continue') : t(locale, 'title_enter')}
            </button>
            {hasRogueliteSave && onResumeRoguelite && onOpenRogueliteStart ? (
              <>
                <button
                  type="button"
                  data-testid="title-roguelite-resume-btn"
                  onClick={onResumeRoguelite}
                  className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#3b1506] bg-gradient-to-b from-[#f97316] via-[#ea580c] to-[#c2410c] font-black tracking-wide text-amber-50 shadow-[0_3px_0_#3b1506] transition hover:brightness-110 active:translate-y-0.5 ${
                    isCompactLandscape ? 'px-3.5 py-1.5 text-xs' : 'px-4.5 py-2.5 text-sm'
                  }`}
                >
                  <HearthFlameIcon className="h-4 w-4 shrink-0" />
                  <span>{t(locale, 'rl_entry_resume_btn')}</span>
                </button>
                <button
                  type="button"
                  data-testid="title-roguelite-btn"
                  onClick={onOpenRogueliteStart}
                  className={`ck-wood-btn inline-flex items-center gap-1 rounded-xl font-bold ${
                    isCompactLandscape ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-xs'
                  }`}
                >
                  <HearthFlameIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{t(locale, 'rl_entry_new_btn')}</span>
                </button>
              </>
            ) : (
              onOpenRogueliteStart && (
                <button
                  type="button"
                  data-testid="title-roguelite-btn"
                  onClick={onOpenRogueliteStart}
                  className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#3b1506] bg-gradient-to-b from-[#f97316] via-[#ea580c] to-[#c2410c] font-black tracking-wide text-amber-50 shadow-[0_3px_0_#3b1506] transition hover:brightness-110 active:translate-y-0.5 ${
                    isCompactLandscape ? 'px-4 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'
                  }`}
                >
                  <HearthFlameIcon className="h-4 w-4 shrink-0" />
                  <span>{t(locale, 'rl_entry_btn')}</span>
                </button>
              )
            )}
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
