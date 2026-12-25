import { describe, expect, it } from 'vitest';
import { canMoveIntoCellar, CELLAR, PANTRY, type Shelf } from '../../test/tree-fixtures.js';
import {
  applyTreeMove,
  resolveTreeDrop,
  resolveTreeKeyboardMove,
  resolveTreeMove,
  type TreeMove,
  type TreeMoveRules,
} from './tree-reorder.js';
import { getVisibleTreeRows } from './tree-visible-rows.js';

const FIXED = new Set(['pantry', 'plum', 'fig']);
const pantryRows = (expandedKeys = ['pantry', 'berries']) =>
  getVisibleTreeRows(PANTRY, { expandedKeys, isMovable: (item) => !FIXED.has(item.id) });

const cellarRows = () =>
  getVisibleTreeRows(CELLAR, {
    expandedKeys: ['cellar', 'box-a'],
    isMovable: (item) => item.id !== 'cellar' && item.id !== 'box-fixed',
  });

const cellarRules: TreeMoveRules<Shelf> = { canMoveInto: canMoveIntoCellar };

/** Moving `keys` to `position` of the row `targetKey`. */
const moving = <P extends TreeMove['position']>(
  keys: TreeMove['keys'],
  position: P,
  targetKey: TreeMove['targetKey'],
) => ({
  keys,
  targetKey,
  position,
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
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'kiwi'))).toEqual(
      moving(['apple'], 'after', 'kiwi'),
    );
    expect(resolveTreeMove(rows, moving(['kiwi'], 'before', 'apple'))).toEqual(
      moving(['kiwi'], 'before', 'apple'),
    );
  });

  it('UIC-TREE-REORDER-2.2 refuses fixed rows, the row itself and the slot it already holds', () => {
    const rows = pantryRows();
    expect(resolveTreeMove(rows, moving(['plum'], 'before', 'apple'))).toBeNull();
    // A fixed row stays put but takes rows beside it.
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'plum'))).toEqual(
      moving(['apple'], 'after', 'plum'),
    );
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'apple'))).toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'before', 'pear'))).toBeNull();
    expect(resolveTreeMove(rows, moving(['pear'], 'after', 'apple'))).toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'missing'))).toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 keeps rows among their siblings unless the owner consents to a new parent', () => {
    const rows = pantryRows();
    expect(resolveTreeMove(rows, moving(['apple'], 'before', 'currant'))).toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'garden'))).toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'inside', 'kiwi'))).toBeNull();
    const parents: Array<string | null> = [];
    const rules: TreeMoveRules<Shelf> = {
      canMoveInto: (_item, parent) => {
        parents.push(parent?.id ?? null);
        return parent?.id !== 'kiwi';
      },
    };
    expect(resolveTreeMove(rows, moving(['apple'], 'before', 'currant'), rules)).not.toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'after', 'garden'), rules)).not.toBeNull();
    expect(resolveTreeMove(rows, moving(['apple'], 'inside', 'kiwi'), rules)).toBeNull();
    expect(parents).toEqual(['berries', null, 'kiwi']);
  });

  it('UIC-TREE-REORDER-2.2 never lands a row inside its own parent or beside its own descendants', () => {
    const permissive: TreeMoveRules<Shelf> = { canMoveInto: () => true };
    const rows = cellarRows();
    expect(resolveTreeMove(rows, moving(['jar'], 'inside', 'box-a'), permissive)).toBeNull();
    expect(resolveTreeMove(rows, moving(['box-a'], 'inside', 'box-inner'), permissive)).toBeNull();
    expect(resolveTreeMove(rows, moving(['box-a'], 'after', 'jar'), permissive)).toBeNull();
    expect(resolveTreeMove(rows, moving(['box-a'], 'inside', 'box-b'), permissive)).not.toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 applies the owner placement rules between parents', () => {
    const rows = cellarRows();
    expect(
      resolveTreeMove(rows, moving(['bottle'], 'inside', 'box-b'), cellarRules)?.position,
    ).toBe('inside');
    expect(resolveTreeMove(rows, moving(['bottle'], 'before', 'jar'), cellarRules)?.position).toBe(
      'before',
    );
    expect(resolveTreeMove(rows, moving(['box-b'], 'inside', 'box-a'), cellarRules)).toBeNull();
    expect(resolveTreeMove(rows, moving(['box-b'], 'before', 'jar'), cellarRules)).toBeNull();
    expect(resolveTreeMove(rows, moving(['jar'], 'before', 'box-a'), cellarRules)).toBeNull();
    expect(resolveTreeMove(rows, moving(['bottle'], 'inside', 'box-fixed'), cellarRules)).toEqual(
      moving(['bottle'], 'inside', 'box-fixed'),
    );
    expect(resolveTreeMove(rows, moving(['bottle'], 'inside', 'cellar'), cellarRules)).toBeNull();
  });
});

