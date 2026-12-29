import { describe, expect, it } from 'vitest';
import { evaluateCircuit } from '../src/core/circuit';
import { calculateDCFlow } from '../src/core/current';
import { createEpicycleArmsForLevel } from '../src/core/epicycle';
import { createRetrogradeSetForLevel } from '../src/core/retrograde';
import {
  computeStars,
  createInitialState,
  rotateRing,
  stepTick,
  toggleClutch,
  toggleCommutator,
} from '../src/core/simulation';
import { level05 } from './levelImports';

describe('Level 5 Cosmic Championship — Ultimate Synthesis', () => {
  it('combines 4 rotors, 4 epicycle arms, 3 retrograde probes, 4 rotating obstacles, dual capacitors, clutch & gear, and 75s timer', () => {
    expect(level05.title).toBe('Cosmic Championship');
    expect(level05.pressureSeconds).toBe(75);
    expect(level05.rings).toHaveLength(4);
    expect(level05.gearLinks).toHaveLength(2);
    expect(level05.commutators).toHaveLength(3);

    const caps = level05.rings.flatMap((r) => r.nodes).filter((n) => n.kind === 'capacitor');
    expect(caps).toHaveLength(2);

    expect(createEpicycleArmsForLevel(level05)).toHaveLength(4);

    const retro = createRetrogradeSetForLevel(level05);
    expect(retro.arms).toHaveLength(3);
    expect(retro.obstacles).toHaveLength(4);
    const patterns = new Set(retro.obstacles.map((o) => o.pattern));
    expect(patterns.has('burst')).toBe(true);
    expect(patterns.has('pulsed')).toBe(true);
    expect(patterns.has('oscillating')).toBe(true);
  });

  it('completes the 3-beat harmonic synthesis with 4 locked receptors, high DC flow, and 3 stars', () => {
    let s = createInitialState(level05);
    // Beat 1 (+): Clutched turn r0 -1 aligns both r0 & r1 -> charge C1 (+)
    s = rotateRing(level05, s, 'r0', -1).state;
    s = stepTick(level05, s).state;
    expect(s.capacitors['l5_cap_a']).toEqual({ charge: 2, polarity: 'pos' });

    // Beat 2 (−): Unclutch, move r1 -3 -> charge C2 (−)
    s = toggleClutch(level05, s, 'g5_clutch').state;
    s = rotateRing(level05, s, 'r1', -3).state;
    s = stepTick(level05, s).state;
    expect(s.capacitors['l5_cap_b']).toEqual({ charge: 2, polarity: 'neg' });

    // Beat 3 (+): Return r1 +3, align r2 +1 (×2 moves r3!), Inverter OFF, Gate ON
    s = rotateRing(level05, s, 'r1', 3).state;
    s = rotateRing(level05, s, 'r2', 1).state;
    s = toggleCommutator(level05, s, 'cm_inv').state;
    s = toggleCommutator(level05, s, 'cm_gate').state;

    const circuit = evaluateCircuit(level05, s);
    const dc = calculateDCFlow(level05, s, circuit);
    expect(circuit.hasShort).toBe(false);
    expect(circuit.allReceptorsSatisfied).toBe(true);
    expect(dc.status).toBe('flowing');
    expect(dc.efficiencyPct).toBeGreaterThanOrEqual(70);

    s = stepTick(level05, s).state;
    expect(s.won).toBe(true);
    expect(computeStars(level05, s)).toBe(3);
  });
});
