// A small tree of food.

export interface Food {
  id: string;
  name: string;
  href?: string;
  children?: Food[];
}

export const FOOD: Food[] = [
  {
    id: 'fruit',
    name: 'Fruit',
    children: [
      { id: 'apple', name: 'Apple' },
      { id: 'pear', name: 'Pear' },
    ],
  },
  { id: 'vegetables', name: 'Vegetables', children: [{ id: 'kale', name: 'Kale' }] },
  { id: 'nuts', name: 'Nuts' },
];

/** A shelf as a tree that can be reordered holds it. */
export interface Shelf {
  id: string;
  children?: Shelf[];
}

/**
 * A pantry: `apple`, `pear`, `kiwi` and `berries` move among their siblings; `plum` is fixed and
 * `fig` disabled; `berries` is an open branch; `garden` sits beside `pantry` at the top level.
 */
export const PANTRY: Shelf[] = [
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

/** `box-inner`, `box-b` and `box-fixed` are empty; `box-fixed` does not move. */
export const CELLAR: Shelf[] = [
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

/** Boxes take items, the cellar takes boxes, and nothing else nests. */
export const canMoveIntoCellar = (item: Shelf, parent: Shelf | null) =>
  parent?.id === 'cellar'
    ? item.id.startsWith('box')
    : Boolean(parent?.id.startsWith('box')) && !item.id.startsWith('box');
