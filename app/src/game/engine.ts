// Fogbound rules engine (GDD §4). Pure functions: applyAction(state, action) returns a new state
// or throws RuleError. The state holds both secret (Fugitive) and public information; the UI and
// the Inspector AI must only read what `publicView` rules allow (see tracker.ts).
import { MAP, QUADRANTS, type GameMap } from './map';

export type Side = 'fugitive' | 'inspectors';
export type SpecialKind = 'cab' | 'cut' | 'skiff';
export type MoveKind = 'walk' | SpecialKind;
export const SPECIAL_NAMES: Record<SpecialKind, string> = { cab: 'Cab', cut: 'Cut-through', skiff: 'Skiff' };
export const INSPECTORS = [
  { name: 'Hollins', title: 'Inspector', color: '#F2A93B', shape: 'circle' },
  { name: 'Penhallow', title: 'Constable', color: '#4E8FD1', shape: 'square' },
  { name: 'Varnum', title: 'Dr.', color: '#9A7BC2', shape: 'diamond' },
] as const;

export type FugitiveMove =
  | { kind: 'walk'; to: number }
  | { kind: 'cab'; to: [number, number] }
  | { kind: 'cut'; to: number }
  | { kind: 'skiff'; to: number };

/** Public record of one Fugitive action, as the Inspectors see it. */
export interface MoveRecord {
  kind: MoveKind;
  cost: number;
  fromMove: number; // move-track position before the action
  blocked: number[]; // crossings occupied by Inspectors when the Fugitive moved
}
export interface SearchRecord { loc: number; step: number; found: boolean; inspector: number }
export interface ArrestRecord { loc: number; step: number; inspector: number }

export interface RoundLog {
  start: number;
  moves: MoveRecord[];
  movesUsed: number;
  traces: number[];
  searches: SearchRecord[];
  arrests: ArrestRecord[];
}

export type Phase = 'setupDrops' | 'setupInspectors' | 'setupStart' | 'fugitive' | 'inspectorMove' | 'inspectorAct' | 'over';

export interface GameState {
  phase: Phase;
  round: number; // 1-based index into rounds
  // ---- secret (Fugitive only) ----
  dropSites: number[];
  path: number[]; // this round, path[0] = round's starting Drop Site
  pastPaths: number[][];
  pendingReveal: number | null;
  // ---- public ----
  inspectors: number[]; // crossing id per Inspector (priority order)
  active: number; // Inspector index during inspector phases
  searching: number[] | null; // locations already named in the active Inspector's ongoing Search
  revealed: number[];
  specialsLeft: Record<SpecialKind, number>;
  rounds: RoundLog[];
  winner: Side | null;
  winReason: string;
  log: string[];
}

export type Action =
  | { type: 'chooseDropSites'; sites: number[] }
  | { type: 'placeInspectors'; crossings: number[] }
  | { type: 'chooseStart'; site: number }
  | { type: 'fugitiveMove'; move: FugitiveMove }
  | { type: 'inspectorMove'; to: number }
  | { type: 'search'; loc: number }
  | { type: 'arrest'; loc: number }
  | { type: 'endAction' };

export class RuleError extends Error {}
const fail = (msg: string): never => { throw new RuleError(msg); };

export const TOTAL_DROP_SITES = 4;

export function newGame(): GameState {
  return {
    phase: 'setupDrops', round: 0, dropSites: [], path: [], pastPaths: [], pendingReveal: null,
    inspectors: [], active: 0, searching: null, revealed: [], specialsLeft: { cab: 2, cut: 2, skiff: 2 },
    rounds: [], winner: null, winReason: '', log: [],
  };
}

export const currentRound = (s: GameState): RoundLog => s.rounds[s.round - 1];
export const fugitivePosition = (s: GameState): number => s.path[s.path.length - 1];
export const movesLeft = (s: GameState, map: GameMap = MAP): number => map.maxMoves - currentRound(s).movesUsed;
export const unrevealedSites = (s: GameState): number[] => s.dropSites.filter((d) => !s.revealed.includes(d));
export const turnSide = (s: GameState): Side | null =>
  s.phase === 'setupDrops' || s.phase === 'setupStart' || s.phase === 'fugitive' ? 'fugitive'
    : s.phase === 'setupInspectors' || s.phase === 'inspectorMove' || s.phase === 'inspectorAct' ? 'inspectors' : null;

export function validDropSiteSet(sites: number[], map: GameMap = MAP): string | null {
  if (sites.length !== TOTAL_DROP_SITES || new Set(sites).size !== TOTAL_DROP_SITES) return 'Choose 4 different locations.';
  for (const s of sites) {
    const l = map.locations.get(s);
    if (!l) return `No location ${s}.`;
    if (l.type !== 'open') return `${s} is not an Open location.`;
  }
  const quads = new Set(sites.map((s) => map.locations.get(s)!.quadrant));
  if (QUADRANTS.some((q) => !quads.has(q))) return 'Choose exactly one Drop Site in each quadrant.';
  return null;
}

