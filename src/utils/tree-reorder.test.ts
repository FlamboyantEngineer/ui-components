import { describe, expect, it } from 'vitest';
import {
  applyTreeMove,
  resolveTreeDrop,
  resolveTreeKeyboardMove,
  resolveTreeMove,
  type TreeMove,
  type TreeMoveRules,
} from './tree-reorder.js';
import { getVisibleTreeRows } from './tree-visible-rows.js';

interface Shelf {
  id: string;
  children?: Shelf[];
}

/**
 * A pantry: `apple`, `pear`, `kiwi` and `berries` move among their siblings; `plum` is fixed and
 * `fig` disabled; `berries` is an open branch; `garden` sits beside `pantry` at the top level.
 */
const PANTRY: Shelf[] = [
  {
    id: 'pantry',
    children: [
      { id: 'apple' },
      { id: 'pear' },
      { id: 'plum' },
      { id: 'fig' },
      { id: 'kiwi' },
      { id: 'berries', children: [{ id: 'currant' }] },
    ],
  },
  { id: 'garden' },
];

const FIXED = new Set(['pantry', 'plum', 'fig']);
const pantryRows = (expandedKeys = ['pantry', 'berries']) =>
  getVisibleTreeRows(PANTRY, { expandedKeys, isMovable: (item) => !FIXED.has(item.id) });

/** Boxes take items, the cellar takes boxes, and nothing else nests. */
const CELLAR: Shelf[] = [
  {
    id: 'cellar',
    children: [
      { id: 'box-a', children: [{ id: 'jar' }, { id: 'box-inner', children: [] }] },
      { id: 'box-b', children: [] },
      { id: 'box-c', children: [{ id: 'tin' }] },
      { id: 'bottle' },
      { id: 'flask' },
      { id: 'box-fixed', children: [] },
    ],
  },
];
const cellarRules: TreeMoveRules<Shelf> = {
  canMoveInto: (item, parent) =>
    parent?.id === 'cellar'
      ? item.id.startsWith('box')
      : Boolean(parent?.id.startsWith('box')) && !item.id.startsWith('box'),
};
const cellarRows = () =>
  getVisibleTreeRows(CELLAR, {
    expandedKeys: ['cellar', 'box-a'],
    isMovable: (item) => item.id !== 'cellar' && item.id !== 'box-fixed',
  });

describe('getVisibleTreeRows', () => {
  it('UIC-TREE-REORDER-2.1 lists visible rows in order with their parent, movability and expansion', () => {
    const rows = pantryRows();
    expect(rows.map((row) => row.key)).toEqual([
      'pantry',
      'apple',
      'pear',
      'plum',
      'fig',
      'kiwi',
      'berries',
      'currant',
      'garden',
    ]);
    expect(rows.find((row) => row.key === 'currant')?.parentKey).toBe('berries');
    expect(rows.find((row) => row.key === 'garden')?.parentKey).toBeNull();
    expect(rows.filter((row) => row.isExpanded).map((row) => row.key)).toEqual([
      'pantry',
      'berries',
    ]);
    expect(rows.filter((row) => !row.isMovable).map((row) => row.key)).toEqual([
      'pantry',
      'plum',
      'fig',
    ]);
    expect(pantryRows(['pantry']).map((row) => row.key)).not.toContain('currant');
  });

  it('UIC-TREE-REORDER-2.1 reads children through an accessor and moves every row by default', () => {
    type Group = { id: string; entries?: Group[] };
    const rows = getVisibleTreeRows<Group>([{ id: 'g', entries: [{ id: 'e' }] }], {
      expandedKeys: ['g', 'empty'],
      getChildren: (item) => item.entries,
    });
    expect(rows.map((row) => [row.key, row.parentKey, row.isMovable])).toEqual([
      ['g', null, true],
      ['e', 'g', true],
    ]);
  });
});

