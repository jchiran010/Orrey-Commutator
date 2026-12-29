import { circleCircleCollision } from './collision';
import type { LevelDef } from './types';

export type OrbitalPhase = 'prograde' | 'stationary' | 'retrograde';
export type ObstaclePattern = 'steady' | 'pulsed' | 'oscillating' | 'burst';

export interface RetrogradeArmDef {
  id: string;
  label: string;
  /** Orbit radius as a fraction of board maxRadius. */
  orbitRadiusRatio: number;
  /** Average forward prograde speed (rad/s). */
  progradeSpeed: number;
  /** Retrograde oscillation amplitude (rad). */
  retrogradeAmp: number;
  /** Retrograde modulation frequency (rad/s). */
  retrogradeFreq: number;
  /** Initial phase offset (rad). */
  phaseOffsetRad: number;
  /** Stylus hit radius ratio relative to maxRadius. */
  tipRadiusRatio: number;
}

export interface RetrogradeArmPose {
  id: string;
  angleRad: number;
  angularVelocity: number;
  phase: OrbitalPhase;
  orbitRadius: number;
  tipX: number;
  tipY: number;
  tipR: number;
}

export interface RotatingObstacleDef {
  id: string;
  label: string;
  orbitRadiusRatio: number;
  /** Angular width of the rotating obstacle vane (rad). */
  arcSpanRad: number;
  /** Base angular speed (rad/s). */
  speedRadPerSec: number;
  /** +1 CW, -1 CCW. */
  direction: 1 | -1;
  phaseOffsetRad: number;
  pattern: ObstaclePattern;
  /** Obstacle blade hit radius ratio relative to maxRadius. */
  hitRadiusRatio: number;
}

export interface RotatingObstaclePose {
  id: string;
  angleRad: number;
  arcStartRad: number;
  arcEndRad: number;
  angularVelocity: number;
  orbitRadius: number;
  x: number;
  y: number;
  hitR: number;
  pattern: ObstaclePattern;
  /** True during energized/active obstacle phase window. */
  active: boolean;
}

export interface RetrogradeCollision {
  armId: string;
  obstacleId: string;
  armPhase: OrbitalPhase;
  obstaclePattern: ObstaclePattern;
  contactX: number;
  contactY: number;
  overlap: number;
}

const STATIONARY_EPSILON = 0.04;

/**
 * Evaluate exact angular position, instantaneous velocity, and astronomical
 * phase (prograde / stationary / retrograde) for a retrograde planetary arm:
 *   theta(t) = w_pro * t - A * sin(w_mod * t + phi)
 *   omega(t) = w_pro - A * w_mod * cos(w_mod * t + phi)
 */
export function evaluateRetrogradeArm(
  def: RetrogradeArmDef,
  timeSec: number,
  cx: number,
  cy: number,
  maxRadius: number
): RetrogradeArmPose {
  const modArg = def.retrogradeFreq * timeSec + def.phaseOffsetRad;
  const angleRad = def.progradeSpeed * timeSec - def.retrogradeAmp * Math.sin(modArg);
  const angularVelocity =
    def.progradeSpeed - def.retrogradeAmp * def.retrogradeFreq * Math.cos(modArg);

  let phase: OrbitalPhase = 'stationary';
  if (angularVelocity > STATIONARY_EPSILON) phase = 'prograde';
  else if (angularVelocity < -STATIONARY_EPSILON) phase = 'retrograde';

  const orbitRadius = maxRadius * def.orbitRadiusRatio;
  const worldA = -Math.PI / 2 + angleRad;
  return {
    id: def.id,
    angleRad,
    angularVelocity,
    phase,
    orbitRadius,
    tipX: cx + Math.cos(worldA) * orbitRadius,
    tipY: cy + Math.sin(worldA) * orbitRadius,
    tipR: Math.max(5, maxRadius * def.tipRadiusRatio),
  };
}

/**
 * Evaluate rotating obstacle pose according to its clockwork timing pattern:
 * - steady: continuous constant rotation
 * - pulsed: escapement stop-and-go step-hold cadence
 * - oscillating: pendulum back-and-forth sweep across a guarded sector
 * - burst: alternating calm drift and rapid surge window
 */
