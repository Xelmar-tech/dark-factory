#!/usr/bin/env node
// @ts-check
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  getErrorMessage,
  isNonEmptyString,
  isObject,
} from "./json-guards.js";

/**
 * @typedef {"worker" | "reviewer" | "pr_shepherd" | "proof_runner" | "researcher" | "feedback"} LaneType
 * @typedef {"conductor" | LaneType} ThreadRole
 * @typedef {"planned" | "active" | "blocked" | "complete" | "archived"} LaneStatus
 * @typedef {"active" | "paused" | "blocked" | "complete" | "archived" | "missing"} ThreadStatus
 */

/**
 * Work lane types that may be assigned to non-conductor threads.
 *
 * @type {readonly LaneType[]}
 */
export const LANE_TYPES = Object.freeze([
  "worker",
  "reviewer",
  "pr_shepherd",
  "proof_runner",
  "researcher",
  "feedback",
]);

/**
 * Thread roles known to the conductor.
 *
 * @type {readonly ThreadRole[]}
 */
export const THREAD_ROLES = Object.freeze([
  "conductor",
  "worker",
  "reviewer",
  "pr_shepherd",
  "proof_runner",
  "researcher",
  "feedback",
]);

/**
 * Lane statuses from the state schema.
 *
 * @type {readonly LaneStatus[]}
 */
export const LANE_STATUSES = Object.freeze([
  "planned",
  "active",
  "blocked",
  "complete",
  "archived",
]);

/**
 * Thread statuses from the state schema.
 *
 * @type {readonly ThreadStatus[]}
 */
export const THREAD_STATUSES = Object.freeze([
  "active",
  "paused",
  "blocked",
  "complete",
  "archived",
  "missing",
]);

/** @type {ReadonlySet<string>} */
const laneTypes = new Set(LANE_TYPES);
/** @type {ReadonlySet<string>} */
const threadRoles = new Set(THREAD_ROLES);
/** @type {ReadonlySet<string>} */
const laneStatuses = new Set(LANE_STATUSES);
/** @type {ReadonlySet<string>} */
const threadStatuses = new Set(THREAD_STATUSES);

const forbiddenConductorDuties = new Set([
  "implementation",
  "code_review",
  "pr_shepherding",
  "proof_execution",
]);

const requiredFactoryObjects = [
  "factoryStatement",
  "dag",
  "futurePlan",
  "feedback",
];

const requiredFactoryArrays = [
  "operatorDirectives",
  "decisions",
  "openQuestions",
  "lanes",
  "threads",
];

const requiredFactoryStatementStrings = [
  "mission",
  "optimizationTarget",
];

const requiredThreadStrings = [
  "threadId",
  "threadTitle",
  "lastObservedAt",
];

const requiredLaneStrings = [
  "id",
  "objective",
];

const requiredFactoryBoundaries = [
  "implement code",
  "review code",
  "babysit pull requests directly",
  "execute proofs directly",
];

/**
 * @param {Record<string, unknown>} state
 * @param {string} key
 * @param {string[]} errors
 */
function requireArray(state, key, errors) {
  if (!Array.isArray(state[key])) {
    errors.push(`${key} must be an array`);
  }
}

/**
 * @param {Record<string, unknown>} state
 * @param {string} key
 * @param {string[]} errors
 */
function requireObject(state, key, errors) {
  if (!isObject(state[key])) {
    errors.push(`${key} must be an object`);
  }
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} path
 * @param {string} key
 * @param {string[]} errors
 */
function requireObjectProperty(record, path, key, errors) {
  if (!isObject(record[key])) {
    errors.push(`${path}.${key} must be an object`);
  }
}

/**
 * @param {Record<string, unknown>} record
 * @param {string} path
 * @param {string} key
 * @param {string[]} errors
 */
function requireNonEmptyProperty(record, path, key, errors) {
  if (!isNonEmptyString(record[key])) {
    errors.push(`${path}.${key} must be a non-empty string`);
  }
}

/**
 * @param {unknown} value
 * @param {ReadonlySet<string>} allowedValues
 * @param {string} message
 * @param {string[]} errors
 */
function requireKnownString(value, allowedValues, message, errors) {
  if (typeof value !== "string" || !allowedValues.has(value)) {
    errors.push(message);
  }
}

/**
 * @param {unknown} state
 * @returns {string[]}
 */
export function validateState(state) {
  /** @type {string[]} */
  const errors = [];

  if (!isObject(state)) {
    return ["state must be a JSON object"];
  }

  validateSchemaVersion(state, errors);
  validateRequiredContainers(state, errors);
  validateFactoryStatementIfPresent(state, errors);
  const threadIds = validateThreads(state.threads, errors);
  validateLanes(state.lanes, threadIds, errors);

  return errors;
}

