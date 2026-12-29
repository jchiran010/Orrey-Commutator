import { describe, expect, it } from 'vitest';
import { GameLoop } from '../src/game/loop';

describe('GameLoop (fixed-timestep requestAnimationFrame scheduler)', () => {
  function createHarness(fixedStep = 1 / 60, maxFrameDt = 0.05) {
    let timeMs = 0;
    let nextId = 1;
    let pending: ((ts: number) => void) | null = null;
    const cancelled: number[] = [];

    const updates: number[] = [];
    const renders: Array<{ dt: number; alpha: number; fps: number }> = [];

    const loop = new GameLoop(
      {
        update: (dt) => updates.push(dt),
        render: (dt, alpha, tel) => renders.push({ dt, alpha, fps: tel.fps }),
      },
      {
        fixedStep,
        maxFrameDt,
        now: () => timeMs,
        raf: (cb) => {
          pending = cb;
          return nextId++;
        },
        cancelRaf: (id) => {
          cancelled.push(id);
          pending = null;
        },
      }
    );

    const stepMs = (ms: number) => {
      timeMs += ms;
      const cb = pending;
      pending = null;
      if (cb) cb(timeMs);
    };

    return { loop, updates, renders, cancelled, stepMs };
  }

  it('runs exact fixed updates and keeps render alpha within [0, 1)', () => {
    const h = createHarness(1 / 60, 0.05);
    h.loop.start();

    // Advance 50ms -> 3 ticks of 16.666ms (with remainder? 3 * 16.666 = 50ms)
    h.stepMs(50);
    expect(h.updates.length).toBeGreaterThanOrEqual(2);
    expect(h.updates.length).toBeLessThanOrEqual(3);
    expect(h.renders).toHaveLength(1);
    expect(h.renders[0].alpha).toBeGreaterThanOrEqual(0);
    expect(h.renders[0].alpha).toBeLessThan(1);

    h.loop.stop();
  });

  it('clamps massive frame spikes (e.g. hidden browser tabs) to maxFrameDt', () => {
    const h = createHarness(1 / 60, 0.05);
    h.loop.start();

    // Simulate a 5-second background tab freeze
    h.stepMs(5000);
    // Max 0.05s / (1/60)s = at most 3 fixed updates, never 300!
    expect(h.updates.length).toBeLessThanOrEqual(3);
    expect(h.renders[0].dt).toBe(0.05);

    h.loop.stop();
  });

  it('pauses update cycles while keeping render alive, then resumes cleanly', () => {
    const h = createHarness(1 / 60, 0.05);
    h.loop.start();

    h.stepMs(20);
    const ticksBeforePause = h.updates.length;
    expect(ticksBeforePause).toBe(1);

    h.loop.pause();
    h.stepMs(50);
    expect(h.updates.length).toBe(ticksBeforePause);
    expect(h.renders).toHaveLength(2);
    expect(h.renders[1].dt).toBe(0);

    h.loop.resume();
    h.stepMs(20);
    expect(h.updates.length).toBe(ticksBeforePause + 1);

    h.loop.stop();
  });

  it('cancels the pending rAF handle cleanly on stop()', () => {
    const h = createHarness();
    h.loop.start();
    h.loop.stop();

    expect(h.cancelled).toHaveLength(1);
    expect(h.loop.getTelemetry().running).toBe(false);
  });
});
