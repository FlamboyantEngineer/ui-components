// Types for the parts of labs.mjs that TypeScript files import.

/** The host the lab server listens on. */
export const LABS_HOST: string;
/** The port the lab server listens on; `LABS_PORT` picks another. */
export const LABS_PORT: number;
/** The names of the lab sources (`labs/src/<name>.lab.tsx`), sorted. */
export function listLabSources(): string[];
