import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordIntersections } from '../../../test/observers.js';
import { EditGlyph } from '../../core/glyphs.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Form } from '../form/form.js';
import { SelectField, type SelectFieldLoader, type SelectFieldOption } from './select-field.js';

const catalogue: SelectFieldOption[] = [
  { id: 'r1', label: 'Report.pdf', description: 'Document', icon: EditGlyph },
  { id: 'r2', label: 'Report draft.pdf' },
  { id: 'b1', label: 'Budget.xlsx' },
];

function searchCatalogue(query: string) {
  const lower = query.toLowerCase();
  return catalogue.filter((option) => option.label.toLowerCase().includes(lower));
}

function trigger(name: RegExp | string = /Files$/) {
  return screen.getByRole('button', { name });
}

function optionKeys() {
  return screen
    .queryAllByRole('option')
    .map((option) => fromCollectionKey(option.getAttribute('data-key') ?? ''));
}

/**
 * Sets the filter text the way an input event does. Typing through user-event would make it
 * dispatch a change event when the filter later loses focus, which can land while React unmounts
 * the popover.
 */
function search(text: string) {
  // eslint-disable-next-line testing-library/prefer-user-event -- user-event would dispatch a late change on blur, during the popover unmount (see above)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
}

const loadUnassigned: SelectFieldLoader = async (query) =>
  'unassigned'.includes(query) ? [{ id: '', label: 'Unassigned' }] : [];

const loadFreshLabels: SelectFieldLoader = async () => [
  { id: 'a', label: 'Fresh label' },
  { id: 'b', label: 'Blue', isDisabled: true },
];

