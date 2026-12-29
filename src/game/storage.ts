export interface LevelProgress {
  stars: number;
  bestMoves: number;
  bestCycles: number;
}

export interface SaveData {
  version: 1;
  unlockedUpTo: number;
  totalShards: number;
  muted: boolean;
  reducedMotion: boolean;
  levels: Record<number, LevelProgress>;
}

const STORAGE_KEY = 'orrery_commutator_save_v1';

function defaultSave(): SaveData {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    version: 1,
    unlockedUpTo: 1,
    totalShards: 0,
    muted: false,
    reducedMotion: Boolean(prefersReduced),
    levels: {},
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.version !== 1) return defaultSave();
    return {
      version: 1,
      unlockedUpTo: Math.max(1, Number(parsed.unlockedUpTo) || 1),
      totalShards: Math.max(0, Number(parsed.totalShards) || 0),
      muted: Boolean(parsed.muted),
      reducedMotion: Boolean(parsed.reducedMotion),
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
    };
  } catch {
    return defaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / privacy mode errors gracefully
  }
}
