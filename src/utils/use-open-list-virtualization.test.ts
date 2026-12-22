import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useOpenListVirtualization } from './use-open-list-virtualization.js';

interface ListProps {
  count: number;
  view: string | null;
  isPaged?: boolean;
}

function renderList(initialProps: ListProps) {
  return renderHook(({ count, ...view }: ListProps) => useOpenListVirtualization(count, view), {
    initialProps,
  });
}

describe('useOpenListVirtualization', () => {
  it('UIC-SELECT-FIELD-7.3 UIC-COMBOBOX-4.1 decides as the list opens and holds the choice', () => {
    const { result, rerender } = renderList({ count: 100, view: 'open' });
    expect(result.current).toBe(false);
    rerender({ count: 400, view: 'open' });
    expect(result.current).toBe(false);
    rerender({ count: 400, view: null });
    expect(result.current).toBe(false);
    rerender({ count: 400, view: 'open' });
    expect(result.current).toBe(true);
    rerender({ count: 5, view: 'open' });
    expect(result.current).toBe(true);
    rerender({ count: 5, view: null });
    rerender({ count: 5, view: 'open' });
    expect(result.current).toBe(false);
  });

  it('UIC-SELECT-FIELD-7.3 switches an open list that was empty or grows past 500 items', () => {
    const { result, rerender } = renderList({ count: 0, view: 'open' });
    rerender({ count: 101, view: 'open' });
    expect(result.current).toBe(true);
    rerender({ count: 50, view: 'next page' });
    rerender({ count: 500, view: 'next page' });
    expect(result.current).toBe(false);
    rerender({ count: 501, view: 'next page' });
    expect(result.current).toBe(true);
  });

  it('UIC-COMBOBOX-4.1 never switches an open list that grows page by page', () => {
    const { result, rerender } = renderList({ count: 0, view: 'open' });
    rerender({ count: 50, view: 'open', isPaged: true });
    rerender({ count: 550, view: 'open', isPaged: true });
    expect(result.current).toBe(false);
    // The last page.
    rerender({ count: 560, view: 'open' });
    expect(result.current).toBe(false);
    rerender({ count: 560, view: null });
    rerender({ count: 560, view: 'open' });
    expect(result.current).toBe(true);
  });
});
