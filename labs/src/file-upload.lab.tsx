import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  type FileRejection,
  FileUpload,
  type FileUploadItem,
  type FileUploadProps,
  type FileUploadVariant,
} from '../../src/components/file-upload/file-upload.js';
import { ExternalLinkGlyph } from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import { formatBytes } from '../../src/utils/index.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { ReorderDocuments, ReorderImages } from './file-upload-reorder-cases.js';
import { LabHelperCalls } from './lab-helper-calls.js';

const variants = ['button', 'dropzone'] as const;
const states = ['resting', 'described', 'disabled', 'listed', 'invalid'] as const;

/** A small square thumbnail in one color, as a data URL. */
function swatch(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const listed: FileUploadItem[] = [
  { id: 1, name: 'Report.pdf', size: 482_000 },
  {
    id: '1',
    name: 'Harbour.png',
    size: 2_400_000,
    progress: 45,
    previewUrl: swatch('#3b82f6'),
  },
  { id: 'notes', name: 'Notes.txt', size: 1200, progress: 100 },
  {
    id: 'map',
    name: 'City map.svg',
    size: 96_000,
    error: 'The server refused the file.',
    previewUrl: swatch('#16a34a'),
  },
];

const stateProps: Record<(typeof states)[number], Partial<FileUploadProps>> = {
  resting: {},
  described: { acceptedFileTypes: ['.pdf', 'image/*'], maxSize: 5 * 1024 * 1024 },
  disabled: { isDisabled: true },
  listed: { files: listed, onRemove: () => {} },
  invalid: { isInvalid: true, errorMessage: 'Attach the signed form.' },
};

/** Refuses a second file with the same name as one listed or chosen in the same offer. */
function refuseDuplicates(listedFiles: readonly FileUploadItem[]) {
  return (file: File, accepted: readonly File[]) =>
    [...listedFiles.map(({ name }) => name), ...accepted.map(({ name }) => name)].includes(
      file.name,
    )
      ? 'A file with this name is already chosen.'
      : null;
}

let nextId = 0;

/** Simulates the host's upload: progress advances every tick, and a file named "fail…" fails. */
function useSimulatedUpload() {
  const [files, setFiles] = useState<FileUploadItem[]>([]);
  const uploading = files.some(
    (file) => file.progress !== undefined && file.progress < 100 && !file.error,
  );
  useEffect(() => {
    if (!uploading) return undefined;
    const timer = setInterval(() => {
      setFiles((current) =>
        current.map((file) => {
          if (file.error || file.progress === undefined || file.progress >= 100) return file;
          const progress = Math.min(100, file.progress + 25);
          return file.name.startsWith('fail') && progress >= 50
            ? { ...file, progress, error: 'The upload was interrupted.' }
            : { ...file, progress };
        }),
      );
    }, 150);
    return () => clearInterval(timer);
  }, [uploading]);
  return {
    files,
    add: (chosen: File[]) =>
      setFiles((current) => [
        ...current,
        ...chosen.map((file) => ({
          id: `file-${(nextId += 1)}`,
          name: file.webkitRelativePath || file.name,
          size: file.size,
          progress: 0,
          file,
        })),
      ]),
    remove: (id: Key) => setFiles((current) => current.filter((file) => file.id !== id)),
  };
}

function describeRefusals(rejections: FileRejection[]) {
  return rejections.map(({ file, reason }) => `${file.name} (${reason})`).join(', ');
}

function Uploads({ variant }: { variant: FileUploadVariant | 'rules' }) {
  const upload = useSimulatedUpload();
  const [refused, setRefused] = useState('none');
  const labels = { button: 'Attach files', dropzone: 'Drop images here', rules: 'Attach photos' };
  return (
    <>
      <FileUpload
        variant={variant === 'dropzone' ? 'dropzone' : 'button'}
        label={labels[variant]}
        acceptedFileTypes={variant === 'dropzone' ? ['image/*'] : undefined}
        maxSize={variant === 'dropzone' ? 1024 * 1024 : undefined}
        maxFiles={{ button: undefined, dropzone: 3, rules: 4 }[variant]}
        minSize={variant === 'rules' ? 1 : undefined}
        validateFile={variant === 'rules' ? refuseDuplicates(upload.files) : undefined}
        allowsMultiple
        files={upload.files}
        onSelect={upload.add}
        onReject={(rejections: FileRejection[]) => setRefused(describeRefusals(rejections))}
        onRemove={upload.remove}
        data-lab-upload={variant}
      />
      <p>
        Refused: <output data-lab-output={`${variant}-refused`}>{refused}</output>
      </p>
    </>
  );
}

/** The names of the files a submitted form carries under `attachments`. */
function sentFiles(form: HTMLFormElement): string {
  const files = new FormData(form).getAll('attachments').filter((entry) => entry instanceof File);
  return files.map((file) => file.name).join(', ') || 'no files';
}

/**
 * A form that needs one file: submitting reads the form data the upload contributes. The upload's
 * input can move to another form through its `form` attribute, as a host's layout may do; resets
 * and submits then follow that form.
 */
function UploadForm() {
  const upload = useSimulatedUpload();
  const [sent, setSent] = useState('nothing');
  const [otherSent, setOtherSent] = useState('nothing');
  const [isMoved, setMoved] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const input = formRef.current?.querySelector('input[name="attachments"]');
    if (isMoved) input?.setAttribute('form', 'upload-other-form');
    else input?.removeAttribute('form');
  }, [isMoved, upload.files]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(sentFiles(event.currentTarget));
  };
  return (
    <>
      <form ref={formRef} onSubmit={submit} data-lab-form="upload">
        <FileUpload
          label="Attach the signed form"
          name="attachments"
          isRequired
          files={upload.files}
          onSelect={upload.add}
          onRemove={upload.remove}
        />
        <button type="submit">Send</button> <button type="reset">Reset</button>{' '}
        <button type="button" onClick={() => setMoved((moved) => !moved)}>
          {isMoved ? 'Move the files back' : 'Move the files to the other form'}
        </button>
        <p>
          Sent: <output data-lab-output="form-sent">{sent}</output>
        </p>
      </form>
      <form
        id="upload-other-form"
        aria-label="Other form"
        data-lab-form="upload-other"
        onSubmit={(event) => {
          event.preventDefault();
          setOtherSent(sentFiles(event.currentTarget));
        }}
      >
        <button type="submit">Send the other form</button>{' '}
        <button type="reset">Reset the other form</button>
        <p>
          Other form sent: <output data-lab-output="other-form-sent">{otherSent}</output>
        </p>
      </form>
    </>
  );
}

