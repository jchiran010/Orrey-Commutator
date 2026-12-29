export type CollisionKind =
  | 'arm_crystal'
  | 'arm_arm'
  | 'arm_node'
  | 'arm_bridge'
  | 'crystal_node'
  | 'crystal_beam_stop';

export type CollisionSeverity = 'contact' | 'warn' | 'impact';

export interface CircleBody {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface SegmentBody {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  thickness: number;
}

export interface RingBoundary {
  id: string;
  cx: number;
  cy: number;
  innerR: number;
  outerR: number;
}

export interface GeometricHit {
  hit: boolean;
  distance: number;
  overlap: number;
  contactX: number;
  contactY: number;
  normalX: number;
  normalY: number;
}

export interface CollisionEvent {
  kind: CollisionKind;
  severity: CollisionSeverity;
  aId: string;
  bId: string;
  contactX: number;
  contactY: number;
  overlap: number;
}

export interface CollisionScene {
  arms: SegmentBody[];
  armTips: CircleBody[];
  crystal: CircleBody | null;
  nodes: CircleBody[];
  bridges: CircleBody[];
  rings: RingBoundary[];
  beamCrystalPos?: number;
  beamEndStopX?: number;
  beamEndStopY?: number;
}

/** Exact Circle–Circle overlap test with outward normal and contact point. */
export function circleCircleCollision(a: CircleBody, b: CircleBody): GeometricHit {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const sumR = a.r + b.r;
  const overlap = sumR - dist;

  const nx = dist > 1e-6 ? dx / dist : 1;
  const ny = dist > 1e-6 ? dy / dist : 0;

  return {
    hit: overlap >= 0,
    distance: dist,
    overlap: Math.max(0, overlap),
    contactX: a.x + nx * a.r,
    contactY: a.y + ny * a.r,
    normalX: nx,
    normalY: ny,
  };
}

/** Exact Segment–Circle overlap test (used for planetary arm shafts vs crystal/nodes). */
export function segmentCircleCollision(seg: SegmentBody, circle: CircleBody): GeometricHit {
  const sx = seg.x1 - seg.x0;
  const sy = seg.y1 - seg.y0;
  const lenSq = sx * sx + sy * sy;

  let t = 0;
  if (lenSq > 1e-8) {
    t = ((circle.x - seg.x0) * sx + (circle.y - seg.y0) * sy) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }

  const closestX = seg.x0 + sx * t;
  const closestY = seg.y0 + sy * t;
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const dist = Math.hypot(dx, dy);
  const effR = seg.thickness * 0.5 + circle.r;
  const overlap = effR - dist;

  const nx = dist > 1e-6 ? dx / dist : 0;
  const ny = dist > 1e-6 ? dy / dist : -1;

  return {
    hit: overlap >= 0,
    distance: dist,
    overlap: Math.max(0, overlap),
    contactX: closestX,
    contactY: closestY,
    normalX: nx,
    normalY: ny,
  };
}

/** Exact Segment–Segment crossing test (used for counter-sweeping epicycle arms). */
export function segmentSegmentCollision(
  a: SegmentBody,
  b: SegmentBody
): { hit: boolean; contactX: number; contactY: number } {
  const dx1 = a.x1 - a.x0;
  const dy1 = a.y1 - a.y0;
  const dx2 = b.x1 - b.x0;
  const dy2 = b.y1 - b.y0;
  const denom = dx1 * dy2 - dy1 * dx2;

  if (Math.abs(denom) < 1e-8) {
    return { hit: false, contactX: 0, contactY: 0 };
  }

  const t = ((b.x0 - a.x0) * dy2 - (b.y0 - a.y0) * dx2) / denom;
  const u = ((b.x0 - a.x0) * dy1 - (b.y0 - a.y0) * dx1) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      hit: true,
      contactX: a.x0 + t * dx1,
      contactY: a.y0 + t * dy1,
    };
  }
  return { hit: false, contactX: 0, contactY: 0 };
}

/** Test whether a circular body touches or crosses a concentric rotor ring's rim. */
export function circleRingRimCollision(
  body: CircleBody,
  ring: RingBoundary
): { touchesInner: boolean; touchesOuter: boolean; insideBand: boolean } {
  const d = Math.hypot(body.x - ring.cx, body.y - ring.cy);
  const touchesInner = d - body.r <= ring.innerR && d + body.r >= ring.innerR;
  const touchesOuter = d - body.r <= ring.outerR && d + body.r >= ring.outerR;
  const insideBand = d >= ring.innerR && d <= ring.outerR;
  return { touchesInner, touchesOuter, insideBand };
}

/**
 * Unified collision detection pass across planetary epicycle arms, rotors,
 * fragile crystal payload, game nodes, radial bridges, and beam end-stops.
 */
export function detectOrreryCollisions(scene: CollisionScene): CollisionEvent[] {
  const events: CollisionEvent[] = [];

  // 1. Arm shaft ↔ Arm shaft crossing intersections
  for (let i = 0; i < scene.arms.length; i++) {
    for (let j = i + 1; j < scene.arms.length; j++) {
      const a = scene.arms[i];
      const b = scene.arms[j];
      const res = segmentSegmentCollision(a, b);
      if (res.hit) {
        events.push({
          kind: 'arm_arm',
          severity: 'warn',
          aId: a.id,
          bId: b.id,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: (a.thickness + b.thickness) * 0.5,
        });
      }
    }
  }

  // 2. Arm shaft / stylus tip ↔ Fragile Crystal Payload
  if (scene.crystal) {
    for (const arm of scene.arms) {
      const res = segmentCircleCollision(arm, scene.crystal);
      if (res.hit) {
        events.push({
          kind: 'arm_crystal',
          severity: res.overlap > 4 ? 'impact' : 'warn',
          aId: arm.id,
          bId: scene.crystal.id,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: res.overlap,
        });
      }
    }

    // 3. Crystal cradle ↔ Game Nodes
    for (const node of scene.nodes) {
      const res = circleCircleCollision(scene.crystal, node);
      if (res.hit) {
        events.push({
          kind: 'crystal_node',
          severity: 'contact',
          aId: scene.crystal.id,
          bId: node.id,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: res.overlap,
        });
      }
    }
  }

  // 4. Arm stylus tip ↔ Game Nodes & Radial Bridges
  for (const tip of scene.armTips) {
    for (const node of scene.nodes) {
      const res = circleCircleCollision(tip, node);
      if (res.hit) {
        events.push({
          kind: 'arm_node',
          severity: 'contact',
          aId: tip.id,
          bId: node.id,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: res.overlap,
        });
      }
    }
    for (const bridge of scene.bridges) {
      const res = circleCircleCollision(tip, bridge);
      if (res.hit) {
        events.push({
          kind: 'arm_bridge',
          severity: 'contact',
          aId: tip.id,
          bId: bridge.id,
          contactX: res.contactX,
          contactY: res.contactY,
          overlap: res.overlap,
        });
      }
    }
  }

  // 5. Tilting Beam crystal ↔ brass end-stops
  if (scene.beamCrystalPos !== undefined && Math.abs(scene.beamCrystalPos) >= 0.99) {
    events.push({
      kind: 'crystal_beam_stop',
      severity: 'impact',
      aId: 'beam_crystal',
      bId: scene.beamCrystalPos > 0 ? 'stop_right' : 'stop_left',
      contactX: scene.beamEndStopX ?? 0,
      contactY: scene.beamEndStopY ?? 0,
      overlap: 1,
    });
  }

  return events;
}
