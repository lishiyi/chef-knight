import { memo, useRef, useState } from 'react';
import { type Locale, t } from '@/data';
import { useDialogA11y } from '@/ui/useDialogA11y';
import type { InstallPlatform } from '@/ui/usePwaInstall';

interface AddToHomeScreenModalProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly platform: InstallPlatform;
  readonly canNativeInstall: boolean;
  readonly onNativeInstall: () => void;
  readonly onClose: () => void;
}

type GuideTab = 'ios' | 'android';

/**
 * Interactive step-by-step Add to Home Screen (PWA) guide modal for iOS Safari & Android Chrome/Edge.
 */
export const AddToHomeScreenModal = memo(function AddToHomeScreenModal({
  open,
  locale,
  platform,
  canNativeInstall,
  onNativeInstall,
  onClose,
}: AddToHomeScreenModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<GuideTab>(() => (platform === 'android' ? 'android' : 'ios'));

  useDialogA11y({ open, containerRef, onClose });

  if (!open) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="a2hs-modal-title"
      tabIndex={-1}
      data-testid="a2hs-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/78 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="ck-parchment flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl p-4 text-[#3b200c] sm:p-5">
        {/* Header */}
        <div className="flex shrink-0 flex-nowrap items-center justify-between gap-2.5 border-b-2 border-[#c8a878] pb-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
              alt="Chef Knight"
              data-testid="a2hs-app-icon-preview"
              className="h-12 w-12 shrink-0 rounded-[22%] border-2 border-[#3b2314] object-cover shadow-md"
            />
            <div className="min-w-0">
              <h2
                id="a2hs-modal-title"
                className="truncate text-base font-black text-[#2b1507] sm:text-lg"
              >
                {t(locale, 'a2hs_modal_title')}
              </h2>
              <p className="mt-0.5 text-[11px] font-bold text-[#6b4226]">
                {t(locale, 'a2hs_modal_subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="a2hs-modal-close"
            onClick={onClose}
            className="ck-wood-btn shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold"
          >
            {t(locale, 'close')}
          </button>
        </div>

        {/* Scrollable body */}
        <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-0.5 text-xs">
          {/* Native 1-tap install CTA when Chrome / Edge supports beforeinstallprompt */}
          {canNativeInstall && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#d97706] bg-gradient-to-r from-[#fef3c7] to-[#fde68a] p-3 shadow-sm">
              <div className="min-w-0">
                <div className="font-black text-[#78350f]">
                  {t(locale, 'a2hs_native_ready_title')}
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-[#92400e]">
                  {t(locale, 'a2hs_native_ready_desc')}
                </div>
              </div>
              <button
                type="button"
                data-testid="a2hs-native-install-btn"
                onClick={onNativeInstall}
                className="ck-gold-btn shrink-0 rounded-xl px-3.5 py-2 text-xs font-black"
              >
                📲 {t(locale, 'a2hs_install_now')}
              </button>
            </div>
          )}

          {/* Platform tabs */}
          <div role="tablist" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ios'}
              data-testid="a2hs-tab-ios"
              onClick={() => setTab('ios')}
              className={`rounded-xl px-3 py-2 text-xs font-black transition ${
                tab === 'ios' ? 'ck-gold-btn' : 'ck-wood-btn opacity-85'
              }`}
            >
              🍎 iPhone / iPad (Safari)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'android'}
              data-testid="a2hs-tab-android"
              onClick={() => setTab('android')}
              className={`rounded-xl px-3 py-2 text-xs font-black transition ${
                tab === 'android' ? 'ck-gold-btn' : 'ck-wood-btn opacity-85'
              }`}
            >
              🤖 Android (Chrome / Edge)
            </button>
          </div>

          {tab === 'ios' ? (
            <ol className="space-y-2.5">
              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  1
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {t(locale, 'a2hs_ios_step1_title')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_ios_step1_desc')}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  2
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="flex flex-wrap items-center gap-1.5 font-black text-[#2b1507]">
                    <span>{t(locale, 'a2hs_ios_step2_title')}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#a87c4f] bg-[#fff8e7] px-1.5 py-0.5 text-[10px] text-[#0369a1]">
                      <svg
                        viewBox="0 0 20 20"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M10 3v9" />
                        <path d="M6.5 6.5L10 3l3.5 3.5" />
                        <path d="M4.5 10v6a1.5 1.5 0 0 0 1.5 1.5h8A1.5 1.5 0 0 0 15.5 16v-6" />
                      </svg>
                      {t(locale, 'a2hs_ios_share_label')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_ios_step2_desc')}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  3
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {t(locale, 'a2hs_ios_step3_title')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_ios_step3_desc')}
                  </p>
                </div>
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5">
              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  1
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {t(locale, 'a2hs_android_step1_title')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_android_step1_desc')}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  2
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {t(locale, 'a2hs_android_step2_title')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_android_step2_desc')}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  3
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {t(locale, 'a2hs_android_step3_title')}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {t(locale, 'a2hs_android_step3_desc')}
                  </p>
                </div>
              </li>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
});
