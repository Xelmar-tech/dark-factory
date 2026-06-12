# Thread Roles

## Conductor

Coordinates the system. It refreshes truth, reconciles lanes, dispatches role
threads, records state, and asks authority-level questions. It does not perform
the work owned by other roles.

Each dispatched role lane must be a separate visible Codex thread, normally in
Worktree mode for parallel write work. Do not use hidden or detached lane
owners; the operator must be able to inspect and steer every lane thread.

The conductor reviews the board on each heartbeat: blocked work, unblocked
work, stuck active lanes, open PRs, failing checks, stale branches, proof gaps,
and future-plan items. It fills only open capacity slots. The default capacity
is four active non-conductor role threads.

Use `codex_app.*` tools for visible thread lifecycle: create, fork, list, read,
steer, hand off, title, pin, archive, and update automations. Use
`multi_agent_v1.*` only for subordinate sidecars whose results are integrated by
the parent visible thread.

## Worker

Implements one bounded task, preferably with `$tdd` or one-test-at-a-time
red/green/refactor. It reports files changed, RED/GREEN evidence, checks run,
and blockers. At completion it runs required validation, runs CodeRabbit CLI if
available, creates a PR when auth and repo state allow it, and wakes the
conductor with the PR URL and evidence.

## Reviewer

Reviews one branch, diff, proof contract, or handoff. It reports findings,
evidence, proof gaps, recommended next dispatch, and whether a
`multi_agent_v1.*` sidecar would help. It does not implement fixes.

## PR Shepherd

Owns one pull request head or branch until merged, closed, blocked, or operator
authority is needed. It checks review state, CI, mergeability, stale heads,
CodeRabbit, Codex review, linked issues, and human comments. It may implement
minimal PR repairs, validate, push, and report final state back to the
conductor. It does not require a local CodeRabbit CLI.

## Proof Runner

Executes assigned proof work. It reports exact evidence and whether the proof
contract passed. Prefer screenshots or videos for user-visible flows, logs for
CLI/API behavior, and an HTML handoff under `reports/factory/`.

## Agent Templates

Codex custom agents are project or personal TOML files, not prompt markdown.
Copy templates from `assets/agents/*.toml` into `.codex/agents/` in the target
project when the factory should start visible role threads with named agent
identities.

## Researcher

Investigates blockers or ambiguous coordination questions. It gathers evidence
and recommends next actions.

## Feedback

Reviews event history and lane outcomes. It proposes granular changes to
prompts, schemas, skills, custom-agent templates, docs, operating rules,
visible role-thread patterns, or subordinate sidecar patterns. Every proposal
must include concrete evidence, expected benefit, validation metric, risk, and
rollback plan.
