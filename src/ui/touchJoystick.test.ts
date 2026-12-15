import { afterEach, describe, expect, it, vi } from 'vitest';

// Lightweight React hook harness for testing TouchJoystick pointer/lifecycle logic in Node environment
const hookState: {
  states: unknown[];
  refs: Array<{ current: unknown }>;
  effects: Array<{ fn: () => undefined | (() => void); deps: unknown[] | undefined }>;
  cleanups: Array<(() => void) | undefined>;
  cursor: number;
  effectCursor: number;
} = {
  states: [],
  refs: [],
  effects: [],
  cleanups: [],
  cursor: 0,
  effectCursor: 0,
};

function resetHookHarness(): void {
  for (const cleanup of hookState.cleanups) {
    cleanup?.();
  }
  hookState.states = [];
  hookState.refs = [];
  hookState.effects = [];
  hookState.cleanups = [];
  hookState.cursor = 0;
  hookState.effectCursor = 0;
}

function flushEffects(): void {
  for (let i = 0; i < hookState.effects.length; i += 1) {
    const eff = hookState.effects[i];
    if (!eff) continue;
    hookState.cleanups[i]?.();
    hookState.cleanups[i] = eff.fn() ?? undefined;
  }
}

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    memo: <T>(component: T) => component,
    useState: <T>(initial: T | (() => T)) => {
      const idx = hookState.cursor++;
      if (!(idx in hookState.states)) {
        hookState.states[idx] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        hookState.states[idx] =
          typeof next === 'function' ? (next as (prev: T) => T)(hookState.states[idx] as T) : next;
      };
      return [hookState.states[idx] as T, setState] as const;
    },
    useRef: <T>(initial: T) => {
      const idx = hookState.cursor++;
      if (!hookState.refs[idx]) {
        hookState.refs[idx] = { current: initial };
      }
      return hookState.refs[idx] as { current: T };
    },
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useEffect: (fn: () => undefined | (() => void), deps?: unknown[]) => {
      const idx = hookState.effectCursor++;
      hookState.effects[idx] = { fn, deps };
    },
  };
});

import { TouchJoystick } from '@/ui/TouchJoystick';

interface MockElementNode {
  readonly props?: Record<string, unknown> & { children?: unknown };
}

function findElementByTestId(node: unknown, testId: string): MockElementNode | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElementByTestId(child, testId);
      if (found) return found;
    }
    return null;
  }
  const el = node as MockElementNode;
  if (el.props?.['data-testid'] === testId) {
    return el;
  }
  if (el.props?.children !== undefined) {
    return findElementByTestId(el.props.children, testId);
  }
  return null;
}

