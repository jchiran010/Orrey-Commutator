import { describe, expect, it } from 'vitest';
import {
  circleCircleCollision,
  circleRingRimCollision,
  detectOrreryCollisions,
  segmentCircleCollision,
  segmentSegmentCollision,
} from '../src/core/collision';

describe('Collision Detection Engine (arms, rotors, crystal, game objects)', () => {
  it('detects circle-circle overlap, separation, and outward normal', () => {
    const hit = circleCircleCollision({ id: 'a', x: 0, y: 0, r: 10 }, { id: 'b', x: 15, y: 0, r: 10 });
    expect(hit.hit).toBe(true);
    expect(hit.overlap).toBeCloseTo(5, 4);
    expect(hit.normalX).toBeCloseTo(1, 4);
    expect(hit.normalY).toBeCloseTo(0, 4);

    const miss = circleCircleCollision({ id: 'a', x: 0, y: 0, r: 10 }, { id: 'b', x: 25, y: 0, r: 10 });
    expect(miss.hit).toBe(false);
    expect(miss.overlap).toBe(0);
  });

  it('detects segment-circle contact along shaft midpoint and misses separated body', () => {
    const seg = { id: 'arm0', x0: 0, y0: 0, x1: 100, y1: 0, thickness: 6 };
    const hit = segmentCircleCollision(seg, { id: 'cry', x: 50, y: 10, r: 12 });
    expect(hit.hit).toBe(true);
    expect(hit.contactX).toBeCloseTo(50, 4);
    expect(hit.contactY).toBeCloseTo(0, 4);
    expect(hit.overlap).toBeCloseTo(5, 4); // (3 + 12) - 10 = 5

    const miss = segmentCircleCollision(seg, { id: 'far', x: 50, y: 40, r: 10 });
    expect(miss.hit).toBe(false);
  });

  it('detects crossing segment-segment intersections and rejects parallel arms', () => {
    const a = { id: 'a', x0: 0, y0: 0, x1: 40, y1: 40, thickness: 4 };
    const b = { id: 'b', x0: 0, y0: 40, x1: 40, y1: 0, thickness: 4 };
    const cross = segmentSegmentCollision(a, b);
    expect(cross.hit).toBe(true);
    expect(cross.contactX).toBeCloseTo(20, 4);
    expect(cross.contactY).toBeCloseTo(20, 4);

    const parallel = segmentSegmentCollision(
      { id: 'p1', x0: 0, y0: 0, x1: 40, y1: 0, thickness: 4 },
      { id: 'p2', x0: 0, y0: 10, x1: 40, y1: 10, thickness: 4 }
    );
    expect(parallel.hit).toBe(false);
  });

  it('checks rotor ring annulus rim contacts accurately', () => {
    const ring = { id: 'r0', cx: 0, cy: 0, innerR: 50, outerR: 70 };
    const onInner = circleRingRimCollision({ id: 'n', x: 50, y: 0, r: 5 }, ring);
    expect(onInner.touchesInner).toBe(true);
    expect(onInner.insideBand).toBe(true);

    const outside = circleRingRimCollision({ id: 'n', x: 120, y: 0, r: 5 }, ring);
    expect(outside.touchesInner).toBe(false);
    expect(outside.touchesOuter).toBe(false);
    expect(outside.insideBand).toBe(false);
  });

  it('runs unified detectOrreryCollisions pass across arms, crystal, nodes, bridges, and stops', () => {
    const events = detectOrreryCollisions({
      arms: [
        { id: 'arm0', x0: 0, y0: 0, x1: 40, y1: 40, thickness: 6 },
        { id: 'arm1', x0: 0, y0: 40, x1: 40, y1: 0, thickness: 6 },
      ],
      armTips: [{ id: 'tip0', x: 40, y: 40, r: 6 }],
      crystal: { id: 'crystal', x: 20, y: 20, r: 10 },
      nodes: [{ id: 'recA', x: 44, y: 40, r: 10 }],
      bridges: [{ id: 'b1', x: 38, y: 40, r: 8 }],
      rings: [],
      beamCrystalPos: 1.0,
      beamEndStopX: 200,
      beamEndStopY: 180,
    });

    const kinds = new Set(events.map((e) => e.kind));
    expect(kinds.has('arm_arm')).toBe(true);
    expect(kinds.has('arm_crystal')).toBe(true);
    expect(kinds.has('arm_node')).toBe(true);
    expect(kinds.has('arm_bridge')).toBe(true);
    expect(kinds.has('crystal_beam_stop')).toBe(true);
  });
});
