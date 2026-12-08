# Repository governance

This repository follows the git governance baseline, version 1.1
(https://github.com/highsierralabs/Git_Governance/blob/main/BASELINE.md). Its thirteen
rules and its rules for parallel work apply as written. This page records the settings
it leaves open and anything this repository adds. A repository that runs parallel work
on task branches adds three rows: worktree location, task branch names, and whether
task branches are pushed.

| Setting | Value |
|---|---|
| Branch cycle | Direct commits on `main` |
| Who commits, and when | Only when the operator asks. (The standing request of the go-claude-go run, under which the orchestrating agent committed each finished unit, ended with the release, tag `synthwave-city-64k-v1.0.0`, on 2026-12-07.) During parallel work only the committing agent runs git commands that write |
| Commit unit | One finished plan milestone or task |
| Id scheme | The subject opens with what the commit belongs to: `T05: ` or `T05 M2: ` for a plan's work, `RUN: ` for the run's own files (the design, the run log, the governance files; listed in `plans/README.md`). Enforced by `commit-msg` |
| Attribution | Off |
| Tag scheme | `synthwave-city-64k-design-<n>` for the approved design and each approved revision of it; `synthwave-city-64k-vX.Y.Z` for releases. Annotated, never moved |
| Line endings | LF-normalized (`* text=auto eol=lf`) |
| Gate command | `npm run gate` (type check, lint, unit tests, the build with its 65,536-byte cap, and `node scripts/plans-check.mjs --unowned`). Before the foundation task has built the gate: `node scripts/plans-check.mjs --unowned` alone |
| Who pushes, and when | The orchestrating agent, only when the operator asks. The remote, `highsierralabs/Synthwave_City_64k`, is public since 2026-12-07 (it was private during the build, pushed at milestones as the operator approved in the opening answers) |
| A push publishes | Yes. The repository is public, and a push to `main` runs `.github/workflows/pages.yml`, which deploys the committed release file to https://highsierralabs.github.io/Synthwave_City_64k/ |
| Gate-then-amend | Off |
| Parallel work | Shared tree. Each plan's `owns` list is its set of paths; the orchestrator holds RUN's |

## Hooks

The hooks live in `.githooks/` and are switched on once per clone:

    git config core.hooksPath .githooks

They validate only. They never stage, write or commit.

## Additions

- Every change goes through the plan that owns its path (`plans/`, one file per task;
  `node scripts/plans-check.mjs --unowned` proves every file has exactly one owner).
- The design in `architecture.md` changes only as its "What is agreed" section says: the
  rows there need the operator's approval, and each approved design carries a
  `synthwave-city-64k-design-<n>` tag.
