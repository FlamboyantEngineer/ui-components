'use client';

import { useEffect, useState } from 'react';
import {
  fileAttachmentAnnotationType,
  listAttachments,
  type PdfAttachment,
} from './pdf-attachments.js';
import type { PdfDocument, PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { LoadedPdf } from './use-pdf-document.js';

const noAttachments: readonly PdfAttachment[] = [];

/** The attached files of the open document, and a reader of their bytes. */
export interface PdfAttachments {
  /** The files, once read; empty while they are read and for a document without any. */
  attachments: readonly PdfAttachment[];
  /** Reads a file's bytes; rejects once its document has closed or when the engine has none. */
  read(attachment: PdfAttachment): Promise<Uint8Array>;
}

/** The catalog's files and the pinned ones, each list empty when the engine cannot read it. */
async function readAttachments<V extends PdfViewport, C extends PdfTextContent>(
  document: PdfDocument<V, C>,
): Promise<PdfAttachment[]> {
  const [catalog, pins] = await Promise.all([
    document.getAttachments().catch(() => null),
    document
      .getAnnotationsByType(new Set([fileAttachmentAnnotationType]), new Set())
      .catch(() => []),
  ]);
  return listAttachments(catalog, pins);
}

/**
 * Reads the open document's attached files once it opens, after its pages, so a document with many
 * pages opens no later for them (UIC-PDF-VIEWER-12.1).
 */
export function usePdfAttachments<V extends PdfViewport, C extends PdfTextContent>(
  loaded: LoadedPdf<V, C> | null,
): PdfAttachments {
  const document = loaded?.document ?? null;
  const [result, setResult] = useState<{
    document: PdfDocument<V, C>;
    attachments: PdfAttachment[];
  } | null>(null);
  useEffect(() => {
    if (!document) return undefined;
    let isCancelled = false;
    void readAttachments(document).then((attachments) => {
      if (!isCancelled) setResult({ document, attachments });
    });
    return () => {
      isCancelled = true;
    };
  }, [document]);
  const isCurrent = result !== null && result.document === document;
  return {
    attachments: isCurrent ? result.attachments : noAttachments,
    async read(attachment) {
      if (!document || !loaded || loaded.isClosed()) throw new Error('The document is closed');
      const content = await document.getAttachmentContent(attachment.id);
      if (loaded.isClosed()) throw new Error('The document is closed');
      if (!content) throw new Error(`${attachment.name} has no content`);
      return content;
    },
  };
}
