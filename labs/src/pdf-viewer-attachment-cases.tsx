import { useMemo, useState } from 'react';
import { FileUpload } from '../../src/components/file-upload/file-upload.js';
import { PdfViewer } from '../../src/components/pdf-viewer/pdf-viewer.js';
import { LabOutput } from './lab-output.js';
import { renderLabAttachment } from './pdf-attachments-host.js';
import { createAttachmentsPdf } from './pdf-attachments-sample.js';
import { loadEngine, workerSrc } from './pdf-viewer-cases.js';

/**
 * A parts sheet carrying files: the sidebar opens on its Attachments tab, and the pin on the page
 * opens the fixture model. The datasheet and the drawing open in the viewer itself; the models and
 * the note open in the lab's stand-ins for a host's viewers. A PDF of the reader's own replaces the
 * sheet, to try the files it carries.
 */
export function AttachedFiles() {
  const sample = useMemo(() => createAttachmentsPdf(), []);
  const [own, setOwn] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [failure, setFailure] = useState('—');
  const bytes = own?.bytes ?? sample;
  return (
    <div data-lab-case="attachments">
      <FileUpload
        label="Open a PDF of your own"
        variant="button"
        acceptedFileTypes={['application/pdf']}
        onSelect={([file]) => {
          if (file)
            void file
              .arrayBuffer()
              .then((buffer) => setOwn({ name: file.name, bytes: new Uint8Array(buffer) }));
        }}
      />
      <LabOutput name="Attachment failure">{failure}</LabOutput>
      <div style={{ height: 520, maxWidth: 760 }}>
        <PdfViewer
          aria-label={own?.name ?? 'Parts sheet'}
          source={bytes}
          loadEngine={loadEngine}
          workerSrc={workerSrc}
          defaultSidebarOpen
          renderAttachment={renderLabAttachment}
          onAttachmentError={(attachment, error) =>
            setFailure(`${attachment.name}: ${error.message}`)
          }
        />
      </div>
    </div>
  );
}
