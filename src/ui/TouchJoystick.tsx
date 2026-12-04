import { memo, useEffect, useRef, useState } from 'react';
import type { GameSceneState } from '@/game/core';

interface TouchJoystickProps {
  readonly enabled: boolean;
  readonly gamepadConnected?: boolean;
  readonly scene: GameSceneState;
  readonly modalOpen: boolean;
  readonly hasInteractable: boolean;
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

const BASE_MAX_RADIUS = 46;
const DEADZONE = 0.12;

/**
 * Mobile & tablet twin-stick virtual controls:
 * - Automatically hides whenever a Bluetooth / USB gamepad is connected.
 * - Floating dynamic movement joystick on the left (or right in Left-Handed mode).
 * - Transparent opposite-half Drag-to-Aim pad in dungeons for precision twin-stick aiming
 *   (seamlessly hands back to Smart Auto-Aim as soon as the thumb lifts).
 * - Large thumb Interact button near stations/portals + optional Manual Slash button.
 */
export const TouchJoystick = memo(function TouchJoystick({
  enabled,
  gamepadConnected = false,
  scene,
  modalOpen,
  hasInteractable,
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
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [aimOrigin, setAimOrigin] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [aimDelta, setAimDelta] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [attackPressed, setAttackPressed] = useState(false);

  const activePointerId = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const aimPointerId = useRef<number | null>(null);
  const aimOriginRef = useRef<{ x: number; y: number } | null>(null);
  const attackPointerId = useRef<number | null>(null);

  const active =
    enabled &&
    !gamepadConnected &&
    !modalOpen &&
    (scene === 'kitchen' || scene === 'dungeon');

  useEffect(() => {
    if (!active) {
      activePointerId.current = null;
      originRef.current = null;
      aimPointerId.current = null;
      aimOriginRef.current = null;
      attackPointerId.current = null;
      setOrigin(null);
      setKnobOffset({ x: 0, y: 0 });
      setAimOrigin(null);
      setAimDelta({ x: 0, y: 0 });
      setAttackPressed(false);
      onMoveAxis(0, 0);
      onAimClear();
      onAttackHeld(false);
    }
  }, [active, onMoveAxis, onAimClear, onAttackHeld]);

  if (!active) {
    return null;
  }

  const safeScale = Math.max(0.85, Math.min(1.25, joystickScale));
  const maxRadius = Math.round(BASE_MAX_RADIUS * safeScale);

  const updateFromClient = (clientX: number, clientY: number) => {
    const base = originRef.current;
    if (!base) return;
    const dx = clientX - base.x;
    const dy = clientY - base.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const nx = dist > 1 ? (dx / dist) * clamped : 0;
    const ny = dist > 1 ? (dy / dist) * clamped : 0;
    setKnobOffset({ x: nx, y: ny });

    const normMag = clamped / maxRadius;
    if (normMag < DEADZONE) {
      onMoveAxis(0, 0);
    } else {
      const scaled = (normMag - DEADZONE) / (1 - DEADZONE);
      onMoveAxis((dx / dist) * scaled, (dy / dist) * scaled);
    }
  };

  const resetStick = () => {
    activePointerId.current = null;
    originRef.current = null;
    setOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    onMoveAxis(0, 0);
  };

  const resetAim = () => {
    aimPointerId.current = null;
    aimOriginRef.current = null;
    setAimOrigin(null);
    setAimDelta({ x: 0, y: 0 });
    onAimClear();
  };

  const showManualSlash = scene === 'dungeon' && !autoAttack;
  const ringSize = Math.round((compact ? 96 : 112) * safeScale);
  const knobSize = Math.round((compact ? 42 : 48) * safeScale);
  const aimDist = Math.hypot(aimDelta.x, aimDelta.y);
  const aimAngleDeg = (Math.atan2(aimDelta.y, aimDelta.x) * 180) / Math.PI;

  return (
    <>
      {/* Movement floating joystick capture zone (left normally, right when leftHanded) */}
      <div
        data-testid="touch-joystick-zone"
        onPointerDown={(e) => {
          if (activePointerId.current !== null) return;
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const nextOrigin = { x: e.clientX, y: e.clientY };
          originRef.current = nextOrigin;
          setOrigin(nextOrigin);
          setKnobOffset({ x: 0, y: 0 });
          onMoveAxis(0, 0);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        className={`pointer-events-auto fixed top-24 bottom-0 z-25 w-[38vw] max-w-[320px] touch-none ${
          leftHanded ? 'right-0' : 'left-0'
        }`}
      >
        {/* Subtle dark-glass resting indicator in bottom safe area (no harsh yellow dashed ring) */}
        {!origin && showIdleGuide && (
          <div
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

      {/* Dungeon opposite-half Drag-to-Aim zone for precision twin-stick aiming */}
      {scene === 'dungeon' && (
        <div
          data-testid="touch-aim-zone"
          onPointerDown={(e) => {
            if (aimPointerId.current !== null) return;
            aimPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            const nextOrigin = { x: e.clientX, y: e.clientY };
            aimOriginRef.current = nextOrigin;
            setAimOrigin(nextOrigin);
            setAimDelta({ x: 0, y: 0 });
          }}
          onPointerMove={(e) => {
            if (aimPointerId.current !== e.pointerId) return;
            const base = aimOriginRef.current;
            if (!base) return;
            const dx = e.clientX - base.x;
            const dy = e.clientY - base.y;
            setAimDelta({ x: dx, y: dy });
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
          className={`pointer-events-auto fixed top-24 bottom-0 z-25 w-[44vw] max-w-[380px] touch-none ${
            leftHanded ? 'left-0' : 'right-0'
          }`}
        />
      )}

      {/* Active floating movement joystick centered where thumb landed */}
      {origin && (
        <div
          data-testid="touch-joystick-active"
          style={{
            width: ringSize,
            height: ringSize,
            left: origin.x - ringSize / 2,
            top: origin.y - ringSize / 2,
          }}
          className="pointer-events-none fixed z-30 flex items-center justify-center rounded-full border-2 border-amber-300/80 bg-stone-950/50 shadow-lg backdrop-blur-xs"
        >
          <div
            style={{
              width: knobSize,
              height: knobSize,
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
            className="rounded-full border-2 border-amber-100 bg-amber-500/85 shadow-xl"
          />
        </div>
      )}

      {/* Active directional drag-to-aim ring feedback */}
      {aimOrigin && aimDist >= 8 && (
        <div
          data-testid="touch-aim-active"
          style={{
            width: 78,
            height: 78,
            left: aimOrigin.x - 39,
            top: aimOrigin.y - 39,
          }}
          className="pointer-events-none fixed z-30 flex items-center justify-center rounded-full border-2 border-sky-300/75 bg-sky-950/35 shadow-lg backdrop-blur-[1px]"
        >
          <div
            style={{ transform: `rotate(${aimAngleDeg}deg)` }}
            className="flex h-full w-full items-center justify-end pr-1"
          >
            <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-amber-400 shadow" />
          </div>
        </div>
      )}

      {/* Thumb action cluster (Interact + optional Manual Slash) on opposite side of joystick */}
      {(hasInteractable || showManualSlash) && (
        <div
          style={{
            ...(leftHanded
              ? { left: 'max(2.75rem, calc(env(safe-area-inset-left) + 2.25rem))' }
              : { right: 'max(2.75rem, calc(env(safe-area-inset-right) + 2.25rem))' }),
            bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          }}
          className="pointer-events-none fixed z-30 flex items-end gap-3"
        >
          {hasInteractable && (
            <button
              type="button"
              data-testid="touch-interact-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                onInteract();
              }}
              className={`ck-gold-btn pointer-events-auto flex touch-none flex-col items-center justify-center rounded-full font-black shadow-xl active:scale-95 ${
                compact ? 'h-14 w-14 text-sm' : 'h-16 w-16 text-base'
              }`}
            >
              <span>👆</span>
              <span className="text-[10px] leading-none">交互</span>
            </button>
          )}

          {showManualSlash && (
            <button
              type="button"
              data-testid="touch-attack-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                attackPointerId.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                setAttackPressed(true);
                onAttackHeld(true);
              }}
              onPointerUp={(e) => {
                if (attackPointerId.current !== e.pointerId) return;
                attackPointerId.current = null;
                setAttackPressed(false);
                onAttackHeld(false);
              }}
              onPointerCancel={() => {
                attackPointerId.current = null;
                setAttackPressed(false);
                onAttackHeld(false);
              }}
              className={`ck-crimson-btn pointer-events-auto flex touch-none flex-col items-center justify-center rounded-full font-black shadow-xl transition-transform ${
                compact ? 'h-16 w-16 text-lg' : 'h-20 w-20 text-2xl'
              } ${attackPressed ? 'scale-92 brightness-115' : ''}`}
            >
              <span>🔪</span>
              <span className="text-[10px] leading-none">挥砍</span>
            </button>
          )}
        </div>
      )}
    </>
  );
});
