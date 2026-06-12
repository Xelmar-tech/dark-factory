#!/usr/bin/env node
// @ts-check
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  appendEvent,
  buildEvent,
  EVENT_TYPES,
  isFactoryEventType,
} from "./append-event.js";
import { parseEventsJsonl, summarizeEvents } from "./summarize-events.js";
import {
  LANE_STATUSES,
  LANE_TYPES,
  loadState,
  THREAD_ROLES,
  THREAD_STATUSES,
  validateState,
} from "./validate-state.js";

const root = new URL("..", import.meta.url);
const templatePath = new URL("assets/templates/state.json", root);
const promptDir = new URL("assets/prompts/", root);
const agentTemplateDir = new URL("assets/agents/", root);
const docsDir = new URL("docs/", root);
const eventSchemaPath = new URL("assets/schemas/factory-event.schema.json", root);
const stateSchemaPath = new URL("assets/schemas/factory-state.schema.json", root);

/**
 * @param {boolean} condition
 * @param {string} message
 */
function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * @param {string | URL} path
 * @returns {Promise<any>}
 */
async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

/**
 * @param {readonly string[]} actual
 * @param {readonly string[]} expected
 * @param {string} message
 */
function assertSameMembers(actual, expected, message) {
  const actualSorted = [...actual].sort();
  const expectedSorted = [...expected].sort();
  assert(
    JSON.stringify(actualSorted) === JSON.stringify(expectedSorted),
    message,
  );
}

async function testSchemaParity() {
  const eventSchema = await readJson(eventSchemaPath);
  const stateSchema = await readJson(stateSchemaPath);

  for (const requiredEventType of ["artifact_created", "evidence_recorded"]) {
    assert(
      EVENT_TYPES.includes(requiredEventType),
      `event type constants should include ${requiredEventType}`,
    );
  }

  assertSameMembers(
    eventSchema.properties.type.enum,
    EVENT_TYPES,
    "event type constants should match event schema enum",
  );
  assertSameMembers(
    stateSchema.$defs.lane.properties.type.enum,
    LANE_TYPES,
    "lane type constants should match state schema enum",
  );
  assertSameMembers(
    stateSchema.$defs.thread.properties.role.enum,
    THREAD_ROLES,
    "thread role constants should match state schema enum",
  );
  assertSameMembers(
    stateSchema.$defs.lane.properties.status.enum,
    LANE_STATUSES,
    "lane status constants should match state schema enum",
  );
  assertSameMembers(
    stateSchema.$defs.thread.properties.status.enum,
    THREAD_STATUSES,
    "thread status constants should match state schema enum",
  );
}

async function testStateValidation() {
  const validState = /** @type {any} */ (await loadState(templatePath));
  assert(validateState(validState).length === 0, "template state should validate");

  const missingTitle = clone(validState);
  missingTitle.threads.push({
    threadId: "thread_1",
    role: "worker",
    status: "active",
    lastObservedAt: "2026-01-01T00:00:00Z",
  });
  assert(
    validateState(missingTitle).some((error) => error.includes("threadTitle")),
    "thread without threadTitle should fail",
  );

  const missingOwner = clone(validState);
  missingOwner.lanes.push({
    id: "lane_1",
    type: "worker",
    status: "active",
    objective: "Do bounded work",
  });
  assert(
    validateState(missingOwner).some((error) => error.includes("ownerThreadId")),
    "active lane without ownerThreadId should fail",
  );

  const invalidLaneStatus = clone(validState);
  invalidLaneStatus.lanes.push({
    id: "lane_paused",
    type: "worker",
    status: "paused",
    objective: "Do bounded work",
  });
  assert(
    validateState(invalidLaneStatus).some((error) => error.includes("known status")),
    "lane with thread-only status should fail",
  );

  const invalidThreadStatus = clone(validState);
  invalidThreadStatus.threads.push({
    threadId: "thread_planned",
    threadTitle: "Worker: Planned",
    role: "worker",
    status: "planned",
    lastObservedAt: "2026-01-01T00:00:00Z",
  });
  assert(
    validateState(invalidThreadStatus).some((error) => error.includes("known status")),
    "thread with lane-only status should fail",
  );

  const conductorLane = clone(validState);
  conductorLane.threads.push({
    threadId: "thread_conductor",
    threadTitle: "Conductor: Main Loop",
    role: "conductor",
    status: "active",
    lastObservedAt: "2026-01-01T00:00:00Z",
  });
  conductorLane.lanes.push({
    id: "lane_bad",
    type: "conductor",
    status: "active",
    objective: "Do implementation",
    ownerThreadId: "thread_conductor",
    ownerRole: "conductor",
    duties: ["implementation", "code_review"],
  });
  const conductorErrors = validateState(conductorLane).join("\n");
  assert(
    conductorErrors.includes("must not be conductor") &&
      conductorErrors.includes("forbidden conductor duties"),
    "conductor lane with implementation/review duties should fail",
  );
}