function SharedNameForm() {
  const first = useSimulatedUpload();
  const second = useSimulatedUpload();
  const [sent, setSent] = useState('nothing');
  return (
    <form
      aria-label="Shared documents"
      data-lab-form="shared-uploads"
      onSubmit={(event) => {
        event.preventDefault();
        setSent(
          Array.from(
            new FormData(event.currentTarget),
            ([name, value]) =>
              `${name}: ${typeof value === 'string' ? value : value.name || '(empty file)'}`,
          ).join(', '),
        );
      }}
    >
      <input type="hidden" name="docs" value="existing" />
      <label>
        Native document <input type="file" name="docs" />
      </label>
      <FileUpload
        label="First documents"
        name="docs"
        allowsMultiple
        files={first.files}
        onSelect={first.add}
        onRemove={first.remove}
        data-lab-upload="shared-first"
      />
      <label>
        Note <input id="elements" name="note" defaultValue="For review" />
      </label>
      <label>
        Document reference <input name="docs" defaultValue="reference" />
      </label>
      <FileUpload
        label="Second documents"
        name="docs"
        allowsMultiple
        files={second.files}
        onSelect={second.add}
        onRemove={second.remove}
        data-lab-upload="shared-second"
      />
      <label>
        Optional document <input type="file" name="docs" />
      </label>
      <input type="hidden" name="docs" value="last" />
      <button type="submit" name="action" value="send">
        Send documents
      </button>{' '}
      <button type="reset">Reset documents</button>
      <p>
        Sent: <output data-lab-output="shared-sent">{sent}</output>
      </p>
    </form>
  );
}

/**
 * A server check that answers after 1.5 s; a file named "offline…" makes the check fail, and one
 * named "broken…" makes it throw at once.
 */
