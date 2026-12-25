import { describe, expect, it } from 'vitest';
import {
  ArchiveBoxGlyph,
  FileAudioGlyph,
  FileDocumentGlyph,
  FileImageGlyph,
  FilePdfGlyph,
} from '../../core/file-glyphs.js';
import { DocumentGlyph } from '../../core/glyphs.js';
import {
  getAttachmentGlyph,
  listAttachmentImages,
  getAttachmentKind,
  getImageSize,
  resolveAttachmentStatus,
  toAttachmentUrl,
} from './attachment-model.js';

describe('attachment model', () => {
  it('UIC-ATTACHMENT-1.1 classifies the MIME type independently of its parameters', () => {
    expect(getAttachmentKind('Application/JSON ; charset=utf-8', 'notes')).toBe('text');
    expect(getAttachmentKind('application/octet-stream; name="map.pdf"', 'map.pdf')).toBe('pdf');
  });

  it('UIC-ATTACHMENT-1.1 reads the kind from the media type', () => {
    expect(getAttachmentKind('image/png', 'a')).toBe('image');
    expect(getAttachmentKind('Application/PDF', 'a')).toBe('pdf');
    expect(getAttachmentKind('application/zip', 'a')).toBe('archive');
    expect(getAttachmentKind('application/x-7z-compressed', 'a')).toBe('archive');
    expect(getAttachmentKind('text/markdown', 'a')).toBe('text');
    expect(getAttachmentKind('application/json', 'a')).toBe('text');
    expect(getAttachmentKind('video/mp4', 'a.png')).toBe('file');
  });

  it('UIC-ATTACHMENT-1.1 reads a prototype-named extension as a plain file', () => {
    for (const name of ['notes.constructor', 'notes.CONSTRUCTOR', 'notes.valueof', 'a.__proto__']) {
      expect(getAttachmentKind('', name)).toBe('file');
      expect(getAttachmentKind('application/octet-stream', name)).toBe('file');
    }
  });

  it('UIC-ATTACHMENT-1.1 reads the kind from the extension when the type says nothing', () => {
    expect(getAttachmentKind('', 'Notes.MD')).toBe('text');
    expect(getAttachmentKind('application/octet-stream', 'backup.tar')).toBe('archive');
    expect(getAttachmentKind('', 'scan.pdf')).toBe('pdf');
    expect(getAttachmentKind('', 'photo.jpeg')).toBe('image');
    expect(getAttachmentKind('', 'README')).toBe('file');
  });

  it('UIC-ATTACHMENT-1.1 defaults the status to error with an error, else complete', () => {
    expect(resolveAttachmentStatus({})).toBe('complete');
    expect(resolveAttachmentStatus({ error: 'Too large' })).toBe('error');
    expect(resolveAttachmentStatus({ status: 'uploading', error: 'Too large' })).toBe('uploading');
  });

  it('UIC-ATTACHMENT-1.3 picks the glyph of the kind, else of the media family', () => {
    expect(getAttachmentGlyph('pdf', 'application/pdf')).toBe(FilePdfGlyph);
    expect(getAttachmentGlyph('archive', 'application/zip')).toBe(ArchiveBoxGlyph);
    expect(getAttachmentGlyph('text', 'text/plain')).toBe(FileDocumentGlyph);
    expect(getAttachmentGlyph('image', '')).toBe(FileImageGlyph);
    expect(getAttachmentGlyph('file', 'audio/ogg')).toBe(FileAudioGlyph);
    expect(getAttachmentGlyph('file', 'application/x-unknown')).toBe(DocumentGlyph);
  });

  it('UIC-ATTACHMENT-1.8 keeps relative URLs and the http, https, blob and data schemes only', () => {
    expect(toAttachmentUrl('/files/a.png')).toBe('/files/a.png');
    expect(toAttachmentUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(toAttachmentUrl('blob:https://example.com/1')).toBe('blob:https://example.com/1');
    expect(toAttachmentUrl('data:image/png;base64,AA==')).toBe('data:image/png;base64,AA==');
    expect(toAttachmentUrl('javascript:alert(1)')).toBeUndefined();
    expect(toAttachmentUrl(undefined)).toBeUndefined();
    expect(
      listAttachmentImages({
        name: 'a.png',
        mediaType: 'image/png',
        thumbnailUrl: 'javascript:alert(1)',
        url: '/a.png',
      }),
    ).toEqual(['/a.png']);
    expect(
      listAttachmentImages({ name: 'a.pdf', mediaType: 'application/pdf', url: '/a.pdf' }),
    ).toEqual([]);
  });

  it('UIC-ATTACHMENT-1.10 reads an image size only from two finite sides of at least a pixel', () => {
    expect(getImageSize({ width: 1600, height: 900 })).toEqual({ width: 1600, height: 900 });
    expect(getImageSize({ width: 799.6, height: 1.2 })).toEqual({ width: 800, height: 1 });
    expect(getImageSize({ height: 900 })).toBeUndefined();
    expect(getImageSize({ width: 1600, height: 0 })).toBeUndefined();
    expect(getImageSize({ width: 0.4, height: 2 })).toBeUndefined();
    expect(getImageSize({ width: -1, height: 2 })).toBeUndefined();
    expect(getImageSize({ width: Number.POSITIVE_INFINITY, height: 2 })).toBeUndefined();
    expect(getImageSize({ width: Number.NaN, height: 2 })).toBeUndefined();
  });
});
