import { FileDropOverlay } from '../../src/components/file-drop-overlay/index.js';
import { FileUpload } from '../../src/components/file-upload/file-upload.js';
import { Stack } from '../../src/components/layout/layout.js';
import { UploadGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab } from './chrome/index.js';
import { useLabLog } from './lab-output.js';

function DropDemo() {
  const { add, output } = useLabLog('dropped', { label: 'Dropped on the window' });
  const { add: zone, output: zoneOutput } = useLabLog('attached', {
    label: 'Taken by the drop area',
  });
  return (
    <Stack space="sm" data-lab-demo="drop">
      <p>
        Drag files from your computer over this page: the drop area keeps its own, the rest of the
        window takes the others.
      </p>
      <FileDropOverlay
        icon={UploadGlyph}
        message="Drop files to add them"
        description="They go to the open project."
        onDrop={(files) => add(...files.map((file) => file.name))}
      />
      <FileUpload
        variant="dropzone"
        label="Attachments"
        allowsMultiple
        onSelect={(files) => zone(...files.map((file) => file.name))}
      />
      {zoneOutput}
      {output}
    </Stack>
  );
}

function FileDropOverlayLab() {
  return (
    <LabSection
      title="Window drop overlay"
      description="Files dropped where no drop area takes them go to the window's overlay."
    >
      <DropDemo />
    </LabSection>
  );
}

mountLab(<FileDropOverlayLab />);
