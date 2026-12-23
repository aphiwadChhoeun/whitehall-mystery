# FOGBOUND — Game Design Document

**Working title:** Fogbound
**Genre:** Asymmetric hidden-movement deduction (1 vs. many)
**Players:** 1–4 (1 Fugitive vs. 1–3 Inspectors; AI can fill either side)
**Platforms (target):** PC/Mac (Steam), Web, iPad/tablet; phone as a stretch goal
**Session length:** 30–50 minutes
**Document status:** v0.1 draft — 2026-12-19

---

## 0. Source & Originality Note

This design was produced after studying the published rulebook of *Whitehall Mystery* (Mari & Santopietro, Sir Chester Cobblepot / Giochi Uniti, 2020), found at `source/whitehall_mystery_rule.pdf`. That game is a member of the well-established hidden-movement genre (alongside *Scotland Yard*, *Letters from Whitechapel*, *Fury of Dracula*).

**Fogbound is not a digital port of Whitehall Mystery.** It borrows only genre-level mechanics (secret written movement on a point-to-point map, a pursuer team that probes for traces, limited special moves) and uses its own:

- title, setting and fictional city,
- characters, abilities and story,
- map layout and node graph,
- component names, iconography and visual identity (see `ArtDirection.md`).

If you hold a licence from the rights holders and actually want a faithful adaptation, this document's structure still applies — swap Section 2 (Fiction) and Section 6 (Map) for the licensed content. Section 11 maps every Fogbound system back to its source-genre equivalent to make that swap easy.

---

## 1. Vision

> *One player is a killer slipping through a gaslit river city. The others are the night watch, closing a net they can't see.*

**Pillars**

1. **The invisible chase.** The Fugitive is never on the board. Tension comes from what the Inspectors *infer*, not what they see.
2. **Every question costs something.** Searching for traces vs. attempting an arrest is the central trade-off, every turn, for every Inspector.
3. **Bluff in the margins.** The Fugitive wins by reading the net and choosing routes that look wrong — detours, doubling back, spending a special move at the moment it hurts most.
4. **Table-talk is the game.** Inspectors share one plan. Digital tools must *support* discussion (pings, shared drawing, a deduction overlay), never automate the deduction away.

**Player fantasy**
- *Fugitive:* cold, careful, two steps ahead — "they were standing right next to me."
- *Inspectors:* a team of professionals cornering a ghost — "he HAS to be in one of these three."

---

## 2. Fiction & Setting

**City:** *Ashcombe*, a fictional Victorian-era river port, autumn 1891. A city of embankments under construction, tidal mudflats, brickfields, and a new police headquarters rising over the water.

**Premise:** Parcels of human remains are turning up across the Riverside district. The press insists it is the work of a famous killer; the police insist otherwise. Someone is depositing the pieces deliberately — a macabre trail across the city — and the night watch must catch them before the last parcel is placed.

**The Fugitive — "The Parceller"**
Never shown. Represented by a faceless top hat and an outline in fog. No backstory is given in-game; mystery is the character.

**The Inspectors (original cast)**

| Priority | Name | Role | Personality |
|---|---|---|---|
| 1 | **Inspector Maud Hollins** | Detective, river division | Methodical, keeps the ledger |
| 2 | **Constable Ezra Penhallow** | Beat constable | Knows every alley; fast on foot |
| 3 | **Dr. Silas Varnum** | Police surgeon | Reads evidence; slow but precise |
| (helper) | **Bramble** | Hollins' tracking terrier | Optional companion tile |

Tone: grim but not gory. Violence is implied through newspapers, coroner's notes and evidence objects — never depicted on screen. (See Art Direction §7, Content Boundaries.)

---

## 3. Core Loop

```
SETUP ─► ROUND (×3) ─────────────────────────────────────────────► END
           │
           └─ TURN (≤15 per round)
                1. NIGHTFALL     Fugitive secretly moves 1 step (or plays a Special Move)
                2. THE NET       Inspectors move 0–2 crossings each, in priority order
                3. THE ASKING    Each Inspector: SEARCH adjacent nodes OR ARREST one node
                → if Fugitive reached a Drop Site this turn and wasn't arrested:
                   reveal it, round ends, traces clear, move counter resets
```

The Fugitive must place **4 parcels** (the starting Drop Site + 3 more). The opening Drop Site is revealed for free, so the game is **3 rounds** of pursuit.

---

## 4. Rules (Authoritative Spec)

### 4.1 Board topology

The map is a graph with two node types:

| Node | Used by | Notes |
|---|---|---|
| **Location** (numbered circle) | Fugitive only | ~190 locations. Three subtypes, see below. |
| **Crossing** (small square) | Inspectors only | Sits between locations on street segments. Some are **Muster Points** (gold border) used for Inspector deployment. |

