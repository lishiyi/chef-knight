import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SAVE_STORAGE_KEY } from '@/config/constants';
import { type Locale, type TranslationKey, t } from '@/data';
import {
  buildFinalCrashPayload,
  buildGitHubIssueUrl,
  type CrashReportPayload,
  type CrashSaveKind,
  type CrashSource,
  crashReporter,
  downloadCrashReportJson,
  formatCrashReportJson,
  getConfiguredCrashWebhookUrl,
  isFatalCrashSource,
  sendCrashReport,
} from '@/game/core/CrashReporter';
import { ROGUELITE_STORAGE_KEY } from '@/game/roguelite/RogueliteSaveStore';

export interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

type CopyStatus = 'idle' | 'copied' | 'empty' | 'failed';
type SendStatus = 'idle' | 'sending' | 'sent' | 'failed' | 'unconfigured';
type LogCopyStatus = 'idle' | 'copied' | 'failed';

interface ErrorBoundaryState {
  readonly error: Error | null;
  readonly report: CrashReportPayload | null;
  readonly userNote: string;
  readonly includeSave: boolean;
  readonly sendStatus: SendStatus;
  readonly sendMessage: string;
  readonly logCopyStatus: LogCopyStatus;
  readonly copyStatus: CopyStatus;
  readonly fallbackBase64: string | null;
}

const SOURCE_LABEL_KEYS: Readonly<Record<CrashSource, TranslationKey>> = {
  react: 'crash_source_react',
  engine_loop: 'crash_source_engine_loop',
  window_error: 'crash_source_window_error',
  unhandled_rejection: 'crash_source_unhandled_rejection',
  manual: 'crash_source_manual',
};

function resolveCrashLocale(): Locale {
  try {
    if (typeof window !== 'undefined' && 'localStorage' in window) {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { settings?: { locale?: unknown } };
        if (parsed?.settings?.locale === 'en' || parsed?.settings?.locale === 'zh') {
          return parsed.settings.locale;
        }
      }
    }
  } catch {
    // Ignore corrupt localStorage while rendering crash UI
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  }
  return 'zh';
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/** Reads the raw localStorage save blob and encodes it as portable Base64 matching SaveManager.importBase64. */
export function readCurrentSaveBase64(): string | null {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return null;
    }
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return encodeUtf8ToBase64(raw);
  } catch {
    return null;
  }
}

/** Reads the raw roguelite localStorage save blob and encodes it as Base64 without touching mainline save. */
export function readRogueliteSaveBase64(): string | null {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return null;
    }
    const raw = window.localStorage.getItem(ROGUELITE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return encodeUtf8ToBase64(raw);
  } catch {
    return null;
  }
}

function resolveReportSaveAttachment(report: CrashReportPayload): {
  readonly saveBase64: string | null;
  readonly saveKind: CrashSaveKind;
} {
  if (report.gameState?.scene === 'roguelite') {
    return {
      saveBase64: readRogueliteSaveBase64(),
      saveKind: 'roguelite',
    };
  }
  return {
    saveBase64: readCurrentSaveBase64(),
    saveKind: 'mainline',
  };
}

