import { isAngleInArc, mod, shortestAngleDelta } from './math';
import type { ArcSegmentDef, CommutatorDef } from './types';

export const COMMUTATOR_FLIP_DURATION = 0.22; // seconds
export const COMMUTATOR_COOLDOWN = 0.14;      // seconds (prevents accidental double-flip)
export const PERFECT_ALIGNMENT_TOLERANCE_RAD = 0.04;
export const ALIGNMENT_TOLERANCE_RAD = 0.16;

export type FlipTimingRating = 'perfect' | 'aligned' | 'dry' | 'auto';

export interface CommutatorRuntimeState {
  id: string;
  /** Logical boolean position matching GameState.commutators[id]. */
  active: boolean;
  /** True while the mechanical rotary brush / knife-switch is mid-throw. */
  isFlipping: boolean;
  /** Normalized progress of the current flip animation in [0, 1]. */
  flipProgress: number;
  /** Seconds remaining before another manual flip is allowed. */
  cooldownRemaining: number;
  /** Total flip operations executed on this switch. */
  flipCount: number;
  /** Rating of the most recent flip based on live brush alignment. */
  lastTiming: FlipTimingRating | null;
}

export interface BrushAlignmentResult {
  aligned: boolean;
  /** Continuous alignment precision in [0, 1], where 1 = dead-center detent lock. */
  quality: number;
  /** Angular error (radians) to the nearest covered conductive arc detent. */
  errorRad: number;
}

export interface AutoFlipCountdown {
  ticksUntilFlip: number;
  /** Ratio in (0, 1] of period progress elapsed toward the next auto-flip. */
  phaseRatio: number;
}

export function createCommutatorRuntime(def: CommutatorDef, active = def.initialState): CommutatorRuntimeState {
  return {
    id: def.id,
    active,
    isFlipping: false,
    flipProgress: 1,
    cooldownRemaining: 0,
    flipCount: 0,
    lastTiming: null,
  };
}

/** Check whether a manual flip is currently permitted (not locked, off cooldown). */
export function canFlipCommutator(
  def: CommutatorDef,
  runtime: CommutatorRuntimeState
): { allowed: boolean; reason?: string } {
  if (def.locked) {
    return { allowed: false, reason: `${def.label} is driven automatically by the clockwork.` };
  }
  if (runtime.cooldownRemaining > 0) {
    return { allowed: false, reason: 'Commutator switching — wait a moment.' };
  }
  return { allowed: true };
}

/**
 * Evaluate how precisely a rotating ring's conductive brass arcs align under
 * a commutator's fixed world azimuth, accounting for live continuous rotor angle.
 */
export function evaluateBrushAlignment(
  ringAngleRad: number,
  detents: number,
  worldDetent: number,
  arcs: ArcSegmentDef[]
): BrushAlignmentResult {
  if (arcs.length === 0) {
    return { aligned: false, quality: 0, errorRad: Math.PI };
  }

  const worldRad = (mod(worldDetent, detents) / detents) * Math.PI * 2;
  let bestErr = Math.PI;

  for (let d = 0; d < detents; d++) {
    const covered = arcs.some((arc) => isAngleInArc(d, arc.start, arc.end, detents));
    if (!covered) continue;
    const detentWorldRad = ringAngleRad + (d / detents) * Math.PI * 2;
    const err = Math.abs(shortestAngleDelta(detentWorldRad, worldRad));
    if (err < bestErr) bestErr = err;
  }

  if (bestErr <= ALIGNMENT_TOLERANCE_RAD) {
    const quality = Math.max(0, Math.min(1, 1 - bestErr / ALIGNMENT_TOLERANCE_RAD));
    return { aligned: true, quality, errorRad: bestErr };
  }

  return { aligned: false, quality: 0, errorRad: bestErr };
}

/** Classify a player or automatic flip timing against live alignment quality. */
export function classifyFlipTiming(
  aligned: boolean,
  errorRad: number,
  auto: boolean
): FlipTimingRating {
  if (auto) return 'auto';
  if (!aligned) return 'dry';
  if (errorRad <= PERFECT_ALIGNMENT_TOLERANCE_RAD) return 'perfect';
  return 'aligned';
}

/** Initiate a flip transition on a commutator runtime state. */
export function triggerCommutatorFlip(
  runtime: CommutatorRuntimeState,
  nextActive: boolean,
  aligned: boolean,
  errorRad: number,
  auto = false,
  instant = false
): FlipTimingRating {
  const rating = classifyFlipTiming(aligned, errorRad, auto);
  runtime.active = nextActive;
  runtime.flipCount += 1;
  runtime.lastTiming = rating;
  if (instant) {
    runtime.isFlipping = false;
    runtime.flipProgress = 1;
    runtime.cooldownRemaining = 0;
  } else {
    runtime.isFlipping = true;
    runtime.flipProgress = 0;
    runtime.cooldownRemaining = auto ? 0 : COMMUTATOR_COOLDOWN;
  }
  return rating;
}

/** Advance commutator flip transition progress and anti-bounce cooldown by `dt`. */
export function stepCommutatorRuntime(runtime: CommutatorRuntimeState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  if (runtime.cooldownRemaining > 0) {
    runtime.cooldownRemaining = Math.max(0, runtime.cooldownRemaining - dt);
  }

  if (runtime.isFlipping) {
    runtime.flipProgress = Math.min(1, runtime.flipProgress + dt / COMMUTATOR_FLIP_DURATION);
    if (runtime.flipProgress >= 1) {
      runtime.isFlipping = false;
    }
  }
}

/** Compute ease-out cubic visual transition value in [0, 1] for brush/blade rotation. */
export function easedFlipProgress(runtime: CommutatorRuntimeState): number {
  const t = Math.max(0, Math.min(1, runtime.flipProgress));
  return 1 - Math.pow(1 - t, 3);
}

/** Calculate beats remaining until an auto-commutator flips next. */
export function computeAutoFlipCountdown(period: number, currentCycle: number): AutoFlipCountdown {
  if (period <= 0) return { ticksUntilFlip: Infinity, phaseRatio: 0 };
  const rem = mod(currentCycle, period);
  const ticksUntilFlip = period - rem;
  return {
    ticksUntilFlip,
    phaseRatio: (rem + 1) / period,
  };
}
