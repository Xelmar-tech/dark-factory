#!/usr/bin/env node
// @ts-check
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import {
  getErrorMessage,
  isNonEmptyString,
  isObject,
} from "./json-guards.js";

/**
 * @typedef {import("./json-guards.js").JsonObject} JsonObject
 *
 * @typedef {
 *   | "heartbeat_started"
 *   | "heartbeat_completed"
 *   | "state_refreshed"
 *   | "thread_created"
 *   | "thread_forked"
 *   | "thread_renamed"
 *   | "thread_steered"
 *   | "lane_created"
 *   | "lane_blocked"
 *   | "lane_unblocked"
 *   | "lane_completed"
 *   | "operator_directive_recorded"
 *   | "decision_recorded"
 *   | "question_opened"
 *   | "question_resolved"
 *   | "issue_created"
 *   | "issue_commented"
 *   | "proposal_created"
 *   | "artifact_created"
 *   | "evidence_recorded"
 *   | "validation_failed"
 * } FactoryEventType
 *
 * @typedef {{
 *   id: string;
 *   type: FactoryEventType;
 *   createdAt: string;
 *   payload: JsonObject;
 * }} FactoryEvent
 *
 * @typedef {{
 *   eventsPath: string;
 *   type: FactoryEventType;
 *   payload: JsonObject;
 * }} AppendEventArgs
 */

/**
 * The durable event vocabulary accepted by the factory event log.
 *
 * Keep this list in sync with `assets/schemas/factory-event.schema.json`; the
 * self-test checks that parity so schema consumers and JS callers agree.
 *
 * @type {readonly FactoryEventType[]}
 */
export const EVENT_TYPES = Object.freeze([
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
  "artifact_created",
  "evidence_recorded",
  "validation_failed",
]);

/** @type {ReadonlySet<string>} */
const eventTypes = new Set(EVENT_TYPES);

const usage = "Usage: append-event.js <events.jsonl> <event-type> [payload-json]";

class UsageError extends Error {}

/**
 * @param {unknown} type
 * @returns {type is FactoryEventType}
 */
export function isFactoryEventType(type) {
  return typeof type === "string" && eventTypes.has(type);
}

/**
 * @param {unknown} value
 * @param {string} context
 * @returns {string}
 */
function requireNonEmptyString(value, context) {
  if (!isNonEmptyString(value)) {
    throw new Error(`${context} must be a non-empty string`);
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} context
 * @returns {JsonObject}
 */
function requireJsonObject(value, context) {
  if (!isObject(value)) {
    throw new Error(`${context} must be a JSON object`);
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} context
 * @returns {FactoryEventType}
 */
function requireEventType(value, context) {
  if (!isFactoryEventType(value)) {
    throw new Error(`${context} must be a known event type`);
  }
  return value;
}

/**
 * Validate and narrow untrusted values read from JSONL.
 *
 * @param {unknown} value
 * @param {string} [context]
 * @returns {FactoryEvent}
 */
export function assertFactoryEvent(value, context = "event") {
  const event = requireJsonObject(value, context);
  return {
    id: requireNonEmptyString(event.id, `${context}.id`),
    type: requireEventType(event.type, `${context}.type`),
    createdAt: requireNonEmptyString(event.createdAt, `${context}.createdAt`),
    payload: requireJsonObject(event.payload, `${context}.payload`),
  };
}

/**
 * @param {FactoryEventType} type
 * @param {JsonObject} [payload]
 * @param {Date} [now]
 * @returns {FactoryEvent}
 */
export function buildEvent(type, payload = {}, now = new Date()) {
  if (!isFactoryEventType(type)) {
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

/**
 * @param {string} eventsPath
 * @param {FactoryEventType} type
 * @param {JsonObject} [payload]
 * @returns {Promise<FactoryEvent>}
 */
export async function appendEvent(eventsPath, type, payload = {}) {
  const event = buildEvent(type, payload);
  await mkdir(dirname(eventsPath), { recursive: true });
  await appendFile(eventsPath, `${JSON.stringify(event)}\n`, "utf8");
  return event;
}

/**
 * @param {string} payloadJson
 * @returns {JsonObject}
 */
function parsePayload(payloadJson) {
  /** @type {unknown} */
  let payload;
  try {
    payload = JSON.parse(payloadJson);
  } catch (error) {
    throw new Error(`Invalid payload JSON: ${getErrorMessage(error)}`);
  }
  return requireJsonObject(payload, "Event payload");
}

/**
 * @param {string[]} args
 * @returns {AppendEventArgs}
 */
function parseAppendEventArgs(args) {
  const [eventsPath, type, payloadJson = "{}"] = args;
  if (!eventsPath || !type) {
    throw new UsageError(usage);
  }
  return {
    eventsPath,
    type: requireEventType(type, "Event type"),
    payload: parsePayload(payloadJson),
  };
}

/**
 * @param {string[]} args
 * @returns {Promise<void>}
 */
async function runCli(args) {
  const { eventsPath, type, payload } = parseAppendEventArgs(args);
  const event = await appendEvent(eventsPath, type, payload);
  console.log(JSON.stringify(event, null, 2));
}

async function main() {
  try {
    await runCli(process.argv.slice(2));
  } catch (error) {
    console.error(getErrorMessage(error));
    process.exit(error instanceof UsageError ? 2 : 1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
