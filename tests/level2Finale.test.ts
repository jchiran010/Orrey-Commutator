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
  toggleCommutator,
} from '../src/core/simulation';
import { level02 } from './levelImports';

describe('Level 2 High-Pressure Finale Integration', () => {
  it('activates dual epicycle arms, dual retrograde probes, pulsed+burst obstacles, clutch, and 45s pressure timer', () => {
    expect(level02.pressureSeconds).toBe(45);
    expect(level02.gearLinks.some((g) => g.clutchable)).toBe(true);
    expect(level02.commutators.some((c) => c.mode === 'invert')).toBe(true);

    const epi = createEpicycleArmsForLevel(level02);
    expect(epi).toHaveLength(2);
    expect(epi[0].gearRatio).toBeGreaterThan(0);
    expect(epi[1].gearRatio).toBeLessThan(0);

    const retro = createRetrogradeSetForLevel(level02);
    expect(retro.arms).toHaveLength(2);
    expect(retro.obstacles).toHaveLength(2);
    const patterns = new Set(retro.obstacles.map((o) => o.pattern));
    expect(patterns.has('burst')).toBe(true);
    expect(patterns.has('pulsed')).toBe(true);
  });

  it('achieves 100% DC efficiency and 3 stars on the dual-polarity split-ring finale', () => {
    let s = createInitialState(level02);
    s = rotateRing(level02, s, 'r0', 1).state;
    s = rotateRing(level02, s, 'r1', 2).state;
    s = toggleCommutator(level02, s, 'cm1').state;

    const circuit = evaluateCircuit(level02, s);
    const dc = calculateDCFlow(level02, s, circuit);
    expect(circuit.hasShort).toBe(false);
    expect(circuit.allReceptorsSatisfied).toBe(true);
    expect(dc.status).toBe('flowing');
    expect(dc.efficiencyPct).toBe(100);

    s = stepTick(level02, s).state;
    expect(s.won).toBe(true);
    expect(computeStars(level02, s)).toBe(3);
  });
});
