export type GamepadLayout = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export interface GamepadGlyphs {
  readonly layout: GamepadLayout;
  readonly badgeLabel: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly secondary: string;
  readonly tertiary: string;
  readonly lb: string;
  readonly rb: string;
  readonly lt: string;
  readonly rt: string;
  readonly start: string;
  readonly select: string;
}

export interface RadialStickResult {
  readonly x: number;
  readonly y: number;
  readonly magnitude: number;
}

export const DEFAULT_GAMEPAD_DEADZONE = 0.18;
export const MIN_GAMEPAD_DEADZONE = 0.08;
export const MAX_GAMEPAD_DEADZONE = 0.35;
export const ANALOG_TRIGGER_THRESHOLD = 0.35;

/** Detects controller family from the browser Gamepad.id string. */
export function detectGamepadLayout(id: string): GamepadLayout {
  const lower = (id ?? '').toLowerCase();
  if (
    lower.includes('dualsense') ||
    lower.includes('dualshock') ||
    lower.includes('playstation') ||
    lower.includes('wireless controller') ||
    lower.includes('054c')
  ) {
    return 'playstation';
  }
  if (
    lower.includes('nintendo') ||
    lower.includes('pro controller') ||
    lower.includes('joy-con') ||
    lower.includes('057e')
  ) {
    return 'nintendo';
  }
  if (
    lower.includes('xbox') ||
    lower.includes('xinput') ||
    lower.includes('045e') ||
    lower.includes('steam') ||
    lower.includes('8bitdo')
  ) {
    return 'xbox';
  }
  return 'generic';
}

const GLYPHS_BY_LAYOUT: Readonly<Record<GamepadLayout, GamepadGlyphs>> = Object.freeze({
  xbox: Object.freeze({
    layout: 'xbox',
    badgeLabel: 'Xbox',
    confirm: 'A',
    cancel: 'B',
    secondary: 'X',
    tertiary: 'Y',
    lb: 'LB',
    rb: 'RB',
    lt: 'LT',
    rt: 'RT',
    start: 'Menu',
    select: 'View',
  }),
  playstation: Object.freeze({
    layout: 'playstation',
    badgeLabel: 'PS',
    confirm: '✕',
    cancel: '○',
    secondary: '□',
    tertiary: '△',
    lb: 'L1',
    rb: 'R1',
    lt: 'L2',
    rt: 'R2',
    start: 'Options',
    select: 'Share',
  }),
  nintendo: Object.freeze({
    layout: 'nintendo',
    badgeLabel: 'Switch',
    confirm: 'B',
    cancel: 'A',
    secondary: 'Y',
    tertiary: 'X',
    lb: 'L',
    rb: 'R',
    lt: 'ZL',
    rt: 'ZR',
    start: '+',
    select: '-',
  }),
  generic: Object.freeze({
    layout: 'generic',
    badgeLabel: '手柄',
    confirm: 'A',
    cancel: 'B',
    secondary: 'X',
    tertiary: 'Y',
    lb: 'LB',
    rb: 'RB',
    lt: 'LT',
    rt: 'RT',
    start: 'Start',
    select: 'Back',
  }),
});

export function getGamepadGlyphs(layout: GamepadLayout): GamepadGlyphs {
  return GLYPHS_BY_LAYOUT[layout] ?? GLYPHS_BY_LAYOUT.generic;
}

/** Clamps deadzone into a safe ergonomic range. */
export function clampGamepadDeadzone(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GAMEPAD_DEADZONE;
  return Math.max(MIN_GAMEPAD_DEADZONE, Math.min(MAX_GAMEPAD_DEADZONE, value));
}

/**
 * Applies a circular radial deadzone with smooth linear rescaling from [deadzone, 1] -> [0, 1].
 * Eliminates cardinal snapping and sudden speed jumps at the deadzone edge.
 */
export function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone = DEFAULT_GAMEPAD_DEADZONE,
): RadialStickResult {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const dz = Math.max(0, Math.min(0.9, deadzone));
  const rawMag = Math.hypot(x, y);
  if (rawMag <= dz || rawMag <= 1e-6) {
    return { x: 0, y: 0, magnitude: 0 };
  }
  const rescaled = Math.min(1, (rawMag - dz) / (1 - dz));
  const scale = rescaled / rawMag;
  return {
    x: x * scale,
    y: y * scale,
    magnitude: rescaled,
  };
}

/** Reads standard gamepad button state with analog trigger threshold support. */
export function isGamepadButtonActive(
  pad: Gamepad,
  index: number,
  analogThreshold = ANALOG_TRIGGER_THRESHOLD,
): boolean {
  const btn = pad.buttons[index];
  if (!btn) return false;
  return Boolean(btn.pressed) || (typeof btn.value === 'number' && btn.value > analogThreshold);
}

/** Checks if a gamepad currently has any non-trivial stick or button activity. */
export function hasGamepadActivity(pad: Gamepad, deadzone = DEFAULT_GAMEPAD_DEADZONE): boolean {
  const lMag = Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  const rMag = Math.hypot(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
  if (lMag > deadzone + 0.05 || rMag > deadzone + 0.05) {
    return true;
  }
  for (let i = 0; i < pad.buttons.length; i += 1) {
    if (isGamepadButtonActive(pad, i)) {
      return true;
    }
  }
  return false;
}

/**
 * Selects the most relevant connected gamepad:
 * 1) Any connected pad currently showing user activity (stick/button input),
 * 2) Otherwise the previously preferred pad index if still connected,
 * 3) Otherwise the first connected pad.
 */
export function selectActiveGamepad(
  pads: ArrayLike<Gamepad | null> | null | undefined,
  preferredIndex: number,
  deadzone = DEFAULT_GAMEPAD_DEADZONE,
): Gamepad | null {
  if (!pads || pads.length === 0) return null;

  let preferredPad: Gamepad | null = null;
  let firstConnected: Gamepad | null = null;

  for (let i = 0; i < pads.length; i += 1) {
    const pad = pads[i];
    if (!pad || !pad.connected) continue;
    if (!firstConnected) {
      firstConnected = pad;
    }
    if (pad.index === preferredIndex) {
      preferredPad = pad;
    }
    if (hasGamepadActivity(pad, deadzone)) {
      return pad;
    }
  }

  return preferredPad ?? firstConnected;
}

/** Extracts a concise human-readable controller name from Gamepad.id. */
export function formatGamepadName(id: string): string {
  const trimmed = (id ?? '').trim();
  if (!trimmed) return 'Gamepad';
  // Strip verbose browser USB vendor/product suffixes like "(STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"
  const cleaned = trimmed.replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '').trim();
  const base = cleaned || trimmed;
  return base.length > 36 ? `${base.slice(0, 35)}…` : base;
}