describe('resolveTreeMove', () => {
  it('UIC-TREE-REORDER-2.2 moves a row beside its movable siblings', () => {
    const rows = pantryRows();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'kiwi', position: 'after' }),
    ).toEqual({
      keys: ['apple'],
      targetKey: 'kiwi',
      position: 'after',
    });
    expect(
      resolveTreeMove(rows, { keys: ['kiwi'], targetKey: 'apple', position: 'before' }),
    ).toEqual({
      keys: ['kiwi'],
      targetKey: 'apple',
      position: 'before',
    });
  });

  it('UIC-TREE-REORDER-2.2 refuses fixed rows, the row itself and the slot it already holds', () => {
    const rows = pantryRows();
    expect(
      resolveTreeMove(rows, { keys: ['plum'], targetKey: 'apple', position: 'before' }),
    ).toBeNull();
    // A fixed row stays put but takes rows beside it.
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'plum', position: 'after' }),
    ).toEqual({
      keys: ['apple'],
      targetKey: 'plum',
      position: 'after',
    });
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'apple', position: 'after' }),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'pear', position: 'before' }),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['pear'], targetKey: 'apple', position: 'after' }),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'missing', position: 'after' }),
    ).toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 keeps rows among their siblings unless the owner consents to a new parent', () => {
    const rows = pantryRows();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'currant', position: 'before' }),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'garden', position: 'after' }),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'kiwi', position: 'inside' }),
    ).toBeNull();
    const parents: Array<string | null> = [];
    const rules: TreeMoveRules<Shelf> = {
      canMoveInto: (_item, parent) => {
        parents.push(parent?.id ?? null);
        return parent?.id !== 'kiwi';
      },
    };
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'currant', position: 'before' }, rules),
    ).not.toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'garden', position: 'after' }, rules),
    ).not.toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['apple'], targetKey: 'kiwi', position: 'inside' }, rules),
    ).toBeNull();
    expect(parents).toEqual(['berries', null, 'kiwi']);
  });

  it('UIC-TREE-REORDER-2.2 never lands a row inside its own parent or beside its own descendants', () => {
    const permissive: TreeMoveRules<Shelf> = { canMoveInto: () => true };
    const rows = cellarRows();
    expect(
      resolveTreeMove(rows, { keys: ['jar'], targetKey: 'box-a', position: 'inside' }, permissive),
    ).toBeNull();
    expect(
      resolveTreeMove(
        rows,
        { keys: ['box-a'], targetKey: 'box-inner', position: 'inside' },
        permissive,
      ),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['box-a'], targetKey: 'jar', position: 'after' }, permissive),
    ).toBeNull();
    expect(
      resolveTreeMove(
        rows,
        { keys: ['box-a'], targetKey: 'box-b', position: 'inside' },
        permissive,
      ),
    ).not.toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 applies the owner placement rules between parents', () => {
    const rows = cellarRows();
    expect(
      resolveTreeMove(
        rows,
        { keys: ['bottle'], targetKey: 'box-b', position: 'inside' },
        cellarRules,
      )?.position,
    ).toBe('inside');
    expect(
      resolveTreeMove(rows, { keys: ['bottle'], targetKey: 'jar', position: 'before' }, cellarRules)
        ?.position,
    ).toBe('before');
    expect(
      resolveTreeMove(
        rows,
        { keys: ['box-b'], targetKey: 'box-a', position: 'inside' },
        cellarRules,
      ),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['box-b'], targetKey: 'jar', position: 'before' }, cellarRules),
    ).toBeNull();
    expect(
      resolveTreeMove(rows, { keys: ['jar'], targetKey: 'box-a', position: 'before' }, cellarRules),
    ).toBeNull();
    expect(
      resolveTreeMove(
        rows,
        { keys: ['bottle'], targetKey: 'box-fixed', position: 'inside' },
        cellarRules,
      ),
    ).toEqual({ keys: ['bottle'], targetKey: 'box-fixed', position: 'inside' });
    expect(
      resolveTreeMove(
        rows,
        { keys: ['bottle'], targetKey: 'cellar', position: 'inside' },
        cellarRules,
      ),
    ).toBeNull();
  });
});

