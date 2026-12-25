import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, useRef, useState } from 'react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { boxRect } from '../../../test/rects.js';
import { expectRootProps } from '../../../test/root-props.js';
import type { Key } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { Outline, type OutlineProps } from './outline.js';
import { nestOutlineHeadings, type OutlineHeading } from './outline-tree.js';

const headings: readonly OutlineHeading[] = [
  { id: 'intro', label: 'Introduction', level: 1 },
  { id: 'scope', label: 'Scope', level: 2 },
  { id: 'terms', label: 'Terms', level: 2 },
  { id: 'abbreviations', label: 'Abbreviations', level: 3 },
  { id: 'design', label: 'Design', level: 1 },
  { id: 'layout', label: 'Layout', level: 2 },
];

const item = (name: string) =>
  htmlElement(screen.getByRole('link', { name: new RegExp(`${name}$`) }).closest('li'));
const toggle = (name: string) => screen.getByRole('button', { name: `Sections in ${name}` });

let scrollIntoView: Mock<Element['scrollIntoView']>;

beforeEach(() => {
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
});

const currentName = () =>
  document.querySelector('.ui-outline [aria-current="location"]')?.textContent;

function Late({ viewportKey }: { viewportKey: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <Outline headings={headings.slice(0, 2)} viewportRef={ref} />
      {viewportKey === null ? null : (
        <div key={viewportKey} ref={ref} role="region" aria-label={viewportKey}>
          <h2 id="intro">Introduction</h2>
          <h2 id="scope">Scope</h2>
        </div>
      )}
    </>
  );
}

const preventLeave = (event: Event) => event.preventDefault();

function Embedded({ hasViewport }: { hasViewport: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <Outline headings={headings.slice(0, 3)} viewportRef={hasViewport ? ref : undefined} />
      <div ref={ref} role="region" aria-label="Viewport">
        <h2 id="intro">Introduction</h2>
        <h2 id="terms" tabIndex={-1}>
          Terms
        </h2>
      </div>
    </>
  );
}

const pause = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 550);
  });

function Controlled(props: Partial<OutlineProps>) {
  const [keys, setKeys] = useState<Set<Key>>(new Set(['intro']));
  return (
    <>
      <output aria-label="Expanded">{[...keys].join(',')}</output>
      <Outline
        {...props}
        headings={headings}
        expandedKeys={keys}
        onExpandedChange={(next) => setKeys(new Set([...next].filter((key) => key !== 'terms')))}
      />
    </>
  );
}

const link = (name: string) => screen.getByRole('link', { name });

const outlineExpanded = (expandedKeys: string[]) => (
  <Outline headings={headings} expandedKeys={expandedKeys} />
);

const outlineOf = (list: readonly OutlineHeading[]) => <Outline headings={list} />;

const outlineBesideButton = (expandedKeys: string[]) => (
  <>
    <Outline headings={headings} expandedKeys={expandedKeys} />
    <button type="button">Elsewhere</button>
  </>
);

