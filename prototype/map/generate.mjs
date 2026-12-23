// Fogbound — Riverside, Ashcombe map generator (paper prototype)
// Usage: node generate.mjs [seed]
// Writes out/map.json and out/report.txt. Coordinates are millimetres in map space (0..MAP).
// No dependencies.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');

export const MAP = 520;            // map area, mm (square)
const TARGET_LOCATIONS = 189;
const RIVER_HW = 22;               // river half-width, mm
const BANK_SPACING = 37;           // spacing of embankment locations, mm
const LAND_CLEARANCE = 14;         // min distance of inland locations from the bank
const EDGE_MARGIN = 9;             // keep locations off the map edge
const TARGET_STREETS_PER_LOC = 3.45;
const MAX_BLOCK = 8;               // max locations around a land block
const STAR_CHANCE = 0.55;           // chance a small block becomes a junction crossing
const GUARDED_SHARE = 0.30;
const WATERSIDE_TARGET = 19;
const CORE = { x: 250, y: 165 };   // the guarded civic core / new police HQ
const QUAD_SPLIT = MAP / 2;
const QUADS = ['NW', 'NE', 'SW', 'SE'];
export const DISTRICTS = { NW: 'Kingsmill', NE: "Chandler's Reach", SW: 'Brickfields', SE: 'Old Wharf' };
const MAX_MOVES = 15;

