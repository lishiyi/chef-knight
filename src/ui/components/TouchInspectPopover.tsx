import {
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

const POPOVER_OPEN_EVENT = 'ck:touch-inspect-popover-open';
const VIEWPORT_MARGIN_PX = 8;
const POPOVER_GAP_PX = 6;

/** Returns true on pointer devices with fine hover (desktop mouse / trackpad). */
export function supportsFineHover(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover)').matches
  );
}

/** Returns true when keyboard or gamepad focus styling is visible on the target element. */
export function isKeyboardFocusVisible(target: HTMLElement): boolean {
  if (
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-gamepad-active') === 'true'
  ) {
    return true;
  }
  try {
    return target.matches(':focus-visible');
  } catch {
    return false;
  }
}

export interface TouchInspectPopoverProps {
  /** Popover body content. When null/undefined/false, the trigger renders without popover wiring. */
  readonly content: ReactNode;
  /** Trigger contents rendered inside the button. */
  readonly children: ReactNode;
  /** Optional className applied to the trigger button. */
  readonly className?: string;
  /** Optional className applied to the floating popover surface. */
  readonly popoverClassName?: string;
  /** Optional accessible label for the trigger button. */
  readonly ariaLabel?: string;
  /** Optional aria-pressed override (used by triggers that represent toggle/selected state). */
  readonly ariaPressed?: boolean;
  /** Optional aria-disabled flag (keeps trigger inspectable on touch without invoking onTriggerClick). */
  readonly ariaDisabled?: boolean;
  /** Optional testid on the trigger button. */
  readonly triggerTestId?: string;
  /** Optional testid on the floating popover card. */
  readonly popoverTestId?: string;
  /** Optional preferred vertical placement relative to the trigger. Defaults to 'bottom'. */
  readonly preferredPlacement?: 'top' | 'bottom';
  /** Optional click callback invoked alongside touch inspect behavior (e.g. quick-equip weapon). */
  readonly onTriggerClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  /**
   * When true, clicking the trigger on desktop (fine hover) runs `onTriggerClick` without
   * pinning the popover; on touch devices (no fine hover), tapping still pins the popover so
   * players can inspect details alongside the action.
   */
  readonly pinOnlyOnTouch?: boolean;
  /** Extra data-* attributes forwarded onto the trigger button. */
  readonly triggerDataAttrs?: Readonly<Record<string, string | undefined>>;
}

interface PopoverCoords {
  readonly left: number;
  readonly top: number;
  readonly placement: 'top' | 'bottom';
}

/**
 * Shared "Desktop Hover + Keyboard Focus-Visible + Touch Tap Pin + Outside/Esc Dismiss"
 * lightweight inspection popover rendered via a fixed body portal so overflow-clipped
 * HUD/modal strips never truncate detail cards.
 */
