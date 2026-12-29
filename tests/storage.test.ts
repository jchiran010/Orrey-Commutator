import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  createDefaultSave,
  loadSaveData,
  persistSaveData,
  type StorageLike,
} from '../src/game/storage';

function makeMockStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
}

describe('Persistent Player Progress Storage', () => {
  it('round-trips unlocked levels, lastLevelId, shards, stars, and preferences', () => {
    const storage = makeMockStorage();
    const save = {
      ...createDefaultSave(),
      unlockedUpTo: 3,
      lastLevelId: 3,
      totalShards: 620,
      muted: true,
      reducedMotion: true,
      levels: {
        1: { stars: 3, bestMoves: 3, bestCycles: 1 },
        2: { stars: 2, bestMoves: 5, bestCycles: 1 },
      },
    };
    expect(persistSaveData(save, storage)).toBe(true);

    const loaded = loadSaveData(storage);
    expect(loaded).toEqual(save);
  });

  it('clamps invalid lastLevelId above unlockedUpTo safely', () => {
    const storage = makeMockStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, unlockedUpTo: 2, lastLevelId: 5, totalShards: 100 })
    );
    const loaded = loadSaveData(storage);
    expect(loaded.unlockedUpTo).toBe(2);
    expect(loaded.lastLevelId).toBe(2);
  });

  it('falls back safely on corrupt JSON, wrong version, or storage failures', () => {
    const corrupt = makeMockStorage();
    corrupt.setItem(STORAGE_KEY, '{bad json');
    expect(loadSaveData(corrupt).unlockedUpTo).toBe(1);

    const oldVer = makeMockStorage();
    oldVer.setItem(STORAGE_KEY, JSON.stringify({ version: 0, unlockedUpTo: 4 }));
    expect(loadSaveData(oldVer).unlockedUpTo).toBe(1);

    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadSaveData(throwing).version).toBe(1);
    expect(persistSaveData(createDefaultSave(), throwing)).toBe(false);
  });
});
