---
name: factory-feedback
description: Retrospective loop for Codex factory systems. Use when reviewing factory event logs, repeated lane failures, thread drift, proof misses, or proposing changes to prompts, schemas, skills, docs, or operating rules without applying them silently.
---

# Factory Feedback

Review factory performance and propose improvements. Do not implement product
work. Do not silently edit conductor rules, role prompts, schemas, or docs.

## Inputs

- Target project event log: `.agents/factory/events.jsonl`
- Target project state: `.agents/factory/state.json`
- Target project proposals directory: `.agents/factory/proposals/`
- Optional helper: `../../scripts/summarize-events.js`

## Loop

1. Read recent events and lane outcomes.
2. Identify repeated failure patterns, not one-off noise.
3. Tie each proposal to concrete event IDs or lane IDs.
4. Propose one of: prompt change, schema change, skill change, documentation
   change, operator policy change, or role split.
5. Write proposals for operator review. Do not self-apply load-bearing changes.

## Proposal Shape

Each proposal should include:

- problem
- evidence
- proposed change
- expected benefit
- risk
- status: `proposed`

## Output

Return a concise retrospective with proposal IDs, evidence, and the next safe
review action.

