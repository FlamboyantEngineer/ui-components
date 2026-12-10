// Stamps the commit a package is prepared from into its manifest as `gitHead`, as npm does for a
// published package, so tooling can tell which commit a Git-dependency install holds (UIC-LABS-1.13).

import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const commitPattern = /^[0-9a-f]{40}$/;

function git(dir, args) {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

/**
 * The commit checked out in `dir`, or `null` unless `dir` is the top of its own Git work tree: a
 * package unpacked in a folder inside another repository is not that repository's commit.
 */
export function readGitHead(dir) {
  try {
    if (realpathSync(git(dir, ['rev-parse', '--show-toplevel'])) !== realpathSync(dir)) return null;
    const head = git(dir, ['rev-parse', 'HEAD']);
    return commitPattern.test(head) ? head : null;
  } catch {
    return null;
  }
}

/** The commit a resolved Git dependency names after `#` (`npm_package_resolved`), or `null`. */
export function readResolvedCommit(resolved) {
  const commit = /#([0-9a-f]{40})$/.exec(resolved ?? '')?.[1];
  return commit ?? null;
}

function writeManifest(dir, change) {
  const path = join(dir, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const next = change(manifest);
  if (next !== manifest) writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
}

/**
 * Writes `gitHead` into `dir`'s package.json: the commit checked out there, else the one `resolved`
 * names, as for a GitHub dependency npm fetches as a tarball without `.git`. Returns the commit, or
 * `null` when there is none.
 */
export function stampGitHead(dir, resolved) {
  const head = readGitHead(dir) ?? readResolvedCommit(resolved);
  if (head) writeManifest(dir, (manifest) => ({ ...manifest, gitHead: head }));
  return head;
}

/** Takes `gitHead` back out of `dir`'s package.json, so packing a checkout leaves it unchanged. */
export function removeGitHead(dir) {
  writeManifest(dir, (manifest) => {
    if (!('gitHead' in manifest)) return manifest;
    const { gitHead: _stamped, ...rest } = manifest;
    return rest;
  });
}
