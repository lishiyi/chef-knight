import { CANVAS_HEIGHT, CANVAS_WIDTH } from '@/config/constants';

export interface InputAxis {
  readonly x: number;
  readonly y: number;
}

export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

const MOVEMENT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const ATTACK_CODES = new Set(['Space', 'KeyJ']);

/**
 * Pure TypeScript input manager handling keyboard movement, mouse aiming in
 * logical canvas coordinates, primary attack click/hold (Left-Click / Space / J),
 * interact key edges (E), and canvas clicks. Clears held states on blur/visibilitychange.
 */
export class InputManager {
  private readonly pressedCodes = new Set<string>();
  private canvas: HTMLCanvasElement | null = null;

  private mouseCanvasX = CANVAS_WIDTH / 2;
  private mouseCanvasY = CANVAS_HEIGHT / 2;
  private mouseHasMoved = false;
  private primaryMouseHeld = false;
  private primaryAttackQueued = false;
  private interactQueued = false;
  private clickQueued: CanvasPoint | null = null;

  attach(canvas: HTMLCanvasElement): void {
    this.detach();
    this.canvas = canvas;

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('mouseup', this.handleMouseUp);
      window.addEventListener('blur', this.handleResetKeys);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    canvas.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('mousedown', this.handleMouseDown);
  }

  detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('mouseup', this.handleMouseUp);
      window.removeEventListener('blur', this.handleResetKeys);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
    }

    if (this.canvas) {
      this.canvas.removeEventListener('mousemove', this.handleMouseMove);
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas = null;
    }
    this.clearAll();
  }

  clearAll(): void {
    this.pressedCodes.clear();
    this.primaryMouseHeld = false;
    this.primaryAttackQueued = false;
    this.interactQueued = false;
    this.clickQueued = null;
  }

  /** Normalized 8-directional WASD / Arrow keyboard axis. */
  getKeyboardMoveAxis(): InputAxis {
    let x = 0;
    let y = 0;
    if (this.pressedCodes.has('KeyA') || this.pressedCodes.has('ArrowLeft')) {
      x -= 1;
    }
    if (this.pressedCodes.has('KeyD') || this.pressedCodes.has('ArrowRight')) {
      x += 1;
    }
    if (this.pressedCodes.has('KeyW') || this.pressedCodes.has('ArrowUp')) {
      y -= 1;
    }
    if (this.pressedCodes.has('KeyS') || this.pressedCodes.has('ArrowDown')) {
      y += 1;
    }
    if (x !== 0 && y !== 0) {
      const invLen = 1 / Math.SQRT2;
      return { x: x * invLen, y: y * invLen };
    }
    return { x, y };
  }

  getMouseCanvasPos(): CanvasPoint {
    return { x: this.mouseCanvasX, y: this.mouseCanvasY };
  }

  hasMouseMoved(): boolean {
    return this.mouseHasMoved;
  }

  /** True if primary attack button (mouse or Space/J) is held or queued since last tick. */
  consumePrimaryAttackActive(): boolean {
    const keyAttackHeld =
      this.pressedCodes.has('Space') || this.pressedCodes.has('KeyJ');
    const active =
      this.primaryMouseHeld || keyAttackHeld || this.primaryAttackQueued;
    this.primaryAttackQueued = false;
    return active;
  }

  consumeInteractPressed(): boolean {
    const queued = this.interactQueued;
    this.interactQueued = false;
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
      if (ATTACK_CODES.has(code)) {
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

  // --- DOM Event Handlers ---

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingInFormElement(event.target)) {
      return;
    }

    if (MOVEMENT_CODES.has(event.code)) {
      event.preventDefault();
      this.pressedCodes.add(event.code);
      return;
    }

    if (ATTACK_CODES.has(event.code)) {
      event.preventDefault();
      this.pressedCodes.add(event.code);
      if (!event.repeat) {
        this.primaryAttackQueued = true;
      }
      return;
    }

    if (event.code === 'KeyE' && !event.repeat) {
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
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.pressedCodes.clear();
      this.primaryMouseHeld = false;
    }
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    const point = this.mapClientToCanvas(event.clientX, event.clientY);
    if (!point) return;
    this.mouseCanvasX = point.x;
    this.mouseCanvasY = point.y;
    this.mouseHasMoved = true;
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0) return;
    const point = this.mapClientToCanvas(event.clientX, event.clientY);
    if (!point) return;
    this.mouseCanvasX = point.x;
    this.mouseCanvasY = point.y;
    this.mouseHasMoved = true;
    this.primaryMouseHeld = true;
    this.primaryAttackQueued = true;
    this.clickQueued = point;
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    if (event.button !== 0) return;
    this.primaryMouseHeld = false;
  };

  private mapClientToCanvas(clientX: number, clientY: number): CanvasPoint | null {
    const canvas = this.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const x = ((clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
    return {
      x: Math.max(0, Math.min(CANVAS_WIDTH, x)),
      y: Math.max(0, Math.min(CANVAS_HEIGHT, y)),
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
