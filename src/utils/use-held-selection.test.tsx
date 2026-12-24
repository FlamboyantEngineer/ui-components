import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { CardGrid, CardGridItem } from '../components/card/card-grid.js';
import { ListView, ListViewItem } from '../components/list-row/list-view.js';
import { Table } from '../components/table/table.js';
import { Tag, TagGroup } from '../components/tag-group/tag-group.js';
import { Tree } from '../components/tree/tree.js';
import type { SelectionProps } from '../core/events.js';
import type { Selection } from '../core/props.js';

const fruit = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
];

type Selecting = Pick<
  SelectionProps,
  'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
>;

const collections: [string, (props: Selecting) => ReactElement][] = [
  [
    'ListView',
    (props) => (
      <ListView aria-label="Fruit" items={fruit} {...props}>
        {(item) => <ListViewItem title={item.label} />}
      </ListView>
    ),
  ],
  [
    'CardGrid',
    (props) => (
      <CardGrid aria-label="Fruit" items={fruit} {...props}>
        {(item) => <CardGridItem textValue={item.label}>{item.label}</CardGridItem>}
      </CardGrid>
    ),
  ],
  [
    'Table',
    (props) => (
      <Table
        aria-label="Fruit"
        rows={fruit}
        columns={[{ id: 'label', header: 'Name' }]}
        {...props}
      />
    ),
  ],
  [
    'Tree',
    (props) => (
      <Tree aria-label="Fruit" items={fruit} getTextValue={(item) => item.label} {...props} />
    ),
  ],
  [
    'cascading Tree',
    (props) => (
      <Tree
        aria-label="Fruit"
        items={fruit}
        getTextValue={(item) => item.label}
        selectionPropagation
        {...props}
      />
    ),
  ],
  [
    'TagGroup',
    (props) => (
      <TagGroup aria-label="Fruit" items={fruit} {...props}>
        {(item) => <Tag>{item.label}</Tag>}
      </TagGroup>
    ),
  ],
];

/** The names of the rows shown as selected, in order. */
const selectedRows = () =>
  screen
    .getAllByRole('row')
    .filter((row) => row.getAttribute('aria-selected') === 'true')
    .map((row) => /Apple|Pear|Plum/.exec(row.textContent)?.[0]);

describe('useHeldSelection', () => {
  it.each(collections)(
    'UIC-COLLECTIONS-1.7 shows one row of a %s as selected once it selects a single one',
    async (_name, draw) => {
      const user = userEvent.setup();
      const picked: Selection[] = [];
      const onSelectionChange = (keys: Selection) => picked.push(keys);
      const { rerender } = render(
        draw({
          selectionMode: 'multiple',
          defaultSelectedKeys: ['apple', 'pear'],
          onSelectionChange,
        }),
      );
      expect(selectedRows()).toEqual(['Apple', 'Pear']);
      rerender(draw({ selectionMode: 'single', onSelectionChange }));
      expect(selectedRows()).toEqual(['Apple']);
      expect(picked).toHaveLength(0);
      await user.click(screen.getByText('Plum'));
      expect(selectedRows()).toEqual(['Plum']);
      expect(picked.map((keys) => Array.from(keys))).toEqual([['plum']]);
    },
  );
});
