#!/usr/bin/env node
// @ts-check
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { assertFactoryEvent } from "./append-event.js";
import { getErrorMessage } from "./json-guards.js";

/**
 * @typedef {import("./append-event.js").FactoryEvent} FactoryEvent
 * @typedef {import("./append-event.js").FactoryEventType} FactoryEventType
 *
 * @typedef {{
 *   type: "process_change";
 *   reason: string;
 *   evidenceCount: number;
 *   status: "proposed";
 * }} ProcessChangeProposal
 *
 * @typedef {{
 *   type: "schema_or_prompt_change";
 *   reason: string;
 *   evidenceEventIds: string[];
 *   status: "proposed";
 * }} SchemaOrPromptChangeProposal
 *
 * @typedef {ProcessChangeProposal | SchemaOrPromptChangeProposal} EventProposal
 *
 * @typedef {{
 *   totalEvents: number;
 *   byType: Partial<Record<FactoryEventType, number>>;
 *   blockedReasons: Record<string, number>;
 *   proposals: EventProposal[];
 * }} EventSummary
 *
 * @typedef {{
 *   byType: Partial<Record<FactoryEventType, number>>;
 *   blockedReasons: Record<string, number>;
 *   validationFailures: string[];
 * }} SummarySignals
 */

/**
 * @param {unknown} value
 * @returns {string}
 */
function asReason(value) {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : "unspecified";
}

/**
 * @param {string} raw
 * @returns {FactoryEvent[]}
 */
export function parseEventsJsonl(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseEventLine);
}

/**
 * @param {string} line
 * @param {number} index
 * @returns {FactoryEvent}
 */
function parseEventLine(line, index) {
  try {
    return assertFactoryEvent(JSON.parse(line), `event at line ${index + 1}`);
  } catch (error) {
    throw new Error(`Invalid JSONL at line ${index + 1}: ${getErrorMessage(error)}`);
  }
}

/**
 * @param {FactoryEvent[]} events
 * @returns {EventSummary}
 */
export function summarizeEvents(events) {
  const signals = collectSummarySignals(events);
  return {
    totalEvents: events.length,
    byType: signals.byType,
    blockedReasons: signals.blockedReasons,
    proposals: buildProposals(signals),
  };
}

/**
 * @param {FactoryEvent[]} events
 * @returns {SummarySignals}
 */
function collectSummarySignals(events) {
  /** @type {Partial<Record<FactoryEventType, number>>} */
  const byType = {};
  /** @type {Record<string, number>} */
  const blockedReasons = {};
  /** @type {string[]} */
  const validationFailures = [];

  for (const event of events) {
    recordEventSignal(event, byType, blockedReasons, validationFailures);
  }

  return { byType, blockedReasons, validationFailures };
}

/**
 * @param {FactoryEvent} event
 * @param {Partial<Record<FactoryEventType, number>>} byType
 * @param {Record<string, number>} blockedReasons
 * @param {string[]} validationFailures
 */
function recordEventSignal(event, byType, blockedReasons, validationFailures) {
  byType[event.type] = (byType[event.type] ?? 0) + 1;

  if (event.type === "lane_blocked") {
    recordBlockedReason(event, blockedReasons);
  }

  if (event.type === "validation_failed") {
    validationFailures.push(event.id);
  }
}

/**
 * @param {FactoryEvent} event
 * @param {Record<string, number>} blockedReasons
 */
function recordBlockedReason(event, blockedReasons) {
  const reason = asReason(event.payload.reason);
  blockedReasons[reason] = (blockedReasons[reason] ?? 0) + 1;
}

/**
 * @param {SummarySignals} signals
 * @returns {EventProposal[]}
 */
function buildProposals(signals) {
  /** @type {EventProposal[]} */
  const proposals = [];
  for (const [reason, count] of Object.entries(signals.blockedReasons)) {
    if (count >= 2) {
      proposals.push({
        type: "process_change",
        reason: `Repeated lane blocker: ${reason}`,
        evidenceCount: count,
        status: "proposed",
      });
    }
  }

  if (signals.validationFailures.length >= 2) {
    proposals.push({
      type: "schema_or_prompt_change",
      reason: "Repeated validation failures",
      evidenceEventIds: signals.validationFailures,
      status: "proposed",
    });
  }

  return proposals;
}

async function main() {
  const eventsPath = process.argv[2];
  if (!eventsPath) {
    console.error("Usage: summarize-events.js <events.jsonl>");
    process.exit(2);
  }

  try {
    const raw = await readFile(eventsPath, "utf8");
    const summary = summarizeEvents(parseEventsJsonl(raw));
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error(getErrorMessage(error));
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
