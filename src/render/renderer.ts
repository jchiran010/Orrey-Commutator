import { evaluateCircuit } from '../core/circuit';
import {
  detectOrreryCollisions,
  type CircleBody,
  type CollisionEvent,
  type SegmentBody,
} from '../core/collision';
import {
  createTiltingBeamState,
  resetTiltingBeam,
  setBeamTargetInclination,
  stepTiltingBeam,
  type TiltingBeamState,
} from '../core/beam';
import { easedFlipProgress, type CommutatorRuntimeState } from '../core/commutator';
import {
  applyCrystalShock,
  createCrystalPayload,
  resetCrystalPayload,
  stepCrystalPayload,
  type CrystalPayloadState,
} from '../core/crystal';
import { computeEpicyclePose, createEpicycleArmsForLevel } from '../core/epicycle';
import { calculateDCFlow, type DCFlowReport } from '../core/current';
import { arcSpanDetents, detentToRadians } from '../core/math';
import { RotorSystem, type RotorKinematics } from '../core/rotor';
import { SIGNAL_NEG, SIGNAL_SHORT, type GameState, type LevelDef, type SignalMask } from '../core/types';
import { CelestialBackground } from './background';
import { computeBoardGeometry, type BoardGeometry } from './geometry';
import {
  drawArmillaryHub,
  drawBrushCaliper,
  drawEpicycleArms,
  drawGearTrains,
  drawRetrogradeSystem,
} from './mechanical';
import {
  drawClutchWidgets,
  drawCommutatorWidgets,
  drawCrystalPayload,
  drawElectricArc,
  drawRingNodes,
  drawTiltingBeam,
  signalColors,
} from './objects';
import { THEME } from './theme';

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
  autoRunning?: boolean;
  commRuntime?: Record<string, CommutatorRuntimeState>;
}

export class OrreryRenderer {
  private background = new CelestialBackground();
  private rotors = new RotorSystem();
  private crystal: CrystalPayloadState | null = null;
  private beam: TiltingBeamState = createTiltingBeamState(0);
  private switchAngles: Record<string, number> = {};
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private jamFlash = 0;
  private lastGeom: BoardGeometry | null = null;
  private activeCollisions: CollisionEvent[] = [];
  private time = 0;

  public getGeometry(): BoardGeometry | null {
    return this.lastGeom;
  }

  public getActiveCollisions(): CollisionEvent[] {
    return this.activeCollisions;
  }

  public getRotorKinematics(ringId: string): RotorKinematics | null {
    return this.rotors.getKinematics(ringId);
  }

  public getCrystalState(): CrystalPayloadState | null {
    return this.crystal;
  }

  public getBeamState(): TiltingBeamState {
    return this.beam;
  }

  public shockCrystal(impulse: number): void {
    if (this.crystal) applyCrystalShock(this.crystal, impulse);
  }

  public stepPhysics(dt: number, level: LevelDef, state: GameState, reducedMotion: boolean): void {
    const targets: Record<string, number> = {};
    for (const ring of level.rings) {
      targets[ring.id] = ((state.offsets[ring.id] ?? 0) / ring.detents) * Math.PI * 2;
    }
    this.rotors.setSpeedScale(level.id === 4 ? 1.35 : level.id === 5 ? 1.2 : 1.0);
    this.rotors.syncTargets(targets, reducedMotion);
    this.rotors.step(dt, reducedMotion);

    // Step fragile crystal payload mounted on outermost carrier ring
    if (!this.crystal || !level.rings.some((r) => r.id === this.crystal!.mountRingId)) {
      this.crystal = createCrystalPayload(level);
    }
    if (this.lastGeom && this.crystal) {
      const layout = this.lastGeom.ringById[this.crystal.mountRingId];
      const rk = this.rotors.getKinematics(this.crystal.mountRingId);
      if (layout && rk) {
        stepCrystalPayload(
          this.crystal,
          reducedMotion ? 0 : dt,
          level.detents,
          this.lastGeom.cx,
          this.lastGeom.cy,
          layout.outerR + Math.max(10, this.lastGeom.maxRadius * 0.024),
          rk.angleRad,
          rk.angularVelocity
        );
        // Couple tilting balance beam smoothly to crystal cradle tilt
        setBeamTargetInclination(this.beam, reducedMotion ? 0 : this.crystal.tiltRad * 0.9);
      }
    }
    if (reducedMotion) {
      resetTiltingBeam(this.beam);
    } else {
      stepTiltingBeam(this.beam, dt);
    }
  }

