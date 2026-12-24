import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import { fileEntries } from '../../../test/form-data.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { deepActive, inShadow, ShadowHost, shadowRootOf } from '../../../test/shadow-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { FileUpload, type FileUploadItem, type FileUploadProps } from './file-upload.js';
import {
  type DroppedDirectory,
  type DroppedFile,
  type DroppedItem,
  readDroppedFiles,
} from './file-upload-drop.js';

function file(name: string, type: string, size = 10): File {
  return new File(['x'.repeat(size)], name, { type });
}

function chooser(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no chooser');
  return input;
}

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-file-upload');
}

/** A drag carrying files, in the shape React Aria reads from a native data transfer. */
function filesTransfer(files: File[], text?: string) {
  const items = files.map((entry) => ({ kind: 'file', type: entry.type, getAsFile: () => entry }));
  return {
    types: text === undefined ? ['Files'] : ['Files', 'text/plain'],
    items: text === undefined ? items : [...items, { kind: 'string', type: 'text/plain' }],
    effectAllowed: 'all',
    dropEffect: 'none',
    getData: () => text ?? '',
  };
}

const items: FileUploadItem[] = [
  { id: 'a', name: 'Report.pdf', size: 2048 },
  { id: 'b', name: 'Photo.png', size: 1536, progress: 40 },
  { id: 'c', name: 'Notes.txt', size: 12, progress: 100 },
  { id: 'd', name: 'Map.svg', error: 'The server refused the file.' },
];

/** An owner that lists what the upload hands on and drops what it removes. */
function ListingOwner(props: Omit<FileUploadProps, 'onSelect' | 'files' | 'label'>) {
  const [listed, setListed] = useState<FileUploadItem[]>([]);
  return (
    <FileUpload
      {...props}
      label="Attach"
      files={listed}
      onSelect={(chosen) =>
        setListed((current) => [
          ...current,
          ...chosen.map((entry) => ({ id: entry.name, name: entry.name, file: entry })),
        ])
      }
      onRemove={(id) => setListed((current) => current.filter((item) => item.id !== id))}
    />
  );
}

function Owner() {
  const [listed, setListed] = useState(items.slice(0, 3));
  return (
    <FileUpload
      label="Attach"
      files={listed}
      onSelect={() => {}}
      onRemove={(id) => setListed((current) => current.filter((item) => item.id !== id))}
    />
  );
}

const fileItem = (entry: File): DroppedFile => ({
  kind: 'file',
  type: entry.type,
  name: entry.name,
  getFile: async () => entry,
});

// jsdom builds form data without its event, so the browser's event is played here.
const submitted = (name: string) => {
  const form = elementOf(screen.getByRole('form', { name }), 'HTMLFormElement');
  const formData = new FormData(form);
  const event = Object.assign(new Event('formdata'), { formData });
  form.dispatchEvent(event);
  return formData.getAll('docs');
};

const requireWide = async (candidate: File) =>
  candidate.name.startsWith('wide') ? null : 'Images must be at least 200 pixels wide.';

const acceptLater = () =>
  new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), 20);
  });

const failOffline = (candidate: File) =>
  candidate.name === 'broken.txt' ? Promise.reject(new Error('offline')) : Promise.resolve(null);

