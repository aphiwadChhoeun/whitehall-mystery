import { describe, expect, it } from 'vitest';
import { aiAction, makeRng } from './ai';
import { applyAction, currentRound, fugitivePosition, newGame, turnSide, type GameState } from './engine';
import { trackFugitive } from './tracker';

function playOut(seed: number, checkTracker = false): GameState {
  const rng = makeRng(seed);
  let s = newGame();
  for (let n = 0; n < 2000 && s.phase !== 'over'; n++) {
    s = applyAction(s, aiAction(s, turnSide(s)!, rng));
    if (checkTracker && s.phase !== 'over' && s.round > 0 && s.phase !== 'setupStart') {
      // soundness: the true position must always be possible given public info
      const b = trackFugitive(currentRound(s));
      expect(b.position.get(fugitivePosition(s)) ?? 0).toBeGreaterThan(0);
    }
  }
  return s;
}

describe('AI vs AI', () => {
  it('games always finish legally and the tracker never loses the Fugitive', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = playOut(seed, true);
      expect(s.phase).toBe('over');
      expect(s.winner).not.toBeNull();
    }
  });

  it('both sides can win', () => {
    const results = { fugitive: 0, inspectors: 0 };
    for (let seed = 100; seed < 140; seed++) results[playOut(seed).winner!]++;
    console.log('AI vs AI over 40 games:', results);
    expect(results.fugitive).toBeGreaterThan(0);
    expect(results.inspectors).toBeGreaterThan(0);
  });
});
