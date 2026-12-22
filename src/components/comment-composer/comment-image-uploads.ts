// The image uploads a page has started for its comment drafts: each pasted, dropped or chosen
// file stands in the draft as a pending source until the host stores it (UIC-COMMENT-COMPOSER-3.3).
// The uploads outlive the composer that started them, so a draft drawn again, such as a reply box
// that scrolled away and back, picks its uploads up where they are.

import { warnInDevelopment } from '../../utils/warn-in-development.js';
import {
  type CommentImages,
  type CommentImageUpload,
  holdsPendingImage,
  isImageSource,
  isPendingImageSource,
  parseCommentImages,
  readPendingImageId,
  serializeCommentImage,
} from './comment-images.js';

/** Where one upload is: on its way with its progress, stored with the host's answer, or failed. */
type ImageUploadState =
  | { status: 'uploading'; progress: number | undefined }
  | { status: 'stored'; result: CommentImageUpload }
  | { status: 'failed' };

interface Upload {
  file: File;
  /** The file's own address on the page, which shows it until the host's address loads. */
  preview: string | null;
  state: ImageUploadState;
  controller: AbortController;
  listeners: Set<() => void>;
  images: CommentImages;
}

const uploads = new Map<string, Upload>();
/** The composers that hear of every upload moving on, to write stored ones into their drafts. */
const watchers = new Set<() => void>();
let counter = 0;

/** Calls `listener` whenever any upload moves on; returns the unsubscribe. */
export function subscribeImageUploads(listener: () => void): () => void {
  watchers.add(listener);
  return () => watchers.delete(listener);
}

function notify(upload: Upload) {
  for (const listener of upload.listeners) listener();
  for (const watcher of watchers) watcher();
}

function previewOf(file: File): string | null {
  try {
    return URL.createObjectURL(file);
  } catch {
    // Without object URLs (a test page or a locked-down frame) the upload shows its progress alone.
    return null;
  }
}

function settle(id: string, upload: Upload, state: ImageUploadState) {
  if (uploads.get(id) !== upload || upload.controller.signal.aborted) return;
  upload.state = state;
  notify(upload);
}

/** The host's answer, refused when its source is none a token can hold. */
function readUploadAnswer(answer: CommentImageUpload): CommentImageUpload {
  if (isImageSource(answer.source)) return answer;
  warnInDevelopment(
    'A comment image upload answered with a source that is blank, holds a space or is longer than 2048 characters, so the image shows as failed.',
  );
  throw new Error('The upload answered with no usable image source.');
}

function run(id: string, upload: Upload) {
  const { signal } = upload.controller;
  let answer: Promise<CommentImageUpload>;
  try {
    answer = upload.images.upload(upload.file, {
      signal,
      onProgress: (share) => {
        if (upload.state.status !== 'uploading') return;
        settle(id, upload, {
          status: 'uploading',
          progress: Math.min(1, Math.max(0, share)),
        });
      },
    });
  } catch (error) {
    answer = Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
  answer.then(readUploadAnswer).then(
    (result) => settle(id, upload, { status: 'stored', result }),
    () => settle(id, upload, { status: 'failed' }),
  );
}

/** Starts storing a file through the host, and returns the id its pending source names. */
export function startImageUpload(images: CommentImages, file: File): string {
  counter += 1;
  const id = `${Date.now().toString(36)}-${counter}`;
  const upload: Upload = {
    file,
    preview: previewOf(file),
    state: { status: 'uploading', progress: undefined },
    controller: new AbortController(),
    listeners: new Set(),
    images,
  };
  uploads.set(id, upload);
  run(id, upload);
  return id;
}

/** The upload a pending source names, while this page knows it. */
export function readImageUpload(id: string) {
  const upload = uploads.get(id);
  return upload ? { state: upload.state, preview: upload.preview, name: upload.file.name } : null;
}

/** Calls `listener` whenever the upload moves on; returns the unsubscribe. */
export function subscribeImageUpload(id: string, listener: () => void): () => void {
  const upload = uploads.get(id);
  if (!upload) return () => undefined;
  upload.listeners.add(listener);
  return () => upload.listeners.delete(listener);
}

/** Tries a failed upload again, with a fresh signal. */
export function retryImageUpload(id: string): void {
  const upload = uploads.get(id);
  if (upload?.state.status !== 'failed') return;
  const next: Upload = {
    ...upload,
    state: { status: 'uploading', progress: undefined },
    controller: new AbortController(),
  };
  uploads.set(id, next);
  notify(next);
  run(id, next);
}

/** Stops an upload the reader removed from the draft, and lets its preview go. */
export function cancelImageUpload(id: string): void {
  const upload = uploads.get(id);
  if (!upload) return;
  upload.controller.abort();
  uploads.delete(id);
  if (upload.preview) URL.revokeObjectURL(upload.preview);
  notify(upload);
}

/** A draft with its stored uploads written in, and whether it still waits on an upload. */
export interface SettledDraft {
  text: string;
  isPending: boolean;
}

/**
 * The draft with each stored upload's pending image written with the host's source, keeping the
 * alt text and size the reader gave it (the host's alt text when the reader gave none), and
 * whether an image is still uploading or failed, which holds the draft back from submitting.
 */
export function settlePendingImages(text: string): SettledDraft {
  if (!holdsPendingImage(text)) return { text, isPending: false };
  let isPending = false;
  const settled = parseCommentImages(text)
    .map((segment) => {
      if (segment.kind !== 'image' || !isPendingImageSource(segment.source)) return segment.text;
      const upload = uploads.get(readPendingImageId(segment.source));
      if (upload?.state.status !== 'stored') {
        isPending = true;
        return segment.text;
      }
      const { result } = upload.state;
      return serializeCommentImage({
        source: result.source,
        alt: segment.alt || result.alt || '',
        size: segment.size,
      });
    })
    .join('');
  return { text: settled, isPending };
}
