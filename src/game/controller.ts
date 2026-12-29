import { ClockworkAudio } from '../audio/synth';
import { evaluateCircuit } from '../core/circuit';
import {
  cloneState,
  computeStars,
  createInitialState,
  rotateRing,
  stepTick,
  toggleClutch,
  toggleCommutator,
} from '../core/simulation';
import type { CircuitEval, GameState, LevelDef } from '../core/types';
import { LEVELS, getLevelById } from '../levels';
import {
  getClutchPosition,
  getCommutatorPosition,
  hitTestRing,
  pointAngle,
} from '../render/geometry';
import { OrreryRenderer } from '../render/renderer';
import { GameLoop } from './loop';
import { GameStateMachine, type ScreenState } from './stateMachine';
import { loadSaveData, persistSaveData, type SaveData } from './storage';

export const MAX_FUSES = 3;

export interface Snapshot {
  screen: ScreenState;
  level: LevelDef;
  state: GameState;
  circuit: CircuitEval;
  save: SaveData;
  selectedRingId: string | null;
  fusesRemaining: number;
  maxFuses: number;
  canUndo: boolean;
  autoRunning: boolean;
  hintVisible: boolean;
  toast: string | null;
  toastKind: 'info' | 'warn' | 'ok';
}

type Listener = (snap: Snapshot) => void;

