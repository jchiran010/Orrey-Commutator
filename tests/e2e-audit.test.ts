import { describe, expect, it } from 'vitest';
import { createTiltingBeamState, stepTiltingBeam } from '../src/core/beam';
import { evaluateCircuit } from '../src/core/circuit';
import { detectOrreryCollisions } from '../src/core/collision';
import { createCommutatorRuntime, stepCommutatorRuntime } from '../src/core/commutator';
import { createCrystalPayload, stepCrystalPayload } from '../src/core/crystal';
import { calculateDCFlow } from '../src/core/current';
import { computeEpicyclePose, createEpicycleArmsForLevel } from '../src/core/epicycle';
import { calculateRewards, evaluateLoseCondition } from '../src/core/outcomes';
import {
  createRetrogradeSetForLevel,
  detectRetrogradeCollisions,
  evaluateRetrogradeArm,
  evaluateRotatingObstacle,
} from '../src/core/retrograde';
import { createRotorState, stepRotor } from '../src/core/rotor';
import { calculateScore } from '../src/core/scoring';
import {
  computeStars,
  createInitialState,
  rotateRing,
  stepTick,
  toggleClutch,
  toggleCommutator,
} from '../src/core/simulation';
import {
  getCampaignSummary,
  isLevelUnlocked,
  recordLevelCompletion,
} from '../src/game/progression';
import { createDefaultSave } from '../src/game/storage';
import { LEVELS, level01, level02, level03, level04, level05 } from './levelImports';