/**
 * @param {Record<string, unknown>} state
 * @param {string[]} errors
 */
function validateSchemaVersion(state, errors) {
  const { schemaVersion } = state;
  if (
    typeof schemaVersion !== "number" ||
    !Number.isInteger(schemaVersion) ||
    schemaVersion < 1
  ) {
    errors.push("schemaVersion must be a positive integer");
  }
}

/**
 * @param {Record<string, unknown>} state
 * @param {string[]} errors
 */
function validateRequiredContainers(state, errors) {
  for (const key of requiredFactoryObjects) {
    requireObject(state, key, errors);
  }

  for (const key of requiredFactoryArrays) {
    requireArray(state, key, errors);
  }
}

/**
 * @param {Record<string, unknown>} state
 * @param {string[]} errors
 */
function validateFactoryStatementIfPresent(state, errors) {
  if (isObject(state.factoryStatement)) {
    validateFactoryStatement(state.factoryStatement, errors);
  }
}

/**
 * @param {unknown} threads
 * @param {string[]} errors
 * @returns {Set<string>}
 */
function validateThreads(threads, errors) {
  const threadIds = new Set();
  if (Array.isArray(threads)) {
    threads.forEach((thread, index) => {
      validateThread(thread, index, errors);
      recordThreadId(thread, index, threadIds, errors);
    });
  }
  return threadIds;
}

/**
 * @param {unknown} thread
 * @param {number} index
 * @param {Set<string>} threadIds
 * @param {string[]} errors
 */
function recordThreadId(thread, index, threadIds, errors) {
  if (!isObject(thread) || !isNonEmptyString(thread.threadId)) {
    return;
  }
  if (threadIds.has(thread.threadId)) {
    errors.push(`threads[${index}].threadId duplicates another thread`);
  }
  threadIds.add(thread.threadId);
}

/**
 * @param {unknown} lanes
 * @param {ReadonlySet<string>} threadIds
 * @param {string[]} errors
 */
function validateLanes(lanes, threadIds, errors) {
  if (Array.isArray(lanes)) {
    lanes.forEach((lane, index) => {
      validateLane(lane, index, threadIds, errors);
    });
  }
}

/**
 * @param {Record<string, unknown>} statement
 * @param {string[]} errors
 */
function validateFactoryStatement(statement, errors) {
  for (const key of requiredFactoryStatementStrings) {
    requireNonEmptyProperty(statement, "factoryStatement", key, errors);
  }

  requireObjectProperty(statement, "factoryStatement", "authorityModel", errors);
  requireObjectProperty(statement, "factoryStatement", "coordinationPolicy", errors);
  validateCoordinationPolicy(statement.coordinationPolicy, errors);
  validateFactoryBoundaries(statement.neverDo, errors);
  requireObjectProperty(statement, "factoryStatement", "memoryPolicy", errors);
  requireObjectProperty(statement, "factoryStatement", "timeHorizon", errors);
}

/**
 * @param {unknown} policy
 * @param {string[]} errors
 */
function validateCoordinationPolicy(policy, errors) {
  if (!isObject(policy)) {
    return;
  }

  const { maxActiveRoleThreads } = policy;
  if (
    typeof maxActiveRoleThreads !== "number" ||
    !Number.isInteger(maxActiveRoleThreads) ||
    maxActiveRoleThreads < 1
  ) {
    errors.push(
      "factoryStatement.coordinationPolicy.maxActiveRoleThreads must be a positive integer",
    );
  }
}

/**
 * @param {unknown} neverDo
 * @param {string[]} errors
 */
function validateFactoryBoundaries(neverDo, errors) {
  if (!Array.isArray(neverDo)) {
    errors.push("factoryStatement.neverDo must be an array");
    return;
  }

  for (const requiredBoundary of requiredFactoryBoundaries) {
    requireFactoryBoundary(neverDo, requiredBoundary, errors);
  }
}

/**
 * @param {unknown[]} neverDo
 * @param {string} requiredBoundary
 * @param {string[]} errors
 */
function requireFactoryBoundary(neverDo, requiredBoundary, errors) {
  if (!neverDo.includes(requiredBoundary)) {
    errors.push(`factoryStatement.neverDo must include "${requiredBoundary}"`);
  }
}

/**
 * @param {unknown} thread
 * @param {number} index
 * @param {string[]} errors
 */
