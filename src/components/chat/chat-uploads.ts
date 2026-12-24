// The files the composer holds for the next message, uploaded through the host's `upload`.

import { type AttachmentData, resolveAttachmentStatus } from '../attachment/attachment-model.js';
import {
  type ChatEngineContext,
  type ChatUploadResult,
  patchState,
} from './chat-controller-state.js';

/** Merges `patch` into the composer's attachment `id`, when it still holds it. */
function patchAttachment(engine: ChatEngineContext, id: string, patch: Partial<AttachmentData>) {
  const { attachments } = engine.store.get();
  patchState(engine, {
    attachments: attachments.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
  });
}

function startUpload(engine: ChatEngineContext, id: string, file: File) {
  const { upload } = engine.getConfig();
  if (!upload) return;
  const controller = new AbortController();
  engine.uploads.set(id, { file, controller });
  let isSettled = false;
  const isCurrent = () =>
    !isSettled && engine.uploads.get(id)?.controller === controller && !controller.signal.aborted;
  // A throw before `upload` returns its promise fails this file as a rejection would, and leaves
  // the rest of the batch to start.
  new Promise<ChatUploadResult>((resolve) => {
    resolve(
      upload(file, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (isCurrent()) patchAttachment(engine, id, { progress });
        },
      }),
    );
  }).then(
    (data) => {
      if (!isCurrent()) return;
      isSettled = true;
      engine.uploads.delete(id);
      patchAttachment(engine, id, {
        ...data,
        // The host's own thumbnail replaces the local one; without it the local one stays.
        thumbnailUrl: data.thumbnailUrl ?? engine.previews.get(id),
        id,
        status: 'complete',
        progress: undefined,
        error: undefined,
      });
      if (data.thumbnailUrl) revokePreview(engine, id);
    },
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- a promise's rejection reason can be any value; it is read into a message here.
    (error: unknown) => {
      if (!isCurrent()) return;
      isSettled = true;
      const message = error instanceof Error && error.message ? error.message : undefined;
      patchAttachment(engine, id, { status: 'error', error: message });
    },
  );
}

/**
 * An object URL that shows an image file at once, while it uploads, or `undefined` for another
 * file or where the page makes none.
 */
function previewOf(engine: ChatEngineContext, id: string, file: File): string | undefined {
  if (!file.type.startsWith('image/')) return undefined;
  let url: string;
  try {
    url = URL.createObjectURL(file);
  } catch {
    // Without object URLs (a test page or a locked-down frame) the file shows its progress alone.
    return undefined;
  }
  engine.previews.set(id, url);
  return url;
}

function revokePreview(engine: ChatEngineContext, id: string) {
  const url = engine.previews.get(id);
  if (url === undefined) return;
  engine.previews.delete(id);
  URL.revokeObjectURL(url);
}

/** Adds the files to the composer, uploading, and uploads each one. */
export function attachFiles(engine: ChatEngineContext, files: readonly File[]) {
  const added = files.map((file) => {
    const id = engine.createId();
    return {
      file,
      attachment: {
        id,
        name: file.name,
        mediaType: file.type,
        size: file.size,
        thumbnailUrl: previewOf(engine, id, file),
        status: 'uploading',
        progress: 0,
      } satisfies AttachmentData,
    };
  });
  const { attachments, conversation } = engine.store.get();
  const batch = [...attachments, ...added.map((entry) => entry.attachment)];
  patchState(engine, { attachments: batch });
  for (const { file, attachment } of added) {
    // The host can reset or remove another file synchronously while starting an upload.
    const current = engine.store.get();
    if (current.conversation !== conversation) break;
    if (current.attachments === batch || current.attachments.includes(attachment)) {
      startUpload(engine, attachment.id, file);
    }
  }
}

/** Removes the attachment `id` from the composer, aborting its upload. */
export function removeAttachment(engine: ChatEngineContext, id: string) {
  engine.uploads.get(id)?.controller.abort();
  engine.uploads.delete(id);
  revokePreview(engine, id);
  const { attachments } = engine.store.get();
  patchState(engine, { attachments: attachments.filter((entry) => entry.id !== id) });
}

/** Uploads the failed attachment `id` again. */
export function retryAttachment(engine: ChatEngineContext, id: string) {
  const entry = engine.uploads.get(id);
  const attachment = engine.store.get().attachments.find((item) => item.id === id);
  if (!entry || attachment?.status !== 'error') return;
  patchAttachment(engine, id, { status: 'uploading', progress: 0, error: undefined });
  startUpload(engine, id, entry.file);
}

/** Match the status the attachment displays, including ready files with no explicit status. */
export function isUploadedFile(file: AttachmentData) {
  return resolveAttachmentStatus(file) === 'complete';
}

/** Whether the composer holds an uploaded file the next message can carry. */
export function hasUploadedFiles(engine: ChatEngineContext): boolean {
  return engine.store.get().attachments.some(isUploadedFile);
}

/** Files on a queued or sent message no longer show upload feedback. */
export function toUploadedFile({
  status: _status,
  progress: _progress,
  error: _error,
  ...file
}: AttachmentData): AttachmentData {
  return file;
}

/** A queued edit takes only the uploads it saved. A new message takes every completed upload. */
export function takeUploadedFiles(
  engine: ChatEngineContext,
  ids?: ReadonlySet<string>,
): AttachmentData[] {
  const { attachments } = engine.store.get();
  const takes = (entry: AttachmentData) => isUploadedFile(entry) && (!ids || ids.has(entry.id));
  const taken = attachments.filter(takes);
  if (!taken.length) return [];
  // A sent or queued message keeps showing its files' local thumbnails.
  for (const file of taken) engine.previews.delete(file.id);
  patchState(engine, { attachments: attachments.filter((entry) => !takes(entry)) });
  return taken.map(toUploadedFile);
}

/** A hidden Activity retains the composer, so the files must remain available to Retry. */
export function interruptUploads(engine: ChatEngineContext) {
  for (const { controller } of engine.uploads.values()) controller.abort();
  const { attachments } = engine.store.get();
  if (!attachments.some((entry) => entry.status === 'uploading')) return;
  patchState(engine, {
    attachments: attachments.map((entry) => {
      if (entry.status !== 'uploading') return entry;
      return { ...entry, status: 'error', progress: undefined };
    }),
  });
}

/** Aborts every upload still running and forgets them, so no late result reaches the composer. */
export function abortUploads(engine: ChatEngineContext) {
  for (const { controller } of engine.uploads.values()) controller.abort();
  engine.uploads.clear();
  for (const id of engine.previews.keys()) revokePreview(engine, id);
}
