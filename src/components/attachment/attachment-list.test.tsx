import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRootProps } from '../../../test/root-props.js';
import { deepActive, inShadow, ShadowHost } from '../../../test/shadow-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import { type AttachmentData, AttachmentList } from './attachment.js';

const attachments: AttachmentData[] = [
  { id: 'harbour', name: 'Harbour.png', mediaType: 'image/png', url: '/files/harbour.png' },
  { id: 'menu', name: 'Menu.pdf', mediaType: 'application/pdf', size: 2048, url: '/m.pdf' },
  {
    id: 'tower',
    name: 'Tower.jpg',
    mediaType: 'image/jpeg',
    url: '/files/tower.jpg',
    thumbnailUrl: '/files/tower-small.jpg',
  },
  { id: 'notes', name: 'Notes.txt', mediaType: 'text/plain', status: 'error', error: 'Too large' },
];

function items(container: HTMLElement) {
  return Array.from(container.querySelectorAll('.ui-attachment-list__item'));
}

/** A composer-style owner that drops an attachment when its remove button is pressed. */
function Composer({ initial, keepList }: { initial: AttachmentData[]; keepList: boolean }) {
  const [listed, setListed] = useState(initial);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const list = (
    <AttachmentList
      attachments={listed}
      finalFocus={inputRef}
      onRemove={(id) => setListed((current) => current.filter((item) => item.id !== id))}
    />
  );
  return (
    <>
      {keepList || listed.length > 0 ? list : null}
      <textarea ref={inputRef} aria-label="Message" />
    </>
  );
}

/** The picture in the preview button of `Soup.png`. */
function soupImage() {
  const button = screen.getByRole('button', { name: 'View Soup.png' });
  return requireDefined(button.querySelector('img') ?? undefined);
}

