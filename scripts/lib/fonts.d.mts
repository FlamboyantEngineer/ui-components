/** The reference stylesheet's path in the built labs. */
export const FONT_STYLESHEET: string;
/** The directory the built labs serve the font files from. */
export const FONT_DIRECTORY: string;

/** The reference font stylesheet and the files it needs, keyed by built path. */
export interface FontBundle {
  css: string;
  /** Built path to the upstream file it copies. */
  files: Record<string, string>;
}

export function createFontBundle(): FontBundle;
/** What differs between `directory` and a fresh bundle; empty when the build matches. */
export function fontBundleProblems(directory: string): string[];