/**
 * Top-level unified crash overlay & React error boundary:
 * - Captures React render errors as well as engine RAF / window / Promise crashes via CrashReporter.
 * - Lets the player review diagnostics, optionally attach their Base64 save, and send via
 *   configured webhook, prefilled GitHub Issue, JSON copy, or `.json` file download.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private unsubscribeCrash: (() => void) | null = null;

  override state: ErrorBoundaryState = {
    error: null,
    report: null,
    userNote: '',
    includeSave: false,
    sendStatus: 'idle',
    sendMessage: '',
    logCopyStatus: 'idle',
    copyStatus: 'idle',
    fallbackBase64: null,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      error,
      sendStatus: 'idle',
      sendMessage: '',
      logCopyStatus: 'idle',
      copyStatus: 'idle',
      fallbackBase64: null,
    };
  }

  override componentDidMount(): void {
    this.unsubscribeCrash = crashReporter.subscribeCrash((report) => {
      if (!isFatalCrashSource(report.source)) {
        return;
      }
      if (this.state.error || this.state.report) {
        return;
      }
      const syntheticErr = new Error(report.error.message);
      syntheticErr.name = report.error.name;
      if (report.error.stack) {
        syntheticErr.stack = report.error.stack;
      }
      this.setState({
        error: syntheticErr,
        report,
        sendStatus: 'idle',
        sendMessage: '',
        logCopyStatus: 'idle',
        copyStatus: 'idle',
        fallbackBase64: null,
      });
    });
  }

  override componentWillUnmount(): void {
    this.unsubscribeCrash?.();
    this.unsubscribeCrash = null;
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ChefKnight ErrorBoundary]', error, info.componentStack);
    const report =
      crashReporter.captureError(error, 'react', {
        componentStack: info.componentStack ?? undefined,
        notifyListeners: false,
      }) ?? crashReporter.getLatestReport();
    if (report) {
      this.setState({ report });
    }
  }

  private buildExportReport(): CrashReportPayload | null {
    const { report, includeSave, userNote } = this.state;
    if (!report) {
      return null;
    }
    const attachment = includeSave ? resolveReportSaveAttachment(report) : null;
    return buildFinalCrashPayload(report, {
      includeSave,
      saveBase64: attachment?.saveBase64 ?? null,
      saveKind: attachment?.saveKind,
      userNote,
    });
  }

  private readonly handleRetry = (): void => {
    const source = this.state.report?.source;
    if (source === 'engine_loop' && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({
      error: null,
      report: null,
      userNote: '',
      includeSave: false,
      sendStatus: 'idle',
      sendMessage: '',
      logCopyStatus: 'idle',
      copyStatus: 'idle',
      fallbackBase64: null,
    });
  };

  private readonly handleSendLog = async (): Promise<void> => {
    const { report, includeSave, userNote } = this.state;
    if (!report) {
      return;
    }
    this.setState({ sendStatus: 'sending', sendMessage: '' });
    const attachment = includeSave ? resolveReportSaveAttachment(report) : null;
    const result = await sendCrashReport(report, {
      includeSave,
      saveBase64: attachment?.saveBase64 ?? null,
      saveKind: attachment?.saveKind,
      userNote,
    });
    const locale = resolveCrashLocale();
    if (result.ok) {
      this.setState({
        sendStatus: 'sent',
        sendMessage: t(locale, 'crash_send_ok', { id: report.reportId }),
      });
    } else if (result.notConfigured) {
      this.setState({
        sendStatus: 'unconfigured',
        sendMessage: t(locale, 'crash_send_unconfigured'),
      });
    } else {
      this.setState({
        sendStatus: 'failed',
        sendMessage: t(locale, 'crash_send_failed', {
          error: result.error ?? t(locale, 'crash_network_error'),
        }),
      });
    }
  };

  private readonly handleOpenGitHubIssue = (): void => {
    const { report, userNote } = this.state;
    if (!report || typeof window === 'undefined') {
      return;
    }
    const url = buildGitHubIssueUrl(report, { userNote });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  private readonly handleCopyLogJson = async (): Promise<void> => {
    const payload = this.buildExportReport();
    if (!payload) {
      return;
    }
    const json = formatCrashReportJson(payload);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
        this.setState({ logCopyStatus: 'copied' });
        return;
      }
    } catch {
      // fall through
    }
    this.setState({ logCopyStatus: 'failed' });
  };

  private readonly handleDownloadLogJson = (): void => {
    const payload = this.buildExportReport();
    if (!payload) {
      return;
    }
    downloadCrashReportJson(payload);
  };

  private readonly handleCopySave = async (): Promise<void> => {
    const encoded = readCurrentSaveBase64();
    if (!encoded) {
      this.setState({ copyStatus: 'empty', fallbackBase64: null });
      return;
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(encoded);
        this.setState({ copyStatus: 'copied', fallbackBase64: null });
        return;
      }
    } catch {
      // Fall through to inline textarea fallback below
    }
    this.setState({ copyStatus: 'failed', fallbackBase64: encoded });
  };

  override render(): ReactNode {
    const {
      error,
      report,
      userNote,
      includeSave,
      sendStatus,
      sendMessage,
      logCopyStatus,
      copyStatus,
      fallbackBase64,
    } = this.state;
    if (!error && !report) {
      return this.props.children;
    }

    const locale = resolveCrashLocale();
    const webhookConfigured = Boolean(getConfiguredCrashWebhookUrl());
    const sourceLabel = report
      ? t(locale, SOURCE_LABEL_KEYS[report.source])
      : t(locale, 'crash_source_default');
    const displayMessage = report?.error.message || error?.message || 'Unknown runtime error';
    const diagnosticPreview = report
      ? formatCrashReportJson(
          buildFinalCrashPayload(report, {
            includeSave: false,
            userNote,
          }),
        )
      : '';

    return (
      <div
        data-testid="error-boundary-fallback"
        role="alert"
        className="flex min-h-[100dvh] w-screen items-center justify-center bg-[#1c1410] p-3 text-[#2b1507]"
      >
        <div className="ck-parchment flex max-h-[92dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-2xl border-[3px] border-[#4b2812] p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-2 border-b-2 border-[#c29760] pb-2">
            <div className="flex items-center gap-2">
              <span className="text-2xl" aria-hidden="true">
                🍳
              </span>
              <div>
                <h1 className="text-base font-black text-[#7c2d12]">{t(locale, 'crash_title')}</h1>
                <p className="text-xs font-bold text-[#6b4226]">{t(locale, 'crash_subtitle')}</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-[#b45309] bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#92400e]">
              {sourceLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#6b4226]">
            {report && <span>{t(locale, 'crash_report_id', { id: report.reportId })}</span>}
            {report && (
              <span>{t(locale, 'crash_build_version', { version: report.build.id })}</span>
            )}
          </div>

          <pre className="max-h-24 overflow-auto rounded-xl border border-[#c29760] bg-[#fff8e6] p-2.5 font-mono text-[11px] whitespace-pre-wrap text-[#9a3412]">
            {displayMessage}
          </pre>

          {report && (
            <div className="space-y-2 rounded-xl border border-[#d6b382] bg-[#fffaf0] p-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-black text-[#5c3317]">
                  {t(locale, 'crash_note_label')}
                </span>
                <input
                  type="text"
                  value={userNote}
                  maxLength={300}
                  onChange={(e) => this.setState({ userNote: e.target.value })}
                  placeholder={t(locale, 'crash_note_placeholder')}
                  className="w-full rounded-lg border border-[#c29760] bg-white px-2.5 py-1.5 text-xs text-[#2b1507] outline-none focus:border-[#b45309]"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5c3317]">
                <input
                  type="checkbox"
                  checked={includeSave}
                  onChange={(e) => this.setState({ includeSave: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[#b45309]"
                />
                <span>
                  {t(
                    locale,
                    report.gameState?.scene === 'roguelite'
                      ? 'crash_include_roguelite_save'
                      : 'crash_include_save',
                  )}
                </span>
              </label>

              <details className="text-[11px] text-[#6b4226]">
                <summary className="cursor-pointer font-black text-[#7c2d12]">
                  {t(locale, 'crash_details_summary', { count: report.breadcrumbs.length })}
                </summary>
                <pre className="mt-1.5 max-h-36 overflow-auto rounded-lg border border-[#d6b382] bg-[#fff8e6] p-2 font-mono text-[10px] whitespace-pre-wrap text-[#4b2812]">
                  {diagnosticPreview}
                </pre>
              </details>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {webhookConfigured && (
                  <button
                    type="button"
                    data-testid="error-boundary-send-log-btn"
                    disabled={sendStatus === 'sending' || sendStatus === 'sent'}
                    onClick={() => {
                      void this.handleSendLog();
                    }}
                    className="ck-emerald-btn rounded-xl px-3 py-1.5 text-xs font-black disabled:opacity-60"
                  >
                    {sendStatus === 'sending'
                      ? t(locale, 'crash_sending')
                      : sendStatus === 'sent'
                        ? t(locale, 'crash_sent_btn')
                        : t(locale, 'crash_send_btn')}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="error-boundary-github-issue-btn"
                  onClick={this.handleOpenGitHubIssue}
                  className="ck-gold-btn rounded-xl px-3 py-1.5 text-xs font-black"
                >
                  {t(locale, 'crash_github_issue_btn')}
                </button>
                <button
                  type="button"
                  data-testid="error-boundary-copy-log-btn"
                  onClick={() => {
                    void this.handleCopyLogJson();
                  }}
                  className="rounded-xl border-2 border-[#8b5a2b] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#4b2812] hover:bg-[#fde68a]"
                >
                  {t(locale, 'crash_copy_json_btn')}
                </button>
                <button
                  type="button"
                  data-testid="error-boundary-download-log-btn"
                  onClick={this.handleDownloadLogJson}
                  className="rounded-xl border-2 border-[#8b5a2b] bg-[#fef3c7] px-3 py-1.5 text-xs font-black text-[#4b2812] hover:bg-[#fde68a]"
                >
                  {t(locale, 'crash_download_json_btn')}
                </button>
              </div>

              {sendMessage && (
                <p
                  className={`text-xs font-bold ${
                    sendStatus === 'sent' ? 'text-[#15803d]' : 'text-[#9a3412]'
                  }`}
                >
                  {sendMessage}
                </p>
              )}
              {logCopyStatus === 'copied' && (
                <p className="text-xs font-bold text-[#15803d]">{t(locale, 'crash_log_copied')}</p>
              )}
              {logCopyStatus === 'failed' && (
                <p className="text-xs font-bold text-[#9a3412]">
                  {t(locale, 'crash_log_copy_failed')}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="error-boundary-retry-btn"
              onClick={this.handleRetry}
              className="ck-emerald-btn flex-1 rounded-xl px-4 py-2 text-xs font-black"
            >
              {t(locale, 'crash_retry_btn')}
            </button>
            <button
              type="button"
              data-testid="error-boundary-copy-save-btn"
              onClick={() => {
                void this.handleCopySave();
              }}
              className="ck-gold-btn flex-1 rounded-xl px-4 py-2 text-xs font-black"
            >
              {t(locale, 'crash_copy_save_btn')}
            </button>
          </div>

          {copyStatus === 'copied' && (
            <p className="text-xs font-bold text-[#15803d]">{t(locale, 'crash_save_copied')}</p>
          )}
          {copyStatus === 'empty' && (
            <p className="text-xs font-bold text-[#92400e]">{t(locale, 'crash_save_empty')}</p>
          )}
          {copyStatus === 'failed' && fallbackBase64 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-[#9a3412]">
                {t(locale, 'crash_save_copy_failed')}
              </p>
              <textarea
                readOnly
                value={fallbackBase64}
                rows={3}
                className="w-full rounded-lg border border-[#b45309] bg-[#fffbeb] p-2 font-mono text-[10px] text-[#2b1507]"
              />
            </div>
          )}
        </div>
      </div>
    );
  }
}