**Edges** are street segments (dotted lines). A segment chain alternates Location ↔ Crossing ↔ … Two locations are *adjacent* for the Fugitive if connected by a street path that passes through crossings but no other location.

**Location subtypes**

| Subtype | Colour code | Can be a Drop Site? | Special |
|---|---|---|---|
| Open | Pale | **Yes** | — |
| Guarded | Dark | No | Typically the dense central quarter |
| Waterside | River-teal | No | Endpoints for the Skiff special move |

**Districts:** the map is split into **4 quadrants** (NW, NE, SW, SE). Drop Sites must be one Open location per quadrant.

**Blocks:**
- *House block* — a region fully enclosed by streets containing no Waterside locations. Enables the Cut-through move.
- *Water block* — a region enclosed by streets and shoreline containing Waterside locations. Enables the Skiff move.
- Shoreline edges (teal dotted lines) are **not traversable**.

### 4.2 Setup

1. Assign roles. Recommend the most experienced player as Fugitive.
2. Fugitive secretly selects 4 Drop Sites (1 Open location per quadrant). The game locks them in.
3. Fugitive receives: 4 Parcel markers, 15 Trace markers, Special Move tiles (2× Cab, 2× Cut-through, 2× Skiff).
4. Inspectors divide the three Inspector characters among themselves (all three are always in play).
5. Inspectors place each figure on a **different Muster Point**.
6. Fugitive chooses which Drop Site is the **starting site**; a Parcel marker is revealed there. Move counter set to 0.

### 4.3 Phase 1 — Nightfall (Fugitive)

- Move from current location to an **adjacent location** (any subtype).
- **Must move.** Cannot stay put.
- Cannot pass through a crossing **occupied by an Inspector** (except via Cab).
- If no legal move exists, **the Fugitive loses**.
- Instead of a normal move, the Fugitive may play **one** Special Move (§4.6).
- Move counter advances by the number of moves consumed (1, or 2 for a Special Move — see 4.6).
- If the counter would exceed 15 without reaching a new Drop Site, **the Fugitive loses**.

### 4.4 Phase 2 — The Net (Inspectors)

- Inspectors act in **priority order** (1 → 2 → 3).
- Each moves **0, 1 or 2 crossings** along streets, ignoring locations.
- May pass through other Inspectors but **may not end** on an occupied crossing.

### 4.5 Phase 3 — The Asking (Inspectors)

In priority order, each Inspector chooses **one** action. The *range* is every location directly connected to that Inspector's crossing.

**Search**
- Name adjacent locations **one at a time**, in any order.
- If a named location appears anywhere in the Fugitive's path **this round** (including the round's starting Drop Site), a **Trace** marker is placed there and the Search ends immediately.
- Otherwise continue until a Trace is found or all adjacent locations are named.
- Traces reveal *where*, never *when*.

**Arrest**
- Name **exactly one** adjacent location.
- If it is the Fugitive's **current** location → **Inspectors win**.
- Otherwise nothing is revealed.

### 4.6 Special Moves

Each tile is single-use for the whole game. Using one is announced publicly (tile placed against the turn number on the move track). A Special Move **cannot** be used to enter the next Drop Site.

| Tile | Effect | Move cost | Count |
|---|---|---|---|
| **Cab** | Two consecutive adjacent moves in one turn. May pass through occupied crossings. The two destinations must differ from each other and from the start. | 2 | 2 |
| **Cut-through** | Move from the current location to *any* location on the perimeter of the same house block. | 2 | 2 |
| **Skiff** | From a Waterside location, move to any other Waterside location in the same water block. | 2 | 2 |

> **Design note (move cost):** the source rules' worked examples show the move token covering two track spaces for every special move. Fogbound adopts that explicitly: every special move consumes 2 of the 15 moves. This is the key cost that stops special moves from being pure upside. Flag for playtest.

Both Cab destinations are written to the Fugitive's path, so **both can be found by Search**.

### 4.7 End of round

At the end of Phase 3 on a turn where the Fugitive entered a new Drop Site and was not arrested:
1. Fugitive reveals the Drop Site; Parcel marker placed.
2. All Trace markers removed (Parcels remain).
3. Used Special Move tiles discarded.
4. Move counter → 0. New path row begins at the revealed Drop Site.

Entering any unrevealed Drop Site always ends the round — the Fugitive cannot pass through one silently. *(Clarification: the source rules state the round ends when the Fugitive moves onto "another Discovery Location"; Fogbound treats this as automatic to simplify the UI. Playtest whether an opt-out increases bluff.)*

