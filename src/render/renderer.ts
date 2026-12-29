import { evaluateCircuit } from '../core/circuit';
import { arcSpanDetents, detentToRadians, shortestAngleDelta } from '../core/math';
import {
  SIGNAL_NEG,
  SIGNAL_POS,
  SIGNAL_SHORT,
  type GameState,
  type LevelDef,
  type SignalMask,
} from '../core/types';
import {
  computeBoardGeometry,
  getClutchPosition,
  getCommutatorPosition,
  type BoardGeometry,
} from './geometry';
import { THEME } from './theme';

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface RenderOptions {
  selectedRingId: string | null;
  hoveredRingId: string | null;
  hoveredControlId: string | null;
  reducedMotion: boolean;
}

export class OrreryRenderer {
  private displayAngles: Record<string, number> = {};
  private stars: Star[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private jamFlash = 0;
  private lastGeom: BoardGeometry | null = null;
  private time = 0;

  constructor() {
    // Deterministic starfield backdrop
    let seed = 42197;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 85; i++) {
      this.stars.push({
        x: rand(),
        y: rand(),
        r: 0.6 + rand() * 1.4,
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 1.4,
      });
    }
  }

  public getGeometry(): BoardGeometry | null {
    return this.lastGeom;
  }

  public snapAngles(level: LevelDef, state: GameState): void {
    this.displayAngles = {};
    for (const ring of level.rings) {
      this.displayAngles[ring.id] = detentToRadians(state.offsets[ring.id] ?? 0, ring.detents) + Math.PI / 2;
    }
  }

  public triggerJamPulse(): void {
    this.jamFlash = 1.0;
  }

  public spawnShortSparks(level: LevelDef, state: GameState, count = 24): void {
    if (!this.lastGeom) return;
    const geom = this.lastGeom;
    const ev = evaluateCircuit(level, state);
    const origins: Array<{ x: number; y: number }> = [];

    for (const ring of level.rings) {
      const layout = geom.ringById[ring.id];
      const off = state.offsets[ring.id] ?? 0;
      for (const node of ring.nodes) {
        if (ev.nodeSignals[node.id] === SIGNAL_SHORT) {
          const a = detentToRadians(node.angle + off, ring.detents);
          origins.push({
            x: geom.cx + Math.cos(a) * layout.radius,
            y: geom.cy + Math.sin(a) * layout.radius,
          });
        }
      }
    }
    if (origins.length === 0) origins.push({ x: geom.cx, y: geom.cy });

    for (let i = 0; i < count; i++) {
      const o = origins[i % origins.length];
      const angle = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 120;
      this.particles.push({
        x: o.x,
        y: o.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color: i % 2 === 0 ? THEME.shortGlow : THEME.shortCore,
        size: 1.5 + Math.random() * 2.2,
      });
    }
    this.shockwaves.push({
      x: origins[0].x,
      y: origins[0].y,
      r: 10,
      maxR: geom.maxRadius * 0.55,
      life: 0.48,
      maxLife: 0.48,
      color: THEME.shortGlow,
    });
  }

