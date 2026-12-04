// Oxlint for hand-written source, tests and scripts (specs/TOOLING.md, UIC-TOOLING-3.3), beside
// ESLint, which keeps every rule it already had. `npm run lint:oxlint` runs it against
// oxlint-baseline.json.

import { createOxlintConfig, REACT_HOOKS_RULES } from './tooling/oxlint.mjs';

export default createOxlintConfig({
  unitTests: ['src/**/*.test.{ts,tsx}', 'test/**/*.{ts,tsx}', 'labs/src/**/*.test.{ts,tsx}'],
  browserTests: ['e2e/**/*.ts'],
  nodeFiles: ['scripts/**', 'bin/**', 'tooling/**', 'eslint-rules/**', '*.config.*'],
  eslintOwned: REACT_HOOKS_RULES,
  ignorePatterns: ['labs/build/**'],
});
