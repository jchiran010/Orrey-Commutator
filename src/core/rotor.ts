import { shortestAngleDelta } from './math';

export type RotorDirection = 'cw' | 'ccw' | 'idle';

export interface RotorConfig {
  /** Spring stiffness driving rotor toward target detent angle (s^-2). */
  stiffness: number;
  /** Angular damping coefficient preventing endless oscillation (s^-1). */
  damping: number;
  /** Hard speed cap in radians per second. */
  maxSpeedRadPerSec: number;
  /** Minimum speed threshold considered moving (rad/s). */
  idleSpeedEpsilon: number;
  /** Angle snap threshold when settling onto a detent (rad). */
  angleEpsilon: number;
}

export const DEFAULT_ROTOR_CONFIG: RotorConfig = {
  stiffness: 185,
  damping: 22,
  maxSpeedRadPerSec: Math.PI * 5, // 150 RPM peak mechanical snap speed
  idleSpeedEpsilon: 0.015,
  angleEpsilon: 0.001,
};

export interface RotorState {
  id: string;
  angleRad: number;
  targetAngleRad: number;
  /** Signed angular velocity in rad/s (+ CW, - CCW). */
  angularVelocity: number;
  direction: RotorDirection;
  /** Cumulative absolute radians rotated. */
  totalDistanceRad: number;
  settled: boolean;
}

export interface RotorKinematics {
  id: string;
  angleRad: number;
  targetAngleRad: number;
  angularVelocity: number;
  direction: RotorDirection;
  rpm: number;
  degPerSec: number;
  totalDistanceRad: number;
  settled: boolean;
}

export interface PointKinematics {
  x: number;
  y: number;
  tangentialSpeed: number;
  vx: number;
  vy: number;
}

const TWO_PI = Math.PI * 2;
const RAD_TO_DEG = 180 / Math.PI;
const RAD_SEC_TO_RPM = 60 / TWO_PI;

function normalizeRad(a: number): number {
  return ((a % TWO_PI) + TWO_PI) % TWO_PI;
}

export function velocityToDirection(
  omega: number,
  epsilon = DEFAULT_ROTOR_CONFIG.idleSpeedEpsilon
): RotorDirection {
  if (Math.abs(omega) <= epsilon) return 'idle';
  return omega > 0 ? 'cw' : 'ccw';
}

export function radPerSecToRpm(omega: number): number {
  return Math.abs(omega) * RAD_SEC_TO_RPM;
}

export function radPerSecToDegPerSec(omega: number): number {
  return Math.abs(omega) * RAD_TO_DEG;
}

/** Create a rotor initialized at a given angle with zero velocity. */
export function createRotorState(id: string, initialAngleRad: number): RotorState {
  const norm = normalizeRad(initialAngleRad);
  return {
    id,
    angleRad: norm,
    targetAngleRad: norm,
    angularVelocity: 0,
    direction: 'idle',
    totalDistanceRad: 0,
    settled: true,
  };
}

/** Set a rotor's target angle (shortest-arc detent destination). */
export function setRotorTarget(rotor: RotorState, targetAngleRad: number): void {
  rotor.targetAngleRad = normalizeRad(targetAngleRad);
  const err = shortestAngleDelta(rotor.angleRad, rotor.targetAngleRad);
  if (Math.abs(err) > DEFAULT_ROTOR_CONFIG.angleEpsilon) {
    rotor.settled = false;
  }
}

/** Immediately snap a rotor to its target angle and stop its velocity. */
export function snapRotor(rotor: RotorState, angleRad?: number): void {
  const target = normalizeRad(angleRad ?? rotor.targetAngleRad);
  rotor.angleRad = target;
  rotor.targetAngleRad = target;
  rotor.angularVelocity = 0;
  rotor.direction = 'idle';
  rotor.settled = true;
}

/**
 * Advance a single rotor by `dt` seconds using a damped spring-damper solver
 * along the shortest circular arc to `targetAngleRad`.
 */
export function stepRotor(
  rotor: RotorState,
  dt: number,
  config: RotorConfig = DEFAULT_ROTOR_CONFIG
): RotorKinematics {
  if (!Number.isFinite(dt) || dt <= 0) return getRotorKinematics(rotor);

  const error = shortestAngleDelta(rotor.angleRad, rotor.targetAngleRad);

  if (Math.abs(error) <= config.angleEpsilon && Math.abs(rotor.angularVelocity) <= config.idleSpeedEpsilon) {
    rotor.angleRad = rotor.targetAngleRad;
    rotor.angularVelocity = 0;
    rotor.direction = 'idle';
    rotor.settled = true;
    return getRotorKinematics(rotor);
  }

  // Semi-implicit Euler spring-damper: alpha = k * error - c * omega
  const accel = config.stiffness * error - config.damping * rotor.angularVelocity;
  let nextOmega = rotor.angularVelocity + accel * dt;

  // Clamp peak angular speed
  if (nextOmega > config.maxSpeedRadPerSec) nextOmega = config.maxSpeedRadPerSec;
  else if (nextOmega < -config.maxSpeedRadPerSec) nextOmega = -config.maxSpeedRadPerSec;

  const deltaAngle = nextOmega * dt;
  rotor.angleRad = normalizeRad(rotor.angleRad + deltaAngle);
  rotor.angularVelocity = nextOmega;
  rotor.totalDistanceRad += Math.abs(deltaAngle);
  rotor.direction = velocityToDirection(nextOmega, config.idleSpeedEpsilon);

  const postError = shortestAngleDelta(rotor.angleRad, rotor.targetAngleRad);
  if (Math.abs(postError) <= config.angleEpsilon && Math.abs(nextOmega) <= config.idleSpeedEpsilon) {
    rotor.angleRad = rotor.targetAngleRad;
    rotor.angularVelocity = 0;
    rotor.direction = 'idle';
    rotor.settled = true;
  } else {
    rotor.settled = false;
  }

  return getRotorKinematics(rotor);
}

