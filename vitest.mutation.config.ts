// The unit tests StrykerJS runs against each mutant (stryker.config.mjs): the repository's Vitest
// setup, environment and pool, limited to the tests of the mutated modules.
import { defineConfig } from 'vitest/config';
import base from './vitest.config.js';

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['src/components/relation-matrix/matrix-navigation.test.ts'],
  },
});
