import { detentToRadians } from '../core/math';
import type { LevelDef } from '../core/types';

export interface RingLayout {
  id: string;
  index: number;
  radius: number;
  halfWidth: number;
  innerR: number;
  outerR: number;
}

export interface BoardGeometry {
  cx: number;
  cy: number;
  maxRadius: number;
  hubRadius: number;
  bezelOuter: number;
  bezelInner: number;
  rings: RingLayout[];
  ringById: Record<string, RingLayout>;
}

/** Compute balanced concentric ring radii for 2, 3, or 4 rings within the canvas viewport. */
export function computeBoardGeometry(
  level: LevelDef,
  width: number,
  height: number
): BoardGeometry {
  const minDim = Math.min(width, height);
  const maxRadius = Math.max(120, minDim * 0.44);
  const cx = width / 2;
  const cy = height / 2;
  const count = level.rings.length;

  const hubRadius = maxRadius * (count >= 4 ? 0.17 : 0.20);
  const bezelInner = maxRadius * 0.90;
  const bezelOuter = maxRadius * 0.97;

  const usableSpan = bezelInner - hubRadius - maxRadius * 0.05;
  const step = usableSpan / count;
  const halfWidth = Math.min(step * 0.30, maxRadius * 0.072);

  const rings: RingLayout[] = level.rings.map((ring, idx) => {
    const radius = hubRadius + maxRadius * 0.04 + step * (idx + 0.5);
    return {
      id: ring.id,
      index: idx,
      radius,
      halfWidth,
      innerR: radius - halfWidth,
      outerR: radius + halfWidth,
    };
  });

  const ringById: Record<string, RingLayout> = {};
  for (const r of rings) ringById[r.id] = r;

  return { cx, cy, maxRadius, hubRadius, bezelOuter, bezelInner, rings, ringById };
}

/** Compute screen coordinates of an interactive commutator widget on a bridge or hub. */
export function getCommutatorPosition(
  level: LevelDef,
  geom: BoardGeometry,
  commutatorId: string
): { x: number; y: number; r: number } | null {
  const comm = level.commutators.find((c) => c.id === commutatorId);
  if (!comm) return null;

  if (comm.mode === 'hub') {
    return { x: geom.cx, y: geom.cy, r: geom.hubRadius * 0.88 };
  }

  // Locate the bridge using this commutator to position the dial midway across the gap
  const bridge = level.bridges.find((b) => b.commutatorId === commutatorId);
  const angle = detentToRadians(comm.worldAngle ?? bridge?.worldAngle ?? 0, level.detents);
  let dist = geom.maxRadius * 0.5;

  if (bridge) {
    const fromR = bridge.fromRingId === 'hub' ? geom.hubRadius : geom.ringById[bridge.fromRingId]?.outerR ?? geom.hubRadius;
    const toR = geom.ringById[bridge.toRingId]?.innerR ?? geom.bezelInner;
    dist = (fromR + toR) / 2;
  } else if (comm.visualRadiusIndex !== undefined && geom.rings[comm.visualRadiusIndex]) {
    dist = geom.rings[comm.visualRadiusIndex].radius;
  }

  const hitR = Math.max(15, geom.maxRadius * 0.068);
  return {
    x: geom.cx + Math.cos(angle) * dist,
    y: geom.cy + Math.sin(angle) * dist,
    r: hitR,
  };
}

/** Compute screen coordinates of a clutchable gear coupling badge between two linked rings. */
export function getClutchPosition(
  level: LevelDef,
  geom: BoardGeometry,
  gearLinkId: string
): { x: number; y: number; r: number } | null {
  const link = level.gearLinks.find((g) => g.id === gearLinkId);
  if (!link) return null;
  const rA = geom.ringById[link.driverRingId];
  const rB = geom.ringById[link.drivenRingId];
  if (!rA || !rB) return null;

  const idx = level.gearLinks.indexOf(link);
  // Place clutch badges on clean inter-bridge diagonal azimuths (e.g. 7:30 and 10:30 / 4:30)
  const azimuthChoices = [7.5 / 12, 10.5 / 12, 4.5 / 12, 1.5 / 12];
  const frac = azimuthChoices[idx % azimuthChoices.length];
  const angle = -Math.PI / 2 + frac * Math.PI * 2;
  const midR = (rA.radius + rB.radius) / 2;

  return {
    x: geom.cx + Math.cos(angle) * midR,
    y: geom.cy + Math.sin(angle) * midR,
    r: Math.max(18, geom.maxRadius * 0.068),
  };
}

/** Hit-test which concentric ring contains screen point (px, py). */
export function hitTestRing(geom: BoardGeometry, px: number, py: number): string | null {
  const dx = px - geom.cx;
  const dy = py - geom.cy;
  const dist = Math.hypot(dx, dy);

  for (const ring of geom.rings) {
    const pad = Math.max(8, ring.halfWidth * 0.45);
    if (dist >= ring.innerR - pad && dist <= ring.outerR + pad) {
      return ring.id;
    }
  }
  return null;
}

/** Return canvas angle in radians from board center to (px, py). */
export function pointAngle(geom: BoardGeometry, px: number, py: number): number {
  return Math.atan2(py - geom.cy, px - geom.cx);
}
