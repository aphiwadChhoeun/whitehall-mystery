// Deduction from PUBLIC information only: where could the Fugitive be right now?
// Used by the Inspector AI and by the optional "Assist" heatmap.
//
// Exact over the public record of the current round:
//   - the round's start, the kind of each Fugitive action, and where Inspectors stood when he moved
//   - negative searches ("not visited up to step k"), traces ("visited at some step <= k"),
//     failed arrests ("not at L after step k").
// States are (location, which-traces-explained bitmask) weighted by the number of consistent paths,
// so the result is a distribution over current positions (uniform over consistent paths).
import { MAP, type GameMap } from './map';
import type { RoundLog } from './engine';

export interface Belief {
  /** current-position probabilities (sum to 1); empty only if the record is inconsistent */
  position: Map<number, number>;
  /** rough "was visited this round" score per location, for ordering searches */
  visited: Map<number, number>;
  /** number of distinct consistent locations */
  size: number;
}

const MAX_TRACE_BITS = 8;

export function trackFugitive(round: RoundLog, map: GameMap = MAP): Belief {
  // negative info: loc -> latest step at which it was known unvisited
  const clearUntil = new Map<number, number>();
  for (const s of round.searches) if (!s.found) clearUntil.set(s.loc, Math.max(clearUntil.get(s.loc) ?? -1, s.step));
  // positive info: trace loc -> earliest step at which it was found
  const foundAt = new Map<number, number>();
  for (const s of round.searches) if (s.found) foundAt.set(s.loc, Math.min(foundAt.get(s.loc) ?? Infinity, s.step));
  const traces = [...foundAt.keys()].slice(-MAX_TRACE_BITS);
  const bit = new Map(traces.map((t, i) => [t, 1 << i]));
  const fullMask = (1 << traces.length) - 1;
  const arrestsAt = new Map<number, Set<number>>();
  for (const a of round.arrests) {
    if (!arrestsAt.has(a.step)) arrestsAt.set(a.step, new Set());
    arrestsAt.get(a.step)!.add(a.loc);
  }

  // entering `loc` at action `step`: returns the new mask, or -1 if it contradicts a negative search
  const visit = (loc: number, step: number, mask: number): number => {
    const c = clearUntil.get(loc);
    if (c !== undefined && c >= step) return -1;
    const b = bit.get(loc);
    return b !== undefined && step <= foundAt.get(loc)! ? mask | b : mask;
  };

  type States = Map<number, number>; // key = loc * 512 + mask -> path count
  const K = (loc: number, mask: number) => loc * 512 + mask;
  let states: States = new Map();
  const m0 = visit(round.start, 0, 0);
  if (m0 >= 0) states.set(K(round.start, m0), 1);
  const visitedScore = new Map<number, number>([[round.start, 1]]);

  const add = (into: States, loc: number, mask: number, w: number) => into.set(K(loc, mask), (into.get(K(loc, mask)) ?? 0) + w);

  round.moves.forEach((mv, idx) => {
    const step = idx + 1;
    const blocked = new Set(mv.blocked);
    const next: States = new Map();
    for (const [key, w] of states) {
      const loc = Math.floor(key / 512), mask = key % 512;
      if (mv.kind === 'walk') {
        const seen = new Set<number>();
        for (const { to, via } of map.walk.get(loc)!) {
          if (blocked.has(via) || seen.has(to)) continue;
          seen.add(to);
          const m = visit(to, step, mask);
          if (m >= 0) add(next, to, m, w);
        }
      } else if (mv.kind === 'cab') {
        for (const a of map.locations.get(loc)!.neighbours) {
          const ma = visit(a, step, mask);
          if (ma < 0) continue;
          for (const b of map.locations.get(a)!.neighbours) {
            if (b === loc || b === a) continue;
            const mb = visit(b, step, ma);
            if (mb >= 0) add(next, b, mb, w);
          }
        }
      } else {
        const dests = (mv.kind === 'cut' ? map.cutThrough : map.skiff).get(loc) ?? [];
        for (const to of dests) {
          const m = visit(to, step, mask);
          if (m >= 0) add(next, to, m, w);
        }
      }
    }
    const raided = arrestsAt.get(step);
    if (raided) for (const key of [...next.keys()]) if (raided.has(Math.floor(key / 512))) next.delete(key);
    // normalise to keep numbers small
    let total = 0;
    for (const w of next.values()) total += w;
    if (total > 0) for (const [k, w] of next) next.set(k, w / total);
    states = next;
    for (const [key, w] of states) {
      const loc = Math.floor(key / 512);
      visitedScore.set(loc, (visitedScore.get(loc) ?? 0) + w);
    }
  });

  const position = new Map<number, number>();
  let total = 0;
  for (const [key, w] of states) {
    if (key % 512 !== fullMask) continue;
    const loc = Math.floor(key / 512);
    position.set(loc, (position.get(loc) ?? 0) + w);
    total += w;
  }
  if (total > 0) for (const [l, w] of position) position.set(l, w / total);
  return { position, visited: visitedScore, size: position.size };
}
