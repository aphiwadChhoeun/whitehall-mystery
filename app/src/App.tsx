import { useState } from 'react';
import { Game, type GameConfig, type Mode } from './ui/Game';

const MODES: { mode: Mode; title: string; blurb: string }[] = [
  { mode: 'humanInspectors', title: 'Hunt the Fugitive', blurb: 'You command all three Inspectors. The computer hides.' },
  { mode: 'humanFugitive', title: 'Be the Fugitive', blurb: 'Slip through Riverside. The computer runs the night watch.' },
  { mode: 'hotseat', title: 'Pass-and-play', blurb: 'Two or more players, one screen. A hand-off screen hides each side’s view.' },
  { mode: 'watch', title: 'Watch the computer play', blurb: 'Both sides are AI, and every secret is shown. Good for learning the rules.' },
];

export default function App() {
  const [config, setConfig] = useState<GameConfig | null>(null);
  const [assist, setAssist] = useState(false);
  if (config) return <Game key={config.seed} config={config} onExit={() => setConfig(null)} />;
  return (
    <div className="menu">
      <div className="menu-card">
        <div className="logo">FOGBOUND</div>
        <p className="tagline">One player is a killer slipping through a gaslit river city. The others are the night watch, closing a net they can’t see.</p>
        <div className="modes">
          {MODES.map((m) => (
            <button key={m.mode} className="mode" onClick={() => setConfig({ mode: m.mode, assist, seed: Date.now() >>> 0 })}>
              <b>{m.title}</b>
              <span>{m.blurb}</span>
            </button>
          ))}
        </div>
        <label className="assist">
          <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} />
          Start with Assist on (shades where the Fugitive could be — makes the Inspectors’ job much easier)
        </label>
        <details className="rules">
          <summary>How to play</summary>
          <ul>
            <li>The Fugitive secretly picks 4 <b>Drop Sites</b>, one Open location per quadrant, and starts on one of them.</li>
            <li>Each round the Fugitive has <b>15 moves</b> to reach another Drop Site. Reaching the 4th one wins.</li>
            <li>Each turn: the Fugitive moves in secret, then each Inspector moves up to 2 crossings, then each Inspector either <b>Searches</b> or <b>Arrests</b>.</li>
            <li><b>Search:</b> name nearby locations one by one. A <span className="amber">trace</span> appears where the Fugitive has been this round, but not when.</li>
            <li><b>Arrest:</b> name one nearby location. If the Fugitive is standing there, the Inspectors win.</li>
            <li>The Fugitive can’t walk past an Inspector. Specials (each usable twice, costing 2 moves): <b>Cab</b> moves two steps and can pass Inspectors, <b>Cut-through</b> crosses a hatched block, <b>Skiff</b> rows along the river.</li>
            <li>The Inspectors win by an arrest, or if the Fugitive runs out of moves or gets trapped.</li>
          </ul>
        </details>
      </div>
    </div>
  );
}
