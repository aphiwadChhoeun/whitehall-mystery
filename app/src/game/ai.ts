// AI players. Each returns the next Action for its side given the current state.
// The Inspector AI reads only public information (via trackFugitive); the Fugitive AI may read everything.
import { MAP, QUADRANTS, walkDistances, type GameMap } from './map';
import {
  applyAction, currentRound, fugitivePosition, inspectorRange, inspectorReachFor, legalMoves, movesLeft,
  unrevealedSites, type Action, type FugitiveMove, type GameState,
} from './engine';
import { trackFugitive, type Belief } from './tracker';

export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(xs: T[], rng: Rng): T => xs[Math.floor(rng() * xs.length)];

// ---------- shared precomputation ----------
const distCache = new Map<number, Map<number, number>>();
export function dist(a: number, b: number, map: GameMap = MAP): number {
  if (!distCache.has(a)) distCache.set(a, walkDistances(map, a));
  return distCache.get(a)!.get(b) ?? Infinity;
}
let crossDist: number[][] | null = null;
function crossingDistances(map: GameMap): number[][] {
  if (crossDist) return crossDist;
  crossDist = map.crossings.map((c) => {
    const d = new Array(map.crossings.length).fill(Infinity);
    d[c.id] = 0;
    const q = [c.id];
    for (let h = 0; h < q.length; h++) for (const v of map.inspectorAdj[q[h]]) if (d[v] === Infinity) { d[v] = d[q[h]] + 1; q.push(v); }
    return d;
  });
  return crossDist;
}
/** Inspector steps from crossing c until location l is in range. */
function stepsToCover(c: number, l: number, map: GameMap): number {
  const d = crossingDistances(map)[c];
  let best = Infinity;
  for (const x of map.crossingsAt.get(l)!) best = Math.min(best, d[x]);
  return best;
}

// =====================================================================
// Fugitive AI
// =====================================================================

/** Shortest worst-leg over all orders that visit `sites` starting at `from`. */
function bestTour(from: number, sites: number[]): { maxLeg: number; order: number[] } {
  if (sites.length === 0) return { maxLeg: 0, order: [] };
  let best = { maxLeg: Infinity, order: [] as number[] };
  for (const s of sites) {
    const rest = bestTour(s, sites.filter((x) => x !== s));
    const leg = Math.max(dist(from, s), rest.maxLeg);
    if (leg < best.maxLeg) best = { maxLeg: leg, order: [s, ...rest.order] };
  }
  return best;
}

function chooseDropSites(map: GameMap, rng: Rng): number[] {
  const byQuad = QUADRANTS.map((q) => [...map.locations.values()].filter((l) => l.type === 'open' && l.quadrant === q).map((l) => l.num));
  let best: { sites: number[]; score: number } | null = null;
  for (let i = 0; i < 300; i++) {
    const sites = byQuad.map((xs) => pick(xs, rng));
    let tour = Infinity;
    for (const s of sites) tour = Math.min(tour, bestTour(s, sites.filter((x) => x !== s)).maxLeg);
    // want every leg comfortably inside 15 moves but not trivially short
    const score = tour <= 10 ? tour + rng() : -tour;
    if (!best || score > best.score) best = { sites, score };
  }
  return best!.sites;
}

/** Can Inspector at crossing c, moving up to 2 crossings, cover location l? */
const canThreaten = (c: number, l: number, map: GameMap) => stepsToCover(c, l, map) <= 2;

export function fugitiveAI(s: GameState, rng: Rng, map: GameMap = MAP): Action {
  if (s.phase === 'setupDrops') return { type: 'chooseDropSites', sites: chooseDropSites(map, rng) };
  if (s.phase === 'setupStart') {
    let best = s.dropSites[0], bestLeg = Infinity;
    for (const d of s.dropSites) {
      const t = bestTour(d, s.dropSites.filter((x) => x !== d)).maxLeg
        + Math.min(...s.inspectors.map((c) => stepsToCover(c, d, map))) * -0.2;
      if (t < bestLeg) { bestLeg = t; best = d; }
    }
    return { type: 'chooseStart', site: best };
  }
  if (s.phase !== 'fugitive') throw new Error('Fugitive AI called out of turn');

  const pos = fugitivePosition(s);
  const remaining = unrevealedSites(s);
  const target = bestTour(pos, remaining).order[0];
  const left = movesLeft(s, map);
  const moves = legalMoves(s, map);

  let best: { m: FugitiveMove; score: number } | null = null;
  for (const m of moves) {
    const end = m.kind === 'cab' ? m.to[1] : m.to;
    const cost = m.kind === 'walk' ? 1 : 2;
    const after = applyAction(s, { type: 'fugitiveMove', move: m }, map);
    const belief = trackFugitive(currentRound(after), map);
    const known = belief.position.get(end) ?? 0;
    const threats = s.inspectors.filter((c) => canThreaten(c, end, map)).length;
    const risk = threats === 0 ? 0 : Math.min(1, known * threats * 1.5) + 0.06 * threats;
    const dT = end === target ? 0 : dist(end, target, map);
    const slack = left - cost - dT;
    let score = -risk * 12;
    if (slack < 0) score -= 100 + -slack * 10;
    else score -= dT * 0.6 - Math.min(slack, 4) * 0.15;
    if (end === target && m.kind === 'walk') score += 3;
    if (m.kind !== 'walk') score -= 1.2; // specials are precious
    score -= Math.max(0, 3 - map.locations.get(end)!.neighbours.length) * 0.4; // avoid dead ends
    score += rng() * 0.5;
    if (!best || score > best.score) best = { m, score };
  }
  return { type: 'fugitiveMove', move: best!.m };
}

