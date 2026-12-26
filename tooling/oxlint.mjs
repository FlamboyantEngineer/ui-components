// The Oxlint configuration every repository shares (specs/TOOLING.md, UIC-TOOLING-3.3): the
// Cloudflare preset, the two vendored anti-slop rules it lacks and one of this repository's own,
// assertion, focus and waiting checks for unit and browser tests, and no rule that ESLint already owns. A repository's oxlint.config.mjs exports
// it, with its own file scopes:
//
//   import { createOxlintConfig } from '@flamboyantengineer/ui-components/tooling/oxlint';
//   export default createOxlintConfig({ unitTests: ['src/**/*.test.ts'], browserTests: ['e2e/**'] });
//
// `npm run lint:oxlint` runs it through `ui-components-tooling lint-oxlint`, which holds existing
// findings in oxlint-baseline.json and fails on any new one.

import cloudflare from '@cloudflare/oxlint-config';

/**
 * Rules the shared ESLint configuration (tooling/eslint.mjs: `@eslint/js` and `typescript-eslint`
 * recommended, the TypeScript rules TS2 to TS11 and the import rules) enables. ESLint stays their one
 * owner, so Oxlint turns its copies off and a finding is never reported twice.
 */
export const ESLINT_OWNED_RULES = [
  'constructor-super',
  'for-direction',
  'getter-return',
  'no-array-constructor',
  'no-async-promise-executor',
  'no-case-declarations',
  'no-class-assign',
  'no-compare-neg-zero',
  'no-cond-assign',
  'no-const-assign',
  'no-constant-binary-expression',
  'no-constant-condition',
  'no-control-regex',
  'no-debugger',
  'no-delete-var',
  'no-dupe-class-members',
  'no-dupe-else-if',
  'no-dupe-keys',
  'no-duplicate-case',
  'no-empty',
  'no-empty-character-class',
  'no-empty-pattern',
  'no-empty-static-block',
  'no-ex-assign',
  'no-extra-boolean-cast',
  'no-fallthrough',
  'no-func-assign',
  'no-global-assign',
  'no-import-assign',
  'no-invalid-regexp',
  'no-irregular-whitespace',
  'no-loss-of-precision',
  'no-misleading-character-class',
  'no-new-native-nonconstructor',
  'no-nonoctal-decimal-escape',
  'no-obj-calls',
  'no-prototype-builtins',
  'no-redeclare',
  'no-regex-spaces',
  'no-self-assign',
  'no-setter-return',
  'no-shadow-restricted-names',
  'no-sparse-arrays',
  'no-this-before-super',
  'no-undef',
  'no-unexpected-multiline',
  'no-unreachable',
  'no-unsafe-finally',
  'no-unsafe-negation',
  'no-unsafe-optional-chaining',
  'no-unused-expressions',
  'no-unused-labels',
  'no-unused-private-class-members',
  'no-unused-vars',
  'no-useless-assignment',
  'no-useless-backreference',
  'no-useless-catch',
  'no-useless-escape',
  'no-var',
  'no-with',
  'prefer-const',
  'prefer-promise-reject-errors',
  'prefer-rest-params',
  'prefer-spread',
  'preserve-caught-error',
  'require-yield',
  'use-isnan',
  'valid-typeof',
  'typescript/ban-ts-comment',
  'typescript/consistent-type-imports',
  'typescript/no-duplicate-enum-values',
  'typescript/no-empty-object-type',
  'typescript/no-explicit-any',
  'typescript/no-extra-non-null-assertion',
  'typescript/no-floating-promises',
  '@typescript-eslint/no-floating-promises',
  'typescript/no-import-type-side-effects',
  'typescript/no-misused-new',
  'typescript/no-misused-promises',
  '@typescript-eslint/no-misused-promises',
  'typescript/no-non-null-asserted-optional-chain',
  'typescript/no-non-null-assertion',
  'typescript/no-require-imports',
  'typescript/no-unnecessary-type-constraint',
  'typescript/no-unsafe-declaration-merging',
  'typescript/no-unsafe-function-type',
  'typescript/no-wrapper-object-types',
  'typescript/only-throw-error',
  'typescript/prefer-as-const',
  'typescript/prefer-namespace-keyword',
  'typescript/switch-exhaustiveness-check',
  'typescript/triple-slash-reference',
];

