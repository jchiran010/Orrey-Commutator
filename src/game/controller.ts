import { ClockworkAudio } from '../audio/synth';
import { evaluateCircuit } from '../core/circuit';
import {
  canFlipCommutator,
  computeAutoFlipCountdown,
  createCommutatorRuntime,
  evaluateBrushAlignment,
  stepCommutatorRuntime,
  triggerCommutatorFlip,
  type CommutatorRuntimeState,
} from '../core/commutator';
import { calculateDCFlow, type DCFlowReport } from '../core/current';
import {
  calculateRewards,
  evaluateLoseCondition,
  getFailureDetails,
  type FailureDetails,
  type LoseReason,
  type RunRewards,
} from '../core/outcomes';
import { calculateScore, type ScoreBreakdown } from '../core/scoring';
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
import { evaluateLevel1Tutorial, type TutorialStatus } from '../levels/tutorial';
import {
  getClutchPosition,
  getCommutatorPosition,
  hitTestRing,
  pointAngle,
} from '../render/geometry';
import { OrreryRenderer } from '../render/renderer';
import { CanvasInputManager } from './input';
import { GameLoop } from './loop';
import {
  clearCampaignProgress,
  getCampaignSummary,
  getNextLevelId,
  isLevelUnlocked,
  recordLevelCompletion,
  type CampaignSummary,
} from './progression';
import { GameStateMachine, type ScreenState } from './stateMachine';
import { loadSaveData, persistSaveData, type SaveData } from './storage';

export const MAX_FUSES = 3;

export interface Snapshot {
  screen: ScreenState;
  level: LevelDef;
  state: GameState;
  circuit: CircuitEval;
  dcFlow: DCFlowReport;
  score: ScoreBreakdown;
  rewards: RunRewards | null;
  failure: FailureDetails | null;
  crystalBalancePct: number;
  crystalZone: 'safe' | 'caution' | 'danger';
  tutorial: TutorialStatus;
  campaign: CampaignSummary;
  save: SaveData;
  selectedRingId: string | null;
  fusesRemaining: number;
  maxFuses: number;
  /** Remaining high-pressure countdown seconds, or null if level has no timer. */
  pressureRemainingSec: number | null;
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
  private commRuntime: Record<string, CommutatorRuntimeState> = {};
  private selectedRingId: string | null = null;
  private hoveredRingId: string | null = null;
  private hoveredControlId: string | null = null;
  private autoRunning = false;
  private autoTimer = 0;
  private pressureRemainingSec: number | null = null;
  private lastPressureSecShown: number | null = null;
  private lastRewards: RunRewards | null = null;
  private lastFailure: FailureDetails | null = null;
  private hintVisible = false;
  private toast: string | null = null;
  private toastKind: 'info' | 'warn' | 'ok' = 'info';
  private toastTimer = 0;

  private inputManager!: CanvasInputManager;
  private gameLoop: GameLoop;
  private resizeObserver: ResizeObserver | null = null;
  private listeners = new Set<Listener>();
  private rotorReadoutListeners = new Set<(label: string) => void>();
  private lastRotorLabel = 'IDLE';
  private lastCrystalLabel = '100% SAFE';
  private crystalReadoutListeners = new Set<(label: string, zone: 'safe' | 'caution' | 'danger') => void>();
  private cssWidth = 600;
  private cssHeight = 500;
  private lastDpr = 1;
  private inputEnabled = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;

    this.save = loadSaveData();
    this.audio.setMuted(this.save.muted);

    const resumeId = isLevelUnlocked(this.save, this.save.lastLevelId)
      ? this.save.lastLevelId
      : 1;
    this.level = getLevelById(resumeId) ?? LEVELS[0];
    this.state = createInitialState(this.level);
    this.pressureRemainingSec = this.level.pressureSeconds ?? null;
    this.lastPressureSecShown = this.pressureRemainingSec;
    this.initCommRuntime(this.level);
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
        this.inputManager.cancelDrag();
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

  public subscribeRotorReadout(fn: (label: string) => void): () => void {
    this.rotorReadoutListeners.add(fn);
    fn(this.lastRotorLabel);
    return () => this.rotorReadoutListeners.delete(fn);
  }

