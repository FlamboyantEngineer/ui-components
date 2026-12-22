// Putting images into a comment draft: files start uploading and stand in the text as pending
// images, images the host already stores go in with their source (UIC-COMMENT-COMPOSER-3.2).

import type { EditorView } from 'prosemirror-view';
import { warnInDevelopment } from '../../../utils/warn-in-development.js';
import {
  type PillAttributes,
  readPillAttributes,
} from '../../message-composer/rich/composer-schema.js';
import { readStoredImage, startImageUpload } from '../comment-image-uploads.js';
import {
  type CommentImageData,
  type CommentImages,
  isImageSource,
  readCommentImage,
  serializeCommentImage,
  toPendingImageSource,
} from '../comment-images.js';
import type { CommentImageInsert } from '../comment-mentions.js';

/** Whether a file is of a type `accept` lists: media types, `type/*` families or extensions. */
function acceptsFile(file: File, accept: string): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return accept
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => {
      if (entry === '') return false;
      if (entry.startsWith('.')) return name.endsWith(entry);
      if (entry.endsWith('/*')) return type.startsWith(entry.slice(0, -1));
      return type === entry;
    });
}

/** The files among `files` an upload takes, and those it refuses by type or size. */
export function sortImageFiles(images: CommentImages, files: readonly File[]) {
  const taken: File[] = [];
  const refused: File[] = [];
  for (const file of files) {
    const fits = images.maxBytes === undefined || file.size <= images.maxBytes;
    if (acceptsFile(file, images.accept) && fits) taken.push(file);
    else refused.push(file);
  }
  return { taken, refused };
}

/** An image's pill: its token is its raw text, with its source as id and alt text as label. */
export function toImagePill(image: CommentImageData): PillAttributes {
  return {
    kind: 'image',
    id: image.source,
    label: image.alt,
    text: serializeCommentImage(image),
  };
}

/**
 * The pills for the images to insert, starting the uploads of the files among them. A stored image
 * whose source no token can hold is left out.
 */
export function toPills(
  images: CommentImages,
  inserts: readonly CommentImageInsert[],
): PillAttributes[] {
  return inserts.flatMap((insert) => {
    if ('file' in insert) {
      const source = toPendingImageSource(startImageUpload(images, insert.file));
      return [toImagePill({ source, alt: '' })];
    }
    if (isImageSource(insert.source))
      return [toImagePill({ source: insert.source, alt: insert.alt ?? '' })];
    warnInDevelopment(
      'A chosen comment image was left out: its source is blank, holds a space or is longer than 2048 characters.',
    );
    return [];
  });
}

/**
 * Writes the uploads the host stored over their pending images in the editor. The change stays out
 * of the undo history, whose earlier steps map through it, so Undo works on as if the image had
 * its stored source from the start.
 */
export function settleShownImages(view: EditorView): void {
  const { tr, doc } = view.state;
  doc.descendants((node, pos) => {
    if (node.type.name !== 'image') return;
    const image = readCommentImage(readPillAttributes(node).text ?? '', 0);
    const stored = image && readStoredImage(image);
    if (stored) tr.setNodeMarkup(pos, undefined, toImagePill(stored));
  });
  if (tr.docChanged) view.dispatch(tr.setMeta('addToHistory', false));
}
