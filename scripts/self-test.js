#!/usr/bin/env node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEvent, buildEvent } from "./append-event.js";
import { parseEventsJsonl, summarizeEvents } from "./summarize-events.js";
import { loadState, validateState } from "./validate-state.js";

const root = new URL("..", import.meta.url);
const templatePath = new URL("assets/templates/state.json", root);
const promptDir = new URL("assets/prompts/", root);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function testStateValidation() {
  const validState = await loadState(templatePath);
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
      buildEvent("not_real", {});
    } catch {
      rejected = true;
    }
    assert(rejected, "unknown event type should be rejected");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function testPrompts() {
  const prompts = [
    "worker.md",
    "reviewer.md",
    "pr-shepherd.md",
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
}

async function main() {
  await testStateValidation();
  await testEvents();
  await testPrompts();

  const temp = await mkdtemp(join(tmpdir(), "codex-factory-write-"));
  await writeFile(join(temp, "ok"), "ok\n", "utf8");
  await rm(temp, { recursive: true, force: true });

  console.log("Self-test passed");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