describe('AttachmentList', () => {
  it('UIC-ATTACHMENT-2.1 lists the attachments in order under the default name', () => {
    const { container } = render(<AttachmentList attachments={attachments} />);
    const list = screen.getByRole('list', { name: 'Attachments' });
    expect(list).toHaveClass('ui-attachment-list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(
      items(container).map((item) => item.firstElementChild?.getAttribute('data-kind')),
    ).toEqual(['image', 'pdf', 'image', 'text']);
    expectHooksMatchSpec(container, 'ATTACHMENT', { slots: ['item', 'preview', 'icon'] });
  });

  it('UIC-ATTACHMENT-2.1 takes the owner name and renders nothing when empty', () => {
    const { container, rerender } = render(
      <>
        <h3 id="files-heading">Shared files</h3>
        <AttachmentList attachments={attachments} aria-labelledby="files-heading" />
      </>,
    );
    expect(screen.getByRole('list', { name: 'Shared files' })).not.toHaveAttribute('aria-label');
    rerender(<AttachmentList attachments={attachments} aria-label="Files to send" />);
    expect(screen.getByRole('list', { name: 'Files to send' })).toBeInTheDocument();
    rerender(<AttachmentList attachments={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('UIC-ATTACHMENT-1.6 hands each download to the host by the attachment id', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    render(<AttachmentList attachments={attachments} onDownload={onDownload} />);
    expect(screen.queryByRole('link', { name: /^Download/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download Menu.pdf' }));
    expect(onDownload).toHaveBeenCalledWith(attachments[1]?.id);
  });

  it('UIC-ATTACHMENT-2.2 hands viewer downloads to the host for the current image', async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    render(<AttachmentList attachments={attachments} onDownload={onDownload} />);
    await user.click(screen.getByRole('button', { name: 'View Harbour.png' }));
    const dialog = await screen.findByRole('dialog', { name: 'Harbour.png' });
    await user.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).queryByRole('link', { name: /Download/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Download Tower.jpg' }));
    expect(onDownload).toHaveBeenCalledExactlyOnceWith('tower');
  });

  it('UIC-ATTACHMENT-2.2 omits failed thumbnails until the host replaces the address', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AttachmentList attachments={attachments} />);
    const thumbnail = screen
      .getByRole('button', { name: 'View Harbour.png' })
      .querySelector('.ui-attachment__thumbnail');
    if (!thumbnail) throw new Error('Expected a preview thumbnail');
    fireEvent.error(thumbnail);
    expect(screen.getByText('Harbour.png')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View Tower.jpg' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tower.jpg' });
    expect(within(dialog).queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument();
    const repaired = attachments.map((file) =>
      file.id === 'harbour' ? { ...file, thumbnailUrl: '/fresh.png' } : file,
    );
    rerender(<AttachmentList attachments={repaired} />);
    expect(within(dialog).getByText('2 of 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Previous' }));
    expect(dialog).toHaveAccessibleName('Harbour.png');
  });

  it('UIC-ATTACHMENT-2.1 keeps every control in the Tab order, in reading order', async () => {
    const user = userEvent.setup();
    render(<AttachmentList attachments={attachments} onRemove={() => {}} onRetry={() => {}} />);
    const names: string[] = [];
    for (let step = 0; step < 9; step += 1) {
      await user.tab();
      names.push(document.activeElement?.getAttribute('aria-label') ?? '');
    }
    expect(names).toEqual([
      'View Harbour.png',
      'Download Harbour.png',
      'Remove Harbour.png',
      'Download Menu.pdf',
      'Remove Menu.pdf',
      'View Tower.jpg',
      'Download Tower.jpg',
      'Remove Tower.jpg',
      '',
    ]);
    expect(document.activeElement).toHaveTextContent('Retry');
  });

  it('UIC-ATTACHMENT-2.2 opens the media viewer on the pressed image with the other images', async () => {
    const user = userEvent.setup();
    render(<AttachmentList attachments={attachments} />);
    expect(screen.queryByRole('button', { name: 'View Menu.pdf' })).not.toBeInTheDocument();
    const opener = screen.getByRole('button', { name: 'View Tower.jpg' });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Tower.jpg' });
    expect(within(dialog).getByText('2 of 2')).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'Tower.jpg' })).toHaveAttribute(
      'src',
      '/files/tower.jpg',
    );
    expect(within(dialog).getByRole('link', { name: 'Download Tower.jpg' })).toHaveAttribute(
      'href',
      '/files/tower.jpg',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Previous' }));
    expect(await screen.findByRole('dialog', { name: 'Harbour.png' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('UIC-ATTACHMENT-2.3 passes the attachment id to onRemove and onRetry', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onRetry = vi.fn();
    render(<AttachmentList attachments={attachments} onRemove={onRemove} onRetry={onRetry} />);
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: 'Remove Menu.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('menu');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledWith('notes');
  });

  it('UIC-ATTACHMENT-2.4 moves the focus to the next attachment, the previous one, then the composer', async () => {
    const user = userEvent.setup();
    render(<Composer initial={attachments.slice(0, 3)} keepList />);
    act(() => screen.getByRole('button', { name: 'Remove Menu.pdf' }).focus());
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove Tower.jpg' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove Harbour.png' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
  });

  it('UIC-ATTACHMENT-2.4 sends the focus to the composer when the owner stops rendering the list', async () => {
    const user = userEvent.setup();
    render(<Composer initial={attachments.slice(1, 2)} keepList={false} />);
    await user.click(screen.getByRole('button', { name: 'Remove Menu.pdf' }));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
  });

  it('UIC-ATTACHMENT-2.4 moves the focus to the next attachment inside a shadow root', async () => {
    render(
      <ShadowHost name="composer">
        <Composer initial={attachments.slice(0, 3)} keepList />
      </ShadowHost>,
    );
    const remove = await waitFor(() =>
      inShadow('composer').getByRole('button', { name: 'Remove Menu.pdf' }),
    );
    act(() => remove.focus());
    // React Aria presses need its shadow DOM flag, off in unit tests (UIC-PORTAL-1.8).
    // eslint-disable-next-line testing-library/prefer-user-event -- React Aria presses need its shadow DOM flag, off in unit tests
    fireEvent.click(remove);
    await waitFor(() =>
      expect(deepActive()).toBe(
        inShadow('composer').getByRole('button', { name: 'Remove Tower.jpg' }),
      ),
    );
  });

  it('UIC-ATTACHMENT-2.5 appends the caller class and forwards the id and data attributes', () => {
    const root = expectRootProps(
      (props) => <AttachmentList {...props} attachments={attachments} />,
      'ui-attachment-list',
      'ATTACHMENT',
    );
    expect(root).toBe(screen.getByRole('list'));
  });

  it('UIC-ATTACHMENT-2.2 keeps an image whose thumbnail fails in the gallery through its file', async () => {
    const user = userEvent.setup();
    const sent = {
      id: 'soup',
      name: 'Soup.png',
      mediaType: 'image/png',
      url: 'https://example.com/soup.png',
      thumbnailUrl: 'blob:local-1',
    };
    render(<AttachmentList attachments={[sent]} />);
    expect(soupImage()).toHaveAttribute('src', sent.thumbnailUrl);
    fireEvent.error(soupImage());
    expect(soupImage()).toHaveAttribute('src', sent.url);
    await user.click(screen.getByRole('button', { name: 'View Soup.png' }));
    const dialog = await screen.findByRole('dialog', { name: 'Soup.png' });
    expect(within(dialog).getByRole('img', { name: 'Soup.png' })).toHaveAttribute('src', sent.url);
    await user.keyboard('{Escape}');
    fireEvent.error(soupImage());
    expect(screen.queryByRole('button', { name: 'View Soup.png' })).not.toBeInTheDocument();
    expect(screen.getByText('Soup.png')).toBeInTheDocument();
  });
});
