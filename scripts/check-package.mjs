#!/usr/bin/env node
// Checks the installed library independently from the standalone labs archive.
// It packs the tree as built (`npm run build:package`, or `build` and `build:labs` in `npm run
// check`) without running the package scripts, so it never rebuilds files that checks running
// beside it read. `--dir <path>` checks another package directory instead of the checkout, such as
// the release tree `npm run release` is about to tag. Built JavaScript and declarations must link
// to packed source maps, whose sources must be shipped files or embedded text (UIC-LABS-1.5).
// Every target the `exports` map names must be packed, and every explicit JavaScript entry must import.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { packTarball } from '../tooling/lib/npm.mjs';
import { relativePosix, reportProblems } from '../tooling/lib/script.mjs';
import { extractTarGz } from '../tooling/lib/tar.mjs';
import { createFontBundle, FONT_STYLESHEET, fontBundleProblems } from './lib/fonts.mjs';
import { exportTargetProblems, importableEntries } from './lib/package-exports.mjs';
import {
  REFERENCE_STYLESHEET,
  referenceStylesheetProblems,
  SHADCN_STYLESHEET,
  shadcnStylesheetProblems,
} from './lib/reference-stylesheet.mjs';
import { root } from './lib/root.mjs';

const STYLING_DEPENDENCY =
  /^(@heroui\/|tailwind|styled-components$|@emotion\/|@stitches\/|@vanilla-extract\/|goober$|@linaria\/|styled-jsx$|jss$|react-jss$)/;
