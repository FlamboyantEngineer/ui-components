import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { provideObjectUrls } from '../../../test/missing-features.js';
import { createEngine, renderReady, type TestEngineOptions } from '../../../test/pdf-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';

const encoder = new TextEncoder();

const files: TestEngineOptions = {
  attachments: {
    'bracket.step': {
      filename: 'bracket.step',
      description: 'Bracket model',
      content: encoder.encode('ISO-10303-21;'),
    },
    'notes.txt': { filename: 'notes.txt', content: encoder.encode('Torque to 9 N m.') },
  },
  pins: [
    {
      fileId: 'attachmentRef:7R',
      filename: 'fixture.stl',
      description: 'Fixture',
      content: encoder.encode('solid fixture'),
      pageIndex: 0,
      rect: [40, 500, 60, 520],
    },
  ],
};

const renderModel = (file: { name: string }) => <p>Model {file.name}</p>;

let urls: ReturnType<typeof provideObjectUrls>;

beforeEach(() => {
  urls = provideObjectUrls();
});

async function openAttachmentsTab() {
  await userEvent.click(screen.getByRole('button', { name: 'Sidebar' }));
  const tab = screen.getByRole('tab', { name: 'Attachments' });
  await waitFor(() => expect(tab).not.toHaveAttribute('aria-disabled'));
  await userEvent.click(tab);
  return screen.getByRole('list', { name: 'Attachments' });
}

