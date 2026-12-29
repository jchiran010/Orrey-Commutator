import { describe, expect, it } from 'vitest';
import {
  computeEpicyclePose,
  createEpicycleArmsForLevel,
  sampleEpicycleTrace,
  type EpicycleArmDef,
} from '../src/core/epicycle';
import { level01, level05 } from './levelImports';

const BASE_ARM: EpicycleArmDef = {
  id: 'epi_test',
  label: 'Test Arm',
  mountRingId: 'r0',
  mountLocalDetent: 0,
  armLengthRatio: 0.25,
  gearRatio: 2,
  phaseOffsetRad: 0,
  polarity: 'pos',
};

describe('Epicycle Arm Positioning, Rotation & Mechanical Interaction', () => {
  it('places pivot and tip accurately at carrier angle 0 (12 o’clock)', () => {
    const pose = computeEpicyclePose(BASE_ARM, 12, 100, 100, 80, 20, 0, 0);
    // At carrier angle 0, detent 0 sits straight up (-PI/2): pivot=(100,20), tip=(100,0)
    expect(pose.pivotX).toBeCloseTo(100, 5);
    expect(pose.pivotY).toBeCloseTo(20, 5);
    expect(pose.tipX).toBeCloseTo(100, 5);
    expect(pose.tipY).toBeCloseTo(0, 5);
  });

  it('rotates epicycle arm faster than carrier and computes compound tip velocity', () => {
    const pose = computeEpicyclePose(BASE_ARM, 12, 0, 0, 100, 25, 0, 2.0);
    // armWorldOmega = (1 + gearRatio) * carrierOmega = 3 * 2.0 = 6.0 rad/s
    expect(pose.armWorldOmega).toBeCloseTo(6.0, 5);
    // Both pivot and arm point straight up (-Y), so tangential speeds add in +X!
    // v_pivot_x = 100 * 2 = 200; v_rel_x = 25 * 6 = 150 -> total tipVx = 350
    expect(pose.tipVx).toBeCloseTo(350, 5);
    expect(pose.tipVy).toBeCloseTo(0, 5);
    expect(pose.tipSpeed).toBeCloseTo(350, 5);
  });

  it('reverses arm rotation cleanly for negative gearRatio (counter-sweeping epicycle)', () => {
    const counter: EpicycleArmDef = { ...BASE_ARM, gearRatio: -3 };
    const pose = computeEpicyclePose(counter, 12, 0, 0, 100, 25, 0, 1.5);
    // armWorldOmega = (1 + -3) * 1.5 = -3.0 rad/s
    expect(pose.armWorldOmega).toBeCloseTo(-3.0, 5);
    expect(pose.tipVx).toBeCloseTo(100 * 1.5 + 25 * -3.0, 5);
  });

  it('detects mechanical contact engagement and proximity falloff accurately', () => {
    const targets = [
      { id: 'near', x: 100, y: 8 },   // 8 px from tip (100, 0) -> engaged (<= 18)
      { id: 'mid', x: 100, y: 28 },   // 28 px from tip -> near, not engaged
      { id: 'far', x: 300, y: 300 },  // far -> excluded
    ];
    const pose = computeEpicyclePose(BASE_ARM, 12, 100, 100, 80, 20, 0, 0, targets, 18);

    expect(pose.contacts).toHaveLength(2);
    expect(pose.contacts[0].targetId).toBe('near');
    expect(pose.contacts[0].engaged).toBe(true);
    expect(pose.contacts[0].proximity).toBeGreaterThan(0.7);
    expect(pose.contacts[1].targetId).toBe('mid');
    expect(pose.contacts[1].engaged).toBe(false);
    expect(pose.contacts[1].proximity).toBeGreaterThan(0);
  });

  it('samples a bounded closed epitrochoid locus curve', () => {
    const pts = sampleEpicycleTrace(BASE_ARM, 12, 100, 100, 80, 20, 64);
    expect(pts).toHaveLength(65);
    expect(pts[0].x).toBeCloseTo(pts[pts.length - 1].x, 4);
    expect(pts[0].y).toBeCloseTo(pts[pts.length - 1].y, 4);
    for (const p of pts) {
      const dist = Math.hypot(p.x - 100, p.y - 100);
      expect(dist).toBeGreaterThanOrEqual(59.9);
      expect(dist).toBeLessThanOrEqual(100.1);
    }
  });

  it('creates progressively layered epicycle arms across levels', () => {
    expect(createEpicycleArmsForLevel(level01)).toHaveLength(1);
    expect(createEpicycleArmsForLevel(level05)).toHaveLength(3);
  });
});
