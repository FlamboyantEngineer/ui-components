// Types of script.mjs, for the TypeScript tests.

import type path from 'node:path';

export declare const root: string;
export declare function walk(dir: string, options?: { directories?: boolean }): string[];
export declare function relativePosix(from: string, to: string, paths?: typeof path): string;
export declare function option<T extends string | undefined = undefined>(
  name: string,
  fallback?: T,
  args?: string[],
): string | T;
export declare function flag(name: string, args?: string[]): boolean;
export declare function reportProblems(
  problems: string[],
  report: { heading: string; hint?: string; success?: string },
): void;
