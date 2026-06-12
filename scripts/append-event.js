#!/usr/bin/env node
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

export const eventTypes = new Set([
  "heartbeat_started",
  "heartbeat_completed",
  "state_refreshed",
  "thread_created",
  "thread_forked",
  "thread_renamed",
  "thread_steered",
  "lane_created",
  "lane_blocked",
  "lane_unblocked",
  "lane_completed",
  "operator_directive_recorded",
  "decision_recorded",
  "question_opened",
  "question_resolved",
  "issue_created",
  "issue_commented",
  "proposal_created",
  "validation_failed",
]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function buildEvent(type, payload = {}, now = new Date()) {
  if (!eventTypes.has(type)) {
    throw new Error(`Unknown event type: ${type}`);
  }
  if (!isObject(payload)) {
    throw new Error("Event payload must be a JSON object");
  }
  return {
    id: `evt_${randomUUID()}`,
    type,
    createdAt: now.toISOString(),
    payload,
  };
}

export async function appendEvent(eventsPath, type, payload = {}) {
  const event = buildEvent(type, payload);
  await mkdir(dirname(eventsPath), { recursive: true });
  await appendFile(eventsPath, `${JSON.stringify(event)}\n`, "utf8");
  return event;
}

async function main() {
  const [eventsPath, type, payloadJson = "{}"] = process.argv.slice(2);
  if (!eventsPath || !type) {
    console.error("Usage: append-event.js <events.jsonl> <event-type> [payload-json]");
    process.exit(2);
  }

  let payload;
  try {
    payload = JSON.parse(payloadJson);
  } catch (error) {
    console.error(`Invalid payload JSON: ${error.message}`);
    process.exit(1);
  }

  try {
    const event = await appendEvent(eventsPath, type, payload);
    console.log(JSON.stringify(event, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

