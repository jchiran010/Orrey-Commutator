import type { LevelDef } from '../core/types';

/**
 * Level 5 — Cosmic Championship (Ultimate Synthesis)
 * Combines ALL previous mechanics:
 * - 4 concentric spinning rotors (12 detents, 1.2× championship speed scale)
 * - Clutchable −1:1 gear coupling + fixed ×2 gear drive
 * - 4 synchronized epicycle arms crowning all 4 rings
 * - 3 retrograde planetary probes + 4 multi-pattern rotating obstacle vanes
 * - Auto-commutating Solar Core (1t) + Manual Inverter (⇄) + Crown Gate
 * - Dual Phase Capacitors (C1+, C2−) across a 3-beat harmonic resonance finale
 * - 75-second Championship Pressure Timer & ultimate crystal balancing challenge
 *
 * Canonical 3-tick symphony:
 * - Tick 1 (+): r0 -1 (clutched -> r0=0, r1=0) -> Pulse charges C1 (+). Hub flips to (−).
 * - Tick 2 (−): Unclutch (C), r1 -3 (offset 9) -> Pulse charges C2 (−). Hub flips to (+).
 * - Tick 3 (+): r1 +3 (offset 0), r2 +1 (r2=0 & fixed ×2 -> r3=0),
 *               Inverter OFF (F), Crown Gate ON (G) -> Pulse locks ALL 4 RECEPTORS (2+, 2−)!
 */
export const level05: LevelDef = {
  id: 5,
  title: 'Cosmic Championship',
  subtitle: 'Ultimate synthesis: 4 spinning rotors, 4 epicycle arms, 3-beat dual capacitors, clutches, retrograde storm & crystal balance under 75s.',
  hint: 'Beat 1 (+): turn r0 CCW once (moves r1 via clutch) & Pulse to charge C1. Beat 2 (−): unclutch (C), turn r1 CCW 3 clicks & Pulse to charge C2. Beat 3 (+): return r1 to 0, turn r2 CW once (×2 locks r3!), flip Inverter OFF (F), open Gate (G), and Pulse!',
  parMoves: 12,
  parCycles: 3,
  pressureSeconds: 75,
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
      label: 'Championship Core (1t)',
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
