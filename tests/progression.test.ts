import { describe, expect, it } from 'vitest';
import {
  clearCampaignProgress,
  getCampaignSummary,
  getLevelMeta,
  getNextLevelId,
  isLevelUnlocked,
  recordLevelCompletion,
} from '../src/game/progression';
import type { SaveData } from '../src/game/storage';

function freshSave(): SaveData {
  return {
    version: 1,
    unlockedUpTo: 1,
    lastLevelId: 1,
    totalShards: 0,
    muted: false,
    reducedMotion: false,
    levels: {},
  };
}

describe('Progressive Difficulty, Level Unlocking & Completion Tracking', () => {
  it('starts with only Level 1 unlocked and 0% campaign completion', () => {
    const save = freshSave();
    expect(isLevelUnlocked(save, 1)).toBe(true);
    expect(isLevelUnlocked(save, 2)).toBe(false);
    expect(isLevelUnlocked(save, 5)).toBe(false);

    const summary = getCampaignSummary(save);
    expect(summary.completedCount).toBe(0);
    expect(summary.totalStars).toBe(0);
    expect(summary.completionPct).toBe(0);
    expect(summary.allComplete).toBe(false);
  });

  it('unlocks levels sequentially and preserves best stars/moves/cycles', () => {
    let save = freshSave();
    save = recordLevelCompletion(save, 1, 2, 4, 1);
    expect(isLevelUnlocked(save, 2)).toBe(true);
    expect(isLevelUnlocked(save, 3)).toBe(false);
    expect(save.levels[1]).toEqual({ stars: 2, bestMoves: 4, bestCycles: 1 });

    // Better run upgrades record
    save = recordLevelCompletion(save, 1, 3, 3, 1);
    expect(save.levels[1]).toEqual({ stars: 3, bestMoves: 3, bestCycles: 1 });

    // Worse replay never downgrades record
    save = recordLevelCompletion(save, 1, 1, 7, 3);
    expect(save.levels[1]).toEqual({ stars: 3, bestMoves: 3, bestCycles: 1 });
  });

  it('tracks full 5-level completion and next-level progression accurately', () => {
    let save = freshSave();
    for (let id = 1; id <= 5; id++) {
      save = recordLevelCompletion(save, id, 3, id + 2, 1);
    }
    const summary = getCampaignSummary(save);
    expect(summary.completedCount).toBe(5);
    expect(summary.totalStars).toBe(15);
    expect(summary.completionPct).toBe(100);
    expect(summary.allComplete).toBe(true);
    expect(getNextLevelId(1)).toBe(2);
    expect(getNextLevelId(4)).toBe(5);
    expect(getNextLevelId(5)).toBeNull();

    // Reset clears progress while keeping preferences
    save.muted = true;
    save.totalShards = 750;
    save.lastLevelId = 5;
    const cleared = clearCampaignProgress(save);
    expect(cleared.unlockedUpTo).toBe(1);
    expect(cleared.lastLevelId).toBe(1);
    expect(cleared.totalShards).toBe(0);
    expect(cleared.levels).toEqual({});
    expect(cleared.muted).toBe(true);
  });

  it('defines strictly escalating difficulty scores across Levels 1–5', () => {
    for (let id = 1; id < 5; id++) {
      expect(getLevelMeta(id + 1).difficultyScore).toBeGreaterThan(
        getLevelMeta(id).difficultyScore
      );
      expect(getLevelMeta(id + 1).difficultyTier).toBe(getLevelMeta(id).difficultyTier + 1);
    }
  });
});
