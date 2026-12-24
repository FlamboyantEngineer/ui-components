// Reads the stylesheets of labs/ for the checks, parsed by PostCSS.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

/** Every stylesheet in `dir`, by name, with its text and its parsed tree. */
export function readStylesheets(dir) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.css'))
    .sort()
    .map((file) => {
      const css = readFileSync(join(dir, file), 'utf8');
      return { file, css, tree: postcss.parse(css, { from: file }) };
    });
}

/** A color written out rather than read from a token. */
export const colorLiteral =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(?:white|black|red|green|blue|gray|grey|yellow|orange|purple|pink)\b/i;
