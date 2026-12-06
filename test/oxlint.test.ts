// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import cloudflare from '@cloudflare/oxlint-config';
import { ESLint, type Linter } from 'eslint';
import { afterEach, describe, expect, it } from 'vitest';
import {
  compareBaseline,
  countFindings,
  type Diagnostic,
  ruleName,
} from '../tooling/lib/oxlint-baseline.mjs';
import { ESLINT_OWNED_RULES, REACT_HOOKS_RULES } from '../tooling/oxlint.mjs';

const repository = process.cwd();
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Lints these files in a scratch repository with the shared configuration and these scopes. */
function lint(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'ui-oxlint-'));
  dirs.push(dir);
  const shared = pathToFileURL(join(repository, 'tooling', 'oxlint.mjs')).href;
  writeFileSync(
    join(dir, 'oxlint.config.mjs'),
    [
      `import { createOxlintConfig } from '${shared}';`,
      "export default createOxlintConfig({ unitTests: ['src/**/*.test.ts'], browserTests: ['e2e/**/*.ts'] });",
      '',
    ].join('\n'),
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { strict: true, module: 'NodeNext', noEmit: true } }),
  );
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const oxlint = join(repository, 'node_modules', 'oxlint', 'bin', 'oxlint');
  const result = spawnSync(
    process.execPath,
    [oxlint, '-c', 'oxlint.config.mjs', '-f', 'json', '.'],
    {
      cwd: dir,
      encoding: 'utf8',
    },
  );
  // Oxlint's JSON report; a malformed one fails the test where it is read.
  const report: { diagnostics: Diagnostic[] } = JSON.parse(
    result.stdout.slice(result.stdout.indexOf('{')),
  );
  return report.diagnostics.map(
    (diagnostic) => `${diagnostic.filename} ${String(ruleName(diagnostic.code))}`,
  );
}

const normalize = (rule: string) =>
  rule
    .replace(/^@typescript-eslint\//, 'typescript/')
    .replace(/^react-hooks\//, 'react/')
    .replace(/^eslint\//, '');

describe('shared Oxlint configuration', () => {
  it('UIC-TOOLING-3.3 rejects a chained cast, an assertion-free test, focus and module mocks', () => {
    const findings = lint({
      'src/value.ts': [
        'export interface Settings { readonly name: string }',
        'export function readSettings(value: string): Settings {',
        '  return value as unknown as Settings;',
        '}',
        '',
      ].join('\n'),
      'src/value.test.ts': [
        "import { describe, expect, it, vi } from 'vitest';",
        "import { readSettings } from './value.js';",
        "vi.mock('./value.js');",
        "describe('settings', () => {",
        "  it('reads', () => { readSettings('a'); });",
        "  it.only('keeps the name', () => { expect(readSettings('a')).toEqual({ name: 'a' }); });",
        '});',
        '',
      ].join('\n'),
      'e2e/page.spec.ts': [
        "import { expect, test } from '@playwright/test';",
        "test('opens', async ({ page }) => { await page.goto('/'); });",
        "test('shows', async ({ page }) => { await expect(page.getByRole('main')).toBeVisible(); });",
        "test.only('passes axe', async ({ lab }) => { await lab.expectAccessible(); });",
        '',
      ].join('\n'),
    });
    expect(findings).toEqual(
      expect.arrayContaining([
        'src/value.ts quality/no-chained-type-assertions',
        'src/value.test.ts vitest/expect-expect',
        'src/value.test.ts vitest/no-focused-tests',
        'src/value.test.ts anti-slop/no-module-mocking',
        'e2e/page.spec.ts playwright/expect-expect',
        'e2e/page.spec.ts playwright/no-focused-test',
      ]),
    );
    // One finding each: the assertion-free tests, not the ones that assert or use a helper.
    expect(findings.filter((finding) => finding.endsWith('expect-expect'))).toHaveLength(2);
    // Vitest's rules stay off in browser specs.
    expect(
      findings.filter((finding) => finding.startsWith('e2e/') && finding.includes('vitest/')),
    ).toEqual([]);
  });

  it('UIC-TOOLING-3.3 leaves every rule ESLint enables to ESLint', async () => {
    const eslint = new ESLint({ cwd: repository });
    const files = [
      'src/components/button/button.tsx',
      'src/components/button/button.test.tsx',
      'e2e/button.spec.ts',
      'scripts/check.mjs',
    ];
    const enabled = new Set<string>();
    for (const file of files) {
      const config: { rules: Record<string, Linter.RuleEntry> } =
        await eslint.calculateConfigForFile(file);
      for (const [rule, setting] of Object.entries(config.rules)) {
        const level = Array.isArray(setting) ? setting[0] : setting;
        if (level === 'off' || level === 0) continue;
        const name = normalize(rule);
        enabled.add(name);
        if (name.startsWith('typescript/')) enabled.add(name.slice('typescript/'.length));
      }
    }
    const preset = new Set(
      [
        ...Object.keys(cloudflare.rules ?? {}),
        ...(cloudflare.overrides ?? []).flatMap((override) => Object.keys(override.rules ?? {})),
      ].map(normalize),
    );
    const owned = new Set([...ESLINT_OWNED_RULES, ...REACT_HOOKS_RULES].map(normalize));
    const unowned = [...preset].filter((rule) => enabled.has(rule) && !owned.has(rule));
    expect(unowned).toEqual([]);
  });
});

describe('Oxlint baseline', () => {
  it('UIC-TOOLING-2.5 fails a new finding and a stale entry, and prunes without raising', () => {
    const counts = countFindings([
      { filename: 'src/a.ts', code: 'unicorn(prefer-at)', message: '' },
      { filename: 'src/a.ts', code: 'unicorn(prefer-at)', message: '' },
      { filename: 'src/b.ts', code: 'eslint(eqeqeq)', message: '' },
    ]);
    expect(counts).toEqual({ 'src/a.ts': { 'unicorn/prefer-at': 2 }, 'src/b.ts': { eqeqeq: 1 } });
    const { added, stale, pruned } = compareBaseline(counts, {
      'src/a.ts': { 'unicorn/prefer-at': 1 },
      'src/b.ts': { eqeqeq: 3 },
      'src/gone.ts': { curly: 1 },
    });
    expect(added).toEqual([{ file: 'src/a.ts', rule: 'unicorn/prefer-at', allowed: 1, found: 2 }]);
    expect(stale.map(({ file }) => file)).toEqual(['src/b.ts', 'src/gone.ts']);
    expect(pruned).toEqual({ 'src/a.ts': { 'unicorn/prefer-at': 1 }, 'src/b.ts': { eqeqeq: 1 } });
  });
});
