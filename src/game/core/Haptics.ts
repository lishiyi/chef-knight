import { selectActiveGamepad } from './GamepadProfile';

interface DualRumbleActuator {
  readonly playEffect?: (
    type: 'dual-rumble',
    params: {
      startDelay?: number;
      duration: number;
      weakMagnitude?: number;
      strongMagnitude?: number;
    },
  ) => Promise<unknown> | unknown;
}

type GamepadWithRumble = Gamepad & {
  readonly vibrationActuator?: DualRumbleActuator | null;
};

/** Distinct heavy dual-pulse tactile pattern when Chef Knight loses HP. */
export const PLAYER_HURT_HAPTIC_PATTERN = [35, 25, 55] as const;
/** Crisp light deflect tactile pattern when Iron Apron shield blocks a hit. */
export const SHIELD_BLOCK_HAPTIC_PATTERN = [14, 16, 20] as const;

let preferredRumblePadIndex = -1;

/** Updates which gamepad index receives dual-rumble feedback. */
export function setActiveHapticGamepadIndex(index: number): void {
  preferredRumblePadIndex = index;
}

/**
 * Triggers dual-rumble haptic feedback on the active connected gamepad if supported.
 * Safely degrades to a no-op when no gamepad or vibrationActuator is available.
 */
export function triggerGamepadRumble(
  durationMs: number,
  strongMagnitude: number,
  weakMagnitude: number,
  enabled: boolean,
): boolean {
  if (!enabled) return false;
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return false;
  }
  try {
    const pads = navigator.getGamepads();
    const pad = selectActiveGamepad(pads, preferredRumblePadIndex) as GamepadWithRumble | null;
    const actuator = pad?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== 'function') {
      return false;
    }
    const clampedDuration = Math.max(15, Math.min(450, Math.round(durationMs)));
    const clampedStrong = Math.max(0, Math.min(1, strongMagnitude));
    const clampedWeak = Math.max(0, Math.min(1, weakMagnitude));
    const res = actuator.playEffect('dual-rumble', {
      startDelay: 0,
      duration: clampedDuration,
      strongMagnitude: clampedStrong,
      weakMagnitude: clampedWeak,
    });
    if (res && typeof (res as Promise<unknown>).catch === 'function') {
      void (res as Promise<unknown>).catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Lightweight browser Vibration API + Gamepad Dual-Rumble wrapper for tactile combat & UI feedback.
 * Safely degrades to a no-op on unsupported desktop browsers, iOS Safari, and Node/Vitest.
 */
export function triggerHaptic(pattern: number | readonly number[], enabled: boolean): boolean {
  if (!enabled) return false;

  let triggered = false;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      triggered =
        Boolean(navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern])) ||
        triggered;
    } catch {
      // Ignore browser vibrate errors
    }
  }

  // Derive tactile dual-rumble profile from the haptic pattern
  if (typeof pattern === 'number') {
    const intensity = Math.max(0.18, Math.min(0.65, pattern / 45));
    const duration = Math.max(35, Math.min(180, pattern * 2.5));
    triggered = triggerGamepadRumble(duration, intensity * 0.7, intensity, enabled) || triggered;
  } else if (pattern.length > 0) {
    let activeMs = 0;
    let peakMs = 0;
    for (let i = 0; i < pattern.length; i += 2) {
      const seg = Math.max(0, pattern[i] ?? 0);
      activeMs += seg;
      if (seg > peakMs) peakMs = seg;
    }
    const duration = Math.max(60, Math.min(260, activeMs * 1.8));
    const strong = Math.max(0.3, Math.min(0.95, peakMs / 55));
    const weak = Math.max(0.35, Math.min(1, (peakMs / 45) * 1.1));
    triggered = triggerGamepadRumble(duration, strong, weak, enabled) || triggered;
  }

  return triggered;
}
