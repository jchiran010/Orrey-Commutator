export interface LoopTelemetry {
  fps: number;
  frameTimeMs: number;
  fixedTicks: number;
  frames: number;
  alpha: number;
  running: boolean;
  paused: boolean;
}

export interface LoopCallbacks {
  /** Called at a fixed deterministic cadence (default 60 Hz). */
  update: (fixedDt: number) => void;
  /** Called once per requestAnimationFrame render cycle. */
  render: (frameDt: number, alpha: number, telemetry: LoopTelemetry) => void;
}

export interface LoopOptions {
  /** Fixed simulation step duration in seconds. Default: 1/60s (60 Hz). */
  fixedStep?: number;
  /** Maximum frame delta in seconds to guard against background tab spikes. Default: 0.05s. */
  maxFrameDt?: number;
  /** Injectable scheduler hooks for headless unit testing. */
  raf?: (cb: (ts: number) => void) => number;
  cancelRaf?: (id: number) => void;
  now?: () => number;
}

/**
 * Decoupled fixed-timestep requestAnimationFrame() game loop.
 * Strictly separates deterministic `update(fixedDt)` steps from variable-rate
 * `render(frameDt, alpha)` cycles with spike clamping and tab-visibility safety.
 */
export class GameLoop {
  private readonly fixedStep: number;
  private readonly maxFrameDt: number;
  private readonly raf: (cb: (ts: number) => void) => number;
  private readonly cancelRaf: (id: number) => void;
  private readonly now: () => number;
  private readonly callbacks: LoopCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;

  private fps = 60;
  private frameTimeMs = 16.67;
  private fixedTicks = 0;
  private frames = 0;

  constructor(callbacks: LoopCallbacks, options: LoopOptions = {}) {
    this.callbacks = callbacks;
    this.fixedStep = options.fixedStep ?? 1 / 60;
    this.maxFrameDt = options.maxFrameDt ?? 0.05;
    this.raf = options.raf ?? ((cb) => requestAnimationFrame(cb));
    this.cancelRaf = options.cancelRaf ?? ((id) => cancelAnimationFrame(id));
    this.now = options.now ?? (() => performance.now());
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.accumulator = 0;
    this.lastTs = this.now();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.rafId = this.raf(this.tick);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    this.paused = false;
    if (this.rafId !== null) {
      this.cancelRaf(this.rafId);
      this.rafId = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  public pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.accumulator = 0;
  }

  public resume(): void {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.lastTs = this.now();
    this.accumulator = 0;
  }

  public getTelemetry(): LoopTelemetry {
    return {
      fps: this.fps,
      frameTimeMs: this.frameTimeMs,
      fixedTicks: this.fixedTicks,
      frames: this.frames,
      alpha: Math.min(0.9999, Math.max(0, this.accumulator / this.fixedStep)),
      running: this.running,
      paused: this.paused,
    };
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.accumulator = 0;
    } else {
      // Reset timestamp so returning from a hidden tab never triggers a dt spike
      this.lastTs = this.now();
      this.accumulator = 0;
    }
  };

  private tick = (ts: number): void => {
    if (!this.running) return;

    const rawMs = Math.max(0, ts - this.lastTs);
    const rawDt = rawMs / 1000;
    const clampedDt = Math.min(rawDt, this.maxFrameDt);
    this.lastTs = ts;

    // Exponentially smoothed FPS & frame-time metrics
    if (rawMs > 0) {
      const instantFps = Math.min(240, 1000 / rawMs);
      this.fps = this.frames === 0 ? instantFps : this.fps * 0.9 + instantFps * 0.1;
      this.frameTimeMs = this.frames === 0 ? rawMs : this.frameTimeMs * 0.9 + rawMs * 0.1;
    }

    // 1. Fixed-timestep game update cycle
    if (!this.paused) {
      this.accumulator += clampedDt;
      while (this.accumulator >= this.fixedStep) {
        this.callbacks.update(this.fixedStep);
        this.accumulator -= this.fixedStep;
        this.fixedTicks += 1;
      }
    }

    // 2. Variable-rate render cycle with interpolation alpha in [0, 1)
    this.frames += 1;
    const alpha = Math.min(0.9999, Math.max(0, this.accumulator / this.fixedStep));
    this.callbacks.render(this.paused ? 0 : clampedDt, alpha, this.getTelemetry());

    if (this.running) {
      this.rafId = this.raf(this.tick);
    }
  };
}
