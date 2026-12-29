import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROTOR_CONFIG,
  RotorSystem,
  computeCoupledVelocity,
  createRotorState,
  radPerSecToRpm,
  rotorPointKinematics,
  setRotorTarget,
  stepRotor,
} from '../src/core/rotor';

describe('Spinning Rotor Mechanics (speed, direction, kinematics)', () => {
  it('rotates CW across 0/2π seam via shortest arc and settles cleanly', () => {
    const rotor = createRotorState('r0', Math.PI * 2 - 0.25);
    setRotorTarget(rotor, 0.25); // Shortest delta is +0.5 rad CW

    const k1 = stepRotor(rotor, 1 / 60);
    expect(k1.direction).toBe('cw');
    expect(k1.angularVelocity).toBeGreaterThan(0);
    expect(k1.rpm).toBeCloseTo(radPerSecToRpm(k1.angularVelocity), 5);

    for (let i = 0; i < 120; i++) {
      stepRotor(rotor, 1 / 60);
    }
    expect(rotor.settled).toBe(true);
    expect(rotor.direction).toBe('idle');
    expect(rotor.angleRad).toBeCloseTo(0.25, 4);
    expect(rotor.totalDistanceRad).toBeGreaterThanOrEqual(0.45);
  });

  it('rotates CCW when target lies counter-clockwise along shortest arc', () => {
    const rotor = createRotorState('r0', 0.2);
    setRotorTarget(rotor, Math.PI * 2 - 0.3); // Shortest delta is -0.5 rad CCW

    const k1 = stepRotor(rotor, 1 / 60);
    expect(k1.direction).toBe('ccw');
    expect(k1.angularVelocity).toBeLessThan(0);
  });

  it('clamps peak angular speed to maxSpeedRadPerSec', () => {
    const rotor = createRotorState('r0', 0);
    setRotorTarget(rotor, Math.PI * 0.99);

    const k = stepRotor(rotor, 0.2);
    expect(Math.abs(k.angularVelocity)).toBeLessThanOrEqual(
      DEFAULT_ROTOR_CONFIG.maxSpeedRadPerSec + 1e-9
    );
  });

  it('computes coupled gear speed and direction reversal accurately', () => {
    const counter = computeCoupledVelocity(2.0, -1);
    expect(counter.omega).toBeCloseTo(-2.0, 5);
    expect(counter.direction).toBe('ccw');
    expect(counter.rpm).toBeCloseTo(radPerSecToRpm(2.0), 5);

    const double = computeCoupledVelocity(1.5, 2);
    expect(double.omega).toBeCloseTo(3.0, 5);
    expect(double.direction).toBe('cw');
    expect(double.rpm).toBeCloseTo(radPerSecToRpm(3.0), 5);
  });

  it('computes tangential linear velocity v = |ω| * r at node radius', () => {
    const pt = rotorPointKinematics(100, 100, 50, 0, Math.PI / 2, 2.0);
    // worldAngle = -π/2 + π/2 = 0 -> (150, 100), tangent points straight down (+Y)
    expect(pt.x).toBeCloseTo(150, 5);
    expect(pt.y).toBeCloseTo(100, 5);
    expect(pt.vx).toBeCloseTo(0, 5);
    expect(pt.vy).toBeCloseTo(100, 5);
    expect(pt.tangentialSpeed).toBeCloseTo(100, 5);
  });

  it('RotorSystem snaps immediately in reduced-motion mode and syncs multiple rings', () => {
    const sys = new RotorSystem();
    sys.snapAll({ r0: 0, r1: 0 });
    sys.syncTargets({ r0: Math.PI / 2, r1: Math.PI / 4 }, false);
    sys.step(1 / 60, false);

    expect(sys.getKinematics('r0')!.direction).toBe('cw');
    expect(sys.getKinematics('r1')!.direction).toBe('cw');

    sys.syncTargets({ r0: Math.PI, r1: Math.PI / 2 }, true);
    expect(sys.getKinematics('r0')!.settled).toBe(true);
    expect(sys.getKinematics('r0')!.angleRad).toBeCloseTo(Math.PI, 5);
  });
});
