import {
  computeEpicyclePose,
  createEpicycleArmsForLevel,
  sampleEpicycleTrace,
  type EpicycleTargetPoint,
} from '../core/epicycle';
import { detentToRadians } from '../core/math';
import type { RotorKinematics } from '../core/rotor';
import { SIGNAL_SHORT, type CircuitEval, type GameState, type LevelDef } from '../core/types';
import { getClutchPosition, type BoardGeometry } from './geometry';
import { THEME } from './theme';

/** Draw a detailed spoked brass spur gear rotating at `angle`. */
export function drawSpurGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  teeth: number,
  angle: number,
  engaged: boolean
): void {
  const innerR = outerR * 0.78;
  const hubR = outerR * 0.30;
  const step = (Math.PI * 2) / teeth;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = engaged ? 0.92 : 0.38;

  // Gear tooth silhouette
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.42;
    const a3 = a0 + step * 0.68;
    const a4 = a0 + step * 0.88;
    if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-outerR * 0.2, -outerR * 0.2, 1, 0, 0, outerR);
  if (engaged) {
    grad.addColorStop(0, '#f3d796');
    grad.addColorStop(0.55, '#b58d4b');
    grad.addColorStop(1, '#5d421d');
  } else {
    grad.addColorStop(0, '#6e7688');
    grad.addColorStop(1, '#262d3b');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = engaged ? 'rgba(255, 238, 186, 0.45)' : 'rgba(130, 140, 160, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Hollow spoke cutouts
  const spokes = 4;
  ctx.fillStyle = '#0c101a';
  for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (innerR * 0.54), Math.sin(a) * (innerR * 0.54), innerR * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center axle pin
  ctx.beginPath();
  ctx.arc(0, 0, hubR, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1d26';
  ctx.fill();
  ctx.strokeStyle = engaged ? THEME.brassLight : '#6a7283';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, hubR * 0.38), 0, Math.PI * 2);
  ctx.fillStyle = engaged ? THEME.posCore : '#8b92a3';
  ctx.fill();

  ctx.restore();
}

/**
 * Draw mechanically coupled brass epicycle arms mounted on carrier rings,
 * faint engraved epitrochoid locus guides, rotating pivot pinions,
 * and live contact-engagement arcs when an arm tip aligns near a bridge or node.
 */
