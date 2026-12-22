import { describe, expect, it } from 'vitest';
import { FileAudioGlyph, FileImageGlyph } from '../core/drawn-glyphs.js';
import { DocumentGlyph, FilmGlyph } from '../core/glyphs.js';
import { getFileGlyph } from './file-glyph.js';

describe('getFileGlyph', () => {
  it('UIC-FILE-UPLOAD-3.7 picks the glyph of a MIME family, else the document glyph', () => {
    expect(getFileGlyph('image/png')).toBe(FileImageGlyph);
    expect(getFileGlyph('Video/MP4')).toBe(FilmGlyph);
    expect(getFileGlyph('audio/ogg')).toBe(FileAudioGlyph);
    expect(getFileGlyph('application/pdf')).toBe(DocumentGlyph);
    expect(getFileGlyph('')).toBe(DocumentGlyph);
    expect(getFileGlyph(undefined)).toBe(DocumentGlyph);
  });
});
