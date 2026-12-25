// Types of imports.mjs, for TypeScript scripts and tests.
import type ts from 'typescript';

export declare function parseModule(path: string): ts.SourceFile;
export declare function isReExportOnly(source: ts.SourceFile): boolean;
export declare function moduleImports(
  source: ts.SourceFile,
): { specifier: string; typeOnly: boolean }[];
export declare function resolveRelative(from: string, specifier: string): string | undefined;
export declare function findCycles(graph: Map<string, string[]>): string[][];