export function drawEpicycleArms(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  geom: BoardGeometry,
  displayAngles: Record<string, number>,
  getKinematics: (ringId: string) => RotorKinematics | null,
  reducedMotion: boolean
): void {
  const arms = createEpicycleArmsForLevel(level);
  if (arms.length === 0) return;

  // Gather world contact targets from fixed radial bridge junctions
  const targets: EpicycleTargetPoint[] = [];
  for (const bridge of level.bridges) {
    const a = detentToRadians(bridge.worldAngle, level.detents);
    const toLayout = geom.ringById[bridge.toRingId];
    if (toLayout) {
      targets.push({
        id: `${bridge.id}:to`,
        x: geom.cx + Math.cos(a) * toLayout.radius,
        y: geom.cy + Math.sin(a) * toLayout.radius,
      });
    }
  }

  for (const arm of arms) {
    const carrier = geom.ringById[arm.mountRingId];
    if (!carrier) continue;

    const carrierAngle = displayAngles[arm.mountRingId] ?? 0;
    const carrierOmega = getKinematics(arm.mountRingId)?.angularVelocity ?? 0;
    const armLen = Math.max(18, geom.maxRadius * arm.armLengthRatio * 0.62);

    // 1. Subtle engraved epitrochoid locus guide curve
    const trace = sampleEpicycleTrace(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      64
    );
    ctx.save();
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle =
      arm.polarity === 'pos'
        ? 'rgba(230, 196, 120, 0.14)'
        : 'rgba(40, 216, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Compute exact epicycle pose & mechanical contacts
    const pose = computeEpicyclePose(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      carrierAngle,
      carrierOmega,
      targets,
      Math.max(16, geom.maxRadius * 0.068)
    );

    const bestContact = pose.contacts[0];
    const accentGlow = arm.polarity === 'pos' ? THEME.posGlow : THEME.negGlow;
    const accentCore = arm.polarity === 'pos' ? THEME.posCore : THEME.negCore;

    // 3. Tapered slotted brass epicycle arm
    ctx.save();
    ctx.translate(pose.pivotX, pose.pivotY);
    ctx.rotate(pose.armWorldAngleRad);

    ctx.beginPath();
    ctx.moveTo(-4, -4.2);
    ctx.lineTo(armLen, -2.0);
    ctx.lineTo(armLen, 2.0);
    ctx.lineTo(-4, 4.2);
    ctx.closePath();
    const armGrad = ctx.createLinearGradient(0, -4, 0, 4);
    armGrad.addColorStop(0, '#f3d796');
    armGrad.addColorStop(0.55, '#b58d4b');
    armGrad.addColorStop(1, '#5b4322');
    ctx.fillStyle = armGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Decorative machined lightening slot down the arm
    if (armLen > 24) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      ctx.beginPath();
      ctx.roundRect(armLen * 0.24, -1.1, armLen * 0.50, 2.2, 1.1);
      ctx.fill();
    }
    ctx.restore();

    // 4. Tiny rotating planetary pinion gear at the pivot mount
    drawSpurGear(
      ctx,
      pose.pivotX,
      pose.pivotY,
      Math.max(6.5, carrier.halfWidth * 0.52),
      8,
      pose.armWorldAngleRad * 0.8,
      true
    );

    // 5. Contact engagement glow arc if tip nears/engages a bridge target
    if (bestContact && !reducedMotion) {
      const target = targets.find((t) => t.id === bestContact.targetId);
      if (target) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pose.tipX, pose.tipY);
        ctx.lineTo(target.x, target.y);
        ctx.strokeStyle = bestContact.engaged ? accentCore : accentGlow;
        ctx.globalAlpha = bestContact.engaged ? 0.85 : bestContact.proximity * 0.55;
        ctx.lineWidth = bestContact.engaged ? 2.2 : 1.2;
        ctx.setLineDash(bestContact.engaged ? [] : [3, 4]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Glowing jewel contact stylus at the arm tip
    ctx.save();
    ctx.beginPath();
    ctx.arc(pose.tipX, pose.tipY, bestContact?.engaged ? 4.8 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = bestContact?.engaged ? '#ffffff' : accentCore;
    ctx.shadowColor = accentGlow;
    ctx.shadowBlur = bestContact?.engaged ? 14 : 7;
    ctx.fill();
    ctx.strokeStyle = THEME.brassLight;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
}

/** Draw mechanical meshing gears along coupled gear links driven by ring display angles. */
export function drawGearTrains(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  state: GameState,
  geom: BoardGeometry,
  displayAngles: Record<string, number>
): void {
  for (const link of level.gearLinks) {
    const engaged = state.clutches[link.id] ?? false;
    const pos = getClutchPosition(level, geom, link.id);
    const rA = geom.ringById[link.driverRingId];
    const rB = geom.ringById[link.drivenRingId];
    if (!pos || !rA || !rB) continue;

    const angle = Math.atan2(pos.y - geom.cy, pos.x - geom.cx);
    const xA = geom.cx + Math.cos(angle) * rA.radius;
    const yA = geom.cy + Math.sin(angle) * rA.radius;
    const xB = geom.cx + Math.cos(angle) * rB.radius;
    const yB = geom.cy + Math.sin(angle) * rB.radius;

    // Connecting linkage strut
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.setLineDash(engaged ? [] : [4, 5]);
    ctx.strokeStyle = engaged ? 'rgba(230, 200, 133, 0.52)' : 'rgba(130, 136, 150, 0.25)';
    ctx.lineWidth = engaged ? 5 : 2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Animated meshing idler spur gear placed between rings (offset gently if disengaged)
    const gapDist = Math.abs(rB.radius - rA.radius);
    const gearR = Math.max(10, Math.min(gapDist * 0.36, geom.maxRadius * 0.068));
    const driverAngle = displayAngles[link.driverRingId] ?? 0;
    const idlerSpin = -driverAngle * (link.multiplier === -1 ? 2.4 : 1.8 * link.multiplier);
    const pullOffset = engaged ? 0 : -Math.max(4, gearR * 0.25);

    const gx = geom.cx + Math.cos(angle) * ((rA.radius + rB.radius) / 2 + pullOffset);
    const gy = geom.cy + Math.sin(angle) * ((rA.radius + rB.radius) / 2 + pullOffset);

    drawSpurGear(ctx, gx, gy, gearR, Math.abs(link.multiplier) > 1 ? 12 : 10, idlerSpin, engaged);
  }
}

/** Draw twin spring-loaded copper contact brush calipers where a bridge meets a ring track. */
export function drawBrushCaliper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radialAngle: number,
  active: boolean,
  maxRadius: number
): void {
  const size = Math.max(5.5, maxRadius * 0.022);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(radialAngle);

  // Caliper body
  ctx.fillStyle = active ? '#c99848' : '#3a342a';
  ctx.strokeStyle = active ? '#ffe8a8' : 'rgba(181, 141, 75, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.rect(-size * 0.65, -size * 1.1, size * 1.3, size * 2.2);
  ctx.fill();
  ctx.stroke();

  // Rivet dots
  ctx.fillStyle = active ? '#fff3c4' : '#7a7262';
  ctx.beginPath();
  ctx.arc(0, -size * 0.62, Math.max(1.2, size * 0.2), 0, Math.PI * 2);
  ctx.arc(0, size * 0.62, Math.max(1.2, size * 0.2), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw mechanically coupled brass epicycle arms mounted on carrier rings,
 * faint engraved epitrochoid locus guides, rotating pivot pinions,
 * and live contact-engagement arcs when an arm tip aligns near a bridge or node.
 */
export function drawEpicycleArms(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  geom: BoardGeometry,
  displayAngles: Record<string, number>,
  getKinematics: (ringId: string) => RotorKinematics | null,
  reducedMotion: boolean
): void {
  const arms = createEpicycleArmsForLevel(level);
  if (arms.length === 0) return;

  // Gather world contact targets from fixed radial bridge junctions
  const targets: EpicycleTargetPoint[] = [];
  for (const bridge of level.bridges) {
    const a = detentToRadians(bridge.worldAngle, level.detents);
    const toLayout = geom.ringById[bridge.toRingId];
    if (toLayout) {
      targets.push({
        id: `${bridge.id}:to`,
        x: geom.cx + Math.cos(a) * toLayout.radius,
        y: geom.cy + Math.sin(a) * toLayout.radius,
      });
    }
  }

  for (const arm of arms) {
    const carrier = geom.ringById[arm.mountRingId];
    if (!carrier) continue;

    const carrierAngle = displayAngles[arm.mountRingId] ?? 0;
    const carrierOmega = getKinematics(arm.mountRingId)?.angularVelocity ?? 0;
    const armLen = Math.max(18, geom.maxRadius * arm.armLengthRatio * 0.62);

    // 1. Subtle engraved epitrochoid locus guide curve
    const trace = sampleEpicycleTrace(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      64
    );
    ctx.save();
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle =
      arm.polarity === 'pos'
        ? 'rgba(230, 196, 120, 0.14)'
        : 'rgba(40, 216, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Compute exact epicycle pose & mechanical contacts
    const pose = computeEpicyclePose(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      carrierAngle,
      carrierOmega,
      targets,
      Math.max(16, geom.maxRadius * 0.068)
    );

    const bestContact = pose.contacts[0];
    const accentGlow = arm.polarity === 'pos' ? THEME.posGlow : THEME.negGlow;
    const accentCore = arm.polarity === 'pos' ? THEME.posCore : THEME.negCore;

    // 3. Tapered slotted brass epicycle arm
    ctx.save();
    ctx.translate(pose.pivotX, pose.pivotY);
    ctx.rotate(pose.armWorldAngleRad);

    ctx.beginPath();
    ctx.moveTo(-4, -4.2);
    ctx.lineTo(armLen, -2.0);
    ctx.lineTo(armLen, 2.0);
    ctx.lineTo(-4, 4.2);
    ctx.closePath();
    const armGrad = ctx.createLinearGradient(0, -4, 0, 4);
    armGrad.addColorStop(0, '#f3d796');
    armGrad.addColorStop(0.55, '#b58d4b');
    armGrad.addColorStop(1, '#5b4322');
    ctx.fillStyle = armGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Decorative machined lightening slot down the arm
    if (armLen > 24) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      ctx.beginPath();
      ctx.roundRect(armLen * 0.24, -1.1, armLen * 0.50, 2.2, 1.1);
      ctx.fill();
    }
    ctx.restore();

    // 4. Tiny rotating planetary pinion gear at the pivot mount
    drawSpurGear(
      ctx,
      pose.pivotX,
      pose.pivotY,
      Math.max(6.5, carrier.halfWidth * 0.52),
      8,
      pose.armWorldAngleRad * 0.8,
      true
    );

    // 5. Contact engagement glow arc if tip nears/engages a bridge target
    if (bestContact && !reducedMotion) {
      const target = targets.find((t) => t.id === bestContact.targetId);
      if (target) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pose.tipX, pose.tipY);
        ctx.lineTo(target.x, target.y);
        ctx.strokeStyle = bestContact.engaged ? accentCore : accentGlow;
        ctx.globalAlpha = bestContact.engaged ? 0.85 : bestContact.proximity * 0.55;
        ctx.lineWidth = bestContact.engaged ? 2.2 : 1.2;
        ctx.setLineDash(bestContact.engaged ? [] : [3, 4]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Glowing jewel contact stylus at the arm tip
    ctx.save();
    ctx.beginPath();
    ctx.arc(pose.tipX, pose.tipY, bestContact?.engaged ? 4.8 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = bestContact?.engaged ? '#ffffff' : accentCore;
    ctx.shadowColor = accentGlow;
    ctx.shadowBlur = bestContact?.engaged ? 14 : 7;
    ctx.fill();
    ctx.strokeStyle = THEME.brassLight;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
}

/** Draw rotating counter-aligned armillary gimbal ellipses & rays on the Solar Core Hub. */
export function drawArmillaryHub(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  circuit: CircuitEval,
  geom: BoardGeometry,
  time: number,
  reducedMotion: boolean
): void {
  const { cx, cy, hubRadius } = geom;
  const isPos = circuit.hubPolarity === 'pos';
  const isShort = circuit.hubSignal === SIGNAL_SHORT;
  const mainGlow = isShort ? THEME.shortGlow : isPos ? THEME.posGlow : THEME.negGlow;
  const mainCore = isShort ? THEME.shortCore : isPos ? THEME.posCore : THEME.negCore;
  const t = reducedMotion ? 0 : time;
  const pulse = reducedMotion ? 1 : 0.94 + 0.08 * Math.sin(time * 3.6);

  ctx.save();
  // Ambient radiant aura
  const aura = ctx.createRadialGradient(cx, cy, hubRadius * 0.2, cx, cy, hubRadius * 1.55);
  aura.addColorStop(0, isShort ? THEME.shortSoft : isPos ? THEME.posSoft : THEME.negSoft);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius * 1.55, 0, Math.PI * 2);
  ctx.fill();

  // Rotating subtle solar corona ticks
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * (isPos ? 0.28 : -0.28));
  const rays = 12;
  ctx.strokeStyle = isPos ? 'rgba(255, 210, 107, 0.34)' : 'rgba(140, 244, 255, 0.34)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * hubRadius * 0.92, Math.sin(a) * hubRadius * 0.92);
    ctx.lineTo(Math.cos(a) * hubRadius * (i % 2 === 0 ? 1.16 : 1.05), Math.sin(a) * hubRadius * (i % 2 === 0 ? 1.16 : 1.05));
    ctx.stroke();
  }
  ctx.restore();

  // Outer machined brass housing
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius * 0.92, 0, Math.PI * 2);
  ctx.fillStyle = '#121825';
  ctx.fill();
  ctx.strokeStyle = THEME.brassLight;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Twin counter-rotating armillary gimbal ellipses inside the bezel
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(230, 200, 133, 0.34)';
  ctx.lineWidth = 1.2;

  ctx.save();
  ctx.rotate(t * 0.45);
  ctx.beginPath();
  ctx.ellipse(0, 0, hubRadius * 0.81, hubRadius * 0.40, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(-t * 0.35 + Math.PI / 3);
  ctx.beginPath();
  ctx.ellipse(0, 0, hubRadius * 0.81, hubRadius * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Auto-commutator dashed indicator ring
  const hubComm = level.hubCommutatorId
    ? level.commutators.find((c) => c.id === level.hubCommutatorId)
    : undefined;
  if (hubComm?.autoPeriod) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-t * 0.65);
    ctx.beginPath();
    ctx.arc(0, 0, hubRadius * 0.77, 0, Math.PI * 2);
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = mainCore;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Luminous plasma core sphere
  const orbGrad = ctx.createRadialGradient(
    cx - hubRadius * 0.14,
    cy - hubRadius * 0.14,
    2,
    cx,
    cy,
    hubRadius * 0.62 * pulse
  );
  orbGrad.addColorStop(0, '#ffffff');
  orbGrad.addColorStop(0.36, mainCore);
  orbGrad.addColorStop(1, mainGlow);
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius * 0.56 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = orbGrad;
  ctx.shadowColor = mainGlow;
  ctx.shadowBlur = 24;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Polarity glyph (+ / âˆ’)
  ctx.fillStyle = '#141007';
  ctx.font = `900 ${Math.round(hubRadius * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPos ? '+' : 'âˆ’', cx, cy + 1);

  if (hubComm?.autoPeriod) {
    ctx.fillStyle = THEME.brassLight;
    ctx.font = `700 ${Math.max(8.5, Math.round(hubRadius * 0.17))}px system-ui, sans-serif`;
    ctx.fillText('AUTO', cx, cy + hubRadius * 0.73);
  }

  // Contact bridge rivets at hub azimuths
  for (const bridge of level.bridges) {
    if (bridge.fromRingId !== 'hub') continue;
    const a = detentToRadians(bridge.worldAngle, level.detents);
    const rx = cx + Math.cos(a) * hubRadius * 0.90;
    const ry = cy + Math.sin(a) * hubRadius * 0.90;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(3, hubRadius * 0.08), 0, Math.PI * 2);
    ctx.fillStyle = mainCore;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draw mechanically coupled brass epicycle arms mounted on carrier rings,
 * faint engraved epitrochoid locus guides, rotating pivot pinions,
 * and live contact-engagement arcs when an arm tip aligns near a bridge or node.
 */
export function drawEpicycleArms(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  geom: BoardGeometry,
  displayAngles: Record<string, number>,
  getKinematics: (ringId: string) => RotorKinematics | null,
  reducedMotion: boolean
): void {
  const arms = createEpicycleArmsForLevel(level);
  if (arms.length === 0) return;

  // Gather world contact targets from fixed radial bridge junctions
  const targets: EpicycleTargetPoint[] = [];
  for (const bridge of level.bridges) {
    const a = detentToRadians(bridge.worldAngle, level.detents);
    const toLayout = geom.ringById[bridge.toRingId];
    if (toLayout) {
      targets.push({
        id: `${bridge.id}:to`,
        x: geom.cx + Math.cos(a) * toLayout.radius,
        y: geom.cy + Math.sin(a) * toLayout.radius,
      });
    }
  }

  for (const arm of arms) {
    const carrier = geom.ringById[arm.mountRingId];
    if (!carrier) continue;

    const carrierAngle = displayAngles[arm.mountRingId] ?? 0;
    const carrierOmega = getKinematics(arm.mountRingId)?.angularVelocity ?? 0;
    const armLen = Math.max(18, geom.maxRadius * arm.armLengthRatio * 0.62);

    // 1. Subtle engraved epitrochoid locus guide curve
    const trace = sampleEpicycleTrace(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      64
    );
    ctx.save();
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle =
      arm.polarity === 'pos'
        ? 'rgba(230, 196, 120, 0.14)'
        : 'rgba(40, 216, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Compute exact epicycle pose & mechanical contacts
    const pose = computeEpicyclePose(
      arm,
      level.detents,
      geom.cx,
      geom.cy,
      carrier.radius,
      armLen,
      carrierAngle,
      carrierOmega,
      targets,
      Math.max(16, geom.maxRadius * 0.068)
    );

    const bestContact = pose.contacts[0];
    const accentGlow = arm.polarity === 'pos' ? THEME.posGlow : THEME.negGlow;
    const accentCore = arm.polarity === 'pos' ? THEME.posCore : THEME.negCore;

    // 3. Tapered slotted brass epicycle arm
    ctx.save();
    ctx.translate(pose.pivotX, pose.pivotY);
    ctx.rotate(pose.armWorldAngleRad);

    ctx.beginPath();
    ctx.moveTo(-4, -4.2);
    ctx.lineTo(armLen, -2.0);
    ctx.lineTo(armLen, 2.0);
    ctx.lineTo(-4, 4.2);
    ctx.closePath();
    const armGrad = ctx.createLinearGradient(0, -4, 0, 4);
    armGrad.addColorStop(0, '#f3d796');
    armGrad.addColorStop(0.55, '#b58d4b');
    armGrad.addColorStop(1, '#5b4322');
    ctx.fillStyle = armGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 198, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Decorative machined lightening slot down the arm
    if (armLen > 24) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      ctx.beginPath();
      ctx.roundRect(armLen * 0.24, -1.1, armLen * 0.50, 2.2, 1.1);
      ctx.fill();
    }
    ctx.restore();

    // 4. Tiny rotating planetary pinion gear at the pivot mount
    drawSpurGear(
      ctx,
      pose.pivotX,
      pose.pivotY,
      Math.max(6.5, carrier.halfWidth * 0.52),
      8,
      pose.armWorldAngleRad * 0.8,
      true
    );

    // 5. Contact engagement glow arc if tip nears/engages a bridge target
    if (bestContact && !reducedMotion) {
      const target = targets.find((t) => t.id === bestContact.targetId);
      if (target) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pose.tipX, pose.tipY);
        ctx.lineTo(target.x, target.y);
        ctx.strokeStyle = bestContact.engaged ? accentCore : accentGlow;
        ctx.globalAlpha = bestContact.engaged ? 0.85 : bestContact.proximity * 0.55;
        ctx.lineWidth = bestContact.engaged ? 2.2 : 1.2;
        ctx.setLineDash(bestContact.engaged ? [] : [3, 4]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Glowing jewel contact stylus at the arm tip
    ctx.save();
    ctx.beginPath();
    ctx.arc(pose.tipX, pose.tipY, bestContact?.engaged ? 4.8 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = bestContact?.engaged ? '#ffffff' : accentCore;
    ctx.shadowColor = accentGlow;
    ctx.shadowBlur = bestContact?.engaged ? 14 : 7;
    ctx.fill();
    ctx.strokeStyle = THEME.brassLight;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
}
