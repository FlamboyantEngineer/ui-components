// Types of package-exports.mjs, for the TypeScript tests.

/** A `package.json` export: a path, or a path per condition. */
export type ExportValue = string | { readonly [condition: string]: ExportValue };

export declare function exportTargetProblems(
  exportMap: Readonly<Record<string, ExportValue>>,
  files: ReadonlySet<string>,
): string[];
export declare function importableEntries(
  exportMap: Readonly<Record<string, ExportValue>>,
  packageName: string,
): string[];
