// Pure parts of scripts/unit-shards.mjs: the durations record and the check of a shard's selection.

import { relative, sep } from 'node:path';

// What a file takes beside its tests: a fresh document and module graph, and its imports. Vitest's
// JSON report leaves it out, and many short files would otherwise count as nothing.
const LOAD_SECONDS = 0.5;

/** @typedef {{ name: string, startTime: number, endTime: number }} FileResult */

/**
 * A file as the plan and the durations name it: relative to the repository, with `/`.
 * @param {string} root
 * @param {string} path
 */
export function repositoryPath(root, path) {
  return relative(root, path).split(sep).join('/');
}

/**
 * The seconds of each test file, from the JSON reports of one run's shards.
 * @param {Array<{ testResults: FileResult[] }>} reports
 * @param {string} root
 * @returns {Record<string, number>}
 */
export function recordFileDurations(reports, root) {
  return Object.fromEntries(
    reports
      .flatMap((report) => report.testResults)
      .map(({ name, startTime, endTime }) => {
        const seconds = LOAD_SECONDS + (endTime - startTime) / 1000;
        return /** @type {const} */ ([repositoryPath(root, name), Math.round(seconds * 10) / 10]);
      })
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

/**
 * Throws when a file Vitest would run is in no shard, or when Vitest's filters pass over a file of
 * the chosen shard: either would silently not run.
 * @param {string[]} files every file Vitest would run
 * @param {string[][]} shards the files of each shard
 * @param {string[]} selected the files Vitest selects for the chosen shard
 * @param {number} shard its index
 */
export function checkPlan(files, shards, selected, shard) {
  const planned = new Set(shards.flat());
  const unplanned = files.filter((file) => !planned.has(file));
  if (unplanned.length > 0) throw new Error(`no unit shard runs ${unplanned.join(', ')}`);
  const passedOver = (shards[shard] ?? []).filter((file) => !selected.includes(file));
  if (passedOver.length > 0) {
    throw new Error(`Vitest does not select ${passedOver.join(', ')} for its shard`);
  }
}
