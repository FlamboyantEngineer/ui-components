#!/usr/bin/env node
// Splits the unit test files into shards of about equal running time (UIC-LABS-1.7) and runs one.
// Vitest's own `--shard` cuts the files into runs of equal count, so one shard can hold almost twice
// the work of another. This script deals the files out by their measured seconds, as
// scripts/lab-shards.mjs does the browser tests, and hands the chosen shard's files to `npm test`.
//
//   node scripts/unit-shards.mjs run --shards 3 --shard 2
//   npm test -- --reporter=json --outputFile=<report>
//   node scripts/unit-shards.mjs record <report> [<report> …]
//
// `record` rewrites scripts/unit-durations.json, the seconds of each file, from the JSON reports of
// a whole run. A file it has no time for, such as a new test, counts as the median file.

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { planShards } from './lib/lab-shards.mjs';
import { root } from './lib/root.mjs';
import { checkPlan, recordFileDurations, repositoryPath } from './lib/unit-shards.mjs';

const DURATIONS = join(root, 'scripts/unit-durations.json');

/** The files `npm test` runs with these filters: its own command, listing instead of running. */
function listFiles(filters) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const [command, mode, ...options] = manifest.scripts.test.split(' ');
  if (command !== 'vitest' || mode !== 'run') {
    throw new Error(`the test script "${manifest.scripts.test}" does not start with "vitest run"`);
  }
  // `--json` last: it would take a path after it as the file to write.
  const args = ['vitest', 'list', ...options, ...filters, '--filesOnly', '--json'];
  const listed = JSON.parse(
    execFileSync('npx', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
  );
  return listed.map(({ file }) => repositoryPath(root, file));
}

function run(options) {
  const count = Number(options.shards);
  const shard = Number(options.shard);
  if (!Number.isInteger(count) || !Number.isInteger(shard) || shard < 1 || shard > count) {
    throw new Error(`--shard ${options.shard} --shards ${options.shards} names no shard`);
  }
  const files = listFiles([]);
  const plan = planShards(
    files.map((file) => ({ file })),
    JSON.parse(readFileSync(DURATIONS, 'utf8')),
    count,
  );
  const shards = plan.map(({ tests }) => tests.map((test) => test.file));
  // A filter selects every path that holds it, so `src/…` alone would also select `labs/src/…`.
  const filters = (shards[shard - 1] ?? []).map((file) => join(root, file));
  checkPlan(files, shards, listFiles(filters), shard - 1);
  const plannedSeconds = plan.map(({ seconds }) => Math.round(seconds)).join(', ');
  console.log(
    `shard ${shard} of ${count}: ${filters.length} files; planned seconds ${plannedSeconds}`,
  );
  const { status } = spawnSync('npm', ['test', '--', ...filters], { cwd: root, stdio: 'inherit' });
  process.exitCode = status ?? 1;
}

function record(reportPaths) {
  const reports = reportPaths.map((path) => JSON.parse(readFileSync(path, 'utf8')));
  const durations = recordFileDurations(reports, root);
  writeFileSync(DURATIONS, `${JSON.stringify(durations, null, 2)}\n`);
  console.log(`scripts/unit-durations.json: ${Object.keys(durations).length} files`);
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { shards: { type: 'string' }, shard: { type: 'string' } },
});
const [command, ...reports] = positionals;
if (command === 'run') run(values);
else if (command === 'record' && reports.length > 0) record(reports);
else throw new Error('usage: unit-shards.mjs run --shards <n> --shard <i> | record <report> …');
