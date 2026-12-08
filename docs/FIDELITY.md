# FIDELITY.md: the original's features, one by one

The fidelity ledger of task T17 (`plans/T17-release.md`, M2). Every feature id of the original's
inventory (`docs/original/picture.md`, `moving.md`, `behaviour.md`: the original at commit
`9e8f90c`) has one row here, with what became of it in the release file.

**Where each row comes from.** The end state is the owning layer plan's fidelity table (T04 to
T13), corrected by what came later: the feature switches as `src/features.ts` sets them for the
release (T16, `docs/SIZE.md`) and the side-by-side pictures (T15, `docs/compare/README.md`). The
class is the inventory's own judgement (`signature`, `supporting`, `subtle`); where the inventory
classes a range (`STR-02..06`) every id in it gets that class, and where it gives none (a
mechanism, a kind of sign, most of the camera and the page) the class is `none`.

**What the states mean.**

- `kept`: in the release, as the original has it. The note says where the owning plan records a
  difference anyway (another hash, so a star or a puddle lands elsewhere; a shorter draw distance).
- `simplified`: in the release, with a difference the owning plan names as a simplification (at one
  tier, fewer parts, one switch of several off). The note says what.
- `cut`: not in the release. Either built and switched off for the 65,536-byte cap (the note gives
  the switch and what turning it on would cost against the release tree, from `docs/SIZE.md`: one
  build each, so give or take 8 to 24 bytes), or never built (the note says why).

**Where to see it.** A picture id names the reference views where it shows; each view is a pair,
the original above (or left) and this build below (or right), in `compare/pairs/<view>.jpg`
(desktop views 1280 x 720 at High; `-phone` views 448 x 998 at Medium). The pairs were rendered
from the release's switches (T16). The sound, the camera and the page are not pictures; their rows
name the check that ran.

**The deliberate difference.** This build has more billboards than the original: for seed 1984,
1,594 billboards and banners where the original has 1,000 (1.5 to 1.6 times across six seeds), at
the operator's request after the phone test (design D-31, D-32). The original's own billboards are
all in the original's places; the extra ones are added after them. One of them overlaps a large
panel on the default tour at about 11 s (the second stranger's pass; left, as the original's own
panels overlap too). It is not a defect and it is not
counted as a difference below; it is in `HOLO-01`'s row.

**A second one, since 2026-12-07: the Easter egg.** One billboard in each city shows an advert the
original does not have, on a single panel, at the operator's request (design D-34). It took the
cell of a stand-in advert, so no advert of the original's that this build showed is lost; it is in
`HOLO-16`'s row. Released in version 1.1.0.

## Totals

Counted from the rows below by `node .tmp/T17/ids.mjs` (see `plans/T17-release.md`).

| Class | Kept | Simplified | Cut | Total |
|---|---|---|---|---|
| signature | 22 | 7 | 0 | 29 |
| supporting | 34 | 15 | 0 | 49 |
| subtle | 17 | 5 | 14 | 36 |
| none | 27 | 14 | 4 | 45 |
| **all** | 100 | 41 | 18 | 159 |

- **No `signature` feature is cut.** Seven are `simplified`, each still present: the mountains at
  Low (SKY-09), the wet reflection at Medium (GND-03), the car lamps (STR-08), the pillars' shimmer
  (BEAM-01), and three in the sound: two of the five stations and the per-station instruments are
  switched off (AUD-10), the voices have fewer oscillators (AUD-11), the mix bus is rebuilt for
  cost (AUD-12).
- **No `supporting` feature is cut.** Fifteen are `simplified`. Those that lost a visible part to
  the byte cap: the hero ships' detail (AIR-10 to AIR-12: `FEAT_HERO_DETAIL` off, 250 bytes, the
  first picture feature the squeeze could not buy back), the wire stage's cone and floor rings
  (HOLO-13, never built, D-26) and the billboards of the two stations that are off (HOLO-16). The
  others are simplifications the layer plans chose while building, for frame cost or bytes.
- **Cut: 18.** Fourteen `subtle` (ten built and switched off, four panel effects never built);
  four of class `none`: the hero ships' exhaust plumes (switched off), two menu extras (photo mode
  and the stats overlay, switched off) and the debug API (tooling, never shipped). Plus, without an
  id: film grain, the CRT look and craft sway (Frame and post; AIR-01).
