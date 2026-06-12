# Script Reference

The scripts are small deterministic helpers for state, event, and repository
validation. They are not long-running agents. The conductor, feedback loop,
operators, and CI can call them when they need a stable check instead of
retyping JSON handling logic.

## `scripts/validate-state.js`

Purpose: validate a target `.agents/factory/state.json` file against the
factory's local guardrails.

Who calls it: conductor before and after state edits, operators during setup,
and `npm run validate:state`.

Input:

```bash
node scripts/validate-state.js assets/templates/state.json
```

Output: exits `0` with `State validation passed: <path>` when valid. Exits
non-zero and prints field-level errors when invalid.

## `scripts/append-event.js`

Purpose: append one validated event to `.agents/factory/events.jsonl`.

Who calls it: conductor after heartbeats, thread dispatch, steering, decisions,
artifact creation, evidence recording, lane state changes, and validation
failures. Operators can also use it to repair or seed an event log.

Input:

```bash
node scripts/append-event.js .agents/factory/events.jsonl heartbeat_started '{"source":"manual"}'
```

Output: appends one JSONL record with `id`, `type`, `createdAt`, and `payload`.
Fails if the event type is unknown or the payload is not a JSON object.

## `scripts/summarize-events.js`

Purpose: summarize recent event history and surface repeated blockers or
validation failures as proposed process changes.

Who calls it: feedback loop, operators during retrospectives, and `self-test`
for parser/proposal guardrails.

Input:

```bash
node scripts/summarize-events.js .agents/factory/events.jsonl
```

Output: JSON summary containing total events, counts by type, repeated blocker
reasons, and proposed changes.

## `scripts/self-test.js`

Purpose: repository-level regression test for schemas, helper behavior, prompt
contracts, agent templates, docs, and known invalid state cases.

Who calls it: `npm test`, `npm run validate`, and operators before packaging or
installing this plugin.

Input:

```bash
node scripts/self-test.js
```

Output: exits `0` with `Self-test passed` when all checks pass. Exits non-zero
with the failed assertion message.

## `scripts/json-guards.js`

Purpose: shared JSON validation primitives used by the scripts.

Who calls it: imported by `append-event.js`, `summarize-events.js`, and
`validate-state.js`. It is not normally executed directly.

## Package Commands

Use these from the plugin repository root:

```bash
npm run validate:state
npm test
npm run typecheck
npm run validate
```

`npm run validate` is the full local gate. It validates the starter state,
typechecks JavaScript with TypeScript, and runs the self-test suite.