// =====================================================================
// Inspector AI (public information only)
// =====================================================================

export function inspectorAI(s: GameState, rng: Rng, map: GameMap = MAP): Action {
  if (s.phase === 'setupInspectors') {
    const ms = [...map.musterPoints];
    const chosen: number[] = [];
    while (chosen.length < 3) chosen.push(ms.splice(Math.floor(rng() * ms.length), 1)[0]);
    return { type: 'placeInspectors', crossings: chosen };
  }
  const belief = trackFugitive(currentRound(s), map);
  if (s.phase === 'inspectorMove') return { type: 'inspectorMove', to: chooseInspectorMove(s, belief, rng, map) };
  if (s.phase === 'inspectorAct') return chooseInspectorAct(s, belief, map);
  throw new Error('Inspector AI called out of turn');
}

function chooseInspectorMove(s: GameState, b: Belief, rng: Rng, map: GameMap): number {
  const i = s.active;
  // ranges already claimed by Inspectors who moved before this one
  const claimed = new Set<number>();
  for (let k = 0; k < i; k++) for (const l of map.crossings[s.inspectors[k]].range) claimed.add(l);
  const maxVisit = Math.max(1e-9, ...b.visited.values());
  let best = s.inspectors[i], bestScore = -Infinity;
  for (const c of inspectorReachFor(s, i, map)) {
    const range = map.crossings[c].range;
    let cover = 0, search = 0;
    for (const l of range) {
      if (!claimed.has(l)) cover += b.position.get(l) ?? 0;
      search += (b.visited.get(l) ?? 0) / maxVisit;
    }
    // expected distance to the Fugitive (spreads Inspectors toward the belief mass)
    let expDist = 0;
    for (const [l, p] of b.position) expDist += p * stepsToCover(c, l, map);
    // don't pile up: distance from other Inspectors' (already decided) positions
    const crowd = s.inspectors.filter((_, k) => k !== i).filter((o) => crossingDistances(map)[c][o] <= 1).length;
    const score = cover * 6 + search * 0.25 - expDist * 0.35 - crowd * 0.5 + rng() * 0.05;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function chooseInspectorAct(s: GameState, b: Belief, map: GameMap): Action {
  const i = s.active;
  const range = inspectorRange(s, i, map);
  const round = currentRound(s);
  if (!s.searching) {
    let top = -1, pTop = 0;
    for (const l of range) { const p = b.position.get(l) ?? 0; if (p > pTop) { pTop = p; top = l; } }
    const share = b.size > 0 ? pTop : 0;
    if (top >= 0 && (share >= 0.4 || (b.size <= 3 && share >= 0.3))) return { type: 'arrest', loc: top };
  }
  // search: most-likely-visited first; skip known traces and locations already named this action
  const clearNow = new Set(round.searches.filter((x) => !x.found && x.step === round.moves.length).map((x) => x.loc));
  const candidates = range
    .filter((l) => !round.traces.includes(l) && !(s.searching ?? []).includes(l) && !clearNow.has(l))
    .sort((a, b2) => (b.visited.get(b2) ?? 0) - (b.visited.get(a) ?? 0));
  if (candidates.length === 0) return { type: 'endAction' };
  return { type: 'search', loc: candidates[0] };
}

/** Convenience for tests and the UI: the AI action for whichever side is to play. */
export function aiAction(s: GameState, side: 'fugitive' | 'inspectors', rng: Rng, map: GameMap = MAP): Action {
  return side === 'fugitive' ? fugitiveAI(s, rng, map) : inspectorAI(s, rng, map);
}


/** Locations an Inspector could move next to (0–2 crossings) and then search or arrest. */
export function threatenedLocations(inspectors: number[], map: GameMap = MAP): Set<number> {
  const out = new Set<number>();
  for (const l of map.locations.keys()) if (inspectors.some((c) => canThreaten(c, l, map))) out.add(l);
  return out;
}
