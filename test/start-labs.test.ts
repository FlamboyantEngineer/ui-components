// @vitest-environment node
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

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

function dryRun(fixture: string) {
  const result = spawnSync(
    process.execPath,
    [join(fixture, 'scripts/start-labs.mjs'), '--dry-run'],
    { encoding: 'utf8' },
  );
  expect(result.status).toBe(0);
  return result.stdout.trim().split('\n');
}

const upToDate = {
  'package-lock.json': 100,
  'node_modules/.package-lock.json': 200,
  'src/button.ts': 100,
  'labs/src/button.lab.tsx': 100,
  'labs/build/index.js': 300,
  'labs/build/boot.js': 300,
};

describe('lab start', () => {
  it('UIC-LABS-1.3 installs and builds a fresh checkout', () => {
    expect(dryRun(checkout({ 'package-lock.json': 100, 'src/button.ts': 100 }))).toEqual([
      'npm ci: the dependencies are not installed',
      'npm run build:labs: the dependencies were installed',
    ]);
  });

  it('UIC-LABS-1.3 does nothing while the install and the build are current', () => {
    expect(dryRun(checkout(upToDate))).toEqual(['The labs are up to date.']);
  });

  it('UIC-LABS-1.3 rebuilds a partial build that is missing its page boot script', () => {
    const fixture = checkout(upToDate);
    rmSync(join(fixture, 'labs/build/boot.js'));
    expect(dryRun(fixture)).toEqual(['npm run build:labs: the labs are not built']);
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
    expect(dryRun(checkout({ ...upToDate, 'scripts/lib/reference-stylesheet.mjs': 400 }))).toEqual([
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

  it('UIC-LABS-1.3 leaves a node_modules linked from another checkout alone', () => {
    const other = checkout({ 'node_modules/.package-lock.json': 200 });
    const linked = checkout({ ...upToDate, 'package-lock.json': 400 });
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
    const fixture = checkout({ ...upToDate, 'labs/index.html': 100 });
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
