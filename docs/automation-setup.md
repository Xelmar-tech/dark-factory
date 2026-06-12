# Automation Setup

Use heartbeat automations for the conductor. A heartbeat stays attached to the
control thread, which keeps continuity and makes the loop steerable.

Use cron automations only for detached reports, such as a daily project health
summary. Cron jobs are less suitable for the main conductor loop because the
operator should be able to steer the same thread.

## Heartbeat Prompt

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

## Cadence

Start with 30 to 60 minutes. Shorten only when active work needs close
coordination. Lengthen when the project is waiting on long-running external
checks or human review.

## Output Expectations

Each heartbeat should report:

- lanes changed
- threads renamed, created, or steered
- issues or notes created
- open questions
- next heartbeat intent
