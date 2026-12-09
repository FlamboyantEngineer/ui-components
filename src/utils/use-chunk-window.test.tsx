import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { intersectionEntry, IntersectionObserverStub } from '../../test/observers.js';
import { useChunkWindow } from './use-chunk-window.js';

class ReportingObserver extends IntersectionObserverStub {
  readonly watched = new Set<Element>();

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    super(callback, options);
    made.push(this);
  }

  override observe(target: Element) {
    this.watched.add(target);
  }

  override unobserve(target: Element) {
    this.watched.delete(target);
  }

  /** Reports every watched element, near when `isNear` says so. */
  report(isNear: (element: Element) => boolean) {
    const entries = [...this.watched].map((target) => intersectionEntry(target, isNear(target)));
    act(() => this.callback(entries, this));
  }
}

/** The observers the windows made, to report entries through. */
const made: ReportingObserver[] = [];

function Rows({ count }: { count: number }) {
  const window = useChunkWindow({ rows: count, pinned: [count - 1] });
  return Array.from({ length: window.count }, (_, chunk) => {
    const { start, end } = window.rows(chunk);
    if (!window.isDrawn(chunk)) {
      return (
        <p key={chunk} ref={window.watchChunk(chunk)} data-chunk={chunk}>
          {`stand-in ${start}-${end}`}
        </p>
      );
    }
    return (
      <ul key={chunk} data-chunk={chunk}>
        {Array.from({ length: end - start }, (_, offset) => (
          <li key={offset} ref={window.watchRow(start + offset)}>{`row ${start + offset}`}</li>
        ))}
      </ul>
    );
  });
}

describe('useChunkWindow', () => {
  it('UIC-CODE-BLOCK-1.8 UIC-TEXT-DIFF-1.8 draws the chunks reported near, the first and the pinned ones', () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    try {
      made.length = 0;
      render(<Rows count={500} />);
      // The first chunk and the pinned last row's chunk draw before the view is known.
      expect(screen.getAllByRole('listitem')).toHaveLength(100);
      expect(screen.getByText('stand-in 100-150')).toBeInTheDocument();
      const observer = made.at(-1);
      // The reader scrolls to the third chunk: it draws, and the first stands in again.
      observer?.report((element) => element.textContent === 'stand-in 100-150');
      expect(screen.getByText('row 120')).toBeInTheDocument();
      expect(screen.queryByText('row 10')).not.toBeInTheDocument();
      expect(screen.getByText('stand-in 0-50')).toBeInTheDocument();
      expect(screen.getByText('row 499')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('UIC-CODE-BLOCK-1.8 draws every row of a run of up to 100 rows, and every chunk without an observer', () => {
    render(<Rows count={100} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(100);
    render(<Rows count={300} />);
    // jsdom has no IntersectionObserver: every chunk draws once mounted.
    expect(screen.getAllByRole('listitem')).toHaveLength(400);
  });
});
