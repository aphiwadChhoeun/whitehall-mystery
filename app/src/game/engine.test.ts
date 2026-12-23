import { describe, expect, it } from 'vitest';
import { MAP, QUADRANTS, walkDistances } from './map';
import {
  applyAction, currentRound, fugitivePosition, legalMoves, newGame, RuleError, validDropSiteSet,
  type Action, type GameState,
} from './engine';

const openIn = (q: string) => [...MAP.locations.values()].filter((l) => l.type === 'open' && l.quadrant === q).map((l) => l.num);
const run = (s: GameState, ...actions: Action[]) => actions.reduce((acc, a) => applyAction(acc, a), s);

/** Drop sites: one per quadrant, chosen so that `start` is the first. */
function setup(sites = QUADRANTS.map((q) => openIn(q)[0]), start = sites[0], inspectors = MAP.musterPoints.slice(0, 3)) {
  return run(newGame(),
    { type: 'chooseDropSites', sites },
    { type: 'placeInspectors', crossings: inspectors },
    { type: 'chooseStart', site: start });
}
/** All three Inspectors stay put and pass. */
const passInspectors = (s: GameState) => {
  for (let i = 0; i < 3; i++) s = applyAction(s, { type: 'inspectorMove', to: s.inspectors[s.active] });
  for (let i = 0; i < 3 && s.phase === 'inspectorAct'; i++) s = applyAction(s, { type: 'endAction' });
  return s;
};

describe('map data', () => {
  it('has 189 locations, 6 muster points and a connected walk graph', () => {
    expect(MAP.locations.size).toBe(189);
    expect(MAP.musterPoints).toHaveLength(6);
    expect(walkDistances(MAP, 1).size).toBe(189);
  });
});

describe('setup', () => {
  it('validates drop sites', () => {
    const good = QUADRANTS.map((q) => openIn(q)[0]);
    expect(validDropSiteSet(good)).toBeNull();
    expect(validDropSiteSet([good[0], openIn('NW')[1], good[2], good[3]])).toMatch(/each quadrant/);
    const guarded = [...MAP.locations.values()].find((l) => l.type === 'guarded')!.num;
    expect(validDropSiteSet([guarded, ...good.slice(1)])).toMatch(/not an Open/);
  });

  it('reveals the start and begins round 1 on the Fugitive turn', () => {
    const s = setup();
    expect(s.phase).toBe('fugitive');
    expect(s.round).toBe(1);
    expect(s.revealed).toEqual([s.dropSites[0]]);
    expect(fugitivePosition(s)).toBe(s.dropSites[0]);
  });

  it('rejects inspectors off muster points or stacked', () => {
    const s = run(newGame(), { type: 'chooseDropSites', sites: QUADRANTS.map((q) => openIn(q)[0]) });
    const notMuster = MAP.crossings.find((c) => !c.muster)!.id;
    expect(() => applyAction(s, { type: 'placeInspectors', crossings: [notMuster, MAP.musterPoints[0], MAP.musterPoints[1]] })).toThrow(RuleError);
    expect(() => applyAction(s, { type: 'placeInspectors', crossings: [MAP.musterPoints[0], MAP.musterPoints[0], MAP.musterPoints[1]] })).toThrow(RuleError);
  });
});

describe('fugitive movement', () => {
  it('cannot walk through a crossing occupied by an Inspector, but a Cab can', () => {
    let s = setup();
    const pos = fugitivePosition(s);
    const { to, via } = MAP.walk.get(pos)![0];
    s = { ...s, inspectors: [via, ...s.inspectors.slice(1).filter((c) => c !== via)] };
    const walks = legalMoves(s).filter((m) => m.kind === 'walk').map((m) => m.to);
    const otherRoute = MAP.walk.get(pos)!.some((w) => w.to === to && w.via !== via);
    expect(otherRoute).toBe(false); // one crossing per pair of locations on this map
    expect(walks).not.toContain(to);
    expect(() => applyAction(s, { type: 'fugitiveMove', move: { kind: 'walk', to } })).toThrow(RuleError);
    const cab = legalMoves(s).find((m) => m.kind === 'cab' && m.to[0] === to);
    if (cab) expect(applyAction(s, { type: 'fugitiveMove', move: cab }).path.slice(-2)).toEqual(cab.to);
  });

  it('special moves cost 2 and are used up', () => {
    let s = setup();
    const cab = legalMoves(s).find((m) => m.kind === 'cab')!;
    s = applyAction(s, { type: 'fugitiveMove', move: cab });
    expect(currentRound(s).movesUsed).toBe(2);
    expect(s.specialsLeft.cab).toBe(1);
    expect(currentRound(s).moves[0]).toMatchObject({ kind: 'cab', cost: 2, fromMove: 0 });
  });

  it('a special move may not enter an unrevealed drop site', () => {
    const s = setup();
    const unrevealed = new Set(s.dropSites.slice(1));
    for (const m of legalMoves(s)) {
      if (m.kind === 'walk') continue;
      const targets = m.kind === 'cab' ? m.to : [m.to];
      for (const t of targets) expect(unrevealed.has(t)).toBe(false);
    }
  });

  it('loses when out of moves', () => {
    let s = setup();
    s = { ...s, rounds: [{ ...currentRound(s), movesUsed: 15 }] };
    // trigger the start-of-turn check through a full Inspector turn
    s = { ...s, phase: 'inspectorAct', active: 2 };
    s = applyAction(s, { type: 'endAction' });
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('inspectors');
    expect(s.winReason).toMatch(/ran out of moves/);
  });
});

