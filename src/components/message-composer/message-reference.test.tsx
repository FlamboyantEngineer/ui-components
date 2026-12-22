import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { MessageReference } from './message-reference.js';

it('UIC-MESSAGE-COMPOSER-10.1 shows host reference content and calls removal', async () => {
  const user = userEvent.setup();
  const onRemove = vi.fn();
  const { container } = render(
    <MessageReference
      label="NOTE-4"
      name="Packing list"
      href="/notes/4"
      description="Shared"
      onRemove={onRemove}
    />,
  );
  expect(screen.getByRole('link', { name: 'NOTE-4 Packing list' })).toHaveAttribute(
    'href',
    '/notes/4',
  );
  expect(screen.getByText('Shared')).toBeInTheDocument();
  expect(container.querySelector('.ui-message-reference')?.textContent).toBe(
    'NOTE-4 Packing list Shared',
  );
  expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', {
    slots: ['content', 'description', 'remove'],
  });
  await user.click(screen.getByRole('button', { name: 'Remove NOTE-4' }));
  expect(onRemove).toHaveBeenCalledOnce();
});

it('UIC-MESSAGE-COMPOSER-10.1 shows a neutral label without navigation or removal', () => {
  render(<MessageReference label="Unavailable item" />);
  expect(screen.getByText('Unavailable item')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('UIC-MESSAGE-COMPOSER-10.2 previews a reference without a link from a focusable label', async () => {
  const user = userEvent.setup();
  render(<MessageReference label="NOTE-4" name="Packing list" preview={<p>Three items</p>} />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  await user.tab();
  expect(screen.getByRole('button', { name: 'NOTE-4 Packing list' })).toHaveFocus();
  expect(
    await screen.findByRole('dialog', { name: 'NOTE-4 Packing list' }, { timeout: 3000 }),
  ).toHaveTextContent('Three items');
});

it('UIC-MESSAGE-COMPOSER-10.2 previews a linked reference from its link', async () => {
  const user = userEvent.setup();
  render(
    <MessageReference
      label="NOTE-4"
      name="Packing list"
      href="/notes/4"
      preview={<p>Three items</p>}
    />,
  );
  await user.tab();
  expect(screen.getByRole('link', { name: 'NOTE-4 Packing list' })).toHaveFocus();
  expect(await screen.findByText('Three items', {}, { timeout: 3000 })).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'NOTE-4 Packing list' })).toHaveTextContent(
    'Three items',
  );
});

it('UIC-MESSAGE-COMPOSER-10.1 puts the caller ref, id and data attributes on the root', () => {
  const ref = createRef<HTMLSpanElement>();
  const { container } = render(
    <MessageReference ref={ref} id="cited" data-source="notes" label="Notes" />,
  );
  const root = container.querySelector('.ui-message-reference');
  expect(ref.current).toBe(root);
  expect(root).toHaveAttribute('id', 'cited');
  expect(root).toHaveAttribute('data-source', 'notes');
});

const diagramGlyph = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" />
  </svg>
);

const editorLinks = [
  { label: 'Open in diagram editor', icon: diagramGlyph, href: '/notes/4/diagram' },
  { label: 'Open in text editor', icon: diagramGlyph, href: '/notes/4/text', isExternal: true },
];

it('UIC-MESSAGE-COMPOSER-10.3 draws icon links after the label, in order and named by their labels', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <MessageReference
      label="NOTE-4"
      name="Packing list"
      href="/notes/4"
      links={editorLinks}
      description="Shared"
    />,
  );
  const links = screen.getAllByRole('link');
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/notes/4',
    '/notes/4/diagram',
    '/notes/4/text',
  ]);
  expect(links[1]).toHaveAccessibleName('Open in diagram editor');
  expect(links[1]?.querySelector('svg rect')).not.toBeNull();
  expect(links[2]).toHaveAccessibleName('Open in text editor (opens in a new tab)');
  expect(links[2]).toHaveAttribute('target', '_blank');
  expect(container.querySelector('.ui-message-reference')?.textContent).toBe(
    'NOTE-4 Packing list Shared',
  );
  expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', {
    slots: ['content', 'links', 'link', 'description'],
  });
  await user.tab();
  expect(links[0]).toHaveFocus();
  await user.tab();
  expect(links[1]).toHaveFocus();
  expect(await screen.findByRole('tooltip', {}, { timeout: 3000 })).toHaveTextContent(
    'Open in diagram editor',
  );
});

it('UIC-MESSAGE-COMPOSER-10.3 keeps the label from linking when isLabelLink is false', () => {
  render(
    <MessageReference
      label="NOTE-4"
      name="Packing list"
      href="/notes/4"
      isLabelLink={false}
      links={editorLinks}
    />,
  );
  expect(screen.getByText('NOTE-4 Packing list')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'NOTE-4 Packing list' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/notes/4/diagram',
    '/notes/4/text',
  ]);
});

it('UIC-MESSAGE-COMPOSER-10.3 draws no link group without links', () => {
  const { container } = render(<MessageReference label="NOTE-4" href="/notes/4" links={[]} />);
  expect(container.querySelector('.ui-message-reference__links')).toBeNull();
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

it('UIC-MESSAGE-COMPOSER-10.5 draws an inline reference without its box, marked by its variant', () => {
  const { container, rerender } = render(<MessageReference label="NOTE-4" links={editorLinks} />);
  const root = container.querySelector('.ui-message-reference');
  expect(root).toHaveAttribute('data-variant', 'chip');
  rerender(<MessageReference label="NOTE-4" links={editorLinks} variant="inline" />);
  expect(root).toHaveAttribute('data-variant', 'inline');
  expect(screen.getAllByRole('link')).toHaveLength(2);
});

it('UIC-MESSAGE-COMPOSER-10.6 puts the links in a menu named by the host, opened by its button', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <MessageReference
      label="NOTE-4"
      href="/notes/4"
      isLabelLink={false}
      links={editorLinks}
      linksMenuLabel="View in…"
    />,
  );
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expectHooksMatchSpec(container, 'MESSAGE-COMPOSER', {
    slots: ['content', 'links', 'links-menu'],
  });
  await user.click(screen.getByRole('button', { name: 'View in…' }));
  const menu = await screen.findByRole('menu', { name: 'View in…' });
  const items = screen.getAllByRole('menuitem');
  expect(menu).toBeInTheDocument();
  expect(items.map((item) => item.textContent.trim())).toEqual([
    'Open in diagram editor',
    'Open in text editor (opens in a new tab)',
  ]);
  expect(items.map((item) => item.getAttribute('target'))).toEqual([null, '_blank']);
  expect(items[1]).toHaveAttribute('rel', 'noopener noreferrer');
  expect(items.map((item) => item.getAttribute('href'))).toEqual([
    '/notes/4/diagram',
    '/notes/4/text',
  ]);
});

it('UIC-MESSAGE-COMPOSER-10.6 opens the links menu as the reference context menu', async () => {
  const user = userEvent.setup();
  render(<MessageReference label="NOTE-4" links={editorLinks} linksMenuLabel="Open in…" />);
  await user.pointer({ keys: '[MouseRight]', target: screen.getByText('NOTE-4') });
  await screen.findByRole('menu', { name: 'Open in…' });
  expect(screen.getAllByRole('menuitem')).toHaveLength(2);
});
