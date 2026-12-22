// The unit tests StrykerJS runs against each mutant (stryker.config.mjs): the repository's Vitest
// setup, environment and pool, limited to the tests of the mutated modules.
import { defineConfig } from 'vitest/config';
import base from './vitest.config.js';

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    // The unit tests of the mutated modules (stryker.config.mjs `mutate`), one beside each.
    include: [
      'src/components/relation-matrix/matrix-navigation.test.ts',
      'src/utils/tree-reorder.test.ts',
      'src/utils/three-way-merge.test.ts',
      'src/utils/linear-scale.test.ts',
      'src/utils/time-scale.test.ts',
      'src/utils/band-scale.test.ts',
      'src/utils/compare-trees.test.ts',
      'src/utils/pivot.test.ts',
      'src/utils/csv.test.ts',
      'src/utils/json-codec.test.ts',
      'src/utils/outline-number.test.ts',
      'src/utils/format-bytes.test.ts',
      'src/utils/initials.test.ts',
      'src/utils/path.test.ts',
      'src/utils/collection-selection.test.ts',
      'src/core/message-format.test.ts',
    ],
  },
});
