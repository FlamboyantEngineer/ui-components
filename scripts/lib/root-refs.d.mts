// Types of root-refs.mjs, for the TypeScript tests.

export declare const ROOTLESS: Map<string, string>;
export declare function findMissingRootRefs(
  entries: string[],
  options?: { rootless?: Map<string, string>; checkRootless?: boolean },
): { problems: string[]; checked: number };
