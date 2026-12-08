# SIZE.md: what the bytes buy

The ledger of task T16 (`plans/T16-squeeze.md`). The only size that counts is the file
`npm run build` writes, `dist/synthwave-city-64k.html`; the cap is 65,536 bytes (R1). Everything
here was measured on 2026-12-07 on the build machine (Windows 10, RTX 4070 SUPER), back to back
with the product pipeline unless it says otherwise. Single figures move by 8 to 24 bytes with the
packer's choices, and by 50 to 150 while other parts of the program change: only a whole-file
number built from one tree is firm.

## The answer

- **Version 1.1.0 (orchestrator, 2026-12-08): 65,268 bytes, 268 bytes of room** (deflate
  64,436 + container 832; terser set D; minified 144,191 characters; sha256
  `1debfdf6b662480d43761f8757a2bb589be80d07b52e2cc7f95ccc2259a55e54`, three builds alike). The
  change since 1.0.1 is the Easter egg (`plans/T10-holograms.md`, Progress), measured one build
  after another: the egg alone, 16 bytes (65,508); the stand-in adverts chosen when the program is
  built instead of when the atlas is drawn, 80 back (65,428); the chequered floor, the lasers and
  the fluted columns, which only the two switched-off stations' billboards use, built only with
  `FEAT_STATIONS5`, 160 back (65,268). The switches are unchanged and the room is not spent.
  Three rows of the table below were measured again on this tree, each a whole-file build with
  the product pipeline: `FEAT_MOTIF_CHECKER` off and `FEAT_MOTIF_LASERS` off each give 65,268
  (they save nothing now), and `FEAT_STATIONS5` on gives 65,606 (338 more, 70 over the cap; it
  was 186). Every other row is as T16 measured it at 65,404 bytes.
- **Version 1.0.1 (orchestrator, 2026-12-07): 65,492 bytes, 44 bytes of room** (deflate
  64,664 + container 828; terser set D; minified 144,825 characters; sha256
  `aca870a239b0165f02275e2f93147989a7cb92cbff0da260282302b8ddf65708`, two builds alike). The one change since
  1.0.0 is New where the address cannot be loaded again (`plans/T13-app-shell.md`, Progress): 80
  bytes. The switches are unchanged. Two other routes were built: reloading the address (65,444;
  refused by the phone) and hosting the city in a frame (65,542; over the cap, not pursued).
- **The release, after review round 8 (orchestrator, 2026-12-07): 65,412 bytes, 124 bytes of
  room** (deflate 64,582 + container 830; terser set D; minified 144,653 characters; sha256
  `b14ed43e97fd3983c0ef27a64bcb2e1375e4accd488de79db9c457c9c6f5d59e`, two builds alike). Round 8's
  fixes cost 8 bytes net, all of it the tower shader skipping shop interiors above the shop band;
  the switches are as T16 left them. Everything below is T16's record at 65,404 bytes, with two
  counts corrected: 25 switches are off (15 picture, 6 menu, 4 radio), not 26 and 12. No further
  switch was turned on with the room: the release file's shaders have not been compiled on the
  phone, and a fix there would need bytes.
