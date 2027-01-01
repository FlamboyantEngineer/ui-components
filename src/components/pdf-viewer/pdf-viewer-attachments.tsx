'use client';

import { DownloadGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { contentStrings, mediaStrings } from '../../core/strings/index.js';
import { fileNameText } from '../../utils/file-name-text.js';
import { Button } from '../button/button.js';
import { List, ListRow } from '../list-row/list-row.js';
import { getAttachmentKindGlyph, type PdfAttachment } from './pdf-attachments.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';

export interface PdfViewerAttachmentListProps {
  attachments: readonly PdfAttachment[];
  /** Opens a file in the viewer's file view. */
  onOpen: (attachment: PdfAttachment) => void;
  /** Saves a file. */
  onSave: (attachment: PdfAttachment) => void;
}

/**
 * The sidebar's list of the files the document carries: each row opens its file, with its
 * description below its name, and a Save button after it.
 */
export function PdfViewerAttachmentList({
  attachments,
  onOpen,
  onSave,
}: PdfViewerAttachmentListProps) {
  const strings = useText(contentStrings, mediaStrings);
  return (
    <List aria-label={strings.attachments} className={hooks.slotClass('attachments')}>
      {attachments.map((attachment) => (
        <ListRow
          key={attachment.id}
          className={hooks.slotClass('attachment')}
          size="sm"
          icon={getAttachmentKindGlyph(attachment.kind)}
          title={<bdi>{fileNameText(attachment.name)}</bdi>}
          meta={attachment.description || undefined}
          onPress={() => onOpen(attachment)}
          trailing={
            <Button
              icon={DownloadGlyph}
              label={strings.downloadFile(fileNameText(attachment.name))}
              size="sm"
              onPress={() => onSave(attachment)}
            />
          }
        />
      ))}
    </List>
  );
}
