// StrykerJS mutation testing (`npm run test:mutation`, specs/TOOLING.md UIC-TOOLING-2.6): it changes
// the production modules in `mutate` one small edit at a time and runs their unit tests
// (vitest.mutation.config.ts) against each change. A mutant the tests miss survives, so the score
// says how much of the module's behaviour the tests pin. Browser tests stay outside this loop.
//
// `thresholds.break` is the floor: a lower score fails the run. Changing this file or the Vitest
// file changes the mutation policy, so the next pull request runs the suite again.

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.mutation.config.ts', related: false },
  // Pure logic with its own unit tests: no React, no DOM, so a mutant fails or passes on the module's
  // behaviour alone. Components are covered by their browser and render tests instead.
  mutate: [
    'src/components/relation-matrix/matrix-navigation.ts',
    'src/utils/tree-reorder.ts',
    'src/utils/three-way-merge.ts',
    'src/utils/linear-scale.ts',
    'src/utils/time-scale.ts',
    'src/utils/band-scale.ts',
    'src/utils/compare-trees.ts',
    'src/utils/pivot.ts',
    'src/utils/csv.ts',
    'src/utils/json-codec.ts',
    'src/utils/outline-number.ts',
    'src/utils/format-bytes.ts',
    'src/utils/initials.ts',
    'src/utils/path.ts',
    'src/utils/collection-selection.ts',
    'src/core/message-format.ts',
  ],
  coverageAnalysis: 'perTest',
  concurrency: 2,
  timeoutMS: 10_000,
  thresholds: { high: 95, low: 90, break: 85 },
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always',
  ignorePatterns: [
    'dist',
    'labs/build',
    'reports',
    'coverage',
    'test-results',
    'playwright-report',
    'e2e',
  ],
};
