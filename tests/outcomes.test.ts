import { describe, expect, it } from 'vitest';
import { createCrystalPayload } from '../src/core/crystal';
import {
  calculateRewards,
  evaluateLoseCondition,
  getFailureDetails,
} from '../src/core/outcomes';
import { createInitialState } from '../src/core/simulation';
import { level01, level05 } from './levelImports';

describe('Win/Lose Conditions, Failure Messages & Rewards', () => {
  it('evaluates fuses_depleted, pressure_timeout, and crystal_shattered lose conditions', () => {
    const okCrystal = createCrystalPayload(level01);
    expect(evaluateLoseCondition(3, 25, okCrystal)).toBeNull();
    expect(evaluateLoseCondition(0, 25, okCrystal)).toBe('fuses_depleted');
    expect(evaluateLoseCondition(2, 0, okCrystal)).toBe('pressure_timeout');

    const shattered = { ...okCrystal, status: 'shattered' as const, integrity: 0 };
    expect(evaluateLoseCondition(2, 25, shattered)).toBe('crystal_shattered');

    const details = getFailureDetails('pressure_timeout');
    expect(details.title).toContain('Pressure');
    expect(details.tip.length).toBeGreaterThan(10);
  });

  it('awards shards and commendation badges on standard level completion', () => {
    const s = { ...createInitialState(level01), won: true, moves: 3, cycles: 1, faults: 0 };
    const rewards = calculateRewards(level01, s, 3, createCrystalPayload(level01), 3, 5);

    expect(rewards.isCampaignVictory).toBe(false);
    expect(rewards.shardsEarned).toBeGreaterThan(200);
    const ids = new Set(rewards.badges.map((b) => b.id));
    expect(ids.has('zero_fault')).toBe(true);
    expect(ids.has('par_architect')).toBe(true);
    expect(ids.has('pristine_crystal')).toBe(true);
    expect(ids.has('grand_horologist')).toBe(false);
  });

  it('awards Grand Horologist & Celestial Perfection on 15/15 Cosmic Championship victory', () => {
    const s = { ...createInitialState(level05), won: true, moves: 11, cycles: 3, faults: 0 };
    const rewards = calculateRewards(level05, s, 3, createCrystalPayload(level05), 15, 5);

    expect(rewards.isCampaignVictory).toBe(true);
    expect(rewards.shardsEarned).toBeGreaterThan(500);
    const ids = new Set(rewards.badges.map((b) => b.id));
    expect(ids.has('grand_horologist')).toBe(true);
    expect(ids.has('perfectionist')).toBe(true);
  });
});