describe('inspector actions', () => {
  function afterOneMove() {
    let s = setup();
    const m = legalMoves(s).find((x) => x.kind === 'walk')!;
    s = applyAction(s, { type: 'fugitiveMove', move: m });
    for (let i = 0; i < 3; i++) s = applyAction(s, { type: 'inspectorMove', to: s.inspectors[s.active] });
    return s;
  }

  it('Inspectors move at most two crossings and never onto each other', () => {
    let s = setup();
    s = applyAction(s, { type: 'fugitiveMove', move: legalMoves(s).find((x) => x.kind === 'walk')! });
    expect(() => applyAction(s, { type: 'inspectorMove', to: s.inspectors[1] })).toThrow(RuleError);
    const far = MAP.crossings.find((c) => walkDistancesCross(s.inspectors[0], c.id) > 2)!;
    expect(() => applyAction(s, { type: 'inspectorMove', to: far.id })).toThrow(RuleError);
  });

  it('search finds a trace on the path (including the start) and ends the action', () => {
    let s = afterOneMove();
    const start = s.path[0];
    // teleport Hollins next to the start for the test
    const c = MAP.crossingsAt.get(start)!.find((x) => !s.inspectors.slice(1).includes(x))!;
    s = { ...s, inspectors: [c, ...s.inspectors.slice(1)] };
    s = applyAction(s, { type: 'search', loc: start });
    expect(currentRound(s).traces).toContain(start);
    expect(s.active).toBe(1);
  });

  it('a negative search continues until every location has been named', () => {
    let s = afterOneMove();
    const path = new Set(s.path);
    const c = MAP.crossings.find((x) => x.range.every((l) => !path.has(l)) && !s.inspectors.slice(1).includes(x.id))!;
    s = { ...s, inspectors: [c.id, ...s.inspectors.slice(1)] };
    for (const [k, loc] of c.range.entries()) {
      s = applyAction(s, { type: 'search', loc });
      expect(s.active).toBe(k === c.range.length - 1 ? 1 : 0);
    }
    expect(currentRound(s).searches.filter((x) => !x.found)).toHaveLength(c.range.length);
  });

  it('arrest on the current position wins for the Inspectors', () => {
    let s = afterOneMove();
    const pos = fugitivePosition(s);
    const c = MAP.crossingsAt.get(pos)!.find((x) => !s.inspectors.slice(1).includes(x))!;
    s = { ...s, inspectors: [c, ...s.inspectors.slice(1)] };
    s = applyAction(s, { type: 'arrest', loc: pos });
    expect(s.winner).toBe('inspectors');
  });

  it('cannot arrest in the middle of a search', () => {
    let s = afterOneMove();
    const path = new Set(s.path);
    const c = MAP.crossings.find((x) => x.range.length >= 2 && x.range.every((l) => !path.has(l)) && !s.inspectors.slice(1).includes(x.id))!;
    s = { ...s, inspectors: [c.id, ...s.inspectors.slice(1)] };
    s = applyAction(s, { type: 'search', loc: c.range[0] });
    expect(() => applyAction(s, { type: 'arrest', loc: c.range[1] })).toThrow(/already searching/);
  });
});

describe('rounds', () => {
  it('reaching a drop site ends the round after the Inspectors act', () => {
    // pick two drop sites one step apart
    let pair: [number, number] | null = null;
    for (const a of openIn('NW')) for (const b of MAP.locations.get(a)!.neighbours) {
      const lb = MAP.locations.get(b)!;
      if (!pair && lb.type === 'open' && lb.quadrant !== 'NW') pair = [a, b];
    }
    expect(pair).not.toBeNull();
    const [a, b] = pair!;
    const qb = MAP.locations.get(b)!.quadrant;
    const sites = QUADRANTS.map((q) => (q === 'NW' ? a : q === qb ? b : openIn(q)[0]));
    const muster = MAP.musterPoints.filter((m) => !MAP.crossingsAt.get(a)!.includes(m)).slice(0, 3);
    let s = setup(sites, a, muster);
    s = applyAction(s, { type: 'fugitiveMove', move: { kind: 'walk', to: b } });
    expect(s.pendingReveal).toBe(b);
    expect(s.revealed).toHaveLength(1);
    s = passInspectors(s);
    expect(s.revealed).toEqual([a, b]);
    expect(s.round).toBe(2);
    expect(currentRound(s)).toMatchObject({ start: b, movesUsed: 0, traces: [] });
    expect(s.path).toEqual([b]);
  });

  it('the fourth parcel wins for the Fugitive', () => {
    let s = setup();
    const last = s.dropSites[3];
    s = { ...s, revealed: s.dropSites.slice(0, 3), pendingReveal: last, phase: 'inspectorAct', active: 2 };
    s = applyAction(s, { type: 'endAction' });
    expect(s.winner).toBe('fugitive');
  });
});

function walkDistancesCross(from: number, to: number): number {
  const d = new Map([[from, 0]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) for (const v of MAP.inspectorAdj[q[h]]) if (!d.has(v)) { d.set(v, d.get(q[h])! + 1); q.push(v); }
  return d.get(to) ?? Infinity;
}
