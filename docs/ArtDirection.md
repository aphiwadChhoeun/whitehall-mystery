# FOGBOUND — Art Direction

**Companion to:** `GDD.md`
**Document status:** v0.1 draft — 2026-12-19

---

## 1. Direction in One Line

> **"A surveyor's map, read by lamplight, while something moves in the fog."**

Fogbound looks like evidence on a detective's desk: a hand-drawn civic survey of a river city, annotated in pencil, lit by a single warm lamp against cold night. The map is calm and legible; the dread comes from the light, the fog and the empty spaces between nodes.

### Differentiation from the reference

The reference game studied (*Whitehall Mystery*) uses a sepia parchment map, a midnight-blue grunge cover with photographic silhouettes, cobalt-ink engravings and blue ink splatter. Fogbound deliberately goes elsewhere:

| Reference look | Fogbound look |
|---|---|
| Sepia parchment, uniform | Cool slate-and-bone survey paper, lit warm by a lamp pool |
| Cobalt ink / blue splatter as accent | **Signal amber** (lamplight) + **oxblood** (evidence) accents |
| Photo-grunge silhouettes | Painted, graphic silhouettes with soft volumetric fog |
| Blue-engraved portraits | Graphite-and-wash character studies on index cards |
| Script logotype with ink blot | Condensed engraved serif with a lamplit cut-out |

---

## 2. Pillars

1. **Legibility first.** ~190 locations must be readable on a tablet. Atmosphere never costs readability of numbers, edges or node types.
2. **Light is information.** Warm light = what Inspectors know or control. Darkness and fog = the unknown. The Fugitive's view inverts this.
3. **Evidence, not gore.** Horror is conveyed through objects, documents and absence. Nothing graphic is ever shown.
4. **Hand-made restraint.** Everything should look drawn, printed or written by a person in 1891 — but rendered cleanly, without grunge overload.

---

## 3. Colour

### 3.1 Core palette

| Token | Hex | Use |
|---|---|---|
| `ink-night` | `#141A22` | Backgrounds, deepest shadow, Fugitive UI base |
| `slate` | `#2E3A46` | Panels, frames, Guarded location fill |
| `fog` | `#8E9AA4` | Fog volumes, disabled states, secondary text on dark |
| `bone` | `#E6DFCF` | Map paper, Open location fill, primary text on dark |
| `river` | `#3F7F86` | Water, Waterside location fill |
| `lamp` | `#F2A93B` | **Inspector accent**, Muster Points, selection, Traces |
| `oxblood` | `#8C2A2A` | **Fugitive accent**, Parcels / Drop Sites, Arrest outcomes |
| `pencil` | `#5B5550` | Street lines, annotations, map labels |

### 3.2 Rules

- `lamp` and `oxblood` are **reserved for game-state meaning**. Do not use them decoratively.
- Inspector figures use distinct hue + shape so colour is never the sole cue:
  - Hollins — `lamp` amber, **circle** base
  - Penhallow — `#4E8FD1` constable blue, **square** base
  - Varnum — `#9A7BC2` mauve, **diamond** base
- Contrast: node numbers ≥ 4.5:1 against their fill at all zoom levels. Validate all palettes against deuteranopia/protanopia/tritanopia simulation; Open/Guarded/Waterside must be distinguishable by **value** and **border style** as well as hue.

### 3.3 Lighting moods (map variants)

| Mood | Key | Notes |
|---|---|---|
| **Fog (default)** | Low cool ambient, warm lamp pools | Shipping look |
| Rain | Wet specular on streets, darker paper | Cosmetic unlock |
| First Frost | Higher key, blue-white rim | Cosmetic unlock |
| Gaslight Gala | Warmer, more lamps lit | Event skin |

---

## 4. The Map

The map is the game. It gets 50% of the art budget.

### 4.1 Rendering approach

- **Base:** a top-down survey drawing of Riverside, Ashcombe — building footprints in fine hatching, street names in small engraved caps, the river in flat `river` with sparse contour ripples.
- **Gameplay layer** (always on top, vector, resolution-independent): locations, crossings, street segments, shoreline barriers.
- **Atmosphere layer:** animated fog volumes and lamp pools, beneath the gameplay layer and never over numbers.

### 4.2 Node design

