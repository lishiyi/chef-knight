import { MOUSE_FOLLOW_DEADZONE_PX, PLAYER_BASE_STATS } from '@/config/constants';
import type { ControlMode } from '@/data';
import type { EventBus } from '@/game/core/EventBus';
import type { InputManager } from '@/game/core/InputManager';
import type { InteractableZone, RectObstacle, SceneLayout } from '@/game/core/SceneLayout';
import type { Camera } from '@/game/render/Camera';
import type { IGameSystem } from './types';

export interface PlayerSpatialState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly radius: number;
  aimAngleRad: number;
  isMoving: boolean;
  mouseWorldX: number;
  mouseWorldY: number;
}

const MAX_COLLISION_SUBSTEPS = 32;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/** Shortest Euclidean distance from point (px, py) to an axis-aligned rectangle. */
export function distancePointToRect(
  px: number,
  py: number,
  rect: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
): number {
  const closestX = clamp(px, rect.x, rect.x + rect.width);
  const closestY = clamp(py, rect.y, rect.y + rect.height);
  return Math.hypot(px - closestX, py - closestY);
}

/**
 * Resolves overlap between a circle (player) and a solid AABB obstacle.
 * Handles both standard edge/corner contacts and deep interior fallback without NaN.
 */
export function resolveCircleVsRect(
  pos: { x: number; y: number },
  radius: number,
  rect: RectObstacle,
): void {
  const closestX = clamp(pos.x, rect.x, rect.x + rect.width);
  const closestY = clamp(pos.y, rect.y, rect.y + rect.height);
  const dx = pos.x - closestX;
  const dy = pos.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= radius * radius) {
    return;
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pos.x += (dx / dist) * overlap;
    pos.y += (dy / dist) * overlap;
    return;
  }

  // Fallback when circle center is strictly inside the rectangle:
  // push along the minimum penetration axis.
  const penLeft = Math.abs(pos.x - rect.x);
  const penRight = Math.abs(rect.x + rect.width - pos.x);
  const penTop = Math.abs(pos.y - rect.y);
  const penBottom = Math.abs(rect.y + rect.height - pos.y);
  const minPen = Math.min(penLeft, penRight, penTop, penBottom);

  if (minPen === penLeft) {
    pos.x = rect.x - radius;
  } else if (minPen === penRight) {
    pos.x = rect.x + rect.width + radius;
  } else if (minPen === penTop) {
    pos.y = rect.y - radius;
  } else {
    pos.y = rect.y + rect.height + radius;
  }
}

/**
 * Handles top-down movement (WASD+Mouse & reserved Mouse-Only),
 * sub-stepped anti-tunneling wall/obstacle collision, aim-cone angle calculation,
 * and nearby interactable hotspot detection.
 */
export class MovementSystem implements IGameSystem {
  readonly name = 'MovementSystem';

  private readonly player: PlayerSpatialState = {
    x: 640,
    y: 420,
    vx: 0,
    vy: 0,
    radius: PLAYER_BASE_STATS.radius,
    aimAngleRad: -Math.PI / 2,
    isMoving: false,
    mouseWorldX: 640,
    mouseWorldY: 320,
  };

  private nearbyInteractable: InteractableZone | null = null;
  private gpAimHoldTimerSec = 0;

  init(_eventBus: EventBus): void {
    // MovementSystem is ticked explicitly with active scene layout & camera.
  }

  update(_dtSec: number): void {
    // Handled via stepMovement() when in playable scenes (kitchen / dungeon).
  }

  resetRun(): void {
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.isMoving = false;
    this.nearbyInteractable = null;
    this.gpAimHoldTimerSec = 0;
  }

  dispose(): void {
    this.resetRun();
  }

  getPlayerState(): Readonly<PlayerSpatialState> {
    return this.player;
  }

  setAimAngleRad(angleRad: number): void {
    if (!Number.isFinite(angleRad)) return;
    this.player.aimAngleRad = angleRad;
  }

  getNearbyInteractable(): InteractableZone | null {
    return this.nearbyInteractable;
  }

  placeAtSpawn(layout: SceneLayout, override?: { readonly x: number; readonly y: number }): void {
    const x = override?.x ?? layout.spawnX;
    const y = override?.y ?? layout.spawnY;
    this.player.x = x;
    this.player.y = y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.isMoving = false;
    this.player.aimAngleRad = -Math.PI / 2;
    this.player.mouseWorldX = x;
    this.player.mouseWorldY = y - 120;
    this.clampAndResolve(layout);
    this.nearbyInteractable = this.findNearestInteractable(layout);
  }

