// Wizard case: a step with an upload whose check takes a while and may refuse the step.

import { useState } from 'react';
import { FileUpload, type FileUploadItem } from '../../src/components/file-upload/file-upload.js';
import { Switch } from '../../src/components/switch/switch.js';
import { Wizard, type WizardStep } from '../../src/components/wizard/wizard.js';
import { LabSection } from './chrome/index.js';

/** Resolves with `answer` after `delay` milliseconds, as a server's check does. */
function answerLater<T>(answer: T, delay: number): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(answer), delay);
  });
}

function PaperworkWizard() {
  const [files, setFiles] = useState<FileUploadItem[]>([{ id: 'plan', name: 'plan.txt' }]);
  const [isRefused, setRefused] = useState(true);
  const steps: WizardStep[] = [
    {
      id: 'files',
      label: 'Files',
      content: (
        <FileUpload
          label="Add files"
          variant="dropzone"
          allowsMultiple
          files={files}
          validateFile={() => answerLater(null, 800)}
          onSelect={(added) =>
            setFiles((held) => [
              ...held,
              ...added.map((file, index) => ({
                id: `${held.length + index}-${file.name}`,
                name: file.name,
                size: file.size,
              })),
            ])
          }
          onRemove={(id) => setFiles((held) => held.filter((file) => file.id !== id))}
        />
      ),
      validate: () => answerLater(isRefused ? 'The files are not ready yet.' : true, 1500),
    },
    { id: 'send', label: 'Send', content: <p>{files.length} files go to the team.</p> },
  ];
  return (
    <div data-lab-demo="files-wizard">
      <Switch isSelected={isRefused} onChange={setRefused}>
        Refuse the files
      </Switch>
      <Wizard aria-label="Paperwork" steps={steps} />
    </div>
  );
}

export function WizardFilesCase() {
  return (
    <LabSection
      title="Files in a checked step"
      description="While the step's check runs the upload keeps its place with its buttons disabled, and a file chosen just before Next is listed once the check has answered."
    >
      <PaperworkWizard />
    </LabSection>
  );
}
