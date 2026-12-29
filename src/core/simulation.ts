import { evaluateCircuit } from './circuit';
import { resolveGearRotation } from './gears';
import { mod } from './math';
import {
  SIGNAL_NEG,
  SIGNAL_POS,
  type ActionResult,
  type CapacitorState,
  type GameState,
  type LevelDef,
  type Polarity,
} from './types';

export function cloneState(state: GameState): GameState {
  const capacitors: Record<string, CapacitorState> = {};
  for (const [id, c] of Object.entries(state.capacitors)) {
    capacitors[id] = { ...c };
  }
  return {
    ...state,
    offsets: { ...state.offsets },
    clutches: { ...state.clutches },
    commutators: { ...state.commutators },
    capacitors,
    lockedReceptors: { ...state.lockedReceptors },
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
  };
}

export function createInitialState(level: LevelDef): GameState {
  const offsets: Record<string, number> = {};
  const capacitors: Record<string, CapacitorState> = {};
  const lockedReceptors: Record<string, boolean> = {};

  for (const ring of level.rings) {
    offsets[ring.id] = mod(ring.initialOffset, ring.detents);
    for (const node of ring.nodes) {
      if (node.kind === 'capacitor') {
        capacitors[node.id] = { charge: 0, polarity: null };
      } else if (node.kind === 'receptor') {
        lockedReceptors[node.id] = false;
      }
    }
  }

  const clutches: Record<string, boolean> = {};
  for (const link of level.gearLinks) {
    clutches[link.id] = link.initiallyEngaged;
  }

  const commutators: Record<string, boolean> = {};
  for (const comm of level.commutators) {
    commutators[comm.id] = comm.initialState;
  }

  return {
    levelId: level.id,
    offsets,
    clutches,
    commutators,
    capacitors,
    lockedReceptors,
    moves: 0,
    cycles: 0,
    faults: 0,
    lastTickShort: false,
    won: false,
    lastEvent: null,
  };
}

export function rotateRing(
  level: LevelDef,
  state: GameState,
  ringId: string,
  delta: number
): ActionResult {
  if (state.won || !Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0) {
    return { state, changed: false, event: { type: 'rotate', ringId, movedRings: {} } };
  }

  const resolution = resolveGearRotation(level, state, ringId, delta);
  if (!resolution.ok) {
    const event = {
      type: 'jam' as const,
      ringId,
      reason: resolution.reason ?? 'Mechanism jammed',
    };
    return {
      state: { ...cloneState(state), lastEvent: event },
      changed: false,
      event,
    };
  }

  const next = cloneState(state);
  const ringMap = new Map(level.rings.map((r) => [r.id, r]));
  for (const [id, d] of Object.entries(resolution.deltas)) {
    const ring = ringMap.get(id)!;
    next.offsets[id] = mod(next.offsets[id] + d, ring.detents);
  }
  next.moves += Math.abs(delta);
  next.lastTickShort = false;
  const event = { type: 'rotate' as const, ringId, movedRings: resolution.deltas };
  next.lastEvent = event;
  return { state: next, changed: true, event };
}

export function toggleClutch(
  level: LevelDef,
  state: GameState,
  gearLinkId: string
): ActionResult {
  if (state.won) {
    return { state, changed: false, event: { type: 'clutch', gearLinkId, engaged: state.clutches[gearLinkId] ?? false } };
  }
  const link = level.gearLinks.find((g) => g.id === gearLinkId);
  if (!link || !link.clutchable) {
    return { state, changed: false, event: { type: 'clutch', gearLinkId, engaged: state.clutches[gearLinkId] ?? false } };
  }
  const next = cloneState(state);
  const engaged = !next.clutches[gearLinkId];
  next.clutches[gearLinkId] = engaged;
  next.moves += 1;
  next.lastTickShort = false;
  const event = { type: 'clutch' as const, gearLinkId, engaged };
  next.lastEvent = event;
  return { state: next, changed: true, event };
}

export function toggleCommutator(
  level: LevelDef,
  state: GameState,
  commutatorId: string
): ActionResult {
  if (state.won) {
    return {
      state,
      changed: false,
      event: { type: 'commutator', commutatorId, state: state.commutators[commutatorId] ?? false, auto: false },
    };
  }
  const comm = level.commutators.find((c) => c.id === commutatorId);
  if (!comm || comm.locked) {
    return {
      state,
      changed: false,
      event: { type: 'commutator', commutatorId, state: state.commutators[commutatorId] ?? false, auto: false },
    };
  }
  const next = cloneState(state);
  const nextVal = !next.commutators[commutatorId];
  next.commutators[commutatorId] = nextVal;
  next.moves += 1;
  next.lastTickShort = false;
  const event = { type: 'commutator' as const, commutatorId, state: nextVal, auto: false };
  next.lastEvent = event;
  return { state: next, changed: true, event };
}

/**
 * Advances the clockwork by 1 deterministic tick:
 * 1. Evaluates the current circuit (Hub + currently charged Capacitors).
 * 2. If shorted: increments fault count, sets lastTickShort = true, pauses safely.
 * 3. Otherwise: updates receptor locks, refreshes/decays capacitors, and checks win.
 * 4. If not won yet: toggles any auto-commutators whose period triggers on this cycle.
 */
