export interface LevelProgress {
  stars: number;
  bestMoves: number;
  bestCycles: number;
}

export interface SaveData {
  version: 1;
  unlockedUpTo: number;
  lastLevelId: number;
  totalShards: number;
  muted: boolean;
  reducedMotion: boolean;
  levels: Record<number, LevelProgress>;
}

export const STORAGE_KEY = 'orrery_commutator_save_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createDefaultSave(): SaveData {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return {
    version: 1,
    unlockedUpTo: 1,
    lastLevelId: 1,
    totalShards: 0,
    muted: false,
    reducedMotion: Boolean(prefersReduced),
    levels: {},
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadSaveData(storage: StorageLike | null = getDefaultStorage()): SaveData {
  if (!storage) return createDefaultSave();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.version !== 1) return createDefaultSave();
    const unlockedUpTo = Math.max(1, Number(parsed.unlockedUpTo) || 1);
    const rawLast = Math.max(1, Number(parsed.lastLevelId) || 1);
    return {
      version: 1,
      unlockedUpTo,
      lastLevelId: Math.min(rawLast, unlockedUpTo),
      totalShards: Math.max(0, Number(parsed.totalShards) || 0),
      muted: Boolean(parsed.muted),
      reducedMotion: Boolean(parsed.reducedMotion),
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(
  data: SaveData,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
