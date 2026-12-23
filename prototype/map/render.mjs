// Fogbound — render the paper prototype (SVG + print PDFs via headless Chrome/Edge)
// Usage: node render.mjs            (uses the seed recorded in out/map.json)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { generate, analyse, MAP, RIVER_LINE, DISTRICTS } from './generate.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(readFileSync(join(OUT, 'map.json'), 'utf8')).meta.seed;
const g = generate(seed);
const a = analyse(g);
const N = g.pts.length;

// ---------- palette (ArtDirection.md §3, lightened for print) ----------
const C = {
  ink: '#141A22', slate: '#2E3A46', fog: '#8E9AA4', bone: '#E6DFCF', paper: '#F5F1E7', river: '#3F7F86',
  riverFill: '#CFE1E0', lamp: '#F2A93B', ox: '#8C2A2A', pencil: '#4A4540', block: '#EAE2CF', hatch: '#CDBF9F',
  wharf: '#E1DBCB', openFill: '#FFFDF7',
};
const FONT_NUM = "'Bahnschrift SemiBold Condensed','Bahnschrift Condensed','Arial Narrow',Arial,sans-serif";
const FONT_DISPLAY = "Georgia,'Times New Roman',serif";

// ---------- board layout (mm) ----------
const W = 544, H = 620, OX = 12, OY = 34;
const P = (p) => ({ x: OX + p.x, y: OY + p.y });
const f1 = (x) => +x.toFixed(2);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&apos;');

