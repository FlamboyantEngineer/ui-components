// Anti-slop rules written for these repositories, beside the vendored upstream ones in ../anti-slop/
// (specs/TOOLING.md, UIC-TOOLING-3.3).

import { eslintCompatPlugin } from '@oxlint/plugins';

import { noNamespaceSpyReplacementRule } from './rules/no-namespace-spy-replacement.js';

export default eslintCompatPlugin({
  meta: { name: 'anti-slop-local' },
  rules: {
    'no-namespace-spy-replacement': noNamespaceSpyReplacementRule,
  },
});
