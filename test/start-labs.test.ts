// @vitest-environment node
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createFontBundle, FONT_STYLESHEET, fontBundleProblems } from '../scripts/lib/fonts.mjs';
import { extractTarGz } from '../tooling/lib/tar.mjs';

const fixtures: string[] = [];

afterEach(() => {
  for (const fixture of fixtures.splice(0)) rmSync(fixture, { recursive: true, force: true });
});

/**
 * A checkout holding the start and serve scripts, with each file written at the given time in
 * seconds, so the scripts judge it by those times.
 */
function checkout(files: Record<string, number>) {
  const fixture = mkdtempSync(join(tmpdir(), 'ui-lab-start-'));
  fixtures.push(fixture);
  mkdirSync(join(fixture, 'scripts', 'lib'), { recursive: true });
  mkdirSync(join(fixture, 'bin'));
  mkdirSync(join(fixture, 'tooling', 'lib'), { recursive: true });
  // The scripts date from before every file, so the lab library among them is no newer than a build.
  const scripts = [
    'scripts/start-labs.mjs',
    'tooling/lib/npm.mjs',
    'tooling/lib/script.mjs',
    'scripts/lib/root.mjs',
    'scripts/lib/labs.mjs',
    'scripts/lib/react-aria-locales.mjs',
    'scripts/lib/reference-stylesheet.mjs',
    'scripts/lib/fonts.mjs',
    'bin/serve-labs.mjs',
    'bin/lab-server.mjs',
  ];
  for (const script of scripts) {
    copyFileSync(join(process.cwd(), script), join(fixture, script));
    utimesSync(join(fixture, script), 1, 1);
  }
  for (const [path, seconds] of Object.entries(files)) {
    mkdirSync(dirname(join(fixture, path)), { recursive: true });
    writeFileSync(join(fixture, path), path);
    utimesSync(join(fixture, path), seconds, seconds);
    utimesSync(dirname(join(fixture, path)), seconds, seconds);
  }
  return fixture;
}

function checkoutWithBuild() {
  const fixture = checkout(upToDate);
  const paths = Object.keys(upToDate)
    .filter((path) => path.startsWith('labs/build/'))
    .map((path) => path.slice('labs/build/'.length));
  writeFileSync(join(fixture, 'labs/build/outputs.txt'), `${paths.join('\n')}\n`);
  return fixture;
}

