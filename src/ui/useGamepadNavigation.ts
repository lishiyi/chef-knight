import { type RefObject, useEffect, useRef } from 'react';
import { isGamepadButtonActive, selectActiveGamepad } from '@/game/core/GamepadProfile';

export interface GamepadNavigationOptions {
  /** Whether gamepad UI navigation is currently active for this screen/modal. */
  readonly enabled: boolean;
  /** Root container element containing focusable UI controls. */
  readonly containerRef?: RefObject<HTMLElement | null>;
  /** Optional CSS selector for the preferred initial element to focus when navigating. */
  readonly autoFocusSelector?: string;
  /** Optional custom directional handler (e.g. SkillTree radial graph or Blessing 3-card picker). */
  readonly onDirection?: (dx: number, dy: number) => void;
  /** Optional custom confirm handler (A / ✕). Defaults to clicking the currently focused element. */
  readonly onConfirm?: () => void;
  /** Optional cancel/back handler (B / ○). */
  readonly onCancel?: () => void;
  /** Optional secondary button handler (X / □). */
  readonly onSecondary?: () => void;
  /** Optional tertiary button handler (Y / △). */
  readonly onTertiary?: () => void;
  /** Optional previous tab handler (LB / L1). */
  readonly onPrevTab?: () => void;
  /** Optional next tab handler (RB / R1). */
  readonly onNextTab?: () => void;
  /** Optional Start / Options button handler. */
  readonly onStart?: () => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[data-gp-focusable="true"]',
].join(', ');

const INITIAL_REPEAT_DELAY_MS = 320;
const REPEAT_INTERVAL_MS = 130;

function setGamepadFocusVisualActive(active: boolean): void {
  if (typeof document === 'undefined') return;
  if (active) {
    document.documentElement.setAttribute('data-gamepad-active', 'true');
  } else {
    document.documentElement.removeAttribute('data-gamepad-active');
  }
}

let activePointerResetSubscribers = 0;

function handlePointerDownReset(e: PointerEvent): void {
  if (e.pointerType === 'mouse' || e.pointerType === 'touch') {
    setGamepadFocusVisualActive(false);
  }
}

/**
 * Reference-counted window `pointerdown` listener that clears gamepad focus visuals
 * on mouse/touch interaction and removes itself once the last active hook unmounts.
 */
export function acquirePointerResetListener(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  if (activePointerResetSubscribers === 0) {
    window.addEventListener('pointerdown', handlePointerDownReset, { passive: true });
  }
  activePointerResetSubscribers += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activePointerResetSubscribers = Math.max(0, activePointerResetSubscribers - 1);
    if (activePointerResetSubscribers === 0) {
      window.removeEventListener('pointerdown', handlePointerDownReset);
    }
  };
}

/** Exposed for unit tests verifying zero leaked global pointerdown listeners. */
export function getActivePointerResetSubscriberCountForTest(): number {
  return activePointerResetSubscribers;
}

function getVisibleFocusables(container: HTMLElement): HTMLElement[] {
  const nodes = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  const result: HTMLElement[] = [];
  for (const el of nodes) {
    if (el.getAttribute('aria-hidden') === 'true') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    result.push(el);
  }
  return result;
}

function findScrollableContainer(container: HTMLElement): HTMLElement | null {
  const explicit = container.querySelector<HTMLElement>('[data-gp-scroll="true"]');
  if (explicit && explicit.scrollHeight > explicit.clientHeight + 4) {
    return explicit;
  }
  if (container.scrollHeight > container.clientHeight + 4) {
    return container;
  }
  const candidates = container.querySelectorAll<HTMLElement>('*');
  for (const el of candidates) {
    if (el.scrollHeight <= el.clientHeight + 8) continue;
    const style = window.getComputedStyle(el);
    if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
      return el;
    }
  }
  return null;
}

