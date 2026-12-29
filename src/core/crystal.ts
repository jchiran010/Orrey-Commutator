import type { LevelDef } from './types';

export type CrystalStatus = 'stable' | 'wobbling' | 'critical' | 'shattered';

export interface CrystalConfig {
  /** Restoring spring torque pulling crystal upright in cradle (s^-2). */
  restoreStiffness: number;
  /** Angular damping preventing endless rocking (s^-1). */
  damping: number;
  /** Coupling factor mapping carrier angular acceleration into tilt torque. */
  inertiaScale: number;
  /** Hard mechanical cradle lip limit (radians). */
  maxTiltRad: number;
  /** Normalized tilt fraction where wobbling starts. */
  wobbleThreshold: number;
  /** Normalized tilt fraction where stress damages integrity. */
  criticalThreshold: number;
  /** Integrity loss rate per second while beyond criticalThreshold. */
  damageRatePerSec: number;
  /** Gentle stability recovery rate when calm and upright. */
  calmRecoveryPerSec: number;
}

export const DEFAULT_CRYSTAL_CONFIG: CrystalConfig = {
  restoreStiffness: 64,
  damping: 7.5,
  inertiaScale: 0.018,
  maxTiltRad: Math.PI / 4, // 45 deg cradle limit
  wobbleThreshold: 0.28,
  criticalThreshold: 0.68,
  damageRatePerSec: 0.38,
  calmRecoveryPerSec: 0.04,
};

export interface CrystalPayloadState {
  mountRingId: string;
  mountLocalDetent: number;
  /** Current world position on canvas (updated each physics step). */
  x: number;
  y: number;
  worldAngleRad: number;
  /** Last observed carrier angular velocity (for computing acceleration). */
  prevCarrierOmega: number;
  /** Relative lean angle inside its gimballed brass cradle (radians). */
  tiltRad: number;
  /** Tilt angular velocity (rad/s). */
  tiltVelocity: number;
  /** Normalized balance score in [0, 1] (1 = perfectly upright). */
  balance: number;
  /** Current combined inertial + centrifugal stress in [0, 1]. */
  stress: number;
  /** Structural durability in [0, 1] (0 = shattered). */
  integrity: number;
  /** Discrete visual fracture count (0..3). */
  crackCount: number;
  status: CrystalStatus;
}

export function createCrystalPayload(level: LevelDef): CrystalPayloadState {
  const outerRing = level.rings[level.rings.length - 1];
  return {
    mountRingId: outerRing?.id ?? 'r0',
    mountLocalDetent: Math.floor((level.detents || 8) / 2),
    x: 0,
    y: 0,
    worldAngleRad: Math.PI / 2,
    prevCarrierOmega: 0,
    tiltRad: 0,
    tiltVelocity: 0,
    balance: 1,
    stress: 0,
    integrity: 1,
    crackCount: 0,
    status: 'stable',
  };
}

/** Reset crystal position, balance, and integrity cleanly (on level load / reset). */
export function resetCrystalPayload(crystal: CrystalPayloadState, level: LevelDef): void {
  const fresh = createCrystalPayload(level);
  Object.assign(crystal, fresh);
}

/**
 * Update crystal world coordinates (positioning) and gimbal balance physics
 * driven by the mounted carrier ring's angular velocity and acceleration.
 */
