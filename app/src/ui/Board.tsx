import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { MAP, type Location } from '../game/map';
import { INSPECTORS } from '../game/engine';
import { Legend, type LegendContext } from './Legend';

export const C = {
  ink: '#141A22', slate: '#2E3A46', fog: '#8E9AA4', bone: '#E6DFCF', paper: '#F5F1E7', river: '#3F7F86',
  riverFill: '#CFE1E0', lamp: '#F2A93B', ox: '#8C2A2A', pencil: '#4A4540', block: '#EAE2CF', hatch: '#CDBF9F',
  wharf: '#E1DBCB', openFill: '#FFFDF7',
};

export type LocMark = 'option' | 'option2' | 'range' | 'selected' | 'danger' | 'dim';

export interface BoardProps {
  /** locations to highlight and how */
  locMarks?: Map<number, LocMark>;
  /** crossings the user can click */
  crossingOptions?: Set<number>;
  /** chosen crossings (e.g. during Inspector setup), in order */
  crossingSelected?: number[];
  inspectors: number[];
  activeInspector?: number | null;
  traces: number[];
  parcels: number[];
  /** secret Drop Sites, only passed when the viewer may see them */
  dropSites?: number[];
  /** Fugitive path(s), only passed when the viewer may see them */
  paths?: number[][];
  fugitiveAt?: number | null;
  clearSearches?: number[];
  failedArrests?: number[];
  heat?: Map<number, number>;
  /** locations the Inspectors could reach next turn (Fugitive view) */
  danger?: Set<number>;
  onLocation?: (n: number) => void;
  onCrossing?: (id: number) => void;
  overlay?: ReactNode;
  /** which legend entries apply to this viewer */
  legend?: LegendContext;
}

const centroid = (pts: [number, number][]) => [
  pts.reduce((s, p) => s + p[0], 0) / pts.length,
  pts.reduce((s, p) => s + p[1], 0) / pts.length,
];
function inset(pts: [number, number][], d: number): string {
  const [cx, cy] = centroid(pts);
  const r = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cy), 0) / pts.length;
  const k = Math.max(0.25, 1 - d / r);
  return pts.map((p) => `${(cx + (p[0] - cx) * k).toFixed(1)},${(cy + (p[1] - cy) * k).toFixed(1)}`).join(' ');
}
const loc = (n: number): Location => MAP.locations.get(n)!;

/** Static map art, drawn once. */
const MapArt = memo(function MapArt() {
  const river = MAP.river.map((p) => p.join(',')).join(' ');
  const streets = MAP.crossings.flatMap((c) => c.range.map((l) => `M${loc(l).x},${loc(l).y}L${c.x},${c.y}`)).join('');
  return (
    <g>
      <defs>
        <pattern id="hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="2.4" stroke={C.hatch} strokeWidth="0.35" />
        </pattern>
      </defs>
      <rect x={-40} y={-40} width={MAP.size + 80} height={MAP.size + 80} fill={C.paper} />
      <polyline points={river} fill="none" stroke={C.riverFill} strokeWidth={MAP.riverHalfWidth * 2 + 1} />
      {MAP.faces.map((f, i) => (
        <g key={i}>
          <polygon points={inset(f.poly, 7.5)} fill={f.kind === 'house' ? C.block : C.wharf} stroke={C.hatch} strokeWidth={0.35} />
          {f.kind === 'house' && <polygon points={inset(f.poly, 7.5)} fill="url(#hatch)" />}
        </g>
      ))}
      {(['N', 'S'] as const).map((side) => (
        <polyline key={side} points={MAP.banks[side].map((n) => `${loc(n).x},${loc(n).y}`).join(' ')} fill="none" stroke={C.river} strokeWidth={0.8} />
      ))}
      {MAP.bridges.map(([a, b], i) => (
        <g key={i}>
          <line x1={loc(a).x} y1={loc(a).y} x2={loc(b).x} y2={loc(b).y} stroke={C.pencil} strokeWidth={7.5} />
          <line x1={loc(a).x} y1={loc(a).y} x2={loc(b).x} y2={loc(b).y} stroke={C.bone} strokeWidth={6} />
        </g>
      ))}
      {MAP.barriers.map(([a, b], i) => (
        <line key={i} x1={loc(a).x} y1={loc(a).y} x2={loc(b).x} y2={loc(b).y} stroke={C.river} strokeWidth={0.9} strokeDasharray="2.5 1.6" />
      ))}
      <line x1={MAP.size / 2} y1={0} x2={MAP.size / 2} y2={MAP.size} stroke={C.fog} strokeWidth={0.5} strokeDasharray="5 3 1 3" />
      <line x1={0} y1={MAP.size / 2} x2={MAP.size} y2={MAP.size / 2} stroke={C.fog} strokeWidth={0.5} strokeDasharray="5 3 1 3" />
      {([['NW', 4, 6, 'start'], ['NE', MAP.size - 4, 6, 'end'], ['SW', 4, MAP.size - 3, 'start'], ['SE', MAP.size - 4, MAP.size - 3, 'end']] as const).map(([q, x, y, anchor]) => (
        <text key={q} x={x} y={y} textAnchor={anchor} className="district">{q} · {MAP.districts[q]}</text>
      ))}
      <path d={streets} fill="none" stroke={C.pencil} strokeWidth={0.7} strokeDasharray="0.1 1.5" strokeLinecap="round" />
    </g>
  );
});

