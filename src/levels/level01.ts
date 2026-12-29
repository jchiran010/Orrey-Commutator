import type { LevelDef } from '../core/types';

/**
 * Level 1 — First Meridian
 * Introduces: Concentric detent rotation, conductive brass arcs, radial bridges, and Pulse/Step.
 * Optimal solution: r0 -2, r1 +1, step (3 moves, 1 cycle).
 */
export const level01: LevelDef = {
  id: 1,
  title: 'First Meridian',
  subtitle: 'Align the brass meridians to carry Amber (+) power to both receptors.',
  hint: 'Turn the Inner Ring counter-clockwise twice (2 clicks) to bridge 12 and 6 o’clock, then turn the Outer Ring clockwise once.',
  parMoves: 3,
  parCycles: 1,
  detents: 8,
  hubInitialPolarity: 'pos',
  rings: [
    {
      id: 'r0',
      label: 'Inner Ring',
      detents: 8,
      initialOffset: 2,
      arcs: [{ id: 'a0', start: 0, end: 4 }],
      nodes: [
        { id: 'l1_rec1', angle: 2, kind: 'receptor', polarity: 'pos', label: 'A' },
      ],
    },
    {
      id: 'r1',
      label: 'Outer Ring',
      detents: 8,
      initialOffset: 1,
      arcs: [{ id: 'a1', start: 0, end: 2 }],
      nodes: [
        { id: 'l1_rec2', angle: 2, kind: 'receptor', polarity: 'pos', label: 'B' },
      ],
    },
  ],
  bridges: [
    { id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
    { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 4 },
  ],
  gearLinks: [],
  commutators: [],
};
