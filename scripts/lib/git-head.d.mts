/** The commit checked out in `dir`, or `null` outside a Git work tree. */
export function readGitHead(dir: string): string | null;
/** Writes `gitHead` into `dir`'s package.json; returns the commit, or `null` when there is none. */
export function stampGitHead(dir: string): string | null;
/** Takes `gitHead` back out of `dir`'s package.json. */
export function removeGitHead(dir: string): void;
