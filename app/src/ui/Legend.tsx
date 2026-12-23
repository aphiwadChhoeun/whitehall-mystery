import { useState, type ReactNode } from 'react';
import { C, InspectorPiece } from './Board';
import { INSPECTORS } from '../game/engine';

/** What the current viewer can see on the board, so the legend lists only symbols that can appear. */
export interface LegendContext {
  secrets: boolean;
  heat: boolean;
  danger: boolean;
}

/** A tiny SVG drawn with the same shapes and colours as the board. */
function Swatch({ children, w = 30 }: { children: ReactNode; w?: number }) {
  return (
    <svg className="legend-swatch" viewBox={`${-w / 2} -11 ${w} 22`} width={w * 1.5} height={22 * 1.5} aria-hidden>
      {children}
    </svg>
  );
}

const Loc = ({ type, n = 42 }: { type: 'open' | 'guarded' | 'waterside'; n?: number }) => (
  <>
    <circle r={type === 'waterside' ? 6.3 : 6} fill={type === 'open' ? C.openFill : type === 'guarded' ? C.slate : C.river}
      stroke={type === 'open' ? C.pencil : C.ink} strokeWidth={0.8} />
    {type === 'waterside' && <circle r={5.2} fill="none" stroke={C.paper} strokeWidth={0.5} />}
    <text y={1.95} textAnchor="middle" fontSize={5.4} className="locnum" fill={type === 'open' ? C.ink : C.paper}>{n}</text>
  </>
);

interface Entry { key: string; icon: ReactNode; name: string; text: string; show?: (c: LegendContext) => boolean }