/** Every legal Fugitive action this turn. */
export function legalMoves(s: GameState, map: GameMap = MAP): FugitiveMove[] {
  if (s.phase !== 'fugitive') return [];
  const pos = fugitivePosition(s);
  const left = movesLeft(s, map);
  const occupied = new Set(s.inspectors);
  const forbiddenSpecial = new Set(unrevealedSites(s));
  const out: FugitiveMove[] = [];
  if (left >= 1) {
    const seen = new Set<number>();
    for (const { to, via } of map.walk.get(pos)!) if (!occupied.has(via) && !seen.has(to)) { seen.add(to); out.push({ kind: 'walk', to }); }
  }
  if (left >= 2) {
    if (s.specialsLeft.cab > 0) {
      const seen = new Set<string>();
      for (const a of map.locations.get(pos)!.neighbours) {
        if (forbiddenSpecial.has(a)) continue;
        for (const b of map.locations.get(a)!.neighbours) {
          if (b === pos || b === a || forbiddenSpecial.has(b) || seen.has(`${a}-${b}`)) continue;
          seen.add(`${a}-${b}`);
          out.push({ kind: 'cab', to: [a, b] });
        }
      }
    }
    if (s.specialsLeft.cut > 0) for (const to of map.cutThrough.get(pos) ?? []) if (!forbiddenSpecial.has(to)) out.push({ kind: 'cut', to });
    if (s.specialsLeft.skiff > 0) for (const to of map.skiff.get(pos) ?? []) if (!forbiddenSpecial.has(to)) out.push({ kind: 'skiff', to });
  }
  return out;
}

const sameMove = (a: FugitiveMove, b: FugitiveMove) =>
  a.kind === b.kind && (a.kind === 'cab' ? a.to[0] === (b.to as number[])[0] && a.to[1] === (b.to as number[])[1] : a.to === b.to);

/** Locations the active Inspector may Search or Arrest. */
export const inspectorRange = (s: GameState, i: number, map: GameMap = MAP): number[] => map.crossings[s.inspectors[i]].range;

function clone(s: GameState): GameState {
  return {
    ...s,
    dropSites: [...s.dropSites], path: [...s.path], pastPaths: s.pastPaths.map((p) => [...p]),
    inspectors: [...s.inspectors], searching: s.searching ? [...s.searching] : null, revealed: [...s.revealed],
    specialsLeft: { ...s.specialsLeft },
    rounds: s.rounds.map((r) => ({ ...r, moves: [...r.moves], traces: [...r.traces], searches: [...r.searches], arrests: [...r.arrests] })),
    log: [...s.log],
  };
}

function startFugitiveTurn(s: GameState, map: GameMap) {
  s.phase = 'fugitive';
  if (legalMoves(s, map).length === 0) {
    s.phase = 'over';
    s.winner = 'inspectors';
    s.winReason = movesLeft(s, map) <= 0
      ? `The Fugitive ran out of moves before reaching the next Drop Site.`
      : `The Fugitive was trapped at ${fugitivePosition(s)} with no legal move.`;
    s.log.push(s.winReason);
  }
}

function finishInspectorAction(s: GameState, map: GameMap) {
  s.searching = null;
  s.active += 1;
  if (s.active < s.inspectors.length) return;
  // end of turn
  if (s.pendingReveal !== null) {
    const site = s.pendingReveal;
    s.pendingReveal = null;
    s.revealed.push(site);
    s.log.push(`A parcel is found at ${site}! (${s.revealed.length} of ${TOTAL_DROP_SITES})`);
    if (s.revealed.length === TOTAL_DROP_SITES) {
      s.phase = 'over';
      s.winner = 'fugitive';
      s.winReason = 'The Fugitive placed the last parcel and vanished into the fog.';
      s.log.push(s.winReason);
      return;
    }
    s.pastPaths.push(s.path);
    s.path = [site];
    s.round += 1;
    s.rounds.push({ start: site, moves: [], movesUsed: 0, traces: [], searches: [], arrests: [] });
    s.log.push(`Round ${s.round} begins. Traces are cleared.`);
  }
  startFugitiveTurn(s, map);
}

