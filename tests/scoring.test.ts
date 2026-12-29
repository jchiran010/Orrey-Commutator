import { describe, expect, it } from 'vitest';
import { createTiltingBeamState } from '../src/core/beam';
import { evaluateCircuit } from '../src/core/circuit';
import { createCrystalPayload } from '../src/core/crystal';
import { calculateDCFlow } from '../src/core/current';
import { calculateScore } from '../src/core/scoring';
import { createInitialState, rotateRing, stepTick } from '../src/core/simulation';
import { level01 } from './levelImports';

describe('Live Score Calculator', () => {
  it('rewards matched receptors, DC efficiency, crystal balance, and par completion', () => {
    const crystal = createCrystalPayload(level01);
    const beam = createTiltingBeamState(0);

    const s0 = createInitialState(level01);
    const c0 = evaluateCircuit(level01, s0);
    const d0 = calculateDCFlow(level01, s0, c0);
    const score0 = calculateScore(level01, s0, c0, d0, crystal, beam);

    let sWin = rotateRing(level01, s0, 'r0', -2).state;
    sWin = rotateRing(level01, sWin, 'r1', 1).state;
    sWin = stepTick(level01, sWin).state;
    const cWin = evaluateCircuit(level01, sWin);
    const dWin = calculateDCFlow(level01, sWin, cWin);
    const scoreWin = calculateScore(level01, sWin, cWin, dWin, crystal, beam);

    expect(scoreWin.basePoints).toBe(2 * 250 + 400);
    expect(scoreWin.efficiencyBonus).toBe(300);
    expect(scoreWin.balanceBonus).toBe(200);
    expect(scoreWin.parBonus).toBe(500);
    expect(scoreWin.total).toBe(1900);
    expect(scoreWin.total).toBeGreaterThan(score0.total);
  });

  it('penalizes short-circuit faults and never drops below 0', () => {
    const crystal = createCrystalPayload(level01);
    const beam = createTiltingBeamState(0);
    const s = { ...createInitialState(level01), faults: 10 };
    const c = evaluateCircuit(level01, s);
    const d = calculateDCFlow(level01, s, c);
    const score = calculateScore(level01, s, c, d, crystal, beam);

    expect(score.faultPenalty).toBe(1500);
    expect(score.total).toBe(0);
  });
});
