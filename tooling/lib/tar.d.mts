// Types of tar.mjs, for the TypeScript tests.

export declare function createTarGz(archive: string, cwd: string, entries: readonly string[]): void;
export declare function extractTarGz(archive: string, dir: string): void;
