// The files a document carries: those its catalog lists (the embedded files name tree) and those
// pinned to its pages as file attachment annotations, read through the injected engine.

import { File3dModelGlyph, FileImageGlyph, FilePdfGlyph } from '../../core/file-glyphs.js';
import { DocumentGlyph, type GlyphComponent } from '../../core/glyphs.js';
import { readOwn } from '../../utils/read-own.js';

/**
 * What an attached file is, from its name's extension: a PDF, a picture, a 3D model or any other
 * file.
 */
export type PdfAttachmentKind = 'pdf' | 'image' | 'model' | 'file';

/** One file attached to the document. */
export interface PdfAttachment {
  /** The engine's id of the file, unique in the document. */
  id: string;
  /** The file name shown, without the folders of its path. */
  name: string;
  /** The description the document gives the file; empty when it gives none. */
  description: string;
  /** The page a file attachment annotation pins it to, zero-based; `null` for a catalog file. */
  pageIndex: number | null;
  /** The page rectangle of the pin, `[left, bottom, right, top]` in user space; `null` for none. */
  rect: readonly number[] | null;
  kind: PdfAttachmentKind;
  /** The file's media type, from its extension; `application/octet-stream` when unknown. */
  mediaType: string;
}

/** The engine's description of an attached file, from the catalog or a file attachment annotation. */
export interface PdfAttachmentRecord {
  filename: string;
  description?: string | undefined;
  /** The file's bytes when the engine already holds them. */
  content?: Uint8Array | null | undefined;
}

/** The engine's number for file attachment annotations (`AnnotationType.FILEATTACHMENT`). */
export const fileAttachmentAnnotationType = 17;

const extensionTypes = {
  pdf: ['pdf', 'application/pdf'],
  png: ['image', 'image/png'],
  jpg: ['image', 'image/jpeg'],
  jpeg: ['image', 'image/jpeg'],
  gif: ['image', 'image/gif'],
  webp: ['image', 'image/webp'],
  avif: ['image', 'image/avif'],
  step: ['model', 'model/step'],
  stp: ['model', 'model/step'],
  p21: ['model', 'model/step'],
  stepz: ['model', 'model/step+zip'],
  stpz: ['model', 'model/step+zip'],
  stpa: ['model', 'model/step+zip'],
  iges: ['model', 'model/iges'],
  igs: ['model', 'model/iges'],
  stl: ['model', 'model/stl'],
  glb: ['model', 'model/gltf-binary'],
  gltf: ['model', 'model/gltf+json'],
} satisfies Readonly<Record<string, readonly [PdfAttachmentKind, string]>>;

/** What a file is, as its name tells. */
export interface PdfAttachmentType {
  kind: PdfAttachmentKind;
  mediaType: string;
}

/**
 * The kind and media type of a file from its name's extension, in any case. A STEP model compressed
 * with gzip (`part.stp.gz`) stays a model, of type `application/gzip`; other gzip files are files.
 */
export function classifyAttachment(name: string): PdfAttachmentType {
  const [, inner = '', last = ''] = /(?:\.([a-z0-9]+))?\.([a-z0-9]+)$/i.exec(name) ?? [];
  const isGzip = last.toLowerCase() === 'gz';
  const found = readOwn(extensionTypes, (isGzip ? inner : last).toLowerCase());
  if (!found || (isGzip && !found[1].startsWith('model/step'))) {
    return { kind: 'file', mediaType: 'application/octet-stream' };
  }
  const [kind, mediaType] = found;
  return { kind, mediaType: isGzip ? 'application/gzip' : mediaType };
}

const kindGlyphs: Readonly<Record<PdfAttachmentKind, GlyphComponent>> = {
  pdf: FilePdfGlyph,
  image: FileImageGlyph,
  model: File3dModelGlyph,
  file: DocumentGlyph,
};

/** The glyph a kind of attachment shows. */
export function getAttachmentKindGlyph(kind: PdfAttachmentKind): GlyphComponent {
  return kindGlyphs[kind];
}

function toAttachment(
  id: string,
  record: PdfAttachmentRecord,
  pin: { pageIndex: number; rect: readonly number[] } | null,
): PdfAttachment {
  const name = record.filename || id;
  return {
    id,
    name,
    description: record.description ?? '',
    pageIndex: pin?.pageIndex ?? null,
    rect: pin?.rect ?? null,
    ...classifyAttachment(name),
  };
}

/** A file attachment annotation, as far as the viewer reads it. */
interface PinnedFile {
  fileId: string;
  file: PdfAttachmentRecord;
  pageIndex: number;
  rect: number[];
}

/** Whether an annotation the engine reports is a file attachment the viewer can open. */
// oxlint-disable-next-line quality/no-object-parameters -- the boundary: the engine reports annotations as bare objects, which this guard parses
export function isPinnedFile(annotation: object): annotation is PinnedFile {
  return (
    'annotationType' in annotation &&
    annotation.annotationType === fileAttachmentAnnotationType &&
    'fileId' in annotation &&
    typeof annotation.fileId === 'string' &&
    'pageIndex' in annotation &&
    typeof annotation.pageIndex === 'number' &&
    'rect' in annotation &&
    Array.isArray(annotation.rect) &&
    annotation.rect.every((entry) => typeof entry === 'number') &&
    'file' in annotation &&
    typeof annotation.file === 'object' &&
    annotation.file !== null &&
    'filename' in annotation.file &&
    typeof annotation.file.filename === 'string'
  );
}

/**
 * The document's attached files: the catalog's, in its order, then those pinned to pages, in page
 * order. A file pinned more than once (one file specification) shows once, at its first pin.
 */
export function listAttachments(
  catalog: ReadonlyMap<string, PdfAttachmentRecord> | null,
  pins: readonly object[],
): PdfAttachment[] {
  const pinned = pins.filter(isPinnedFile).sort((a, b) => a.pageIndex - b.pageIndex);
  const firstPins = new Map<string, PinnedFile>();
  for (const pin of pinned) if (!firstPins.has(pin.fileId)) firstPins.set(pin.fileId, pin);
  const listed = [...(catalog ?? new Map<string, PdfAttachmentRecord>())].map(([id, record]) =>
    toAttachment(id, record, firstPins.get(id) ?? null),
  );
  const listedIds = new Set(listed.map((attachment) => attachment.id));
  const onPages = [...firstPins.values()].flatMap((pin) =>
    listedIds.has(pin.fileId) ? [] : [toAttachment(pin.fileId, pin.file, pin)],
  );
  return [...listed, ...onPages];
}
