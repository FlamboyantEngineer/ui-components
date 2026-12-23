import { act, render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from '../src/components/board/board.js';
import { useRecentCharacters } from '../src/components/character-grid/use-recent-characters.js';
import { ChatList } from '../src/components/chat/chat-list.js';
import type { DashboardGridItem } from '../src/components/dashboard-grid/dashboard-layout.js';
import { useDashboardLayout } from '../src/components/dashboard-grid/use-dashboard-layout.js';
import { EmojiPicker } from '../src/components/emoji-picker/emoji-picker.js';
import { ListView, ListViewItem } from '../src/components/list-row/list-view.js';
import { Menu } from '../src/components/menu/menu.js';
import { MessageComposer } from '../src/components/message-composer/message-composer.js';
import { PropertyPanel, PropertySection } from '../src/components/property-panel/property-panel.js';
import { SearchField } from '../src/components/search-field/search-field.js';
import { Section } from '../src/components/section-header/section-header.js';
import { SegmentedChoice } from '../src/components/segmented-choice/segmented-choice.js';
import { Tour } from '../src/components/tour/tour.js';
import { Tree, type TreeProps } from '../src/components/tree/tree.js';

const fruit = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
];
const branches = [{ id: 'fruit', label: 'Fruit', children: fruit }];
const conversations = fruit.map(({ id, label }) => ({ id, title: label }));

/** What a reader finds in the page, such as a row's or a button's state. */
const stateOf = (role: string, name: string, attribute: string) => () =>
  screen.getByRole(role, { name }).getAttribute(attribute);
const textOf = (role: string) => () => screen.getByRole<HTMLInputElement>(role).value;

const tree = (props: Partial<TreeProps<(typeof branches)[number]>>) => (
  <Tree aria-label="Food" items={branches} getTextValue={(item) => item.label} {...props} />
);

interface ReleaseCase {
  name: string;
  /** The component, holding a value other than its default while controlled. */
  draw: (isControlled: boolean) => ReactElement;
  read: () => string | null;
  held: string;
}

const cases: ReleaseCase[] = [
  {
    name: 'a search query',
    draw: (on) => <SearchField label="Find" value={on ? 'kept' : undefined} />,
    read: textOf('searchbox'),
    held: 'kept',
  },
  {
    name: 'a composer draft',
    draw: (on) => <MessageComposer aria-label="Message" value={on ? 'kept' : undefined} />,
    read: textOf('textbox'),
    held: 'kept',
  },
  {
    name: 'a section',
    draw: (on) => <Section title="Notes" isCollapsible isExpanded={on ? false : undefined} />,
    read: stateOf('button', 'Notes', 'aria-expanded'),
    held: 'false',
  },
  {
    name: 'a chat list selection',
    draw: (on) => <ChatList conversations={conversations} selectedKey={on ? 'pear' : undefined} />,
    read: stateOf('row', 'Pear', 'aria-selected'),
    held: 'true',
  },
  {
    name: 'a list view selection',
    draw: (on) => (
      <ListView
        aria-label="Fruit"
        items={fruit}
        selectionMode="multiple"
        selectedKeys={on ? ['pear'] : undefined}
      >
        {(item) => <ListViewItem title={item.label} />}
      </ListView>
    ),
    read: stateOf('row', 'Pear', 'aria-selected'),
    held: 'true',
  },
  {
    name: 'a menu selection',
    draw: (on) => (
      <Menu
        aria-label="Fruit"
        items={fruit}
        selectionMode="single"
        selectedKeys={on ? ['pear'] : undefined}
      />
    ),
    read: stateOf('menuitemradio', 'Pear', 'aria-checked'),
    held: 'true',
  },
  {
    name: 'a tree selection',
    draw: (on) => tree({ selectionMode: 'multiple', selectedKeys: on ? ['fruit'] : undefined }),
    read: stateOf('row', 'Fruit', 'aria-selected'),
    held: 'true',
  },
  {
    name: 'a cascading tree selection',
    draw: (on) =>
      tree({
        selectionMode: 'multiple',
        selectionPropagation: true,
        selectedKeys: on ? ['fruit'] : undefined,
      }),
    read: stateOf('row', 'Fruit', 'aria-selected'),
    held: 'true',
  },
  {
    name: 'an expanded tree row',
    draw: (on) => tree({ expandedKeys: on ? ['fruit'] : undefined }),
    read: stateOf('row', 'Fruit', 'aria-expanded'),
    held: 'true',
  },
  {
    name: 'a collapsed board column',
    draw: (on) => (
      <Board
        aria-label="Kitchen"
        columns={[{ id: 'todo', title: 'To do' }]}
        items={[]}
        getColumn={() => 'todo'}
        getTextValue={() => ''}
        renderCard={() => null}
        onCollapsedColumnsChange={() => undefined}
        collapsedColumns={on ? ['todo'] : undefined}
      />
    ),
    read: stateOf('button', 'Expand To do', 'aria-expanded'),
    held: 'false',
  },
  {
    name: 'a segmented choice',
    draw: (on) => (
      <SegmentedChoice
        aria-label="Fruit"
        options={fruit}
        defaultValue="apple"
        value={on ? 'pear' : undefined}
      />
    ),
    read: stateOf('radio', 'Pear', 'aria-checked'),
    held: 'true',
  },
];

