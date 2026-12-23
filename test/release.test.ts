// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { extractTarGz } from '../tooling/lib/tar.mjs';
import { parseManifest } from './manifest.js';

const fixtures: string[] = [];

afterEach(() => {
  for (const fixture of fixtures.splice(0)) rmSync(fixture, { recursive: true, force: true });
});

function createReleaseFixture() {
  const fixture = mkdtempSync(join(tmpdir(), 'ui-release-test-'));
  fixtures.push(fixture);
  const git = (args: string[]) =>
    execFileSync('git', args, { cwd: fixture, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  const scripts = [
    'scripts/release.mjs',
    'tooling/lib/npm.mjs',
    'tooling/lib/script.mjs',
    'scripts/lib/root.mjs',
    'scripts/lib/reference-stylesheet.mjs',
    'scripts/lib/fonts.mjs',
    'tooling/lib/tar.mjs',
  ];
  for (const script of scripts) {
    const target = join(fixture, script);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(process.cwd(), script), target);
  }
  // The package check records the directory each run checks, and fails a run on the release tree
  // when FAIL_RELEASE_CHECK is set.
  writeFileSync(
    join(fixture, 'scripts/check-fixture.mjs'),
    [
      "import { appendFileSync } from 'node:fs';",
      "const dir = process.argv.indexOf('--dir');",
      "const checked = dir === -1 ? 'checkout' : process.argv[dir + 1];",
      "appendFileSync('labs/build/checks.log', `${checked}\\n`);",
      'if (dir !== -1 && process.env.FAIL_RELEASE_CHECK) process.exit(1);',
    ].join('\n'),
  );
  const manifest = {
    name: 'release-fixture',
    version: '0.1.0',
    files: [
      'dist',
      'labs/build/reference.css',
      'labs/build/shadcn.css',
      'labs/build/fonts.css',
      'labs/build/vendor/fonts',
    ],
    scripts: {
      prepare: 'node missing-prepare.mjs',
      ...Object.fromEntries(
        ['build:package', 'build:labs', 'pack:labs'].map((name) => [name, 'node -e "0"']),
      ),
      'check:package': 'node scripts/check-fixture.mjs',
    },
  };
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(fixture, 'package.json'), manifestText);
  writeFileSync(join(fixture, '.gitignore'), 'dist/\nlabs/build/\n');
  git(['init', '--initial-branch=main']);
  git(['config', 'core.autocrlf', 'false']);
  git(['config', 'user.name', 'Library tests']);
  git(['config', 'user.email', 'library@example.test']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['config', 'tag.gpgsign', 'false']);
  git(['add', '.']);
  git(['commit', '-m', 'Create release fixture']);
  git(['remote', 'add', 'origin', fixture]);
  git(['fetch', 'origin', 'main']);
  mkdirSync(join(fixture, 'dist'));
  mkdirSync(join(fixture, 'labs/build'), { recursive: true });
  writeFileSync(join(fixture, 'dist/index.js'), 'export const answer = 42;\n');
  writeFileSync(join(fixture, 'labs/build/reference.css'), '.ui-button {}\n');
  writeFileSync(join(fixture, 'labs/build/shadcn.css'), '.ui-button {}\n');
  writeFileSync(join(fixture, 'labs/build/fonts.css'), '@font-face {}\n');
  mkdirSync(join(fixture, 'labs/build/vendor/fonts'), { recursive: true });
  writeFileSync(join(fixture, 'labs/build/vendor/fonts/sample.woff2'), 'font fixture');
  return { fixture, git, manifestText };
}

// This runs the release CLI, several npm processes and real archive packing on both platforms.
it('UIC-LABS-1.4 packs the tagged manifest and build output while preserving the checkout', () => {
  const { fixture, git, manifestText } = createReleaseFixture();
  execFileSync(process.execPath, [join(fixture, 'scripts/release.mjs')], {
    cwd: fixture,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const extracted = join(fixture, 'extracted');
  extractTarGz(join(fixture, 'release-fixture-0.1.0.tgz'), extracted);
  const packedManifest = readFileSync(join(extracted, 'package/package.json'), 'utf8');
  expect(packedManifest).toBe(git(['show', 'v0.1.0:package.json']));
  expect(parseManifest(packedManifest).scripts).not.toHaveProperty('prepare');
  expect(readFileSync(join(extracted, 'package/dist/index.js'), 'utf8')).toBe(
    git(['show', 'v0.1.0:dist/index.js']),
  );
  for (const asset of ['labs/build/fonts.css', 'labs/build/vendor/fonts/sample.woff2']) {
    expect(readFileSync(join(extracted, 'package', asset), 'utf8')).toBe(
      git(['show', `v0.1.0:${asset}`]),
    );
  }
  expect(readFileSync(join(fixture, 'package.json'), 'utf8')).toBe(manifestText);
  expect(git(['branch', '--show-current']).trim()).toBe('main');
  // The package check ran on the checkout, then on the release tree it tagged.
  const checks = readFileSync(join(fixture, 'labs/build/checks.log'), 'utf8').trim().split('\n');
  expect(checks).toHaveLength(2);
  expect(checks[0]).toBe('checkout');
  expect(checks[1]).toMatch(/ui-release-.*package$/);
}, 30_000);

it('UIC-LABS-1.4 refuses to release with untracked files, which the build would compile', () => {
  const { fixture, git } = createReleaseFixture();
  mkdirSync(join(fixture, 'src'));
  writeFileSync(join(fixture, 'src/extra.ts'), 'export const unreviewed = true;\n');
  let message = '';
  try {
    execFileSync(process.execPath, [join(fixture, 'scripts/release.mjs')], {
      cwd: fixture,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (error) {
    message =
      typeof error === 'object' && error !== null && 'stderr' in error ? String(error.stderr) : '';
  }
  expect(message).toContain('src/extra.ts');
  expect(git(['tag', '--list', 'v0.1.0']).trim()).toBe('');
  expect(git(['status', '--porcelain', '--untracked-files=all']).trim()).toBe('?? src/extra.ts');
});

// As above, each of these runs a whole release of npm and git processes.
it('UIC-LABS-1.4 leaves the version untagged when the release tree fails the package check', () => {
  const { fixture, git } = createReleaseFixture();
  expect(() =>
    execFileSync(process.execPath, [join(fixture, 'scripts/release.mjs')], {
      cwd: fixture,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, FAIL_RELEASE_CHECK: '1' },
    }),
  ).toThrow('npm run check:package');
  expect(git(['tag', '--list', 'v0.1.0']).trim()).toBe('');
}, 30_000);

it('UIC-LABS-1.4 leaves the version untagged when packing fails', () => {
  const { fixture, git } = createReleaseFixture();
  mkdirSync(join(fixture, 'release-fixture-0.1.0.tgz'));
  expect(() =>
    execFileSync(process.execPath, [join(fixture, 'scripts/release.mjs')], {
      cwd: fixture,
      stdio: ['pipe', 'pipe', 'pipe'],
    }),
  ).toThrow('EISDIR');
  expect(git(['tag', '--list', 'v0.1.0']).trim()).toBe('');
}, 30_000);
