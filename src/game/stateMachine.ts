export type ScreenState =
  | 'main_menu'
  | 'level_select'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'game_over';

export interface StateTransitionEvent {
  from: ScreenState;
  to: ScreenState;
  reason?: string;
}

type TransitionListener = (event: StateTransitionEvent) => void;

/**
 * Explicit transition table enforcing valid lifecycle moves between screens.
 */
export const ALLOWED_TRANSITIONS: Record<ScreenState, ReadonlyArray<ScreenState>> = {
  main_menu: ['level_select', 'playing'],
  level_select: ['main_menu', 'playing'],
  playing: ['paused', 'victory', 'game_over', 'level_select', 'main_menu'],
  paused: ['playing', 'level_select', 'main_menu'],
  victory: ['playing', 'level_select', 'main_menu'],
  game_over: ['playing', 'level_select', 'main_menu'],
};

/**
 * Pure finite state machine governing the top-level application flow:
 * main_menu <-> level_select <-> playing <-> paused / victory / game_over
 */
export class GameStateMachine {
  private current: ScreenState;
  private previous: ScreenState | null = null;
  private listeners = new Set<TransitionListener>();

  constructor(initial: ScreenState = 'main_menu') {
    this.current = initial;
  }

  public getState(): ScreenState {
    return this.current;
  }

  public getPreviousState(): ScreenState | null {
    return this.previous;
  }

  public canTransition(to: ScreenState): boolean {
    if (to === this.current) return false;
    return ALLOWED_TRANSITIONS[this.current].includes(to);
  }

  public transition(to: ScreenState, reason?: string): boolean {
    if (!this.canTransition(to)) return false;
    const event: StateTransitionEvent = { from: this.current, to, reason };
    this.previous = this.current;
    this.current = to;
    for (const fn of this.listeners) fn(event);
    return true;
  }

  /** Force a state reset (e.g., error recovery). */
  public reset(to: ScreenState = 'main_menu'): void {
    const event: StateTransitionEvent = { from: this.current, to, reason: 'reset' };
    this.previous = this.current;
    this.current = to;
    for (const fn of this.listeners) fn(event);
  }

  public subscribe(listener: TransitionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public isInputActive(): boolean {
    return this.current === 'playing';
  }

  public isLoopPaused(): boolean {
    return this.current === 'paused';
  }

  public isOverlayOpen(): boolean {
    return this.current !== 'playing';
  }
}
