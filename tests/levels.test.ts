import { describe, expect, it } from 'vitest';
import { evaluateCircuit } from '../src/core/circuit';
import { validateLevel } from '../src/core/schema';
import {
  computeStars,
  createInitialState,
  rotateRing,
  stepTick,
  toggleClutch,
  toggleCommutator,
} from '../src/core/simulation';
import type { GameState, LevelDef } from '../src/core/types';
import { LEVELS, level01, level02, level03, level04, level05 } from './levelImports';

function applySteps(level: LevelDef, steps: Array<() => (s: GameState) => GameState>): GameState {
  let s = createInitialState(level);
  for (const fn of steps) {
    s = fn()(s);
  }
  return s;
}

describe('All Five Levels — Schema & Solvability Verification', () => {
  it('validates all five level schemas with zero errors and unsolved starts', () => {
    expect(LEVELS).toHaveLength(5);
    for (const level of LEVELS) {
      expect(validateLevel(level)).toEqual([]);
      const init = createInitialState(level);
      const ev = evaluateCircuit(level, init);
      expect(ev.allReceptorsSatisfied).toBe(false);
    }
  });

  it('Level 1 (First Meridian) clears with 3 stars in par (3 moves, 1 cycle)', () => {
    const end = applySteps(level01, [
      () => (s) => rotateRing(level01, s, 'r0', -1).state,
      () => (s) => rotateRing(level01, s, 'r0', -1).state,
      () => (s) => rotateRing(level01, s, 'r1', 1).state,
      () => (s) => stepTick(level01, s).state,
    ]);
    expect(end.won).toBe(true);
    expect(end.moves).toBeLessThanOrEqual(level01.parMoves);
    expect(end.cycles).toBeLessThanOrEqual(level01.parCycles);
    expect(end.faults).toBe(0);
    expect(computeStars(level01, end)).toBe(3);
  });

  it('Level 2 (Split-Ring Reversal) clears with 3 stars in par (4 moves, 1 cycle)', () => {
    const end = applySteps(level02, [
      () => (s) => rotateRing(level02, s, 'r0', 1).state,
      () => (s) => rotateRing(level02, s, 'r1', 1).state,
      () => (s) => rotateRing(level02, s, 'r1', 1).state,
      () => (s) => toggleCommutator(level02, s, 'cm1').state,
      () => (s) => stepTick(level02, s).state,
    ]);
    expect(end.won).toBe(true);
    expect(end.moves).toBeLessThanOrEqual(level02.parMoves);
    expect(end.cycles).toBeLessThanOrEqual(level02.parCycles);
    expect(end.faults).toBe(0);
    expect(computeStars(level02, end)).toBe(3);
  });

  it('Level 3 (Counter-Rotation) clears with 3 stars in par (5 moves, 1 cycle)', () => {
    const end = applySteps(level03, [
      () => (s) => rotateRing(level03, s, 'r0', -1).state,
      () => (s) => rotateRing(level03, s, 'r0', -1).state,
      () => (s) => toggleClutch(level03, s, 'g_clutch').state,
      () => (s) => rotateRing(level03, s, 'r0', -1).state,
      () => (s) => toggleCommutator(level03, s, 'cm1').state,
      () => (s) => stepTick(level03, s).state,
    ]);
    expect(end.won).toBe(true);
    expect(end.moves).toBeLessThanOrEqual(level03.parMoves);
    expect(end.cycles).toBeLessThanOrEqual(level03.parCycles);
    expect(end.faults).toBe(0);
    expect(computeStars(level03, end)).toBe(3);
  });

  it('Level 4 (Harmonic Capacitors) requires multi-tick capacitor staging and clears in par', () => {
    const end = applySteps(level04, [
      // Tick 1: Hub is Amber (+). Align r0=0, r1=0 and charge C+
      () => (s) => rotateRing(level04, s, 'r0', -1).state,
      () => (s) => rotateRing(level04, s, 'r1', 1).state,
      () => (s) => stepTick(level04, s).state,
      // Tick 2: Hub auto-flipped to Cyan (−). Isolate C+ onto B2, move seg_neg under B1, align r2, open Gate
      () => (s) => rotateRing(level04, s, 'r1', -1).state,
      () => (s) => rotateRing(level04, s, 'r1', -1).state,
      () => (s) => rotateRing(level04, s, 'r2', -1).state,
      () => (s) => toggleCommutator(level04, s, 'cm_gate').state,
      () => (s) => stepTick(level04, s).state,
    ]);
    expect(end.won).toBe(true);
    expect(end.moves).toBeLessThanOrEqual(level04.parMoves);
    expect(end.cycles).toBeLessThanOrEqual(level04.parCycles);
    expect(end.faults).toBe(0);
    expect(computeStars(level04, end)).toBe(3);
  });

  it('Level 5 (The Grand Orrery) completes its 3-tick harmonic climax with 3 stars', () => {
    const end = applySteps(level05, [
      // Tick 1 (+): Clutched turn r0 -1 moves BOTH r0: 1->0 and r1: 11->0! Charge C1 (+).
      () => (s) => rotateRing(level05, s, 'r0', -1).state,
      () => (s) => stepTick(level05, s).state,
      // Tick 2 (−): Unclutch so r1 moves independently. Turn r1 CCW 3 clicks -> offset 9 to charge C2 (−).
      () => (s) => toggleClutch(level05, s, 'g5_clutch').state,
      () => (s) => rotateRing(level05, s, 'r1', -1).state,
      () => (s) => rotateRing(level05, s, 'r1', -1).state,
      () => (s) => rotateRing(level05, s, 'r1', -1).state,
      () => (s) => stepTick(level05, s).state,
      // Tick 3 (+): Turn r1 CW 3 clicks -> offset 0 (seg_pos on B1 (+), C2 (−) feeds B2 (6)).
      // Align r2 +1 -> r2=0 AND fixed ×2 moves r3: 10->0!
      // Flip Inverter OFF (pass clean Cyan −), open Crown Gate ON, Step -> WIN!
      () => (s) => rotateRing(level05, s, 'r1', 1).state,
      () => (s) => rotateRing(level05, s, 'r1', 1).state,
      () => (s) => rotateRing(level05, s, 'r1', 1).state,
      () => (s) => rotateRing(level05, s, 'r2', 1).state,
      () => (s) => toggleCommutator(level05, s, 'cm_inv').state,
      () => (s) => toggleCommutator(level05, s, 'cm_gate').state,
      () => (s) => stepTick(level05, s).state,
    ]);
    expect(end.won).toBe(true);
    expect(end.moves).toBeLessThanOrEqual(level05.parMoves);
    expect(end.cycles).toBeLessThanOrEqual(level05.parCycles);
    expect(end.faults).toBe(0);
    expect(computeStars(level05, end)).toBe(3);
  });
});
