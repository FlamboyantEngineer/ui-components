import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { isElement } from '../../utils/is-element.js';
import { Button } from '../button/button.js';
import { Dialog, DialogTrigger } from '../dialog/dialog.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { Tabs, TabsContent, TabsList, type TabsListProps, TabsTrigger } from './tabs.js';

describe('Tab action parts', () => {
  it('UIC-TABS-3.11 owns only actual tabs after late rendering and keeps ordinary actions separate', async () => {
    const user = userEvent.setup();
    const add = vi.fn();
    const selection = vi.fn();
    const { container } = render(
      <Tabs defaultSelectedKey="one" onSelectionChange={selection}>
        <TabsList
          aria-label="Sections"
          renderAfterTab={(key) => (key === 'one' ? <Button onPress={add}>Add item</Button> : null)}
        >
          <TabsTrigger id="one">One</TabsTrigger>
          <TabsTrigger id="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent id="one">First page.</TabsContent>
        <TabsContent id="two">Second page.</TabsContent>
      </Tabs>,
    );
    const owner = screen.getByRole('tablist', { name: 'Sections' });
    const tabs = screen.getAllByRole('tab');
    await waitFor(() =>
      expect(owner.getAttribute('aria-owns')?.split(' ')).toEqual(tabs.map((tab) => tab.id)),
    );
    expect(container.querySelector('.ui-tabs__list')).toHaveAttribute('role', 'group');
    const panel = screen.getByRole('tabpanel');
    const selected = screen.getByRole('tab', { selected: true });
    expect(selected).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAttribute('aria-labelledby', selected.id);
    expectHooksMatchSpec(container, 'TABS', {
      slots: ['owner', 'action', 'list', 'tab', 'panel'],
    });
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    expect(add).toHaveBeenCalledOnce();
    expect(selection).not.toHaveBeenCalled();
    expect(panel).toHaveTextContent('First page.');
    await user.click(screen.getByRole('tab', { name: 'Two' }));
    expect(selection).toHaveBeenLastCalledWith('two');
  });
});

it('UIC-TABS-3.11 preserves typed and whitespace keys and keeps every action independent', async () => {
  const user = userEvent.setup();
  const selection = vi.fn();
  const seen = vi.fn((key: Key) => <Button>{`After ${typeof key}:${key}`}</Button>);
  render(
    <Tabs defaultSelectedKey={1} onSelectionChange={selection}>
      <TabsList aria-label="Typed pages" renderAfterTab={seen}>
        <TabsTrigger id={1}>Numeric</TabsTrigger>
        <TabsTrigger id="1">String</TabsTrigger>
        <TabsTrigger id=" one ">Spaced</TabsTrigger>
      </TabsList>
      <TabsContent id={1}>Numeric page.</TabsContent>
      <TabsContent id="1">String page.</TabsContent>
      <TabsContent id=" one ">Spaced page.</TabsContent>
    </Tabs>,
  );
  expect(seen).toHaveBeenCalledWith(1);
  expect(seen).toHaveBeenCalledWith('1');
  expect(seen).toHaveBeenCalledWith(' one ');
  expect(screen.getAllByRole('button')).toHaveLength(3);
  await user.click(screen.getByRole('tab', { name: 'String' }));
  expect(selection).toHaveBeenLastCalledWith('1');
  await user.click(screen.getByRole('tab', { name: 'Spaced' }));
  expect(selection).toHaveBeenLastCalledWith(' one ');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Spaced page.');
});

it('UIC-TABS-3.11 null action output retains the native list and its public render and ref', async () => {
  const listRef = { current: null as HTMLDivElement | null };
  const add = vi.fn();
  render(
    <Tabs>
      <TabsList
        ref={listRef}
        aria-label="Pages"
        renderAfterTab={() => null}
        onAdd={add}
        render={(props) => <div {...props} data-custom-list="true" />}
      >
        <TabsTrigger id="one">One</TabsTrigger>
        <TabsTrigger id="two">Two</TabsTrigger>
      </TabsList>
      <TabsContent id="one">First page.</TabsContent>
      <TabsContent id="two">Second page.</TabsContent>
    </Tabs>,
  );
  const list = screen.getByRole('tablist', { name: 'Pages' });
  expect(list).not.toHaveAttribute('aria-owns');
  expect(list).toHaveAttribute('data-custom-list', 'true');
  expect(listRef.current).toBe(list);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Add tab' }));
  expect(add).toHaveBeenCalledOnce();
});

const content = (replacement: boolean, extra: boolean) => (
  <Tabs>
    <TabsList
      aria-label="Pages"
      renderAfterTab={(key) => (key === 'one' ? <Button>Add item</Button> : null)}
      render={(props) => <div key={String(replacement)} {...props} />}
    >
      <TabsTrigger id="one">One</TabsTrigger>
      <TabsTrigger id="two">Two</TabsTrigger>
      {extra && <TabsTrigger id="three">Three</TabsTrigger>}
    </TabsList>
    <TabsContent id="one">First page.</TabsContent>
    <TabsContent id="two">Second page.</TabsContent>
    {extra && <TabsContent id="three">Third page.</TabsContent>}
  </Tabs>
);

it('UIC-TABS-3.11 tracks mounted ID changes and a replacement visual list', async () => {
  const { rerender } = render(content(false, false));
  const owner = screen.getByRole('tablist', { name: 'Pages' });
  const tab = screen.getByRole('tab', { name: 'One' });
  const id = tab.id;
  tab.id = `${id}-changed`;
  await waitFor(() => expect(owner.getAttribute('aria-owns')?.split(' ')).toContain(tab.id));
  expect(owner.getAttribute('aria-owns')?.split(' ')).not.toContain(id);
  tab.id = id;
  rerender(content(true, false));
  rerender(content(true, true));
  await waitFor(() =>
    expect(owner.getAttribute('aria-owns')?.split(' ')).toEqual(
      screen.getAllByRole('tab').map((element) => element.id),
    ),
  );
});

