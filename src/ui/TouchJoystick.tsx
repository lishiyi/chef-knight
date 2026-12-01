import { memo, useEffect, useRef, useState } from 'react';
import type { GameSceneState } from '@/game/core';

interface TouchJoystickProps {
  readonly scene: GameSceneState;
  readonly modalOpen: boolean;
  readonly hasInteractable: boolean;
  readonly onMoveAxis: (x: number, y: number) => void;
  readonly onInteract: () => void;
}

const MAX_RADIUS = 44;

/**
 * Lightweight mobile/tablet touch virtual joystick.
 * Automatically activates when touch input is detected on coarse-pointer devices.
 */
export const TouchJoystick = memo(function TouchJoystick({
  scene,
  modalOpen,
  hasInteractable,
  onMoveAxis,
  onInteract,
}: TouchJoystickProps) {
  const [touchVisible, setTouchVisible] = useState(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const activePointerId = useRef<number | null>(null);
  const baseRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFirstTouch = () => setTouchVisible(true);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => window.removeEventListener('touchstart', onFirstTouch);
  }, []);

  useEffect(() => {
    if (modalOpen || (scene !== 'kitchen' && scene !== 'dungeon')) {
      activePointerId.current = null;
      setKnobOffset({ x: 0, y: 0 });
      onMoveAxis(0, 0);
    }
  }, [modalOpen, scene, onMoveAxis]);

  if (!touchVisible || modalOpen || (scene !== 'kitchen' && scene !== 'dungeon')) {
    return null;
  }

  const updateFromClient = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const nx = dist > 1 ? (dx / dist) * clamped : 0;
    const ny = dist > 1 ? (dy / dist) * clamped : 0;
    setKnobOffset({ x: nx, y: ny });
    onMoveAxis(nx / MAX_RADIUS, ny / MAX_RADIUS);
  };

  return (
    <>
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          activePointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          activePointerId.current = null;
          setKnobOffset({ x: 0, y: 0 });
          onMoveAxis(0, 0);
        }}
        onPointerCancel={() => {
          activePointerId.current = null;
          setKnobOffset({ x: 0, y: 0 });
          onMoveAxis(0, 0);
        }}
        className="pointer-events-auto fixed bottom-6 left-6 z-30 flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-amber-300/60 bg-stone-950/45 backdrop-blur-xs"
      >
        <div
          className="h-12 w-12 rounded-full border-2 border-amber-200 bg-amber-500/80 shadow-lg"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {hasInteractable && (
        <button
          type="button"
          onClick={onInteract}
          className="ck-gold-btn pointer-events-auto fixed right-6 bottom-8 z-30 flex h-16 w-16 items-center justify-center rounded-full text-lg font-black shadow-xl"
        >
          E
        </button>
      )}
    </>
  );
});
