// Types of unexported-types.mjs, for TypeScript scripts and tests.

export declare function findUnexportedTypes(
  dir: string,
  options: { entries: string[]; only?: string[] },
): string[];
