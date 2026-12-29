import { describe, expect, it } from 'vitest';
import { evaluateCircuit } from '../src/core/circuit';
import { createInitialState } from '../src/core/simulation';
import {
  SIGNAL_NEG,
  SIGNAL_POS,
  SIGNAL_SHORT,
  type LevelDef,
} from '../src/core/types';

function makeLoopShortLevel(): LevelDef {
  return {
    id: 99,
    title: 'Short Loop Test',
    subtitle: '',
    hint: '',
    parMoves: 1,
    parCycles: 1,
    detents: 8,
    hubInitialPolarity: 'pos',
    rings: [
      {
        id: 'r0',
        label: 'R0',
        detents: 8,
        initialOffset: 0,
        arcs: [{ id: 'a0', start: 0, end: 7 }], // Full unbroken ring
        nodes: [{ id: 'rec', angle: 2, kind: 'receptor', polarity: 'pos' }],
      },
      {
        id: 'r1',
        label: 'R1',
        detents: 8,
        initialOffset: 0,
        arcs: [{ id: 'a1', start: 0, end: 7 }], // Full unbroken ring
        nodes: [],
      },
    ],
    bridges: [
      { id: 'h', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
      { id: 'b_pos', fromRingId: 'r0', toRingId: 'r1', worldAngle: 2, staticInvert: false },
      { id: 'b_inv', fromRingId: 'r0', toRingId: 'r1', worldAngle: 6, staticInvert: true },
    ],
    gearLinks: [],
    commutators: [],
  };
}

describe('Circuit BFS Polarity Solver', () => {
  it('terminates on cyclic inverting loops and flags SHORT conflict', () => {
    const lvl = makeLoopShortLevel();
    const state = createInitialState(lvl);
    const ev = evaluateCircuit(lvl, state);

    expect(ev.hasShort).toBe(true);
    expect(ev.segmentSignals['r0:a0']).toBe(SIGNAL_SHORT);
    expect(ev.segmentSignals['r1:a1']).toBe(SIGNAL_SHORT);
    expect(ev.nodeSignals['rec']).toBe(SIGNAL_SHORT);
    expect(ev.receptorStatus['rec']).toBe('short');
    expect(ev.allReceptorsSatisfied).toBe(false);
  });

  it('isolates opposite polarities across split-ring arcs', () => {
    const lvl: LevelDef = {
      id: 98,
      title: 'Split Ring Isolation',
      subtitle: '',
      hint: '',
      parMoves: 1,
      parCycles: 1,
      detents: 8,
      hubInitialPolarity: 'pos',
      rings: [
        {
          id: 'r0',
          label: 'R0',
          detents: 8,
          initialOffset: 0,
          arcs: [{ id: 'a0', start: 6, end: 2 }],
          nodes: [],
        },
        {
          id: 'r1',
          label: 'R1',
          detents: 8,
          initialOffset: 0,
          arcs: [
            { id: 's_pos', start: 6, end: 6 },
            { id: 's_neg', start: 2, end: 2 },
          ],
          nodes: [
            { id: 'rp', angle: 6, kind: 'receptor', polarity: 'pos' },
            { id: 'rn', angle: 2, kind: 'receptor', polarity: 'neg' },
          ],
        },
      ],
      bridges: [
        { id: 'h', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
        { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 6 },
        { id: 'b2', fromRingId: 'r0', toRingId: 'r1', worldAngle: 2, staticInvert: true },
      ],
      gearLinks: [],
      commutators: [],
    };

    const ev = evaluateCircuit(lvl, createInitialState(lvl));
    expect(ev.hasShort).toBe(false);
    expect(ev.nodeSignals['rp']).toBe(SIGNAL_POS);
    expect(ev.nodeSignals['rn']).toBe(SIGNAL_NEG);
    expect(ev.allReceptorsSatisfied).toBe(true);
  });
});
