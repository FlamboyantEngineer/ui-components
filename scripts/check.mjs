#!/usr/bin/env node
// Runs every check of `npm run check`. The checks of a stage run side by side and print their
// output once each finishes; a stage starts only when every check of the one before it passed.
// The unit tests use every core, so they run beside only the light checks that need the builds.
// `--skip <check>` leaves a check out, for hosted CI, which runs the unit tests in parallel jobs.

import { parseArgs } from 'node:util';
import { startNpm } from '../tooling/lib/npm.mjs';

const STAGES = [
  [
    'lint',
    'lint:oxlint',
    'format:check',
    'typecheck',
    'check:references',
    'check:specs',
    'check:labs',
    'check:structure',
    'check:exports',
    'check:client-boundaries',
    'build',
    'build:labs',
  ],
  [
    'test',
    'test:package',
    'check:public-types',
    'check:package',
    'check:bundle-size',
    'pack:labs',
  ],
];

const skipped = parseArgs({ options: { skip: { type: 'string', multiple: true, default: [] } } })
  .values.skip;
const unknown = skipped.filter((script) => !STAGES.flat().includes(script));
if (unknown.length > 0) throw new Error(`--skip names no check: ${unknown.join(', ')}`);

function run(script) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = startNpm(['run', '--silent', script], {
      env: process.stdout.isTTY ? { ...process.env, FORCE_COLOR: '1' } : process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    // The pipes exist: stdio above asks for them.
    child.stdout?.on('data', (chunk) => (output += chunk));
    child.stderr?.on('data', (chunk) => (output += chunk));
    child.on('close', (code, signal) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      const passed = code === 0;
      const status = passed ? 'passed' : `FAILED (${signal ?? `exit ${code}`})`;
      console.log(`${status}  ${script} (${seconds}s)`);
      if (!passed && output.trim()) console.log(output.trimEnd(), '\n');
      resolve(passed);
    });
  });
}

for (const stage of STAGES.map((checks) => checks.filter((script) => !skipped.includes(script)))) {
  const results = await Promise.all(stage.map(run));
  if (results.includes(false)) {
    console.log(`\n${stage.filter((_, index) => !results[index]).join(', ')} failed.`);
    process.exitCode = 1;
    break;
  }
}
if (!process.exitCode) console.log('\nEvery check passed.');
