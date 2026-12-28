import { useMemo, useState } from 'react';
import { PdfViewer } from '../../src/components/pdf-viewer/pdf-viewer.js';
import { LabOutput } from './lab-output.js';
import { renderLabAttachment } from './pdf-attachments-host.js';
import { createAttachmentsPdf } from './pdf-attachments-sample.js';
import { loadEngine, workerSrc } from './pdf-viewer-cases.js';

/**
 * A parts sheet carrying files: the sidebar opens on its Attachments tab, and the pin on the page
 * opens the fixture model. The datasheet and the drawing open in the viewer itself; the models and
 * the note open in the lab's stand-ins for a host's viewers.
 */
export function AttachedFiles() {
  const bytes = useMemo(() => createAttachmentsPdf(), []);
  const [failure, setFailure] = useState('—');
  return (
    <div data-lab-case="attachments">
      <LabOutput name="Attachment failure">{failure}</LabOutput>
      <div style={{ height: 520, maxWidth: 760 }}>
        <PdfViewer
          aria-label="Parts sheet"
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