// Import attributes (`with { type: 'json' }`) need recent toolchains, so the build emits none.
const IMPORT_ATTRIBUTES =
  /\b(?:from\s*['"][^'"]+['"]|import\s*\(\s*['"][^'"]+['"]\s*,)\s*with\s*\{/;
const CSS_IMPORT = /(?:from\s*|import\s*\(?\s*)['"][^'"]+\.(?:css|scss|sass|less)['"]/;
const SOURCE_MAP_LINK = /(?:^|\n)\/\/# sourceMappingURL=(\S+)\s*$/;

/**
 * The library reads private React Aria paths and contexts, so it must get exactly the react-aria and
 * react-stately that its react-aria-components was built with: all three are pinned, the installed
 * react-aria-components is the pinned one, and the other two are the versions it pins.
 */
function reactAriaPinProblems(dependencies) {
  const found = [];
  const components = JSON.parse(
    readFileSync(join(root, 'node_modules/react-aria-components/package.json'), 'utf8'),
  );
  const expected = {
    'react-aria-components': components.version,
    'react-aria': components.dependencies['react-aria'],
    'react-stately': components.dependencies['react-stately'],
  };
  for (const [name, version] of Object.entries(expected)) {
    if (dependencies[name] !== version)
      found.push(`dependency ${name} is ${dependencies[name]}, not exactly ${version}`);
  }
  return found;
}

/**
 * Imports every explicit JavaScript entry of the packed package once (UIC-PRIMITIVES-2.4),
 * verifies the optional `/field/menus` entry (UIC-FIELD-6.1), and checks that the focused
 * `/button/group` entry exposes the button entry's group parts
 * (UIC-BUTTON-22.5).
 * @param {string} installed
 * @param {string[]} entries
 * @param {string} packageName
 */
function entryImportProblems(installed, entries, packageName) {
  const probe = `
    import assert from 'node:assert/strict';
    for (const entry of ${JSON.stringify(entries)}) {
      try {
        const target = new URL(import.meta.resolve(entry));
        if (/[.][cm]?js$/.test(target.pathname)) await import(entry);
      } catch (error) {
        throw new Error('Unable to import ' + entry, { cause: error });
      }
    }
    const menus = await import(${JSON.stringify(`${packageName}/field/menus`)});
    assert.equal(typeof menus.FieldMenus, 'function');
    assert.deepEqual(menus.defaultFieldMenu, ['clear', 'reset']);
    const group = await import(${JSON.stringify(`${packageName}/button/group`)});
    const button = await import(${JSON.stringify(`${packageName}/button`)});
    for (const part of ['ButtonGroup', 'ButtonGroupSeparator', 'ButtonGroupText']) {
      assert.ok(part in group, part + ' is missing from /button/group');
      assert.equal(group[part], button[part], part + ' differs from /button');
    }
  `;
  try {
    symlinkSync(join(root, 'node_modules'), join(installed, 'node_modules'), 'junction');
    execFileSync(process.execPath, ['--input-type=module', '--eval', probe], {
      cwd: installed,
      stdio: 'pipe',
    });
    return [];
  } catch (error) {
    const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : '';
    return [`The packed entries do not all import: ${stderr || String(error)}`];
  }
}

const dirFlag = process.argv.indexOf('--dir');
/** The package directory to check: the checkout by default. */
const packageRoot = dirFlag === -1 ? root : resolve(process.argv[dirFlag + 1] ?? '');

for (const built of ['dist/index.js', REFERENCE_STYLESHEET, SHADCN_STYLESHEET]) {
  if (!existsSync(join(packageRoot, built))) {
    console.error(
      `${built} is missing: run \`npm run build:package\` before checking the package.`,
    );
    process.exit(1);
  }
}

const problems = [];
const labAssets = new Set([
  REFERENCE_STYLESHEET,
  SHADCN_STYLESHEET,
  FONT_STYLESHEET,
  ...Object.keys(createFontBundle().files),
]);
const workDir = mkdtempSync(join(tmpdir(), 'ui-package-'));

try {
  const pack = packTarball(packageRoot, workDir);
  const files = new Set(pack.files.map((file) => file.path));

  for (const required of [
    'package.json',
    'dist/index.js',
    'dist/index.d.ts',
    'dist/testing/index.js',
    'dist/testing/index.d.ts',
    'dist/labs/index.js',
    'dist/labs/index.d.ts',
    'bin/serve-labs.mjs',
    'bin/lab-server.mjs',
    ...labAssets,
  ]) {
    if (!files.has(required)) problems.push(`tarball is missing ${required}`);
  }
  for (const file of files) {
    if (file.startsWith('labs/') && !labAssets.has(file)) {
      problems.push(`library tarball must not contain ${file}`);
    }
    if (
      /\.test\.|(^|\/)(src|e2e|test|scripts|labs\/src)\//.test(file) &&
      !file.startsWith('dist/') &&
      !(file.startsWith('src/') && !file.includes('.test.'))
    ) {
      problems.push(`tarball must not contain ${file}`);
    }
    if (/^dist\/.*\.test\./.test(file)) problems.push(`tarball must not contain ${file}`);
  }

  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (STYLING_DEPENDENCY.test(name)) problems.push(`${field} includes styling package ${name}`);
    }
  }
  problems.push(...reactAriaPinProblems(manifest.dependencies ?? {}));

  const extractDir = join(workDir, 'extract');
  mkdirSync(extractDir);
  extractTarGz(join(workDir, pack.filename), extractDir);

  const installed = join(extractDir, 'package');
  problems.push(...fontBundleProblems(installed));
  if (files.has(REFERENCE_STYLESHEET)) {
    const css = readFileSync(join(installed, REFERENCE_STYLESHEET), 'utf8');
    problems.push(...referenceStylesheetProblems(css));
  }
  if (files.has(SHADCN_STYLESHEET)) {
    const css = readFileSync(join(installed, SHADCN_STYLESHEET), 'utf8');
    problems.push(...shadcnStylesheetProblems(css));
  }
  let mapSources = 0;
  const unresolved = [];
  for (const file of files) {
    if (file.startsWith('dist/') && /(?:\.js|\.d\.ts)$/.test(file)) {
      const text = readFileSync(join(installed, file), 'utf8');
      if (file.endsWith('.js')) {
        if (CSS_IMPORT.test(text)) problems.push(`${file} imports a stylesheet`);
        if (IMPORT_ATTRIBUTES.test(text)) problems.push(`${file} uses import attributes`);
      }
      const link = SOURCE_MAP_LINK.exec(text)?.[1];
      if (!link) problems.push(`${file} is missing its source map link`);
      else {
        const target = relativePosix(installed, resolve(installed, dirname(file), link));
        if (!target.endsWith('.map') || !files.has(target))
          problems.push(`${file} links to missing source map ${target}`);
      }
    }
    if (!file.endsWith('.map')) continue;
    const text = readFileSync(join(installed, file), 'utf8');
    let map;
    try {
      map = JSON.parse(text);
    } catch {
      problems.push(`${file} contains invalid source map JSON`);
      continue;
    }
    const sourceRoot = map?.sourceRoot ?? '';
    if (
      !Array.isArray(map?.sources) ||
      !map.sources.every((source) => typeof source === 'string') ||
      typeof sourceRoot !== 'string'
    ) {
      problems.push(`${file} has invalid source map paths`);
      continue;
    }
    const base = resolve(installed, dirname(file), sourceRoot);
    const embedded = Array.isArray(map.sourcesContent) ? map.sourcesContent : [];
    for (const [index, source] of map.sources.entries()) {
      mapSources += 1;
      const target = relativePosix(installed, resolve(base, source));
      if (!files.has(target) && typeof embedded[index] !== 'string') {
        unresolved.push(`${file} -> ${source}`);
      }
    }
  }
  if (unresolved.length > 0) {
    problems.push(
      `${unresolved.length} source map references point at sources the tarball neither ships nor embeds, such as ${unresolved.slice(0, 3).join(', ')}`,
    );
  }

  try {
    execFileSync(
      'node',
      [join(root, 'tooling', 'bin.mjs'), 'check-references', '--dir', join(extractDir, 'package')],
      {
        stdio: 'inherit',
      },
    );
  } catch {
    problems.push('the packed tarball contains host references (see above)');
  }
  problems.push(
    ...exportTargetProblems(manifest.exports, files),
    ...entryImportProblems(
      installed,
      importableEntries(manifest.exports, manifest.name),
      manifest.name,
    ),
  );

  if (problems.length === 0) {
    console.log(
      `${pack.filename}: ${files.size} files, ${(pack.size / 1024).toFixed(0)} KiB packed, ${mapSources} source map references resolved.`,
    );
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

reportProblems(problems, { heading: 'Package problems' });
