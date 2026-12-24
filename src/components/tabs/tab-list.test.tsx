import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { Key } from '../../core/props.js';
import { Tabs, TabsContent, TabsList, type TabsListProps, TabsTrigger } from './tabs.js';

const fruit = ['Apple', 'Banana', 'Cherry', 'Fig', 'Grape'];

function Fruit({
  defaultSelectedKey,
  isDisabled,
  ...list
}: Partial<TabsListProps> & { defaultSelectedKey?: Key; isDisabled?: boolean }) {
  return (
    <Tabs defaultSelectedKey={defaultSelectedKey} isDisabled={isDisabled}>
      <TabsList aria-label="Fruit" {...list}>
        {fruit.map((name) => (
          <TabsTrigger key={name} id={name.toLowerCase()}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {fruit.map((name) => (
        <TabsContent key={name} id={name.toLowerCase()}>
          About {name}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Tabs are ten pixels per character; the bar around a list offers `room` pixels. */
function stubBar(room: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const width = this.getAttribute('role') === 'tab' ? (this.textContent ?? '').length * 10 : 0;
    return new DOMRect(0, 0, width, 30);
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('ui-tabs__bar') ? room : 0;
  });
}

function shownTabs(): string[] {
  return screen.getAllByRole('tab').map((tab) => tab.textContent ?? '');
}

beforeAll(() => {
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

const wheel = (init: WheelEventInit) => {
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
  act(() => {
    screen.getByRole('tab', { name: 'Banana' }).dispatchEvent(event);
  });
  return event.defaultPrevented;
};

function Editable() {
  const [names, setNames] = useState(['Apple', 'Banana', 'Cherry']);
  return (
    <Tabs>
      <TabsList
        aria-label="Fruit"
        onRemove={(key) => setNames((current) => current.filter((name) => name !== key))}
        onAdd={() => setNames((current) => [...current, `Fruit ${current.length + 1}`])}
      >
        {names.map((name) => (
          <TabsTrigger key={name} id={name}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** A width getter that gives the tab list `size` and every other element nothing. */
function listWidth(size: number) {
  return function (this: HTMLElement) {
    return this.getAttribute('role') === 'tablist' ? size : 0;
  };
}

describe('TabsList', () => {
  it('UIC-TABS-2.6 UIC-OVERFLOW-LIST-1.7 collapses the tabs that do not fit into a menu after the list', async () => {
    stubBar(160);
    const { container } = render(<Fruit overflow="menu" />);
    // Apple (50) and Banana (60) fit beside the menu; the others go into it.
    expect(shownTabs()).toEqual(['Apple', 'Banana']);
    const list = screen.getByRole('tablist', { name: 'Fruit' });
    expect(list).toHaveAttribute('data-overflowing', 'true');
    const bar = htmlElement(list.parentElement);
    expect(bar).toHaveClass('ui-tabs__bar');
    expect(bar).toHaveAttribute('data-overflow', 'menu');
    const more = screen.getByRole('button', { name: '3 more items' });
    expect(more.closest('.ui-tabs__overflow')).toBe(list.nextElementSibling);
    expectHooksMatchSpec(container, 'TABS', { slots: ['bar', 'list', 'tab', 'overflow'] });

    await userEvent.click(more);
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Cherry', 'Fig', 'Grape']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Grape' }));
    expect(screen.getByRole('tab', { name: 'Grape' })).toHaveAttribute('aria-selected', 'true');
    // Grape (50) is kept first, then Apple (50) and Banana (60) from the start.
    expect(shownTabs()).toEqual(['Apple', 'Banana', 'Grape']);
    expect(screen.getByRole('tabpanel')).toHaveTextContent('About Grape');
  });

  it('UIC-TABS-2.6 keeps the selected tab and shows a tab that keyboard focus reaches', async () => {
    stubBar(160);
    render(<Fruit overflow="menu" defaultSelectedKey="fig" />);
    expect(shownTabs()).toEqual(['Apple', 'Banana', 'Fig']);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'Fig' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Grape' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Grape' })).toHaveAttribute('aria-selected', 'true');
    expect(shownTabs()).toEqual(['Apple', 'Banana', 'Grape']);
  });

  it('UIC-TABS-2.6 renders every tab and no menu when they fit', () => {
    stubBar(400);
    render(<Fruit overflow="menu" />);
    expect(shownTabs()).toEqual(fruit);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('tablist')).not.toHaveAttribute('data-overflowing');
  });

  it('UIC-TABS-2.2 UIC-TABS-2.6 disables overflow choices and its trigger with every tab', async () => {
    const user = userEvent.setup();
    stubBar(160);
    const { rerender } = render(<Fruit overflow="menu" />);
    const apple = screen.getByRole('tab', { name: 'Apple' });
    const more = screen.getByRole('button', { name: '3 more items' });
    await user.click(more);
    await screen.findByRole('menu');
    const grape = screen.getByRole('menuitem', { name: 'Grape' });
    rerender(<Fruit overflow="menu" isDisabled />);
    expect(more).toBeDisabled();
    // The open overflow menu closes with its disabled trigger, and its choices choose nothing.
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await user.click(grape);
    expect(apple).toHaveAttribute('aria-selected', 'true');
    rerender(<Fruit overflow="menu" />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(more);
    await user.click(await screen.findByRole('menuitem', { name: 'Grape' }));
    expect(screen.getByRole('tab', { name: 'Grape' })).toHaveAttribute('aria-selected', 'true');
  });

  it.each([false, true])(
    'UIC-TABS-2.4 brings each selected tab of an overflowing list into view (Strict Mode %s)',
    async (reactStrictMode) => {
      const user = userEvent.setup();
      const scrollTo = vi.fn();
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(listWidth(500));
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(listWidth(200));
      Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
        configurable: true,
        value: scrollTo,
      });
      try {
        render(<Fruit defaultSelectedKey="grape" />, { reactStrictMode });
        await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1));
        await user.click(screen.getByRole('tab', { name: 'Cherry' }));
        await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(2));
      } finally {
        delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
      }
    },
  );

  it('UIC-TABS-2.7 draws scroll buttons at the edges that hide tabs and pages the list', async () => {
    const scrollTo = vi.fn(function (this: HTMLElement, { left }: ScrollToOptions) {
      this.scrollLeft = left ?? 0;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 500 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 200 : 0;
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });
    try {
      const { container } = render(<Fruit scrollButtons />);
      const list = screen.getByRole('tablist');
      await act(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(resolve);
          }),
      );
      const buttons = container.querySelectorAll('.ui-tabs__scroll-button');
      expect(buttons).toHaveLength(2);
      const back = elementOf(buttons[0], 'HTMLButtonElement');
      const forward = elementOf(buttons[1], 'HTMLButtonElement');
      expect(back).toHaveAttribute('aria-label', 'Scroll backward');
      expect(back).toHaveAttribute('hidden');
      expect(forward).toHaveAttribute('aria-label', 'Scroll forward');
      expect(forward).not.toHaveAttribute('hidden');
      expect(forward).toHaveAttribute('tabindex', '-1');
      expect(forward).toHaveAttribute('data-edge', 'end');
      await userEvent.click(forward);
      expect(scrollTo).toHaveBeenLastCalledWith({ left: 160, behavior: 'auto' });
      fireEvent.scroll(list);
      await act(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(resolve);
          }),
      );
      expect(back).not.toHaveAttribute('hidden');
      expectHooksMatchSpec(container, 'TABS', { slots: ['bar', 'list', 'scroll-button'] });
    } finally {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });

  it('UIC-TABS-2.4 scrolls an overflowing list with the wheel and keeps the wheel from the page', () => {
    render(<Fruit />);
    const list = screen.getByRole('tablist');
    const stub = (scrollWidth: number, scrollLeft = 0) =>
      Object.defineProperties(list, {
        clientWidth: { configurable: true, value: 200 },
        scrollWidth: { configurable: true, value: scrollWidth },
        scrollLeft: { configurable: true, value: scrollLeft, writable: true },
      });
    stub(500);
    expect(wheel({ deltaY: 120 })).toBe(true);
    expect(list.scrollLeft).toBe(120);
    // Trackpad travel along the list scrolls it as is.
    expect(wheel({ deltaX: 40, deltaY: 5 })).toBe(true);
    expect(list.scrollLeft).toBe(160);
    // At either end the list still holds the wheel, so the page behind it stays put.
    stub(500, 300);
    expect(wheel({ deltaY: 50 })).toBe(true);
    expect(list.scrollLeft).toBe(300);
    stub(500, 0);
    expect(wheel({ deltaY: -50 })).toBe(true);
    // A list whose tabs fit leaves the wheel to the page.
    stub(200);
    expect(wheel({ deltaY: 50 })).toBe(false);
  });

  it('UIC-TABS-2.9 fades the edges that hide tabs only when enabled', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 500 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 200 : 0;
    });
    const { container, rerender } = render(<Fruit showEdgeFades />);
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    const fades = container.querySelectorAll('.ui-tabs__fade');
    expect(fades).toHaveLength(2);
    expect(fades[0]).toHaveAttribute('data-edge', 'start');
    expect(fades[0]).toHaveAttribute('hidden');
    expect(fades[0]).toHaveAttribute('aria-hidden', 'true');
    expect(fades[1]).toHaveAttribute('data-edge', 'end');
    expect(fades[1]).not.toHaveAttribute('hidden');
    const list = screen.getByRole('tablist');
    list.scrollLeft = 100;
    fireEvent.scroll(list);
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    expect(fades[0]).not.toHaveAttribute('hidden');
    expectHooksMatchSpec(container, 'TABS', { slots: ['bar', 'list', 'fade'] });
    rerender(<Fruit />);
    expect(container.querySelector('.ui-tabs__fade')).toBeNull();
    expect(container.querySelector('.ui-tabs__bar')).toBeNull();
    rerender(<Fruit overflow="menu" showEdgeFades />);
    expect(container.querySelector('.ui-tabs__fade')).toBeNull();
  });

  it('UIC-TABS-2.7 does not draw its tabs again while the list scrolls', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 500 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 200 : 0;
    });
    const renders = vi.fn();
    const { container } = render(
      <Tabs>
        <TabsList
          aria-label="Fruit"
          scrollButtons
          onRemove={() => {}}
          onRename={() => {}}
          reorder={{ onMove: () => {} }}
          getMenuItems={(_key, standard) => standard}
        >
          {fruit.map((name) => (
            <TabsTrigger
              key={name}
              id={name.toLowerCase()}
              render={(props) => {
                renders(name);
                return <div {...props} />;
              }}
            >
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>,
    );
    const list = screen.getByRole('tablist');
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    const back = htmlElement(container.querySelector('.ui-tabs__scroll-button'));
    expect(back).toHaveAttribute('hidden');
    renders.mockClear();
    list.scrollLeft = 160;
    fireEvent.scroll(list);
    await act(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(resolve);
        }),
    );
    expect(back).not.toHaveAttribute('hidden');
    expect(renders).not.toHaveBeenCalled();
  });

  it('UIC-TABS-2.8 removes a tab by its close mark or the Delete key and adds one', async () => {
    const onRemove = vi.fn();
    const onAdd = vi.fn();
    const { container } = render(<Fruit onRemove={onRemove} onAdd={onAdd} />);
    const banana = screen.getByRole('tab', { name: 'Banana' });
    expect(banana).toHaveAttribute('aria-keyshortcuts', 'Delete');
    const mark = htmlElement(banana.querySelector('.ui-tabs__remove'));
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(mark);
    expect(onRemove).toHaveBeenLastCalledWith('banana');
    expect(banana).toHaveAttribute('aria-selected', 'false');

    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'Apple' })).toHaveFocus();
    await userEvent.keyboard('{Delete}');
    expect(onRemove).toHaveBeenLastCalledWith('apple');
    await userEvent.keyboard('{ArrowRight}{Backspace}');
    expect(onRemove).toHaveBeenLastCalledWith('banana');
    // Chords belong to the browser and the system: none of them removes a tab.
    onRemove.mockClear();
    for (const chord of [
      '{Alt>}{Backspace}{/Alt}',
      '{Meta>}{Backspace}{/Meta}',
      '{Control>}{Delete}{/Control}',
      '{Shift>}{Delete}{/Shift}',
    ]) {
      await userEvent.keyboard(chord);
    }
    expect(onRemove).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'TABS', { slots: ['bar', 'list', 'tab', 'remove', 'add'] });
  });

  it.each(['tabs', 'keys', 'tab'] as const)(
    'UIC-TABS-2.2 UIC-TABS-2.8 refuses a close mark while disabled through %s and follows changes',
    async (source) => {
      const user = userEvent.setup();
      const onRemove = vi.fn();
      const tabs = (isDisabled: boolean) => (
        <Tabs
          isDisabled={source === 'tabs' && isDisabled}
          disabledKeys={source === 'keys' && isDisabled ? ['banana'] : []}
        >
          <TabsList aria-label="Fruit" onRemove={onRemove}>
            <TabsTrigger id="apple">Apple</TabsTrigger>
            <TabsTrigger id="banana" isDisabled={source === 'tab' && isDisabled}>
              Banana
            </TabsTrigger>
          </TabsList>
        </Tabs>
      );
      const { rerender } = render(tabs(false));
      const banana = screen.getByRole('tab', { name: 'Banana' });
      const mark = htmlElement(banana.querySelector('.ui-tabs__remove'));
      await user.click(banana);
      rerender(tabs(true));
      await user.click(mark);
      await user.keyboard('{Delete}{Backspace}');
      expect(onRemove).not.toHaveBeenCalled();
      expect(mark).toBeInTheDocument();
      rerender(tabs(false));
      await user.click(mark);
      expect(onRemove).toHaveBeenCalledExactlyOnceWith('banana');
    },
  );

  it.each([true, false])(
    'UIC-TABS-2.8 keeps focus in place when the last tab closes (add button %s)',
    async (hasAdd) => {
      const user = userEvent.setup();
      function Closing() {
        const [names, setNames] = useState(['Apple', 'Banana']);
        return (
          <Tabs>
            <TabsList
              aria-label="Fruit"
              onRemove={(key) => setNames((current) => current.filter((name) => name !== key))}
              onAdd={hasAdd ? () => {} : undefined}
            >
              {names.map((name) => (
                <TabsTrigger key={name} id={name}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        );
      }
      render(<Closing />);
      await user.click(screen.getByRole('tab', { name: 'Apple' }));
      await user.keyboard('{Delete}');
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Banana' })).toHaveFocus());
      await user.keyboard('{Delete}');
      expect(screen.queryAllByRole('tab')).toHaveLength(0);
      if (hasAdd) expect(screen.getByRole('button', { name: 'Add tab' })).toHaveFocus();
      else expect(screen.getByRole('tablist', { name: 'Fruit' })).toHaveFocus();
    },
  );

  it('UIC-TABS-2.1 UIC-TABS-2.8 gives the tab stop to a tab enabled while none could stand in', async () => {
    const onSelectionChange = vi.fn();
    const show = (isDisabled: boolean) => (
      <Tabs selectedKey="missing" onSelectionChange={onSelectionChange}>
        <TabsList aria-label="Fruit">
          <TabsTrigger id="apple" isDisabled={isDisabled}>
            Apple
          </TabsTrigger>
        </TabsList>
      </Tabs>
    );
    const { rerender } = render(show(true));
    rerender(show(false));
    await waitFor(() => expect(screen.getByRole('tab')).toHaveAttribute('tabindex', '0'));
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('UIC-TABS-2.8 leaves a selection the host changes right after its selected tab left', async () => {
    const onSelectionChange = vi.fn();
    const show = (names: readonly string[], selectedKey: string) => (
      <Tabs selectedKey={selectedKey} onSelectionChange={onSelectionChange}>
        <TabsList aria-label="Fruit">
          {names.map((name) => (
            <TabsTrigger key={name} id={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    );
    const { rerender } = render(show(['Apple', 'Banana', 'Cherry'], 'Apple'));
    await act(async () => {
      flushSync(() => rerender(show(['Banana', 'Cherry'], 'Apple')));
      flushSync(() => rerender(show(['Banana', 'Cherry'], 'Cherry')));
      await Promise.resolve();
    });
    expect(screen.getByRole('tab', { name: 'Cherry' })).toHaveAttribute('aria-selected', 'true');
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('UIC-TABS-2.8 removes tabs a caller drops from its list', async () => {
    render(<Editable />);
    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));
    expect(shownTabs()).toEqual(['Apple', 'Banana', 'Cherry', 'Fruit 4']);
    await userEvent.click(screen.getByRole('tab', { name: 'Apple' }));
    await userEvent.keyboard('{Delete}');
    expect(shownTabs()).toEqual(['Banana', 'Cherry', 'Fruit 4']);
  });

  it.each(['uncontrolled', 'controlled'] as const)(
    'UIC-TABS-2.8 selects the tab after a removed selected one (%s)',
    async (mode) => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      function Removable() {
        const [names, setNames] = useState(['Alpha', 'Bravo', 'Charlie', 'Delta']);
        const [selected, setSelected] = useState<Key>('Charlie');
        const selection =
          mode === 'controlled'
            ? {
                selectedKey: selected,
                onSelectionChange: (key: Key) => {
                  onSelectionChange(key);
                  setSelected(key);
                },
              }
            : { defaultSelectedKey: 'Charlie', onSelectionChange };
        return (
          <Tabs {...selection}>
            <TabsList
              aria-label="Letters"
              onRemove={(key) => setNames((current) => current.filter((name) => name !== key))}
            >
              {names.map((name) => (
                <TabsTrigger key={name} id={name}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
            {names.map((name) => (
              <TabsContent key={name} id={name}>
                About {name}
              </TabsContent>
            ))}
          </Tabs>
        );
      }
      render(<Removable />);
      act(() => screen.getByRole('tab', { name: 'Charlie' }).focus());
      await user.keyboard('{Delete}');
      await waitFor(() =>
        expect(screen.getByRole('tab', { name: 'Delta' })).toHaveAttribute('aria-selected', 'true'),
      );
      expect(screen.getByRole('tabpanel')).toHaveTextContent('About Delta');
      // The first tab, which React Aria picks while the removed key is gone, is not reported.
      expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('Delta');
      // The close mark of the last tab, now selected, selects the one before it.
      await user.click(
        htmlElement(screen.getByRole('tab', { name: 'Delta' }).querySelector('.ui-tabs__remove')),
      );
      await waitFor(() =>
        expect(screen.getByRole('tab', { name: 'Bravo' })).toHaveAttribute('aria-selected', 'true'),
      );
      expect(screen.getByRole('tabpanel')).toHaveTextContent('About Bravo');
      expect(onSelectionChange.mock.calls).toEqual([['Delta'], ['Bravo']]);
    },
  );

  it('UIC-TABS-1.6 renders the family through caller elements with their states', () => {
    render(
      <Tabs render={(props, state) => <div {...props} data-swapped={state.orientation} />}>
        <TabsList
          aria-label="Fruit"
          render={(props, state) => <div {...props} data-swapped={`list ${state.orientation}`} />}
        >
          <TabsTrigger
            id="apple"
            render={(props, state) => (
              <div {...props} data-swapped={state.isSelected ? 'selected tab' : 'tab'} />
            )}
          >
            Apple
          </TabsTrigger>
        </TabsList>
        <TabsContent
          id="apple"
          render={(props, state) => (
            <div {...props} data-swapped={state.isInert ? 'inert panel' : 'panel'} />
          )}
        >
          Apples
        </TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole('tablist')).toHaveAttribute('data-swapped', 'list horizontal');
    expect(screen.getByRole('tab')).toHaveAttribute('data-swapped', 'selected tab');
    expect(screen.getByRole('tab')).toHaveClass('ui-tabs__tab');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-swapped', 'panel');
    expect(screen.getByRole('tablist').closest('.ui-tabs')).toHaveAttribute(
      'data-swapped',
      'horizontal',
    );
  });
});