describe('FileUpload', () => {
  it('UIC-FILE-UPLOAD-3.1 preserves distinct numeric and text file rows when reordered', () => {
    const files = [
      { id: 1, name: 'Numeric.txt' },
      { id: '1', name: 'Textual.txt' },
    ];
    const props = { label: 'Files', files, onSelect: () => undefined };
    const { container, rerender } = render(<FileUpload {...props} />);
    const [numeric, textual] = container.querySelectorAll('.ui-file-upload__file');
    rerender(
      <FileUpload {...props} files={[requireDefined(files[1]), requireDefined(files[0])]} />,
    );
    expect([...container.querySelectorAll('.ui-file-upload__file')]).toEqual([textual, numeric]);
    expect(numeric).toHaveTextContent('Numeric.txt');
    expect(textual).toHaveTextContent('Textual.txt');
  });

  it('UIC-FILE-UPLOAD-1.1 opens the system chooser from a button labelled by the label', async () => {
    const user = userEvent.setup();
    const { container } = render(<FileUpload label="Attach files" onSelect={() => {}} />);
    expect(root(container)).toHaveAttribute('data-variant', 'button');
    const button = screen.getByRole('button', { name: 'Attach files' });
    expect(button.querySelector('[data-glyph="upload"]')).not.toBeNull();
    const input = chooser(container);
    const click = vi.spyOn(input, 'click');
    await user.click(button);
    expect(click).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
  });

  it('UIC-FILE-UPLOAD-1.1 draws a drop zone with a title, a glyph and a Browse button', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileUpload variant="dropzone" label="Drop files here" onSelect={() => {}} />,
    );
    expect(root(container)).toHaveAttribute('data-variant', 'dropzone');
    const zone = container.querySelector('.ui-file-upload__dropzone');
    expect(zone?.querySelector('.ui-file-upload__icon [data-glyph="upload"]')).not.toBeNull();
    const title = container.querySelector('.ui-file-upload__label');
    expect(title).toHaveTextContent('Drop files here');
    const browse = screen.getByRole('button', { name: 'Browse' });
    expect(browse).toHaveClass('ui-file-upload__browse', 'ui-button');
    expect(browse).toHaveAccessibleDescription('Drop files here');
    const dropTarget = zone?.querySelector('button:not(.ui-button)');
    expect(dropTarget?.getAttribute('aria-labelledby')).toContain(title?.id);
    const click = vi.spyOn(chooser(container), 'click');
    await user.click(browse);
    expect(click).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'FILE-UPLOAD', {
      slots: ['dropzone', 'icon', 'label', 'browse'],
    });
  });

  it('UIC-FILE-UPLOAD-1.2 describes the command, by default with the accepted types and size limit', () => {
    const { container, rerender } = render(
      <FileUpload
        label="Attach"
        acceptedFileTypes={['.pdf', 'image/*']}
        maxSize={5 * 1024 * 1024}
        onSelect={() => {}}
      />,
    );
    const description = container.querySelector('.ui-file-upload__description');
    expect(description).toHaveTextContent('PDF or images · Up to 5.0 MB');
    expect(screen.getByRole('button', { name: 'Attach' })).toHaveAccessibleDescription(
      'PDF or images · Up to 5.0 MB',
    );
    rerender(
      <FileUpload label="Attach" description="CSV exports only" maxSize={10} onSelect={() => {}} />,
    );
    expect(container.querySelector('.ui-file-upload__description')).toHaveTextContent(
      'CSV exports only',
    );
    rerender(<FileUpload label="Attach" onSelect={() => {}} />);
    expect(container.querySelector('.ui-file-upload__description')).toBeNull();
    expect(screen.getByRole('button', { name: 'Attach' })).not.toHaveAttribute('aria-describedby');
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
  });

  it.each([
    [['text/csv', 'application/pdf'], 'CSV or PDF'],
    [['.csv', 'text/csv', 'application/vnd.ms-excel'], 'CSV or XLS'],
    [['image/png', 'image/jpeg', '.JPG', 'image/svg+xml'], 'PNG, JPEG, JPG, or SVG'],
    [['video/*', 'audio/*', 'text/*', 'font/*'], 'videos, audio files, text files, or font files'],
    [
      [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/x-zip-compressed',
        'model/gltf+json',
      ],
      'DOCX, ZIP, or model/gltf+json',
    ],
  ])('UIC-FILE-UPLOAD-1.2 names accepted %j as kinds a reader knows', (types, hint) => {
    const { container } = render(
      <FileUpload label="Attach" acceptedFileTypes={types} onSelect={() => {}} />,
    );
    expect(container.querySelector('.ui-file-upload__description')).toHaveTextContent(hint);
  });

  it('UIC-FILE-UPLOAD-1.2 names no kind when any file is accepted', () => {
    const { container } = render(
      <FileUpload label="Attach" acceptedFileTypes={['.pdf', '*/*']} onSelect={() => {}} />,
    );
    expect(container.querySelector('.ui-file-upload__description')).toBeNull();
  });

  it('UIC-FILE-UPLOAD-1.2 names the accepted families in the locale', () => {
    const { container } = render(
      <UiProvider locale="fr-FR">
        <FileUpload label="Joindre" acceptedFileTypes={['image/*', '.pdf']} onSelect={() => {}} />
      </UiProvider>,
    );
    expect(container.querySelector('.ui-file-upload__description')).toHaveTextContent(
      'images or PDF',
    );
  });

  it('UIC-FILE-UPLOAD-1.2 writes the size limit in the locale', () => {
    const { container } = render(
      <UiProvider locale="de-DE">
        <FileUpload label="Anhängen" maxSize={1536} onSelect={() => {}} />
      </UiProvider>,
    );
    expect(container.querySelector('.ui-file-upload__description')).toHaveTextContent(
      'Up to 1,5 KB',
    );
  });

  it('UIC-FILE-UPLOAD-1.3 narrows the chooser and lets the same file be chosen again', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        acceptedFileTypes={['.pdf', 'image/*']}
        allowsMultiple
        onSelect={onSelect}
      />,
    );
    const input = chooser(container);
    expect(input).toHaveAttribute('accept', '.pdf,image/*');
    expect(input).toHaveAttribute('multiple');
    const report = file('Report.pdf', 'application/pdf');
    const button = screen.getByRole('button', { name: 'Attach' });
    await user.click(button);
    await user.upload(input, report);
    await user.click(button);
    expect(input.files).toHaveLength(0);
    await user.upload(input, report);
    expect(onSelect).toHaveBeenNthCalledWith(1, [report]);
    expect(onSelect).toHaveBeenNthCalledWith(2, [report]);
  });

  it('UIC-FILE-UPLOAD-1.4 disables the buttons and the drop zone', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <FileUpload label="Attach" isDisabled onSelect={onSelect} />,
    );
    expect(root(container)).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Attach' })).toBeDisabled();
    rerender(<FileUpload variant="dropzone" label="Attach" isDisabled onSelect={onSelect} />);
    const zone = container.querySelector<HTMLElement>('.ui-file-upload__dropzone');
    expect(zone).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Browse' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Browse' }));
    expect(onSelect).not.toHaveBeenCalled();
    rerender(
      <FileUpload
        label="Attach"
        isDisabled
        files={items}
        onRemove={() => {}}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole('button', { name: 'Remove Report.pdf' })).toBeDisabled();
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
  });

  it('UIC-FILE-UPLOAD-2.1 hands on the accepted files and, without multiple, only the first', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <FileUpload
        label="Attach"
        acceptedFileTypes={['image/*']}
        allowsMultiple
        onSelect={onSelect}
      />,
    );
    const photo = file('photo.png', 'image/png');
    const notes = file('notes.txt', 'text/plain');
    const icon = file('icon.png', 'image/png');
    await user.upload(chooser(container), [photo, notes, icon]);
    expect(onSelect).toHaveBeenLastCalledWith([photo, icon]);
    rerender(<FileUpload label="Attach" acceptedFileTypes={['image/*']} onSelect={onSelect} />);
    onSelect.mockClear();
    // eslint-disable-next-line testing-library/prefer-user-event -- user.upload keeps only the first file on a single-file input; a browser may still deliver several
    fireEvent.change(chooser(container), { target: { files: [icon, photo] } });
    expect(onSelect).toHaveBeenCalledWith([icon]);
  });

  it.each([false, true])(
    'UIC-FILE-UPLOAD-2.6 UIC-FILE-UPLOAD-2.8 rejects a whole single-file drop (listed=%s)',
    async (listed) => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onReject = vi.fn();
      const validate = vi.fn(() => null);
      const files = listed ? [{ id: 'current', name: 'Current.pdf' }] : [];
      const { container } = render(
        <FileUpload
          variant="dropzone"
          label="Drop one file"
          multipleFileBehavior="reject"
          acceptedFileTypes={['.pdf']}
          files={files}
          validateFile={validate}
          onSelect={onSelect}
          onReject={onReject}
        />,
      );
      expect(chooser(container)).not.toHaveAttribute('multiple');
      expect(chooser(container)).toHaveAttribute('accept', '.pdf');
      const zone = container.querySelector<HTMLElement>('.ui-file-upload__dropzone');
      if (!zone) throw new Error('no drop zone');
      const first = file('First.pdf', 'application/pdf');
      const second = file('Second.txt', 'text/plain');
      const dataTransfer = filesTransfer([first, second]);
      fireEvent.dragEnter(zone, { dataTransfer });
      expect(zone).toHaveAttribute('data-drop-reject', 'true');
      fireEvent.drop(zone, { dataTransfer });
      await waitFor(() =>
        expect(onReject).toHaveBeenCalledWith([
          { file: first, reason: 'count' },
          { file: second, reason: 'count' },
        ]),
      );
      expect(onSelect).not.toHaveBeenCalled();
      expect(validate).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent('2 files are over the file limit.');
      expect(
        [...container.querySelectorAll('.ui-file-upload__file-name')].map(
          (node) => node.textContent,
        ),
      ).toEqual(files.map((entry) => entry.name));
      await user.upload(chooser(container), first);
      expect(onSelect).toHaveBeenCalledExactlyOnceWith([first]);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it.each([{ allowsMultiple: true }, { acceptDirectory: true }])(
    'UIC-FILE-UPLOAD-2.6 preserves multiple-file intake with %j',
    async (mode) => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onReject = vi.fn();
      const { container } = render(
        <FileUpload
          label="Attach"
          multipleFileBehavior="reject"
          {...mode}
          onSelect={onSelect}
          onReject={onReject}
        />,
      );
      const offered = [file('First.txt', 'text/plain'), file('Second.txt', 'text/plain')];
      await user.upload(chooser(container), offered);
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(offered);
      expect(onReject).not.toHaveBeenCalled();
    },
  );

  it('UIC-FILE-UPLOAD-2.6 rejects a complete chooser offer only when requested', () => {
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        multipleFileBehavior="reject"
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const offered = [file('First.txt', 'text/plain'), file('Second.txt', 'text/plain')];
    // eslint-disable-next-line testing-library/prefer-user-event -- user.upload truncates a single-file chooser before its change event
    fireEvent.change(chooser(container), { target: { files: offered } });
    expect(onReject).toHaveBeenCalledExactlyOnceWith(
      offered.map((file) => ({ file, reason: 'count' })),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('UIC-FILE-UPLOAD-2.2 UIC-FILE-UPLOAD-2.3 reports refused files and counts them by reason', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        acceptedFileTypes={['image/*']}
        maxSize={8}
        allowsMultiple
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const small = file('small.png', 'image/png', 4);
    const large = file('large.png', 'image/png', 20);
    const huge = file('huge.png', 'image/png', 30);
    const notes = file('notes.txt', 'text/plain', 2);
    await user.upload(chooser(container), [small, large, huge, notes]);
    expect(onSelect).toHaveBeenCalledWith([small]);
    expect(onReject).toHaveBeenCalledWith([
      { file: large, reason: 'size' },
      { file: huge, reason: 'size' },
      { file: notes, reason: 'type' },
    ]);
    const message = screen.getByRole('alert');
    expect(message.parentElement).toHaveClass('ui-file-upload__rejections', 'ui-inline-error');
    expect(message).toHaveTextContent(
      'notes.txt is not an accepted type. large.png and huge.png are too large.',
    );
    expectHooksMatchSpec(container, 'FILE-UPLOAD', { slots: ['rejections'] });
    await user.upload(chooser(container), [notes, large, huge, notes]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      '2 files are not an accepted type. 2 files are too large.',
    );
    await user.upload(chooser(container), [small]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalledWith([]);
  });

  it('UIC-FILE-UPLOAD-2.4 checks dropped files and marks the drop zone while a drag is over it', async () => {
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload
        variant="dropzone"
        label="Drop files"
        acceptedFileTypes={['.pdf']}
        allowsMultiple
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const zone = container.querySelector<HTMLElement>('.ui-file-upload__dropzone');
    if (!zone) throw new Error('no drop zone');
    const report = file('Report.pdf', 'application/pdf');
    const photo = file('photo.png', 'image/png');
    const dataTransfer = filesTransfer([report, photo], 'Plain text');
    fireEvent.dragEnter(zone, { dataTransfer });
    expect(zone).toHaveAttribute('data-drop-target', 'true');
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
    fireEvent.drop(zone, { dataTransfer });
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith([report]));
    expect(onReject).toHaveBeenCalledWith([{ file: photo, reason: 'type' }]);
    expect(zone).not.toHaveAttribute('data-drop-target');
  });

  it('UIC-FILE-UPLOAD-3.1 UIC-FILE-UPLOAD-2.3 shows and speaks names without their direction overrides', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const name = 'report_\u202Efdp.exe';
    const { container } = render(
      <FileUpload
        label="Attach"
        acceptedFileTypes={['image/*']}
        files={[{ id: 'a', name, size: 2048 }]}
        onSelect={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(screen.getByText('report_fdp.exe').closest('bdi')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Remove report_fdp.exe' })).toBeInTheDocument();
    await user.upload(chooser(container), file(name, 'application/octet-stream', 4));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'report_fdp.exe is not an accepted type.',
    );
  });

  it('UIC-FILE-UPLOAD-3.1 lists the files with their size and upload status', () => {
    const { container } = render(
      <FileUpload label="Add files" files={items} onSelect={() => {}} />,
    );
    // Named by what it holds (the provider's `attachmentList`), not by the command.
    const list = screen.getByRole('list', { name: 'Attachments' });
    expect(list).toHaveClass('ui-file-upload__files');
    const rows = [...container.querySelectorAll('.ui-file-upload__file')];
    expect(rows.map((row) => row.getAttribute('data-status'))).toEqual([
      'selected',
      'uploading',
      'complete',
      'error',
    ]);
    expect(rows.map((row) => row.querySelector('.ui-file-upload__file-name')?.textContent)).toEqual(
      ['Report.pdf', 'Photo.png', 'Notes.txt', 'Map.svg'],
    );
    expect(
      rows.map((row) => row.querySelector('.ui-file-upload__file-size')?.textContent ?? null),
    ).toEqual(['2.0 KB', '1.5 KB', '12 B', null]);
    expectHooksMatchSpec(container, 'FILE-UPLOAD', {
      slots: ['files', 'file', 'file-name', 'file-size', 'file-progress', 'file-error'],
    });
  });

  it('UIC-FILE-UPLOAD-3.2 shows the progress of an uploading file', () => {
    render(<FileUpload label="Attachments" files={items} onSelect={() => {}} />);
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0]).toHaveAccessibleName('Photo.png');
    expect(bars[0]).toHaveAttribute('aria-valuenow', '40');
    expect(bars[0]).toHaveClass('ui-file-upload__file-progress', 'ui-progress-bar');
  });

  it('UIC-FILE-UPLOAD-3.3 shows an upload error as an alert in its row', () => {
    const { container } = render(
      <FileUpload label="Attachments" files={items} onSelect={() => {}} />,
    );
    const error = screen.getByRole('alert');
    expect(error).toHaveTextContent('The server refused the file.');
    expect(error.parentElement).toHaveClass('ui-file-upload__file-error');
    expect(error.closest('.ui-file-upload__file')).toHaveAttribute('data-status', 'error');
    expect(container.querySelector('.ui-file-upload__file-remove')).toBeNull();
  });

  it('UIC-FILE-UPLOAD-3.4 removes a listed file by its id', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const { container } = render(
      <FileUpload label="Attachments" files={items} onRemove={onRemove} onSelect={() => {}} />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Photo.png' });
    expect(remove).toHaveClass('ui-file-upload__file-remove', 'ui-button');
    expect(remove.querySelector('[data-glyph="close"]')).not.toBeNull();
    await user.click(remove);
    expect(onRemove).toHaveBeenCalledWith('b');
    expectHooksMatchSpec(container, 'FILE-UPLOAD', { slots: ['file-remove'] });
  });

  it('UIC-FILE-UPLOAD-3.4 keeps keyboard focus in the upload when a removed file leaves the list', async () => {
    const user = userEvent.setup();
    const { container } = render(<ListingOwner allowsMultiple />);
    await user.upload(chooser(container), [
      file('a.txt', 'text/plain'),
      file('b.txt', 'text/plain'),
      file('c.txt', 'text/plain'),
    ]);
    act(() => screen.getByRole('button', { name: 'Remove b.txt' }).focus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove c.txt' })).toHaveFocus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove a.txt' })).toHaveFocus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Attach' })).toHaveFocus());
  });

  it('UIC-FILE-UPLOAD-3.4 keeps keyboard focus in the upload inside a shadow root', async () => {
    render(
      <ShadowHost name="upload">
        <Owner />
      </ShadowHost>,
    );
    const remove = await waitFor(() =>
      inShadow('upload').getByRole('button', { name: 'Remove Photo.png' }),
    );
    act(() => remove.focus());
    // React Aria presses need its shadow DOM flag, off in unit tests (UIC-PORTAL-1.8).
    // eslint-disable-next-line testing-library/prefer-user-event -- React Aria presses need its shadow DOM flag, off in unit tests
    fireEvent.click(remove);
    await waitFor(() =>
      expect(deepActive()).toBe(
        inShadow('upload').getByRole('button', { name: 'Remove Notes.txt' }),
      ),
    );
  });

  it('UIC-FILE-UPLOAD-4.1 appends the caller class and forwards the id and data attributes', () => {
    const { container } = render(
      <FileUpload
        label="Attach"
        className="caller"
        id="upload"
        data-testid="probe"
        data-variant="other"
        onSelect={() => {}}
      />,
    );
    const element = root(container);
    expect(element).toHaveClass('ui-file-upload', 'caller');
    expect(element).toHaveAttribute('id', 'upload');
    expect(element).toHaveAttribute('data-testid', 'probe');
    expect(element).toHaveAttribute('data-variant', 'button');
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
  });

  it('UIC-FILE-UPLOAD-1.2 lists the count limit in the default description', () => {
    const { container } = render(
      <FileUpload label="Attach" maxSize={1024} maxFiles={3} onSelect={() => {}} />,
    );
    expect(container.querySelector('.ui-file-upload__description')).toHaveTextContent(
      'Up to 1.0 KB · Up to 3 files',
    );
  });

  it('UIC-FILE-UPLOAD-1.5 picks a folder and offers every file in it', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container } = render(
      <FileUpload label="Attach folder" acceptDirectory onSelect={onSelect} />,
    );
    const input = chooser(container);
    expect(input).toHaveAttribute('webkitdirectory');
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    await user.upload(input, [a, b]);
    expect(onSelect).toHaveBeenCalledWith([a, b]);
  });

  it('UIC-FILE-UPLOAD-1.5 reads dropped folders through their subfolders only when asked', async () => {
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    const c = file('c.txt', 'text/plain');
    async function* inner(): AsyncGenerator<DroppedFile | DroppedDirectory> {
      yield fileItem(c);
    }
    async function* outer(): AsyncGenerator<DroppedFile | DroppedDirectory> {
      yield fileItem(b);
      yield { kind: 'directory', name: 'inner', getEntries: inner };
    }
    const items: DroppedItem[] = [
      fileItem(a),
      { kind: 'text' },
      { kind: 'directory', name: 'outer', getEntries: outer },
    ];
    expect(await readDroppedFiles(items, true)).toEqual([a, b, c]);
    expect(await readDroppedFiles(items, false)).toEqual([a]);
  });

  it('UIC-FILE-UPLOAD-1.5 reads a large dropped folder without losing file order', async () => {
    const first = file('first.txt', 'text/plain');
    const last = file('last.txt', 'text/plain');
    async function* getEntries(): AsyncGenerator<DroppedFile> {
      for (let index = 0; index < 200_000; index += 1) {
        const entry = index === 199_999 ? last : first;
        yield { kind: 'file', name: entry.name, type: entry.type, getFile: async () => entry };
      }
    }
    const files = await readDroppedFiles(
      [{ kind: 'directory', name: 'Many files', getEntries }],
      true,
    );
    expect(files).toHaveLength(200_000);
    expect(files[0]).toBe(first);
    expect(files.at(-1)).toBe(last);
  });

  it('UIC-FILE-UPLOAD-2.5 UIC-FILE-UPLOAD-2.6 refuses small files and files past the count limit', async () => {
    const user = userEvent.setup();
    const onReject = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        allowsMultiple
        minSize={2}
        maxFiles={3}
        files={[{ id: 'listed', name: 'Listed.txt' }]}
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const tiny = file('tiny.txt', 'text/plain', 1);
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    const c = file('c.txt', 'text/plain');
    await user.upload(chooser(container), [tiny, a, b, c]);
    expect(onSelect).toHaveBeenCalledWith([a, b]);
    expect(onReject).toHaveBeenCalledWith([
      { file: tiny, reason: 'min-size' },
      { file: c, reason: 'count' },
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'tiny.txt is too small. 1 file is over the file limit.',
    );
  });

  it('UIC-FILE-UPLOAD-2.7 refuses files the owner check rejects, also later, with its message', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        allowsMultiple
        validateFile={requireWide}
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const wide = file('wide.png', 'image/png');
    const narrow = file('narrow.png', 'image/png');
    await user.upload(chooser(container), [wide, narrow]);
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith([wide]));
    expect(onReject).toHaveBeenCalledWith([
      { file: narrow, reason: 'invalid', message: 'Images must be at least 200 pixels wide.' },
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'narrow.png: Images must be at least 200 pixels wide.',
    );
  });

  it('UIC-FILE-UPLOAD-2.6 UIC-FILE-UPLOAD-2.7 keeps overlapping offers with a later check within the count limit', async () => {
    const user = userEvent.setup();
    const onReject = vi.fn();
    const { container } = render(
      <ListingOwner maxFiles={1} validateFile={acceptLater} onReject={onReject} />,
    );
    const a = file('a.txt', 'text/plain');
    const b = file('b.txt', 'text/plain');
    await user.upload(chooser(container), a);
    await user.upload(chooser(container), b);
    await waitFor(() => expect(onReject).toHaveBeenCalledWith([{ file: b, reason: 'count' }]));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('list')).toHaveTextContent('a.txt');
    expect(screen.getByRole('alert')).toHaveTextContent('1 file is over the file limit.');
  });

  it('UIC-FILE-UPLOAD-2.6 counts handed-on files through its own renders until the owner gives a new list', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const props = { label: 'Attach', allowsMultiple: true, maxFiles: 1, onSelect, onReject };
    const view = render(<FileUpload {...props} files={[]} />);
    const one = file('one.txt', 'text/plain');
    const two = file('two.txt', 'text/plain');
    await user.upload(chooser(view.container), one);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith([one]);
    // The owner has not listed one.txt yet; its own status render keeps the count.
    fireEvent.dragEnter(requireDefined(root(view.container)), filesTransfer([two]));
    await user.upload(chooser(view.container), two);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenLastCalledWith([{ file: two, reason: 'count' }]);

    // Listing it: the list counts it once, not twice.
    view.rerender(<FileUpload {...props} files={[{ id: 'one', name: 'one.txt' }]} />);
    await user.upload(chooser(view.container), two);
    expect(onSelect).toHaveBeenCalledTimes(1);
    // Removing or refusing it: a new empty list frees the place.
    view.rerender(<FileUpload {...props} files={[]} />);
    await user.upload(chooser(view.container), two);
    expect(onSelect).toHaveBeenLastCalledWith([two]);
  });

  it.each(['files', 'maxFiles'] as const)(
    'UIC-FILE-UPLOAD-2.6 UIC-FILE-UPLOAD-2.7 respects a smaller capacity from %s before handing on a checked offer',
    async (change) => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onReject = vi.fn();
      let answer!: (message: null) => void;
      const validate = vi.fn((candidate: File) =>
        candidate.name === 'pending.txt'
          ? new Promise<null>((resolve) => {
              answer = resolve;
            })
          : null,
      );
      const props = {
        label: 'Attach',
        allowsMultiple: true,
        maxFiles: 2,
        onSelect,
        onReject,
        validateFile: validate,
      };
      const view = render(<FileUpload {...props} files={[]} />);
      const first = file('first.txt', 'text/plain');
      const pending = file('pending.txt', 'text/plain');
      const queued = file('queued.txt', 'text/plain');
      await user.upload(chooser(view.container), [first, pending]);
      expect(validate).toHaveBeenLastCalledWith(pending, [first]);
      await user.upload(chooser(view.container), queued);
      const files =
        change === 'files'
          ? [
              { id: 'one', name: 'one.txt' },
              { id: 'two', name: 'two.txt' },
            ]
          : [];
      view.rerender(
        <FileUpload {...props} files={files} maxFiles={change === 'maxFiles' ? 0 : 2} />,
      );
      answer(null);
      await waitFor(() =>
        expect(onReject.mock.calls).toEqual([
          [
            [
              { file: first, reason: 'count' },
              { file: pending, reason: 'count' },
            ],
          ],
          [[{ file: queued, reason: 'count' }]],
        ]),
      );
      expect(onSelect).not.toHaveBeenCalled();
    },
  );

  it.each(['files', 'maxFiles'] as const)(
    'UIC-FILE-UPLOAD-2.6 UIC-FILE-UPLOAD-2.7 fills a slot opened by %s in offer order',
    async (change) => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const onReject = vi.fn();
      let answer!: (message: null) => void;
      const validate = vi.fn((candidate: File) =>
        candidate.name === 'pending.txt'
          ? new Promise<null>((resolve) => {
              answer = resolve;
            })
          : null,
      );
      const props = {
        label: 'Attach',
        allowsMultiple: true,
        onSelect,
        onReject,
        validateFile: validate,
      };
      const files = [{ id: 'owner', name: 'owner.txt' }];
      const view = render(<FileUpload {...props} maxFiles={1} files={files} />);
      const first = file('first.txt', 'text/plain');
      const pending = file('pending.txt', 'text/plain');
      await user.upload(chooser(view.container), [first, pending]);
      expect(validate).toHaveBeenLastCalledWith(pending, []);
      view.rerender(
        <FileUpload
          {...props}
          maxFiles={change === 'maxFiles' ? 2 : 1}
          files={change === 'files' ? [] : files}
        />,
      );
      answer(null);
      await waitFor(() => expect(onSelect).toHaveBeenCalledExactlyOnceWith([first]));
      expect(onReject).toHaveBeenCalledExactlyOnceWith([{ file: pending, reason: 'count' }]);
    },
  );

  it('UIC-FILE-UPLOAD-2.7 refuses as unchecked a file whose check throws, behind an offer still waiting', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const onReject = vi.fn();
    let answer!: (message: string | null) => void;
    const validate = (candidate: File) => {
      if (candidate.name === 'slow.txt')
        return new Promise<string | null>((resolve) => {
          answer = resolve;
        });
      if (candidate.name === 'broken.txt') throw new Error('Check failed');
      return null;
    };
    const { container } = render(
      <FileUpload
        label="Attach"
        allowsMultiple
        validateFile={validate}
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const broken = file('broken.txt', 'text/plain');
    const fine = file('fine.txt', 'text/plain');
    await user.upload(chooser(container), [broken, fine]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith([fine]);
    expect(onReject).toHaveBeenCalledExactlyOnceWith([{ file: broken, reason: 'unchecked' }]);
    expect(screen.getByRole('alert')).toHaveTextContent('broken.txt could not be checked.');

    const slow = file('slow.txt', 'text/plain');
    await user.upload(chooser(container), slow);
    await user.upload(chooser(container), broken);
    expect(onReject).toHaveBeenCalledTimes(1);
    await act(async () => answer(null));
    await waitFor(() => expect(onReject).toHaveBeenCalledTimes(2));
    expect(onSelect.mock.calls).toEqual([[[fine]], [[slow]]]);
    expect(onReject).toHaveBeenLastCalledWith([{ file: broken, reason: 'unchecked' }]);
  });

  it('UIC-FILE-UPLOAD-2.7 abandons an offer whose check throws behind one pending at unmount', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const onReject = vi.fn();
    let answer!: (message: string | null) => void;
    const validate = (candidate: File) => {
      if (candidate.name === 'broken.txt') throw new Error('Check failed');
      return new Promise<string | null>((resolve) => {
        answer = resolve;
      });
    };
    const { container, unmount } = render(
      <FileUpload label="Attach" validateFile={validate} onSelect={onSelect} onReject={onReject} />,
    );
    await user.upload(chooser(container), file('slow.txt', 'text/plain'));
    await user.upload(chooser(container), file('broken.txt', 'text/plain'));
    unmount();
    await act(async () => answer(null));
    expect(onSelect).not.toHaveBeenCalled();
    expect(onReject).not.toHaveBeenCalled();
  });

  it('UIC-FILE-UPLOAD-2.7 abandons a pending check when the upload unmounts', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onReject = vi.fn();
    let answer!: (message: string | null) => void;
    const validate = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          answer = resolve;
        }),
    );
    const { container, unmount } = render(
      <FileUpload
        label="Attach"
        allowsMultiple
        validateFile={validate}
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    await user.upload(chooser(container), [
      file('a.txt', 'text/plain'),
      file('later.txt', 'text/plain'),
    ]);
    unmount();
    await act(async () => answer(null));
    expect(validate).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onReject).not.toHaveBeenCalled();
  });

  it.each(['isDisabled', 'isReadOnly'] as const)(
    'UIC-FILE-UPLOAD-1.4 UIC-FILE-UPLOAD-1.6 UIC-FILE-UPLOAD-2.7 abandons pending and queued checks once %s',
    async (lock) => {
      const user = userEvent.setup({ applyAccept: false });
      const onSelect = vi.fn();
      const onReject = vi.fn();
      const answers: Array<(message: string | null) => void> = [];
      const validate = () =>
        new Promise<string | null>((resolve) => {
          answers.push(resolve);
        });
      const props = {
        label: 'Attach',
        allowsMultiple: true,
        validateFile: validate,
        onSelect,
        onReject,
      };
      const { container, rerender } = render(<FileUpload {...props} />);
      await user.upload(chooser(container), [
        file('a.txt', 'text/plain'),
        file('later.txt', 'text/plain'),
      ]);
      await user.upload(chooser(container), file('b.txt', 'text/plain'));
      rerender(<FileUpload {...props} {...{ [lock]: true }} />);
      await act(async () => answers.forEach((resolve) => resolve('Too wide.')));
      expect(onSelect).not.toHaveBeenCalled();
      expect(onReject).not.toHaveBeenCalled();
      rerender(<FileUpload {...props} />);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      // Remaining files in the first offer and the queued offer were never checked.
      expect(answers).toHaveLength(1);
      const c = file('c.txt', 'text/plain');
      await user.upload(chooser(container), c);
      await waitFor(() => expect(answers).toHaveLength(2));
      await act(async () => answers.at(-1)?.(null));
      expect(onSelect).toHaveBeenCalledExactlyOnceWith([c]);
    },
  );

  it('UIC-FILE-UPLOAD-2.7 hands an answer to the callbacks the upload renders with now', async () => {
    const user = userEvent.setup();
    let answer!: (message: string | null) => void;
    const validate = () =>
      new Promise<string | null>((resolve) => {
        answer = resolve;
      });
    const first = vi.fn();
    const second = vi.fn();
    const { container, rerender } = render(
      <FileUpload label="Attach" validateFile={validate} onSelect={first} />,
    );
    const a = file('a.txt', 'text/plain');
    await user.upload(chooser(container), a);
    rerender(<FileUpload label="Attach" validateFile={validate} onSelect={second} />);
    await act(async () => answer(null));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith([a]);
  });

  it('UIC-FILE-UPLOAD-2.3 UIC-FILE-UPLOAD-2.7 refuses a file whose check fails, without an unhandled rejection', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelect = vi.fn();
    const onReject = vi.fn();
    const { container } = render(
      <FileUpload
        label="Attach"
        allowsMultiple
        validateFile={failOffline}
        onSelect={onSelect}
        onReject={onReject}
      />,
    );
    const broken = file('broken.txt', 'text/plain');
    const fine = file('fine.txt', 'text/plain');
    await user.upload(chooser(container), [broken, fine]);
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith([fine]));
    expect(onReject).toHaveBeenCalledWith([{ file: broken, reason: 'unchecked' }]);
    expect(screen.getByRole('alert')).toHaveTextContent('broken.txt could not be checked.');
  });

  it('UIC-FILE-UPLOAD-2.8 checks the first file even when the drag starts with text', () => {
    const { container } = render(
      <FileUpload
        label="Drop an image"
        variant="dropzone"
        acceptedFileTypes={['image/*']}
        onSelect={() => {}}
      />,
    );
    const zone = requireDefined(container.querySelector('.ui-file-upload__dropzone'));
    const transfer = filesTransfer([file('notes.txt', 'text/plain')], 'Note');
    fireEvent.dragEnter(zone, {
      dataTransfer: { ...transfer, items: transfer.items.toReversed() },
    });
    expect(zone).toHaveAttribute('data-drop-reject', 'true');
  });

  it('UIC-FILE-UPLOAD-2.8 says during a drag whether the dragged files would be accepted', () => {
    const { container } = render(
      <FileUpload
        variant="dropzone"
        label="Drop images"
        acceptedFileTypes={['image/*']}
        allowsMultiple
        maxFiles={2}
        onSelect={() => {}}
      />,
    );
    const zone = container.querySelector<HTMLElement>('.ui-file-upload__dropzone');
    if (!zone) throw new Error('no drop zone');
    const photo = file('photo.png', 'image/png');
    fireEvent.dragEnter(zone, { dataTransfer: filesTransfer([photo]) });
    expect(zone).toHaveAttribute('data-drop-accept', 'true');
    expect(zone).not.toHaveAttribute('data-drop-reject');
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
    fireEvent.dragLeave(zone, { dataTransfer: filesTransfer([photo]) });
    expect(zone).not.toHaveAttribute('data-drop-accept');
    const notes = file('notes.txt', 'text/plain');
    fireEvent.dragEnter(zone, { dataTransfer: filesTransfer([photo, notes]) });
    expect(zone).toHaveAttribute('data-drop-reject', 'true');
    fireEvent.dragLeave(zone, { dataTransfer: filesTransfer([photo, notes]) });
    fireEvent.dragEnter(zone, { dataTransfer: filesTransfer([photo, photo, photo]) });
    expect(zone).toHaveAttribute('data-drop-reject', 'true');
    expectHooksMatchSpec(container, 'FILE-UPLOAD');
  });

  describe('previews', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('UIC-FILE-UPLOAD-3.5 shows image thumbnails and revokes their temporary URLs', async () => {
      const createObjectURL = vi.fn(() => 'blob:photo');
      const revokeObjectURL = vi.fn<(url: string) => void>();
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
      const photo = file('photo.png', 'image/png');
      const listed: FileUploadItem[] = [
        { id: 'photo', name: 'photo.png', file: photo },
        { id: 'notes', name: 'notes.txt', file: file('notes.txt', 'text/plain') },
        { id: 'old', name: 'old.png', previewUrl: '/thumbs/old.png' },
      ];
      const { container, unmount } = render(
        <FileUpload label="Attachments" files={listed} onSelect={() => {}} />,
      );
      const previews = [
        ...container.querySelectorAll<HTMLImageElement>('.ui-file-upload__file-preview'),
      ];
      expect(previews.map((image) => image.getAttribute('src'))).toEqual([
        'blob:photo',
        '/thumbs/old.png',
      ]);
      expect(previews[0]).toHaveAttribute('alt', '');
      expect(createObjectURL).toHaveBeenCalledWith(photo);
      expectHooksMatchSpec(container, 'FILE-UPLOAD', { slots: ['file-preview'] });
      unmount();
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:photo'));
    });

    it('UIC-FILE-UPLOAD-3.5 loads thumbnails lazily and shows the type glyph once one fails', () => {
      const listed: FileUploadItem[] = [
        { id: 'scan', name: 'scan.heic', type: 'image/heic', previewUrl: '/thumbs/scan.heic' },
      ];
      const { container, rerender } = render(
        <FileUpload label="Attachments" files={listed} onSelect={() => {}} />,
      );
      const preview = elementOf(
        container.querySelector('.ui-file-upload__file-preview'),
        'HTMLImageElement',
      );
      expect(preview).toHaveAttribute('loading', 'lazy');
      expect(preview).toHaveAttribute('decoding', 'async');
      fireEvent.error(preview);
      expect(container.querySelector('.ui-file-upload__file-preview')).toBeNull();
      expect(container.querySelector('.ui-file-upload__file-icon')).toHaveAttribute(
        'data-glyph',
        'file-image',
      );
      rerender(
        <FileUpload
          label="Attachments"
          files={[{ ...requireDefined(listed[0]), previewUrl: '/thumbs/scan.jpg' }]}
          onSelect={() => {}}
        />,
      );
      expect(container.querySelector('.ui-file-upload__file-preview')).toHaveAttribute(
        'src',
        '/thumbs/scan.jpg',
      );
    });

    it('UIC-FILE-UPLOAD-3.5 revokes every thumbnail URL it creates, through a Strict Mode remount', () => {
      let created = 0;
      const createObjectURL = vi.fn(() => {
        created += 1;
        return `blob:photo-${created}`;
      });
      const revokeObjectURL = vi.fn<(url: string) => void>();
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
      const listed: FileUploadItem[] = [
        { id: 'photo', name: 'photo.png', file: file('photo.png', 'image/png') },
      ];
      const { container, unmount } = render(
        <StrictMode>
          <FileUpload label="Attachments" files={listed} onSelect={() => {}} />
        </StrictMode>,
      );
      const shown = container.querySelector('.ui-file-upload__file-preview')?.getAttribute('src');
      expect(shown).toBe(`blob:photo-${created}`);
      expect(revokeObjectURL).not.toHaveBeenCalledWith(shown);
      unmount();
      // Each address made after a commit is released by that effect's cleanup, none left behind.
      const urls = Array.from({ length: created }, (_, index) => `blob:photo-${index + 1}`);
      expect(new Set(revokeObjectURL.mock.calls.map(([url]) => url))).toEqual(new Set(urls));
      expect(revokeObjectURL).toHaveBeenCalledTimes(created);
    });
  });

  it('UIC-FILE-UPLOAD-4.2 takes part in a form: named, required and invalid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    const { container, rerender } = render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent)}>
        <FileUpload label="Attach" name="attachments" isRequired onSelect={() => {}} />
        <button type="submit">Send</button>
      </form>,
    );
    const root = container.querySelector('.ui-file-upload');
    expect(root).toHaveAttribute('data-required', 'true');
    const hidden = container.querySelector<HTMLInputElement>('input[name="attachments"]');
    expect(hidden).toHaveAttribute('type', 'file');
    expect(hidden).toHaveAttribute('hidden');
    expect(hidden).toBeRequired();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).not.toHaveBeenCalled();
    const error = container.querySelector('.ui-file-upload__error');
    expect(error).toHaveTextContent('A value is required.');
    expect(root).toHaveAttribute('data-invalid', 'true');
    const command = screen.getByRole('button', { name: 'Attach' });
    expect(command).toHaveFocus();
    expect(command).toHaveAccessibleDescription('A value is required.');
    expectHooksMatchSpec(container, 'FILE-UPLOAD', { slots: ['error'] });
    rerender(
      <form>
        <FileUpload
          label="Attach"
          name="attachments"
          isRequired
          files={[{ id: 'a', name: 'a.txt' }]}
          onSelect={() => {}}
        />
      </form>,
    );
    expect(container.querySelector('.ui-file-upload__error')).toBeNull();
    expect(container.querySelector('input[name="attachments"]')).not.toBeRequired();
    rerender(
      <FileUpload
        label="Attach"
        isInvalid
        errorMessage="Attach the signed form."
        onSelect={() => {}}
      />,
    );
    expect(container.querySelector('.ui-file-upload__error')).toHaveTextContent(
      'Attach the signed form.',
    );
    expect(container.querySelector('.ui-file-upload')).toHaveAttribute('data-invalid', 'true');
    expect(container.querySelector('input[type="file"][hidden]')).toBeNull();
  });

  it('UIC-FILE-UPLOAD-4.2 leaves a disabled or read-only upload out of form validation', () => {
    const listed = [{ id: 'a', name: 'a.txt', file: file('a.txt', 'text/plain') }];
    render(
      <>
        <form aria-label="Disabled">
          <FileUpload label="Attach" name="docs" isRequired isDisabled onSelect={() => {}} />
        </form>
        <form aria-label="Disabled with files">
          <FileUpload label="Attach" name="docs" isDisabled files={listed} onSelect={() => {}} />
        </form>
        <form aria-label="Read-only">
          <FileUpload label="Attach" name="docs" isRequired isReadOnly onSelect={() => {}} />
        </form>
      </>,
    );
    expect(screen.getByRole('form', { name: 'Disabled' })).toBeValid();
    const withFiles = screen.getByRole('form', { name: 'Disabled with files' });
    expect(withFiles.querySelector('input[name="docs"]')).toBeDisabled();
    expect(new FormData(elementOf(withFiles, 'HTMLFormElement')).getAll('docs')).toEqual([]);
    expect(screen.getByRole('form', { name: 'Read-only' })).toBeValid();
  });

  it('UIC-FILE-UPLOAD-4.2 clears the required error until an empty replacement is submitted', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <form>
        <ListingOwner name="attachments" isRequired />
        <button type="submit">Send</button>
      </form>,
    );
    const send = screen.getByRole('button', { name: 'Send' });
    const command = screen.getByRole('button', { name: 'Attach' });
    await user.click(send);
    expect(command).toHaveAccessibleDescription('A value is required.');
    await user.upload(chooser(container), file('Report.pdf', 'application/pdf'));
    expect(screen.queryByText('A value is required.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Report.pdf' }));
    expect(screen.queryByText('A value is required.')).not.toBeInTheDocument();

    await user.click(send);
    expect(command).toHaveFocus();
    expect(command).toHaveAccessibleDescription('A value is required.');
  });

  it('UIC-FILE-UPLOAD-4.2 submits the listed files with the form the input belongs to now', () => {
    // Without DataTransfer the input holds no files, so form data is filled from the list.
    vi.stubGlobal('DataTransfer', undefined);
    const listed = [{ id: 'a', name: 'a.txt', file: file('a.txt', 'text/plain') }];
    render(
      <>
        <form aria-label="First">
          <FileUpload label="Attach" name="docs" files={listed} onSelect={() => {}} />
        </form>
        <form id="second-owner" aria-label="Second" />
      </>,
    );
    expect(submitted('First')).toHaveLength(1);
    document.querySelector('input[name="docs"]')?.setAttribute('form', 'second-owner');
    expect(submitted('First')).toEqual([]);
    expect(submitted('Second')).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('UIC-FILE-UPLOAD-4.2 submits the listed files with a form inside a shadow root', () => {
    vi.stubGlobal('DataTransfer', undefined);
    const listed = [{ id: 'a', name: 'sample.txt', file: file('sample.txt', 'text/plain') }];
    render(
      <ShadowHost name="panel">
        <form>
          <FileUpload label="Attach" name="attachment" files={listed} onSelect={() => {}} />
        </form>
      </ShadowHost>,
    );
    const form = elementOf(shadowRootOf('panel').querySelector('form'), 'HTMLFormElement');
    const formData = new FormData(form);
    form.dispatchEvent(Object.assign(new Event('formdata'), { formData }));
    expect(fileEntries(formData, 'attachment').map((file) => file.name)).toEqual(['sample.txt']);
    vi.unstubAllGlobals();
  });

  it('UIC-FILE-UPLOAD-4.2 sets the form input files again only when the listed files change', () => {
    const transfers = vi.fn();
    class CountingTransfer {
      readonly held: File[] = [];
      readonly items = { add: (entry: File) => this.held.push(entry) };
      constructor() {
        transfers();
      }
      get files() {
        return this.held;
      }
    }
    vi.stubGlobal('DataTransfer', CountingTransfer);
    const assigned = new WeakMap<HTMLInputElement, unknown>();
    vi.spyOn(HTMLInputElement.prototype, 'files', 'get').mockImplementation(function (
      this: HTMLInputElement,
    ) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the stand-in list holds the files the input was given, read by index and length as a FileList
      return (assigned.get(this) ?? []) as FileList;
    });
    vi.spyOn(HTMLInputElement.prototype, 'files', 'set').mockImplementation(function (
      this: HTMLInputElement,
      value: FileList | null,
    ) {
      assigned.set(this, value);
    });
    try {
      const a = file('a.txt', 'text/plain');
      const b = file('b.txt', 'text/plain');
      const listing = (progress: number, extra: FileUploadItem[] = []) => (
        <FileUpload
          label="Attach"
          name="docs"
          files={[{ id: 'a', name: 'a.txt', file: a, progress }, ...extra]}
          onSelect={() => {}}
        />
      );
      const { rerender } = render(listing(10));
      expect(transfers).toHaveBeenCalledTimes(1);
      rerender(listing(20));
      rerender(listing(30));
      expect(transfers).toHaveBeenCalledTimes(1);
      rerender(listing(40, [{ id: 'b', name: 'b.txt', file: b }]));
      expect(transfers).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
