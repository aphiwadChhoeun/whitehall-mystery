import { useEffect, useMemo, useState } from 'react';
import { MAP } from '../game/map';
import {
  applyAction, currentRound, fugitivePosition, INSPECTORS, inspectorRange, inspectorReachFor, legalMoves, movesLeft,
  RuleError, SPECIAL_NAMES, turnSide, validDropSiteSet, newGame,
  type Action, type GameState, type MoveKind, type Side, type SpecialKind,
} from '../game/engine';
import { aiAction, makeRng, threatenedLocations } from '../game/ai';
import { trackFugitive } from '../game/tracker';
import { Board, C, type LocMark } from './Board';

export type Mode = 'hotseat' | 'humanInspectors' | 'humanFugitive' | 'watch';
export interface GameConfig { mode: Mode; assist: boolean; seed: number }

const SIDE_NAME: Record<Side, string> = { fugitive: 'the Fugitive', inspectors: 'the Inspectors' };

export function Game({ config, onExit }: { config: GameConfig; onExit: () => void }) {
  const [state, setState] = useState<GameState>(newGame);
  const [error, setError] = useState<string | null>(null);
  const [assist, setAssist] = useState(config.assist);
  const rng = useMemo(() => makeRng(config.seed), [config.seed]);
  const human: Set<Side> = useMemo(() => new Set<Side>(
    config.mode === 'hotseat' ? ['fugitive', 'inspectors'] : config.mode === 'humanInspectors' ? ['inspectors'] : config.mode === 'humanFugitive' ? ['fugitive'] : []), [config.mode]);
  const side = turnSide(state);
  const over = state.phase === 'over';

  // ---- hand-off (pass-and-play) ----
  const [revealedTo, setRevealedTo] = useState<Side | null>(null);
  const needHandoff = config.mode === 'hotseat' && !over && side !== null && revealedTo !== side;
  const viewer: Side | 'all' = over ? 'all' : config.mode === 'hotseat' ? (side ?? 'inspectors')
    : config.mode === 'humanInspectors' ? 'inspectors' : config.mode === 'humanFugitive' ? 'fugitive' : 'all';
  const seesSecrets = viewer !== 'inspectors';

  // ---- local selection state ----
  const [dropSel, setDropSel] = useState<number[]>([]);
  const [musterSel, setMusterSel] = useState<number[]>([]);
  const [kind, setKind] = useState<MoveKind>('walk');
  const [cabFirst, setCabFirst] = useState<number | null>(null);
  const [actMode, setActMode] = useState<'search' | 'arrest'>('search');
  const round = state.round > 0 ? currentRound(state) : null;
  const turnKey = `${state.phase}-${state.active}-${round?.moves.length ?? 0}-${state.round}`;
  useEffect(() => { setKind('walk'); setCabFirst(null); setActMode('search'); setError(null); }, [turnKey]);

  const dispatch = (a: Action) => {
    try { setState((s) => applyAction(s, a)); setError(null); } catch (e) {
      if (e instanceof RuleError) setError(e.message); else throw e;
    }
  };

  // ---- AI turns ----
  useEffect(() => {
    if (!side || human.has(side) || over) return;
    const t = setTimeout(() => setState((s) => applyAction(s, aiAction(s, side, rng))), side === 'fugitive' ? 700 : 380);
    return () => clearTimeout(t);
  }, [state, side, human, over, rng]);

  const humanTurn = side !== null && human.has(side) && !needHandoff;
  const legal = useMemo(() => (state.phase === 'fugitive' ? legalMoves(state) : []), [state]);
  const belief = useMemo(() => (round && !seesSecrets && assist ? trackFugitive(round) : null), [round, seesSecrets, assist]);

  // ---- board interaction per phase ----
  const marks = new Map<number, LocMark>();
  let crossingOptions: Set<number> | undefined;
  let onLocation: ((n: number) => void) | undefined;
  let onCrossing: ((id: number) => void) | undefined;
  let danger: Set<number> | undefined;

  if (humanTurn && state.phase === 'setupDrops') {
    for (const l of MAP.locations.values()) if (l.type === 'open') marks.set(l.num, dropSel.includes(l.num) ? 'selected' : 'option');
    onLocation = (n) => {
      const q = MAP.locations.get(n)!.quadrant;
      setDropSel((sel) => (sel.includes(n) ? sel.filter((x) => x !== n) : [...sel.filter((x) => MAP.locations.get(x)!.quadrant !== q), n]));
    };
  }
  if (humanTurn && state.phase === 'setupInspectors') {
    crossingOptions = new Set(MAP.musterPoints.filter((m) => !musterSel.includes(m)));
    onCrossing = (id) => setMusterSel((sel) => (sel.length < 3 ? [...sel, id] : sel));
  }
  if (humanTurn && state.phase === 'setupStart') {
    for (const d of state.dropSites) marks.set(d, 'option');
    onLocation = (n) => dispatch({ type: 'chooseStart', site: n });
  }
  if (humanTurn && state.phase === 'fugitive') {
    const ofKind = legal.filter((m) => m.kind === kind);
    if (kind === 'cab') {
      if (cabFirst === null) {
        for (const m of ofKind) if (m.kind === 'cab') marks.set(m.to[0], 'option');
        onLocation = (n) => setCabFirst(n);
      } else {
        marks.set(cabFirst, 'selected');
        for (const m of ofKind) if (m.kind === 'cab' && m.to[0] === cabFirst) marks.set(m.to[1], 'option2');
        onLocation = (n) => (n === cabFirst ? setCabFirst(null) : dispatch({ type: 'fugitiveMove', move: { kind: 'cab', to: [cabFirst, n] } }));
      }
    } else {
      for (const m of ofKind) if (m.kind !== 'cab') marks.set(m.to, 'option');
      onLocation = (n) => dispatch({ type: 'fugitiveMove', move: { kind: kind as 'walk' | 'cut' | 'skiff', to: n } });
    }
    const threat = threatenedLocations(state.inspectors);
    danger = new Set([...marks.keys()].filter((n) => threat.has(n)));
  }
  if (humanTurn && state.phase === 'inspectorMove') {
    crossingOptions = new Set(inspectorReachFor(state, state.active));
    onCrossing = (id) => dispatch({ type: 'inspectorMove', to: id });
  }
  if (humanTurn && state.phase === 'inspectorAct') {
    for (const l of inspectorRange(state, state.active)) marks.set(l, (state.searching ?? []).includes(l) ? 'dim' : 'range');
    onLocation = (n) => dispatch(actMode === 'arrest' ? { type: 'arrest', loc: n } : { type: 'search', loc: n });
  }

  if (needHandoff) {
    return (
      <div className="handoff">
        <div className="handoff-card">
          <div className="eyebrow">Pass-and-play</div>
          <h2>Pass the device to {SIDE_NAME[side!]}</h2>
          <p>{side === 'fugitive' ? 'Inspectors, look away. The Fugitive’s ledger is about to open.' : 'Fugitive, look away. Your route will be hidden.'}</p>
          <button className="primary" onClick={() => setRevealedTo(side)}>{side === 'fugitive' ? 'I am the Fugitive' : 'We are the Inspectors'} — show me</button>
        </div>
      </div>
    );
  }

  const paths = seesSecrets && state.round > 0 ? [...state.pastPaths, state.path] : undefined;
  const clear = round ? [...new Set(round.searches.filter((x) => !x.found).map((x) => x.loc))].filter((l) => !round.traces.includes(l)) : [];

  return (
    <div className="game">
      <Board
        locMarks={marks}
        crossingOptions={crossingOptions}
        crossingSelected={state.phase === 'setupInspectors' ? musterSel : undefined}
        inspectors={state.inspectors}
        activeInspector={state.phase === 'inspectorMove' || state.phase === 'inspectorAct' ? state.active : null}
        traces={round?.traces ?? []}
        parcels={state.revealed}
        dropSites={seesSecrets ? state.dropSites : undefined}
        paths={paths}
        fugitiveAt={seesSecrets && state.round > 0 ? fugitivePosition(state) : null}
        clearSearches={clear}
        failedArrests={round?.arrests.map((a) => a.loc)}
        heat={belief?.position}
        danger={danger}
        onLocation={onLocation}
        onCrossing={onCrossing}
        legend={{ secrets: !!seesSecrets, heat: !!belief, danger: !!danger }}
        overlay={over ? <GameOver state={state} onExit={onExit} /> : undefined}
      />
      <aside className="panel">
        <header className="panel-head">
          <div>
            <div className="title">FOGBOUND</div>
            <div className="subtitle">Riverside, Ashcombe · 1891</div>
          </div>
          <button className="ghost" onClick={onExit}>Menu</button>
        </header>

        <Status state={state} />

        <section className="card phase">
          <PhaseControls
            state={state} humanTurn={humanTurn} viewer={viewer}
            dropSel={dropSel} setDropSel={setDropSel} musterSel={musterSel} setMusterSel={setMusterSel}
            kind={kind} setKind={(k) => { setKind(k); setCabFirst(null); }} cabFirst={cabFirst}
            actMode={actMode} setActMode={setActMode} legal={legal.map((m) => m.kind)}
            dispatch={dispatch} rng={rng}
          />
          {error && <div className="error">{error}</div>}
        </section>

        {viewer === 'inspectors' && state.round > 0 && (
          <label className="assist">
            <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} />
            Assist: shade where the Fugitive could be {belief && <span>({belief.size} possible)</span>}
          </label>
        )}

        <section className="card log">
          <h3>Case notes</h3>
          <ol>{[...state.log].reverse().slice(0, 14).map((l, i) => <li key={state.log.length - i}>{l}</li>)}</ol>
        </section>
      </aside>
    </div>
  );
}

