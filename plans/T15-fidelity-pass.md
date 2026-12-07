---
id: T15-fidelity-pass
title: Side by side with the original
status: done
depends_on: [T13]
owns: [docs/compare/**, plans/T15-fidelity-pass.md]
reads: [architecture.md, AGENTS.md, src/**, tools/ref/**, docs/original/**, docs/reference/**]
budget: 0
updated: 2026-12-07
---

# T15: side by side with the original

## 1. Purpose

Every reference view is rendered from the finished build and looked at beside the original, in
all three moods; what differs is retuned or written down. After this pass the claim "it looks like
the original" rests on pictures someone opened, not on each layer's own check.

## 2. Context and orientation

- R3 and D-11 of `architecture.md`: fidelity is judged by pairs of pictures and a ledger of
  features; the similarity number is a guide, never a verdict. §3.7 is the shared light scale
  every layer writes on.
- `tools/ref/views.json` (T01) is the list of views; `docs/reference/` holds the original's
  pictures of them; `npm run compare` renders this build at the same seed, camera, time, mood and
  tier and writes each pair side by side with its number. During this task the pairs are written
  to `docs/compare/` and committed, so the claim can be checked by anyone later.
- Each layer plan (T03 to T10) ends with a fidelity table of its feature ids (`docs/original/`)
  as kept, simplified or cut. Those tables are the starting point; this task checks them against
  the pictures.
- The original's own last pass (`plans/T13-art-pass.md` in the original) records which balances
  were hard to get right there: bloom washing out the frame, holograms losing against lit
  facades, fog hiding the tile repeat. Read its findings before starting.

### Handed over by earlier tasks (orchestrator, 2026-12-07)

Differences from the original seen while building, reviewing and testing, for this task to look
at beside the original and settle (fix, or enter in the ledger with the reason):

- **Street** (T07): the tail lamps of the cars ahead glow more weakly than the original's in the
  street view; cars between 640 and 880 m are a little dimmer.
- **Ground** (T05; the stranger's test): puddle shapes differ from the original's; at viewpoint 1
  a purple, car-shaped smear sits on the road in every frame with no car above it
  (`shots/STRANGER/t16_ghost_00.png`, `_06`, `_11`): a puddle, or a reflection that should not
  be there? The lamp post is straight where the original's bends (posts are switched off for the
  cap at the moment).
- **Street** (review round 2's executor): car bodies are drawn two-sided (`state(TWO_SIDED)` in
  `src/street/index.ts`), so from inside a bus the inner faces show
  (`shots/R2B/pair-car7-ours.png`); the original culls them.
- **Buildings** (the stranger's test, explained by review round 2's executor): flying up to a shop
  front shows a flat dark wall where the original shows the room behind the glass
  (`shots/R2B/pair-wall*`): `FEAT_BLD_SHOP_ROOMS` and `FEAT_BLD_ROOMS` are off for the cap. The
  tester took it for flying inside a building. These two are the first picture switches worth
  buying back.
- **Air** (review round 1's executor): in the hero-ship views the original's freighter hull is a
  lighter purple than this build's.
- **Holograms** (T10; the stranger's test): at viewpoint 6 (Plaza) the tester saw a light column
  with rings and no wire solid over the plaza (`shots/STRANGER/t3_chromium_view6.png`): is one in
  view there in the original? The cone and the bright floor ring under each solid are not built
  (D-26). Art differences in three station billboards (Velvet's lettering, Starport's burst,
  Obsidian's shard colour). WebKit draws gradient wordmarks in one flat colour.
- **Beams** (T09): fill is 70% of the original's against a 60% target (T14 measures).
- **Detail tiers** (the stranger's test): Medium and High could not be told apart on a desktop at
  ratio 1 (same canvas size, same draw calls). Check what the original's two tiers change there.
- **Motion not yet checked with sequences:** the air layer's craft positions against the
  TypeScript mirror (T08's `agree.mjs` was never written), the ripple drift's reversal at 2048 s
  (T05), the tour in motion after the camera-first update order (T00).
- **Switched off for the cap** (`plans/T16-squeeze.md` Progress): every `subtle` picture switch.
  Compare with the switches as the squeeze leaves them, and with everything on (`--off` none in a
  scratch tree), so the ledger can say what each costs in the picture.

### After the phone checkpoint (orchestrator, 2026-12-07)

- **The operator's verdict on the phone** (Pixel 9 Pro XL, the candidate at Medium, 672x1495
  buffer): "The visual Fidelity looks good, I can only tell the differences because I know what to
  look for. The motion was smooth and clean." So nothing gross is wrong at phone size: this pass
  looks for what someone who knows the original would notice, and for what a desktop at High shows
  that a phone hides.
- **Bytes.** The file has little room under 65,536 (read it from `npm run build` before the first
  change). A retune changes numbers, which usually moves the size by a few bytes either way:
  build after every change, never leave the file over the cap, and never spend more than 20 bytes
  of the room in total. A difference that needs code is not this task's: write it down with what
  it would take, for the squeeze (T16) to weigh against the switches it can turn back on.
- **A ranking for the squeeze.** 42 switches are off (`src/features.ts`; `plans/T16-squeeze.md`
  Progress lists them). M1 also renders the six most telling views with every switch on
  (`node scripts/shot.mjs ... ` in a scratch build; `--off` lists what is off, so a build with
  none off shows all) beside the release's switches and beside the original, and ends with a
  ranked list in `docs/compare/README.md`: which switched-off picture features a viewer misses
  most, most missed first, with the pair that shows it. T16 turns switches back on in that order
  as far as its bytes reach. `FEAT_HERO_DETAIL` (`supporting`) and the shop rooms are expected
  near the top; say whether the pictures agree.
- **The post plan's open item** (`plans/T03-post.md`, Progress): the gradient check on the real
  sky (`--layers sky,post --view away --mood 1`, the default format against `fmt=baa`, on the
  GPU and the software rasteriser, and at `--q 2`), the mirror check on the real ground
  (`fmt=aba` against `aaa`), and the `sun`, `away`, `street` and `top` pairs against the
  original. This task does them and writes the result here; the orchestrator closes T03 from it.
- **Pictures from the GPU cannot decide a small difference** (AGENTS.md): compare two variants of
  this build on the software rasteriser.
- **After the squeeze** the pairs are rendered again from the final tree (T16's last milestone
  does it, in this task's folder, by the orchestrator's grant), so describe each pair in a way
  that a re-render does not make false: what is there, not pixel counts.

### More billboards, on the operator's word (orchestrator, 2026-12-07 08:55)

After the phone test the operator wrote: "My only feedback so far, and this extends to the original Synthwave City as well, is we need a few more billboards in the city. The Billboards feel a little sparse. Whether that fits in with the hard cap I'll leave up to you."

So this build is to have **more billboards than the original**, deliberately. It is this task's
first change (M0, before the first full comparison, so every pair is taken with it in):

- **Where they come from.** `buildSites` in `src/plan/index.ts` (T02's file: granted for this
  serial window; note the work under Progress in `plans/T02-city-plan.md`). Roof billboards:
  `rndChance(top <= 130 ? 0.08 : 0.2)` per building with a foot of 24 m or more. Banners across
  streets and billboards over avenues, mid-block: `rndChance((avenue ? 0.09 : 0.04) * (1 + 2.5 *
  field))` per cell edge. Two big panels beside each megatower. All are `K_HOLO_PANEL` sites
  drawn by `src/holo`.
- **Do not raise those probabilities in place.** Every site comes from one random stream, so one
  more billboard moves every searchlight, laser, plaza hologram and billboard after it, and the
  reference pairs against the original stop lining up. **Keep the original's sites bit for bit
  and add the extra ones after them** from a stream of their own (a fork after the megatower
  panels; the smallest form is probably the mid-block loop made a function of its probability and
  called a second time). The plan's golden-digest test must still prove the original's sites: if
  its digest covers the site list, hash the original's prefix against the golden and the extra
  ones against a digest of this build's own.
- **How many.** "A few more": start at about one and a half times the original's count of panels
  in view on the tour's street and canyon views, look, and settle between 1.3 and 2 times. They
  must not stack on each other or on the original's (`panelClear` tests buildings and lanes; check
  whether it tests panels, and keep new ones apart from old ones if it does not), must keep clear
  of the sky lanes as the original's do, and must not all show the same art (the holo layer picks
  art from the site: check the extras spread over the motifs and stations as the originals do).
  Roof billboards may get extras too if it costs little; the canyon ones matter most.
- **Proof.** Pairs before and after in `docs/compare/` for the street, canyon and high views
  (this build before, this build after, the original); the count of panels per view before and
  after; bytes before and after (aim for 30 or fewer; the cap is hard, so if the file has no room
  say what it costs and what it would displace, and the orchestrator decides); draws, instances
  and the fill of the holo layer in the T14 views before and after; the instance store's capacity
  for the larger set; `npm run verify` and the gate.
- **The ledger.** One line for T17's `docs/FIDELITY.md`: billboards are denser than the
  original's at the operator's request, by how much, and that the original's own are all present
  in their places.

## 3. Scope

Owned: `docs/compare/**`. This task is a **serial window**: while it runs nothing else does, and
it may retune numbers in any path (levels, colours, densities, distances, timings), logging each
change in this plan. A structural change goes back to the plan that owns the code.

It balances the layers against each other on the shared light scale (design §3.7), checks motion
with frame sequences (shimmer, popping at the far fade, the tile repeat from altitude), and
collects each plan's fidelity table into the findings that T17 turns into `docs/FIDELITY.md`.

Optional, first to go: nothing ships from this task.

## 4. Interfaces

Consumes `npm run compare`, `scripts/shot.mjs`, the reference pictures and every layer's source.
Provides `docs/compare/` (the pairs, a contact sheet per mood, and `README.md` with what was
seen in each pair) and, in this plan, the list of every number it changed.

## 5. Plan of work

**M1. The first full comparison.** `npm run compare` for every view at High on the desktop
viewport, and for the six most telling views at Medium on the phone viewport. Open every pair.
For each write two or three lines in `docs/compare/README.md`: what matches, what differs, and
which feature id the difference belongs to. Rank the differences by how soon a viewer would see
them.

**M2. Balance.** Work down the ranking, one change at a time, re-rendering the affected pairs
after each: overall exposure and bloom against the original's; each layer's levels on the L0 to
L3 scale; fog density and colour by distance; window lit fraction and colour mix; traffic and
air-traffic density; beam and hologram brightness against lit facades; the three moods. Every
change is logged with the pair it improved and re-checked against a view it might have harmed.

**M3. Motion.** Frame sequences (time stepping at a fixed camera, and the camera moving at tour
speed) for: window and road-line shimmer at distance at the phone's resolution; the far fade
(nothing pops); the tile repeat from high altitude; traffic and craft moving as the original's
do; sign and hologram animation rates; the beat on the median tube, plazas, equaliser facades and
crowns. Software-rasteriser renders of two sequences as a second witness for flicker.

**M4. The findings.** Every feature id of `docs/original/` gets its end state confirmed from the
pictures (kept, simplified, cut), with a pointer to the pair that shows it. Differences that
remain and cannot be closed by numbers are listed, each with what closing it would take; those
that belong to a layer's structure go to the orchestrator for the owning plan.

## 6. Validation and acceptance

- `docs/compare/` holds a pair for every view in `tools/ref/views.json`, rendered from the
  committed tree at the end of the task, and its README describes each.
- No `signature` feature is missing from the pictures (R3); any that is, is reported to the
  orchestrator as a blocker, not listed as a finding.
- The similarity number of each pair is recorded before and after the pass.
- `npm run gate` is green after the last change; `npm run size` shows the file still under the
  cap; the frame-cost counters of the views used by T14 have not risen (or the rise is reported).
- The Decision log lists every number changed, with the reason.

Human checks (the operator's): whether the side-by-side pairs look close enough; the moods; the
motion as it feels on a real display.

## 7. Idempotence and recovery

`npm run compare` is repeatable and overwrites its output. Each retune is one logged change that
can be reverted alone.

## 8. Progress

- [x] 2026-12-07 09:22 started; file 65,420 bytes, room 116 (`npm run build` twice, the same).
  Baseline pairs of every view before any change: `.tmp/T15/before/` (scratch); their similarity
  numbers are in `docs/compare/README.md`.
- [x] 2026-12-07 09:42 **M0 (more billboards) stopped at the byte line, the tree restored; the
  orchestrator decides.** What was built and measured, in order:
  1. Tests first (`tests/plan/ours.ts`: the golden covers the first `plan.firstExtra` sites;
     `tests/plan/plan.test.ts`: per seed, the extras follow the original's sites, are panels only,
     between a sixth again and twice the original's panel count, match a digest of this build's
     own; and no extra's slab meets any other panel's slab). Seen failing first: 18 of 85
     (`firstExtra` undefined: the six golden `sites` and `counts` and the six extras tests).
  2. `banners(at)`: the original's mid-block loop as a function, called `banners(0.5)` where it
     was, and `banners(0.25)` after the megatower panels (the same stream continued: the original's
     draws are all made by then, so its prefix is bit for bit; `rngFork` was not needed), with the
     chance divided by `at + at` (exactly 1 for the original's call). Golden: every stage of the
     six seeds passes, the original's 2,287 sites of seed 1984 unchanged.
  3. Bytes, back to back from 65,420: one parameter `at`, the original's chance (1x, 289 extras
     for seed 1984) **+34**; the chance doubled (2x, 594 extras) **+42**; a `more` parameter at 1.5x
     +48 (two parameters) or +40 (`at` derived from `more`). `firstExtra` costs 0 (terser drops it).
  4. **The extras meet existing panels.** `panelClear` tests buildings only (`volumeBlocked`), not
     panels. A roof billboard up to 70 m wide over a corner building overhangs the street, and an
     extra a quarter block from the crossing can cut through it: 0 to 3 pairs per golden seed at 2x
     (seed 1984: one, at 3240, 50, 480 against roof panel 137). The original's own panels meet each
     other 0 to 7 times per seed (`.tmp/T15/orig-overlap.ts`). No placement avoids it: a roof
     panel's thin axis is at least 21.5 m off the road line, but its wide axis reaches 35 m, so any
     mid-street position can be crossed by a corner roof panel facing along the road.
  5. A keep-apart test (`apart`: no panel within 45 m on every axis, wrapped, for the extras only)
     costs **+46 more (88 in all: 65,550, 14 over the cap)** and still let one through for seed
     4294967295 (a 63 m roof panel 48 m away). A radius that catches every roof panel (about 55 m)
     would thin the extras further.
  6. Restored `src/plan/index.ts`, `tests/plan/plan.test.ts`, `tests/plan/ours.ts` to the committed
     text (65,420 again, `tests/plan` 78 of 78). The complete 2x variant (code, tests, pinned
     digests; its only failing tests are the slab tests for seeds 7, 1984, 2147483648 and
     4294967295) is kept as `.tmp/T15/m0/billboards-2x-nocheck.patch` with the three files beside it.
  - **Counts, seed 1984, panels listed from cells** (`shot.mjs --layers all`, the views' cameras;
    holo set 10): before / 1x / 2x: street 238 / 311 / 391; canyon 224 / 298 / 371; high 268 / 360
    / 446; street-phone 53 / 82 / 102; canyon-phone 58 / 83 / 107; high-phone 77 / 107 / 143. So 1x
    is 1.31 to 1.55 times the listed panels, 2x is 1.6 to 1.9.
  - **What it costs per frame** (holo main pass, before / 2x): street 9,870 / 11,766 vertices,
    canyon 10,518 / 12,324, high 17,070 / 19,230; phone views 2,922 / 3,552, 3,798 / 4,434,
    3,288 / 4,104; draws unchanged (4, 3 on street-phone). Records 1,000 / 1,594 (the store holds
    65,535 a set).
  - **What it looks like** (`docs/compare/billboards/*-before.jpg`, `*-after.jpg`, 2x, original
    above or left): in `canyon` an extra "ORBIT" avenue billboard hangs across the avenue in the
    middle of the view, the one change a viewer sees at once; in `street`, `high` and the phone
    views a few small panels appear far down the canyons and among the towers, hard to find. At 1x
    the canyon shows only one small far panel more (`shots/T15/x1-*.png`).
  - **For the orchestrator:** (a) the 2x variant at +42 bytes, accepting that 0 to 3 extras per
    seed cut through a roof panel, as 0 to 7 of the original's own do; (b) +88 with the 45 m test,
    which needs 14 bytes found elsewhere and still let one through among the 2,932 extras of the
    six golden seeds; (c) leave it.
- [x] 2026-12-07 10:00 **M1 done.** Every view of `views.json` compared (23 pairs) and three more on
  the phone viewport (`plaza`, `roof`, `low` with `--phone`); every pair opened and described in
  `docs/compare/README.md` with its feature ids; similarity recorded before and after (equal: no
  picture change). Ranked list of switched-off picture features for T16 in the README, from
  renders with every picture switch on and with each on alone over eight views
  (`.tmp/T15/switches.mjs`, the bundler's `on` list; `shots/T15/sw/`). No `signature` feature is
  missing from any pair: no blocker.
- [x] 2026-12-07 10:00 **Handed-over differences settled** (README, "Handed over"): tail lamps
  explained (match with the street layer alone), puddle shapes explained (lattice hash), the
  viewpoint-1 smear is a puddle reflecting shop fronts (shown by layer), viewpoint 6's plaza has no
  wire solid in the plan (seed 1984: one pillar; R2 makes it the original's too), the freighter's
  lighter hull is `FEAT_HERO_DETAIL`'s tint, Medium and High differ as the original's do, the rest
  listed with what closing them would take.
- [x] 2026-12-07 10:00 **M2: no retune.** Nothing in the pairs is a level, colour, density, distance
  or timing that a number would close (Decision log). Zero bytes spent.
- [x] 2026-12-07 10:00 **T03's open checks run** (README, "T03's open checks"): the real sky in
  format B fails T03's rule (scene stays A, as D-17); the mirror in format B on the real ground
  holds (mean 0.21 to 0.24 levels, no banding); the `sun`, `away`, `street`, `top` pairs described.
  The orchestrator can close T03 from this.
- [x] 2026-12-07 10:00 **M3 done** for the items named: motion against the original at t = 23.7 and
  1061.3 (traffic, craft, displays, adverts, the beat line up), the tour's steps, shimmer at phone
  size on both renderers, the far fade, the ripple reversal at 2048 s (README, "Motion").
- [x] 2026-12-07 10:05 **M4 done**: the table of all 115 pictured feature ids in the README, from
  `.tmp/T15/findings.mjs`, with 29 marked off in the release.
- [x] 2026-12-07 10:10 `docs/compare/` written: 26 pairs as JPEG quality 85 (the PNGs were 59 MB),
  four contact sheets, switch sheets, billboard pairs, two finding crops: 48 files, 19 MB.
- [x] 2026-12-07 acceptance: `npm run gate` GATE OK; `npm run smoke` SMOKE OK; `npm run smoke --
  --phone` SMOKE OK; `npm run input`: see Outcomes. File 65,420 bytes (room 116), the same as at the
  start; no source file changed, so the frame-cost counters are the start's (Outcomes).

## 9. Surprises and discoveries

- 2026-12-07 `panelClear` tests buildings only: the original lets its own billboards cut through
  each other (0 to 7 pairs per golden seed, mostly a mid-block banner through a corner roof panel).
- 2026-12-07 A `python3 -` with an empty heredoc hung waiting on standard input (the rule in
  AGENTS.md, broken by this executor); stopped with TaskStop after the 2-minute timeout, no
  process left.
- 2026-12-07 With every picture switch on, this build and the original are close to
  indistinguishable in `street`, `side`, `roof`, `plaza`, `low`, `high`, `foot` and `mega`: the
  visible gap in the release is the switches, not balance.
- 2026-12-07 The original repacks its advert round robin per tier (`packPanels` over the panels kept
  at the tier's density), so its Medium shows other adverts on some panels than its High; this
  build packs once at High's assignment, so on Medium some panels differ from the original's
  (`street-phone`, `canyon-phone`).
- 2026-12-07 On the phone viewport the original's puddles carry vivid reflections of lit facades;
  this build's are dark patches: the mirror's buildings are drawn with windows at their zone
  average (MIRROR program) and Medium's reflection is half a mip blurrier. This is the stranger's
  "car-shaped smear" (`docs/compare/findings/low-phone-puddles.jpg`).
- 2026-12-07 At phone size the windows without glazing bars run together into vertical strips
  (`roof` on the phone), which the desktop roof view hides.
- 2026-12-07 `FEAT_HERO_DETAIL` changed nothing in any reference view or at `edge` t = 1061.3: the
  near ship there is a hauler, lit only by `FEAT_HULL_DETAIL`.

## 10. Decision log

| When | Decision | Why |
|---|---|---|
| 2026-12-07 09:42 | M0 stopped and taken out; the variant kept as a patch | The plan's own requirement (extras never on another panel) needs a keep-apart test; with it the change is 88 bytes and over the cap. Without it, 42 bytes and 0 to 3 extras per seed cut through a roof panel. Over the brief's 40-byte line either way, so the orchestrator decides |
| 2026-12-07 09:38 | Extras continue the sites' stream instead of `rngFork` | All the original's draws are made by then, so the prefix is bit for bit either way; the fork would only cost bytes |
| 2026-12-07 10:00 | No retune (M2) | Every difference seen is a switched-off feature, a structural choice or art (README). Tail lamps match with the street layer alone, so raising their gain would make that pair worse; exposure and bloom match once the switches are on; fog and sky match with sky and ground alone. A number that improves no pair is not changed |
| 2026-12-07 10:00 | Pairs in `docs/compare/` as JPEG quality 85 | The 23 PNG pairs were 59 MB; JPEG brings all 48 files to 19 MB with the detail readable |

## 11. Contract change requests

None.

## 12. Outcomes and retrospective

**Against Purpose.** The claim "it looks like the original" now rests on 26 pairs that were opened
and described (`docs/compare/README.md`), in all three moods and on the phone viewport, with the
similarity of each recorded (95.6 to 98.2, unchanged by this task). Every `signature` feature is in
the pictures. What a viewer who knows the original notices is, in order: flat shop fronts,
unlit near craft, flat facades close up, the missing ring signs, the cloudless sky, the missing
lamp posts and horizon lights. Every one of those is a switch that is off for the cap, and the
README ranks them for T16. Beyond the switches, the differences are structural or art (the list
under "Differences that remain"), none of them a number.

**The fidelity table** is the README's M4 section: 115 pictured ids, 29 off in the release, the
rest as their layer plans record them, each with the pairs it was looked at in.

**Bytes.** 0 spent: the file is 65,420 bytes, room 116, as at the start (`npm run build`). M0 was
measured at +34 (the original's chance), +42 (twice) and +88 (with a keep-apart test) and taken
out; the orchestrator decides (Progress, M0).

**Frame cost.** No source changed, so nothing moved. Phone views at Medium, 448 x 998
(`shot.mjs --layers all`), at the start and the end: `street-phone` 41 draws, 41,268 triangles;
`canyon-phone` 44 draws, 42,480; `high-phone` 40 draws, 33,960. With M0's 2x variant the holo
pass alone went from 2,922 to 3,552 vertices (street-phone), 3,798 to 4,434, 3,288 to 4,104, at
the same draw count; panel records 1,000 to 1,594.

**Acceptance run (2026-12-07, by this executor).** `npm run gate`: GATE OK (verify VERIFY OK,
plans-check --unowned OK). `npm run smoke`: SMOKE OK. `npm run smoke -- --phone`: SMOKE OK.
`npm run input`: INPUT OK. `npm run check:task -- T15`: PASS.

**Not verified.** The pairs on a phone display (the operator's); the tour's smoothness on a real
display; whether the app's Detail row applies Medium live on the desktop (the harness does); the
tile repeat from altitude as a moving sequence; a hero ship close up (none near in any reference
view); viewpoint 1's smear at its own camera (shown at the `street-phone` camera, the same
mechanism inferred); craft against the TypeScript mirror over a whole loop (three instants
against the original instead).
