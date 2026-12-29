import type { LevelDef } from '../core/types';

/**
 * Level 5 — The Grand Orrery
 * Synthesis (No New Rules): 4 concentric rings, split-ring arcs, auto-commutating Hub,
 * toggleable −1:1 clutch, fixed ×2 gear ratio, manual inverter, manual gate, and
 * Phase Capacitor choreography across a 3-tick harmonic climax!
 *
 * Canonical 3-tick symphony:
 * - Start: r0=1, r1=11, r2=11, r3=10, clutch=OFF, cm_inv=ON (wrong!), cm_gate=OFF.
 * - Turn 1 (Hub = +):
 *     Align r0 -> 0 (1), r1 -> 0 (1) -> Tick 1 charges cap_a (+, hold 2). Hub flips to (−).
 * - Turn 2 (Hub = −):
 *     Turn r1 CCW 3 clicks -> offset 9 (seg_neg [5,6] -> world [2,3] hits B1; seg_pos [2,3] -> [11,0] isolated!).
 *     Tick 2 charges cap_b (−, hold 2). cap_a decays to 1. Hub flips back to (+).
 * - Turn 3 (Hub = +):
 *     Turn r1 CW 3 clicks -> offset 0 (seg_pos back on B1 (+), seg_neg on [5,6] feeding cap_b (−) to B2 at 6!).
 *     Align r2 -> 0 (1 click CW; fixed ×2 moves r3: 10 -> 0 simultaneously!).
 *     Flip cm_inv OFF (1) so B2 passes clean Cyan (−) without inverting!
 *     Flip cm_gate ON (1) to close B3 (r2 -> r3)!
 *     Tick 3: ALL 4 RECEPTORS (2+, 2−) LOCK IN HARMONY!
 */
export const level05: LevelDef = {
  id: 5,
  title: 'The Grand Orrery',
  subtitle: 'Synthesize clutches, split-rings, commutators, and dual capacitors into a 3-beat lock.',
  hint: 'Tick 1 (+): align r0 & r1 to charge C1 (+). Tick 2 (−): turn r1 CCW 3 clicks to isolate C1 and charge C2 (−). Tick 3 (+): return r1 to 0, align r2 (+1 moves r3 ×2!), turn Inverter OFF, open Gate, and lock all 4 receptors.',
  parMoves: 12,
  parCycles: 3,
  detents: 12,
  hubCommutatorId: 'hub_auto_5',
  rings: [
    {
      id: 'r0',
      label: 'Core Ring',
      detents: 12,
      initialOffset: 1,
      arcs: [{ id: 'a0', start: 0, end: 3 }],
      nodes: [
        { id: 'l5_rec_p1', angle: 1, kind: 'receptor', polarity: 'pos', label: 'A' },
      ],
    },
    {
      id: 'r1',
      label: 'Commutator Ring',
      detents: 12,
      initialOffset: 11,
      arcs: [
        { id: 'seg_pos', start: 2, end: 3 },
        { id: 'seg_neg', start: 5, end: 6 },
      ],
      nodes: [
        { id: 'l5_cap_a', angle: 2, kind: 'capacitor', maxHold: 2, label: 'C1' },
        { id: 'l5_rec_p2', angle: 3, kind: 'receptor', polarity: 'pos', label: 'B' },
        { id: 'l5_cap_b', angle: 5, kind: 'capacitor', maxHold: 2, label: 'C2' },
      ],
    },
    {
      id: 'r2',
      label: 'Harmonic Ring',
      detents: 12,
      initialOffset: 11,
      arcs: [{ id: 'a2', start: 6, end: 9 }],
      nodes: [
        { id: 'l5_rec_n1', angle: 8, kind: 'receptor', polarity: 'neg', label: 'C' },
      ],
    },
    {
      id: 'r3',
      label: 'Outer Crown',
      detents: 12,
      initialOffset: 10,
      arcs: [{ id: 'a3', start: 9, end: 11 }],
      nodes: [
        { id: 'l5_rec_n2', angle: 11, kind: 'receptor', polarity: 'neg', label: 'D' },
      ],
    },
  ],
  bridges: [
    { id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
    { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 3 },
    { id: 'b2', fromRingId: 'r1', toRingId: 'r2', worldAngle: 6, commutatorId: 'cm_inv' },
    { id: 'b3', fromRingId: 'r2', toRingId: 'r3', worldAngle: 9, commutatorId: 'cm_gate' },
  ],
  gearLinks: [
    {
      id: 'g5_clutch',
      label: 'Clutch −1:1',
      driverRingId: 'r0',
      drivenRingId: 'r1',
      multiplier: -1,
      bidirectional: true,
      clutchable: true,
      initiallyEngaged: true,
    },
    {
      id: 'g5_fixed',
      label: 'Gear ×2',
      driverRingId: 'r2',
      drivenRingId: 'r3',
      multiplier: 2,
      bidirectional: false,
      clutchable: false,
      initiallyEngaged: true,
    },
  ],
  commutators: [
    {
      id: 'hub_auto_5',
      label: 'Auto Core (1t)',
      mode: 'hub',
      visualRadiusIndex: -1,
      initialState: true,
      autoPeriod: 1,
      locked: true,
    },
    {
      id: 'cm_inv',
      label: 'Inverter ⇄',
      mode: 'invert',
      worldAngle: 6,
      visualRadiusIndex: 2,
      initialState: true,
    },
    {
      id: 'cm_gate',
      label: 'Crown Gate',
      mode: 'gate',
      worldAngle: 9,
      visualRadiusIndex: 3,
      initialState: false,
    },
  ],
};
