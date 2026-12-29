import { describe, expect, it } from 'vitest';
import { validateLevel } from '../src/core/schema';
import type { LevelDef } from '../src/core/types';

function validBaseLevel(): LevelDef {
  return {
    id: 1,
    title: 'Valid Base',
    subtitle: '',
    hint: '',
    parMoves: 2,
    parCycles: 1,
    detents: 8,
    rings: [
      {
        id: 'r0',
        label: 'Inner',
        detents: 8,
        initialOffset: 0,
        arcs: [{ id: 'a0', start: 0, end: 2 }],
        nodes: [{ id: 'n0', angle: 0, kind: 'receptor', polarity: 'pos' }],
      },
    ],
    bridges: [{ id: 'h0', fromRingId: 'hub', toRingId: 'r0', worldAngle: 0 }],
    gearLinks: [],
    commutators: [],
  };
}

describe('Level Schema Validator', () => {
  it('accepts a valid level with zero errors', () => {
    expect(validateLevel(validBaseLevel())).toEqual([]);
  });

  it('flags missing receptors and mismatched ring detents', () => {
    const lvl = validBaseLevel();
    lvl.rings[0].detents = 12;
    lvl.rings[0].nodes = [];
    const errors = validateLevel(lvl);
    expect(errors.some((e) => e.includes('detents'))).toBe(true);
    expect(errors.some((e) => e.includes('receptor'))).toBe(true);
  });

  it('flags duplicate arc IDs, bad bridge references, and invalid gear multipliers', () => {
    const lvl = validBaseLevel();
    lvl.rings[0].arcs.push({ id: 'a0', start: 3, end: 4 });
    lvl.bridges.push({ id: 'bad', fromRingId: 'missing', toRingId: 'r0', worldAngle: 2 });
    lvl.gearLinks.push({
      id: 'g_bad',
      label: 'Bad',
      driverRingId: 'r0',
      drivenRingId: 'r0',
      multiplier: 0,
      clutchable: false,
      initiallyEngaged: true,
    });
    const errors = validateLevel(lvl);
    expect(errors.some((e) => e.includes('duplicate arc'))).toBe(true);
    expect(errors.some((e) => e.includes('unknown fromRingId'))).toBe(true);
    expect(errors.some((e) => e.includes('cannot link a ring to itself'))).toBe(true);
    expect(errors.some((e) => e.includes('non-zero integer'))).toBe(true);
  });
});
