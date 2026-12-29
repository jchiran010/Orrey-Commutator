import {
  DEFAULT_BEAM_CONFIG,
  computeBeamGeometry,
  type TiltingBeamState,
} from '../core/beam';
import type { CrystalPayloadState } from '../core/crystal';
import { detentToRadians } from '../core/math';
import {
  SIGNAL_NEG,
  SIGNAL_POS,
  SIGNAL_SHORT,
  type CircuitEval,
  type GameState,
  type LevelDef,
  type SignalMask,
} from '../core/types';
import { getClutchPosition, getCommutatorPosition, type BoardGeometry } from './geometry';
import { traceRoundRect } from './compat';
import { THEME } from './theme';

export function signalColors(sig: SignalMask): { core: string; glow: string } {
  if (sig === SIGNAL_SHORT) return { core: THEME.shortCore, glow: THEME.shortGlow };
  if (sig === SIGNAL_NEG) return { core: THEME.negCore, glow: THEME.negGlow };
  return { core: THEME.posCore, glow: THEME.posGlow };
}

/** Draw jagged unstable electric arc between two points for short circuits. */
export function drawElectricArc(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  time: number,
  seedOffset = 0
): void {
  const segs = 7;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = Math.sin(time * 42 + i * 7.3 + seedOffset) * Math.min(9, len * 0.14);
    ctx.lineTo(x0 + dx * t + nx * jitter, y0 + dy * t + ny * jitter);
  }
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = THEME.shortGlow;
  ctx.shadowColor = THEME.shortGlow;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = THEME.shortCore;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/** Draw animated game objects on each ring: Sun/Moon Receptors, Leyden Capacitors, Relay Pins. */