/**
 * The React Compiler and hooks rules, which a repository that enables `eslint-plugin-react-hooks`
 * passes as `eslintOwned` so that plugin stays their owner.
 */
export const REACT_HOOKS_RULES = [
  'react/error-boundaries',
  'react/exhaustive-deps',
  'react/globals',
  'react/immutability',
  'react/incompatible-library',
  'react/preserve-manual-memoization',
  'react/purity',
  'react/refs',
  'react/rules-of-hooks',
  'react/set-state-in-effect',
  'react/set-state-in-render',
  'react/static-components',
  'react/unsupported-syntax',
  'react/use-memo',
];

/**
 * The type-aware TypeScript rules of the shared ESLint configuration (TS8 to TS10), by their Oxlint
 * names and with the options ESLint gives them. A repository that passes `typeAware: false` to
 * `createBaseConfig` runs them here instead, through `typeAwareFiles`, so ESLint reads no types.
 */
export const TYPE_AWARE_RULES = {
  'typescript/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],
  'typescript/no-floating-promises': 'error',
  'typescript/no-misused-promises': 'error',
  'typescript/only-throw-error': 'error',
  'typescript/prefer-promise-reject-errors': [
    'error',
    { allowThrowingAny: true, allowThrowingUnknown: true },
  ],
};

/**
 * Preset rules these repositories leave off, each for a stated reason (specs/TOOLING.md).
 * - `curly`, `typescript/array-type`: formatting taste the code base settled the other way (bodies
 *   without braces, `T[]`), not evidence about behaviour.
 * - `import/consistent-type-specifier-style`: contradicts S4, which marks type-only names inline;
 *   ESLint's `consistent-type-imports` owns type imports.
 * - `@nkzw/no-instanceof`: ESLint's restricted syntax owns `instanceof` (cross-window nodes), and
 *   `error instanceof Error` is how a caught value is narrowed.
 */
const OMITTED_RULES = [
  'curly',
  'typescript/array-type',
  'import/consistent-type-specifier-style',
  '@nkzw/no-instanceof',
];

/**
 * Calls that count as a test's assertion: `expect` and its members, and helpers named `expect…` or
 * `assert…` (`expectAccessible`, `lab.expectAccessible`), which must assert in turn.
 */
const VITEST_ASSERTIONS = ['expect', 'expect.*', 'expect*', '*.expect*', 'assert*', '*.assert*'];
const PLAYWRIGHT_ASSERTIONS = {
  assertFunctionNames: ['expect'],
  assertFunctionPatterns: ['^expect', '^assert'],
};

const OFF = (rules) => Object.fromEntries(rules.map((rule) => [rule, 'off']));

const VITEST_RULES = {
  'vitest/expect-expect': ['error', { assertFunctionNames: VITEST_ASSERTIONS }],
  // Vitest's `expect(value, message)` takes a failure message.
  'vitest/valid-expect': ['error', { maxArgs: 2 }],
  'vitest/no-focused-tests': 'error',
  'vitest/require-awaited-expect-poll': 'error',
  // A bare `toThrow()` passes for any error, a bug's `TypeError` included.
  'vitest/require-to-throw-message': 'error',
  'anti-slop/no-module-mocking': 'error',
  'anti-slop-local/no-namespace-spy-replacement': 'error',
};