function stepRangeInput(input: HTMLInputElement, dir: number): boolean {
  const min = Number.isFinite(Number(input.min)) ? Number(input.min) : 0;
  const max = Number.isFinite(Number(input.max)) ? Number(input.max) : 100;
  const stepAttr = Number(input.step);
  const step = Number.isFinite(stepAttr) && stepAttr > 0 ? stepAttr : (max - min) / 20;
  const current = Number(input.value);
  const next = Math.max(min, Math.min(max, Number((current + dir * step).toFixed(4))));
  if (next === current) return true;

  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(input, String(next));
  } else {
    input.value = String(next);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function moveSpatialFocus(
  container: HTMLElement,
  dx: number,
  dy: number,
  autoFocusSelector?: string,
): void {
  const active = document.activeElement as HTMLElement | null;
  if (
    active &&
    container.contains(active) &&
    active instanceof HTMLInputElement &&
    active.type === 'range' &&
    dx !== 0 &&
    dy === 0
  ) {
    stepRangeInput(active, Math.sign(dx));
    return;
  }

  const focusables = getVisibleFocusables(container);
  if (focusables.length === 0) return;

  if (!active || !container.contains(active)) {
    const preferred = autoFocusSelector
      ? container.querySelector<HTMLElement>(autoFocusSelector)
      : null;
    const initial =
      preferred && focusables.includes(preferred) ? preferred : (focusables[0] ?? null);
    if (initial) {
      initial.focus({ preventScroll: true });
      initial.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return;
  }

  const originRect = active.getBoundingClientRect();
  const ox = originRect.left + originRect.width / 2;
  const oy = originRect.top + originRect.height / 2;

  const dirLen = Math.hypot(dx, dy) || 1;
  const ux = dx / dirLen;
  const uy = dy / dirLen;

  let bestEl: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of focusables) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const vx = cx - ox;
    const vy = cy - oy;
    const dist = Math.hypot(vx, vy);
    if (dist < 2) continue;

    const primary = vx * ux + vy * uy;
    if (primary <= 4) continue;

    const cosAngle = primary / dist;
    if (cosAngle < 0.25) continue;

    const perp = Math.abs(vx * -uy + vy * ux);
    const score = primary + perp * 2.4;
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  // Fallback linear wrap if no geometric candidate was found in that direction
  if (!bestEl && focusables.length > 1) {
    const idx = focusables.indexOf(active);
    if (idx >= 0) {
      const step = dy > 0 || dx > 0 ? 1 : -1;
      bestEl = focusables[(idx + step + focusables.length) % focusables.length] ?? null;
    }
  }

  if (bestEl) {
    bestEl.focus({ preventScroll: true });
    bestEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/**
 * Unified React hook for gamepad UI navigation across screens, overlays, and modals.
 * - Latches held buttons on activation so presses that opened a modal never trigger immediately.
 * - Supports D-Pad + Left Stick spatial navigation with ergonomic repeat timing.
 * - Supports Right Stick smooth scrolling for long modal bodies.
 * - Supports range slider stepping with Left/Right when focused.
 */
export function useGamepadNavigation(options: GamepadNavigationOptions): void {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    if (!options.enabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    const releasePointerReset = acquirePointerResetListener();

    let rafId = 0;
    let preferredPadIndex = -1;
    let latched = false;

    // Button edge-latch state
    let prevA = true;
    let prevB = true;
    let prevX = true;
    let prevY = true;
    let prevLb = true;
    let prevRb = true;
    let prevStart = true;

    // Directional repeat state
    let lastDirKey = '';
    let nextRepeatMs = 0;
    let lastFrameMs = 0;

    const poll = (nowMs: number) => {
      const opts = optionsRef.current;
      if (!opts.enabled) return;

      const dtSec = lastFrameMs > 0 ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : 0.016;
      lastFrameMs = nowMs;

      const pads = navigator.getGamepads();
      const pad = selectActiveGamepad(pads, preferredPadIndex, 0.22);

      if (pad) {
        preferredPadIndex = pad.index;

        const btnA = isGamepadButtonActive(pad, 0);
        const btnB = isGamepadButtonActive(pad, 1);
        const btnX = isGamepadButtonActive(pad, 2);
        const btnY = isGamepadButtonActive(pad, 3);
        const btnLb = isGamepadButtonActive(pad, 4);
        const btnRb = isGamepadButtonActive(pad, 5);
        const btnStart = isGamepadButtonActive(pad, 9);

        // First active frame latches currently held buttons so opening a modal with A/Y/Start
        // never accidentally fires an action inside the newly mounted modal.
        if (!latched) {
          latched = true;
          prevA = btnA;
          prevB = btnB;
          prevX = btnX;
          prevY = btnY;
          prevLb = btnLb;
          prevRb = btnRb;
          prevStart = btnStart;
          rafId = requestAnimationFrame(poll);
          return;
        }

        // Directional navigation (Left Stick or D-Pad)
        const rawLx = pad.axes[0] ?? 0;
        const rawLy = pad.axes[1] ?? 0;
        let dx = Math.abs(rawLx) > 0.55 ? Math.sign(rawLx) : 0;
        let dy = Math.abs(rawLy) > 0.55 ? Math.sign(rawLy) : 0;
        if (isGamepadButtonActive(pad, 14)) dx = -1;
        if (isGamepadButtonActive(pad, 15)) dx = 1;
        if (isGamepadButtonActive(pad, 12)) dy = -1;
        if (isGamepadButtonActive(pad, 13)) dy = 1;

        const dirKey = dx !== 0 || dy !== 0 ? `${dx},${dy}` : '';
        if (dirKey) {
          if (dirKey !== lastDirKey) {
            lastDirKey = dirKey;
            nextRepeatMs = nowMs + INITIAL_REPEAT_DELAY_MS;
            setGamepadFocusVisualActive(true);
            if (opts.onDirection) {
              opts.onDirection(dx, dy);
            } else if (opts.containerRef?.current) {
              moveSpatialFocus(opts.containerRef.current, dx, dy, opts.autoFocusSelector);
            }
          } else if (nowMs >= nextRepeatMs) {
            nextRepeatMs = nowMs + REPEAT_INTERVAL_MS;
            setGamepadFocusVisualActive(true);
            if (opts.onDirection) {
              opts.onDirection(dx, dy);
            } else if (opts.containerRef?.current) {
              moveSpatialFocus(opts.containerRef.current, dx, dy, opts.autoFocusSelector);
            }
          }
        } else {
          lastDirKey = '';
          nextRepeatMs = 0;
        }

        // Right stick smooth vertical scrolling for long modal bodies
        const rawRy = pad.axes[3] ?? 0;
        if (Math.abs(rawRy) > 0.25 && opts.containerRef?.current) {
          const scroller = findScrollableContainer(opts.containerRef.current);
          if (scroller) {
            scroller.scrollTop += rawRy * 520 * dtSec;
          }
        }

        // Rising-edge button actions
        if (btnA && !prevA) {
          setGamepadFocusVisualActive(true);
          if (opts.onConfirm) {
            opts.onConfirm();
          } else if (opts.containerRef?.current) {
            const active = document.activeElement as HTMLElement | null;
            if (active && opts.containerRef.current.contains(active)) {
              active.click();
            } else {
              const preferred = opts.autoFocusSelector
                ? opts.containerRef.current.querySelector<HTMLElement>(opts.autoFocusSelector)
                : null;
              const focusables = getVisibleFocusables(opts.containerRef.current);
              const target =
                preferred && focusables.includes(preferred) ? preferred : (focusables[0] ?? null);
              if (target) {
                target.focus({ preventScroll: true });
                target.click();
              }
            }
          }
        }

        if (btnB && !prevB && opts.onCancel) {
          setGamepadFocusVisualActive(true);
          opts.onCancel();
        }
        if (btnX && !prevX && opts.onSecondary) {
          setGamepadFocusVisualActive(true);
          opts.onSecondary();
        }
        if (btnY && !prevY && opts.onTertiary) {
          setGamepadFocusVisualActive(true);
          opts.onTertiary();
        }
        if (btnLb && !prevLb && opts.onPrevTab) {
          setGamepadFocusVisualActive(true);
          opts.onPrevTab();
        }
        if (btnRb && !prevRb && opts.onNextTab) {
          setGamepadFocusVisualActive(true);
          opts.onNextTab();
        }
        if (btnStart && !prevStart && opts.onStart) {
          setGamepadFocusVisualActive(true);
          opts.onStart();
        }

        prevA = btnA;
        prevB = btnB;
        prevX = btnX;
        prevY = btnY;
        prevLb = btnLb;
        prevRb = btnRb;
        prevStart = btnStart;
      }

      rafId = requestAnimationFrame(poll);
    };

    rafId = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(rafId);
      releasePointerReset();
    };
  }, [options.enabled]);
}
