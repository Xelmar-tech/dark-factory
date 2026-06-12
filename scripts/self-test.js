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
const readmePath = new URL("README.md", root);
const conductorSkillPath = new URL("skills/factory-conductor/SKILL.md", root);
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

  const invalidCapacity = clone(validState);
  invalidCapacity.factoryStatement.coordinationPolicy.maxActiveRoleThreads = 0;
  assert(
    validateState(invalidCapacity).some((error) =>
      error.includes("maxActiveRoleThreads"),
    ),
    "state with non-positive maxActiveRoleThreads should fail",
  );
}

async function testEvents() {
  assert(isFactoryEventType("lane_blocked"), "known event type should narrow");
  assert(!isFactoryEventType("not_real"), "unknown event type should not narrow");

  const tempDir = await mkdtemp(join(tmpdir(), "dark-factory-"));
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
  assert(
    workerPrompt.includes("CodeRabbit CLI") &&
      workerPrompt.includes("Create a pull request") &&
      workerPrompt.includes("codex_app.send_message_to_thread"),
    "worker prompt should require CodeRabbit CLI when available, PR creation, and conductor wakeup",
  );

  const shepherdPrompt = await readFile(new URL("pr-shepherd.md", promptDir), "utf8");
  assert(
    shepherdPrompt.includes("CodeRabbit"),
    "PR shepherd prompt should mention CodeRabbit",
  );
  assert(
    shepherdPrompt.includes("Codex review") && shepherdPrompt.includes("human"),
    "PR shepherd prompt should cover Codex and human PR feedback",
  );
  assert(
    !shepherdPrompt.includes("command -v coderabbit"),
    "PR shepherd prompt should not require CodeRabbit CLI discovery",
  );
  assert(
    shepherdPrompt.includes("implement"),
    "PR shepherd prompt should allow bounded implementation",
  );

  const reviewerPrompt = await readFile(new URL("reviewer.md", promptDir), "utf8");
  assert(
    reviewerPrompt.includes("multi_agent_v1.*") &&
      reviewerPrompt.includes("exact evidence"),
    "reviewer prompt should require evidence-backed sidecar recommendations",
  );

  const feedbackPrompt = await readFile(new URL("feedback.md", promptDir), "utf8");
  assert(
    feedbackPrompt.includes("When X happens") &&
      feedbackPrompt.includes("validation metric") &&
      feedbackPrompt.includes("multi_agent_v1.*"),
    "feedback prompt should require granular evidence-backed learning proposals",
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
    "factory-feedback.toml",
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

async function testDocsMentionVisibleThreads() {
  const conductor = await readFile(conductorSkillPath, "utf8");
  assert(
    conductor.includes("Start a separate visible Codex Worktree thread"),
    "conductor should define visible Worktree thread dispatch",
  );
  assert(
    conductor.includes("codex_app.create_thread") &&
      conductor.includes("codex_app.fork_thread") &&
      conductor.includes("codex_app.send_message_to_thread") &&
      conductor.includes("codex_app.read_thread"),
    "conductor should name visible Codex thread tools",
  );
  assert(
    conductor.includes("multi_agent_v1.*") &&
      conductor.includes("They do not own factory lanes"),
    "conductor should distinguish subordinate sidecars from visible lanes",
  );
  assert(
    conductor.includes("Review the board") &&
      conductor.includes("Detect stuck work") &&
      conductor.includes("four active non-conductor role threads"),
    "conductor should operate as a board scheduler with a four-thread capacity limit",
  );
  assert(
    !/background\s+(role\s+)?threads?/i.test(conductor),
    "conductor should not ask for background role threads",
  );

  const docs = [
    ["README.md", await readFile(readmePath, "utf8")],
    ["architecture.md", await readFile(new URL("architecture.md", docsDir), "utf8")],
    ["operator-runbook.md", await readFile(new URL("operator-runbook.md", docsDir), "utf8")],
    ["thread-roles.md", await readFile(new URL("thread-roles.md", docsDir), "utf8")],
  ];

  for (const [doc, body] of docs) {
    assert(
      body.includes("visible") && body.includes("Worktree"),
      `${doc} should describe visible Worktree thread lanes`,
    );
  }

  const architecture = await readFile(new URL("architecture.md", docsDir), "utf8");
  const runbook = await readFile(new URL("operator-runbook.md", docsDir), "utf8");
  const threadRoles = await readFile(new URL("thread-roles.md", docsDir), "utf8");
  for (const [doc, body] of [
    ["architecture.md", architecture],
    ["operator-runbook.md", runbook],
    ["thread-roles.md", threadRoles],
  ]) {
    assert(body.includes("codex_app."), `${doc} should name codex_app thread tools`);
    assert(body.includes("multi_agent_v1.*"), `${doc} should name sidecar sub-agent tools`);
  }
}

async function testScriptReferenceDocs() {
  const body = await readFile(new URL("script-reference.md", docsDir), "utf8");
  const scripts = [
    "scripts/validate-state.js",
    "scripts/append-event.js",
    "scripts/summarize-events.js",
    "scripts/self-test.js",
    "scripts/json-guards.js",
  ];

  for (const script of scripts) {
    assert(body.includes(script), `script-reference.md should document ${script}`);
  }

  for (const phrase of ["Who calls it", "Purpose", "Input", "Output"]) {
    assert(body.includes(phrase), `script-reference.md should include ${phrase}`);
  }
}

async function main() {
  await testSchemaParity();
  await testStateValidation();
  await testEvents();
  await testPrompts();
  await testAgentTemplates();
  await testDocsMentionCodexAgents();
  await testDocsMentionVisibleThreads();
  await testScriptReferenceDocs();

  const temp = await mkdtemp(join(tmpdir(), "dark-factory-write-"));
  await writeFile(join(temp, "ok"), "ok\n", "utf8");
  await rm(temp, { recursive: true, force: true });

  console.log("Self-test passed");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
