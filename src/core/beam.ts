export type BalanceZone = 'safe' | 'caution' | 'danger';

export interface BeamConfig {
  /** Maximum inclination angle (radians). Default ~28°. */
  maxInclinationRad: number;
  /** Effective gravity acceleration scaled to normalized [-1, +1] beam units/s^2. */
  gravityAccel: number;
  /** Rolling friction / damping coefficient (s^-1). */
  damping: number;
  /** Restitution bounce factor when hitting a brass end-stop. */
  stopRestitution: number;
  /** Spring stiffness pulling beam toward targetInclinationRad (s^-2). */
  beamStiffness: number;
  /** Beam angular damping (s^-1). */
  beamDamping: number;
  /** Half-width of center Safe Balance Zone in normalized units. */
  safeHalfWidth: number;
  /** Half-width of Caution Zone before Danger end-stops. */
  cautionHalfWidth: number;
  /** Impact speed threshold that flags a hard stop collision. */
  hardImpactSpeed: number;
}

export const DEFAULT_BEAM_CONFIG: BeamConfig = {
  maxInclinationRad: (28 * Math.PI) / 180,
  gravityAccel: 3.6,
  damping: 2.1,
  stopRestitution: 0.32,
  beamStiffness: 90,
  beamDamping: 14,
  safeHalfWidth: 0.42,
  cautionHalfWidth: 0.76,
  hardImpactSpeed: 1.4,
};

export interface TiltingBeamState {
  /** Current beam inclination in radians (+ right end down, - left end down). */
  inclinationRad: number;
  /** Target inclination in radians. */
  targetInclinationRad: number;
  /** Beam angular velocity (rad/s). */
  inclinationVelocity: number;
  /** Crystal normalized position along the beam in [-1, +1] (0 = dead center). */
  crystalPos: number;
  /** Crystal 1D velocity along the beam (normalized units/s). */
  crystalVel: number;
  /** Current balance zone occupied by the crystal. */
  zone: BalanceZone;
  /** Seconds spent continuously inside the Safe Balance Zone. */
  safeHoldTimeSec: number;
  /** True when inside the safe zone and nearly stationary. */
  isBalanced: boolean;
  /** Count of hard impacts against the end-stops. */
  stopImpacts: number;
  /** Instantaneous gravity acceleration along slope (units/s^2). */
  slopeAccel: number;
}

export interface BeamGeometryResult {
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  crystalX: number;
  crystalY: number;
  inclinationDeg: number;
}

export function createTiltingBeamState(initialInclinationRad = 0): TiltingBeamState {
  return {
    inclinationRad: initialInclinationRad,
    targetInclinationRad: initialInclinationRad,
    inclinationVelocity: 0,
    crystalPos: 0,
    crystalVel: 0,
    zone: 'safe',
    safeHoldTimeSec: 0,
    isBalanced: true,
    stopImpacts: 0,
    slopeAccel: 0,
  };
}

export function resetTiltingBeam(beam: TiltingBeamState): void {
  Object.assign(beam, createTiltingBeamState(0));
}

export function classifyBalanceZone(
  pos: number,
  config: BeamConfig = DEFAULT_BEAM_CONFIG
): BalanceZone {
  const absPos = Math.abs(pos);
  if (absPos <= config.safeHalfWidth) return 'safe';
  if (absPos <= config.cautionHalfWidth) return 'caution';
  return 'danger';
}

export function setBeamTargetInclination(
  beam: TiltingBeamState,
  targetRad: number,
  config: BeamConfig = DEFAULT_BEAM_CONFIG
): void {
  beam.targetInclinationRad = Math.max(
    -config.maxInclinationRad,
    Math.min(config.maxInclinationRad, targetRad)
  );
}

/**
 * Advance beam inclination spring physics and crystal rolling kinematics:
 *   a_slope = g * sin(theta) - mu * v
 * Updates balance zone classification, safe hold timer, and end-stop collisions.
 */
export function stepTiltingBeam(
  beam: TiltingBeamState,
  dt: number,
  config: BeamConfig = DEFAULT_BEAM_CONFIG
): TiltingBeamState {
  if (!Number.isFinite(dt) || dt <= 0) return beam;

  // 1. Damped spring tracking target inclination
  const err = beam.targetInclinationRad - beam.inclinationRad;
  const beamAccel = config.beamStiffness * err - config.beamDamping * beam.inclinationVelocity;
  beam.inclinationVelocity += beamAccel * dt;
  beam.inclinationRad += beam.inclinationVelocity * dt;
  beam.inclinationRad = Math.max(
    -config.maxInclinationRad,
    Math.min(config.maxInclinationRad, beam.inclinationRad)
  );

  // 2. Crystal movement along inclined rail under gravity & rolling friction
  const gravityTerm = config.gravityAccel * Math.sin(beam.inclinationRad);
  const netAccel = gravityTerm - config.damping * beam.crystalVel;
  beam.slopeAccel = gravityTerm;

  beam.crystalVel += netAccel * dt;
  beam.crystalPos += beam.crystalVel * dt;

  // 3. End-stop clamping with damped restitution bounce
  if (beam.crystalPos > 1) {
    if (Math.abs(beam.crystalVel) >= config.hardImpactSpeed) beam.stopImpacts += 1;
    beam.crystalPos = 1;
    beam.crystalVel = -Math.abs(beam.crystalVel) * config.stopRestitution;
  } else if (beam.crystalPos < -1) {
    if (Math.abs(beam.crystalVel) >= config.hardImpactSpeed) beam.stopImpacts += 1;
    beam.crystalPos = -1;
    beam.crystalVel = Math.abs(beam.crystalVel) * config.stopRestitution;
  }

  // Gentle settle when essentially flat & motionless
  if (
    Math.abs(beam.inclinationRad) < 0.002 &&
    Math.abs(beam.crystalVel) < 0.005 &&
    Math.abs(gravityTerm) < 0.01
  ) {
    beam.crystalVel = 0;
  }

  // 4. Safe Balance Zone evaluation
  beam.zone = classifyBalanceZone(beam.crystalPos, config);
  if (beam.zone === 'safe') {
    beam.safeHoldTimeSec += dt;
    beam.isBalanced = Math.abs(beam.crystalVel) < 0.25;
  } else {
    beam.safeHoldTimeSec = 0;
    beam.isBalanced = false;
  }

  return beam;
}

/** Project normalized 1D beam coordinates onto 2D screen coordinates. */
export function computeBeamGeometry(
  beam: TiltingBeamState,
  cx: number,
  cy: number,
  halfLength: number
): BeamGeometryResult {
  const cos = Math.cos(beam.inclinationRad);
  const sin = Math.sin(beam.inclinationRad);
  return {
    leftX: cx - cos * halfLength,
    leftY: cy - sin * halfLength,
    rightX: cx + cos * halfLength,
    rightY: cy + sin * halfLength,
    crystalX: cx + cos * halfLength * beam.crystalPos,
    crystalY: cy + sin * halfLength * beam.crystalPos,
    inclinationDeg: (beam.inclinationRad * 180) / Math.PI,
  };
}
