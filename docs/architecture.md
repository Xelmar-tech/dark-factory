# Architecture

Codex Factory is built from four primitives:

- Automations provide the clock.
- Threads provide durable work lanes.
- Skills provide reusable operating rules.
- Repo-local state provides memory and auditability.

The plugin is portable. It ships reusable skills, schemas, scripts, and prompt
templates. The target project owns its own state files under `.agents/factory/`.

## Control Plane

The conductor thread is the control plane. A heartbeat automation wakes it. The
conductor reads state, refreshes truth, reconciles active lanes, dispatches or
steers role threads, records events, and asks the human operator for authority
decisions.

The conductor does not code, review code, babysit pull requests, or execute
proofs. Those are separate loops with separate threads.

## Role Loops

- Worker: implement one bounded task.
- Reviewer: review one branch, diff, handoff, or proof contract.
- PR shepherd: watch one pull request until merged, closed, or blocked.
- Proof runner: execute proof work assigned by the conductor.
- Researcher: investigate blockers and recommend next coordination action.
- Feedback: review event history and propose system changes.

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

