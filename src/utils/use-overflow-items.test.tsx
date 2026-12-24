import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { recordResizes, resizeEntry } from '../../test/observers.js';
import { stubTextLayout } from '../../test/overflow-fixtures.js';
import { boxRect } from '../../test/rects.js';
import { type OverflowCollapseFrom, useOverflowItems } from './use-overflow-items.js';

interface RowProps {
  room: number;
  items: readonly string[];
  collapseFrom?: OverflowCollapseFrom;
  priorities?: Readonly<Record<string, number>>;
  nested?: boolean;
  fixed?: string;
  /** Places the indicator after this many visible items, marked with `indicatorRef`. */
  indicatorAfter?: number;
  minVisible?: number;
}

function Row(props: RowProps) {
  const { room, items, collapseFrom = 'end', priorities, nested, fixed, indicatorAfter } = props;
  const { containerRef, itemContainerRef, indicatorRef, visibleItems, hiddenItems } =
    useOverflowItems({
      items,
      collapseFrom,
      getPriority: priorities ? (item) => priorities[item] ?? 0 : undefined,
      minVisible: props.minVisible,
    });
  const indicator =
    hiddenItems.length > 0 ? (
      <button
        key="indicator"
        type="button"
        ref={indicatorAfter === undefined ? undefined : indicatorRef}
      >
        +{hiddenItems.length}
      </button>
    ) : null;
  const shown = visibleItems.map((item) => <span key={item}>{item}</span>);
  if (nested) {
    return (
      <div ref={containerRef} data-room={room} role="group" aria-label="Row">
        {collapseFrom === 'start' ? indicator : null}
        <div ref={itemContainerRef} role="group" aria-label="Items">
          {shown}
        </div>
        {collapseFrom === 'end' ? indicator : null}
        {fixed ? <i>{fixed}</i> : null}
      </div>
    );
  }
  const at = indicatorAfter ?? (collapseFrom === 'start' ? 0 : shown.length);
  return (
    <div ref={containerRef} data-room={room} role="group" aria-label="Row">
      {[...shown.slice(0, at), indicator, ...shown.slice(at)]}
    </div>
  );
}

const fruit = ['Apple', 'Banana', 'Cherry', 'Fig'];
const trail = ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff'];

const readRow = () => screen.getByRole('group', { name: 'Row' });

function rowText(): string[] {
  return Array.from(
    screen.getByRole('group', { name: 'Row' }).querySelectorAll('span, button'),
    (node) => (node.textContent === null ? '' : node.textContent),
  );
}

beforeEach(() => {
  stubTextLayout();
});

