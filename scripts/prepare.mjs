#!/usr/bin/env node
// npm runs `prepare` after `npm ci` in a checkout, when it prepares a git dependency and when it
// packs. Only the last two need the built package, and only they tell the script which directory
// they prepare (`npm_package_resolved`), so a checkout's install builds nothing. Packing with
// `--ignore-scripts` reuses the tree's existing build (UIC-LABS-1.4). A prepared package records
// the commit it was built from as `gitHead` (UIC-LABS-1.13): its own checkout's commit, or the one
// `npm_package_resolved` names for a tarball without `.git`; `postpack` takes it out of a checkout.

import { runNpm } from '../tooling/lib/npm.mjs';
import { stampGitHead } from './lib/git-head.mjs';
import { root } from './lib/root.mjs';

const isPreparingPackage = Boolean(process.env.npm_package_resolved);
const ignoresScripts = process.env.npm_config_ignore_scripts === 'true';

if (!isPreparingPackage || ignoresScripts) {
  console.log('prepare: nothing to build here; `npm run build:package` builds the package.');
} else {
  try {
    runNpm(['run', 'build:package'], { stdio: 'inherit' });
    const head = stampGitHead(root, process.env.npm_package_resolved);
    console.log(head ? `prepare: stamped gitHead ${head}` : 'prepare: no Git commit to stamp');
  } catch (error) {
    process.exitCode =
      error instanceof Error && 'status' in error && typeof error.status === 'number'
        ? error.status
        : 1;
  }
}
