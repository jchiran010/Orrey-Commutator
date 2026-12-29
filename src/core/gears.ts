import { mod } from './math';
import type { GameState, GearLinkDef, LevelDef } from './types';

export interface GearResolution {
  ok: boolean;
  /** Map of ringId -> delta applied when ok === true. */
  deltas: Record<string, number>;
  /** Reason when ok === false (jammed / conflicting couplings / non-drivable fixed gear). */
  reason?: string;
}

interface DirectedEdge {
  to: string;
  multiplier: number;
  link: GearLinkDef;
}

/**
 * Resolves a requested detent rotation `delta` on `startRingId` across all
 * currently engaged gear links. Guarantees atomic success or full rejection on jam.
 */
export function resolveGearRotation(
  level: LevelDef,
  state: GameState,
  startRingId: string,
  delta: number
): GearResolution {
  if (delta === 0) return { ok: true, deltas: {} };

  const ringMap = new Map(level.rings.map((r) => [r.id, r]));
  if (!ringMap.has(startRingId)) {
    return { ok: false, deltas: {}, reason: `Unknown ring: ${startRingId}` };
  }

  // Check if startRingId is locked as a driven gear of a fixed unidirectional |multiplier| > 1 link
  for (const link of level.gearLinks) {
    if (!state.clutches[link.id]) continue;
    if (
      link.drivenRingId === startRingId &&
      !link.bidirectional &&
      Math.abs(link.multiplier) !== 1
    ) {
      const driver = ringMap.get(link.driverRingId);
      return {
        ok: false,
        deltas: {},
        reason: `Driven by ${driver?.label ?? link.driverRingId} (×${link.multiplier}) — turn ${driver?.label ?? link.driverRingId} instead`,
      };
    }
  }

  // Build adjacency list of engaged couplings
  const adj = new Map<string, DirectedEdge[]>();
  const addEdge = (from: string, to: string, multiplier: number, link: GearLinkDef) => {
    const list = adj.get(from) ?? [];
    list.push({ to, multiplier, link });
    adj.set(from, list);
  };

  for (const link of level.gearLinks) {
    if (!state.clutches[link.id]) continue;
    addEdge(link.driverRingId, link.drivenRingId, link.multiplier, link);
    if (link.bidirectional && Math.abs(link.multiplier) === 1) {
      addEdge(link.drivenRingId, link.driverRingId, link.multiplier, link);
    }
  }

  const deltas: Record<string, number> = { [startRingId]: delta };
  const queue: string[] = [startRingId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currDelta = deltas[curr];
    const edges = adj.get(curr) ?? [];

    for (const edge of edges) {
      const targetRing = ringMap.get(edge.to);
      if (!targetRing) continue;
      const expected = currDelta * edge.multiplier;

      if (deltas[edge.to] !== undefined) {
        const existingMod = mod(deltas[edge.to], targetRing.detents);
        const expectedMod = mod(expected, targetRing.detents);
        if (existingMod !== expectedMod) {
          return {
            ok: false,
            deltas: {},
            reason: `Gear jam on ${edge.link.label}`,
          };
        }
      } else {
        deltas[edge.to] = expected;
        queue.push(edge.to);
      }
    }
  }

  return { ok: true, deltas };
}
