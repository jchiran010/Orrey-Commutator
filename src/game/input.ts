import type { ScreenState } from './stateMachine';

export type InputAction =
  // Starting & navigation
  | { type: 'start_game' }
  | { type: 'open_level_select' }
  | { type: 'open_main_menu' }
  | { type: 'select_level_delta'; delta: -1 | 1 }
  | { type: 'select_level_index'; index: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'next_level' }
  | { type: 'retry_level' }
  | { type: 'toggle_help' }
  | { type: 'close_help' }
  | { type: 'toggle_mute' }
  // Beam / Ring adjustment
  | { type: 'rotate'; delta: -1 | 1 }
  | { type: 'select_ring_index'; index: number }
  | { type: 'cycle_ring'; delta: -1 | 1 }
  // Commutator & Clutch flipping
  | { type: 'toggle_clutch' }
  | { type: 'toggle_inverter' }
  | { type: 'toggle_gate' }
  // Clockwork & helpers
  | { type: 'step_tick' }
  | { type: 'toggle_autorun' }
  | { type: 'undo' }
  | { type: 'reset' }
  | { type: 'toggle_hint' };

/**
 * Pure keyboard-to-action mapper covering all 6 screen states:
 * commutator flipping, beam/ring adjustment, navigation, and starting.
 */
export function mapKeyToAction(
  screen: ScreenState,
  rawKey: string,
  shiftKey = false,
  helpOpen = false
): InputAction | null {
  const key = rawKey.toLowerCase();

  // Global help & mute shortcuts
  if (rawKey === '?') return { type: helpOpen ? 'close_help' : 'toggle_help' };
  if (helpOpen) {
    if (key === 'escape' || key === 'enter') return { type: 'close_help' };
    return null;
  }
  if (key === 'm') return { type: 'toggle_mute' };

  // Main Menu shortcuts
  if (screen === 'main_menu') {
    if (key === 'enter' || key === ' ') return { type: 'start_game' };
    if (key === 'l') return { type: 'open_level_select' };
    if (key === 'arrowleft' || key === 'a') return { type: 'select_level_delta', delta: -1 };
    if (key === 'arrowright' || key === 'd') return { type: 'select_level_delta', delta: 1 };
    if (['1', '2', '3', '4', '5'].includes(key)) {
      return { type: 'select_level_index', index: Number(key) - 1 };
    }
    return null;
  }

  // Level Select shortcuts
  if (screen === 'level_select') {
    if (key === 'escape') return { type: 'open_main_menu' };
    if (key === 'enter' || key === ' ') return { type: 'start_game' };
    if (key === 'arrowleft' || key === 'a' || key === 'arrowup' || key === 'w') {
      return { type: 'select_level_delta', delta: -1 };
    }
    if (key === 'arrowright' || key === 'd' || key === 'arrowdown' || key === 's') {
      return { type: 'select_level_delta', delta: 1 };
    }
    if (['1', '2', '3', '4', '5'].includes(key)) {
      return { type: 'select_level_index', index: Number(key) - 1 };
    }
    return null;
  }

  // Paused shortcuts
  if (screen === 'paused') {
    if (key === 'escape' || key === 'enter' || key === ' ' || key === 'p') {
      return { type: 'resume' };
    }
    if (key === 'r') return { type: 'retry_level' };
    if (key === 'l') return { type: 'open_level_select' };
    return null;
  }

  // Victory shortcuts
  if (screen === 'victory') {
    if (key === 'enter' || key === ' ') return { type: 'next_level' };
    if (key === 'r') return { type: 'retry_level' };
    if (key === 'l') return { type: 'open_level_select' };
    if (key === 'escape') return { type: 'open_main_menu' };
    return null;
  }

  // Game Over shortcuts
  if (screen === 'game_over') {
    if (key === 'enter' || key === ' ' || key === 'r') return { type: 'retry_level' };
    if (key === 'l') return { type: 'open_level_select' };
    if (key === 'escape') return { type: 'open_main_menu' };
    return null;
  }

  // Active Playing shortcuts
  if (key === 'escape') return { type: 'pause' };
  if (key === 'l') return { type: 'open_level_select' };

  // Beam / Ring selection navigation
  if (['1', '2', '3', '4'].includes(key)) {
    return { type: 'select_ring_index', index: Number(key) - 1 };
  }
  if (key === 'tab') {
    return { type: 'cycle_ring', delta: shiftKey ? -1 : 1 };
  }
  if (key === 'arrowup' || key === 'w') {
    return { type: 'cycle_ring', delta: 1 }; // Outward
  }
  if (key === 'arrowdown' || key === 's') {
    return { type: 'cycle_ring', delta: -1 }; // Inward
  }

  // Beam / Ring rotational adjustment
  if (key === 'arrowleft' || key === 'a' || key === 'q') {
    return { type: 'rotate', delta: -1 };
  }
  if (key === 'arrowright' || key === 'd' || key === 'e') {
    return { type: 'rotate', delta: 1 };
  }

  // Commutator & Clutch flipping
  if (key === 'c') return { type: 'toggle_clutch' };
  if (key === 'f') return { type: 'toggle_inverter' };
  if (key === 'g') return { type: 'toggle_gate' };

  // Clockwork & helpers
  if (key === ' ') return { type: 'step_tick' };
  if (key === 'p') return { type: 'toggle_autorun' };
  if (key === 'z') return { type: 'undo' };
  if (key === 'r') return { type: 'reset' };
  if (key === 'h') return { type: 'toggle_hint' };

  return null;
}

