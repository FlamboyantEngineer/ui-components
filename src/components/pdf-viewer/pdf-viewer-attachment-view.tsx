'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { ArrowLeftGlyph, DownloadGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { contentStrings, mediaStrings } from '../../core/strings/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { Button } from '../button/button.js';
import { EmptyState } from '../empty-state/empty-state.js';
import { ImageHotspots } from '../image-hotspots/image-hotspots.js';
import { InlineError } from '../inline-error/inline-error.js';
import { LoadingOverlay } from '../loading-overlay/loading-overlay.js';
import { getAttachmentKindGlyph, type PdfAttachment } from './pdf-attachments.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import type { AttachmentSession } from './use-attachment-session.js';

/** A file the document carries, with its bytes, as the caller's rendering receives it. */
export interface PdfAttachmentFile extends PdfAttachment {
  bytes: Uint8Array;
  /** An object URL of the bytes, valid while the document stays open. */
  url: string;
}

interface PdfViewerAttachmentViewProps {
  attachment: PdfAttachment;
  session: AttachmentSession;
  /** The name of the document that carries the file, for the Back button. */
  documentLabel: string;
  /** Draws a PDF the document carries, in a viewer of its own. */
  renderDocument: (file: PdfAttachmentFile) => ReactNode;
  renderAttachment?: ((file: PdfAttachmentFile) => ReactNode) | undefined;
}

const noHotspots: [] = [];

/** A picture's own size once it decodes; `null` before then and when it cannot decode. */
function useNaturalSize(url: string): { width: number; height: number } | null {
  const [size, setSize] = useState<{ url: string; width: number; height: number } | null>(null);
  useEffect(() => {
    let isCancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!isCancelled && image.naturalWidth > 0)
        setSize({ url, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.src = url;
    return () => {
      isCancelled = true;
    };
  }, [url]);
  return size?.url === url ? size : null;
}

/** A picture the document carries, zoomed and scrolled as Image Hotspots draws one. */
function AttachmentPicture({ file }: { file: PdfAttachmentFile }) {
  const size = useNaturalSize(file.url);
  if (!size) return <LoadingOverlay />;
  return (
    <ImageHotspots
      src={file.url}
      alt={file.description || fileNameText(file.name)}
      width={size.width}
      height={size.height}
      hotspots={noHotspots}
      aria-label={fileNameText(file.name)}
      zoomsOnWheel
    />
  );
}

/** A file once read: a nested PDF or picture, the caller's rendering, or a notice. */
function AttachmentContent({
  file,
  renderDocument,
  renderAttachment,
}: { file: PdfAttachmentFile } & Pick<
  PdfViewerAttachmentViewProps,
  'renderDocument' | 'renderAttachment'
>) {
  const strings = useText(contentStrings);
  if (file.kind === 'pdf') return renderDocument(file);
  if (file.kind === 'image') return <AttachmentPicture file={file} />;
  const rendered = renderAttachment?.(file);
  if (rendered !== undefined && rendered !== null) return rendered;
  return (
    <EmptyState
      icon={getAttachmentKindGlyph(file.kind)}
      description={strings.noPreview(fileNameText(file.name))}
    />
  );
}

/**
 * The file view, in place of the pages: a bar to go back to the document and save the file, over
 * the file itself, which the viewer draws for a PDF or a picture and the caller for any other.
 */
export function PdfViewerAttachmentView({
  attachment,
  session,
  documentLabel,
  renderDocument,
  renderAttachment,
}: PdfViewerAttachmentViewProps) {
  const strings = useText(contentStrings, mediaStrings);
  const reading = session.reading(attachment.id);
  const shownName = fileNameText(attachment.name);
  let content: ReactNode = <LoadingOverlay />;
  if (reading?.status === 'failed')
    content = (
      <InlineError onRetry={() => session.retry(attachment)}>
        {strings.noPreview(shownName)}
      </InlineError>
    );
  else if (reading?.status === 'read')
    content = (
      <AttachmentContent
        // A new file starts its drawing afresh.
        key={attachment.id}
        file={{ ...attachment, ...reading.file }}
        renderDocument={renderDocument}
        renderAttachment={renderAttachment}
      />
    );
  return (
    <section {...hooks.slot('attachment-view')} aria-label={shownName}>
      <div {...hooks.slot('attachment-bar')}>
        <Button
          icon={ArrowLeftGlyph}
          label={strings.backTo(documentLabel)}
          size="sm"
          // The view replaces the pages the reader left, so focus starts on the way back.
          autoFocus
          onPress={session.close}
        />
        <span {...hooks.slot('attachment-name')}>
          <bdi>{shownName}</bdi>
        </span>
        <Button
          icon={DownloadGlyph}
          label={strings.downloadFile(shownName)}
          size="sm"
          onPress={() => session.save(attachment)}
        />
      </div>
      <div {...hooks.slot('attachment-content')}>{content}</div>
    </section>
  );
}
