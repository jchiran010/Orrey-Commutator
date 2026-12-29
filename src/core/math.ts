/** Normalize an integer angle into [0, modulus). */
export function mod(n: number, modulus: number): number {
  return ((n % modulus) + modulus) % modulus;
}

/** Shortest signed detent delta moving from `from` to `to` modulo `modulus`. */
export function shortestDetentDelta(from: number, to: number, modulus: number): number {
  let d = mod(to - from, modulus);
  if (d > modulus / 2) d -= modulus;
  return d;
}

/** Shortest signed radian delta moving from `from` to `to`. */
export function shortestAngleDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let d = ((to - from) % twoPi + twoPi) % twoPi;
  if (d > Math.PI) d -= twoPi;
  return d;
}

/**
 * Convert a detent index (0 = 12 o'clock / top, increasing clockwise)
 * to canvas radians (-PI/2 = top).
 */
export function detentToRadians(detent: number, detents: number): number {
  return -Math.PI / 2 + (detent / detents) * Math.PI * 2;
}

/** Check if a ring-local detent angle falls inside an inclusive circular arc [start, end]. */
export function isAngleInArc(angle: number, start: number, end: number, detents: number): boolean {
  const a = mod(angle, detents);
  const s = mod(start, detents);
  const e = mod(end, detents);
  if (s <= e) {
    return a >= s && a <= e;
  }
  // Arc wraps across detent 0
  return a >= s || a <= e;
}

/** Return the angular span in detent steps of an inclusive circular arc [start, end]. */
export function arcSpanDetents(start: number, end: number, detents: number): number {
  const s = mod(start, detents);
  const e = mod(end, detents);
  return mod(e - s, detents);
}
