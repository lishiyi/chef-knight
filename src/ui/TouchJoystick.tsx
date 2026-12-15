import { type CSSProperties, memo, useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/data';
import type { GameSceneState, InteractableKind } from '@/game/core';
import { getTouchInteractLabel, TouchInteractIcon, TouchSlashIcon } from '@/ui/TouchActionIcons';

interface TouchJoystickProps {
  readonly enabled: boolean;
  readonly gamepadConnected?: boolean;
  readonly scene: GameSceneState;
  readonly modalOpen: boolean;
  readonly hasInteractable: boolean;
  readonly interactableKind?: InteractableKind | null;
  readonly rushActive?: boolean;
  readonly locale?: Locale;
  readonly autoAttack: boolean;
  readonly compact: boolean;
  readonly leftHanded?: boolean;
  readonly showIdleGuide?: boolean;
  readonly joystickScale?: number;
  readonly onMoveAxis: (x: number, y: number) => void;
  readonly onAimVector: (dx: number, dy: number) => void;
  readonly onAimClear: () => void;
  readonly onInteract: () => void;
  readonly onAttackHeld: (held: boolean) => void;
}

export interface JoystickVectorResult {
  readonly knobX: number;
  readonly knobY: number;
  readonly axisX: number;
  readonly axisY: number;
}

interface CachedStickGeometry {
  centerX: number;
  centerY: number;
  maxRadius: number;
  ringHalf: number;
}

interface CachedZoneMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  maxRadius: number;
  ringHalf: number;
  leftHanded: boolean;
}

const BASE_MAX_RADIUS = 46;
const DEADZONE = 0.12;
const AIM_RING_HALF = 39;
const AIM_SHOW_THRESHOLD_PX = 8;

/** Pure joystick math mapping pointer client coordinates to clamped knob offset and deadzone-rescaled axis. */
export function computeJoystickVector(
  clientX: number,
  clientY: number,
  centerX: number,
  centerY: number,
  maxRadius: number,
  deadzone = DEADZONE,
): JoystickVectorResult {
  const safeRadius = Math.max(1, maxRadius);
  const dx = clientX - centerX;
  const dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(safeRadius, dist);
  const knobX = dist > 1 ? (dx / dist) * clamped : 0;
  const knobY = dist > 1 ? (dy / dist) * clamped : 0;

  const normMag = clamped / safeRadius;
  if (normMag < deadzone || dist <= 0) {
    return { knobX, knobY, axisX: 0, axisY: 0 };
  }
  const scaled = (normMag - deadzone) / (1 - deadzone);
  return {
    knobX,
    knobY,
    axisX: (dx / dist) * scaled,
    axisY: (dy / dist) * scaled,
  };
}

/**
 * Mobile & tablet twin-stick virtual controls:
 * - Automatically hides whenever a Bluetooth / USB gamepad is connected.
 * - Floating dynamic movement joystick on the left (or right in Left-Handed mode).
 * - Transparent opposite-half Drag-to-Aim pad in dungeons for precision twin-stick aiming
 *   (seamlessly hands back to Smart Auto-Aim as soon as the thumb lifts).
 * - Zero React `setState` and zero `getBoundingClientRect()` during 60-120Hz `pointermove`:
 *   center/radius geometry is cached on `pointerdown` and `resize`, and knob/ring visuals
 *   update directly via GPU-composited `style.transform` on DOM refs.
 */
