// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import cloudflare from '@cloudflare/oxlint-config';
import { ESLint, Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import directives from '../tooling/lib/eslint-directives.mjs';
import {
  compareBaseline,
  countDisables,
  countFindings,
  type Diagnostic,
  ruleName,
  unusedDirective,
} from '../tooling/lib/oxlint-baseline.mjs';
import { ESLINT_OWNED_RULES } from '../tooling/oxlint.mjs';
import { scratchDir } from './scratch.js';

const repository = process.cwd();
const shared = pathToFileURL(join(repository, 'tooling', 'oxlint.mjs')).href;
const SHARED_CONFIG = [
  `import { createOxlintConfig } from '${shared}';`,
  "export default createOxlintConfig({ unitTests: ['src/**/*.test.ts'], browserTests: ['e2e/**/*.ts'] });",
  '',
].join('\n');

/**
 * Lints these files in a scratch repository with an Oxlint configuration: by default the shared
 * one with these scopes.
 */
function lint(files: Record<string, string>, config = SHARED_CONFIG) {
  const dir = scratchDir('ui-oxlint', {
    'oxlint.config.mjs': config,
    'tsconfig.json': JSON.stringify({
      compilerOptions: { strict: true, module: 'NodeNext', noEmit: true },
    }),
    ...files,
  });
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
  rule.replace(/^@typescript-eslint\//, 'typescript/').replace(/^eslint\//, '');

/** A component that sets state synchronously in an effect, which `react/set-state-in-effect` rejects. */
const SETS_STATE_IN_EFFECT = [
  "import { useEffect, useState } from 'react';",
  'export function Counter() {',
  '  const [count, setCount] = useState(0);',
  '  useEffect(() => {',
  '    setCount(1);',
  '  }, []);',
  '  return count;',
  '}',
  '',
].join('\n');

const setStateInEffect = (findings: string[]) =>
  findings.filter((finding) => finding.endsWith(' react/set-state-in-effect'));

/** One finding for each type-aware rule of TYPE_AWARE_RULES (TS8 to TS10). */
const BREAKS_TYPE_AWARE_RULES = [
  "type Mode = 'a' | 'b';",
  'declare function load(): Promise<number>;',
  'export function run(mode: Mode): void {',
  "  switch (mode) { case 'a': break; }",
  '  load();',
  '  if (load()) return;',
  "  void new Promise((_resolve, reject) => { reject('text'); });",
  "  throw 'text';",
  '}',
  '',
].join('\n');

const TYPE_AWARE_FINDINGS = [
  'typescript/no-floating-promises',
  'typescript/no-misused-promises',
  'typescript/only-throw-error',
  'typescript/prefer-promise-reject-errors',
  'typescript/switch-exhaustiveness-check',
];

const typeAware = (findings: string[]) =>
  findings.filter((finding) => TYPE_AWARE_FINDINGS.some((rule) => finding.endsWith(` ${rule}`)));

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

  it('UIC-TOOLING-3.3 rejects module mocking through a spy on a namespace, and only that spy', () => {
    const findings = lint({
      'src/clock.ts': 'export function now(): number { return 1; }\n',
      'src/clock.test.ts': [
        "import { expect, it, vi } from 'vitest';",
        "import * as clock from './clock.js';",
        "it('replaces in a chain', () => { vi.spyOn(clock, 'now').mockReturnValue(2); expect(clock.now()).toBe(2); });",
        "it('replaces later', () => { const spy = vi.spyOn(clock, 'now'); spy.mockImplementation(() => 3); expect(clock.now()).toBe(3); });",
        "it('watches', () => { const spy = vi.spyOn(clock, 'now'); clock.now(); expect(spy).toHaveBeenCalledOnce(); spy.mockRestore(); });",
        "it('replaces a global', () => { vi.spyOn(Math, 'random').mockReturnValue(0); expect(Math.random()).toBe(0); });",
        '',
      ].join('\n'),
    });
    expect(
      findings.filter((finding) =>
        finding.endsWith('anti-slop-local/no-namespace-spy-replacement'),
      ),
    ).toHaveLength(2);
  });

  it('UIC-TOOLING-3.3 rejects sleeps, forced presses, one-shot reads and errors thrown without a message', () => {
    const findings = lint({
      'src/value.test.ts': [
        "import { expect, it } from 'vitest';",
        "it('throws', () => { expect(() => JSON.parse('{')).toThrow(); });",
        "it('names the error', () => { expect(() => JSON.parse('{')).toThrow('JSON'); });",
        '',
      ].join('\n'),
      'e2e/page.spec.ts': [
        "import { expect, test } from '@playwright/test';",
        "test('waits', async ({ page }) => {",
        '  await page.waitForTimeout(500);',
        "  await page.getByRole('button').click({ force: true });",
        "  expect(await page.getByRole('status').innerText()).toBe('Saved');",
        "  await expect(page.getByRole('status')).toHaveText('Saved');",
        '});',
        '',
      ].join('\n'),
    });
    expect(findings).toEqual(
      expect.arrayContaining([
        'src/value.test.ts vitest/require-to-throw-message',
        'e2e/page.spec.ts playwright/no-wait-for-timeout',
        'e2e/page.spec.ts playwright/no-force-option',
        'e2e/page.spec.ts playwright/prefer-web-first-assertions',
      ]),
    );
    expect(findings.filter((finding) => finding.endsWith('require-to-throw-message'))).toHaveLength(
      1,
    );
  });

  it('UIC-TOOLING-3.3 runs the React Compiler rules in source and tests here, and only there', () => {
    const files = {
      'src/counter.ts': SETS_STATE_IN_EFFECT,
      'scripts/counter.ts': SETS_STATE_IN_EFFECT,
    };
    const own = pathToFileURL(join(repository, 'oxlint.config.mjs')).href;
    expect(setStateInEffect(lint(files, `export { default } from '${own}';\n`))).toEqual([
      'src/counter.ts react/set-state-in-effect',
    ]);
    // A repository whose ESLint owns them, through eslint-plugin-react-hooks, gets none from Oxlint.
    const eslintOwned = [
      `import { createOxlintConfig, REACT_HOOKS_RULES } from '${shared}';`,
      "export default createOxlintConfig({ unitTests: ['src/**/*.test.ts'], eslintOwned: REACT_HOOKS_RULES });",
      '',
    ].join('\n');
    expect(setStateInEffect(lint(files, eslintOwned))).toEqual([]);
  });

  it('UIC-TOOLING-3.3 runs the type-aware rules in the typed files here, and only there', () => {
    const files = {
      'src/run.ts': BREAKS_TYPE_AWARE_RULES,
      'src/run.test.ts': BREAKS_TYPE_AWARE_RULES,
      'scripts/run.ts': BREAKS_TYPE_AWARE_RULES,
    };
    const own = pathToFileURL(join(repository, 'oxlint.config.mjs')).href;
    const findings = typeAware(lint(files, `export { default } from '${own}';\n`)).toSorted();
    // In tests too, where the preset leaves `only-throw-error` off.
    expect(findings).toEqual(
      ['src/run.test.ts', 'src/run.ts'].flatMap((file) =>
        TYPE_AWARE_FINDINGS.map((rule) => `${file} ${rule}`),
      ),
    );
    // Without `typeAwareFiles` the shared ESLint configuration owns them, so Oxlint reports none.
    expect(typeAware(lint(files))).toEqual([]);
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
    const owned = new Set(ESLINT_OWNED_RULES.map(normalize));
    const unowned = [...preset].filter((rule) => enabled.has(rule) && !owned.has(rule));
    expect(unowned).toEqual([]);
  });
});

/** An Oxlint report on one file with this message. */
const report = (message: string): Diagnostic => ({ filename: 'src/a.ts', message });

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

  it('UIC-TOOLING-2.5 fails an unused oxlint-disable comment and leaves eslint-disable ones to ESLint', () => {
    expect(
      unusedDirective(report('Unused oxlint-disable directive (no problems were reported).')),
    ).toBe('oxlint');
    expect(
      unusedDirective(
        report(
          'Unused oxlint-disable directive (no problems were reported from quality/no-reflect-get).',
        ),
      ),
    ).toBe('oxlint');
    expect(
      unusedDirective(report('Unused eslint-disable directive (no problems were reported).')),
    ).toBe('eslint');
    expect(
      unusedDirective({ ...report('Unexpected console statement.'), code: 'eslint(no-console)' }),
    ).toBeNull();
  });

  it('UIC-TOOLING-2.5 counts disable comments by rule, once per named rule', () => {
    const counts = countDisables([
      [
        '// oxlint-disable-next-line typescript/unbound-method -- a reason',
        '/* oxlint-disable import/no-namespace, typescript/unbound-method -- another */',
        "const hint = 'takes `// oxlint-disable-next-line <rule> -- <reason>`';",
        "const sample = '// oxlint-disable-next-line import/no-namespace -- in a string';",
        '// eslint-disable-next-line no-console -- ESLint owns this one',
      ].join('\n'),
    ]);
    expect([...counts]).toEqual([
      ['typescript/unbound-method', 2],
      ['import/no-namespace', 1],
    ]);
  });
});

describe('ESLint disable comments', () => {
  it('UIC-TOOLING-3.1 requires named rules and a reason on every disable comment', () => {
    const linter = new Linter();
    const messages = linter.verify(
      [
        '// eslint-disable-next-line no-console',
        "console.log('a');",
        '// eslint-disable-next-line no-console -- a script prints its report',
        "console.log('b');",
        '/* eslint-disable */',
        '/* eslint-disable no-console -- the whole block prints */',
        '/* eslint-enable no-console */',
        '',
      ].join('\n'),
      {
        plugins: { directives },
        rules: { 'directives/require-reason': 'error', 'no-console': 'error' },
      },
    );
    expect(
      messages
        .filter(({ ruleId }) => ruleId === 'directives/require-reason')
        .map(({ line, message }) => [line, message]),
    ).toEqual([
      [1, 'Say why the rule does not fit here: `eslint-disable… <rule> -- <reason>`.'],
      [1, 'Line 5: name the rules this comment disables; a comment never turns every rule off.'],
    ]);
  });
});
