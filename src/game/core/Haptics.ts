/**
 * Lightweight browser Vibration API wrapper for tactile combat & UI feedback.
 * Safely degrades to a no-op on desktop browsers, iOS Safari, and Node/Vitest.
 */
export function triggerHaptic(
  pattern: number | readonly number[],
  enabled: boolean,
): boolean {
  if (!enabled) return false;
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.vibrate !== 'function'
  ) {
    return false;
  }
  try {
    return Boolean(
      navigator.vibrate(
        typeof pattern === 'number' ? pattern : [...pattern],
      ),
    );
  } catch {
    return false;
  }
}
