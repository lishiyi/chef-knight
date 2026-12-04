import { CORE_SPRITES } from '@/data';
import type { ActiveTrapEntity } from '@/game/core/DungeonEntities';
import type { AssetManager } from './AssetManager';

export interface TrapRenderHelpers {
  readonly assets: AssetManager;
  readonly getGlowSprite: (rgb: string) => HTMLCanvasElement | null;
}

/** Ground-pass dungeon environmental hazard rendering (drawn beneath entities). */
export function drawDungeonTraps(
  ctx: CanvasRenderingContext2D,
  traps: readonly ActiveTrapEntity[],
  elapsedSec: number,
  helpers: TrapRenderHelpers,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 12);
  for (const trap of traps) {
    if (trap.mechanic === 'sewer_stream') {
      drawSewerStreamTrap(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'falling_rock') {
      drawFallingRockTrap(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'lava_geyser') {
      drawLavaGeyserGround(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'ice_spike_zone') {
      drawIceSpikeGround(ctx, trap, elapsedSec, pulse, helpers);
    }
  }
}

/** Foreground pass drawn ABOVE player skills, lightning, and enemies so falling/erupting hazards always read clearly. */
export function drawDungeonOverheadTraps(
  ctx: CanvasRenderingContext2D,
  traps: readonly ActiveTrapEntity[],
  elapsedSec: number,
  helpers: TrapRenderHelpers,
): void {
  if (traps.length === 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 16);
  for (const trap of traps) {
    if (trap.phase === 'cooldown') continue;
    if (trap.mechanic === 'falling_rock') {
      drawFallingRockTrapOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'lava_geyser') {
      drawLavaGeyserOverhead(ctx, trap, elapsedSec, pulse, helpers);
    } else if (trap.mechanic === 'ice_spike_zone') {
      drawIceSpikeOverhead(ctx, trap, elapsedSec, pulse, helpers);
    }
  }
}

/** Biome 2: Hand-painted mossy cast-iron sewer sluice pipe spraying a jade-seafoam rushing torrent. */
function drawSewerStreamTrap(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const angle = Math.atan2(trap.dirY, trap.dirX);
  const halfW = trap.halfWidth;
  const len = trap.length;
  const pipeImg = helpers.assets.getReady(CORE_SPRITES.trapSewerPipe);
  const waveImg = helpers.assets.getReady(CORE_SPRITES.trapSewerWave);

  ctx.save();
  ctx.translate(trap.x, trap.y);
  ctx.rotate(angle);

  // 1) Diegetic jade-seafoam ripple telegraph (matching floor_seafood.webp mossy emerald water)
  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );

    // Soft feathered translucent jade-aqua mist lane
    const laneGrad = ctx.createLinearGradient(0, -halfW, 0, halfW);
    const baseAlpha = 0.1 + progress * 0.16 + pulse * 0.04;
    laneGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
    laneGrad.addColorStop(0.18, `rgba(20, 184, 166, ${(baseAlpha * 0.85).toFixed(3)})`);
    laneGrad.addColorStop(0.5, `rgba(94, 234, 212, ${(baseAlpha * 1.15).toFixed(3)})`);
    laneGrad.addColorStop(0.82, `rgba(20, 184, 166, ${(baseAlpha * 0.85).toFixed(3)})`);
    laneGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = laneGrad;
    ctx.fillRect(10, -halfW, Math.max(0, len - 10), halfW * 2);

    // Faint hand-painted wave ghost preview fading in as pressure builds
    if (waveImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(12, -halfW * 0.92, Math.max(0, len - 12), halfW * 1.84);
      ctx.clip();
      ctx.globalAlpha = 0.12 + progress * 0.22;
      const tileH = halfW * 1.95;
      const tileW = Math.round(tileH * (512 / 195));
      const scroll = (elapsedSec * (170 + progress * 140)) % tileW;
      for (let tx = -tileW + scroll; tx < len + tileW; tx += tileW) {
        ctx.drawImage(waveImg, tx, -tileH / 2, tileW, tileH);
      }
      ctx.restore();
    }

    // Gliding seafoam wave-crest chevrons indicating exact rush direction
    const spacing = 88;
    const scroll = (elapsedSec * (160 + progress * 130)) % spacing;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let wx = scroll; wx < len - 18; wx += spacing) {
      const edgeFade = Math.min(1, wx / 70, (len - wx) / 90);
      ctx.strokeStyle = `rgba(204, 251, 241, ${((0.3 + progress * 0.44) * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(wx - 12, -halfW * 0.56);
      ctx.quadraticCurveTo(wx + 13, 0, wx - 12, halfW * 0.56);
      ctx.stroke();
    }

    // Building seafoam pressure surge right at the cast-iron spout mouth
    const surgeLen = 28 + progress * 56;
    const mouthGrad = ctx.createRadialGradient(22, 0, 4, 22 + surgeLen * 0.4, 0, surgeLen);
    mouthGrad.addColorStop(0, `rgba(240, 253, 250, ${(0.68 + progress * 0.28).toFixed(2)})`);
    mouthGrad.addColorStop(0.5, `rgba(45, 212, 191, ${(0.45 + progress * 0.25).toFixed(2)})`);
    mouthGrad.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = mouthGrad;
    ctx.beginPath();
    ctx.ellipse(22 + surgeLen * 0.35, 0, surgeLen * 0.72, halfW * (0.48 + progress * 0.42), 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (trap.phase === 'active') {
    // Active rushing sewer torrent: soft emerald bed + scrolling hand-painted trap_sewer_wave.webp!
    const grad = ctx.createLinearGradient(0, -halfW, 0, halfW);
    grad.addColorStop(0, 'rgba(13, 148, 136, 0.25)');
    grad.addColorStop(0.18, 'rgba(15, 118, 110, 0.78)');
    grad.addColorStop(0.5, 'rgba(45, 212, 191, 0.88)');
    grad.addColorStop(0.82, 'rgba(15, 118, 110, 0.78)');
    grad.addColorStop(1, 'rgba(13, 148, 136, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(10, -halfW * 0.92, Math.max(0, len - 10), halfW * 1.84);

    if (waveImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(12, -halfW * 1.12, Math.max(0, len - 12), halfW * 2.24);
      ctx.clip();
      const tileH = halfW * 2.18;
      const tileW = Math.round(tileH * (512 / 195));
      const scroll = (elapsedSec * 460) % tileW;
      ctx.globalAlpha = 0.96;
      for (let tx = -tileW + scroll; tx < len + tileW; tx += tileW) {
        ctx.drawImage(waveImg, tx, -tileH / 2, tileW, tileH);
      }
      ctx.restore();
    } else {
      // Fallback seafoam streaks while WebP finishes loading
      ctx.strokeStyle = 'rgba(240, 253, 250, 0.85)';
      ctx.lineCap = 'round';
      for (let lane = -2; lane <= 2; lane += 1) {
        const ly = (lane / 2.6) * (halfW - 8);
        const offset = ((elapsedSec * 420 + (lane + 3) * 95) % 140) - 70;
        ctx.lineWidth = lane === 0 ? 4 : 2.5;
        for (let sx = offset; sx < len; sx += 140) {
          const x0 = Math.max(12, sx);
          const x1 = Math.min(len - 4, sx + 52);
          if (x1 <= x0) continue;
          ctx.beginPath();
          ctx.moveTo(x0, ly + Math.sin(elapsedSec * 9 + sx * 0.04) * 3);
          ctx.lineTo(x1, ly + Math.cos(elapsedSec * 9 + sx * 0.04) * 3);
          ctx.stroke();
        }
      }
    }

    // Energetic foam burst right at the pipe spout & far splash droplets
    ctx.fillStyle = 'rgba(240, 253, 250, 0.86)';
    for (let d = 0; d < 6; d += 1) {
      const dt = (elapsedSec * 4.8 + d * 0.17) % 1;
      const dx = 18 + dt * 52;
      const dy = Math.sin(d * 2.1 + elapsedSec * 12) * halfW * 0.68;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.6 + (1 - dt) * 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2) Hand-painted mossy cast-iron sewer sluice pipe mounted on the arena wall
  if (pipeImg) {
    ctx.save();
    // Keep the top bronze turn-valve upright when spraying leftward (angle ≈ ±π)
    if (Math.cos(angle) < -0.25) {
      ctx.scale(1, -1);
    }
    const drawH = Math.max(58, halfW * 1.95);
    const drawW = Math.round(drawH * (256 / 173));
    const jitter = trap.phase === 'active' ? Math.sin(elapsedSec * 44) * 1.4 : 0;

    // Subtle glowing aqua pressure halo over the pipe spout during telegraph/active
    if (trap.phase === 'telegraph' || trap.phase === 'active') {
      const glow = helpers.getGlowSprite('45,212,191');
      if (glow) {
        ctx.save();
        ctx.globalAlpha = trap.phase === 'active' ? 0.55 : 0.25 + pulse * 0.25;
        ctx.drawImage(glow, -8, -drawH * 0.52, drawH * 1.04, drawH * 1.04);
        ctx.restore();
      }
    }

    ctx.drawImage(
      pipeImg,
      -drawW * 0.68 + jitter,
      -drawH * 0.54,
      drawW,
      drawH,
    );
    ctx.restore();
  } else {
    // Lightweight fallback while WebP finishes loading
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#1b1416';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-22, -halfW * 0.78, 30, halfW * 1.56, 7);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Biome 4 Ground Pass: hand-painted crimson-gold rune impact decal + radial fill & growing drop shadow. */
function drawFallingRockTrap(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;

  ctx.save();
  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );
    const r = trap.radius;

    // Soft feathered crimson danger wash (zero harsh solid vector borders!)
    const fillGrad = ctx.createRadialGradient(trap.x, trap.y, r * 0.1, trap.x, trap.y, r);
    fillGrad.addColorStop(0, `rgba(225, 29, 72, ${(0.16 + progress * 0.34).toFixed(3)})`);
    fillGrad.addColorStop(0.75, `rgba(159, 18, 57, ${(0.22 + progress * 0.28 + pulse * 0.06).toFixed(3)})`);
    fillGrad.addColorStop(1, 'rgba(159, 18, 57, 0.04)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Expanding inner charge core fills toward the rune perimeter as impact nears
    const chargeR = Math.max(6, r * (0.16 + progress * 0.78));
    const coreGrad = ctx.createRadialGradient(trap.x, trap.y, 2, trap.x, trap.y, chargeR);
    coreGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.16 + progress * 0.34).toFixed(3)})`);
    coreGrad.addColorStop(0.78, `rgba(244, 63, 94, ${(0.22 + progress * 0.32).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, chargeR, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.fill();

    const warnGlow = helpers.getGlowSprite('244,63,94');
    if (warnGlow) {
      ctx.save();
      ctx.globalAlpha = 0.36 + progress * 0.36;
      ctx.drawImage(warnGlow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    // Hand-painted crimson-gold rune decal (rotates smoothly, intensifies right before impact)
    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    if (runeImg) {
      const sz = r * (2.22 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(elapsedSec * (0.9 + progress * 1.4));
      ctx.globalAlpha = Math.min(1, 0.72 + progress * 0.28);
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = progress > 0.72 ? '#fef08a' : '#fb7185';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Growing dark boulder shadow directly beneath the falling rock
    ctx.beginPath();
    ctx.ellipse(
      trap.x,
      trap.y + 6,
      r * (0.24 + progress * 0.64),
      r * (0.16 + progress * 0.42),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = `rgba(14, 6, 14, ${(0.36 + progress * 0.44).toFixed(2)})`;
    ctx.fill();
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    ctx.globalAlpha = fade * 0.72;
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 5, trap.radius * 0.92, trap.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 10, 24, 0.58)';
    ctx.fill();
  }
  ctx.restore();
}

function drawFallingRockTrapOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );

    const beamH = 320;
    const beamW = r * (0.52 + progress * 0.34);
    const beamGrad = ctx.createLinearGradient(trap.x, trap.y - beamH, trap.x, trap.y);
    beamGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
    beamGrad.addColorStop(0.55, `rgba(244, 63, 94, ${(0.12 + progress * 0.16).toFixed(3)})`);
    beamGrad.addColorStop(1, `rgba(254, 240, 138, ${(0.22 + progress * 0.22).toFixed(3)})`);
    ctx.fillStyle = beamGrad;
    ctx.fillRect(trap.x - beamW, trap.y - beamH, beamW * 2, beamH);

    for (let k = 0; k < 5; k += 1) {
      const pt = (elapsedSec * 2.8 + k * 0.2) % 1;
      const px = trap.x + Math.sin(k * 2.3 + trap.x) * r * 0.58;
      const py = trap.y - (1 - pt) * 180;
      ctx.strokeStyle = k % 2 === 0 ? 'rgba(254, 240, 138, 0.88)' : 'rgba(249, 168, 212, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px, py - 10);
      ctx.lineTo(px, py);
      ctx.stroke();
    }

    if (progress < 0.86) {
      const badgeY = trap.y - 22 - pulse * 5;
      const badgeScale = 0.92 + progress * 0.26 + pulse * 0.08;
      ctx.save();
      ctx.translate(trap.x, badgeY);
      ctx.scale(badgeScale, badgeScale);

      ctx.beginPath();
      ctx.moveTo(-7, 13);
      ctx.lineTo(7, 13);
      ctx.lineTo(0, 21);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2.4;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = progress > 0.65 ? '#e11d48' : '#be123c';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    }

    if (progress > 0.42) {
      const dropT = (progress - 0.42) / 0.58;
      const dropHeight = (1 - dropT * dropT) * 360;
      const rockY = trap.y - dropHeight;
      const spin = (1 - dropT) * 0.9 + Math.sin(trap.x) * 0.4;
      const boulderSize = r * (1.72 + dropT * 0.22);

      ctx.save();
      ctx.globalAlpha = Math.min(0.85, dropT * 0.95);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      for (let s = -1; s <= 1; s += 1) {
        const lx = trap.x + s * (r * 0.48);
        const ly = rockY - boulderSize * 0.25 - Math.abs(s) * 12;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - (34 + dropT * 38));
        ctx.stroke();
      }
      ctx.restore();

      drawCavernBoulderSprite(
        ctx,
        trap.x,
        rockY,
        boulderSize,
        spin,
        Math.min(1, 0.55 + dropT * 0.45),
        helpers,
      );
    }
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    const t = 1 - fade;
    const shockR = r * (0.72 + t * 0.68);

    ctx.beginPath();
    ctx.arc(trap.x, trap.y, shockR, 0, Math.PI * 2);
    ctx.strokeStyle = '#ec4899';
    ctx.globalAlpha = fade * 0.95;
    ctx.lineWidth = 7 * fade + 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(trap.x, trap.y, shockR * 0.82, 0, Math.PI * 2);
    ctx.strokeStyle = '#fef9c3';
    ctx.globalAlpha = fade * 0.85;
    ctx.lineWidth = 3.5 * fade + 1;
    ctx.stroke();

    const shakeX = Math.sin(elapsedSec * 60) * 3.2 * fade;
    const boulderSize = r * (1.88 * (0.78 + fade * 0.22));
    drawCavernBoulderSprite(
      ctx,
      trap.x + shakeX,
      trap.y - 4 * fade,
      boulderSize,
      Math.sin(trap.x) * 0.3,
      fade,
      helpers,
    );

    for (let i = 0; i < 6; i += 1) {
      const ang = (i * Math.PI) / 3 + (trap.x % 1);
      const dist = r * (0.28 + t * 1.18);
      const fx = trap.x + Math.cos(ang) * dist;
      const fy = trap.y + Math.sin(ang) * dist * 0.72 - Math.sin(t * Math.PI) * 28;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(ang + t * 4.5);
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 2);
      ctx.lineTo(-1, 7);
      ctx.lineTo(-6, -1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#f472b6' : '#581c4f';
      ctx.strokeStyle = '#1b1416';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawCavernBoulderSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotationRad: number,
  alpha: number,
  helpers: TrapRenderHelpers,
): void {
  const img = helpers.assets.getReady(CORE_SPRITES.trapCandyBoulder);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.globalAlpha = alpha;

  const halo = helpers.getGlowSprite('244,114,182');
  if (halo) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.45;
    ctx.drawImage(halo, -size * 0.72, -size * 0.72, size * 1.44, size * 1.44);
    ctx.restore();
  }

  if (img) {
    ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
  } else {
    const r = size * 0.42;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.2);
    ctx.lineTo(-r * 0.45, -r * 0.82);
    ctx.lineTo(r * 0.35, -r * 0.78);
    ctx.lineTo(r * 0.88, -r * 0.15);
    ctx.lineTo(r * 0.68, r * 0.68);
    ctx.lineTo(-r * 0.15, r * 0.84);
    ctx.lineTo(-r * 0.78, r * 0.55);
    ctx.closePath();
    ctx.fillStyle = '#581c4f';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1b1416';
    ctx.stroke();
  }
  ctx.restore();
}

/** Biome 5 Ground Pass: hand-painted molten-gold rune vent decal + expanding magma core. */
function drawLavaGeyserGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );

    // Feathered molten ground heat wash
    const heatGrad = ctx.createRadialGradient(trap.x, trap.y, r * 0.08, trap.x, trap.y, r);
    heatGrad.addColorStop(0, `rgba(250, 204, 21, ${(0.2 + progress * 0.34).toFixed(3)})`);
    heatGrad.addColorStop(0.65, `rgba(234, 88, 12, ${(0.24 + progress * 0.3 + pulse * 0.06).toFixed(3)})`);
    heatGrad.addColorStop(1, 'rgba(180, 42, 12, 0.04)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
    ctx.fillStyle = heatGrad;
    ctx.fill();

    // Expanding bubbling magma core showing exact eruption timing
    const chargeR = Math.max(6, r * (0.18 + progress * 0.78));
    const coreGrad = ctx.createRadialGradient(trap.x, trap.y, 2, trap.x, trap.y, chargeR);
    coreGrad.addColorStop(0, `rgba(254, 249, 195, ${(0.28 + progress * 0.48).toFixed(3)})`);
    coreGrad.addColorStop(0.7, `rgba(249, 115, 22, ${(0.24 + progress * 0.34).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, chargeR, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.fill();

    const glow = helpers.getGlowSprite('250,204,21');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.34 + progress * 0.4;
      ctx.drawImage(glow, trap.x - r * 1.2, trap.y - r * 1.2, r * 2.4, r * 2.4);
      ctx.restore();
    }

    // Hand-painted fiery danger rune decal (replaces plain solid outline)
    const runeImg = helpers.assets.getReady(CORE_SPRITES.telegraphDangerRune);
    if (runeImg) {
      const sz = r * (2.24 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(-elapsedSec * (0.85 + progress * 1.3));
      ctx.globalAlpha = Math.min(1, 0.76 + progress * 0.24);
      ctx.drawImage(runeImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    const glow = helpers.getGlowSprite('249,115,22');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.65 * Math.min(1, fade * 1.4);
      ctx.drawImage(glow, trap.x - r * 1.4, trap.y - r * 1.4, r * 2.8, r * 2.8);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 4, r * 0.96, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(234, 88, 12, ${(0.58 * Math.min(1, fade * 1.4)).toFixed(2)})`;
    ctx.fill();
  }

  ctx.restore();
}

/** Biome 5 Overhead Pass: telegraph "!" badge + erupting Lava Geyser sprite column. */
function drawLavaGeyserOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );
    // Rising steam/ember wisps
    for (let k = 0; k < 4; k += 1) {
      const pt = (elapsedSec * 3.1 + k * 0.25) % 1;
      const px = trap.x + Math.sin(k * 2.1 + trap.x) * r * 0.48;
      const py = trap.y - pt * (45 + progress * 48);
      ctx.fillStyle = `rgba(254, 240, 138, ${((1 - pt) * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 3 + (1 - pt) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const badgeY = trap.y - 20 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#ea580c' : '#9a3412';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    const eruptAlpha = Math.min(1, fade * 2.2);
    const img = helpers.assets.getReady(CORE_SPRITES.trapLavaGeyser);
    const w = r * 2.15;
    const h = r * (2.2 + 0.14 * Math.sin(elapsedSec * 32));
    ctx.globalAlpha = eruptAlpha;
    if (img) {
      ctx.drawImage(img, trap.x - w / 2, trap.y - h * 0.78, w, h);
    } else {
      const grad = ctx.createLinearGradient(trap.x, trap.y - h * 0.7, trap.x, trap.y + r * 0.3);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1, '#dc2626');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(trap.x, trap.y - h * 0.25, r * 0.72, h * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Biome 6 Ground Pass: hand-painted crystalline frost rune WebP decal + expanding ice surge core. */
function drawIceSpikeGround(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  if (trap.phase === 'cooldown') return;
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );

    // Feathered glacial frost mist wash
    const frostGrad = ctx.createRadialGradient(trap.x, trap.y, r * 0.1, trap.x, trap.y, r);
    frostGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.2 + progress * 0.32).toFixed(3)})`);
    frostGrad.addColorStop(0.68, `rgba(14, 116, 144, ${(0.24 + progress * 0.28 + pulse * 0.06).toFixed(3)})`);
    frostGrad.addColorStop(1, 'rgba(14, 116, 144, 0.04)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
    ctx.fillStyle = frostGrad;
    ctx.fill();

    // Expanding crystalline frost core fills out toward the snowflake ring
    const chargeR = Math.max(6, r * (0.16 + progress * 0.78));
    const coreGrad = ctx.createRadialGradient(trap.x, trap.y, 2, trap.x, trap.y, chargeR);
    coreGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.28 + progress * 0.46).toFixed(3)})`);
    coreGrad.addColorStop(0.75, `rgba(56, 189, 248, ${(0.24 + progress * 0.32).toFixed(3)})`);
    coreGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, chargeR, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.fill();

    const glow = helpers.getGlowSprite('186,230,253');
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.34 + progress * 0.38;
      ctx.drawImage(glow, trap.x - r * 1.18, trap.y - r * 1.18, r * 2.36, r * 2.36);
      ctx.restore();
    }

    // Hand-painted frost snowflake rune decal (replaces plain solid outline + vector hexagon)
    const frostRuneImg = helpers.assets.getReady(CORE_SPRITES.telegraphFrostRune);
    if (frostRuneImg) {
      const sz = r * (2.24 + pulse * 0.06);
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.rotate(elapsedSec * (0.8 + progress * 1.2));
      ctx.globalAlpha = Math.min(1, 0.76 + progress * 0.24);
      ctx.drawImage(frostRuneImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    ctx.globalAlpha = Math.min(1, fade * 1.5);
    ctx.beginPath();
    ctx.ellipse(trap.x, trap.y + 4, r * 0.94, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fill();
  }

  ctx.restore();
}

/** Biome 6 Overhead Pass: frost warning badge + bursting crystalline Ice Spike sprite. */
function drawIceSpikeOverhead(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrapEntity,
  elapsedSec: number,
  pulse: number,
  helpers: TrapRenderHelpers,
): void {
  const r = trap.radius;
  ctx.save();

  if (trap.phase === 'telegraph') {
    const progress =
      1 -
      Math.max(
        0,
        Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.telegraphSec)),
      );
    const badgeY = trap.y - 20 - pulse * 4;
    ctx.save();
    ctx.translate(trap.x, badgeY);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = progress > 0.68 ? '#0284c7' : '#0369a1';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  } else {
    const fade = Math.max(
      0,
      Math.min(1, trap.phaseTimerSec / Math.max(0.1, trap.activeSec)),
    );
    const t = 1 - fade;
    const popScale = Math.min(1, 0.45 + t * 5.2);
    const alpha = Math.min(1, fade * 2.4);
    const img = helpers.assets.getReady(CORE_SPRITES.trapIceSpike);
    const w = r * 2.08;
    const h = r * 2.08 * popScale;
    ctx.globalAlpha = alpha;
    if (img) {
      ctx.drawImage(img, trap.x - w / 2, trap.y - h * 0.78, w, h);
    } else {
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(trap.x, trap.y - h * 0.75);
      ctx.lineTo(trap.x + r * 0.65, trap.y + r * 0.25);
      ctx.lineTo(trap.x - r * 0.65, trap.y + r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Crisp icy shatter glints
    for (let i = 0; i < 4; i += 1) {
      const ang = (i * Math.PI) / 2 + elapsedSec * 1.4;
      const dist = r * (0.35 + t * 0.85);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.beginPath();
      ctx.arc(
        trap.x + Math.cos(ang) * dist,
        trap.y - 12 + Math.sin(ang) * dist * 0.55,
        2.8,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}