describe('TouchJoystick pointer recovery on background / blur / lost capture', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;

  afterEach(() => {
    resetHookHarness();
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }
    if (prevDocument === undefined) {
      delete (globalThis as unknown as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', {
        value: prevDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  function setupDomEventMocks() {
    const docListeners = new Map<string, Set<() => void>>();
    const winListeners = new Map<string, Set<() => void>>();
    const mockDoc = {
      hidden: false,
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        docListeners.get(type)?.delete(fn);
      }),
    };
    const mockWin = {
      addEventListener: vi.fn((type: string, fn: () => void) => {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: () => void) => {
        winListeners.get(type)?.delete(fn);
      }),
    };
    Object.defineProperty(globalThis, 'document', {
      value: mockDoc,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: mockWin,
      configurable: true,
      writable: true,
    });
    return {
      mockDoc,
      mockWin,
      dispatchVisibilityChange: (hidden: boolean) => {
        mockDoc.hidden = hidden;
        for (const fn of docListeners.get('visibilitychange') ?? []) {
          fn();
        }
      },
      dispatchBlur: () => {
        for (const fn of winListeners.get('blur') ?? []) {
          fn();
        }
      },
      docListeners,
      winListeners,
    };
  }

  it('clears stuck move/aim/attack pointers on visibilitychange and accepts new pointerdown afterwards', () => {
    const dom = setupDomEventMocks();
    const onMoveAxis = vi.fn();
    const onAimVector = vi.fn();
    const onAimClear = vi.fn();
    const onInteract = vi.fn();
    const onAttackHeld = vi.fn();

    const renderTouchJoystick = () => {
      hookState.cursor = 0;
      hookState.effectCursor = 0;
      const fn = TouchJoystick as unknown as (props: Record<string, unknown>) => unknown;
      return fn({
        enabled: true,
        scene: 'dungeon',
        modalOpen: false,
        hasInteractable: false,
        autoAttack: false,
        compact: false,
        onMoveAxis,
        onAimVector,
        onAimClear,
        onInteract,
        onAttackHeld,
      });
    };

    const tree = renderTouchJoystick();
    flushEffects();

    const moveZone = findElementByTestId(tree, 'touch-joystick-zone');
    const aimZone = findElementByTestId(tree, 'touch-aim-zone');
    const attackBtn = findElementByTestId(tree, 'touch-attack-btn');
    expect(moveZone).not.toBeNull();
    expect(aimZone).not.toBeNull();
    expect(attackBtn).not.toBeNull();

    const setPointerCapture = vi.fn();
    const makeEvt = (pointerId: number, clientX: number, clientY: number) => ({
      pointerId,
      clientX,
      clientY,
      stopPropagation: vi.fn(),
      currentTarget: { setPointerCapture },
    });

    // 1. Acquire all three pointers without releasing (simulates iOS PWA backgrounding without pointercancel)
    (moveZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(1, 100, 200));
    (aimZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(2, 500, 200));
    (attackBtn!.props!.onPointerDown as (e: unknown) => void)(makeEvt(3, 600, 300));
    expect(onAttackHeld).toHaveBeenLastCalledWith(true);

    // While pointer 1 is held, a second pointerdown is ignored
    onMoveAxis.mockClear();
    (moveZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(99, 120, 200));
    expect(onMoveAxis).not.toHaveBeenCalled();

    // 2. App goes to background -> visibilitychange(hidden=true) clears all captured pointers
    dom.dispatchVisibilityChange(true);
    expect(onMoveAxis).toHaveBeenLastCalledWith(0, 0);
    expect(onAimClear).toHaveBeenCalled();
    expect(onAttackHeld).toHaveBeenLastCalledWith(false);

    // 3. Return to foreground -> new pointerdown + pointermove respond normally!
    onMoveAxis.mockClear();
    onAimVector.mockClear();
    (moveZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(10, 100, 200));
    (moveZone!.props!.onPointerMove as (e: unknown) => void)(makeEvt(10, 146, 200));
    expect(onMoveAxis).toHaveBeenLastCalledWith(1, 0);

    (aimZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(11, 500, 200));
    (aimZone!.props!.onPointerMove as (e: unknown) => void)(makeEvt(11, 540, 200));
    expect(onAimVector).toHaveBeenLastCalledWith(40, 0);

    // 4. onLostPointerCapture acts as fallback on all three touch zones
    onMoveAxis.mockClear();
    onAimClear.mockClear();
    onAttackHeld.mockClear();
    (attackBtn!.props!.onPointerDown as (e: unknown) => void)(makeEvt(12, 600, 300));
    (moveZone!.props!.onLostPointerCapture as (e: unknown) => void)(makeEvt(10, 146, 200));
    (aimZone!.props!.onLostPointerCapture as (e: unknown) => void)(makeEvt(11, 540, 200));
    (attackBtn!.props!.onLostPointerCapture as (e: unknown) => void)(makeEvt(12, 600, 300));
    expect(onMoveAxis).toHaveBeenLastCalledWith(0, 0);
    expect(onAimClear).toHaveBeenCalledTimes(1);
    expect(onAttackHeld).toHaveBeenLastCalledWith(false);

    // 5. Window blur also resets active pointers, and unmount removes listeners cleanly
    (moveZone!.props!.onPointerDown as (e: unknown) => void)(makeEvt(20, 100, 200));
    onMoveAxis.mockClear();
    dom.dispatchBlur();
    expect(onMoveAxis).toHaveBeenLastCalledWith(0, 0);

    resetHookHarness();
    expect(dom.docListeners.get('visibilitychange')?.size ?? 0).toBe(0);
    expect(dom.winListeners.get('blur')?.size ?? 0).toBe(0);
  });
});
