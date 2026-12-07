import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';
import {
  applyRadialDeadzone,
  clampGamepadDeadzone,
  DEFAULT_GAMEPAD_DEADZONE,
  detectGamepadLayout,
  formatGamepadName,
  type GamepadLayout,
  isGamepadButtonActive,
  selectActiveGamepad,
} from './GamepadProfile';
import { setActiveHapticGamepadIndex } from './Haptics';
import { DEFAULT_KEY_BINDINGS, type KeyBindings } from './SaveManager';

export interface InputAxis {
  readonly x: number;
  readonly y: number;
}

export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

const SECONDARY_MOVE_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Pure TypeScript input manager handling customizable keyboard movement, mouse aiming
 * in logical canvas coordinates, primary attack click/hold, interact edges,
 * Standard Gamepad API (with radial deadzone, analog triggers, layout detection,
 * and multi-pad selection), and mobile virtual-joystick / pointer events.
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
  private pauseQueued = false;
  private selectQueued = false;
  private secondaryQueued = false;
  private tertiaryQueued = false;
  private lbQueued = false;
  private rbQueued = false;
  private gamepadDisconnectedQueued = false;
  private clickQueued: CanvasPoint | null = null;

  // Gamepad runtime state (Standard Mapping: Xbox / PlayStation / Nintendo / Steam Deck)
  private gamepadConnected = false;
  private gamepadLayout: GamepadLayout = 'generic';
  private gamepadName = '';
  private activeGamepadIndex = -1;
  private gamepadDeadzone = DEFAULT_GAMEPAD_DEADZONE;
  private gpMoveX = 0;
  private gpMoveY = 0;
  private gpAimX = 0;
  private gpAimY = 0;
  private gpAttackHeld = false;
  private gpPrevInteractBtn = false;
  private gpPrevCancelBtn = false;
  private gpPrevSecondaryBtn = false;
  private gpPrevTertiaryBtn = false;
  private gpPrevLbBtn = false;
  private gpPrevRbBtn = false;
  private gpPrevPauseBtn = false;
  private gpPrevSelectBtn = false;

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
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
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
      window.addEventListener('gamepadconnected', this.handleGamepadConnected);
      window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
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
      window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
      window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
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
    this.flushActionQueues();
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

  /**
   * Latches the current physical gamepad button states as already-seen so buttons
   * held across a modal close or scene transition never fire a spurious rising edge.
   */
  private latchGamepadButtons(): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    const pads = navigator.getGamepads();
    const activePad = selectActiveGamepad(pads, this.activeGamepadIndex, this.gamepadDeadzone);
    if (!activePad) {
      return;
    }
    this.activeGamepadIndex = activePad.index;
    this.gpPrevInteractBtn = isGamepadButtonActive(activePad, 0);
    this.gpPrevCancelBtn = isGamepadButtonActive(activePad, 1);
    this.gpPrevSecondaryBtn = isGamepadButtonActive(activePad, 2);
    this.gpPrevTertiaryBtn = isGamepadButtonActive(activePad, 3);
    this.gpPrevLbBtn = isGamepadButtonActive(activePad, 4);
    this.gpPrevRbBtn = isGamepadButtonActive(activePad, 5);
    this.gpPrevSelectBtn = isGamepadButtonActive(activePad, 8);
    this.gpPrevPauseBtn = isGamepadButtonActive(activePad, 9);
  }

  /** Clears edge-triggered action queues and latches held gamepad buttons so presses never bleed across modal/scene transitions. */
  flushActionQueues(): void {
    this.primaryAttackQueued = false;
    this.interactQueued = false;
    this.cancelQueued = false;
    this.pauseQueued = false;
    this.selectQueued = false;
    this.secondaryQueued = false;
    this.tertiaryQueued = false;
    this.lbQueued = false;
    this.rbQueued = false;
    this.clickQueued = null;
    this.latchGamepadButtons();
  }

  setGamepadDeadzone(deadzone: number): void {
    this.gamepadDeadzone = clampGamepadDeadzone(deadzone);
  }

  getGamepadDeadzone(): number {
    return this.gamepadDeadzone;
  }

  /** Polls the most relevant active Standard Gamepad cleanly (safe no-op in Node/Vitest). */
  pollGamepad(): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      this.gamepadConnected = false;
      this.activeGamepadIndex = -1;
      setActiveHapticGamepadIndex(-1);
      return;
    }

    const pads = navigator.getGamepads();
    const activePad = selectActiveGamepad(pads, this.activeGamepadIndex, this.gamepadDeadzone);

    if (!activePad) {
      if (this.gamepadConnected && this.lastInputKind === 'gamepad') {
        this.gamepadDisconnectedQueued = true;
      }
      this.gamepadConnected = false;
      this.activeGamepadIndex = -1;
      setActiveHapticGamepadIndex(-1);
      this.gpMoveX = 0;
      this.gpMoveY = 0;
      this.gpAimX = 0;
      this.gpAimY = 0;
      this.gpAttackHeld = false;
      this.gpPrevInteractBtn = false;
      this.gpPrevCancelBtn = false;
      this.gpPrevSecondaryBtn = false;
      this.gpPrevTertiaryBtn = false;
      this.gpPrevLbBtn = false;
      this.gpPrevRbBtn = false;
      this.gpPrevPauseBtn = false;
      this.gpPrevSelectBtn = false;
      return;
    }

    this.gamepadConnected = true;
    this.activeGamepadIndex = activePad.index;
    setActiveHapticGamepadIndex(activePad.index);
    this.gamepadLayout = detectGamepadLayout(activePad.id);
    this.gamepadName = formatGamepadName(activePad.id);

    // Left stick radial deadzone + smooth rescaling
    const leftStick = applyRadialDeadzone(
      activePad.axes[0] ?? 0,
      activePad.axes[1] ?? 0,
      this.gamepadDeadzone,
    );
    let mx = leftStick.x;
    let my = leftStick.y;

    // D-pad buttons (12=Up, 13=Down, 14=Left, 15=Right)
    if (isGamepadButtonActive(activePad, 14)) mx -= 1;
    if (isGamepadButtonActive(activePad, 15)) mx += 1;
    if (isGamepadButtonActive(activePad, 12)) my -= 1;
    if (isGamepadButtonActive(activePad, 13)) my += 1;

    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }
    this.gpMoveX = mx;
    this.gpMoveY = my;

    // Right stick radial deadzone (normalized direction for twin-stick aiming)
    const aimDeadzone = Math.max(0.2, this.gamepadDeadzone);
    const rightStick = applyRadialDeadzone(
      activePad.axes[2] ?? 0,
      activePad.axes[3] ?? 0,
      aimDeadzone,
    );
    if (rightStick.magnitude > 0) {
      this.gpAimX = rightStick.x / rightStick.magnitude;
      this.gpAimY = rightStick.y / rightStick.magnitude;
    } else {
      this.gpAimX = 0;
      this.gpAimY = 0;
    }

    // Standard buttons: A(0), B(1), X(2), Y(3), LB(4), RB(5), LT(6), RT(7), Select(8), Start(9)
    const btnA = isGamepadButtonActive(activePad, 0);
    const btnB = isGamepadButtonActive(activePad, 1);
    const btnX = isGamepadButtonActive(activePad, 2);
    const btnY = isGamepadButtonActive(activePad, 3);
    const btnLB = isGamepadButtonActive(activePad, 4);
    const btnRB = isGamepadButtonActive(activePad, 5);
    const btnRT = isGamepadButtonActive(activePad, 7);
    const btnSelect = isGamepadButtonActive(activePad, 8);
    const btnStart = isGamepadButtonActive(activePad, 9);

    this.gpAttackHeld = btnA || btnX || btnRB || btnRT;
    if (
      mLen > 0.05 ||
      rightStick.magnitude > 0 ||
      this.gpAttackHeld ||
      btnB ||
      btnY ||
      btnLB ||
      btnStart ||
      btnSelect
    ) {
      this.lastInputKind = 'gamepad';
    }

    if (btnA && !this.gpPrevInteractBtn) {
      this.interactQueued = true;
    }
    if (btnB && !this.gpPrevCancelBtn) {
      this.cancelQueued = true;
    }
    if (btnX && !this.gpPrevSecondaryBtn) {
      this.secondaryQueued = true;
    }
    if (btnY && !this.gpPrevTertiaryBtn) {
      this.tertiaryQueued = true;
    }
    if (btnLB && !this.gpPrevLbBtn) {
      this.lbQueued = true;
    }
    if (btnRB && !this.gpPrevRbBtn) {
      this.rbQueued = true;
    }
    if (btnStart && !this.gpPrevPauseBtn) {
      this.pauseQueued = true;
    }
    if (btnSelect && !this.gpPrevSelectBtn) {
      this.selectQueued = true;
    }

    this.gpPrevInteractBtn = btnA;
    this.gpPrevCancelBtn = btnB;
    this.gpPrevSecondaryBtn = btnX;
    this.gpPrevTertiaryBtn = btnY;
    this.gpPrevLbBtn = btnLB;
    this.gpPrevRbBtn = btnRB;
    this.gpPrevPauseBtn = btnStart;
    this.gpPrevSelectBtn = btnSelect;
  }

  isGamepadConnected(): boolean {
    return this.gamepadConnected;
  }

  getGamepadLayout(): GamepadLayout {
    return this.gamepadLayout;
  }

  getGamepadName(): string {
    return this.gamepadName;
  }

  getActiveGamepadIndex(): number {
    return this.activeGamepadIndex;
  }

  getGamepadAimAxis(): InputAxis {
    return { x: this.gpAimX, y: this.gpAimY };
  }

  /** Normalized 8-directional custom/WASD/Arrow keyboard + Gamepad + Touch virtual joystick axis. */
  getKeyboardMoveAxis(): InputAxis {
    let x = this.gpMoveX + this.touchMoveX;
    let y = this.gpMoveY + this.touchMoveY;
    if (this.pressedCodes.has(this.keyBindings.moveLeft) || this.pressedCodes.has('ArrowLeft')) {
      x -= 1;
    }
    if (this.pressedCodes.has(this.keyBindings.moveRight) || this.pressedCodes.has('ArrowRight')) {
      x += 1;
    }
    if (this.pressedCodes.has(this.keyBindings.moveUp) || this.pressedCodes.has('ArrowUp')) {
      y -= 1;
    }
    if (this.pressedCodes.has(this.keyBindings.moveDown) || this.pressedCodes.has('ArrowDown')) {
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
      this.pressedCodes.has(this.keyBindings.attack) || this.pressedCodes.has('KeyJ');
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

  consumePausePressed(): boolean {
    const queued = this.pauseQueued;
    this.pauseQueued = false;
    return queued;
  }

  consumeSelectPressed(): boolean {
    const queued = this.selectQueued;
    this.selectQueued = false;
    return queued;
  }

  consumeSecondaryPressed(): boolean {
    const queued = this.secondaryQueued;
    this.secondaryQueued = false;
    return queued;
  }

  consumeTertiaryPressed(): boolean {
    const queued = this.tertiaryQueued;
    this.tertiaryQueued = false;
    return queued;
  }

  consumeLbPressed(): boolean {
    const queued = this.lbQueued;
    this.lbQueued = false;
    return queued;
  }

  consumeRbPressed(): boolean {
    const queued = this.rbQueued;
    this.rbQueued = false;
    return queued;
  }

  consumeGamepadDisconnected(): boolean {
    const queued = this.gamepadDisconnectedQueued;
    this.gamepadDisconnectedQueued = false;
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

  queueVirtualCanvasClick(x: number, y: number, kind: InputDeviceKind = 'touch'): void {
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
      this.lastInputKind = 'keyboard';
      return;
    }

    if (this.isAttackCode(event.code)) {
      event.preventDefault();
      this.pressedCodes.add(event.code);
      this.lastInputKind = 'keyboard';
      if (!event.repeat) {
        this.primaryAttackQueued = true;
      }
      return;
    }

    if (event.code === this.keyBindings.interact && !event.repeat) {
      event.preventDefault();
      this.lastInputKind = 'keyboard';
      this.interactQueued = true;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedCodes.delete(event.code);
  };

  private readonly handleGamepadConnected = (event: GamepadEvent): void => {
    const pad = event.gamepad;
    if (!pad) return;
    this.gamepadConnected = true;
    this.activeGamepadIndex = pad.index;
    setActiveHapticGamepadIndex(pad.index);
    this.gamepadLayout = detectGamepadLayout(pad.id);
    this.gamepadName = formatGamepadName(pad.id);
  };

  private readonly handleGamepadDisconnected = (event: GamepadEvent): void => {
    const pad = event.gamepad;
    if (pad && pad.index === this.activeGamepadIndex && this.lastInputKind === 'gamepad') {
      this.gamepadDisconnectedQueued = true;
    }
    this.pollGamepad();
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
