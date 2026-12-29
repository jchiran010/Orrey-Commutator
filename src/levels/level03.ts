import type { LevelDef } from '../core/types';

/**
 * Level 3 — Counter-Rotation
 * Introduces: 12-detent clock face, toggleable Clutch (-1:1 counter-rotation),
 * fixed ×2 gear ratio (1:2), and non-commutative move ordering.
 * Optimal solution:
 *   r0 -2 (while clutched: r0=1, r1=0, r2=0)
 *   toggle clutch OFF (1 move)
 *   r0 -1 (independent: r0=0, r1=0, r2=0)
 *   toggle cm1 ON (1 move)
 *   step -> WIN (5 moves, 1 cycle).
 */
export const level03: LevelDef = {
  id: 3,
  title: 'Counter-Rotation',
  subtitle: 'Sequence the clutch before rotating — order determines which gears stay aligned.',
  hint: 'While the −1:1 clutch is engaged, turn the Inner Ring CCW twice so the Middle and Outer Rings lock at 3 and 9 o’clock. Then disengage the clutch (C), turn Inner CCW once more, and flip the Commutator (⇄).',
  parMoves: 5,
  parCycles: 1,
  detents: 12,
  hubInitialPolarity: 'pos',
  rings: [
    {
      id: 'r0',
      label: 'Inner Ring',
      detents: 12,
      initialOffset: 3,
      arcs: [{ id: 'a0', start: 0, end: 3 }],
      nodes: [
        { id: 'l3_rec0', angle: 1, kind: 'receptor', polarity: 'pos', label: 'A' },
      ],
    },
    {
      id: 'r1',
      label: 'Middle Ring',
      detents: 12,
      initialOffset: 10,
      arcs: [{ id: 'a1', start: 3, end: 9 }],
      nodes: [
        { id: 'l3_rec1', angle: 6, kind: 'receptor', polarity: 'neg', label: 'B' },
      ],
    },
    {
      id: 'r2',
      label: 'Outer Ring',
      detents: 12,
      initialOffset: 8,
      arcs: [{ id: 'a2', start: 9, end: 10 }],
      nodes: [
        { id: 'l3_rec2', angle: 10, kind: 'receptor', polarity: 'pos', label: 'C' },
      ],
    },
  ],
  bridges: [
    { id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
    { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 3, staticInvert: true },
    { id: 'b2', fromRingId: 'r1', toRingId: 'r2', worldAngle: 9, commutatorId: 'cm1' },
  ],
  gearLinks: [
    {
      id: 'g_clutch',
      label: 'Clutch −1:1',
      driverRingId: 'r0',
      drivenRingId: 'r1',
      multiplier: -1,
      bidirectional: true,
      clutchable: true,
      initiallyEngaged: true,
    },
    {
      id: 'g_fixed',
      label: 'Gear ×2',
      driverRingId: 'r1',
      drivenRingId: 'r2',
      multiplier: 2,
      bidirectional: false,
      clutchable: false,
      initiallyEngaged: true,
    },
  ],
  commutators: [
    {
      id: 'cm1',
      label: 'Commutator ⇄',
      mode: 'invert',
      worldAngle: 9,
      visualRadiusIndex: 2,
      initialState: false,
    },
  ],
};
