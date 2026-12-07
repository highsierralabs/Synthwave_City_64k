# Run log: Synthwave_City_64k

The record of how this build was run: what was asked for, what was agreed, what changed,
and what went wrong along the way. Written only by the orchestrating agent, at the time
each thing happens. Times are read from the clock when the thing happens, never
estimated ahead. The design is in [architecture.md](../architecture.md); the work is in
[plans/](../plans/README.md).

This build was started with the `go-claude-go` skill. An agent picking the run up reads
that skill first, then this file.

## Kickoff

| | |
|---|---|
| Started | 2026-12-06 15:47 (Pacific, PST) |
| Main session model | Fable 5.2 (`claude-fable-5-2`), orchestrator only |
| Subagent models | `opus` for planning, building and anything needing judgment; `sonnet` for well-specified routine work; `haiku` for lookups. Never `fable`, never unset, no forks (the machine's local notes). Codex may be given coding work that needs no browser |
| Reviewer | Codex, model `gpt-6.2-astra`, every review round. Probe at 15:48: the header read `model: gpt-6.2-astra`, answer "ok", 7,640 tokens |
| Usage at start | 7-day meter 2% (this session's own file, `usage-log/latest-<session id>.json`, read 15:48); the statusline cache read 3% at 15:44. The two agree to within a point |
| Usage ceiling | none |
| Delivery | private remote, `https://github.com/highsierralabs/Synthwave_City_64k` (to be created after the design is approved) |

**The brief, word for word:**

> We recently took Synthwave_City and built a Demoscene version that was a single html
> file as small as we could make it and maintain the Synthwave_City experience. What I
> want to build next is Synthwave_City_64k that instead of aiming for the smallest file
> size, aims for the highest FIDELITY to the original but it has a HARD CAP at 64k for a
> single html file. I also want to place some more emphasis on performance. The current
> synthwave City build is quite stressful on my phone (pixel 9 pro xl). I can run at
> medium for a little while before the CPU starts heating up and causing issues. The
> goals here are a single html file, highest fidelity to the original and optimized
> performance with a hardcap at 64k.

**Opening questions.** One call of four questions, asked and answered 2026-12-06 at about
15:50. Each question, the options offered, and the answer given, word for word.

1. "New build Synthwave_City_64k: one HTML file, hard cap 65,536 bytes, ported from
   Synthwave_City's source (read only). I will use that name unless you say otherwise.
   If the whole original does not fit under the cap, what gives way first?"
   - **Picture first (Recommended)**: "All seven layers, three moods, wet reflections,
     bloom, the tour and free flight stay closest to the original. Bytes come first from
     menu extras (photo mode, stats, typed seeds, gamepad), then from the radio (simpler
     arrangements or fewer stations), last from the picture."
   - Picture and music: "The five radio stations keep their full arrangements alongside
     the picture. Bytes come from menu extras first, then from fine detail in every layer
     evenly."
   - Every feature present: "Every control, menu row, station and layer of the original
     exists; each one gets simpler as needed. Breadth over depth."

   Answer: **"Picture first (Recommended)"**. The name was not changed.

2. "The original at Medium heats your Pixel 9 Pro XL. What should Synthwave_City_64k do
   on a phone by default?"
   - **60 fps, cool (Recommended)**: "Never renders faster than 60 fps, even on a 120 Hz
     screen; lowers its internal resolution to hold the frame budget; a 30 fps saver
     switch in the menu. Desktop keeps full detail."
   - 30 fps default: "Phones start at 30 fps with the most detail per frame and the least
     heat; 60 fps is a menu switch."
   - No frame cap: "Renders as fast as the screen asks, up to 120 fps; lighter shaders
     are the only saving."

   Answer: **"60 fps, cool (Recommended)"**.

3. "Heat can only be judged on your phone, not on this PC. How should the phone check of
   Synthwave_City_64k happen?"
   - **One checkpoint mid-build (Recommended)**: "When the full city first runs I ask you
     once to try it on the phone (you add the tailnet mapping to the port I name). Other
     work continues while I wait; what you find steers the performance work."
   - Only at the end: "I tune against measurements on this PC (GPU and CPU time per frame
     at phone resolution, compared with the original at Medium) and you test the finished
     file."

   Answer: **"One checkpoint mid-build (Recommended)"**.

4. "Where should Synthwave_City_64k's git history live?"
   - **Private GitHub repo (Recommended)**: "I create highsierralabs/Synthwave_City_64k
     as private and push at milestones, so a copy exists off this PC. Nothing goes
     public."
   - Local commits only: "No remote and no push. No copy exists off this machine until
     you say otherwise."

   Answer: **"Private GitHub repo (Recommended)"**.

**Defaults taken for what was not asked** (each is in the design as a non-goal, a
verification gap or a decision, so it can be changed at the approval):

- The cap is the size of the one file on disk, 65,536 bytes, with the program packed
  inside it and unpacked by the browser (the convention the earlier single-file build
  used).
- The two neighbouring repositories, `Synthwave_City` and `Synthwave_City_html`, are read
  and ported from, and never written to. Both are the operator's own and MIT.
- No licence file for this build: that is the operator's decision after the build.
- Tested here: Chromium on this PC's GPU. Firefox and WebKit as far as Playwright's
  builds can be installed and run; a real iPhone is not available.

## Design approval

| Design | Tag | Approved | The operator's words |
|---|---|---|---|
| 1 | `synthwave-city-64k-design-1` | 2026-12-06 16:41 | "Approve and build with one gotcha for Safari. Web audio is off when the iPhone is set to Silent. So for Safari it needs be treated as playback audio." |

Design 1 was put to the operator at 16:35 (commit `fcff15d`) with a one-screen summary and the
agreed list A1 to A10 word for word. The question offered: Approve and build; Change something;
Stop here. The answer was typed in, as quoted above.

Change made because of the answer, before the tag: requirement R9 now says the page declares its
sound as playback audio so that an iPhone set to Silent still plays it (`architecture.md` §1.2,
§3.9, §6.2, decision D-13). The original already does this (its feature AUD-15) and the audio
plan already kept it; the answer makes it a requirement that no cut ladder may touch.

What the summary told the operator was still open at approval: the original's main-thread CPU
time and audio cost were still being measured, so R6's rows (c) and (d) are ratios with no
baseline figure yet.

## Instructions from the operator during the run

| When | The operator's words | What it changes |
|---|---|---|
| 2026-12-06 20:15 | "It's getting late for me. When my phone test is called for I may not be available immediately. When the time comes if I don't reply shortly let the work come to a graceful stop and I will pick this back up when I can." | The phone checkpoint (`architecture.md` §6.3, decision D-25): the question is asked once; with no answer shortly, the run stops cleanly instead of carrying on with other work. "Cleanly" means: no agent left running, every finished unit committed, the gate run, the tree pushed to the private remote, the servers stopped, and a row under Resumptions saying where to pick up. The local server for the phone is not left running overnight; it is started again on resumption |
| 2026-12-07 08:11 | "Resume", then, given the phone steps and told to add their own mapping: "Can you set this up on Tailnet? I am not on my local network currently." | The orchestrator added the mapping itself, for this test, on the operator's word: `tailscale serve --bg --http=5210 http://127.0.0.1:5210` (tailnet only; no funnel exists or was added). Checked: the lab page answers 200 over the PC's tailnet name. It was taken off again (`tailscale serve --http=5210 off`) at 08:37, when the test was over, and the server stopped; nothing listens on 5210. The standing rule (the operator adds mappings; a run adds none) is unchanged for everything else |
| 2026-12-07 08:55 | After the phone test: "My only feedback so far, and this extends to the original Synthwave City as well, is we need a few more billboards in the city. The Billboards feel a little sparse. Whether that fits in with the hard cap I'll leave up to you." | This build gets more billboards than the original has, on the operator's word: a deliberate difference from the original, entered in the fidelity ledger as such. How: the original's billboards stay exactly where the original puts them (same seed, same sites, so the reference pairs still line up) and more are added after them from a separate random stream; done in the fidelity pass (`plans/T15-fidelity-pass.md`), which shows the pictures before and after and measures the bytes and the frame cost. The original itself (`Synthwave_City`, public) is not this run's to change: proposed in the closeout |

## Design changes

Requests to change something under "What is agreed" in architecture.md. One row each, and
a section below the table for each with: the agreed item it touches, the evidence, the
options with what each costs and which was recommended, what was blocked meanwhile, and the
operator's answer word for word.

| Id | Raised | Agreed item | What | State | Design tag after |
|---|---|---|---|---|---|
| DC-01 | 2026-12-07 04:34 | A2, requirement R6 (b): "GPU time per frame at most 60% of the original's" | How (b) is measured: as shipped with vsync on it reads 130%; with the GPU at full clock 15%; as GPU busy time per second 47% | Answered 2026-12-07 06:35: the full-clock reading is accepted (D-28). R6's text is unchanged | none needed: no agreed row changed |

### DC-01: how R6 (b) is measured

- **The agreed item.** R6 (b), part of A2: GPU time per frame, at the phone's viewport at Medium on the tour, at most 60% of the original's, with the same tool on both. The text names no vsync setting; after approval the orchestrator chose vsync on (D-14), when both builds drew every display tick.
- **The evidence** (`docs/PERF.md`, three runs each, the original measured the same day). As shipped, vsync on: 2.650 ms [2.634..2.675] against 2.035 [2.018..2.056], 130%. With the 60 cap removed in a copy, vsync on: 1.258 against 2.035, 62%. Both drawing every tick with vsync off (GPU at full clock): 0.227 against 1.507, 15%. GPU busy time per second as shipped: 159 against 336 ms, 47%. Triangles per frame: 37,500 against 2,106,429. The cause, by the executor's measurements pass by pass: capped at 60 on a 165 Hz display this build's GPU idles nearly all the time and lowers its clock, so the same frame reads about 11.7 times its full-clock cost; the original, drawing every tick, reads 1.35 times.
- **The options.** (1) Recommended: judge (b) at full clock (15%, met) and quote the as-shipped figures beside it; no work changes. (2) Judge (b) as GPU busy time per second (47%, met); no work changes. (3) Keep vsync on as shipped and record (b) as missed; no further cut is expected to bring a mostly idle GPU under 1.22 ms, so the miss would stand in the closeout. Dropping the 60 cap to make the number read better is not offered: it is R5, and it would heat the phone.
- **Blocked meanwhile.** Nothing: only the wording of the R6 table in `docs/PERF.md` and the closeout depends on it. The executor had set T14's plan `blocked`; the orchestrator set it back to `in-progress` with this request open.
- **The operator's answer** (2026-12-07 06:35, by AskUserQuestion; the question gave the three figures and said no work changes either way; the options were "Full clock (Recommended)", "Busy time per second" and "As shipped, record a miss"): **"Full clock (Recommended)"**. So R6 (b) is judged with both builds drawing every tick, vsync off (0.227 ms against 1.507 ms, 15%, met), and the as-shipped figures are quoted beside it.

## Reviews

One row per review round, added when the round comes back. "Model as reported" is read
from the reviewing tool's own output, not from the command that was typed.

| Round | When | What was reviewed | Reviewer | Model as reported | Findings | Confirmed | Fixed in |
|---|---|---|---|---|---|---|---|
| 1 | 2026-12-06 22:26 | The engine, helper, contracts, plan, post, every layer, audio, camera and the pack and shader-minify tools at `a344a90` (not the app shell or governor, still stubs) | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 16 | 13 confirmed (1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15), each by a test or measurement that failed first; 4 and 9 are the original's own behaviour line for line and left; 16 dismissed (browsers deliver no animation frames to a hidden page) | `37b0881` to `3592b20` (layers), `87a59b9`, `db045cf` (engine, helper, packer) |
| 2 | 2026-12-07 00:06 | The page (`src/main.ts`, `src/app/`), never reviewed before, and everything changed since round 1 (the asynchronous start-up in the helper and engine, the packer, the round 1 fixes), on a snapshot of `51ffd52` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 18 | 15 confirmed, each by a test or scenario that failed first, and fixed (1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 17, 18); 12 (the touch buttons and an iPhone's safe area) fixed without a way to test it here; 16 (two layout reads a frame) measured at 6 to 8 microseconds and left; 3 is the governor stub, T14's | `da4948d` (audio), `2353fb3`, `76232d9` (engine, packer, camera), `b0b8926` (page) |
| 3 | 2026-12-07 01:21 | Every change to `src/` and `tools/` since round 2 (the fixes), as a diff with the whole tree beside it, and the sequences the page makes possible, on a snapshot of `b0b8926` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 11 | 7 and 8 (the two list pads shrunk in round 2 could cut a lamp halo at low resolution and a hauler's trail tip) accepted on the reviewer's geometry and settled by the orchestrator: both pads put back. The other nine (1, 2, 3, 4, 5, 6, 9, 10, 11) each confirmed by a test or scenario that failed first, and fixed | `7df63cd`, `5046c72` (pads); `4b905be` (audio), `69958eb` (engine), `caf1a0b` (camera), `69d2a45` (post), `29d3602` (page) |
| 4 | 2026-12-07 02:43 | Round 3's fixes: every change to `src/` and `tests/` since round 3 as a diff with the whole tree beside it, and what shares the state each fix touches, on a snapshot of `f0f3ebc` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 8 | 8 (a lamp halo cut at a render height of 48 pixels) dismissed as posed, but the same geometry at the lowest height a phone reaches (about 195 pixels) took the street pad from 12 to 14 m. The other seven each confirmed by a test or scenario that failed first, and fixed: a gamepad call that throws under a permissions policy; a stale tab saving when hidden (the save on hiding is gone: every change already saves); the loop drawing on after a start-up failure; the menu replacing a failure message on the fourth frame; Escape entering after a context loss; Resume without focus when the menu reopens (seen in all three engines); gamepad polling after the last pad leaves | `73b9848` (engine), `18fa671` (camera), `2b99bf5` (street), `3f991d4` (page) |
| 5 | 2026-12-07 05:33 | The performance task's new work (the governor and its rule, post split into three programs, the lab page, the local server, the lab build) and round 4's fixes: every change to `src/`, `dev/`, `scripts/` and `tests/` since round 4 as a diff with the whole tree beside it, on a snapshot of `397e76b` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 17 | Triage by the orchestrator. **Fixed by an executor, each confirmed by a failing test first (13 relabelled, not fixed: the lab now says "bloom gain 0 (first bloom pass still runs)"):** the governor's rule (1: a 60 cap on a 75 Hz display draws 13.3, 13.3, 13.3, 26.7 ms and is read as slow, down to Low; 2: long frames counted during the wait and carried across a step, so a recovered device is still stepped to Low; 5: dragging a window's edge lowers the scale; 10: one missed frame a second stops the scale ever recovering); 11 (the optional probe can sample late and keeps probing under the menu); 8 (an automatic tier step lands mid-frame), if cheap; 4 (after a context loss the HUD and keys still work behind the notice); 6 (a governor step under `?q=high` can store a tier above the user's saved one); 3 and 16 (the local server follows a link out of `dist/`, and a malformed request stops it); 13, 14, 15 (the lab: "bloom off" still runs the first pass, labels that claim a mirror on Low or a probe that is compiled out, a bench that counts time in the background). **Left, with the reason:** 7 (two tabs of the city open at once: the last to save wins; a merge on save was judged not worth its bytes); 9 (a failure just after the fourth frame leaves the crash mark, so the next load starts a tier lower: that is what the mark is for); 12 (the lab clears stored settings on every load: on purpose, so benches start alike; the candidate's step uses `?q=medium`); 17 (HUD buttons can take Shift+Tab focus for 0.6 s while the menu fades in, on a touch device with a keyboard) | `21d428d` (governor, lab), `b229ceb` (engine, server), `d51db03` (page) |
| 6 | 2026-12-07 06:29 | Round 5's fixes, above all the rewritten governor rule: every change to `src/`, `dev/`, `scripts/` and `tests/` since round 5 as a diff with the whole tree beside it, on a snapshot of `ae118c4` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 16 | **Fixed after the phone checkpoint by one executor, each confirmed by a failing test first:** governor findings 1, 2, 4, 5 and 8, and the page's 3 and 7. The probe's 9, 10, 12 and 15 went with the probe (removed). The lab's 13 and 14 fixed. **Confirmed and not fixed: 6** (a rotation on the frame a tier step is due; the engine change cost 24 bytes). As first logged: Six on the governor (with no cap a healthy 30 Hz display is stepped to Low; a failed scale is retried every 334 frames; a rare very long frame is under-counted; waits counted in frames make the slowest device wait longest; a rotation on the frame of a tier step; a no-op step up restarts the wait), three on the optional probe, two on the page (a forced tier after a failed start can raise the stored tier; the radio plays on after a context loss with the mute key inert), three on the lab's accounting after an interruption. None changes what the phone test measures (a 120 Hz phone capped at 60), and the governor's constants are tuned with the phone's readings in the performance task's last milestone, so they are listed there. Two dismissed (11, 16: the local server against a file swapped mid-request and a `#` in a file name) | `a901909` (governor, lab), `49f3e05` (page) |
| 7 | 2026-12-07 09:26 | Round 6's fixes: the governor rule as changed again, the probe's removal, the two page fixes; every change to `src/`, `dev/`, `scripts/` and `tests/` since round 6 as a diff with the whole tree beside it, on a snapshot of `f98893c` | Codex (`codex exec` 0.171.0, read-only) | `gpt-6.2-astra` | 8 | **Four fixed by one executor, each confirmed by a failing test first:** 1 (a visit with `?q=low` now overwrites the saved tier: round 6's fix went too far), 4 (any runtime error, not only a context loss, now keeps the sound off after hiding and showing the page: the same), 5 (the wait before retrying a higher scale doubles without limit: 21 minutes after eight failures), 8 (the lab's uncapped bench still judges against 60). **Not fixed, with reasons in `.tmp/review/r7-findings.md` and the performance plan:** 2 (a display or power mode ticking at 30 under the 60 cap reads as load and ends at Low: not new, and not separable from real load by intervals; a known limit for the README), 3 (a 650 ms stall every second), 6 (a resize after a good step up costs one doubled wait), 7 (a device at one frame a second waits 25 s) | `9dcd519` (page), `7c828c6` (governor, lab) |

## Decisions made for the operator

Calls that did not touch what was agreed but that the operator might still have wanted a
say in. One line each, with where the reasoning is.

| Date | Decision | Where it is recorded |
|---|---|---|
| 2026-12-07 | The squeeze ends with at least 128 bytes of room, not the design's 256: the three review rounds since the governor landed cost 32 bytes net between them, and every byte of room is picture not shipped | `plans/T16-squeeze.md`, Decision log |
| 2026-12-07 | The extra billboards: about 1.6 times the original's street and avenue billboards in view (238 to 391 listed in the street view, 53 to 102 on the phone's), for 42 bytes. A few of them per city may cut through a roof billboard at a corner, as some of the original's own do; the test that would keep them apart cost 46 bytes more and put the file over the cap | `architecture.md` D-31, D-32; `docs/compare/billboards/` |
| 2026-12-07 | Switched-off picture features come back in the order the side-by-side pictures rank them (shop fronts first, then ship hull detail, then room interiors), not in the design's class order, which would have put the hero ships' detail first | `architecture.md` D-32, `docs/compare/README.md` |
| 2026-12-07 | Known limit, not fixed: a display or power-saving mode that ticks at 30 while the cap is 60 reads as load, and the governor ends at Low and stores it. Frame intervals alone cannot tell that from a slow device; the 30 fps saver in the menu avoids it | Reviews table, round 7, finding 2; `plans/T14-performance.md` |
| 2026-12-07 | The squeeze may take three visible page cuts (the favicon 88 bytes, the second full-screen icon 48, the theme colour and home-screen meta 32) when what one buys turns a picture feature back on: the picture comes last in the operator's order, and these are not picture. Told to the operator the same morning | `plans/T16-squeeze.md`, "After the phone checkpoint" |
| 2026-12-07 | With no frame cap (the desktop default) the governor aims at 30 frames a second, so a desktop is only stepped down when it draws under about 24; a display that itself runs at 24 Hz sits on that line | `architecture.md` D-30 |
| 2026-12-07 | The GPU probe is removed, not just off: neither kind works on the operator's phone | `architecture.md` D-29, `docs/PERF.md` |
| 2026-12-07 | One review finding is confirmed and left: turning the phone on the exact frame the governor is about to lower the detail tier stores one tier lower than needed (the user can raise it in the menu); the fix cost 24 bytes of the 116 left | `plans/T14-performance.md`, finding 6 |
| 2026-12-07 | More billboards are added without moving the original's (a separate random stream after the original's sites), which costs a few more bytes than raising the original's odds would | `architecture.md` D-31, `plans/T15-fidelity-pass.md` |
| 2026-12-07 | The governor ships without its GPU probe, and the hero ships' extra detail (freighter containers and mast, airship fins, patrol wings; 218 bytes) is switched off to pay for the governor, as a holding position the final squeeze tries to reverse first | `architecture.md` D-27, `plans/T14-performance.md`, `plans/T16-squeeze.md` |
| 2026-12-07 | A lamp halo could be cut at the view's edge on Low in landscape on the phone with the address bar showing (render height about 195 pixels; the street pad covered 215): the pad goes to 14 m at no byte cost | `plans/T07-street-life.md`, review round 4, finding 8 |
| 2026-12-07 | The page stays at about 4,350 bytes (budget 2,900): a squeeze pass found nothing large without changing what is seen. Its executor listed cuts that would be visible and are not taken: no favicon (88), one full-screen icon for both states (48), no theme colour or home-screen meta (32). So the picture's `subtle` features stay off unless the final squeeze finds the bytes elsewhere | `plans/T13-app-shell.md` M5 |
| 2026-12-07 | If a shader fails to link on some device, the page shows the failure message with the log over the running city and the user cannot enter; letting them enter anyway would cost about 50 bytes | `plans/T13-app-shell.md` M5, finding 1 |
| 2026-12-06 | To fit the cap when the page landed, forty switches were turned off in the agreed order: all six menu extras (stats overlay, photo mode, gamepad, keys table, title ornament, typed seed field), the radio's four rungs (so three stations, not five), and every `subtle` picture feature. No `signature` or `supporting` feature is off. This is a holding position: the page is being squeezed and the squeeze task turns picture features back on first | `plans/T16-squeeze.md` Progress |
| 2026-12-06 | First frame from a fresh profile: 1.2 s in Chromium here, about 6 s in Firefox and WebKit (the original: 1.9 s), against the design's starting value of 1 s; the title shows meanwhile. Left there for the performance task and the phone to judge | `plans/T00-foundation.md`, `plans/T14-performance.md` |
| 2026-12-06 | Two reviewer findings were left as they are because the original behaves the same line for line: a viewpoint change glides through buildings; a round roof's rim does not stop the camera | `plans/T12-camera.md`, `plans/T02-city-plan.md` |
| 2026-12-06 | The cap is the size of the one file on disk, with the program packed inside it | `architecture.md` R1, §2.3 |
| 2026-12-06 | The typed seed field (asked for by the operator in the original) is on the cut ladder as the last of the menu extras; `?seed=` and New always stay. Said in the approval summary | `architecture.md` §5.1 |
| 2026-12-06 | Performance promise R6 set at 40% of the original's triangles, 60% of its GPU time, no more CPU, 25% of its audio node creation; the working budgets are tighter | `architecture.md` R6, §5.3 |
| 2026-12-06 | The linear-time container, 144 bytes larger than the earlier build's, for a start twenty times faster at this size | `architecture.md` §2.3, D-03 |
| 2026-12-06 | The radio is re-voiced for run-time cost, not ported node for node | `architecture.md` D-09, `plans/T11-audio.md` |
| 2026-12-06 | Billboard art is generated from a grammar instead of the original's hand-drawn routines; the five station billboards are kept | `architecture.md` D-10, `plans/T10-holograms.md` |
| 2026-12-06 | Detail changes live (no reload) and the menu gains a Frame rate row | `architecture.md` §3.9 |
| 2026-12-06 | Firefox and WebKit are smoke-tested from Playwright's cached builds; nothing was installed for it | `architecture.md` §2.3, §6.1 |
| 2026-12-06 | `npm run verify` shoots a differing pair a second time and fails only if the difference repeats: a one-level flicker of up to six pixels between loads of the same page was seen about once in twenty comparisons, cause not found. The sabotage test still fails | `plans/T00-foundation.md` Decision log, M5 |
| 2026-12-06 | The canvas is drawn at the scene's resolution and the browser scales it to the screen, instead of a final full-resolution pass | `plans/T00-foundation.md` section 4.1; `plans/T03-post.md` |
| 2026-12-06 | The city plan's budget raised 4,200 to 4,500 and the audio's 5,500 to 6,500 (provisional); the audio is still the first thing after menu extras to give bytes back | `architecture.md` D-15, D-16 |
| 2026-12-06 | Scene and bloom targets stay half float on every tier (the cheaper format banded in the sky and darkened the bloom); bloom keeps seven levels | `architecture.md` D-17, D-18 |
| 2026-12-06 | The audio's own target of half the original's render time was missed (about equal); not loosened, handed to the performance task. The agreed measure R6 (d) is met | `plans/T11-audio.md`, `plans/T14-performance.md` |
| 2026-12-06 | The holograms' budget raised 5,400 to 7,000 and the camera's 4,300 to 7,600, both provisional, after each stopped at its plan's stop line. The advert art and the tour are kept whole; the paper budgets no longer sum under the cap, so the squeeze will turn switches off in the agreed order (menu extras, the radio, then subtle picture features) | `architecture.md` D-19, D-20; the two plans' Decision logs |
| 2026-12-06 | Air traffic (9,000), street life (7,400) and the camera (8,100) closed over their planned budgets with nothing cut; the holograms' budget went to 8,200 so the wire holograms over the plazas are built, while four subtle panel effects (glitch, fringing, rolling bar, bob and sway) are not built at all. With everything on, the finished file is expected to be about 4,700 bytes over the cap; the squeeze turns switches off in the agreed order | `architecture.md` D-21 to D-24 |
| 2026-12-06 | Two acceptance items accepted as open: the air and street layers' numeric shader-against-mirror agreement scripts were not written; packer equality with the original and the side-by-side views stand in their place | `plans/T08-air-traffic.md`, `plans/T07-street-life.md` |
| 2026-12-06 | Plans T01 to T13 were set `ready` against the contracts as built, with each executor amending its plan's Interfaces as its first step, instead of the orchestrator rewriting twelve plans by hand | this log, "Progress" |