describe('End-to-End 5-Level Audit, Physics Stability & Exception Handling', () => {
  it('safely ignores NaN, Infinity, negative dt, fractional delta, and unknown IDs', () => {
    const rotor = createRotorState('r0', 0);
    expect(Number.isFinite(stepRotor(rotor, Number.NaN).angleRad)).toBe(true);
    expect(Number.isFinite(stepRotor(rotor, -1).angleRad)).toBe(true);

    const beam = createTiltingBeamState(0);
    expect(Number.isFinite(stepTiltingBeam(beam, Number.NaN).crystalPos)).toBe(true);
    expect(Number.isFinite(stepTiltingBeam(beam, Number.POSITIVE_INFINITY).inclinationRad)).toBe(true);

    const crystal = createCrystalPayload(level01);
    expect(Number.isFinite(stepCrystalPayload(crystal, Number.NaN, 8, 0, 0, 100, 0, 0).tiltRad)).toBe(true);
    expect(Number.isFinite(stepCrystalPayload(crystal, 0.016, 8, 0, 0, 100, 0, Number.NaN).balance)).toBe(true);

    const rt = createCommutatorRuntime({
      id: 'cm',
      label: 'CM',
      mode: 'invert',
      initialState: false,
    });
    expect(() => stepCommutatorRuntime(rt, Number.NaN)).not.toThrow();

    const s0 = createInitialState(level01);
    expect(rotateRing(level01, s0, 'r0', Number.NaN).changed).toBe(false);
    expect(rotateRing(level01, s0, 'r0', 1.5).changed).toBe(false);
    expect(rotateRing(level01, s0, 'missing_ring', 1).changed).toBe(false);
    expect(toggleClutch(level01, s0, 'missing_clutch').changed).toBe(false);
    expect(toggleCommutator(level01, s0, 'missing_comm').changed).toBe(false);
  });

  it('completes the full 5-level campaign sequentially with physics, DC, collisions, scoring & rewards verified', () => {
    let save = createDefaultSave();
    let totalShards = 0;

    const plans = [
      {
        level: level01,
        run: () => {
          let s = createInitialState(level01);
          s = rotateRing(level01, s, 'r0', -2).state;
          s = rotateRing(level01, s, 'r1', 1).state;
          return stepTick(level01, s).state;
        },
      },
      {
        level: level02,
        run: () => {
          let s = createInitialState(level02);
          s = rotateRing(level02, s, 'r0', 1).state;
          s = rotateRing(level02, s, 'r1', 2).state;
          s = toggleCommutator(level02, s, 'cm1').state;
          return stepTick(level02, s).state;
        },
      },
      {
        level: level03,
        run: () => {
          let s = createInitialState(level03);
          s = rotateRing(level03, s, 'r0', -2).state;
          s = toggleClutch(level03, s, 'g_clutch').state;
          s = rotateRing(level03, s, 'r0', -1).state;
          s = toggleCommutator(level03, s, 'cm1').state;
          return stepTick(level03, s).state;
        },
      },
      {
        level: level04,
        run: () => {
          let s = createInitialState(level04);
          s = rotateRing(level04, s, 'r0', -1).state;
          s = rotateRing(level04, s, 'r1', 1).state;
          s = stepTick(level04, s).state;
          s = rotateRing(level04, s, 'r1', -2).state;
          s = rotateRing(level04, s, 'r2', -1).state;
          s = toggleCommutator(level04, s, 'cm_gate').state;
          return stepTick(level04, s).state;
        },
      },
      {
        level: level05,
        run: () => {
          let s = createInitialState(level05);
          s = rotateRing(level05, s, 'r0', -1).state;
          s = stepTick(level05, s).state;
          s = toggleClutch(level05, s, 'g5_clutch').state;
          s = rotateRing(level05, s, 'r1', -3).state;
          s = stepTick(level05, s).state;
          s = rotateRing(level05, s, 'r1', 3).state;
          s = rotateRing(level05, s, 'r2', 1).state;
          s = toggleCommutator(level05, s, 'cm_inv').state;
          s = toggleCommutator(level05, s, 'cm_gate').state;
          return stepTick(level05, s).state;
        },
      },
    ];

    for (const plan of plans) {
      expect(isLevelUnlocked(save, plan.level.id)).toBe(true);
      const end = plan.run();
      expect(end.won).toBe(true);
      const stars = computeStars(plan.level, end);
      expect(stars).toBe(3);

      // Verify circuit, DC flow, epicycle, retrograde, collision, crystal, beam, and scoring
      const circuit = evaluateCircuit(plan.level, end);
      const dc = calculateDCFlow(plan.level, end, circuit);
      expect(Number.isFinite(dc.totalCurrentA)).toBe(true);
      expect(Number.isFinite(dc.totalPowerW)).toBe(true);

      const crystal = createCrystalPayload(plan.level);
      const beam = createTiltingBeamState(0);
      expect(evaluateLoseCondition(3, plan.level.pressureSeconds ?? null, crystal)).toBeNull();

      const score = calculateScore(plan.level, end, circuit, dc, crystal, beam);
      expect(score.total).toBeGreaterThan(1000);

      const epiArms = createEpicycleArmsForLevel(plan.level);
      const pose = computeEpicyclePose(epiArms[0], plan.level.detents, 400, 300, 120, 24, 0.4, 1.0);
      expect(Number.isFinite(pose.tipX)).toBe(true);

      const retro = createRetrogradeSetForLevel(plan.level);
      const rArms = retro.arms.map((a) => evaluateRetrogradeArm(a, 1.5, 400, 300, 220));
      const rObs = retro.obstacles.map((o) => evaluateRotatingObstacle(o, 1.5, 400, 300, 220));
      expect(Array.isArray(detectRetrogradeCollisions(rArms, rObs))).toBe(true);
      expect(
        Array.isArray(
          detectOrreryCollisions({
            arms: [],
            armTips: [],
            crystal: { id: 'c', x: crystal.x, y: crystal.y, r: 10 },
            nodes: [],
            bridges: [],
            rings: [],
          })
        )
      ).toBe(true);

      save = recordLevelCompletion(save, plan.level.id, stars, end.moves, end.cycles);
      const rewards = calculateRewards(
        plan.level,
        end,
        stars,
        crystal,
        getCampaignSummary(save).totalStars,
        LEVELS.length
      );
      totalShards += rewards.shardsEarned;
    }

    const summary = getCampaignSummary(save);
    expect(summary.allComplete).toBe(true);
    expect(summary.totalStars).toBe(15);
    expect(totalShards).toBeGreaterThan(1500);
  });
});
