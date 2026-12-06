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

Not yet put to the operator.

## Design changes

Requests to change something under "What is agreed" in architecture.md. One row each, and
a section below the table for each with: the agreed item it touches, the evidence, the
options with what each costs and which was recommended, what was blocked meanwhile, and the
operator's answer word for word.

| Id | Raised | Agreed item | What | State | Design tag after |
|---|---|---|---|---|---|

None so far.

## Reviews

One row per review round, added when the round comes back. "Model as reported" is read
from the reviewing tool's own output, not from the command that was typed.

| Round | When | What was reviewed | Reviewer | Model as reported | Findings | Confirmed | Fixed in |
|---|---|---|---|---|---|---|---|

## Decisions made for the operator

Calls that did not touch what was agreed but that the operator might still have wanted a
say in. One line each, with where the reasoning is.

| Date | Decision | Where it is recorded |
|---|---|---|

## Incidents

Things that went wrong with the run itself, not with the build: a model limit, a hook that
misfired, work lost or redone, a process left running, a check that failed through no
fault of the change. Added when they happen.

| Id | When | What happened | What it cost | How it stands |
|---|---|---|---|---|

None so far.

## Resumptions

| When | By | From what state |
|---|---|---|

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
