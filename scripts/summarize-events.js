#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export function parseEventsJsonl(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        throw new Error(`Invalid JSONL at line ${index + 1}: ${error.message}`);
      }
    });
}

export function summarizeEvents(events) {
  const byType = {};
  const blockedReasons = {};
  const validationFailures = [];

  for (const event of events) {
    byType[event.type] = (byType[event.type] ?? 0) + 1;

    if (event.type === "lane_blocked") {
      const reason = event.payload?.reason ?? "unspecified";
      blockedReasons[reason] = (blockedReasons[reason] ?? 0) + 1;
    }

    if (event.type === "validation_failed") {
      validationFailures.push(event.id);
    }
  }

  const proposals = [];
  for (const [reason, count] of Object.entries(blockedReasons)) {
    if (count >= 2) {
      proposals.push({
        type: "process_change",
        reason: `Repeated lane blocker: ${reason}`,
        evidenceCount: count,
        status: "proposed",
      });
    }
  }

  if (validationFailures.length >= 2) {
    proposals.push({
      type: "schema_or_prompt_change",
      reason: "Repeated validation failures",
      evidenceEventIds: validationFailures,
      status: "proposed",
    });
  }

  return {
    totalEvents: events.length,
    byType,
    blockedReasons,
    proposals,
  };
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
    console.error(error.message);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

