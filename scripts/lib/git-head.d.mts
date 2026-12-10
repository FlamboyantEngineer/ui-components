/** The commit checked out in `dir`, or `null` unless `dir` is the top of its own Git work tree. */
export function readGitHead(dir: string): string | null;
/** The commit a resolved Git dependency names after `#`, or `null`. */
export function readResolvedCommit(resolved: string | undefined): string | null;
/** Writes `gitHead` into `dir`'s package.json, from Git or else from `resolved`; returns it or `null`. */
export function stampGitHead(dir: string, resolved?: string): string | null;
/** Takes `gitHead` back out of `dir`'s package.json. */
export function removeGitHead(dir: string): void;
