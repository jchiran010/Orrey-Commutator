import { describe, expect, it } from 'vitest';
import { mapKeyToAction } from '../src/game/input';

describe('InputManager Keyboard Action Mapping', () => {
  it('handles starting and level navigation on main_menu and level_select', () => {
    expect(mapKeyToAction('main_menu', 'Enter')).toEqual({ type: 'start_game' });
    expect(mapKeyToAction('main_menu', ' ')).toEqual({ type: 'start_game' });
    expect(mapKeyToAction('main_menu', 'l')).toEqual({ type: 'open_level_select' });
    expect(mapKeyToAction('main_menu', 'ArrowRight')).toEqual({ type: 'select_level_delta', delta: 1 });
    expect(mapKeyToAction('main_menu', '4')).toEqual({ type: 'select_level_index', index: 3 });

    expect(mapKeyToAction('level_select', 'Escape')).toEqual({ type: 'open_main_menu' });
    expect(mapKeyToAction('level_select', 'Enter')).toEqual({ type: 'start_game' });
    expect(mapKeyToAction('level_select', 'ArrowUp')).toEqual({ type: 'select_level_delta', delta: -1 });
    expect(mapKeyToAction('level_select', '5')).toEqual({ type: 'select_level_index', index: 4 });
  });

  it('handles ring selection, beam adjustment, and commutator flipping while playing', () => {
    expect(mapKeyToAction('playing', 'ArrowLeft')).toEqual({ type: 'rotate', delta: -1 });
    expect(mapKeyToAction('playing', 'd')).toEqual({ type: 'rotate', delta: 1 });
    expect(mapKeyToAction('playing', 'q')).toEqual({ type: 'rotate', delta: -1 });
    expect(mapKeyToAction('playing', 'e')).toEqual({ type: 'rotate', delta: 1 });

    expect(mapKeyToAction('playing', 'ArrowUp')).toEqual({ type: 'cycle_ring', delta: 1 });
    expect(mapKeyToAction('playing', 's')).toEqual({ type: 'cycle_ring', delta: -1 });
    expect(mapKeyToAction('playing', 'Tab', true)).toEqual({ type: 'cycle_ring', delta: -1 });
    expect(mapKeyToAction('playing', '2')).toEqual({ type: 'select_ring_index', index: 1 });

    expect(mapKeyToAction('playing', 'f')).toEqual({ type: 'toggle_inverter' });
    expect(mapKeyToAction('playing', 'g')).toEqual({ type: 'toggle_gate' });
    expect(mapKeyToAction('playing', 'c')).toEqual({ type: 'toggle_clutch' });
    expect(mapKeyToAction('playing', ' ')).toEqual({ type: 'step_tick' });
    expect(mapKeyToAction('playing', 'z')).toEqual({ type: 'undo' });
    expect(mapKeyToAction('playing', 'Escape')).toEqual({ type: 'pause' });
  });

  it('handles paused, victory, game_over, and help overlay shortcuts cleanly', () => {
    expect(mapKeyToAction('paused', 'Escape')).toEqual({ type: 'resume' });
    expect(mapKeyToAction('victory', 'Enter')).toEqual({ type: 'next_level' });
    expect(mapKeyToAction('victory', 'r')).toEqual({ type: 'retry_level' });
    expect(mapKeyToAction('game_over', ' ')).toEqual({ type: 'retry_level' });

    // Help overlay captures non-help keys safely
    expect(mapKeyToAction('playing', 'f', false, true)).toBeNull();
    expect(mapKeyToAction('playing', 'Escape', false, true)).toEqual({ type: 'close_help' });
    expect(mapKeyToAction('playing', '?', false, false)).toEqual({ type: 'toggle_help' });
    expect(mapKeyToAction('playing', 'm')).toEqual({ type: 'toggle_mute' });
  });
});
