import { CRASH_REPORT_STORAGE_KEY } from '@/config/constants';
import type { ReadonlyGameSnapshot } from './Snapshot';

export type CrashSource =
  | 'react'
  | 'engine_loop'
  | 'window_error'
  | 'unhandled_rejection'
  | 'manual';

export type BreadcrumbCategory =
  | 'scene'
  | 'modal'
  | 'dungeon'
  | 'action'
  | 'input'
  | 'system'
  | 'console';

export interface CrashBreadcrumb {
  /** Seconds elapsed since CrashReporter booted. */
  readonly tSec: number;
  readonly cat: BreadcrumbCategory;
  readonly msg: string;
}

export interface CrashErrorInfo {
  readonly name: string;
  readonly message: string;
  readonly stack?: string;
  readonly componentStack?: string;
}

export interface CrashBuildInfo {
  readonly id: string;
  readonly builtAt: string;
}

export interface CrashEnvInfo {
  readonly href: string;
  readonly userAgent: string;
  readonly viewport: string;
  readonly dpr: number;
  readonly pwaStandalone: boolean;
  readonly language: string;
}

export interface CrashRunSummary {
  readonly biomeId: string;
  readonly layerIndex: number;
  readonly roomId: string;
  readonly roomKind: string;
  readonly timeRemainingSec: number;
  readonly enemiesDefeated: number;
  readonly remainingEnemies: number;
  readonly activeBossName?: string;
  readonly activeBlessingIds: readonly string[];
  readonly activeSynergyIds: readonly string[];
}

export interface CrashGameStateSummary {
  readonly scene: string;
  readonly activeModal: string;
  readonly selectedBiomeId: string;
  readonly businessDay: number;
  readonly equippedWeaponId: string;
  readonly controlMode: string;
  readonly lastInputKind: string;
  readonly gamepadConnected: boolean;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly fps: number;
  readonly entityCount: number;
  readonly enemyCount: number;
  readonly run: CrashRunSummary | null;
}

export interface CrashReportPayload {
  readonly schemaVersion: 1;
  readonly reportId: string;
  readonly timestamp: string;
  readonly source: CrashSource;
  readonly fingerprint: string;
  readonly build: CrashBuildInfo;
  readonly error: CrashErrorInfo;
  readonly env: CrashEnvInfo;
  readonly gameState: CrashGameStateSummary | null;
  readonly breadcrumbs: readonly CrashBreadcrumb[];
  readonly userNote?: string;
  readonly saveBase64?: string;
}

export interface CrashCaptureOptions {
  readonly componentStack?: string;
  readonly notifyListeners?: boolean;
}

