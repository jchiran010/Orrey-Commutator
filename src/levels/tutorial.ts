import type { TiltingBeamState } from '../core/beam';
import type { CrystalPayloadState } from '../core/crystal';
import type { DCFlowReport } from '../core/current';
import type { CircuitEval, GameState, LevelDef } from '../core/types';

export interface TutorialStep {
  id: 'rotor' | 'current' | 'balance' | 'pulse';
  title: string;
  instruction: string;
  done: boolean;
  active: boolean;
}

export interface TutorialStatus {
  applicable: boolean;
  steps: TutorialStep[];
  completedCount: number;
  allDone: boolean;
  retrogradeStandby: boolean;
}

/**
 * Evaluates live progress through Level 1's controlled tutorial room:
 *   1. Basic commutator & rotor alignment (Inner Ring bridges XII & VI)
 *   2. Direct Current maintenance (Outer Ring completes 12V DC circuit)
 *   3. Crystal balance & safe beam zone check
 *   4. Pulse to lock resonance before retrograde planetary arms begin in Level 2
 */
export function evaluateLevel1Tutorial(
  level: LevelDef,
  state: GameState,
  circuit: CircuitEval,
  dcFlow: DCFlowReport,
  crystal: CrystalPayloadState | null,
  beam: TiltingBeamState
): TutorialStatus {
  if (level.id !== 1) {
    return {
      applicable: false,
      steps: [],
      completedCount: 0,
      allDone: false,
      retrogradeStandby: false,
    };
  }

  const innerAligned = (state.offsets['r0'] ?? 0) === 0;
  const dcMaintained =
    innerAligned &&
    dcFlow.status === 'flowing' &&
    dcFlow.totalCurrentA > 0 &&
    circuit.allReceptorsSatisfied;
  const crystalBalanced =
    state.moves > 0 &&
    (crystal ? crystal.status === 'stable' && crystal.balance >= 0.72 : true) &&
    beam.zone === 'safe';
  const pulseDone = state.won;

  const raw: Array<{ id: TutorialStep['id']; title: string; instruction: string; done: boolean }> = [
    {
      id: 'rotor',
      title: '1. Align Inner Rotor',
      instruction: 'Drag Inner Ring (or press ← twice) to bridge XII & VI.',
      done: innerAligned || pulseDone,
    },
    {
      id: 'current',
      title: '2. Sustain 12V DC Flow',
      instruction: 'Select Outer Ring (↑ / 2) and turn → once to light both receptors.',
      done: dcMaintained || pulseDone,
    },
    {
      id: 'balance',
      title: '3. Balance Crystal',
      instruction: 'Keep the prism calm until the beam rests in the emerald SAFE zone.',
      done: (dcMaintained && crystalBalanced) || pulseDone,
    },
    {
      id: 'pulse',
      title: '4. Commutator Pulse',
      instruction: 'Press Space (or click Pulse) to lock before retrograde arms awaken.',
      done: pulseDone,
    },
  ];

  let assignedActive = false;
  const steps: TutorialStep[] = raw.map((s) => {
    const active = !s.done && !assignedActive;
    if (active) assignedActive = true;
    return { ...s, active };
  });

  const completedCount = steps.filter((s) => s.done).length;

  return {
    applicable: true,
    steps,
    completedCount,
    allDone: completedCount === steps.length,
    retrogradeStandby: true,
  };
}
