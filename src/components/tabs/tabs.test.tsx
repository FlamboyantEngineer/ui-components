import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ComponentProps, Profiler, StrictMode, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { InfoGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { I18nProvider } from '../../primitives/index.js';
import { Tabs, TabsContent, TabsList, type TabsProps, TabsTrigger } from './tabs.js';

/** Gives the document a font set whose `loadingdone` the test fires; returns the firing. */
function stubFonts() {
  const fonts = new EventTarget();
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
  return () => fonts.dispatchEvent(new Event('loadingdone'));
}

function Fruit(props: Omit<TabsProps, 'children'> & { listLabel?: string }) {
  const { listLabel = 'Fruit', ...rest } = props;
  return (
    <Tabs {...rest}>
      <TabsList aria-label={listLabel}>
        <TabsTrigger id="apple">Apple</TabsTrigger>
        <TabsTrigger id="banana">Banana</TabsTrigger>
        <TabsTrigger id="cherry">Cherry</TabsTrigger>
      </TabsList>
      <TabsContent id="apple">Apples are crisp.</TabsContent>
      <TabsContent id="banana">Bananas are soft.</TabsContent>
      <TabsContent id="cherry">Cherries are small.</TabsContent>
    </Tabs>
  );
}

function selected() {
  return screen.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true');
}

beforeAll(() => {
  // jsdom has no Web Animations; React Aria reads running animations before moving the indicator.
  if (typeof Element.prototype.getAnimations !== 'function') {
    Element.prototype.getAnimations = () => [];
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

function Forced() {
  const [key, setKey] = useState<Key>('apple');
  return (
    <Tabs selectedKey={key} onSelectionChange={setKey}>
      <TabsList aria-label="Fruit">
        <TabsTrigger id="apple">Apple</TabsTrigger>
        <TabsTrigger id="banana">Banana</TabsTrigger>
      </TabsList>
      <TabsContent id="apple">Apples</TabsContent>
      <TabsContent id="banana" shouldForceMount>
        Bananas
      </TabsContent>
    </Tabs>
  );
}

/** A host that holds a key no tab has and takes every selection it hears. */
function Repaired() {
  const [key, setKey] = useState<Key>('kiwi');
  return <Fruit selectedKey={key} onSelectionChange={setKey} />;
}

describe('Tabs', () => {
  it('UIC-TABS-2.2 UIC-COMPOSITION-4.1 updates disabled tabs when the caller mutates its set', () => {
    const keys = new Set(['banana']);
    const { rerender } = render(<Fruit disabledKeys={keys} />);
    keys.delete('banana');
    keys.add('cherry');
    rerender(<Fruit disabledKeys={keys} />);
    expect(screen.getByRole('tab', { name: 'Cherry' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('tab', { name: 'Banana' })).not.toHaveAttribute('aria-disabled');
  });

  it('UIC-TABS-1.1 renders a named tab list, tabs and the selected panel', () => {
    const { container } = render(<Fruit />);
    const list = screen.getByRole('tablist', { name: 'Fruit' });
    const tabs = within(list).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Apple', 'Banana', 'Cherry']);
    const apple = screen.getByRole('tab', { name: 'Apple' });
    expect(apple).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Banana' })).toHaveAttribute('aria-selected', 'false');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveTextContent('Apples are crisp.');
    expect(apple).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveAccessibleName('Apple');
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expectHooksMatchSpec(container, 'TABS', {
      slots: ['list', 'tab', 'indicator', 'label', 'panel'],
    });
  });

  it('UIC-TABS-1.3 reads no layout when selected tab lists unmount', () => {
    const lists = Array.from({ length: 200 }, (_, index) => (
      <Fruit key={index} listLabel={`Fruit ${index}`} />
    ));
    const { unmount } = render(<>{lists}</>);
    const style = vi.spyOn(window, 'getComputedStyle');
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    unmount();
    expect(style).not.toHaveBeenCalled();
    expect(box).not.toHaveBeenCalled();
  });

  it('UIC-TABS-1.3 measures the indicator it leaves so the next one slides from there', async () => {
    const user = userEvent.setup();
    render(<Fruit />);
    const style = vi.spyOn(window, 'getComputedStyle');
    await user.click(screen.getByRole('tab', { name: 'Cherry' }));
    const indicators = style.mock.calls.filter(([element]) =>
      element.classList.contains('ui-tabs__indicator'),
    );
    expect(indicators.length).toBeGreaterThan(0);
    expect(document.querySelector('[data-exiting]')).toBeNull();
  });

  it('UIC-TABS-2.1 reports only the selections the reader makes', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const { unmount } = render(<Fruit onSelectionChange={onSelectionChange} />);
    expect(selected()).toHaveTextContent('Apple');
    await user.click(screen.getByRole('tab', { name: 'Apple' }));
    expect(onSelectionChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('tab', { name: 'Cherry' }));
    await user.click(screen.getByRole('tab', { name: 'Cherry' }));
    await user.keyboard('{Enter} ');
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('cherry');
    await user.keyboard('{ArrowLeft}');
    expect(onSelectionChange).toHaveBeenLastCalledWith('banana');
    unmount();

    onSelectionChange.mockClear();
    render(<Fruit onSelectionChange={onSelectionChange} disabledKeys={['apple']} />);
    expect(selected()).toHaveTextContent('Banana');
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('UIC-TABS-2.1 reports nothing for a controlled key that names no tab', async () => {
    const onSelectionChange = vi.fn();
    render(<Fruit selectedKey="kiwi" onSelectionChange={onSelectionChange} />);
    await act(() => Promise.resolve());
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('UIC-TABS-2.1 reports the reader selections of a controlled key that names no tab', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(<Fruit selectedKey="kiwi" onSelectionChange={onSelectionChange} />);
    await act(() => Promise.resolve());
    await user.click(screen.getByRole('tab', { name: 'Banana' }));
    expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith('banana');
    await user.keyboard('{ArrowRight}');
    expect(onSelectionChange).toHaveBeenLastCalledWith('cherry');
  });

  it('UIC-TABS-2.1 lets a host repair a controlled key that names no tab', async () => {
    const user = userEvent.setup();
    render(<Repaired />);
    await act(() => Promise.resolve());
    expect(selected()).toBeUndefined();
    await user.tab();
    expect(screen.getByRole('tab', { name: 'Apple' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(selected()).toHaveTextContent('Banana');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Bananas are soft.');
  });

  it('UIC-TABS-1.1 draws no tab again for a parent render with equal props', async () => {
    const user = userEvent.setup();
    const drawn: string[] = [];
    const draw = (name: string) =>
      function Drawn(props: ComponentProps<'div'>) {
        drawn.push(name);
        return <div {...props} />;
      };
    const names = ['One', 'Two', 'Three', 'Four'];
    const renders = names.map((name) => draw(name));
    const tabs = () => (
      <Tabs>
        <TabsList aria-label="Sections">
          {names.map((name, index) => (
            // A label of text pieces is a new array on every render.
            <TabsTrigger key={name} id={name} render={renders[index]}>
              Section {name}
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
    const { rerender } = render(tabs());
    await act(() => Promise.resolve());
    drawn.length = 0;
    rerender(tabs());
    rerender(tabs());
    expect(drawn).toEqual([]);
    await user.click(screen.getByRole('tab', { name: 'Section Three' }));
    expect(drawn).toContain('Three');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('About Three');
  });

  it('UIC-TABS-1.1 commits once when its tab list is drawn again unchanged', () => {
    let commits = 0;
    const counted = () => (
      <Profiler id="tabs" onRender={() => (commits += 1)}>
        <Tabs>
          <TabsList aria-label="Sections">
            <TabsTrigger id="one">One</TabsTrigger>
            <TabsTrigger id="two">Two</TabsTrigger>
          </TabsList>
        </Tabs>
      </Profiler>
    );
    const { rerender } = render(counted());
    for (let draw = 0; draw < 4; draw += 1) {
      commits = 0;
      rerender(counted());
      expect(commits).toBe(1);
    }
  });

  it('UIC-TABS-1.1 follows a controlled selection and an uncontrolled default', async () => {
    const onSelectionChange = vi.fn();
    const { rerender } = render(
      <Fruit selectedKey="banana" onSelectionChange={onSelectionChange} />,
    );
    expect(selected()).toHaveTextContent('Banana');
    await userEvent.click(screen.getByRole('tab', { name: 'Cherry' }));
    expect(onSelectionChange).toHaveBeenCalledWith('cherry');
    expect(selected()).toHaveTextContent('Banana');
    rerender(<Fruit selectedKey="cherry" onSelectionChange={onSelectionChange} />);
    expect(selected()).toHaveTextContent('Cherry');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cherries are small.');

    rerender(<Fruit key="uncontrolled" defaultSelectedKey="banana" />);
    expect(selected()).toHaveTextContent('Banana');
    await userEvent.click(screen.getByRole('tab', { name: 'Apple' }));
    expect(selected()).toHaveTextContent('Apple');
  });

  it.each([
    [2.9, '2+'],
    [-1, '5'],
    [Number.NaN, '5'],
    [Number.POSITIVE_INFINITY, '5'],
  ])('UIC-TABS-1.2 normalizes the count cap %s like other library counts', (countMax, shown) => {
    render(
      <Tabs>
        <TabsList aria-label="Counted">
          <TabsTrigger id="counted" count={5.9} countMax={Number(countMax)}>
            Entries
          </TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const tab = screen.getByRole('tab', { name: `Entries ${shown}` });
    expect(tab).toHaveAccessibleDescription('5 items');
    expect(tab.querySelector('.ui-tabs__count')).toHaveTextContent(String(shown));
  });

  it('UIC-TABS-1.2 draws icons, labels and capped counts described with the full count', () => {
    const { container } = render(
      <>
        <p id="mail-hint" hidden>
          older than a year
        </p>
        <Tabs>
          <TabsList aria-label="Mail">
            <TabsTrigger id="inbox" icon={InfoGlyph} count={15} countMax={9}>
              Inbox
            </TabsTrigger>
            <TabsTrigger id="sent" icon={<svg className="custom-glyph" />} count={9} countMax={9}>
              Sent
            </TabsTrigger>
            <TabsTrigger id="drafts" count={3} countLabel="3 unsaved">
              Drafts
            </TabsTrigger>
            <TabsTrigger id="spam" count={0}>
              Spam
            </TabsTrigger>
            <TabsTrigger id="archive" count={250} aria-describedby="mail-hint">
              Archive
            </TabsTrigger>
          </TabsList>
          <TabsContent id="inbox">Inbox panel</TabsContent>
        </Tabs>
      </>,
    );
    const inbox = screen.getByRole('tab', { name: 'Inbox 9+' });
    expect(inbox).toHaveAccessibleDescription('15 items');
    expect(inbox.querySelector('.ui-tabs__count')).toHaveTextContent('9+');
    expect(inbox.querySelector('.ui-tabs__label')).toHaveAttribute('data-label', 'Inbox');
    const icon = inbox.querySelector('.ui-tabs__icon');
    expect(icon).toHaveClass('ui-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.custom-glyph')?.parentElement).toHaveClass('ui-tabs__icon');
    const sent = screen.getByRole('tab', { name: 'Sent 9' });
    expect(sent).toHaveAccessibleDescription('9 items');
    expect(screen.getByRole('tab', { name: 'Drafts 3' })).toHaveAccessibleDescription('3 unsaved');
    const spam = screen.getByRole('tab', { name: 'Spam' });
    expect(spam.querySelector('.ui-tabs__count')).toBeNull();
    expect(spam).not.toHaveAttribute('aria-describedby');
    const archive = screen.getByRole('tab', { name: 'Archive 99+' });
    expect(archive).toHaveAccessibleDescription('older than a year 250 items');
    expectHooksMatchSpec(container, 'TABS', {
      slots: ['list', 'tab', 'indicator', 'icon', 'label', 'count', 'panel'],
    });
  });

  it('UIC-TABS-1.3 puts the selection indicator in the selected tab only', async () => {
    const { container } = render(<Fruit />);
    const apple = screen.getByRole('tab', { name: 'Apple' });
    expect(apple.querySelector('.ui-tabs__indicator')).not.toBeNull();
    expect(container.querySelectorAll('.ui-tabs__indicator')).toHaveLength(1);
    await userEvent.click(screen.getByRole('tab', { name: 'Banana' }));
    await waitFor(() => {
      expect(container.querySelectorAll('.ui-tabs__indicator')).toHaveLength(1);
    });
    expect(
      screen.getByRole('tab', { name: 'Banana' }).querySelector('.ui-tabs__indicator'),
    ).not.toBeNull();
    expectHooksMatchSpec(container, 'TABS', { slots: ['indicator'] });
  });

  it('UIC-TABS-1.7 publishes the list variant, default when unset', () => {
    const { container, rerender } = render(
      <Tabs>
        <TabsList aria-label="Fruit">
          <TabsTrigger id="apple">Apple</TabsTrigger>
        </TabsList>
        <TabsContent id="apple">Apples are crisp.</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole('tablist')).toHaveAttribute('data-variant', 'default');
    rerender(
      <Tabs>
        <TabsList aria-label="Fruit" variant="line">
          <TabsTrigger id="apple">Apple</TabsTrigger>
        </TabsList>
        <TabsContent id="apple">Apples are crisp.</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole('tablist')).toHaveAttribute('data-variant', 'line');
    expectHooksMatchSpec(container, 'TABS');
  });

  it('UIC-TABS-1.4 publishes size and orientation with defaults', () => {
    const { container, rerender } = render(<Fruit />);
    const root = htmlElement(container.querySelector('.ui-tabs'));
    expect(root).toHaveClass('ui-tabs');
    expect(root).toHaveAttribute('data-size', 'md');
    expect(root).toHaveAttribute('data-orientation', 'horizontal');
    for (const orientation of ['horizontal', 'vertical'] as const) {
      for (const size of ['sm', 'md', 'lg'] as const) {
        rerender(<Fruit size={size} orientation={orientation} />);
        expect(root).toHaveAttribute('data-size', size);
        expect(root).toHaveAttribute('data-orientation', orientation);
        const list = screen.getByRole('tablist');
        expect(list).toHaveAttribute('data-orientation', orientation);
        expect(list).toHaveAttribute('aria-orientation', orientation);
        expectHooksMatchSpec(container, 'TABS');
      }
    }
  });

  it('UIC-TABS-1.5 appends caller classes and forwards ids, refs, data attributes and events', async () => {
    const rootRef = { current: null as HTMLDivElement | null };
    const tabRef = { current: null as HTMLDivElement | null };
    const onContextMenu = vi.fn((event: React.MouseEvent) => event.preventDefault());
    const { container } = render(
      <Tabs className="caller-root" id="fruit" ref={rootRef} data-size="x">
        <TabsList aria-label="Fruit" className="caller-list">
          <TabsTrigger
            id="apple"
            className="caller-tab"
            ref={tabRef}
            data-section="a"
            onContextMenu={onContextMenu}
          >
            Apple
          </TabsTrigger>
        </TabsList>
        <TabsContent id="apple" className="caller-panel">
          Apples
        </TabsContent>
      </Tabs>,
    );
    const list = screen.getByRole('tablist', { name: 'Fruit' });
    const root = list.closest('.ui-tabs');
    expect(root).toHaveClass('ui-tabs', 'caller-root');
    expect(root).toHaveAttribute('id', 'fruit');
    expect(root).toHaveAttribute('data-size', 'md');
    expect(rootRef.current).toBe(root);
    expect(list).toHaveClass('ui-tabs__list', 'caller-list');
    const tab = screen.getByRole('tab');
    expect(tab).toHaveClass('ui-tabs__tab', 'caller-tab');
    expect(tab).toHaveAttribute('data-section', 'a');
    expect(tabRef.current).toBe(tab);
    expect(screen.getByRole('tabpanel')).toHaveClass('ui-tabs__panel', 'caller-panel');
    await userEvent.pointer({ keys: '[MouseRight]', target: tab });
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expectHooksMatchSpec(container, 'TABS', { callerAttributes: ['data-section'] });
  });

  it('UIC-TABS-2.1 roves focus with wrapping arrows, Home and End, selecting automatically', async () => {
    render(<Fruit />);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'Apple' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Banana' })).toHaveAttribute('tabindex', '-1');
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Banana' })).toHaveFocus();
    expect(selected()).toHaveTextContent('Banana');
    await userEvent.keyboard('{End}');
    expect(selected()).toHaveTextContent('Cherry');
    await userEvent.keyboard('{ArrowRight}');
    expect(selected()).toHaveTextContent('Apple');
    await userEvent.keyboard('{ArrowLeft}');
    expect(selected()).toHaveTextContent('Cherry');
    await userEvent.keyboard('{Home}');
    expect(selected()).toHaveTextContent('Apple');
  });

  it('UIC-TABS-2.1 uses vertical arrows, mirrors in right-to-left and supports manual activation', async () => {
    const { unmount } = render(<Fruit orientation="vertical" />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');
    expect(selected()).toHaveTextContent('Banana');
    await userEvent.keyboard('{ArrowUp}');
    expect(selected()).toHaveTextContent('Apple');
    unmount();

    const { unmount: unmountRtl } = render(
      <I18nProvider locale="he-IL">
        <Fruit />
      </I18nProvider>,
    );
    await userEvent.tab();
    await userEvent.keyboard('{ArrowLeft}');
    expect(selected()).toHaveTextContent('Banana');
    unmountRtl();

    render(<Fruit keyboardActivation="manual" />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Banana' })).toHaveFocus();
    expect(selected()).toHaveTextContent('Apple');
    await userEvent.keyboard(' ');
    expect(selected()).toHaveTextContent('Banana');
  });

  it('UIC-TABS-2.2 skips and refuses disabled tabs, or disables every tab', async () => {
    const onSelectionChange = vi.fn();
    const { container, rerender } = render(
      <Tabs onSelectionChange={onSelectionChange}>
        <TabsList aria-label="Fruit">
          <TabsTrigger id="apple">Apple</TabsTrigger>
          <TabsTrigger id="banana" isDisabled>
            Banana
          </TabsTrigger>
          <TabsTrigger id="cherry">Cherry</TabsTrigger>
        </TabsList>
        <TabsContent id="apple">Apples</TabsContent>
        <TabsContent id="cherry">Cherries</TabsContent>
      </Tabs>,
    );
    onSelectionChange.mockClear();
    const banana = screen.getByRole('tab', { name: 'Banana' });
    expect(banana).toHaveAttribute('aria-disabled', 'true');
    expect(banana).toHaveAttribute('data-disabled', 'true');
    await userEvent.click(banana);
    expect(onSelectionChange).not.toHaveBeenCalled();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(selected()).toHaveTextContent('Cherry');
    expect(onSelectionChange).toHaveBeenCalledWith('cherry');
    expectHooksMatchSpec(container, 'TABS');

    rerender(<Fruit isDisabled />);
    expect(container.querySelector('.ui-tabs')).toHaveAttribute('data-disabled', 'true');
    for (const tab of screen.getAllByRole('tab')) {
      expect(tab).toHaveAttribute('aria-disabled', 'true');
    }
    expectHooksMatchSpec(container, 'TABS');
  });

  it('UIC-TABS-2.3 renders link tabs that navigate through the provider router', async () => {
    const navigate = vi.fn();
    render(
      <UiProvider navigate={navigate}>
        <Tabs selectedKey="overview">
          <TabsList aria-label="Sections">
            <TabsTrigger id="overview" href="/overview">
              Overview
            </TabsTrigger>
            <TabsTrigger id="settings" href="/settings">
              Settings
            </TabsTrigger>
          </TabsList>
          <TabsContent id="overview">Overview panel</TabsContent>
        </Tabs>
      </UiProvider>,
    );
    const settings = screen.getByRole('tab', { name: 'Settings' });
    expect(settings.tagName).toBe('A');
    expect(settings).toHaveAttribute('href', '/settings');
    await userEvent.click(settings);
    expect(navigate).toHaveBeenCalledWith('/settings', undefined);
  });

  it('UIC-TABS-2.4 marks an overflowing list and scrolls the selected tab toward its middle', async () => {
    const scrollTo = vi.fn();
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
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const boxes = new Map<string, [number, number]>([
        ['Apple', [0, 150]],
        ['Banana', [150, 150]],
        ['Cherry', [300, 300]],
      ]);
      if (this.getAttribute('role') === 'tablist') return new DOMRect(0, 0, 200, 30);
      const [left, width] = boxes.get(this.textContent ?? '') ?? [0, 0];
      return new DOMRect(left - (this.parentElement?.scrollLeft ?? 0), 0, width, 30);
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });
    try {
      const { container } = render(<Fruit defaultSelectedKey="banana" />);
      const list = screen.getByRole('tablist');
      expect(list).toHaveAttribute('data-overflowing', 'true');
      // Banana's middle (225) minus the list's middle (100).
      await waitFor(() =>
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 125, behavior: 'smooth' }),
      );
      expectHooksMatchSpec(container, 'TABS');

      await userEvent.click(screen.getByRole('tab', { name: 'Cherry' }));
      // Cherry's middle (450) would need 350 of scroll; the range (500 - 200) stops it at 300.
      await waitFor(() =>
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: 'smooth' }),
      );
      await userEvent.click(screen.getByRole('tab', { name: 'Apple' }));
      await waitFor(() =>
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' }),
      );

      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
      await userEvent.click(screen.getByRole('tab', { name: 'Banana' }));
      await waitFor(() =>
        expect(scrollTo).toHaveBeenLastCalledWith({ left: 125, behavior: 'auto' }),
      );
    } finally {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
    }
  });

  it('UIC-TABS-2.4 follows tab content that changes outside a render and fonts that load', async () => {
    let textWidth = 10;
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist'
        ? (this.textContent ?? '').length * textWidth
        : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.getAttribute('role') === 'tablist' ? 200 : 0;
    });
    const loadFonts = stubFonts();
    try {
      render(<Fruit />);
      const list = screen.getByRole('tablist');
      expect(list).not.toHaveAttribute('data-overflowing');
      const badge = document.createElement('span');
      badge.textContent = ' (12 new)';
      act(() => screen.getByRole('tab', { name: 'Cherry' }).append(badge));
      await waitFor(() => expect(list).toHaveAttribute('data-overflowing', 'true'));
      act(() => badge.remove());
      await waitFor(() => expect(list).not.toHaveAttribute('data-overflowing'));
      textWidth = 20;
      act(() => {
        loadFonts();
      });
      await waitFor(() => expect(list).toHaveAttribute('data-overflowing', 'true'));
    } finally {
      vi.restoreAllMocks();
      delete (document as { fonts?: unknown }).fonts;
    }
  });

  it('UIC-TABS-2.4 leaves a list that fits unmarked and unscrolled', async () => {
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
      configurable: true,
      value: scrollTo,
    });
    try {
      render(<Fruit defaultSelectedKey="cherry" />);
      expect(screen.getByRole('tablist')).not.toHaveAttribute('data-overflowing');
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });

  it('UIC-TABS-1.1 keeps a custom panel mounted but hidden outside the selected tab', async () => {
    const user = userEvent.setup();
    render(
      <Tabs layout="fill">
        <TabsList aria-label="Fruit">
          <TabsTrigger id="apple">Apple</TabsTrigger>
          <TabsTrigger id="banana">Banana</TabsTrigger>
        </TabsList>
        <TabsContent
          id="apple"
          shouldForceMount
          render={(props, state) => <div {...props} data-inactive={state.isInert} />}
        >
          <input aria-label="Draft" />
        </TabsContent>
        <TabsContent id="banana" shouldForceMount>
          Bananas
        </TabsContent>
      </Tabs>,
    );
    const panel = screen.getByRole('tabpanel');
    const input = screen.getByRole('textbox', { name: 'Draft' });
    await user.type(input, 'Gala');
    await user.click(screen.getByRole('tab', { name: 'Banana' }));
    expect(panel).toHaveAttribute('hidden');
    expect(panel).toHaveAttribute('data-inactive', 'true');
    expect(input).not.toBeVisible();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Bananas');
    await user.click(screen.getByRole('tab', { name: 'Apple' }));
    expect(panel).not.toHaveAttribute('hidden');
    expect(screen.getByRole('textbox')).toHaveValue('Gala');
  });

  it('UIC-TABS-2.5 publishes hover, press and focus states on tabs, root and panels', async () => {
    const view = render(<Forced />);
    let container = view.container;
    const hidden = container.querySelector('.ui-tabs__panel[data-inert]');
    expect(hidden).toHaveTextContent('Bananas');
    expect(hidden).toHaveAttribute('inert');
    expect(hidden).toHaveAttribute('hidden');
    const banana = screen.getByRole('tab', { name: 'Banana' });
    await userEvent.hover(banana);
    expect(banana).toHaveAttribute('data-hovered', 'true');
    await userEvent.pointer({ keys: '[MouseLeft>]', target: banana });
    expect(banana).toHaveAttribute('data-pressed', 'true');
    expectHooksMatchSpec(container, 'TABS');
    await userEvent.pointer({ keys: '[/MouseLeft]', target: banana });
    await userEvent.unhover(banana);
    view.unmount();

    // A fresh render keeps the pointer sequence above from moving focus during the keyboard checks.
    container = render(<Forced />).container;
    await userEvent.tab();
    const focused = htmlElement(document.activeElement);
    expect(focused).toHaveAttribute('role', 'tab');
    expect(focused).toHaveAttribute('data-focus-visible', 'true');
    expect(focused).toHaveAttribute('data-focused', 'true');
    const root = htmlElement(container.querySelector('.ui-tabs'));
    expect(root).toHaveAttribute('data-focused', 'true');
    expect(root).toHaveAttribute('data-focus-visible', 'true');
    expect(focused).toHaveAttribute('data-selected', 'true');
    await userEvent.tab();
    const panel = screen.getAllByRole('tabpanel').find((element) => !element.hasAttribute('inert'));
    expect(panel).toHaveAttribute('data-focus-visible', 'true');
    expectHooksMatchSpec(container, 'TABS');
  });
});

const element = (storage: ReturnType<typeof createMemoryStorage>) => (
  <UiProvider locale="en-US" storage={storage}>
    <Fruit persistKey="fruit-tab" defaultSelectedKey="banana" />
  </UiProvider>
);

describe('Tabs hydration', () => {
  it.each([false, true])(
    'UIC-TABS-2.8 hydrates without taking focus (StrictMode %s)',
    async (strict) => {
      const page = (
        <UiProvider locale="en-US">
          <h1>Page</h1>
          <Fruit defaultSelectedKey="banana" />
        </UiProvider>
      );
      const host = document.createElement('div');
      document.body.append(host);
      host.innerHTML = renderToString(page);
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      let app: ReturnType<typeof hydrateRoot> | undefined;
      await act(async () => {
        app = hydrateRoot(host, strict ? <StrictMode>{page}</StrictMode> : page);
      });
      expect(document.body).toHaveFocus();
      expect(focus).not.toHaveBeenCalled();
      expect(screen.getByRole('tab', { name: 'Banana' })).toHaveAttribute('aria-selected', 'true');
      focus.mockRestore();
      act(() => app?.unmount());
      host.remove();
    },
  );
});

describe('Tabs remembered selection', () => {
  it('UIC-TABS-3.7 hydrates the default tab, then restores the stored one', async () => {
    const client = createMemoryStorage({ 'fruit-tab': '"cherry"' });
    const host = document.createElement('div');
    document.body.append(host);
    host.innerHTML = renderToString(element(createMemoryStorage()));
    expect(host).toHaveTextContent('Bananas are soft.');
    const recoverable: unknown[] = [];
    let app: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      app = hydrateRoot(host, element(client), {
        onRecoverableError: (error) => recoverable.push(error),
      });
    });
    expect(recoverable).toEqual([]);
    expect(selected()).toHaveTextContent('Cherry');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cherries are small.');
    expect(client.getItem('fruit-tab')).toBe('"cherry"');
    act(() => app?.unmount());
    host.remove();
  });

  it('UIC-TABS-3.7 keeps the hydrated tabs when the store holds nothing else to restore', async () => {
    const cases = [
      { stored: createMemoryStorage(), selection: {} },
      { stored: createMemoryStorage({ fruit: '"banana"' }), selection: {} },
      { stored: createMemoryStorage({ fruit: '"cherry"' }), selection: { selectedKey: 'banana' } },
    ];
    for (const { stored, selection } of cases) {
      const page = (storage: ReturnType<typeof createMemoryStorage>) => (
        <UiProvider locale="en-US" storage={storage}>
          <Fruit persistKey="fruit" defaultSelectedKey="banana" {...selection} />
        </UiProvider>
      );
      const host = document.createElement('div');
      document.body.append(host);
      host.innerHTML = renderToString(page(createMemoryStorage()));
      const list = host.querySelector('[role="tablist"]');
      const panel = host.querySelector('[role="tabpanel"]');
      let app: ReturnType<typeof hydrateRoot> | undefined;
      await act(async () => {
        app = hydrateRoot(host, page(stored));
      });
      expect(host.querySelector('[role="tablist"]')).toBe(list);
      expect(host.querySelector('[role="tabpanel"]')).toBe(panel);
      expect(panel).toHaveTextContent('Bananas are soft.');
      act(() => app?.unmount());
      host.remove();
    }
  });

  it('UIC-TABS-3.7 stores the selection and restores it when the tabs mount again', async () => {
    const storage = createMemoryStorage();
    const onSelectionChange = vi.fn();
    const { unmount } = render(
      <UiProvider storage={storage}>
        <Fruit
          persistKey="fruit-tab"
          defaultSelectedKey="banana"
          onSelectionChange={onSelectionChange}
        />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Banana');
    await userEvent.click(screen.getByRole('tab', { name: 'Cherry' }));
    expect(storage.getItem('fruit-tab')).toBe('"cherry"');
    expect(onSelectionChange).toHaveBeenLastCalledWith('cherry');
    unmount();
    render(
      <UiProvider storage={storage}>
        <Fruit persistKey="fruit-tab" defaultSelectedKey="banana" />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Cherry');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Cherries are small.');
  });

  it('UIC-TABS-3.7 falls back on an unreadable value and replaces a key no tab has', () => {
    const storage = createMemoryStorage({ broken: '{', stale: '"kiwi"', numbered: '[1]' });
    const { unmount } = render(
      <UiProvider storage={storage}>
        <Fruit persistKey="broken" defaultSelectedKey="cherry" />
        <Fruit persistKey="numbered" defaultSelectedKey="banana" listLabel="Numbered" />
      </UiProvider>,
    );
    const lists = screen.getAllByRole('tablist');
    expect(within(htmlElement(lists[0])).getByRole('tab', { selected: true })).toHaveTextContent(
      'Cherry',
    );
    expect(within(htmlElement(lists[1])).getByRole('tab', { selected: true })).toHaveTextContent(
      'Banana',
    );
    unmount();
    render(
      <UiProvider storage={storage}>
        <Fruit persistKey="stale" />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Apple');
    expect(storage.getItem('stale')).toBe('"apple"');
  });

  it('UIC-TABS-3.7 restores another key and never stores a controlled selection', async () => {
    const storage = createMemoryStorage({ first: '"banana"', second: '"cherry"' });
    const { rerender } = render(
      <UiProvider storage={storage}>
        <Fruit persistKey="first" />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Banana');
    rerender(
      <UiProvider storage={storage}>
        <Fruit persistKey="second" />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Cherry');
    rerender(
      <UiProvider storage={storage}>
        <Fruit persistKey="second" selectedKey="apple" />
      </UiProvider>,
    );
    expect(selected()).toHaveTextContent('Apple');
    await userEvent.click(screen.getByRole('tab', { name: 'Banana' }));
    expect(storage.getItem('second')).toBe('"cherry"');
  });
});

it('UIC-TABS-1.2 propagates the shared count appearance', () => {
  const { container } = render(
    <Tabs>
      <TabsList aria-label="Items">
        <TabsTrigger id="notes" count={7} countVariant="solid">
          Notes
        </TabsTrigger>
      </TabsList>
      <TabsContent id="notes">Content</TabsContent>
    </Tabs>,
  );
  expect(container.querySelector('.ui-tabs__count')).toHaveClass('ui-badge');
  expect(container.querySelector('.ui-tabs__count')).toHaveAttribute('data-variant', 'solid');
});