export interface CanvasPointerCallbacks {
  isEnabled: () => boolean;
  getDetents: () => number;
  getPointAngle: (px: number, py: number) => number | null;
  hitTestControl: (px: number, py: number) => string | null;
  hitTestRing: (px: number, py: number) => string | null;
  hitTestHub: (px: number, py: number) => boolean;
  onControlClick: (controlId: string) => void;
  onHubClick: () => void;
  onRingSelect: (ringId: string) => void;
  onRingStep: (ringId: string, delta: -1 | 1) => void;
  onHoverChange: (ringId: string | null, controlId: string | null) => void;
  onUnlockAudio: () => void;
}

/**
 * Manages pointer drag rotation, direct click flipping (commutators, gates,
 * clutches, hub), mouse wheel detent fine-adjustment, and hover affordances.
 */
export class CanvasInputManager {
  private canvas: HTMLCanvasElement;
  private cb: CanvasPointerCallbacks;

  private dragRingId: string | null = null;
  private dragStartAngle = 0;
  private dragAccum = 0;
  private lastWheelTs = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: CanvasPointerCallbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.attach();
  }

  public cancelDrag(): void {
    this.dragRingId = null;
    this.dragAccum = 0;
  }

  public dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerEnd);
    this.canvas.removeEventListener('pointercancel', this.onPointerEnd);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  private attach(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerEnd);
    this.canvas.addEventListener('pointercancel', this.onPointerEnd);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  private getPoint(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.cb.isEnabled()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return; // Left-click only
    this.cb.onUnlockAudio();

    const pt = this.getPoint(e);
    const ctrl = this.cb.hitTestControl(pt.x, pt.y);
    if (ctrl) {
      this.cb.onControlClick(ctrl);
      return;
    }

    if (this.cb.hitTestHub(pt.x, pt.y)) {
      this.cb.onHubClick();
      return;
    }

    const ringId = this.cb.hitTestRing(pt.x, pt.y);
    const angle = this.cb.getPointAngle(pt.x, pt.y);
    if (ringId && angle !== null) {
      this.dragRingId = ringId;
      this.dragStartAngle = angle;
      this.dragAccum = 0;
      this.cb.onRingSelect(ringId);
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const pt = this.getPoint(e);

    if (this.dragRingId) {
      if (!this.cb.isEnabled()) {
        this.cancelDrag();
        return;
      }
      const currAngle = this.cb.getPointAngle(pt.x, pt.y);
      if (currAngle === null) return;

      let deltaRad = currAngle - this.dragStartAngle;
      if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
      if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
      this.dragStartAngle = currAngle;
      this.dragAccum += deltaRad;

      const stepRad = (Math.PI * 2) / this.cb.getDetents();
      while (this.dragAccum >= stepRad * 0.72) {
        this.dragAccum -= stepRad;
        this.cb.onRingStep(this.dragRingId, 1);
      }
      while (this.dragAccum <= -stepRad * 0.72) {
        this.dragAccum += stepRad;
        this.cb.onRingStep(this.dragRingId, -1);
      }
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    const ctrl = this.cb.hitTestControl(pt.x, pt.y);
    const onHub = !ctrl && this.cb.hitTestHub(pt.x, pt.y);
    const ring = ctrl || onHub ? null : this.cb.hitTestRing(pt.x, pt.y);
    this.cb.onHoverChange(ring, ctrl ?? (onHub ? 'hub' : null));
    this.canvas.style.cursor = ctrl || onHub ? 'pointer' : ring ? 'grab' : 'default';
  };

  private onPointerEnd = (e: PointerEvent): void => {
    if (this.dragRingId && this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }
    this.cancelDrag();
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.cb.isEnabled()) return;
    if (Math.abs(e.deltaY) < 4) return;
    const pt = this.getPoint(e);
    const hoveredRing = this.cb.hitTestRing(pt.x, pt.y);
    if (!hoveredRing) return;

    e.preventDefault();
    const now = performance.now();
    if (now - this.lastWheelTs < 60) return; // Smooth trackpad notch throttle
    this.lastWheelTs = now;
    this.cb.onUnlockAudio();
    this.cb.onRingSelect(hoveredRing);
    const delta: -1 | 1 = e.deltaY > 0 ? 1 : -1;
    this.cb.onRingStep(hoveredRing, delta);
  };
}