- **Shipped: 65,404 bytes, 132 bytes of room** (deflate 64,572 + container 832; terser set D;
  minified 144,651 characters). The 128 bytes of room the orchestrator asked for in this window are
  kept (the plan's 256 is superseded: Decision log).
- **The squeeze** (M2) took the file from 65,462 to 62,882 bytes with the release's switches of the
  time, 2,580 bytes, without changing a pixel or a behaviour. Nearly all of it came from the build
  tools, not from the modules (the log below).
- **The ladder** (M3) spent it on the picture, in the fidelity pass's order: ranks 1 to 10 are on
  (shop rooms and shapes, hull detail, rooms with glass and reveal, ring signs, clouds, lamp posts,
  horizon lights, glazing bars, helipads, car trim), then 12 (zebra crossings and stop bars) and 13
  (colour fringing), which fit where rank 11 (hero detail, 298 bytes) did not. Sixteen switches came
  on; 25 stay off.
- **One page cut was taken:** the second full-screen icon (one icon for both states, 48 bytes by
  T13's measure). It is what lets zebra crossings come on with colour fringing (M3). The favicon
  and the theme colour were not cut.
- `npm run gate`: GATE OK. Smoke in Chromium, Firefox and WebKit, phone smoke, the input scenarios
  and the shader minifier's GPU proof all pass on the final tree. Two builds give the same bytes.

## M1. The baseline

`npm run build` on the tree as T16 found it (65,462 bytes; measured on a copy of the tree in
`.tmp/T16/m1tree/`, so that no squeeze edit could leak into the baseline):

```
dist/synthwave-city-64k.html  65,462 bytes   room under 65,536: 74
  container utf16l: deflate 64,608 (zopfli-250/0) + overhead 854;  minified 151,122 (terser C;
  quick sizes C 68,496, B 68,560, A 68,914);  bundled 260,040
```

The split of the minified program (`.tmp/T16/split.mjs`): GLSL 58,787 characters (24,112 bytes
deflated alone), the rest 92,406 characters (42,084 deflated alone). Together they deflate to
67,622 with zlib: the two halves share little.

`npm run size` (marginal bytes, terser A and zlib 9 through the container's arithmetic, so the rows
rank and attribute but do not add up to the file; its comparison builds do not hoist the shaders
or alias `Math`, so the squeeze's two largest JavaScript-side steps are not in its rows): at M1
(42 switches off), and at the end (25 off: the 16 picture switches T16 turned on add to the
picture's rows, and `FEAT_PROBE` was deleted).

| Module | Budget | M1 | End | Plan |
|---|---|---|---|---|
| core (contracts, features, rand, gl, engine, common.glsl, main stub) | 5,200 | 4,128 | 4,104 | T00 |
| container (unpacker of an empty program) | | 604 | 580 | T00 |
| plan | 4,500 | 4,386 | 4,370 | T02 |
| post | 2,400 | 956 | 1,004 | T03 |
| sky | 3,200 | 2,248 | 2,498 | T04 |
| ground | 5,000 | 3,044 | 3,356 | T05 |
| buildings | 8,500 | 6,352 | 7,308 | T06 |
| street | 7,400 | 7,132 | 7,044 | T07 |
| air | 9,000 | 8,048 | 8,336 | T08 |
| beams | 3,000 | 2,876 | 2,802 | T09 |
| holo | 8,450 | 8,392 | 8,240 | T10 |
| audio | 6,500 | 6,320 | 6,304 | T11 |
| camera | 8,100 | 8,144 (over) | 8,128 (over) | T12 |
| app (stubbing it also drops audio, which only the app imports) | 2,900 | 10,850 (over) | 10,754 (over) | T13 |
| gov | 500 | 216 | 184 | T14 |
| **file** | 65,536 | **65,462** (room 74) | **65,404** (room 132) | |

The budgets are T00's starting values, several raised since (architecture.md 5.1); the camera is
28 over its raised budget and the page about 1,400 over its (T13's Outcomes), unchanged by T16,
which edited neither for bytes.

## M2. The squeeze log

Each step alone, measured with the product pipeline (`npm run build`, or `.tmp/T16/b.mjs`, which
calls the same `buildFile`), the bytes of the whole file before and after. A kept step left
`npm run verify` passing (all 16 views, packed against unminified sources, 0 differing pixels);
the GLSL steps also pass the minifier's GPU proof (`node tools/glslmin/browser-test.mjs`: 28
programs, every variant compiled, linked and bit-identical). Proved in batches: verify after S01 to
S03, after S04 to S08, and the whole tree through `npm run gate`, smoke, phone smoke, input and the
GPU proof at the end.

| Step | What | Before | After | Change | Kept |
|---|---|---|---|---|---|
| S01 | glslmin merges neighbouring declarations of one type (`float a=1.;float b=a;` to `float a=1.,b=a;`; uniform-block members, varyings, globals and locals; never across a directive, in a `for` header, a function or a layout) | 65,462 | 65,156 | **-306** | yes |
| S02 | glslmin writes whole-number arguments of vector and matrix constructors as ints (`vec3(0.,1.)` to `vec3(0,1)`; never array constructors) | 65,156 | 65,090 | **-66** | yes |
| S03 | glslmin writes frequent language words through macros defined at the top of `common.glsl` (`#define a float`, `#define j smoothstep` ...), named in the same frequency order as the globals, never a swizzle's letter; locals avoid them. Threshold (estimated characters saved) swept: 0: 64,618; 40: 64,592; 100: 64,594; 200: 64,666 | 65,090 | 64,592 | **-498** | yes, 40 |
| S04 | `const` printed as `let` on terser's own tree (strings untouched) | 64,592 | 64,456 | **-136** | yes |
| S05 | terser option sets: C with `passes: 4` 64,448; without `reduce_funcs`: C 63,966, B 64,232, A 64,248; that with `inline` 0, 1, 2: 63,982, 63,998, 63,966; `passes` 2 or 4: 63,966; no `collapse_vars` 64,048; no `hoist_funs` 64,152; no `reduce_vars` 67,154. Quick-only and not taken: `unsafe_comps` (changes NaN comparisons, so not lossless) | 64,456 | 63,966 | **-490** | yes: set D = C without `reduce_funcs` |
| S06 | zopfli beyond the build's list: 500 or 1,000 iterations -8; 250 with `blocksplittinglast`, or block-split limit 30: 0; 500 with limit 5: +216 | 63,966 | 63,958 | -8 | no: 8 bytes for 60% more build time |
| S07 | the shaders side by side at the top of the program (every shader literal replaced by a name, declared in one `let`): in program order 63,516; by length 63,524, ascending 63,566; by source path 63,460; at the end of the program 63,452 (not valid: the names would be read before they are set) | 63,966 | 63,460 | **-506** | yes, by path |
| S08 | every terser set packed at max and the smallest file kept (the quick size picked set B at 63,308; set D packs to 63,164) | 63,308 | 63,164 | **-144** | yes |
| S09 | hoisted shaders ordered `common.glsl` first, then by path: 63,148; greedy by similarity 63,308; reversed 63,202; common last 63,212 | 63,164 | 63,148 | **-16** | yes |
| S10 | the unpacker's loop: `for(i=0;t=s.slice(i,i+=253);)` and `for(c of t)` instead of a length test and a second slice (10 characters, 2 bytes each in the UTF-16 file) | 63,148 | 63,124 | **-24** | yes |
| S11 | keywords may be macro words too (`return`, `else`, `flat`); threshold swept again: 0: 63,156; 20: 63,050; 40: 63,042; 60: 63,026; 100: 63,066 | 63,124 | 63,026 | **-98** | yes (60 here; 40 at the final switches, below) |
| S12 | `Math` read through an alias (`let $A=Math`): Math alone 62,986; with `Float32Array` 63,002; with the four typed arrays 63,010; with those, `Uint8Array`, `Int32Array` and `document` 63,052 | 63,026 | 62,986 | **-40** | yes, Math only |
| S13 | swizzles in one letter set (`.rgb` to `.xyz`): before naming 63,082, after naming 62,996 | 62,986 | 62,996 | +10 | no |
| S14 | esbuild's syntax minifier ahead of terser | 62,986 | 62,962 | **-24** | yes |
| S15 | top-level functions as arrow functions in one `let` | 62,962 | 63,012 | +50 | no |
| S16 | the other long strings (tables, markup) hoisted next to each other: quick +208 | | | | no |
| S17 | top-level functions reordered (all first, all last, by length, greedy by similarity): quick +32 to +570 | | | | no |
| S18 | glslmin names parameters by position (`a`, `b`, `c` ...) before the other locals by count | 62,962 | 62,882 | **-80** | yes |
| S19 | the other locals by first appearance instead of count | 62,882 | 62,882 | 0 | no |
| S20 | samplers in two declarations in `common.glsl` (at every picture switch on) | 66,030 | 66,030 | 0 | no, reverted |
| S21 | `else{}` dropped by glslmin (every picture switch on) | 66,030 | 66,030 | 0 | no |
| S22 | GLSL short names in the order of the JavaScript's letter frequency (every picture switch on): two orders, -16 and +8 | 66,030 | 66,014 | -16 | no (noise) |
| S23 | terser set D with `module`, `passes` 4, no `sequences`, `join_vars`, `if_return` or `collapse_vars` (every picture switch on): 66,030, 66,030, 66,038, 66,054, 66,046, 66,094 | 66,030 | 66,030 | 0 | no |
| S24 | `FEAT_PROBE` deleted (unused since T14) | | | 0 | yes |

The macro threshold was set last on the final switches: 40 gave 65,388 and 60 gave 65,444 with
ranks 1 to 10 and colour fringing on (S03's sweep had preferred 40 too).

**Where the bytes came from.** Three tool changes did most of it: the shaders side by side and
the best set packed (-650), the terser set without `reduce_funcs` (-490) and the GLSL macros
(-596 with keywords). No module's source was edited for bytes: every lossless saving found in the
sources (the page, tables, duplicate helpers) measured at zero or worse after the tool changes, and
the modules had been written for the packer already (no duplicate function, no dead switch code
left in the packed program).

## Seen and not taken because they change behaviour or what is agreed

| Saving | Bytes | Why not |
|---|---|---|
| The favicon (a data-URL icon) | 88 (T13) | Without a `<link rel=icon>` a browser asks a static host for `/favicon.ico`: a network request, which R1 (agreed, A2) rules out. Not taken; for the orchestrator |
| The theme colour and the home-screen meta | 32 (T13) | Visible (address-bar colour, home-screen launch). Not needed: zebra and fringing fit without it |
| terser `unsafe_comps` | about 40 (quick) | Rewrites comparisons in a way that differs for NaN |
| `<body>` dropped from the container's head | 12 [I] | The unpacker documents that `document.body` exists when the program runs; not built or measured |
| Hero detail on instead of zebra and fringing, with every page cut | rank 11 with 65,580 - 168 = about 65,412 | Short of the 128 bytes of room even with the favicon cut, which is excluded above |

## M3. The ladder

The order is the fidelity pass's ranking (`docs/compare/README.md`; design D-32), in the picture
only: every menu extra and radio rung stays off until every picture switch is on (R4). The menu
extras and radio rungs did not come into it: no picture switch could be bought by them, since
they were already off.

**Cumulative**, on the squeezed tree at the old switches (62,882; macro threshold 60; every set
packed at max), each row the previous rows' switches plus its own:

| Rank | Switch(es) | File | Step | Room |
|---|---|---|---|---|
| | the squeezed tree, 42 off | 62,882 | | 2,654 |
| 1 | `FEAT_BLD_SHOP_ROOMS`, `FEAT_BLD_SHAPES` | 63,492 | +610 | 2,044 |
| 2 | `FEAT_HULL_DETAIL` | 63,974 | +482 | 1,562 |
| 3 | `FEAT_BLD_ROOMS`, `FEAT_BLD_GLASS`, `FEAT_BLD_REVEAL` | 64,280 | +306 | 1,256 |
| 4 | `FEAT_BLD_RING_SIGNS` | 64,360 | +80 | 1,176 |
| 5 | `FEAT_SKY_CLOUDS` | 64,466 | +106 | 1,070 |
| 6 | `FEAT_GND_POSTS` | 64,850 | +384 | 686 |
| 7 | `FEAT_SKY_LIGHTS` | 65,034 | +184 | 502 |
| 8 | `FEAT_BLD_BARS` | 65,074 | +40 | 462 |
| 9 | `FEAT_BLD_HELIPADS` | 65,244 | +170 | 292 |
| 10 | `FEAT_CAR_TRIM` | 65,372 | +128 | 164 |
| 11 | `FEAT_HERO_DETAIL` | 65,670 | +298 | -134 below the 128 |
| 12 | `FEAT_GND_ZEBRA`, `FEAT_GND_STOP` | 65,670 | 0 | |
| 13 | `FEAT_CA` | 65,702 | +32 | |
| 14 | `FEAT_SWAY` | 65,878 | +176 | |
| 15 | `FEAT_GND_POOLS` | 66,030 | +152 | over the cap |

(An earlier cumulative run, before S11 to S18, is in the plan's scratch: every picture switch on
was 66,222 then.)

**The final sets**, each built whole (threshold 40 or 60; "cut" is the second full-screen icon,
"meta" the theme colour and home-screen meta):

| Set | Threshold | Cuts | File | Room |
|---|---|---|---|---|
| ranks 1 to 10, 13 | 60 | none | 65,444 | 92 |
| ranks 1 to 10, 13 | 40 | none | 65,388 | 148 |
| ranks 1 to 10, 12, 13 | 60 | none | 65,500 | 36 |
| ranks 1 to 10, 12, 13 | 40 | none | 65,508 | 28 |
| ranks 1 to 11 | 40 | none | 65,580 | -44 |
| ranks 1 to 11 | 60 | none | 65,670 | -134 |
| ranks 1 to 10, 12 | 40 | cut, meta | 65,316 | 220 |
| ranks 1 to 10, 12, 13 | 40 | cut, meta | 65,380 | 156 |
| ranks 1 to 10, 12, 13 | 60 | cut, meta | 65,404 | 132 |
| ranks 1 to 10, 13 | 40 | cut, meta | 65,308 | 228 |
| ranks 1 to 10 | 60 | cut, meta | 65,244 | 292 |
| **ranks 1 to 10, 12, 13** | **40** | **cut** | **65,404** | **132** (shipped) |

So: ranks 1 to 10 fit; 11 does not, even with every page cut (65,580 less 168 is about 65,412,
and the favicon cut is out: see above); 12 and 13 fit after 10 with the icon cut and not without
it (65,508); 14 and 15 do not fit after them. The icon cut is taken because it is what turns 12 on.

**What each switch turned on adds**, looked at on and off at the view that shows it
(`node scripts/shot.mjs --layers all ... [--off FEAT_X]`, GPU, every shot without a page error or
a shader failure; pictures in `shots/T16/m3/`, not in the tree; differing pixels in brackets):

| Rank | What was seen with it on | Views |
|---|---|---|
| 1 | Lit shop rooms with shelves of coloured goods and neon shapes (ring, triangle) where the slabs were flat pastel | street (465,743 px), side (355,985) |
| 2 | The near hauler's container bands, lit window strip and rails where it was a dark grey slab | edge at 1061.3 s (133,350), canyon-phone (42,715) |
| 3 | Glass with rooms behind on the yellow and teal facades, the sky's tint in it, reveals | roof (593,823), foot (523,042) |
| 4 | The round tower's purple and orange crown band and its green and orange striped ring | roof (419,177) |
| 5 | Faint cloud streaks across the Miami sky | high-miami (99,539, at most 28 levels) |
| 6 | The lamp post and its head under the glow (straight, as T15 noted) | street, foot |
| 7 | A dotted line of distant lights under the mountains | far (42,602), away-midnight (67,840) |
| 8 | Windows split floor by floor instead of vertical strips | roof at phone size (83,722) |
| 9 | A purple ring on the near roof | mega (2,722), high-phone (2,191) |
| 10 | A cyan line along the van's body and a lit skirt on the car ahead | street (3,138) |
| 12 | White crossings and stop bars at the intersections | canyon-phone (11,918), low-phone (9,636) |
| 13 | Red and blue fringes on the beams at the frame's corners | high (757,251) |

Compared with the original in every reference pair (`docs/compare/`, re-rendered from this tree):
every similarity rose, by 0.3 to 3.2 (roof 95.9 to 99.1, street 95.8 to 98.2, roof-midnight 95.6
to 98.8), but the phone `low` extra, 97.1 to 96.7 with its original rendered live. Nothing
switched on looked wrong; none was left off for its looks.

## Every switch: cost and state

Each switch's bytes measured against the final tree (65,404 with set D alone, as shipped), one
build each: an "on" switch built with `--off` (what turning it off would save), an "off" switch
with it turned on (what it would cost). Single figures, so the packer's noise of 8 to 24 bytes and
its moods apply; a set of switches costs what its own build says, not the sum (M3). Turning on any
of the off switches would leave less than the 128 bytes of room (132 now), so none is on, the
cheap unranked ones included (`FEAT_GND_FLOOR` 8, `FEAT_COAT` 8, `FEAT_SKY_BAND` 16).

| Section | Switch | State | Bytes | Class (R4) | Note |
|---|---|---|---|---|---|
| post (T03) | `FEAT_GRAIN` | off | costs 88 | picture | unranked: nothing seen in T15's views |
| post (T03) | `FEAT_CA` | on | saves 56 | picture | turned on by T16 (rank 13) |
| post (T03) | `FEAT_CRT` | off | costs 112 | picture | a menu option, off by default in the original |
| sky (T04) | `FEAT_SKY_BAND` | off | costs 16 | picture | unranked: nothing seen in T15's views |
| sky (T04) | `FEAT_SKY_LIGHTS` | on | saves 200 | picture | turned on by T16 (rank 7) |
| sky (T04) | `FEAT_SKY_CLOUDS` | on | saves 136 | picture | turned on by T16 (rank 5) |
| sky (T04) | `FEAT_SKY_RANGE3` | on | saves 24 | picture |  |
| ground (T05) | `FEAT_GND_STOP` | on | saves 24 | picture | turned on by T16 (rank 12) |
| ground (T05) | `FEAT_GND_FLOOR` | off | costs 8 | picture | unranked: nothing seen in T15's views |
| ground (T05) | `FEAT_GND_SLABS` | off | costs 88 | picture | unranked: nothing seen in T15's views |
| ground (T05) | `FEAT_GND_ZEBRA` | on | saves 24 | picture | turned on by T16 (rank 12) |
| ground (T05) | `FEAT_GND_POOLS` | off | costs 144 | picture | rank 15, did not fit |
| ground (T05) | `FEAT_GND_POSTS` | on | saves 312 | picture | turned on by T16 (rank 6) |
| buildings (T06) | `FEAT_BLD_PLANT` | off | costs 192 | picture | unranked: nothing seen in T15's views |
| buildings (T06) | `FEAT_BLD_HELIPADS` | on | saves 128 | picture | turned on by T16 (rank 9) |
| buildings (T06) | `FEAT_BLD_SHOP_ROOMS` | on | saves 312 | picture | turned on by T16 (rank 1) |
| buildings (T06) | `FEAT_BLD_SHAPES` | on | saves 96 | picture | turned on by T16 (rank 1) |
| buildings (T06) | `FEAT_BLD_ROOMS` | on | saves 88 | picture | turned on by T16 (rank 3) |
| buildings (T06) | `FEAT_BLD_BARS` | on | saves 64 | picture | turned on by T16 (rank 8) |
| buildings (T06) | `FEAT_BLD_REVEAL` | on | saves 32 | picture | turned on by T16 (rank 3) |
| buildings (T06) | `FEAT_BLD_GLASS` | on | saves 128 | picture | turned on by T16 (rank 3) |
| buildings (T06) | `FEAT_BLD_RING_SIGNS` | on | saves 80 | picture | turned on by T16 (rank 4) |
| buildings (T06) | `FEAT_BLD_LED_EXTRA` | on | saves 216 | picture |  |
| street life (T07) | `FEAT_WHEEL_RING` | off | costs 88 | picture | unranked: nothing seen in T15's views |
| street life (T07) | `FEAT_BUS_WINDOWS` | off | costs 104 | picture | unranked: nothing seen in T15's views |
| street life (T07) | `FEAT_CAR_TRIM` | on | saves 160 | picture | turned on by T16 (rank 10) |
| street life (T07) | `FEAT_COAT` | off | costs 8 | picture | unranked: nothing seen in T15's views |
| street life (T07) | `FEAT_UNDERGLOW` | on | saves 8 | picture |  |
| street life (T07) | `FEAT_BLOCK_PEOPLE` | on | saves 434 | picture |  |
| street life (T07) | `FEAT_BIKES` | on | saves 0 | picture |  |
| air traffic (T08) | `FEAT_BEACON` | off | costs 24 | picture | unranked: nothing seen in T15's views |
| air traffic (T08) | `FEAT_SWAY` | off | costs 104 | picture | rank 14, did not fit |
| air traffic (T08) | `FEAT_HULL_DETAIL` | on | saves 520 | picture | turned on by T16 (rank 2) |
| air traffic (T08) | `FEAT_AIRSHIP_SCREEN` | on | saves 314 | picture |  |
| air traffic (T08) | `FEAT_PATROL_LIGHT` | on | saves 80 | picture |  |
| air traffic (T08) | `FEAT_PLUMES` | off | costs 32 | picture | unranked: nothing seen in T15's views |
| air traffic (T08) | `FEAT_HERO_DETAIL` | off | costs 250 | picture | rank 11, did not fit |
| beams (T09) | `FEAT_BEAM_MOTES` | off | costs 208 | picture | unranked: nothing seen in T15's views |
| beams (T09) | `FEAT_BEAM_STREAK` | on | saves 8 | picture |  |
| beams (T09) | `FEAT_BEAM_RINGS` | on | saves 56 | picture |  |
| holograms (T10) | `FEAT_HOLO_ROLL` | on | saves 0 | picture | guards nothing: the effect was never built (`docs/FIDELITY.md` records it as cut) |
| holograms (T10) | `FEAT_HOLO_FRINGE` | on | saves 0 | picture | guards nothing: never built |
| holograms (T10) | `FEAT_HOLO_GLITCH` | on | saves 0 | picture | guards nothing: never built |
| holograms (T10) | `FEAT_HOLO_BOB` | on | saves 0 | picture | guards nothing: never built |
| holograms (T10) | `FEAT_HOLO_STAGE` | on | saves 72 | picture |  |
| holograms (T10) | `FEAT_HOLO_WIPE` | on | saves 168 | picture |  |
| holograms (T10) | `FEAT_MOTIF_BOLT` | on | saves -24 | picture |  |
| holograms (T10) | `FEAT_MOTIF_EYE` | on | saves 56 | picture |  |
| holograms (T10) | `FEAT_MOTIF_BOWL` | on | saves 88 | picture |  |
| holograms (T10) | `FEAT_MOTIF_CASSETTE` | on | saves 48 | picture |  |
| holograms (T10) | `FEAT_MOTIF_CAN` | on | saves 40 | picture |  |
| holograms (T10) | `FEAT_MOTIF_PLANET` | on | saves 56 | picture |  |
| holograms (T10) | `FEAT_MOTIF_CAR` | on | saves 64 | picture |  |
| holograms (T10) | `FEAT_MOTIF_PALM` | on | saves 72 | picture |  |
| holograms (T10) | `FEAT_HOLO_TICKERS` | on | saves 498 | picture |  |
| holograms (T10) | `FEAT_HOLO_SUBLINES` | on | saves 128 | picture |  |
| holograms (T10) | `FEAT_HOLO_WIRES` | on | saves 1028 | picture |  |
| holograms (T10) | `FEAT_MOTIF_GRID` | on | saves 40 | picture |  |
| holograms (T10) | `FEAT_MOTIF_SKYLINE` | on | saves 104 | picture |  |
| holograms (T10) | `FEAT_MOTIF_BULBS` | on | saves 56 | picture |  |
| holograms (T10) | `FEAT_MOTIF_CHECKER` | on | saves 0 | picture | since 1.1.0 built only with `FEAT_STATIONS5` (was 80) |
| holograms (T10) | `FEAT_MOTIF_LASERS` | on | saves 0 | picture | since 1.1.0 built only with `FEAT_STATIONS5` (was 32) |
| holograms (T10) | `FEAT_MOTIF_BARS` | on | saves 48 | picture |  |
| holograms (T10) | `FEAT_MOTIF_HALFTONE` | on | saves -16 | picture |  |
| holograms (T10) | `FEAT_MOTIF_MOON` | on | saves 24 | picture |  |
| holograms (T10) | `FEAT_MOTIF_SPEED` | on | saves -24 | picture |  |
| audio (T11) | `FEAT_AMBIENCE` | off | costs 176 | radio |  |
| audio (T11) | `FEAT_SWING` | off | costs 8 | radio |  |
| audio (T11) | `FEAT_VARIANTS` | off | costs 256 | radio |  |
| audio (T11) | `FEAT_STATIONS5` | off | costs 338 | radio | measured at 1.1.0 (was 186): it brings back two billboards, three motifs, and takes the Easter egg off |
| camera (T12) | `FEAT_GAMEPAD` | off | costs 194 | menu extra |  |
| camera (T12) | `FEAT_PHOTO` | off | costs 16 | menu extra |  |
| camera (T12) | `FEAT_LOOK` | on | saves 346 | camera |  |
| camera (T12) | `FEAT_VIEW5` | on | saves 0 | camera |  |
| camera (T12) | `FEAT_VIEWS` | on | saves 538 | camera |  |
| app (T13) | `FEAT_STATS` | off | costs 202 | menu extra |  |
| app (T13) | `FEAT_KEYS` | off | costs 248 | menu extra |  |
| app (T13) | `FEAT_LOGO` | off | costs 162 | menu extra |  |
| app (T13) | `FEAT_SEED` | off | costs 160 | menu extra |  |

The camera's `FEAT_LOOK`, `FEAT_VIEW5` and `FEAT_VIEWS` are camera features, not menu extras
(T12's plan); the holograms' switches are the picture of T10, all on.

## R4 kept

R4 (agreed, A3): bytes come first from menu extras, then from the radio, and from the picture
only when nothing is left in the first two. As shipped:

- **Menu extras: every rung off** (`FEAT_STATS`, `FEAT_PHOTO`, `FEAT_GAMEPAD`, `FEAT_KEYS`,
  `FEAT_LOGO`, `FEAT_SEED`).
- **Radio: every rung off** (`FEAT_AMBIENCE`, `FEAT_SWING`, `FEAT_VARIANTS`, `FEAT_STATIONS5`).
- **Picture: 15 switches off**: rank 11 (`FEAT_HERO_DETAIL`), 14 (`FEAT_SWAY`), 15
  (`FEAT_GND_POOLS`), and the unranked `FEAT_GRAIN`, `FEAT_SKY_BAND`, `FEAT_GND_FLOOR`,
  `FEAT_GND_SLABS`, `FEAT_BLD_PLANT`, `FEAT_WHEEL_RING`, `FEAT_BUS_WINDOWS`, `FEAT_COAT`,
  `FEAT_BEACON`, `FEAT_PLUMES`, `FEAT_BEAM_MOTES`; `FEAT_CRT` is a menu option, off by default
  in the original too. Every `signature` and `supporting` feature but the hero ships' detail
  (`supporting`, rank 11) is on.

So no later class has a rung on while an earlier class has one off: the menu and the radio are
wholly off and the picture partly on. Inside the picture the order is the fidelity pass's ranking
(D-32), not the inventory's classes; the one departure from rank order, 12 and 13 before 11, is
the plan's rule for a rung that does not fit. The one page cut (the second full-screen icon) is
neither a menu extra nor the radio in R4's list; it was taken under the orchestrator's rule that
such a cut may pay only for a picture switch that would otherwise stay off.

## Frame cost

The phone views at Medium (448 x 998, tier 1), counted by `shot.mjs` on this PC's GPU, with the
switches T16 found ("before": the 16 turned off again with `--off`) and as shipped ("after").
Instances are those of the sets a layer fills, which no switch changed.

| View | Draws before | after | Triangles before | after | Instances |
|---|---|---|---|---|---|
| street-phone | 41 | 43 | 41,506 | 51,874 | 1,748 |
| canyon-phone | 44 | 46 | 42,724 | 51,364 | 1,494 |
| high-phone | 40 | 42 | 34,248 | 40,008 | 512 |

All of the change is the ground layer's lamp posts (`FEAT_GND_POSTS`): one more draw in the main
pass and one in the mirror, 5,800 to 10,400 triangles. Every other switch turned on is shader work
on geometry already drawn (a cost in fill, not counted here). The governor, the tiers and the
frame cap are unchanged. The operator's phone held 60 frames a second at full resolution with
every picture switch on (`docs/PERF.md`); the shipped set is a subset of that. No timing was taken
here.

## Reproducibility

Two builds of the final tree, one after the other: 65,404 bytes both, sha256
`a7084c91d5cf039f12941bbcdec46a5012a8876df69154d642b47188e7d2697b` both.
