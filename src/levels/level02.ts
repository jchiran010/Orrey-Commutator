import type { LevelDef } from '../core/types';

/**
 * Level 2 — Split-Ring Reversal
 * Introduces: Split-ring ceramic insulation gaps, Amber (+) vs Cyan (−) polarity,
 * and a manual Commutator Inverter switch.
 * Optimal solution: r0 +1, r1 +2, toggle cm1 ON, step (4 moves, 1 cycle).
 */
export const level02: LevelDef = {
  id: 2,
  title: 'Split-Ring Reversal',
  subtitle: 'Isolate dual polarities with split-ring gaps and engage the commutator inverter.',
  hint: 'Align the Inner arc to touch both 3 and 9 o’clock bridges, line the Outer split-ring arcs under their matching receptors, and flip the Commutator (⇄) to Cyan (−).',
  parMoves: 4,
  parCycles: 1,
  detents: 8,
  hubInitialPolarity: 'pos',
  rings: [
    {
      id: 'r0',
      label: 'Inner Ring',
      detents: 8,
      initialOffset: 7,
      arcs: [{ id: 'a0', start: 6, end: 2 }],
      nodes: [
        { id: 'l2_rec_in', angle: 0, kind: 'receptor', polarity: 'pos', label: 'A' },
      ],
    },
    {
      id: 'r1',
      label: 'Outer Ring',
      detents: 8,
      initialOffset: 6,
      arcs: [
        { id: 'seg_neg', start: 1, end: 2 },
        { id: 'seg_pos', start: 5, end: 6 },
      ],
      nodes: [
        { id: 'l2_rec_neg', angle: 1, kind: 'receptor', polarity: 'neg', label: 'B' },
        { id: 'l2_rec_pos', angle: 5, kind: 'receptor', polarity: 'pos', label: 'C' },
      ],
    },
  ],
  bridges: [
    { id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
    { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 2, commutatorId: 'cm1' },
    { id: 'b2', fromRingId: 'r0', toRingId: 'r1', worldAngle: 6 },
  ],
  gearLinks: [],
  commutators: [
    {
      id: 'cm1',
      label: 'Commutator ⇄',
      mode: 'invert',
      worldAngle: 2,
      visualRadiusIndex: 1,
      initialState: false,
    },
  ],
};
