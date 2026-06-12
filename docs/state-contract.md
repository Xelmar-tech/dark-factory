# State Contract

Each target project stores factory state under `.agents/factory/`.

## Files

- `state.json`: current world model.
- `events.jsonl`: append-only event stream.
- `proposals/`: proposed changes from the feedback loop.

## State Fields

- `factoryStatement`: mission, optimization target, authority model,
  coordination policy, hard boundaries, memory policy, and time horizon.
- `operatorDirectives`: durable instructions from the human operator.
- `decisions`: resolved questions and rationale.
- `openQuestions`: decisions waiting on the human operator.
- `lanes`: active, planned, blocked, completed, or archived work loops.
- `threads`: known Codex threads with mandatory titles and roles.
- `dag`: work ordering and dependency edges.
- `futurePlan`: next heartbeat, next 24 hours, and this week.
- `feedback`: metrics, patterns, and proposals.

## Lane Types

- `worker`
- `reviewer`
- `pr_shepherd`
- `proof_runner`
- `researcher`
- `feedback`

The conductor is not a lane type. It is the control plane.

## Thread Roles

- `conductor`
- `worker`
- `reviewer`
- `pr_shepherd`
- `proof_runner`
- `researcher`
- `feedback`

Every thread entry requires `threadId`, `threadTitle`, `role`, `status`, and
`lastObservedAt`.

## Capacity

`factoryStatement.coordinationPolicy.maxActiveRoleThreads` is the active lane
limit for non-conductor role threads. The starter state sets this to `4`.
Conductor threads do not count toward the limit.

## Event Types

Allowed event types are listed in `assets/schemas/factory-event.schema.json`.
Use `scripts/append-event.js` to reject unknown event types before appending.