export const TouchJoystick = memo(function TouchJoystick({
  enabled,
  gamepadConnected = false,
  scene,
  modalOpen,
  hasInteractable,
  interactableKind = null,
  rushActive = false,
  locale = 'zh',
  autoAttack,
  compact,
  leftHanded = false,
  showIdleGuide = true,
  joystickScale = 1,
  onMoveAxis,
  onAimVector,
  onAimClear,
  onInteract,
  onAttackHeld,
}: TouchJoystickProps) {
  const [interactPressed, setInteractPressed] = useState(false);
  const [attackPressed, setAttackPressed] = useState(false);

  const safeScale = Math.max(0.85, Math.min(1.25, joystickScale));
  const maxRadius = Math.round(BASE_MAX_RADIUS * safeScale);
  const ringSize = Math.round((compact ? 96 : 112) * safeScale);
  const knobSize = Math.round((compact ? 42 : 48) * safeScale);
  const ringHalf = ringSize / 2;

  // DOM refs for direct 60-120Hz transform updates without React re-renders
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const idleGuideRef = useRef<HTMLDivElement | null>(null);
  const activeRingRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const aimZoneRef = useRef<HTMLDivElement | null>(null);
  const aimRingRef = useRef<HTMLDivElement | null>(null);
  const aimPointerRef = useRef<HTMLDivElement | null>(null);

  // Pointer & cached geometry refs (updated only on pointerdown & window resize)
  const activePointerId = useRef<number | null>(null);
  const moveGeomRef = useRef<CachedStickGeometry | null>(null);
  const cachedZoneMetricsRef = useRef<CachedZoneMetrics>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    maxRadius,
    ringHalf,
    leftHanded,
  });
  const aimPointerId = useRef<number | null>(null);
  const aimCenterRef = useRef<{ x: number; y: number } | null>(null);
  const attackPointerId = useRef<number | null>(null);

  const isCombatScene = scene === 'dungeon' || scene === 'roguelite';
  const active =
    enabled && !gamepadConnected && !modalOpen && (scene === 'kitchen' || isCombatScene);

  const refreshCachedZoneMetrics = useCallback(() => {
    const zoneEl = moveZoneRef.current;
    if (zoneEl) {
      const rect = zoneEl.getBoundingClientRect();
      cachedZoneMetricsRef.current = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        maxRadius,
        ringHalf,
        leftHanded,
      };
    } else {
      cachedZoneMetricsRef.current = {
        ...cachedZoneMetricsRef.current,
        maxRadius,
        ringHalf,
        leftHanded,
      };
    }
    const activeGeom = moveGeomRef.current;
    if (activeGeom) {
      activeGeom.maxRadius = maxRadius;
      activeGeom.ringHalf = ringHalf;
      const ringEl = activeRingRef.current;
      if (ringEl) {
        ringEl.style.transform = `translate3d(${activeGeom.centerX - ringHalf}px, ${activeGeom.centerY - ringHalf}px, 0)`;
      }
    }
  }, [maxRadius, ringHalf, leftHanded]);

  const hideMoveRingVisuals = useCallback(() => {
    const ringEl = activeRingRef.current;
    if (ringEl) {
      ringEl.style.display = 'none';
    }
    const knobEl = knobRef.current;
    if (knobEl) {
      knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    const idleEl = idleGuideRef.current;
    if (idleEl) {
      idleEl.style.display = 'flex';
    }
  }, []);

  const hideAimRingVisuals = useCallback(() => {
    const aimRingEl = aimRingRef.current;
    if (aimRingEl) {
      aimRingEl.style.display = 'none';
    }
  }, []);

  const resetStick = useCallback(() => {
    activePointerId.current = null;
    moveGeomRef.current = null;
    hideMoveRingVisuals();
    onMoveAxis(0, 0);
  }, [hideMoveRingVisuals, onMoveAxis]);

  const resetAim = useCallback(() => {
    aimPointerId.current = null;
    aimCenterRef.current = null;
    hideAimRingVisuals();
    onAimClear();
  }, [hideAimRingVisuals, onAimClear]);

  const resetAttack = useCallback(() => {
    attackPointerId.current = null;
    setAttackPressed(false);
    onAttackHeld(false);
  }, [onAttackHeld]);

  const resetAllPointers = useCallback(() => {
    resetStick();
    resetAim();
    resetAttack();
    setInteractPressed(false);
  }, [resetStick, resetAim, resetAttack]);

  // Re-cache joystick zone metrics on mount, resize, or layout prop change (never during pointermove)
  useEffect(() => {
    if (!active) return;
    refreshCachedZoneMetrics();
    window.addEventListener('resize', refreshCachedZoneMetrics, { passive: true });
    return () => {
      window.removeEventListener('resize', refreshCachedZoneMetrics);
    };
  }, [active, refreshCachedZoneMetrics]);

  // Reset captured pointers when app is backgrounded or loses focus (iOS PWA often skips pointercancel)
  useEffect(() => {
    if (!active) return;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        resetAllPointers();
      }
    };
    const handleBlur = () => {
      resetAllPointers();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active, resetAllPointers]);

  useEffect(() => {
    if (!active) {
      resetAllPointers();
    }
  }, [active, resetAllPointers]);

  useEffect(() => {
    if (!hasInteractable) {
      setInteractPressed(false);
    }
  }, [hasInteractable]);

  if (!active) {
    return null;
  }

  const updateMoveFromClient = (clientX: number, clientY: number) => {
    const geom = moveGeomRef.current;
    if (!geom) return;
    const { knobX, knobY, axisX, axisY } = computeJoystickVector(
      clientX,
      clientY,
      geom.centerX,
      geom.centerY,
      geom.maxRadius,
      DEADZONE,
    );
    const knobEl = knobRef.current;
    if (knobEl) {
      knobEl.style.transform = `translate3d(${knobX}px, ${knobY}px, 0)`;
    }
    onMoveAxis(axisX, axisY);
  };

  const showManualSlash = isCombatScene && !autoAttack;

  return (
    <>
      {/* Movement floating joystick capture zone (left normally, right when leftHanded) */}
      <div
        ref={moveZoneRef}
        data-testid="touch-joystick-zone"
        onPointerDown={(e) => {
          if (activePointerId.current !== null) return;
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          refreshCachedZoneMetrics();
          const metrics = cachedZoneMetricsRef.current;
          const centerX = e.clientX;
          const centerY = e.clientY;
          moveGeomRef.current = {
            centerX,
            centerY,
            maxRadius: metrics.maxRadius,
            ringHalf: metrics.ringHalf,
          };
          const ringEl = activeRingRef.current;
          if (ringEl) {
            ringEl.style.transform = `translate3d(${centerX - metrics.ringHalf}px, ${centerY - metrics.ringHalf}px, 0)`;
            ringEl.style.display = 'flex';
          }
          const knobEl = knobRef.current;
          if (knobEl) {
            knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
          }
          const idleEl = idleGuideRef.current;
          if (idleEl) {
            idleEl.style.display = 'none';
          }
          onMoveAxis(0, 0);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateMoveFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onLostPointerCapture={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        className={`pointer-events-auto fixed top-24 bottom-0 z-25 w-[38vw] max-w-[320px] touch-none ${
          leftHanded ? 'right-0' : 'left-0'
        }`}
      >
        {/* Subtle dark-glass resting indicator in bottom safe area (toggled via ref without setState) */}
        {showIdleGuide && (
          <div
            ref={idleGuideRef}
            data-testid="touch-joystick-idle-guide"
            style={{
              width: ringSize,
              height: ringSize,
              ...(leftHanded
                ? { right: 'max(1rem, env(safe-area-inset-right))' }
                : { left: 'max(1rem, env(safe-area-inset-left))' }),
              bottom: 'max(1rem, env(safe-area-inset-bottom))',
            }}
            className="pointer-events-none fixed flex items-center justify-center rounded-full border border-white/18 bg-stone-950/18 shadow-[inset_0_1px_4px_rgba(0,0,0,0.28)] backdrop-blur-[1px]"
          >
            <div
              style={{ width: knobSize, height: knobSize }}
              className="rounded-full border border-white/25 bg-white/15 shadow-sm"
            />
          </div>
        )}
      </div>

      {/* Combat opposite-half Drag-to-Aim zone for precision twin-stick aiming */}
      {isCombatScene && (
        <div
          ref={aimZoneRef}
          data-testid="touch-aim-zone"
          onPointerDown={(e) => {
            if (aimPointerId.current !== null) return;
            aimPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            aimCenterRef.current = { x: e.clientX, y: e.clientY };
            const aimRingEl = aimRingRef.current;
            if (aimRingEl) {
              aimRingEl.style.transform = `translate3d(${e.clientX - AIM_RING_HALF}px, ${e.clientY - AIM_RING_HALF}px, 0)`;
              aimRingEl.style.display = 'none';
            }
          }}
          onPointerMove={(e) => {
            if (aimPointerId.current !== e.pointerId) return;
            const base = aimCenterRef.current;
            if (!base) return;
            const dx = e.clientX - base.x;
            const dy = e.clientY - base.y;
            const aimDist = Math.hypot(dx, dy);
            const aimRingEl = aimRingRef.current;
            const aimPtrEl = aimPointerRef.current;
            if (aimDist >= AIM_SHOW_THRESHOLD_PX) {
              if (aimRingEl) {
                aimRingEl.style.display = 'flex';
              }
              if (aimPtrEl) {
                const aimAngleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
                aimPtrEl.style.transform = `rotate(${aimAngleDeg}deg)`;
              }
            } else if (aimRingEl) {
              aimRingEl.style.display = 'none';
            }
            onAimVector(dx, dy);
          }}
          onPointerUp={(e) => {
            if (aimPointerId.current !== e.pointerId) return;
            resetAim();
          }}
          onPointerCancel={(e) => {
            if (aimPointerId.current !== e.pointerId) return;
            resetAim();
          }}
          onLostPointerCapture={(e) => {
            if (aimPointerId.current !== e.pointerId) return;
            resetAim();
          }}
          className={`pointer-events-auto fixed top-24 bottom-0 z-25 w-[44vw] max-w-[380px] touch-none ${
            leftHanded ? 'left-0' : 'right-0'
          }`}
        />
      )}

      {/* Active floating movement joystick centered where thumb landed (ref-driven, zero setState) */}
      <div
        ref={activeRingRef}
        data-testid="touch-joystick-active"
        style={{
          display: 'none',
          width: ringSize,
          height: ringSize,
          left: 0,
          top: 0,
          willChange: 'transform',
        }}
        className="pointer-events-none fixed z-30 items-center justify-center rounded-full border-2 border-amber-300/80 bg-stone-950/50 shadow-lg backdrop-blur-xs"
      >
        <div
          ref={knobRef}
          style={{
            width: knobSize,
            height: knobSize,
            transform: 'translate3d(0px, 0px, 0px)',
            willChange: 'transform',
          }}
          className="rounded-full border-2 border-amber-100 bg-amber-500/85 shadow-xl"
        />
      </div>

      {/* Active directional drag-to-aim ring feedback (ref-driven, zero setState) */}
      <div
        ref={aimRingRef}
        data-testid="touch-aim-active"
        style={{
          display: 'none',
          width: AIM_RING_HALF * 2,
          height: AIM_RING_HALF * 2,
          left: 0,
          top: 0,
          willChange: 'transform',
        }}
        className="pointer-events-none fixed z-30 items-center justify-center rounded-full border-2 border-sky-300/75 bg-sky-950/35 shadow-lg backdrop-blur-[1px]"
      >
        <div
          ref={aimPointerRef}
          style={{ transform: 'rotate(0deg)', willChange: 'transform' }}
          className="flex h-full w-full items-center justify-end pr-1"
        >
          <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-amber-400 shadow" />
        </div>
      </div>

      {/* Thumb action cluster (Interact + optional Manual Slash) on opposite side of joystick */}
      {(hasInteractable || showManualSlash) &&
        (() => {
          const isKitchen = scene === 'kitchen';
          const interactLabel = getTouchInteractLabel(interactableKind, locale, rushActive);
          const slashLabel = locale === 'en' ? 'Slash' : '挥砍';

          // In Kitchen, shift the interact button an additional ~1 button diameter inward (52px compact / 62px standard)
          // while capping bottom + button height strictly below the Skill Tree workbench nameplate pill
          // ("技能树工作台" bottom y=584.5 -> ~70.6px from bottom on 667x375, ~73.4px on 844x390) so it never overlaps it.
          const kitchenHorizontalInset = compact
            ? 'max(clamp(7.75rem, 16.5vw, 10rem), calc(env(safe-area-inset-right) + 6.75rem))'
            : 'max(clamp(8.5rem, 16.5vw, 10.75rem), calc(env(safe-area-inset-right) + 7.25rem))';
          const kitchenLeftHandedInset = compact
            ? 'max(clamp(7.75rem, 16.5vw, 10rem), calc(env(safe-area-inset-left) + 6.75rem))'
            : 'max(clamp(8.5rem, 16.5vw, 10.75rem), calc(env(safe-area-inset-left) + 7.25rem))';
          const actionClusterStyle: CSSProperties = isKitchen
            ? {
                ...(leftHanded
                  ? { left: kitchenLeftHandedInset }
                  : { right: kitchenHorizontalInset }),
                bottom: compact
                  ? 'max(clamp(0.75rem, 3.8dvh, 1.5rem), min(env(safe-area-inset-bottom), 0.875rem))'
                  : 'max(clamp(1.5rem, 6dvh, 2.5rem), calc(env(safe-area-inset-bottom) + 0.5rem))',
              }
            : {
                ...(leftHanded
                  ? { left: 'max(2.75rem, calc(env(safe-area-inset-left) + 2.25rem))' }
                  : { right: 'max(2.75rem, calc(env(safe-area-inset-right) + 2.25rem))' }),
                bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              };

          return (
            <div
              style={actionClusterStyle}
              className="pointer-events-none fixed z-30 flex items-end gap-3"
            >
              {hasInteractable && (
                <button
                  type="button"
                  data-testid="touch-interact-btn"
                  aria-label={interactLabel}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setInteractPressed(true);
                    onInteract();
                  }}
                  onPointerUp={() => setInteractPressed(false)}
                  onPointerCancel={() => setInteractPressed(false)}
                  onPointerLeave={() => setInteractPressed(false)}
                  className={`ck-touch-interact-btn pointer-events-auto relative flex touch-none flex-col items-center justify-center rounded-full font-black active:scale-92 ${
                    compact ? 'h-[52px] w-[52px]' : 'h-[62px] w-[62px]'
                  } ${interactPressed ? 'scale-92 brightness-115' : ''}`}
                >
                  {/* Soft breathing outer amber ring */}
                  <span
                    aria-hidden="true"
                    className="ck-touch-ring-pulse pointer-events-none absolute -inset-1 rounded-full border border-amber-200/55"
                  />
                  {/* Inner engraved medallion hairline rim */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[3px] rounded-full border border-amber-100/35"
                  />
                  {/* Top glass dome highlight */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2.5 top-[3px] h-[34%] rounded-full bg-gradient-to-b from-white/30 to-transparent"
                  />
                  <TouchInteractIcon
                    kind={interactableKind}
                    className={
                      compact
                        ? 'relative z-10 h-6 w-6 drop-shadow-[0_1px_2px_rgba(24,10,3,0.65)]'
                        : 'relative z-10 h-7 w-7 drop-shadow-[0_1px_2px_rgba(24,10,3,0.65)]'
                    }
                  />
                  <span className="relative z-10 -mt-0.5 text-[10px] leading-none font-black tracking-wide text-amber-50 drop-shadow-[0_1px_2px_rgba(24,10,3,0.95)]">
                    {interactLabel}
                  </span>
                </button>
              )}

              {showManualSlash && (
                <button
                  type="button"
                  data-testid="touch-attack-btn"
                  aria-label={slashLabel}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    attackPointerId.current = e.pointerId;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setAttackPressed(true);
                    onAttackHeld(true);
                  }}
                  onPointerUp={(e) => {
                    if (attackPointerId.current !== e.pointerId) return;
                    resetAttack();
                  }}
                  onPointerCancel={() => {
                    resetAttack();
                  }}
                  onLostPointerCapture={(e) => {
                    if (attackPointerId.current !== e.pointerId) return;
                    resetAttack();
                  }}
                  className={`ck-touch-attack-btn pointer-events-auto relative flex touch-none flex-col items-center justify-center rounded-full font-black transition-transform ${
                    compact ? 'h-16 w-16' : 'h-20 w-20'
                  } ${attackPressed ? 'scale-92 brightness-115' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[3px] rounded-full border border-rose-100/30"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-3 top-[3px] h-[34%] rounded-full bg-gradient-to-b from-white/25 to-transparent"
                  />
                  <TouchSlashIcon
                    className={
                      compact
                        ? 'relative z-10 h-7 w-7 drop-shadow-[0_1px_2px_rgba(36,4,12,0.7)]'
                        : 'relative z-10 h-9 w-9 drop-shadow-[0_1px_2px_rgba(36,4,12,0.7)]'
                    }
                  />
                  <span className="relative z-10 -mt-0.5 text-[10px] leading-none font-black tracking-wide text-rose-50 drop-shadow-[0_1px_2px_rgba(36,4,12,0.95)]">
                    {slashLabel}
                  </span>
                </button>
              )}
            </div>
          );
        })()}
    </>
  );
});
