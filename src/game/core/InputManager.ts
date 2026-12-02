import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import { DEFAULT_KEY_BINDINGS, type KeyBindings } from './SaveManager';

export interface InputAxis {
  readonly x: number;
  readonly y: number;
}

export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

const SECONDARY_MOVE_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Pure TypeScript input manager handling customizable keyboard movement, mouse aiming
 * in logical canvas coordinates, primary attack click/hold, interact edges,
 * Standard Gamepad API, and mobile virtual-joystick / pointer events.
 */
export type InputDeviceKind = 'mouse' | 'touch' | 'keyboard' | 'gamepad';

export class InputManager {
  private readonly pressedCodes = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;
  private keyBindings: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  private viewWidth = CANVAS_WIDTH;
  private viewHeight = CANVAS_HEIGHT;

  private mouseCanvasX = CANVAS_WIDTH / 2;
  private mouseCanvasY = CANVAS_HEIGHT / 2;
  private mouseHasMoved = false;
  private lastInputKind: InputDeviceKind = 'mouse';
  private primaryMouseHeld = false;
  private primaryAttackQueued = false;
  private interactQueued = false;
  private cancelQueued = false;
  private clickQueued: CanvasPoint | null = null;

  // Gamepad runtime state (Standard Mapping: Xbox / PlayStation / Steam Deck)
  private gamepadConnected = false;
  private gpMoveX = 0;
  private gpMoveY = 0;
  private gpAimX = 0;
  private gpAimY = 0;
  private gpAttackHeld = false;
  private gpPrevInteractBtn = false;
  private gpPrevCancelBtn = false;

  // Touch virtual joystick axis, right-half drag-to-aim & attack button
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAttackHeld = false;
  private touchAimActive = false;
  private touchAimAngleRad = 0;

  setViewportSize(width: number, height: number): void {
    if (Number.isFinite(width) && width > 0) {
      this.viewWidth = width;
    }
    if (Number.isFinite(height) && height > 0) {
      this.viewHeight = height;
    }
  }

  getLastInputKind(): InputDeviceKind {
    return this.lastInputKind;
  }

  /** True when the player is using touch input or on a coarse-pointer mobile/tablet screen without mouse activity. */
  isTouchDevice(): boolean {
    if (this.lastInputKind === 'touch') return true;
    if (typeof window === 'undefined') return false;
    const coarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const hasTouch =
      'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    return coarse || (hasTouch && !this.mouseHasMoved);
  }

  setKeyBindings(bindings: KeyBindings): void {
    this.keyBindings = { ...DEFAULT_KEY_BINDINGS, ...bindings };
    this.pressedCodes.clear();
  }

  getKeyBindings(): Readonly<KeyBindings> {
    return this.keyBindings;
  }

  setTouchMoveAxis(x: number, y: number): void {
    const len = Math.hypot(x, y);
    if (len > 0.01) {
      this.lastInputKind = 'touch';
    }
    if (len > 1) {
      this.touchMoveX = x / len;
      this.touchMoveY = y / len;
    } else {
      this.touchMoveX = Number.isFinite(x) ? x : 0;
      this.touchMoveY = Number.isFinite(y) ? y : 0;
    }
  }

  setTouchAttackHeld(held: boolean): void {
    this.touchAttackHeld = held;
    if (held) {
      this.lastInputKind = 'touch';
      this.primaryAttackQueued = true;
    }
  }

  setTouchAimVector(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (Math.hypot(dx, dy) >= 8) {
      this.touchAimActive = true;
      this.touchAimAngleRad = Math.atan2(dy, dx);
      this.lastInputKind = 'touch';
    }
  }

  clearTouchAim(): void {
    this.touchAimActive = false;
  }

  getTouchAimAngle(): number | null {
    return this.touchAimActive ? this.touchAimAngleRad : null;
  }

  attach(canvas: HTMLCanvasElement): void {
    this.detach();
    this.canvas = canvas;

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('pointerup', this.handlePointerUp);
      window.addEventListener('pointercancel', this.handlePointerUp);
      window.addEventListener('blur', this.handleResetKeys);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
  }

  detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('pointerup', this.handlePointerUp);
      window.removeEventListener('pointercancel', this.handlePointerUp);
      window.removeEventListener('blur', this.handleResetKeys);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
    }

    if (this.canvas) {
      this.canvas.removeEventListener('pointermove', this.handlePointerMove);
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      this.canvas = null;
    }
    this.clearAll();
  }

  clearAll(): void {
    this.pressedCodes.clear();
    this.primaryMouseHeld = false;
    this.primaryAttackQueued = false;
    this.interactQueued = false;
    this.cancelQueued = false;
    this.clickQueued = null;
    this.gpMoveX = 0;
    this.gpMoveY = 0;
    this.gpAimX = 0;
    this.gpAimY = 0;
    this.gpAttackHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAttackHeld = false;
    this.touchAimActive = false;
  }

  /** Polls the first active Standard Gamepad cleanly (safe no-op in Node/Vitest). */
  pollGamepad(): void {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.getGamepads !== 'function'
    ) {
      this.gamepadConnected = false;
      return;
    }

    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    if (pads) {
      for (const p of pads) {
        if (p && p.connected) {
          activePad = p;
          break;
        }
      }
    }

    if (!activePad) {
      this.gamepadConnected = false;
      this.gpMoveX = 0;
      this.gpMoveY = 0;
      this.gpAimX = 0;
      this.gpAimY = 0;
      this.gpAttackHeld = false;
      this.gpPrevInteractBtn = false;
      this.gpPrevCancelBtn = false;
      return;
    }

    this.gamepadConnected = true;
    const deadzone = 0.2;
    const rawLx = activePad.axes[0] ?? 0;
    const rawLy = activePad.axes[1] ?? 0;
    let mx = Math.abs(rawLx) >= deadzone ? rawLx : 0;
    let my = Math.abs(rawLy) >= deadzone ? rawLy : 0;

    // D-pad buttons (12=Up, 13=Down, 14=Left, 15=Right)
    if (activePad.buttons[14]?.pressed) mx -= 1;
    if (activePad.buttons[15]?.pressed) mx += 1;
    if (activePad.buttons[12]?.pressed) my -= 1;
    if (activePad.buttons[13]?.pressed) my += 1;

    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }
    this.gpMoveX = mx;
    this.gpMoveY = my;

    const rawRx = activePad.axes[2] ?? 0;
    const rawRy = activePad.axes[3] ?? 0;
    const rLen = Math.hypot(rawRx, rawRy);
    if (rLen >= 0.28) {
      this.gpAimX = rawRx / rLen;
      this.gpAimY = rawRy / rLen;
    } else {
      this.gpAimX = 0;
      this.gpAimY = 0;
    }

    // Standard buttons: A(0), B(1), X(2), RB(5), RT(7)
    const btnA = Boolean(activePad.buttons[0]?.pressed);
    const btnB = Boolean(activePad.buttons[1]?.pressed);
    const btnX = Boolean(activePad.buttons[2]?.pressed);
    const btnRB = Boolean(activePad.buttons[5]?.pressed);
    const btnRT = Boolean(activePad.buttons[7]?.pressed);

    this.gpAttackHeld = btnA || btnX || btnRB || btnRT;
    if (mLen > 0.2 || rLen >= 0.28 || this.gpAttackHeld || btnB) {
      this.lastInputKind = 'gamepad';
    }
    if (btnA && !this.gpPrevInteractBtn) {
      this.interactQueued = true;
    }
    if (btnB && !this.gpPrevCancelBtn) {
      this.cancelQueued = true;
    }
    this.gpPrevInteractBtn = btnA;
    this.gpPrevCancelBtn = btnB;
  }

  isGamepadConnected(): boolean {
    return this.gamepadConnected;
  }

  getGamepadAimAxis(): InputAxis {
    return { x: this.gpAimX, y: this.gpAimY };
  }

  /** Normalized 8-directional custom/WASD/Arrow keyboard + Gamepad + Touch virtual joystick axis. */
  getKeyboardMoveAxis(): InputAxis {
    let x = this.gpMoveX + this.touchMoveX;
    let y = this.gpMoveY + this.touchMoveY;
    if (
      this.pressedCodes.has(this.keyBindings.moveLeft) ||
      this.pressedCodes.has('ArrowLeft')
    ) {
      x -= 1;
    }
    if (
      this.pressedCodes.has(this.keyBindings.moveRight) ||
      this.pressedCodes.has('ArrowRight')
    ) {
      x += 1;
    }
    if (
      this.pressedCodes.has(this.keyBindings.moveUp) ||
      this.pressedCodes.has('ArrowUp')
    ) {
      y -= 1;
    }
    if (
      this.pressedCodes.has(this.keyBindings.moveDown) ||
      this.pressedCodes.has('ArrowDown')
    ) {
      y += 1;
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      return { x: x / len, y: y / len };
    }
    return { x, y };
  }

  getMouseCanvasPos(): CanvasPoint {
    return { x: this.mouseCanvasX, y: this.mouseCanvasY };
  }

  hasMouseMoved(): boolean {
    return this.mouseHasMoved;
  }

  /** True if primary attack button (mouse, custom attack key / KeyJ, or Gamepad) is held or queued. */
  consumePrimaryAttackActive(): boolean {
    const keyAttackHeld =
      this.pressedCodes.has(this.keyBindings.attack) ||
      this.pressedCodes.has('KeyJ');
    const active =
      this.primaryMouseHeld ||
      keyAttackHeld ||
      this.gpAttackHeld ||
      this.touchAttackHeld ||
      this.primaryAttackQueued;
    this.primaryAttackQueued = false;
    return active;
  }

  consumeInteractPressed(): boolean {
    const queued = this.interactQueued;
    this.interactQueued = false;
    return queued;
  }

  consumeCancelPressed(): boolean {
    const queued = this.cancelQueued;
    this.cancelQueued = false;
    return queued;
  }

  consumeCanvasClick(): CanvasPoint | null {
    const point = this.clickQueued;
    this.clickQueued = null;
    return point;
  }

  // --- Programmatic hooks for unit tests ---

  setVirtualKey(code: string, down: boolean): void {
    if (down) {
      this.pressedCodes.add(code);
      if (code === this.keyBindings.attack || code === 'KeyJ') {
        this.primaryAttackQueued = true;
      }
    } else {
      this.pressedCodes.delete(code);
    }
  }

  setVirtualMouseCanvasPos(x: number, y: number): void {
    this.mouseCanvasX = x;
    this.mouseCanvasY = y;
    this.mouseHasMoved = true;
    this.lastInputKind = 'mouse';
  }

  setVirtualPrimaryAttack(held: boolean): void {
    this.primaryMouseHeld = held;
    if (held) {
      this.primaryAttackQueued = true;
    }
  }

  queueVirtualInteract(): void {
    this.interactQueued = true;
  }

  queueVirtualCanvasClick(
    x: number,
    y: number,
    kind: InputDeviceKind = 'touch',
  ): void {
    this.lastInputKind = kind;
    this.clickQueued = { x, y };
  }

  // --- DOM Event Handlers ---

  private isMovementCode(code: string): boolean {
    return (
      code === this.keyBindings.moveUp ||
      code === this.keyBindings.moveDown ||
      code === this.keyBindings.moveLeft ||
      code === this.keyBindings.moveRight ||
      SECONDARY_MOVE_CODES.has(code)
    );
  }

  private isAttackCode(code: string): boolean {
    return code === this.keyBindings.attack || code === 'KeyJ';
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingInFormElement(event.target)) {
      return;
    }

    if (this.isMovementCode(event.code)) {
      event.preventDefault();
      this.pressedCodes.add(event.code);
      return;
    }

    if (this.isAttackCode(event.code)) {
      event.preventDefault();
      this.pressedCodes.add(event.code);
      if (!event.repeat) {
        this.primaryAttackQueued = true;
      }
      return;
    }

    if (event.code === this.keyBindings.interact && !event.repeat) {
      event.preventDefault();
      this.interactQueued = true;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedCodes.delete(event.code);
  };

  private readonly handleResetKeys = (): void => {
    this.pressedCodes.clear();
    this.primaryMouseHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAttackHeld = false;
    this.touchAimActive = false;
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.pressedCodes.clear();
      this.primaryMouseHeld = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchAttackHeld = false;
      this.touchAimActive = false;
    }
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const point = this.mapClientToCanvas(event.clientX, event.clientY);
    if (!point) return;
    this.mouseCanvasX = point.x;
    this.mouseCanvasY = point.y;
    this.mouseHasMoved = true;
    this.lastInputKind = 'mouse';
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = this.mapClientToCanvas(event.clientX, event.clientY);
    if (!point) return;
    if (event.pointerType === 'touch') {
      this.lastInputKind = 'touch';
    } else {
      this.mouseCanvasX = point.x;
      this.mouseCanvasY = point.y;
      this.mouseHasMoved = true;
      this.lastInputKind = 'mouse';
      this.primaryMouseHeld = true;
      this.primaryAttackQueued = true;
    }
    this.clickQueued = point;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.primaryMouseHeld = false;
  };

  private mapClientToCanvas(clientX: number, clientY: number): CanvasPoint | null {
    const canvas = this.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const x = ((clientX - rect.left) / rect.width) * this.viewWidth;
    const y = ((clientY - rect.top) / rect.height) * this.viewHeight;
    return {
      x: Math.max(0, Math.min(this.viewWidth, x)),
      y: Math.max(0, Math.min(this.viewHeight, y)),
    };
  }

  private isTypingInFormElement(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }
}