function checkSlowly(file: File): Promise<string | null> {
  if (file.name.startsWith('broken')) throw new Error('The check is broken.');
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (file.name.startsWith('offline')) reject(new Error('The check is offline.'));
      else resolve(null);
    }, 1500);
  });
}

/** The upload can be disabled or closed while its check runs; an abandoned offer lists nothing. */
function SlowCheck() {
  const upload = useSimulatedUpload();
  const [refused, setRefused] = useState('none');
  const [isDisabled, setDisabled] = useState(false);
  const [isOpen, setOpen] = useState(true);
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={isDisabled}
          onChange={(event) => setDisabled(event.target.checked)}
        />{' '}
        Disable the upload
      </label>{' '}
      <button type="button" onClick={() => setOpen((open) => !open)}>
        {isOpen ? 'Close the editor' : 'Open the editor'}
      </button>
      {isOpen ? (
        <FileUpload
          label="Attach checked files"
          allowsMultiple
          validateFile={checkSlowly}
          isDisabled={isDisabled}
          files={upload.files}
          onSelect={upload.add}
          onReject={(rejections: FileRejection[]) => setRefused(describeRefusals(rejections))}
          onRemove={upload.remove}
          data-lab-upload="slow"
        />
      ) : null}
      <p>
        Listed: <output data-lab-output="slow-listed">{upload.files.length}</output>; refused:{' '}
        <output data-lab-output="slow-refused">{refused}</output>
      </p>
    </>
  );
}

function SlowCheckWithOwnerFile() {
  const upload = useSimulatedUpload();
  const [hasOwnerFile, setOwnerFile] = useState(false);
  const files = hasOwnerFile
    ? [{ id: 'owner', name: 'Existing.txt' }, ...upload.files]
    : upload.files;
  return (
    <>
      <button type="button" disabled={hasOwnerFile} onClick={() => setOwnerFile(true)}>
        Supply existing file
      </button>
      <FileUpload
        label="Attach one checked file"
        maxFiles={1}
        validateFile={checkSlowly}
        files={files}
        onSelect={upload.add}
        data-lab-upload="live-limit"
      />
    </>
  );
}

const palette = ['#3b82f6', '#16a34a', '#f59e0b', '#db2777', '#7c3aed', '#0891b2'];

/** Forty photos to scroll through; the third cannot be decoded and shows the image glyph. */
const photos: FileUploadItem[] = Array.from({ length: 40 }, (_, index) => ({
  id: `photo-${index + 1}`,
  name: index === 2 ? 'Photo 3.heic' : `Photo ${index + 1}.svg`,
  type: index === 2 ? 'image/heic' : 'image/svg+xml',
  size: 24_000 + index * 1000,
  previewUrl:
    index === 2 ? 'data:image/heic;base64,AAAA' : swatch(palette[index % palette.length] ?? 'gray'),
}));

function ManyPhotos() {
  return (
    // Lab-only frame: keeps the long list in a short, keyboard-scrollable box.
    <div
      role="region"
      aria-label="Photos"
      tabIndex={0}
      style={{ maxHeight: 240, overflow: 'auto' }}
      data-lab-demo="many-photos"
    >
      <FileUpload label="Photos" files={photos} onSelect={() => {}} onRemove={() => {}} />
    </div>
  );
}

/**
 * One PDF at a time. With `reject`, an offer of several files is refused whole; with `first`, the
 * first file is taken and the rest are left out, unreported.
 */
function SingleFileUpload({ behavior }: { behavior: 'first' | 'reject' }) {
  const [files, setFiles] = useState<FileUploadItem[]>([]);
  const [refused, setRefused] = useState('none');
  const lab = behavior === 'reject' ? 'single' : 'single-first';
  return (
    <>
      <FileUpload
        variant="dropzone"
        label={behavior === 'reject' ? 'Drop one PDF here' : 'Drop PDFs, the first is kept'}
        acceptedFileTypes={['.pdf']}
        multipleFileBehavior={behavior}
        files={files}
        data-lab-upload={lab}
        onSelect={([file]) => {
          if (!file) return;
          setFiles([{ id: 'current', name: file.name, size: file.size }]);
          setRefused('none');
        }}
        onReject={(rejections) => setRefused(describeRefusals(rejections))}
      />
      <p>
        Refused: <output data-lab-output={`${lab}-refused`}>{refused}</output>
      </p>
    </>
  );
}

