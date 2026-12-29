import { describe, expect, it } from 'vitest';
import {
  arcSpanDetents,
  detentToRadians,
  isAngleInArc,
  mod,
  shortestAngleDelta,
  shortestDetentDelta,
} from '../src/core/math';

describe('Modular & Polar Math Helpers', () => {
  it('normalizes positive and negative values into [0, modulus)', () => {
    expect(mod(0, 12)).toBe(0);
    expect(mod(13, 12)).toBe(1);
    expect(mod(-1, 12)).toBe(11);
    expect(mod(-25, 12)).toBe(11);
  });

  it('computes shortest signed detent delta across 0 wrap', () => {
    expect(shortestDetentDelta(1, 3, 8)).toBe(2);
    expect(shortestDetentDelta(1, 7, 8)).toBe(-2);
    expect(shortestDetentDelta(11, 1, 12)).toBe(2);
    expect(shortestDetentDelta(1, 11, 12)).toBe(-2);
  });

  it('computes shortest signed radian delta across ±PI', () => {
    expect(shortestAngleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2, 5);
    expect(shortestAngleDelta(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2, 5);
  });

  it('places detent 0 at 12 o’clock (-PI/2) advancing clockwise', () => {
    expect(detentToRadians(0, 8)).toBeCloseTo(-Math.PI / 2, 5);
    expect(detentToRadians(2, 8)).toBeCloseTo(0, 5);
    expect(detentToRadians(4, 8)).toBeCloseTo(Math.PI / 2, 5);
    expect(detentToRadians(6, 8)).toBeCloseTo(Math.PI, 5);
  });

  it('checks arc containment and span for standard and wrapping arcs', () => {
    expect(isAngleInArc(2, 0, 4, 8)).toBe(true);
    expect(isAngleInArc(5, 0, 4, 8)).toBe(false);
    // Wrapping arc [6, 2] on 8-detent ring covers 6, 7, 0, 1, 2
    expect(isAngleInArc(7, 6, 2, 8)).toBe(true);
    expect(isAngleInArc(0, 6, 2, 8)).toBe(true);
    expect(isAngleInArc(2, 6, 2, 8)).toBe(true);
    expect(isAngleInArc(4, 6, 2, 8)).toBe(false);
    expect(arcSpanDetents(6, 2, 8)).toBe(4);
  });
});