describe('Outline', () => {
  it('UIC-OUTLINE-1.1 renders a named navigation landmark of nested heading links', () => {
    const { container } = render(<Outline headings={headings} />);
    const nav = screen.getByRole('navigation', { name: 'Outline' });
    expect(nav).toHaveClass('ui-outline');
    expect(nav.tagName).toBe('NAV');
    const top = htmlElement(nav.querySelector(':scope > ol.ui-outline__list'));
    expect([...top.children].map((child) => child.tagName)).toEqual(['LI', 'LI']);
    const link = screen.getByRole('link', { name: 'Scope' });
    expect(link).toHaveAttribute('href', '#scope');
    expect(link).toHaveClass('ui-outline__link');
    expect(link.querySelector('.ui-outline__label')).toHaveTextContent('Scope');
    expect(item('Scope')).toHaveAttribute('data-level', '2');
    expect(item('Scope').querySelector('.ui-outline__row')).toContainElement(link);
    expectHooksMatchSpec(container, 'OUTLINE', { slots: ['list', 'item', 'row', 'link', 'label'] });
  });

  it('UIC-OUTLINE-1.1 takes its name from the caller or the provider', () => {
    const { rerender } = render(<Outline headings={headings} aria-label="On this page" />);
    expect(screen.getByRole('navigation', { name: 'On this page' })).toBeInTheDocument();
    rerender(
      <>
        <h2 id="contents-title">Contents</h2>
        <Outline headings={headings} aria-labelledby="contents-title" />
      </>,
    );
    expect(screen.getByRole('navigation', { name: 'Contents' })).not.toHaveAttribute('aria-label');
    rerender(
      <UiProvider messages={{ outline: 'Sommaire' }}>
        <Outline headings={headings} />
      </UiProvider>,
    );
    expect(screen.getByRole('navigation', { name: 'Sommaire' })).toBeInTheDocument();
  });

  it('UIC-OUTLINE-1.2 nests each heading under the nearest shallower heading before it', () => {
    const tree = nestOutlineHeadings([
      { id: 'a', label: 'A', level: 2 },
      { id: 'b', label: 'B', level: 1 },
      { id: 'c', label: 'C', level: 3 },
      { id: 'd', label: 'D', level: 2 },
      { id: 'e', label: 'E', level: 3 },
    ]);
    // oxlint-disable-next-line quality/no-unknown-returns -- a nested description compared with toEqual
    const describe = (entries: typeof tree): unknown =>
      entries.map((entry) => [entry.heading.id, entry.path.join('.'), describe(entry.children)]);
    expect(describe(tree)).toEqual([
      ['a', '0', []],
      [
        'b',
        '1',
        [
          ['c', '1.0', []],
          ['d', '1.1', [['e', '1.1.0', []]]],
        ],
      ],
    ]);
    expect(tree[1]?.children[1]?.children[0]?.ancestors).toEqual(['b', 'd']);
    render(<Outline headings={headings} />);
    const terms = item('Terms');
    expect(within(terms).getByRole('link', { name: 'Abbreviations' })).toBeInTheDocument();
    expect(item('Introduction')).toContainElement(terms);
  });

  it('UIC-OUTLINE-1.2 starts at the top when a heading reaches the numeric lower bound', () => {
    const tree = nestOutlineHeadings([
      { id: 'first', label: 'First', level: 1 },
      { id: 'next', label: 'Next', level: -Infinity },
      { id: 'details', label: 'Details', level: 2 },
      { id: 'last', label: 'Last', level: -Infinity },
    ]);
    expect(tree.map(({ heading }) => heading.id)).toEqual(['first', 'next', 'last']);
    expect(tree[1]?.children[0]?.heading.id).toBe('details');
  });

  it('UIC-OUTLINE-1.3 numbers entries by their place in the outline', () => {
    const { container, rerender } = render(<Outline headings={headings} isNumbered />);
    expect(screen.getByRole('navigation')).toHaveAttribute('data-numbered', 'true');
    expect(screen.getByRole('link', { name: '1.2.1 Abbreviations' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2.1 Layout' })).toBeInTheDocument();
    expect(item('Layout').querySelector('.ui-outline__number')).toHaveTextContent('2.1');
    expectHooksMatchSpec(container, 'OUTLINE', { slots: ['number'] });
    rerender(
      <Outline
        headings={headings}
        isNumbered
        numberOptions={{ styles: ['upper-roman', 'lower-alpha'], separator: '-' }}
      />,
    );
    expect(screen.getByRole('link', { name: 'I-b-a Abbreviations' })).toBeInTheDocument();
    rerender(<Outline headings={headings} />);
    expect(container.querySelector('.ui-outline__number')).toBeNull();
    expect(screen.getByRole('navigation')).not.toHaveAttribute('data-numbered');
  });

  it('UIC-OUTLINE-1.4 shows loading and empty notices', () => {
    const { container, rerender } = render(<Outline headings={[]} loadingState="loading" />);
    const nav = screen.getByRole('navigation');
    // A busy ancestor would hold the status back.
    expect(nav).not.toHaveAttribute('aria-busy');
    expect(nav).toHaveAttribute('data-loading', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(container.querySelector('.ui-outline__empty')).toHaveClass('ui-empty-state');
    expectHooksMatchSpec(container, 'OUTLINE', { slots: ['empty'] });
    rerender(<Outline headings={[]} emptyState="No headings yet." />);
    expect(nav).not.toHaveAttribute('aria-busy');
    expect(container.querySelector('.ui-outline__empty')).toHaveTextContent('No headings yet.');
    rerender(<Outline headings={[]} />);
    expect(container.querySelector('.ui-outline__empty')).toBeNull();
    rerender(<Outline headings={headings} loadingState="loading" emptyState="No headings yet." />);
    expect(container.querySelector('.ui-outline__empty')).toBeNull();
    expect(nav).toHaveAttribute('aria-busy', 'true');
  });

  it('UIC-OUTLINE-2.1 marks the current heading and the entries around it', () => {
    const { container, rerender } = render(
      <Outline headings={headings} currentKey="abbreviations" />,
    );
    const current = screen.getByRole('link', { name: 'Abbreviations' });
    expect(current).toHaveAttribute('aria-current', 'location');
    expect(item('Abbreviations')).toHaveAttribute('data-current', 'true');
    expect(item('Terms')).toHaveAttribute('data-current-within', 'true');
    expect(item('Introduction')).toHaveAttribute('data-current-within', 'true');
    expect(item('Design')).not.toHaveAttribute('data-current-within');
    expect(container.querySelectorAll('[aria-current]')).toHaveLength(1);
    expectHooksMatchSpec(container, 'OUTLINE');
    rerender(<Outline headings={headings} currentKey={null} />);
    expect(container.querySelectorAll('[aria-current], [data-current]')).toHaveLength(0);
  });

  it('UIC-OUTLINE-2.1 starts at a default current heading and reports a followed entry', async () => {
    const user = userEvent.setup();
    const onCurrentKeyChange = vi.fn();
    render(
      <Outline
        headings={headings}
        defaultCurrentKey="scope"
        onCurrentKeyChange={onCurrentKeyChange}
      />,
    );
    expect(currentName()).toBe('Scope');
    await user.click(screen.getByRole('link', { name: 'Design' }));
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('design', { reason: 'follow' });
    expect(currentName()).toBe('Design');
  });

  it('UIC-OUTLINE-4.1 tells the focused link whether its section is expanded', async () => {
    const user = userEvent.setup();
    render(<Outline headings={headings} />);
    const intro = screen.getByRole('link', { name: 'Introduction' });
    expect(intro).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Scope' })).not.toHaveAttribute('aria-expanded');
    intro.focus();
    await user.keyboard('{ArrowLeft}');
    expect(intro).toHaveAttribute('aria-expanded', 'false');
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-OUTLINE-2.2 follows the heading the viewport is scrolled to', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
    // The heading tracking reads positions once per animation frame.
    const scroll = (element: HTMLElement) => {
      fireEvent.scroll(element);
      act(() => frames.splice(0).forEach((callback) => callback(0)));
    };
    const tops = new Map([
      ['intro', 0],
      ['scope', 300],
      ['terms', 600],
      ['design', 900],
    ]);
    let scrollTop = 0;
    const onCurrentKeyChange = vi.fn();
    function Reader({ currentKey, offset }: { currentKey?: string; offset?: number }) {
      const ref = useRef<HTMLDivElement>(null);
      return (
        <>
          <Outline
            headings={headings.filter((heading) => tops.has(heading.id))}
            viewportRef={ref}
            currentKey={currentKey}
            onCurrentKeyChange={onCurrentKeyChange}
            trackingOffset={offset}
          />
          <div ref={ref} role="region" aria-label="Viewport">
            {[...tops.keys()].map((id) => (
              <h2 key={id} id={id}>
                {id}
              </h2>
            ))}
          </div>
        </>
      );
    }
    const { rerender } = render(<Reader />);
    const viewport = screen.getByRole('region', { name: 'Viewport' });
    Object.defineProperties(viewport, {
      scrollTop: { configurable: true, get: () => scrollTop },
      scrollHeight: { configurable: true, get: () => 2000 },
      clientHeight: { configurable: true, get: () => 200 },
    });
    viewport.getBoundingClientRect = () => boxRect({ top: 0 });
    for (const heading of viewport.querySelectorAll('h2')) {
      heading.getBoundingClientRect = () =>
        boxRect({ top: (tops.get(heading.id) ?? 0) - scrollTop });
    }
    scroll(viewport);
    expect(currentName()).toBe('Introduction');
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('intro', { reason: 'scroll' });
    scrollTop = 620;
    scroll(viewport);
    expect(currentName()).toBe('Terms');
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('terms', { reason: 'scroll' });
    scrollTop = 560;
    scroll(viewport);
    expect(currentName()).toBe('Scope');
    rerender(<Reader offset={60} />);
    expect(currentName()).toBe('Terms');
    rerender(<Reader currentKey="design" />);
    expect(currentName()).toBe('Design');
    // A controlled outline still tracks and reports, and shows what the host passes.
    scrollTop = 20;
    scroll(viewport);
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('intro', { reason: 'scroll' });
    expect(currentName()).toBe('Design');
  });

  it('UIC-OUTLINE-2.2 follows a viewport that mounts late or is replaced under the same ref', () => {
    const frames = new Map<number, FrameRequestCallback>();
    let frameId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++frameId, callback);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    const { rerender } = render(<Late viewportKey={null} />);
    expect(currentName()).toBeUndefined();
    // Without layout every heading's top has reached the viewport's: the last is current.
    rerender(<Late viewportKey="First" />);
    expect(currentName()).toBe('Scope');
    rerender(<Late viewportKey="Second" />);
    const viewport = screen.getByRole('region', { name: 'Second' });
    Object.defineProperties(viewport, {
      scrollHeight: { configurable: true, get: () => 2000 },
      clientHeight: { configurable: true, get: () => 200 },
    });
    const scope = within(viewport).getByRole('heading', { name: 'Scope' });
    scope.getBoundingClientRect = () => boxRect({ top: 500 });
    fireEvent.scroll(viewport);
    expect(currentName()).toBe('Scope');
    act(() => {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach((callback) => callback(0));
    });
    expect(currentName()).toBe('Introduction');
  });

  it('UIC-OUTLINE-3.1 scrolls to a followed heading and focuses it when it takes focus', async () => {
    const onNavigate = vi.fn();
    render(
      <>
        <Outline headings={headings} onNavigate={onNavigate} />
        <h2 id="scope" tabIndex={-1}>
          Scope
        </h2>
        <h2 id="layout">Layout</h2>
      </>,
    );
    const scope = screen.getByRole('link', { name: 'Scope' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    scope.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('scope');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById('scope'));
    expect(document.getElementById('scope')).toHaveFocus();

    screen.getByRole('link', { name: 'Layout' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenLastCalledWith('layout');
    expect(scrollIntoView.mock.contexts[1]).toBe(document.getElementById('layout'));
    expect(screen.getByRole('link', { name: 'Layout' })).toHaveFocus();

    await userEvent.click(screen.getByRole('link', { name: 'Terms' }));
    expect(onNavigate).toHaveBeenLastCalledWith('terms');
    expect(scrollIntoView).toHaveBeenCalledTimes(2);

    const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    document.addEventListener('click', preventLeave);
    scope.dispatchEvent(modified);
    document.removeEventListener('click', preventLeave);
    expect(onNavigate).toHaveBeenCalledTimes(3);
  });

  it('UIC-OUTLINE-2.2 UIC-OUTLINE-3.1 finds headings in the shadow root that holds them', async () => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    });
    const decoy = document.createElement('h2');
    document.body.append(decoy);
    decoy.id = 'scope';
    decoy.tabIndex = -1;
    const host = document.createElement('div');
    document.body.append(host);
    const container = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(container);
    try {
      const { rerender } = render(<Embedded hasViewport />, { container });
      const view = within(container);
      expect(view.getByRole('link', { name: 'Terms' })).toHaveAttribute('aria-current', 'location');
      const terms = view.getByRole('heading', { name: 'Terms' });
      const region = view.getByRole('region', { name: 'Viewport' });
      const scrollTo = vi.fn();
      region.scrollTo = scrollTo as typeof region.scrollTo;
      await userEvent.click(view.getByRole('link', { name: 'Terms' }));
      // Inside the viewport only the viewport scrolls, not the page through scrollIntoView.
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(terms.getRootNode()).toHaveProperty('activeElement', terms);
      rerender(<Embedded hasViewport={false} />);
      await userEvent.click(view.getByRole('link', { name: 'Introduction' }));
      expect(scrollIntoView.mock.contexts).toEqual([
        view.getByRole('heading', { name: 'Introduction' }),
      ]);
      await userEvent.click(view.getByRole('link', { name: 'Scope' }));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(decoy).not.toHaveFocus();
    } finally {
      decoy.remove();
      host.remove();
    }
  });

  it('UIC-OUTLINE-4.1 UIC-OUTLINE-5.1 collapses and expands the entries under a heading', async () => {
    const { container } = render(<Outline headings={headings} />);
    const introToggle = toggle('Introduction');
    expect(introToggle).toHaveClass('ui-expand-toggle');
    expect(introToggle).toHaveAttribute('aria-expanded', 'true');
    const list = document.getElementById(introToggle.getAttribute('aria-controls') ?? '');
    expect(list).toHaveClass('ui-outline__list');
    expect(item('Introduction')).toHaveAttribute('data-expanded', 'true');
    expect(item('Scope').querySelector('.ui-expand-toggle')).toHaveAttribute('data-leaf', 'true');
    expect(screen.queryByRole('button', { name: 'Sections in Scope' })).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'OUTLINE');

    await userEvent.click(introToggle);
    expect(introToggle).toHaveAttribute('aria-expanded', 'false');
    expect(list).not.toBeVisible();
    expect(list).toHaveAttribute('hidden');
    expect(item('Introduction')).not.toHaveAttribute('data-expanded');
    expect(screen.queryByRole('link', { name: 'Scope' })).not.toBeInTheDocument();

    act(() => toggle('Design').focus());
    await userEvent.keyboard('{Enter}');
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard(' ');
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-OUTLINE-5.1 is one tab stop, on the current heading until an entry is focused', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <Outline headings={headings} currentKey="terms" />
        <button type="button">After</button>
      </>,
    );
    act(() => screen.getByRole('button', { name: 'Before' }).focus());
    await user.tab();
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await user.tab();
    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Abbreviations' })).toHaveFocus();
    expect(screen.getAllByRole('link').filter((link) => link.tabIndex === 0)).toHaveLength(1);
    expect(toggle('Introduction')).toHaveAttribute('tabindex', '-1');
  });

  it('UIC-OUTLINE-5.1 moves between headings, collapses and expands with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Outline headings={headings} />);
    act(() => link('Introduction').focus());
    await user.keyboard('{ArrowDown}');
    expect(link('Scope')).toHaveFocus();
    await user.keyboard('{End}');
    expect(link('Layout')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(link('Design')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'false');
    expect(link('Design')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(link('Abbreviations')).toHaveFocus();
    await user.keyboard('{Home}{ArrowLeft}');
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{ArrowDown}');
    expect(link('Design')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'true');
    expect(link('Design')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(link('Layout')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(link('Layout')).toHaveFocus();
  });

  it('UIC-OUTLINE-5.1 jumps to the next heading starting with the typed letters', async () => {
    const user = userEvent.setup();
    render(<Outline headings={headings} />);
    act(() => link('Introduction').focus());
    await user.keyboard('t');
    expect(link('Terms')).toHaveFocus();
    await user.keyboard('e');
    expect(link('Terms')).toHaveFocus();
    await user.keyboard('x');
    expect(link('Terms')).toHaveFocus();
    await pause();
    await user.keyboard('l');
    expect(link('Layout')).toHaveFocus();
    await pause();
    await user.keyboard('A');
    expect(link('Abbreviations')).toHaveFocus();
  });

  it('UIC-OUTLINE-5.1 finds a heading by typed letters without its accents', async () => {
    const user = userEvent.setup();
    render(
      <Outline
        headings={[
          { id: 'intro', label: 'Introduction', level: 1 },
          { id: 'schools', label: 'Écoles', level: 1 },
        ]}
      />,
    );
    act(() => link('Introduction').focus());
    await user.keyboard('ec');
    expect(link('Écoles')).toHaveFocus();
  });

  it('UIC-OUTLINE-5.1 swaps Left and Right in a right-to-left locale', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="ar">
        <Outline headings={headings} />
      </UiProvider>,
    );
    act(() => screen.getByRole('link', { name: 'Introduction' }).focus());
    await user.keyboard('{ArrowRight}');
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{ArrowLeft}');
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-OUTLINE-4.1 draws no toggles for a flat outline', () => {
    const { container } = render(
      <Outline headings={headings.filter((heading) => heading.level === 1)} />,
    );
    expect(container.querySelector('.ui-expand-toggle')).toBeNull();
  });

  it('UIC-OUTLINE-4.2 starts collapsed below a level and reports the expanded entries', async () => {
    const onExpandedChange = vi.fn();
    const { unmount } = render(
      <Outline headings={headings} collapseBelowLevel={2} onExpandedChange={onExpandedChange} />,
    );
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle('Terms')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Abbreviations' })).not.toBeInTheDocument();
    await userEvent.click(toggle('Terms'));
    expect(onExpandedChange).toHaveBeenLastCalledWith(new Set(['intro', 'terms', 'design']));
    expect(screen.getByRole('link', { name: 'Abbreviations' })).toBeVisible();
    unmount();

    render(<Outline headings={headings} defaultExpandedKeys={['design']} />);
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'false');
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-OUTLINE-4.2 forgets a toggle once its heading leaves the outline', async () => {
    const { rerender } = render(<Outline headings={headings} collapseBelowLevel={2} />);
    await userEvent.click(toggle('Terms'));
    expect(toggle('Terms')).toHaveAttribute('aria-expanded', 'true');
    const others = headings.filter(
      (heading) => heading.id !== 'terms' && heading.id !== 'abbreviations',
    );
    rerender(<Outline headings={others} collapseBelowLevel={2} />);
    rerender(<Outline headings={headings} collapseBelowLevel={2} />);
    expect(toggle('Terms')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-OUTLINE-4.1 moves focus to the shown ancestor when the host collapses it', () => {
    const { rerender } = render(outlineExpanded(['intro', 'terms', 'design']));
    act(() => screen.getByRole('link', { name: 'Abbreviations' }).focus());
    rerender(outlineExpanded(['terms', 'design']));
    expect(screen.getByRole('link', { name: 'Introduction' })).toHaveFocus();
  });

  it.each([
    ['its parent', 'scope', 'Introduction'],
    ['the entry before it', 'design', 'Abbreviations'],
  ])('UIC-OUTLINE-4.1 moves focus to %s when its heading is removed', (_, removed, next) => {
    const { rerender } = render(outlineOf(headings));
    const name = headings.find((heading) => heading.id === removed)?.label ?? '';
    act(() => screen.getByRole('link', { name }).focus());
    rerender(
      outlineOf(headings.filter((heading) => heading.id !== removed && heading.id !== 'layout')),
    );
    expect(screen.getByRole('link', { name: next })).toHaveFocus();
  });

  it('UIC-OUTLINE-4.1 leaves focus elsewhere when the host collapses an entry', async () => {
    const { rerender } = render(outlineBesideButton(['intro', 'terms', 'design']));
    act(() => screen.getByRole('link', { name: 'Abbreviations' }).focus());
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    rerender(outlineBesideButton(['terms', 'design']));
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('UIC-OUTLINE-4.2 lets the caller control the expanded entries', async () => {
    render(<Controlled />);
    expect(toggle('Design')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle('Design'));
    expect(screen.getByRole('status', { name: 'Expanded' })).toHaveTextContent('intro,design');
    await userEvent.click(toggle('Terms'));
    expect(toggle('Terms')).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-OUTLINE-5.2 forwards its class, id, caller attributes, description and ref', () => {
    const root = expectRootProps(
      (props) => (
        <>
          <p id="outline-hint">Follow an entry to jump to it.</p>
          <Outline {...props} headings={headings} aria-describedby="outline-hint" />
        </>
      ),
      'ui-outline',
      'OUTLINE',
    );
    expect(root).toBe(screen.getByRole('navigation'));
    expect(root).toHaveAccessibleDescription('Follow an entry to jump to it.');
  });
});

/** A viewport already laid out when the outline mounts, scrolled by `scrollTo`. */
function laidOutViewport() {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  const tops = new Map([
    ['intro', 0],
    ['scope', 300],
    ['terms', 600],
    ['design', 900],
  ]);
  let scrollTop = 0;
  const viewport = document.createElement('div');
  Object.defineProperties(viewport, {
    scrollTop: { configurable: true, get: () => scrollTop },
    scrollHeight: { configurable: true, get: () => 2000 },
    clientHeight: { configurable: true, get: () => 200 },
  });
  viewport.getBoundingClientRect = () => boxRect({ top: 0 });
  // jsdom has no element scrolling: a reveal's request is dropped, and the test scrolls by itself.
  viewport.scrollTo = () => undefined;
  for (const [id, top] of tops) {
    const heading = document.createElement('h2');
    heading.id = id;
    heading.getBoundingClientRect = () => boxRect({ top: top - scrollTop });
    viewport.append(heading);
  }
  document.body.append(viewport);
  return {
    ref: { current: viewport },
    viewport,
    scrollTo(top: number) {
      scrollTop = top;
      fireEvent.scroll(viewport);
      act(() => frames.splice(0).forEach((callback) => callback(0)));
    },
    remove: () => viewport.remove(),
  };
}

const tracked = headings.filter(
  (heading) => heading.id !== 'abbreviations' && heading.id !== 'layout',
);

describe('Outline tracking start', () => {
  it('UIC-OUTLINE-2.1 UIC-OUTLINE-2.2 keeps defaultCurrentKey at mount and reports only later tracking', () => {
    const page = laidOutViewport();
    const onCurrentKeyChange = vi.fn();
    render(
      <Outline
        headings={tracked}
        viewportRef={page.ref}
        defaultCurrentKey="scope"
        onCurrentKeyChange={onCurrentKeyChange}
      />,
    );
    expect(currentName()).toBe('Scope');
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    page.scrollTo(620);
    expect(currentName()).toBe('Terms');
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('terms', { reason: 'scroll' });
    page.remove();
  });

  it('UIC-OUTLINE-2.2 shows the tracked heading at mount without a starting key, reporting nothing', () => {
    const page = laidOutViewport();
    const onCurrentKeyChange = vi.fn();
    render(
      <Outline headings={tracked} viewportRef={page.ref} onCurrentKeyChange={onCurrentKeyChange} />,
    );
    expect(currentName()).toBe('Introduction');
    expect(onCurrentKeyChange).not.toHaveBeenCalled();
    page.remove();
  });

  it('UIC-OUTLINE-3.1 keeps a followed entry current through its own reveal scroll', async () => {
    const user = userEvent.setup();
    const page = laidOutViewport();
    const onCurrentKeyChange = vi.fn();
    render(
      <Outline headings={tracked} viewportRef={page.ref} onCurrentKeyChange={onCurrentKeyChange} />,
    );
    await user.click(screen.getByRole('link', { name: 'Design' }));
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('design', { reason: 'follow' });
    // The last section is short: the reveal stops with Terms at the top.
    page.scrollTo(700);
    expect(currentName()).toBe('Design');
    // The reader's own scroll moves the mark again.
    fireEvent.wheel(page.viewport);
    page.scrollTo(320);
    expect(currentName()).toBe('Scope');
    expect(onCurrentKeyChange).toHaveBeenLastCalledWith('scope', { reason: 'scroll' });
    page.remove();
  });

  it('UIC-OUTLINE-2.2 UIC-OUTLINE-3.1 tracks the scroll again after it was hidden just after an entry was followed', async () => {
    const user = userEvent.setup();
    const page = laidOutViewport();
    const outline = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <Outline headings={tracked} viewportRef={page.ref} />
      </Activity>
    );
    const { rerender } = render(outline('visible'));
    await user.click(screen.getByRole('link', { name: 'Design' }));
    rerender(outline('hidden'));
    rerender(outline('visible'));
    page.scrollTo(320);
    expect(currentName()).toBe('Scope');
    page.remove();
  });

  it('UIC-OUTLINE-4.2 UIC-COMPOSITION-4.1 keeps expanded keys given as a one-shot iterator', () => {
    const expandedKeys = new Set(['intro']).values();
    const outline = () => <Outline headings={headings} expandedKeys={expandedKeys} />;
    const { rerender } = render(outline());
    expect(screen.getByRole('link', { name: /Scope$/ })).toBeInTheDocument();
    rerender(outline());
    expect(toggle('Introduction')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Scope$/ })).toBeInTheDocument();
  });
});
