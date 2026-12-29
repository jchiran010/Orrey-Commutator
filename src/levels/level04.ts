import type { LevelDef } from '../core/types';

/**
 * Level 4 — Retrograde Storm Arena
 * Combines:
 * - Faster rotating planetary obstacle vanes (burst + oscillating + pulsed triad)
 * - High-amplitude complex retrograde arm sweeps
 * - Increased rotor snap speed (+35%) testing crystal balance & timing
 * - Auto-commutating Solar Core (1-tick alternation) + Phase Capacitor (hold 2) + Gate Bridge
 * - 55-second Storm Arena pressure timer
 * Optimal solution:
 *   r0 -1 (0), r1 +1 (0) -> Tick 1 charges C+ (+) & auto-flips Hub to (−)
 *   r1 -2 (10) -> isolates C+ onto B2 (0) to power r2, exposes seg_neg to Hub (−)
 *   r2 -1 (0), toggle cm_gate ON -> Tick 2 locks all 3 receptors!
 *   Total: 6 moves, 2 cycles.
 */
export const level04: LevelDef = {
  id: 4,
  title: 'Retrograde Storm Arena',
  subtitle: 'High-speed rotors, fast storm obstacles, and an auto-flipping core — charge C+ on Beat 1, isolate & gate on Beat 2.',
  hint: 'Beat 1 (+): align r0 & r1 and Pulse to charge Capacitor C+ with Amber. After the core auto-flips to Cyan (−), turn Middle CCW 2 clicks, align Outer, open Gate (G), and Pulse inside the 55s storm window.',
  parMoves: 6,
  parCycles: 2,
  pressureSeconds: 55,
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
      label: 'Storm Core (1t)',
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
