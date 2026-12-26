#!/usr/bin/env node
// `npm run test:mutation [-- <StrykerJS options>]` (specs/TOOLING.md, UIC-TOOLING-2.6): runs
// StrykerJS with stryker.config.mjs. StrykerJS is not a development dependency, so `npm ci` leaves
// out its packages; this script first installs it at the exact version below into node_modules,
// without saving it to package.json or the lockfile, unless that version is already there. The
// next `npm ci`, `npm install` or `npm prune` removes it again. The version is part of the mutation
// policy (tooling.config.mjs `mutation.policyFiles`), so moving it runs the suite again.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runNpm } from '../tooling/lib/npm.mjs';
import { root } from './lib/root.mjs';

/** The StrykerJS release every package below is installed at. */
const STRYKER_VERSION = '10.1.1';
const STRYKER_PACKAGES = ['@stryker-mutator/core', '@stryker-mutator/vitest-runner'];

/** The version of a package installed in this checkout, or `undefined` when it is not installed. */
function installedVersion(name) {
  const manifest = join(root, 'node_modules', name, 'package.json');
  if (!existsSync(manifest)) return undefined;
  const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
  return typeof version === 'string' ? version : undefined;
}

if (STRYKER_PACKAGES.some((name) => installedVersion(name) !== STRYKER_VERSION)) {
  const specs = STRYKER_PACKAGES.map((name) => `${name}@${STRYKER_VERSION}`);
  console.log(`Installing ${specs.join(' and ')} for this run, without saving them.`);
  runNpm(['install', '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', ...specs], {
    cwd: root,
    stdio: 'inherit',
  });
}

const stryker = join(root, 'node_modules/@stryker-mutator/core/bin/stryker.js');
const run = spawnSync(process.execPath, [stryker, 'run', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exitCode = run.status ?? 1;
