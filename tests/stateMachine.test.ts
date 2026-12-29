import { describe, expect, it } from 'vitest';
import { GameStateMachine, type StateTransitionEvent } from '../src/game/stateMachine';

describe('GameStateMachine (6-state lifecycle FSM)', () => {
  it('starts in main_menu and walks through level_select, playing, paused, victory', () => {
    const fsm = new GameStateMachine('main_menu');
    const log: StateTransitionEvent[] = [];
    fsm.subscribe((ev) => log.push(ev));

    expect(fsm.getState()).toBe('main_menu');
    expect(fsm.isInputActive()).toBe(false);
    expect(fsm.isOverlayOpen()).toBe(true);

    expect(fsm.transition('level_select')).toBe(true);
    expect(fsm.getPreviousState()).toBe('main_menu');
    expect(fsm.getState()).toBe('level_select');

    expect(fsm.transition('playing')).toBe(true);
    expect(fsm.isInputActive()).toBe(true);
    expect(fsm.isLoopPaused()).toBe(false);

    expect(fsm.transition('paused')).toBe(true);
    expect(fsm.isInputActive()).toBe(false);
    expect(fsm.isLoopPaused()).toBe(true);

    expect(fsm.transition('playing')).toBe(true);
    expect(fsm.transition('victory', 'resonance_lock')).toBe(true);
    expect(fsm.getState()).toBe('victory');
    expect(log).toHaveLength(5);
    expect(log[4]).toEqual({ from: 'playing', to: 'victory', reason: 'resonance_lock' });
  });

  it('rejects invalid transitions and self-transitions', () => {
    const fsm = new GameStateMachine('main_menu');
    // Cannot jump straight from main_menu to victory, paused, or game_over
    expect(fsm.transition('victory')).toBe(false);
    expect(fsm.transition('paused')).toBe(false);
    expect(fsm.transition('game_over')).toBe(false);
    expect(fsm.transition('main_menu')).toBe(false);
    expect(fsm.getState()).toBe('main_menu');
  });

  it('supports game_over recovery to playing, level_select, or main_menu', () => {
    const fsm = new GameStateMachine('playing');
    expect(fsm.transition('game_over', 'fuses_depleted')).toBe(true);
    expect(fsm.isInputActive()).toBe(false);
    expect(fsm.canTransition('paused')).toBe(false);
    expect(fsm.canTransition('victory')).toBe(false);
    expect(fsm.canTransition('playing')).toBe(true);
    expect(fsm.canTransition('level_select')).toBe(true);
    expect(fsm.canTransition('main_menu')).toBe(true);

    expect(fsm.transition('playing', 'retry')).toBe(true);
    expect(fsm.getState()).toBe('playing');
  });
});
