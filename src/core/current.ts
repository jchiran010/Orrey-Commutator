import { evaluateCircuit } from './circuit';
import {
  SIGNAL_NEG,
  SIGNAL_NONE,
  SIGNAL_POS,
  SIGNAL_SHORT,
  type CircuitEval,
  type GameState,
  type LevelDef,
  type Polarity,
  type SignalMask,
} from './types';

export const SOURCE_VOLTAGE_V = 12;
export const ARC_RESISTANCE_OHM = 1.0;
export const BRIDGE_RESISTANCE_OHM = 0.5;
export const INVERTER_RESISTANCE_OHM = 1.5;
export const RECEPTOR_LOAD_OHM = 6.0;
export const CAPACITOR_CHARGE_OHM = 8.0;
export const SHORT_CIRCUIT_OHM = 0.5;
export const OVERLOAD_CURRENT_A = 10.0;

export type CurrentDirection = 'forward' | 'reverse' | 'short' | 'none';
export type DCBusStatus = 'open' | 'flowing' | 'overload' | 'short';

export interface ElectricalConnection {
  id: string;
  fromId: string;
  toId: string;
  polarity: Polarity | 'short' | 'none';
  voltageV: number;
  resistanceOhm: number;
  currentA: number;
  powerW: number;
  direction: CurrentDirection;
  active: boolean;
  isShort: boolean;
}

export interface DCFlowReport {
  busVoltageV: number;
  totalCurrentA: number;
  totalPowerW: number;
  equivalentResistanceOhm: number;
  efficiencyPct: number;
  status: DCBusStatus;
  activeConnectionCount: number;
  connections: ElectricalConnection[];
  bridgeCurrents: Record<string, number>;
  segmentCurrents: Record<string, number>;
  nodeCurrents: Record<string, number>;
}

function maskToPolarity(mask: SignalMask): Polarity | 'short' | 'none' {
  if (mask === SIGNAL_SHORT) return 'short';
  if (mask === SIGNAL_POS) return 'pos';
  if (mask === SIGNAL_NEG) return 'neg';
  return 'none';
}

