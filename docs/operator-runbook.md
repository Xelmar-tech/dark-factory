# Operator Runbook

This runbook explains how to operate Dark Factory in a target project.

## Start

1. Install or load the `dark-factory` plugin.
2. Copy `assets/templates/state.json` to `.agents/factory/state.json`.
3. Create `.agents/factory/events.jsonl`.
4. Create `.agents/factory/proposals/`.
5. Copy desired custom-agent templates from `assets/agents/*.toml` into the
   target project's `.codex/agents/`.
6. Start a visible Codex thread in the target project and invoke
   `factory-conductor`.
7. Create a heartbeat automation for that thread.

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
- The project board or tracker for blocked, unblocked, ready, and stale work.

## Pause Or Resume

Pause by disabling the heartbeat automation or setting future plan entries to
empty. Resume by re-enabling the heartbeat and prompting the conductor to
continue from state.

## Recover

If state is stale, instruct the conductor to refresh live GitHub, git, and
thread state before dispatching new lanes.

If work appears stuck, instruct the conductor to review active lanes, open PRs,
failing checks, stale branches, unresolved review threads, proof gaps, and board
blockers before starting anything new.

If all four active role-thread slots are full, the conductor should steer or
unblock existing lanes and queue new ready work as planned lanes or future-plan
items.

If a thread is missing, mark it `missing`, preserve its last known title, and
dispatch a replacement only when the objective is still relevant.

If a thread is unnamed, rename it and persist the title before other work.

When dispatching a role lane, start or reuse a visible Codex thread. Prefer a
separate Worktree thread for worker and PR shepherd lanes so file changes stay
isolated and inspectable. Do not dispatch hidden lane owners.

Use `codex_app.create_thread` when a new visible thread is explicitly needed
and the saved project target is known. Use `codex_app.fork_thread` when the new
lane should inherit the current thread context or current worktree continuity.
Use `codex_app.list_threads` and `codex_app.read_thread` before reuse, and
`codex_app.send_message_to_thread` to steer an existing lane.

Use `multi_agent_v1.*` only for subordinate sidecars inside a parent thread, not
as durable lane owners.

If Codex cannot start a visible thread with a named custom-agent identity,
verify that the matching TOML file exists under the target project's
`.codex/agents/`. The prompt templates under `assets/prompts/` are only
dispatch text; they do not define active Codex agents.

## Scripts

The helper scripts are documented in `docs/script-reference.md`. Use
`scripts/validate-state.js` before and after conductor state edits,
`scripts/append-event.js` for durable event records, `scripts/summarize-events.js`
for feedback-loop retrospectives, and `npm run validate` before packaging or
installing the plugin.
