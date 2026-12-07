# Synthwave City 64k beside the original

Task T15's record (`plans/T15-fidelity-pass.md`), 2026-12-07. Every reference view of
`tools/ref/views.json` rendered from this build beside the original (commit `9e8f90c`), opened and
described. The similarity number is the compare tool's guide (`tools/ref/README.md`), never a
verdict; the words are what was seen.

**Re-rendered by T16 (2026-12-07)** from the final tree, with 16 picture switches back on: `pairs/` and
`sheets/` now show T16's release; the pair table below has T16's similarity beside T15's, and the
lines a switch turned on made false are corrected. `switches/`, `billboards/` and `findings/` are
T15's pictures as they were.

## How the pictures were made

- `npm run compare -- --view <every view> --out .tmp/T15/final`: the stored reference picture of
  the original on one side, this build's dev harness on the other, at the view's seed (1984),
  camera, time (10 s), mood and tier, in Chromium on the RTX 4070 SUPER. The tree was the committed
  one: T15 changed no source file in the end (M0 was taken out again, no retune was made; see the
  plan). The release's feature switches as they stand in `src/features.ts` (42 off).
- T16 rendered every pair again the same way (`npm run compare -- --view <name> --out .tmp/T16/pairs`,
  the three phone extras with `--phone`, against the original rendered live) from its final tree:
  25 switches off, among them 15 picture switches (the ranking below says which).
- Desktop views are 1280 x 720 at High, the original above and this build below; phone views
  (`-phone`) are 448 x 998 at Medium, the original left and this build right.
- Re-encoded as JPEG, quality 85, in headless Chromium (`.tmp/T15/tojpg.mjs`), because the PNG
  pairs came to 59 MB. Fine detail survives; the similarity numbers were taken on the PNGs.

| Folder | What |
|---|---|
| `pairs/` | One pair per view of `views.json` (23), and `plaza`, `roof` and `low` on the phone viewport (`*-phone-extra.jpg`) |
| `sheets/` | A contact sheet per mood (`sunset`, `midnight`, `miami`) and one of the six phone pairs |
| `switches/` | The original, the release, and every picture switch on (or one at a time) for the squeeze's ranking |
| `billboards/` | M0's extra billboards: this build before and after beside the original (`*-before`, `*-after`); not in the tree, see below |
| `findings/` | Crops behind two of the findings (tail lamps, puddles on the phone) |

## The pairs

Rendered again by T16 (`plans/T16-squeeze.md`) on 2026-12-07 from the final tree, with the
release's switches as T16 left them (16 picture switches turned back on: ranks 1 to 10, 12 and 13
of the ranking below). The "T16" column is the similarity of those pictures; "Before" and "After"
are T15's, with 42 switches off. The "What differs" column is T15's text with every difference
removed that a switch turned on by T16 accounts for; what is left was checked against the contact
sheets (`sheets/`) and T16's on and off pictures of each switch (`shots/T16/m3/`, not in the
tree), not re-examined at full size view by view.

