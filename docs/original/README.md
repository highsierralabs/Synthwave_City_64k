# The original, inventoried

These files describe [Synthwave City](https://github.com/highsierralabs/Synthwave_City) as it
stood at commit `9e8f90c` (2026-12-02), feature by feature, for the 64k rebuild. They are design
evidence: what "fidelity to the original" is measured against. The rebuild's plans cite the
feature ids used here (`SKY-01`, `BLD-13`, `STR-08`, `AUD-10`, `CAM-07`, `APP-10`, ...).

| File | Covers |
|---|---|
| [picture.md](picture.md) | The frame pipeline, the shared GLSL and constants, palette and moods, and the sky, ground and buildings layers |
| [moving.md](moving.md) | Street life, air traffic, beams and holograms, with the billboard atlas routine by routine |
| [behaviour.md](behaviour.md) | The city plan algorithm (precisely enough to re-implement), audio, camera, app shell, and the operator's feedback history |
| perf-baseline.md | What the original costs per frame on this PC, and how it was measured |

How they were made: on 2026-12-06 three agents read the original's source and plans, without
building or running it, and a fourth measured a scratch copy of its production build. Each file
says how its statements are marked (read in the code, stated in a plan, computed, inferred, from
memory). Importance classes (`signature`, `supporting`, `subtle`) are the reading agent's
judgement, not the operator's.

Owned by RUN (the orchestrator). The original itself is at `C:\highsierralabs\Synthwave_City` on
the build machine, read-only; where a file here and the original's source disagree, the source
wins and the file is corrected.
