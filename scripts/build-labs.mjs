#!/usr/bin/env node
// Bundles every labs/src/<name>.lab.tsx into labs/build/<name>.js (ESM with shared chunks).
// --reference builds the package's reference and shadcn/ui stylesheets and optional fonts, leaving
// the lab JavaScript bundles in place; `build:package` runs it.
// --outdir <dir> writes the bundles and fonts elsewhere, for a second build beside labs/build,
// such as the development build the warnings check loads.
//   node scripts/build-labs.mjs [--dev] [--watch] [--reference] [--outdir <dir>]

import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { build as runBuild, context as createContext } from 'esbuild';
import { flag, option, relativePosix } from '../tooling/lib/script.mjs';
import { createFontBundle, FONT_DIRECTORY } from './lib/fonts.mjs';
import {
  labBuildDir,
  labBuildInventory,
  labsDir,
  labSourceDir,
  listLabSources,
} from './lib/labs.mjs';
import { LAB_LOCALES, optimizeLocalesForEsbuild } from './lib/react-aria-locales.mjs';
import { BROWSER_TARGETS } from './lib/reference-stylesheet.mjs';
import { root } from './lib/root.mjs';

const outdir = resolve(root, option('outdir', labBuildDir));
const isDefaultOutdir = outdir === labBuildDir;
const dev = flag('dev');
const watch = flag('watch');
const referenceOnly = flag('reference');
const builtFiles = [];

const labNames = referenceOnly ? [] : listLabSources();
const entryPoints = {
  reference: join(labsDir, 'reference.css'),
  shadcn: join(labsDir, 'shadcn.css'),
  ...(!referenceOnly && { index: join(labSourceDir, 'index.entry.ts') }),
  ...Object.fromEntries(labNames.map((name) => [name, join(labSourceDir, `${name}.lab.tsx`)])),
};

if (!referenceOnly) {
  rmSync(outdir, { recursive: true, force: true });

  // Files the labs load at runtime, shipped with the bundles so the static labs work offline:
  // the PDF engine and its worker with their license, the Geist fonts the reference stylesheet
  // names with their license, and the sample documents and image.
  const resolvePackage = createRequire(import.meta.url).resolve;
  const staticFiles = {
    'vendor/pdf.min.mjs': resolvePackage('pdfjs-dist/build/pdf.min.mjs'),
    'vendor/pdf.worker.min.mjs': resolvePackage('pdfjs-dist/build/pdf.worker.min.mjs'),
    'vendor/LICENSE': resolvePackage('pdfjs-dist/LICENSE'),
    'samples/seasonal-report.pdf': join(labsDir, 'samples', 'seasonal-report.pdf'),
    'samples/seasonal-report-locked.pdf': join(labsDir, 'samples', 'seasonal-report-locked.pdf'),
    'samples/landscape.svg': join(labsDir, 'samples', 'landscape.svg'),
  };
  for (const [target, source] of Object.entries(staticFiles)) {
    mkdirSync(dirname(join(outdir, target)), { recursive: true });
    copyFileSync(source, join(outdir, target));
    builtFiles.push(join(outdir, target));
  }
}

// Each font sheet uses URLs relative to its own output directory.
const fonts = createFontBundle();
const fontOutdir = join(outdir, relative(labBuildDir, join(root, FONT_DIRECTORY)));
rmSync(fontOutdir, { recursive: true, force: true });
for (const [target, source] of Object.entries(fonts.files)) {
  const destination = join(fontOutdir, relative(FONT_DIRECTORY, target));
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  builtFiles.push(destination);
}
mkdirSync(outdir, { recursive: true });
writeFileSync(join(outdir, 'fonts.css'), fonts.css);
builtFiles.push(join(outdir, 'fonts.css'));

/** @type {import('esbuild').BuildOptions} */
const options = {
  absWorkingDir: root,
  entryPoints,
  outdir,
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  // The JavaScript level and the browser floor, which also lowers or prefixes the stylesheet's CSS.
  target: ['es2022', ...BROWSER_TARGETS],
  jsx: 'automatic',
  minify: !dev,
  sourcemap: dev ? 'linked' : false,
  // An underscore keeps the hash joined to the name, so no word-bounded reference-check entry can
  // begin inside a hash by accident.
  chunkNames: 'chunks/[name]_[hash]',
  loader: { '.pdf': 'file', '.mjs': 'js' },
  assetNames: 'assets/[name]_[hash]',
  define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
  legalComments: 'none',
  logLevel: 'info',
  // React Aria's own strings for the languages the labs show only, as a host's build keeps its own.
  plugins: [optimizeLocalesForEsbuild(LAB_LOCALES)],
};

// The settings every page applies from its head before the body is parsed: a classic script, since
// the head cannot wait for a module, so the first paint already has the stylesheet and theme.
/** @type {import('esbuild').BuildOptions} */
const bootOptions = {
  ...options,
  entryPoints: { boot: join(labSourceDir, 'chrome', 'boot.ts') },
  splitting: false,
  format: 'iife',
};

const builds = referenceOnly ? [options] : [options, bootOptions];

if (isDefaultOutdir && !referenceOnly) {
  // The two builds finish independently, including in watch mode. Record a complete set only
  // once both have succeeded. Metafiles list the current chunks, even when older ones remain.
  /** @type {Map<import('esbuild').BuildOptions, string[]>} */
  const outputsByBuild = new Map();
  for (const build of builds) {
    build.metafile = true;
    build.plugins = [
      ...(build.plugins ?? []),
      {
        name: 'lab-build-inventory',
        setup(pluginBuild) {
          pluginBuild.onEnd(({ errors, metafile }) => {
            if (errors.length > 0 || !metafile) {
              outputsByBuild.delete(build);
              rmSync(labBuildInventory, { force: true });
              return;
            }
            outputsByBuild.set(
              build,
              Object.keys(metafile.outputs).map((path) => resolve(root, path)),
            );
            if (outputsByBuild.size === builds.length) {
              const paths = [...builtFiles, ...[...outputsByBuild.values()].flat()];
              const inventory = paths.map((path) => relativePosix(outdir, path)).sort();
              writeFileSync(labBuildInventory, `${inventory.join('\n')}\n`);
            }
          });
        },
      },
    ];
  }
}

if (watch) {
  const contexts = await Promise.all(builds.map((build) => createContext(build)));
  await Promise.all(contexts.map((context) => context.watch()));
  console.log(`Watching ${labNames.length} labs.`);
} else {
  await Promise.all(builds.map((build) => runBuild(build)));
  console.log(
    referenceOnly
      ? 'Built labs/build/reference.css, shadcn.css and fonts.css.'
      : `Built ${labNames.length} labs into ${outdir}.`,
  );
}