  /** Places the player at a specific interior coordinate (e.g., arriving through a room doorway). */
  placeAtPoint(x: number, y: number, layout: SceneLayout): void {
    this.player.x = x;
    this.player.y = y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.isMoving = false;
    this.clampAndResolve(layout);
    this.nearbyInteractable = this.findNearestInteractable(layout);
  }

  /** Applies an external environmental push (e.g. Sewer Stream current) with wall/obstacle clamping. */
  applyExternalPush(dx: number, dy: number, layout: SceneLayout): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.player.x += dx;
    this.player.y += dy;
    this.clampAndResolve(layout);
  }

  stepMovement(options: {
    dtSec: number;
    layout: SceneLayout;
    input: InputManager;
    camera: Camera;
    controlMode: ControlMode;
    moveSpeedMult: number;
    overrideMoveAxis?: { readonly x: number; readonly y: number } | null;
  }): void {
    const { dtSec, layout, input, camera, controlMode, moveSpeedMult, overrideMoveAxis } = options;
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const safeSpeedMult = Number.isFinite(moveSpeedMult) && moveSpeedMult > 0 ? moveSpeedMult : 1;
    const effectiveSpeed = PLAYER_BASE_STATS.moveSpeed * safeSpeedMult;

    const mouseCanvas = input.getMouseCanvasPos();
    const mouseWorld = camera.screenToWorld(mouseCanvas.x, mouseCanvas.y);
    this.player.mouseWorldX = mouseWorld.x;
    this.player.mouseWorldY = mouseWorld.y;

    let moveX = 0;
    let moveY = 0;

    if (overrideMoveAxis) {
      moveX = overrideMoveAxis.x * effectiveSpeed;
      moveY = overrideMoveAxis.y * effectiveSpeed;
    } else if (controlMode === 'wasd_mouse' || controlMode === 'keyboard_only') {
      const axis = input.getKeyboardMoveAxis();
      moveX = axis.x * effectiveSpeed;
      moveY = axis.y * effectiveSpeed;
    } else if (input.hasMouseMoved()) {
      const toMouseX = mouseWorld.x - this.player.x;
      const toMouseY = mouseWorld.y - this.player.y;
      const dist = Math.hypot(toMouseX, toMouseY);
      if (dist > MOUSE_FOLLOW_DEADZONE_PX && safeDt > 0) {
        const cappedSpeed = Math.min(effectiveSpeed, dist / safeDt);
        moveX = (toMouseX / dist) * cappedSpeed;
        moveY = (toMouseY / dist) * cappedSpeed;
      }
    }

    this.player.vx = Number.isFinite(moveX) ? moveX : 0;
    this.player.vy = Number.isFinite(moveY) ? moveY : 0;
    this.player.isMoving = Math.abs(this.player.vx) > 0.5 || Math.abs(this.player.vy) > 0.5;

    // Sub-stepped integration prevents wall/obstacle tunneling at extreme speeds or 4x timeScale.
    const totalDx = this.player.vx * safeDt;
    const totalDy = this.player.vy * safeDt;
    const totalDist = Math.hypot(totalDx, totalDy);

    if (totalDist > 0) {
      const maxStepDist = Math.max(4, this.player.radius * 0.5);
      const substeps = Math.min(
        MAX_COLLISION_SUBSTEPS,
        Math.max(1, Math.ceil(totalDist / maxStepDist)),
      );
      const stepDx = totalDx / substeps;
      const stepDy = totalDy / substeps;

      for (let i = 0; i < substeps; i += 1) {
        this.player.x += stepDx;
        this.player.y += stepDy;
        this.clampAndResolve(layout);
      }
    } else {
      this.clampAndResolve(layout);
    }

    // Recompute aim cone angle: Gamepad Right Stick overrides smoothly when active
    // (with a brief 0.35s hold window on release), gamepad/keyboard_only follows movement facing
    // instead of snapping back to a stationary mouse cursor, and mouse modes track cursor position.
    const gpAim = input.getGamepadAimAxis();
    const hasGpAim = Math.hypot(gpAim.x, gpAim.y) > 0.2;
    if (hasGpAim) {
      this.gpAimHoldTimerSec = 0.35;
      this.player.aimAngleRad = Math.atan2(gpAim.y, gpAim.x);
      this.player.mouseWorldX = this.player.x + Math.cos(this.player.aimAngleRad) * 110;
      this.player.mouseWorldY = this.player.y + Math.sin(this.player.aimAngleRad) * 110;
    } else if (
      controlMode === 'keyboard_only' ||
      input.getLastInputKind() === 'gamepad' ||
      (input.isGamepadConnected() && !input.hasMouseMoved()) ||
      input.getLastInputKind() === 'touch' ||
      (input.isTouchDevice() && !input.hasMouseMoved())
    ) {
      if (this.gpAimHoldTimerSec > 0) {
        this.gpAimHoldTimerSec = Math.max(0, this.gpAimHoldTimerSec - safeDt);
      }
      if (this.player.isMoving && this.gpAimHoldTimerSec <= 0) {
        this.player.aimAngleRad = Math.atan2(this.player.vy, this.player.vx);
      }
      this.player.mouseWorldX = this.player.x + Math.cos(this.player.aimAngleRad) * 110;
      this.player.mouseWorldY = this.player.y + Math.sin(this.player.aimAngleRad) * 110;
    } else {
      this.gpAimHoldTimerSec = 0;
      const aimDx = this.player.mouseWorldX - this.player.x;
      const aimDy = this.player.mouseWorldY - this.player.y;
      if (Math.hypot(aimDx, aimDy) > 1e-3) {
        this.player.aimAngleRad = Math.atan2(aimDy, aimDx);
      }
    }

    this.nearbyInteractable = this.findNearestInteractable(layout);
  }

  /** Checks whether a world-space click lands inside an interactable zone (with generous padding). */
  findClickedInteractable(
    worldX: number,
    worldY: number,
    layout: SceneLayout,
  ): InteractableZone | null {
    for (const zone of layout.interactables) {
      if (zone.interactive === false) continue;
      if (distancePointToRect(worldX, worldY, zone) <= 18) {
        return zone;
      }
      // Also allow clicking the in-canvas Rush hearth pill rendered below the cauldron nameplate
      if (
        zone.kind === 'cauldron' &&
        worldX >= zone.x - 10 &&
        worldX <= zone.x + zone.width + 10 &&
        worldY >= zone.y + zone.height &&
        worldY <= zone.y + zone.height + 46
      ) {
        return zone;
      }
    }
    return null;
  }

  private clampAndResolve(layout: SceneLayout): void {
    const r = this.player.radius;
    const minX = Math.max(
      layout.wallThickness + r,
      layout.walkableMinX !== undefined ? layout.walkableMinX + r : layout.wallThickness + r,
    );
    const maxX = Math.max(
      minX,
      Math.min(
        layout.width - layout.wallThickness - r,
        layout.walkableMaxX !== undefined
          ? layout.walkableMaxX - r
          : layout.width - layout.wallThickness - r,
      ),
    );
    const minY = Math.max(
      layout.wallThickness + r,
      layout.walkableMinY !== undefined
        ? layout.sceneId === 'dungeon'
          ? layout.walkableMinY + r
          : layout.walkableMinY
        : layout.wallThickness + r,
    );
    const maxY = Math.max(
      minY,
      Math.min(
        layout.height - layout.wallThickness - r,
        layout.walkableMaxY !== undefined
          ? layout.sceneId === 'dungeon'
            ? layout.walkableMaxY - r
            : layout.walkableMaxY
          : layout.height - layout.wallThickness - r,
      ),
    );

    // Two relaxation passes keep corners & adjacent obstacles cleanly resolved.
    for (let iter = 0; iter < 2; iter += 1) {
      for (const obstacle of layout.obstacles) {
        if (!obstacle.solid) continue;
        resolveCircleVsRect(this.player, r, obstacle);
      }
      this.player.x = clamp(this.player.x, minX, maxX);
      this.player.y = clamp(this.player.y, minY, maxY);
    }
  }

  private findNearestInteractable(layout: SceneLayout): InteractableZone | null {
    let best: InteractableZone | null = null;
    let bestDist = Infinity;

    for (const zone of layout.interactables) {
      if (zone.interactive === false) continue;
      const dist = distancePointToRect(this.player.x, this.player.y, zone);
      if (dist <= zone.interactRadius && dist < bestDist) {
        best = zone;
        bestDist = dist;
      }
    }
    return best;
  }
}
