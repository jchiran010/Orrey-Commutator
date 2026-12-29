import type { LevelDef } from './types';

export function validateLevel(level: LevelDef): string[] {
  const errors: string[] = [];
  const ringIds = new Set(level.rings.map((r) => r.id));
  const commIds = new Set(level.commutators.map((c) => c.id));
  const nodeIds = new Set<string>();

  if (level.rings.length === 0) errors.push(`Level ${level.id}: must contain at least one ring.`);
  if (level.parMoves < 0) errors.push(`Level ${level.id}: parMoves must be >= 0.`);
  if (level.parCycles < 1) errors.push(`Level ${level.id}: parCycles must be >= 1.`);

  let receptorCount = 0;

  for (const ring of level.rings) {
    if (ring.detents < 4) errors.push(`Ring ${ring.id}: detents must be >= 4.`);
    if (ring.detents !== level.detents) {
      errors.push(`Ring ${ring.id}: detents (${ring.detents}) must match level.detents (${level.detents}).`);
    }
    const arcIds = new Set<string>();
    for (const arc of ring.arcs) {
      if (arcIds.has(arc.id)) errors.push(`Ring ${ring.id}: duplicate arc id "${arc.id}".`);
      arcIds.add(arc.id);
    }
    for (const node of ring.nodes) {
      if (nodeIds.has(node.id)) errors.push(`Duplicate node id "${node.id}".`);
      nodeIds.add(node.id);
      if (node.kind === 'receptor') {
        receptorCount += 1;
        if (node.polarity !== 'pos' && node.polarity !== 'neg') {
          errors.push(`Receptor ${node.id}: must specify polarity.`);
        }
      }
    }
  }

  if (receptorCount === 0) errors.push(`Level ${level.id}: must contain at least one receptor.`);

  if (level.hubCommutatorId && !commIds.has(level.hubCommutatorId)) {
    errors.push(`Level ${level.id}: hubCommutatorId "${level.hubCommutatorId}" not found.`);
  }

  for (const bridge of level.bridges) {
    if (bridge.fromRingId !== 'hub' && !ringIds.has(bridge.fromRingId)) {
      errors.push(`Bridge ${bridge.id}: unknown fromRingId "${bridge.fromRingId}".`);
    }
    if (!ringIds.has(bridge.toRingId)) {
      errors.push(`Bridge ${bridge.id}: unknown toRingId "${bridge.toRingId}".`);
    }
    if (bridge.commutatorId && !commIds.has(bridge.commutatorId)) {
      errors.push(`Bridge ${bridge.id}: unknown commutatorId "${bridge.commutatorId}".`);
    }
  }

  for (const link of level.gearLinks) {
    if (!ringIds.has(link.driverRingId)) {
      errors.push(`GearLink ${link.id}: unknown driverRingId "${link.driverRingId}".`);
    }
    if (!ringIds.has(link.drivenRingId)) {
      errors.push(`GearLink ${link.id}: unknown drivenRingId "${link.drivenRingId}".`);
    }
    if (link.driverRingId === link.drivenRingId) {
      errors.push(`GearLink ${link.id}: cannot link a ring to itself.`);
    }
    if (!Number.isInteger(link.multiplier) || link.multiplier === 0) {
      errors.push(`GearLink ${link.id}: multiplier must be a non-zero integer.`);
    }
  }

  return errors;
}
