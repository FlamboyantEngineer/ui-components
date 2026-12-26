// Scratch folders for the tests that run a script on files of their own.

import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';

/** Writes each file, by its path in `dir`, with the folders it needs. */
export function writeFiles(dir: string, files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
}

/** Makes a folder holding `files`, removed when the test ends. */
export function scratchDir(
  name: string,
  files: Record<string, string> = {},
  { parent = tmpdir() }: { parent?: string } = {},
) {
  const dir = mkdtempSync(join(parent, `${name}-`));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  writeFiles(dir, files);
  return dir;
}

/** Copies these files of the repository to the same paths in `dir`. */
export function copyFromRepository(dir: string, paths: readonly string[]) {
  for (const path of paths) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    copyFileSync(join(process.cwd(), path), join(dir, path));
  }
}
