import type { LevelDef } from '../core/types';

/**
 * Level 3 — Celestial Relay Chamber
 * Introduces:
 * - Interconnected commutator networks (paired static + manual relay inverters)
 * - Multiple rotating planetary & epicycle arms (3 synchronized epicycles + 2 retrograde probes)
 * - Coordinated clutch + commutator flip sequencing (−1:1 clutch, fixed ×2 gear ratio)
 * - Heightened crystal balancing sensitivity under rapid counter-rotation
 * Optimal solution:
 *   r0 -2 (while clutched: r0=1, r1=0, r2=0)
 *   toggle clutch OFF (1 move)
 *   r0 -1 (independent: r0=0, r1=0, r2=0)
 *   toggle cm1 ON (1 move)
 *   step -> WIN (5 moves, 1 cycle).
 */
export const level03: LevelDef = {
  id: 3,
  title: 'Celestial Relay Chamber',
  subtitle: 'Coordinate interconnected commutators, clutch −1:1 / ×2 gears, and three rotating arms while keeping the crystal balanced.',
  hint: 'While the −1:1 clutch is engaged, turn Inner CCW twice so Middle and Outer lock at 3 and 9 o’clock. Disengage the clutch (C), turn Inner CCW once more, coordinate the IX Commutator (F / ⇄) ON, and Pulse.',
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
        { id: 'l3_relay_a', angle: 2, kind: 'relay', label: 'RA' },
      ],
    },
    {
      id: 'r1',
      label: 'Middle Ring',
      detents: 12,
      initialOffset: 10,
      arcs: [{ id: 'a1', start: 3, end: 9 }],
      nodes: [
        { id: 'l3_relay_b', angle: 5, kind: 'relay', label: 'RB' },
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
    { id: 'b_relay', fromRingId: 'r0', toRingId: 'r1', worldAngle: 6, commutatorId: 'cm_relay' },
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
      id: 'cm_relay',
      label: 'Relay Link',
      mode: 'invert',
      worldAngle: 6,
      visualRadiusIndex: 1,
      initialState: false,
    },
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
