import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BEAM_CONFIG,
  classifyBalanceZone,
  computeBeamGeometry,
  createTiltingBeamState,
  resetTiltingBeam,
  setBeamTargetInclination,
  stepTiltingBeam,
} from '../src/core/beam';

describe('Tilting Beam Physics (inclination, crystal roll, safe balance zones)', () => {
  it('slides crystal right (+pos) under positive inclination and left (-pos) under negative', () => {
    const beam = createTiltingBeamState(0);
    setBeamTargetInclination(beam, 0.35); // Right side down

    for (let i = 0; i < 90; i++) stepTiltingBeam(beam, 1 / 60);
    expect(beam.inclinationRad).toBeGreaterThan(0.25);
    expect(beam.slopeAccel).toBeGreaterThan(0);
    expect(beam.crystalPos).toBeGreaterThan(0.3);

    // Reverse tilt to negative (left side down)
    setBeamTargetInclination(beam, -0.35);
    for (let i = 0; i < 120; i++) stepTiltingBeam(beam, 1 / 60);
    expect(beam.inclinationRad).toBeLessThan(-0.25);
    expect(beam.crystalPos).toBeLessThan(0.1);
  });

  it('clamps inclination to maxInclinationRad and crystal within [-1, +1] stops', () => {
    const beam = createTiltingBeamState(0);
    setBeamTargetInclination(beam, Math.PI); // Way past limit
    expect(beam.targetInclinationRad).toBeCloseTo(DEFAULT_BEAM_CONFIG.maxInclinationRad, 5);

    beam.inclinationRad = DEFAULT_BEAM_CONFIG.maxInclinationRad;
    for (let i = 0; i < 180; i++) stepTiltingBeam(beam, 1 / 60);
    expect(beam.crystalPos).toBeLessThanOrEqual(1);
    expect(beam.crystalPos).toBeGreaterThanOrEqual(-1);
    expect(beam.zone).toBe('danger');
  });

  it('classifies safe, caution, and danger balance zones and tracks safeHoldTimeSec', () => {
    expect(classifyBalanceZone(0)).toBe('safe');
    expect(classifyBalanceZone(0.4)).toBe('safe');
    expect(classifyBalanceZone(-0.6)).toBe('caution');
    expect(classifyBalanceZone(0.85)).toBe('danger');

    const beam = createTiltingBeamState(0);
    for (let i = 0; i < 30; i++) stepTiltingBeam(beam, 1 / 60);
    expect(beam.zone).toBe('safe');
    expect(beam.isBalanced).toBe(true);
    expect(beam.safeHoldTimeSec).toBeCloseTo(0.5, 2);

    resetTiltingBeam(beam);
    expect(beam.safeHoldTimeSec).toBe(0);
    expect(beam.crystalPos).toBe(0);
  });

  it('projects inclined beam endpoints and crystal coordinates onto 2D screen space', () => {
    const beam = createTiltingBeamState(0);
    const flat = computeBeamGeometry(beam, 200, 100, 80);
    expect(flat.leftX).toBeCloseTo(120, 4);
    expect(flat.rightX).toBeCloseTo(280, 4);
    expect(flat.crystalX).toBeCloseTo(200, 4);
    expect(flat.crystalY).toBeCloseTo(100, 4);
    expect(flat.inclinationDeg).toBeCloseTo(0, 4);

    beam.inclinationRad = Math.PI / 6; // +30 deg
    beam.crystalPos = 1;
    const tilted = computeBeamGeometry(beam, 200, 100, 80);
    expect(tilted.crystalX).toBeCloseTo(tilted.rightX, 4);
    expect(tilted.crystalY).toBeCloseTo(tilted.rightY, 4);
    expect(tilted.crystalY).toBeGreaterThan(100);
    expect(tilted.inclinationDeg).toBeCloseTo(30, 3);
  });
});
