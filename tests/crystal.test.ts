import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CRYSTAL_CONFIG,
  applyCrystalShock,
  createCrystalPayload,
  resetCrystalPayload,
  stepCrystalPayload,
} from '../src/core/crystal';
import { level01 } from './levelImports';

describe('Fragile Crystal Payload (positioning, balance, integrity)', () => {
  it('tracks exact world coordinates on its mounted carrier ring', () => {
    const c = createCrystalPayload(level01);
    c.mountLocalDetent = 0; // Top (-PI/2) at carrier angle 0
    stepCrystalPayload(c, 1 / 60, 8, 200, 200, 100, 0, 0);
    expect(c.x).toBeCloseTo(200, 4);
    expect(c.y).toBeCloseTo(100, 4);
    expect(c.balance).toBe(1);
    expect(c.status).toBe('stable');

    // Rotate 90 deg CW -> (300, 200)
    stepCrystalPayload(c, 1 / 60, 8, 200, 200, 100, Math.PI / 2, 0);
    expect(c.x).toBeCloseTo(300, 4);
    expect(c.y).toBeCloseTo(200, 4);
  });

  it('tilts under sharp angular acceleration and restores upright when calm', () => {
    const c = createCrystalPayload(level01);
    // Sudden acceleration jump: omega 0 -> 15 rad/s in 1/60s
    stepCrystalPayload(c, 1 / 60, 8, 0, 0, 100, 0, 15);
    expect(Math.abs(c.tiltVelocity)).toBeGreaterThan(0);

    stepCrystalPayload(c, 1 / 60, 8, 0, 0, 100, 0.25, 15);
    expect(Math.abs(c.tiltRad)).toBeGreaterThan(0);
    expect(c.balance).toBeLessThan(1);

    // Hold steady for 2 seconds -> damped restoring torque returns crystal upright
    for (let i = 0; i < 120; i++) {
      stepCrystalPayload(c, 1 / 60, 8, 0, 0, 100, 0.25, 0);
    }
    expect(c.balance).toBeGreaterThan(0.98);
    expect(c.status).toBe('stable');
  });

  it('clamps tilt inside cradle lip and sustains damage -> cracks -> shatter', () => {
    const c = createCrystalPayload(level01);
    c.tiltRad = DEFAULT_CRYSTAL_CONFIG.maxTiltRad;
    c.tiltVelocity = 2.0;

    // Repeated heavy shock + critical hold shatters the crystal
    for (let i = 0; i < 6; i++) {
      applyCrystalShock(c, 4.0);
    }
    stepCrystalPayload(c, 1 / 60, 8, 0, 0, 100, 0, 0);

    expect(c.integrity).toBeLessThan(0.4);
    expect(c.crackCount).toBeGreaterThanOrEqual(2);

    applyCrystalShock(c, 5.0);
    applyCrystalShock(c, 5.0);
    expect(c.status).toBe('shattered');
    expect(c.integrity).toBe(0);
    expect(c.crackCount).toBe(3);

    resetCrystalPayload(c, level01);
    expect(c.status).toBe('stable');
    expect(c.integrity).toBe(1);
    expect(c.crackCount).toBe(0);
  });
});