function validateThread(thread, index, errors) {
  if (!isObject(thread)) {
    errors.push(`threads[${index}] must be an object`);
    return;
  }

  for (const key of requiredThreadStrings) {
    requireNonEmptyProperty(thread, `threads[${index}]`, key, errors);
  }

  requireKnownString(
    thread.role,
    threadRoles,
    `threads[${index}].role must be a known thread role`,
    errors,
  );
  requireKnownString(
    thread.status,
    threadStatuses,
    `threads[${index}].status must be a known status`,
    errors,
  );
}

/**
 * @param {unknown} lane
 * @param {number} index
 * @param {ReadonlySet<string>} threadIds
 * @param {string[]} errors
 */
function validateLane(lane, index, threadIds, errors) {
  if (!isObject(lane)) {
    errors.push(`lanes[${index}] must be an object`);
    return;
  }

  for (const key of requiredLaneStrings) {
    requireNonEmptyProperty(lane, `lanes[${index}]`, key, errors);
  }

  validateLaneType(lane.type, index, errors);
  requireKnownString(
    lane.status,
    laneStatuses,
    `lanes[${index}].status must be a known status`,
    errors,
  );
  validateLaneOwnership(lane, index, threadIds, errors);
  validateConductorDuties(lane, index, errors);
}

/**
 * @param {unknown} type
 * @param {number} index
 * @param {string[]} errors
 */
function validateLaneType(type, index, errors) {
  if (type === "conductor") {
    errors.push(`lanes[${index}].type must not be conductor; conductor is not a work lane`);
  } else if (typeof type !== "string" || !laneTypes.has(type)) {
    errors.push(`lanes[${index}].type must be a known lane type`);
  }
}

/**
 * @param {Record<string, unknown>} lane
 * @param {number} index
 * @param {ReadonlySet<string>} threadIds
 * @param {string[]} errors
 */
function validateLaneOwnership(lane, index, threadIds, errors) {
  requireActiveLaneOwner(lane, index, errors);
  validateKnownOwnerThread(lane.ownerThreadId, index, threadIds, errors);
}

/**
 * @param {Record<string, unknown>} lane
 * @param {number} index
 * @param {string[]} errors
 */
function requireActiveLaneOwner(lane, index, errors) {
  if (lane.status === "active" && !isNonEmptyString(lane.ownerThreadId)) {
    errors.push(`lanes[${index}].ownerThreadId is required for active lanes`);
  }
}

/**
 * @param {unknown} ownerThreadId
 * @param {number} index
 * @param {ReadonlySet<string>} threadIds
 * @param {string[]} errors
 */
function validateKnownOwnerThread(ownerThreadId, index, threadIds, errors) {
  if (!isNonEmptyString(ownerThreadId) || threadIds.size === 0) {
    return;
  }
  if (!threadIds.has(ownerThreadId)) {
    errors.push(`lanes[${index}].ownerThreadId does not match a known thread`);
  }
}

/**
 * @param {Record<string, unknown>} lane
 * @param {number} index
 * @param {string[]} errors
 */
function validateConductorDuties(lane, index, errors) {
  if (lane.ownerRole === "conductor" && Array.isArray(lane.duties)) {
    reportForbiddenDuties(findForbiddenDuties(lane.duties), index, errors);
  }
}

/**
 * @param {unknown[]} duties
 * @returns {string[]}
 */
function findForbiddenDuties(duties) {
  return duties.filter(isForbiddenDuty);
}

/**
 * @param {unknown} duty
 * @returns {duty is string}
 */
function isForbiddenDuty(duty) {
  return typeof duty === "string" && forbiddenConductorDuties.has(duty);
}

/**
 * @param {string[]} forbidden
 * @param {number} index
 * @param {string[]} errors
 */
function reportForbiddenDuties(forbidden, index, errors) {
  if (forbidden.length > 0) {
    errors.push(
      `lanes[${index}] assigns forbidden conductor duties: ${forbidden.join(", ")}`,
    );
  }
}

/**
 * @param {string | URL} path
 * @returns {Promise<unknown>}
 */
export async function loadState(path) {
  const raw = await readFile(path, "utf8");
  return JSON.parse(raw);
}

/**
 * @param {string} path
 */
async function runCli(path) {
  const state = await loadState(path);
  const errors = validateState(state);
  if (errors.length > 0) {
    printValidationErrors(errors);
    process.exit(1);
  }

  console.log(`State validation passed: ${path}`);
}

/**
 * @param {string[]} errors
 */
function printValidationErrors(errors) {
  console.error("State validation failed:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
}

async function main() {
  const path = process.argv[2];
  if (!path) {
    console.error("Usage: validate-state.js <state.json>");
    process.exit(2);
  }

  try {
    await runCli(path);
  } catch (error) {
    console.error(`Unable to read state: ${getErrorMessage(error)}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