export function TouchInspectPopover({
  content,
  children,
  className = '',
  popoverClassName = '',
  ariaLabel,
  ariaPressed,
  ariaDisabled,
  triggerTestId,
  popoverTestId,
  preferredPlacement = 'bottom',
  onTriggerClick,
  pinOnlyOnTouch = false,
  triggerDataAttrs,
}: TouchInspectPopoverProps) {
  const instanceId = useId();
  const popoverId = `ck-inspect-popover-${instanceId}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const hasContent = content !== null && content !== undefined && content !== false;
  const open = hasContent && (pinned || hovered);

  const dismissAll = useCallback(() => {
    setPinned(false);
    setHovered(false);
  }, []);

  const announcePinnedOpen = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent<string>(POPOVER_OPEN_EVENT, { detail: instanceId }));
  }, [instanceId]);

  // Ensure only one pinned TouchInspectPopover stays open globally at a time.
  useEffect(() => {
    if (!pinned || typeof window === 'undefined') return;
    const handleOtherOpen = (event: Event) => {
      const otherId = (event as CustomEvent<string>).detail;
      if (otherId !== instanceId) {
        setPinned(false);
        setHovered(false);
      }
    };
    window.addEventListener(POPOVER_OPEN_EVENT, handleOtherOpen);
    return () => window.removeEventListener(POPOVER_OPEN_EVENT, handleOtherOpen);
  }, [pinned, instanceId]);

  // Dismiss on outside pointerdown or Escape (window capture fires before useDialogA11y's
  // document capture listener so Esc closes the popover first without closing a parent modal).
  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof document === 'undefined') return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!pinned) return;
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      dismissAll();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      dismissAll();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, pinned, dismissAll]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const popoverEl = popoverRef.current;
    if (!triggerEl || !popoverEl || typeof window === 'undefined') return;

    const tr = triggerEl.getBoundingClientRect();
    const pr = popoverEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const popW = pr.width || 220;
    const popH = pr.height || 64;

    const idealLeft = tr.left + tr.width / 2 - popW / 2;
    const left = Math.max(VIEWPORT_MARGIN_PX, Math.min(vw - popW - VIEWPORT_MARGIN_PX, idealLeft));

    const spaceBelow = vh - tr.bottom - POPOVER_GAP_PX - VIEWPORT_MARGIN_PX;
    const spaceAbove = tr.top - POPOVER_GAP_PX - VIEWPORT_MARGIN_PX;

    let placement: 'top' | 'bottom' = preferredPlacement;
    if (preferredPlacement === 'bottom' && spaceBelow < popH && spaceAbove > spaceBelow) {
      placement = 'top';
    } else if (preferredPlacement === 'top' && spaceAbove < popH && spaceBelow > spaceAbove) {
      placement = 'bottom';
    }

    const rawTop =
      placement === 'bottom' ? tr.bottom + POPOVER_GAP_PX : tr.top - popH - POPOVER_GAP_PX;
    const top = Math.max(VIEWPORT_MARGIN_PX, Math.min(vh - popH - VIEWPORT_MARGIN_PX, rawTop));

    setCoords((prev) =>
      prev &&
      Math.abs(prev.left - left) < 0.5 &&
      Math.abs(prev.top - top) < 0.5 &&
      prev.placement === placement
        ? prev
        : { left, top, placement },
    );
  }, [preferredPlacement]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
    const rafId =
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(updatePosition) : 0;
    const onViewportChange = () => updatePosition();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const handleMouseEnter = () => {
    if (!hasContent) return;
    if (supportsFineHover()) {
      setHovered(true);
    }
  };

  const handleMouseLeave = () => {
    if (supportsFineHover()) {
      setHovered(false);
    }
  };

  const handleFocus = (event: FocusEvent<HTMLButtonElement>) => {
    if (!hasContent) return;
    if (isKeyboardFocusVisible(event.currentTarget)) {
      setHovered(true);
    }
  };

  const handleBlur = () => {
    setHovered(false);
  };

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!ariaDisabled) {
      onTriggerClick?.(event);
    }
    if (!hasContent) return;
    if (pinOnlyOnTouch && supportsFineHover()) {
      return;
    }
    setPinned((prev) => {
      const next = !prev;
      if (next) {
        announcePinnedOpen();
      } else {
        setHovered(false);
      }
      return next;
    });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={triggerTestId}
        aria-label={ariaLabel}
        aria-pressed={ariaPressed !== undefined ? ariaPressed : hasContent ? pinned : undefined}
        aria-disabled={ariaDisabled ? 'true' : undefined}
        aria-expanded={hasContent ? open : undefined}
        aria-describedby={open ? popoverId : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={handleClick}
        className={className}
        {...triggerDataAttrs}
      >
        {children}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role={pinned ? 'dialog' : 'tooltip'}
            data-testid={
              popoverTestId ??
              (triggerTestId ? `${triggerTestId}-popover` : 'touch-inspect-popover')
            }
            data-pinned={pinned ? 'true' : 'false'}
            data-placement={coords?.placement ?? preferredPlacement}
            style={
              coords
                ? { left: `${coords.left}px`, top: `${coords.top}px` }
                : { left: '-9999px', top: '-9999px' }
            }
            className={`fixed z-[70] max-w-[min(280px,calc(100vw-16px))] rounded-xl border-2 border-[#b45309]/90 bg-[#23140b]/96 px-2.5 py-2 text-left text-[11px] leading-snug font-semibold text-amber-100 shadow-[0_12px_32px_rgba(0,0,0,0.72)] backdrop-blur-xs ${
              pinned ? 'pointer-events-auto' : 'pointer-events-none'
            } ${popoverClassName}`}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
}
