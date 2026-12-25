import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Combobox } from '../components/combobox/combobox.js';
import { CommandPalette } from '../components/command-palette/command-palette.js';
import { Menu } from '../components/menu/menu.js';
import { SelectField } from '../components/select-field/select-field.js';
import { UiProvider } from '../core/provider.js';
import { useTextFilter } from './use-text-filter.js';

const labels = ['Istanbul', 'Invoice', 'España', 'Ångström', 'Müller', 'Škoda', 'Łódź', 'カナ'];
const items = labels.map((label) => ({ id: label, label }));

function Found({ query }: { query: string }) {
  const { contains, startsWith } = useTextFilter();
  const found = labels.filter((label) => contains(label, query) && startsWith(label, query));
  return <output>{found.join(', ')}</output>;
}

describe('the text filter of the pickers', () => {
  it.each(['tr-TR', 'az-AZ', 'de-DE', 'es-ES', 'sk-SK', 'sv-SE', 'en-US'])(
    'UIC-SELECT-FIELD-3.5 ignores case and accents in %s, whatever its alphabet',
    (locale) => {
      const queries = ['istanbul', 'INVOICE', 'espana', 'angstrom', 'muller', 'skoda', 'かな'];
      const found = ['Istanbul', 'Invoice', 'España', 'Ångström', 'Müller', 'Škoda', 'カナ'];
      for (const [index, query] of queries.entries()) {
        const { unmount } = render(
          <UiProvider locale={locale}>
            <Found query={query} />
          </UiProvider>,
        );
        expect(screen.getByRole('status')).toHaveTextContent(String(found[index]));
        unmount();
      }
    },
  );

  const pickers: Array<[string, ReactElement, string]> = [
    [
      'UIC-SELECT-FIELD-3.5 a select',
      <SelectField key="s" label="Word" options={items} isFilterable defaultOpen />,
      'option',
    ],
    [
      'UIC-COMBOBOX-2.2 a combobox',
      <Combobox key="c" aria-label="Word" defaultItems={items} />,
      'option',
    ],
    [
      'UIC-MENU-5.1 a menu',
      <Menu key="m" aria-label="Words" items={items} isFilterable />,
      'menuitem',
    ],
    [
      'UIC-COMMAND-PALETTE-2.7 a palette',
      <CommandPalette key="p" isOpen items={items} />,
      'menuitem',
    ],
  ];
  it.each(pickers)(
    '%s finds a capital I by its small letter in Turkish',
    async (_, picker, role) => {
      const user = userEvent.setup();
      render(<UiProvider locale="tr-TR">{picker}</UiProvider>);
      const input = screen.queryByRole('searchbox') ?? screen.getByRole('combobox');
      await user.click(input);
      await user.keyboard('invoice');
      await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent('Invoice'));
    },
  );
});