export function evaluateRotatingObstacle(
  def: RotatingObstacleDef,
  timeSec: number,
  cx: number,
  cy: number,
  maxRadius: number
): RotatingObstaclePose {
  const t = Math.max(0, timeSec);
  let angleRad = def.phaseOffsetRad;
  let angularVelocity = def.speedRadPerSec * def.direction;
  let active = true;

  switch (def.pattern) {
    case 'steady': {
      angleRad = def.phaseOffsetRad + def.direction * def.speedRadPerSec * t;
      break;
    }
    case 'pulsed': {
      // 1-second escapement cycle: 0.55s move, 0.45s hold
      const cycle = Math.floor(t);
      const frac = t - cycle;
      const moveWindow = 0.55;
      const stepSpan = def.speedRadPerSec * 1.0;
      const easedFrac =
        frac < moveWindow ? 1 - Math.pow(1 - frac / moveWindow, 2) : 1;
      angleRad = def.phaseOffsetRad + def.direction * (cycle + easedFrac) * stepSpan;
      angularVelocity = frac < moveWindow ? def.direction * (stepSpan / moveWindow) : 0;
      active = frac < moveWindow;
      break;
    }
    case 'oscillating': {
      const amp = Math.max(0.45, def.arcSpanRad * 1.6);
      const freq = Math.max(0.5, def.speedRadPerSec);
      angleRad = def.phaseOffsetRad + amp * Math.sin(freq * t) * def.direction;
      angularVelocity = amp * freq * Math.cos(freq * t) * def.direction;
      active = true;
      break;
    }
    case 'burst': {
      // 2.4-second cycle: 1.6s slow drift (0.35x), 0.8s rapid surge (2.2x)
      const period = 2.4;
      const cycle = Math.floor(t / period);
      const frac = t - cycle * period;
      const driftDur = 1.6;
      const driftDist = def.speedRadPerSec * 0.35 * driftDur;
      const burstDist = def.speedRadPerSec * 2.2 * (period - driftDur);
      const totalPerCycle = driftDist + burstDist;
      const inCycle =
        frac < driftDur
          ? def.speedRadPerSec * 0.35 * frac
          : driftDist + def.speedRadPerSec * 2.2 * (frac - driftDur);
      angleRad = def.phaseOffsetRad + def.direction * (cycle * totalPerCycle + inCycle);
      angularVelocity = def.direction * def.speedRadPerSec * (frac < driftDur ? 0.35 : 2.2);
      active = frac >= driftDur;
      break;
    }
  }

  const orbitRadius = maxRadius * def.orbitRadiusRatio;
  const worldA = -Math.PI / 2 + angleRad;
  return {
    id: def.id,
    angleRad,
    arcStartRad: worldA - def.arcSpanRad / 2,
    arcEndRad: worldA + def.arcSpanRad / 2,
    angularVelocity,
    orbitRadius,
    x: cx + Math.cos(worldA) * orbitRadius,
    y: cy + Math.sin(worldA) * orbitRadius,
    hitR: Math.max(7, maxRadius * def.hitRadiusRatio),
    pattern: def.pattern,
    active,
  };
}

/** Detect active collisions between retrograde planetary arms and rotating obstacles. */
export function detectRetrogradeCollisions(
  arms: RetrogradeArmPose[],
  obstacles: RotatingObstaclePose[]
): RetrogradeCollision[] {
  const hits: RetrogradeCollision[] = [];
  for (const arm of arms) {
    for (const obs of obstacles) {
      const res = circleCircleCollision(
        { id: arm.id, x: arm.tipX, y: arm.tipY, r: arm.tipR },
        { id: obs.id, x: obs.x, y: obs.y, r: obs.hitR }
      );
      if (res.hit) {
        hits.push({
          armId: arm.id,
          obstacleId: obs.id,
          armPhase: arm.phase,
          obstaclePattern: obs.pattern,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: res.overlap,
        });
      }
    }
  }
  return hits;
}

