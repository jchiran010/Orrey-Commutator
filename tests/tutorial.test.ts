import { describe, expect, it } from 'vitest';
import { createTiltingBeamState } from '../src/core/beam';
import { evaluateCircuit } from '../src/core/circuit';
import { createCrystalPayload } from '../src/core/crystal';
import { calculateDCFlow } from '../src/core/current';
import { createRetrogradeSetForLevel } from '../src/core/retrograde';
import { createInitialState, rotateRing, stepTick } from '../src/core/simulation';
import { evaluateLevel1Tutorial } from '../src/levels/tutorial';
import { level01, level02 } from './levelImports';

describe('Level 1 Controlled Tutorial Room', () => {
  it('keeps retrograde arms and rotating obstacles completely disabled during tutorial', () => {
    const retro = createRetrogradeSetForLevel(level01);
    expect(retro.arms).toHaveLength(0);
    expect(retro.obstacles).toHaveLength(0);
  });

  it('guides the player through all 4 calibration steps sequentially', () => {
    const crystal = createCrystalPayload(level01);
    const beam = createTiltingBeamState(0);

    // Initial state: 0 steps completed, step 1 active
    const s0 = createInitialState(level01);
    const c0 = evaluateCircuit(level01, s0);
    const d0 = calculateDCFlow(level01, s0, c0);
    const t0 = evaluateLevel1Tutorial(level01, s0, c0, d0, crystal, beam);
    expect(t0.applicable).toBe(true);
    expect(t0.retrogradeStandby).toBe(true);
    expect(t0.completedCount).toBe(0);
    expect(t0.steps[0].active).toBe(true);

    // Align Inner Ring -> step 1 done, step 2 active
    const s1 = rotateRing(level01, s0, 'r0', -2).state;
    const c1 = evaluateCircuit(level01, s1);
    const d1 = calculateDCFlow(level01, s1, c1);
    const t1 = evaluateLevel1Tutorial(level01, s1, c1, d1, crystal, beam);
    expect(t1.steps[0].done).toBe(true);
    expect(t1.steps[1].done).toBe(false);
    expect(t1.steps[1].active).toBe(true);

    // Align Outer Ring -> 12V DC sustained & crystal stable in SAFE zone -> steps 1..3 done!
    const s2 = rotateRing(level01, s1, 'r1', 1).state;
    const c2 = evaluateCircuit(level01, s2);
    const d2 = calculateDCFlow(level01, s2, c2);
    const t2 = evaluateLevel1Tutorial(level01, s2, c2, d2, crystal, beam);
    expect(t2.steps[0].done).toBe(true);
    expect(t2.steps[1].done).toBe(true);
    expect(t2.steps[2].done).toBe(true);
    expect(t2.steps[3].active).toBe(true);

    // Pulse -> Resonance Lock -> all 4 steps complete!
    const s3 = stepTick(level01, s2).state;
    const c3 = evaluateCircuit(level01, s3);
    const d3 = calculateDCFlow(level01, s3, c3);
    const t3 = evaluateLevel1Tutorial(level01, s3, c3, d3, crystal, beam);
    expect(t3.allDone).toBe(true);
    expect(t3.completedCount).toBe(4);
  });

  it('does not apply the tutorial overlay on Level 2+', () => {
    const s = createInitialState(level02);
    const c = evaluateCircuit(level02, s);
    const d = calculateDCFlow(level02, s, c);
    const t = evaluateLevel1Tutorial(level02, s, c, d, null, createTiltingBeamState(0));
    expect(t.applicable).toBe(false);
    expect(t.steps).toHaveLength(0);
  });
});