function Status({ state }: { state: GameState }) {
  const round = state.round > 0 ? currentRound(state) : null;
  const specialsAt = new Map<number, SpecialKind>();
  for (const m of round?.moves ?? []) if (m.kind !== 'walk') { specialsAt.set(m.fromMove + 1, m.kind); specialsAt.set(m.fromMove + 2, m.kind); }
  return (
    <section className="card status">
      <div className="status-row">
        <span>Round <b>{Math.max(1, state.round)}</b> of 3</span>
        <span>Parcels found <b>{state.revealed.length}</b> / 4</span>
      </div>
      <div className="track">
        {Array.from({ length: 16 }, (_, i) => (
          <div key={i} className={`stop ${i === (round?.movesUsed ?? 0) ? 'here' : ''} ${i <= (round?.movesUsed ?? 0) ? 'past' : ''} ${i % 5 === 0 ? 'five' : ''}`}>
            <span>{i}</span>
            {specialsAt.has(i) && <em className={`tile ${specialsAt.get(i)}`}>{SPECIAL_NAMES[specialsAt.get(i)!][0]}</em>}
          </div>
        ))}
      </div>
      <div className="status-row small">
        <span>Specials left: Cab {state.specialsLeft.cab} · Cut-through {state.specialsLeft.cut} · Skiff {state.specialsLeft.skiff}</span>
      </div>
      <div className="inspectors">
        {INSPECTORS.map((ins, i) => (
          <span key={ins.name} className={(state.phase === 'inspectorMove' || state.phase === 'inspectorAct') && state.active === i ? 'on' : ''}>
            <i style={{ background: ins.color }} className={ins.shape} />{i + 1}. {ins.name}
          </span>
        ))}
      </div>
    </section>
  );
}

