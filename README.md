<div align="center">
  <img src="assets/banner/dark-factory-banner.png" alt="Dark Factory autonomous code factory banner" width="100%" />
  <h1>Dark Factory</h1>
  <p>
    <strong>A lights-out coordination layer for Codex workstreams.</strong>
  </p>
  <p>
    <a href="https://github.com/Xelmar-tech/dark-factory"><img alt="GitHub repo" src="https://img.shields.io/badge/repo-Xelmar--tech%2Fdark--factory-111827?style=flat-square&logo=github" /></a>
    <img alt="plugin" src="https://img.shields.io/badge/Codex-plugin-2563eb?style=flat-square" />
    <img alt="validation" src="https://img.shields.io/badge/validation-npm%20run%20validate-10b981?style=flat-square" />
  </p>
</div>

Dark Factory is a portable Codex plugin for coordination-only factory loops. It
uses Codex automations as the clock, Codex threads as durable work lanes, and
repo-local JSON files as memory.

The conductor is not an implementer. It never codes, reviews code, babysits pull
requests, or runs proofs itself. It coordinates those loops by dispatching
separate visible Codex threads, recording decisions, and asking the human
operator when an authority-level call is required.

## What This Repo Ships

- `skills/factory-conductor`: orchestration-only control loop.
- `skills/factory-feedback`: retrospective loop that proposes improvements.
- `skills/factory-research`: non-coding blocker research loop.
- `assets/schemas`: JSON schemas for state and events.
- `assets/prompts`: role prompt templates for dispatched threads.
- `assets/agents`: copyable Codex custom-agent TOML templates for target
  project `.codex/agents/`.
- `assets/templates/state.json`: starter project state.
- `scripts`: portable validation and event utilities.
- `docs`: architecture and operator documentation.

## Quick Start

1. Install or load this repo as the `dark-factory` plugin.
2. Copy `assets/templates/state.json` into the target project as
   `.agents/factory/state.json`.
3. Create `.agents/factory/events.jsonl` and `.agents/factory/proposals/` in
   the target project.
4. Copy desired files from `assets/agents/*.toml` into the target project's
   `.codex/agents/`.
5. Start one visible Codex conductor thread in the target project.
6. Create a heartbeat automation that prompts that conductor thread to continue
   from `.agents/factory/state.json`.

Use this heartbeat prompt:

```text
Use the factory-conductor skill. Continue the orchestration loop from
.agents/factory/state.json. Review the board, live GitHub/git/thread state,
active lanes, open PRs, blocked items, unblocked items, stale work, checks, and
future plan. Fix stuck work before starting new work. Enforce the configured
maximum of four active non-conductor role threads unless a durable operator
directive overrides it. Dispatch or steer only the next needed loops, persist
state/events, and ask the operator only for authority-level decisions. Do not
code, review code, shepherd pull requests directly, or execute proofs.
Use separate visible Worktree threads for role lanes so the operator can inspect
and steer every worker, reviewer, PR shepherd, proof runner, researcher, and
feedback loop.
```

## Validate

Run:

```bash
npm run validate
```

The validation command checks the state template, invalid-state guardrails,
event append behavior, event summarization, and prompt placeholders.

See [docs/script-reference.md](docs/script-reference.md) for each helper script,
who calls it, and example commands.

Codex plugin and skill validation should also be run with the local Codex
plugin/skill validators when preparing a release.
