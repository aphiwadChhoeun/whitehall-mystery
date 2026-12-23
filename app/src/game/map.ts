// Typed access to the generated Riverside map (prototype/map/out/map.json) plus derived lookups.
import raw from '../data/map.json';

export type LocationType = 'open' | 'guarded' | 'waterside';
export type Quadrant = 'NW' | 'NE' | 'SW' | 'SE';
export const QUADRANTS: Quadrant[] = ['NW', 'NE', 'SW', 'SE'];

export interface Location {
  num: number;
  x: number;
  y: number;
  type: LocationType;
  quadrant: Quadrant;
  neighbours: number[];
}
export interface Crossing {
  id: number;
  x: number;
  y: number;
  kind: 'street' | 'bank' | 'bridge' | 'junction';
  muster: boolean;
  range: number[]; // locations an Inspector here can Search / Arrest
}
export interface Face {
  kind: 'house' | 'wharf';
  poly: [number, number][];
}

export interface GameMap {
  name: string;
  size: number;
  districts: Record<Quadrant, string>;
  maxMoves: number;
  locations: Map<number, Location>;
  crossings: Crossing[];
  musterPoints: number[];
  /** location -> [{to, via crossing}] for a normal Fugitive move */
  walk: Map<number, { to: number; via: number }[]>;
  /** crossing -> crossings one Inspector step away (through a location) */
  inspectorAdj: number[][];
  /** location -> crossings that touch it */
  crossingsAt: Map<number, number[]>;
  /** location -> other locations reachable by Cut-through */
  cutThrough: Map<number, number[]>;
  /** location -> other waterside locations reachable by Skiff */
  skiff: Map<number, number[]>;
  houseBlocks: number[][];
  waterBlocks: number[][];
  faces: Face[];
  river: [number, number][];
  riverHalfWidth: number;
  banks: { N: number[]; S: number[] };
  bridges: [number, number][];
  barriers: [number, number][];
}

type Raw = typeof raw;

export function buildMap(r: Raw = raw): GameMap {
  const locations = new Map<number, Location>();
  for (const l of r.locations) locations.set(l.num, { ...l, type: l.type as LocationType, quadrant: l.quadrant as Quadrant });
  const crossings: Crossing[] = r.crossings.map((c) => ({ ...c, kind: c.kind as Crossing['kind'] }));

  const walk = new Map<number, { to: number; via: number }[]>();
  const crossingsAt = new Map<number, number[]>();
  for (const n of locations.keys()) { walk.set(n, []); crossingsAt.set(n, []); }
  for (const c of crossings) {
    for (const a of c.range) {
      crossingsAt.get(a)!.push(c.id);
      for (const b of c.range) if (a !== b) walk.get(a)!.push({ to: b, via: c.id });
    }
  }
  const inspectorAdj = crossings.map((c) => {
    const s = new Set<number>();
    for (const loc of c.range) for (const other of crossingsAt.get(loc)!) if (other !== c.id) s.add(other);
    return [...s];
  });

  const cutThrough = new Map<number, number[]>();
  for (const block of r.houseBlocks) for (const a of block) {
    const s = new Set(cutThrough.get(a) ?? []);
    for (const b of block) if (b !== a) s.add(b);
    cutThrough.set(a, [...s]);
  }
  const skiff = new Map<number, number[]>();
  for (const block of r.waterBlocks) for (const a of block) {
    const s = new Set(skiff.get(a) ?? []);
    for (const b of block) if (b !== a) s.add(b);
    skiff.set(a, [...s]);
  }

  return {
    name: r.meta.name,
    size: r.meta.mapSize,
    districts: r.meta.districts as Record<Quadrant, string>,
    maxMoves: r.meta.maxMovesPerRound,
    locations,
    crossings,
    musterPoints: crossings.filter((c) => c.muster).map((c) => c.id),
    walk,
    inspectorAdj,
    crossingsAt,
    cutThrough,
    skiff,
    houseBlocks: r.houseBlocks,
    waterBlocks: r.waterBlocks,
    faces: r.faces as Face[],
    river: r.river as [number, number][],
    riverHalfWidth: r.riverHalfWidth,
    banks: r.banks,
    bridges: r.bridges as [number, number][],
    barriers: r.barriers as [number, number][],
  };
}

export const MAP = buildMap();

/** BFS distances (in Fugitive walk steps) from a location, optionally avoiding blocked crossings. */
export function walkDistances(map: GameMap, from: number, blocked: Set<number> = new Set()): Map<number, number> {
  const d = new Map<number, number>([[from, 0]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    for (const { to, via } of map.walk.get(u)!) {
      if (blocked.has(via) || d.has(to)) continue;
      d.set(to, d.get(u)! + 1);
      q.push(to);
    }
  }
  return d;
}
