import { memo, useState } from 'react';
import { SAVE_SCHEMA_VERSION } from '@/config/constants';
import { type Locale, t } from '@/data';
import type { SavePersistenceStatus } from '@/game/core';

interface SaveStatusBannerProps {
  readonly locale: Locale;
  readonly saveStatus: SavePersistenceStatus;
  readonly onRefreshClient: () => void;
  readonly onRetrySave: () => void;
}

/**
 * Non-blocking banner for critical save-data safety states:
 * 1. S1: Future-version local save detected -> read-only protection active (never overwrites).
 * 2. S2: Storage write failure (e.g. QuotaExceededError) -> dirty preserved with retry & dismiss.
 */
export const SaveStatusBanner = memo(function SaveStatusBanner({
  locale,
  saveStatus,
  onRefreshClient,
  onRetrySave,
}: SaveStatusBannerProps) {
  const [dismissedErrorSeq, setDismissedErrorSeq] = useState<number>(0);

  if (saveStatus.readOnlyFutureVersion) {
    const versionTag =
      saveStatus.detectedFutureVersion !== null
        ? ` (v${saveStatus.detectedFutureVersion} > v${SAVE_SCHEMA_VERSION})`
        : '';
    return (
      <div
        role="alert"
        data-testid="save-future-version-banner"
        className="ck-safe-top pointer-events-none fixed top-2 right-0 left-0 z-50 flex justify-center px-3"
      >
        <div className="ck-parchment pointer-events-auto flex max-w-[min(94vw,42rem)] flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#b91c1c] px-4 py-2 text-xs shadow-2xl">
          <div className="text-center sm:text-left">
            <div className="font-black text-[#7f1d1d]">
              🔒 {t(locale, 'save_future_version_title')}
              {versionTag}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#5c2d0e]">
              {t(locale, 'save_future_version_desc')}
            </div>
          </div>
          <button
            type="button"
            data-testid="save-future-version-refresh-btn"
            onClick={onRefreshClient}
            className="ck-gold-btn shrink-0 rounded-xl px-3 py-1 text-xs font-black"
          >
            🔄 {t(locale, 'save_future_version_refresh')}
          </button>
        </div>
      </div>
    );
  }

  const showWriteError =
    saveStatus.writeFailureCount > 0 && saveStatus.writeFailureNoticeSeq !== dismissedErrorSeq;
  if (!showWriteError) {
    return null;
  }

  const messageKey = saveStatus.retryExhausted
    ? 'save_write_failed_exhausted'
    : 'save_write_failed_title';

  return (
    <div
      role="status"
      data-testid="save-write-error-banner"
      className="ck-safe-top pointer-events-none fixed top-2 right-0 left-0 z-50 flex justify-center px-3"
    >
      <div className="ck-parchment pointer-events-auto flex max-w-[min(94vw,40rem)] flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[#d97706] px-3.5 py-2 text-xs shadow-2xl">
        <span className="font-black text-[#7c2d12]">⚠️ {t(locale, messageKey)}</span>
        <button
          type="button"
          data-testid="save-write-retry-btn"
          onClick={onRetrySave}
          className="ck-gold-btn rounded-xl px-3 py-1 text-xs font-black"
        >
          {t(locale, 'save_write_retry_btn')}
        </button>
        <button
          type="button"
          data-testid="save-write-dismiss-btn"
          onClick={() => setDismissedErrorSeq(saveStatus.writeFailureNoticeSeq)}
          className="ck-wood-btn rounded-xl px-2.5 py-1 text-[11px] font-bold"
        >
          {t(locale, 'save_write_dismiss_btn')}
        </button>
      </div>
    </div>
  );
});
