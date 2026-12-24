// The first filter a page opens: this file opens no other, so the fields' code is not loaded yet.
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Table } from './table.js';

it(
  'UIC-TABLE-2.8 shows a loading notice until the field has loaded, then puts focus in it',
  { timeout: 20_000 },
  async () => {
    const user = userEvent.setup();
    render(
      <Table
        aria-label="Fruit"
        rows={[
          { id: 'fig', name: 'Fig' },
          { id: 'plum', name: 'Plum' },
        ]}
        columns={[{ id: 'name', header: 'Name', filter: { type: 'text' } }]}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Filter Name' }));
    const dialog = screen.getByRole('dialog', { name: 'Filter Name' });
    const notice = within(dialog).getByRole('status');
    expect(notice).toHaveTextContent('Loading');
    await waitFor(() => expect(notice.parentElement).toHaveFocus());
    const field = await within(dialog).findByRole(
      'textbox',
      { name: 'Contains' },
      { timeout: 10_000 },
    );
    expect(notice).not.toBeInTheDocument();
    await waitFor(() => expect(field).toHaveFocus());
    await user.keyboard('fi');
    expect(field).toHaveValue('fi');
  },
);