// ---------- rng ----------
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- geometry ----------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function segPointDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function orient(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
function segmentsCross(a, b, c, d) {
  // proper crossing only (shared endpoints don't count)
  if (a === c || a === d || b === c || b === d) return false;
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function polyArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

// ---------- river ----------
const RIVER_CTRL = [
  [-30, 392], [40, 380], [120, 392], [195, 428], [265, 440], [335, 418], [400, 376], [465, 352], [550, 360],
].map(([x, y]) => ({ x, y }));
function catmullRom(pts, step = 1.5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.ceil(dist(p1, p2) / step);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export const RIVER_LINE = catmullRom(RIVER_CTRL);
function riverDist(p) {
  let m = Infinity;
  for (let i = 0; i < RIVER_LINE.length - 1; i++) m = Math.min(m, segPointDist(p, RIVER_LINE[i], RIVER_LINE[i + 1]));
  return m;
}
function edgeOverRiver(a, b, slack) {
  for (let t = 0.1; t < 0.95; t += 0.1) {
    if (riverDist({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) < RIVER_HW - slack) return true;
  }
  return false;
}

// ---------- graph helpers ----------
function faceTrace(pts, edges) {
  // edges: [[u,v],...] undirected straight-line planar embedding. Returns faces as vertex index arrays.
  const adj = pts.map(() => []);
  for (const [u, v] of edges) { adj[u].push(v); adj[v].push(u); }
  const sorted = adj.map((ns, v) => [...ns].sort((a, b) =>
    Math.atan2(pts[a].y - pts[v].y, pts[a].x - pts[v].x) - Math.atan2(pts[b].y - pts[v].y, pts[b].x - pts[v].x)));
  const seen = new Set();
  const N = pts.length;
  const faces = [];
  for (let u = 0; u < N; u++) for (const v of adj[u]) {
    if (seen.has(u * N + v)) continue;
    const face = [];
    let a = u, b = v, guard = 0;
    do {
      seen.add(a * N + b);
      face.push(a);
      const list = sorted[b];
      const i = list.indexOf(a);
      const c = list[(i - 1 + list.length) % list.length];
      a = b; b = c;
    } while (!(a === u && b === v) && ++guard < 10000);
    faces.push(face);
  }
  const withArea = faces.map((f) => ({ verts: f, area: polyArea(f.map((i) => pts[i])) }));
  const pos = withArea.filter((f) => f.area > 0).length, neg = withArea.length - pos;
  const outerSign = pos < neg ? 1 : -1; // the outer face is the odd one out
  // the outer face = largest |area| among minority sign
  let outer = null;
  for (const f of withArea) if (Math.sign(f.area) === outerSign && (!outer || Math.abs(f.area) > Math.abs(outer.area))) outer = f;
  return withArea.filter((f) => f !== outer).map((f) => f.verts);
}
function connected(n, edges) {
  if (n === 0) return true;
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) { adj[u].push(v); adj[v].push(u); }
  const seen = new Uint8Array(n); const st = [0]; seen[0] = 1; let c = 1;
  while (st.length) { const u = st.pop(); for (const v of adj[u]) if (!seen[v]) { seen[v] = 1; c++; st.push(v); } }
  return c === n;
}
function bfsAll(n, adj) {
  return Array.from({ length: n }, (_, s) => {
    const d = new Int32Array(n).fill(-1); d[s] = 0; const q = [s];
    for (let h = 0; h < q.length; h++) { const u = q[h]; for (const v of adj[u]) if (d[v] < 0) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  });
}

// ---------- generator ----------
export function generate(seed) {
  const rnd = mulberry32(seed);
  const pts = []; // {x,y,bank:'N'|'S'|null, s:arcIndex}

  // 1. embankment locations along both banks
  const cum = [0];
  for (let i = 1; i < RIVER_LINE.length; i++) cum.push(cum[i - 1] + dist(RIVER_LINE[i - 1], RIVER_LINE[i]));
  const bankN = [], bankS = [];
  const total = cum[cum.length - 1];
  for (let s = BANK_SPACING / 2, k = 0; s < total; s += BANK_SPACING, k++) {
    let i = cum.findIndex((c) => c >= s); if (i < 1) i = 1;
    const a = RIVER_LINE[i - 1], b = RIVER_LINE[i];
    const len = dist(a, b), t = (s - cum[i - 1]) / len;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len; // points "south" for eastward flow
    const north = { x: p.x - nx * RIVER_HW, y: p.y - ny * RIVER_HW };
    const south = { x: p.x + nx * RIVER_HW, y: p.y + ny * RIVER_HW };
    const inMap = (q) => q.x >= EDGE_MARGIN - 4 && q.x <= MAP - EDGE_MARGIN + 4;
    if (inMap(north) && inMap(south)) {
      bankN.push(pts.length); pts.push({ ...north, bank: 'N' });
      bankS.push(pts.length); pts.push({ ...south, bank: 'S' });
    }
  }

  // 2. inland locations, best-candidate sampling
  while (pts.length < TARGET_LOCATIONS) {
    let best = null, bestD = -1;
    for (let k = 0; k < 40; k++) {
      const c = { x: EDGE_MARGIN + rnd() * (MAP - 2 * EDGE_MARGIN), y: EDGE_MARGIN + rnd() * (MAP - 2 * EDGE_MARGIN) };
      if (riverDist(c) < RIVER_HW + LAND_CLEARANCE) continue;
      let d = Infinity; for (const p of pts) d = Math.min(d, dist(p, c));
      if (d > bestD) { bestD = d; best = c; }
    }
    if (best) pts.push({ ...best, bank: null });
  }
  const N = pts.length;

  // 3. explicit edges: embankment roads, bridges, river barriers
  const edges = new Map(); // key "u-v" (u<v) -> {u,v,kind}
  const key = (u, v) => (u < v ? `${u}-${v}` : `${v}-${u}`);
  const addEdge = (u, v, kind) => edges.set(key(u, v), { u: Math.min(u, v), v: Math.max(u, v), kind });
  for (const chain of [bankN, bankS]) for (let i = 0; i + 1 < chain.length; i++) addEdge(chain[i], chain[i + 1], 'bank');
  const nb = bankN.length;
  const bridgeIdx = [Math.round(nb * 0.24), Math.round(nb * 0.5), Math.round(nb * 0.77)];
  for (const i of bridgeIdx) addEdge(bankN[i], bankS[i], 'bridge');
  addEdge(bankN[0], bankS[0], 'barrier');
  addEdge(bankN[nb - 1], bankS[nb - 1], 'barrier');
  const explicit = [...edges.values()];

  // 4. Gabriel graph streets, minus river crossings and anything crossing explicit edges
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const d = dist(pts[i], pts[j]);
    if (d > 80 || edges.has(key(i, j))) continue;
    if (pts[i].bank && pts[j].bank) continue; // bank-to-bank only via explicit edges
    const m = { x: (pts[i].x + pts[j].x) / 2, y: (pts[i].y + pts[j].y) / 2 };
    let ok = true;
    for (let k = 0; k < N && ok; k++) if (k !== i && k !== j && dist(pts[k], m) < d / 2 - 1e-9) ok = false;
    if (!ok || edgeOverRiver(pts[i], pts[j], 3)) continue;
    if (explicit.some((e) => segmentsCross(pts[i], pts[j], pts[e.u], pts[e.v]))) continue;
    addEdge(i, j, 'street');
  }

  const moveEdges = () => [...edges.values()].filter((e) => e.kind !== 'barrier').map((e) => [e.u, e.v]);
  const degree = () => { const d = new Int32Array(N); for (const [u, v] of moveEdges()) { d[u]++; d[v]++; } return d; };
  const landFaces = () => faceTrace(pts, [...edges.values()].map((e) => [e.u, e.v]))
    .filter((f) => !RIVER_LINE.some((p, i) => i % 6 === 0 && pointInPoly(p, f.map((x) => pts[x]))));

  // 5. prune streets to target density, never orphaning or over-enlarging blocks
  const cands = [...edges.values()].filter((e) => e.kind === 'street')
    .map((e) => ({ e, w: dist(pts[e.u], pts[e.v]) * (0.5 + rnd()) }))
    .sort((a, b) => b.w - a.w);
  for (const { e } of cands) {
    const deg = degree();
    if ((2 * moveEdges().length) / N <= TARGET_STREETS_PER_LOC) break;
    if (deg[e.u] <= 2 || deg[e.v] <= 2) continue;
    const k = key(e.u, e.v);
    edges.delete(k);
    const ok = connected(N, moveEdges()) && landFaces().every((f) => new Set(f).size <= MAX_BLOCK);
    if (!ok) edges.set(k, e);
  }

  // 6. some small blocks become junction crossings (a single crossing reaching 3–4 locations)
  const stars = [];
  {
    const used = new Set();
    const deg = degree();
    for (const f of landFaces()) {
      const verts = [...new Set(f)];
      if (verts.length !== f.length || verts.length < 3 || verts.length > 4) continue;
      const fe = verts.map((v, i) => key(v, verts[(i + 1) % verts.length]));
      if (!fe.every((k) => edges.get(k)?.kind === 'street') || fe.some((k) => used.has(k))) continue;
      if (verts.some((v) => deg[v] < 3)) continue;
      if (rnd() > STAR_CHANCE) continue;
      const c = { x: verts.reduce((s, v) => s + pts[v].x, 0) / verts.length, y: verts.reduce((s, v) => s + pts[v].y, 0) / verts.length };
      // spokes must stay inside the block
      const others = [...edges.values()].filter((e) => !fe.includes(key(e.u, e.v)));
      if (verts.some((v) => others.some((e) => segmentsCross(c, pts[v], pts[e.u], pts[e.v])))) continue;
      if (!pointInPoly(c, verts.map((v) => pts[v]))) continue;
      fe.forEach((k) => { used.add(k); edges.delete(k); });
      verts.forEach((v) => { deg[v] -= 1; });
      stars.push({ ...c, locs: verts });
    }
  }

  // 7. crossings
  const crossings = [];
  for (const e of edges.values()) {
    if (e.kind === 'barrier') continue;
    crossings.push({ x: (pts[e.u].x + pts[e.v].x) / 2, y: (pts[e.u].y + pts[e.v].y) / 2, locs: [e.u, e.v], kind: e.kind });
  }
  for (const s of stars) crossings.push({ x: s.x, y: s.y, locs: s.locs, kind: 'junction' });

  // 8. location types
  const type = new Array(N).fill('open');
  const bridgeEnds = new Set(bridgeIdx.flatMap((i) => [bankN[i], bankS[i]]));
  // water blocks are the river stretches between barriers/bridges
  const cuts = [0, ...bridgeIdx, nb - 1];
  const waterStretches = [];
  for (let w = 0; w + 1 < cuts.length; w++) {
    const range = [];
    for (let i = cuts[w]; i <= cuts[w + 1]; i++) range.push(bankN[i], bankS[i]);
    waterStretches.push(range.filter((v) => !bridgeEnds.has(v)));
  }
  const waterside = new Set();
  for (const st of waterStretches) { // at least 2 per stretch, on both banks if possible
    const n = st.filter((v) => pts[v].bank === 'N'), s = st.filter((v) => pts[v].bank === 'S');
    if (n.length) waterside.add(n[Math.floor(rnd() * n.length)]);
    if (s.length) waterside.add(s[Math.floor(rnd() * s.length)]);
  }
  const pool = waterStretches.flat().filter((v) => !waterside.has(v));
  while (waterside.size < WATERSIDE_TARGET && pool.length) waterside.add(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  for (const v of waterside) type[v] = 'waterside';
  const rest = [...Array(N).keys()].filter((v) => type[v] !== 'waterside')
    .map((v) => ({ v, s: dist(pts[v], CORE) + rnd() * 90 })).sort((a, b) => a.s - b.s);
  rest.slice(0, Math.round(N * GUARDED_SHARE)).forEach(({ v }) => { type[v] = 'guarded'; });

  // 9. numbering: reading order in 36 mm bands
  const order = [...Array(N).keys()].sort((a, b) => {
    const ra = Math.floor(pts[a].y / 36), rb = Math.floor(pts[b].y / 36);
    return ra - rb || pts[a].x - pts[b].x;
  });
  const num = new Array(N); order.forEach((v, i) => { num[v] = i + 1; });

  // 10. muster points: crossings near the core, spread out
  const muster = [];
  const byCore = crossings.map((c, i) => ({ i, d: dist(c, CORE) })).filter(({ i }) => crossings[i].kind === 'street' || crossings[i].kind === 'junction').sort((a, b) => a.d - b.d);
  for (const { i } of byCore) {
    if (muster.length === 6) break;
    if (muster.every((j) => dist(crossings[i], crossings[j]) >= 30)) muster.push(i);
  }
  muster.forEach((i) => { crossings[i].muster = true; });

  // 11. final blocks on the full (location + crossing) graph
  const all = [...pts, ...crossings];
  const fullEdges = [];
  crossings.forEach((c, ci) => c.locs.forEach((v) => fullEdges.push([v, N + ci])));
  const barriers = [...edges.values()].filter((e) => e.kind === 'barrier').map((e) => [e.u, e.v]);
  fullEdges.push(...barriers);
  const faces = faceTrace(all, fullEdges).map((f) => {
    const poly = f.map((i) => all[i]);
    const isRiver = RIVER_LINE.some((p, i) => i % 4 === 0 && pointInPoly(p, poly));
    const locs = [...new Set(f.filter((i) => i < N))];
    return { poly: f, isRiver, locs, area: Math.abs(polyArea(poly)) };
  });
  const houseBlocks = faces.filter((f) => !f.isRiver && f.locs.length >= 2 && !f.locs.some((v) => type[v] === 'waterside'));
  const wharfFaces = faces.filter((f) => !f.isRiver && f.locs.some((v) => type[v] === 'waterside'));
  const waterBlocks = faces.filter((f) => f.isRiver);

  // planarity check
  const segs = fullEdges.map(([a, b]) => [all[a], all[b]]);
  let crossingsFound = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (segmentsCross(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) crossingsFound++;

  return { seed, pts, crossings, type, num, barriers, houseBlocks, wharfFaces, waterBlocks, faces, stars, bridgeIdx, bankN, bankS, planarViolations: crossingsFound };
}

// ---------- analysis / validation ----------
export function analyse(g) {
  const N = g.pts.length;
  const quad = (p) => (p.y < QUAD_SPLIT ? 'N' : 'S') + (p.x < QUAD_SPLIT ? 'W' : 'E');
  const fAdj = Array.from({ length: N }, () => new Set());
  for (const c of g.crossings) for (const a of c.locs) for (const b of c.locs) if (a !== b) fAdj[a].add(b);
  const fAdjL = fAdj.map((s) => [...s]);
  const C = g.crossings.length;
  const byLoc = Array.from({ length: N }, () => []);
  g.crossings.forEach((c, i) => c.locs.forEach((v) => byLoc[v].push(i)));
  const iAdj = Array.from({ length: C }, () => new Set());
  for (const list of byLoc) for (const a of list) for (const b of list) if (a !== b) iAdj[a].add(b);
  const iAdjL = iAdj.map((s) => [...s]);

  const streets = new Int32Array(N);
  for (const c of g.crossings) for (const v of c.locs) streets[v]++;
  const D = bfsAll(N, fAdjL);
  const open = [...Array(N).keys()].filter((v) => g.type[v] === 'open');
  const openByQuad = Object.fromEntries(QUADS.map((q) => [q, open.filter((v) => quad(g.pts[v]) === q)]));
  let pairs = 0, within = 0, maxD = 0;
  const hist = {};
  for (const a of open) for (const b of open) {
    if (a >= b || quad(g.pts[a]) === quad(g.pts[b])) continue;
    const d = D[a][b]; pairs++; if (d <= MAX_MOVES) within++; maxD = Math.max(maxD, d);
    hist[d] = (hist[d] || 0) + 1;
  }
  // "tense" drop sites: open locations that have an open location in another quadrant 12–15 moves away
  const tense = open.filter((a) => open.some((b) => quad(g.pts[b]) !== quad(g.pts[a]) && D[a][b] >= 12 && D[a][b] <= MAX_MOVES)).length;
  const counts = { open: 0, guarded: 0, waterside: 0 }; g.type.forEach((t) => counts[t]++);
  const blockSizes = g.houseBlocks.map((b) => b.locs.length);
  const sizeHist = {}; blockSizes.forEach((s) => { sizeHist[s] = (sizeHist[s] || 0) + 1; });
  const waterBlocks = g.waterBlocks.map((w) => w.locs.filter((v) => g.type[v] === 'waterside').length);
  const fConn = connected(N, fAdjL.flatMap((ns, u) => ns.map((v) => [u, v])));
  const iConn = connected(C, iAdjL.flatMap((ns, u) => ns.map((v) => [u, v])));

  const checks = [
    ['Locations ~189', N === TARGET_LOCATIONS, `${N}`],
    ['Fugitive graph connected', fConn, ''],
    ['Inspector graph connected', iConn, ''],
    ['No location with < 2 streets', Math.min(...streets) >= 2, `min ${Math.min(...streets)}`],
    ['Map is planar (no crossing streets)', g.planarViolations === 0, `${g.planarViolations} crossings`],
    ['6 muster points', g.crossings.filter((c) => c.muster).length === 6, ''],
    ['Every water block has >= 2 waterside locations', waterBlocks.every((n) => n >= 2), `${waterBlocks.join(', ')}`],
    ['Every quadrant has >= 15 open locations', QUADS.every((q) => openByQuad[q].length >= 15), QUADS.map((q) => `${q} ${openByQuad[q].length}`).join(', ')],
    ['House blocks hold <= 8 locations', blockSizes.every((s) => s <= MAX_BLOCK), `max ${Math.max(...blockSizes)}`],
  ];
  const stats = {
    counts,
    crossings: C,
    junctionCrossings: g.crossings.filter((c) => c.kind === 'junction').length,
    avgStreetsPerLocation: +(streets.reduce((a, b) => a + b, 0) / N).toFixed(2),
    avgFugitiveNeighbours: +(fAdjL.reduce((a, s) => a + s.length, 0) / N).toFixed(2),
    avgInspectorRange: +(g.crossings.reduce((a, c) => a + c.locs.length, 0) / C).toFixed(2),
    avgInspectorNeighbours: +(iAdjL.reduce((a, s) => a + s.length, 0) / C).toFixed(2),
    houseBlocks: g.houseBlocks.length,
    houseBlockSizes: sizeHist,
    waterBlocks: waterBlocks.length,
    watersidePerWaterBlock: waterBlocks,
    openByQuadrant: Object.fromEntries(QUADS.map((q) => [q, openByQuad[q].length])),
    crossQuadrantOpenPairs: pairs,
    pairsReachableIn15: `${within} (${((100 * within) / pairs).toFixed(1)}%)`,
    longestCrossQuadrantOpenPair: maxD,
    openLocationsWithA12to15MoveRival: `${tense} of ${open.length}`,
    distanceHistogram: hist,
  };
  return { checks, stats, fAdjL, quad, D };
}

export function toJSON(g, a) {
  const N = g.pts.length;
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    meta: {
      name: 'Riverside, Ashcombe', game: 'Fogbound', version: 'paper-prototype-0.1', seed: g.seed,
      units: 'mm', mapSize: MAP, quadrantSplit: QUAD_SPLIT, districts: DISTRICTS, maxMovesPerRound: MAX_MOVES,
    },
    locations: [...Array(N).keys()].sort((x, y) => g.num[x] - g.num[y]).map((v) => ({
      num: g.num[v], x: r1(g.pts[v].x), y: r1(g.pts[v].y), type: g.type[v], quadrant: a.quad(g.pts[v]),
      neighbours: a.fAdjL[v].map((u) => g.num[u]).sort((p, q) => p - q),
    })),
    crossings: g.crossings.map((c, i) => ({
      id: i, x: r1(c.x), y: r1(c.y), kind: c.kind, muster: !!c.muster, range: c.locs.map((v) => g.num[v]).sort((p, q) => p - q),
    })),
    barriers: g.barriers.map(([u, v]) => [g.num[u], g.num[v]]),
    houseBlocks: g.houseBlocks.map((b) => b.locs.map((v) => g.num[v]).sort((p, q) => p - q)),
    waterBlocks: g.waterBlocks.map((b) => b.locs.filter((v) => g.type[v] === 'waterside').map((v) => g.num[v]).sort((p, q) => p - q)),
    river: RIVER_LINE.filter((_, i) => i % 4 === 0).map((p) => [r1(p.x), r1(p.y)]),
    riverHalfWidth: 22,
    banks: { N: g.bankN.map((v) => g.num[v]), S: g.bankS.map((v) => g.num[v]) },
    bridges: g.bridgeIdx.map((i) => [g.num[g.bankN[i]], g.num[g.bankS[i]]]),
    // land faces for drawing: polygon through location and crossing points (mm)
    faces: g.faces.filter((f) => !f.isRiver).map((f) => {
      const all = [...g.pts, ...g.crossings];
      return {
        kind: g.houseBlocks.includes(f) ? 'house' : 'wharf',
        poly: f.poly.map((i) => [r1(all[i].x), r1(all[i].y)]),
      };
    }),
  };
}

// ---------- main ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const start = Number(process.argv[2] ?? 1891);
  let g, a, seed = start;
  for (; seed < start + 200; seed++) {
    g = generate(seed); a = analyse(g);
    if (a.checks.every(([, ok]) => ok)) break;
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'map.json'), JSON.stringify(toJSON(g, a), null, 1));
  const lines = [`Fogbound — Riverside map, seed ${g.seed}${seed !== start ? ` (seeds ${start}..${seed - 1} failed checks)` : ''}`, '', 'CHECKS'];
  for (const [name, ok, info] of a.checks) lines.push(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${info ? ` — ${info}` : ''}`);
  lines.push('', 'STATS');
  for (const [k, v] of Object.entries(a.stats)) lines.push(`  ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`);
  writeFileSync(join(OUT, 'report.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}