  public snapAngles(level: LevelDef, state: GameState): void {
    const targets: Record<string, number> = {};
    this.switchAngles = {};
    for (const ring of level.rings) {
      targets[ring.id] = detentToRadians(state.offsets[ring.id] ?? 0, ring.detents) + Math.PI / 2;
    }
    this.rotors.snapAll(targets);
    if (!this.crystal) this.crystal = createCrystalPayload(level);
    else resetCrystalPayload(this.crystal, level);
    resetTiltingBeam(this.beam);
    for (const comm of level.commutators) {
      if (comm.mode === 'hub') continue;
      const on = state.commutators[comm.id] ?? comm.initialState;
      this.switchAngles[comm.id] = comm.mode === 'invert' ? (on ? Math.PI : 0) : on ? 0 : 1;
    }
  }

  public triggerJamPulse(): void {
    this.jamFlash = 1.0;
  }

  public spawnShortSparks(level: LevelDef, state: GameState, count = 28): void {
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
      const spd = 50 + Math.random() * 140;
      this.particles.push({
        x: o.x,
        y: o.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.42 + Math.random() * 0.36,
        maxLife: 0.78,
        color: i % 2 === 0 ? THEME.shortGlow : THEME.shortCore,
        size: 1.5 + Math.random() * 2.4,
      });
    }
    this.shockwaves.push({
      x: origins[0].x,
      y: origins[0].y,
      r: 10,
      maxR: geom.maxRadius * 0.56,
      life: 0.5,
      maxLife: 0.5,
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
      r: geom.hubRadius * 0.82,
      maxR: geom.maxRadius * (won ? 1.18 : 0.94),
      life: won ? 1.0 : 0.52,
      maxLife: won ? 1.0 : 0.52,
      color: waveColor,
    });

