import type { LevelDef } from '../core/types';

/**
 * Level 2 — Split-Ring Finale (High-Pressure Finale)
 * Combines:
 * - Epicycle arm commutator control (dual counter-sweeping harmonic arms)
 * - Moving retrograde planetary arms & pulsed/burst rotating obstacle vanes
 * - Spinning rotors with optional clutchable −1:1 coupling
 * - 12V Direct Current dual-polarity split-ring maintenance (Amber + / Cyan −)
 * - Crystal balancing under a 45-second harmonic pressure timer
 * Optimal solution: r0 +1, r1 +2, toggle cm1 ON, step (4 moves, 1 cycle).
 */
export const level02: LevelDef = {
  id: 2,
  title: 'Split-Ring Finale',
  subtitle: 'High-pressure finale: master dual commutators, retrograde arms, spinning rotors, DC balance & crystal stability before pressure runs out.',
  hint: 'Align Inner Ring (+1 CW) and Outer Ring (+2 CW) to separate Amber (+) and Cyan (−) across the split-ring gaps, flip the Commutator (F / ⇄) ON, keep the crystal steady, and Pulse (Space) before the pressure gauge hits 0!',
  parMoves: 4,
  parCycles: 1,
  pressureSeconds: 45,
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
  gearLinks: [
    {
      id: 'g2_clutch',
      label: 'Clutch −1:1',
      driverRingId: 'r0',
      drivenRingId: 'r1',
      multiplier: -1,
      bidirectional: true,
      clutchable: true,
      initiallyEngaged: false,
    },
  ],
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
