# Codex Factory

Codex Factory is a portable Codex plugin for coordination-only factory loops.
It uses Codex automations as the clock, Codex threads as durable work lanes,
and repo-local JSON files as memory.

The conductor is not an implementer. It never codes, reviews code, babysits
pull requests, or runs proofs itself. It coordinates those loops by dispatching
separate threads, recording decisions, and asking the human operator when an
authority-level call is required.

## What This Repo Ships

- `skills/factory-conductor`: orchestration-only control loop.
- `skills/factory-feedback`: retrospective loop that proposes improvements.
- `skills/factory-research`: non-coding blocker research loop.
- `assets/schemas`: JSON schemas for state and events.
- `assets/prompts`: role prompt templates for dispatched threads.
- `assets/templates/state.json`: starter project state.
- `scripts`: portable validation and event utilities.
- `docs`: architecture and operator documentation.

## Quick Start

1. Install or load this repo as the `codex-factory` plugin.
2. Copy `assets/templates/state.json` into the target project as
   `.agents/factory/state.json`.
3. Create `.agents/factory/events.jsonl` and `.agents/factory/proposals/` in
   the target project.
4. Start one Codex conductor thread in the target project.
5. Create a heartbeat automation that prompts that conductor thread to continue
   from `.agents/factory/state.json`.

Use this heartbeat prompt:

```text
Use the factory-conductor skill. Continue the orchestration loop from
.agents/factory/state.json. Refresh live GitHub/git/thread state, reconcile
lanes, rename unnamed threads, dispatch or steer only the next needed loops,
persist state/events, and ask the operator only for authority-level decisions.
Do not code, review code, shepherd pull requests directly, or execute proofs.
```

## Validate

Run:

```bash
npm run validate
```

The validation command checks the state template, invalid-state guardrails,
event append behavior, event summarization, and prompt placeholders.

Codex plugin and skill validation should also be run with the local Codex
plugin/skill validators when preparing a release.