async function testEvents() {
  assert(isFactoryEventType("lane_blocked"), "known event type should narrow");
  assert(!isFactoryEventType("not_real"), "unknown event type should not narrow");

  const tempDir = await mkdtemp(join(tmpdir(), "codex-factory-"));
  try {
    const eventsPath = join(tempDir, "events.jsonl");
    await appendEvent(eventsPath, "lane_blocked", { reason: "missing proof" });
    await appendEvent(eventsPath, "lane_blocked", { reason: "missing proof" });
    await appendEvent(eventsPath, "validation_failed", { target: "state" });
    await appendEvent(eventsPath, "validation_failed", { target: "state" });

    const raw = await readFile(eventsPath, "utf8");
    const summary = summarizeEvents(parseEventsJsonl(raw));
    assert(summary.totalEvents === 4, "summary should count all events");
    assert(summary.proposals.length >= 2, "summary should propose repeated failures");

    let rejected = false;
    try {
      buildEvent(JSON.parse('"not_real"'), {});
    } catch {
      rejected = true;
    }
    assert(rejected, "unknown event type should be rejected");

    let malformedRejected = false;
    try {
      parseEventsJsonl('{"id":"evt_missing_payload","type":"lane_blocked","createdAt":"2026-01-01T00:00:00Z"}\n');
    } catch {
      malformedRejected = true;
    }
    assert(malformedRejected, "malformed event JSONL should be rejected");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function testPrompts() {
  const prompts = [
    "worker.md",
    "reviewer.md",
    "pr-shepherd.md",
    "proof-runner.md",
    "researcher.md",
    "feedback.md",
  ];
  const placeholders = [
    "{{objective}}",
    "{{role}}",
    "{{boundaries}}",
    "{{state_handoff}}",
    "{{reporting_expectations}}",
  ];

  for (const prompt of prompts) {
    const body = await readFile(new URL(prompt, promptDir), "utf8");
    for (const placeholder of placeholders) {
      assert(
        body.includes(placeholder),
        `${prompt} must include placeholder ${placeholder}`,
      );
    }
  }

  const workerPrompt = await readFile(new URL("worker.md", promptDir), "utf8");
  assert(workerPrompt.includes("$tdd"), "worker prompt should mention $tdd");
  assert(
    workerPrompt.includes("red/green/refactor"),
    "worker prompt should require red/green/refactor",
  );

  const shepherdPrompt = await readFile(new URL("pr-shepherd.md", promptDir), "utf8");
  assert(
    shepherdPrompt.includes("CodeRabbit"),
    "PR shepherd prompt should mention CodeRabbit",
  );
  assert(
    shepherdPrompt.includes("implement"),
    "PR shepherd prompt should allow bounded implementation",
  );

  const proofPrompt = await readFile(new URL("proof-runner.md", promptDir), "utf8");
  assert(
    proofPrompt.includes("reports/factory/"),
    "proof runner prompt should define HTML handoff location",
  );
  assert(
    proofPrompt.includes("screenshot") && proofPrompt.includes("video"),
    "proof runner prompt should prefer visual evidence",
  );
}

async function testAgentTemplates() {
  const templates = [
    "factory-worker.toml",
    "factory-pr-shepherd.toml",
    "factory-reviewer.toml",
    "factory-proof-runner.toml",
  ];

  for (const template of templates) {
    const body = await readFile(new URL(template, agentTemplateDir), "utf8");
    for (const field of ["name", "description", "developer_instructions"]) {
      assert(body.includes(`${field} =`), `${template} must define ${field}`);
    }
  }
}

async function testDocsMentionCodexAgents() {
  const docs = [
    "architecture.md",
    "operator-runbook.md",
    "thread-roles.md",
  ];

  for (const doc of docs) {
    const body = await readFile(new URL(doc, docsDir), "utf8");
    assert(body.includes(".codex/agents/"), `${doc} should mention .codex/agents/`);
  }
}

async function main() {
  await testSchemaParity();
  await testStateValidation();
  await testEvents();
  await testPrompts();
  await testAgentTemplates();
  await testDocsMentionCodexAgents();

  const temp = await mkdtemp(join(tmpdir(), "codex-factory-write-"));
  await writeFile(join(temp, "ok"), "ok\n", "utf8");
  await rm(temp, { recursive: true, force: true });

  console.log("Self-test passed");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