## Incidents

Things that went wrong with the run itself, not with the build: a model limit, a hook that
misfired, work lost or redone, a process left running, a check that failed through no
fault of the change. Added when they happen.

| Id | When | What happened | What it cost | How it stands |
|---|---|---|---|---|
| I-01 | 2026-12-06, design phase | The agent measuring the original was refused when it tried to write its report file ("Subagents should return findings as text, not write report files"); the three inventory agents had written theirs without trouble | Nothing lost: it returned the whole report as text, and the orchestrator wrote `docs/original/perf-baseline.md` from it | Closed. Later briefs ask for findings in the report and name files only for plans and code |
| I-02 | 2026-12-06, design phase | A heredoc in the Bash tool stripped every backslash from a script the orchestrator was writing | A few minutes; the script was rewritten with the file tools | Closed. The rule is in `AGENTS.md` |
| I-06 | 2026-12-06 19:15 to 19:18 | The orchestrator stamped its two budget rulings in the plans of T10 and T12 with times a few minutes ahead of the clock ("19:20", "19:35"; the commits are at 19:15 and 19:18), against this log's own rule | Nothing but accuracy | Open in the plans (their executors are working in them and the briefs cite the stamps); the commit times are the true ones. Times in this log are now taken from the commits |
| I-07 | 2026-12-06, wave 2 | The T09 executor deleted a scratch bundle in the shared `.tmp/shot/` folder that belonged to a sibling (it took "the newest folder") | Nothing: the folder is throwaway scratch and its owner's shots had finished | Closed. `AGENTS.md` now says to bundle into one's own scratch folder |
| I-08 | 2026-12-06, wave 2 | The T05 executor's `npm run smoke` was refused by the session's permission check, so the ground was not tried in Firefox or WebKit by its own task | That check, for that task | Closed 22:12: `npm run smoke` passed on the whole file in Chromium, Firefox and WebKit |
| I-09 | 2026-12-06, wave 2 | Whole-app `npm run verify` timed out waiting for a first frame while several layers were half-written, and showed a one-level flicker of a few pixels between loads once the air layer was mounted | The whole-app check could not be used during the wave; tasks verified with their own layers | Closed 22:12. The timeout was a defect, not load: the packed page threw in Chromium (see Progress). The flicker is the GPU switching between two states for the same frame; `verify` now passes only on an identical pair, with the software rasteriser as the tie-break |
| I-04 | 2026-12-06, waves 1 and 2 | Twice (T03, T10) an executor's Bash command contained `python -`, which waited on standard input and was moved to the background until the executor stopped it | Minutes; no file was harmed | Closed. Later briefs forbid commands that read standard input |
| I-05 | 2026-12-06, wave 2 | A browser launched by a T10 scratch script used Playwright's default profile in the system temporary folder instead of one under `.tmp/` | Nothing; the browser was closed and the profile is Playwright's own throwaway | Closed. Later briefs say to pass a profile or use `scripts/lib/browser.mjs` |
| I-03 | 2026-12-06, design phase | The measuring run took 88 minutes, so the design was put to the operator with the CPU and audio baselines still open; the approval summary said so | R6 rows (c) and (d) had no baseline figure at approval | Closed at 17:25: figures filed, `architecture.md` §5.3 and D-14 |

