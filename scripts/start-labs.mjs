#!/usr/bin/env node
// Brings the labs up to date, then serves them: installs the dependencies when package-lock.json
// changed since the last install, and builds the labs when one of their sources changed since the
// last build. --dry-run prints those steps without running them or serving.
//   node scripts/start-labs.mjs [--dry-run] [--port $LABS_PORT] [--host 127.0.0.1] [--dir labs] [--strict-port]

import { lstatSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runNpm } from '../tooling/lib/npm.mjs';
import { flag } from '../tooling/lib/script.mjs';
import { labBuildDir, readLabBuildOutputs } from './lib/labs.mjs';
import { root } from './lib/root.mjs';

const dryRun = flag('dry-run');

// What labs/build is made from. npm rewrites node_modules/.package-lock.json on every install.
const BUILD_SOURCES = [
  'src',
  'labs/src',
  'labs/reference',
  'labs/reference.css',
  'labs/shadcn',
  'labs/shadcn.css',
  'labs/samples',
  'node_modules/.package-lock.json',
  'package.json',
  'tsconfig.json',
  'scripts/build-labs.mjs',
  'scripts/lib/labs.mjs',
  'scripts/lib/react-aria-locales.mjs',
  'scripts/lib/reference-stylesheet.mjs',
  'scripts/lib/fonts.mjs',
  'scripts/lib/root.mjs',
  'tooling/lib/script.mjs',
  'bin/lab-server.mjs',
];

function stat(path, follow = true) {
  try {
    return follow ? statSync(path) : lstatSync(path);
  } catch {
    return undefined;
  }
}

/** A directory's timestamp also records an added or removed entry. */
function changedSince(path, builtAt) {
  const entry = stat(path);
  if (!entry) return false;
  if (entry.mtimeMs > builtAt) return true;
  return (
    entry.isDirectory() && readdirSync(path).some((name) => changedSince(join(path, name), builtAt))
  );
}

function installReason() {
  const installed = stat(join(root, 'node_modules', '.package-lock.json'));
  if (!installed) return 'the dependencies are not installed';
  if (changedSince(join(root, 'package-lock.json'), installed.mtimeMs))
    return 'package-lock.json changed since the last install';
  return undefined;
}

function buildReason() {
  const built = stat(join(labBuildDir, 'index.js'));
  if (!built?.isFile()) return 'the labs are not built';
  const source = BUILD_SOURCES.find((path) => changedSince(join(root, path), built.mtimeMs));
  if (source) return `${source} changed since the last build`;

  const outputs = readLabBuildOutputs();
  if (!outputs || outputs.some((file) => !stat(join(labBuildDir, file))?.isFile()))
    return 'the labs are not built';
  return undefined;
}

function run(reason, args) {
  console.log(`npm ${args.join(' ')}: ${reason}`);
  if (dryRun) return;
  try {
    runNpm(args, { cwd: root, stdio: 'inherit' });
  } catch (error) {
    process.exit(
      error instanceof Error && 'status' in error && typeof error.status === 'number'
        ? error.status
        : 1,
    );
  }
}

const install = installReason();
// A linked node_modules belongs to another checkout, which installs it from its own lockfile.
const linked = stat(join(root, 'node_modules'), false)?.isSymbolicLink() ?? false;
const installing = install && !linked;
if (installing) run(install, ['ci']);
else if (install) console.log(`Not installing (${install}): node_modules links elsewhere.`);

const build = installing ? 'the dependencies were installed' : buildReason();
if (build) run(build, ['run', 'build:labs']);

if (!dryRun) {
  // The server reads its directory relative to the working directory: this checkout's labs.
  process.chdir(root);
  await import('../bin/serve-labs.mjs');
} else if (!installing && !build) console.log('The labs are up to date.');
