import { Component, type ErrorInfo, type ReactNode } from 'react';
import { SAVE_STORAGE_KEY } from '@/config/constants';

export interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly error: Error | null;
  readonly copyStatus: 'idle' | 'copied' | 'empty' | 'failed';
  readonly fallbackBase64: string | null;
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

/**
 * Top-level React error boundary providing graceful recovery ("重试") and emergency
 * Base64 save backup copy from localStorage if an unexpected runtime crash occurs.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    error: null,
    copyStatus: 'idle',
    fallbackBase64: null,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error, copyStatus: 'idle', fallbackBase64: null };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ChefKnight ErrorBoundary]', error, info.componentStack);
  }

  private readonly handleRetry = (): void => {
    this.setState({ error: null, copyStatus: 'idle', fallbackBase64: null });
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
    const { error, copyStatus, fallbackBase64 } = this.state;
    if (!error) {
      return this.props.children;
    }

    return (
      <div
        data-testid="error-boundary-fallback"
        role="alert"
        className="flex min-h-[100dvh] w-screen items-center justify-center bg-[#1c1410] p-4 text-[#2b1507]"
      >
        <div className="ck-parchment flex w-full max-w-md flex-col gap-3 rounded-2xl border-[3px] border-[#4b2812] p-5 shadow-2xl">
          <div className="flex items-center gap-2 border-b-2 border-[#c29760] pb-2">
            <span className="text-2xl" aria-hidden="true">
              🍳
            </span>
            <div>
              <h1 className="text-base font-black text-[#7c2d12]">厨房灶火意外熄灭了</h1>
              <p className="text-xs font-bold text-[#6b4226]">
                页面渲染发生异常，您的本地存档仍然安全保存在浏览器中。
              </p>
            </div>
          </div>

          <pre className="max-h-28 overflow-auto rounded-xl border border-[#c29760] bg-[#fff8e6] p-2.5 font-mono text-[11px] whitespace-pre-wrap text-[#9a3412]">
            {error.message || 'Unknown rendering error'}
          </pre>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="error-boundary-retry-btn"
              onClick={this.handleRetry}
              className="ck-emerald-btn flex-1 rounded-xl px-4 py-2 text-xs font-black"
            >
              🔄 重试
            </button>
            <button
              type="button"
              data-testid="error-boundary-copy-save-btn"
              onClick={() => {
                void this.handleCopySave();
              }}
              className="ck-gold-btn flex-1 rounded-xl px-4 py-2 text-xs font-black"
            >
              📋 复制当前 Base64 存档
            </button>
          </div>

          {copyStatus === 'copied' && (
            <p className="text-xs font-bold text-[#15803d]">
              ✓ 已复制当前 localStorage Base64 存档，可在设置中随时导入恢复。
            </p>
          )}
          {copyStatus === 'empty' && (
            <p className="text-xs font-bold text-[#92400e]">
              当前浏览器尚未写入本地存档（localStorage 为空）。
            </p>
          )}
          {copyStatus === 'failed' && fallbackBase64 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-[#9a3412]">
                剪贴板权限受限，请手动全选下方 Base64 存档文本复制：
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