// Built lazily: Board imports this file, so C is not ready at module load.
const sections = (): { title: string; entries: Entry[] }[] => [
  {
    title: 'The map',
    entries: [
      { key: 'open', icon: <Loc type="open" />, name: 'Open location', text: 'Where the Fugitive moves. Only Open locations can be Drop Sites (one per quarter).' },
      { key: 'guarded', icon: <Loc type="guarded" />, name: 'Guarded location', text: 'The Fugitive may move through it, but it can never be a Drop Site.' },
      { key: 'water', icon: <Loc type="waterside" />, name: 'Waterside location', text: 'Start and end of a Skiff move along the same stretch of water.' },
      { key: 'crossing', icon: <rect x={-1.9} y={-1.9} width={3.8} height={3.8} fill={C.pencil} />, name: 'Crossing', text: 'Inspectors stand here. An Inspector on a crossing blocks the Fugitive from walking through it.' },
      { key: 'muster', icon: <rect x={-3} y={-3} width={6} height={6} fill={C.ink} stroke={C.lamp} strokeWidth={1.2} />, name: 'Muster Point', text: 'Gold-edged crossing where the Inspectors start the game.' },
      {
        key: 'street',
        icon: <><circle cx={-9} r={3} fill={C.openFill} stroke={C.pencil} strokeWidth={0.7} /><path d="M-6,0H9" stroke={C.pencil} strokeWidth={0.9} strokeDasharray="0.1 1.6" strokeLinecap="round" /><rect x={-0.9} y={-0.9} width={1.8} height={1.8} fill={C.pencil} /><circle cx={9} r={3} fill={C.openFill} stroke={C.pencil} strokeWidth={0.7} /></>,
        name: 'Street', text: 'Dotted line from a location to a crossing. Two locations that share a crossing are one step apart.',
      },
      {
        key: 'block',
        icon: <><defs><pattern id="lg-hatch" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="2.4" stroke={C.hatch} strokeWidth="0.5" /></pattern></defs><rect x={-11} y={-7} width={22} height={14} fill={C.block} stroke={C.hatch} strokeWidth={0.5} /><rect x={-11} y={-7} width={22} height={14} fill="url(#lg-hatch)" /></>,
        name: 'House block', text: 'Hatched buildings. A Cut-through jumps to any location around the same block.',
      },
      { key: 'wharf', icon: <rect x={-11} y={-7} width={22} height={14} fill={C.wharf} stroke={C.hatch} strokeWidth={0.5} />, name: 'Wharf', text: 'Plain block on the water, with Waterside locations around it.' },
      {
        key: 'river',
        icon: <><rect x={-13} y={-5} width={26} height={10} fill={C.riverFill} /><path d="M-13,-5H13M-13,5H13" stroke={C.river} strokeWidth={0.8} /><path d="M-2,-11V11" stroke={C.pencil} strokeWidth={5} /><path d="M-2,-11V11" stroke={C.bone} strokeWidth={3.8} /></>,

        name: 'River and bridges', text: 'Only the three bridges cross the river on foot.',
      },
      { key: 'barrier', icon: <path d="M-12,0H12" stroke={C.river} strokeWidth={1.1} strokeDasharray="2.5 1.6" />, name: 'Riverbank / edge', text: 'Dashed teal line. No street here: you cannot walk along it.' },
      { key: 'quarter', icon: <path d="M-12,0H12" stroke={C.fog} strokeWidth={0.8} strokeDasharray="5 3 1 3" />, name: 'Quarter line', text: 'Splits the city into four quarters (NW, NE, SW, SE).' },
    ],
  },
  {
    title: 'Pieces',
    entries: [
      ...INSPECTORS.map((ins, i): Entry => ({
        key: `ins${i}`, icon: <InspectorPiece i={i} x={0} y={0} active={false} />,
        name: `Inspector ${ins.name}`,
        text: i === 0 ? 'Moves up to 2 crossings, then searches or arrests at an adjacent location.' : `Same rules; the ${ins.shape} shape tells them apart.`,
      })),
      { key: 'active', icon: <InspectorPiece i={0} x={0} y={0} active />, name: 'Active Inspector', text: 'Gold ring: the Inspector whose turn it is.' },
      {
        key: 'fugitive',
        icon: <g transform="translate(0,4) scale(0.75)"><circle r={8.5} fill="none" stroke={C.ox} strokeWidth={1.6} /><path d="M-4,-9.5h8l-1.2,-6h-5.6z M-6,-9.5h12" fill={C.ink} stroke={C.ink} strokeWidth={0.8} /></g>,
        name: 'The Fugitive', text: 'Shown only to the Fugitive player (or when watching).', show: (c) => c.secrets,
      },
    ],
  },
  {
    title: 'Clues',
    entries: [
      { key: 'trace', icon: <><circle r={6.8} fill={C.lamp} fillOpacity={0.6} stroke="#B57B22" strokeWidth={0.8} /><text y={1.9} textAnchor="middle" fontSize={5.4} className="locnum" fill={C.ink}>42</text></>, name: 'Trace', text: 'A search found that the Fugitive passed here this round.' },
      { key: 'clear', icon: <><Loc type="open" /><path d="M-3,7.5h6" stroke={C.pencil} strokeWidth={1} /></>, name: 'Searched, nothing found', text: 'Underlined: no trace here this round.' },
      { key: 'arrest', icon: <><Loc type="open" /><path d="M4,-8l4,4M8,-8l-4,4" stroke={C.ox} strokeWidth={1.2} /></>, name: 'Failed arrest', text: 'Red cross: an arrest was tried here and the Fugitive was elsewhere.' },
      {
        key: 'parcel', icon: <><circle r={6.6} fill={C.ox} stroke={C.ink} strokeWidth={0.6} /><rect x={-3} y={-3} width={6} height={6} fill="none" stroke={C.paper} strokeWidth={0.6} /><path d="M0,-3v6M-3,0h6" stroke={C.paper} strokeWidth={0.5} /></>,
        name: 'Revealed Drop Site', text: 'A parcel delivered. Each round starts from the last one. Four ends the game.',
      },
      { key: 'heat', icon: <><circle r={10} fill={C.ox} opacity={0.45} /><Loc type="open" /></>, name: 'Assist shading', text: 'Where the Fugitive could be now. Darker means more likely.', show: (c) => c.heat },
    ],
  },
  {
    title: 'Secret (Fugitive view)',
    entries: [
      { key: 'drop', icon: <><Loc type="open" /><circle r={8.8} fill="none" stroke={C.ox} strokeWidth={1.2} strokeDasharray="2 1.2" /></>, name: 'Hidden Drop Site', text: 'Dashed red ring: a Drop Site not yet reached.', show: (c) => c.secrets },
      { key: 'route', icon: <><path d="M-13,4L-3,-4L13,2" fill="none" stroke={C.ox} strokeWidth={2} strokeOpacity={0.85} strokeLinejoin="round" /></>, name: 'Route this round', text: 'Solid red line. Earlier rounds are dashed and faint.', show: (c) => c.secrets },
      { key: 'danger', icon: <><circle r={9} fill={C.lamp} opacity={0.35} /><Loc type="open" /></>, name: 'Danger', text: 'Gold glow: an Inspector could search or arrest here next turn.', show: (c) => c.danger },
    ],
  },
  {
    title: 'Your choices',
    entries: [
      { key: 'opt', icon: <><circle r={9.2} fill="none" stroke={C.ox} strokeWidth={1.6} /><Loc type="open" /></>, name: 'Pick a location', text: 'Pulsing ring: a location you can click right now.' },
      { key: 'copt', icon: <><rect x={-5} y={-5} width={10} height={10} rx={2} fill={C.lamp} opacity={0.45} /><rect x={-1.9} y={-1.9} width={3.8} height={3.8} fill={C.pencil} /></>, name: 'Pick a crossing', text: 'Gold square: a crossing an Inspector can move to.' },
      { key: 'dim', icon: <g opacity={0.35}><Loc type="open" /></g>, name: 'Already searched', text: 'Faded: this Inspector already searched it this turn.' },
    ],
  },
];

const KEY = 'fogbound.legend';

export function Legend({ ctx }: { ctx: LegendContext }) {
  const [open, setOpen] = useState(() => localStorage.getItem(KEY) !== 'closed');
  const toggle = (v: boolean) => { setOpen(v); localStorage.setItem(KEY, v ? 'open' : 'closed'); };

  if (!open) {
    return <button className="legend-toggle" onClick={() => toggle(true)} title="What do the symbols mean?">? Legend</button>;
  }
  return (
    <div className="legend" role="dialog" aria-label="Map legend">
      <header>
        <h3>Legend</h3>
        <button className="ghost" onClick={() => toggle(false)} aria-label="Close legend">×</button>
      </header>
      <div className="legend-body">
        {sections().map((s) => {
          const rows = s.entries.filter((e) => !e.show || e.show(ctx));
          if (!rows.length) return null;
          return (
            <section key={s.title}>
              <h4>{s.title}</h4>
              <dl>
                {rows.map((e) => (
                  <div className="legend-row" key={e.key}>
                    <dt><Swatch>{e.icon}</Swatch></dt>
                    <dd><b>{e.name}</b> {e.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
      </div>
    </div>
  );
}
