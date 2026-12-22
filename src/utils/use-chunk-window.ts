'use client';

// Drawing long runs of rows a chunk at a time (UIC-CODE-BLOCK-1.8, UIC-TEXT-DIFF-1.8 and others):
// the chunks near the view draw their rows, the others stand in as plain text, so a first render
// costs a few chunks.

import {
  type RefCallback,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { AUTOMATIC_VIRTUALIZATION_COUNT } from './automatic-virtualization.js';
import { containsFocus } from './composed-focus.js';
import { getOwnerWindow } from './owner-window.js';

/** How many rows one chunk holds. */
const CHUNK_ROWS = 50;

/** The chunks a run of rows is cut into, and which of them draw their rows. */
export interface ChunkWindow {
  /** The number of chunks: one for a run of up to 100 rows, which never windows. */
  count: number;
  /** The rows of chunk `index`: `start` included, `end` excluded. */
  rows: (index: number) => { start: number; end: number };
  /** The chunk holding row `row`. */
  chunkOf: (row: number) => number;
  /** Whether chunk `index` draws its rows; otherwise it stands in as plain text. */
  isDrawn: (index: number) => boolean;
  /**
   * The ref of an element covering chunk `index`, such as its stand-in, watched for nearing the
   * view. `part` tells apart several elements of one chunk, such as one per pane.
   */
  watchChunk: (index: number, part?: string) => RefCallback<Element>;
  /** The ref of row `row`'s element in a drawn chunk; `part` as for `watchChunk`. */
  watchRow: (row: number, part?: string) => RefCallback<Element>;
  /** Draws the chunk holding row `row` at once, as before scrolling to it or focusing it. */
  reveal: (row: number) => void;
}

/** The ancestors a chunk window watches within. */
interface ScrollRoots {
  /** The nearest ancestor that scrolls its content vertically and clips it; `null` for the viewport. */
  root: Element | null;
  /**
   * The ancestors whose size changes can make another one the root: each scroller up to the root,
   * which may start or stop clipping.
   */
  sized: Element[];
}

function findScrollRoot(element: Element): ScrollRoots {
  const view = getOwnerWindow(element);
  const sized: Element[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = view.getComputedStyle(node);
    if (overflowY !== 'auto' && overflowY !== 'scroll') continue;
    sized.push(node);
    // A scroller as tall as its content clips nothing: its view would hold every chunk.
    if (node.scrollHeight > node.clientHeight) return { root: node, sized };
  }
  return { root: null, sized };
}

function sameSet(a: ReadonlySet<number>, b: ReadonlySet<number>) {
  return a.size === b.size && [...a].every((value) => b.has(value));
}

interface ChunkWindowOptions {
  /** The number of rows. */
  rows: number;
  /** Rows whose chunks always draw, such as the current change's. */
  pinned?: readonly number[] | undefined;
}

/** The watched elements of a window, by the chunk they belong to, and the observer watching them. */
interface Watched {
  elements: Map<Element, number>;
  /** The observer while the window watches, one at most. */
  observers: Set<IntersectionObserver>;
  /** The root the observer watches within; `undefined` while there is none. */
  root?: Element | null | undefined;
  /** Called when an element is watched, to check the root again once the commit is done. */
  onWatch?: (() => void) | undefined;
}

/** The nodes holding the ends of the document's selection, when it is not collapsed. */
function selectionEnds(element: Element): Node[] {
  const selection = getOwnerWindow(element).getSelection();
  if (!selection || selection.isCollapsed) return [];
  return [selection.anchorNode, selection.focusNode].filter((node) => node !== null);
}

/**
 * The chunks with a watched element in view or not reported yet, or one holding focus or an end
 * of the selection: a chunk that stands in replaces its nodes, which would move the selection.
 */
function readNearChunks(watched: Watched, seen: WeakMap<Element, boolean>) {
  const near = new Set<number>();
  const first = watched.elements.keys().next().value;
  const ends = first ? selectionEnds(first) : [];
  for (const [element, index] of watched.elements) {
    if (
      seen.get(element) !== false ||
      containsFocus(element) ||
      ends.some((node) => element.contains(node))
    ) {
      near.add(index);
    }
  }
  return near;
}

/** Whether the first watched element's root is no longer the one the observer watches within. */
function hasRootMoved(state: Watched): boolean {
  const first = state.elements.keys().next().value;
  if (state.root === undefined || !first) return false;
  return findScrollRoot(first).root !== state.root;
}

/** What a window reports while it watches. */
interface WatchReport {
  near: (near: ReadonlySet<number>) => void;
  all: () => void;
  /** Watches again within the root the elements have now. */
  rootMoved: () => void;
}

/**
 * Watches `state`'s elements within the first one's root, and checks the root again once a commit
 * that watched new elements is done and when a scroller on the way to it resizes. Returns the
 * cleanup.
 */
function watchElements(state: Watched, first: Element, report: WatchReport): () => void {
  const view = getOwnerWindow(first);
  const View = view.IntersectionObserver;
  if (typeof View !== 'function') {
    report.all();
    return () => {};
  }
  const seen = new WeakMap<Element, boolean>();
  const { root, sized } = findScrollRoot(first);
  const observer = new View(
    (entries) => {
      for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
      report.near(readNearChunks(state, seen));
    },
    { root, rootMargin: '100% 0px' },
  );
  const check = () => {
    if (hasRootMoved(state)) report.rootMoved();
  };
  state.root = root;
  // Elements watched in one commit check the root once, after the commit, when refs are set.
  let isCheckQueued = false;
  state.onWatch = () => {
    if (isCheckQueued) return;
    isCheckQueued = true;
    queueMicrotask(() => {
      isCheckQueued = false;
      check();
    });
  };
  state.observers.add(observer);
  for (const element of state.elements.keys()) observer.observe(element);
  const Resize = view.ResizeObserver;
  const resizes = typeof Resize === 'function' ? new Resize(check) : null;
  for (const scroller of sized) resizes?.observe(scroller);
  return () => {
    resizes?.disconnect();
    observer.disconnect();
    state.observers.delete(observer);
    state.root = undefined;
    state.onWatch = undefined;
  };
}

/**
 * Watches the window's elements once it windows, within a viewport of the nearest clipping
 * scroller's view, and reports the chunks near it; reports that every chunk draws without an
 * observer. Watches again within another root when the elements move to another scroller, as
 * when a layout change replaces it, or a scroller starts or stops clipping.
 */
function useWatcher(
  isWindowed: boolean,
  watched: RefObject<Watched>,
  report: { near: (near: ReadonlySet<number>) => void; all: () => void },
) {
  const { near, all } = report;
  const [rootChecks, setRootChecks] = useState(0);
  useEffect(() => {
    // Refs are set before effects run, so the elements of this render are known here.
    const first = watched.current.elements.keys().next().value;
    if (!isWindowed || !first) return undefined;
    return watchElements(watched.current, first, {
      near,
      all,
      rootMoved: () => setRootChecks((count) => count + 1),
    });
  }, [isWindowed, watched, near, all, rootChecks]);
}

/** Ref callbacks that watch elements by chunk, one cached callback per element name. */
function useWatchRefs(watched: RefObject<Watched>) {
  const refs = useRef(new Map<string, RefCallback<Element>>());
  const watchElement = useCallback(
    (name: string, index: number) => {
      let ref = refs.current.get(name);
      if (!ref) {
        let current: Element | null = null;
        ref = (element) => {
          const { elements, observers } = watched.current;
          if (current) {
            for (const observer of observers) observer.unobserve(current);
            elements.delete(current);
          }
          current = element;
          if (!element) return;
          elements.set(element, index);
          watched.current.onWatch?.();
          for (const observer of observers) observer.observe(element);
        };
        refs.current.set(name, ref);
      }
      return ref;
    },
    [watched],
  );
  const watchChunk = useCallback(
    (index: number, part = '') => watchElement(`chunk ${String(index)} ${part}`, index),
    [watchElement],
  );
  const watchRow = useCallback(
    (row: number, part = '') =>
      watchElement(`row ${String(row)} ${part}`, Math.floor(row / CHUNK_ROWS)),
    [watchElement],
  );

  return { watchChunk, watchRow };
}

/**
 * Cuts `rows` rows into chunks of 50 when there are more than 100 and draws only the chunks within
 * a viewport of the view (of the nearest scroller that clips its content, or the page), the first
 * one until the view is known, and the pinned rows' chunks. A server render draws the same, so
 * hydration matches; without `IntersectionObserver` every chunk draws once mounted. A chunk that
 * holds focus or an end of the selection stays drawn, and a mounted run that starts to window
 * draws the chunks its rows were in until the view is known.
 */
export function useChunkWindow({ rows, pinned = [] }: ChunkWindowOptions): ChunkWindow {
  const isWindowed = rows > AUTOMATIC_VIRTUALIZATION_COUNT;
  const count = isWindowed ? Math.ceil(rows / CHUNK_ROWS) : 1;
  const [near, setNear] = useState<ReadonlySet<number>>(() => new Set([0]));
  // A run that starts to window once mounted keeps as many rows drawn as it had until the first
  // report, so they do not stand in for a frame. Never more: the rest can be thousands.
  const [lastRows, setLastRows] = useState(rows);
  if (lastRows !== rows) {
    setLastRows(rows);
    if (isWindowed && lastRows <= AUTOMATIC_VIRTUALIZATION_COUNT) {
      const drawn = Math.max(1, Math.ceil(lastRows / CHUNK_ROWS));
      setNear(new Set(Array.from({ length: drawn }, (_, index) => index)));
    }
  }
  // Without an observer every chunk draws, once mounted, so a server render matches the first.
  const [drawsAll, setDrawsAll] = useState(false);
  const watched = useRef<Watched>({
    elements: new Map(),
    observers: new Set(),
  });
  const report = useMemo(
    () => ({
      near: (next: ReadonlySet<number>) =>
        setNear((previous) => (sameSet(previous, next) ? previous : next)),
      all: () => setDrawsAll(true),
    }),
    [],
  );
  useWatcher(isWindowed, watched, report);

  const { watchChunk, watchRow } = useWatchRefs(watched);

  const pinnedKey = pinned.join(',');
  const pinnedChunks = useMemo(
    () =>
      new Set(
        pinnedKey === ''
          ? []
          : pinnedKey.split(',').map((row) => Math.floor(Number(row) / CHUNK_ROWS)),
      ),
    [pinnedKey],
  );
  const chunkOf = useCallback(
    (row: number) => (isWindowed ? Math.floor(row / CHUNK_ROWS) : 0),
    [isWindowed],
  );
  const reveal = useCallback(
    (row: number) => {
      if (!isWindowed) return;
      const index = Math.floor(row / CHUNK_ROWS);
      flushSync(() =>
        setNear((previous) => (previous.has(index) ? previous : new Set([...previous, index]))),
      );
    },
    [isWindowed],
  );
  return useMemo(
    () => ({
      count,
      rows: (index: number) =>
        isWindowed
          ? { start: index * CHUNK_ROWS, end: Math.min(rows, (index + 1) * CHUNK_ROWS) }
          : { start: 0, end: rows },
      isDrawn: (index: number) =>
        !isWindowed || drawsAll || near.has(index) || pinnedChunks.has(index),
      chunkOf,
      watchChunk,
      watchRow,
      reveal,
    }),
    [count, isWindowed, rows, drawsAll, near, pinnedChunks, chunkOf, watchChunk, watchRow, reveal],
  );
}
