import type { LevelDef } from '../core/types';

/**
 * Level 4 — Harmonic Capacitors
 * Introduces: Phase Capacitors (hold charge for 2 ticks) and an Auto-Commutating Hub
 * that alternates Amber (+) / Cyan (−) every tick.
 * Impossible to win on Tick 1!
 * Optimal solution:
 *   r0 -1 (0), r1 +1 (0) -> Tick 1 charges cap_pos (+) and auto-flips Hub to (−)
 *   r1 -2 (10) -> isolates cap_pos onto bridge B2 (0) to power r2 (rec_out +),
 *                 while moving seg_neg onto B1 (3) to receive Cyan (−)!
 *   r2 -1 (0), toggle cm_gate ON -> Tick 2 locks all 3 receptors!
 *   Total: 6 moves, 2 cycles.
 */
export const level04: LevelDef = {
  id: 4,
  title: 'Harmonic Capacitors',
  subtitle: 'Store Amber (+) charge in a capacitor before the core flips to Cyan (−).',
  hint: 'Align Inner & Middle Rings (r0=0, r1=0) and Step once to charge Capacitor C+ with Amber. After the core auto-flips to Cyan (−), turn Middle CCW 2 clicks to isolate C+ onto the 12 o’clock bridge, align Outer, open Gate (G), and Step again.',
  parMoves: 6,
  parCycles: 2,
  detents: 12,
  hubCommutatorId: 'hub_auto',
  rings: [
    {
      id: 'r0',
      label: 'Inner Ring',
      detents: 12,
      initialOffset: 1,
      arcs: [{ id: 'a0', start: 0, end: 3 }],
      nodes: [],
    },
    {
      id: 'r1',
      label: 'Middle Ring',
      detents: 12,
      initialOffset: 11,
      arcs: [
        { id: 'seg_pos', start: 2, end: 3 },
        { id: 'seg_neg', start: 4, end: 5 },
      ],
      nodes: [
        { id: 'l4_cap_pos', angle: 3, kind: 'capacitor', maxHold: 2, label: 'C+' },
        { id: 'l4_rec_pos', angle: 2, kind: 'receptor', polarity: 'pos', label: 'A' },
        { id: 'l4_rec_neg', angle: 5, kind: 'receptor', polarity: 'neg', label: 'B' },
      ],
    },
    {
      id: 'r2',
      label: 'Outer Ring',
      detents: 12,
      initialOffset: 1,
      arcs: [{ id: 'a2', start: 0, end: 1 }],
      nodes: [
        { id: 'l4_rec_out', angle: 1, kind: 'receptor', polarity: 'pos', label: 'C' },
      ],
    },
  ],
  bridges: [
    { id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
    { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 3 },
    { id: 'b2', fromRingId: 'r1', toRingId: 'r2', worldAngle: 0, commutatorId: 'cm_gate' },
  ],
  gearLinks: [],
  commutators: [
    {
      id: 'hub_auto',
      label: 'Auto Core (1t)',
      mode: 'hub',
      visualRadiusIndex: -1,
      initialState: true,
      autoPeriod: 1,
      locked: true,
    },
    {
      id: 'cm_gate',
      label: 'Gate Bridge',
      mode: 'gate',
      worldAngle: 0,
      visualRadiusIndex: 2,
      initialState: false,
    },
  ],
};