| View | Before | After | T16 | What matches | What differs (feature id) |
|---|---|---|---|---|---|
| `high` | 97.8 | 97.8 | 98.4 | Sun with its stripes, mountains, every megatower, beam and searchlight, the tower field, roof billboards, the avenue's river of traffic; since T16 the cloud streaks (SKY-08), the dotted horizon lights (SKY-11) and the colour fringing at the frame's edges | Nothing named |
| `away` | 97.8 | 97.8 | 98.3 | The three megatowers, their pillars, laser fans, the searchlights sweeping, the far city; cloud streaks and horizon lights since T16 | The band between the mountains and the far ground reads lighter and hazier here |
| `sun` | 96.6 | 96.6 | 98.0 | Towers, the big striped billboard, the plaza beacon pillar, the canyon of traffic, sky lanes | The orange searchlight at the left points at another angle (BEAM-03: T09's CCR 1 has landed since and all 140 lit beams matched; the cause of this one is not known); the pillar's glow is a little wider here |
| `canyon` | 96.8 | 96.8 | 98.9 | Both walls, their LED signs (chevron, concentric squares), the avenue of cars, the sun at the canyon's end; the right wall's glass and rooms since T16 (BLD-05, BLD-07) | A small green sign high on the left wall only in the original (T15); an extra ORBIT billboard over the avenue here (D-31) |
| `street` | 95.8 | 95.8 | 98.2 | Every tower, sign, person and car in its place, the neon curbs and lines, the wet road; since T16 the lit shop rooms with their neon shapes (BLD-14, BLD-15), the lamp post on the right (GND-17), glass and rooms in the upper windows (BLD-05, BLD-07) and the cars' lit skirts (STR-04) | A puddle in another place (GND-03, see below); the lamp post is straight where the original's bends over the road |
| `side` | 96.2 | 96.2 | 98.3 | The street from the sidewalk: people, cars, headlights and their reflections, the wire hologram up the street, the facade LED panel; shop fronts and lamp posts since T16 | The wire hologram is lavender here, cyan-white in the original (HOLO-12 ink); the road mirror is a little softer |
| `roof` | 95.9 | 95.9 | 99.1 | Every tower and its window pattern, crowns, trims, the canyon and the sun; since T16 the round tower's two LED ring signs (BLD-20), glass over rooms on the yellow facade (BLD-05, BLD-07, BLD-08) and the clouds | Nothing named |
| `plaza` | 96.5 | 96.5 | 97.9 | The wire solid with its inner solid, the light column, the plaza grid and rings, the buildings and their LED panels, the MIRA 9 billboards; shop fronts and the glassy facade since T16 | The original's bright floor ring under the column is not built (HOLO-13, D-26); here a round white glow stands in its place. The MIRA 9 billboard's motif is a waveform in the original and concentric rings here (HOLO-15 art) |
| `mega` | 97.2 | 97.2 | 98.1 | The megatower, its ticker ring, its displays, the right-hand holograms (eye), traffic streams, beams; the helipad ring on the near roof (BLD-26) and the glassy facades since T16 | Nothing named |
| `top` | 98.2 | 98.2 | 99.2 | The street grid from 2,400 m, every roof, the avenue rivers, the beams; the fringing since T16 | Nothing a viewer would find |
| `low` | 97.2 | 97.2 | 98.4 | The plaza grid, the avenue of traffic, the towers, the shop row; lamp posts and the glassy facade since T16 | The plaza's bright floor ring at the left only in the original (HOLO-13); an extra ORBIT billboard far down the avenue here (D-31) |
| `far` | 98.2 | 98.2 | 98.5 | The city's footprint, the ground grid to the horizon, sun, mountains, beams; horizon lights and the cloud streak since T16 | Nothing named |
| `edge` | 97.0 | 97.0 | 97.9 | The wire solid, the pyramid hologram, COSTA NEON and station billboards, the facade display, the hero ship; the helipad ring since T16 | The inner solid of the wire hologram has another shape at this instant (HOLO-12) |
| `foot` | 97.5 | 97.5 | 99.2 | The chevron display, the tower's windows and trims, sky traffic; since T16 the lamp post and its head (GND-17), reveals and rooms in the windows (BLD-05, BLD-08) and lit craft (AIR-04) | The cyan plant boxes on the right wall are one bar (BLD-25, `FEAT_BLD_PLANT` still off) |
| `high-midnight` | 97.7 | 97.7 | 98.3 | The moon disc and its stripes, the blue night grade, everything of `high` | The original's city is a little hazier |
| `away-midnight` | 97.5 | 97.5 | 98.1 | As `away`, in the night grade; horizon lights since T16 | The band under the mountains is lighter here. Sky and ground alone match (`--layers sky,ground,post`), so it comes from the city's far fade, not from the sky |
| `roof-midnight` | 95.6 | 95.6 | 98.8 | As `roof` | Nothing named |
| `sun-miami` | 96.9 | 96.9 | 98.3 | As `sun`, in Miami's pink grade | As `sun` |
| `high-miami` | 98.2 | 98.2 | 98.7 | As `high`; the cloud streaks across the whole sky since T16 | Nothing named |
| `low-miami` | 97.2 | 97.2 | 98.5 | As `low` | As `low` |
| `street-phone` | 97.4 | 97.4 | 98.3 | The street at Medium on the phone: the car ahead, tail lamps, towers, sky traffic, people; the lamp post since T16 | A dark purple patch on the right lane (a puddle reflecting the shop fronts, see "Handed over"); the panel high in the canyon shows another advert (HOLO-01: ads are packed once, at High's assignment) |
| `high-phone` | 98.1 | 98.1 | 98.9 | Sun, stripes, mountains, the tower field, beams; cloud streaks through the sun, horizon lights and the helipad ring since T16 | Nothing named |
| `canyon-phone` | 96.8 | 96.8 | 98.8 | Both walls, the avenue, the sun at its end, sky traffic; since T16 the lit hauler at top left (AIR-04) and the zebra crossings (GND-09) | Another advert on the far panel (HOLO-01) |
| `plaza` (phone) | | 96.5 | 97.0 | The column, the plaza, the LED panels; shop fronts since T16 | The base glow is round here, cut by the floor ring in the original (HOLO-13) |
| `roof` (phone) | | 96.8 | 99.6 | The tower, its crown sign, its window pattern; the windows split floor by floor (BLD-06) and the ring sign since T16 | Nothing named |
| `low` (phone) | | 97.1 | 96.7 | The avenue, traffic, plaza grid; zebra crossings and lamp posts since T16 | **The original's road carries vivid reflections of the lit facades in its puddles; here the puddles are dark purple patches** (GND-03 with the mirror's averaged windows, see "Handed over"); an extra ORBIT billboard here (D-31). The phone extras' originals are rendered live, so their numbers are not strictly comparable with T15's |

No `signature` feature is missing from any pair: the gradient, sun, stripes and mountains
(SKY-01, -02, -03, -09), the wet reflection and neon curbs (GND-03, -05), the massing, window
grid, lit pattern, colours, trim and megatower spine (BLD-01, -02, -03, -04, -10, -21), lamps and
far traffic (STR-08, -10), engine glow and trails (AIR-05, -09), megatower pillars and roof
searchlights (BEAM-01, -03) and the advert panels (HOLO-01) are in every pair whose camera can
see them.

## For the squeeze: the switched-off picture features a viewer misses most

Ranked by how soon a viewer who knows the original would see the loss, from the pairs above and
from renders with one switch on at a time (`switches/`; `.tmp/T15/switches.mjs` bundles the
harness with the bundler's `on` list, as the lab page does). With every picture switch on, the
street, side, roof, plaza, low, high, foot and mega pairs come very close to the original
(`switches/all-on-*.jpg`): what is left after that is the list under "Differences that remain".

| Rank | Switch | What the viewer misses | Pair that shows it |
|---|---|---|---|
| 1 | `FEAT_BLD_SHOP_ROOMS` (BLD-14), with `FEAT_BLD_SHAPES` (BLD-15) | Every shop front at street level is a flat pastel slab instead of a lit room with shelves and neon shapes. Seen in every street-level moment of the tour; the stranger took it for flying into a wall | `street`, `side`, `plaza`; `switches/street-one-switch-each.jpg` |
| 2 | `FEAT_HULL_DETAIL` (AIR-04) | A hauler, drone or car passing near is an unlit grey slab; the original's are lit (container bands, rails, canopies) | `switches/hull-detail-edge-t1061.jpg`, `switches/hull-detail-canyon-phone.jpg`, `canyon-phone` |
| 3 | `FEAT_BLD_ROOMS` (BLD-05), with `FEAT_BLD_GLASS` (BLD-07) and `FEAT_BLD_REVEAL` (BLD-08) | Near facades read as flat coloured squares instead of glass with rooms behind; the largest area of change in the frame (similarity moves 2.2 in `roof` with ROOMS alone) | `roof`, `foot`, `street`; `switches/roof-one-switch-each.jpg` |
| 4 | `FEAT_BLD_RING_SIGNS` (BLD-20) | The LED bands round the round towers, bold colour in every view that has one | `roof`, `roof-midnight` |
| 5 | `FEAT_SKY_CLOUDS` (SKY-08) | Cloud streaks across the sky in every view with sky in it; strongest in Miami and through the sun on the phone | `high-miami`, `high`, `high-phone` |
| 6 | `FEAT_GND_POSTS` (GND-17) | Lamp posts: their glows float in the air without them. Note the post here is straight; the original's bends over the road | `street`, `foot`, `low` |
| 7 | `FEAT_SKY_LIGHTS` (SKY-11) | The dotted line of distant city lights along the horizon | `far`, `away-midnight`, `high-phone` |
| 8 | `FEAT_BLD_BARS` (BLD-06) | Glazing bars: at phone size the windows run together into vertical strips | `roof` (phone) |
| 9 | `FEAT_BLD_HELIPADS` (BLD-26) | Purple rings on some roofs, seen from above | `mega`, `high-phone`, `edge` |
| 10 | `FEAT_CAR_TRIM` (STR-04) | Lit skirts and roof lines on cars and vans, near | `street` (crop `findings/street-tail-lamps.jpg`) |
| 11 | `FEAT_HERO_DETAIL` (AIR-10, -11, -12) | Containers, mast, fins on the six hero ships; only when one passes near. The handed-over "lighter freighter hull" is this switch's container tint (from the code; no hero ship was near in any pair) | none of the reference views |
| 12 | `FEAT_GND_ZEBRA` (GND-09), `FEAT_GND_STOP` (GND-10) | Crossings and stop bars at intersections, plainest on the phone | `canyon-phone`, `low` (phone) |
| 13 | `FEAT_CA` | Colour fringing at the frame's edges | every desktop pair, faintly |
| 14 | `FEAT_SWAY` | Craft bank and sway; motion only | none in stills |
| 15 | `FEAT_GND_POOLS` (GND-15) | Lamp light pools on the ground; faint | `street` |
| - | `FEAT_BLD_PLANT`, `FEAT_SKY_BAND`, `FEAT_GND_SLABS`, `FEAT_GND_FLOOR`, `FEAT_GRAIN`, `FEAT_BEACON`, `FEAT_BEAM_MOTES`, `FEAT_COAT`, `FEAT_WHEEL_RING`, `FEAT_BUS_WINDOWS`, `FEAT_PLUMES` | Not found in the eight views tried (similarity moved 0.1 or less, and nothing seen) | - |
| - | `FEAT_CRT` | A menu option, off by default in the original too: not a loss | - |

**What T16 did with the ranking** (`docs/SIZE.md`, M3): ranks 1 to 10 are on, then 12 and 13, which fit
where 11 (`FEAT_HERO_DETAIL`, about 300 bytes) did not; 11, 14 (`FEAT_SWAY`) and 15 (`FEAT_GND_POOLS`)
are off, with every unranked switch.

The squeeze's expectation that hero detail and the shop rooms rank near the top: the shop rooms
agree (first); hero detail does not, on these views. Hull detail, its neighbour, is what the
pictures put second.

## Handed over by earlier tasks, settled

| Item | How it ended |
|---|---|
| Tail lamps of the cars ahead weaker (T07) | **Explained, no change.** The sprite code is the original's (`tailColor() * 4`, the same `tailShow`, the same 2.4 px and 0.45 hold). With the street layer alone (`--layers sky,ground,street,post`) the lamps match the original's; the difference in the whole city comes from what is around them (the original's lit skirts, `FEAT_CAR_TRIM`, and reflections). A retune would make the isolated pair differ |
| Cars between 640 and 880 m dimmer (T07) | Explained: the lamps hand over to the far dots at 480 to 640 m here, 620 to 880 m in the original (T07's choice for frame cost). Closing it means moving the handover out, which adds near-list work on the phone tier; not done |
| Puddle shapes (T05) | Explained: the same field, thresholds and statistics as the original, but the lattice hash is this build's `hashu`, not the original's `sc_hash21`, so the puddles lie elsewhere. Closing it: the original's hash in the ground's `lattice` (code, T05) |
| Purple car-shaped smear at viewpoint 1 (stranger) | **A puddle reflecting the shop fronts across the street.** With buildings alone (`--layers sky,ground,buildings,post`) the patch is there; with the street layer alone it is not. It keeps its place on screen because puddles are fixed to the ground and viewpoint 1 rides with traffic (inferred for that camera; shown at the `street-phone` camera). It reads as a smear because the mirror draws windows at their zone average (T06's MIRROR program) and Medium blurs it half a mip more (GND-03): see `findings/low-phone-puddles.jpg` |
| Lamp post straight, the original's bent (T05) | Still true with `FEAT_GND_POSTS` on (`switches/street-one-switch-each.jpg`). Closing it: a bent arm in the post geometry (code, T05) |
| Car bodies two-sided (review 2) | Code, not a number: bodies and people share `state(TWO_SIDED)`; culling the bodies needs a `state(OPAQUE)` before the body draw and a check that the mesh winds one way in both passes. Seen only from inside a bus in free flight |
| Shop fronts a flat wall (stranger) | `FEAT_BLD_SHOP_ROOMS` and `FEAT_BLD_ROOMS` were off (first and third in the ranking above); both on since T16 |
| Freighter hull lighter purple (review 1) | The hull's base colour is the original's formula, line for line; the lighter look is the containers' tint, behind `FEAT_HERO_DETAIL` (eleventh in the ranking). Near haulers showed the larger gap (`FEAT_HULL_DETAIL`, second; on since T16, while hero detail stays off) |
| No wire solid at viewpoint 6 (stranger) | **The original has none there either.** Viewpoint 6's plaza for seed 1984 (4240, 5676) holds one site, a pillar: the plan's 75% draw for a wire hologram failed there, and the plan equals the original's (R2, golden digests). The column is the plaza's pillar, the rings its floor. The cone and floor ring under a solid are not built (D-26) |
| Station billboard art (Velvet, Starport, Obsidian), WebKit's flat gradient wordmarks | Art of the generator (D-10) and a WebKit canvas behaviour; code, not numbers. Seen here as well: MIRA 9's waveform is rings in this build |
| Beams' fill 70% of the original's | A cost figure for T14, not a picture difference: the beams match in every pair |
| Medium and High look the same on a desktop (stranger) | **They differ, as the original's do.** At ratio 1 the canvas size and draw calls are the same in both builds by design; the difference is density and fade: at the `high` camera, Medium lists 264 air entries against 590, 73 beams against 119, 68,640 triangles against 116,784, with the far fade at 1,900 to 2,400 m and no MSAA. The original at Medium beside this build at Medium: 97.7 (`.tmp/T15/tiers/`). Whether the app's Detail row applies the tier live was not checked here |
| Motion not checked with sequences | See "Motion" below |
| Switched off for the cap | The ranking above |

## Motion (M3)

- **Traffic, craft, adverts, displays and the beat against the original**: the `edge`, `street`
  and `plaza` cameras rendered from both builds at t = 23.7 s and t = 1061.3 s (`--t`, the
  original live). Every car, person, craft and the freighter is in the original's place at both
  times; the facade display and the dot-matrix sign show the same frame; the wire solid has the
  same turn. So lanes, craft routes, advert and display rates and the loop-clock beat run as the
  original's. This stands in for T08's unwritten `agree.mjs` at three instants, not over a
  whole loop.
- **The tour after the camera-first update order** (`--tour 1`, 8 frames of 1/60 s, phone size):
  0.62 m a frame (37 m/s) with steps equal to the millimetre, pitch steady, yaw turning slowly; no
  jump.
- **Shimmer at distance** (`high` camera at the phone's 448 x 998 and Medium, moving 0.62 m a
  frame, 4 frames, on the GPU and the software rasteriser): frame-to-frame change steady at 4.7 to
  5.0% of pixels on both renderers, no spike; the distant window grids hold their pattern frame to
  frame in an enlarged crop.
- **Far fade** (`far` camera flying 20 m a frame): change steady at 29.3 to 29.8% a frame; the
  ground's lit blocks beyond the city change evenly, nothing pops in.
- **The ripple drift's reversal at t = 2048 s** (ground and post, software rasteriser): from 2047.9
  across 2048 to 2048.1 the picture changes by 0.28% and 0.20% of pixels, exactly as across 2000;
  the reversal is invisible.
- Not done: the tile repeat from high altitude as a sequence (the `top` and `far` stills match the
  original), and a phone-display check of smoothness, which is the operator's.

## T03's open checks (post)

- **The real sky's gradient** (`--layers sky,post`, `away` camera, Midnight; the release's scene
  format A against `fmt=baa`): on the GPU and on the software rasteriser, at Medium and High, B adds
  about 3,950 steps larger than one level to A's 25,600 (stars included), keeps 99.8 to 100% of
  A's distinct levels per column, and differs from A by up to 3 levels (mean 0.13). By T03's rule
  B fails; the scene stays A (half float), as D-17 decided.
- **The mirror on the real ground** (`--layers sky,ground,buildings,post`, `street` camera; the
  release's mirror B, `fmt=aba`, against `aaa`): mean difference 0.21 to 0.24 levels, at most 4,
  on both renderers and both tiers; the software rasteriser repeats itself exactly. The
  difference is dither-like noise of 1 to 2 levels over the wet road, 4 only inside the brightest
  reflected streaks; no banding. Mirror B holds.
- **`sun`, `away`, `street`, `top` against the original**: in the table above. The sun's core
  burns with its stripes and the brownish tint above it in `high` as in the original.

## M0: more billboards (not in the tree)

The operator asked for a few more billboards (D-31). The extra mid-block billboards were built,
tested and measured, then taken out at the byte line; the orchestrator decides. In
`billboards/`: this build before (`*-before.jpg`) and with twice the original's chance of a
quarter-block banner after the original's sites (`*-after.jpg`), each beside the original. In
`canyon-after` an extra ORBIT billboard hangs across the avenue in mid view; in the others a few
small panels appear far down the canyons. Bytes, counts and why it stopped are in the plan
(Progress, M0).

## Differences that remain, and what closing each would take

| Difference | Closing it |
|---|---|
| Switched-off features (after T16: hero detail, sway, lamp pools and the unranked ones) | Bytes: `docs/SIZE.md` has each one's cost |
| Puddles on the phone read as dark patches (GND-03 with the mirror's zone-averaged windows) | Code and phone fill: lit windows in the MIRROR program (T06), or a sharper Medium reflection (T05); both add work in the phone's mirror pass |
| Puddles lie elsewhere than the original's | The original's `sc_hash21` lattice in the ground (code, T05) |
| The plaza's floor ring and cone (HOLO-13) | Not built (D-26); code in T10 |
| Straight lamp post | A bent arm (code, T05); `FEAT_GND_POSTS` is on since T16 |
| Adverts differ from the original's on Medium and Low | The original repacks the round robin per tier's density; this build packs once at High's assignment (T10, by design for live tiers). Code |
| A searchlight's angle in `sun` | Not known. T09's CCR 1 (the float64 seed) landed in the maintenance pass and all 140 lit beams then matched the original's origin and look values; this one light still stands at another angle in this view |
| Advert motifs (MIRA 9, the three station billboards) | The art generator (D-10), T10 |
| Car bodies two-sided | A state change per draw (code, T07) |

## Findings by feature id (M4)

Every pictured feature id of `docs/original/` (`picture.md`, `moving.md`: 115 ids), with its class
in the inventory (`?` where the inventory gives none), the end state its layer plan records, and
the pairs where the layer was looked at. **Bold**: the switch is off in the release, so the
feature is absent from the pictures, whatever the plan's state says. Audio, camera and app ids
(`behaviour.md`) are not pictures and are not judged here. Generated by `.tmp/T15/findings.mjs`
from the inventory, the plans and `src/features.ts`, then read against the pairs.

| Id | Feature | Class | End state (plan) | Looked at in |
|---|---|---|---|---|
| SKY-01 | gradient | signature | T04: kept: the original's formula and constants; also in the mirror | high, far, high-miami |
| SKY-02 | sun disc | signature | T04: kept: chord radius, +-0.75 px edge, colour ramp; also in the mirror | high, far, high-miami |
| SKY-03 | sun stripes | signature | T04: kept: same pulse, period, duty and 384 laps (through common's `laps`, exact over the loop); also in the mirror | high, far, high-miami |
| SKY-04 | sun halo | supporting | T04: kept; also in the mirror | high, far, high-miami |
| SKY-05 | bright stars + sparkles | supporting | T04: simplified: same grid, density, sizes, twinkle and arms, values from 2 hashu per cell (10-bit fields) instead of 10, so individual stars land elsewher | high, far, high-miami |
| SKY-06 | fine stars | supporting | T04: simplified: as SKY-05; clump noise from the packed-key value noise (8 hashu, not 24), same scale and offset; at Low the clump is a constant 0.5 (the o | high, far, high-miami |
| SKY-07 | star band | subtle | T04: **FEAT_SKY_BAND off in the release** (kept, with the packed-key noise; Low `band * 0.6` as the original's Low) | high, far, high-miami |
| SKY-08 | cloud streaks | subtle | T04: FEAT_SKY_CLOUDS on since T16 (kept, with the packed-key noise: 2 octaves at Medium and High, 1 at Low as the original; not in the mirror) | high, far, high-miami |
| SKY-09 | wireframe mountains | signature | T04: kept: ridge heights the original's `sky_peak` (bit for bit in a float32 model, tests/sky); mesh rows 5/4/3 at Medium and High as the original; simplif | high, far, high-miami |
| SKY-10 | horizon haze | supporting | T04: kept; also in the mirror | high, far, high-miami |
| SKY-11 | horizon lights | subtle | T04: FEAT_SKY_LIGHTS on since T16 (simplified: same grid, density, colours, twinkle and row averaging, 2 hashu per cell instead of 10 (10-bit fields); not in the mirror) | high, far, high-miami |
| GND-01 | asphalt | supporting | T05: simplified: the original's colour and formula; value noise of 4 hashes (patches land elsewhere, A5); the 2 m octave and the 0.2 m grain on High only ( | street, side, low |
| GND-02 | puddles | supporting | T05: kept (formula and thresholds; shapes differ with the hash) | street, side, low |
| GND-03 | wet reflection (medium, high) | signature | T05: kept on High (5 taps, both ripple fields); simplified on Medium: 3 taps of the same variance half a mip higher, one ripple field. Seen beside the orig | street, side, low |
| GND-04 | fake reflection (low; also computed under the re | supporting | T05: kept on Low only (not computed under the real one); streaks from 1D noise over the bearing | street, side, low |
| GND-05 | neon curb | signature | T05: kept (formula, spill) | street, side, low |
| GND-06 | lane markings | supporting | T05: kept (carriageway only) | street, side, low |
| GND-07 | street centre line | supporting | T05: kept | street, side, low |
| GND-08 | avenue median tube | supporting | T05: kept (flow, +35% on the pulse) | street, side, low |
| GND-09 | zebra crossings | subtle | T05: FEAT_GND_ZEBRA on since T16 (kept, behind the switch) | street, side, low |
| GND-10 | stop bars | subtle | T05: FEAT_GND_STOP on since T16 (kept, behind the switch) | street, side, low |
| GND-11 | sidewalk | subtle | T05: **FEAT_GND_SLABS off in the release** (kept, behind the switch; tone from 1 hash; grain only on High) | street, side, low |
| GND-12 | block floor | subtle | T05: **FEAT_GND_FLOOR off in the release** (kept, behind the switch) | street, side, low |
| GND-13 | compose / block tint | ? | T05: kept (the no-op `uWet` terms dropped) | street, side, low |
| GND-14 | plazas | supporting | T05: kept (sequence: a ring sweeps out each beat) | street, side, low |
| GND-15 | lamp pools | subtle | T05: **FEAT_GND_POOLS off in the release** (kept, behind the switch) | street, side, low |
| GND-16 | far-field sparkle | subtle | T05: kept, beyond R0 only, 1 hash per octave | street, side, low |
| GND-17 | lamp posts | subtle | T05: FEAT_GND_POSTS on since T16 (simplified: three boxes (straight tapered pole, arm, head), near list only, in both passes) | street, side, low |
| GND-18 | lamp glows | supporting | T05: kept (the original's sprite), drawn from the visible list | street, side, low |
| BLD-01 | massing | signature | T06: kept: the original's boxes and 28-sided round towers, drawn as the faces that can face the camera (18 vertices a box, 16 of 28 wall segments plus the  | roof, foot, street |
| BLD-02 | window grid | signature | T06: kept (the original's code; cells rounded to whole cells on the CPU) | roof, foot, street |
| BLD-03 | lit pattern | signature | T06: kept | roof, foot, street |
| BLD-04 | window colours | signature | T06: kept (pair chosen on the CPU, colours from `pal` in the vertex stage so they ease with the mood) | roof, foot, street |
| BLD-05 | rooms behind the glass | subtle | T06: FEAT_BLD_ROOMS on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-06 | glazing bars | subtle | T06: FEAT_BLD_BARS on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-07 | glass and sky reflection | subtle | T06: FEAT_BLD_GLASS on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-08 | window reveal | subtle | T06: FEAT_BLD_REVEAL on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-09 | street wash | subtle | T06: kept | roof, foot, street |
| BLD-10 | edge trim | signature | T06: kept | roof, foot, street |
| BLD-11 | light bands | supporting | T06: kept | roof, foot, street |
| BLD-12 | fins | supporting | T06: kept | roof, foot, street |
| BLD-13 | shop fronts | supporting | T06: kept | roof, foot, street |
| BLD-14 | shop interiors | subtle | T06: FEAT_BLD_SHOP_ROOMS on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-15 | shop window neon shapes | subtle | T06: FEAT_BLD_SHAPES on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-16 | shop sign strips | supporting | T06: kept | roof, foot, street |
| BLD-17 | shop cornice | supporting | T06: kept | roof, foot, street |
| BLD-18 | framed sign panels | supporting | T06: kept, all eight kinds | roof, foot, street |
| BLD-18a | chevrons | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18b | equaliser | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18c | rings | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18d | wipes | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18e | checker shimmer | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18f | rain | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18g | striped sun | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-18h | glyph text | ? | -: (no row in the layer plan) | roof, foot, street |
| BLD-19 | effect towers | supporting | T06: kept | roof, foot, street |
| BLD-20 | ring signs | subtle | T06: FEAT_BLD_RING_SIGNS on since T16 (kept, behind its switch (the original's joint where the unrolled wall meets, as there)) | roof, foot, street |
| BLD-21 | megatower spine | signature | T06: kept | roof, foot, street |
| BLD-22 | crowns | supporting | T06: kept (half pulse on the beat, `uTime.w`) | roof, foot, street |
| BLD-23 | spires | supporting | T06: kept | roof, foot, street |
| BLD-24 | roof parapet | subtle | T06: kept | roof, foot, street |
| BLD-25 | roof plant | subtle | T06: **FEAT_BLD_PLANT off in the release** (kept, behind its switch) | roof, foot, street |
| BLD-26 | helipads | subtle | T06: FEAT_BLD_HELIPADS on since T16 (kept, behind its switch) | roof, foot, street |
| BLD-27 | aviation lights | supporting | T06: kept (additive, both passes, at least 2.2 px) | roof, foot, street |
| BLD-28 | level of detail | ? | T06: kept: every filter of the original, plus FAR and MIRROR programs that put in the limit values (FAR proven pixel-identical) | roof, foot, street |
| STR-01 | Car bodies | supporting | T07: kept: the original's 34-vertex, 42-triangle three-shape mesh (from a 153-character string), indexed; shrinks away over 240 to 320 m (the original drew | street, side, low |
| STR-02 | Body paint and trim | subtle | T07: kept | street, side, low |
| STR-03 | Lamps painted on the body | ? | T07: kept | street, side, low |
| STR-04 | Lit skirts, route stripes, roof lines | ? | T07: FEAT_CAR_TRIM on since T16 (kept, simplified: the emergency light bar shows one colour at a time across the whole bar (red, then blue) instead of red on one half and blue on the ) | street, side, low |
| STR-05 | Bus saloon windows and destination sign | ? | T07: **FEAT_BUS_WINDOWS off in the release** (kept (`FEAT_BUS_WINDOWS`, 152 bytes; off also drops the van's door window)) | street, side, low |
| STR-06 | Round wheels (two per car, axle pairs on buses), | ? | T07: **FEAT_WHEEL_RING off in the release** (kept: wheels cut to discs (stadiums on buses); accent ring behind `FEAT_WHEEL_RING` (32 bytes)) | street, side, low |
| STR-07 | Motorcycles (operator request, plan T06 M7) | supporting | T07: kept (`FEAT_BIKES`, 90 bytes) | street, side, low |
| STR-08 | Lamp sprites | signature | T07: kept, simplified: three sprites a car, not five (each end's pair is one sprite with two cores at the lamps' places; one core on a motorcycle; the roof | street, side, low |
| STR-09 | Light on the road | supporting | T07: kept, simplified: drawn by the far shader at every distance (no road-light quads); the pool keeps its two-beam analytic shape near and becomes a Gauss | street, side, low |
| STR-10 | Far traffic | signature | T07: kept: one quad per road, the original's per-pixel two-car evaluation and Gaussian spots with the footprint in the variance; lamps fade in over 480 to  | street, side, low |
| STR-11 | Sidewalk crowds (medium and high) | supporting | T07: kept: the original's per-face crowds, its district shares, standing share and walk; list entries of 16 slots per block face | street, side, low |
| STR-12 | The figure | subtle | T07: **FEAT_COAT off in the release** (kept: the SDF figure, umbrella, lit details, rim; long coat behind `FEAT_COAT` (48 bytes)) | street, side, low |
| STR-13 | People between the buildings (operator request,  | supporting | T07: kept (`FEAT_BLOCK_PEOPLE`, 548 bytes): alleys from the original's table (equal to it, golden), plaza rings, crossings, standing, window-shoppers | street, side, low |
| AIR-01 | Wedge flying car (66% of craft) | supporting | T08: **simplified**: the original's mesh, drawn within 600 m (original 2,000 m), shrinking from 450 m | edge, plaza, canyon-phone |
| AIR-02 | Hauler (8-20%) | ? | T08: **simplified**: as AIR-01; lit haulers 0.6–2 km away are lights and trail only | edge, plaza, canyon-phone |
| AIR-03 | Drone (20%) | ? | T08: **simplified**: as AIR-01 | edge, plaza, canyon-phone |
| AIR-04 | Hull shading and lit details | subtle | T08: FEAT_HULL_DETAIL on since T16 (**kept** within 600 m (`FEAT_HULL_DETAIL`); engine blocks always) | edge, plaza, canyon-phone |
| AIR-05 | Engine glow | signature | T08: **kept**: two cores in one sprite, the original's core, halo, streak, flicker (one phase for both engines), held at 2.2 px | edge, plaza, canyon-phone |
| AIR-06 | Headlamp | supporting | T08: **kept** | edge, plaza, canyon-phone |
| AIR-07 | Strobe | supporting | T08: **kept** (double flash, calmed by reduced motion) | edge, plaza, canyon-phone |
| AIR-08 | Belly beacon | subtle | T08: **FEAT_BEACON off in the release** (**kept** (`FEAT_BEACON`)) | edge, plaza, canyon-phone |
| AIR-09 | Light trails | signature | T08: **kept**: the original's profile and fade; 4 cross-sections curving with the past weave within the near prefix, straightened over 450–600 m, 2 beyond  | edge, plaza, canyon-phone |
| AIR-10 | Freighter hero ship (2 of them) | supporting | T08: **FEAT_HERO_DETAIL off in the release** (**kept** (containers and mast behind `FEAT_HERO_DETAIL`)) | edge, plaza, canyon-phone |
| AIR-11 | Airship (2) | supporting | T08: **FEAT_HERO_DETAIL off in the release** (**kept** (screen behind `FEAT_AIRSHIP_SCREEN`, fins behind `FEAT_HERO_DETAIL`)) | edge, plaza, canyon-phone |
| AIR-12 | Patrol craft (2) | supporting | T08: **FEAT_HERO_DETAIL off in the release** (**kept** (cone and pool behind `FEAT_PATROL_LIGHT`, wings and fins behind `FEAT_HERO_DETAIL`)) | edge, plaza, canyon-phone |
| AIR-13 | Hero exhaust plumes | ? | T08: **FEAT_PLUMES off in the release** (**kept** (`FEAT_PLUMES`, 26 bytes)) | edge, plaza, canyon-phone |
| BEAM-01 | Megatower pillars | signature | T09: kept (half-width 5 radii instead of 8, the glow refitted to the same integral) | high, away, sun |
| BEAM-02 | Plaza pillars | supporting | T09: kept (as BEAM-01) | high, away, sun |
| BEAM-03 | Roof searchlights | signature | T09: kept (CCR 1 landed: patterns equal to the original's, 140 of 140 lit beams; one light in `sun` still stands at another angle, cause not found) | high, away, sun |
| BEAM-04 | Plaza searchlight rings | ? | T09: kept, behind `FEAT_BEAM_RINGS` (64 bytes) | high, away, sun |
| BEAM-05 | Laser fans | supporting | T09: kept (sparkle as the original; flicker per beam in the vertex shader, 20% at 5.5 Hz) | high, away, sun |
| BEAM-06 | Emitter flares | supporting | T09: kept (quad stopped at 0.75 of the radius) | high, away, sun |
| BEAM-07 | Motes | subtle | T09: **FEAT_BEAM_MOTES off in the release** (kept, behind `FEAT_BEAM_MOTES` (194 bytes)) | high, away, sun |
| BEAM-08 | End-on and near fades | ? | T09: kept (plus a collapse of rows seen end-on) | high, away, sun |
| HOLO-01 | Floating ad panels | signature | T10: kept: the original's placement, fit, inks x3.1, mirrored behind at 82%, near and far programs, keep keys live by tier; ads fixed at High's assignment  | plaza, edge, high |
| HOLO-02 | Scanlines | supporting | T10: kept: the original's formula, box-filtered, faded by 2 pixels a line | plaza, edge, high |
| HOLO-03 | Flicker | supporting | T10: kept: computed per panel per frame in the vertex shader | plaza, edge, high |
| HOLO-04 | Glitch bands | subtle | T10: cut, not built (second ruling, D-23): subtle, and the build is over its byte cap before cuts. Cost not measured; the plan's only estimate is about 1,3 | plaza, edge, high |
| HOLO-05 | Colour fringing | subtle | T10: cut, not built (same reason, D-23); one texture read a pixel instead of two. Cost: within the same ~1,300 estimate [planner's estimate] | plaza, edge, high |
| HOLO-06 | Wipe between two ads | supporting | T10: kept, behind FEAT_HOLO_WIPE (138 bytes, final run); texture() instead of textureGrad (D10) | plaza, edge, high |
| HOLO-07 | Rolling bar | subtle | T10: cut, not built (same reason, D-23). Cost: within the same ~1,300 estimate [planner's estimate] | plaza, edge, high |
| HOLO-08 | Frame and corner brackets | supporting | T10: kept, beat-brightened | plaza, edge, high |
| HOLO-09 | Projector lamp and fan of light | supporting | T10: simplified: lamp as the original; fan near only, its streak two sines (D13) | plaza, edge, high |
| HOLO-10 | Bob, sway, lean | subtle | T10: cut, not built (same reason, D-23). Cost: within the same ~1,300 estimate [planner's estimate] | plaza, edge, high |
| HOLO-11 | Distance treatment | supporting | T10: kept: lift and ink-A veil 150 to 1,500 m, graze fade, 0.14 within 3 m | plaza, edge, high |
| HOLO-12 | Wire solids over plazas | supporting | T10: simplified, behind local FEAT_HOLO_WIRES (1,070 bytes, over the ruling's 900, D20): the six shapes cycled by place, the original's sizes, heights, ink | plaza, edge, high |
| HOLO-13 | Wire stage | ? | T10: simplified: the inner glow kept behind FEAT_HOLO_STAGE (64 bytes); the cone and the floor rings cut (over the ruling's 100 bytes [I], D19): the plaza  | plaza, edge, high |
| HOLO-14 | Ticker rings round megatowers | supporting | T10: kept, behind local FEAT_HOLO_TICKERS (586 bytes, final run); main pass only | plaza, edge, high |
| HOLO-15 | The ad atlas | ? | T10: simplified (M1, D4): every cell the original's advert, generated; 10 single-use rule motifs and the taglines behind switches (D8) | plaza, edge, high |
| HOLO-16 | Radio-station billboards (operator-directed revi | supporting | T10: simplified (M1, D5): the five stations from the contract table, one heavy wordmark style | plaza, edge, high |
