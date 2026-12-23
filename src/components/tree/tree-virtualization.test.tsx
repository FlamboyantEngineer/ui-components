import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { Tree } from './tree.js';
import { resolveTreeVirtualized } from './tree-virtualization.js';

interface Entry {
  id: string;
  name: string;
  children?: Entry[];
}

/** Ten folders of `slots` entries each. */
const folders = (slots: number): Entry[] =>
  Array.from({ length: 10 }, (_, folder) => ({
    id: `folder-${folder}`,
    name: `Folder ${folder}`,
    children: Array.from({ length: slots }, (_, slot) => ({
      id: `entry-${folder}-${slot}`,
      name: `Entry ${folder}.${slot}`,
    })),
  }));

describe('Tree automatic virtualization (UIC-TREE-4.5)', () => {
  it('UIC-TREE-4.5 virtualizes a tree of more than 100 items at any depth', () => {
    expect(resolveTreeVirtualized({ items: folders(9) })).toBe(false);
    expect(resolveTreeVirtualized({ items: folders(10) })).toBe(true);
  });

  it('UIC-TREE-4.5 stops counting past the limit', () => {
    const getChildren = vi.fn((entry: Entry) => entry.children);
    expect(resolveTreeVirtualized({ items: folders(1000), getChildren })).toBe(true);
    expect(getChildren.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('UIC-TREE-4.5 keeps every row of a renaming tree, or of a wrapping one with fixed rows, drawn', () => {
    const items = folders(20);
    expect(resolveTreeVirtualized({ items, wrap: true })).toBe(true);
    expect(resolveTreeVirtualized({ items, wrap: true, rowHeight: 28 })).toBe(false);
    expect(resolveTreeVirtualized({ items, onRename: () => undefined })).toBe(false);
  });

  it('UIC-TREE-4.5 follows virtualized when the owner sets it', () => {
    expect(resolveTreeVirtualized({ items: folders(20), virtualized: false })).toBe(false);
    expect(resolveTreeVirtualized({ items: folders(1), virtualized: true, wrap: true })).toBe(true);
  });

  it('UIC-TREE-4.5 counts by the index the tree already holds when given its size', () => {
    const getChildren = vi.fn((entry: Entry) => entry.children);
    expect(resolveTreeVirtualized({ items: folders(20), getChildren }, 101)).toBe(true);
    expect(resolveTreeVirtualized({ items: folders(20), getChildren }, 100)).toBe(false);
    expect(getChildren).not.toHaveBeenCalled();
  });
});

const name = (entry: Entry) => entry.name;

describe('Tree rows measured when virtualizing by itself (UIC-TREE-4.5)', () => {
  // React Aria's virtualizer treats an unmocked test DOM as infinitely large.
  const sizes = { clientWidth: 300, clientHeight: 200 };
  beforeEach(() => {
    for (const [name, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
    }
  });
  afterEach(() => {
    for (const name of Object.keys(sizes)) Reflect.deleteProperty(HTMLElement.prototype, name);
  });

  const many = folders(20);

  it('UIC-TREE-4.5 measures the rows of a tree that virtualizes by itself', () => {
    const expanded = many.map((entry) => entry.id);
    render(
      <Tree aria-label="Many" items={many} getTextValue={name} defaultExpandedKeys={expanded} />,
    );
    const tree = screen.getByRole('treegrid', { name: 'Many' });
    expect(tree).toHaveAttribute('data-virtualized', 'true');
    expect(tree).toHaveAttribute('data-measured-rows', 'true');
  });

  it('UIC-TREE-4.5 keeps fixed rows when the owner virtualizes or sets rowHeight', () => {
    const { rerender } = render(
      <Tree aria-label="Many" items={many} getTextValue={name} virtualized />,
    );
    const tree = screen.getByRole('treegrid', { name: 'Many' });
    expect(tree).not.toHaveAttribute('data-measured-rows');
    rerender(<Tree aria-label="Many" items={many} getTextValue={name} rowHeight={36} />);
    expect(screen.getByRole('treegrid', { name: 'Many' })).not.toHaveAttribute(
      'data-measured-rows',
    );
    expect(screen.getAllByRole('row')[0]?.parentElement?.style.height).toBe('36px');
  });

  it('UIC-TREE-4.5 draws every row when virtualized is false', () => {
    render(<Tree aria-label="Many" items={many} getTextValue={name} virtualized={false} />);
    expect(screen.getByRole('treegrid', { name: 'Many' })).not.toHaveAttribute('data-virtualized');
  });
});

/** `count` entries at the top level. */
const flat = (count: number): Entry[] =>
  Array.from({ length: count }, (_, index) => ({ id: `entry-${index}`, name: `Entry ${index}` }));

describe('Tree crossing the automatic virtualization threshold (UIC-TREE-4.5)', () => {
  it('UIC-TREE-4.5 UIC-TREE-4.6 keeps the scroll offset when items arrive past 100', () => {
    stubElementSize(300, 200);
    const { rerender } = render(
      <Tree aria-label="Entries" items={flat(100)} getTextValue={name} />,
    );
    const before = screen.getByRole('treegrid', { name: 'Entries' });
    expect(before).not.toHaveAttribute('data-virtualized');
    before.scrollTop = 120;
    fireEvent.scroll(before);
    rerender(<Tree aria-label="Entries" items={flat(101)} getTextValue={name} />);
    const after = screen.getByRole('treegrid', { name: 'Entries' });
    expect(after).not.toBe(before);
    expect(after).toHaveAttribute('data-virtualized', 'true');
    expect(after.scrollTop).toBe(120);
  });
});