export interface SendCrashReportOptions {
  readonly webhookUrl?: string;
  readonly includeSave?: boolean;
  readonly saveBase64?: string | null;
  readonly userNote?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

export interface SendCrashReportResult {
  readonly ok: boolean;
  readonly status?: number;
  readonly error?: string;
  readonly notConfigured?: boolean;
}

export interface CrashStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CrashReporterConfig {
  readonly maxBreadcrumbs?: number;
  readonly dedupeWindowMs?: number;
  readonly maxSessionReports?: number;
  readonly storage?: CrashStorageLike | null;
  readonly now?: () => number;
}

type CrashListener = (report: CrashReportPayload) => void;
type SnapshotProvider = () => ReadonlyGameSnapshot | null;

const DEFAULT_MAX_BREADCRUMBS = 45;
const DEFAULT_DEDUPE_WINDOW_MS = 30_000;
const DEFAULT_MAX_SESSION_REPORTS = 5;
const MAX_MESSAGE_LEN = 500;
const MAX_STACK_LEN = 3_500;
const MAX_BREADCRUMB_LEN = 160;
const MAX_USER_NOTE_LEN = 600;
const MAX_SAVE_BASE64_LEN = 48_000;
const DEFAULT_SEND_TIMEOUT_MS = 8_000;
const DEFAULT_GITHUB_REPO = 'lishiyi/chef-knight';

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLen - 12))}...[trimmed]`;
}

function getBuildInfo(): CrashBuildInfo {
  const id = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
  const builtAt = typeof __APP_BUILT_AT__ === 'string' ? __APP_BUILT_AT__ : '';
  return { id, builtAt };
}

function sanitizeHref(rawHref: string): string {
  try {
    const url = new URL(rawHref);
    return `${url.origin}${url.pathname}`;
  } catch {
    return rawHref.split('?')[0]?.split('#')[0] ?? '';
  }
}

function collectEnvInfo(): CrashEnvInfo {
  if (typeof window === 'undefined') {
    return {
      href: '',
      userAgent: 'node',
      viewport: '0x0',
      dpr: 1,
      pwaStandalone: false,
      language: '',
    };
  }
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const standaloneMedia =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;
  const iosStandalone = Boolean(
    (nav as (Navigator & { standalone?: boolean }) | undefined)?.standalone,
  );
  return {
    href: sanitizeHref(window.location?.href ?? ''),
    userAgent: truncate(nav?.userAgent ?? '', 240),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
    pwaStandalone: standaloneMedia || iosStandalone,
    language: nav?.language ?? '',
  };
}

export function normalizeCrashError(raw: unknown, componentStack?: string): CrashErrorInfo {
  let name = 'Error';
  let message = 'Unknown error';
  let stack: string | undefined;

  if (raw instanceof Error) {
    name = raw.name || 'Error';
    message = raw.message || String(raw);
    stack = raw.stack;
  } else if (typeof raw === 'string') {
    message = raw;
  } else if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (typeof rec.name === 'string' && rec.name) {
      name = rec.name;
    }
    if (typeof rec.message === 'string' && rec.message) {
      message = rec.message;
    } else {
      try {
        message = JSON.stringify(raw);
      } catch {
        message = String(raw);
      }
    }
    if (typeof rec.stack === 'string') {
      stack = rec.stack;
    }
  } else if (raw !== undefined && raw !== null) {
    message = String(raw);
  }

  return {
    name: truncate(name, 80),
    message: truncate(message, MAX_MESSAGE_LEN),
    ...(stack ? { stack: truncate(stack, MAX_STACK_LEN) } : {}),
    ...(componentStack ? { componentStack: truncate(componentStack.trim(), MAX_STACK_LEN) } : {}),
  };
}

export function computeErrorFingerprint(error: CrashErrorInfo): string {
  const firstStackLine =
    error.stack
      ?.split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0 && !line.startsWith(error.name)) ?? '';
  return `${error.name}|${error.message.slice(0, 120)}|${firstStackLine.slice(0, 140)}`;
}

export function extractGameStateSummary(
  snapshot: ReadonlyGameSnapshot | null | undefined,
): CrashGameStateSummary | null {
  if (!snapshot) {
    return null;
  }
  const run: CrashRunSummary | null = snapshot.run.active
    ? {
        biomeId: snapshot.run.biomeId,
        layerIndex: snapshot.run.layerIndex,
        roomId: snapshot.run.roomMap.currentRoomId,
        roomKind: snapshot.run.roomMap.currentRoomKind,
        timeRemainingSec: Number(snapshot.run.timeRemainingSec.toFixed(1)),
        enemiesDefeated: snapshot.run.enemiesDefeated,
        remainingEnemies: snapshot.run.remainingEnemies,
        ...(snapshot.run.activeBoss ? { activeBossName: snapshot.run.activeBoss.nameZh } : {}),
        activeBlessingIds: snapshot.run.activeBlessings.map((b) => b.id),
        activeSynergyIds: [...snapshot.run.activeSynergyIds],
      }
    : null;

  return {
    scene: snapshot.scene,
    activeModal: snapshot.activeModal,
    selectedBiomeId: snapshot.selectedBiomeId,
    businessDay: snapshot.businessDay,
    equippedWeaponId: snapshot.equippedWeaponId,
    controlMode: snapshot.controlMode,
    lastInputKind: snapshot.lastInputKind,
    gamepadConnected: snapshot.gamepadConnected,
    playerHp: Math.round(snapshot.player.hp),
    playerMaxHp: Math.round(snapshot.player.maxHp),
    fps: snapshot.diagnostics.fps,
    entityCount: snapshot.diagnostics.entityCount,
    enemyCount: snapshot.diagnostics.enemyCount,
    run,
  };
}

function generateReportId(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const suffix = Math.random().toString(36).slice(2, 8);
  return `ck-${y}${m}${day}-${suffix}`;
}

export function getConfiguredCrashWebhookUrl(): string {
  try {
    const raw = import.meta.env?.VITE_CRASH_WEBHOOK_URL;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function getConfiguredCrashIssueRepo(): string {
  try {
    const raw = import.meta.env?.VITE_CRASH_ISSUE_REPO;
    if (typeof raw === 'string' && raw.trim().includes('/')) {
      return raw.trim();
    }
  } catch {
    // fallback below
  }
  return DEFAULT_GITHUB_REPO;
}

export function buildFinalCrashPayload(
  report: CrashReportPayload,
  options?: {
    readonly includeSave?: boolean;
    readonly saveBase64?: string | null;
    readonly userNote?: string;
  },
): CrashReportPayload {
  const trimmedNote = options?.userNote?.trim();
  const saveStr =
    options?.includeSave && options.saveBase64
      ? truncate(options.saveBase64, MAX_SAVE_BASE64_LEN)
      : undefined;

  return {
    ...report,
    ...(trimmedNote ? { userNote: truncate(trimmedNote, MAX_USER_NOTE_LEN) } : {}),
    ...(saveStr ? { saveBase64: saveStr } : {}),
  };
}

export function formatCrashReportJson(report: CrashReportPayload): string {
  return JSON.stringify(report, null, 2);
}

function isGoogleAppsScriptWebhook(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

export async function sendCrashReport(
  report: CrashReportPayload,
  options: SendCrashReportOptions = {},
): Promise<SendCrashReportResult> {
  const webhookUrl = (options.webhookUrl ?? getConfiguredCrashWebhookUrl()).trim();
  if (!webhookUrl) {
    return {
      ok: false,
      notConfigured: true,
      error: 'Crash webhook URL is not configured (VITE_CRASH_WEBHOOK_URL).',
    };
  }

  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchFn) {
    return { ok: false, error: 'Fetch API is unavailable in this environment.' };
  }

  const payload = buildFinalCrashPayload(report, {
    includeSave: options.includeSave,
    saveBase64: options.saveBase64,
    userNote: options.userNote,
  });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? DEFAULT_SEND_TIMEOUT_MS;
  const timer =
    controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  // Google Apps Script Web Apps do not answer CORS preflight (OPTIONS).
  // Sending text/plain keeps it a CORS-simple request while doPost(e) still parses JSON.
  const contentType = isGoogleAppsScriptWebhook(webhookUrl)
    ? 'text/plain;charset=utf-8'
    : 'application/json';

  try {
    const res = await fetchFn(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: JSON.stringify(payload),
      redirect: 'follow',
      keepalive: true,
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

export function buildGitHubIssueUrl(
  report: CrashReportPayload,
  options?: { readonly repo?: string; readonly userNote?: string },
): string {
  const repo = options?.repo ?? getConfiguredCrashIssueRepo();
  const title = `[Crash][${report.source}] ${report.error.name}: ${report.error.message}`.slice(
    0,
    120,
  );
  const recentCrumbs = report.breadcrumbs
    .slice(-12)
    .map((b) => `- [t+${b.tSec.toFixed(1)}s][${b.cat}] ${b.msg}`)
    .join('\n');

  const lines: string[] = [
    '## 崩溃报告 (Crash Report)',
    `- **Report ID**: \`${report.reportId}\``,
    `- **Build**: \`${report.build.id}\` (${report.build.builtAt || 'n/a'})`,
    `- **Source**: \`${report.source}\``,
    `- **Time**: ${report.timestamp}`,
    `- **Env**: ${report.env.viewport} @${report.env.dpr}x | PWA=${report.env.pwaStandalone} | ${report.env.userAgent}`,
  ];

  const note = options?.userNote?.trim() || report.userNote?.trim();
  if (note) {
    lines.push('', '### 玩家补充说明', note);
  }

  lines.push(
    '',
    '### 错误信息',
    '```',
    `${report.error.name}: ${report.error.message}`,
    ...(report.error.stack ? [truncate(report.error.stack, 1100)] : []),
    '```',
  );

  if (report.gameState) {
    lines.push('', '### 游戏现场', '```json', JSON.stringify(report.gameState, null, 2), '```');
  }

  if (recentCrumbs) {
    lines.push('', '### 最近操作轨迹', recentCrumbs);
  }

  const body = truncate(lines.join('\n'), 3_200);
  const params = new URLSearchParams({
    title,
    body,
    labels: 'bug,crash',
  });
  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

