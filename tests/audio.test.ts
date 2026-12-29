import { describe, expect, it } from 'vitest';
import { ClockworkAudio, LYDIAN_SCALE_HZ } from '../src/audio/synth';

describe('ClockworkAudio Synthesizer (headless safety & state)', () => {
  it('toggles mute and music state cleanly without throwing in Node/headless environments', () => {
    const audio = new ClockworkAudio();
    expect(audio.isMuted()).toBe(false);
    expect(audio.isMusicPlaying()).toBe(false);

    audio.unlock();
    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    audio.setMuted(false);
    expect(audio.isMuted()).toBe(false);

    audio.setMusicEnabled(false);
    expect(audio.isMusicPlaying()).toBe(false);
    audio.setMusicEnabled(true);
  });

  it('safely handles all mechanical, electrical, collision, victory, and game-over cues', () => {
    const audio = new ClockworkAudio();
    expect(LYDIAN_SCALE_HZ.length).toBeGreaterThanOrEqual(7);

    expect(() => {
      audio.playDetentClick(1.1);
      audio.playClutch(true);
      audio.playClutch(false);
      audio.playJam();
      audio.playCommutator(true);
      audio.playCurrentPulse(0.8);
      audio.playShort();
      audio.playCollision('contact');
      audio.playCollision('warn');
      audio.playCollision('impact');
      audio.playTick(2, 3);
      audio.playVictory();
      audio.playGameOver();
      audio.dispose();
    }).not.toThrow();
  });
});