describe('resolveTreeDrop', () => {
  it('UIC-TREE-REORDER-2.3 lands nothing just after a row whose children are listed', () => {
    const rows = cellarRows();
    expect(
      resolveTreeDrop(
        rows,
        { keys: ['bottle'], targetKey: 'box-a', position: 'after' },
        cellarRules,
      ),
    ).toBeNull();
    expect(
      resolveTreeMove(
        rows,
        { keys: ['bottle'], targetKey: 'box-a', position: 'after' },
        cellarRules,
      ),
    ).not.toBeNull();
    expect(
      resolveTreeDrop(
        rows,
        { keys: ['flask'], targetKey: 'box-c', position: 'after' },
        cellarRules,
      ),
    ).toEqual({
      keys: ['flask'],
      targetKey: 'box-c',
      position: 'after',
    });
    expect(
      resolveTreeDrop(
        rows,
        { keys: ['bottle'], targetKey: 'box-c', position: 'inside' },
        cellarRules,
      )?.position,
    ).toBe('inside');
  });
});

/** `rows` behind a proxy that counts how many of its rows the helpers read. */
function countReads<T>(rows: readonly T[]) {
  const reads = { count: 0 };
  const proxy = new Proxy(rows, {
    get(target, property, receiver) {
      if (typeof property === 'string' && /^\d+$/.test(property)) reads.count += 1;
      // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
      return Reflect.get(target, property, receiver) as unknown;
    },
  });
  return { rows: proxy, reads };
}

describe('drop checks over many targets', () => {
  it('UIC-TREE-REORDER-2.3 UIC-TREE-REORDER-2.6 checks a sweep of targets in time proportional to the rows', () => {
    const count = 2000;
    const flat = Array.from({ length: count }, (_, id) => ({ id }));
    const { rows, reads } = countReads(getVisibleTreeRows(flat, { expandedKeys: [] }));
    let allowed = 0;
    for (let targetKey = 0; targetKey < count; targetKey += 1) {
      if (resolveTreeDrop(rows, { keys: [0], targetKey, position: 'before' })) allowed += 1;
      if (resolveTreeDrop(rows, { keys: [0, 1], targetKey, position: 'after' })) allowed += 1;
    }
    // Every target but the dragged rows themselves and, for one row, the slot it already holds.
    expect(allowed).toBe(2 * count - 4);
    expect(reads.count).toBeLessThanOrEqual(2 * count);
  });

  it('UIC-TREE-REORDER-2.3 checks against the rows of the latest snapshot', () => {
    const before = cellarRows();
    const move: TreeMove = { keys: ['bottle'], targetKey: 'box-b', position: 'before' };
    expect(resolveTreeDrop(before, move, cellarRules)).toEqual(move);
    const after = getVisibleTreeRows(CELLAR, {
      expandedKeys: ['cellar'],
      isMovable: (item) => item.id !== 'cellar' && item.id !== 'bottle',
    });
    expect(resolveTreeDrop(after, move, cellarRules)).toBeNull();
    expect(resolveTreeDrop(before, move, cellarRules)).toEqual(move);
  });
});

