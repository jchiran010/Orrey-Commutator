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
import { level03 } from './levelImports';

describe('Level 3 Celestial Relay Chamber Integration', () => {
  it('features interconnected commutators, relay bridges, 3 epicycle arms, and coordinated retrograde hazards', () => {
    expect(level03.title).toBe('Celestial Relay Chamber');
    expect(level03.bridges.length).toBeGreaterThanOrEqual(4);
    expect(level03.commutators).toHaveLength(2);
    expect(level03.gearLinks).toHaveLength(2);

    const relayNodes = level03.rings.flatMap((r) => r.nodes).filter((n) => n.kind === 'relay');
    expect(relayNodes.length).toBeGreaterThanOrEqual(2);

    const epi = createEpicycleArmsForLevel(level03);
    expect(epi).toHaveLength(3);

    const retro = createRetrogradeSetForLevel(level03);
    expect(retro.arms).toHaveLength(2);
    expect(retro.obstacles).toHaveLength(2);
    const patterns = new Set(retro.obstacles.map((o) => o.pattern));
    expect(patterns.has('pulsed')).toBe(true);
    expect(patterns.has('oscillating')).toBe(true);
  });

  it('requires coordinated clutch + commutator flipping to achieve 100% DC efficiency and 3 stars', () => {
    let s = createInitialState(level03);
    // Clutched turn aligns middle & outer rings via -1:1 and ×2 gears
    s = rotateRing(level03, s, 'r0', -2).state;
    // Disengage clutch before independent inner adjustment
    s = toggleClutch(level03, s, 'g_clutch').state;
    s = rotateRing(level03, s, 'r0', -1).state;
    // Flip IX commutator to restore Amber (+) on Outer Ring
    s = toggleCommutator(level03, s, 'cm1').state;

    const circuit = evaluateCircuit(level03, s);
    const dc = calculateDCFlow(level03, s, circuit);
    expect(circuit.hasShort).toBe(false);
    expect(circuit.allReceptorsSatisfied).toBe(true);
    expect(dc.efficiencyPct).toBe(100);

    s = stepTick(level03, s).state;
    expect(s.won).toBe(true);
    expect(computeStars(level03, s)).toBe(3);
  });
});