/** Extract derived speed, direction, RPM, and deg/s telemetry for a rotor. */
export function getRotorKinematics(rotor: RotorState): RotorKinematics {
  return {
    id: rotor.id,
    angleRad: rotor.angleRad,
    targetAngleRad: rotor.targetAngleRad,
    angularVelocity: rotor.angularVelocity,
    direction: rotor.direction,
    rpm: radPerSecToRpm(rotor.angularVelocity),
    degPerSec: radPerSecToDegPerSec(rotor.angularVelocity),
    totalDistanceRad: rotor.totalDistanceRad,
    settled: rotor.settled,
  };
}

/** Compute exact driven rotor velocity & direction across a gear ratio multiplier. */
export function computeCoupledVelocity(
  driverOmega: number,
  multiplier: number
): { omega: number; rpm: number; direction: RotorDirection } {
  const omega = driverOmega * multiplier;
  return {
    omega,
    rpm: radPerSecToRpm(omega),
    direction: velocityToDirection(omega),
  };
}

/**
 * Compute world position and tangential velocity vector (v = omega * r)
 * for a node mounted at `localAngleRad` and `radius` on a spinning rotor.
 */
export function rotorPointKinematics(
  cx: number,
  cy: number,
  radius: number,
  rotorAngleRad: number,
  localAngleRad: number,
  omega: number
): PointKinematics {
  const worldAngle = -Math.PI / 2 + rotorAngleRad + localAngleRad;
  const x = cx + Math.cos(worldAngle) * radius;
  const y = cy + Math.sin(worldAngle) * radius;
  // Derivative of (cos(theta), sin(theta)) is (-sin(theta), cos(theta)) * omega * r
  const vx = -Math.sin(worldAngle) * radius * omega;
  const vy = Math.cos(worldAngle) * radius * omega;
  return {
    x,
    y,
    vx,
    vy,
    tangentialSpeed: Math.abs(omega) * radius,
  };
}

/** Manages a dictionary of synchronized spinning rotors (one per ring). */
export class RotorSystem {
  private rotors = new Map<string, RotorState>();
  private config: RotorConfig;

  constructor(config: RotorConfig = DEFAULT_ROTOR_CONFIG) {
    this.config = { ...config };
  }

  public setSpeedScale(scale: number): void {
    const safe = Math.max(0.5, Math.min(2.5, scale));
    this.config = {
      ...DEFAULT_ROTOR_CONFIG,
      stiffness: DEFAULT_ROTOR_CONFIG.stiffness * safe * safe,
      damping: DEFAULT_ROTOR_CONFIG.damping * safe,
      maxSpeedRadPerSec: DEFAULT_ROTOR_CONFIG.maxSpeedRadPerSec * safe,
    };
  }

  public syncTargets(targets: Record<string, number>, instant = false): void {
    const seen = new Set<string>();
    for (const [id, angle] of Object.entries(targets)) {
      seen.add(id);
      let r = this.rotors.get(id);
      if (!r) {
        r = createRotorState(id, angle);
        this.rotors.set(id, r);
      } else if (instant) {
        snapRotor(r, angle);
      } else {
        setRotorTarget(r, angle);
      }
    }
    for (const id of this.rotors.keys()) {
      if (!seen.has(id)) this.rotors.delete(id);
    }
  }

  public snapAll(targets: Record<string, number>): void {
    this.rotors.clear();
    for (const [id, angle] of Object.entries(targets)) {
      this.rotors.set(id, createRotorState(id, angle));
    }
  }

  public step(dt: number, instant = false): void {
    for (const rotor of this.rotors.values()) {
      if (instant) snapRotor(rotor);
      else stepRotor(rotor, dt, this.config);
    }
  }

  public getAngles(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, r] of this.rotors.entries()) out[id] = r.angleRad;
    return out;
  }

  public getKinematics(id: string): RotorKinematics | null {
    const r = this.rotors.get(id);
    return r ? getRotorKinematics(r) : null;
  }

  public getAllKinematics(): RotorKinematics[] {
    return Array.from(this.rotors.values()).map(getRotorKinematics);
  }
}
