import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, type FormEvent, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { recordIntersections } from '../../../test/observers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { AssetPicker, type AssetPickerItem } from './asset-picker.js';

const assets: AssetPickerItem[] = [
  {
    id: 'loaf',
    name: 'Loaf',
    thumbnailSrc: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    alt: 'A round loaf',
    width: 800,
    height: 600,
  },
  { id: 'rolls', name: 'Rolls', thumbnailSrc: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
];

function searchAssets(query: string) {
  return Promise.resolve(
    assets.filter((asset) => asset.name.toLowerCase().includes(query.toLowerCase())),
  );
}

function renderPicker(props: Partial<Parameters<typeof AssetPicker>[0]> = {}) {
  const onSelect = vi.fn();
  const loadItems = vi.fn(searchAssets);
  const view = render(
    <AssetPicker
      aria-label="Insert an image"
      loadItems={loadItems}
      onSelect={onSelect}
      searchDelay={0}
      {...props}
    />,
  );
  return { ...view, onSelect, loadItems };
}

const grid = () => screen.getByRole('grid', { name: 'Images' });

describe('AssetPicker', () => {
  it('UIC-ASSET-PICKER-1.1 keeps Enter in the search from submitting the form around the picker', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    render(
      <form aria-label="Recipe" onSubmit={onSubmit}>
        <AssetPicker
          aria-label="Insert an image"
          loadItems={searchAssets}
          onSelect={vi.fn()}
          searchDelay={0}
        />
        <button type="submit">Send</button>
      </form>,
    );
    await user.type(screen.getByRole('searchbox'), 'rolls{Enter}');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(await within(grid()).findByRole('row', { name: 'Rolls' })).toBeVisible();
  });

  it('UIC-ASSET-PICKER-1.1 says once that images load', async () => {
    const { promise, resolve } = deferred<AssetPickerItem[]>();
    renderPicker({ loadItems: () => promise });
    const said = screen.getAllByRole('status').filter((region) => region.textContent !== '');
    expect(said).toHaveLength(1);
    expect(said[0]).toHaveTextContent('Loading');
    await act(async () => resolve(assets));
    expect(await within(grid()).findByRole('row', { name: 'Loaf' })).toBeVisible();
  });

  it('UIC-ASSET-PICKER-1.1 browses with the empty query and searches as the reader types', async () => {
    const user = userEvent.setup();
    const { loadItems, container } = renderPicker();
    expect(await within(grid()).findByRole('row', { name: 'Loaf' })).toBeVisible();
    expect(loadItems).toHaveBeenCalledWith('', expect.any(AbortSignal));
    await user.type(screen.getByRole('searchbox', { name: 'Search images' }), 'rol');
    expect(await within(grid()).findByRole('row', { name: 'Rolls' })).toBeVisible();
    expect(within(grid()).queryByRole('row', { name: 'Loaf' })).not.toBeInTheDocument();
    expect(loadItems).toHaveBeenLastCalledWith('rol', expect.any(AbortSignal));
    expectHooksMatchSpec(container, 'ASSET-PICKER', {
      slots: ['search', 'results', 'item', 'thumbnail', 'name', 'actions'],
    });
  });

  it('UIC-ASSET-PICKER-1.1 shows a labelled stand-in for a thumbnail that fails to load', async () => {
    const { container } = renderPicker();
    await waitFor(() => expect(within(grid()).getAllByRole('row')).toHaveLength(2));
    const thumbnail = requireDefined(
      container.querySelector<HTMLElement>('.ui-asset-picker__thumbnail'),
    );

    fireEvent.error(requireDefined(thumbnail.querySelector('img')));
    expect(thumbnail).toHaveAttribute('data-status', 'error');
    expect(thumbnail.querySelector('.ui-image__fallback')).toHaveTextContent('No preview');
    expect(within(grid()).getByRole('row', { name: 'Loaf' })).toBeInTheDocument();
  });

  it('UIC-ASSET-PICKER-1.1 says when nothing matches and when the search fails', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPicker();
    await user.type(await screen.findByRole('searchbox', { name: 'Search images' }), 'zz');
    expect(await within(grid()).findByText('No images found')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('No images found');
    unmount();
    renderPicker({ loadItems: () => Promise.reject(new Error('offline')) });
    expect(await within(grid()).findByText('Search is unavailable.')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Search is unavailable.');
    expect(screen.getByRole('button', { name: 'Insert' })).toBeDisabled();
  });

  it('UIC-ASSET-PICKER-1.2 returns the chosen asset without placement policy', async () => {
    const user = userEvent.setup();
    const { onSelect, container } = renderPicker();
    const insert = screen.getByRole('button', { name: 'Insert' });
    expect(insert).toBeDisabled();
    await user.click(await within(grid()).findByRole('row', { name: 'Loaf' }));
    await user.click(insert);
    expect(onSelect).toHaveBeenCalledWith(assets[0]);
    expect(screen.queryByRole('textbox', { name: 'Alternative text' })).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'ASSET-PICKER', {
      slots: ['search', 'results', 'item', 'thumbnail', 'name', 'actions'],
    });
  });

  it('UIC-ASSET-PICKER-1.2 drops the choice once a search no longer lists it', async () => {
    const user = userEvent.setup();
    const { onSelect } = renderPicker();
    const insert = screen.getByRole('button', { name: 'Insert' });
    await user.click(await within(grid()).findByRole('row', { name: 'Loaf' }));
    expect(insert).toBeEnabled();
    await user.type(screen.getByRole('searchbox', { name: 'Search images' }), 'rol');
    expect(await within(grid()).findByRole('row', { name: 'Rolls' })).toBeVisible();
    expect(within(grid()).queryByRole('row', { selected: true })).not.toBeInTheDocument();
    expect(insert).toBeDisabled();
    await user.click(insert);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('UIC-ASSET-PICKER-1.2 confirms the current asset when its key stays selected across searches', async () => {
    const user = userEvent.setup();
    const original = requireDefined(assets[0]);
    const updated = { ...original, name: 'Fresh loaf', alt: 'A fresh round loaf', width: 960 };
    const { onSelect } = renderPicker({
      loadItems: (query) => Promise.resolve([query === '' ? original : updated]),
    });

    await user.click(await within(grid()).findByRole('row', { name: original.name }));
    await user.type(screen.getByRole('searchbox', { name: 'Search images' }), 'fresh');
    expect(
      await within(grid()).findByRole('row', { name: updated.name, selected: true }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(updated);
  });

  it('UIC-ASSET-PICKER-1.2 UIC-ASSET-PICKER-1.4 forgets results and the choice on a source change even if the id is reused', async () => {
    const user = userEvent.setup();
    const page = deferred<AssetPickerItem[]>();
    const { rerender, onSelect } = renderPicker({ searchKey: 'first' });
    await user.click(await within(grid()).findByRole('row', { name: 'Loaf' }));
    const insert = screen.getByRole('button', { name: 'Insert' });
    expect(insert).toBeEnabled();
    rerender(
      <AssetPicker
        aria-label="Insert an image"
        searchKey="second"
        loadItems={() => page.promise}
        onSelect={onSelect}
      />,
    );
    expect(screen.queryByRole('row', { name: 'Loaf' })).not.toBeInTheDocument();
    expect(insert).toBeDisabled();
    const other = { ...requireDefined(assets[0]), name: 'Apples' };
    await act(async () => page.resolve([other]));
    const row = await within(grid()).findByRole('row', { name: 'Apples', selected: false });
    expect(insert).toBeDisabled();
    await user.click(row);
    await user.click(insert);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(other);
  });

  it('UIC-ASSET-PICKER-1.1 resumes a retained query on Activity reveal', async () => {
    const user = userEvent.setup();
    const load = vi.fn(searchAssets);
    const picker = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <AssetPicker aria-label="Images" loadItems={load} searchDelay={0} onSelect={vi.fn()} />
      </Activity>
    );
    const { rerender } = render(picker('visible'));
    await screen.findByRole('row', { name: 'Loaf' });
    await user.type(screen.getByRole('searchbox'), 'rol');
    await waitFor(() =>
      expect(screen.queryByRole('row', { name: 'Loaf' })).not.toBeInTheDocument(),
    );
    rerender(picker('hidden'));
    load.mockClear();
    rerender(picker('visible'));
    await waitFor(() =>
      expect(load).toHaveBeenCalledExactlyOnceWith('rol', expect.any(AbortSignal)),
    );
    expect(screen.getByRole('searchbox')).toHaveValue('rol');
    expect(screen.getByRole('row', { name: 'Rolls' })).toBeVisible();
    expect(screen.queryByRole('row', { name: 'Loaf' })).not.toBeInTheDocument();
  });

  it('UIC-ASSET-PICKER-1.4 searches again for a new search key', async () => {
    const user = userEvent.setup();
    const firstItems = deferred<AssetPickerItem[]>();
    const first = vi.fn(() => firstItems.promise);
    const onSelect = vi.fn();
    const { rerender } = render(
      <AssetPicker
        aria-label="Insert an image"
        loadItems={first}
        searchKey="first"
        onSelect={onSelect}
        searchDelay={0}
      />,
    );
    await waitFor(() => expect(first).toHaveBeenCalled());
    const second = vi.fn(searchAssets);
    rerender(
      <AssetPicker
        aria-label="Insert an image"
        loadItems={second}
        searchKey="second"
        onSelect={onSelect}
        searchDelay={0}
      />,
    );
    firstItems.resolve([]);
    expect(await within(grid()).findByRole('row', { name: 'Loaf' })).toBeVisible();
    expect(second).toHaveBeenCalledWith('', expect.any(AbortSignal));
    await user.type(screen.getByRole('searchbox', { name: 'Search images' }), 'rol');
    expect(await within(grid()).findByRole('row', { name: 'Rolls' })).toBeVisible();
  });

  it('UIC-ASSET-PICKER-1.3 offers Cancel only with onCancel', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { unmount } = renderPicker();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    unmount();
    renderPicker({ onCancel });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('UIC-ASSET-PICKER-1.1 says a failed next page and asks for it again on Retry', async () => {
    const intersections = recordIntersections();
    const user = userEvent.setup();
    let isOffline = true;
    const loadItems = vi.fn(async (_query: string, _signal: AbortSignal, cursor?: string) => {
      if (cursor === undefined) return { items: [requireDefined(assets[0])], cursor: 'next' };
      if (isOffline) throw new Error('offline');
      return { items: [requireDefined(assets[1])] };
    });
    const { container } = renderPicker({ loadItems });
    expect(await within(grid()).findByRole('row', { name: 'Loaf' })).toBeVisible();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    act(() => intersections.reachEnd());
    // The status that was there before the failure reads it out.
    await waitFor(() => expect(status).toHaveTextContent('Search is unavailable.'));
    expect(container.querySelector('.ui-asset-picker__load-failed')).toHaveTextContent(
      'Search is unavailable.',
    );
    expect(within(grid()).getByRole('row', { name: 'Loaf' })).toBeVisible();
    expectHooksMatchSpec(container, 'ASSET-PICKER', {
      slots: ['search', 'results', 'load-failed', 'item', 'thumbnail', 'name', 'actions'],
    });
    isOffline = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await within(grid()).findByRole('row', { name: 'Rolls' })).toBeVisible();
    expect(loadItems).toHaveBeenLastCalledWith('', expect.any(AbortSignal), 'next');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('UIC-ASSET-PICKER-1.4 searches once with an inline loader that updates state above the picker', async () => {
    let calls = 0;
    function Host() {
      const [count, setCount] = useState(0);
      return (
        <>
          <AssetPicker
            aria-label="Insert an image"
            searchDelay={0}
            onSelect={() => {}}
            loadItems={async (query) => {
              calls += 1;
              setCount((previous) => previous + 1);
              return searchAssets(query);
            }}
          />
          <output aria-label="Searches">{count}</output>
        </>
      );
    }
    render(<Host />);
    expect(await within(grid()).findByRole('row', { name: 'Loaf' })).toBeVisible();
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 100);
        }),
    );
    expect(calls).toBe(1);
    expect(screen.getByRole('status', { name: 'Searches' })).toHaveTextContent('1');
  });
});
