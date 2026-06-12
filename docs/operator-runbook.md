# Operator Runbook

This runbook explains how to operate a Codex Factory in a target project.

## Start

1. Install or load the `codex-factory` plugin.
2. Copy `assets/templates/state.json` to `.agents/factory/state.json`.
3. Create `.agents/factory/events.jsonl`.
4. Create `.agents/factory/proposals/`.
5. Start a Codex thread in the target project and invoke `factory-conductor`.
6. Create a heartbeat automation for that thread.

## Steer

Give direction in plain language. The conductor should record durable direction
as an `operatorDirective` or resolved `decision` in state.

Good steering instructions:

- "Prioritize proof quality over PR count."
- "Do not launch more than two active workers."
- "Escalate before changing public API direction."

## Inspect

Check:

- `.agents/factory/state.json` for current lanes, questions, and thread titles.
- `.agents/factory/events.jsonl` for the action history.
- `.agents/factory/proposals/` for feedback-loop suggestions.
- Codex thread list for active lane threads.

## Pause Or Resume

Pause by disabling the heartbeat automation or setting future plan entries to
empty. Resume by re-enabling the heartbeat and prompting the conductor to
continue from state.

## Recover

If state is stale, instruct the conductor to refresh live GitHub, git, and
thread state before dispatching new lanes.

If a thread is missing, mark it `missing`, preserve its last known title, and
dispatch a replacement only when the objective is still relevant.

If a thread is unnamed, rename it and persist the title before other work.