describe('useOverflowItems', () => {
  it('UIC-OVERFLOW-LIST-1.5 hides lower priorities first and keeps the visible order', () => {
    render(<Row room={120} items={fruit} priorities={{ Cherry: 1 }} />);
    // Cherry (60) is kept first; Apple (50) would not fit beside it and "+3" (20).
    expect(rowText()).toEqual(['Cherry', '+3']);
  });

  it('UIC-OVERFLOW-LIST-1.5 keeps minVisible items however little room there is', () => {
    const props = {
      items: trail,
      collapseFrom: 'start',
      indicatorAfter: 1,
      minVisible: 2,
    } as const;
    render(<Row {...props} room={10} priorities={{ Aa: 1, Ff: 1 }} />);
    expect(rowText()).toEqual(['Aa', '+4', 'Ff']);
  });

  it('UIC-OVERFLOW-LIST-1.5 solves again when the priorities change', () => {
    const { rerender } = render(<Row room={120} items={fruit} priorities={{ Cherry: 1 }} />);
    rerender(<Row room={120} items={fruit} priorities={{ Fig: 2 }} />);
    // Fig (30) first, then Apple (50) from the kept end; Banana would not fit beside "+2".
    expect(rowText()).toEqual(['Apple', 'Fig', '+2']);
  });

  it('UIC-OVERFLOW-LIST-1.5 measures an indicator the caller places after a kept first item', () => {
    render(
      <Row
        room={100}
        items={trail}
        collapseFrom="start"
        priorities={{ Aa: 1, Ff: 1 }}
        indicatorAfter={1}
      />,
    );
    // Aa and Ff stay, then items from the end: Ee and Dd fit beside "+2".
    expect(rowText()).toEqual(['Aa', '+2', 'Dd', 'Ee', 'Ff']);
  });

  it('UIC-OVERFLOW-LIST-1.5 keeps the indicator mounted while it measures new priorities', () => {
    const props = { room: 100, items: trail, collapseFrom: 'start', indicatorAfter: 1 } as const;
    const { rerender } = render(<Row {...props} priorities={{ Aa: 1, Ff: 1 }} />);
    const indicator = screen.getByRole('button');
    indicator.focus();
    rerender(<Row {...props} priorities={{ Aa: 1, Ff: 1, Cc: 2 }} />);
    expect(screen.getByRole('button')).toBe(indicator);
    expect(indicator).toHaveFocus();
    expect(rowText()).toEqual(['Aa', '+2', 'Cc', 'Ee', 'Ff']);
  });

  it('UIC-OVERFLOW-LIST-1.6 measures items inside a nested container beside the indicator and fixed parts', () => {
    render(<Row room={150} items={fruit} nested fixed="Add" />);
    // The room is 150 less the fixed "Add" (30): Apple (50) fits beside "+3" (20); Banana would not.
    const items = screen.getByRole('group', { name: 'Items' });
    expect(Array.from(items.children, (child) => child.textContent)).toEqual(['Apple']);
    expect(items.nextElementSibling).toHaveTextContent('+3');
  });

  it('UIC-OVERFLOW-LIST-1.6 renders every nested item that fits, with no indicator', () => {
    render(<Row room={230} items={fruit} nested fixed="Add" />);
    expect(screen.getByRole('group', { name: 'Items' }).children).toHaveLength(4);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('UIC-OVERFLOW-LIST-1.6 keeps the last nested items when items collapse from the start', () => {
    render(<Row room={110} items={fruit} nested collapseFrom="start" />);
    const items = screen.getByRole('group', { name: 'Items' });
    expect(Array.from(items.children, (child) => child.textContent)).toEqual(['Cherry', 'Fig']);
    expect(items.previousElementSibling).toHaveTextContent('+2');
  });
});

interface CountedRowProps {
  items: readonly string[];
  first?: string | undefined;
  minVisible?: number | undefined;
  onMount: (name: string) => void;
}

function CountedItem({ name, onMount }: { name: string } & Pick<CountedRowProps, 'onMount'>) {
  useEffect(() => onMount(name), [name, onMount]);
  return <span>{name}</span>;
}

/** A row that reports every item that mounts, and keeps `first` the longest. */
function CountedRow({ items, first, minVisible, onMount }: CountedRowProps) {
  const { containerRef, visibleItems, hiddenItems } = useOverflowItems({
    items,
    getPriority: (item) => (item === first ? 1 : 0),
    minVisible,
  });
  return (
    <div ref={containerRef} role="group" aria-label="Row">
      {visibleItems.map((item) => (
        <CountedItem key={item} name={item} onMount={onMount} />
      ))}
      {hiddenItems.length > 0 ? <button type="button">+{hiddenItems.length}</button> : null}
    </div>
  );
}

const switchedItems = ['first', 'second'] as const;

/** A row that shows every item, unmeasured, while it does not collapse. */
function SwitchedRow({ isCollapsing, first }: { isCollapsing: boolean; first: string }) {
  const { containerRef, visibleItems, hiddenItems } = useOverflowItems({
    items: isCollapsing ? switchedItems : [],
  });
  const shown = isCollapsing ? visibleItems : switchedItems;
  return (
    <div ref={isCollapsing ? containerRef : undefined} role="group" aria-label="Row">
      {shown.map((item) => (
        <span key={item}>{item === 'first' ? first : 'Bb'}</span>
      ))}
      {hiddenItems.length > 0 ? <button type="button">+{hiddenItems.length}</button> : null}
    </div>
  );
}

describe('useOverflowItems without measuring hidden items again', () => {
  const letters = ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff'];

  /** A row of counted items whose room a test sets, reporting every item that mounts. */
  function setUpRow(options: { items?: readonly string[]; isContentSized?: boolean } = {}) {
    const mounted: string[] = [];
    let room = 100;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      const content = Array.from(this.children, (child) => child.textContent.length * 10);
      const width = content.reduce((sum, size) => sum + size, 0);
      return options.isContentSized ? Math.min(room, width) : room;
    });
    const onMount = (name: string) => {
      mounted.push(name);
    };
    const draw = (items: readonly string[], first?: string) => (
      <CountedRow items={items} first={first} onMount={onMount} />
    );
    const view = render(draw(options.items ?? letters));
    return {
      mounted,
      rerender: (items: readonly string[], first?: string) => view.rerender(draw(items, first)),
      resize: (width: number) => {
        room = width;
        act(() => resizes.report(screen.getByRole('group', { name: 'Row' })));
      },
    };
  }

  let resizes: ReturnType<typeof recordResizes>;
  beforeEach(() => {
    resizes = recordResizes();
  });

  it('UIC-OVERFLOW-LIST-1.3 mounts only the items that come back as the room changes', () => {
    const { mounted, resize } = setUpRow();
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', 'Dd', '+2']);
    mounted.length = 0;
    for (const width of [98, 96, 94, 92, 90, 88, 86, 84, 82]) resize(width);
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', '+3']);
    expect(mounted).toEqual([]);
    resize(105);
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', 'Dd', '+2']);
    expect(mounted).toEqual(['Dd']);
    resize(120);
    expect(rowText()).toEqual(letters);
    expect(mounted).toEqual(['Dd', 'Ee', 'Ff']);
  });

  it('UIC-OVERFLOW-LIST-1.5 mounts only the items that new priorities bring into the row', () => {
    const { mounted, rerender } = setUpRow();
    mounted.length = 0;
    rerender(letters, 'Ff');
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', 'Ff', '+2']);
    expect(mounted).toEqual(['Ff']);
    rerender(letters, 'Aa');
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', 'Dd', '+2']);
    expect(mounted).toEqual(['Ff', 'Dd']);
  });

  it('UIC-OVERFLOW-LIST-1.3 measures afresh only for an item it never measured', () => {
    const { mounted, rerender } = setUpRow();
    mounted.length = 0;
    rerender(['Bb', 'Aa', 'Cc', 'Dd', 'Ff']);
    expect(rowText()).toEqual(['Bb', 'Aa', 'Cc', 'Dd', 'Ff']);
    expect(mounted).toEqual(['Ff']);
    rerender(['Longest', 'Aa', 'Cc', 'Dd']);
    expect(rowText()).toEqual(['Longest', '+3']);
  });

  it('UIC-OVERFLOW-LIST-1.3 renders every item again in a row as wide as what it shows', () => {
    const { rerender } = setUpRow({ items: ['Aa', 'Bb', 'Cc', 'Longest'], isContentSized: true });
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', '+1']);
    // The row is 80 wide now, and has 100: a wider first choice still finds all the room there is.
    rerender(['Aa', 'Bb', 'Cc', 'Longest'], 'Longest');
    expect(rowText()).toEqual(['Longest', '+3']);
    rerender(['Aa', 'Bb', 'Cc', 'Longest'], 'Aa');
    expect(rowText()).toEqual(['Aa', 'Bb', 'Cc', '+1']);
  });

  it('UIC-OVERFLOW-LIST-1.3 measures afresh a row that did not collapse for a while', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    const { rerender } = render(<SwitchedRow isCollapsing first="A very long label" />);
    expect(rowText()).toEqual(['+2']);
    rerender(<SwitchedRow isCollapsing={false} first="Aa" />);
    rerender(<SwitchedRow isCollapsing first="Aa" />);
    expect(rowText()).toEqual(['Aa', 'Bb']);
  });
});