  public spawnPulseWave(level: LevelDef, state: GameState, won: boolean): void {
    if (!this.lastGeom) return;
    const geom = this.lastGeom;
    const ev = evaluateCircuit(level, state);
    const waveColor = won
      ? THEME.posCore
      : ev.hubPolarity === 'pos'
      ? THEME.posGlow
      : THEME.negGlow;

    this.shockwaves.push({
      x: geom.cx,
      y: geom.cy,
      r: geom.hubRadius * 0.8,
      maxR: geom.maxRadius * (won ? 1.15 : 0.92),
      life: won ? 0.95 : 0.52,
      maxLife: won ? 0.95 : 0.52,
      color: waveColor,
    });

    if (won) {
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2 + Math.random() * 0.1;
        const spd = 70 + Math.random() * 180;
        this.particles.push({
          x: geom.cx + Math.cos(a) * geom.hubRadius,
          y: geom.cy + Math.sin(a) * geom.hubRadius,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.9 + Math.random() * 0.7,
          maxLife: 1.6,
          color: i % 3 === 0 ? THEME.negCore : THEME.posCore,
          size: 2 + Math.random() * 3,
        });
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dt: number,
    level: LevelDef,
    state: GameState,
    opts: RenderOptions
  ): void {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;
    if (this.jamFlash > 0) this.jamFlash = Math.max(0, this.jamFlash - safeDt * 3.5);

    const geom = computeBoardGeometry(level, width, height);
    this.lastGeom = geom;

    // Smooth shortest-arc interpolation for ring visual rotation
    for (const ring of level.rings) {
      const targetAngle = ((state.offsets[ring.id] ?? 0) / ring.detents) * Math.PI * 2;
      if (this.displayAngles[ring.id] === undefined || opts.reducedMotion) {
        this.displayAngles[ring.id] = targetAngle;
      } else {
        const delta = shortestAngleDelta(this.displayAngles[ring.id], targetAngle);
        const factor = 1 - Math.exp(-15 * safeDt);
        this.displayAngles[ring.id] += delta * factor;
        if (Math.abs(delta) < 0.0005) this.displayAngles[ring.id] = targetAngle;
      }
    }

    const circuit = evaluateCircuit(level, state);

    // 1. Backdrop & subtle starfield
    this.drawBackdrop(ctx, width, height, geom, opts.reducedMotion);

    // 2. Subtle outer astrolabe frame & cardinal numerals
    this.drawAstrolabeBezel(ctx, level, geom);

    // 3. Static gear links (behind rings)
    this.drawGearLinksBack(ctx, level, state, geom);

    // 4. Radial Bridges (underneath contact brushes)
    this.drawBridges(ctx, level, state, circuit.bridgeEvals, geom, opts.reducedMotion);

    // 5. Concentric Rings (outer -> inner)
    for (let i = level.rings.length - 1; i >= 0; i--) {
      const ring = level.rings[i];
      const layout = geom.rings[i];
      const dispAngle = this.displayAngles[ring.id] ?? 0;
      const isSelected = opts.selectedRingId === ring.id;
      const isHovered = opts.hoveredRingId === ring.id;
      this.drawRing(ctx, level, ring, layout, dispAngle, circuit.segmentSignals, isSelected, isHovered, opts.reducedMotion);
    }

    // 6. Nodes on each ring (Receptors, Capacitors, Relays)
    for (let i = 0; i < level.rings.length; i++) {
      const ring = level.rings[i];
      const layout = geom.rings[i];
      const dispAngle = this.displayAngles[ring.id] ?? 0;
      this.drawRingNodes(ctx, ring, layout, dispAngle, state, circuit, opts.reducedMotion);
    }

    // 7. Central Solar Core Hub & Auto-Commutator iris
    this.drawSolarHub(ctx, level, state, circuit, geom, opts);

    // 8. Interactive Commutator Dials & Gate Switches on Bridges
    this.drawCommutatorWidgets(ctx, level, state, circuit, geom, opts);

    // 9. Interactive Clutch Badges
    this.drawClutchWidgets(ctx, level, state, geom, opts);

    // 10. Shockwaves & Particles
    this.updateAndDrawEffects(ctx, safeDt, opts.reducedMotion);
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    geom: BoardGeometry,
    reducedMotion: boolean
  ): void {
    const grad = ctx.createRadialGradient(geom.cx, geom.cy, geom.hubRadius * 0.3, geom.cx, geom.cy, Math.max(w, h) * 0.68);
    grad.addColorStop(0, THEME.bgCenter);
    grad.addColorStop(0.55, THEME.bgMid);
    grad.addColorStop(1, THEME.bgEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle twinkling celestial stars
    for (const s of this.stars) {
      const twinkle = reducedMotion ? 0.55 : 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(this.time * s.speed + s.phase));
      ctx.fillStyle = `rgba(230, 212, 172, ${twinkle * 0.45})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle jam tint edge flash
    if (this.jamFlash > 0) {
      ctx.fillStyle = `rgba(255, 110, 60, ${this.jamFlash * 0.08})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawAstrolabeBezel(ctx: CanvasRenderingContext2D, level: LevelDef, geom: BoardGeometry): void {
    const { cx, cy, bezelInner, bezelOuter } = geom;

    // Fine engraved celestial meridian lines
    ctx.save();
    ctx.strokeStyle = 'rgba(181, 141, 75, 0.14)';
    ctx.lineWidth = 1;
    for (let d = 0; d < level.detents; d++) {
      const a = detentToRadians(d, level.detents);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * geom.hubRadius, cy + Math.sin(a) * geom.hubRadius);
      ctx.lineTo(cx + Math.cos(a) * bezelInner, cy + Math.sin(a) * bezelInner);
      ctx.stroke();
    }

    // Outer engraved bezel ring
    ctx.beginPath();
    ctx.arc(cx, cy, bezelOuter, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(214, 182, 111, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, bezelInner, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(181, 141, 75, 0.28)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Fine degree ticks around bezel
    const totalTicks = level.detents * 6;
    for (let i = 0; i < totalTicks; i++) {
      const a = -Math.PI / 2 + (i / totalTicks) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = bezelInner;
      const r1 = major ? bezelOuter : (bezelInner + bezelOuter) * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.strokeStyle = major ? 'rgba(230, 200, 133, 0.6)' : 'rgba(181, 141, 75, 0.22)';
      ctx.lineWidth = major ? 1.8 : 1;
      ctx.stroke();
    }

    // Cardinal Roman numerals outside bezel
    const labels: Array<[number, string]> = [
      [0, 'XII'],
      [0.25, 'III'],
      [0.5, 'VI'],
      [0.75, 'IX'],
    ];
    ctx.fillStyle = 'rgba(230, 200, 133, 0.55)';
    ctx.font = `600 ${Math.max(11, Math.round(geom.maxRadius * 0.045))}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelR = bezelOuter + Math.max(15, geom.maxRadius * 0.068);
    for (const [frac, txt] of labels) {
      const a = -Math.PI / 2 + frac * Math.PI * 2;
      ctx.fillText(txt, cx + Math.cos(a) * labelR, cy + Math.sin(a) * labelR);
    }
    ctx.restore();
  }

  private drawGearLinksBack(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    state: GameState,
    geom: BoardGeometry
  ): void {
    for (const link of level.gearLinks) {
      const engaged = state.clutches[link.id] ?? false;
      const pos = getClutchPosition(level, geom, link.id);
      const rA = geom.ringById[link.driverRingId];
      const rB = geom.ringById[link.drivenRingId];
      if (!pos || !rA || !rB) continue;

      const angle = Math.atan2(pos.y - geom.cy, pos.x - geom.cx);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(geom.cx + Math.cos(angle) * rA.radius, geom.cy + Math.sin(angle) * rA.radius);
      ctx.lineTo(geom.cx + Math.cos(angle) * rB.radius, geom.cy + Math.sin(angle) * rB.radius);
      ctx.setLineDash(engaged ? [] : [4, 5]);
      ctx.strokeStyle = engaged ? 'rgba(230, 200, 133, 0.55)' : 'rgba(130, 136, 150, 0.30)';
      ctx.lineWidth = engaged ? 4 : 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBridges(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    state: GameState,
    bridgeEvals: ReturnType<typeof evaluateCircuit>['bridgeEvals'],
    geom: BoardGeometry,
    reducedMotion: boolean
  ): void {
    for (const bridge of level.bridges) {
      const angle = detentToRadians(bridge.worldAngle, level.detents);
      const rFrom =
        bridge.fromRingId === 'hub'
          ? geom.hubRadius * 0.85
          : geom.ringById[bridge.fromRingId]?.radius ?? geom.hubRadius;
      const rTo = geom.ringById[bridge.toRingId]?.radius ?? geom.bezelInner;

      const x0 = geom.cx + Math.cos(angle) * rFrom;
      const y0 = geom.cy + Math.sin(angle) * rFrom;
      const x1 = geom.cx + Math.cos(angle) * rTo;
      const y1 = geom.cy + Math.sin(angle) * rTo;

      const be = bridgeEvals[bridge.id];
      const comm = bridge.commutatorId
        ? level.commutators.find((c) => c.id === bridge.commutatorId)
        : undefined;
      const isGateOpen = comm?.mode === 'gate' && !(state.commutators[comm.id] ?? comm.initialState);

      ctx.save();
      // Backing copper bracket
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = isGateOpen ? 'rgba(65, 72, 86, 0.45)' : 'rgba(91, 67, 34, 0.9)';
      ctx.lineWidth = Math.max(8, geom.maxRadius * 0.032);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Inner brass rail
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.setLineDash(isGateOpen ? [5, 7] : []);
      ctx.strokeStyle = isGateOpen ? 'rgba(130, 140, 160, 0.45)' : THEME.brassMid;
      ctx.lineWidth = Math.max(3, geom.maxRadius * 0.012);
      ctx.stroke();
      ctx.setLineDash([]);

      // Energized bridge conduit glow
      if (be && be.active && (be.signalFrom !== 0 || be.signalTo !== 0)) {
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        this.drawConduitStroke(ctx, x0, y0, xm, ym, be.signalFrom, reducedMotion, geom.maxRadius);
        this.drawConduitStroke(ctx, xm, ym, x1, y1, be.signalTo, reducedMotion, geom.maxRadius);
      }

      // Static inverter emblem if always inverting without player switch
      if (bridge.staticInvert && !bridge.commutatorId) {
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const r = Math.max(11, geom.maxRadius * 0.044);
        ctx.fillStyle = '#18141c';
        ctx.strokeStyle = be?.active ? THEME.brassLight : THEME.brassMid;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xm, ym - r);
        ctx.lineTo(xm + r, ym);
        ctx.lineTo(xm, ym + r);
        ctx.lineTo(xm - r, ym);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = THEME.brassLight;
        ctx.font = `700 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⇄', xm, ym + 0.5);
      }

      ctx.restore();
    }
  }

  private drawConduitStroke(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    sig: SignalMask,
    reducedMotion: boolean,
    maxR: number
  ): void {
    if (sig === 0) return;
    const style = signalColors(sig);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = style.glow;
    ctx.shadowColor = style.glow;
    ctx.shadowBlur = sig === SIGNAL_SHORT ? 16 : 12;
    ctx.lineWidth = Math.max(3.5, maxR * 0.015);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Animated dash filament
    ctx.shadowBlur = 0;
    ctx.strokeStyle = style.core;
    ctx.lineWidth = Math.max(1.8, maxR * 0.007);
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = reducedMotion ? 0 : -this.time * (sig === SIGNAL_NEG ? -34 : 34);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }

  private drawRing(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    ring: LevelDef['rings'][number],
    layout: BoardGeometry['rings'][number],
    dispAngle: number,
    segmentSignals: Record<string, SignalMask>,
    isSelected: boolean,
    isHovered: boolean,
    reducedMotion: boolean
  ): void {
    const { cx, cy } = this.lastGeom!;
    const { radius, halfWidth, innerR, outerR } = layout;

    ctx.save();

    // Outer glow if selected or hovered
    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? 'rgba(230, 200, 133, 0.22)' : 'rgba(230, 200, 133, 0.12)';
      ctx.lineWidth = halfWidth * 2 + 12;
      ctx.stroke();
    }

    // Dark recessed ceramic/iron insulating ring track
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = THEME.ironTrack;
    ctx.lineWidth = halfWidth * 2;
    ctx.stroke();

    // Chamfer borders
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? THEME.brassLight : THEME.ironEdge;
    ctx.lineWidth = isSelected ? 2 : 1.25;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? THEME.brassLight : THEME.ironEdge;
    ctx.lineWidth = isSelected ? 1.8 : 1.1;
    ctx.stroke();

    // Subtle machined gear teeth if this ring participates in any gear link
    const isGeared = level.gearLinks.some(
      (g) => g.driverRingId === ring.id || g.drivenRingId === ring.id
    );
    if (isGeared) {
      const teeth = ring.detents * 3;
      const toothLen = Math.max(3, halfWidth * 0.22);
      ctx.strokeStyle = isSelected ? 'rgba(230,200,133,0.55)' : 'rgba(181,141,75,0.34)';
      ctx.lineWidth = 2.4;
      for (let t = 0; t < teeth; t++) {
        const a = -Math.PI / 2 + dispAngle + (t / teeth) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (outerR + 0.5), cy + Math.sin(a) * (outerR + 0.5));
        ctx.lineTo(cx + Math.cos(a) * (outerR + toothLen), cy + Math.sin(a) * (outerR + toothLen));
        ctx.stroke();
      }
    }

    // Engraved detent tick marks rotating with ring
    for (let d = 0; d < ring.detents; d++) {
      const a = -Math.PI / 2 + dispAngle + (d / ring.detents) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (innerR + 2), cy + Math.sin(a) * (innerR + 2));
      ctx.lineTo(cx + Math.cos(a) * (outerR - 2), cy + Math.sin(a) * (outerR - 2));
      ctx.strokeStyle = 'rgba(230, 200, 133, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Conductive brass arc segments mounted on the dark insulating track
    const padAngle = (Math.PI * 2) / ring.detents * 0.16; // Slight visual bevel end-gap between adjacent split arcs!
    for (const arc of ring.arcs) {
      const spanSteps = arcSpanDetents(arc.start, arc.end, ring.detents);
      const aStart = -Math.PI / 2 + dispAngle + (arc.start / ring.detents) * Math.PI * 2 - padAngle;
      const aEnd =
        -Math.PI / 2 + dispAngle + ((arc.start + spanSteps) / ring.detents) * Math.PI * 2 + padAngle;

      const sig = segmentSignals[`${ring.id}:${arc.id}`] ?? 0;

      // Brass arc body
      ctx.beginPath();
      ctx.arc(cx, cy, radius, aStart, aEnd);
      ctx.lineCap = 'round';
      ctx.strokeStyle = THEME.brassDark;
      ctx.lineWidth = halfWidth * 1.18;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, aStart, aEnd);
      ctx.strokeStyle = THEME.brassMid;
      ctx.lineWidth = halfWidth * 0.86;
      ctx.stroke();

      // Energized polarity filament along arc
      if (sig !== 0) {
        const sc = signalColors(sig);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, aStart, aEnd);
        ctx.strokeStyle = sc.glow;
        ctx.shadowColor = sc.glow;
        ctx.shadowBlur = sig === SIGNAL_SHORT ? 18 : 14;
        ctx.lineWidth = halfWidth * 0.56;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, aStart, aEnd);
        ctx.strokeStyle = sc.core;
        ctx.lineWidth = halfWidth * 0.22;
        ctx.setLineDash([7, 9]);
        ctx.lineDashOffset = reducedMotion ? 0 : -this.time * (sig === SIGNAL_NEG ? -30 : 30);
        ctx.stroke();
        ctx.restore();
      } else {
        // Unpowered gleaming highlight thread
        ctx.beginPath();
        ctx.arc(cx, cy, radius, aStart, aEnd);
        ctx.strokeStyle = 'rgba(230, 200, 133, 0.42)';
        ctx.lineWidth = Math.max(1.5, halfWidth * 0.14);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawRingNodes(
    ctx: CanvasRenderingContext2D,
    ring: LevelDef['rings'][number],
    layout: BoardGeometry['rings'][number],
    dispAngle: number,
    state: GameState,
    circuit: ReturnType<typeof evaluateCircuit>,
    reducedMotion: boolean
  ): void {
    const { cx, cy, maxRadius } = this.lastGeom!;
    const nodeR = Math.max(11, Math.min(layout.halfWidth * 0.92, maxRadius * 0.056));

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

        // Halo when locked or warning
        if (locked) {
          const pulse = reducedMotion ? 1 : 0.92 + 0.12 * Math.sin(this.time * 5);
          ctx.beginPath();
          ctx.arc(nx, ny, nodeR * 1.48 * pulse, 0, Math.PI * 2);
          ctx.strokeStyle = core;
          ctx.shadowColor = accent;
          ctx.shadowBlur = 16;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.shadowBlur = 0;
        } else if (wrong || isShort) {
          const blink = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(this.time * 12);
          ctx.beginPath();
          ctx.arc(nx, ny, nodeR * 1.42, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 59, 127, ${blink})`;
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }

        // Dual encoding: Solid rounded diamond-disc for Amber (+), Hollow ring-disc for Cyan (−)
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR, 0, Math.PI * 2);
        if (isPos) {
          ctx.fillStyle = locked ? accent : '#2b2012';
          ctx.fill();
          ctx.strokeStyle = locked ? core : accent;
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else {
          ctx.fillStyle = locked ? 'rgba(23, 201, 230, 0.25)' : '#101d28';
          ctx.fill();
          ctx.strokeStyle = locked ? core : accent;
          ctx.lineWidth = 3.2;
          ctx.stroke();
        }

        // Crisp polarity glyph
        ctx.fillStyle = isPos && locked ? '#1c1205' : core;
        ctx.font = `800 ${Math.round(nodeR * 1.25)}px system-ui, sans-serif`;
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

        // Octagonal brass Leyden housing
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ka = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const px = nx + Math.cos(ka) * (nodeR * 1.08);
          const py = ny + Math.sin(ka) * (nodeR * 1.08);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#141923';
        ctx.fill();
        ctx.strokeStyle = capColor;
        ctx.shadowColor = cap.charge > 0 ? capColor : 'transparent';
        ctx.shadowBlur = cap.charge > 0 ? 12 : 0;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Charge pips arc inside capacitor
        for (let p = 0; p < maxHold; p++) {
          const offsetX = (p - (maxHold - 1) / 2) * (nodeR * 0.62);
          ctx.beginPath();
          ctx.arc(nx + offsetX, ny + nodeR * 0.25, Math.max(2.6, nodeR * 0.20), 0, Math.PI * 2);
          ctx.fillStyle = p < cap.charge ? capColor : 'rgba(130, 140, 156, 0.35)';
          ctx.fill();
        }

        // Stored polarity glyph at top
        ctx.fillStyle = cap.charge > 0 ? (cap.polarity === 'pos' ? THEME.posCore : THEME.negCore) : THEME.textMuted;
        ctx.font = `700 ${Math.round(nodeR * 0.85)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          cap.charge > 0 ? (cap.polarity === 'pos' ? '+' : '−') : 'C',
          nx,
          ny - nodeR * 0.28
        );
      } else {
        // Relay pin
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = sig !== 0 ? signalColors(sig).core : THEME.brassMid;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawSolarHub(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    _state: GameState,
    circuit: ReturnType<typeof evaluateCircuit>,
    geom: BoardGeometry,
    opts: RenderOptions
  ): void {
    const { cx, cy, hubRadius } = geom;
    const isPos = circuit.hubPolarity === 'pos';
    const isShort = circuit.hubSignal === SIGNAL_SHORT;
    const mainGlow = isShort ? THEME.shortGlow : isPos ? THEME.posGlow : THEME.negGlow;
    const mainCore = isShort ? THEME.shortCore : isPos ? THEME.posCore : THEME.negCore;
    const pulse = opts.reducedMotion ? 1 : 0.94 + 0.08 * Math.sin(this.time * 3.6);

    ctx.save();
    // Ambient hub halo
    const aura = ctx.createRadialGradient(cx, cy, hubRadius * 0.2, cx, cy, hubRadius * 1.4);
    aura.addColorStop(0, isShort ? THEME.shortSoft : isPos ? THEME.posSoft : THEME.negSoft);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Outer brass armillary bezel
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = '#141925';
    ctx.fill();
    ctx.strokeStyle = THEME.brassLight;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Auto-flip indicator ring if hub auto-commutates
    const hubComm = level.hubCommutatorId
      ? level.commutators.find((c) => c.id === level.hubCommutatorId)
      : undefined;
    if (hubComm?.autoPeriod) {
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius * 0.78, 0, Math.PI * 2);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = mainCore;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Inner glowing core orb
    const orbGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, hubRadius * 0.62 * pulse);
    orbGrad.addColorStop(0, '#ffffff');
    orbGrad.addColorStop(0.35, mainCore);
    orbGrad.addColorStop(1, mainGlow);
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius * 0.56 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = orbGrad;
    ctx.shadowColor = mainGlow;
    ctx.shadowBlur = 22;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Core polarity symbol (+ / −)
    ctx.fillStyle = '#14110b';
    ctx.font = `900 ${Math.round(hubRadius * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPos ? '+' : '−', cx, cy + 1);

    if (hubComm?.autoPeriod) {
      ctx.fillStyle = THEME.textBrass;
      ctx.font = `600 ${Math.max(9, Math.round(hubRadius * 0.18))}px system-ui, sans-serif`;
      ctx.fillText('AUTO', cx, cy + hubRadius * 0.72);
    }

    ctx.restore();
  }

  private drawCommutatorWidgets(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    state: GameState,
    _circuit: ReturnType<typeof evaluateCircuit>,
    geom: BoardGeometry,
    opts: RenderOptions
  ): void {
    for (const comm of level.commutators) {
      if (comm.mode === 'hub') continue;
      const pos = getCommutatorPosition(level, geom, comm.id);
      if (!pos) continue;

      const on = state.commutators[comm.id] ?? comm.initialState;
      const hovered = opts.hoveredControlId === `comm:${comm.id}`;
      const r = pos.r * (hovered ? 1.12 : 1.0);

      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#1d2433' : '#12151d';
      ctx.fill();
      ctx.strokeStyle =
        comm.mode === 'invert'
          ? on
            ? THEME.negCore
            : THEME.brassMid
          : on
          ? THEME.okGreen
          : '#7b8294';
      ctx.lineWidth = hovered ? 3 : 2.2;
      if (on) {
        ctx.shadowColor = comm.mode === 'invert' ? THEME.negGlow : THEME.okGreen;
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle =
        comm.mode === 'invert'
          ? on
            ? THEME.negCore
            : THEME.textMuted
          : on
          ? THEME.okGreen
          : THEME.textMuted;
      ctx.font = `700 ${Math.round(r * 0.96)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(comm.mode === 'invert' ? '⇄' : on ? '━' : '┆', pos.x, pos.y + 0.5);

      // Tiny state label underneath for immediate clarity
      ctx.font = `700 ${Math.max(9, Math.round(r * 0.42))}px system-ui, sans-serif`;
      ctx.fillStyle = THEME.textPrimary;
      const sub = comm.mode === 'invert' ? (on ? 'INV' : 'OFF') : on ? 'ON' : 'OPEN';
      ctx.fillText(sub, pos.x, pos.y + r + 10);
      ctx.restore();
    }
  }

  private drawClutchWidgets(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    state: GameState,
    geom: BoardGeometry,
    opts: RenderOptions
  ): void {
    for (const link of level.gearLinks) {
      const pos = getClutchPosition(level, geom, link.id);
      if (!pos) continue;

      const engaged = state.clutches[link.id] ?? false;
      const hovered = opts.hoveredControlId === `clutch:${link.id}`;
      const w = Math.max(46, pos.r * 2.55) * (hovered ? 1.07 : 1);
      const h = Math.max(22, pos.r * 1.15);

      ctx.save();
      ctx.beginPath();
      roundRect(ctx, pos.x - w / 2, pos.y - h / 2, w, h, h / 2);
      ctx.fillStyle = engaged ? '#282012' : '#131720';
      ctx.fill();
      ctx.strokeStyle = engaged ? THEME.brassLight : '#6a7283';
      ctx.lineWidth = hovered ? 2.4 : 1.6;
      ctx.stroke();

      ctx.fillStyle = engaged ? THEME.posCore : THEME.textMuted;
      ctx.font = `700 ${Math.max(10, Math.round(h * 0.48))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const prefix = link.clutchable ? (engaged ? '⚙ ' : '○ ') : '⛭ ';
      const ratio = link.multiplier === -1 ? '−1:1' : `×${link.multiplier}`;
      ctx.fillText(`${prefix}${ratio}`, pos.x, pos.y + 0.5);
      ctx.restore();
    }
  }

  private updateAndDrawEffects(ctx: CanvasRenderingContext2D, dt: number, reducedMotion: boolean): void {
    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const r = sw.r + (sw.maxR - sw.r) * p;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = (1 - p) * 0.72;
      ctx.lineWidth = 3.5 * (1 - p) + 0.8;
      ctx.stroke();
      ctx.restore();
    }

    if (reducedMotion) {
      this.particles.length = 0;
      return;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.25, dt);
      pt.vy *= Math.pow(0.25, dt);

      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function signalColors(sig: SignalMask): { core: string; glow: string } {
  if (sig === SIGNAL_SHORT) return { core: THEME.shortCore, glow: THEME.shortGlow };
  if (sig === SIGNAL_NEG) return { core: THEME.negCore, glow: THEME.negGlow };
  return { core: THEME.posCore, glow: THEME.posGlow };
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