describe('resolveTreeDrop of several rows', () => {
  it('UIC-TREE-REORDER-2.6 lands the rows together in order, the first where the drop says', () => {
    const rows = pantryRows();
    const move = resolveTreeDrop(rows, {
      keys: ['kiwi', 'apple'],
      targetKey: 'berries',
      position: 'before',
    });
    expect(move).toEqual({ keys: ['apple', 'kiwi'], targetKey: 'berries', position: 'before' });
    const applied = move ? applyTreeMove(PANTRY, move) : PANTRY;
    expect(applied[0]?.children?.map((item) => item.id)).toEqual([
      'pear',
      'plum',
      'fig',
      'apple',
      'kiwi',
      'berries',
    ]);
    // Rows inside another dragged row move with it.
    expect(
      resolveTreeDrop(rows, {
        keys: ['berries', 'currant'],
        targetKey: 'apple',
        position: 'before',
      }),
    ).toEqual({ keys: ['berries'], targetKey: 'apple', position: 'before' });
  });

  it('UIC-TREE-REORDER-2.6 refuses the whole drop when one row cannot go there', () => {
    const rows = pantryRows();
    expect(
      resolveTreeDrop(rows, { keys: ['apple', 'plum'], targetKey: 'kiwi', position: 'after' }),
    ).toBeNull();
    expect(
      resolveTreeDrop(rows, { keys: ['apple', 'pear'], targetKey: 'apple', position: 'after' }),
    ).toBeNull();
    expect(
      resolveTreeDrop(rows, {
        keys: ['apple', 'pear'],
        targetKey: 'currant',
        position: 'before',
      }),
    ).toBeNull();
    expect(
      resolveTreeDrop(rows, {
        keys: ['apple', 'pear'],
        targetKey: 'berries',
        position: 'after',
      }),
    ).toBeNull();
    // Rows already together at that spot change nothing.
    expect(
      resolveTreeDrop(rows, { keys: ['apple', 'pear'], targetKey: 'plum', position: 'before' }),
    ).toBeNull();
    expect(resolveTreeDrop(rows, { keys: [], targetKey: 'kiwi', position: 'after' })).toBeNull();
  });

  it('UIC-TREE-REORDER-2.6 refuses rows dropped inside the parent they are all in, as for one row', () => {
    const rows = pantryRows();
    const inside = (keys: string[], targetKey: string) =>
      resolveTreeMove(rows, { keys, targetKey, position: 'inside' });
    expect(inside(['apple'], 'pantry')).toBeNull();
    expect(inside(['apple', 'pear'], 'pantry')).toBeNull();
    expect(inside(['kiwi', 'berries'], 'pantry')).toBeNull();
    // One outermost row, with a row inside it.
    expect(inside(['berries', 'currant'], 'pantry')).toBeNull();
    const rules: TreeMoveRules<Shelf> = { canMoveInto: () => true };
    const mixed: TreeMove = { keys: ['pear', 'currant'], targetKey: 'berries', position: 'inside' };
    expect(resolveTreeMove(rows, mixed, rules)).toEqual(mixed);
  });

  it('UIC-TREE-REORDER-2.6 moves rows to another parent when the owner lets each one go', () => {
    const rows = cellarRows();
    expect(
      resolveTreeDrop(
        rows,
        { keys: ['bottle', 'flask'], targetKey: 'box-b', position: 'inside' },
        cellarRules,
      ),
    ).toEqual({ keys: ['bottle', 'flask'], targetKey: 'box-b', position: 'inside' });
    expect(
      resolveTreeDrop(
        rows,
        { keys: ['bottle', 'box-c'], targetKey: 'box-b', position: 'inside' },
        cellarRules,
      ),
    ).toBeNull();
  });
});

describe('resolveTreeKeyboardMove', () => {
  it('UIC-TREE-REORDER-2.4 passes the neighbouring movable sibling and does nothing at either end', () => {
    const rows = pantryRows();
    expect(resolveTreeKeyboardMove(rows, { key: 'apple', direction: 'down' })).toEqual({
      keys: ['apple'],
      targetKey: 'pear',
      position: 'after',
    });
    expect(resolveTreeKeyboardMove(rows, { key: 'pear', direction: 'down' })).toEqual({
      keys: ['pear'],
      targetKey: 'kiwi',
      position: 'after',
    });
    expect(resolveTreeKeyboardMove(rows, { key: 'kiwi', direction: 'up' })).toEqual({
      keys: ['kiwi'],
      targetKey: 'pear',
      position: 'before',
    });
    expect(resolveTreeKeyboardMove(rows, { key: 'apple', direction: 'up' })).toBeNull();
    expect(resolveTreeKeyboardMove(rows, { key: 'currant', direction: 'down' })).toBeNull();
  });

  it('UIC-TREE-REORDER-2.4 leaves fixed rows and parent changes without consent to navigation', () => {
    const rows = pantryRows();
    expect(resolveTreeKeyboardMove(rows, { key: 'plum', direction: 'down' })).toBeUndefined();
    expect(resolveTreeKeyboardMove(rows, { key: 'pear', direction: 'in' })).toBeUndefined();
    expect(resolveTreeKeyboardMove(rows, { key: 'currant', direction: 'out' })).toBeUndefined();
  });

  it('UIC-TREE-REORDER-2.4 moves into the sibling above and out of the parent with consent', () => {
    const rows = cellarRows();
    expect(resolveTreeKeyboardMove(rows, { key: 'bottle', direction: 'in' }, cellarRules)).toEqual({
      keys: ['bottle'],
      targetKey: 'box-c',
      position: 'inside',
    });
    expect(
      resolveTreeKeyboardMove(rows, { key: 'box-inner', direction: 'out' }, cellarRules),
    ).toEqual({
      keys: ['box-inner'],
      targetKey: 'box-a',
      position: 'after',
    });
    expect(
      resolveTreeKeyboardMove(rows, { key: 'box-a', direction: 'in' }, cellarRules),
    ).toBeNull();
    expect(
      resolveTreeKeyboardMove(rows, { key: 'box-b', direction: 'in' }, cellarRules),
    ).toBeNull();
    expect(resolveTreeKeyboardMove(rows, { key: 'jar', direction: 'out' }, cellarRules)).toBeNull();
    expect(
      resolveTreeKeyboardMove(rows, { key: 'box-a', direction: 'out' }, cellarRules),
    ).toBeNull();
  });
});

