// This repository's settings for the shared checks in tooling/ (specs/TOOLING.md).

import { checkComponentStructure } from './scripts/structure-rules.mjs';

export default {
  specs: { prefix: 'UIC', hookPrefix: 'ui' },
  structure: {
    names: ['src', 'tooling'],
    // S8: only a cycle that spans two component directories breaks the rule.
    cyclesAcross: 'src/components',
    rules: checkComponentStructure,
  },
  references: {
    // Upstream PDF vocabulary overlaps the denylist, so only exact dependency copies are accepted.
    verbatim: {
      'labs/build/vendor/pdf.min.mjs': 'pdfjs-dist/build/pdf.min.mjs',
      'labs/build/vendor/pdf.worker.min.mjs': 'pdfjs-dist/build/pdf.worker.min.mjs',
    },
  },
  // The `Mutation freshness` check (specs/TOOLING.md, UIC-TOOLING-2.6): the workflow file, the
  // name of its StrykerJS job, and the files whose content is the mutation policy (the script that
  // runs StrykerJS pins its version).
  mutation: {
    workflow: 'mutation.yml',
    job: 'Mutation run',
    policyFiles: [
      'stryker.config.mjs',
      'vitest.mutation.config.ts',
      'vitest.config.ts',
      'scripts/test-mutation.mjs',
    ],
  },
};