## Progress

Units of work as they were checked and committed by the orchestrator. Times are local (Pacific).

| When | Unit | Commit | Checked how |
|---|---|---|---|
| 2026-12-06 16:35 | Design 1 put to the operator | `fcff15d` | `plans-check --unowned` OK |
| 2026-12-06 16:42 | Design 1 approved, tagged, private remote created, first push | `7540b19` | `plans-check --unowned` OK |
| 2026-12-06 17:25 | The original's full frame-cost baseline filed | `ccad267` | read against the measuring agent's report |
| 2026-12-06 17:39 | T00 foundation: all six milestones | `123284c` | the orchestrator ran `npm run gate` (GATE OK: 91 tests, hashes on the GPU, verify, plans-check), `npm run smoke` (three engines), `npm run size` (core 3,840 of 5,200), `check:task -- T00`, and opened a probe picture (towers with lit windows, the sun, their reflection in the mirror floor) |
| 2026-12-06 17:41 | Pushed; wave 1 started: T01, T02, T03, T11, one Opus executor each | `91c8ef9` | gate green over the pushed tree |
| 2026-12-06 18:05 | T02 city plan: done. R2 holds for six seeds | `2ea3ed9` | the orchestrator ran `check:task -- T02` (77 tests) and the golden generator (unchanged, same hash) |
| 2026-12-06 18:04 | T03 post: built; its checks on the real sky and ground wait for them | `5a46196` | `check:task -- T03`; a probe picture through post opened (sun glow, vignette, reflections) |
| 2026-12-06 18:13 | T01 reference tools: done | `157906f` | `check:task -- T01` (18 tests); a compare pair opened (the original above, this build still black); no server left listening |
| 2026-12-06 18:50 | T11 audio: built and checked; closed by the orchestrator with its budget raised to 6,500 and its audio-thread load handed to T14 | af2bdb9, 87baff5 | `check:task -- T11` (14 tests); `tests/audio/browser/live.mjs` ALL PASS, including the playback-audio line before the audio context |
| 2026-12-06 18:55 | Gate green after wave 1 (16,010 bytes, 49,526 of room); pushed; wave 2 started: T04 to T10 and T12, one Opus executor each | a9ea3f6 | the orchestrator ran npm run gate: GATE OK |
| 2026-12-06 19:13 | T04 sky: done | `5687516` | `check:task -- T04`; the sun view beside the original opened: sun, stripes and ridges on the same pixels, stars re-placed |
| 2026-12-06 19:15 | T10 M1 (the advert atlas generator) committed; the task stopped at its byte gate, was ruled on (D-19) and restarted with a fresh executor | `2ddc9b3`, `63a6ad3` | `check:task -- T10`; its atlas beside the original's opened: the same 24 adverts and station billboards in the same cells, plainer type |
| 2026-12-06 19:18 | T12 M1 (the tour) committed with the untested rig and input code; the task stopped at its stop line, was ruled on (D-20) and restarted with a fresh executor | `62a4751`, `bd7fd6a` | `check:task -- T12` |
| 2026-12-06 19:26 | T06 buildings: done, all 28 features, under budget | `93fad75` | `check:task -- T06`; the canyon view beside the original opened: indistinguishable at a glance |
| 2026-12-06 19:27 | T05 ground: done, all 18 features, under budget | `9558c4d` | `check:task -- T05`; the street view (sky, ground, buildings) beside the original opened: same curbs, markings and reflections; puddle shapes differ, the lamp post is straight |
| 2026-12-06 19:41 | T09 beams: done | `4454adc` | `check:task -- T09`; the skyline view beside the original opened: pillars in the same places and colours; searchlights and lasers point differently (site seeds stored at 32-bit precision; a request to T02 is open) |
| 2026-12-06 19:44 | T08 air traffic: done, closed by the orchestrator at 8,970 bytes (budget 9,000, provisional) | `94e55f4`, `129b859` | `check:task -- T08`; the rooftop view beside the original opened: the same craft and trails in the same places |
| 2026-12-06 19:46 | T07 street life: done, closed by the orchestrator at 7,374 bytes (budget 7,400, provisional) | `42ee0e7` | `check:task -- T07`; the street view with every layer but holograms beside the original opened: the same vehicles and people; the cars ahead have weaker tail-lamp glow |
| 2026-12-06 19:46 | T10 M2 to M4 (panels, treatment, tickers) committed at 7,300 bytes; ruled on a second time (D-23) and restarted for the wire holograms | `850b004`, `2bcfd52` | `check:task -- T10` |
| 2026-12-06 20:09 | T12 camera: done, closed by the orchestrator at 8,056 bytes (budget 8,100, provisional) | `9bd3dcd`, `e9eba38` | `check:task -- T12`; the orchestrator ran `npm run input`: INPUT OK, 20 of 20 |
| 2026-12-06 20:36 | T10 holograms: done, closed by the orchestrator at 8,442 bytes (budget 8,450, provisional) with the wire solids on; the cone and floor ring under them and four subtle panel effects are not built | `a910cf6`, `a917d5e` | `check:task -- T10` (20 tests); the plaza view beside the original opened: the wire solid in the same place, size, pose and colours |
| 2026-12-06 22:12 | Maintenance pass on the shared files (one opus agent, alone in the tree): the holograms' switch names; the beams seeded from 64-bit site values (140 of 140 searchlights and lasers now match the original, from 3); textures created on a scratch unit; `verify` made reliable with no tolerance; `laneSpan`; the reference tools; the harness. It found the packed file broken in Chromium (an option written `true` shipped as `1` and the hologram atlas threw), which the orchestrator fixed | `aad3c45` to `a344a90` | The orchestrator ran `npm run gate`: GATE OK, the first pass with the whole city (65,460 bytes, 76 under the cap, app and governor still stubs); `npm run smoke`: SMOKE OK in Chromium, Firefox and WebKit, but the first frame takes 6.8 to 9.6 s |
| 2026-12-06 22:13 | Pushed wave 2 and the maintenance pass to the private remote | `a344a90` | `pre-push` scan passed |
| 2026-12-06 22:14 | T13 (the page) set `ready` and started; a second agent started on start-up time in T00's files, in parallel, with separate paths | `f394540` | |
| 2026-12-06 23:03 | Review round 1, the nine findings in layer, audio, camera and plan files: seven confirmed and fixed, each with a test or measurement that failed first (near aircraft trails, steady marker lights, the gamepad under the menu, a pad chord lost on a station change, spire beacons culled, a people group drawn as a sidewalk group, the ripple seam at the loop wrap); two left as the original's own behaviour (the viewpoint glide, the round-roof rim) | `37b0881` to `3592b20` | The orchestrator ran `check:task` for T02, T05, T06, T07, T08, T11 and T12 (all PASS) and opened the trails picture before and after beside the original. Not yet run on the packed file: the gate and the smoke test wait for the app shell |
| 2026-12-06 23:08 | Start-up time (one opus agent in T00's files): the first frame took 7 to 9 s because 27 programs were linked one after another, plus a hidden 1.7 s stall at the first draw. Programs now link in the background and the loop starts when they are ready; list ids go to the GPU as floats. Chromium 9.0 s to 1.6 s (1.9 s with the CPU slowed four times); Firefox and WebKit still about 7.5 s (no parallel compile there); the original 1.9 s. The design's starting value of 1 s is not met | `c6fc57d`, `9c13c06` | `npm run check` CHECK OK by the orchestrator; the executor's `gate -- --keep-going` passed every step but the size cap (the app shell in flight puts the file at 70,882) |
| 2026-12-06 23:59 | Review round 1, the six findings in the engine, helper and packer: all confirmed and fixed with tests in the gate (the packer picks a padding the shipped unpacker reads back exactly; a failed program draws nothing; multisampling guarded and freed; the scale clamped at both ends; the camera runs before the other updates, so lists see this frame's view) | `87a59b9`, `db045cf`, `6379b4d` | In the orchestrator's gate run below |
| 2026-12-06 23:59 | T13 the page: built (title, menu, HUD, settings, messages, boot order). It costs 5,348 bytes against a budget of 2,900, which put the file 5,242 over the cap; forty switches were turned off in the agreed order to fit (every menu extra, the radio's rungs, and every `subtle` picture switch): 65,332 bytes | `8df7020`, `51ffd52` | The orchestrator ran `npm run gate` (GATE OK, nine steps), `npm run smoke` (SMOKE OK in Chromium, Firefox, WebKit: first frame 1.2 s, 5.8 s, 6.2 s), `npm run smoke -- --phone` (Medium, 60.0 frames a second drawn at 165 ticks; 30 with the saver) and `npm run input` (INPUT OK, 50 scenarios), and opened the title and menu pictures at desktop and phone size. Two gate failures on the way were the checks' own (unit tests and input scenarios assumed every switch on) and were fixed |
| 2026-12-07 00:00 | Pushed to the private remote. Started in parallel: review round 2 (Codex, on a snapshot of the commit), a stranger's-eyes test of a copy of the built file, and a byte squeeze of the page (T13 reopened, M5), because the page's overrun is what turned the picture switches off | `51ffd52`, `07aa3cb` | |
| 2026-12-07 00:45 | Stranger's-eyes pass (one opus agent, its own copy of the built file at `51ffd52`, Chromium desktop and phone emulation, Firefox, WebKit; it read no source). 14 findings. Routed: Detail Low then High keeps the low resolution (engine); free flight ends up inside buildings and the road is cut off when flying very low (camera, to be compared with the original first); the no-WebGL2 message's layout, a title jump, label wraps (page). Confirmed again: a phone can choose Display and render 165 frames a second (review 2's finding against R5). Left as the original's behaviour: New reloads to the title; an invalid seed gives city 1984. Worked: no network request in any run, sound only after ENTER, settings remembered, 5 minutes steady with a constant heap, resize, rotation, two tabs | | The orchestrator opened two of its pictures (the low-flight frame; the smear on the road). Not tested by it: the sound heard, a real phone, a truly hidden tab, full screen in Firefox and WebKit |
| 2026-12-07 01:01 | Review round 2 and the stranger's findings in the engine, helper, packer and camera: fixed with failing tests first (a tier change now starts at the tier's full resolution; `frames` counts completed frames; a spare depth buffer freed; the packer falls back instead of failing; a lost gamepad's sticks cleared; digit keys left alone without viewpoints). "Free flight inside buildings" was not the camera: 900 simulated flights match the original's path and never enter a box; the tester saw the flat wall left by the switched-off shop interiors. "The road cut off when flying low" is a car roof under the camera; the original shows the same. The street's and air's list pads shrank (0 pixels differ over 286 frames on the software rasteriser) | `2353fb3`, `76232d9`, `f3728ce`, `740147d` | In the orchestrator's run below |
| 2026-12-07 01:13 | T13 M5: review round 2's ten page findings fixed (among them R5's: a touch-first device now offers 30 and 60 only, and a stored Display restores as 60), the stranger's page items fixed where cheap. **The page's byte squeeze did not work:** about 100 bytes found, the fixes cost as much; the page is 4,354 bytes at the release's switches against a budget of 2,900 | `b0b8926` | The orchestrator ran `npm run gate` (GATE OK; 65,356 bytes, 180 under the cap), `npm run smoke` (SMOKE OK in three engines), `npm run smoke -- --phone` (60.3 frames a second at Medium) and `npm run input` (INPUT OK); pushed; review round 3 started on a snapshot of this commit |
| 2026-12-07 02:36 | Review round 3's nine remaining findings fixed by one executor, each with a failing test first: the closing menu is inert (a tap where New was, within 600 ms of Resume, loaded another city); the title and menu go when the context is lost; an exception in a frame before the menu shows the failure message (in Chromium only as "Script error.", because the container evaluates the program through a promise; a fix in the container costs 20 bytes and is not taken); a tab coming back no longer saves; an early mute holds; the mirror target is freed on Low; an early gamepad is polled. The file grew 72 bytes | `4b905be`, `69958eb`, `caf1a0b`, `69d2a45`, `29d3602` | The orchestrator ran `npm run gate` (GATE OK; 65,428 bytes, 108 under the cap), `npm run smoke` (SMOKE OK in three engines; first frame 1.1 s, 5.8 s, 6.1 s), `npm run smoke -- --phone` (60.0 frames a second at Medium) and `npm run input` (INPUT OK, 73 lines); pushed; review round 4 started on a snapshot of this state |
| 2026-12-07 04:24 | T14 M1 to M4 (one executor, alone in the tree): the lab page (`npm run lab`: `dist/lab.html` with every picture switch on and `dist/lab-release.html`), the measurements against the original (`docs/PERF.md`), the governor (162 bytes; the rule unit-tested, seen failing first), a local server with a lifetime (`npm run serve -- --for 45`), and the checkpoint's instructions in the plan. R6 (a), (c), (d) met (triangles 1.8% of the original's, main thread 0.41 to 0.46 ms against 0.46, audio nodes 1.4 to 4 a second against 42 to 178); (b) read 130% as shipped and 15% at full clock: DC-01. R7 met (p95 6.2 ms at 2560 x 1440 High). Post split into three programs (the frame as shipped 4.04 to 2.65 ms, 0 bytes, 0 pixels differ on the software rasteriser). WebKit's half frame rate is the menu overlay, and only while the menu shows. Not measured: fill, the sky and ground tier branches | `c706c7c`, `5e4a517`, `0147b97`, `b73eb39` | The orchestrator ran `npm run gate` (GATE OK; 65,356 bytes, 180 under the cap), `npm run smoke` (SMOKE OK; WebKit's picture is now the menu over a blank canvas, a Playwright WebKit fault on a resized canvas), `npm run smoke -- --phone` (60.0 frames a second; the scale falls under load and recovers; a tier step survives a reload), `npm run input` (INPUT OK), `npm run lab`; looked at the lab panel and summary pictures |
| 2026-12-07 05:26 | Review round 4's findings fixed by one executor, each with a failing test first, and one of the orchestrator's own: **the governor acted while the title or menu was showing** (in WebKit the menu overlay alone slows frames to about 44 a second; the scale fell within 5 s and the tier was stepped down and stored before the city was seen). It now counts frames only while the city is flown and ignores 120 frames after each ENTER or Resume. The batch cost 48 bytes | `73b9848`, `88a75df`, `18fa671`, `2b99bf5`, `3f991d4` | The orchestrator ran `npm run gate` (GATE OK; 65,404 bytes, 132 under the cap), `npm run smoke` (SMOKE OK; WebKit's canvas is back at 1280 x 720 with a real picture), `npm run smoke -- --phone` (60.0 frames a second; governor checks pass) and `npm run input` (INPUT OK); pushed; review round 5 started on a snapshot of this state |
| 2026-12-07 06:22 | Review round 5's findings fixed by one executor. **The governor has a new rule**: a running average of the frame interval over the target instead of a count of long frames, held at 1 through every wait. Before: a 60 cap on a 75 Hz display reached Low at frame 275 though it drew 60 a second; a device that recovered after reaching the scale floor was still stepped to Low; one missed frame a second stopped the scale recovering in 12,000 frames; dragging a window's edge stepped the scale and the stored tier. After: none of 60, 75, 90, 120, 144 and 165 Hz at caps 60 and 30 steps; 25 ms frames step the scale after 0.17 s and the tier after 4.8 s; the scale comes back 0.1 every 5 s. The governor runs first in a frame. After a context loss nothing but a reload acts. An automatic step never raises the stored tier. The local server serves no links and answers a malformed request with 400. The lab excludes and reports time spent hidden. The file is 16 bytes smaller | `21d428d`, `b229ceb`, `d51db03` | The orchestrator ran `npm run gate` (GATE OK; 65,388 bytes, 148 under the cap), `npm run smoke` (SMOKE OK in three engines), `npm run smoke -- --phone` (60.0 frames a second; under load the scale falls and recovers, a tier step survives a reload), `npm run input` (INPUT OK), `npm run lab` and the lab check (LAB OK); opened the candidate and the lab page over http from `npm run serve` in three engines at phone size (all reach the menu, no errors) and saw the server stop by itself; pushed |
| 2026-12-07 06:30 | **The run reaches the phone checkpoint** (A9, design §6.3, D-25). The candidate (65,388 bytes) and the lab pages are built by `npm run build; npm run lab`; `npm run serve -- --for 45` serves them on 127.0.0.1:5210. The operator is asked once whether to start the test now, and DC-01 with it. No agent, server or browser is running | this row's commit | The orchestrator ran `npm run gate` (GATE OK) on the tree as pushed |
| 2026-12-07 08:38 | **The phone checkpoint is done (A9).** The operator ran the three benches in the lab page and flew the candidate (`?q=medium`, 65,388 bytes, built 08:09) for 10 minutes on the Pixel 9 Pro XL over the tailnet. **Their words:** "The phone went from ~81° to ~87° over the 10 minutes, much better than before where it reached 105°+. No audio or visual issues. The visual Fidelity looks good, I can only tell the differences because I know what to look for. The motion was smooth and clean. I've uploaded a markdown file with the Benchmark results." Two screenshots of a battery monitor came with it: 81.5 F and 2.0 W at 08:20, 87.8 F and 1.9 W at 08:30. **The benches** (texts kept in `docs/PERF.md`): (1) as built, every picture switch on: 60.0 frames a second, 0.5% long, scale 1.00 with 0 changes, tier M, first frame 2.5 s, buffer 672x1495; (2) mirror off: the same (60.0, 0.4% long); (3) probe on: walked down to Low with 11 scale changes. No timer query on the phone; the fence reads 14.6 ms median whatever is drawn (10.4 ms at Low), about one display interval, so it measures the display, not the work. **So:** the touch tier stays as it is (answer table row 1 in `plans/T14-performance.md`); the probe stays off and its code goes; the mirror is not the phone's main cost | this row's commit | The server's log shows the phone opening `lab.html` at 08:13 and the candidate at 08:19; `dist/` was not rebuilt between 08:09 and the end of the test (file times read at 08:28) |
| 2026-12-07 09:22 | **T14 (performance) is done.** With the phone's readings: nothing changed in the touch tier; the probe removed; review round 6's findings fixed (the list is in the Reviews table). The file is 65,420 bytes, 116 under the cap; the governor costs 208 bytes against a budget of 500. R6 as measured: (a) triangles 37,500 against 2,106,429; (b) GPU time 15% of the original's at full clock (DC-01); (c) main thread 0.443 against 0.460 ms; (d) audio nodes met; R7 p95 6.2 ms. Not verified: the new rule on the phone itself (the phone ran the build before these fixes; at 60 with 0.5% long frames both rules hold) | `a901909`, `49f3e05`, this row's commit | The orchestrator ran `npm run gate` (GATE OK; 65,420 bytes), `npm run smoke` (SMOKE OK in three engines; WebKit shows the city at 1280x720 again), `npm run smoke -- --phone` (60.3 frames a second; under load the scale falls and recovers; a tier step survives a reload) and `npm run input` (INPUT OK, with the two new scenarios) |
| 2026-12-07 10:17 | **T15 (the fidelity pass) is done.** Every reference view was rendered beside the original and described (`docs/compare/`, 48 files, 19 MB of JPEG pairs). No number was changed: the balance (exposure, bloom, fog, levels, densities, motion at two times, the tour's speed) matches, and what differs is the switched-off features, ranked for the squeeze, and a short list that needs code (puddle shapes, the straight lamp post, two-sided car bodies, adverts repacked per tier, the ring under the plaza solids). The post plan's last open checks were done and T03 is closed. The billboard trial was measured and left for the orchestrator, who took the 2x variant (D-31, D-32); an executor is landing it with review round 7's four fixes | `3676144`, `a9e35a7`, this row's commit | The orchestrator opened the canyon pairs before and after the billboards (the build beside the original): facades, signs, traffic and the sun line up; the build's near facades are flatter (rooms and glass are off); one new billboard hangs mid canyon. T15's executor ran the gate, both smokes and the input scenarios on the unchanged tree (all OK) |
| 2026-12-07 10:50 | **More billboards are in (D-31), and review round 7's four findings are fixed.** For seed 1984 the city has 1,594 billboards and banners where the original has 1,000 (1.5 to 1.6 times across six seeds); the original's are all where the original puts them (the golden digests of every stage pass unchanged). A visit with `?q=low` no longer overwrites the saved tier; an unrelated error no longer keeps the sound off; the governor retries a higher scale within 50 s at most. The file is 65,462 bytes, 74 under the cap | `01425e6`, `a261646`, `9dcd519`, `7c828c6`, this row's commit | The orchestrator ran `npm run gate` (GATE OK; 65,462 bytes), `npm run smoke` (SMOKE OK in three engines), `npm run smoke -- --phone` (under load the scale falls and recovers; a tier step survives a reload) and `npm run input` (INPUT OK with the new scenarios); pushed |

## Resumptions

| When | By | From what state |
|---|---|---|
| (the stop, 2026-12-07 06:35) | The note left for whoever resumed | **The operator answered the phone-test question at 06:35 with "Not now"** (the options were "Start it now (Recommended)", "Not now", "Skip the phone test"), and DC-01 with "Full clock (Recommended)", which is recorded and needs nothing more. So the phone test is still to be done, when the operator says so. **Stopped at the phone checkpoint, 06:30 on 2026-12-07, per the operator's instruction (D-25).** State: everything committed and pushed; gate green; 65,388 bytes (148 under the cap); 42 switches off (`src/features.ts`). **To pick up:** (1) `npm run build; npm run lab; npm run serve -- --for 45` in the background, and give the operator the steps in `plans/T14-performance.md`, "Ready for the checkpoint" (c); they add their own tailnet mapping to port 5210; never run a `tailscale` command. (2) Record their answer word for word in `docs/PERF.md` and here; record their answer to DC-01 under "Design changes". (3) One opus executor for T14 M5, alone in the tree: tune the touch tier from the answer table (d), and fix review round 6's held findings (`plans/T14-performance.md`, "Handed to M5 by review round 6"; `plans/T13-app-shell.md` Progress), each with a failing test first; then a Codex review round on that. (4) T15 fidelity pass, T16 squeeze (buy back `FEAT_HERO_DETAIL` first, then the shop rooms; at least 256 bytes of room), a final review, T17 release and the closeout, as `plans/README.md` and the skill say. Also to raise with the operator: the page costs about 4,350 bytes against a budget of 2,900, so every menu extra, two of five stations and every subtle picture detail are off; visible page cuts that would buy bytes back (no favicon 88, one full-screen icon 48, no theme colour 32) were not taken |
| 2026-12-07 08:09 | The orchestrator (Fable 5.2, the same session after a compaction), on the operator's word "Resume" | From the row above: tree clean at `c353336`, in step with `origin/main`; no process working in the build folder; ports 5210 to 5219 free. Rebuilt (`npm run build`: 65,388 bytes, change 0; `npm run lab`), started `npm run serve -- --for 45` (both pages answer 200 on 127.0.0.1:5210) and gave the operator the phone steps from `plans/T14-performance.md` |

## Closeout

| | |
|---|---|
| Finished | |
| Release tag | `synthwave-city-64k-v1.0.0` |
| Gate | |
| Usage at finish | |
| Tools installed on the machine | |

**Design drift** (`git diff synthwave-city-64k-design-1 -- architecture.md`): the approved
changes by their DC id, and the starting values that moved.

**Verified, and how.**

**Not verified, and why.**

**Unfinished or uncertain.**

**Waiting on the operator.**
