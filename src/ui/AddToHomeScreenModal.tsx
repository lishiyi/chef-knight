import { memo, useState } from 'react';
import { t, type Locale } from '@/data';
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
  const [tab, setTab] = useState<GuideTab>(() =>
    platform === 'android' ? 'android' : 'ios',
  );

  if (!open) {
    return null;
  }

  const isEn = locale === 'en';

  return (
    <div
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
              <h2 className="truncate text-base font-black text-[#2b1507] sm:text-lg">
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
                  {isEn
                    ? '⚡ One-Tap Install Ready!'
                    : '⚡ 当前浏览器支持一键添加到主屏幕！'}
                </div>
                <div className="mt-0.5 text-[11px] font-bold text-[#92400e]">
                  {isEn
                    ? 'Tap the button to install Chef Knight as a fullscreen app.'
                    : '点击右侧按钮即可直接安装为全屏桌面图标，无需手动步骤。'}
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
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
                    {isEn ? 'Open in Safari Browser' : '使用 Safari 浏览器打开本页面'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'If you opened this inside WeChat or another in-app browser, tap "Open in Safari" first.'
                      : '若在微信等 App 内置浏览器打开，请先点击右上角「…」，选择「在默认浏览器 / Safari 中打开」。'}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  2
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="flex flex-wrap items-center gap-1.5 font-black text-[#2b1507]">
                    <span>
                      {isEn ? 'Tap the Share button' : '点击浏览器工具栏的「分享」图标'}
                    </span>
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
                      {isEn ? 'Share' : '分享'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'Located at the bottom bar on iPhone, or top-right toolbar on iPad.'
                      : 'iPhone 在屏幕正下方工具栏中间，iPad 在右上角地址栏旁边。'}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  3
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {isEn
                      ? 'Tap "Add to Home Screen" → "Add"'
                      : '向上滑动菜单，点击「添加到主屏幕」→「添加」'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'Launch Chef Knight from the new home screen icon to enjoy fullscreen play without Safari bars!'
                      : '之后直接从手机/iPad 桌面图标启动《地牢大厨》，即可隐藏地址栏、满屏横版畅玩并支持离线打开！'}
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
                    {isEn
                      ? 'Open the browser menu (⋮) in Chrome or Edge'
                      : '在 Chrome / Edge 浏览器中点击右上角「⋮」菜单'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'If you see an Install icon in the address bar, you can tap it directly.'
                      : '如果地址栏已出现安装图标或上方出现“一键添加”按钮，也可以直接点击安装。'}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  2
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {isEn
                      ? 'Select "Add to Home screen" or "Install app"'
                      : '选择「添加到主屏幕」或「安装应用」'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'Confirm "Install" in the popup dialog.'
                      : '在弹出的确认框中点击「安装 / 添加」。'}
                  </p>
                </div>
              </li>

              <li className="ck-parchment-card flex items-start gap-2.5 rounded-2xl p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#3b2314] bg-amber-400 font-mono text-xs font-black text-[#2b1507]">
                  3
                </span>
                <div className="min-w-0 leading-relaxed">
                  <div className="font-black text-[#2b1507]">
                    {isEn
                      ? 'Launch from your Home Screen icon!'
                      : '从桌面图标启动，自动全屏 + 离线可玩！'}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#6b4226]">
                    {isEn
                      ? 'Your save progress stays safely stored and updates automatically whenever a new version ships.'
                      : '存档保留在本地，有新版本发布时依然会自动检测并提示一键升级。'}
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
