import { describe, expect, it } from 'vitest';
import {
  createRetrogradeSetForLevel,
  detectRetrogradeCollisions,
  evaluateRetrogradeArm,
  evaluateRotatingObstacle,
  type RetrogradeArmDef,
  type RotatingObstacleDef,
} from '../src/core/retrograde';
import { level01, level03, level05 } from './levelImports';

const RETRO_ARM: RetrogradeArmDef = {
  id: 'retro_test',
  label: 'Test Retrograde',
  orbitRadiusRatio: 0.9,
  progradeSpeed: 0.3,
  retrogradeAmp: 0.6,
  retrogradeFreq: 1.2,
  phaseOffsetRad: 0,
  tipRadiusRatio: 0.025,
};

describe('Retrograde Planetary Arms, Obstacles & Timing Patterns', () => {
  it('transitions cleanly through retrograde, stationary, and prograde phases', () => {
    const phases = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = evaluateRetrogradeArm(RETRO_ARM, i * 0.05, 0, 0, 100);
      phases.add(p.phase);
    }
    expect(phases.has('prograde')).toBe(true);
    expect(phases.has('retrograde')).toBe(true);
  });

  it('produces distinct bounded behavior across steady, pulsed, oscillating, and burst patterns', () => {
    const base: Omit<RotatingObstacleDef, 'pattern'> = {
      id: 'obs',
      label: 'Vane',
      orbitRadiusRatio: 0.9,
      arcSpanRad: 0.28,
      speedRadPerSec: 0.6,
      direction: 1,
      phaseOffsetRad: 0,
      hitRadiusRatio: 0.03,
    };

    const steady = evaluateRotatingObstacle({ ...base, pattern: 'steady' }, 1.2, 0, 0, 100);
    const pulsedHold = evaluateRotatingObstacle({ ...base, pattern: 'pulsed' }, 0.8, 0, 0, 100);
    const osc = evaluateRotatingObstacle({ ...base, pattern: 'oscillating' }, 2.0, 0, 0, 100);
    const burstFast = evaluateRotatingObstacle({ ...base, pattern: 'burst' }, 2.0, 0, 0, 100);

    expect(steady.angularVelocity).toBeCloseTo(0.6, 5);
    expect(pulsedHold.angularVelocity).toBe(0); // In hold window (0.55..1.0s)
    expect(pulsedHold.active).toBe(false);
    expect(Math.abs(osc.angleRad)).toBeLessThanOrEqual(Math.max(0.45, base.arcSpanRad * 1.6) + 1e-4);
    expect(burstFast.active).toBe(true);
    expect(burstFast.angularVelocity).toBeGreaterThan(1.0);
  });

  it('detects collisions accurately when retrograde arm overlaps rotating obstacle', () => {
    const arm = evaluateRetrogradeArm(
      { ...RETRO_ARM, progradeSpeed: 0, retrogradeAmp: 0, phaseOffsetRad: 0 },
      0,
      100,
      100,
      100
    );
    const hitObs = evaluateRotatingObstacle(
      {
        id: 'hit',
        label: 'Hit',
        orbitRadiusRatio: 0.9,
        arcSpanRad: 0.25,
        speedRadPerSec: 0,
        direction: 1,
        phaseOffsetRad: 0,
        pattern: 'steady',
        hitRadiusRatio: 0.04,
      },
      0,
      100,
      100,
      100
    );
    const missObs = evaluateRotatingObstacle(
      {
        id: 'miss',
        label: 'Miss',
        orbitRadiusRatio: 0.9,
        arcSpanRad: 0.25,
        speedRadPerSec: 0,
        direction: 1,
        phaseOffsetRad: Math.PI,
        pattern: 'steady',
        hitRadiusRatio: 0.04,
      },
      0,
      100,
      100,
      100
    );

    const hits = detectRetrogradeCollisions([arm], [hitObs, missObs]);
    expect(hits).toHaveLength(1);
    expect(hits[0].obstacleId).toBe('hit');
    expect(hits[0].overlap).toBeGreaterThan(0);
  });

  it('scales retrograde obstacle complexity cleanly from Level 1 to Level 5', () => {
    expect(createRetrogradeSetForLevel(level01).arms).toHaveLength(0);
    expect(createRetrogradeSetForLevel(level03).obstacles[0].pattern).toBe('pulsed');
    expect(createRetrogradeSetForLevel(level05).obstacles).toHaveLength(4);
  });
});
