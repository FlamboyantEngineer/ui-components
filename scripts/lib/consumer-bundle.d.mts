// Types of consumer-bundle.mjs, for the TypeScript tests.

import type { BundledModule } from './bundle-budgets.mjs';

/** One emitted chunk: whether it loads initially, its files, its source modules and its code. */
export interface BundledChunk {
  initial: boolean;
  files: string[];
  modules: BundledModule[];
  code: string;
}

/** A consumer's bundle: the initial code and every chunk. */
export interface ConsumerBundle {
  code: string;
  chunks: BundledChunk[];
}

export declare function installPackedConsumer(consumer: string, packageRoot?: string): string;
export declare function bundleConsumer(
  consumer: string,
  contents: string,
  options?: { externals?: Record<string, string>; name?: string },
): Promise<ConsumerBundle>;
