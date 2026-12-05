// Types of react-aria-locales.mjs, for the TypeScript tests.

import type { Plugin } from 'esbuild';

export declare const LIBRARY_LOCALES: string[];
export declare const LAB_LOCALES: string[];
export declare function optimizeLocalesForEsbuild(locales: readonly string[]): Plugin;
