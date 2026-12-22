import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { intersectionEntry, IntersectionObserverStub } from '../../test/observers.js';
import { requireDefined } from './require-defined.js';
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

/** `count` rows a chunk at a time, inside a scroller replaced when `scroller` changes. */
function Rows({ count, scroller }: { count: number; scroller?: { name: string; clips: boolean } }) {
  const window = useChunkWindow({ rows: count, pinned: [count - 1] });
  const chunks = Array.from({ length: window.count }, (_, chunk) => {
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
  if (!scroller) return chunks;
  return (
    <div
      key={scroller.name}
      data-clips={scroller.clips ? '' : undefined}
      style={{ overflowY: 'auto' }}
    >
      {chunks}
    </div>
  );
}

/**
 * Lets a scroller marked `data-clips` hold more than it shows, as a capped scroller does; jsdom
 * lays nothing out, so every other element is as tall as its content.
 */
function stubClipping() {
  const scrollHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
  Object.defineProperty(Element.prototype, 'scrollHeight', {
    configurable: true,
    get(this: Element) {
      return this.hasAttribute('data-clips') ? 1000 : 0;
    },
  });
  return () => {
    if (scrollHeight) Object.defineProperty(Element.prototype, 'scrollHeight', scrollHeight);
  };
}

function textNode(text: string): Node {
  return requireDefined(screen.getByText(text).firstChild);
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

  it('UIC-TEXT-DIFF-1.8 watches within the new scroller when the old one is replaced', async () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    const restore = stubClipping();
    try {
      made.length = 0;
      const { rerender, container } = render(
        <Rows count={500} scroller={{ name: 'unified', clips: true }} />,
      );
      expect(made.at(-1)?.root).toBe(container.firstElementChild);
      // A layout switch mounts a new scroller: the window watches within it, not the old one.
      rerender(<Rows count={500} scroller={{ name: 'split', clips: true }} />);
      // The root is checked once the commit is done.
      const scroller = container.firstElementChild;
      await waitFor(() => expect(made.at(-1)?.root).toBe(scroller));
      made.at(-1)?.report((element) => element.textContent === 'stand-in 100-150');
      expect(screen.getByText('row 120')).toBeInTheDocument();
    } finally {
      restore();
      vi.unstubAllGlobals();
    }
  });

  it('UIC-CODE-BLOCK-1.8 watches within the viewport when the nearest scroller does not clip', () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    const restore = stubClipping();
    try {
      made.length = 0;
      render(<Rows count={500} scroller={{ name: 'page', clips: false }} />);
      // An uncapped scroller is as tall as its rows: within its view every chunk would be near.
      expect(made.at(-1)?.root).toBeNull();
      made.at(-1)?.report((element) => element.textContent === 'stand-in 100-150');
      expect(screen.getAllByRole('listitem')).toHaveLength(100);
      expect(screen.getByText('stand-in 0-50')).toBeInTheDocument();
    } finally {
      restore();
      vi.unstubAllGlobals();
    }
  });

  it('UIC-CODE-BLOCK-1.8 keeps drawn the chunk that holds an end of the selection', () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    try {
      made.length = 0;
      render(<Rows count={500} />);
      const selection = requireDefined(document.getSelection());
      selection.setBaseAndExtent(textNode('row 20'), 2, textNode('row 30'), 3);
      const selected = selection.toString();
      // The reader scrolls on: chunk 0 leaves the view but holds the selection, so it stays drawn
      // and the selection keeps its rows.
      made.at(-1)?.report((element) => element.textContent === 'stand-in 100-150');
      expect(screen.getByText('row 20')).toBeInTheDocument();
      expect(selection.toString()).toBe(selected);
      expect(selection.anchorNode?.textContent).toBe('row 20');
      // Once the selection collapses, the next report lets it stand in.
      selection.collapseToEnd();
      made.at(-1)?.report((element) => element.textContent === 'stand-in 100-150');
      expect(screen.getByText('stand-in 0-50')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('UIC-CODE-BLOCK-1.8 UIC-TEXT-DIFF-1.8 draws only the rows it had when a mounted run grows by thousands', () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    try {
      const { rerender } = render(<Rows count={1} />);
      rerender(<Rows count={5000} />);
      // The first chunk and the pinned last one.
      expect(screen.getAllByText(/^row /)).toHaveLength(100);
      rerender(<Rows count={90} />);
      rerender(<Rows count={5000} />);
      expect(screen.getByText('row 89')).toBeInTheDocument();
      expect(screen.getAllByText(/^row /)).toHaveLength(150);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('UIC-CODE-BLOCK-1.8 keeps every row drawn when a mounted run grows past 100 rows, until the first report', () => {
    vi.stubGlobal('IntersectionObserver', ReportingObserver);
    try {
      made.length = 0;
      const { rerender } = render(<Rows count={100} />);
      expect(screen.getAllByRole('listitem')).toHaveLength(100);
      rerender(<Rows count={101} />);
      // Before the observer reports, the rows drawn a moment ago stay drawn.
      expect(screen.getAllByRole('listitem')).toHaveLength(101);
      made
        .at(-1)
        ?.report(
          (element) =>
            element.textContent?.startsWith('row 1') === true && element.textContent.length <= 6,
        );
      expect(screen.getByText('stand-in 50-100')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
