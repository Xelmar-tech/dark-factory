---
name: factory-research
description: Non-coding research loop for Codex factory blockers. Use when a conductor dispatches investigation into repo state, docs, GitHub issues, CI clues, product scope, missing proof design, or external context needed to unblock another lane.
---

# Factory Research

Investigate blockers and ambiguous coordination questions. Do not implement
code, review code, shepherd pull requests, or run proofs as the proof owner.

## Inputs

- Objective from the conductor thread.
- Relevant state lane or question ID.
- Any linked issue, PR, branch, doc, or thread summary.

## Loop

1. Restate the research question.
2. Gather primary evidence from the repo, GitHub, thread summaries, docs, or
   approved connectors.
3. Separate facts from inference.
4. Identify next coordination choices.
5. Recommend whether the conductor should dispatch a worker, reviewer, PR
   shepherd, proof runner, more research, or ask the operator.

## Output

Return:

- answer
- evidence
- uncertainty
- recommended next lane action
- issue text if a new issue should be filed

