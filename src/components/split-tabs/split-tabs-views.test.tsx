import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Key } from '../../core/props.js';
import { SplitTabs, type SplitTabsNode, type SplitTabsProps } from './split-tabs.js';

const oneView: SplitTabsNode = {
  type: 'group',
  id: 'x',
  tabs: ['one', 'two'],
  selectedKey: 'one',
};

const twoViews: SplitTabsNode = {
  type: 'split',
  id: 'root',
  orientation: 'horizontal',
  children: [
    { type: 'group', id: 'a', tabs: ['north', 'south'], selectedKey: 'south' },
    { type: 'group', id: 'b', tabs: ['east'] },
  ],
};

const renderNote = (key: Key) => <input aria-label={`note ${key}`} />;

function Surface({ initial, ...props }: { initial: SplitTabsNode } & Partial<SplitTabsProps>) {
  const [layout, setLayout] = useState(initial);
  return (
    <SplitTabs
      aria-label="Places"
      layout={layout}
      onLayoutChange={setLayout}
      renderTab={String}
      renderPanel={renderNote}
      onRemove={() => {}}
      emptyState="Nothing open"
      {...props}
    />
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });
const note = (name: string) => screen.getByRole('textbox', { name: `note ${name}` });

async function choose(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  await user.pointer({ keys: '[MouseRight]', target: tab(name) });
  const menu = await screen.findByRole('menu');
  await user.click(within(menu).getByRole('menuitem', { name: item }));
}

beforeAll(() => {
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

// Tabs and menus driven by userEvent are slow in jsdom on a busy machine.
describe('SplitTabs views', { timeout: 15_000 }, () => {
  it('UIC-SPLIT-TABS-1.5 keeps what each tab holds apart when their panels are the same component', async () => {
    const user = userEvent.setup();
    render(<Surface initial={oneView} renderPanel={() => <input aria-label="Note" />} />);
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'First');
    await user.click(tab('two'));
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('');
  });

  it('UIC-SPLIT-TABS-1.5 keeps a panel as its view splits, splits again and folds back', async () => {
    const user = userEvent.setup();
    render(<Surface initial={{ ...oneView, tabs: ['one', 'two', 'three'] }} />);
    await user.type(note('one'), 'hello');
    const field = note('one');
    await choose(user, 'two', 'Split right');
    expect(note('one')).toBe(field);
    await choose(user, 'three', 'Split down');
    expect(note('one')).toBe(field);
    expect(field).toHaveValue('hello');
    expect(screen.getAllByRole('tablist')).toHaveLength(3);
    for (const name of ['two', 'three']) {
      await user.click(tab(name));
      await user.keyboard('{Delete}');
    }
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
    expect(note('one')).toBe(field);
    expect(field).toHaveValue('hello');
  });

  it('UIC-SPLIT-TABS-1.5 keeps focus and scroll in a panel whose view moves in the tree', async () => {
    const { rerender } = render(<Surface key="s" initial={oneView} layout={oneView} />);
    const field = note('one');
    field.focus();
    const panel = screen.getByRole('tabpanel');
    panel.scrollTop = 40;
    rerender(
      <Surface
        key="s"
        initial={oneView}
        layout={{
          type: 'split',
          id: 'split',
          orientation: 'vertical',
          children: [
            { type: 'group', id: 'y', tabs: ['two'] },
            { ...oneView, tabs: ['one'] },
          ],
        }}
      />,
    );
    expect(screen.getAllByRole('tabpanel')).toHaveLength(2);
    expect(field).toHaveFocus();
    expect(panel.scrollTop).toBe(40);
  });

  it('UIC-SPLIT-TABS-1.5 draws its views on the server and works once hydrated', async () => {
    const user = userEvent.setup();
    const surface = <Surface initial={twoViews} />;
    const host = document.createElement('div');
    host.innerHTML = renderToString(surface);
    document.body.append(host);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(2);
    const root = await act(async () => hydrateRoot(host, surface));
    await user.click(tab('north'));
    expect(note('north')).toBeInTheDocument();
    act(() => root.unmount());
    host.remove();
  });

  it('UIC-SPLIT-TABS-2.4 moves focus to the neighbouring view when Delete closes the last tab', async () => {
    const user = userEvent.setup();
    render(<Surface initial={twoViews} />);
    await user.click(tab('east'));
    await user.keyboard('{Delete}');
    await waitFor(() => expect(tab('south')).toHaveFocus());
  });

  it('UIC-SPLIT-TABS-2.4 moves focus on from a menu or a panel that closes with its view', async () => {
    const user = userEvent.setup();
    const view = render(<Surface initial={twoViews} />);
    await choose(user, 'south', 'Close all');
    await waitFor(() => expect(tab('east')).toHaveFocus());
    view.unmount();
    render(<Surface initial={twoViews} />);
    await choose(user, 'east', 'Close');
    await waitFor(() => expect(tab('south')).toHaveFocus());
  });

  it('UIC-SPLIT-TABS-2.4 moves focus to the empty view when its last tab closes', async () => {
    const user = userEvent.setup();
    render(<Surface initial={{ type: 'group', id: 'x', tabs: ['one'] }} />);
    await user.click(tab('one'));
    await user.keyboard('{Delete}');
    await waitFor(() => expect(document.body).not.toHaveFocus());
    expect(document.activeElement).toHaveTextContent('Nothing open');
  });

  it('UIC-SPLIT-TABS-1.1 resizes a row of twelve views', async () => {
    const user = userEvent.setup();
    const children = Array.from({ length: 12 }, (_, index) => ({
      type: 'group' as const,
      id: `v${index}`,
      tabs: [`tab ${index}`],
    }));
    render(<Surface initial={{ type: 'split', id: 'r', orientation: 'horizontal', children }} />);
    const [first] = screen.getAllByRole('separator');
    expect(first).toHaveAttribute('aria-valuenow', '8');
    expect(first).toHaveAttribute('aria-valuemin', '4');
    act(() => first?.focus());
    await user.keyboard('{ArrowRight}');
    expect(Number(first?.getAttribute('aria-valuenow'))).toBeGreaterThan(8);
  });

  it('UIC-SPLIT-TABS-1.1 gives two surfaces with one layout different element ids', () => {
    render(
      <>
        <Surface initial={twoViews} />
        <Surface initial={twoViews} />
      </>,
    );
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    for (const separator of screen.getAllByRole('separator')) {
      const [before, after] = (separator.getAttribute('aria-controls') ?? '').split(' ');
      expect(document.getElementById(before ?? '')?.nextElementSibling).toBe(separator);
      expect(document.getElementById(after ?? '')).toBe(separator.nextElementSibling);
    }
  });
});
