// Stamps the commit a package is prepared from into its manifest as `gitHead`, as npm does for a
// published package, so tooling can tell which commit a Git-dependency install holds (UIC-LABS-1.13).

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The commit checked out in `dir`, or `null` outside a Git work tree. */
export function readGitHead(dir) {
  try {
    const head = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{40}$/.test(head) ? head : null;
  } catch {
    return null;
  }
}

function writeManifest(dir, change) {
  const path = join(dir, 'package.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const next = change(manifest);
  if (next !== manifest) writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
}

/** Writes `gitHead` into `dir`'s package.json; returns the commit, or `null` when there is none. */
export function stampGitHead(dir) {
  const head = readGitHead(dir);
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