export function stepTick(level: LevelDef, state: GameState): ActionResult {
  if (state.won) {
    const total = Object.keys(state.lockedReceptors).length;
    return {
      state,
      changed: false,
      event: {
        type: 'tick',
        short: false,
        won: true,
        chargedCaps: 0,
        lockedCount: total,
        totalReceptors: total,
      },
    };
  }

  const circuit = evaluateCircuit(level, state);
  const next = cloneState(state);
  next.cycles += 1;

  if (circuit.hasShort) {
    next.faults += 1;
    next.lastTickShort = true;
    const totalReceptors = Object.keys(next.lockedReceptors).length;
    const event = {
      type: 'tick' as const,
      short: true,
      won: false,
      chargedCaps: countChargedCaps(next),
      lockedCount: 0,
      totalReceptors,
    };
    next.lastEvent = event;
    return { state: next, changed: true, event };
  }

  next.lastTickShort = false;

  // Update receptor locks
  let lockedCount = 0;
  let totalReceptors = 0;
  for (const [nodeId, status] of Object.entries(circuit.receptorStatus)) {
    totalReceptors += 1;
    const isLocked = status === 'locked';
    next.lockedReceptors[nodeId] = isLocked;
    if (isLocked) lockedCount += 1;
  }

  const won = totalReceptors > 0 && circuit.allReceptorsSatisfied;
  next.won = won;

  // Update capacitors (charge/refresh from external non-short power, otherwise decay by 1 tick)
  // First evaluate what the Hub alone (without capacitor feedback) delivers to each capacitor,
  // so a capacitor doesn't infinitely self-sustain itself forever!
  const externalState = cloneState(state);
  for (const capId of Object.keys(externalState.capacitors)) {
    externalState.capacitors[capId] = { charge: 0, polarity: null };
  }
  const hubOnlyCircuit = evaluateCircuit(level, externalState);

  let chargedCaps = 0;
  for (const ring of level.rings) {
    for (const node of ring.nodes) {
      if (node.kind !== 'capacitor') continue;
      const maxHold = node.maxHold ?? 2;
      const extSig = hubOnlyCircuit.nodeSignals[node.id];
      const current = next.capacitors[node.id];

      if (extSig === SIGNAL_POS || extSig === SIGNAL_NEG) {
        const incoming: Polarity = extSig === SIGNAL_POS ? 'pos' : 'neg';
        next.capacitors[node.id] = { charge: maxHold, polarity: incoming };
        chargedCaps += 1;
      } else if (current.charge > 0 && current.polarity) {
        const nextCharge = current.charge - 1;
        next.capacitors[node.id] =
          nextCharge > 0 ? { charge: nextCharge, polarity: current.polarity } : { charge: 0, polarity: null };
        if (nextCharge > 0) chargedCaps += 1;
      }
    }
  }

  // Trigger auto-commutators at end of tick if level not yet won
  if (!won) {
    for (const comm of level.commutators) {
      if (comm.autoPeriod && comm.autoPeriod > 0 && next.cycles % comm.autoPeriod === 0) {
        next.commutators[comm.id] = !next.commutators[comm.id];
      }
    }
  }

  const event = {
    type: 'tick' as const,
    short: false,
    won,
    chargedCaps,
    lockedCount,
    totalReceptors,
  };
  next.lastEvent = event;
  return { state: next, changed: true, event };
}

function countChargedCaps(state: GameState): number {
  let count = 0;
  for (const c of Object.values(state.capacitors)) {
    if (c.charge > 0) count += 1;
  }
  return count;
}

/** Calculate 1–3 mastery stars earned on level clear. */
export function computeStars(level: LevelDef, state: GameState): number {
  if (!state.won) return 0;
  if (state.moves <= level.parMoves && state.cycles <= level.parCycles && state.faults === 0) {
    return 3;
  }
  if (state.moves <= level.parMoves) {
    return 2;
  }
  return 1;
}

/** Serialize discrete logical state for compact equality / solver hashing. */
export function stateHash(level: LevelDef, state: GameState): string {
  const offs = level.rings.map((r) => state.offsets[r.id]).join(',');
  const cl = level.gearLinks.map((g) => (state.clutches[g.id] ? '1' : '0')).join('');
  const cm = level.commutators.map((c) => (state.commutators[c.id] ? '1' : '0')).join('');
  const cp = Object.keys(state.capacitors)
    .sort()
    .map((id) => {
      const c = state.capacitors[id];
      return `${c.charge}${c.polarity === 'pos' ? '+' : c.polarity === 'neg' ? '-' : ''}`;
    })
    .join(',');
  const autoPhase = level.commutators
    .filter((c) => c.autoPeriod && c.autoPeriod > 0)
    .map((c) => state.cycles % c.autoPeriod!)
    .join(',');
  return `${offs}|${cl}|${cm}|${cp}|${autoPhase}`;
}