export function stepCrystalPayload(
  crystal: CrystalPayloadState,
  dt: number,
  detents: number,
  cx: number,
  cy: number,
  carrierRadius: number,
  carrierAngleRad: number,
  carrierOmega: number,
  config: CrystalConfig = DEFAULT_CRYSTAL_CONFIG
): CrystalPayloadState {
  // Update exact world positioning on the carrier ring
  const localRad = (crystal.mountLocalDetent / Math.max(1, detents)) * Math.PI * 2;
  const worldAngleRad = -Math.PI / 2 + carrierAngleRad + localRad;
  crystal.worldAngleRad = worldAngleRad;
  crystal.x = cx + Math.cos(worldAngleRad) * carrierRadius;
  crystal.y = cy + Math.sin(worldAngleRad) * carrierRadius;

  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(carrierOmega) || crystal.status === 'shattered') {
    crystal.prevCarrierOmega = Number.isFinite(carrierOmega) ? carrierOmega : 0;
    return crystal;
  }

  // Estimate carrier angular acceleration alpha = d(omega)/dt
  const alpha = Math.max(-180, Math.min(180, (carrierOmega - crystal.prevCarrierOmega) / dt));
  crystal.prevCarrierOmega = carrierOmega;

  // Gimbal pendulum dynamics: restoring torque - damping + inertial impulse
  const tiltAccel =
    -config.restoreStiffness * crystal.tiltRad -
    config.damping * crystal.tiltVelocity +
    config.inertiaScale * alpha;

  crystal.tiltVelocity += tiltAccel * dt;
  crystal.tiltRad += crystal.tiltVelocity * dt;

  // Clamp inside physical brass cradle lip and bounce gently
  if (crystal.tiltRad > config.maxTiltRad) {
    crystal.tiltRad = config.maxTiltRad;
    crystal.tiltVelocity = Math.min(0, -crystal.tiltVelocity * 0.35);
  } else if (crystal.tiltRad < -config.maxTiltRad) {
    crystal.tiltRad = -config.maxTiltRad;
    crystal.tiltVelocity = Math.max(0, -crystal.tiltVelocity * 0.35);
  }

  // Compute balance [0, 1] and combined inertial + centrifugal stress [0, 1]
  const normTilt = Math.min(1, Math.abs(crystal.tiltRad) / config.maxTiltRad);
  const centrifugalLoad = Math.min(0.45, (carrierOmega * carrierOmega) * 0.0025);
  crystal.stress = Math.min(1, normTilt + centrifugalLoad);
  crystal.balance = Math.max(0, Math.min(1, 1 - normTilt));

  // Structural integrity update
  if (normTilt >= config.criticalThreshold) {
    const excess = (normTilt - config.criticalThreshold) / (1 - config.criticalThreshold);
    crystal.integrity = Math.max(0, crystal.integrity - config.damageRatePerSec * (0.4 + excess) * dt);
  } else if (normTilt < config.wobbleThreshold && crystal.integrity > 0 && crystal.integrity < 1) {
    crystal.integrity = Math.min(1, crystal.integrity + config.calmRecoveryPerSec * dt);
  }

  crystal.crackCount =
    crystal.integrity <= 0
      ? 3
      : crystal.integrity < 0.38
      ? 2
      : crystal.integrity < 0.72
      ? 1
      : 0;

  // Classify payload stability status
  if (crystal.integrity <= 0) {
    crystal.status = 'shattered';
    crystal.balance = 0;
  } else if (normTilt >= config.criticalThreshold) {
    crystal.status = 'critical';
  } else if (normTilt >= config.wobbleThreshold || Math.abs(crystal.tiltVelocity) > 0.35) {
    crystal.status = 'wobbling';
  } else {
    crystal.status = 'stable';
  }

  return crystal;
}

/** Apply an external mechanical impulse shock (e.g., gear jam or short-circuit surge). */
export function applyCrystalShock(crystal: CrystalPayloadState, impulseVelocity: number): void {
  if (crystal.status === 'shattered') return;
  crystal.tiltVelocity += impulseVelocity;
  if (Math.abs(impulseVelocity) > 2.5) {
    crystal.integrity = Math.max(0, crystal.integrity - 0.14);
    crystal.crackCount =
      crystal.integrity <= 0 ? 3 : crystal.integrity < 0.38 ? 2 : crystal.integrity < 0.72 ? 1 : 0;
    if (crystal.integrity <= 0) crystal.status = 'shattered';
  }
}
