// Types of eslint.mjs, for the TypeScript tests.

import type { Linter } from 'eslint';

/** The options of the shared configuration; eslint.mjs documents each. */
export interface BaseConfigOptions {
  name: string;
  tsconfigRootDir?: string;
  typedFiles: string[];
  sourceFiles: string[];
  nodeFiles: string[];
  defaultExportLoaders?: string[];
  ignores?: string[];
  components?: boolean;
  typeAware?: boolean;
}

export declare const ENUM_SYNTAX: { selector: string; message: string };
export declare function createBaseConfig(options: BaseConfigOptions): Linter.Config[];