| Element | Shape | Fill | Border | Number |
|---|---|---|---|---|
| Open location | Circle, 1.0u | `bone` | 1.5px `pencil` | `ink-night` |
| Guarded location | Circle, 1.0u | `slate` | 1.5px `ink-night` | `bone` |
| Waterside location | Circle, 1.0u | `river` | double ring, `bone` | `bone` |
| Crossing | Square, 0.35u | `pencil` | — | — |
| Muster Point | Square, 0.45u | `ink-night` | 2px `lamp` | — |
| Street | Dotted line, 2px | `pencil` | — | — |
| Shoreline barrier | Dashed line, 2px | `river` lightened | — | — |

- Numbers: tabular figures, condensed serif (see §6), sized so the smallest renders ≥ 11px on a 10" tablet at default zoom.
- Hover/focus: node lifts with a soft `lamp` halo; adjacent nodes get a faint ring.

### 4.3 Markers

| Marker | Look |
|---|---|
| **Trace** | A translucent amber glass disc with a pencilled question mark; slight glow. |
| **Parcel** (Drop Site) | A wax-sealed bundle icon in `oxblood` on a dark disc. Never anatomical. |
| **False Lead** | A torn newspaper scrap pinned over the node. |
| **Failed Arrest** | Brief handcuff stamp that fades to a small `fog` cross. |

### 4.4 Districts & blocks

