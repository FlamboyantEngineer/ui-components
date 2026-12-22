// Path data of the file-type glyphs, kept apart from `glyph-paths.ts` to hold each module to a
// readable size. Each path is its own export, so a bundle keeps only the glyphs it uses.

import { documentPath } from './glyph-paths.js';

/** PDF is Heroicons' document holding the letters PDF. */
export const documentPdfPath = `${documentPath}M6.25 18.5v-6h1.1a1.5 1.5 0 0 1 0 3H6.25M11.05 12.5h.25a2.25 3 0 0 1 0 6h-.25ZM15.75 18.5v-6h2M15.75 15.25h1.6`;

/** Data files are the document holding a code mark, a slash between two angle brackets. */
export const documentDataPath = `${documentPath}M9.75 12.75 7.5 15.5l2.25 2.75M14.25 12.75l2.25 2.75-2.25 2.75M12.75 12.25l-1.5 6.5`;
/** Gerber files are the document holding their stack of plotted layers. */
export const documentGerberPath = `${documentPath}M12 11l3.75 1.85L12 14.7l-3.75-1.85ZM8.25 15l3.75 1.85L15.75 15M8.25 17.25l3.75 1.85 3.75-1.85`;
/** A 3D model is the document holding an isometric cube. */
export const document3dModelPath = `${documentPath}M12 11.75l3.25 1.85v3.75L12 19.2l-3.25-1.85V13.6ZM8.75 13.6 12 15.45l3.25-1.85M12 15.45v3.75`;

// Drawn for this library in the Heroicons outline style: a rounded badge holding the type's
// emblem. Markdown is an M beside a down arrow. The circuit board, schematic and their libraries
// are drawn in color (`file-glyph-strokes.ts`).
const badge =
  'M3.75 4h16.5a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H3.75a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 3.75 4Z';
export const fileBadgeSpreadsheetPath = `${badge}M6.7 7.55h10.6v8.9H6.7ZM6.7 12h10.6M10.25 7.55v8.9M13.8 7.55v8.9`;
export const fileBadgeImagePath = `${badge}M5.25 16.75 10 11.25l3 3.5 2-2 3.75 4M17 8.75a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z`;
export const fileBadgeMarkdownPath = `${badge}M6 15.5v-7l2.75 3.5 2.75-3.5v7M16 8.5v7M13.75 13.25 16 15.5l2.25-2.25`;
