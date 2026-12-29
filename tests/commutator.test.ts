import { describe, expect, it } from 'vitest';
import {
  COMMUTATOR_COOLDOWN,
  COMMUTATOR_FLIP_DURATION,
  canFlipCommutator,
  classifyFlipTiming,
  computeAutoFlipCountdown,
  createCommutatorRuntime,
  easedFlipProgress,
  evaluateBrushAlignment,
  stepCommutatorRuntime,
  triggerCommutatorFlip,
} from '../src/core/commutator';
import type { CommutatorDef } from '../src/core/types';

const INV_DEF: CommutatorDef = {
  id: 'cm1',
  label: 'Inverter',
  mode: 'invert',
  worldAngle: 2,
  initialState: false,
};

const AUTO_DEF: CommutatorDef = {
  id: 'hub_auto',
  label: 'Auto Core',
  mode: 'hub',
  initialState: true,
  autoPeriod: 2,
  locked: true,
};

describe('Flip-Driven Commutator Mechanics & Timing', () => {
  it('detects dead-center, partial brush window, and split-ring gap alignment accurately', () => {
    const arcs = [{ id: 'a0', start: 0, end: 2 }]; // covers detents 0,1,2 on 8-detent ring

    const exact = evaluateBrushAlignment(0, 8, 2, arcs);
    expect(exact.aligned).toBe(true);
    expect(exact.quality).toBeCloseTo(1, 4);

    // Slightly offset within alignment tolerance (~0.08 rad)
    const slight = evaluateBrushAlignment(0.08, 8, 2, arcs);
    expect(slight.aligned).toBe(true);
    expect(slight.quality).toBeGreaterThan(0.3);
    expect(slight.quality).toBeLessThan(1);

    // Over empty split-ring gap (worldAngle 6 is uncovered when offset = 0)
    const gap = evaluateBrushAlignment(0, 8, 6, arcs);
    expect(gap.aligned).toBe(false);
    expect(gap.quality).toBe(0);
  });

  it('blocks locked auto-commutators and enforces anti-bounce cooldown during flips', () => {
    const autoRt = createCommutatorRuntime(AUTO_DEF);
    expect(canFlipCommutator(AUTO_DEF, autoRt).allowed).toBe(false);

    const rt = createCommutatorRuntime(INV_DEF);
    expect(canFlipCommutator(INV_DEF, rt).allowed).toBe(true);

    const rating = triggerCommutatorFlip(rt, true, true, 0.01, false);
    expect(rating).toBe('perfect');
    expect(rt.isFlipping).toBe(true);
    expect(rt.flipCount).toBe(1);
    expect(canFlipCommutator(INV_DEF, rt).allowed).toBe(false);

    stepCommutatorRuntime(rt, COMMUTATOR_COOLDOWN + 0.01);
    expect(canFlipCommutator(INV_DEF, rt).allowed).toBe(true);

    stepCommutatorRuntime(rt, COMMUTATOR_FLIP_DURATION);
    expect(rt.isFlipping).toBe(false);
    expect(rt.flipProgress).toBe(1);
    expect(easedFlipProgress(rt)).toBe(1);
  });

  it('classifies perfect, aligned, dry, and auto flips properly', () => {
    expect(classifyFlipTiming(true, 0.01, false)).toBe('perfect');
    expect(classifyFlipTiming(true, 0.12, false)).toBe('aligned');
    expect(classifyFlipTiming(false, 0.9, false)).toBe('dry');
    expect(classifyFlipTiming(false, 0.9, true)).toBe('auto');
  });

  it('computes auto-flip countdown beats across cycle periods', () => {
    expect(computeAutoFlipCountdown(1, 0)).toEqual({ ticksUntilFlip: 1, phaseRatio: 1 });
    expect(computeAutoFlipCountdown(2, 0)).toEqual({ ticksUntilFlip: 2, phaseRatio: 0.5 });
    expect(computeAutoFlipCountdown(2, 1)).toEqual({ ticksUntilFlip: 1, phaseRatio: 1 });
    expect(computeAutoFlipCountdown(3, 4)).toEqual({ ticksUntilFlip: 2, phaseRatio: 2 / 3 });
  });
});