export function applyAction(state: GameState, action: Action, map: GameMap = MAP): GameState {
  if (state.phase === 'over') fail('The game is over.');
  const s = clone(state);
  switch (action.type) {
    case 'chooseDropSites': {
      if (s.phase !== 'setupDrops') fail('Not choosing Drop Sites now.');
      const err = validDropSiteSet(action.sites, map);
      if (err) fail(err);
      s.dropSites = [...action.sites];
      s.phase = 'setupInspectors';
      s.log.push('The Fugitive has chosen four Drop Sites in secret.');
      return s;
    }
    case 'placeInspectors': {
      if (s.phase !== 'setupInspectors') fail('Not placing Inspectors now.');
      const c = action.crossings;
      if (c.length !== INSPECTORS.length || new Set(c).size !== c.length) fail('Place each Inspector on a different Muster Point.');
      if (c.some((x) => !map.musterPoints.includes(x))) fail('Inspectors start on Muster Points.');
      s.inspectors = [...c];
      s.phase = 'setupStart';
      s.log.push('The Inspectors take up their posts.');
      return s;
    }
    case 'chooseStart': {
      if (s.phase !== 'setupStart') fail('Not choosing the start now.');
      if (!s.dropSites.includes(action.site)) fail('Start on one of your Drop Sites.');
      s.revealed = [action.site];
      s.path = [action.site];
      s.round = 1;
      s.rounds = [{ start: action.site, moves: [], movesUsed: 0, traces: [], searches: [], arrests: [] }];
      s.log.push(`The first parcel is found at ${action.site}. The hunt begins.`);
      startFugitiveTurn(s, map);
      return s;
    }
    case 'fugitiveMove': {
      if (s.phase !== 'fugitive') fail('It is not the Fugitive’s turn.');
      const m = action.move;
      if (!legalMoves(state, map).some((x) => sameMove(x, m))) fail('That move is not legal.');
      const r = currentRound(s);
      const cost = m.kind === 'walk' ? 1 : 2;
      r.moves.push({ kind: m.kind, cost, fromMove: r.movesUsed, blocked: [...s.inspectors] });
      r.movesUsed += cost;
      if (m.kind === 'cab') s.path.push(m.to[0], m.to[1]);
      else s.path.push(m.to);
      if (m.kind !== 'walk') {
        s.specialsLeft[m.kind] -= 1;
        s.log.push(`The Fugitive takes a ${SPECIAL_NAMES[m.kind]} (moves ${r.movesUsed - 1}–${r.movesUsed}).`);
      } else s.log.push(`The Fugitive moves (move ${r.movesUsed}).`);
      if (m.kind === 'walk' && unrevealedSites(s).includes(m.to)) s.pendingReveal = m.to;
      s.phase = 'inspectorMove';
      s.active = 0;
      return s;
    }
    case 'inspectorMove': {
      if (s.phase !== 'inspectorMove') fail('Inspectors are not moving now.');
      const i = s.active;
      const others = new Set(s.inspectors.filter((_, k) => k !== i));
      const reach = inspectorReachFor(s, i, map);
      if (!reach.includes(action.to) || others.has(action.to)) fail('That crossing is out of reach.');
      s.inspectors[i] = action.to;
      s.active += 1;
      if (s.active === s.inspectors.length) { s.phase = 'inspectorAct'; s.active = 0; s.searching = null; }
      return s;
    }
    case 'search': {
      if (s.phase !== 'inspectorAct') fail('Inspectors are not acting now.');
      const i = s.active;
      const range = inspectorRange(s, i, map);
      if (!range.includes(action.loc)) fail(`${action.loc} is not next to ${INSPECTORS[i].name}.`);
      const named = s.searching ?? [];
      if (named.includes(action.loc)) fail(`${action.loc} was already searched.`);
      const r = currentRound(s);
      const found = s.path.includes(action.loc);
      r.searches.push({ loc: action.loc, step: r.moves.length, found, inspector: i });
      if (found) {
        if (!r.traces.includes(action.loc)) r.traces.push(action.loc);
        s.log.push(`${INSPECTORS[i].name} finds a trace at ${action.loc}!`);
        finishInspectorAction(s, map);
      } else {
        s.log.push(`${INSPECTORS[i].name} searches ${action.loc}: nothing.`);
        s.searching = [...named, action.loc];
        if (range.every((l) => s.searching!.includes(l))) finishInspectorAction(s, map);
      }
      return s;
    }
    case 'arrest': {
      if (s.phase !== 'inspectorAct') fail('Inspectors are not acting now.');
      if (s.searching) fail('This Inspector is already searching.');
      const i = s.active;
      if (!inspectorRange(s, i, map).includes(action.loc)) fail(`${action.loc} is not next to ${INSPECTORS[i].name}.`);
      const r = currentRound(s);
      if (fugitivePosition(s) === action.loc) {
        s.phase = 'over';
        s.winner = 'inspectors';
        s.winReason = `${INSPECTORS[i].name} arrests the Fugitive at ${action.loc}!`;
        s.log.push(s.winReason);
        return s;
      }
      r.arrests.push({ loc: action.loc, step: r.moves.length, inspector: i });
      s.log.push(`${INSPECTORS[i].name} raids ${action.loc}: empty.`);
      finishInspectorAction(s, map);
      return s;
    }
    case 'endAction': {
      if (s.phase !== 'inspectorAct') fail('Inspectors are not acting now.');
      if (!s.searching) s.log.push(`${INSPECTORS[s.active].name} waits.`);
      finishInspectorAction(s, map);
      return s;
    }
  }
}

/** Crossings the given Inspector may move to (0–2 steps, not ending on another Inspector). */
export function inspectorReachFor(s: GameState, i: number, map: GameMap = MAP): number[] {
  const others = new Set(s.inspectors.filter((_, k) => k !== i));
  const from = s.inspectors[i];
  const d = new Map<number, number>([[from, 0]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    if (d.get(u)! >= 2) continue;
    for (const v of map.inspectorAdj[u]) if (!d.has(v)) { d.set(v, d.get(u)! + 1); q.push(v); }
  }
  return [...d.keys()].filter((c) => !others.has(c));
}