function maskToDirection(mask: SignalMask): CurrentDirection {
  if (mask === SIGNAL_SHORT) return 'short';
  if (mask === SIGNAL_POS) return 'forward';
  if (mask === SIGNAL_NEG) return 'reverse';
  return 'none';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Pure Direct Current (DC) flow analyzer built on top of CircuitEval.
 * Calculates Ohm's Law currents (I = V / R), power dissipation (P = V * I),
 * equivalent resistance, branch flow directions, efficiency, and short-circuit surges.
 */
export function calculateDCFlow(
  level: LevelDef,
  state: GameState,
  precomputedCircuit?: CircuitEval
): DCFlowReport {
  const circuit = precomputedCircuit ?? evaluateCircuit(level, state);

  const nodeCurrents: Record<string, number> = {};
  const segmentCurrents: Record<string, number> = {};
  const bridgeCurrents: Record<string, number> = {};
  const connections: ElectricalConnection[] = [];

  let totalCurrentA = 0;
  let matchedPowerW = 0;
  let activeLoadCount = 0;
  let activeSourceCount = 1; // Central Solar Core

  for (const cap of Object.values(state.capacitors)) {
    if (cap.charge > 0 && cap.polarity) activeSourceCount += 1;
  }

  // Evaluate load draws at each powered node (Receptors & Capacitors)
  for (const ring of level.rings) {
    for (const node of ring.nodes) {
      const sig = circuit.nodeSignals[node.id] ?? SIGNAL_NONE;
      if (sig === SIGNAL_NONE) {
        nodeCurrents[node.id] = 0;
        continue;
      }

      if (sig === SIGNAL_SHORT) {
        const surge = round2(SOURCE_VOLTAGE_V / SHORT_CIRCUIT_OHM);
        nodeCurrents[node.id] = surge;
        activeLoadCount += 1;
        continue;
      }

      if (node.kind === 'receptor') {
        const drawR = RECEPTOR_LOAD_OHM + ARC_RESISTANCE_OHM;
        const currentA = round2(SOURCE_VOLTAGE_V / drawR);
        nodeCurrents[node.id] = currentA;
        totalCurrentA += currentA;
        activeLoadCount += 1;
        if (circuit.receptorStatus[node.id] === 'locked') {
          matchedPowerW += SOURCE_VOLTAGE_V * currentA;
        }
      } else if (node.kind === 'capacitor') {
        const drawR = CAPACITOR_CHARGE_OHM + ARC_RESISTANCE_OHM;
        const currentA = round2(SOURCE_VOLTAGE_V / drawR);
        nodeCurrents[node.id] = currentA;
        totalCurrentA += currentA;
        activeLoadCount += 1;
      } else {
        // Relay pin carries negligible internal resistance
        nodeCurrents[node.id] = round2(SOURCE_VOLTAGE_V / (RECEPTOR_LOAD_OHM + ARC_RESISTANCE_OHM));
      }
    }
  }

  // Short-circuit surge overrides normal load summation
  if (circuit.hasShort) {
    const shortCurrent = round2(SOURCE_VOLTAGE_V / SHORT_CIRCUIT_OHM);
    totalCurrentA = shortCurrent * Math.max(1, Math.min(2, activeSourceCount));
  }

  // Evaluate radial bridge electrical connections
  let activeConnectionCount = 0;
  for (const bridge of level.bridges) {
    const be = circuit.bridgeEvals[bridge.id];
    if (!be || !be.active || (be.signalFrom === SIGNAL_NONE && be.signalTo === SIGNAL_NONE)) {
      bridgeCurrents[bridge.id] = 0;
      connections.push({
        id: bridge.id,
        fromId: bridge.fromRingId,
        toId: bridge.toRingId,
        polarity: 'none',
        voltageV: 0,
        resistanceOhm: round2(BRIDGE_RESISTANCE_OHM + (be?.inverting ? INVERTER_RESISTANCE_OHM : 0)),
        currentA: 0,
        powerW: 0,
        direction: 'none',
        active: false,
        isShort: false,
      });
      continue;
    }

    const resistance = be.short
      ? SHORT_CIRCUIT_OHM
      : BRIDGE_RESISTANCE_OHM + (be.inverting ? INVERTER_RESISTANCE_OHM : 0) + ARC_RESISTANCE_OHM;
    const rawCurrent = be.short
      ? SOURCE_VOLTAGE_V / SHORT_CIRCUIT_OHM
      : Math.max(0.5, totalCurrentA / Math.max(1, level.bridges.length * 0.5));
    const currentA = round2(rawCurrent);
    const powerW = round2(SOURCE_VOLTAGE_V * currentA);

    bridgeCurrents[bridge.id] = currentA;
    activeConnectionCount += 1;

    connections.push({
      id: bridge.id,
      fromId: bridge.fromRingId,
      toId: bridge.toRingId,
      polarity: maskToPolarity(be.signalTo),
      voltageV: SOURCE_VOLTAGE_V,
      resistanceOhm: round2(resistance),
      currentA,
      powerW,
      direction: maskToDirection(be.signalTo),
      active: true,
      isShort: be.short,
    });
  }

  // Evaluate segment currents for energized brass arcs
  for (const ring of level.rings) {
    for (const arc of ring.arcs) {
      const key = `${ring.id}:${arc.id}`;
      const sig = circuit.segmentSignals[key] ?? SIGNAL_NONE;
      if (sig === SIGNAL_NONE) {
        segmentCurrents[key] = 0;
      } else if (sig === SIGNAL_SHORT) {
        segmentCurrents[key] = round2(SOURCE_VOLTAGE_V / SHORT_CIRCUIT_OHM);
      } else {
        // Approximate current carried along segment from its hosted nodes or bus baseline
        let segLoad = 0;
        for (const node of ring.nodes) {
          if (circuit.nodeSignals[node.id] === sig && nodeCurrents[node.id]) {
            segLoad += nodeCurrents[node.id];
          }
        }
        segmentCurrents[key] = round2(Math.max(0.6, segLoad * 0.65));
      }
    }
  }

  totalCurrentA = round2(totalCurrentA);
  const busVoltageV = activeLoadCount > 0 || activeConnectionCount > 0 || circuit.hasShort ? SOURCE_VOLTAGE_V : 0;
  const totalPowerW = round2(busVoltageV * totalCurrentA);
  const equivalentResistanceOhm =
    totalCurrentA > 0 ? round2(busVoltageV / totalCurrentA) : Infinity;
  const efficiencyPct =
    !circuit.hasShort && totalPowerW > 0
      ? Math.min(100, Math.round((matchedPowerW / totalPowerW) * 100))
      : 0;

  let status: DCBusStatus = 'open';
  if (circuit.hasShort) status = 'short';
  else if (totalCurrentA >= OVERLOAD_CURRENT_A) status = 'overload';
  else if (totalCurrentA > 0 || activeConnectionCount > 0) status = 'flowing';

  return {
    busVoltageV,
    totalCurrentA,
    totalPowerW,
    equivalentResistanceOhm,
    efficiencyPct,
    status,
    activeConnectionCount,
    connections,
    bridgeCurrents,
    segmentCurrents,
    nodeCurrents,
  };
}