- By area: the picture (SKY to HOLO, 115 ids) 77 kept, 25 simplified, 13 cut; the sound (AUD, 17)
  11 kept, 4 simplified, 2 cut; the camera and the page (CAM, APP, 27) 12 kept, 12 simplified, 3
  cut.

## Frame and post

The inventory gives the frame pipeline (`picture.md` §1 to §3) no feature ids, so there are no
rows here. What T03 (`plans/T03-post.md`) and T16 record: the bloom chain, the tone curve and the
grade are the original's, number for number (bloom keeps all seven levels, design D-18; scene and
bloom targets stay half float on every tier, D-17); the frame starts at half size with no
full-size intermediate. Colour fringing at the frame's edges (`FEAT_CA`) is on since T16. Film
grain (`FEAT_GRAIN`, off, costs 88) is cut: nothing was seen of it in T15's views; the dither
stays. The CRT look (`FEAT_CRT`, off, costs 112) is cut, so the menu has no Screen row; in the
original it is a menu option that is off by default. The canvas is drawn at the scene's resolution
and the browser scales it to the screen, instead of a final full-size pass.

## Sky (T04)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| SKY-01 | Gradient | signature | kept | The original's formula and constants; also in the mirror | `high`, `far`, `high-miami` |
| SKY-02 | Sun disc | signature | kept | Chord radius, edge and colour ramp as the original; also in the mirror | `sun`, `high` |
| SKY-03 | Sun stripes | signature | kept | Same pulse, period, duty and laps over the loop; also in the mirror | `sun`, `high` |
| SKY-04 | Sun halo | supporting | kept | Also in the mirror | `sun`, `high` |
| SKY-05 | Bright stars and sparkles | supporting | simplified | Same grid, density, sizes, twinkle and arms, from 2 hashes a cell instead of 10, so individual stars land elsewhere; not in the mirror | `high-midnight`, `away-midnight` |
| SKY-06 | Fine stars | supporting | simplified | As SKY-05; the clump noise from 8 hashes, not 24; a constant clump at Low; not in the mirror | `high-midnight` |
| SKY-07 | Star band | subtle | cut | Built; `FEAT_SKY_BAND` off; costs 16. Nothing of it was seen in T15's views | none |
| SKY-08 | Cloud streaks | subtle | kept | `FEAT_SKY_CLOUDS` on since T16; not in the mirror | `high-miami`, `high-phone` |
| SKY-09 | Wireframe mountains | signature | simplified | Ridge heights the original's, bit for bit (float32 model, `tests/sky`); mesh rows as the original at Medium and High; at Low 3/3/2 rows instead of 5/4/3, and a simpler row jitter and facet shade; the mirror draws fill and ridge line, no mesh. Third range `FEAT_SKY_RANGE3` on | `sun`, `away` |
| SKY-10 | Horizon haze | supporting | kept | Also in the mirror | `far`, `away` |
| SKY-11 | Horizon lights | subtle | simplified | `FEAT_SKY_LIGHTS` on since T16. Same grid, density, colours and twinkle, from 2 hashes a cell instead of 10; not in the mirror | `far`, `away-midnight` |

