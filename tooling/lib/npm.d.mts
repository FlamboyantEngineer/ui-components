// Types of npm.mjs, for the TypeScript tests.

import type { ChildProcess, ExecFileSyncOptions, SpawnOptions } from 'node:child_process';

/** npm's description of a packed tarball (`npm pack --json`). */
export interface PackedTarball {
  filename: string;
  size: number;
  files: { path: string; size: number }[];
}

export declare function runNpm(args: readonly string[], options?: ExecFileSyncOptions): string;
export declare function startNpm(args: readonly string[], options?: SpawnOptions): ChildProcess;
export declare function packTarball(cwd: string, destination?: string): PackedTarball;