describe('resolveTreeDrop', () => {
  it('UIC-TREE-REORDER-2.3 lands nothing just after a row whose children are listed', () => {
    const rows = cellarRows();
    expect(resolveTreeDrop(rows, moving(['bottle'], 'after', 'box-a'), cellarRules)).toBeNull();
    expect(resolveTreeMove(rows, moving(['bottle'], 'after', 'box-a'), cellarRules)).not.toBeNull();
    expect(resolveTreeDrop(rows, moving(['flask'], 'after', 'box-c'), cellarRules)).toEqual(
      moving(['flask'], 'after', 'box-c'),
    );
    expect(
      resolveTreeDrop(rows, moving(['bottle'], 'inside', 'box-c'), cellarRules)?.position,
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
    const move: TreeMove = moving(['bottle'], 'before', 'box-b');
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
    const move = resolveTreeDrop(rows, moving(['kiwi', 'apple'], 'before', 'berries'));
    expect(move).toEqual(moving(['apple', 'kiwi'], 'before', 'berries'));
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
    expect(resolveTreeDrop(rows, moving(['berries', 'currant'], 'before', 'apple'))).toEqual(
      moving(['berries'], 'before', 'apple'),
    );
  });

  it('UIC-TREE-REORDER-2.6 refuses the whole drop when one row cannot go there', () => {
    const rows = pantryRows();
    expect(resolveTreeDrop(rows, moving(['apple', 'plum'], 'after', 'kiwi'))).toBeNull();
    expect(resolveTreeDrop(rows, moving(['apple', 'pear'], 'after', 'apple'))).toBeNull();
    expect(resolveTreeDrop(rows, moving(['apple', 'pear'], 'before', 'currant'))).toBeNull();
    expect(resolveTreeDrop(rows, moving(['apple', 'pear'], 'after', 'berries'))).toBeNull();
    // Rows already together at that spot change nothing.
    expect(resolveTreeDrop(rows, moving(['apple', 'pear'], 'before', 'plum'))).toBeNull();
    expect(resolveTreeDrop(rows, moving([], 'after', 'kiwi'))).toBeNull();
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
    const mixed: TreeMove = moving(['pear', 'currant'], 'inside', 'berries');
    expect(resolveTreeMove(rows, mixed, rules)).toEqual(mixed);
  });

  it('UIC-TREE-REORDER-2.6 moves rows to another parent when the owner lets each one go', () => {
    const rows = cellarRows();
    expect(
      resolveTreeDrop(rows, moving(['bottle', 'flask'], 'inside', 'box-b'), cellarRules),
    ).toEqual(moving(['bottle', 'flask'], 'inside', 'box-b'));
    expect(
      resolveTreeDrop(rows, moving(['bottle', 'box-c'], 'inside', 'box-b'), cellarRules),
    ).toBeNull();
  });
});

describe('resolveTreeKeyboardMove', () => {
  it('UIC-TREE-REORDER-2.4 passes the neighbouring movable sibling and does nothing at either end', () => {
    const rows = pantryRows();
    expect(resolveTreeKeyboardMove(rows, { key: 'apple', direction: 'down' })).toEqual(
      moving(['apple'], 'after', 'pear'),
    );
    expect(resolveTreeKeyboardMove(rows, { key: 'pear', direction: 'down' })).toEqual(
      moving(['pear'], 'after', 'kiwi'),
    );
    expect(resolveTreeKeyboardMove(rows, { key: 'kiwi', direction: 'up' })).toEqual(
      moving(['kiwi'], 'before', 'pear'),
    );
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
    expect(resolveTreeKeyboardMove(rows, { key: 'bottle', direction: 'in' }, cellarRules)).toEqual(
      moving(['bottle'], 'inside', 'box-c'),
    );
    expect(
      resolveTreeKeyboardMove(rows, { key: 'box-inner', direction: 'out' }, cellarRules),
    ).toEqual(moving(['box-inner'], 'after', 'box-a'));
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
    expect(ids(applyTreeMove(PANTRY, moving(['apple'], 'after', 'kiwi')))).toEqual([
      { pantry: ['pear', 'plum', 'fig', 'kiwi', 'apple', { berries: ['currant'] }] },
      'garden',
    ]);
    expect(ids(applyTreeMove(PANTRY, moving(['garden'], 'before', 'pear')))).toEqual([
      { pantry: ['apple', 'garden', 'pear', 'plum', 'fig', 'kiwi', { berries: ['currant'] }] },
    ]);
    expect(ids(applyTreeMove(PANTRY, moving(['apple'], 'inside', 'garden')))).toEqual([
      { pantry: ['pear', 'plum', 'fig', 'kiwi', { berries: ['currant'] }] },
      { garden: ['apple'] },
    ]);
    expect(ids(applyTreeMove(PANTRY, moving(['kiwi'], 'inside', 'berries')))).toEqual([
      { pantry: ['apple', 'pear', 'plum', 'fig', { berries: ['currant', 'kiwi'] }] },
      'garden',
    ]);
  });

  it('UIC-TREE-REORDER-2.5 keeps the input and untouched subtrees, and ignores impossible moves', () => {
    const frozen = structuredClone(PANTRY);
    const next = applyTreeMove(PANTRY, moving(['apple'], 'after', 'pear'));
    expect(PANTRY).toEqual(frozen);
    expect(next).not.toBe(PANTRY);
    const berries = PANTRY[0]?.children?.[5];
    expect(next[0]?.children?.find((item) => item.id === 'berries')).toBe(berries);
    expect(next[1]).toBe(PANTRY[1]);
    expect(applyTreeMove(PANTRY, moving(['missing'], 'after', 'pear'))).toBe(PANTRY);
    expect(applyTreeMove(PANTRY, moving(['apple'], 'after', 'missing'))).toBe(PANTRY);
    expect(applyTreeMove(PANTRY, moving(['pantry'], 'after', 'currant'))).toBe(PANTRY);
    expect(applyTreeMove(PANTRY, moving(['apple'], 'inside', 'apple'))).toBe(PANTRY);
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
    const moved = applyTreeMove(items, moving([depth], 'after', 'target'));
    expect(moved.map((item) => item.id)).toEqual([0, 'target', depth]);
    expect(moved[1]).toBe(items[1]);
    let leaf = moved[0];
    while (leaf?.children?.length) leaf = leaf.children[0];
    expect(leaf?.id).toBe(depth - 1);
    expect(root.children?.length).toBe(1);
    expect(applyTreeMove(items, moving(['missing'], 'after', 'target'))).toBe(items);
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
    expect(resolveTreeMove(rows(), moving(['draft'], 'inside', 'system'), rules)).toEqual(
      moving(['draft'], 'inside', 'system'),
    );
    expect(resolveTreeMove(rows(), moving(['draft'], 'before', 'system'))).toEqual(
      moving(['draft'], 'before', 'system'),
    );
    expect(
      resolveTreeDrop(rows(), moving(['notes', 'draft'], 'inside', 'system'), rules),
    ).not.toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 never drags a row that cannot move', () => {
    expect(resolveTreeMove(rows(), moving(['system'], 'after', 'draft'))).toBeNull();
  });

  it('UIC-TREE-REORDER-2.2 takes nothing inside a disabled row, beside it still', () => {
    const disabled = rows((item) => item.id === 'notes');
    expect(resolveTreeMove(disabled, moving(['draft'], 'inside', 'notes'), rules)).toBeNull();
    expect(resolveTreeMove(disabled, moving(['draft'], 'before', 'notes'))).toEqual(
      moving(['draft'], 'before', 'notes'),
    );
  });
});
