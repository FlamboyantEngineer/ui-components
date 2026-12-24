/* oxlint-disable import/no-namespace -- reads every export of the glyph modules, which is the point */
import * as fileGlyphs from '../src/core/file-glyphs.js';
import * as controlGlyphs from '../src/core/glyphs.js';
import * as tableGlyphs from '../src/core/table-glyphs.js';
import * as textGlyphs from '../src/core/text-glyphs.js';
import * as viewGlyphs from '../src/core/view-glyphs.js';
/* oxlint-enable import/no-namespace */

/** Every export of the glyph modules: the glyphs, and the path each one draws. */
export const glyphPaths = {
  ...controlGlyphs,
  ...fileGlyphs,
  ...tableGlyphs,
  ...textGlyphs,
  ...viewGlyphs,
};

/** The path data of the built-in glyphs, by export name in alphabetical order. */
export const glyphPathEntries = Object.entries(glyphPaths)
  .flatMap(([name, value]): [string, string][] =>
    typeof value === 'string' ? [[name, value]] : [],
  )
  .sort(([left], [right]) => left.localeCompare(right));

/** The modules that hold the glyphs, by path from the repository root. */
export const glyphModulePaths = [
  'src/core/glyphs.tsx',
  'src/core/file-glyphs.tsx',
  'src/core/table-glyphs.tsx',
  'src/core/text-glyphs.tsx',
  'src/core/view-glyphs.tsx',
];
