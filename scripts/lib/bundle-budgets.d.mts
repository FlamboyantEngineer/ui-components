// Types of bundle-budgets.mjs, for the TypeScript tests.

/** Raw and gzipped bytes. */
export interface BundleSizes {
  raw: number;
  gzip: number;
}

/** The reviewed budgets: one allowance and each consumer's baseline. */
export interface BundleBudgets {
  allowance: { relative: number; absolute: number };
  consumers: Record<string, BundleSizes>;
}

/** A module of a bundle and its size before minifying. */
export interface BundledModule {
  name: string;
  size: number;
}

export declare function measureCode(code: string): BundleSizes;
export declare function moduleOwner(name: string): string;
export declare function attributeModules(
  modules: Iterable<BundledModule>,
): { owner: string; size: number }[];
export declare function forbiddenModules(
  modules: readonly { name: string }[],
  patterns: readonly string[],
): string[];
export declare function allowedGrowth(
  baseline: number,
  allowance: BundleBudgets['allowance'],
): number;
export declare function compareBudgets(
  measured: Record<string, BundleSizes>,
  budgets: BundleBudgets,
): { problems: string[]; notes: string[] };
export declare function updatedBudgets(
  measured: Record<string, BundleSizes>,
  budgets: BundleBudgets,
): BundleBudgets;
