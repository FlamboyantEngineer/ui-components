'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { downloadBlob } from '../../utils/download.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toError } from '../../utils/to-error-message.js';
import { useLatest } from '../../utils/use-latest.js';
import type { PdfAttachment } from './pdf-attachments.js';
import type { PdfTextContent, PdfViewport } from './pdf-engine.js';
import { type PdfAttachments, usePdfAttachments } from './use-pdf-attachments.js';
import type { LoadedPdf } from './use-pdf-document.js';

/** A file read from the document: its bytes and an object URL for them. */
interface ReadAttachment {
  bytes: Uint8Array;
  url: string;
}

/** Where reading one file stands. */
type AttachmentReading =
  | { status: 'reading' }
  | { status: 'read'; file: ReadAttachment }
  | { status: 'failed'; error: Error };

interface AttachmentSessionOptions {
  files: PdfAttachments;
  /** An element of the viewer, for the document focus is read from. */
  rootRef: RefObject<HTMLElement | null>;
  /** Called when reading or saving a file fails. */
  onError?: ((attachment: PdfAttachment, error: Error) => void) | undefined;
}

/** The file view's state: which file shows, the files read so far, and what opens and saves them. */
export interface AttachmentSession {
  /** The id of the file the file view shows; `null` while it is closed. */
  shownId: string | null;
  /** Where reading a file stands; `undefined` before it was asked for. */
  reading: (id: string) => AttachmentReading | undefined;
  open: (attachment: PdfAttachment) => void;
  close: () => void;
  save: (attachment: PdfAttachment) => void;
  /** Reads a file again after a failure. */
  retry: (attachment: PdfAttachment) => void;
}

function toBlob(bytes: Uint8Array, type: string): Blob {
  // A copy in an ArrayBuffer of this window: the engine's bytes may sit in a shared buffer.
  return new Blob([new Uint8Array(bytes)], { type });
}

const ignore = () => undefined;
const noReadings: ReadonlyMap<string, AttachmentReading> = new Map();

/**
 * Reads the document's files, each once at a time and kept once read, with where each reading
 * stands. A failed read is forgotten, so a retry reads again. A new document starts afresh and
 * revokes the object URLs, as unmounting does.
 */
function useAttachmentReader({ files, onError }: Omit<AttachmentSessionOptions, 'rootRef'>) {
  // The readings belong to one list of files: a new document's list starts with none.
  const [owned, setState] = useState<{
    files: PdfAttachments['attachments'];
    readings: ReadonlyMap<string, AttachmentReading>;
  }>({ files: files.attachments, readings: new Map() });
  const readings = owned.files === files.attachments ? owned.readings : noReadings;
  const latest = useLatest({ files, onError });
  const state = useRef({
    generation: 0,
    urls: [] as string[],
    pending: new Map<string, Promise<ReadAttachment>>(),
  });
  const setReading = (id: string, reading: AttachmentReading) => {
    const owner = latest.current.files.attachments;
    setState((previous) => ({
      files: owner,
      readings: new Map(previous.files === owner ? previous.readings : noReadings).set(id, reading),
    }));
  };
  const { attachments } = files;
  useEffect(() => {
    const current = state.current;
    current.generation += 1;
    current.pending = new Map();
    return () => {
      for (const url of current.urls) URL.revokeObjectURL(url);
      current.urls = [];
    };
  }, [attachments]);

  const readOnce = async (attachment: PdfAttachment): Promise<ReadAttachment> => {
    const started = state.current.generation;
    setReading(attachment.id, { status: 'reading' });
    try {
      const bytes = await latest.current.files.read(attachment);
      if (started !== state.current.generation) throw new Error('The document changed');
      const file = { bytes, url: URL.createObjectURL(toBlob(bytes, attachment.mediaType)) };
      state.current.urls.push(file.url);
      setReading(attachment.id, { status: 'read', file });
      return file;
    } catch (error_) {
      const error = toError(error_);
      if (started === state.current.generation) {
        setReading(attachment.id, { status: 'failed', error });
        latest.current.onError?.(attachment, error);
      }
      throw error;
    }
  };
  const read = (attachment: PdfAttachment): Promise<ReadAttachment> => {
    const { pending } = state.current;
    const known = pending.get(attachment.id);
    if (known) return known;
    const reading = readOnce(attachment);
    pending.set(attachment.id, reading);
    reading.catch(() => {
      if (pending.get(attachment.id) === reading) pending.delete(attachment.id);
    });
    return reading;
  };
  return { readings, read };
}

/**
 * Opens, reads and saves the document's files. A file's bytes are read when it first opens or
 * saves. Back returns focus to what opened the file, its row or its pin, which stay mounted.
 */
function useAttachmentSession({
  files,
  rootRef,
  onError,
}: AttachmentSessionOptions): AttachmentSession {
  const { readings, read } = useAttachmentReader({ files, onError });
  const [shown, setShown] = useState<{ id: string; files: PdfAttachments['attachments'] } | null>(
    null,
  );
  const openerRef = useRef<HTMLElement | null>(null);
  // A new document closes the view: its files are not this one's.
  const shownId = shown && shown.files === files.attachments ? shown.id : null;
  return {
    shownId,
    reading: (id) => readings.get(id),
    open(attachment) {
      const root = rootRef.current;
      const active = root ? getComposedActiveElement(root) : null;
      openerRef.current = isHTMLElement(active) ? active : null;
      read(attachment).catch(ignore);
      setShown({ id: attachment.id, files: files.attachments });
    },
    close() {
      setShown(null);
      const opener = openerRef.current;
      openerRef.current = null;
      // The opener shows again with the pages, after this update.
      if (opener)
        getOwnerWindow(opener).requestAnimationFrame(() => {
          if (opener.isConnected) opener.focus();
        });
    },
    save(attachment) {
      read(attachment).then(
        (file) => downloadBlob(toBlob(file.bytes, attachment.mediaType), attachment.name),
        ignore,
      );
    },
    retry(attachment) {
      read(attachment).catch(ignore);
    },
  };
}

/** The open document's files and the file view's session over them. */
export function usePdfFiles<V extends PdfViewport, C extends PdfTextContent>({
  loaded,
  ...options
}: Omit<AttachmentSessionOptions, 'files'> & { loaded: LoadedPdf<V, C> | null }) {
  const files = usePdfAttachments(loaded);
  const session = useAttachmentSession({ ...options, files });
  return { attachments: files.attachments, session };
}
