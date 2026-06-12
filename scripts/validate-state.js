#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const laneTypes = new Set([
  "worker",
  "reviewer",
  "pr_shepherd",
  "proof_runner",
  "researcher",
  "feedback",
]);

export const threadRoles = new Set([
  "conductor",
  "worker",
  "reviewer",
  "pr_shepherd",
  "proof_runner",
  "researcher",
  "feedback",
]);

export const statuses = new Set([
  "planned",
  "active",
  "paused",
  "blocked",
  "complete",
  "archived",
  "missing",
]);

const forbiddenConductorDuties = new Set([
  "implementation",
  "code_review",
  "pr_shepherding",
  "proof_execution",
]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function requireArray(state, key, errors) {
  if (!Array.isArray(state[key])) {
    errors.push(`${key} must be an array`);
  }
}

function requireObject(state, key, errors) {
  if (!isObject(state[key])) {
    errors.push(`${key} must be an object`);
  }
}

export function validateState(state) {
  const errors = [];

  if (!isObject(state)) {
    return ["state must be a JSON object"];
  }

  if (!Number.isInteger(state.schemaVersion) || state.schemaVersion < 1) {
    errors.push("schemaVersion must be a positive integer");
  }

  for (const key of [
    "factoryStatement",
    "dag",
    "futurePlan",
    "feedback",
  ]) {
    requireObject(state, key, errors);
  }

  for (const key of [
    "operatorDirectives",
    "decisions",
    "openQuestions",
    "lanes",
    "threads",
  ]) {
    requireArray(state, key, errors);
  }

  if (isObject(state.factoryStatement)) {
    validateFactoryStatement(state.factoryStatement, errors);
  }

  const threadIds = new Set();
  if (Array.isArray(state.threads)) {
    state.threads.forEach((thread, index) => {
      validateThread(thread, index, errors);
      if (isObject(thread) && isNonEmptyString(thread.threadId)) {
        if (threadIds.has(thread.threadId)) {
          errors.push(`threads[${index}].threadId duplicates another thread`);
        }
        threadIds.add(thread.threadId);
      }
    });
  }

  if (Array.isArray(state.lanes)) {
    state.lanes.forEach((lane, index) => {
      validateLane(lane, index, threadIds, errors);
    });
  }

  return errors;
}

function validateFactoryStatement(statement, errors) {
  for (const key of [
    "mission",
    "optimizationTarget",
  ]) {
    if (!isNonEmptyString(statement[key])) {
      errors.push(`factoryStatement.${key} must be a non-empty string`);
    }
  }

  if (!isObject(statement.authorityModel)) {
    errors.push("factoryStatement.authorityModel must be an object");
  }

  if (!Array.isArray(statement.neverDo)) {
    errors.push("factoryStatement.neverDo must be an array");
  } else {
    for (const requiredBoundary of [
      "implement code",
      "review code",
      "babysit pull requests directly",
      "execute proofs directly",
    ]) {
      if (!statement.neverDo.includes(requiredBoundary)) {
        errors.push(`factoryStatement.neverDo must include "${requiredBoundary}"`);
      }
    }
  }

  if (!isObject(statement.memoryPolicy)) {
    errors.push("factoryStatement.memoryPolicy must be an object");
  }

  if (!isObject(statement.timeHorizon)) {
    errors.push("factoryStatement.timeHorizon must be an object");
  }
}

function validateThread(thread, index, errors) {
  if (!isObject(thread)) {
    errors.push(`threads[${index}] must be an object`);
    return;
  }

  for (const key of [
    "threadId",
    "threadTitle",
    "lastObservedAt",
  ]) {
    if (!isNonEmptyString(thread[key])) {
      errors.push(`threads[${index}].${key} must be a non-empty string`);
    }
  }

  if (!threadRoles.has(thread.role)) {
    errors.push(`threads[${index}].role must be a known thread role`);
  }

  if (!statuses.has(thread.status)) {
    errors.push(`threads[${index}].status must be a known status`);
  }
}

function validateLane(lane, index, threadIds, errors) {
  if (!isObject(lane)) {
    errors.push(`lanes[${index}] must be an object`);
    return;
  }

  for (const key of [
    "id",
    "objective",
  ]) {
    if (!isNonEmptyString(lane[key])) {
      errors.push(`lanes[${index}].${key} must be a non-empty string`);
    }
  }

  if (lane.type === "conductor") {
    errors.push(`lanes[${index}].type must not be conductor; conductor is not a work lane`);
  } else if (!laneTypes.has(lane.type)) {
    errors.push(`lanes[${index}].type must be a known lane type`);
  }

  if (!statuses.has(lane.status)) {
    errors.push(`lanes[${index}].status must be a known status`);
  }

  if (lane.status === "active" && !isNonEmptyString(lane.ownerThreadId)) {
    errors.push(`lanes[${index}].ownerThreadId is required for active lanes`);
  }

  if (
    isNonEmptyString(lane.ownerThreadId) &&
    threadIds.size > 0 &&
    !threadIds.has(lane.ownerThreadId)
  ) {
    errors.push(`lanes[${index}].ownerThreadId does not match a known thread`);
  }

  if (lane.ownerRole === "conductor" && Array.isArray(lane.duties)) {
    const forbidden = lane.duties.filter((duty) => forbiddenConductorDuties.has(duty));
    if (forbidden.length > 0) {
      errors.push(
        `lanes[${index}] assigns forbidden conductor duties: ${forbidden.join(", ")}`,
      );
    }
  }
}

export async function loadState(path) {
  const raw = await readFile(path, "utf8");
  return JSON.parse(raw);
}

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: validate-state.js <state.json>");
    process.exit(2);
  }

  let state;
  try {
    state = await loadState(path);
  } catch (error) {
    console.error(`Unable to read state: ${error.message}`);
    process.exit(1);
  }

  const errors = validateState(state);
  if (errors.length > 0) {
    console.error("State validation failed:");
    for (const error of errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }

  console.log(`State validation passed: ${path}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