    if (won) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2 + Math.random() * 0.08;
        const spd = 75 + Math.random() * 195;
        this.particles.push({
          x: geom.cx + Math.cos(a) * geom.hubRadius,
          y: geom.cy + Math.sin(a) * geom.hubRadius,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.9 + Math.random() * 0.75,
          maxLife: 1.65,
          color: i % 3 === 0 ? THEME.negCore : THEME.posCore,
          size: 2 + Math.random() * 3.1,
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

    // Ensure targets exist on first frame if render fires before update
    const targets: Record<string, number> = {};
    for (const ring of level.rings) {
      targets[ring.id] = ((state.offsets[ring.id] ?? 0) / ring.detents) * Math.PI * 2;
    }
    this.rotors.syncTargets(targets, opts.reducedMotion);
    const displayAngles = this.rotors.getAngles();

    // Synchronize inverter dials (0 -> PI) and knife-switch gates (0 closed -> 1 open)
    // using deterministic ease-out cubic progress from CommutatorRuntimeState
    for (const comm of level.commutators) {
      if (comm.mode === 'hub') continue;
      const on = state.commutators[comm.id] ?? comm.initialState;
      const target = comm.mode === 'invert' ? (on ? Math.PI : 0) : on ? 0 : 1;
      const prev = comm.mode === 'invert' ? (on ? 0 : Math.PI) : on ? 1 : 0;
      const rt = opts.commRuntime?.[comm.id];

      if (opts.reducedMotion || this.switchAngles[comm.id] === undefined) {
        this.switchAngles[comm.id] = target;
      } else if (rt && rt.isFlipping) {
        this.switchAngles[comm.id] = prev + (target - prev) * easedFlipProgress(rt);
      } else {
        this.switchAngles[comm.id] = target;
      }
    }

    const circuit = evaluateCircuit(level, state);
    const dcFlow = calculateDCFlow(level, state, circuit);

    // 1. Animated celestial sky, constellations, drifting nebulae & rotating ecliptic bezel
    this.background.draw(
      ctx,
      width,
      height,
      geom,
      level,
      this.time,
      opts.reducedMotion,
      Boolean(opts.autoRunning),
      this.jamFlash
    );

    // 2. Meshing animated spur gear trains & coupling struts
    drawGearTrains(ctx, level, state, geom, displayAngles);

    // 3. Radial conductive bridges & static inverter coils (+ live DC current indicators)
    this.drawBridges(ctx, level, state, circuit.bridgeEvals, dcFlow, geom, opts.reducedMotion);

    // 4. Concentric brass & obsidian rings (outer -> inner)
    for (let i = level.rings.length - 1; i >= 0; i--) {
      const ring = level.rings[i];
      const layout = geom.rings[i];
      const dispAngle = displayAngles[ring.id] ?? 0;
      const isSelected = opts.selectedRingId === ring.id;
      const isHovered = opts.hoveredRingId === ring.id;
      this.drawRing(ctx, level, ring, layout, dispAngle, circuit.segmentSignals, isSelected, isHovered, opts.reducedMotion);
    }

    // 5. Contact brush calipers where bridges grip the rings
    this.drawBridgeCalipers(ctx, level, circuit.bridgeEvals, geom);

    // 5b. Mechanically coupled epicycle arms, locus tracks & contact styluses
    drawEpicycleArms(
      ctx,
      level,
      geom,
      displayAngles,
      (id) => this.rotors.getKinematics(id),
      opts.reducedMotion
    );

    // 5c. Retrograde planetary arms & rotating timing-pattern obstacle vanes (L2+)
    drawRetrogradeSystem(ctx, level, geom, this.time, opts.reducedMotion);

    // 6. Animated game objects (Receptors, Leyden Capacitors, Relay Pins)
    for (let i = 0; i < level.rings.length; i++) {
      const ring = level.rings[i];
      const layout = geom.rings[i];
      const dispAngle = displayAngles[ring.id] ?? 0;
      drawRingNodes(ctx, ring, layout, geom, dispAngle, state, circuit, this.time, opts.reducedMotion);
    }

    // 7. Central Armillary Solar Core Hub
    drawArmillaryHub(ctx, level, circuit, geom, this.time, opts.reducedMotion);

    // 8. Interactive rotating Commutator dials & hinged knife-switch Gates
    drawCommutatorWidgets(ctx, level, state, geom, opts.hoveredControlId, this.switchAngles);

    // 9. Interactive riveted Clutch badges
    drawClutchWidgets(ctx, level, state, geom, opts.hoveredControlId);

    // 9b. Gimballed fragile crystal payload riding the outer ring
    if (this.crystal) {
      const outerLayout = geom.ringById[this.crystal.mountRingId];
      if (outerLayout) {
        const rk = this.rotors.getKinematics(this.crystal.mountRingId);
        stepCrystalPayload(
          this.crystal,
          0,
          level.detents,
          geom.cx,
          geom.cy,
          outerLayout.outerR + Math.max(10, geom.maxRadius * 0.024),
          rk?.angleRad ?? 0,
          rk?.angularVelocity ?? 0
        );
        drawCrystalPayload(ctx, this.crystal, geom.maxRadius, this.time, opts.reducedMotion);
      }
    }

    // 10. Live collision detection across planetary arms, crystal, nodes, bridges & stops
    this.activeCollisions = this.evaluateLiveCollisions(level, geom, displayAngles);
    if (!opts.reducedMotion) {
      this.drawCollisionMarkers(ctx, this.activeCollisions);
    }

    // 11. Shockwaves & particle bursts
    this.updateAndDrawEffects(ctx, safeDt, opts.reducedMotion);

    // 11. Subtle bottom-right Tilting Balance Beam inclinometer (wide viewports)
    if (width >= 680 && height >= 360) {
      const halfLen = Math.min(72, width * 0.09);
      drawTiltingBeam(ctx, this.beam, width - halfLen - 34, height - 42, halfLen);
    }
  }

  private drawBridges(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    state: GameState,
    bridgeEvals: ReturnType<typeof evaluateCircuit>['bridgeEvals'],
    dcFlow: DCFlowReport,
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
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = isGateOpen ? 'rgba(65, 72, 86, 0.45)' : 'rgba(91, 67, 34, 0.92)';
      ctx.lineWidth = Math.max(8, geom.maxRadius * 0.034);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.setLineDash(isGateOpen ? [5, 7] : []);
      ctx.strokeStyle = isGateOpen ? 'rgba(130, 140, 160, 0.42)' : THEME.brassMid;
      ctx.lineWidth = Math.max(3, geom.maxRadius * 0.013);
      ctx.stroke();
      ctx.setLineDash([]);

      if (be && be.active && (be.signalFrom !== 0 || be.signalTo !== 0)) {
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const branchAmps = dcFlow.bridgeCurrents[bridge.id] ?? 0;
        const flowSpeedScale = Math.min(2.6, 0.75 + branchAmps * 0.22);
        if (be.short && !reducedMotion) {
          drawElectricArc(ctx, x0, y0, x1, y1, this.time, bridge.worldAngle);
        } else {
          this.drawConduitStroke(ctx, x0, y0, xm, ym, be.signalFrom, reducedMotion, geom.maxRadius, flowSpeedScale);
          this.drawConduitStroke(ctx, xm, ym, x1, y1, be.signalTo, reducedMotion, geom.maxRadius, flowSpeedScale);
        }

        // Tiny crisp DC amp readout pill offset perpendicular to bridge (skip if switch occupies center)
        if (branchAmps > 0 && !bridge.commutatorId && !bridge.staticInvert) {
          const perpA = angle + Math.PI / 2;
          const offDist = Math.max(15, geom.maxRadius * 0.056);
          const lx = xm + Math.cos(perpA) * offDist;
          const ly = ym + Math.sin(perpA) * offDist;
          const label = be.short ? `${Math.round(branchAmps)}A!` : `${branchAmps.toFixed(1)}A`;
          ctx.save();
          ctx.font = `700 ${Math.max(9, Math.round(geom.maxRadius * 0.032))}px ui-monospace, Consolas, monospace`;
          const tw = ctx.measureText(label).width + 8;
          ctx.fillStyle = be.short ? 'rgba(48, 12, 26, 0.90)' : 'rgba(10, 15, 26, 0.84)';
          ctx.strokeStyle = be.short ? THEME.shortGlow : be.signalTo === SIGNAL_NEG ? THEME.negGlow : THEME.posGlow;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2, ly - 7, tw, 14, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = be.short ? '#ffc2da' : be.signalTo === SIGNAL_NEG ? THEME.negCore : THEME.posCore;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, lx, ly + 0.5);
          ctx.restore();
        }
      }

      // Static inverter emblem
      if (bridge.staticInvert && !bridge.commutatorId) {
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const r = Math.max(12, geom.maxRadius * 0.046);
        ctx.fillStyle = '#18141e';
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

  private drawBridgeCalipers(
    ctx: CanvasRenderingContext2D,
    level: LevelDef,
    bridgeEvals: ReturnType<typeof evaluateCircuit>['bridgeEvals'],
    geom: BoardGeometry
  ): void {
    for (const bridge of level.bridges) {
      const a = detentToRadians(bridge.worldAngle, level.detents);
      const active = Boolean(bridgeEvals[bridge.id]?.active);
      const toLayout = geom.ringById[bridge.toRingId];
      if (toLayout) {
        drawBrushCaliper(
          ctx,
          geom.cx + Math.cos(a) * toLayout.innerR,
          geom.cy + Math.sin(a) * toLayout.innerR,
          a,
          active,
          geom.maxRadius
        );
      }
      if (bridge.fromRingId !== 'hub') {
        const fromLayout = geom.ringById[bridge.fromRingId];
        if (fromLayout) {
          drawBrushCaliper(
            ctx,
            geom.cx + Math.cos(a) * fromLayout.outerR,
            geom.cy + Math.sin(a) * fromLayout.outerR,
            a,
            active,
            geom.maxRadius
          );
        }
      }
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
    maxR: number,
    speedScale = 1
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

    ctx.shadowBlur = 0;
    ctx.strokeStyle = style.core;
    ctx.lineWidth = Math.max(1.8, maxR * 0.007);
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = reducedMotion ? 0 : -this.time * (sig === SIGNAL_NEG ? -36 : 36) * speedScale;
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
    if (isSelected || isHovered) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? 'rgba(230, 200, 133, 0.22)' : 'rgba(230, 200, 133, 0.12)';
      ctx.lineWidth = halfWidth * 2 + 12;
      ctx.stroke();
    }

    // Recessed dark iron/ceramic track
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = THEME.ironTrack;
    ctx.lineWidth = halfWidth * 2;
    ctx.stroke();

    // Outer & inner chamfer borders
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? THEME.brassLight : THEME.ironEdge;
    ctx.lineWidth = isSelected ? 2.1 : 1.25;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? THEME.brassLight : THEME.ironEdge;
    ctx.lineWidth = isSelected ? 1.8 : 1.1;
    ctx.stroke();

    // Perimeter gear teeth on geared rings
    const isGeared = level.gearLinks.some(
      (g) => g.driverRingId === ring.id || g.drivenRingId === ring.id
    );
    if (isGeared) {
      const teeth = ring.detents * 3;
      const toothLen = Math.max(3.5, halfWidth * 0.24);
      ctx.strokeStyle = isSelected ? 'rgba(242, 214, 146, 0.62)' : 'rgba(181, 141, 75, 0.36)';
      ctx.lineWidth = 2.6;
      for (let t = 0; t < teeth; t++) {
        const a = -Math.PI / 2 + dispAngle + (t / teeth) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (outerR + 0.5), cy + Math.sin(a) * (outerR + 0.5));
        ctx.lineTo(cx + Math.cos(a) * (outerR + toothLen), cy + Math.sin(a) * (outerR + toothLen));
        ctx.stroke();
      }
    }

    // Engraved detent ticks
    for (let d = 0; d < ring.detents; d++) {
      const a = -Math.PI / 2 + dispAngle + (d / ring.detents) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (innerR + 2), cy + Math.sin(a) * (innerR + 2));
      ctx.lineTo(cx + Math.cos(a) * (outerR - 2), cy + Math.sin(a) * (outerR - 2));
      ctx.strokeStyle = 'rgba(230, 200, 133, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Raised riveted brass conductive arcs
    const padAngle = ((Math.PI * 2) / ring.detents) * 0.16;
    for (const arc of ring.arcs) {
      const spanSteps = arcSpanDetents(arc.start, arc.end, ring.detents);
      const aStart = -Math.PI / 2 + dispAngle + (arc.start / ring.detents) * Math.PI * 2 - padAngle;
      const aEnd =
        -Math.PI / 2 + dispAngle + ((arc.start + spanSteps) / ring.detents) * Math.PI * 2 + padAngle;
      const sig = segmentSignals[`${ring.id}:${arc.id}`] ?? 0;

      // Brass backing & chamfered rail
      ctx.beginPath();
      ctx.arc(cx, cy, radius, aStart, aEnd);
      ctx.lineCap = 'round';
      ctx.strokeStyle = THEME.brassDark;
      ctx.lineWidth = halfWidth * 1.22;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, aStart, aEnd);
      ctx.strokeStyle = THEME.brassMid;
      ctx.lineWidth = halfWidth * 0.88;
      ctx.stroke();

      // Machined brass mounting rivets on arc ends
      for (const endA of [aStart, aEnd]) {
        ctx.beginPath();
        ctx.arc(cx + Math.cos(endA) * radius, cy + Math.sin(endA) * radius, Math.max(2.2, halfWidth * 0.16), 0, Math.PI * 2);
        ctx.fillStyle = sig !== 0 ? signalColors(sig).core : THEME.brassLight;
        ctx.fill();
      }

      // Live glowing energy filament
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
        ctx.lineDashOffset = reducedMotion ? 0 : -this.time * (sig === SIGNAL_NEG ? -32 : 32);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, aStart, aEnd);
        ctx.strokeStyle = 'rgba(242, 214, 146, 0.45)';
        ctx.lineWidth = Math.max(1.5, halfWidth * 0.14);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private evaluateLiveCollisions(
    level: LevelDef,
    geom: BoardGeometry,
    displayAngles: Record<string, number>
  ): CollisionEvent[] {
    const armsDef = createEpicycleArmsForLevel(level);
    const arms: SegmentBody[] = [];
    const armTips: CircleBody[] = [];

    for (const arm of armsDef) {
      const carrier = geom.ringById[arm.mountRingId];
      if (!carrier) continue;
      const carrierAngle = displayAngles[arm.mountRingId] ?? 0;
      const carrierOmega = this.rotors.getKinematics(arm.mountRingId)?.angularVelocity ?? 0;
      const armLen = Math.max(18, geom.maxRadius * arm.armLengthRatio * 0.62);
      const pose = computeEpicyclePose(
        arm,
        level.detents,
        geom.cx,
        geom.cy,
        carrier.radius,
        armLen,
        carrierAngle,
        carrierOmega
      );
      arms.push({
        id: arm.id,
        x0: pose.pivotX,
        y0: pose.pivotY,
        x1: pose.tipX,
        y1: pose.tipY,
        thickness: 6,
      });
      armTips.push({ id: `${arm.id}:tip`, x: pose.tipX, y: pose.tipY, r: 5 });
    }

    const nodes: CircleBody[] = [];
    for (const ring of level.rings) {
      const layout = geom.ringById[ring.id];
      const dispAngle = displayAngles[ring.id] ?? 0;
      const nodeR = Math.max(11, Math.min(layout.halfWidth * 0.94, geom.maxRadius * 0.058));
      for (const node of ring.nodes) {
        const a = -Math.PI / 2 + dispAngle + (node.angle / ring.detents) * Math.PI * 2;
        nodes.push({
          id: node.id,
          x: geom.cx + Math.cos(a) * layout.radius,
          y: geom.cy + Math.sin(a) * layout.radius,
          r: nodeR,
        });
      }
    }

    const bridges: CircleBody[] = [];
    for (const bridge of level.bridges) {
      const a = detentToRadians(bridge.worldAngle, level.detents);
      const toLayout = geom.ringById[bridge.toRingId];
      if (toLayout) {
        bridges.push({
          id: bridge.id,
          x: geom.cx + Math.cos(a) * toLayout.radius,
          y: geom.cy + Math.sin(a) * toLayout.radius,
          r: Math.max(8, geom.maxRadius * 0.03),
        });
      }
    }

    const crystalBody: CircleBody | null = this.crystal
      ? {
          id: 'crystal',
          x: this.crystal.x,
          y: this.crystal.y,
          r: Math.max(12, geom.maxRadius * 0.046),
        }
      : null;

    return detectOrreryCollisions({
      arms,
      armTips,
      crystal: crystalBody,
      nodes,
      bridges,
      rings: geom.rings.map((r) => ({
        id: r.id,
        cx: geom.cx,
        cy: geom.cy,
        innerR: r.innerR,
        outerR: r.outerR,
      })),
      beamCrystalPos: this.beam.crystalPos,
    });
  }

  private drawCollisionMarkers(ctx: CanvasRenderingContext2D, events: CollisionEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'crystal_beam_stop') continue;
      const color =
        ev.severity === 'impact'
          ? THEME.shortGlow
          : ev.severity === 'warn'
          ? THEME.posGlow
          : THEME.negCore;
      const pulse = 5 + 2.5 * (0.5 + 0.5 * Math.sin(this.time * 14));
      ctx.save();
      ctx.beginPath();
      ctx.arc(ev.contactX, ev.contactY, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = ev.severity === 'contact' ? 0.55 : 0.85;
      ctx.lineWidth = ev.severity === 'contact' ? 1.3 : 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private updateAndDrawEffects(ctx: CanvasRenderingContext2D, dt: number, reducedMotion: boolean): void {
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
