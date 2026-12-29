import { describe, expect, it } from 'vitest';
import { createInitialState, rotateRing, toggleClutch } from '../src/core/simulation';
import type { LevelDef } from '../src/core/types';

function makeGearTestLevel(): LevelDef {
  return {
    id: 97,
    title: 'Gear Test',
    subtitle: '',
    hint: '',
    parMoves: 1,
    parCycles: 1,
    detents: 12,
    rings: [
      { id: 'r0', label: 'R0', detents: 12, initialOffset: 0, arcs: [], nodes: [{ id: 'n', angle: 0, kind: 'receptor', polarity: 'pos' }] },
      { id: 'r1', label: 'R1', detents: 12, initialOffset: 0, arcs: [], nodes: [] },
      { id: 'r2', label: 'R2', detents: 12, initialOffset: 0, arcs: [], nodes: [] },
    ],
    bridges: [],
    gearLinks: [
      {
        id: 'g01',
        label: 'Clutch −1',
        driverRingId: 'r0',
        drivenRingId: 'r1',
        multiplier: -1,
        bidirectional: true,
        clutchable: true,
        initiallyEngaged: true,
      },
      {
        id: 'g12',
        label: 'Fixed ×2',
        driverRingId: 'r1',
        drivenRingId: 'r2',
        multiplier: 2,
        bidirectional: false,
        clutchable: false,
        initiallyEngaged: true,
      },
    ],
    commutators: [],
  };
}

describe('Gear Coupling & Clutch Mechanics', () => {
  it('propagates counter-rotation and ×2 multiplier accurately with modular wrapping', () => {
    const lvl = makeGearTestLevel();
    const s0 = createInitialState(lvl);
    const r = rotateRing(lvl, s0, 'r0', 1);

    expect(r.changed).toBe(true);
    expect(r.state.offsets['r0']).toBe(1);
    expect(r.state.offsets['r1']).toBe(11); // -1 mod 12
    expect(r.state.offsets['r2']).toBe(10); // -2 mod 12
  });

  it('exhibits non-commutative behavior based on clutch order', () => {
    const lvl = makeGearTestLevel();
    const base = createInitialState(lvl);

    // Order A: Rotate while clutched, then unclutch
    const a1 = rotateRing(lvl, base, 'r0', 2).state;
    const a2 = toggleClutch(lvl, a1, 'g01').state;

    // Order B: Unclutch first, then rotate
    const b1 = toggleClutch(lvl, base, 'g01').state;
    const b2 = rotateRing(lvl, b1, 'r0', 2).state;

    expect(a2.offsets).not.toEqual(b2.offsets);
    expect(a2.offsets).toEqual({ r0: 2, r1: 10, r2: 8 });
    expect(b2.offsets).toEqual({ r0: 2, r1: 0, r2: 0 });
  });

  it('rejects turning a fixed unidirectional driven gear directly', () => {
    const lvl = makeGearTestLevel();
    const s0 = createInitialState(lvl);
    const res = rotateRing(lvl, s0, 'r2', 1);

    expect(res.changed).toBe(false);
    expect(res.event.type).toBe('jam');
    expect(res.state.offsets).toEqual(s0.offsets);
  });

  it('detects contradictory circular gear jams atomically', () => {
    const lvl: LevelDef = {
      id: 96,
      title: 'Jam Loop',
      subtitle: '',
      hint: '',
      parMoves: 1,
      parCycles: 1,
      detents: 12,
      rings: [
        { id: 'r0', label: 'R0', detents: 12, initialOffset: 0, arcs: [], nodes: [{ id: 'n', angle: 0, kind: 'receptor', polarity: 'pos' }] },
        { id: 'r1', label: 'R1', detents: 12, initialOffset: 0, arcs: [], nodes: [] },
      ],
      bridges: [],
      gearLinks: [
        { id: 'ga', label: 'A', driverRingId: 'r0', drivenRingId: 'r1', multiplier: 1, bidirectional: true, clutchable: false, initiallyEngaged: true },
        { id: 'gb', label: 'B', driverRingId: 'r0', drivenRingId: 'r1', multiplier: -1, bidirectional: true, clutchable: false, initiallyEngaged: true },
      ],
      commutators: [],
    };
    const s0 = createInitialState(lvl);
    const res = rotateRing(lvl, s0, 'r0', 1);
    expect(res.changed).toBe(false);
    expect(res.event.type).toBe('jam');
    expect(res.state.offsets).toEqual({ r0: 0, r1: 0 });
  });
});
