#!/usr/bin/env node
// Packages and verifies the standalone labs after npm run build:labs.
// Usage: node scripts/pack-labs.mjs [output-directory]
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { relativePosix } from '../tooling/lib/script.mjs';
import { createTarGz, extractTarGz } from '../tooling/lib/tar.mjs';
import { createFontBundle, FONT_STYLESHEET, fontBundleProblems } from './lib/fonts.mjs';
import {
  labBuildDir,
  labBuildInventory,
  labsDir,
  listLabPages,
  readLabBuildOutputs,
  root,
} from './lib/labs.mjs';

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const destination = resolve(process.argv[2] ?? root);
const filename = `ui-components-labs-${version}.tgz`;
const outputs = readLabBuildOutputs();
if (!outputs)
  throw new Error(`Missing ${relativePosix(root, labBuildInventory)}; run npm run build:labs.`);
const nonEmpty = new Set([
  'index.html',
  'reference.css',
  'reference/base.css',
  'shadcn.css',
  'shadcn/bridge.css',
  'build/index.js',
  'build/boot.js',
  'build/reference.css',
  'build/shadcn.css',
  'build/vendor/pdf.min.mjs',
  'build/vendor/pdf.worker.min.mjs',
  'build/vendor/LICENSE',
  FONT_STYLESHEET.replace(/^labs\//, ''),
  ...Object.keys(createFontBundle().files).map((file) => file.replace(/^labs\//, '')),
  'build/samples/seasonal-report.pdf',
  'build/samples/seasonal-report-locked.pdf',
  'build/samples/landscape.svg',
  ...listLabPages().flatMap((name) => [`${name}.html`, `build/${name}.js`]),
]);
// esbuild may emit a zero-byte shared JavaScript chunk, for example for a shared CSS import.
const required = new Set([...nonEmpty, ...outputs.map((file) => `build/${file}`)]);
for (const file of required) {
  if (!statSync(join(labsDir, file), { throwIfNoEntry: false })?.isFile())
    throw new Error(`Missing labs/${file}; run npm run build:labs.`);
}
const entries = [
  ...readdirSync(labsDir).filter((file) => /\.(html|css)$/.test(file)),
  'reference',
  'shadcn',
  ...readdirSync(labBuildDir)
    .filter((file) => join(labBuildDir, file) !== labBuildInventory)
    .map((file) => `build/${file}`),
].map((file) => `labs/${file}`);
const workDir = mkdtempSync(join(tmpdir(), 'ui-labs-package-'));
mkdirSync(destination, { recursive: true });
try {
  const archive = join(workDir, filename);
  createTarGz(archive, root, entries);
  const extract = join(workDir, 'extract');
  mkdirSync(extract);
  extractTarGz(archive, extract);
  const fontProblems = fontBundleProblems(extract);
  if (fontProblems.length > 0) throw new Error(fontProblems.join('\n'));
  for (const file of required) {
    const entry = statSync(join(extract, 'labs', file), { throwIfNoEntry: false });
    if (!entry?.isFile()) throw new Error(`Missing labs/${file} in the archive`);
    if (entry.size === 0 && nonEmpty.has(file))
      throw new Error(`Empty labs/${file} in the archive`);
  }
  execFileSync('node', [join(root, 'tooling/bin.mjs'), 'check-references', '--dir', extract], {
    stdio: 'inherit',
  });
  // Publish only after the extracted archive passes all checks.
  copyFileSync(archive, join(destination, filename));
  console.log(
    `${filename}: ${listLabPages().length} labs, ${(statSync(archive).size / 1024).toFixed(0)} KiB packed.`,
  );
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