interface PhaseProps {
  state: GameState; humanTurn: boolean; viewer: Side | 'all';
  dropSel: number[]; setDropSel: (x: number[]) => void; musterSel: number[]; setMusterSel: (x: number[]) => void;
  kind: MoveKind; setKind: (k: MoveKind) => void; cabFirst: number | null;
  actMode: 'search' | 'arrest'; setActMode: (m: 'search' | 'arrest') => void; legal: MoveKind[];
  dispatch: (a: Action) => void; rng: () => number;
}

function PhaseControls(p: PhaseProps) {
  const { state: s } = p;
  if (s.phase === 'over') return <h3>Case closed</h3>;
  if (!p.humanTurn) {
    return (
      <>
        <h3>{turnSide(s) === 'fugitive' ? 'The Fugitive moves…' : `${INSPECTORS[s.active]?.name ?? 'The Inspectors'} ${s.phase === 'inspectorAct' ? 'investigates' : 'deploys'}…`}</h3>
        <p className="muted">The computer is playing this side.</p>
      </>
    );
  }
  switch (s.phase) {
    case 'setupDrops': {
      const err = validDropSiteSet(p.dropSel);
      return (
        <>
          <h3>Choose four Drop Sites</h3>
          <p>Pick one <b>Open</b> (white) location in each quadrant. Only you will know them. Keep them within reach of each other: each leg must take 15 moves or fewer.</p>
          <div className="chips">{p.dropSel.map((d) => <span key={d} className="chip">{MAP.locations.get(d)!.quadrant} {d}</span>)}</div>
          <div className="buttons">
            <button className="primary" disabled={!!err} onClick={() => p.dispatch({ type: 'chooseDropSites', sites: p.dropSel })}>Confirm</button>
            <button onClick={() => { const a = aiAction(s, 'fugitive', p.rng); if (a.type === 'chooseDropSites') p.setDropSel(a.sites); }}>Suggest</button>
          </div>
        </>
      );
    }
    case 'setupInspectors':
      return (
        <>
          <h3>Post the Inspectors</h3>
          <p>Click Muster Points (amber squares) for {INSPECTORS.map((x) => x.name).join(', ')}, in that order.</p>
          <div className="buttons">
            <button className="primary" disabled={p.musterSel.length !== 3} onClick={() => p.dispatch({ type: 'placeInspectors', crossings: p.musterSel })}>Confirm</button>
            <button onClick={() => p.setMusterSel([])}>Clear</button>
          </div>
        </>
      );
    case 'setupStart':
      return (
        <>
          <h3>Where does it begin?</h3>
          <p>Click one of your Drop Sites. Its parcel is found at once, and the hunt starts there.</p>
        </>
      );
    case 'fugitive': {
      const has = (k: MoveKind) => p.legal.includes(k);
      return (
        <>
          <h3>Nightfall — your move</h3>
          <p>{movesLeft(s)} moves left to reach another Drop Site. Amber halos mark places the Inspectors can reach next turn.</p>
          <div className="buttons kinds">
            {(['walk', 'cab', 'cut', 'skiff'] as MoveKind[]).map((k) => (
              <button key={k} className={p.kind === k ? 'primary' : ''} disabled={!has(k)} onClick={() => p.setKind(k)}>
                {k === 'walk' ? 'Walk' : `${SPECIAL_NAMES[k as SpecialKind]} (${s.specialsLeft[k as SpecialKind]})`}
              </button>
            ))}
          </div>
          <p className="muted">
            {p.kind === 'walk' && 'Click a ringed location next to you. You can’t pass a crossing an Inspector stands on.'}
            {p.kind === 'cab' && (p.cabFirst === null ? 'Cab: click the first stop.' : `Cab via ${p.cabFirst}: click the second stop (or ${p.cabFirst} again to undo).`)}
            {p.kind === 'cut' && 'Cut-through: jump to any location around your hatched block. Costs 2 moves.'}
            {p.kind === 'skiff' && 'Skiff: row to another Waterside location on this stretch of river. Costs 2 moves.'}
          </p>
        </>
      );
    }
    case 'inspectorMove':
      return (
        <>
          <h3>The Net — {INSPECTORS[s.active].name}</h3>
          <p>Move up to 2 crossings: click a highlighted square. Click your own square to stay.</p>
          <div className="buttons">
            <button onClick={() => p.dispatch({ type: 'inspectorMove', to: s.inspectors[s.active] })}>Stay</button>
          </div>
        </>
      );
    case 'inspectorAct': {
      const searching = !!s.searching;
      return (
        <>
          <h3>The Asking — {INSPECTORS[s.active].name}</h3>
          <p>{p.actMode === 'search'
            ? 'Search: click ringed locations one at a time. The first trace you find ends the search.'
            : 'Arrest: click ONE ringed location. If the Fugitive is there, you win.'}</p>
          <div className="buttons">
            <button className={p.actMode === 'search' ? 'primary' : ''} onClick={() => p.setActMode('search')}>Search</button>
            <button className={p.actMode === 'arrest' ? 'danger' : ''} disabled={searching} onClick={() => p.setActMode('arrest')}>Arrest</button>
            <button onClick={() => p.dispatch({ type: 'endAction' })}>{searching ? 'Stop searching' : 'Wait'}</button>
          </div>
        </>
      );
    }
  }
}

function GameOver({ state, onExit }: { state: GameState; onExit: () => void }) {
  const fug = state.winner === 'fugitive';
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return (
      <div className="gameover">
        <button className="gameover-mini" onClick={() => setHidden(false)}>{fug ? 'Fugitive escaped' : 'Fugitive arrested'} · show result</button>
      </div>
    );
  }
  return (
    <div className="gameover">
      <div className="gameover-card" style={{ borderColor: fug ? C.ox : C.lamp }}>
        <div className="eyebrow">{fug ? 'The Fugitive escapes' : 'Arrest made'}</div>
        <h2>{fug ? 'Lost in the fog' : 'The net closes'}</h2>
        <p>{state.winReason}</p>
        <p className="muted">The Fugitive’s route is now shown on the map. Drop Sites: {state.dropSites.join(', ')}.</p>
        <div className="buttons" style={{ justifyContent: 'center' }}>
          <button className="primary" onClick={onExit}>New game</button>
          <button onClick={() => setHidden(true)}>View the map</button>
        </div>
      </div>
    </div>
  );
}