/** Tabs whose action, written inline, shows a count the parent holds. */
function Counted({ count }: { count: number }) {
  return (
    <Tabs defaultSelectedKey="one">
      <TabsList
        aria-label="Counted"
        overflow="menu"
        renderAfterTab={(key) => (key === 'one' ? <Button>{`Added ${count}`}</Button> : null)}
      >
        <TabsTrigger id="one">One</TabsTrigger>
        <TabsTrigger id="two">Two</TabsTrigger>
      </TabsList>
      <TabsContent id="one">First page.</TabsContent>
      <TabsContent id="two">Second page.</TabsContent>
    </Tabs>
  );
}

it('UIC-TABS-3.11 draws fresh actions on a parent render without measuring or observing the list again', () => {
  const observed = vi.spyOn(MutationObserver.prototype, 'observe');
  const listObservations = () =>
    observed.mock.calls.filter(
      ([target]) =>
        isElement(target) &&
        target.querySelector(':scope > .ui-tabs__list, :scope .ui-tabs__tab') !== null,
    );
  const { rerender } = render(<Counted count={0} />);
  const watching = listObservations().length;
  expect(watching).toBeGreaterThan(0);
  const style = vi.spyOn(window, 'getComputedStyle');
  // A new inline `renderAfterTab` that draws the same action.
  rerender(<Counted count={0} />);
  rerender(<Counted count={0} />);
  expect(style.mock.calls.filter(([element]) => element.closest('.ui-tabs'))).toEqual([]);
  rerender(<Counted count={2} />);
  expect(screen.getByText('Added 2')).toBeInTheDocument();
  expect(listObservations()).toHaveLength(watching);
});

function Views({ overlay, ...list }: TabsListProps & { overlay: ReactNode }) {
  return (
    <Tabs>
      <TabsList
        aria-label="Views"
        renderAfterTab={(key) => (key === 'a' ? overlay : null)}
        {...list}
      >
        <TabsTrigger id="a">Alpha</TabsTrigger>
        <TabsTrigger id="b">Beta</TabsTrigger>
      </TabsList>
      <TabsContent id="a">First page.</TabsContent>
      <TabsContent id="b">Second page.</TabsContent>
    </Tabs>
  );
}

describe('Overlays opened from a tab list', () => {
  const field = <input aria-label="Note" defaultValue="draft" />;

  it.each([
    [
      'popover',
      <PopoverTrigger key="popover">
        <Button>Add</Button>
        <Popover title="Add">{field}</Popover>
      </PopoverTrigger>,
    ],
    [
      'dialog',
      <DialogTrigger key="dialog">
        <Button>Add</Button>
        <Dialog title="Add">{field}</Dialog>
      </DialogTrigger>,
    ],
  ])('UIC-TABS-3.11 leaves the edit keys of a field in a %s to the field', async (_, overlay) => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<Views overlay={overlay} onRemove={onRemove} />);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const note = await screen.findByRole('textbox', { name: 'Note' });
    await user.click(note);
    await user.keyboard('{Backspace}{Home}{Delete}');
    expect(note).toHaveValue('raf');
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('UIC-TABS-3.11 removes no tab for Delete in a menu opened from the list', async () => {
    const user = userEvent.setup();
    const onRemoveTabs = vi.fn();
    const overlay = <DropdownMenu label="More" items={[{ id: 'sort', label: 'Sort' }]} />;
    render(<Views overlay={overlay} onRemoveTabs={onRemoveTabs} />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await screen.findByRole('menuitem', { name: 'Sort' });
    await user.keyboard('{ArrowDown}{Delete}');
    expect(onRemoveTabs).not.toHaveBeenCalled();
  });

  it('UIC-TABS-3.11 keeps the keys of tabs in an overlay from the list that opened it', async () => {
    const user = userEvent.setup();
    const outer = { onRemove: vi.fn(), onRename: vi.fn(), reorder: { onMove: vi.fn() } };
    const overlay = (
      <PopoverTrigger>
        <Button>Add</Button>
        <Popover title="Add">
          <div role="tablist" aria-label="Kinds">
            <button type="button" role="tab">
              Table
            </button>
          </div>
        </Popover>
      </PopoverTrigger>
    );
    render(<Views overlay={overlay} {...outer} />);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(await screen.findByRole('tab', { name: 'Table' }));
    await user.keyboard('{Delete}{Alt>}{ArrowRight}{/Alt}{F2}');
    expect(outer.onRemove).not.toHaveBeenCalled();
    expect(outer.reorder.onMove).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('UIC-TABS-3.11 draws the tabs of a list nested in a popover it opened', async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    const overlay = (
      <PopoverTrigger>
        <Button>Add</Button>
        <Popover title="Add">
          <Tabs>
            <TabsList aria-label="Kinds">
              <TabsTrigger id="table">Table</TabsTrigger>
              <TabsTrigger id="chart">Chart</TabsTrigger>
            </TabsList>
            <TabsContent id="table">Rows and columns.</TabsContent>
            <TabsContent id="chart">Bars and lines.</TabsContent>
          </Tabs>
        </Popover>
      </PopoverTrigger>
    );
    render(<Views overlay={overlay} onRemove={outer} />);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Table', 'Chart']);
    await user.click(dialog.getByRole('tab', { name: 'Chart' }));
    expect(dialog.getByRole('tabpanel', { name: 'Chart' })).toHaveTextContent('Bars and lines.');
    await user.keyboard('{Delete}');
    expect(outer).not.toHaveBeenCalled();
  });
});