const all = [...g.pts, ...g.crossings];
const polyPts = (face) => face.poly.map((i) => P(all[i]));
const pathD = (pts, close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${f1(p.x)},${f1(p.y)}`).join('') + (close ? 'Z' : '');
function inset(pts, d) {
  const c = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  const r = pts.reduce((s, p) => s + Math.hypot(p.x - c.x, p.y - c.y), 0) / pts.length;
  const k = Math.max(0.25, 1 - d / r);
  return pts.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
}
// 45° hatch lines clipped to a polygon, as real geometry (pattern fills get rasterised in PDF)
function hatchPath(poly, gap = 2.4) {
  const r = poly.map((p) => ({ u: (p.x + p.y) / Math.SQRT2, v: (p.y - p.x) / Math.SQRT2 }));
  const vs = r.map((p) => p.v); const segs = [];
  for (let v = Math.ceil(Math.min(...vs) / gap) * gap; v < Math.max(...vs); v += gap) {
    const xs = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      if ((a.v > v) !== (b.v > v)) xs.push(a.u + ((v - a.v) * (b.u - a.u)) / (b.v - a.v));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const back = (u) => ({ x: (u - v) / Math.SQRT2, y: (u + v) / Math.SQRT2 });
      const p = back(xs[i]), q = back(xs[i + 1]);
      segs.push(`M${f1(p.x)},${f1(p.y)}L${f1(q.x)},${f1(q.y)}`);
    }
  }
  return segs.join('');
}
const centroid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

function boardSVG() {
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">`);
  o.push(`<defs>
  <clipPath id="mapclip"><rect x="${OX}" y="${OY}" width="${MAP}" height="${MAP}"/></clipPath>
  <path id="riverpath" d="${pathD(RIVER_LINE.map(P), false)}"/>
</defs>`);
  o.push(`<rect width="${W}" height="${H}" fill="${C.paper}"/>`);

  // title
  o.push(`<text x="${OX}" y="24" font-family="${FONT_DISPLAY}" font-size="15" font-weight="700" letter-spacing="3" fill="${C.ink}">FOGBOUND</text>`);
  o.push(`<text x="${OX + 128}" y="17" font-family="${FONT_DISPLAY}" font-size="5.2" font-style="italic" fill="${C.pencil}">Riverside, Ashcombe — autumn 1891</text>`);
  o.push(`<text x="${OX + 128}" y="25" font-family="${FONT_DISPLAY}" font-size="3.6" fill="${C.fog}">Paper prototype map v0.1 · seed ${seed} · ${N} locations · ${g.crossings.length} crossings · 1 square = 1 mm in map.json</text>`);
  o.push(`<text x="${W - OX}" y="24" text-anchor="end" font-family="${FONT_DISPLAY}" font-size="3.6" fill="${C.fog}">not for distribution</text>`);

  // map
  o.push(`<g clip-path="url(#mapclip)">`);
  o.push(`<rect x="${OX}" y="${OY}" width="${MAP}" height="${MAP}" fill="${C.paper}"/>`);
  // river
  o.push(`<use href="#riverpath" fill="none" stroke="${C.riverFill}" stroke-width="${2 * 22 + 1}"/>`);
  for (const off of [-11, 0, 11]) o.push(`<use href="#riverpath" fill="none" stroke="#B4D0CF" stroke-width="0.3" stroke-dasharray="6 9" transform="translate(0 ${off})"/>`);
  // blocks
  for (const f of g.faces) {
    if (f.isRiver) continue;
    const pts = polyPts(f);
    const isHouse = g.houseBlocks.includes(f);
    const ins = inset(pts, 7.5);
    o.push(`<path d="${pathD(ins)}" fill="${isHouse ? C.block : C.wharf}" stroke="${C.hatch}" stroke-width="0.35" stroke-linejoin="round"/>`);
    if (isHouse) o.push(`<path d="${hatchPath(ins)}" fill="none" stroke="${C.hatch}" stroke-width="0.35"/>`);
  }
  // river banks
  for (const chain of [g.bankN, g.bankS]) o.push(`<path d="${pathD(chain.map((v) => P(g.pts[v])), false)}" fill="none" stroke="${C.river}" stroke-width="0.8"/>`);
  o.push(`<text font-family="${FONT_DISPLAY}" font-size="6" font-style="italic" letter-spacing="4" fill="${C.river}" opacity="0.75"><textPath href="#riverpath" startOffset="9%" dominant-baseline="central">River Ashe</textPath></text>`);
  o.push(`<text font-family="${FONT_DISPLAY}" font-size="6" font-style="italic" letter-spacing="4" fill="${C.river}" opacity="0.75"><textPath href="#riverpath" startOffset="64%" dominant-baseline="central">River Ashe</textPath></text>`);
  // landmarks: largest house block per quadrant + HQ block nearest the core
  const used = new Set();
  const hq = [...g.houseBlocks].sort((x, y) => {
    const cx = centroid(polyPts(x)), cy = centroid(polyPts(y));
    return Math.hypot(cx.x - OX - 250, cx.y - OY - 165) - Math.hypot(cy.x - OX - 250, cy.y - OY - 165);
  })[0];
  used.add(hq);
  const landmarks = [[hq, 'New Police HQ', '(under construction)']];
  const names = { NW: ["St Aldric's", 'church'], NE: ['Gasworks', ''], SW: ['Brick kilns', ''], SE: ['Tannery Row', ''] };
  for (const q of ['NW', 'NE', 'SW', 'SE']) {
    const pick = g.faces.filter((f) => !f.isRiver && !used.has(f) && a.quad(centroid(f.poly.map((i) => all[i]))) === q)
      .sort((x, y) => y.area - x.area)[0];
    if (pick) { used.add(pick); landmarks.push([pick, ...names[q]]); }
  }
  for (const [f, l1, l2] of landmarks) {
    const c = centroid(polyPts(f));
    o.push(`<text x="${f1(c.x)}" y="${f1(c.y - (l2 ? 1 : -1))}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="3.1" font-style="italic" fill="#7B6E58">${esc(l1)}</text>`);
    if (l2) o.push(`<text x="${f1(c.x)}" y="${f1(c.y + 3.2)}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="2.5" font-style="italic" fill="#7B6E58">${esc(l2)}</text>`);
  }
  // quadrant lines
  o.push(`<line x1="${OX + MAP / 2}" y1="${OY}" x2="${OX + MAP / 2}" y2="${OY + MAP}" stroke="${C.fog}" stroke-width="0.5" stroke-dasharray="5 3 1 3"/>`);
  o.push(`<line x1="${OX}" y1="${OY + MAP / 2}" x2="${OX + MAP}" y2="${OY + MAP / 2}" stroke="${C.fog}" stroke-width="0.5" stroke-dasharray="5 3 1 3"/>`);
  // bridges
  for (const i of g.bridgeIdx) {
    const n = P(g.pts[g.bankN[i]]), s = P(g.pts[g.bankS[i]]);
    o.push(`<line x1="${f1(n.x)}" y1="${f1(n.y)}" x2="${f1(s.x)}" y2="${f1(s.y)}" stroke="${C.pencil}" stroke-width="7.5"/>`);
    o.push(`<line x1="${f1(n.x)}" y1="${f1(n.y)}" x2="${f1(s.x)}" y2="${f1(s.y)}" stroke="${C.bone}" stroke-width="6"/>`);
  }
  // barriers
  for (const [u, v] of g.barriers) {
    const p = P(g.pts[u]), q = P(g.pts[v]);
    o.push(`<line x1="${f1(p.x)}" y1="${f1(p.y)}" x2="${f1(q.x)}" y2="${f1(q.y)}" stroke="${C.river}" stroke-width="0.9" stroke-dasharray="2.5 1.6"/>`);
  }
  // streets
  const st = [];
  for (const c of g.crossings) for (const v of c.locs) {
    const p = P(g.pts[v]), q = P(c);
    st.push(`M${f1(p.x)},${f1(p.y)}L${f1(q.x)},${f1(q.y)}`);
  }
  o.push(`<path d="${st.join('')}" fill="none" stroke="${C.pencil}" stroke-width="0.7" stroke-dasharray="0.1 1.5" stroke-linecap="round"/>`);
  // crossings
  for (const c of g.crossings) {
    const q = P(c);
    if (c.muster) o.push(`<rect x="${f1(q.x - 3)}" y="${f1(q.y - 3)}" width="6" height="6" fill="${C.ink}" stroke="${C.lamp}" stroke-width="1.2"/>`);
    else o.push(`<rect x="${f1(q.x - 1.9)}" y="${f1(q.y - 1.9)}" width="3.8" height="3.8" fill="${C.pencil}"/>`);
  }
  // locations
  for (let v = 0; v < N; v++) {
    const p = P(g.pts[v]); const t = g.type[v]; const n = g.num[v];
    const fs = n >= 100 ? 4.6 : 5.4;
    if (t === 'open') o.push(`<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="6" fill="${C.openFill}" stroke="${C.pencil}" stroke-width="0.8"/>`);
    if (t === 'guarded') o.push(`<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="6" fill="${C.slate}" stroke="${C.ink}" stroke-width="0.8"/>`);
    if (t === 'waterside') {
      o.push(`<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="6.3" fill="${C.river}" stroke="#1F4F54" stroke-width="0.7"/>`);
      o.push(`<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="5.2" fill="none" stroke="${C.paper}" stroke-width="0.5"/>`);
    }
    const fill = t === 'open' ? C.ink : C.paper;
    o.push(`<text x="${f1(p.x)}" y="${f1(p.y + fs * 0.36)}" text-anchor="middle" font-family="${FONT_NUM}" font-weight="700" font-size="${fs}" fill="${fill}">${n}</text>`);
  }
  o.push(`</g>`);
  o.push(`<rect x="${OX}" y="${OY}" width="${MAP}" height="${MAP}" fill="none" stroke="${C.pencil}" stroke-width="0.8"/>`);
  o.push(`<rect x="${OX - 2}" y="${OY - 2}" width="${MAP + 4}" height="${MAP + 4}" fill="none" stroke="${C.pencil}" stroke-width="0.3"/>`);
  // district labels in the side margins
  const side = (x, y, rot, label) => o.push(`<text transform="translate(${x} ${y}) rotate(${rot})" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="4" letter-spacing="1.2" fill="${C.pencil}">${esc(label)}</text>`);
  side(OX - 5, OY + MAP / 4, -90, `NW · ${DISTRICTS.NW.toUpperCase()}`);
  side(OX - 5, OY + (3 * MAP) / 4, -90, `SW · ${DISTRICTS.SW.toUpperCase()}`);
  side(OX + MAP + 5, OY + MAP / 4, 90, `NE · ${DISTRICTS.NE.toUpperCase()}`);
  side(OX + MAP + 5, OY + (3 * MAP) / 4, 90, `SE · ${DISTRICTS.SE.toUpperCase()}`);

  // move track
  const ty = OY + MAP + 22;
  o.push(`<text x="${OX}" y="${ty - 11}" font-family="${FONT_DISPLAY}" font-size="3.8" letter-spacing="1.5" fill="${C.pencil}">MOVE TRACK — Fugitive's figure starts each round on 0</text>`);
  for (let i = 0; i <= 15; i++) {
    const x = OX + 8 + i * 22.5;
    o.push(`<circle cx="${x}" cy="${ty}" r="7.5" fill="${i === 0 ? C.ox : i % 5 === 0 ? C.slate : C.openFill}" stroke="${C.pencil}" stroke-width="0.8"/>`);
    o.push(`<text x="${x}" y="${ty + 2.2}" text-anchor="middle" font-family="${FONT_NUM}" font-weight="700" font-size="6" fill="${i === 0 || i % 5 === 0 ? C.paper : C.ink}">${i}</text>`);
    if (i > 0) o.push(`<line x1="${x}" y1="${ty + 9}" x2="${x}" y2="${ty + 12}" stroke="${C.pencil}" stroke-width="0.4"/>`);
  }
  o.push(`<rect x="${OX + 19}" y="${ty + 12}" width="${15 * 22.5 - 1}" height="16" fill="none" stroke="${C.fog}" stroke-width="0.4" stroke-dasharray="2 1.5"/>`);
  o.push(`<text x="${OX + 19 + (15 * 22.5) / 2}" y="${ty + 21.5}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="3.2" font-style="italic" fill="${C.fog}">Special Move tiles go here, under the turn numbers they cover</text>`);

  // legend
  const lx = OX + 372, ly = OY + MAP + 9;
  const leg = [
    ['open', 'Open — may be a Drop Site'],
    ['guarded', 'Guarded — never a Drop Site'],
    ['waterside', 'Waterside — Skiff stops'],
    ['cross', 'Crossing — Inspectors stand here'],
    ['muster', 'Muster Point — Inspector start'],
    ['block', 'Hatched block — Cut-through'],
    ['barrier', 'Shoreline — impassable'],
  ];
  leg.forEach(([k, label], i) => {
    const y = ly + i * 7.2, x = lx + 4;
    if (k === 'open') o.push(`<circle cx="${x}" cy="${y}" r="2.8" fill="${C.openFill}" stroke="${C.pencil}" stroke-width="0.6"/>`);
    if (k === 'guarded') o.push(`<circle cx="${x}" cy="${y}" r="2.8" fill="${C.slate}"/>`);
    if (k === 'waterside') o.push(`<circle cx="${x}" cy="${y}" r="2.8" fill="${C.river}" stroke="#1F4F54" stroke-width="0.5"/><circle cx="${x}" cy="${y}" r="2.1" fill="none" stroke="${C.paper}" stroke-width="0.35"/>`);
    if (k === 'cross') o.push(`<rect x="${x - 1.9}" y="${y - 1.9}" width="3.8" height="3.8" fill="${C.pencil}"/>`);
    if (k === 'muster') o.push(`<rect x="${x - 2.6}" y="${y - 2.6}" width="5.2" height="5.2" fill="${C.ink}" stroke="${C.lamp}" stroke-width="1"/>`);
    if (k === 'block') o.push(`<rect x="${x - 3}" y="${y - 2.5}" width="6" height="5" fill="${C.block}" stroke="${C.hatch}" stroke-width="0.3"/><path d="${hatchPath([{ x: x - 3, y: y - 2.5 }, { x: x + 3, y: y - 2.5 }, { x: x + 3, y: y + 2.5 }, { x: x - 3, y: y + 2.5 }], 1.6)}" stroke="${C.hatch}" stroke-width="0.3"/>`);
    if (k === 'barrier') o.push(`<line x1="${x - 3.5}" y1="${y}" x2="${x + 3.5}" y2="${y}" stroke="${C.river}" stroke-width="0.9" stroke-dasharray="2.5 1.6"/>`);
    o.push(`<text x="${x + 6}" y="${y + 1.3}" font-family="${FONT_DISPLAY}" font-size="3.5" fill="${C.ink}">${esc(label)}</text>`);
  });
  o.push(`</svg>`);
  return o.join('\n');
}

