import { describe, expect, it } from 'vitest';
import { VFXSystem } from '../src/render/effects';

describe('VFXSystem (particles, sparks, transitions, celestial effects)', () => {
  it('emits sparks, victory aurora, and level transition burst with strict particle cap', () => {
    const vfx = new VFXSystem();
    vfx.emitElectricalSparks(100, 100, 200, '#ffb830');
    expect(vfx.particles.length).toBeLessThanOrEqual(180);

    vfx.emitVictoryAurora(100, 100, 30, 180);
    expect(vfx.shockwaves.length).toBeGreaterThanOrEqual(2);

    vfx.triggerLevelTransition(100, 100, 180, false);
    expect(vfx.transitionAlpha).toBeGreaterThan(0);
  });

  it('decays transition veil and cleans up expired particles smoothly', () => {
    const vfx = new VFXSystem();
    vfx.triggerLevelTransition(100, 100, 180, false);
    vfx.emitElectricalSparks(100, 100, 12, '#28d8f0');

    for (let i = 0; i < 60; i++) {
      vfx.step(0.03, 800, 600, false);
    }
    expect(vfx.transitionAlpha).toBe(0);
    expect(vfx.shockwaves.length).toBe(0);
  });

  it('clears all active effects immediately under reducedMotion', () => {
    const vfx = new VFXSystem();
    vfx.emitVictoryAurora(100, 100, 30, 180);
    vfx.triggerLevelTransition(100, 100, 180, false);
    vfx.step(0.016, 800, 600, true);

    expect(vfx.particles).toHaveLength(0);
    expect(vfx.shockwaves).toHaveLength(0);
    expect(vfx.shootingStars).toHaveLength(0);
    expect(vfx.transitionAlpha).toBe(0);
  });
});
