import { isAngleInArc, mod } from './math';
import {
  SIGNAL_NEG,
  SIGNAL_NONE,
  SIGNAL_POS,
  SIGNAL_SHORT,
  invertMask,
  invertPolarity,
  polarityToMask,
  type BridgeDef,
  type BridgeEval,
  type CircuitEval,
  type GameState,
  type LevelDef,
  type Polarity,
  type RingDef,
  type RingNodeDef,
  type SignalMask,
} from './types';

function segKey(ringId: string, segId: string): string {
  return `${ringId}:${segId}`;
}

/** Find which arc segment on a ring covers a given ring-local detent angle (if any). */
export function findSegmentAtLocalAngle(ring: RingDef, localAngle: number): string | null {
  for (const arc of ring.arcs) {
    if (isAngleInArc(localAngle, arc.start, arc.end, ring.detents)) {
      return segKey(ring.id, arc.id);
    }
  }
  return null;
}

/** Find which arc segment (if any) on a ring covers a given fixed world detent angle. */
export function findSegmentAtWorldAngle(
  ring: RingDef,
  offset: number,
  worldAngle: number
): string | null {
  const localAngle = mod(worldAngle - offset, ring.detents);
  return findSegmentAtLocalAngle(ring, localAngle);
}

/** Return the active Solar Core Hub polarity based on level default and optional hub commutator. */
export function getHubPolarity(level: LevelDef, state: GameState): Polarity {
  if (level.hubCommutatorId && state.commutators[level.hubCommutatorId] !== undefined) {
    return state.commutators[level.hubCommutatorId] ? 'pos' : 'neg';
  }
  return level.hubInitialPolarity ?? 'pos';
}

interface GraphEdge {
  to: string;
  invert: boolean;
  bridgeId: string;
}

/**
 * Pure, deterministic BFS circuit solver.
 * Computes polarity bitmasks across the hub, every conductive ring segment,
 * every node, and every radial bridge, guaranteeing O(V + E) termination even
 * in cyclic or double-inverting graphs.
 */