function dryRun(fixture: string) {
  const result = spawnSync(
    process.execPath,
    [join(fixture, 'scripts/start-labs.mjs'), '--dry-run'],
    { encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.trim().split('\n');
}

const upToDate = {
  'package-lock.json': 100,
  'node_modules/.package-lock.json': 200,
  'src/button.ts': 100,
  'labs/src/button.lab.tsx': 100,
  'labs/build/index.js': 300,
  'labs/build/boot.js': 300,
  'labs/build/button.js': 300,
  'labs/build/reference.css': 300,
  'labs/build/shadcn.css': 300,
  'labs/build/fonts.css': 300,
};

function checkoutBuildSources() {
  const fixture = checkout({});
  copyFileSync(
    join(process.cwd(), 'scripts/build-labs.mjs'),
    join(fixture, 'scripts/build-labs.mjs'),
  );
  symlinkSync(
    join(process.cwd(), 'node_modules'),
    join(fixture, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  for (const [file, content] of Object.entries({
    'labs/reference.css': '@import "./reference/base.css";',
    'labs/reference/base.css': ':root { color: black }',
    'labs/shadcn.css': '@import "./shadcn/bridge.css";',
    'labs/shadcn/bridge.css': ':root { color: white }',
    'labs/src/chrome/boot.ts': `document.title = 'Labs';`,
    'labs/src/index.entry.ts': `import './shared.css'; document.title = 'Labs';`,
    'labs/src/button.lab.tsx': `import './shared.css'; document.title = 'Button';`,
    'labs/src/shared.css': ':root { padding: 0 }',
    'src/core/locales/en.json': '{}',
    'labs/samples/seasonal-report.pdf': 'Sample document',
    'labs/samples/seasonal-report-locked.pdf': 'Sample locked document',
    'labs/samples/landscape.svg': '<svg/>',
  })) {
    mkdirSync(dirname(join(fixture, file)), { recursive: true });
    writeFileSync(join(fixture, file), content);
  }
  return fixture;
}

function buildLabs(fixture: string, ...options: string[]) {
  const built = spawnSync(process.execPath, [join(fixture, 'scripts/build-labs.mjs'), ...options], {
    cwd: fixture,
    encoding: 'utf8',
  });
  expect(built.status, built.stderr).toBe(0);
}

describe('lab start', () => {
  it('UIC-LABS-1.3 installs and builds a fresh checkout', () => {
    expect(dryRun(checkout({ 'package-lock.json': 100, 'src/button.ts': 100 }))).toEqual([
      'npm ci: the dependencies are not installed',
      'npm run build:labs: the dependencies were installed',
    ]);
  });

  it('UIC-LABS-1.3 does nothing while the install and the build are current', () => {
    expect(dryRun(checkoutWithBuild())).toEqual(['The labs are up to date.']);
  });

  it.each(['outputs.txt', 'boot.js', 'button.js', 'reference.css', 'shadcn.css', 'fonts.css'])(
    'UIC-LABS-1.3 rebuilds a partial build that is missing %s',
    (file) => {
      const fixture = checkoutWithBuild();
      rmSync(join(fixture, 'labs/build', file));
      expect(dryRun(fixture)).toEqual(['npm run build:labs: the labs are not built']);
    },
  );

  it('UIC-LABS-1.2 UIC-LABS-1.3 packs an empty shared chunk and rejects missing build outputs', () => {
    const fixture = checkoutBuildSources();
    for (const script of [
      'scripts/pack-labs.mjs',
      'tooling/bin.mjs',
      'tooling/check-references.mjs',
      'tooling/config.mjs',
      'tooling/lib/tar.mjs',
      'tooling/reference-denylist.json',
    ])
      copyFileSync(join(process.cwd(), script), join(fixture, script));
    writeFileSync(join(fixture, 'labs/index.html'), '<title>Labs</title>');
    writeFileSync(join(fixture, 'labs/button.html'), '<title>Button</title>');
    writeFileSync(join(fixture, 'package.json'), JSON.stringify({ version: '0.0.0' }));
    writeFileSync(
      join(fixture, 'tooling.config.mjs'),
      `export default { references: { verbatim: ${JSON.stringify({
        'labs/build/vendor/pdf.min.mjs': 'pdfjs-dist/build/pdf.min.mjs',
        'labs/build/vendor/pdf.worker.min.mjs': 'pdfjs-dist/build/pdf.worker.min.mjs',
      })} } };`,
    );
    buildLabs(fixture);
    expect(dryRun(fixture)).toEqual(['The labs are up to date.']);

    const outdir = join(fixture, 'labs/build');
    const [chunk] = readdirSync(join(outdir, 'chunks'));
    if (!chunk) throw new Error('The fixture produced no shared chunk');
    expect(statSync(join(outdir, 'chunks', chunk)).size).toBe(0);

    const pack = () =>
      spawnSync(process.execPath, [join(fixture, 'scripts/pack-labs.mjs')], {
        cwd: fixture,
        encoding: 'utf8',
      });
    const packed = pack();
    expect(packed.status, packed.stderr).toBe(0);
    const extracted = join(fixture, 'extracted');
    mkdirSync(extracted);
    extractTarGz(join(fixture, 'ui-components-labs-0.0.0.tgz'), extracted);
    expect(statSync(join(extracted, 'labs/build/chunks', chunk)).size).toBe(0);

    for (const file of [`chunks/${chunk}`, 'samples/seasonal-report.pdf']) {
      const path = join(outdir, file);
      const content = readFileSync(path);
      rmSync(path);
      expect(dryRun(fixture)).toEqual(['npm run build:labs: the labs are not built']);
      const missing = pack();
      expect(missing.status).toBe(1);
      expect(missing.stderr).toContain(`Missing labs/build/${file}; run npm run build:labs.`);
      writeFileSync(path, content);
    }
    writeFileSync(join(outdir, 'boot.js'), '');
    const emptyBoot = pack();
    expect(emptyBoot.status).toBe(1);
    expect(emptyBoot.stderr).toContain('Empty labs/build/boot.js in the archive');
  });

  it.each([
    { name: 'full development', flags: ['--dev'] },
    { name: 'reference-only', flags: ['--reference'] },
  ])('UIC-LABS-1.9 makes a $name custom build with its own font bundle', ({ flags }) => {
    const fixture = checkoutBuildSources();
    buildLabs(fixture);
    const inventory = 'labs/build/outputs.txt';
    const defaultFiles = [inventory, FONT_STYLESHEET, ...Object.keys(createFontBundle().files)];
    for (const file of defaultFiles) utimesSync(join(fixture, file), 1, 1);

    const customRoot = join(fixture, 'scratch');
    buildLabs(fixture, '--outdir', join(customRoot, 'labs/build'), ...flags);

    expect(fontBundleProblems(customRoot)).toEqual([]);
    expect(existsSync(join(customRoot, inventory))).toBe(false);
    for (const file of defaultFiles) expect(statSync(join(fixture, file)).mtimeMs).toBe(1000);
  });

  it('UIC-LABS-1.3 reinstalls and rebuilds after the lockfile changes', () => {
    expect(dryRun(checkout({ ...upToDate, 'package-lock.json': 400 }))).toEqual([
      'npm ci: package-lock.json changed since the last install',
      'npm run build:labs: the dependencies were installed',
    ]);
  });

  it('UIC-LABS-1.3 rebuilds after a source changes, is added or is removed', () => {
    expect(dryRun(checkout({ ...upToDate, 'src/button.ts': 400 }))).toEqual([
      'npm run build:labs: src changed since the last build',
    ]);
    expect(dryRun(checkout({ ...upToDate, 'labs/reference/button.css': 400 }))).toEqual([
      'npm run build:labs: labs/reference changed since the last build',
    ]);
    const removed = checkout(upToDate);
    rmSync(join(removed, 'labs/src/button.lab.tsx'));
    expect(dryRun(removed)).toEqual(['npm run build:labs: labs/src changed since the last build']);
  });

  it('UIC-LABS-1.3 rebuilds after an install made outside the script', () => {
    expect(dryRun(checkout({ ...upToDate, 'node_modules/.package-lock.json': 400 }))).toEqual([
      'npm run build:labs: node_modules/.package-lock.json changed since the last build',
    ]);
  });

  it('UIC-LABS-1.3 rebuilds after the stylesheet build targets change', () => {
    const fixture = checkout(upToDate);
    utimesSync(join(fixture, 'scripts/lib/reference-stylesheet.mjs'), 400, 400);
    expect(dryRun(fixture)).toEqual([
      'npm run build:labs: scripts/lib/reference-stylesheet.mjs changed since the last build',
    ]);
  });

  it('UIC-LABS-1.3 rebuilds after the lab locale selection changes', () => {
    expect(dryRun(checkout({ ...upToDate, 'scripts/lib/react-aria-locales.mjs': 400 }))).toEqual([
      'npm run build:labs: scripts/lib/react-aria-locales.mjs changed since the last build',
    ]);
  });

  it('UIC-LABS-1.3 UIC-LABS-1.9 rebuilds after the shared font bundle changes', () => {
    expect(dryRun(checkout({ ...upToDate, 'scripts/lib/fonts.mjs': 400 }))).toEqual([
      'npm run build:labs: scripts/lib/fonts.mjs changed since the last build',
    ]);
  });

  it.each(['bin/lab-server.mjs', 'scripts/lib/root.mjs', 'tooling/lib/script.mjs'])(
    'UIC-LABS-1.3 rebuilds after the build dependency %s changes',
    (file) => {
      const fixture = checkoutWithBuild();
      utimesSync(join(fixture, file), 400, 400);
      expect(dryRun(fixture)).toEqual([`npm run build:labs: ${file} changed since the last build`]);
    },
  );

  it('UIC-LABS-1.3 leaves a node_modules linked from another checkout alone', () => {
    const other = checkout({ 'node_modules/.package-lock.json': 200 });
    const linked = checkoutWithBuild();
    utimesSync(join(linked, 'package-lock.json'), 400, 400);
    rmSync(join(linked, 'node_modules'), { recursive: true });
    symlinkSync(
      join(other, 'node_modules'),
      join(linked, 'node_modules'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect(dryRun(linked)).toEqual([
      'Not installing (package-lock.json changed since the last install): node_modules links elsewhere.',
      'The labs are up to date.',
    ]);
  });

  it('UIC-LABS-1.3 serves current labs with the server options', async () => {
    const fixture = checkoutWithBuild();
    writeFileSync(join(fixture, 'labs/index.html'), 'labs/index.html');
    const server = spawn(process.execPath, [
      join(fixture, 'scripts/start-labs.mjs'),
      '--port',
      '0',
    ]);
    try {
      const url = await new Promise<string>((resolve, reject) => {
        server.stdout.on('data', (chunk: Buffer) => {
          const match = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
          if (match) resolve(match);
        });
        server.once('exit', (code) => reject(new Error(`Lab server exited with ${code}`)));
      });
      const response = await fetch(`${url}index.html`);
      expect(await response.text()).toBe('labs/index.html');
    } finally {
      const stopped = new Promise<void>((resolve) => {
        server.once('exit', () => resolve());
      });
      server.kill();
      await stopped;
    }
  });
});
