import { describe, expect, it } from 'vitest';
import {
  computeStars,
  createInitialState,
  rotateRing,
  stateHash,
  stepTick,
} from '../src/core/simulation';
import type { LevelDef } from '../src/core/types';

function makeCapacitorLevel(): LevelDef {
  return {
    id: 90,
    title: 'Capacitor Decay Test',
    subtitle: '',
    hint: '',
    parMoves: 1,
    parCycles: 3,
    detents: 8,
    hubInitialPolarity: 'pos',
    rings: [
      {
        id: 'r0',
        label: 'R0',
        detents: 8,
        initialOffset: 0,
        arcs: [{ id: 'a0', start: 0, end: 0 }],
        nodes: [
          { id: 'cap', angle: 0, kind: 'capacitor', maxHold: 2 },
          { id: 'rec_never', angle: 4, kind: 'receptor', polarity: 'neg' },
        ],
      },
    ],
    bridges: [{ id: 'h0', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 }],
    gearLinks: [],
    commutators: [],
  };
}

describe('Simulation Lifecycle & Invariants', () => {
  it('charges a capacitor from hub power and decays it cleanly once isolated', () => {
    const lvl = makeCapacitorLevel();
    const s0 = createInitialState(lvl);

    // Tick 1: cap sits under hub -> charges to maxHold (2)
    const s1 = stepTick(lvl, s0).state;
    expect(s1.capacitors['cap']).toEqual({ charge: 2, polarity: 'pos' });

    // Rotate away from hub so capacitor is isolated
    const sIso = rotateRing(lvl, s1, 'r0', 2).state;

    // Tick 2: decays 2 -> 1 (does not infinitely self-sustain!)
    const s2 = stepTick(lvl, sIso).state;
    expect(s2.capacitors['cap']).toEqual({ charge: 1, polarity: 'pos' });

    // Tick 3: decays 1 -> 0 (clears polarity)
    const s3 = stepTick(lvl, s2).state;
    expect(s3.capacitors['cap']).toEqual({ charge: 0, polarity: null });
  });

  it('auto-flips locked commutators on their exact period', () => {
    const lvl: LevelDef = {
      id: 91,
      title: 'Auto Flip',
      subtitle: '',
      hint: '',
      parMoves: 1,
      parCycles: 2,
      detents: 8,
      hubCommutatorId: 'hub_auto',
      rings: [
        {
          id: 'r0',
          label: 'R0',
          detents: 8,
          initialOffset: 0,
          arcs: [{ id: 'a0', start: 0, end: 0 }],
          nodes: [{ id: 'rn', angle: 0, kind: 'receptor', polarity: 'neg' }],
        },
      ],
      bridges: [{ id: 'h0', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 }],
      gearLinks: [],
      commutators: [
        { id: 'hub_auto', label: 'Hub', mode: 'hub', initialState: true, autoPeriod: 1, locked: true },
      ],
    };

    const s0 = createInitialState(lvl);
    expect(s0.commutators['hub_auto']).toBe(true); // +

    const s1 = stepTick(lvl, s0).state;
    expect(s1.won).toBe(false);
    expect(s1.commutators['hub_auto']).toBe(false); // auto-flipped to -

    const s2 = stepTick(lvl, s1).state;
    expect(s2.won).toBe(true);
    expect(computeStars(lvl, s2)).toBe(3);
  });

  it('scores 1, 2, and 3 stars accurately based on par and faults', () => {
    const lvl = makeCapacitorLevel();
    const base = createInitialState(lvl);

    expect(computeStars(lvl, { ...base, won: false })).toBe(0);
    expect(computeStars(lvl, { ...base, won: true, moves: 1, cycles: 3, faults: 0 })).toBe(3);
    expect(computeStars(lvl, { ...base, won: true, moves: 1, cycles: 4, faults: 0 })).toBe(2);
    expect(computeStars(lvl, { ...base, won: true, moves: 1, cycles: 3, faults: 1 })).toBe(2);
    expect(computeStars(lvl, { ...base, won: true, moves: 2, cycles: 3, faults: 0 })).toBe(1);
  });

  it('produces deterministic state hashes that change after state transitions', () => {
    const lvl = makeCapacitorLevel();
    const s0 = createInitialState(lvl);
    const s0b = createInitialState(lvl);
    const s1 = rotateRing(lvl, s0, 'r0', 1).state;

    expect(stateHash(lvl, s0)).toBe(stateHash(lvl, s0b));
    expect(stateHash(lvl, s0)).not.toBe(stateHash(lvl, s1));
  });
});