/** Build progressive retrograde arm & rotating obstacle sets for Levels 1–5. */
export function createRetrogradeSetForLevel(level: LevelDef): {
  arms: RetrogradeArmDef[];
  obstacles: RotatingObstacleDef[];
} {
  if (level.id === 1) {
    return { arms: [], obstacles: [] };
  }

  const arms: RetrogradeArmDef[] = [
    {
      id: `retro_${level.id}_a`,
      label: 'Retrograde Probe',
      orbitRadiusRatio: 0.935,
      progradeSpeed: level.id === 4 ? 0.46 : level.id === 2 ? 0.36 : 0.28,
      retrogradeAmp: level.id === 4 ? 0.72 : level.id === 2 ? 0.54 : 0.42,
      retrogradeFreq: level.id === 4 ? 1.65 : level.id === 2 ? 1.25 : 1.05,
      phaseOffsetRad: 0,
      tipRadiusRatio: 0.022,
    },
  ];

  const obstacles: RotatingObstacleDef[] = [
    {
      id: `obs_${level.id}_a`,
      label: 'Escapement Vane',
      orbitRadiusRatio: 0.935,
      arcSpanRad: 0.26,
      speedRadPerSec: level.id === 4 ? 0.88 : level.id === 2 || level.id >= 5 ? 0.55 : 0.42,
      direction: -1,
      phaseOffsetRad: Math.PI,
      pattern: level.id === 2 || level.id === 4 || level.id >= 5 ? 'burst' : 'pulsed',
      hitRadiusRatio: 0.028,
    },
  ];

  if (level.id === 2) {
    arms.push({
      id: `retro_${level.id}_b`,
      label: 'Counter Retrograde Probe',
      orbitRadiusRatio: 0.935,
      progradeSpeed: -0.31,
      retrogradeAmp: 0.46,
      retrogradeFreq: 1.15,
      phaseOffsetRad: Math.PI,
      tipRadiusRatio: 0.020,
    });
    obstacles.push({
      id: `obs_${level.id}_b`,
      label: 'Pulsed Finale Vane',
      orbitRadiusRatio: 0.935,
      arcSpanRad: 0.22,
      speedRadPerSec: 0.52,
      direction: 1,
      phaseOffsetRad: Math.PI / 2,
      pattern: 'pulsed',
      hitRadiusRatio: 0.024,
    });
  } else if (level.id === 3) {
    arms.push({
      id: `retro_${level.id}_b`,
      label: 'Relay Counter Probe',
      orbitRadiusRatio: 0.935,
      progradeSpeed: -0.26,
      retrogradeAmp: 0.44,
      retrogradeFreq: 1.0,
      phaseOffsetRad: Math.PI,
      tipRadiusRatio: 0.020,
    });
    obstacles.push({
      id: `obs_${level.id}_b`,
      label: 'Oscillating Relay Vane',
      orbitRadiusRatio: 0.935,
      arcSpanRad: 0.24,
      speedRadPerSec: 0.56,
      direction: 1,
      phaseOffsetRad: Math.PI / 3,
      pattern: 'oscillating',
      hitRadiusRatio: 0.024,
    });
  } else if (level.id === 4) {
    arms.push({
      id: `retro_${level.id}_b`,
      label: 'Storm Counter Probe',
      orbitRadiusRatio: 0.935,
      progradeSpeed: -0.42,
      retrogradeAmp: 0.62,
      retrogradeFreq: 1.45,
      phaseOffsetRad: Math.PI,
      tipRadiusRatio: 0.021,
    });
    obstacles.push(
      {
        id: `obs_${level.id}_b`,
        label: 'Storm Pendulum Vane',
        orbitRadiusRatio: 0.935,
        arcSpanRad: 0.24,
        speedRadPerSec: 0.82,
        direction: 1,
        phaseOffsetRad: Math.PI / 3,
        pattern: 'oscillating',
        hitRadiusRatio: 0.025,
      },
      {
        id: `obs_${level.id}_c`,
        label: 'Storm Escapement Vane',
        orbitRadiusRatio: 0.935,
        arcSpanRad: 0.20,
        speedRadPerSec: 0.76,
        direction: 1,
        phaseOffsetRad: (Math.PI * 4) / 3,
        pattern: 'pulsed',
        hitRadiusRatio: 0.024,
      }
    );
  } else if (level.id >= 5) {
    arms.push(
      {
        id: `retro_${level.id}_b`,
        label: 'Championship Counter Probe',
        orbitRadiusRatio: 0.935,
        progradeSpeed: -0.46,
        retrogradeAmp: 0.66,
        retrogradeFreq: 1.55,
        phaseOffsetRad: Math.PI * 0.66,
        tipRadiusRatio: 0.021,
      },
      {
        id: `retro_${level.id}_c`,
        label: 'Championship Harmonic Probe',
        orbitRadiusRatio: 0.935,
        progradeSpeed: 0.34,
        retrogradeAmp: 0.58,
        retrogradeFreq: 1.85,
        phaseOffsetRad: Math.PI * 1.33,
        tipRadiusRatio: 0.019,
      }
    );
    obstacles.push(
      {
        id: `obs_${level.id}_b`,
        label: 'Counter Vane',
        orbitRadiusRatio: 0.935,
        arcSpanRad: 0.22,
        speedRadPerSec: 0.72,
        direction: 1,
        phaseOffsetRad: Math.PI / 2,
        pattern: 'pulsed',
        hitRadiusRatio: 0.024,
      },
      {
        id: `obs_${level.id}_c`,
        label: 'Pendulum Crown Vane',
        orbitRadiusRatio: 0.935,
        arcSpanRad: 0.25,
        speedRadPerSec: 0.88,
        direction: -1,
        phaseOffsetRad: Math.PI * 1.25,
        pattern: 'oscillating',
        hitRadiusRatio: 0.025,
      },
      {
        id: `obs_${level.id}_d`,
        label: 'Surge Crown Vane',
        orbitRadiusRatio: 0.935,
        arcSpanRad: 0.19,
        speedRadPerSec: 0.96,
        direction: 1,
        phaseOffsetRad: Math.PI * 1.75,
        pattern: 'burst',
        hitRadiusRatio: 0.023,
      }
    );
  }

  return { arms, obstacles };
}
