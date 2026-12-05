import type { GlyphComponent, GlyphName } from '../../src/core/index.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as core from '../../src/core/index.js';
import { namesOf } from './chrome/index.js';

const isGlyph = (value: unknown): value is Required<GlyphComponent> =>
  typeof value === 'function' && 'glyphName' in value;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the core barrel exports one glyph component per glyph name; the glyph tests check that set
export const glyphCatalog = Object.fromEntries(
  Object.values(core as Record<string, unknown>).flatMap((value) =>
    isGlyph(value) ? [[value.glyphName, value]] : [],
  ),
) as Record<GlyphName, GlyphComponent>;
export const glyphNames = namesOf(glyphCatalog);
