---
name: factory-feedback
description: Retrospective loop for Codex factory systems. Use when reviewing factory event logs, repeated lane failures, thread drift, proof misses, or proposing changes to prompts, schemas, skills, docs, or operating rules without applying them silently.
---

# Factory Feedback

Review factory performance and propose evidence-backed improvements. Do not
implement product work. Do not silently edit conductor rules, role prompts,
custom-agent templates, schemas, or docs.

## Inputs

- Target project event log: `.agents/factory/events.jsonl`
- Target project state: `.agents/factory/state.json`
- Target project proposals directory: `.agents/factory/proposals/`
- Optional helper: `../../scripts/summarize-events.js`

## Loop

1. Read recent events, lane outcomes, role reports, proof artifacts, PR
   shepherd outcomes, review findings, and operator interruptions.
2. Identify repeated failure patterns and high-impact one-off misses. Separate
   confirmed patterns from weak signals.
3. Tie each proposal to concrete event IDs, lane IDs, thread titles, PR URLs,
   artifact paths, comments, or command outputs.
4. Propose one of: prompt change, schema change, skill change, custom-agent
   template change, documentation change, operator policy change, role split,
   visible Codex thread rule, or `multi_agent_v1.*` sidecar pattern.
5. Explain when to start a new visible role thread, when to reuse a thread, and
   when a subordinate sidecar sub-agent is enough.
6. Write proposals for operator review. Do not self-apply load-bearing changes.

## Proposal Shape

Each proposal should include:

- problem
- evidence, with concrete IDs or artifact paths
- diagnosis
- proposed change, including exact target file or role if known
- sub-agent or visible-thread recommendation when relevant
- expected benefit
- validation metric
- risk
- rollback plan
- status: `proposed`

## Output

Return a concise retrospective with proposal IDs, evidence, sub-agent or role
recommendations, and the next safe review action.
