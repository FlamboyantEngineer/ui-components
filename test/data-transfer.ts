// Clipboard and drag data for tests: jsdom has no DataTransfer, so components read this stand-in.

import { createEvent, fireEvent } from '@testing-library/react';
import { nextFrame } from './frames.js';

/** What a transfer carries: files, and text by format (`text/plain`, `text/html`, …). */
export interface TransferContents {
  files?: readonly File[];
  data?: Readonly<Record<string, string>>;
}

/**
 * A native data transfer carrying files and text, as a paste or a drop reads it. `getData('text')`
 * reads `text/plain`, as browsers do.
 */
export function dataTransfer({ files = [], data = {} }: TransferContents): DataTransfer {
  const transfer = {
    types: [...(files.length > 0 ? ['Files'] : []), ...Object.keys(data)],
    files: [...files],
    items: files.map((entry) => ({ kind: 'file', type: entry.type, getAsFile: () => entry })),
    dropEffect: 'none',
    effectAllowed: 'all',
    getData: (type: string) => data[type === 'text' ? 'text/plain' : type] ?? '',
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions -- jsdom has no DataTransfer; the stand-in holds every field the components read (types, files, items, getData)
  return transfer as unknown as DataTransfer;
}

/** A clipboard holding plain text, as a paste delivers it. */
export function pastedText(text: string): DataTransfer {
  return dataTransfer({ data: { 'text/plain': text } });
}

/** A data transfer that keeps what a drag writes, as a page's own drag and drop does. */
export function createDataTransfer() {
  const data = new Map<string, string>();
  const transfer = {
    items: {
      add: (value: string, type: string) => data.set(type, value),
      *[Symbol.iterator]() {
        for (const type of data.keys()) yield { kind: 'string', type };
      },
    },
    get types() {
      return [...data.keys()];
    },
    getData: (type: string) => data.get(type) ?? '',
    setData: (type: string, value: string) => data.set(type, value),
    clearData: () => data.clear(),
    /** How often the drag chose its own picture. */
    dragImages: 0,
    setDragImage: () => {
      transfer.dragImages += 1;
    },
    effectAllowed: 'all',
    dropEffect: 'none',
  };
  return transfer;
}

export type DragTransfer = ReturnType<typeof createDataTransfer>;

type DragType = 'dragStart' | 'dragEnter' | 'dragOver' | 'drop' | 'dragEnd';

/** Sends a drag event with the pointer position and data transfer jsdom's plain events lack. */
export function drag(
  type: DragType,
  target: Element,
  at: { transfer: DragTransfer; x?: number; y?: number },
): Event {
  const event = createEvent[type](target);
  Object.defineProperty(event, 'dataTransfer', { value: at.transfer });
  Object.defineProperty(event, 'clientX', { value: at.x ?? 0 });
  Object.defineProperty(event, 'clientY', { value: at.y ?? 10 });
  fireEvent(target, event);
  return event;
}

/** Starts dragging `source` and lets the drag begin; returns what it carries. */
export async function startDrag(source: Element): Promise<DragTransfer> {
  const transfer = createDataTransfer();
  drag('dragStart', source, { transfer });
  await nextFrame();
  return transfer;
}
