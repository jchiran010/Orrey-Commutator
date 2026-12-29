export type Polarity = 'pos' | 'neg';

/**
 * Signal bitmask used during BFS polarity propagation.
 * 0 = NONE, 1 = POS (+ Amber), 2 = NEG (- Cyan), 3 = SHORT (Clash)
 */
export type SignalMask = 0 | 1 | 2 | 3;

export const SIGNAL_NONE: SignalMask = 0;
export const SIGNAL_POS: SignalMask = 1;
export const SIGNAL_NEG: SignalMask = 2;
export const SIGNAL_SHORT: SignalMask = 3;

export function polarityToMask(p: Polarity): SignalMask {
  return p === 'pos' ? SIGNAL_POS : SIGNAL_NEG;
}

export function invertPolarity(p: Polarity): Polarity {
  return p === 'pos' ? 'neg' : 'pos';
}

export function invertMask(m: SignalMask): SignalMask {
  if (m === SIGNAL_POS) return SIGNAL_NEG;
  if (m === SIGNAL_NEG) return SIGNAL_POS;
  return m;
}

/** A continuous conductive brass arc mounted on a ring, in ring-local detents [start, end] inclusive (wraps modulo detents). */
export interface ArcSegmentDef {
  id: string;
  start: number;
  end: number;
}

export type NodeKind = 'relay' | 'capacitor' | 'receptor';

export interface RingNodeDef {
  id: string;
  /** Relative detent index on its ring [0, detents). */
  angle: number;
  kind: NodeKind;
  /** Required polarity for receptors. */
  polarity?: Polarity;
  /** Number of ticks a capacitor retains charge after charging. Default 2. */
  maxHold?: number;
  label?: string;
}

export interface RingDef {
  id: string;
  label: string;
  detents: number;
  initialOffset: number;
  /** Conductive brass arc segments mounted on this ring. */
  arcs: ArcSegmentDef[];
  /** Nodes attached to this ring. */
  nodes: RingNodeDef[];
}

export type CommutatorMode = 'hub' | 'invert' | 'gate';

export interface CommutatorDef {
  id: string;
  label: string;
  mode: CommutatorMode;
  /** World detent angle where the commutator switch visual sits (optional for hub). */
  worldAngle?: number;
  /** Ring index where to draw the switch widget (0..rings.length-1, or -1 for hub). */
  visualRadiusIndex?: number;
  /** For 'hub': true = pos (+), false = neg (-). For 'invert': true = inverting. For 'gate': true = closed/conducting. */
  initialState: boolean;
  /** If defined (>0), automatically flips state every `autoPeriod` ticks during stepTick(). */
  autoPeriod?: number;
  /** If true, player cannot manually toggle it (driven automatically by clockwork). */
  locked?: boolean;
}

/**
 * A fixed-azimuth radial conductive bridge.
 * fromRingId = 'hub' connects from the central Solar Core Hub to toRingId.
 * Otherwise connects fromRingId and toRingId at `worldAngle`.
 */
export interface BridgeDef {
  id: string;
  fromRingId: string; // 'hub' or a ring id
  toRingId: string;
  worldAngle: number;
  /** Always-on polarity inverter coil (XORed with commutator invert if also attached). */
  staticInvert?: boolean;
  /** Optional commutator controlling inversion ('invert' mode) or continuity ('gate' mode). */
  commutatorId?: string;
}

export interface GearLinkDef {
  id: string;
  label: string;
  driverRingId: string;
  drivenRingId: string;
  /** Integer multiplier applied to driver delta to compute driven delta (e.g. -1, 1, 2, -3). */
  multiplier: number;
  /** If true and |multiplier| === 1, turning driven also turns driver. */
  bidirectional?: boolean;
  /** If true, player can engage/disengage this coupling as a clutch. */
  clutchable: boolean;
  initiallyEngaged: boolean;
}

export interface LevelDef {
  id: number;
  title: string;
  subtitle: string;
  hint: string;
  parMoves: number;
  parCycles: number;
  /** Optional countdown pressure limit (seconds) for high-pressure finale levels. */
  pressureSeconds?: number;
  detents: number;
  hubInitialPolarity?: Polarity;
  hubCommutatorId?: string;
  rings: RingDef[];
  bridges: BridgeDef[];
  gearLinks: GearLinkDef[];
  commutators: CommutatorDef[];
}

export interface CapacitorState {
  charge: number; // 0 = empty, 1..maxHold = charged
  polarity: Polarity | null;
}

export interface GameState {
  levelId: number;
  /** Current integer detent offset per ringId. */
  offsets: Record<string, number>;
  /** Current engaged state per gearLinkId. */
  clutches: Record<string, boolean>;
  /** Current boolean state per commutatorId. */
  commutators: Record<string, boolean>;
  /** Current capacitor states per nodeId. */
  capacitors: Record<string, CapacitorState>;
  /** Currently locked receptor IDs from the most recent tick. */
  lockedReceptors: Record<string, boolean>;
  /** Manual action count (ring rotations + manual clutch/commutator toggles). */
  moves: number;
  /** Completed clockwork ticks. */
  cycles: number;
  /** Number of short-circuit faults triggered. */
  faults: number;
  /** True when the last tick encountered a short circuit. */
  lastTickShort: boolean;
  /** True when all receptors are locked cleanly at end of a tick. */
  won: boolean;
  /** Current status message for diegetic feedback. */
  lastEvent: SimulationEvent | null;
}

export type SimulationEvent =
  | { type: 'rotate'; ringId: string; movedRings: Record<string, number> }
  | { type: 'jam'; ringId: string; reason: string }
  | { type: 'clutch'; gearLinkId: string; engaged: boolean }
  | { type: 'commutator'; commutatorId: string; state: boolean; auto: boolean }
  | { type: 'tick'; short: boolean; won: boolean; chargedCaps: number; lockedCount: number; totalReceptors: number }
  | { type: 'reset' }
  | { type: 'undo' };

export interface BridgeEval {
  bridgeId: string;
  active: boolean;      // Connected on both sides (and gate closed)
  inverting: boolean;   // Effective polarity inversion across bridge
  signalFrom: SignalMask;
  signalTo: SignalMask;
  short: boolean;
}

export interface CircuitEval {
  /** Signal mask on the central Solar Core Hub. */
  hubSignal: SignalMask;
  hubPolarity: Polarity;
  /** Signal mask per ring segment key: `${ringId}:${segmentId}`. */
  segmentSignals: Record<string, SignalMask>;
  /** Signal mask per node id (receptors, capacitors, relays). */
  nodeSignals: Record<string, SignalMask>;
  /** Signal mask at each ring's world detent positions touched by a bridge or arc. */
  bridgeEvals: Record<string, BridgeEval>;
  /** True if any node, segment, or hub experienced a polarity clash. */
  hasShort: boolean;
  /** IDs of nodes currently experiencing a short circuit. */
  shortNodeIds: string[];
  /** IDs of segments currently experiencing a short circuit. */
  shortSegmentKeys: string[];
  /** Receptor evaluation status. */
  receptorStatus: Record<string, 'locked' | 'wrong_polarity' | 'short' | 'unpowered'>;
  /** True if every receptor is cleanly receiving its matching polarity right now. */
  allReceptorsSatisfied: boolean;
}

export interface ActionResult {
  state: GameState;
  changed: boolean;
  event: SimulationEvent;
}
