import type { LevelDef, Polarity } from './types';

export interface EpicycleArmDef {
  id: string;
  label: string;
  /** Carrier (deferent) ring ID the epicycle pivot is mounted onto. */
  mountRingId: string;
  /** Mounting offset on carrier ring in detents. */
  mountLocalDetent: number;
  /** Arm length relative to the carrier ring radius. */
  armLengthRatio: number;
  /** Epicycle rotation ratio relative to carrier ring angle (e.g. 2, -2, 3). */
  gearRatio: number;
  /** Phase offset added to the arm orientation (radians). */
  phaseOffsetRad: number;
  /** Polarity tint for the tip stylus. */
  polarity: Polarity;
}

export interface EpicycleTargetPoint {
  id: string;
  x: number;
  y: number;
}

export interface EpicycleContact {
  targetId: string;
  distance: number;
  /** Normalized engagement strength in [0, 1] where 1 = exact overlap. */
  proximity: number;
  engaged: boolean;
}

export interface EpicyclePose {
  id: string;
  pivotX: number;
  pivotY: number;
  pivotAngleRad: number;
  armWorldAngleRad: number;
  tipX: number;
  tipY: number;
  carrierOmega: number;
  /** Total angular velocity of the epicycle arm in world frame (rad/s). */
  armWorldOmega: number;
  /** Compound linear velocity of the tip stylus (px/s). */
  tipVx: number;
  tipVy: number;
  tipSpeed: number;
  contacts: EpicycleContact[];
}

/**
 * Compute exact pivot position, epicycle arm orientation, tip coordinates,
 * compound tangential velocity, and mechanical contacts for an epicycle arm.
 */
export function computeEpicyclePose(
  arm: EpicycleArmDef,
  detents: number,
  cx: number,
  cy: number,
  carrierRadius: number,
  armLength: number,
  carrierAngleRad: number,
  carrierOmega: number,
  targets: EpicycleTargetPoint[] = [],
  engageTolerance = 18
): EpicyclePose {
  const mountOffsetRad = (arm.mountLocalDetent / detents) * Math.PI * 2;
  // Base canvas angle puts detent 0 at -PI/2 (12 o'clock)
  const pivotAngleRad = -Math.PI / 2 + carrierAngleRad + mountOffsetRad;
  const pivotX = cx + Math.cos(pivotAngleRad) * carrierRadius;
  const pivotY = cy + Math.sin(pivotAngleRad) * carrierRadius;

  // Epicycle arm sweeps relative to carrier frame at gearRatio * carrierAngleRad
  const armWorldAngleRad =
    pivotAngleRad + arm.gearRatio * carrierAngleRad + arm.phaseOffsetRad;
  const tipX = pivotX + Math.cos(armWorldAngleRad) * armLength;
  const tipY = pivotY + Math.sin(armWorldAngleRad) * armLength;

  // Exact velocity derivatives:
  // v_pivot = (-sin(pivotA), cos(pivotA)) * carrierRadius * carrierOmega
  // v_rel   = (-sin(armA), cos(armA)) * armLength * (1 + gearRatio) * carrierOmega
  const armWorldOmega = (1 + arm.gearRatio) * carrierOmega;
  const pivotVx = -Math.sin(pivotAngleRad) * carrierRadius * carrierOmega;
  const pivotVy = Math.cos(pivotAngleRad) * carrierRadius * carrierOmega;
  const tipVx = pivotVx - Math.sin(armWorldAngleRad) * armLength * armWorldOmega;
  const tipVy = pivotVy + Math.cos(armWorldAngleRad) * armLength * armWorldOmega;
  const tipSpeed = Math.hypot(tipVx, tipVy);

  const contacts: EpicycleContact[] = [];
  const nearRadius = engageTolerance * 2.2;
  for (const t of targets) {
    const dist = Math.hypot(tipX - t.x, tipY - t.y);
    if (dist <= nearRadius) {
      const proximity = Math.max(0, Math.min(1, 1 - dist / nearRadius));
      contacts.push({
        targetId: t.id,
        distance: dist,
        proximity,
        engaged: dist <= engageTolerance,
      });
    }
  }
  contacts.sort((a, b) => a.distance - b.distance);

  return {
    id: arm.id,
    pivotX,
    pivotY,
    pivotAngleRad,
    armWorldAngleRad,
    tipX,
    tipY,
    carrierOmega,
    armWorldOmega,
    tipVx,
    tipVy,
    tipSpeed,
    contacts,
  };
}

/**
 * Sample the closed epitrochoid / hypocycloid locus traced by the epicycle arm tip
 * over one full carrier revolution (for rendering engraved brass guide tracks).
 */
export function sampleEpicycleTrace(
  arm: EpicycleArmDef,
  detents: number,
  cx: number,
  cy: number,
  carrierRadius: number,
  armLength: number,
  samples = 72
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const pose = computeEpicyclePose(arm, detents, cx, cy, carrierRadius, armLength, theta, 0);
    pts.push({ x: pose.tipX, y: pose.tipY });
  }
  return pts;
}

/**
 * Generate balanced decorative & mechanically coupled epicycle arms for any level.
 * Higher levels layer additional counter-sweeping harmonic arms.
 */
export function createEpicycleArmsForLevel(level: LevelDef): EpicycleArmDef[] {
  const arms: EpicycleArmDef[] = [];
  if (level.rings.length >= 1) {
    arms.push({
      id: `epi_${level.id}_0`,
      label: 'Primary Epicycle',
      mountRingId: level.rings[0].id,
      mountLocalDetent: 0,
      armLengthRatio: 0.24,
      gearRatio: 2,
      phaseOffsetRad: 0,
      polarity: 'pos',
    });
  }
  if (level.rings.length >= 2 && level.id === 2) {
    arms.push({
      id: `epi_${level.id}_1`,
      label: 'Finale Counter-Epicycle',
      mountRingId: level.rings[1].id,
      mountLocalDetent: Math.floor(level.detents / 2),
      armLengthRatio: 0.17,
      gearRatio: -2,
      phaseOffsetRad: Math.PI / 3,
      polarity: 'neg',
    });
  } else if (level.rings.length >= 3) {
    arms.push({
      id: `epi_${level.id}_1`,
      label: 'Harmonic Counter-Arm',
      mountRingId: level.rings[1].id,
      mountLocalDetent: Math.floor(level.detents / 2),
      armLengthRatio: 0.16,
      gearRatio: -2,
      phaseOffsetRad: Math.PI / 4,
      polarity: 'neg',
    });
  }
  if (level.rings.length >= 4 || level.id === 3 || level.id === 4) {
    arms.push({
      id: `epi_${level.id}_2`,
      label: level.id === 4 ? 'Storm Crown Epicycle' : 'Crown Epicycle',
      mountRingId: level.rings[Math.min(2, level.rings.length - 1)].id,
      mountLocalDetent: Math.floor(level.detents / 4),
      armLengthRatio: 0.13,
      gearRatio: level.id === 4 ? -3 : 3,
      phaseOffsetRad: Math.PI / 6,
      polarity: level.id === 4 ? 'neg' : 'pos',
    });
  }
  if (level.rings.length >= 4 && level.id >= 5) {
    arms.push({
      id: `epi_${level.id}_3`,
      label: 'Championship Outer Arm',
      mountRingId: level.rings[3].id,
      mountLocalDetent: Math.floor((level.detents * 3) / 4),
      armLengthRatio: 0.11,
      gearRatio: -4,
      phaseOffsetRad: Math.PI / 2,
      polarity: 'neg',
    });
  }
  return arms;
}