interface Recent {
  recent: string[] | undefined;
}

interface Held {
  layout: DashboardGridItem[] | undefined;
}

const loadNoEmoji = async () => [];

const panel = (isExpanded?: boolean) => (
  <PropertyPanel aria-label="Shape">
    <PropertySection title="Fill" isExpanded={isExpanded}>
      Red
    </PropertySection>
  </PropertyPanel>
);

describe('releasing a controlled value', () => {
  // Each release warns the developer once; `src/core/controllable-state.test.ts` checks that.
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(cases)(
    'UIC-COMPOSITION-5.1 keeps $name when the host stops controlling it',
    ({ draw, read, held }) => {
      const { rerender } = render(draw(true));
      expect(read()).toBe(held);
      rerender(draw(false));
      expect(read()).toBe(held);
    },
  );

  it('UIC-COMPOSITION-5.1 keeps a tour open at its step when the host stops controlling both', async () => {
    const steps = [
      { target: 'body', title: 'First' },
      { target: 'body', title: 'Second' },
    ];
    const { rerender } = render(<Tour steps={steps} isOpen step={1} />);
    expect(await screen.findByRole('dialog', { name: 'Second' })).toBeInTheDocument();
    rerender(<Tour steps={steps} />);
    expect(screen.getByRole('dialog', { name: 'Second' })).toBeInTheDocument();
  });

  it('UIC-COMPOSITION-5.1 keeps what the host showed in a property section, not what it refused', async () => {
    const user = userEvent.setup();
    const { rerender } = render(panel(true));
    const trigger = screen.getByRole('button', { name: 'Fill' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    rerender(panel());
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-COMPOSITION-5.1 keeps the recent emoji when the host stops listing them', async () => {
    const custom = [{ shortcode: 'otter', label: 'Otter', src: '/otter.png' }];
    const picker = (recent?: string[]) => (
      <EmojiPicker loadEmoji={loadNoEmoji} customEmoji={custom} recentEmoji={recent} />
    );
    const { rerender } = render(picker([':otter:']));
    expect(await screen.findByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
    rerender(picker());
    expect(screen.getByRole('tab', { name: 'Recently used' })).toBeInTheDocument();
  });

  it('UIC-COMPOSITION-5.1 keeps the recent characters when the host stops listing them', () => {
    const euro = { char: '€', name: 'Euro' };
    const categories = [{ id: 'money', label: 'Money', characters: [euro] }];
    const withRecent: Recent = { recent: ['€'] };
    const { result, rerender } = renderHook(
      ({ recent }: Recent) =>
        useRecentCharacters(
          { recent, onRecentChange: undefined, persistKey: undefined, onSelect: () => undefined },
          categories,
        ),
      { initialProps: withRecent },
    );
    rerender({ recent: undefined });
    expect(result.current.characters).toEqual([euro]);
  });

  it('UIC-COMPOSITION-5.1 keeps a dashboard layout and then holds its own changes', () => {
    const layout = [{ id: 'sales', x: 2, y: 0, w: 4, h: 1 }];
    const held: Held = { layout };
    const { result, rerender } = renderHook((props: Held) => useDashboardLayout(props, 12), {
      initialProps: held,
    });
    rerender({ layout: undefined });
    expect(result.current.layout).toEqual(layout);
    const moved = [{ id: 'sales', x: 0, y: 0, w: 4, h: 1 }];
    act(() => result.current.commit(moved));
    expect(result.current.layout).toEqual(moved);
  });
});