export function evaluateCircuit(level: LevelDef, state: GameState): CircuitEval {
  const ringMap = new Map(level.rings.map((r) => [r.id, r]));
  const commMap = new Map(level.commutators.map((c) => [c.id, c]));

  const hubVertex = '__HUB__';
  const adj = new Map<string, GraphEdge[]>();
  const addEdge = (a: string, b: string, invert: boolean, bridgeId: string) => {
    const la = adj.get(a) ?? [];
    la.push({ to: b, invert, bridgeId });
    adj.set(a, la);

    const lb = adj.get(b) ?? [];
    lb.push({ to: a, invert, bridgeId });
    adj.set(b, lb);
  };

  // Map nodes to their hosting conductive segment key (or isolated self-vertex if no arc covers them)
  const nodeHostVertex = new Map<string, string>();
  const allNodes: { ring: RingDef; node: RingNodeDef }[] = [];

  const segmentSignals: Record<string, SignalMask> = {};
  for (const ring of level.rings) {
    for (const arc of ring.arcs) {
      segmentSignals[segKey(ring.id, arc.id)] = SIGNAL_NONE;
    }
    for (const node of ring.nodes) {
      allNodes.push({ ring, node });
      const seg = findSegmentAtLocalAngle(ring, node.angle);
      nodeHostVertex.set(node.id, seg ?? `node:${node.id}`);
    }
  }

  // Helper to resolve vertex covering a fixed world angle on a ring (segment preferred, else node pin)
  const resolveWorldVertex = (ringId: string, worldAngle: number): string | null => {
    if (ringId === 'hub') return hubVertex;
    const ring = ringMap.get(ringId);
    if (!ring) return null;
    const offset = state.offsets[ring.id] ?? 0;
    const seg = findSegmentAtWorldAngle(ring, offset, worldAngle);
    if (seg) return seg;
    // Allow isolated pin nodes sitting directly at that world angle to conduct as well
    for (const node of ring.nodes) {
      const nodeWorld = mod(node.angle + offset, ring.detents);
      if (nodeWorld === mod(worldAngle, ring.detents)) {
        return nodeHostVertex.get(node.id) ?? null;
      }
    }
    return null;
  };

  // Track resolved bridge endpoints for visual rendering
  const bridgeMeta = new Map<
    string,
    { bridge: BridgeDef; vFrom: string | null; vTo: string | null; active: boolean; inverting: boolean }
  >();

  for (const bridge of level.bridges) {
    const comm = bridge.commutatorId ? commMap.get(bridge.commutatorId) : undefined;
    const commState = comm ? state.commutators[comm.id] ?? comm.initialState : false;

    const gateOpen = comm?.mode === 'gate' && !commState;
    const commInvert = comm?.mode === 'invert' && commState;
    const inverting = Boolean(bridge.staticInvert) !== commInvert;

    const vFrom = resolveWorldVertex(bridge.fromRingId, bridge.worldAngle);
    const vTo = resolveWorldVertex(bridge.toRingId, bridge.worldAngle);
    const active = !gateOpen && vFrom !== null && vTo !== null;

    bridgeMeta.set(bridge.id, { bridge, vFrom, vTo, active, inverting });
    if (active && vFrom !== null && vTo !== null) {
      addEdge(vFrom, vTo, inverting, bridge.id);
    }
  }

  // BFS propagation tracking (vertex, bit) pairs so loops terminate in O(V + E)
  const vertexSignals = new Map<string, SignalMask>();
  const queue: Array<{ vertex: string; bit: SignalMask }> = [];

  const enqueue = (vertex: string, bit: SignalMask) => {
    if (bit !== SIGNAL_POS && bit !== SIGNAL_NEG) return;
    const current = vertexSignals.get(vertex) ?? SIGNAL_NONE;
    if ((current & bit) !== 0) return;
    const next = (current | bit) as SignalMask;
    vertexSignals.set(vertex, next);
    queue.push({ vertex, bit });
  };

  // Seed 1: Central Solar Core Hub
  const hubPolarity = getHubPolarity(level, state);
  enqueue(hubVertex, polarityToMask(hubPolarity));

  // Seed 2: Charged Phase Capacitors
  for (const { node } of allNodes) {
    if (node.kind !== 'capacitor') continue;
    const cap = state.capacitors[node.id];
    if (cap && cap.charge > 0 && cap.polarity) {
      const host = nodeHostVertex.get(node.id)!;
      enqueue(host, polarityToMask(cap.polarity));
    }
  }

  while (queue.length > 0) {
    const { vertex, bit } = queue.shift()!;
    const edges = adj.get(vertex) ?? [];
    for (const edge of edges) {
      const nextBit = edge.invert ? invertMask(bit) : bit;
      enqueue(edge.to, nextBit);
    }
  }

  // Gather segment signals
  const shortSegmentKeys: string[] = [];
  for (const key of Object.keys(segmentSignals)) {
    const sig = vertexSignals.get(key) ?? SIGNAL_NONE;
    segmentSignals[key] = sig;
    if (sig === SIGNAL_SHORT) shortSegmentKeys.push(key);
  }

  // Gather node signals and receptor evaluation
  const nodeSignals: Record<string, SignalMask> = {};
  const shortNodeIds: string[] = [];
  const receptorStatus: Record<string, 'locked' | 'wrong_polarity' | 'short' | 'unpowered'> = {};
  let allReceptorsSatisfied = true;

  for (const { node } of allNodes) {
    const host = nodeHostVertex.get(node.id)!;
    const sig = vertexSignals.get(host) ?? SIGNAL_NONE;
    nodeSignals[node.id] = sig;
    if (sig === SIGNAL_SHORT) shortNodeIds.push(node.id);

    if (node.kind === 'receptor') {
      const target: Polarity = node.polarity ?? 'pos';
      const targetMask = polarityToMask(target);
      const wrongMask = polarityToMask(invertPolarity(target));

      if (sig === SIGNAL_SHORT) {
        receptorStatus[node.id] = 'short';
        allReceptorsSatisfied = false;
      } else if (sig === targetMask) {
        receptorStatus[node.id] = 'locked';
      } else if (sig === wrongMask) {
        receptorStatus[node.id] = 'wrong_polarity';
        allReceptorsSatisfied = false;
      } else {
        receptorStatus[node.id] = 'unpowered';
        allReceptorsSatisfied = false;
      }
    }
  }

  // Gather bridge evaluations
  const bridgeEvals: Record<string, BridgeEval> = {};
  for (const [bridgeId, meta] of bridgeMeta.entries()) {
    const sigFrom = meta.vFrom ? vertexSignals.get(meta.vFrom) ?? SIGNAL_NONE : SIGNAL_NONE;
    const sigTo = meta.vTo ? vertexSignals.get(meta.vTo) ?? SIGNAL_NONE : SIGNAL_NONE;
    const isShort = meta.active && (sigFrom === SIGNAL_SHORT || sigTo === SIGNAL_SHORT);
    bridgeEvals[bridgeId] = {
      bridgeId,
      active: meta.active,
      inverting: meta.inverting,
      signalFrom: sigFrom,
      signalTo: sigTo,
      short: isShort,
    };
  }

  const hubSignal = vertexSignals.get(hubVertex) ?? SIGNAL_NONE;
  const hasShort =
    hubSignal === SIGNAL_SHORT ||
    shortSegmentKeys.length > 0 ||
    shortNodeIds.length > 0;

  return {
    hubSignal,
    hubPolarity,
    segmentSignals,
    nodeSignals,
    bridgeEvals,
    hasShort,
    shortNodeIds,
    shortSegmentKeys,
    receptorStatus,
    allReceptorsSatisfied: !hasShort && allReceptorsSatisfied,
  };
}
