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
  mutate: ['src/components/relation-matrix/matrix-navigation.ts', '!**/*.test.*', '!**/*.d.ts'],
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
