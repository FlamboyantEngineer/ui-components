import { FileAudioGlyph, FileImageGlyph } from '../core/drawn-glyphs.js';
import { DocumentGlyph, FilmGlyph, type GlyphComponent } from '../core/glyphs.js';
// The glyph that stands for a file of a given MIME type.

const families: ReadonlyArray<[prefix: string, glyph: GlyphComponent]> = [
  ['image/', FileImageGlyph],
  ['video/', FilmGlyph],
  ['audio/', FileAudioGlyph],
];

/** `file-image`, `film` or `file-audio` for a file of that MIME family, else `document`. */
export function getFileGlyph(type: string | undefined): GlyphComponent {
  const lower = type?.toLowerCase() ?? '';
  return families.find(([prefix]) => lower.startsWith(prefix))?.[1] ?? DocumentGlyph;
}
