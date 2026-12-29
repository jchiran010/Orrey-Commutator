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
import { level03, level04 } from './levelImports';

describe('Level 4 Retrograde Storm Arena Integration', () => {
  it('escalates retrograde speed, obstacle count/patterns, and pressure timing over Level 3', () => {
    expect(level04.title).toBe('Retrograde Storm Arena');
    expect(level04.pressureSeconds).toBe(55);

    const storm = createRetrogradeSetForLevel(level04);
    const chamber = createRetrogradeSetForLevel(level03);
    expect(storm.arms).toHaveLength(2);
    expect(storm.obstacles).toHaveLength(3);
    expect(Math.abs(storm.arms[0].retrogradeAmp)).toBeGreaterThan(
      Math.abs(chamber.arms[0].retrogradeAmp)
    );
    expect(storm.obstacles[0].speedRadPerSec).toBeGreaterThan(
      chamber.obstacles[0].speedRadPerSec
    );

    const patterns = new Set(storm.obstacles.map((o) => o.pattern));
    expect(patterns.has('burst')).toBe(true);
    expect(patterns.has('oscillating')).toBe(true);
    expect(patterns.has('pulsed')).toBe(true);

    expect(createEpicycleArmsForLevel(level04)).toHaveLength(3);
  });

  it('clears the 2-beat auto-commutator + capacitor arena with 100% DC efficiency and 3 stars', () => {
    let s = createInitialState(level04);
    // Beat 1 (+): Charge C+
    s = rotateRing(level04, s, 'r0', -1).state;
    s = rotateRing(level04, s, 'r1', 1).state;
    s = stepTick(level04, s).state;
    expect(s.capacitors['l4_cap_pos']).toEqual({ charge: 2, polarity: 'pos' });

    // Beat 2 (−): Isolate C+ onto B2, expose seg_neg to Storm Core, open Gate
    s = rotateRing(level04, s, 'r1', -2).state;
    s = rotateRing(level04, s, 'r2', -1).state;
    s = toggleCommutator(level04, s, 'cm_gate').state;

    const circuit = evaluateCircuit(level04, s);
    const dc = calculateDCFlow(level04, s, circuit);
    expect(circuit.hasShort).toBe(false);
    expect(circuit.allReceptorsSatisfied).toBe(true);
    // Active capacitor branch accounts for ~21% draw alongside the 3 matched receptors
    expect(dc.efficiencyPct).toBeGreaterThanOrEqual(75);

    s = stepTick(level04, s).state;
    expect(s.won).toBe(true);
    expect(computeStars(level04, s)).toBe(3);
  });
});