export function downloadCrashReportJson(report: CrashReportPayload): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  try {
    const json = formatCrashReportJson(report);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `chef-knight-crash-${report.reportId}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

function getDefaultStorage(): CrashStorageLike | null {
  try {
    if (typeof window !== 'undefined' && 'localStorage' in window) {
      return window.localStorage;
    }
  } catch {
    // Storage may be disabled in private mode
  }
  return null;
}

const BENIGN_WINDOW_ERROR_PATTERNS: readonly RegExp[] = [
  /^ResizeObserver loop completed with undelivered notifications\.?/i,
  /^ResizeObserver loop limit exceeded\.?/i,
];

/**
 * Returns true for non-fatal browser layout notifications (such as Chromium's
 * ResizeObserver loop warning) that surface as window `error` events and should
 * not interrupt gameplay or generate crash reports.
 */
export function isBenignBrowserError(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) {
    return false;
  }
  return BENIGN_WINDOW_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export class CrashReporter {
  private readonly maxBreadcrumbs: number;
  private readonly dedupeWindowMs: number;
  private readonly maxSessionReports: number;
  private readonly storage: CrashStorageLike | null;
  private readonly now: () => number;
  private readonly bootTimeMs: number;

  private readonly breadcrumbs: CrashBreadcrumb[] = [];
  private readonly listeners = new Set<CrashListener>();
  private readonly recentFingerprints = new Map<string, number>();
  private snapshotProvider: SnapshotProvider | null = null;
  private sessionReportCount = 0;
  private latestReport: CrashReportPayload | null = null;
  private globalHandlersUninstall: (() => void) | null = null;

  constructor(config: CrashReporterConfig = {}) {
    this.maxBreadcrumbs = config.maxBreadcrumbs ?? DEFAULT_MAX_BREADCRUMBS;
    this.dedupeWindowMs = config.dedupeWindowMs ?? DEFAULT_DEDUPE_WINDOW_MS;
    this.maxSessionReports = config.maxSessionReports ?? DEFAULT_MAX_SESSION_REPORTS;
    this.storage = config.storage === undefined ? getDefaultStorage() : config.storage;
    this.now = config.now ?? (() => Date.now());
    this.bootTimeMs = this.now();
  }

  setSnapshotProvider(provider: SnapshotProvider | null): void {
    this.snapshotProvider = provider;
  }

  addBreadcrumb(cat: BreadcrumbCategory, msg: string): void {
    const trimmed = msg.trim();
    if (!trimmed) {
      return;
    }
    const tSec = Number(Math.max(0, (this.now() - this.bootTimeMs) / 1000).toFixed(2));
    this.breadcrumbs.push({
      tSec,
      cat,
      msg: truncate(trimmed, MAX_BREADCRUMB_LEN),
    });
    if (this.breadcrumbs.length > this.maxBreadcrumbs) {
      this.breadcrumbs.splice(0, this.breadcrumbs.length - this.maxBreadcrumbs);
    }
  }

  getBreadcrumbs(): readonly CrashBreadcrumb[] {
    return [...this.breadcrumbs];
  }

  getLatestReport(): CrashReportPayload | null {
    return this.latestReport;
  }

  subscribeCrash(listener: CrashListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  captureError(
    rawError: unknown,
    source: CrashSource,
    options: CrashCaptureOptions = {},
  ): CrashReportPayload | null {
    const nowMs = this.now();
    const error = normalizeCrashError(rawError, options.componentStack);
    if (source === 'window_error' && isBenignBrowserError(error.message)) {
      return null;
    }
    const fingerprint = computeErrorFingerprint(error);

    const prevTs = this.recentFingerprints.get(fingerprint);
    if (prevTs !== undefined && nowMs - prevTs < this.dedupeWindowMs) {
      return null;
    }
    if (this.sessionReportCount >= this.maxSessionReports) {
      return null;
    }

    this.recentFingerprints.set(fingerprint, nowMs);
    this.sessionReportCount += 1;

    let snapshot: ReadonlyGameSnapshot | null = null;
    try {
      snapshot = this.snapshotProvider?.() ?? null;
    } catch {
      snapshot = null;
    }

    const report: CrashReportPayload = {
      schemaVersion: 1,
      reportId: generateReportId(nowMs),
      timestamp: new Date(nowMs).toISOString(),
      source,
      fingerprint,
      build: getBuildInfo(),
      error,
      env: collectEnvInfo(),
      gameState: extractGameStateSummary(snapshot),
      breadcrumbs: this.getBreadcrumbs(),
    };

    this.latestReport = report;
    this.persistLastCrashReport(report);

    if (options.notifyListeners !== false) {
      for (const listener of this.listeners) {
        try {
          listener(report);
        } catch {
          // Never let a crash listener throw recursively
        }
      }
    }

    return report;
  }

  persistLastCrashReport(report: CrashReportPayload): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(CRASH_REPORT_STORAGE_KEY, JSON.stringify(report));
    } catch {
      // Ignore quota / security errors
    }
  }

  readLastCrashReport(): CrashReportPayload | null {
    if (!this.storage) {
      return null;
    }
    try {
      const raw = this.storage.getItem(CRASH_REPORT_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<CrashReportPayload>;
      if (parsed && parsed.schemaVersion === 1 && typeof parsed.reportId === 'string') {
        return parsed as CrashReportPayload;
      }
      return null;
    } catch {
      return null;
    }
  }

  clearLastCrashReport(): void {
    this.latestReport = null;
    if (!this.storage) {
      return;
    }
    try {
      this.storage.removeItem(CRASH_REPORT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  /** Registers global window error & unhandledrejection listeners (idempotent). */
  installGlobalCrashHandlers(): () => void {
    if (this.globalHandlersUninstall) {
      return this.globalHandlersUninstall;
    }
    if (typeof window === 'undefined') {
      return () => {};
    }

    const onError = (event: ErrorEvent): void => {
      const rawMessage =
        event.message ||
        (event.error instanceof Error
          ? event.error.message
          : typeof event.error === 'string'
            ? event.error
            : '');
      if (isBenignBrowserError(rawMessage)) {
        return;
      }
      const err =
        event.error ??
        new Error(
          event.message
            ? `${event.message}${event.filename ? ` (${event.filename}:${event.lineno}:${event.colno})` : ''}`
            : 'Uncaught window error',
        );
      this.captureError(err, 'window_error');
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
      this.captureError(event.reason ?? 'Unhandled promise rejection', 'unhandled_rejection');
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    const uninstall = (): void => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      if (this.globalHandlersUninstall === uninstall) {
        this.globalHandlersUninstall = null;
      }
    };
    this.globalHandlersUninstall = uninstall;
    return uninstall;
  }
}

export const crashReporter = new CrashReporter();
