import { describe, expect, it } from 'vitest';
import {
  computeBoardGeometry,
  getClutchPosition,
  getCommutatorPosition,
  hitTestRing,
  pointAngle,
} from '../src/render/geometry';
import { level03 } from './levelImports';

describe('Board Geometry & Polar Hit-Testing', () => {
  it('computes strictly ordered concentric ring radii inside bezel', () => {
    const geom = computeBoardGeometry(level03, 800, 600);
    expect(geom.rings).toHaveLength(level03.rings.length);
    expect(geom.rings[0].innerR).toBeGreaterThan(geom.hubRadius);
    expect(geom.rings[1].innerR).toBeGreaterThan(geom.rings[0].outerR);
    expect(geom.rings[2].innerR).toBeGreaterThan(geom.rings[1].outerR);
    expect(geom.rings[2].outerR).toBeLessThan(geom.bezelInner);
  });

  it('hit-tests each ring accurately and rejects the hub and outer margin', () => {
    const geom = computeBoardGeometry(level03, 800, 600);
    expect(hitTestRing(geom, geom.cx, geom.cy)).toBeNull();
    expect(hitTestRing(geom, geom.cx + geom.bezelOuter + 20, geom.cy)).toBeNull();

    for (const r of geom.rings) {
      expect(hitTestRing(geom, geom.cx + r.radius, geom.cy)).toBe(r.id);
    }
  });

  it('places commutator and clutch widgets at valid finite canvas coordinates', () => {
    const geom = computeBoardGeometry(level03, 800, 600);
    const commPos = getCommutatorPosition(level03, geom, 'cm1');
    const clutchPos = getClutchPosition(level03, geom, 'g_clutch');

    expect(commPos).not.toBeNull();
    expect(clutchPos).not.toBeNull();
    expect(Number.isFinite(commPos!.x)).toBe(true);
    expect(Number.isFinite(commPos!.y)).toBe(true);
    expect(Number.isFinite(clutchPos!.x)).toBe(true);
    expect(Number.isFinite(clutchPos!.y)).toBe(true);
  });

  it('computes polar angle from board center correctly', () => {
    const geom = computeBoardGeometry(level03, 800, 600);
    expect(pointAngle(geom, geom.cx + 100, geom.cy)).toBeCloseTo(0, 5);
    expect(pointAngle(geom, geom.cx, geom.cy - 100)).toBeCloseTo(-Math.PI / 2, 5);
    expect(pointAngle(geom, geom.cx, geom.cy + 100)).toBeCloseTo(Math.PI / 2, 5);
  });
});