const sharedFiles: FileUploadItem[] = [
  { id: 'plan', name: 'Floor plan.png', size: 310_000, previewUrl: swatch('#a855f7') },
  { id: 'minutes', name: 'Minutes.txt', size: 2400, type: 'text/plain' },
  { id: 'brief', name: 'Brief.pdf', size: 820_000, type: 'application/pdf' },
];

/** A short text badge for a file without a thumbnail, from its extension. */
function ExtensionBadge({ name }: { name: string }) {
  return <span data-lab-preview>{name.split('.').pop()?.toUpperCase()}</span>;
}

/**
 * Listed files with the host's own previews and actions. Read-only hides the chooser and the
 * remove buttons, while the previews and the Open actions stay. The description is the host's
 * own, in place of the generated one about types and limits.
 */
function ReadOnlyFiles() {
  const [files, setFiles] = useState(sharedFiles);
  const [isReadOnly, setReadOnly] = useState(false);
  const [opened, setOpened] = useState('nothing');
  return (
    <div data-lab-demo="read-only-files">
      <FileUpload
        label="Shared files"
        allowsMultiple
        maxSize={5 * 1024 * 1024}
        description="Shared with the review group for 30 days."
        isReadOnly={isReadOnly}
        files={files}
        onSelect={() => {}}
        onRemove={(id) => setFiles((current) => current.filter((file) => file.id !== id))}
        renderFilePreview={(file) => (file.previewUrl ? null : <ExtensionBadge name={file.name} />)}
        renderFileActions={(file) => (
          <Button
            size="sm"
            variant="ghost"
            icon={ExternalLinkGlyph}
            label={`Open ${file.name}`}
            tooltip={`Open ${file.name}`}
            onPress={() => setOpened(file.name)}
          />
        )}
      />
      <Button onPress={() => setReadOnly(!isReadOnly)}>
        {isReadOnly ? 'Make the files editable' : 'Make the files read-only'}
      </Button>{' '}
      <Button onPress={() => setFiles(sharedFiles)}>Put the files back</Button>
      <p>
        Opened: <output data-lab-output="shared-opened">{opened}</output>
      </p>
    </div>
  );
}

/**
 * An owner that labels the chooser and focuses it: the label names the upload's command through
 * `commandId`, and the button focuses it through `commandRef`.
 */
function OwnedCommand() {
  const commandRef = useRef<HTMLButtonElement>(null);
  return (
    <div data-lab-demo="owned-command">
      <label htmlFor="supporting-documents">Supporting documents</label>
      <FileUpload
        label="Choose files"
        commandId="supporting-documents"
        commandRef={commandRef}
        onSelect={() => {}}
      />
      <Button onPress={() => commandRef.current?.focus()}>Focus the chooser</Button>
    </div>
  );
}

function FolderUpload() {
  const upload = useSimulatedUpload();
  const [error, setError] = useState('none');
  return (
    <>
      <FileUpload
        variant="dropzone"
        label="Drop or choose a folder"
        acceptDirectory
        files={upload.files}
        onSelect={upload.add}
        onRemove={upload.remove}
        onError={(failure) => setError(failure instanceof Error ? failure.message : 'Read failed')}
        data-lab-upload="folder"
      />
      <p>
        Read failure: <output data-lab-output="folder-error">{error}</output>
      </p>
    </>
  );
}

