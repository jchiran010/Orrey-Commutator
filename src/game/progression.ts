import { LEVELS } from '../levels';
import type { SaveData } from './storage';

export interface LevelMeta {
  id: number;
  difficultyTier: 1 | 2 | 3 | 4 | 5;
  difficultyLabel: string;
  difficultyScore: number;
}

export interface CampaignSummary {
  completedCount: number;
  totalLevels: number;
  totalStars: number;
  maxStars: number;
  completionPct: number;
  unlockedUpTo: number;
  allComplete: boolean;
}

export const LEVEL_PROGRESSION_META: Record<number, LevelMeta> = {
  1: { id: 1, difficultyTier: 1, difficultyLabel: 'Tutorial', difficultyScore: 15 },
  2: { id: 2, difficultyTier: 2, difficultyLabel: 'High Pressure', difficultyScore: 42 },
  3: { id: 3, difficultyTier: 3, difficultyLabel: 'Relay Mastery', difficultyScore: 60 },
  4: { id: 4, difficultyTier: 4, difficultyLabel: 'Storm Arena', difficultyScore: 80 },
  5: { id: 5, difficultyTier: 5, difficultyLabel: 'Championship', difficultyScore: 100 },
};

export function getLevelMeta(levelId: number): LevelMeta {
  return (
    LEVEL_PROGRESSION_META[levelId] ?? {
      id: levelId,
      difficultyTier: 1,
      difficultyLabel: 'Standard',
      difficultyScore: 20,
    }
  );
}

/** True if the player has unlocked `levelId` (Level 1 is always unlocked). */
export function isLevelUnlocked(save: SaveData, levelId: number): boolean {
  if (levelId <= 1) return true;
  return levelId <= Math.max(1, save.unlockedUpTo);
}

/** Record a level clear, preserve best stars/moves/cycles, and unlock the next level. */
export function recordLevelCompletion(
  save: SaveData,
  levelId: number,
  stars: number,
  moves: number,
  cycles: number
): SaveData {
  const clampedStars = Math.max(1, Math.min(3, stars));
  const prev = save.levels[levelId];
  const nextLevels = { ...save.levels };

  if (
    !prev ||
    clampedStars > prev.stars ||
    (clampedStars === prev.stars && moves < prev.bestMoves) ||
    (clampedStars === prev.stars && moves === prev.bestMoves && cycles < prev.bestCycles)
  ) {
    nextLevels[levelId] = {
      stars: Math.max(clampedStars, prev?.stars ?? 0),
      bestMoves: prev ? Math.min(moves, prev.bestMoves) : moves,
      bestCycles: prev ? Math.min(cycles, prev.bestCycles) : cycles,
    };
  }

  return {
    ...save,
    unlockedUpTo: Math.min(LEVELS.length, Math.max(save.unlockedUpTo, levelId + 1)),
    levels: nextLevels,
  };
}

/** Return the next level ID after `currentLevelId`, or null if already on the final level. */
export function getNextLevelId(currentLevelId: number): number | null {
  const next = LEVELS.find((l) => l.id === currentLevelId + 1);
  return next ? next.id : null;
}

/** Aggregate overall campaign completion, star count, and percentage. */
export function getCampaignSummary(save: SaveData): CampaignSummary {
  const totalLevels = LEVELS.length;
  const maxStars = totalLevels * 3;
  let completedCount = 0;
  let totalStars = 0;

  for (const lvl of LEVELS) {
    const prog = save.levels[lvl.id];
    if (prog && prog.stars > 0) {
      completedCount += 1;
      totalStars += Math.min(3, prog.stars);
    }
  }

  return {
    completedCount,
    totalLevels,
    totalStars,
    maxStars,
    completionPct: Math.round((completedCount / Math.max(1, totalLevels)) * 100),
    unlockedUpTo: Math.min(totalLevels, Math.max(1, save.unlockedUpTo)),
    allComplete: completedCount === totalLevels,
  };
}

/** Reset campaign completion & unlocks while keeping audio/motion preferences. */
export function clearCampaignProgress(save: SaveData): SaveData {
  return {
    ...save,
    unlockedUpTo: 1,
    lastLevelId: 1,
    totalShards: 0,
    levels: {},
  };
}