describe('useOverflowItems after a change of styles or fonts', () => {
  const letters = ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff'];
  let resizes: ReturnType<typeof recordResizes>;

  beforeEach(() => {
    resizes = recordResizes();
  });

  /** Reports a new size of the row, or of everything in it, as a browser does after layout. */
  function report(elements: readonly Element[]) {
    act(() => {
      for (const observer of resizes.observers) {
        const watched = elements.filter((element) => observer.targets.has(element));
        if (watched.length > 0)
          observer.callback(
            watched.map((each) => resizeEntry(each)),
            observer,
          );
      }
    });
  }

  /** A row of `room` pixels whose elements are as wide as `measureText` says, which a test changes. */
  function setUpRow(minVisible?: number) {
    const mounted: string[] = [];
    const layout = { room: 100, measureText: (text: string) => text.length * 10 };
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => layout.room);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return boxRect({ width: layout.measureText(this.textContent), height: 20 });
    });
    const onMount = (name: string) => {
      mounted.push(name);
    };
    const draw = () => (
      <CountedRow items={[...letters]} minVisible={minVisible} onMount={onMount} />
    );
    return { layout, mounted, draw };
  }

  it('UIC-OVERFLOW-LIST-1.9 shows the items that fit once late styles resize the shown ones', () => {
    const { layout, draw } = setUpRow();
    layout.measureText = (text) => (text.startsWith('+') ? 20 : 40);
    render(draw());
    expect(rowText()).toEqual(['Aa', 'Bb', '+4']);
    layout.measureText = () => 15;
    report([...readRow().children]);
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 takes items back once late styles resize an indicator alone in the row', () => {
    const { layout, draw } = setUpRow();
    layout.measureText = () => layout.room;
    render(draw());
    expect(rowText()).toEqual(['+6']);
    layout.measureText = () => 15;
    report([...readRow().children]);
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 shows the items that fit when a render of the host resizes them', () => {
    const { layout, draw } = setUpRow();
    layout.measureText = () => 40;
    const { rerender } = render(draw());
    expect(rowText()).toEqual(['Aa', '+5']);
    layout.measureText = () => 15;
    rerender(draw());
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 measures hidden items again once fonts load', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'fonts');
    });
    const { layout, draw } = setUpRow();
    layout.measureText = (text) => (['Aa', '+5'].includes(text) ? 20 : 70);
    render(draw());
    expect(rowText()).toEqual(['Aa', '+5']);
    layout.measureText = (text) => (['Aa', '+5'].includes(text) ? 20 : 15);
    act(() => {
      fonts.dispatchEvent(new Event('loadingdone'));
    });
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 measures hidden items again when the fewest items resize as fonts load', () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'fonts');
    });
    const { layout, draw } = setUpRow(1);
    // The one kept item and the "+5" fill the row before the fonts load and after.
    layout.measureText = (text) => ({ Aa: 81, '+5': 20 })[text] ?? 70;
    render(draw());
    expect(rowText()).toEqual(['Aa', '+5']);
    layout.measureText = (text) => ({ Aa: 80, '+5': 20 })[text] ?? 3;
    // The fonts report first and the resized items after, before the row renders again.
    act(() => {
      fonts.dispatchEvent(new Event('loadingdone'));
      report([...readRow().children]);
    });
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 mounts no hidden item while the fewest items shrink and grow with the row', () => {
    const { layout, mounted, draw } = setUpRow(1);
    // A single kept item gives way to the "+5" beside it.
    layout.measureText = (text) => (text.startsWith('+') ? 20 : Math.min(60, layout.room - 20));
    render(draw());
    expect(rowText()).toEqual(['Aa', '+5']);
    mounted.length = 0;
    for (const room of [75, 70, 60, 50, 65, 75]) {
      layout.room = room;
      report([readRow(), ...readRow().children]);
    }
    expect(rowText()).toEqual(['Aa', '+5']);
    expect(mounted).toEqual([]);
    layout.room = 400;
    report([readRow(), ...readRow().children]);
    expect(rowText()).toEqual(letters);
  });

  it('UIC-OVERFLOW-LIST-1.9 settles beside an item that changes its size with every render', () => {
    const { layout, draw } = setUpRow();
    let reads = 0;
    const { rerender } = render(draw());
    layout.measureText = (text) => (text === 'Aa' ? 41 + (reads++ % 7) : 20);
    rerender(draw());
    expect(rowText()).toEqual(['Aa', 'Bb', '+4']);
  });
});