describe('SelectField search', () => {
  it('UIC-SELECT-FIELD-1.2 UIC-SELECT-FIELD-1.3 UIC-SELECT-FIELD-5.3 distinguishes a remote empty-text id from the empty choice', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <Form aria-label="Choose a category" onSubmit={onSubmit}>
        <SelectField
          label="Category"
          isRequired
          name="category"
          emptyLabel="No selection"
          options={[]}
          loadItems={loadUnassigned}
          minSearchLength={0}
          searchDelay={0}
        />
        <button type="submit">Save</button>
      </Form>,
    );
    const submit = screen.getByRole('button', { name: 'Save' });
    await user.click(trigger(/Category/));
    await user.click(await screen.findByRole('option', { name: 'Unassigned' }));
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(new FormData(screen.getByRole<HTMLFormElement>('form')).get('category')).toBe('');

    await user.click(trigger(/Category/));
    search('missing');
    expect(await screen.findByRole('option', { name: 'Unassigned' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('option', { name: 'No selection' }));
    await user.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByText('A value is required.')).toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-5.1 searches once the query is long enough and typing pauses', async () => {
    const user = userEvent.setup();
    const loadItems = vi.fn<SelectFieldLoader>(async (query) => searchCatalogue(query));
    render(
      <SelectField
        label="Files"
        options={[]}
        loadItems={loadItems}
        minSearchLength={3}
        searchDelay={100}
      />,
    );
    await user.click(trigger());
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    search('re');
    expect(screen.getByRole('listbox')).toHaveTextContent('Type at least 3 characters to search.');
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain(
      'Type at least 3 characters to search.',
    );
    search('rep');
    search('repo');
    await waitFor(() => expect(optionKeys()).toEqual(['r1', 'r2']));
    expect(loadItems).toHaveBeenCalledTimes(1);
    expect(loadItems).toHaveBeenLastCalledWith('repo', expect.any(AbortSignal));
    search('report d');
    await waitFor(() => expect(optionKeys()).toEqual(['r2']));
    expect(loadItems).toHaveBeenLastCalledWith('report d', expect.any(AbortSignal));
  });

  it('UIC-SELECT-FIELD-5.3 draws the latest loaded version of an option in its row, trigger and chip', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        label="Files"
        selectionMode="multiple"
        options={[
          { id: 'a', label: 'Old label' },
          { id: 'b', label: 'Blue' },
        ]}
        defaultValue={['b']}
        loadItems={loadFreshLabels}
        searchDelay={0}
      />,
    );
    await user.click(trigger());
    search('label');
    await user.click(await screen.findByRole('option', { name: 'Fresh label' }));
    expect(screen.getByRole('option', { name: 'Fresh label' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('option', { name: 'Blue' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('Old label')).not.toBeInTheDocument();
  });

  it('UIC-SELECT-FIELD-5.1 aborts a search that a newer query replaces', async () => {
    const user = userEvent.setup();
    const signals: AbortSignal[] = [];
    const pending: Array<(options: SelectFieldOption[]) => void> = [];
    const loadItems: SelectFieldLoader = (query, signal) => {
      signals.push(signal);
      return new Promise((resolve) => {
        pending.push(() => resolve(searchCatalogue(query)));
      });
    };
    render(<SelectField label="Files" options={[]} loadItems={loadItems} searchDelay={0} />);
    await user.click(trigger());
    search('b');
    await waitFor(() => expect(signals).toHaveLength(1));
    search('bu');
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0]?.aborted).toBe(true);
    pending[1]?.([]);
    await waitFor(() => expect(optionKeys()).toEqual(['b1']));
  });

  it('UIC-SELECT-FIELD-5.1 lists the chosen options before the results', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        label="Files"
        selectionMode="multiple"
        options={[{ id: 'b1', label: 'Budget.xlsx' }]}
        defaultValue={['b1']}
        loadItems={async (query) => searchCatalogue(query)}
        searchDelay={0}
      />,
    );
    await user.click(trigger());
    expect(optionKeys()).toEqual(['b1']);
    search('report');
    await waitFor(() => expect(optionKeys()).toEqual(['b1', 'r1', 'r2']));
  });

  it('UIC-SELECT-FIELD-5.2 reports a running search, a failure and an empty result', async () => {
    const user = userEvent.setup();
    let release!: (options: SelectFieldOption[]) => void;
    const loadItems = vi.fn<SelectFieldLoader>(
      (query) =>
        new Promise((resolve, reject) => {
          if (query === 'fail') reject(new Error('offline'));
          else release = resolve;
        }),
    );
    render(<SelectField label="Files" options={[]} loadItems={loadItems} searchDelay={0} />);
    await user.click(trigger());
    expect(screen.getByRole('listbox')).toHaveTextContent('Type to search.');
    search('r');
    await waitFor(() => expect(screen.getByRole('listbox')).toHaveTextContent('Loading'));
    expect(document.querySelector('.ui-select-field__empty')).toHaveTextContent('Loading');
    release(catalogue.slice(0, 2));
    await waitFor(() => expect(optionKeys()).toEqual(['r1', 'r2']));
    const status = requireDefined(screen.getAllByRole('status')[0]);
    expect(status).toBeEmptyDOMElement();
    search('re');
    await waitFor(() => expect(status).toHaveTextContent('Loading'));
    expect(status.firstElementChild).toHaveClass('ui-select-field__loading');
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['loading'] });
    release([]);
    await waitFor(() => expect(screen.getByRole('listbox')).toHaveTextContent('No results'));
    expect(screen.getAllByRole('status').map((status) => status.textContent)).toContain(
      'No results',
    );
    search('fail');
    await waitFor(() =>
      expect(screen.getByRole('listbox')).toHaveTextContent('Search is unavailable.'),
    );
  });

  it('UIC-SELECT-FIELD-5.3 keeps the label of a chosen searched option after new results', async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        label="Files"
        selectionMode="multiple"
        options={[]}
        loadItems={async (query) => searchCatalogue(query)}
        searchDelay={0}
      />,
    );
    await user.click(trigger());
    search('budget');
    await user.click(await screen.findByRole('option', { name: 'Budget.xlsx' }));
    search('report');
    await waitFor(() => expect(optionKeys()).toEqual(['b1', 'r1', 'r2']));
    search('');
    await user.keyboard('{Escape}');
    const chips = screen.getByRole('grid', { name: 'Files selected values' });
    expect(within(chips).getByRole('row', { name: 'Budget.xlsx' })).not.toHaveAttribute(
      'data-missing',
    );
  });

  it('UIC-SELECT-FIELD-5.4 loads the next page when the end of the list scrolls into view', async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    const page = deferred();
    const loadItems = vi.fn<SelectFieldLoader>(async (query, _signal, cursor) => {
      if (cursor === undefined) return { items: catalogue.slice(0, 2), cursor: 'page-2' };
      await page.promise;
      return { items: catalogue.slice(2) };
    });
    render(
      <SelectField
        label="Files"
        options={[]}
        loadItems={loadItems}
        minSearchLength={0}
        searchDelay={0}
      />,
    );
    await user.click(trigger());
    await waitFor(() => expect(optionKeys()).toEqual(['r1', 'r2']));
    expect(loadItems).toHaveBeenCalledWith('', expect.any(AbortSignal));
    act(() => intersections.reachEnd());
    await waitFor(() =>
      expect(loadItems).toHaveBeenLastCalledWith('', expect.any(AbortSignal), 'page-2'),
    );
    const more = await screen.findByText('Loading');
    expect(more).toHaveClass('ui-select-field__load-more');
    expectHooksMatchSpec(document.body, 'SELECT-FIELD', { slots: ['load-more'] });
    act(() => page.resolve());
    await waitFor(() => expect(optionKeys()).toEqual(['r1', 'r2', 'b1']));
    expect(screen.queryByText('Loading')).not.toBeInTheDocument();
    act(() => intersections.reachEnd());
    expect(loadItems).toHaveBeenCalledTimes(2);
  });
});
