# Architecture

Dark Factory is built from five primitives:

- Automations provide the clock.
- Visible Codex threads provide durable work lanes.
- Codex custom agents provide reusable role identities.
- Skills provide reusable operating rules.
- Repo-local state provides memory and auditability.

The plugin is portable. It ships reusable skills, schemas, scripts, and prompt
templates. The target project owns its own state files under `.agents/factory/`.
Prompt templates in `assets/prompts/` are not Codex agent definitions. Codex
custom agents are standalone TOML files discovered from project `.codex/agents/`
or personal `~/.codex/agents/`; this plugin ships copyable templates in
`assets/agents/`.

## Control Plane

The conductor thread is the control plane. A heartbeat automation wakes it. The
conductor reads state, reviews the board, refreshes truth, reconciles active
lanes, detects stuck or newly unblocked work, dispatches or steers role threads,
records events, and asks the human operator for authority decisions.

The conductor does not code, review code, babysit pull requests, or execute
proofs. Those are separate loops with separate threads.

Each role lane should be a separate visible Codex thread that the operator can
open and steer. Use Worktree mode for parallel implementation and PR repair so
file changes stay isolated. Do not use hidden or detached agents as lane owners.
Custom-agent TOML supplies the role identity for a thread; it is not itself the
thread.

When thread tools are available, the conductor uses `codex_app.create_thread`,
`codex_app.fork_thread`, `codex_app.list_threads`,
`codex_app.read_thread`, `codex_app.send_message_to_thread`, and the title,
pin, archive, handoff, and automation helpers to manage those visible threads.
For current worktree continuity, prefer a same-directory `codex_app.fork_thread`
over guessing a saved project target for `codex_app.create_thread`.

Sub-agents created through `multi_agent_v1.*` are sidecars inside a parent
thread. They can help with bounded exploration, parallel review slices, log
analysis, or summarization, but they do not own factory lanes.

The default capacity is four active non-conductor role threads. If all four
slots are full, the conductor should steer, unblock, or ask authority questions
for existing work rather than starting a fifth lane. New ready items should be
queued as planned lanes or future-plan entries until capacity opens.

## Role Loops

- Worker: implement one bounded task, preferably with TDD, run required checks,
  run CodeRabbit CLI if available, create a PR, and wake the conductor.
- Reviewer: review one branch, diff, handoff, or proof contract and recommend
  the next lane or sidecar with evidence.
- PR shepherd: own one pull request head, triage feedback, implement minimal PR
  repairs, validate, push, and report back.
- Proof runner: execute proof work assigned by the conductor.
- Researcher: investigate blockers and recommend next coordination action.
- Feedback: review event history and propose granular, evidence-backed system
  changes, including missing role threads or sidecar sub-agent patterns.

## State And Events

`state.json` is the current memory. `events.jsonl` is the append-only audit log.
State can be rewritten by the conductor. Events should only be appended.

The feedback loop reads both surfaces and creates proposals rather than silently
changing operating rules.

## Thread Naming

Every thread must have a title. The title is part of the state contract because
threads are human-operable surfaces, not hidden jobs. The conductor must repair
unnamed or drifted thread titles before taking lower-priority coordination
actions.
