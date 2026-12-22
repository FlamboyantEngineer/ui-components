import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { ChatPart, ChatTextFormat } from '../chat/chat-part.js';
import { ChatParts } from '../chat/chat-parts.js';
import { MessageReference, type MessageReferenceResolver } from './message-reference.js';

const glyph = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" />
  </svg>
);

const linksOf = (id: string) => [
  { label: 'Open in diagram editor', icon: glyph, href: `/records/${id}/diagram` },
  { label: 'Open in text editor', icon: glyph, href: `/records/${id}/text`, isExternal: true },
];

function expectLinksMenu(menu: HTMLElement, id: string) {
  const items = within(menu).getAllByRole('menuitem');
  expect(items.map((item) => item.textContent.trim())).toEqual([
    'Open in diagram editor',
    'Open in text editor (opens in a new tab)',
  ]);
  expect(items.map((item) => item.getAttribute('href'))).toEqual([
    `/records/${id}/diagram`,
    `/records/${id}/text`,
  ]);
  expect(items.every((item) => item.querySelector('svg') !== null)).toBe(true);
}

describe('MessageReference link presentation', () => {
  it('UIC-MESSAGE-COMPOSER-10.7 draws the reference as link text with no icons or buttons', () => {
    const { container } = render(
      <MessageReference
        label="NOTE-4"
        name="Packing list"
        icon={glyph}
        variant="link"
        links={linksOf('note-4')}
        linksMenuLabel="Open in…"
        description="Shared"
        onRemove={() => {}}
      />,
    );
    const link = screen.getByRole('link', { name: 'NOTE-4 Packing list' });
    expect(link).toHaveClass('ui-link');
    expect(link).toHaveAttribute('aria-haspopup', 'menu');
    expect(link).toHaveAttribute('aria-expanded', 'false');
    const root = container.querySelector('.ui-message-reference');
    expect(root).toHaveAttribute('data-variant', 'link');
    expect(root?.textContent).toBe('NOTE-4 Packing list Shared');
    expect(root?.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', { slots: ['content', 'description'] });
  });

  it('UIC-MESSAGE-COMPOSER-10.7 opens the same links menu on a click and a secondary click', async () => {
    const user = userEvent.setup();
    render(
      <MessageReference
        label="NOTE-4"
        variant="link"
        links={linksOf('note-4')}
        linksMenuLabel="Open in…"
      />,
    );
    const link = screen.getByRole('link', { name: 'NOTE-4' });
    await user.click(link);
    expectLinksMenu(await screen.findByRole('menu', { name: 'Open in…' }), 'note-4');
    expect(link).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.pointer({ keys: '[MouseRight]', target: link });
    expectLinksMenu(await screen.findByRole('menu', { name: 'Open in…' }), 'note-4');
  });

  it('UIC-MESSAGE-COMPOSER-10.7 opens the menu with Enter and returns focus on Escape', async () => {
    const user = userEvent.setup();
    render(<MessageReference label="NOTE-4" variant="link" links={linksOf('note-4')} />);
    await user.tab();
    const link = screen.getByRole('link', { name: 'NOTE-4' });
    expect(link).toHaveFocus();
    await user.keyboard('{Enter}');
    const menu = await screen.findByRole('menu', { name: 'NOTE-4' });
    expect(within(menu).getAllByRole('menuitem')[0]).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(link).toHaveFocus());
  });

  it('UIC-MESSAGE-COMPOSER-10.7 opens nothing when a drag selects the text', async () => {
    const user = userEvent.setup();
    render(<MessageReference label="NOTE-4" variant="link" links={linksOf('note-4')} />);
    const link = screen.getByRole('link', { name: 'NOTE-4' });
    await user.pointer([
      { keys: '[MouseLeft>]', target: link, offset: 0 },
      { target: link, offset: 4 },
      { keys: '[/MouseLeft]', target: link, offset: 4 },
    ]);
    expect(document.getSelection()?.toString()).toBe('NOTE');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('UIC-MESSAGE-COMPOSER-10.7 leaves the focus order while pressed and focuses itself on the click that opens the menu', async () => {
    const user = userEvent.setup();
    render(<MessageReference label="NOTE-4" variant="link" links={linksOf('note-4')} />);
    const link = screen.getByRole('link', { name: 'NOTE-4' });
    await user.pointer({ keys: '[MouseLeft>]', target: link });
    expect(link).not.toHaveAttribute('tabindex');
    await user.pointer({ keys: '[/MouseLeft]', target: link });
    expect(link).toHaveAttribute('tabindex', '0');
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(link).toHaveFocus());
  });

  it('UIC-MESSAGE-COMPOSER-10.7 follows href as a plain link without links, and is text without either', () => {
    const { rerender } = render(<MessageReference label="NOTE-4" variant="link" href="/n/4" />);
    const link = screen.getByRole('link', { name: 'NOTE-4' });
    expect(link).toHaveAttribute('href', '/n/4');
    expect(link).not.toHaveAttribute('aria-haspopup');
    rerender(<MessageReference label="NOTE-4" variant="link" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('NOTE-4')).toBeInTheDocument();
  });

  it('UIC-MESSAGE-COMPOSER-10.7 keeps a paragraph of several references readable as one text', () => {
    render(
      <p>
        Compare <MessageReference label="SKETCH-3" variant="link" links={linksOf('sketch-3')} />{' '}
        with <MessageReference label="PLAN-7" variant="link" links={linksOf('plan-7')} /> today.
      </p>,
    );
    expect(screen.getByText(/^Compare/)).toHaveTextContent('Compare SKETCH-3 with PLAN-7 today.');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'SKETCH-3',
      'PLAN-7',
    ]);
  });
});

const getReference: MessageReferenceResolver = ({ id }) => ({
  variant: 'link',
  href: `/records/${id}`,
  links: linksOf(id),
  linksMenuLabel: 'Open in…',
});

function partWith(format: ChatTextFormat): ChatPart[] {
  const text = 'Compare SKETCH-3 with **PLAN-7** today';
  const token = (label: string, id: string) => {
    const start = text.indexOf(label);
    return { start, end: start + label.length, kind: 'reference' as const, id, label };
  };
  return [
    {
      type: 'text',
      id: 'text',
      text,
      format,
      tokens: [token('SKETCH-3', 'sketch-3'), token('PLAN-7', 'plan-7')],
    },
  ];
}

describe('Chat link references', () => {
  it.each<ChatTextFormat>(['markdown', 'plain'])(
    'UIC-MESSAGE-COMPOSER-10.7 draws %s references as menu links in a Chat message',
    async (format) => {
      const user = userEvent.setup();
      render(<ChatParts parts={partWith(format)} getReference={getReference} />);
      const links = screen.getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['SKETCH-3', 'PLAN-7']);
      expect(links.every((link) => link.getAttribute('aria-haspopup') === 'menu')).toBe(true);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: 'PLAN-7' }));
      expectLinksMenu(await screen.findByRole('menu', { name: 'Open in…' }), 'plan-7');
    },
  );
});