  public subscribeCrystalReadout(fn: (label: string, zone: 'safe' | 'caution' | 'danger') => void): () => void {
    this.crystalReadoutListeners.add(fn);
    fn(this.lastCrystalLabel, this.renderer.getBeamState().zone);
    return () => this.crystalReadoutListeners.delete(fn);
  }

  public setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.autoRunning = false;
      this.inputManager.cancelDrag();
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
    const circuit = evaluateCircuit(this.level, this.state);
    const dcFlow = calculateDCFlow(this.level, this.state, circuit);
    const crystal = this.renderer.getCrystalState();
    const beam = this.renderer.getBeamState();
    const score = calculateScore(this.level, this.state, circuit, dcFlow, crystal, beam);
    const tutorial = evaluateLevel1Tutorial(
      this.level,
      this.state,
      circuit,
      dcFlow,
      crystal,
      beam
    );
    return {
      screen: this.fsm.getState(),
      level: this.level,
      state: this.state,
      circuit,
      dcFlow,
      score,
      rewards: this.lastRewards,
      failure: this.lastFailure,
      crystalBalancePct: crystal ? Math.round(crystal.balance * 100) : 100,
      crystalZone: beam.zone,
      tutorial,
      campaign: getCampaignSummary(this.save),
      save: this.save,
      selectedRingId: this.selectedRingId,
      fusesRemaining: Math.max(0, MAX_FUSES - this.state.faults),
      maxFuses: MAX_FUSES,
      pressureRemainingSec: this.pressureRemainingSec,
      canUndo: this.history.length > 0 && this.fsm.getState() === 'playing',
      autoRunning: this.autoRunning,
      hintVisible: this.hintVisible,
      toast: this.toast,
      toastKind: this.toastKind,
    };
  }

  public selectLevel(id: number): void {
    this.audio.unlock();
    if (!isLevelUnlocked(this.save, id)) {
      this.audio.playJam();
      this.showToast(`Clear Level ${id - 1} to unlock Level ${id}.`, 'warn', 2.0);
      this.emit();
      return;
    }
    this.loadLevel(id);
    if (this.fsm.getState() !== 'playing') {
      this.fsm.transition('playing', 'select_level');
    } else {
      this.emit();
    }
    this.canvas.focus();
  }

  public resetCampaignProgress(): void {
    this.save = clearCampaignProgress(this.save);
    persistSaveData(this.save);
    this.loadLevel(LEVELS[0].id);
    this.audio.playClutch(false);
    this.showToast('Progress reset to Level 1', 'info', 1.8);
    this.emit();
  }

  private loadLevel(id: number): void {
    const lvl = getLevelById(id);
    if (!lvl) return;
    this.level = lvl;
    this.state = createInitialState(lvl);
    this.initCommRuntime(lvl);
    this.history = [];
    this.selectedRingId = lvl.rings[0]?.id ?? null;
    this.autoRunning = false;
    this.autoTimer = 0;
    this.pressureRemainingSec = lvl.pressureSeconds ?? null;
    this.lastPressureSecShown = this.pressureRemainingSec !== null ? Math.ceil(this.pressureRemainingSec) : null;
    this.lastRewards = null;
    this.lastFailure = null;
    this.hintVisible = false;
    this.toast = null;
    this.save.lastLevelId = lvl.id;
    persistSaveData(this.save);
    this.renderer.snapAngles(lvl, this.state);
    this.renderer.triggerLevelTransition(this.save.reducedMotion);
  }

  public nextLevel(): void {
    const nextId = getNextLevelId(this.level.id);
    if (nextId !== null && isLevelUnlocked(this.save, nextId)) {
      this.selectLevel(nextId);
    } else {
      this.selectLevel(LEVELS[0].id);
    }
  }

  public selectRing(ringId: string): void {
    if (this.level.rings.some((r) => r.id === ringId)) {
      this.selectedRingId = ringId;
      this.emit();
    }
  }

  public previewLevel(id: number): void {
    if (!isLevelUnlocked(this.save, id)) return;
    if (this.fsm.getState() === 'playing') {
      this.selectLevel(id);
      return;
    }
    this.loadLevel(id);
    this.emit();
  }

  public previewLevelDelta(delta: -1 | 1): void {
    const unlocked = LEVELS.filter((l) => isLevelUnlocked(this.save, l.id));
    if (unlocked.length === 0) return;
    const idx = unlocked.findIndex((l) => l.id === this.level.id);
    const baseIdx = idx >= 0 ? idx : 0;
    const nextIdx = (baseIdx + delta + unlocked.length) % unlocked.length;
    this.previewLevel(unlocked[nextIdx].id);
  }

  public cycleRingSelection(delta: -1 | 1 = 1): void {
    const idx = this.level.rings.findIndex((r) => r.id === this.selectedRingId);
    const len = this.level.rings.length;
    const nextIdx = (idx + delta + len) % len;
    this.selectedRingId = this.level.rings[nextIdx].id;
    this.emit();
  }

  public toggleFirstClutch(): void {
    const clutch = this.level.gearLinks.find((g) => g.clutchable);
    if (clutch) this.doToggleClutch(clutch.id);
  }

  public toggleFirstInverter(): void {
    const inv = this.level.commutators.find((c) => !c.locked && c.mode === 'invert');
    if (inv) this.doToggleCommutator(inv.id);
  }

  public toggleFirstGate(): void {
    const gate = this.level.commutators.find((c) => !c.locked && c.mode === 'gate');
    if (gate) this.doToggleCommutator(gate.id);
  }

  public handleHubClick(): void {
    const hubId = this.level.hubCommutatorId;
    if (!hubId) {
      this.doStepTick();
      return;
    }
    const comm = this.level.commutators.find((c) => c.id === hubId);
    if (comm && !comm.locked) {
      this.doToggleCommutator(comm.id);
    } else if (comm?.autoPeriod) {
      const cd = computeAutoFlipCountdown(comm.autoPeriod, this.state.cycles);
      const beatWord = cd.ticksUntilFlip === 1 ? 'beat' : 'beats';
      this.showToast(`Auto-core flips in ${cd.ticksUntilFlip} ${beatWord} — press Space to Pulse.`, 'info', 2.2);
      this.emit();
    } else {
      this.showToast('Auto-commutating core flips every beat — press Space to Pulse.', 'info', 2.2);
      this.emit();
    }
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
      this.renderer.shockCrystal(1.8);
      this.audio.playJam();
      this.audio.playCollision('warn');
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

  private initCommRuntime(level: LevelDef): void {
    this.commRuntime = {};
    for (const comm of level.commutators) {
      this.commRuntime[comm.id] = createCommutatorRuntime(comm, this.state.commutators[comm.id]);
    }
  }

  public doToggleCommutator(commutatorId: string): void {
    this.audio.unlock();
    const comm = this.level.commutators.find((c) => c.id === commutatorId);
    if (!comm) return;

    const rt = this.commRuntime[commutatorId] ?? createCommutatorRuntime(comm, this.state.commutators[commutatorId]);
    this.commRuntime[commutatorId] = rt;
    const gate = canFlipCommutator(comm, rt);
    if (!gate.allowed) {
      this.audio.playJam();
      this.showToast(gate.reason ?? 'Commutator locked', 'warn', 1.8);
      this.emit();
      return;
    }

    // Evaluate live brush alignment against adjacent ring brass arcs at bridge azimuth
    let aligned = false;
    let bestErr = Math.PI;
    const bridge = this.level.bridges.find((b) => b.commutatorId === commutatorId);
    if (bridge) {
      const candidateRingIds = [bridge.fromRingId, bridge.toRingId].filter((id) => id !== 'hub');
      for (const rId of candidateRingIds) {
        const ring = this.level.rings.find((r) => r.id === rId);
        if (!ring) continue;
        const k = this.renderer.getRotorKinematics(rId);
        const angle = k ? k.angleRad : ((this.state.offsets[rId] ?? 0) / ring.detents) * Math.PI * 2;
        const resAlign = evaluateBrushAlignment(angle, ring.detents, bridge.worldAngle, ring.arcs);
        if (resAlign.errorRad < bestErr) bestErr = resAlign.errorRad;
        if (resAlign.aligned) aligned = true;
      }
    }

    const prev = cloneState(this.state);
    const res = toggleCommutator(this.level, this.state, commutatorId);
    if (res.changed && res.event.type === 'commutator') {
      this.history.push(prev);
      this.state = res.state;
      const rating = triggerCommutatorFlip(
        rt,
        res.event.state,
        aligned,
        bestErr,
        false,
        this.save.reducedMotion
      );
      this.audio.playCommutator(res.event.state);
      this.renderer.spawnSwitchSpark(this.level, commutatorId, res.event.state);

      const suffix =
        rating === 'perfect'
          ? ' · Perfect lock'
          : rating === 'aligned'
          ? ' · Aligned'
          : '';
      if (comm.mode === 'invert') {
        this.showToast(
          `${res.event.state ? 'Inverter ON (+ ↔ −)' : 'Inverter bypassed'}${suffix}`,
          rating === 'perfect' ? 'ok' : 'info',
          1.7
        );
      } else if (comm.mode === 'gate') {
        this.showToast(
          `${res.event.state ? 'Gate closed (conducting)' : 'Gate open (isolated)'}${suffix}`,
          rating === 'perfect' ? 'ok' : 'info',
          1.7
        );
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
      this.renderer.shockCrystal(3.1);
      const remaining = Math.max(0, MAX_FUSES - this.state.faults);
      if (remaining === 0) {
        this.triggerGameOver('fuses_depleted');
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
      const stars = computeStars(this.level, this.state);
      const summary = getCampaignSummary(this.save);
      this.lastRewards = calculateRewards(
        this.level,
        this.state,
        stars,
        this.renderer.getCrystalState(),
        summary.totalStars,
        LEVELS.length
      );
      this.save.totalShards = (this.save.totalShards || 0) + this.lastRewards.shardsEarned;
      persistSaveData(this.save);
      this.showToast(
        this.lastRewards.isCampaignVictory
          ? 'COSMIC CHAMPIONSHIP CLEARED!'
          : `Resonance Lock! +${this.lastRewards.shardsEarned} Shards`,
        'ok',
        3.4
      );
      this.fsm.transition('victory', this.lastRewards.isCampaignVictory ? 'campaign_victory' : 'resonance_lock');
      return;
    } else {
      this.audio.playTick(res.event.lockedCount, res.event.totalReceptors);
      this.audio.playCurrentPulse(res.event.lockedCount / Math.max(1, res.event.totalReceptors));
      this.renderer.spawnPulseWave(this.level, this.state, false);
      const hubComm = this.level.hubCommutatorId
        ? this.level.commutators.find((c) => c.id === this.level.hubCommutatorId)
        : undefined;
      if (hubComm?.autoPeriod && this.state.cycles % hubComm.autoPeriod === 0) {
        const hubRt = this.commRuntime[hubComm.id];
        if (hubRt) {
          triggerCommutatorFlip(
            hubRt,
            this.state.commutators[hubComm.id] ?? false,
            true,
            0,
            true,
            this.save.reducedMotion
          );
        }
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

    // Skip redundant backing-store reallocation when size & DPR are unchanged
    if (w === this.cssWidth && h === this.cssHeight && dpr === this.lastDpr && this.canvas.width > 0) {
      return;
    }

    this.cssWidth = w;
    this.cssHeight = h;
    this.lastDpr = dpr;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public dispose(): void {
    this.gameLoop.stop();
    this.inputManager.dispose();
    this.audio.dispose();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
  }

  private triggerGameOver(reason: LoseReason): void {
    this.autoRunning = false;
    this.lastFailure = getFailureDetails(reason);
    this.audio.playShort();
    this.audio.playGameOver();
    this.renderer.spawnShortSparks(this.level, this.state, 36);
    if (reason !== 'crystal_shattered') this.renderer.shockCrystal(2.2);
    this.showToast(this.lastFailure.title, 'warn', 3.4);
    this.fsm.transition('game_over', reason);
  }

  private recordVictory(): void {
    const stars = computeStars(this.level, this.state);
    this.save = recordLevelCompletion(
      this.save,
      this.level.id,
      stars,
      this.state.moves,
      this.state.cycles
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

  private onResize = () => this.handleResize();

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    this.inputManager = new CanvasInputManager(this.canvas, {
      isEnabled: () => this.inputEnabled,
      getDetents: () => this.level.detents,
      getPointAngle: (px, py) => {
        const geom = this.renderer.getGeometry();
        return geom ? pointAngle(geom, px, py) : null;
      },
      hitTestControl: (px, py) => this.hitTestControls(px, py),
      hitTestRing: (px, py) => {
        const geom = this.renderer.getGeometry();
        return geom ? hitTestRing(geom, px, py) : null;
      },
      hitTestHub: (px, py) => {
        const geom = this.renderer.getGeometry();
        return geom ? Math.hypot(px - geom.cx, py - geom.cy) <= geom.hubRadius * 0.9 : false;
      },
      onControlClick: (ctrl) => {
        if (ctrl.startsWith('comm:')) this.doToggleCommutator(ctrl.slice(5));
        else if (ctrl.startsWith('clutch:')) this.doToggleClutch(ctrl.slice(7));
      },
      onHubClick: () => this.handleHubClick(),
      onRingSelect: (ringId) => this.selectRing(ringId),
      onRingStep: (ringId, delta) => this.doRotate(ringId, delta),
      onHoverChange: (ringId, ctrlId) => {
        this.hoveredRingId = ringId;
        this.hoveredControlId = ctrlId;
      },
      onUnlockAudio: () => this.audio.unlock(),
    });
  }

  /** Fixed-timestep game update cycle (60 Hz). */
  private updateGame(dt: number): void {
    // Advance damped spring-damper spinning rotor kinematics at fixed 60 Hz cadence
    this.renderer.stepPhysics(dt, this.level, this.state, this.save.reducedMotion);

    // Advance flip-driven commutator changeover & cooldown timers
    for (const rt of Object.values(this.commRuntime)) {
      stepCommutatorRuntime(rt, dt);
    }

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

    // High-pressure finale countdown & lose-condition checks while actively playing
    if (this.fsm.getState() === 'playing' && !this.state.won) {
      if (this.pressureRemainingSec !== null) {
        this.pressureRemainingSec = Math.max(0, this.pressureRemainingSec - dt);
        const shown = Math.ceil(this.pressureRemainingSec);
        if (shown !== this.lastPressureSecShown && this.pressureRemainingSec > 0) {
          this.lastPressureSecShown = shown;
          this.emit();
        }
      }
      const loseReason = evaluateLoseCondition(
        Math.max(0, MAX_FUSES - this.state.faults),
        this.pressureRemainingSec,
        this.renderer.getCrystalState()
      );
      if (loseReason) {
        this.triggerGameOver(loseReason);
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
      commRuntime: this.commRuntime,
    });
    if (this.selectedRingId) {
      const k = this.renderer.getRotorKinematics(this.selectedRingId);
      const label =
        k && k.direction !== 'idle'
          ? `${k.direction === 'cw' ? '↻ CW' : '↺ CCW'} ${Math.round(k.rpm)} RPM`
          : 'IDLE';
      if (this.lastRotorLabel !== label) {
        this.lastRotorLabel = label;
        this.rotorReadoutListeners.forEach((fn) => fn(label));
      }
    }
    const crystal = this.renderer.getCrystalState();
    const beam = this.renderer.getBeamState();
    const pct = crystal ? Math.round(crystal.balance * 100) : 100;
    const cLabel =
      crystal?.status === 'shattered'
        ? 'SHATTERED'
        : `${pct}% ${beam.zone.toUpperCase()}`;
    if (this.lastCrystalLabel !== cLabel) {
      this.lastCrystalLabel = cLabel;
      this.crystalReadoutListeners.forEach((fn) => fn(cLabel, beam.zone));
    }
  }
}
