// The image uploads a page has started for its comment drafts: each pasted, dropped or chosen
// file stands in the draft as a pending source until the host stores it (UIC-COMMENT-COMPOSER-3.3).
// The uploads outlive the composer that started them, so a draft drawn again, such as a reply box
// that scrolled away and back, picks its uploads up where they are.

import { toError } from '../../utils/to-error-message.js';
import { warnInDevelopment } from '../../utils/warn-in-development.js';
import {
  type CommentImageData,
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

/** What an upload that may still run needs: the file, where it goes and its cancellation. */
interface UploadJob {
  file: File;
  images: CommentImages;
  controller: AbortController;
}

interface Upload {
  /** Null once stored: the answer is all a draft still needs, so the file can go. */
  job: UploadJob | null;
  /** The file's own address on the page, which shows it until the host's address takes over. */
  preview: string | null;
  state: ImageUploadState;
  listeners: Set<() => void>;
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

function revokePreview(upload: Upload) {
  if (upload.preview) URL.revokeObjectURL(upload.preview);
  upload.preview = null;
}

function settle(id: string, job: UploadJob, state: ImageUploadState) {
  const upload = uploads.get(id);
  if (upload?.job !== job || job.controller.signal.aborted) return;
  upload.state = state;
  if (state.status === 'stored') upload.job = null;
  notify(upload);
  // Nothing draws the image, so nothing moves on to the host's address later.
  if (upload.job === null && upload.listeners.size === 0) revokePreview(upload);
}

/** The host's answer, refused when its source is none a token can hold. */
function readUploadAnswer(answer: CommentImageUpload): CommentImageUpload {
  if (isImageSource(answer.source)) return answer;
  warnInDevelopment(
    'A comment image upload answered with a source that is blank, holds a space or is longer than 2048 characters, so the image shows as failed.',
  );
  throw new Error('The upload answered with no usable image source.');
}

function run(id: string, job: UploadJob) {
  const { signal } = job.controller;
  let answer: Promise<CommentImageUpload>;
  try {
    answer = job.images.upload(job.file, {
      signal,
      onProgress: (share) => {
        if (uploads.get(id)?.state.status !== 'uploading') return;
        settle(id, job, {
          status: 'uploading',
          progress: Math.min(1, Math.max(0, share)),
        });
      },
    });
  } catch (error) {
    answer = Promise.reject(toError(error));
  }
  answer.then(readUploadAnswer).then(
    (result) => settle(id, job, { status: 'stored', result }),
    () => settle(id, job, { status: 'failed' }),
  );
}

/** Starts storing a file through the host, and returns the id its pending source names. */
export function startImageUpload(images: CommentImages, file: File): string {
  counter += 1;
  const id = `${Date.now().toString(36)}-${counter}`;
  const job: UploadJob = { file, images, controller: new AbortController() };
  uploads.set(id, {
    job,
    preview: previewOf(file),
    state: { status: 'uploading', progress: undefined },
    listeners: new Set(),
  });
  run(id, job);
  return id;
}

/** The upload a pending source names, while this page knows it. */
export function readImageUpload(id: string) {
  const upload = uploads.get(id);
  return upload ? { state: upload.state, preview: upload.preview } : null;
}

/** Calls `listener` whenever the upload moves on; returns the unsubscribe. */
export function subscribeImageUpload(id: string, listener: () => void): () => void {
  const upload = uploads.get(id);
  if (!upload) return () => undefined;
  upload.listeners.add(listener);
  return () => {
    upload.listeners.delete(listener);
    // The last image to show a stored file now shows the host's address.
    if (upload.job === null && upload.listeners.size === 0) revokePreview(upload);
  };
}

/** Tries a failed upload again, with a fresh signal. */
export function retryImageUpload(id: string): void {
  const upload = uploads.get(id);
  if (upload?.state.status !== 'failed' || !upload.job) return;
  upload.job = { ...upload.job, controller: new AbortController() };
  upload.state = { status: 'uploading', progress: undefined };
  notify(upload);
  run(id, upload.job);
}

/** Stops an upload no draft wants any more, and lets its file, preview and answer go. */
export function cancelImageUpload(id: string): void {
  const upload = uploads.get(id);
  if (!upload) return;
  upload.job?.controller.abort();
  uploads.delete(id);
  revokePreview(upload);
  notify(upload);
}

/** The ids of the uploads a draft's pending images name. */
export function listPendingImageIds(text: string): string[] {
  if (!holdsPendingImage(text)) return [];
  return parseCommentImages(text).flatMap((segment) =>
    segment.kind === 'image' && isPendingImageSource(segment.source)
      ? [readPendingImageId(segment.source)]
      : [],
  );
}

/**
 * A pending image as its stored upload has it: the host's source, with the alt text and size the
 * reader gave it, or the host's alt text when the reader gave none. Null until it is stored.
 */
export function readStoredImage({ source, alt, size }: CommentImageData): CommentImageData | null {
  const upload = isPendingImageSource(source) ? uploads.get(readPendingImageId(source)) : undefined;
  if (upload?.state.status !== 'stored') return null;
  const { result } = upload.state;
  return { source: result.source, alt: alt || result.alt || '', size };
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
      const stored = readStoredImage(segment);
      if (stored) return serializeCommentImage(stored);
      isPending = true;
      return segment.text;
    })
    .join('');
  return { text: settled, isPending };
}
