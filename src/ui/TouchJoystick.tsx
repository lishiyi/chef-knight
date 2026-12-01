import { memo, useEffect, useRef, useState } from 'react';
import type { GameSceneState } from '@/game/core';

interface TouchJoystickProps {
  readonly enabled: boolean;
  readonly scene: GameSceneState;
  readonly modalOpen: boolean;
  readonly hasInteractable: boolean;
  readonly autoAttack: boolean;
  readonly compact: boolean;
  readonly onMoveAxis: (x: number, y: number) => void;
  readonly onInteract: () => void;
  readonly onAttackHeld: (held: boolean) => void;
}

const MAX_RADIUS = 46;
const DEADZONE = 0.12;

/**
 * Mobile & tablet dynamic floating virtual joystick + right-hand action buttons.
 * - Left lower screen zone spawns the joystick directly under the player's thumb.
 * - Right side shows a large Interact button near stations/portals, plus a manual
 *   Slash button in dungeons whenever Auto-Attack is turned off.
 */
export const TouchJoystick = memo(function TouchJoystick({
  enabled,
  scene,
  modalOpen,
  hasInteractable,
  autoAttack,
  compact,
  onMoveAxis,
  onInteract,
  onAttackHeld,
}: TouchJoystickProps) {
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [attackPressed, setAttackPressed] = useState(false);

  const activePointerId = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const attackPointerId = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || modalOpen || (scene !== 'kitchen' && scene !== 'dungeon')) {
      activePointerId.current = null;
      originRef.current = null;
      attackPointerId.current = null;
      setOrigin(null);
      setKnobOffset({ x: 0, y: 0 });
      setAttackPressed(false);
      onMoveAxis(0, 0);
      onAttackHeld(false);
    }
  }, [enabled, modalOpen, scene, onMoveAxis, onAttackHeld]);

  if (!enabled || modalOpen || (scene !== 'kitchen' && scene !== 'dungeon')) {
    return null;
  }

  const updateFromClient = (clientX: number, clientY: number) => {
    const base = originRef.current;
    if (!base) return;
    const dx = clientX - base.x;
    const dy = clientY - base.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const nx = dist > 1 ? (dx / dist) * clamped : 0;
    const ny = dist > 1 ? (dy / dist) * clamped : 0;
    setKnobOffset({ x: nx, y: ny });

    const normMag = clamped / MAX_RADIUS;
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

  const showManualSlash = scene === 'dungeon' && !autoAttack;
  const ringSize = compact ? 96 : 112;
  const knobSize = compact ? 42 : 48;

  return (
    <>
      {/* Left-half floating joystick capture zone (stays clear of top HUD & right stations) */}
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
        className="pointer-events-auto fixed top-24 bottom-0 left-0 z-25 w-[38vw] max-w-[320px] touch-none"
      >
        {/* Idle translucent resting indicator in bottom-left safe area */}
        {!origin && (
          <div
            style={{
              width: ringSize,
              height: ringSize,
              left: 'max(1rem, env(safe-area-inset-left))',
              bottom: 'max(1rem, env(safe-area-inset-bottom))',
            }}
            className="pointer-events-none fixed flex items-center justify-center rounded-full border-2 border-dashed border-amber-300/40 bg-stone-950/28 backdrop-blur-[1px]"
          >
            <div
              style={{ width: knobSize, height: knobSize }}
              className="rounded-full border-2 border-amber-200/60 bg-amber-500/45 shadow-md"
            />
          </div>
        )}
      </div>

      {/* Active floating joystick centered where thumb landed */}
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

      {/* Right-side thumb action cluster (Interact + optional Manual Slash) */}
      {(hasInteractable || showManualSlash) && (
        <div
          style={{
            right: 'max(1rem, env(safe-area-inset-right))',
            bottom: 'max(1rem, env(safe-area-inset-bottom))',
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
