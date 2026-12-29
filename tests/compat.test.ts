import { describe, expect, it, vi } from 'vitest';
import { traceRoundRect } from '../src/render/compat';

describe('Canvas Cross-Browser Compatibility (traceRoundRect)', () => {
  it('uses native roundRect when supported by the browser context', () => {
    const roundRect = vi.fn();
    const ctx = { roundRect } as unknown as CanvasRenderingContext2D;
    traceRoundRect(ctx, 10, 20, 100, 40, 8);
    expect(roundRect).toHaveBeenCalledWith(10, 20, 100, 40, 8);
  });

  it('falls back cleanly to quadratic arcs on legacy contexts without roundRect', () => {
    const moveTo = vi.fn();
    const lineTo = vi.fn();
    const quadraticCurveTo = vi.fn();
    const closePath = vi.fn();
    const ctx = {
      moveTo,
      lineTo,
      quadraticCurveTo,
      closePath,
    } as unknown as CanvasRenderingContext2D;

    traceRoundRect(ctx, 0, 0, 50, 20, 25); // Radius clamped to h/2 = 10
    expect(moveTo).toHaveBeenCalledWith(10, 0);
    expect(quadraticCurveTo).toHaveBeenCalledTimes(4);
    expect(lineTo).toHaveBeenCalledTimes(4);
    expect(closePath).toHaveBeenCalledTimes(1);
  });
});