export class GameController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new OrreryRenderer();
  private audio = new ClockworkAudio();
  private fsm = new GameStateMachine('main_menu');
  private save: SaveData;

  private level: LevelDef;
  private state: GameState;
  private history: GameState[] = [];
  private selectedRingId: string | null = null;
  private hoveredRingId: string | null = null;
  private hoveredControlId: string | null = null;
  private autoRunning = false;
  private autoTimer = 0;
  private hintVisible = false;
  private toast: string | null = null;
  private toastKind: 'info' | 'warn' | 'ok' = 'info';
  private toastTimer = 0;

  private dragRingId: string | null = null;
  private dragStartAngle = 0;
  private dragAccum = 0;
  private dragMoved = false;

  private gameLoop: GameLoop;
  private listeners = new Set<Listener>();
  private cssWidth = 600;
  private cssHeight = 500;
  private inputEnabled = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;

    this.save = loadSaveData();
    this.audio.setMuted(this.save.muted);

    this.level = LEVELS[0];
    this.state = createInitialState(this.level);
    this.selectedRingId = this.level.rings[0]?.id ?? null;
    this.renderer.snapAngles(this.level, this.state);

    this.bindEvents();
    this.handleResize();
    this.gameLoop = new GameLoop(
      {
        update: (fixedDt) => this.updateGame(fixedDt),
        render: (frameDt) => this.renderFrame(frameDt),
      },
      { fixedStep: 1 / 60, maxFrameDt: 0.05 }
    );
    this.fsm.subscribe(({ to }) => {
      this.inputEnabled = to === 'playing';
      if (to === 'paused') {
        this.autoRunning = false;
        this.gameLoop.pause();
      } else {
        this.gameLoop.resume();
      }
      if (to !== 'playing') {
        this.dragRingId = null;
        this.dragAccum = 0;
        this.autoRunning = false;
      }
      this.emit();
    });
    this.inputEnabled = this.fsm.isInputActive();
    this.gameLoop.start();
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  public setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.autoRunning = false;
      this.dragRingId = null;
      this.dragAccum = 0;
    }
  }

  public getScreenState(): ScreenState {
    return this.fsm.getState();
  }

  public enterGame(levelId?: number): void {
    this.audio.unlock();
    if (levelId !== undefined) {
      this.loadLevel(levelId);
    } else if (this.fsm.getState() === 'game_over' || this.fsm.getState() === 'victory') {
      this.loadLevel(this.level.id);
    }
    this.fsm.transition('playing', 'start_or_resume');
    this.canvas.focus();
  }

  public openLevelSelect(): void {
    this.fsm.transition('level_select', 'open_level_select');
  }

  public openMainMenu(): void {
    this.fsm.transition('main_menu', 'open_main_menu');
  }

  public pauseGame(): void {
    if (this.fsm.transition('paused', 'user_pause')) {
      this.audio.playClutch(false);
    }
  }

  public resumeGame(): void {
    if (this.fsm.transition('playing', 'user_resume')) {
      this.audio.playClutch(true);
      this.canvas.focus();
    }
  }

  public getSnapshot(): Snapshot {
    return {
      screen: this.fsm.getState(),
      level: this.level,
      state: this.state,
      circuit: evaluateCircuit(this.level, this.state),
      save: this.save,
      selectedRingId: this.selectedRingId,
      fusesRemaining: Math.max(0, MAX_FUSES - this.state.faults),
      maxFuses: MAX_FUSES,
      canUndo: this.history.length > 0 && this.fsm.getState() === 'playing',
      autoRunning: this.autoRunning,
      hintVisible: this.hintVisible,
      toast: this.toast,
      toastKind: this.toastKind,
    };
  }

  public selectLevel(id: number): void {
    this.audio.unlock();
    this.loadLevel(id);
    if (this.fsm.getState() !== 'playing') {
      this.fsm.transition('playing', 'select_level');
    } else {
      this.emit();
    }
    this.canvas.focus();
  }

  private loadLevel(id: number): void {
    const lvl = getLevelById(id);
    if (!lvl) return;
    this.level = lvl;
    this.state = createInitialState(lvl);
    this.history = [];
    this.selectedRingId = lvl.rings[0]?.id ?? null;
    this.autoRunning = false;
    this.autoTimer = 0;
    this.hintVisible = false;
    this.toast = null;
    this.renderer.snapAngles(lvl, this.state);
  }

  public nextLevel(): void {
    const next = LEVELS.find((l) => l.id === this.level.id + 1);
    if (next) this.selectLevel(next.id);
    else this.selectLevel(LEVELS[0].id);
  }

  public selectRing(ringId: string): void {
    if (this.level.rings.some((r) => r.id === ringId)) {
      this.selectedRingId = ringId;
      this.emit();
    }
  }

  public cycleRingSelection(): void {
    const idx = this.level.rings.findIndex((r) => r.id === this.selectedRingId);
    const nextIdx = (idx + 1) % this.level.rings.length;
    this.selectedRingId = this.level.rings[nextIdx].id;
    this.emit();
  }

  public rotateSelected(delta: number): void {
    if (!this.selectedRingId) return;
    this.doRotate(this.selectedRingId, delta);
  }

  public doRotate(ringId: string, delta: number): void {
    this.audio.unlock();
    const prev = cloneState(this.state);
    const res = rotateRing(this.level, this.state, ringId, delta);
    if (res.event.type === 'jam') {
      this.state = res.state;
      this.renderer.triggerJamPulse();
      this.audio.playJam();
      this.showToast(res.event.reason, 'warn', 2.6);
      this.emit();
      return;
    }
    if (res.changed) {
      this.history.push(prev);
      this.state = res.state;
      const ringIdx = this.level.rings.findIndex((r) => r.id === ringId);
      this.audio.playDetentClick(0.92 + ringIdx * 0.14);
      this.emit();
    }
  }

  public doToggleClutch(gearLinkId: string): void {
    this.audio.unlock();
    const prev = cloneState(this.state);
    const res = toggleClutch(this.level, this.state, gearLinkId);
    if (res.changed && res.event.type === 'clutch') {
      this.history.push(prev);
      this.state = res.state;
      this.audio.playClutch(res.event.engaged);
      this.showToast(res.event.engaged ? 'Clutch engaged' : 'Clutch disengaged', 'info', 1.5);
      this.emit();
    }
  }

  public doToggleCommutator(commutatorId: string): void {
    this.audio.unlock();
    const prev = cloneState(this.state);
    const res = toggleCommutator(this.level, this.state, commutatorId);
    if (res.changed && res.event.type === 'commutator') {
      this.history.push(prev);
      this.state = res.state;
      this.audio.playCommutator(res.event.state);
      const comm = this.level.commutators.find((c) => c.id === commutatorId);
      if (comm?.mode === 'invert') {
        this.showToast(res.event.state ? 'Inverter ON (+ ↔ −)' : 'Inverter bypassed', 'info', 1.6);
      } else if (comm?.mode === 'gate') {
        this.showToast(res.event.state ? 'Gate closed (conducting)' : 'Gate open (isolated)', 'info', 1.6);
      }
      this.emit();
    }
  }

  public doStepTick(): void {
    this.audio.unlock();
    if (this.state.won) return;
    const prev = cloneState(this.state);
    const res = stepTick(this.level, this.state);
    if (!res.changed || res.event.type !== 'tick') return;

    this.history.push(prev);
    this.state = res.state;

    if (res.event.short) {
      this.autoRunning = false;
      this.audio.playShort();
      this.renderer.spawnShortSparks(this.level, this.state);
      const remaining = Math.max(0, MAX_FUSES - this.state.faults);
      if (remaining === 0) {
        this.showToast('Circuit breaker tripped! All 3 fuses blown.', 'warn', 3.4);
        this.fsm.transition('game_over', 'fuses_depleted');
        return;
      }
      this.showToast(
        `Short circuit! Fuse blown (${remaining}/${MAX_FUSES} left) — Undo or isolate the arc.`,
        'warn',
        3.2
      );
    } else if (res.event.won) {
      this.autoRunning = false;
      this.audio.playVictory();
      this.renderer.spawnPulseWave(this.level, this.state, true);
      this.recordVictory();
      this.showToast('Resonance Lock achieved!', 'ok', 3.0);
      this.fsm.transition('victory', 'resonance_lock');
      return;
    } else {
      this.audio.playTick(res.event.lockedCount, res.event.totalReceptors);
      this.renderer.spawnPulseWave(this.level, this.state, false);
      const hubComm = this.level.hubCommutatorId
        ? this.level.commutators.find((c) => c.id === this.level.hubCommutatorId)
        : undefined;
      if (hubComm?.autoPeriod && this.state.cycles % hubComm.autoPeriod === 0) {
        const nextPol = this.state.commutators[hubComm.id] ? 'Amber (+)' : 'Cyan (−)';
        this.showToast(`Core auto-flipped to ${nextPol}`, 'info', 2.0);
      }
    }
    this.emit();
  }

  public toggleAutoRun(): void {
    this.audio.unlock();
    if (this.state.won) return;
    this.autoRunning = !this.autoRunning;
    this.autoTimer = 0.25;
    this.emit();
  }

  public undo(): void {
    this.audio.unlock();
    const prev = this.history.pop();
    if (!prev) return;
    this.autoRunning = false;
    this.state = prev;
    this.audio.playDetentClick(0.75);
    this.showToast('Undid last action', 'info', 1.1);
    this.emit();
  }

  public resetLevel(): void {
    this.audio.unlock();
    this.loadLevel(this.level.id);
    this.audio.playClutch(false);
    this.showToast('Level reset', 'info', 1.2);
    if (this.fsm.getState() !== 'playing') {
      this.fsm.transition('playing', 'restart_level');
    } else {
      this.emit();
    }
    this.canvas.focus();
  }

  public toggleHint(): void {
    this.hintVisible = !this.hintVisible;
    this.emit();
  }

  public toggleMute(): void {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    persistSaveData(this.save);
    this.emit();
  }

  public toggleReducedMotion(): void {
    this.save.reducedMotion = !this.save.reducedMotion;
    persistSaveData(this.save);
    this.emit();
  }

  public handleResize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect?.width ?? window.innerWidth));
    const h = Math.max(280, Math.floor(rect?.height ?? window.innerHeight - 160));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.cssWidth = w;
    this.cssHeight = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public dispose(): void {
    this.gameLoop.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private recordVictory(): void {
    const stars = computeStars(this.level, this.state);
    const prev = this.save.levels[this.level.id];
    if (
      !prev ||
      stars > prev.stars ||
      (stars === prev.stars && this.state.moves < prev.bestMoves) ||
      (stars === prev.stars && this.state.moves === prev.bestMoves && this.state.cycles < prev.bestCycles)
    ) {
      this.save.levels[this.level.id] = {
        stars: Math.max(stars, prev?.stars ?? 0),
        bestMoves: prev ? Math.min(this.state.moves, prev.bestMoves) : this.state.moves,
        bestCycles: prev ? Math.min(this.state.cycles, prev.bestCycles) : this.state.cycles,
      };
    }
    this.save.unlockedUpTo = Math.min(
      LEVELS.length,
      Math.max(this.save.unlockedUpTo, this.level.id + 1)
    );
    persistSaveData(this.save);
  }

  private showToast(msg: string, kind: 'info' | 'warn' | 'ok', duration: number): void {
    this.toast = msg;
    this.toastKind = kind;
    this.toastTimer = duration;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private hitTestControls(px: number, py: number): string | null {
    const geom = this.renderer.getGeometry();
    if (!geom) return null;

    for (const comm of this.level.commutators) {
      if (comm.mode === 'hub' || comm.locked) continue;
      const pos = getCommutatorPosition(this.level, geom, comm.id);
      if (pos && Math.hypot(px - pos.x, py - pos.y) <= pos.r + 6) {
        return `comm:${comm.id}`;
      }
    }
    for (const link of this.level.gearLinks) {
      if (!link.clutchable) continue;
      const pos = getClutchPosition(this.level, geom, link.id);
      if (pos && Math.hypot(px - pos.x, py - pos.y) <= Math.max(26, pos.r * 1.45)) {
        return `clutch:${link.id}`;
      }
    }
    return null;
  }

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onResize = () => this.handleResize();

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.inputEnabled) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key.toLowerCase();

    if (['1', '2', '3', '4'].includes(key)) {
      const idx = Number(key) - 1;
      if (this.level.rings[idx]) {
        this.selectRing(this.level.rings[idx].id);
        e.preventDefault();
      }
    } else if (key === 'tab') {
      this.cycleRingSelection();
      e.preventDefault();
    } else if (key === 'arrowleft' || key === 'a') {
      this.rotateSelected(-1);
      e.preventDefault();
    } else if (key === 'arrowright' || key === 'd') {
      this.rotateSelected(1);
      e.preventDefault();
    } else if (key === ' ') {
      this.doStepTick();
      e.preventDefault();
    } else if (key === 'p') {
      this.toggleAutoRun();
    } else if (key === 'z') {
      this.undo();
    } else if (key === 'r') {
      this.resetLevel();
    } else if (key === 'h') {
      this.toggleHint();
    } else if (key === 'c') {
      const clutch = this.level.gearLinks.find((g) => g.clutchable);
      if (clutch) this.doToggleClutch(clutch.id);
    } else if (key === 'f') {
      const inv = this.level.commutators.find((c) => !c.locked && c.mode === 'invert');
      if (inv) this.doToggleCommutator(inv.id);
    } else if (key === 'g') {
      const gate = this.level.commutators.find((c) => !c.locked && c.mode === 'gate');
      if (gate) this.doToggleCommutator(gate.id);
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.inputEnabled) return;
      this.audio.unlock();
      const pt = this.getCanvasPoint(e);
      const ctrl = this.hitTestControls(pt.x, pt.y);
      if (ctrl) {
        if (ctrl.startsWith('comm:')) this.doToggleCommutator(ctrl.slice(5));
        else if (ctrl.startsWith('clutch:')) this.doToggleClutch(ctrl.slice(7));
        return;
      }

      const geom = this.renderer.getGeometry();
      if (!geom) return;
      const ringId = hitTestRing(geom, pt.x, pt.y);
      if (ringId) {
        this.selectedRingId = ringId;
        this.dragRingId = ringId;
        this.dragStartAngle = pointAngle(geom, pt.x, pt.y);
        this.dragAccum = 0;
        this.dragMoved = false;
        this.canvas.setPointerCapture(e.pointerId);
        this.emit();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pt = this.getCanvasPoint(e);
      const geom = this.renderer.getGeometry();
      if (!geom) return;

      if (this.dragRingId) {
        const currAngle = pointAngle(geom, pt.x, pt.y);
        let deltaRad = currAngle - this.dragStartAngle;
        if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
        if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
        this.dragStartAngle = currAngle;
        this.dragAccum += deltaRad;

        const stepRad = (Math.PI * 2) / this.level.detents;
        while (this.dragAccum >= stepRad * 0.72) {
          this.dragAccum -= stepRad;
          this.dragMoved = true;
          this.doRotate(this.dragRingId, 1);
        }
        while (this.dragAccum <= -stepRad * 0.72) {
          this.dragAccum += stepRad;
          this.dragMoved = true;
          this.doRotate(this.dragRingId, -1);
        }
        this.canvas.style.cursor = 'grabbing';
        return;
      }

      const ctrl = this.hitTestControls(pt.x, pt.y);
      const ring = ctrl ? null : hitTestRing(geom, pt.x, pt.y);
      this.hoveredControlId = ctrl;
      this.hoveredRingId = ring;
      this.canvas.style.cursor = ctrl ? 'pointer' : ring ? 'grab' : 'default';
    });

    const endDrag = (e: PointerEvent) => {
      if (this.dragRingId && !this.dragMoved) {
        // Gentle click left/right of vertical axis steps gently only if clicking directly? No, just select ring cleanly.
      }
      if (this.dragRingId && this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
      this.dragRingId = null;
      this.dragAccum = 0;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  /** Fixed-timestep game update cycle (60 Hz). */
  private updateGame(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.toast !== null) {
        this.toast = null;
        this.emit();
      }
    }

    if (this.autoRunning && !this.state.won) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.autoTimer = 1.05;
        this.doStepTick();
      }
    }
  }

  /** Variable-rate requestAnimationFrame render cycle. */
  private renderFrame(dt: number): void {
    this.renderer.render(this.ctx, this.cssWidth, this.cssHeight, dt, this.level, this.state, {
      selectedRingId: this.selectedRingId,
      hoveredRingId: this.hoveredRingId,
      hoveredControlId: this.hoveredControlId,
      reducedMotion: this.save.reducedMotion,
      autoRunning: this.autoRunning,
    });
  }
}