// ---------- ledger (A4 landscape, two per sheet) ----------
function ledgerSVG() {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210">`, `<rect width="297" height="210" fill="#fff"/>`];
  for (const top of [8, 108]) {
    const x0 = 12;
    o.push(`<text x="${x0}" y="${top + 7}" font-family="${FONT_DISPLAY}" font-size="6.5" font-weight="700" letter-spacing="1.5" fill="${C.ink}">FUGITIVE'S LEDGER</text>`);
    o.push(`<text x="${x0}" y="${top + 13}" font-family="${FONT_DISPLAY}" font-size="3.2" font-style="italic" fill="${C.pencil}">Keep behind your screen. Write every location you move to — a Cab move fills two boxes.</text>`);
    o.push(`<text x="${x0 + 150}" y="${top + 5}" font-family="${FONT_DISPLAY}" font-size="3.2" fill="${C.pencil}">DROP SITES (one Open location per quadrant)</text>`);
    ['NW', 'NE', 'SW', 'SE'].forEach((q, i) => {
      const cx = x0 + 160 + i * 28;
      o.push(`<circle cx="${cx}" cy="${top + 12}" r="6" fill="none" stroke="${C.ox}" stroke-width="0.8"/>`);
      o.push(`<text x="${cx + 8}" y="${top + 13}" font-family="${FONT_NUM}" font-size="3.3" fill="${C.pencil}">${q}</text>`);
    });
    const gx = x0 + 18, gy = top + 25, cw = 15.6, ch = 13;
    for (let c = 0; c <= 15; c++) {
      o.push(`<text x="${gx + c * cw + cw / 2}" y="${gy - 1.5}" text-anchor="middle" font-family="${FONT_NUM}" font-size="3.4" fill="${C.pencil}">${c === 0 ? 'start' : c}</text>`);
    }
    for (let r = 0; r < 3; r++) {
      const y = gy + r * ch;
      o.push(`<text x="${x0}" y="${y + ch / 2 + 1.3}" font-family="${FONT_DISPLAY}" font-size="3.6" fill="${C.ink}">Round ${r + 1}</text>`);
      for (let c = 0; c <= 15; c++) {
        o.push(`<rect x="${gx + c * cw}" y="${y}" width="${cw}" height="${ch}" fill="${c === 0 ? '#E4E4E4' : '#fff'}" stroke="${C.pencil}" stroke-width="${c % 5 === 0 && c ? 0.6 : 0.3}"/>`);
      }
    }
    const sy = gy + 3 * ch + 8;
    o.push(`<text x="${x0}" y="${sy}" font-family="${FONT_DISPLAY}" font-size="3.4" fill="${C.ink}">Special Moves used (each once per game, costs 2 moves, never into a Drop Site):</text>`);
    let cx0 = x0 + 140;
    ['Cab', 'Cab', 'Cut-through', 'Cut-through', 'Skiff', 'Skiff'].forEach((s) => {
      const x = cx0; cx0 += s.length > 5 ? 28 : 17;
      o.push(`<rect x="${x}" y="${sy - 3.4}" width="4" height="4" fill="none" stroke="${C.pencil}" stroke-width="0.4"/><text x="${x + 5.5}" y="${sy}" font-family="${FONT_DISPLAY}" font-size="3.2" fill="${C.pencil}">${s}</text>`);
    });
    if (top === 8) o.push(`<line x1="6" y1="104" x2="291" y2="104" stroke="${C.fog}" stroke-width="0.3" stroke-dasharray="3 2"/>`);
  }
  o.push(`</svg>`);
  return o.join('\n');
}

