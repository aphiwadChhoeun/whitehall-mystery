# Fogbound: Riverside paper prototype

This is a printable, playable map of Riverside, Ashcombe, made for the first paper milestone (GDD §10, M1).
The map is generated from a seed by [generate.mjs](generate.mjs), checked against the targets in GDD §6, and drawn by [render.mjs](render.mjs). The look follows ArtDirection.md.

## What to print

| File (in `out/`) | Use |
|---|---|
| `fogbound_map_poster_544x620mm.pdf` | Best option. One sheet for a print shop or a large-format plotter. |
| `fogbound_map_A4_tiles.pdf` | Home printing on 8 A4 landscape sheets (2 columns × 4 rows, 10 mm overlap). Each sheet is labelled A1–D2 and says which edge to trim. |
| `fogbound_map_A3_overview.pdf` | The map at about 51% scale. Use it as a reference copy, or play on it with small tokens. |
| `fogbound_ledger_and_components_A4.pdf` | Page 1: two Fugitive's ledgers. Photocopy one per game. Page 2: cut-out pieces (6 Special Move tiles, Inspector pieces, 15 Traces, 4 Parcels, 3 False Leads). |
| `preview.png` | Screen preview of the board. |
| `map.json` | The full map as data: locations, neighbours, crossings with their search ranges, blocks and water blocks. The digital build can use it as its starting map. |
| `report.txt` | Validation results and statistics. |

**Print at 100% / "Actual size".** Don't use "fit to page", or the tiles won't line up.

**Extra things you need:** a pencil, a screen for the Fugitive (a standing folder works), and one counter for the Fugitive on the move track.

## Reading the board

- **White circle (Open):** may be chosen as a Drop Site. Drop Sites must be one per quadrant, and the dashed lines split the quadrants.
- **Dark circle (Guarded):** never a Drop Site. These cluster around the New Police HQ.
- **Teal double-ring circle (Waterside):** Skiff stops. A Skiff moves within one stretch of river, between two bridges or between a bridge and the map edge.
- **Small square (Crossing):** Inspectors stand here. An Inspector can search or arrest at every circle joined to its square by a dotted line.
- **Amber-bordered square (Muster Point):** there are six. Each Inspector starts on a different one.
- **Hatched block:** a Cut-through block. Dotted blocks touch Waterside locations, so they don't count.
- **Teal dashed line at the map edge:** shoreline. Nobody can cross it.
- **Fugitive adjacency:** two circles are adjacent if they share a crossing. If an Inspector stands on that crossing, the Fugitive can't take that route, except by Cab.

## Regenerating

You need Node 18 or later. There are no npm dependencies. Chrome or Edge is used to print the PDFs.

```powershell
node generate.mjs 1891   # tries seeds from 1891 until every check passes; writes out/map.json + report.txt
```

```powershell
node render.mjs --png    # redraws the board, ledger and pieces, and prints every PDF
```

The current map is seed **1892**. Seed 1891 failed a check.

## Validation (seed 1892)

All hard checks pass:
- 189 locations
- Both movement graphs are connected
- Every location has at least 2 streets
- The map is planar
- 6 Muster Points
- Every water block has at least 2 Waterside locations
- Every quadrant has at least 15 Open locations
- No house block has more than 8 locations

| Stat | Value |
|---|---|
| Open / Guarded / Waterside | 113 / 57 / 19 (60% / 30% / 10%) |
| Crossings | 256 (31 of them junctions reaching 3–4 circles) |
| Average Fugitive neighbours | 3.6 |
| Average circles in an Inspector's range | 2.15 |
| House blocks | 86 (half have 3 locations, the rest 4–8) |
| Open pairs in different quadrants reachable in ≤ 15 moves | 88% (longest is 22) |

## Where it differs from the GDD (things to playtest)

1. **Not every Drop Site combination can be finished.** GDD §6 asks for every pair of candidate Drop Sites in different quadrants to be within 15 moves. 12% of pairs are 16–22 moves apart. The Fugitive must plan a route the clock allows, which is a real skill test. The digital version can warn about this when Drop Sites are locked in. Either relax §6 or shrink the map.
2. **There are more crossings than planned:** 256 against about 200 in the GDD. Most crossings sit between just two circles, which keeps searches narrow (2.15 circles each on average). If Inspectors struggle, raise `STAR_CHANCE` in `generate.mjs` to make more junctions.
3. **Many house blocks are small.** About half have only 3 locations, against the GDD's 4–8, so a Cut-through often moves you just one step sideways. Watch whether it still feels worth a tile.
4. **The river is crossed only at the three bridges.** That makes the south bank (Brickfields / Old Wharf) a strong place to hide once the Fugitive is across. Track how often a round is decided at a bridge.

## Suggested first playtests

- Run 5 games with each person playing the Fugitive once, using no optional rules. Record who wins, how many turns it takes, and which Special Moves get used.
- Log which bridges the Inspectors block in round 1.
- If the Fugitive wins more than 70% of games, try adding the "Shoe Leather" abilities before you change the map.