describe('applyTreeMove', () => {
  it('UIC-TREE-REORDER-2.5 places the row before, after or inside its target', () => {
    // oxlint-disable-next-line quality/no-unknown-returns -- a nested id list compared with toEqual
    const ids = (items: readonly Shelf[]): unknown =>
      items.map((item) => (item.children ? { [item.id]: ids(item.children) } : item.id));
    expect(
      ids(applyTreeMove(PANTRY, { keys: ['apple'], targetKey: 'kiwi', position: 'after' })),
    ).toEqual([
      { pantry: ['pear', 'plum', 'fig', 'kiwi', 'apple', { berries: ['currant'] }] },
      'garden',
    ]);
    expect(
      ids(applyTreeMove(PANTRY, { keys: ['garden'], targetKey: 'pear', position: 'before' })),
    ).toEqual([
      { pantry: ['apple', 'garden', 'pear', 'plum', 'fig', 'kiwi', { berries: ['currant'] }] },
    ]);
    expect(
      ids(applyTreeMove(PANTRY, { keys: ['apple'], targetKey: 'garden', position: 'inside' })),
    ).toEqual([
      { pantry: ['pear', 'plum', 'fig', 'kiwi', { berries: ['currant'] }] },
      { garden: ['apple'] },
    ]);
    expect(
      ids(applyTreeMove(PANTRY, { keys: ['kiwi'], targetKey: 'berries', position: 'inside' })),
    ).toEqual([
      { pantry: ['apple', 'pear', 'plum', 'fig', { berries: ['currant', 'kiwi'] }] },
      'garden',
    ]);
  });

  it('UIC-TREE-REORDER-2.5 keeps the input and untouched subtrees, and ignores impossible moves', () => {
    const frozen = structuredClone(PANTRY);
    const next = applyTreeMove(PANTRY, { keys: ['apple'], targetKey: 'pear', position: 'after' });
    expect(PANTRY).toEqual(frozen);
    expect(next).not.toBe(PANTRY);
    const berries = PANTRY[0]?.children?.[5];
    expect(next[0]?.children?.find((item) => item.id === 'berries')).toBe(berries);
    expect(next[1]).toBe(PANTRY[1]);
    expect(applyTreeMove(PANTRY, { keys: ['missing'], targetKey: 'pear', position: 'after' })).toBe(
      PANTRY,
    );
    expect(
      applyTreeMove(PANTRY, { keys: ['apple'], targetKey: 'missing', position: 'after' }),
    ).toBe(PANTRY);
    expect(
      applyTreeMove(PANTRY, { keys: ['pantry'], targetKey: 'currant', position: 'after' }),
    ).toBe(PANTRY);
    expect(applyTreeMove(PANTRY, { keys: ['apple'], targetKey: 'apple', position: 'inside' })).toBe(
      PANTRY,
    );
  });
});