## Ground (T05)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| GND-01 | Asphalt | supporting | simplified | The original's colour and formula; value noise of 4 hashes, so patches land elsewhere; the 2 m octave and the fine grain on High only | `street`, `side` |
| GND-02 | Puddles | supporting | kept | Formula and thresholds as the original; another hash, so the puddles lie elsewhere (T15) | `street`, `low-phone-extra` |
| GND-03 | Wet reflection (Medium, High) | signature | simplified | Kept on High (5 taps, both ripple fields); on Medium 3 taps of the same spread half a mip higher, one ripple field. On the phone at Medium the puddles read as dark purple patches where the original's show the lit facades (T15: the mirror draws windows at their zone average) | `street`, `low-phone-extra`, `compare/findings/low-phone-puddles.jpg` |
| GND-04 | Fake reflection (Low) | supporting | kept | On Low only (not computed under the real one) | none of the reference views is at Low |
| GND-05 | Neon curb | signature | kept | Formula and spill | `street`, `top` |
| GND-06 | Lane markings | supporting | kept | Carriageway only | `street` |
| GND-07 | Street centre line | supporting | kept | | `street` |
| GND-08 | Avenue median tube | supporting | kept | Flow and beat pulse as the original | `low`, `top` |
| GND-09 | Zebra crossings | subtle | kept | `FEAT_GND_ZEBRA` on since T16 | `canyon-phone`, `low-phone-extra` |
| GND-10 | Stop bars | subtle | kept | `FEAT_GND_STOP` on since T16 | `canyon-phone`, `low-phone-extra` |
| GND-11 | Sidewalk slabs | subtle | cut | Built; `FEAT_GND_SLABS` off; costs 88. Nothing of it was seen in T15's views | none |
| GND-12 | Block floor | subtle | cut | Built; `FEAT_GND_FLOOR` off; costs 8. Nothing of it was seen in T15's views | none |
| GND-13 | Compose and block tint | none | kept | A mechanism; the original's no-op wetness terms dropped | every ground view |
| GND-14 | Plazas and the beat wave | supporting | kept | A ring sweeps out each beat | `plaza`, `low` |
| GND-15 | Lamp pools | subtle | cut | Built; `FEAT_GND_POOLS` off; costs 144 (rank 15 of T15's ranking; did not fit) | `street` (missing there) |
| GND-16 | Far-field sparkle | subtle | kept | Beyond the city only, 1 hash an octave | `far` |
| GND-17 | Lamp posts | subtle | simplified | `FEAT_GND_POSTS` on since T16. Three boxes (a straight tapered pole, arm, head), near list only; the original's pole bends over the road (T15) | `street`, `foot` |
| GND-18 | Lamp glows | supporting | kept | The original's sprite, drawn from the visible list | `street`, `low` |

## Buildings (T06)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| BLD-01 | Massing, round towers, far-fade sink | signature | kept | The original's boxes and 28-sided round towers, drawn as the faces that can face the camera | `high`, `top`, `roof` |
| BLD-02 | Window grid | signature | kept | The original's code | `roof`, `foot` |
| BLD-03 | Lit pattern | signature | kept | | `roof`, `canyon` |
| BLD-04 | Window colours | signature | kept | Colours ease with the mood | `roof`, `roof-midnight` |
| BLD-05 | Rooms behind the glass | subtle | kept | `FEAT_BLD_ROOMS` on since T16 | `roof`, `foot` |
| BLD-06 | Glazing bars | subtle | kept | `FEAT_BLD_BARS` on since T16 | `roof-phone-extra` |
| BLD-07 | Glass and sky reflection | subtle | kept | `FEAT_BLD_GLASS` on since T16 | `roof`, `canyon` |
| BLD-08 | Window reveal | subtle | kept | `FEAT_BLD_REVEAL` on since T16 | `roof`, `foot` |
| BLD-09 | Street wash | subtle | kept | | `street` |
| BLD-10 | Edge trim | signature | kept | | `high`, `roof` |
| BLD-11 | Light bands | supporting | kept | | `roof`, `high` |
| BLD-12 | Fins | supporting | kept | | `roof` |
| BLD-13 | Shop fronts | supporting | kept | | `street`, `side` |
| BLD-14 | Shop interiors | subtle | kept | `FEAT_BLD_SHOP_ROOMS` on since T16 (rank 1 of T15's ranking) | `street`, `side`, `compare/switches/street-one-switch-each.jpg` |
| BLD-15 | Shop window neon shapes | subtle | kept | `FEAT_BLD_SHAPES` on since T16 | `street` |
| BLD-16 | Shop sign strips | supporting | kept | | `street` |
| BLD-17 | Shop cornice | supporting | kept | | `street` |
| BLD-18 | Framed sign panels | supporting | kept | All eight kinds | `canyon`, `foot` |
| BLD-18a | Chevrons | none | kept | A kind of sign panel | `canyon`, `foot` |
| BLD-18b | Equaliser | none | kept | A kind of sign panel | `canyon` |
| BLD-18c | Rings | none | kept | A kind of sign panel | `canyon` |
| BLD-18d | Wipes | none | kept | Behind `FEAT_BLD_LED_EXTRA`, on | `canyon` |
| BLD-18e | Checker shimmer | none | kept | Behind `FEAT_BLD_LED_EXTRA`, on | `canyon` |
| BLD-18f | Rain | none | kept | A kind of sign panel | `canyon` |
| BLD-18g | Striped sun | none | kept | Behind `FEAT_BLD_LED_EXTRA`, on | `sun` |
| BLD-18h | Glyph text | none | kept | A kind of sign panel | `canyon` |
| BLD-19 | Effect towers | supporting | kept | | `high`, `canyon` |
| BLD-20 | Ring signs | subtle | kept | `FEAT_BLD_RING_SIGNS` on since T16 | `roof`, `roof-midnight` |
| BLD-21 | Megatower spine | signature | kept | | `mega`, `high` |
| BLD-22 | Crowns | supporting | kept | Half pulse on the beat | `roof`, `high` |
| BLD-23 | Spires | supporting | kept | | `high`, `mega` |
| BLD-24 | Roof parapet | subtle | kept | | `top`, `roof` |
| BLD-25 | Roof plant | subtle | cut | Built; `FEAT_BLD_PLANT` off; costs 192. Nothing of it was seen in T15's views; in `foot` the plant boxes on the right wall show as one bar | `foot` |
| BLD-26 | Helipads | subtle | kept | `FEAT_BLD_HELIPADS` on since T16 | `mega`, `high-phone` |
| BLD-27 | Aviation lights | supporting | kept | | `high`, `top` |
| BLD-28 | Level of detail | none | kept | A mechanism: every filter of the original, plus far and mirror programs that put in the limit values | `far`, `top` |

## Street life (T07)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| STR-01 | Car bodies | supporting | kept | The original's mesh; bodies shrink away over 240 to 320 m (the original draws them to 880 m) and are not mirrored (the original mirrors them); bodies are drawn two-sided (T15) | `street`, `side` |
| STR-02 | Body paint and trim colours | subtle | kept | | `street` |
| STR-03 | Lamps painted on the body | subtle | kept | | `street` |
| STR-04 | Lit skirts, route stripes, roof lines | subtle | simplified | `FEAT_CAR_TRIM` on since T16. The emergency light bar shows one colour at a time across the whole bar instead of red on one half and blue on the other | `street`, `compare/findings/street-tail-lamps.jpg` |
| STR-05 | Bus windows and destination sign | subtle | cut | Built; `FEAT_BUS_WINDOWS` off; costs 104 (also drops the van's door window). Nothing of it was seen in T15's views | none |
| STR-06 | Round wheels and accent ring | subtle | simplified | Wheels kept (cut to discs, stadiums on buses); the lit accent ring is built and `FEAT_WHEEL_RING` is off, costs 88 | `street` |
| STR-07 | Motorcycles | supporting | kept | `FEAT_BIKES` on; an operator request in the original | `street`, `side` |
| STR-08 | Head and tail lamp sprites | signature | simplified | Three sprites a car, not five (each end's pair is one sprite with two cores); the hand-over to the far dots at 480 to 640 m (the original 620 to 880 m), so cars between 640 and 880 m are dimmer; mirrored within 160 m only | `street`, `street-phone`, `high` |
| STR-09 | Light on the road | supporting | simplified | Drawn by the far shader at every distance; the headlight pool keeps its two-beam shape near and becomes a Gaussian of the same energy far off; pools fade at the lane edge, so none spills into the next lane | `street`, `low` |
| STR-10 | Far traffic | signature | kept | One quad per road and the original's per-pixel evaluation; lamps fade in over 480 to 640 m (see STR-08) | `high`, `top`, `far` |
| STR-11 | Sidewalk crowds | supporting | kept | The original's crowds, shares and walk | `street`, `side` |
| STR-12 | The figure | subtle | simplified | The figure, umbrella, lit details and rim kept; the long coat is built and `FEAT_COAT` is off, costs 8 | `side` |
| STR-13 | People between the buildings | supporting | kept | `FEAT_BLOCK_PEOPLE` on: alleys from the original's table, plaza rings, crossings, window-shoppers; an operator request in the original | `side`, `plaza` |

## Air traffic (T08)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| AIR-01 | Wedge flying car | supporting | simplified | The original's mesh, drawn within 600 m (the original 2,000 m), shrinking from 450 m. Weave, bank and bob of all craft are built and `FEAT_SWAY` is off, costs 104 (rank 14; a subtle part of the inventory with no id of its own) | `edge`, `canyon-phone` |
| AIR-02 | Hauler | supporting | simplified | As AIR-01; lit haulers 0.6 to 2 km away are lights and trail only | `compare/switches/hull-detail-edge-t1061.jpg` |
| AIR-03 | Drone | supporting | simplified | As AIR-01 | `edge` |
| AIR-04 | Hull shading and lit details | subtle | kept | `FEAT_HULL_DETAIL` on since T16 (rank 2), within 600 m | `canyon-phone`, `compare/switches/hull-detail-canyon-phone.jpg` |
| AIR-05 | Engine glow | signature | kept | Two cores in one sprite; the original's core, halo, streak and flicker | `canyon`, `high` |
| AIR-06 | Headlamp | supporting | kept | | `canyon` |
| AIR-07 | Strobe | supporting | kept | Double flash, calmed by reduced motion | `high` |
| AIR-08 | Belly beacon | subtle | cut | Built; `FEAT_BEACON` off; costs 24. Nothing of it was seen in T15's views | none |
| AIR-09 | Light trails | signature | kept | The original's profile and fade. With `FEAT_SWAY` off the craft do not weave, so the trails run straight | `canyon`, `high`, `top` |
| AIR-10 | Freighter hero ship | supporting | simplified | The ship and its lights fly; its containers and mast are built and `FEAT_HERO_DETAIL` is off, costs 250 for AIR-10 to AIR-12 together (rank 11; did not fit, `docs/SIZE.md`) | `edge` (no hero ship is near in any reference view) |
| AIR-11 | Airship | supporting | simplified | The airship and its screen (`FEAT_AIRSHIP_SCREEN` on) fly; its fins are behind `FEAT_HERO_DETAIL`, off (see AIR-10) | none near |
| AIR-12 | Patrol craft | supporting | simplified | The craft and its searchlight cone (`FEAT_PATROL_LIGHT` on) fly; its wings and fins are behind `FEAT_HERO_DETAIL`, off (see AIR-10) | none near |
| AIR-13 | Hero exhaust plumes | none | cut | Built; `FEAT_PLUMES` off; costs 32. Nothing of it was seen in T15's views | none |

## Beams (T09)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| BEAM-01 | Megatower pillars | signature | simplified | Pillars, colour, thread and beat pulse as the original (half-width 5 radii instead of 8, the glow refitted to the same total); the shimmer is simplified (haze from one value noise instead of three, rays from two sines). The glow is a little narrower past about 3 radii | `high`, `away`, `mega` |
| BEAM-02 | Plaza pillars | supporting | kept | As BEAM-01 | `plaza`, `sun` |
| BEAM-03 | Roof searchlights | signature | kept | Since the maintenance pass the beams are seeded from the sites' 64-bit values (T09's contract change request 1), and 140 of 140 lit beams equal the original's origin and look values at High (`plans/T09-beams.md`). One searchlight in the `sun` pair still stands at another angle; the cause was not found | `away`, `sun` |
| BEAM-04 | Plaza searchlight rings | signature | kept | `FEAT_BEAM_RINGS` on | `plaza` |
| BEAM-05 | Laser fans | supporting | kept | Flicker per beam in the vertex shader | `away`, `high` |
| BEAM-06 | Emitter flares | supporting | kept | The streak 25% shorter, behind `FEAT_BEAM_STREAK`, on | `high`, `mega` |
| BEAM-07 | Motes | subtle | cut | Built; `FEAT_BEAM_MOTES` off; costs 208. Nothing of it was seen in T15's views | none |
| BEAM-08 | End-on and near fades | none | kept | A mechanism; plus a collapse of rows seen end-on | `top` |

## Holograms (T10)

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| HOLO-01 | Floating ad panels | signature | kept | The original's placement, fit, inks and near and far programs. **More of them than the original** (D-31): the original's 1,000 for seed 1984 are all in their places, and 594 more are added after them; a few extra ones may cut through a roof billboard at a corner. Adverts are assigned once at High's density, so on Medium and Low some panels show another advert than the original's there | `plaza`, `canyon` (an extra ORBIT billboard), `compare/billboards/` |
| HOLO-02 | Scanlines | supporting | kept | | `plaza`, `edge` |
| HOLO-03 | Flicker | supporting | kept | | `plaza` (motion) |
| HOLO-04 | Glitch bands | subtle | cut | Never built (D-23): subtle, and the build was over the cap before cuts. Its switch `FEAT_HOLO_GLITCH` is on but guards nothing (saves 0). Cost not measured; the planner's estimate was about 1,300 bytes for this and the next three together | none |
| HOLO-05 | Colour fringing on the panels | subtle | cut | Never built (D-23), as HOLO-04; `FEAT_HOLO_FRINGE` guards nothing. (The frame's own fringing, `FEAT_CA`, is on: Frame and post) | none |
| HOLO-06 | Wipe between two ads | supporting | kept | `FEAT_HOLO_WIPE` on | `plaza` (motion) |
| HOLO-07 | Rolling bar | subtle | cut | Never built (D-23), as HOLO-04; `FEAT_HOLO_ROLL` guards nothing | none |
| HOLO-08 | Frame and corner brackets | supporting | kept | Brighten on the beat | `plaza`, `edge` |
| HOLO-09 | Projector lamp and fan of light | supporting | simplified | The lamp as the original; the fan near only, its streak from two sines | `plaza` |
| HOLO-10 | Bob, sway, lean | subtle | cut | Never built (D-23), as HOLO-04; `FEAT_HOLO_BOB` guards nothing | none |
| HOLO-11 | Distance treatment | supporting | kept | | `high`, `away` |
| HOLO-12 | Wire solids over plazas | supporting | simplified | `FEAT_HOLO_WIRES` on: the six shapes by place, the original's sizes, heights, inks, spins and sweep; coarser segments, the icosphere a twisted lathe, no globe moon, not mirrored. In `side` the solid is lavender where the original's is cyan-white | `plaza`, `edge`, `side` |
| HOLO-13 | Wire stage | supporting | simplified | The inner glow kept (`FEAT_HOLO_STAGE` on); the cone of light and the floor rings never built (D-26; cost estimated only), so the plaza's bright floor ring is missing | `plaza`, `low` |
| HOLO-14 | Ticker rings round megatowers | supporting | simplified | `FEAT_HOLO_TICKERS` on; main pass only, not mirrored in the wet street | `mega` |
| HOLO-15 | The ad atlas | none | simplified | Generated from a grammar (D-10) instead of the original's 51 kB of hand-drawn routines: every cell holds the original's advert, plainer in type; the ten bespoke motifs are each behind a `FEAT_MOTIF_*` switch, all on. Some motifs differ (MIRA 9 shows rings where the original has a waveform) | `plaza`, `edge` |
| HOLO-16 | Radio-station billboards | supporting | simplified | One heavy wordmark style; WebKit fills the gradient wordmarks in one colour. Only the three stations on the air have billboards: the cells of the two that are switched off (AUD-10) hold stand-in adverts (`src/holo/atlas.ts`): KIRO NOODLE BAR, and since 2026-12-07 the Easter egg, which is on one panel of the city only (D-34) | `edge` |

## Sound (T11)

Not pictures. Checked by `tests/audio` (unit tests), `tests/audio/browser/render.mjs`,
`cost.mjs` and `live.mjs` (T11's Outcomes); **nobody has listened for fidelity except the
operator**, who reported "No audio or visual issues" after ten minutes on the phone
(`docs/PERF.md`).

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| AUD-01 | Transport and scheduler | signature | kept | 25 ms timer, 0.2 s ahead; late steps dropped | transport unit tests |
| AUD-02 | Song structure | signature | kept | Forms, key moves, chorus choice, breaks, the third chorus up 2; own random streams | unit tests, scores |
| AUD-03 | Drums pattern generator | signature | kept | The hats lose their small pans (one hat channel) | unit tests |
| AUD-04 | Bass line | signature | kept | | unit tests |
| AUD-05 | Pads | signature | kept | Two persistent banks of four | `render.mjs` |
| AUD-06 | Arpeggio | supporting | kept | | `render.mjs` |
| AUD-07 | Lead | signature | kept | Slides included | `render.mjs` |
| AUD-08 | Ambience fly-bys and the bed | subtle | cut | Built (the bed simplified to one low-passed noise with one wobble); `FEAT_AMBIENCE` off; costs 176. First on the radio's cut ladder | none |
| AUD-09 | Swing | subtle | cut | Built; `FEAT_SWING` off; costs 8. Only Plaza swings, and Plaza is one of the two stations off | none |
| AUD-10 | The five stations | signature | simplified | The inventory classes Sunset FM signature and the other four supporting. Three stations play (Sunset FM 88.8, Obsidian 93.3, Velvet 97.1): Starport and Plaza are built and `FEAT_STATIONS5` is off, costs 186. Per-station instruments are built and `FEAT_VARIANTS` is off, costs 256: every station plays Sunset FM's voices, and still differs in tempo, scale, keys, progressions, groove, patterns, kick tuning, delay, chorus and levels | `live.mjs`, the menu's Radio row |
| AUD-11 | Voices | signature | simplified | Mixed classes in the inventory (kick, snare, bass, pad and lead signature). Two oscillators a voice: the bass loses a saw, the glass pad its octave sine, the flute its breath, the keys their tine, the leads their third oscillator; a new sine per kick; the tuning whistle cut, the tuning noise kept | `render.mjs` |
| AUD-12 | Mix bus | signature | simplified | The inventory's signature is the side-chain pump. One 1.5 s reverb instead of two always-on ones; the gated room as the snare's envelope; a direct duck; one chorus delay; no bass drive or high shelf; a soft clamp | `render.mjs`, `cost.mjs` |
| AUD-13 | Stations keep broadcasting | none | kept | A switch lands in the bar in progress; no mixer is rebuilt | `live.mjs` |
| AUD-14 | The beat signal | none | kept | Exactly, through the engine's beat | `live.mjs` |
| AUD-15 | iPhone silent switch | none | kept | The page declares its sound as playback before the audio context is made (R9; seen in Chromium and Firefox with a stand-in). That Safari then plays with Silent on is **not verified**: no iPhone was available | `live.mjs` |
| AUD-16 | Start, mute, volume, suspend | none | kept | Volume fixed (the original has no control for it either) | `live.mjs` |
| AUD-17 | Run-time cost | none | simplified | Re-voiced for cost on purpose (D-09): long-lived voices instead of a graph per note. Nodes made a second 1.4 to 4 against the original's 42 to 178 (`docs/PERF.md`); the audio thread's load is about the original's | `cost.mjs`, `docs/PERF.md` |

## Camera (T12)

Not pictures. Checked by 36 unit tests and the real-event scenarios of `npm run input` (Chromium
only); the feel on a phone and a desktop is the operator's.

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| CAM-01 | Tour route generator | none | simplified | The original's legs, scenes, corner limits and megatower visit; two simplifications logged in T12 (corner limits written as numbers; a short leg flies at one speed). Looks at megatowers and the sun (`FEAT_LOOK` on) | unit tests |
| CAM-02 | Tour pose | none | kept | Five-tap view smoothing (`FEAT_VIEW5` on) | unit tests |
| CAM-03 | Rig: phases and hand-over | none | simplified | Tour, free, join, blend, ease, the return with its climb, the lens; the speed reading is 0 during a viewpoint glide | unit tests, `npm run input` |
| CAM-04 | Free flight with collision | none | kept | Sliding along building boxes | unit tests (900 simulated flights in review round 2 match the original's path) |
| CAM-05 | Viewpoints 1 to 6 | none | kept | `FEAT_VIEWS` on | `npm run input` |
| CAM-06 | Input mapping | none | simplified | Keys, mouse and pointer lock, touch: kept. The gamepad is built and `FEAT_GAMEPAD` is off, costs 194 (a menu extra) | `npm run input` |
| CAM-07 | Free look on the tour | none | kept | Exactly as the operator tuned it: 5 s hold, a spring back, pinch and wheel zoom that stays, double tap or double click to take over | `npm run input` |
| CAM-08 | Reduced motion | none | kept | | unit tests |
| CAM-09 | Photo mode | none | cut | Built; `FEAT_PHOTO` off; costs 16 (a menu extra) | none |

## The page (T13)

Not pictures. Checked by `npm run input` and `npm run smoke` on the packed file in three engines
(T13's Outcomes); a stranger's-eyes pass used the page without reading the code.

| Id | Feature | Class | State | How, or why and the bytes | Where to see it |
|---|---|---|---|---|---|
| APP-01 | Boot sequence and title | none | simplified | Title painted at once, the city flying behind it; three status lines instead of four and no progress bar; a shader that will not link shows the failure message instead of the menu | `npm run smoke` |
| APP-02 | Title screen and menu | none | simplified | Every row the build has (Mood, Detail, Frame rate, Sound, Radio, City, Full screen); a plainer look. The keys table and touch help are built and `FEAT_KEYS` is off, costs 248 (a menu extra); no Screen row because the CRT look is off (Frame and post) | `npm run input` |
| APP-03 | HUD | none | kept | Mode chip, hint, toast, touch buttons, notice; the hint wraps on a narrow phone | `npm run input` |
| APP-04 | Stats overlay | none | cut | Built; `FEAT_STATS` off; costs 202 (a menu extra) | none |
| APP-05 | Audio wiring | none | kept | Sound starts on the first ENTER only | `npm run input` |
| APP-06 | Mood | none | kept | | `npm run input` |
| APP-07 | Detail level | none | kept | Changes live, with no reload (the original reloads) | `npm run input` |
| APP-08 | Full screen | none | simplified | The standard API; no prefixed pair for old iPad Safari; the touch button shows one icon in both states since T16 (the squeeze's one page cut, 48 bytes, which paid for zebra crossings and stop bars) | `npm run input` |
| APP-09 | Back to tour on touch | none | kept | | `npm run input` |
| APP-10 | City row and seed | none | simplified | The row shows the city's number and New; `?seed=` works; where the address takes no query (a downloaded copy on Android) New builds the next page from the file's own script (1.0.1). The typed field is built and `FEAT_SEED` is off, costs 160 (a menu extra) | `npm run input` |
| APP-11 | Radio row and R key | none | simplified | Three stations (AUD-10) | `npm run input` |
| APP-12 | Stored settings | none | kept | One record; the unused volume dropped | unit tests |
| APP-13 | Tier on first run and step-down | none | kept | The first tier is the engine's device default (the original's memory and core rule is gone, by design); a failed start lowers the next one | `npm run smoke -- --phone` |
| APP-14 | URL parameters | none | simplified | `?seed=`, `?q=`, `?mood=`, `?autostart=1` kept; `?t=` cut (the engine cannot pin the live clock) | `npm run input` |
| APP-15 | Error and context-loss messages | none | simplified | No WebGL2 (shortened), start-up failure, context lost; no no-script text | `npm run smoke`, `shot.mjs --mode nowebgl` |
| APP-16 | Debug API | none | cut | Tooling only; not in the shipped file (DEV builds only) | none |
| APP-17 | Page metadata | none | simplified | Title, viewport, theme colour, home-screen line, an orange sun icon; the description and the icon's stripes cut | the file's head |
| APP-18 | UI colours and type | none | simplified | A smaller palette; the title's stripes, drop shadows and the overlay scanlines are built and `FEAT_LOGO` is off, costs 162 (a menu extra) | the title |

## The city plan (T02)

The inventory describes the plan (`behaviour.md` §1) precisely enough to re-implement, and gives it
no feature ids, so there are no rows here. It is requirement R2, and it holds: for seeds 1984, 1, 7,
873145, 2147483648 and 4294967295 every stage (random streams, districts, buildings, boxes, cells,
lanes, sites, landmarks, height and collision queries) hashes equal to the original's in Node and in
Chromium, Firefox and WebKit, plain and minified (`plans/T02-city-plan.md`, Outcomes). The extra
billboards (D-31) come after the original's sites in the same random stream, and the golden digests
of every stage still pass.