### 4.8 Victory

| Winner | Condition |
|---|---|
| Fugitive | 4th Parcel placed. |
| Inspectors | Successful Arrest, **or** Fugitive exceeds 15 moves in a round, **or** Fugitive has no legal move. |

---

## 5. Optional Rules / Difficulty Modifiers

Exposed in the lobby as toggles. Defaults in **bold**.

### Aids to the Fugitive

| Toggle | Effect | Default |
|---|---|---|
| **Fog of the Press** | Special Move tiles are placed face-down; type revealed at round end. | Off |
| **Ink & Rumour** | At the start of each new round, reclaim 1 used Cut-through or Skiff. | Off |
| **False Leads** | For every 5 Traces revealed in a round, gain 1 False Lead (max 3). At the start of Phase 3, place one on any non-Drop-Site location: it cannot be Searched or Arrested this round. Unused leads expire at round end. | Off |

### Aids to the Inspectors — "Shoe Leather"

Each Inspector gains a **once-per-game** ability. Original Fogbound abilities:

| Inspector | Ability |
|---|---|
| **Hollins** (1) | *Requisition:* Move any other Inspector to a crossing adjacent to Hollins. That Inspector may not move, Search or Arrest this turn. |
| **Penhallow** (2) | *Short Cut:* Move up to 4 crossings this turn instead of 2. |
| **Varnum** (3) | *Post-mortem:* After a successful Search, also learn whether that Trace is from the first or second half of the current round (moves 1–7 / 8–15). |
| **Bramble** (Hollins' helper tile) | Either move Hollins 1 extra crossing (but then Hollins may not act), **or** continue Searching all adjacent locations even after a Trace is found. |

### Reinforcements (expansion content)

Two extra Inspectors who can replace any base Inspector when Shoe Leather is on:
- **Sergeant Okafor** (4): *Dragnet* — on Arrest, name every adjacent location.
- **Miss Tull, the clerk** (5): *Paper Trail* — instead of acting, name any Open location; if it is an unrevealed Drop Site, Inspectors win.

---

## 6. Map Design

**Name:** Riverside, Ashcombe.

**Targets** (tunable; source-genre benchmark in parentheses):

| Metric | Target |
|---|---|
| Locations | 180–200 (≈189) |
| Crossings | ~200 |
| Muster Points | 6, clustered in the centre |
| Open / Guarded / Waterside split | ≈ 60% / 30% / 10% |
| Average location degree | 3–4 |
| Water blocks | 3 (main river + 2 docks/inlets) |

**Layout principles**
- A **dense, guarded core** (the civic quarter around the new police HQ) where Inspectors start — the Fugitive must break out of it early or route around it.
- A **broad river** along one side crossed by **few bridges**; bridges are natural choke points that Inspectors will block.
- **Open locations cluster near the edges**, so Drop Sites pull the Fugitive outward while Inspectors hold the centre.
- At least two Drop-Site-eligible locations per quadrant should be **≥ 12 moves apart** via shortest path, so 15-move rounds stay tense.
- Every house block used for Cut-through should contain 4–8 locations.

**Validation (automated, in the map tool):**
- Graph is connected for both node types.
- Shortest path between any two candidate Drop Sites in different quadrants ≤ 15.
- No location has degree < 2.
- Block membership computed from polygons, not hand-tagged.

---

## 7. Digital Adaptation

### 7.1 Modes

| Mode | Description |
|---|---|
| **Pass-and-play** | One device. Fugitive's screen is hidden behind a "hand-off" curtain each phase. |
| **Online** | 1–4 humans; server is authoritative and holds the Fugitive's path. |
| **Solo vs. AI** | Play either side. Ships with AI for both. |
| **Tutorial** | Scripted 1-round chase per side. |
| **Daily Case** | Fixed seed + fixed Drop Sites, play as Inspectors vs AI, global leaderboard by turns-to-arrest. |

### 7.2 Hidden information

- The Fugitive's path, Drop Sites and current location **never leave the server** in online play. Clients only receive public events (Trace placed, Special Move used, Arrest failed).
- Search/Arrest are resolved server-side; this removes the honesty problem of the physical game (and rules disputes).
- Pass-and-play: path encrypted in memory; Fugitive view requires an explicit "I am the Fugitive" tap.

### 7.3 Inspector UX — deduction support

The physical game makes Inspectors do this in their heads. Fogbound offers **opt-in** helpers, each a lobby toggle:

1. **Pencil layer** — shared freehand drawing and node tagging ("maybe", "ruled out").
2. **Reach heatmap** (*Assist* difficulty only) — shades locations the Fugitive could plausibly occupy given all public info. Off by default; it trivialises play.
3. **Move-track timeline** showing special-move usage by turn.
4. **Pings** — tap a node to highlight it for teammates with a short label.
5. **Plan-then-commit** — Inspectors drag ghosts, discuss, then one "Commit Net" button executes all moves in priority order.

### 7.4 Fugitive UX

- **Route planner** — drag a path; shows move count to each Drop Site and flags paths blocked by current Inspector positions.
- **Danger tint** on locations within Arrest range of an Inspector next turn.
- **Ledger** — the path record, styled as a notebook page.
- Special Move cards show valid destinations on hover.

### 7.5 AI

**Fugitive AI**
- Maintains the Inspectors' belief state (set of locations consistent with public info) and chooses moves that maximise belief entropy while keeping a feasible path to a Drop Site within remaining moves.
- Difficulty dials: lookahead depth, willingness to double back, special-move timing.

**Inspector AI**
- Tracks the exact candidate set (consistent with all Search results, traces, failed arrests, blocked crossings, special-move announcements).
- Scores moves by expected candidate-set reduction; Arrests when one location holds > X% of probability mass.
- Difficulty dials: candidate tracking fidelity (perfect vs. noisy), coordination.

### 7.6 Turn timers (online)

Fugitive 60s, Inspector team 120s per phase; configurable; pause in private lobbies.

---

## 8. Progression & Meta (light)

No power progression — balance is sacred. Unlockables are cosmetic and narrative:
- **Case Files** — newspaper clippings and coroner's notes unlocked by achievements; together they tell the Ashcombe story.
- **Ledger & figure skins**, map lighting variants (fog, rain, first frost).
- **Stats:** win rate per side, average Drop-Site distance, favourite special move.

---

## 9. Balance Levers

| Lever | Effect on Fugitive | Notes |
|---|---|---|
| Max moves per round (15) | ±1 ≈ significant | Primary tuning knob |
| Inspector move range (2) | Larger = harder for Fugitive | Keep at 2 |
| Special Move count (2/2/2) | More = easier | |
| Special Move cost (2 moves) | Lower = easier | Test 1 vs 2 |
| Search stops on first Trace | Removing stop = much harder for Fugitive | Bramble exploits this once |
| Drop Site eligibility (Open only) | More Open nodes = easier | Map-level |

**Success target:** ~50% Fugitive win rate among experienced players with no optional rules; Shoe Leather and Fugitive aids used as handicaps.

---

## 10. Scope & Milestones

| Milestone | Content |
|---|---|
| **M1 Paper prototype** | Printable map + rules; 20 playtests. |
| **M2 Graybox** | Graph engine, hot-seat play, map validation tool. |
| **M3 Vertical slice** | Final art for one quadrant, full UI, tutorial, Inspector AI. |
| **M4 Alpha** | Full map, online play, Fugitive AI, all optional rules. |
| **M5 Beta / Launch** | Daily Case, Case Files, localisation (EN, IT, DE, FR, ES). |

**Tech suggestion:** Unity or Godot client; authoritative lightweight server (Node/Go) holding hidden state; map stored as JSON graph (`locations[]`, `crossings[]`, `edges[]`, `blocks[]`, `quadrants[]`).

---

## 11. Appendix — Mapping to Source-Genre Rules

For traceability against the reference rulebook studied.

| Fogbound | Whitehall Mystery equivalent |
|---|---|
| Fugitive / The Parceller | Jack |
| Inspectors (Hollins/Penhallow/Varnum) | Investigators (yellow/blue/red) |
| Location (Open/Guarded/Waterside) | Numbered circle (white/black/blue) |
| Crossing / Muster Point | Crossing / yellow-bordered Crossing |
| Drop Site / Parcel marker | Discovery Location / red marker |
| Trace marker | Clue marker |
| Search / Arrest | Look for clues / Execute an arrest |
| Cab / Cut-through / Skiff | Coach / Alley / Boat |
| Nightfall / The Net / The Asking | Escape in the Night / Hunting the Monster / Clues and Suspicion |
| Shoe Leather | Roll Up Your Sleeves |
| Fog of the Press / Ink & Rumour / False Leads | Murderer at Large / Newspaper Fabrications / False Clues |
| Bramble | Smoker |
| Reinforcements (Okafor, Tull) | Reinforcements (green, brown) |

**Open questions carried from the source rulebook**
1. The rulebook does not print the blue and red Investigators' tile abilities legibly; Fogbound's Penhallow/Varnum abilities are original designs and need playtesting.
2. Special-move cost of 2 is inferred from the worked examples, not stated in text.
3. Whether entering a future Drop Site is mandatory to declare — Fogbound says yes (§4.7).