export function InspectorPiece({ i, x, y, active }: { i: number; x: number; y: number; active: boolean }) {
  const ins = INSPECTORS[i];
  const s = 5.2;
  const shape = ins.shape === 'circle' ? <circle r={s} />
    : ins.shape === 'square' ? <rect x={-s * 0.9} y={-s * 0.9} width={s * 1.8} height={s * 1.8} />
      : <path d={`M0,${-s * 1.2}L${s * 1.2},0L0,${s * 1.2}L${-s * 1.2},0Z`} />;
  return (
    <g transform={`translate(${x},${y})`} className={active ? 'piece active' : 'piece'} pointerEvents="none">
      {active && <circle r={9.5} fill="none" stroke={C.lamp} strokeWidth={1.2} className="pulse" />}
      <g fill={ins.color} stroke={C.ink} strokeWidth={0.8}>{shape}</g>
      <text y={2.2} textAnchor="middle" className="piece-label">{i + 1}</text>
    </g>
  );
}

export function Board(p: BoardProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: -12, y: -12, w: MAP.size + 24, h: MAP.size + 24 });
  const drag = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);

  const toSvg = useCallback((clientX: number, clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    const scale = Math.max(view.w / r.width, view.h / r.height);
    const ox = (r.width * scale - view.w) / 2, oy = (r.height * scale - view.h) / 2;
    return { x: view.x - ox + (clientX - r.left) * scale, y: view.y - oy + (clientY - r.top) * scale, scale };
  }, [view]);

  const onWheel = (e: React.WheelEvent) => {
    const { x, y } = toSvg(e.clientX, e.clientY);
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const w = Math.min(MAP.size + 200, Math.max(90, view.w * k));
    const kk = w / view.w;
    setView({ x: x - (x - view.x) * kk, y: y - (y - view.y) * kk, w, h: view.h * kk });
  };
  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.buttons === 0) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
    if (!d.moved) { d.moved = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); }
    const { scale } = toSvg(e.clientX, e.clientY);
    setView((v) => ({ ...v, x: d.vx - (e.clientX - d.sx) * scale, y: d.vy - (e.clientY - d.sy) * scale }));
  };
  const onPointerUp = () => { setTimeout(() => { drag.current = null; }, 0); };
  const clickable = () => !drag.current?.moved;

  const marks = p.locMarks ?? new Map();
  const occupied = useMemo(() => new Map(p.inspectors.map((c, i) => [c, i])), [p.inspectors]);
  const maxHeat = p.heat ? Math.max(1e-9, ...p.heat.values()) : 1;

  return (
    <div className="board-wrap">
      <svg
        ref={svgRef} className="board" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
      >
        <MapArt />
        {/* heatmap */}
        {p.heat && [...p.heat].map(([n, v]) => (
          <circle key={`h${n}`} cx={loc(n).x} cy={loc(n).y} r={11} fill={C.ox} opacity={0.12 + 0.55 * (v / maxHeat)} pointerEvents="none" />
        ))}
        {/* fugitive paths */}
        {p.paths?.map((path, k) => (
          <polyline key={`p${k}`} points={path.map((n) => `${loc(n).x},${loc(n).y}`).join(' ')} fill="none"
            stroke={C.ox} strokeWidth={k === p.paths!.length - 1 ? 2.2 : 1.2} strokeOpacity={k === p.paths!.length - 1 ? 0.85 : 0.4}
            strokeLinejoin="round" strokeDasharray={k === p.paths!.length - 1 ? undefined : '3 2'} pointerEvents="none" />
        ))}
        {/* crossings */}
        {MAP.crossings.map((c) => {
          const opt = p.crossingOptions?.has(c.id);
          const selIdx = p.crossingSelected?.indexOf(c.id) ?? -1;
          return (
            <g key={`c${c.id}`} onClick={() => opt && clickable() && p.onCrossing?.(c.id)} className={opt ? 'clickable' : undefined}>
              {opt && <rect x={c.x - 5} y={c.y - 5} width={10} height={10} rx={2} fill={C.lamp} opacity={0.45} className="pulse" />}
              {c.muster
                ? <rect x={c.x - 3} y={c.y - 3} width={6} height={6} fill={C.ink} stroke={C.lamp} strokeWidth={1.2} />
                : <rect x={c.x - 1.9} y={c.y - 1.9} width={3.8} height={3.8} fill={C.pencil} />}
              {selIdx >= 0 && !occupied.has(c.id) && <InspectorPiece i={selIdx} x={c.x} y={c.y} active={false} />}
              {opt && <rect x={c.x - 6} y={c.y - 6} width={12} height={12} fill="transparent" />}
            </g>
          );
        })}
        {/* locations */}
        {[...MAP.locations.values()].map((l) => {
          const m = marks.get(l.num);
          const fill = l.type === 'open' ? C.openFill : l.type === 'guarded' ? C.slate : C.river;
          const txt = l.type === 'open' ? C.ink : C.paper;
          const interactive = m === 'option' || m === 'option2' || m === 'range' || m === 'selected';
          return (
            <g key={l.num} onClick={() => interactive && clickable() && p.onLocation?.(l.num)}
              className={interactive ? 'clickable' : undefined} opacity={m === 'dim' ? 0.35 : 1}>
              {(m === 'danger' || p.danger?.has(l.num)) && <circle cx={l.x} cy={l.y} r={9} fill={C.lamp} opacity={0.35} />}
              {(m === 'option' || m === 'option2') && <circle cx={l.x} cy={l.y} r={9.2} fill="none" stroke={m === 'option' ? C.ox : C.lamp} strokeWidth={1.6} className="pulse" />}
              {m === 'range' && <circle cx={l.x} cy={l.y} r={9.2} fill="none" stroke={C.lamp} strokeWidth={1.6} className="pulse" />}
              {m === 'selected' && <circle cx={l.x} cy={l.y} r={9.5} fill={C.ox} opacity={0.3} />}
              <circle cx={l.x} cy={l.y} r={l.type === 'waterside' ? 6.3 : 6} fill={fill}
                stroke={l.type === 'open' ? C.pencil : C.ink} strokeWidth={0.8} />
              {l.type === 'waterside' && <circle cx={l.x} cy={l.y} r={5.2} fill="none" stroke={C.paper} strokeWidth={0.5} />}
              <text x={l.x} y={l.y + (l.num >= 100 ? 1.65 : 1.95)} textAnchor="middle" className="locnum"
                fontSize={l.num >= 100 ? 4.6 : 5.4} fill={txt}>{l.num}</text>
            </g>
          );
        })}
        {/* public markers */}
        {p.clearSearches?.map((n) => (
          <path key={`x${n}`} d={`M${loc(n).x - 3},${loc(n).y + 7.5}l6,0`} stroke={C.pencil} strokeWidth={1} pointerEvents="none" />
        ))}
        {p.failedArrests?.map((n) => (
          <g key={`a${n}`} pointerEvents="none" stroke={C.ox} strokeWidth={1.2}>
            <path d={`M${loc(n).x + 4},${loc(n).y - 8}l4,4M${loc(n).x + 8},${loc(n).y - 8}l-4,4`} />
          </g>
        ))}
        {p.traces.map((n) => (
          <g key={`t${n}`} pointerEvents="none">
            <circle cx={loc(n).x} cy={loc(n).y} r={6.8} fill={C.lamp} fillOpacity={0.6} stroke="#B57B22" strokeWidth={0.8} />
            <text x={loc(n).x} y={loc(n).y + 1.9} textAnchor="middle" className="locnum" fontSize={5.4} fill={C.ink}>{n}</text>
          </g>
        ))}
        {p.dropSites?.filter((d) => !p.parcels.includes(d)).map((n) => (
          <circle key={`d${n}`} cx={loc(n).x} cy={loc(n).y} r={8.8} fill="none" stroke={C.ox} strokeWidth={1.2} strokeDasharray="2 1.2" pointerEvents="none" />
        ))}
        {p.parcels.map((n) => (
          <g key={`par${n}`} pointerEvents="none">
            <circle cx={loc(n).x} cy={loc(n).y} r={6.6} fill={C.ox} stroke={C.ink} strokeWidth={0.6} />
            <rect x={loc(n).x - 3} y={loc(n).y - 3} width={6} height={6} fill="none" stroke={C.paper} strokeWidth={0.6} />
            <path d={`M${loc(n).x},${loc(n).y - 3}v6M${loc(n).x - 3},${loc(n).y}h6`} stroke={C.paper} strokeWidth={0.5} />
          </g>
        ))}
        {p.fugitiveAt != null && (
          <g transform={`translate(${loc(p.fugitiveAt).x},${loc(p.fugitiveAt).y})`} pointerEvents="none">
            <circle r={8.5} fill="none" stroke={C.ox} strokeWidth={1.6} />
            <path d="M-4,-9.5h8l-1.2,-6h-5.6z M-6,-9.5h12" fill={C.ink} stroke={C.ink} strokeWidth={0.8} />
          </g>
        )}
        {p.inspectors.map((c, i) => (
          <InspectorPiece key={`i${i}`} i={i} x={MAP.crossings[c].x} y={MAP.crossings[c].y} active={p.activeInspector === i} />
        ))}
      </svg>
      <div className="zoom">
        <button onClick={() => setView((v) => ({ x: v.x + v.w * 0.1, y: v.y + v.h * 0.1, w: v.w * 0.8, h: v.h * 0.8 }))}>+</button>
        <button onClick={() => setView((v) => ({ x: v.x - v.w * 0.125, y: v.y - v.h * 0.125, w: v.w * 1.25, h: v.h * 1.25 }))}>−</button>
        <button onClick={() => setView({ x: -12, y: -12, w: MAP.size + 24, h: MAP.size + 24 })}>⤢</button>
      </div>
      {p.legend && <Legend ctx={p.legend} />}
      {p.overlay}
    </div>
  );
}
