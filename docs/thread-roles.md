# Thread Roles

## Conductor

Coordinates the system. It refreshes truth, reconciles lanes, dispatches role
threads, records state, and asks authority-level questions. It does not perform
the work owned by other roles.

## Worker

Implements one bounded task. It reports files changed, checks run, and blockers.

## Reviewer

Reviews one branch, diff, proof contract, or handoff. It reports findings and
recommended next dispatch. It does not implement fixes.

## PR Shepherd

Watches one pull request. It checks review state, CI, mergeability, stale heads,
and comments. It reports when a worker, reviewer, or operator decision is
needed.

## Proof Runner

Executes assigned proof work. It reports exact evidence and whether the proof
contract passed.

## Researcher

Investigates blockers or ambiguous coordination questions. It gathers evidence
and recommends next actions.

## Feedback

Reviews event history and lane outcomes. It proposes changes to prompts,
schemas, skills, docs, or operating rules.

