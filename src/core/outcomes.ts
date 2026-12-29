import type { CrystalPayloadState } from './crystal';
import type { GameState, LevelDef } from './types';

export type LoseReason = 'fuses_depleted' | 'pressure_timeout' | 'crystal_shattered';

export interface FailureDetails {
  reason: LoseReason;
  title: string;
  message: string;
  tip: string;
}

export interface RewardBadge {
  id: string;
  icon: string;
  label: string;
}

export interface RunRewards {
  shardsEarned: number;
  isCampaignVictory: boolean;
  badges: RewardBadge[];
}

export const FAILURE_COPY: Record<LoseReason, Omit<FailureDetails, 'reason'>> = {
  fuses_depleted: {
    title: 'Circuit Breaker Tripped',
    message: 'All 3 brass fuses blew due to opposite-polarity short circuits.',
    tip: 'Watch for rose-colored clash previews before pressing Pulse, and isolate dual polarities with split-ring gaps.',
  },
  pressure_timeout: {
    title: 'Pressure Limit Exceeded',
    message: 'The harmonic chamber pressure reached critical overload before Resonance Lock.',
    tip: 'Use keyboard shortcuts (←/→, C, F, G, Space) and mouse wheel scrolling to shave seconds off your alignment.',
  },
  crystal_shattered: {
    title: 'Crystal Payload Shattered',
    message: 'Excessive mechanical shock and tilt fractured the fragile quartz prism.',
    tip: 'Avoid repeated gear jams or short-circuit surges, and let the balance beam settle back into the emerald SAFE zone.',
  },
};

export function getFailureDetails(reason: LoseReason): FailureDetails {
  return { reason, ...FAILURE_COPY[reason] };
}

/**
 * Check active lose conditions deterministically during gameplay.
 * Returns null if the player is still alive and able to complete the level.
 */
export function evaluateLoseCondition(
  fusesRemaining: number,
  pressureRemainingSec: number | null,
  crystal: CrystalPayloadState | null
): LoseReason | null {
  if (fusesRemaining <= 0) return 'fuses_depleted';
  if (pressureRemainingSec !== null && pressureRemainingSec <= 0) return 'pressure_timeout';
  if (crystal && crystal.status === 'shattered') return 'crystal_shattered';
  return null;
}

/**
 * Compute Aether Shards and earned commendation badges on level completion
 * or final Cosmic Championship victory.
 */
export function calculateRewards(
  level: LevelDef,
  state: GameState,
  stars: number,
  crystal: CrystalPayloadState | null,
  totalCampaignStars: number,
  totalLevels = 5
): RunRewards {
  const isCampaignVictory = level.id === totalLevels && state.won;
  const parMet = state.moves <= level.parMoves && state.cycles <= level.parCycles;
  const zeroFault = state.faults === 0;
  const pristineCrystal = !crystal || crystal.integrity >= 0.9;

  const baseShards = level.id * 40 + stars * 35;
  const bonusShards =
    (parMet ? 50 : 0) +
    (zeroFault ? 30 : 0) +
    (pristineCrystal ? 25 : 0) +
    (isCampaignVictory ? 250 : 0);

  const badges: RewardBadge[] = [];
  if (zeroFault) badges.push({ id: 'zero_fault', icon: '✦', label: 'Zero-Fault Harmonic' });
  if (parMet) badges.push({ id: 'par_architect', icon: '⛭', label: 'Par Architect' });
  if (pristineCrystal) badges.push({ id: 'pristine_crystal', icon: '◇', label: 'Pristine Crystal' });
  if (isCampaignVictory) badges.push({ id: 'grand_horologist', icon: '♛', label: 'Grand Horologist' });
  if (isCampaignVictory && totalCampaignStars >= totalLevels * 3) {
    badges.push({ id: 'perfectionist', icon: '★', label: 'Celestial Perfection' });
  }

  return {
    shardsEarned: baseShards + bonusShards,
    isCampaignVictory,
    badges,
  };
}
