import { act, renderHook } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import type { CollectionHandle } from '../core/events.js';
import { toCollectionKey } from './to-collection-key.js';
import { useCollectionHandle } from './use-collection-handle.js';

/** A collection of 100 px that scrolls 1,000 px and draws the row `far` when its place is in view. */
function createCollection() {
  const root = document.createElement('div');
  root.setAttribute('role', 'grid');
  Object.defineProperty(root, 'clientHeight', { value: 100 });
  Object.defineProperty(root, 'scrollHeight', { value: 1000 });
  root.addEventListener('scroll', () => {
    if (root.scrollTop < 420 || root.scrollTop > 500 || root.childElementCount > 0) return;
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    row.dataset.key = toCollectionKey('far');
    row.scrollIntoView = () => undefined;
    root.append(row);
  });
  document.body.append(root);
  return root;
}

describe('useCollectionHandle', () => {
  it('UIC-COLLECTIONS-1.6 scrolls to a row whose place the layout learns only after the reveal began', async () => {
    const root = createCollection();
    let asked = 0;
    const layout = {
      getLayoutInfo: () => {
        asked += 1;
        // A layout has no place for a row it has not laid out, until its view came near.
        return asked > 2 ? { rect: { y: 500, height: 20 } } : null;
      },
    };
    const handle = createRef<CollectionHandle<object>>();
    renderHook(() => {
      useCollectionHandle(handle, {
        locate: () => null,
        getRoot: () => root,
        virtual: { getLayout: () => layout, getScroller: () => root },
      });
    });
    const result = await act(() => handle.current?.revealKey('far'));
    expect(result).toEqual({ found: true });
    expect(root.scrollTop).toBe(460);
    root.remove();
  });

  it('UIC-COLLECTIONS-1.6 says a row is not drawn when its place never comes', async () => {
    const root = createCollection();
    const handle = createRef<CollectionHandle<object>>();
    renderHook(() => {
      useCollectionHandle(handle, {
        locate: () => null,
        getRoot: () => root,
        virtual: { getLayout: () => ({ getLayoutInfo: () => null }), getScroller: () => root },
      });
    });
    const result = await act(() => handle.current?.revealKey('far'));
    expect(result).toEqual({ found: false, reason: 'not-drawn' });
    // It went to the collection's end, where a layout lays out the rows it had left out.
    expect(root.scrollTop).toBe(950);
    root.remove();
  });
});
