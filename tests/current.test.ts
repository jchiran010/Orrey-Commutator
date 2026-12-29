import { describe, expect, it } from 'vitest';
import {
  SHORT_CIRCUIT_OHM,
  SOURCE_VOLTAGE_V,
  calculateDCFlow,
} from '../src/core/current';
import { createInitialState, rotateRing } from '../src/core/simulation';
import type { LevelDef } from '../src/core/types';
import { level01, level02 } from './levelImports';

describe('Direct Current (DC) Flow Calculations & Connections', () => {
  it('reports zero current and open status when no loads are energized', () => {
    const empty: LevelDef = {
      ...level01,
      rings: [
        {
          id: 'r0',
          label: 'R0',
          detents: 8,
          initialOffset: 4, // Disconnected from Hub at world 0
          arcs: [{ id: 'a0', start: 0, end: 1 }],
          nodes: [{ id: 'rec', angle: 0, kind: 'receptor', polarity: 'pos' }],
        },
      ],
      bridges: [{ id: 'h1', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 }],
    };
    const report = calculateDCFlow(empty, createInitialState(empty));
    expect(report.status).toBe('open');
    expect(report.totalCurrentA).toBe(0);
    expect(report.totalPowerW).toBe(0);
    expect(report.activeConnectionCount).toBe(0);
    expect(report.connections[0].active).toBe(false);
  });

  it('computes Ohm’s Law current, power, resistance, and 100% matched efficiency on solved Level 1', () => {
    let s = createInitialState(level01);
    s = rotateRing(level01, s, 'r0', -2).state;
    s = rotateRing(level01, s, 'r1', 1).state;

    const report = calculateDCFlow(level01, s);
    expect(report.status).toBe('flowing');
    expect(report.busVoltageV).toBe(SOURCE_VOLTAGE_V);
    expect(report.totalCurrentA).toBeGreaterThan(0);
    expect(report.totalPowerW).toBeCloseTo(report.busVoltageV * report.totalCurrentA, 1);
    expect(report.equivalentResistanceOhm).toBeCloseTo(
      report.busVoltageV / report.totalCurrentA,
      1
    );
    expect(report.efficiencyPct).toBe(100);
    expect(report.activeConnectionCount).toBe(2);
    expect(report.bridgeCurrents['h1']).toBeGreaterThan(0);
    expect(report.bridgeCurrents['b1']).toBeGreaterThan(0);
  });

  it('reports lower efficiency when polarity mismatches a receptor', () => {
    // Level 2 solved position with inverter left OFF -> rec_neg receives wrong polarity (+)
    let s = createInitialState(level02);
    s = rotateRing(level02, s, 'r0', 1).state;
    s = rotateRing(level02, s, 'r1', 2).state;

    const report = calculateDCFlow(level02, s);
    expect(report.status).toBe('flowing');
    expect(report.efficiencyPct).toBeGreaterThan(0);
    expect(report.efficiencyPct).toBeLessThan(100);
  });

  it('detects surge fault current on short circuits', () => {
    const shortLvl: LevelDef = {
      id: 95,
      title: 'DC Short Test',
      subtitle: '',
      hint: '',
      parMoves: 1,
      parCycles: 1,
      detents: 8,
      hubInitialPolarity: 'pos',
      rings: [
        {
          id: 'r0',
          label: 'R0',
          detents: 8,
          initialOffset: 0,
          arcs: [{ id: 'a0', start: 0, end: 7 }],
          nodes: [{ id: 'n', angle: 2, kind: 'receptor', polarity: 'pos' }],
        },
        {
          id: 'r1',
          label: 'R1',
          detents: 8,
          initialOffset: 0,
          arcs: [{ id: 'a1', start: 0, end: 7 }],
          nodes: [],
        },
      ],
      bridges: [
        { id: 'h', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 },
        { id: 'b1', fromRingId: 'r0', toRingId: 'r1', worldAngle: 2, staticInvert: false },
        { id: 'b2', fromRingId: 'r0', toRingId: 'r1', worldAngle: 6, staticInvert: true },
      ],
      gearLinks: [],
      commutators: [],
    };
    const report = calculateDCFlow(shortLvl, createInitialState(shortLvl));
    expect(report.status).toBe('short');
    expect(report.totalCurrentA).toBeGreaterThanOrEqual(SOURCE_VOLTAGE_V / SHORT_CIRCUIT_OHM);
    expect(report.efficiencyPct).toBe(0);
    expect(report.connections.every((c) => c.isShort)).toBe(true);
  });
});
