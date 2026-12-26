// Types of oxlint.mjs, for TypeScript callers and tests.

import type { OxlintConfig } from 'oxlint';

export declare const ESLINT_OWNED_RULES: readonly string[];
export declare const REACT_HOOKS_RULES: readonly string[];
export declare const TYPE_AWARE_RULES: OxlintConfig['rules'];

export interface OxlintOptions {
  unitTests: string[];
  browserTests?: string[];
  nodeFiles?: string[];
  eslintOwned?: readonly string[];
  typeAwareFiles?: string[];
  ignorePatterns?: string[];
}

export declare function createOxlintConfig(options: OxlintOptions): OxlintConfig;