mountLab(
  <>
    <LabSection
      title="Variants and states"
      description="The button and the drop zone, resting, with the default description of types and size, disabled, and with listed files."
    >
      <StateMatrix
        axes={{ state: states, variant: variants }}
        render={({ state, variant }) => (
          <FileUpload
            variant={variant}
            label={variant === 'button' ? 'Attach files' : 'Drop files here'}
            onSelect={() => {}}
            {...stateProps[state]}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Uploading"
      description='Choose files: the lab plays the host and uploads them. A file whose name starts with "fail" fails halfway; images show a thumbnail.'
    >
      <Uploads variant="button" />
    </LabSection>
    <LabSection
      title="Count limit and the host's check"
      description="The upload holds four files, refuses empty files, and the host refuses a name already chosen."
    >
      <Uploads variant="rules" />
    </LabSection>
    <LabSection
      title="Slow check"
      description='The host checks each file for 1.5 s; a file named "offline…" fails its check and one named "broken…" makes the check throw, and either is refused as unchecked. Disabling the upload or closing the editor while a check runs abandons the offer: later files in that offer skip the check, and nothing is listed or refused.'
    >
      <SlowCheck />
    </LabSection>
    <LabSection
      title="File limit during a check"
      description="Attach a file and press Supply existing file before the check finishes. The existing file takes the only slot and the checked offer is refused."
    >
      <SlowCheckWithOwnerFile />
    </LabSection>
    <LabSection
      title="Drop zone"
      description="Drop or browse for up to three images of 1 MB; other files are refused and reported. While dragging, the zone shows whether the files would be accepted."
    >
      <Uploads variant="dropzone" />
    </LabSection>
    <LabSection
      title="Folders"
      description="Choose or drop a folder: every file in it, through its subfolders, is listed in entry order. A failed read abandons the offer, shows its error and reports it to the host below."
    >
      <FolderUpload />
    </LabSection>
    <LabSection
      title="Many images"
      description="Forty listed photos in a short scrolling box: their thumbnails load only as they scroll near. Photo 3 is a format the browser cannot decode and shows the image glyph instead."
    >
      <ManyPhotos />
    </LabSection>
    <LabSection
      title="Reordering files"
      description="Drag a file by its handle, press the handle and choose where to drop it from the keyboard, or press Alt+ArrowUp and Alt+ArrowDown in a row. The page applies each move, numeric and text ids stay apart, and progress, errors and focus follow each file; each move is announced. Send carries the files in the new order. Disabled refuses every move."
    >
      <ReorderDocuments />
    </LabSection>
    <LabSection
      title="Reordering images"
      description="Thumbnails in a drop zone's list, reordered the same way."
    >
      <ReorderImages />
    </LabSection>
    <LabSection
      title="One file at a time"
      description="Choose or drop one PDF to select or replace it. Dropping several files on the first zone (multipleFileBehavior reject) refuses the whole offer and keeps the current file; the second (first) checks the first file. Text dragged alongside files is ignored, including text ahead of that file."
    >
      <SingleFileUpload behavior="reject" />
      <SingleFileUpload behavior="first" />
    </LabSection>
    <LabSection
      title="Read-only files, previews and actions"
      description="The host draws a badge for files without a thumbnail and adds an icon-only Open action to each. Make the files read-only: the chooser and remove buttons go, the previews and Open actions stay. The description is the host's own, in place of the generated size limit."
    >
      <ReadOnlyFiles />
    </LabSection>
    <LabSection
      title="An owner's label and focus"
      description="The label beside the upload names its chooser button through commandId, and Focus the chooser moves focus to it through commandRef."
    >
      <OwnedCommand />
    </LabSection>
    <LabSection
      title="In a form"
      description="Send refuses an empty upload and focuses it. Listing a file clears the error, even if you remove the file before sending again. The form data carries the chosen files. Reset leaves the listed files, which the page holds, and the next Send still carries them. Moving the files to the other form makes that form send and reset them, and this one neither."
    >
      <UploadForm />
    </LabSection>
    <LabSection
      title="Uploads sharing a field name"
      description="Two independent uploads and native controls share docs. Sending keeps their strings and files in form order. Reset keeps the listed files ready to send."
    >
      <SharedNameForm />
    </LabSection>
    <LabSection
      title="Sizes for hosts"
      description="formatBytes writes a size as the upload shows its files and limit, in the locale given."
    >
      <LabHelperCalls
        calls={[
          ["formatBytes(512, 'en-US')", formatBytes(512, 'en-US')],
          ["formatBytes(1536, 'en-US')", formatBytes(1536, 'en-US')],
          ["formatBytes(5 * 1024 ** 2, 'fr-FR')", formatBytes(5 * 1024 ** 2, 'fr-FR')],
        ]}
      />
    </LabSection>
  </>,
);
