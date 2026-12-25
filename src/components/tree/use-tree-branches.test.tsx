import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, StrictMode } from 'react';
import { expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { renderBesideSuspending } from '../../../test/suspense.js';
import { stubInView } from '../../../test/observers.js';
import { Tree, type TreeHandle, type TreeLoadContext } from './tree.js';

interface Entry {
  id: string;
  name: string;
  children?: Entry[];
}
const apple = { id: 'apple', name: 'Apple' };
const fruit = { id: 'fruit', name: 'Fruit', children: [apple] };
const nuts = { id: 'nuts', name: 'Nuts', children: [{ id: 'almonds', name: 'Almonds' }] };
const items = [fruit, nuts];
const base = { 'aria-label': 'Food', items, getTextValue: (item: Entry) => item.name };
const row = (name: string) => screen.getByRole('row', { name });
const request = () => vi.fn<(entry: Entry, context: TreeLoadContext) => Promise<void>>();
const context = (load: ReturnType<typeof request>, index: number) => {
  const call = load.mock.calls[index];
  if (!call) throw new Error('Expected a branch request');
  return call[1];
};

it('UIC-TREE-2.5 refreshes loaded branches once per committed expansion, including controlled expansion', async () => {
  const load = request();
  const pending = deferred();
  load.mockReturnValue(pending.promise);
  const tree = (expandedKeys: string[], entries: Entry[] = items) => (
    <StrictMode>
      <Tree
        {...base}
        items={entries}
        expandedKeys={expandedKeys}
        refreshOnExpand
        onLoadChildren={load}
        selectionMode="multiple"
        defaultSelectedKeys={['apple']}
      />
    </StrictMode>
  );
  const { rerender } = render(tree(['fruit']));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(context(load, 0).reason).toBe('expand');
  expect(row('Fruit')).toHaveAttribute('aria-busy', 'true');
  const selected = row('Apple');
  expect(selected).toHaveAttribute('aria-selected', 'true');
  const updated = { ...fruit, children: [{ ...apple, name: 'Fresh apples' }] };
  rerender(tree(['fruit'], [updated]));
  expect(row('Fresh apples')).toBe(selected);
  expect(selected).toHaveAttribute('aria-selected', 'true');
  await act(async () => pending.resolve());
  expect(row('Fruit')).not.toHaveAttribute('aria-busy');
  expect(load).toHaveBeenCalledTimes(1);
  rerender(tree([]));
  rerender(tree(['nuts']));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(load.mock.calls[1]?.[0]).toBe(nuts);
});

it('UIC-TREE-2.5 keeps a successfully loaded empty branch refreshable and aborts an obsolete load', async () => {
  stubInView();
  const user = userEvent.setup();
  const load = request();
  const stale = deferred();
  const active = deferred();
  load
    .mockResolvedValueOnce(undefined)
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(active.promise);
  const { unmount } = render(
    <Tree
      {...base}
      items={[{ id: 'empty', name: 'Empty' }]}
      hasChildItems={() => true}
      onLoadChildren={load}
      refreshOnExpand
    />,
  );
  const toggle = () => user.click(within(row('Empty')).getByRole('button'));
  await toggle();
  expect(context(load, 0).reason).toBe('initial');
  await toggle();
  await toggle();
  expect(context(load, 1).reason).toBe('expand');
  await toggle();
  expect(context(load, 1).signal.aborted).toBe(true);
  await toggle();
  await act(async () => stale.reject(new Error('Outdated')));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(context(load, 2).signal.aborted).toBe(false);
  expect(row('Empty')).toHaveAttribute('aria-busy', 'true');
  unmount();
  expect(context(load, 2).signal.aborted).toBe(true);
});

it('UIC-TREE-2.5 revalidates only requested branches and joins equivalent in-flight requests', async () => {
  const handleRef = createRef<TreeHandle>();
  const load = request();
  const pending = deferred();
  load.mockReturnValue(pending.promise);
  const tree = (entries: Entry[]) => (
    <Tree
      {...base}
      items={entries}
      handleRef={handleRef}
      onLoadChildren={load}
      defaultExpandedKeys={['fruit']}
    />
  );
  const { rerender, unmount } = render(tree(items));
  const handle = handleRef.current;
  expect(load).not.toHaveBeenCalled();
  await act(async () => {
    handle?.reloadExpanded();
    handle?.reloadExpanded();
    handle?.reloadChildren('fruit');
    handle?.reloadChildren('apple');
    handle?.reloadChildren('missing');
  });
  expect(load).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0]?.[0]).toBe(fruit);
  expect(context(load, 0).reason).toBe('reload');
  expect(row('Apple')).toBeInTheDocument();
  await act(async () => handle?.reloadChildren('nuts'));
  expect(load).toHaveBeenCalledTimes(2);
  expect(row('Nuts')).toHaveAttribute('aria-expanded', 'false');
  rerender(tree([nuts]));
  expect(context(load, 0).signal.aborted).toBe(true);
  expect(context(load, 1).signal.aborted).toBe(false);
  unmount();
  expect(context(load, 1).signal.aborted).toBe(true);
  await act(async () => handle?.reloadChildren('nuts'));
  expect(load).toHaveBeenCalledTimes(2);
});

