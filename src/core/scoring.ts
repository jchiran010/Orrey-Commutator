import type { TiltingBeamState } from './beam';
import type { CrystalPayloadState } from './crystal';
import type { DCFlowReport } from './current';
import type { CircuitEval, GameState, LevelDef } from './types';

export interface ScoreBreakdown {
  basePoints: number;
  efficiencyBonus: number;
  balanceBonus: number;
  parBonus: number;
  faultPenalty: number;
  total: number;
}

/**
 * Pure deterministic score calculation combining:
 * - Receptor alignment progress (250 pts per matched receptor)
 * - Direct Current efficiency bonus (up to 300 pts)
 * - Crystal balance & safe beam zone bonus (up to 200 pts)
 * - Par efficiency bonus on victory (300 pts moves, 200 pts cycles)
 * - Short-circuit fault penalty (-150 pts per blown fuse)
 */
export function calculateScore(
  level: LevelDef,
  state: GameState,
  circuit: CircuitEval,
  dcFlow: DCFlowReport,
  crystal: CrystalPayloadState | null,
  beam: TiltingBeamState
): ScoreBreakdown {
  const statuses = Object.values(circuit.receptorStatus);
  const lockedCount = statuses.filter((s) => s === 'locked').length;
  const basePoints = lockedCount * 250 + (state.won ? 400 : 0);

  const efficiencyBonus =
    dcFlow.status === 'short' ? 0 : Math.round((dcFlow.efficiencyPct / 100) * 300);

  const balFactor = crystal ? crystal.balance : 1;
  const zoneMult = beam.zone === 'safe' ? 1 : beam.zone === 'caution' ? 0.6 : 0.2;
  const balanceBonus = Math.round(balFactor * zoneMult * 200);

  let parBonus = 0;
  if (state.won) {
    if (state.moves <= level.parMoves) parBonus += 300;
    if (state.cycles <= level.parCycles) parBonus += 200;
  }

  const faultPenalty = state.faults * 150;
  const total = Math.max(0, basePoints + efficiencyBonus + balanceBonus + parBonus - faultPenalty);

  return {
    basePoints,
    efficiencyBonus,
    balanceBonus,
    parBonus,
    faultPenalty,
    total,
  };
}