describe('PdfViewer attached files', () => {
  it('UIC-PDF-VIEWER-12.1 UIC-PDF-VIEWER-12.2 reads the files once open and lists them with their descriptions', async () => {
    const engine = createEngine(files);
    await renderReady({}, engine);
    const list = await openAttachmentsTab();
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'bracket.stepBracket model',
      'notes.txt',
      'fixture.stlFixture',
    ]);
    expect(within(list).getByRole('button', { name: 'Download bracket.step' })).toBeInTheDocument();
    expect(engine.pdf.getAttachmentContent).not.toHaveBeenCalled();
  });

  it('UIC-PDF-VIEWER-12.4 shows a file in place of the pages and Back returns to them', async () => {
    const renderAttachment = vi.fn((file: { name: string; bytes: Uint8Array }) => (
      <p>
        {file.name}: {new TextDecoder().decode(file.bytes)}
      </p>
    ));
    const view = await renderReady({ renderAttachment }, createEngine(files));
    const list = await openAttachmentsTab();
    const row = within(list).getByRole('button', { name: /^bracket\.step/ });
    await userEvent.click(row);

    const section = await screen.findByRole('region', { name: 'bracket.step' });
    expect(await within(section).findByText('bracket.step: ISO-10303-21;')).toBeInTheDocument();
    expect(renderAttachment).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'bracket.step', kind: 'model', url: 'blob:local-1' }),
    );
    const back = within(section).getByRole('button', { name: 'Back to Report' });
    expect(back).toHaveFocus();
    const stage = requireDefined(view.container.querySelector('.ui-pdf-viewer__stage'));
    expect(stage).toHaveAttribute('hidden');
    expect(view.container.querySelector('.ui-pdf-viewer__toolbar')).toHaveAttribute('hidden');
    expectHooksMatchSpec(view.container, 'PDF-VIEWER', {
      slots: ['attachment-view', 'attachment-bar', 'attachment-name', 'attachment-content'],
    });

    await userEvent.click(back);
    expect(screen.queryByRole('region', { name: 'bracket.step' })).not.toBeInTheDocument();
    expect(stage).not.toHaveAttribute('hidden');
    await waitFor(() => expect(row).toHaveFocus());
  });

  it('UIC-PDF-VIEWER-12.4 shows that a file the caller does not draw has no preview', async () => {
    await renderReady({ renderAttachment: () => null }, createEngine(files));
    const list = await openAttachmentsTab();
    await userEvent.click(within(list).getByRole('button', { name: /^notes\.txt/ }));
    expect(await screen.findByText("notes.txt can't be shown here.")).toBeInTheDocument();
  });

  it('UIC-PDF-VIEWER-12.4 opens an attached PDF in a nested viewer with the same engine', async () => {
    const engine = createEngine({
      attachments: {
        'sheet.pdf': { filename: 'sheet.pdf', content: new Uint8Array([37, 80, 68, 70]) },
      },
    });
    await renderReady({}, engine);
    const list = await openAttachmentsTab();
    await userEvent.click(within(list).getByRole('button', { name: /^sheet\.pdf/ }));
    const section = await screen.findByRole('region', { name: 'sheet.pdf' });
    expect(await within(section).findByRole('document', { name: 'sheet.pdf' })).toBeInTheDocument();
    expect(engine.getDocument).toHaveBeenLastCalledWith({ data: new Uint8Array([37, 80, 68, 70]) });
  });

  it('UIC-PDF-VIEWER-12.3 opens a pinned file from the button over its pin', async () => {
    const view = await renderReady({ renderAttachment: renderModel }, createEngine(files));
    const pin = screen.getByRole('button', { name: 'Open attachment fixture.stl' });
    const spot = requireDefined(pin.parentElement);
    expect(spot).toHaveClass('ui-pdf-viewer__attachment-pin');
    expect(spot.parentElement).toHaveClass('ui-pdf-viewer__attachment-pins');
    // The pin's top-left corner at (40, 520) in user space, on a 595-point page at 100%.
    const scale = 96 / 72;
    expect(spot.style.left).toBe(`${40 * scale}px`);
    expect(spot.style.top).toBe(`${(595 - 520) * scale}px`);
    expect(spot.style.width).toBe(`${20 * scale}px`);
    expect(view.container.querySelectorAll('.ui-pdf-viewer__attachment-pin')).toHaveLength(1);

    await userEvent.click(pin);
    expect(await screen.findByText('Model fixture.stl')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to Report' }));
    await waitFor(() => expect(pin).toHaveFocus());
  });

  it('UIC-PDF-VIEWER-12.5 saves a file under its name and reports a failed read', async () => {
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    const engine = createEngine(files);
    const onAttachmentError = vi.fn();
    await renderReady({ onAttachmentError }, engine);
    const list = await openAttachmentsTab();
    await userEvent.click(within(list).getByRole('button', { name: 'Download bracket.step' }));
    await waitFor(() => expect(clicked).toHaveLength(1));
    expect(requireDefined(clicked[0]).download).toBe('bracket.step');
    expect([...urls.made.values()].at(-1)).toMatchObject({ type: 'model/step' });

    const failure = new Error('Unreadable');
    engine.pdf.getAttachmentContent.mockRejectedValueOnce(failure);
    await userEvent.click(within(list).getByRole('button', { name: /^notes\.txt/ }));
    await waitFor(() =>
      expect(onAttachmentError).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'notes.txt' }),
        failure,
      ),
    );
    const section = screen.getByRole('region', { name: 'notes.txt' });
    await userEvent.click(within(section).getByRole('button', { name: 'Retry' }));
    expect(await within(section).findByText("notes.txt can't be shown here.")).toBeInTheDocument();
    expect(engine.pdf.getAttachmentContent).toHaveBeenCalledTimes(3);
  });

  it('UIC-PDF-VIEWER-12.2 UIC-PDF-VIEWER-12.3 UIC-PDF-VIEWER-12.4 shows a name without its direction overrides and saves it as given', async () => {
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    const name = 'invoice\u202Efdp.exe';
    const content = encoder.encode('MZ');
    await renderReady(
      { renderAttachment: () => null },
      createEngine({
        pins: [{ fileId: 'pin', filename: name, content, pageIndex: 0, rect: [40, 500, 60, 520] }],
      }),
    );
    expect(
      screen.getByRole('button', { name: 'Open attachment invoicefdp.exe' }),
    ).toBeInTheDocument();
    const list = await openAttachmentsTab();
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(/^invoicefdp\.exe$/);
    await userEvent.click(within(list).getByRole('button', { name: 'Download invoicefdp.exe' }));
    await waitFor(() => expect(clicked).toHaveLength(1));
    expect(requireDefined(clicked[0]).download).toBe(name);

    await userEvent.click(within(list).getByRole('button', { name: /^invoicefdp\.exe/ }));
    const section = await screen.findByRole('region', { name: 'invoicefdp.exe' });
    expect(within(section).getByRole('button', { name: 'Download invoicefdp.exe' })).toBeVisible();
    expect(await within(section).findByText("invoicefdp.exe can't be shown here.")).toBeVisible();
    expect(section.querySelector('.ui-pdf-viewer__attachment-name')).toHaveTextContent(
      /^invoicefdp\.exe$/,
    );
  });
});