it('UIC-TREE-2.5 retains children through a refresh failure and retries with the latest item', async () => {
  const user = userEvent.setup();
  const load = request();
  load.mockRejectedValueOnce(new Error('Service unavailable')).mockResolvedValueOnce(undefined);
  const tree = (entry: Entry) => (
    <Tree
      {...base}
      items={[entry]}
      onLoadChildren={load}
      defaultExpandedKeys={['fruit']}
      refreshOnExpand
    />
  );
  const { rerender } = render(tree(fruit));
  expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
  const latest = { ...fruit, name: 'Fruit basket' };
  rerender(tree(latest));
  expect(row('Apple')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(load.mock.calls[1]?.[0]).toBe(latest);
  expect(context(load, 1).reason).toBe('retry');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(row('Fruit basket')).toHaveFocus();
  expect(row('Apple')).toBeInTheDocument();
});

it('UIC-TREE-2.5 refreshes a preloaded empty branch again after removal with the same controlled key', async () => {
  stubInView();
  const load = request();
  const stale = deferred();
  const live = deferred();
  load.mockReturnValueOnce(stale.promise).mockReturnValueOnce(live.promise);
  const empty = { ...fruit, children: [] };
  const tree = (entries: Entry[]) => (
    <Tree
      {...base}
      items={entries}
      hasChildItems={(item) => item.id === 'fruit'}
      expandedKeys={['fruit']}
      onLoadChildren={load}
      refreshOnExpand
    />
  );
  const { rerender } = render(tree([empty]));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(context(load, 0).reason).toBe('expand');
  rerender(tree([]));
  expect(context(load, 0).signal.aborted).toBe(true);
  rerender(tree([fruit]));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await act(async () => stale.reject(new Error('Obsolete')));
  expect(row('Fruit')).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await act(async () => live.resolve());
  expect(row('Fruit')).not.toHaveAttribute('aria-busy');
});

it('UIC-TREE-2.5 UIC-TREE-4.7 aborts a removed branch before its id is reused in the same array', async () => {
  const handleRef = createRef<TreeHandle>();
  const load = request();
  const stale = deferred();
  const live = deferred();
  load.mockReturnValueOnce(stale.promise).mockReturnValueOnce(live.promise);
  const entries = [fruit];
  const tree = () => <Tree {...base} items={entries} handleRef={handleRef} onLoadChildren={load} />;
  const { rerender } = render(tree());
  await act(async () => handleRef.current?.reloadChildren('fruit'));
  expect(load).toHaveBeenCalledTimes(1);
  entries.pop();
  rerender(tree());
  expect(screen.queryByRole('row', { name: 'Fruit' })).not.toBeInTheDocument();
  expect(context(load, 0).signal.aborted).toBe(true);

  const replacement = { ...fruit, name: 'Fresh fruit' };
  entries.push(replacement);
  rerender(tree());
  await act(async () => handleRef.current?.reloadChildren('fruit'));
  expect(load.mock.calls[1]?.[0]).toBe(replacement);
  await act(async () => stale.reject(new Error('Old refresh failed')));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(row('Fresh fruit')).toHaveAttribute('aria-busy', 'true');
  await act(async () => live.resolve());
  expect(row('Fresh fruit')).not.toHaveAttribute('aria-busy');
});

it('UIC-TREE-2.5 refreshes a branch the reader expands under a filter, not one the filter opens', async () => {
  const user = userEvent.setup();
  const seeds = { id: 'seeds', name: 'Seeds', children: [{ id: 'chia', name: 'Chia' }] };
  const load = request();
  load.mockReturnValue(deferred().promise);
  const tree = (filterText: string) => (
    <Tree
      {...base}
      items={[fruit, nuts, seeds]}
      defaultExpandedKeys={['fruit']}
      filterText={filterText}
      refreshOnExpand
      onLoadChildren={load}
    />
  );
  const { rerender } = render(tree(''));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  for (const filterText of ['almonds', 'chia', 'apple', '', 'a']) {
    rerender(tree(filterText));
    await act(() => Promise.resolve());
  }
  expect(row('Almonds')).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(1);
  expect(context(load, 0).signal.aborted).toBe(false);
  await user.click(within(row('Nuts')).getByRole('button', { name: /Collapse/ }));
  await user.click(within(row('Nuts')).getByRole('button', { name: /Expand/ }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(load.mock.calls[1]?.[0]).toBe(nuts);
});

it('UIC-TREE-2.4 keeps a running request through a Suspense fallback', async () => {
  stubInView();
  const user = userEvent.setup();
  const pending = deferred();
  const load = request();
  load.mockReturnValue(pending.promise);
  const { suspend, resume } = renderBesideSuspending(
    <Tree
      {...base}
      items={[{ id: 'empty', name: 'Empty' }]}
      hasChildItems={() => true}
      onLoadChildren={load}
    />,
  );
  await user.click(within(row('Empty')).getByRole('button'));
  await suspend();
  await resume();
  expect(context(load, 0).signal.aborted).toBe(false);
  await act(async () => pending.resolve());
  expect(load).toHaveBeenCalledTimes(1);
  expect(row('Empty')).not.toHaveAttribute('aria-busy');
});
