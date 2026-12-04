// Types of oxlint.mjs, for TypeScript callers and tests.

import type { OxlintConfig } from 'oxlint';

export declare const ESLINT_OWNED_RULES: readonly string[];
export declare const REACT_HOOKS_RULES: readonly string[];

export interface OxlintOptions {
  unitTests: string[];
  browserTests?: string[];
  nodeFiles?: string[];
  eslintOwned?: readonly string[];
  ignorePatterns?: string[];
}

export declare function createOxlintConfig(options: OxlintOptions): OxlintConfig;