describe('deep trees', () => {
  interface Node {
    id: number | string;
    children?: Node[];
  }
  const depth = 20_000;
  /** A chain `depth` items deep, every item expanded. */
  function chain(): Node {
    let branch: Node = { id: depth, children: [] };
    for (let id = depth - 1; id >= 0; id -= 1) branch = { id, children: [branch] };
    return branch;
  }

  it('UIC-TREE-REORDER-2.1 lists the visible rows of a very deep tree in preorder', () => {
    const rows = getVisibleTreeRows([chain()], {
      expandedKeys: Array.from({ length: depth + 1 }, (_, id) => id),
    });
    expect(rows).toHaveLength(depth + 1);
    expect(rows.at(-1)).toMatchObject({ key: depth, parentKey: depth - 1, isExpanded: false });
    const custom = getVisibleTreeRows([{ id: 'a', kids: [{ id: 'b', kids: [] }] }], {
      expandedKeys: ['a'],
      getChildren: (item: { id: string; kids: { id: string; kids: [] }[] }) => item.kids,
    });
    expect(custom.map((row) => [row.key, row.parentKey])).toEqual([
      ['a', null],
      ['b', 'a'],
    ]);
  });

  it('UIC-TREE-REORDER-2.5 moves, ignores and refuses moves in a very deep tree', () => {
    const root = chain();
    const items: readonly Node[] = [root, { id: 'target' }];
    const moved = applyTreeMove(items, { keys: [depth], targetKey: 'target', position: 'after' });
    expect(moved.map((item) => item.id)).toEqual([0, 'target', depth]);
    expect(moved[1]).toBe(items[1]);
    let leaf = moved[0];
    while (leaf?.children?.length) leaf = leaf.children[0];
    expect(leaf?.id).toBe(depth - 1);
    expect(root.children?.length).toBe(1);
    expect(
      applyTreeMove(items, { keys: ['missing'], targetKey: 'target', position: 'after' }),
    ).toBe(items);
    expect(applyTreeMove(items, { keys: [1], targetKey: depth, position: 'inside' })).toBe(items);
  });
});

describe('fixed rows as drop targets', () => {
  const fixedFolders: Shelf[] = [
    { id: 'system', children: [{ id: 'log' }] },
    { id: 'notes', children: [] },
    { id: 'draft' },
  ];
  const rules: TreeMoveRules<Shelf> = { canMoveInto: (_item, parent) => parent?.id !== 'draft' };
  const rows = (isDisabled?: (item: Shelf) => boolean) =>
    getVisibleTreeRows(fixedFolders, {
      expandedKeys: [],
      isMovable: (item) => item.id !== 'system',
      isDisabled,
    });

  it('UIC-TREE-REORDER-2.2 lands a row inside and beside a row that cannot move', () => {
    expect(
      resolveTreeMove(rows(), { keys: ['draft'], targetKey: 'system', position: 'inside' }, rules),
    ).toEqual({ keys: ['draft'], targetKey: 'system', position: 'inside' });
    expect(
      resolveTreeMove(rows(), { keys: ['draft'], targetKey: 'system', position: 'before' }),
    ).toEqual({ keys: ['draft'], targetKey: 'system', position: 'before' });
    expect(
      resolveTreeDrop(
        rows(),
        { keys: ['notes', 'draft'], targetKey: 'system', position: 'inside' },
        rules,
      ),
    ).not.toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 never drags a row that cannot move', () => {
    expect(
      resolveTreeMove(rows(), { keys: ['system'], targetKey: 'draft', position: 'after' }),
    ).toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 takes nothing inside a disabled row, beside it still', () => {
    const disabled = rows((item) => item.id === 'notes');
    expect(
      resolveTreeMove(disabled, { keys: ['draft'], targetKey: 'notes', position: 'inside' }, rules),
    ).toBeNull();
    expect(
      resolveTreeMove(disabled, { keys: ['draft'], targetKey: 'notes', position: 'before' }),
    ).toEqual({ keys: ['draft'], targetKey: 'notes', position: 'before' });
  });
});