- Quadrant boundaries shown as faint survey grid lines with district names in the margin (*Chandler's Reach, Old Wharf, Kingsmill, Brickfields*).
- House blocks highlight with a hatched `lamp` tint only when a Cut-through is being previewed; water blocks likewise in `river` for Skiff.

### 4.5 Landmarks (hand-painted vignettes, non-interactive)

The new police HQ under scaffolding (map centre), a swing bridge, the gasworks, a brickfield kiln, a dock with moored barges, a church spire. Each sits *between* nodes, painted at low contrast so it never competes with gameplay.

---

## 5. Characters & Figures

### 5.1 Style

- **Portraits:** graphite and grey wash on aged index cards, one spot colour (the character's hue) as a ribbon or tab. Three-quarter view, neutral expression, period-accurate clothing.
- **Board figures:** stylised 3D "tabletop miniatures" with painted finish, rendered top-three-quarter. Read at 48px by silhouette alone.

### 5.2 Cast sheet

| Character | Silhouette hook | Props |
|---|---|---|
| **Hollins** | Long greatcoat, bowler, notebook raised | Ledger, pencil |
| **Penhallow** | Custodian helmet, cape, mid-stride | Bullseye lantern, whistle |
| **Varnum** | Stooped, frock coat, spectacles | Medical bag |
| **Bramble** | Wiry terrier, nose down | Leash trailing |
| **The Parceller** | **Never shown in full.** Top hat and coat edge dissolving into fog. | A wrapped bundle under one arm |

### 5.3 The Fugitive's presence

The Fugitive's figure only appears on the **move track** and in the Fugitive's private view. On the public map, the Fugitive is communicated purely through absence: fog that thickens subtly on the Fugitive's turn, a lamp that gutters, a distant sound.

---

## 6. Typography

| Role | Typeface direction | Example usage |
|---|---|---|
| **Display / logotype** | Condensed engraved serif, high contrast, small caps | Title, round headers ("THE SECOND PARCEL") |
| **UI** | Humanist sans with tabular figures | Buttons, menus, tooltips |
| **Node numbers** | Condensed serif, tabular, bold | Map |
| **Ledger / handwriting** | Restrained copperplate hand, used sparingly | Fugitive path, Inspector notes |
| **Newsprint** | Victorian news serif | Case Files, round intros |

Prefer open-licence families (e.g., OFL) so localisation (EN/IT/DE/FR/ES) is covered; the handwriting face must support accented Latin.

### Logotype

"FOGBOUND" in condensed engraved caps, the counters of the O's lit `lamp` as if by a lamp behind paper, with fog bleeding across the lower third of the letters.

---

## 7. Content Boundaries

- **No** depiction of bodies, body parts, wounds or blood.
- Remains are referenced only as **wrapped parcels**, documents, and investigators' reactions.
- No real historical victims or suspects are named or depicted.
- Newspapers may be lurid in headline tone; imagery stays restrained.
- Age-rating target: PEGI 12 / ESRB T.

---

## 8. UI

### 8.1 Frame concept: "The Desk"

The map sits on a dark wooden desk seen from above. UI panels are desk objects:

| Panel | Object |
|---|---|
| Inspector character cards | Index cards clipped to the map edge |
| Move track | Brass rule along the bottom edge with 15 engraved stops |
| Special Moves (Fugitive) | Playing-card-sized tiles in a leather wallet |
| Fugitive ledger | Small notebook, opened only on the Fugitive's private screen |
| Chat / pings | Pencilled margin notes |
| Menus | Case folder with tabbed dividers |

Keep skeuomorphism to frames and transitions; all interactive controls remain flat, large and clearly labelled (min 44×44pt touch targets).

### 8.2 Role-specific views

| | Inspector view | Fugitive view |
|---|---|---|
| Light | Warm lamp pools around each Inspector | Cold; the map is darker, Inspectors' **arrest ranges** glow `lamp` as danger zones |
| Accent | `lamp` | `oxblood` |
| Overlay | Pencil layer, pings, timeline | Path line in `oxblood` ink, Drop Sites circled |

### 8.3 Pass-and-play hand-off

A full-screen "closed folder" with the next role's name and a hold-to-open button. No game information may be visible during hand-off.

### 8.4 Iconography

Single-weight engraved line icons on a 24px grid: magnifier (Search), handcuffs (Arrest), cab, lantern (Cut-through), rowboat (Skiff), parcel, trace disc, whistle (end turn). Original drawings only — do not trace reference-game icons.

---

## 9. Motion & VFX

| Event | Treatment | Duration |
|---|---|---|
| Fugitive turn | Fog drifts across the map; lamps flicker | 1.2s |
| Inspector move | Figure slides along streets, crossings tick | 0.3s / crossing |
| Search — no trace | Pencil tick-mark over node, fades | 0.4s |
| Search — trace found | Amber disc drops with a glass "clink", short ripple | 0.6s |
| Arrest — miss | Handcuff stamp, fade to `fog` cross | 0.5s |
| Arrest — hit | Lamps snap on across the map, fog clears, Fugitive revealed, whistle | 2.5s |
| Parcel revealed | Map dims; `oxblood` wax seal stamps; newspaper headline slides in | 2.0s |
| Special Move used | Tile flips onto the move track; brief vignette (cab wheels, lantern swing, oar splash) | 0.8s |

Respect a **Reduce Motion** setting: replace all of the above with cross-fades.

---

## 10. Audio Direction (brief)

- **Bed:** low strings, distant river and city ambience, church bells marking the hour (= rounds).
- **Inspector theme:** steady, procedural — pizzicato, clock-like.
- **Fugitive cues:** breath, footsteps on wet cobbles, muffled.
- **Stingers:** police whistle (arrest), glass clink (trace), wax-seal thud (parcel).

---

## 11. Asset List (MVP)

| Category | Items |
|---|---|
| Map | Base survey painting (4K, layered), gameplay vector layer, 4 landmark vignettes, fog/lamp FX |
| Figures | 3 Inspectors + Bramble + Parceller (3D or 2.5D), 3 states each (idle, move, act) |
| Portraits | 5 index-card portraits (+2 Reinforcements later) |
| Tiles/Markers | Cab, Cut-through, Skiff (front/back), Trace, Parcel, False Lead |
| UI | Desk frame, move track, card frames, folder menus, 20 icons |
| Narrative | 12 Case File documents, 6 newspaper front pages |
| Marketing | Key art (Parceller silhouette on a bridge, Inspectors' lamps converging), logotype, store capsules |

---

## 12. Reference Mood (for the art team to gather)

Gather from public-domain and licensed sources — do **not** reuse imagery from the reference board game:

- 19th-century Ordnance Survey and insurance-plan maps (hatching, lettering).
- Atkinson Grimshaw–style nocturnes (moonlit wet streets, gas lamps).
- Victorian police notebooks, coroner's inquest forms, period newspaper layouts.
- Thames embankment construction photography, c. 1870–1890.
- Modern references for clarity: board-game digital adaptations with dense maps, transit diagrams.

---

## 13. Open Questions

1. 3D miniatures vs. 2.5D painted tokens for figures — decide at M2 based on tablet performance.
2. Does the Fugitive view need a separate map skin, or is lighting inversion enough?
3. Final typeface selection and licence check.
