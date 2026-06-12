# Automation Setup

Use heartbeat automations for the conductor. A heartbeat stays attached to the
control thread, which keeps continuity and makes the loop steerable.

Use cron automations only for detached reports, such as a daily project health
summary. Cron jobs are less suitable for the main conductor loop because the
operator should be able to steer the same thread.

## Heartbeat Prompt

```text
Use the factory-conductor skill. Continue the orchestration loop from
.agents/factory/state.json. Refresh live GitHub/git/thread state, reconcile
lanes, rename unnamed threads, dispatch or steer only the next needed loops,
persist state/events, and ask the operator only for authority-level decisions.
Do not code, review code, shepherd pull requests directly, or execute proofs.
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