export function drawRingNodes(
  ctx: CanvasRenderingContext2D,
  ring: LevelDef['rings'][number],
  layout: BoardGeometry['rings'][number],
  geom: BoardGeometry,
  dispAngle: number,
  state: GameState,
  circuit: CircuitEval,
  time: number,
  reducedMotion: boolean
): void {
  const { cx, cy, maxRadius } = geom;
  const nodeR = Math.max(11, Math.min(layout.halfWidth * 0.94, maxRadius * 0.058));
  const t = reducedMotion ? 0 : time;

  for (const node of ring.nodes) {
    const a = -Math.PI / 2 + dispAngle + (node.angle / ring.detents) * Math.PI * 2;
    const nx = cx + Math.cos(a) * layout.radius;
    const ny = cy + Math.sin(a) * layout.radius;
    const sig = circuit.nodeSignals[node.id] ?? 0;

    ctx.save();
    if (node.kind === 'receptor') {
      const target = node.polarity ?? 'pos';
      const status = circuit.receptorStatus[node.id];
      const isPos = target === 'pos';
      const accent = isPos ? THEME.posGlow : THEME.negGlow;
      const core = isPos ? THEME.posCore : THEME.negCore;
      const locked = status === 'locked';
      const wrong = status === 'wrong_polarity';
      const isShort = status === 'short';

      // Rotating brass alignment reticle brackets around every receptor
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(locked ? t * 0.7 : 0);
      const retR = nodeR * (locked ? 1.44 : 1.28);
      ctx.strokeStyle = locked ? core : wrong || isShort ? THEME.shortGlow : 'rgba(230, 200, 133, 0.35)';
      ctx.lineWidth = locked ? 2.1 : 1.3;
      if (locked) {
        ctx.shadowColor = accent;
        ctx.shadowBlur = 14;
      }
      for (let q = 0; q < 4; q++) {
        const qa = (q / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(0, 0, retR, qa - 0.36, qa + 0.36);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      // Orbiting energy pip when cleanly locked
      if (locked && !reducedMotion) {
        const pipA = t * (isPos ? 2.6 : -2.6);
        ctx.beginPath();
        ctx.arc(nx + Math.cos(pipA) * nodeR * 1.44, ny + Math.sin(pipA) * nodeR * 1.44, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = core;
        ctx.fill();
      }

      // Warning ring / crackling arc on polarity mismatch or short
      if (wrong || isShort) {
        const blink = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(time * 12);
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR * 1.56, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 69, 136, ${blink})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        if (isShort && !reducedMotion) {
          const arcAngle = t * 5;
          drawElectricArc(
            ctx,
            nx + Math.cos(arcAngle) * nodeR,
            ny + Math.sin(arcAngle) * nodeR,
            nx - Math.cos(arcAngle) * nodeR,
            ny - Math.sin(arcAngle) * nodeR,
            time,
            node.angle
          );
        }
      }

      // Dual-encoded body: Solid Amber (+) Sun Medallion vs Hollow Cyan (−) Moon Ring
      ctx.beginPath();
      ctx.arc(nx, ny, nodeR, 0, Math.PI * 2);
      if (isPos) {
        if (locked) {
          const g = ctx.createRadialGradient(nx - nodeR * 0.25, ny - nodeR * 0.25, 1, nx, ny, nodeR);
          g.addColorStop(0, '#fff2c2');
          g.addColorStop(0.55, THEME.posGlow);
          g.addColorStop(1, '#b8680a');
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = '#281e10';
        }
        ctx.fill();
        ctx.strokeStyle = locked ? core : accent;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = locked ? 'rgba(23, 201, 230, 0.28)' : '#0f1d28';
        ctx.fill();
        ctx.strokeStyle = locked ? core : accent;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        // Inner secondary glass ring
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = locked ? 'rgba(158, 246, 255, 0.55)' : 'rgba(40, 216, 240, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.fillStyle = isPos && locked ? '#1a1104' : core;
      ctx.font = `900 ${Math.round(nodeR * 1.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPos ? '+' : '−', nx, ny + 0.5);
    } else if (node.kind === 'capacitor') {
      const cap = state.capacitors[node.id] ?? { charge: 0, polarity: null };
      const maxHold = node.maxHold ?? 2;
      const capColor =
        cap.charge > 0
          ? cap.polarity === 'pos'
            ? THEME.posGlow
            : THEME.negGlow
          : sig === SIGNAL_POS
          ? THEME.posGlow
          : sig === SIGNAL_NEG
          ? THEME.negGlow
          : THEME.brassMid;

      const capR = nodeR * 1.12;
      // Octagonal copper-capped Leyden glass chamber
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ka = (k / 8) * Math.PI * 2 + Math.PI / 8;
        const px = nx + Math.cos(ka) * capR;
        const py = ny + Math.sin(ka) * capR;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = cap.charge > 0 ? '#181f2f' : '#121722';
      ctx.fill();
      ctx.strokeStyle = capColor;
      ctx.shadowColor = cap.charge > 0 ? capColor : 'transparent';
      ctx.shadowBlur = cap.charge > 0 ? 14 : 0;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Radial charge fraction arc inside chamber
      if (cap.charge > 0) {
        const frac = cap.charge / maxHold;
        ctx.beginPath();
        ctx.arc(nx, ny, capR * 0.72, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.strokeStyle = cap.polarity === 'pos' ? THEME.posCore : THEME.negCore;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Discrete bottom charge pips
      for (let p = 0; p < maxHold; p++) {
        const offsetX = (p - (maxHold - 1) / 2) * (nodeR * 0.62);
        ctx.beginPath();
        ctx.arc(nx + offsetX, ny + nodeR * 0.28, Math.max(2.6, nodeR * 0.21), 0, Math.PI * 2);
        ctx.fillStyle = p < cap.charge ? capColor : 'rgba(130, 140, 156, 0.30)';
        ctx.fill();
      }

      ctx.fillStyle =
        cap.charge > 0 ? (cap.polarity === 'pos' ? THEME.posCore : THEME.negCore) : THEME.textMuted;
      ctx.font = `800 ${Math.round(nodeR * 0.85)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        cap.charge > 0 ? (cap.polarity === 'pos' ? '+' : '−') : 'C',
        nx,
        ny - nodeR * 0.26
      );
    } else {
      // Relay pin
      ctx.beginPath();
      ctx.arc(nx, ny, nodeR * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = sig !== 0 ? signalColors(sig).core : THEME.brassMid;
      ctx.fill();
      ctx.strokeStyle = THEME.brassLight;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Draw interactive knurled Inverter dials and hinged knife-switch Gate commutators. */
export function drawCommutatorWidgets(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  state: GameState,
  geom: BoardGeometry,
  hoveredControlId: string | null,
  switchAngles: Record<string, number>
): void {
  for (const comm of level.commutators) {
    if (comm.mode === 'hub') continue;
    const pos = getCommutatorPosition(level, geom, comm.id);
    if (!pos) continue;

    const on = state.commutators[comm.id] ?? comm.initialState;
    const hovered = hoveredControlId === `comm:${comm.id}`;
    const r = pos.r * (hovered ? 1.12 : 1.0);
    const dialAngle = switchAngles[comm.id] ?? (on ? Math.PI : 0);

    ctx.save();
    if (comm.mode === 'invert') {
      // Knurled rotating copper commutator dial
      ctx.translate(pos.x, pos.y);
      ctx.save();
      ctx.rotate(dialAngle);

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#1a2434' : '#13161f';
      ctx.fill();

      // Dual-split polarity rim (Amber half + Cyan half)
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.strokeStyle = on ? THEME.negCore : THEME.brassMid;
      ctx.lineWidth = hovered ? 3.5 : 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI / 2, Math.PI * 1.5);
      ctx.strokeStyle = on ? THEME.posGlow : THEME.brassDark;
      ctx.lineWidth = hovered ? 3.5 : 2.6;
      ctx.stroke();
      ctx.restore();

      if (on) {
        ctx.shadowColor = THEME.negGlow;
        ctx.shadowBlur = 12;
      }
      ctx.fillStyle = on ? THEME.negCore : THEME.textMuted;
      ctx.font = `800 ${Math.round(r * 0.96)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⇄', 0, 0.5);
      ctx.shadowBlur = 0;

      ctx.font = `700 ${Math.max(9, Math.round(r * 0.42))}px system-ui, sans-serif`;
      ctx.fillStyle = on ? THEME.negCore : THEME.textPrimary;
      ctx.fillText(on ? 'INV' : 'OFF', 0, r + 11);
    } else {
      // Hinged copper knife-switch Gate bridge
      const bridge = level.bridges.find((b) => b.commutatorId === comm.id);
      const bridgeAngle = detentToRadians(comm.worldAngle ?? bridge?.worldAngle ?? 0, level.detents);
      ctx.translate(pos.x, pos.y);

      // Housing disc
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#122621' : '#141720';
      ctx.fill();
      ctx.strokeStyle = on ? THEME.okGreen : '#7b8294';
      ctx.lineWidth = hovered ? 3 : 2.2;
      if (on) {
        ctx.shadowColor = THEME.okGreen;
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Contact studs + pivoted copper blade
      ctx.save();
      ctx.rotate(bridgeAngle);
      const studSpan = r * 0.58;
      ctx.fillStyle = on ? THEME.okGreen : THEME.brassMid;
      ctx.beginPath();
      ctx.arc(-studSpan, 0, 2.8, 0, Math.PI * 2);
      ctx.arc(studSpan, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Blade hinges open when OFF
      ctx.translate(-studSpan, 0);
      ctx.rotate(dialAngle * -0.45); // 0 = closed, -0.45*PI = lifted open
      ctx.strokeStyle = on ? '#a8ffd4' : '#e6c885';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(studSpan * 2, 0);
      ctx.stroke();
      ctx.restore();

      ctx.font = `700 ${Math.max(9, Math.round(r * 0.42))}px system-ui, sans-serif`;
      ctx.fillStyle = on ? THEME.okGreen : THEME.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(on ? 'ON' : 'OPEN', 0, r + 11);
    }
    ctx.restore();
  }
}

/** Draw tactile riveted brass Clutch badges between linked gear rings. */
export function drawClutchWidgets(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  state: GameState,
  geom: BoardGeometry,
  hoveredControlId: string | null
): void {
  for (const link of level.gearLinks) {
    const pos = getClutchPosition(level, geom, link.id);
    if (!pos) continue;

    const engaged = state.clutches[link.id] ?? false;
    const hovered = hoveredControlId === `clutch:${link.id}`;
    const w = Math.max(50, pos.r * 2.65) * (hovered ? 1.08 : 1);
    const h = Math.max(23, pos.r * 1.18);

    ctx.save();
    ctx.beginPath();
    roundRect(ctx, pos.x - w / 2, pos.y - h / 2, w, h, h / 2);
    const bg = ctx.createLinearGradient(0, pos.y - h / 2, 0, pos.y + h / 2);
    if (engaged) {
      bg.addColorStop(0, '#3a2c15');
      bg.addColorStop(1, '#1f170b');
    } else {
      bg.addColorStop(0, '#1e2432');
      bg.addColorStop(1, '#10141c');
    }
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = engaged ? THEME.brassLight : '#6a7283';
    ctx.lineWidth = hovered ? 2.4 : 1.7;
    if (engaged) {
      ctx.shadowColor = 'rgba(255, 198, 86, 0.32)';
      ctx.shadowBlur = 10;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = engaged ? THEME.posCore : THEME.textMuted;
    ctx.font = `700 ${Math.max(10, Math.round(h * 0.46))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const prefix = link.clutchable ? (engaged ? '⚙ ' : '○ ') : '⛭ ';
    const ratio = link.multiplier === -1 ? '−1:1' : `×${link.multiplier}`;
    ctx.fillText(`${prefix}${ratio}`, pos.x, pos.y + 0.5);
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Draw the gimballed brass cradle, faceted prismatic quartz crystal payload,
 * live balance tilt arc, and stress fracture lines on the outer carrier ring.
 */
export function drawCrystalPayload(
  ctx: CanvasRenderingContext2D,
  crystal: CrystalPayloadState,
  maxRadius: number,
  time: number,
  reducedMotion: boolean
): void {
  const size = Math.max(12, maxRadius * 0.046);
  const { x, y, tiltRad, status, crackCount, balance } = crystal;

  const isCrit = status === 'critical' || status === 'shattered';
  const isWobble = status === 'wobbling';
  const glowColor = isCrit
    ? '#ff4588'
    : isWobble
    ? '#ffb830'
    : '#96f2ff';
  const coreLight = isCrit
    ? '#ffd4e4'
    : isWobble
    ? '#fff0be'
    : '#f4fdff';

  ctx.save();
  ctx.translate(x, y);

  // Volumetric prismatic outer crystal aura glow
  const auraR = size * (reducedMotion ? 1.8 : 2.15 + 0.18 * Math.sin(time * 3.8));
  const aura = ctx.createRadialGradient(0, 0, size * 0.2, 0, 0, auraR);
  aura.addColorStop(0, isCrit ? 'rgba(255, 69, 136, 0.34)' : isWobble ? 'rgba(255, 184, 48, 0.28)' : 'rgba(150, 242, 255, 0.28)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle balance arc indicator beneath cradle
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.38, Math.PI * 0.2, Math.PI * 0.8);
  ctx.strokeStyle = 'rgba(230, 196, 120, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const span = Math.PI * 0.6 * balance;
  const mid = Math.PI * 0.5;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.38, mid - span / 2, mid + span / 2);
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Crescent brass gimbal cradle
  ctx.beginPath();
  ctx.arc(0, 2, size * 1.04, Math.PI * 0.14, Math.PI * 0.86);
  ctx.strokeStyle = THEME.brassLight;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Tilting faceted quartz crystal prism
  ctx.save();
  ctx.rotate(tiltRad);
  const shimmer = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(time * 4.5);

  ctx.beginPath();
  ctx.moveTo(0, -size * 1.18);
  ctx.lineTo(size * 0.68, -size * 0.12);
  ctx.lineTo(size * 0.42, size * 0.72);
  ctx.lineTo(0, size * 0.88);
  ctx.lineTo(-size * 0.42, size * 0.72);
  ctx.lineTo(-size * 0.68, -size * 0.12);
  ctx.closePath();

  const prismGrad = ctx.createLinearGradient(-size * 0.6, -size, size * 0.6, size * 0.8);
  prismGrad.addColorStop(0, coreLight);
  prismGrad.addColorStop(0.45, glowColor);
  prismGrad.addColorStop(1, isCrit ? '#59122e' : isWobble ? '#6a3e08' : '#164d68');
  ctx.fillStyle = prismGrad;
  ctx.globalAlpha = status === 'shattered' ? 0.55 : shimmer;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = isCrit ? 18 : 11;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Internal facet reflection lines
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.18);
  ctx.lineTo(0, size * 0.88);
  ctx.moveTo(-size * 0.68, -size * 0.12);
  ctx.lineTo(size * 0.68, -size * 0.12);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Fracture crack lines if stressed/damaged
  if (crackCount > 0) {
    ctx.strokeStyle = '#ffedf5';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-size * 0.25, -size * 0.55);
    ctx.lineTo(size * 0.08, -size * 0.08);
    ctx.lineTo(-size * 0.12, size * 0.35);
    if (crackCount >= 2) {
      ctx.moveTo(size * 0.32, -size * 0.32);
      ctx.lineTo(size * 0.08, -size * 0.08);
      ctx.lineTo(size * 0.28, size * 0.28);
    }
    if (crackCount >= 3) {
      ctx.moveTo(-size * 0.42, size * 0.08);
      ctx.lineTo(size * 0.4, size * 0.02);
    }
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Draw the antique brass Tilting Balance Beam inclinometer showing real-time
 * beam inclination angle, safe/caution/danger balance zones, and the rolling crystal bead.
 */
export function drawTiltingBeam(
  ctx: CanvasRenderingContext2D,
  beam: TiltingBeamState,
  x: number,
  y: number,
  halfLength: number
): void {
  const geom = computeBeamGeometry(beam, x, y, halfLength);
  const safeHalf = halfLength * DEFAULT_BEAM_CONFIG.safeHalfWidth;
  const cautionHalf = halfLength * DEFAULT_BEAM_CONFIG.cautionHalfWidth;

  const zoneColor =
    beam.zone === 'safe'
      ? THEME.okGreen
      : beam.zone === 'caution'
      ? THEME.posGlow
      : THEME.shortGlow;

  ctx.save();
  // Soft recessed instrument backing plaque
  ctx.fillStyle = 'rgba(10, 15, 26, 0.72)';
  ctx.strokeStyle = 'rgba(214, 180, 108, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  traceRoundRect(ctx, x - halfLength - 18, y - 24, (halfLength + 18) * 2, 48, 10);
  ctx.fill();
  ctx.stroke();

  // Pivot fulcrum triangle beneath center
  ctx.fillStyle = THEME.brassMid;
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.lineTo(x - 6, y + 12);
  ctx.lineTo(x + 6, y + 12);
  ctx.closePath();
  ctx.fill();

  // Inclined rail & balance zone bands
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(beam.inclinationRad);

  // Danger outer rail
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 69, 136, 0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-halfLength, 0);
  ctx.lineTo(halfLength, 0);
  ctx.stroke();

  // Caution mid rail
  ctx.strokeStyle = 'rgba(255, 184, 48, 0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-cautionHalf, 0);
  ctx.lineTo(cautionHalf, 0);
  ctx.stroke();

  // Safe center balance corridor
  ctx.strokeStyle = 'rgba(99, 230, 168, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-safeHalf, 0);
  ctx.lineTo(safeHalf, 0);
  ctx.stroke();

  // Brass end-stop caps
  ctx.fillStyle = THEME.brassLight;
  ctx.fillRect(-halfLength - 2, -6, 3.5, 12);
  ctx.fillRect(halfLength - 1.5, -6, 3.5, 12);

  // Center equilibrium notch
  ctx.fillStyle = '#fff5d4';
  ctx.fillRect(-0.75, -7, 1.5, 14);
  ctx.restore();

  // Rolling crystal bead projected along the inclined beam
  ctx.beginPath();
  ctx.arc(geom.crystalX, geom.crystalY, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#f4fdff';
  ctx.shadowColor = zoneColor;
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = zoneColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tiny inclination & zone label
  const sign = geom.inclinationDeg >= 0 ? '+' : '';
  ctx.fillStyle = zoneColor;
  ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `BEAM ${sign}${geom.inclinationDeg.toFixed(1)}° · ${beam.zone.toUpperCase()}`,
    x,
    y - 14
  );

  ctx.restore();
}
