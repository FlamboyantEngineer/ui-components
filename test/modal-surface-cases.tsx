import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement, ReactNode } from 'react';
import { expect, vi } from 'vitest';
import { Section, SectionHeader } from '../src/components/section-header/section-header.js';

/** A surface titled "Filters" that a page's trigger opens. */
interface ModalSurface {
  /** The page with the surface's content and its trigger's `onOpenChange`. */
  renderPage: (content: ReactNode, onOpenChange?: (isOpen: boolean) => void) => ReactElement;
  open: () => Promise<HTMLElement>;
  /** Ends the surface's motion, for one that keeps its element until then. */
  settle?: () => Promise<void>;
}

/** An Escape the content handles leaves the surface open; the next one closes it. */
export async function expectEscapeSharedWithContent({ renderPage, open, settle }: ModalSurface) {
  const onOpenChange = vi.fn();
  render(
    renderPage(
      <input
        aria-label="City"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.value !== '') {
            event.currentTarget.value = '';
            event.preventDefault();
          }
        }}
      />,
      onOpenChange,
    ),
  );
  await open();
  await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Oslo');
  await userEvent.keyboard('{Escape}');
  await settle?.();
  expect(onOpenChange).not.toHaveBeenCalledWith(false);
  expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  await settle?.();
  expect(onOpenChange).toHaveBeenLastCalledWith(false);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

/** Focus starts on `dialog` and Tab goes round its Close button and its "City" field. */
export async function expectFocusKeptInside(dialog: HTMLElement) {
  await waitFor(() => expect(dialog).toHaveFocus());
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('textbox', { name: 'City' })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
}

/** A field with `autoFocus` takes the focus the surface would take. */
export async function expectAutoFocusInside({ renderPage, open }: ModalSurface) {
  render(renderPage(<input aria-label="Search" autoFocus />));
  await open();
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus());
}

/** Headings in an open surface titled "Details" follow its title, not the section it opens in. */
export async function expectHeadingsBelowTitle(renderOpen: (content: ReactNode) => ReactElement) {
  render(
    <Section title="Trips" headingLevel={4}>
      {renderOpen(<SectionHeader title="Stops" />)}
    </Section>,
  );
  expect(await screen.findByRole('heading', { name: 'Details' })).toHaveProperty('tagName', 'H2');
  expect(screen.getByRole('heading', { name: 'Stops' })).toHaveProperty('tagName', 'H3');
}