// ---------- components sheet (A4 landscape) ----------
function componentsSVG() {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210">`, `<rect width="297" height="210" fill="#fff"/>`];
  const T = (x, y, s, txt, extra = '') => o.push(`<text x="${x}" y="${y}" font-family="${FONT_DISPLAY}" font-size="${s}" ${extra}>${esc(txt)}</text>`);
  T(12, 12, 5.5, 'FOGBOUND — cut-out components', `font-weight="700" fill="${C.ink}"`);
  T(12, 18, 3, 'Print on card stock or glue to cereal-box card. Cut on the outlines.', `font-style="italic" fill="${C.pencil}"`);
  // special move tiles 6 × (40×52)
  const tiles = [
    ['CAB', 'Two moves in one turn. May pass through crossings with Inspectors. Both locations go in the ledger.'],
    ['CAB', 'Two moves in one turn. May pass through crossings with Inspectors. Both locations go in the ledger.'],
    ['CUT-THROUGH', 'Move from your location to any location around the same hatched block.'],
    ['CUT-THROUGH', 'Move from your location to any location around the same hatched block.'],
    ['SKIFF', 'From a Waterside location to any Waterside location in the same stretch of river.'],
    ['SKIFF', 'From a Waterside location to any Waterside location in the same stretch of river.'],
  ];
  const wrap = (s, n) => { const w = s.split(' '); const lines = ['']; for (const x of w) { if ((lines.at(-1) + ' ' + x).trim().length > n) lines.push(x); else lines[lines.length - 1] = (lines.at(-1) + ' ' + x).trim(); } return lines; };
  tiles.forEach(([name, txt], i) => {
    const x = 12 + i * 46, y = 24;
    o.push(`<rect x="${x}" y="${y}" width="42" height="54" rx="2" fill="#E8EEF2" stroke="${C.slate}" stroke-width="0.6"/>`);
    o.push(`<rect x="${x + 2}" y="${y + 2}" width="38" height="12" rx="1" fill="${C.slate}"/>`);
    o.push(`<text x="${x + 21}" y="${y + 10}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="${name.length > 6 ? 3.6 : 4.6}" font-weight="700" letter-spacing="${name.length > 6 ? 0.2 : 0.8}" fill="${C.paper}">${name}</text>`);
    wrap(txt, 24).forEach((l, k) => o.push(`<text x="${x + 3}" y="${y + 21 + k * 4.3}" font-family="${FONT_DISPLAY}" font-size="3.1" fill="${C.ink}">${esc(l)}</text>`));
    o.push(`<text x="${x + 21}" y="${y + 47}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="2.8" font-style="italic" fill="${C.ox}">Costs 2 moves.</text><text x="${x + 21}" y="${y + 51}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="2.8" font-style="italic" fill="${C.ox}">Never into a Drop Site.</text>`);
  });
  // inspectors
  T(12, 88, 3.6, 'INSPECTORS — fold or glue to a coin; stand on Crossings', `fill="${C.pencil}" letter-spacing="0.8"`);
  const insp = [['1', 'Hollins', C.lamp, 'circle'], ['2', 'Penhallow', '#4E8FD1', 'square'], ['3', 'Varnum', '#9A7BC2', 'diamond'], ['', 'Bramble (helper)', '#B8A27A', 'circle']];
  insp.forEach(([pr, name, col, shape], i) => {
    const cx = 26 + i * 40, cy = 104;
    if (shape === 'circle') o.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="${col}" stroke="${C.ink}" stroke-width="0.6"/>`);
    if (shape === 'square') o.push(`<rect x="${cx - 10}" y="${cy - 10}" width="20" height="20" fill="${col}" stroke="${C.ink}" stroke-width="0.6"/>`);
    if (shape === 'diamond') o.push(`<path d="M${cx},${cy - 12.5}L${cx + 12.5},${cy}L${cx},${cy + 12.5}L${cx - 12.5},${cy}Z" fill="${col}" stroke="${C.ink}" stroke-width="0.6"/>`);
    o.push(`<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="${pr ? 9 : 5}" font-weight="700" fill="${C.ink}">${pr || 'B'}</text>`);
    o.push(`<text x="${cx}" y="${cy + 17}" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="3" fill="${C.ink}">${esc(name)}</text>`);
  });
  // fugitive track figure
  o.push(`<circle cx="${186}" cy="104" r="9" fill="${C.ink}"/><text x="186" y="107" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="8" font-weight="700" fill="${C.paper}">F</text>`);
  T(176, 121, 3, 'Fugitive (move track only)', `fill="${C.ink}"`);
  // traces
  T(12, 133, 3.6, 'TRACES ×15 — where the Fugitive has been this round', `fill="${C.pencil}" letter-spacing="0.8"`);
  for (let i = 0; i < 15; i++) {
    const cx = 20 + i * 17.5;
    o.push(`<circle cx="${cx}" cy="145" r="7.5" fill="${C.lamp}" fill-opacity="0.55" stroke="#B57B22" stroke-width="0.5"/><text x="${cx}" y="147.6" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="7" fill="#6B4A12">?</text>`);
  }
  // parcels & false leads
  T(12, 166, 3.6, 'PARCELS ×4 — revealed Drop Sites', `fill="${C.pencil}" letter-spacing="0.8"`);
  for (let i = 0; i < 4; i++) {
    const cx = 20 + i * 18;
    o.push(`<circle cx="${cx}" cy="180" r="7.5" fill="${C.ox}" stroke="${C.ink}" stroke-width="0.5"/><rect x="${cx - 3.5}" y="176.5" width="7" height="7" fill="none" stroke="${C.paper}" stroke-width="0.6"/><line x1="${cx}" y1="176.5" x2="${cx}" y2="183.5" stroke="${C.paper}" stroke-width="0.5"/><line x1="${cx - 3.5}" y1="180" x2="${cx + 3.5}" y2="180" stroke="${C.paper}" stroke-width="0.5"/>`);
  }
  T(110, 166, 3.6, 'FALSE LEADS ×3 (optional rule)', `fill="${C.pencil}" letter-spacing="0.8"`);
  for (let i = 0; i < 3; i++) {
    const cx = 118 + i * 18;
    o.push(`<circle cx="${cx}" cy="180" r="7.5" fill="#D9D3C2" stroke="${C.pencil}" stroke-width="0.5"/><text x="${cx}" y="181.5" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="3.2" fill="${C.ink}">LEAD</text>`);
  }
  o.push(`</svg>`);
  return o.join('\n');
}

// ---------- write SVGs ----------
const SVGS = { 'board.svg': boardSVG(), 'ledger.svg': ledgerSVG(), 'components.svg': componentsSVG() };
for (const [k, v] of Object.entries(SVGS)) writeFileSync(join(OUT, k), v);
// inline the SVG (an <img> gets rasterised by Chrome's PDF printer)
const inl = (name, style) => SVGS[name].replace('<svg ', `<svg style="display:block;${style}" `);

// ---------- HTML wrappers for printing ----------
const html = (pageCss, body) => `<!doctype html><html><head><meta charset="utf-8"><style>
@page { ${pageCss} margin: 0; } html,body { margin:0; padding:0; } .page { position: relative; overflow: hidden; page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; } img { display:block; }
</style></head><body>${body}</body></html>`;

writeFileSync(join(OUT, 'poster.html'), html(`size: ${W}mm ${H}mm;`, `<div class="page" style="width:${W}mm;height:${H}mm">${inl('board.svg', `width:${W}mm;height:${H}mm`)}</div>`));

{ // A3 overview
  const s = Math.min(277 / W, 400 / H), w = W * s, h = H * s;
  writeFileSync(join(OUT, 'a3.html'), html('size: 297mm 420mm;', `<div class="page" style="width:297mm;height:420mm">${inl('board.svg', `position:absolute;left:${(297 - w) / 2}mm;top:${(420 - h) / 2}mm;width:${w}mm;height:${h}mm`)}</div>`));
}

{ // A4 landscape tiles with 10 mm overlap
  const PW = 297, PH = 210, M = 10, VW = PW - 2 * M, VH = PH - 2 * M, OV = 10;
  const cols = Math.ceil((W - OV) / (VW - OV)), rows = Math.ceil((H - OV) / (VH - OV));
  const pages = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * (VW - OV), y = r * (VH - OV);
    const tile = `${String.fromCharCode(65 + r)}${c + 1}`;
    const marks = [[M, M], [M + VW, M], [M, M + VH], [M + VW, M + VH]].map(([mx, my]) =>
      `<div style="position:absolute;left:${mx - 4}mm;top:${my}mm;width:8mm;border-top:0.2mm solid #888"></div><div style="position:absolute;left:${mx}mm;top:${my - 4}mm;height:8mm;border-left:0.2mm solid #888"></div>`).join('');
    const notes = [];
    if (c > 0) notes.push('trim the LEFT margin and lay this sheet over tile ' + `${String.fromCharCode(65 + r)}${c}`);
    if (r > 0) notes.push('trim the TOP margin and lay it over tile ' + `${String.fromCharCode(64 + r)}${c + 1}`);
    pages.push(`<div class="page" style="width:${PW}mm;height:${PH}mm">
<div style="position:absolute;left:${M}mm;top:${M}mm;width:${VW}mm;height:${VH}mm;overflow:hidden">${inl('board.svg', `position:absolute;left:${-x}mm;top:${-y}mm;width:${W}mm;height:${H}mm`)}</div>
${marks}
<div style="position:absolute;left:${M}mm;top:${PH - M + 2}mm;font:9pt Georgia,serif;color:#555">Fogbound map · tile <b>${tile}</b> (row ${r + 1} of ${rows}, column ${c + 1} of ${cols}) · 10 mm overlap${notes.length ? ' · ' + notes.join('; ') : ''}</div>
<div style="position:absolute;right:${M}mm;top:3mm;font:bold 14pt Georgia,serif;color:#999">${tile}</div></div>`);
  }
  writeFileSync(join(OUT, 'tiles.html'), html('size: 297mm 210mm;', pages.join('\n')));
  console.log(`A4 tiles: ${cols} columns × ${rows} rows = ${cols * rows} sheets`);
}

writeFileSync(join(OUT, 'sheets.html'), html('size: 297mm 210mm;',
  `<div class="page" style="width:297mm;height:210mm">${inl('ledger.svg', `width:297mm;height:210mm`)}</div>
<div class="page" style="width:297mm;height:210mm">${inl('components.svg', `width:297mm;height:210mm`)}</div>`));

// ---------- print with headless Chrome/Edge ----------
const browsers = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];
const browser = browsers.find((b) => existsSync(b));
if (!browser) { console.log('No Chrome/Edge found: open out/*.html and print to PDF manually.'); process.exit(0); }
const pr = (htmlName, pdfName) => {
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--allow-file-access-from-files',
    `--print-to-pdf=${join(OUT, pdfName)}`, pathToFileURL(join(OUT, htmlName)).href], { stdio: 'ignore' });
  console.log('wrote', pdfName);
};
pr('poster.html', 'fogbound_map_poster_544x620mm.pdf');
pr('a3.html', 'fogbound_map_A3_overview.pdf');
pr('tiles.html', 'fogbound_map_A4_tiles.pdf');
pr('sheets.html', 'fogbound_ledger_and_components_A4.pdf');
if (process.argv.includes('--png')) {
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=2056,2344`,
    `--screenshot=${join(OUT, 'preview.png')}`, pathToFileURL(join(OUT, 'board.svg')).href], { stdio: 'ignore' });
  console.log('wrote preview.png');
}