const PLAYWRIGHT_RULES = {
  'playwright/expect-expect': ['error', PLAYWRIGHT_ASSERTIONS],
  'playwright/valid-expect': 'error',
  'playwright/no-focused-test': 'error',
  'playwright/missing-playwright-await': 'error',
  // A fixed sleep is either flake or wasted time: wait for the state instead. A test that proves
  // nothing happens for a while disables it with the reason.
  'playwright/no-wait-for-timeout': 'error',
  // `force` skips the actionability checks a reader's press goes through.
  'playwright/no-force-option': 'error',
  // `expect(await locator.innerText())` reads once; a locator assertion retries until it holds.
  'playwright/prefer-web-first-assertions': 'error',
};

/**
 * @typedef {object} OxlintOptions
 * @property {string[]} unitTests Vitest files, which take the Vitest assertion and focus rules.
 * @property {string[]} [browserTests] Playwright files, which take the Playwright rules instead.
 * @property {string[]} [nodeFiles] Command-line scripts, which may write to the console.
 * @property {string[]} [eslintOwned] Rules the repository's own ESLint configuration owns.
 * @property {string[]} [typeAwareFiles] The files Oxlint runs `TYPE_AWARE_RULES` in, the typed files
 *   of a repository that passes `typeAware: false` to `createBaseConfig`. Without it ESLint owns them.
 * @property {string[]} [ignorePatterns] Generated, vendored and report files beyond the defaults.
 */

/**
 * The shared Oxlint configuration.
 * @param {OxlintOptions} options
 */
export function createOxlintConfig(options) {
  const { unitTests, browserTests = [], nodeFiles = [], eslintOwned = [] } = options;
  const { typeAwareFiles = [] } = options;
  const owned = OFF([...ESLINT_OWNED_RULES, ...eslintOwned, ...OMITTED_RULES]);
  const vitestOff = Object.fromEntries(
    Object.keys(VITEST_RULES)
      .filter((rule) => rule.startsWith('vitest/'))
      .map((rule) => [rule, 'off']),
  );
  // The preset is spread rather than extended so that these overrides come after its own.
  return {
    ...cloudflare,
    ignorePatterns: [
      ...cloudflare.ignorePatterns,
      '**/dist/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'reports/**',
      '.stryker-tmp/**',
      '**/tooling/oxlint/anti-slop/**',
      ...(options.ignorePatterns ?? []),
    ],
    jsPlugins: [
      ...(cloudflare.jsPlugins ?? []),
      { name: 'anti-slop', specifier: import.meta.resolve('./oxlint/anti-slop/index.js') },
      { name: 'anti-slop-local', specifier: import.meta.resolve('./oxlint/local/index.js') },
      { name: 'playwright', specifier: import.meta.resolve('eslint-plugin-playwright') },
    ],
    options: {
      ...cloudflare.options,
      // ESLint reports its own unused directives; Oxlint would call every ESLint-only one unused.
      reportUnusedDisableDirectives: 'off',
    },
    rules: {
      ...cloudflare.rules,
      'anti-slop/no-unknown-parameters': 'error',
      // vitest/no-focused-tests and playwright/no-focused-test own focus checks.
      'no-only-tests/no-only-tests': 'off',
    },
    overrides: [
      // The preset's own overrides turn some owned rules back on, so these come after them.
      ...(cloudflare.overrides ?? []),
      { files: ['**/*'], rules: owned },
      ...(typeAwareFiles.length > 0 ? [{ files: typeAwareFiles, rules: TYPE_AWARE_RULES }] : []),
      // The preset applies its Vitest rule to every `.spec` file; browser specs are Playwright's.
      { files: ['**/*'], rules: { 'vitest/require-awaited-expect-poll': 'off' } },
      { files: unitTests, rules: VITEST_RULES },
      ...(browserTests.length > 0
        ? [{ files: browserTests, rules: { ...vitestOff, ...PLAYWRIGHT_RULES } }]
        : []),
      ...(nodeFiles.length > 0 ? [{ files: nodeFiles, rules: { 'no-console': 'off' } }] : []),
    ],
  };
}
