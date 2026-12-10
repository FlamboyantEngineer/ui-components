// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { readGitHead, removeGitHead, stampGitHead } from '../scripts/lib/git-head.mjs';

const fixtures: string[] = [];

afterEach(() => {
  for (const fixture of fixtures.splice(0)) rmSync(fixture, { recursive: true, force: true });
});

const manifest = `${JSON.stringify({ name: 'fixture', version: '0.1.0', private: true }, null, 2)}\n`;

function createFixture(withGit: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'ui-git-head-test-'));
  fixtures.push(dir);
  writeFileSync(join(dir, 'package.json'), manifest);
  if (!withGit) return dir;
  const git = (args: string[]) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  git(['init', '-q']);
  git(['add', '.']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'x']);
  return dir;
}

it('UIC-LABS-1.13 stamps the prepared commit as gitHead and packing takes it back out', () => {
  const dir = createFixture(true);
  const head = readGitHead(dir);
  expect(head).toMatch(/^[0-9a-f]{40}$/);
  expect(stampGitHead(dir)).toBe(head);
  expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))).toMatchObject({
    name: 'fixture',
    gitHead: head,
  });
  removeGitHead(dir);
  expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe(manifest);
});

it('UIC-LABS-1.13 stamps nothing outside a Git work tree', () => {
  const dir = createFixture(false);
  expect(stampGitHead(dir)).toBeNull();
  expect(readFileSync(join(dir, 'package.json'), 'utf8')).toBe(manifest);
});
