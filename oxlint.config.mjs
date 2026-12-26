// Oxlint for hand-written source, tests and scripts (specs/TOOLING.md, UIC-TOOLING-3.3), beside
// ESLint, which keeps every rule it already had. `npm run lint:oxlint` runs it against
// oxlint-baseline.json.

import { createOxlintConfig, REACT_HOOKS_RULES } from './tooling/oxlint.mjs';

// Oxlint owns the React Compiler's rules here, in place of eslint-plugin-react-hooks (C7): its
// `recommended-latest` set by their Oxlint names, all at error in source, labs and tests and off
// everywhere else. That set's `config` and `gating` rules check compiler settings, which have no
// Oxlint counterpart. The shared configuration leaves these rules as the preset sets them.
const REACT_COMPILER_RULES = [...REACT_HOOKS_RULES, 'react/void-use-memo'];
const REACT_COMPILER_FILES = ['src/**/*.{ts,tsx}', 'labs/src/**/*.{ts,tsx}', 'test/**/*.{ts,tsx}'];
const set = (level) => Object.fromEntries(REACT_COMPILER_RULES.map((rule) => [rule, level]));

const shared = createOxlintConfig({
  unitTests: ['src/**/*.test.{ts,tsx}', 'test/**/*.{ts,tsx}', 'labs/src/**/*.test.{ts,tsx}'],
  browserTests: ['e2e/**/*.ts'],
  nodeFiles: ['scripts/**', 'bin/**', 'tooling/**', 'eslint-rules/**', '*.config.*'],
  ignorePatterns: ['labs/build/**'],
});

export default {
  ...shared,
  overrides: [
    ...shared.overrides,
    { files: ['**/*'], rules: set('off') },
    { files: REACT_COMPILER_FILES, rules: set('error') },
  ],
};
