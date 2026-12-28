// Shared fixtures for the PDF viewer's unit tests: a stand-in engine with three pages of text.
import { act, render, waitFor } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { fileAttachmentAnnotationType } from '../src/components/pdf-viewer/pdf-attachments.js';
import {
  isTextItem,
  type PdfAnnotationLayerParams,
  type PdfDocumentParams,
  type PdfEngine,
  type PdfOutlineNode,
  type PdfRenderParams,
  type PdfTextContent,
  type PdfTextLayer,
  type PdfTextLayerOptions,
  type PdfTouchManagerOptions,
} from '../src/components/pdf-viewer/pdf-engine.js';
import { PdfViewer, type PdfViewerProps } from '../src/components/pdf-viewer/pdf-viewer.js';
import { requireDefined } from '../src/utils/require-defined.js';
import { htmlElement } from './elements.js';

export const sampleLines = [
  ['Seasonal Report', 'The apple harvest began', 'and the pear harvest followed.'],
  ['Varieties', 'Pear: a short harvest window.'],
  ['Markets', 'Next year the harvest grows.'],
];

/** CSS pixels per point at 100%. */
export const pointsToPixels = 96 / 72;

/** Each sample page is 420 by 595 points. */
export const pageSize = { width: 420, height: 595 };

export function createTextContent(lines: readonly string[]): PdfTextContent {
  return { items: lines.map((str) => ({ str, hasEOL: true })) };
}

/** A text layer that lays one span per text run into its container when rendered. */
class FakeTextLayer implements PdfTextLayer {
  readonly textDivs: HTMLElement[];
  readonly textContentItemsStr: string[];
  readonly cancel = vi.fn();
  readonly #container: HTMLElement;

  constructor({ textContentSource, container }: PdfTextLayerOptions) {
    this.textContentItemsStr = textContentSource.items.filter(isTextItem).map((item) => item.str);
    this.textDivs = this.textContentItemsStr.map((text) => {
      const run = document.createElement('span');
      run.setAttribute('role', 'presentation');
      run.textContent = text;
      return run;
    });
    this.#container = container;
  }

  render = async () => {
    this.#container.append(...this.textDivs);
  };
}

/** A link annotation as the engine reports it: to the web, to a destination or a named action. */
export interface TestLink {
  rect: [number, number, number, number];
  url?: string;
  dest?: string | unknown[];
  action?: string;
}

export interface TestEngineOptions {
  lines?: string[][];
  failure?: Error;
  /** The password the document asks for before it opens. */
  password?: string;
  /** Link annotations by page index. */
  links?: Record<number, TestLink[]>;
  outline?: PdfOutlineNode[] | null;
  /** Named destinations; explicit ones point at pages as `{ num: pageIndex, gen: 0 }`. */
  destinations?: Record<string, unknown[]>;
  /** The files the catalog lists, by id, with their bytes. */
  attachments?: Record<string, TestAttachment>;
  /** Files pinned to pages as file attachment annotations. */
  pins?: TestPin[];
}

/** A file the document carries, with its bytes. */
export interface TestAttachment {
  filename: string;
  description?: string;
  content: Uint8Array;
}

/** A file pinned to a page: the engine's id for it and where the pin sits. */
export interface TestPin extends TestAttachment {
  fileId: string;
  pageIndex: number;
  rect: [number, number, number, number];
}

const passwordResponses = { NEED_PASSWORD: 1, INCORRECT_PASSWORD: 2 };

function createPage(pageLines: readonly string[], links: readonly TestLink[]) {
  return {
    rotate: 0,
    view: [0, 0, pageSize.width, pageSize.height],
    getViewport: ({ scale, rotation = 0 }: { scale: number; rotation?: number }) => {
      const isQuarterTurn = rotation % 180 !== 0;
      const { width, height } = pageSize;
      return {
        width: (isQuarterTurn ? height : width) * scale,
        height: (isQuarterTurn ? width : height) * scale,
        scale,
      };
    },
    getTextContent: vi.fn(async () => createTextContent(pageLines)),
    cleanup: vi.fn(() => true),
    getAnnotations: vi.fn(async () => [
      ...links.map((link) => ({ subtype: 'Link', ...link })),
      { subtype: 'Text', rect: [0, 0, 20, 20] },
    ]),
  };
}

/** Draws each annotation as the engine draws a link: an anchor wired to the viewer's link service. */
function renderLinks({ annotations, div, linkService }: PdfAnnotationLayerParams) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the annotations are the ones this fake's getAnnotations returned, all TestLinks
  for (const annotation of annotations as TestLink[]) {
    const section = document.createElement('section');
    const link = document.createElement('a');
    if (annotation.url) linkService.addLinkAttributes(link, annotation.url);
    if (annotation.dest) {
      link.href = linkService.getDestinationHash(annotation.dest);
      link.onclick = () => {
        linkService.goToDestination(annotation.dest);
        return false;
      };
    }
    if (annotation.action) {
      link.href = linkService.getAnchorUrl('');
      link.onclick = () => {
        linkService.executeNamedAction(annotation.action ?? '');
        return false;
      };
    }
    link.textContent = annotation.url ?? String(annotation.dest ?? annotation.action);
    section.append(link);
    div.append(section);
  }
  return Promise.resolve();
}

/** A loading task that asks for `password` until it is given, or opens at once. */
/** A fake engine loading task: the document's promise, and the password callback the viewer sets. */
interface FakeLoadingTask<T> {
  promise: Promise<T>;
  destroy: () => Promise<undefined>;
  onPassword: unknown;
}

function createLoadingTask<T>(open: () => Promise<T>, password: string | undefined) {
  const task: FakeLoadingTask<T> = {
    promise: new Promise<T>((resolve, reject) => {
      if (password === undefined) {
        open().then(resolve, reject);
        return;
      }
      const ask = (reason: number) => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the viewer sets onPassword to this callback before the fake asks (a timer later)
        const onPassword = task.onPassword as (
          update: (value: string) => void,
          why: number,
        ) => void;
        onPassword((value) => {
          if (value === password) open().then(resolve, reject);
          else setTimeout(() => ask(passwordResponses.INCORRECT_PASSWORD));
        }, reason);
      };
      setTimeout(() => ask(passwordResponses.NEED_PASSWORD));
    }),
    destroy: vi.fn(async () => undefined),
    onPassword: null,
  };
  return task;
}

/** The options the fake touch manager was last constructed with. */
interface TouchRecord {
  options: PdfTouchManagerOptions | null;
}

export function createEngine({
  lines = sampleLines,
  failure,
  password,
  links = {},
  outline = null,
  destinations = {},
  attachments,
  pins = [],
}: TestEngineOptions = {}) {
  let isDestroyed = false;
  // Drawing from a destroyed document throws at once, as the real engine does.
  const render = vi.fn((_params: PdfRenderParams) => {
    if (isDestroyed) throw new TypeError('The document is destroyed');
    return { promise: Promise.resolve(), cancel: vi.fn() };
  });
  const pages = lines.map((pageLines, index) => ({
    ...createPage(pageLines, links[index] ?? []),
    render,
  }));
  const getData = vi.fn(async () => new Uint8Array([37, 80, 68, 70]));
  const pdf = {
    numPages: pages.length,
    getPage: async (pageNumber: number) => requireDefined(pages[pageNumber - 1]),
    getOutline: vi.fn(async () => outline),
    getDestination: vi.fn(async (name: string) => destinations[name] ?? null),
    getPageIndex: vi.fn(async (ref: { num: number }) => ref.num),
    getData,
    getAttachments: vi.fn(async () =>
      attachments
        ? new Map(
            Object.entries(attachments).map(([id, { filename, description = '' }]) => [
              id,
              { filename, description },
            ]),
          )
        : null,
    ),
    getAttachmentContent: vi.fn(
      async (id: string) =>
        attachments?.[id]?.content ?? pins.find((pin) => pin.fileId === id)?.content ?? null,
    ),
    getAnnotationsByType: vi.fn(async (types: Set<number>) =>
      pins
        .filter(() => types.has(fileAttachmentAnnotationType))
        .map(({ fileId, filename, description = '', pageIndex, rect }) => ({
          annotationType: fileAttachmentAnnotationType,
          fileId,
          file: { filename, description },
          pageIndex,
          rect,
        })),
    ),
  };
  const destroy = vi.fn(async () => {
    isDestroyed = true;
    return undefined;
  });
  const getDocument = vi.fn((_params: PdfDocumentParams) => {
    isDestroyed = false;
    const task = createLoadingTask(
      () => (failure ? Promise.reject(failure) : Promise.resolve(pdf)),
      password,
    );
    task.destroy = destroy;
    return task;
  });
  const TextLayer = vi.fn(FakeTextLayer);
  const AnnotationLayer = vi.fn(
    class {
      render = renderLinks;
      destroy = vi.fn();
    },
  );
  const touch: TouchRecord = { options: null };
  const touchManagers: Array<{ destroy: () => void }> = [];
  const TouchManager = vi.fn(
    class {
      destroy = vi.fn();
      constructor(options: PdfTouchManagerOptions) {
        touch.options = options;
        touchManagers.push(this);
      }
    },
  );
  const engine: PdfEngine = {
    getDocument,
    GlobalWorkerOptions: { workerSrc: '' },
    TextLayer,
    AnnotationLayer,
    TouchManager,
    AnnotationMode: { DISABLE: 0, ENABLE: 1 },
    PasswordResponses: passwordResponses,
  };
  return {
    engine,
    render,
    getDocument,
    destroy,
    TextLayer,
    AnnotationLayer,
    touch,
    touchManagers,
    pdf,
    loadEngine: vi.fn(async () => engine),
  };
}

export type TestEngine = ReturnType<typeof createEngine>;

/**
 * Holds every named destination lookup of the engine until the test settles it, so lookups can
 * finish in any order.
 */
export function holdDestinations(engine: TestEngine) {
  const lookups = new Map<string, (destination: unknown[] | null) => void>();
  engine.pdf.getDestination.mockImplementation(
    (name: string) =>
      new Promise<unknown[] | null>((resolve) => {
        lookups.set(name, resolve);
      }),
  );
  return {
    /** Finishes the pending lookup of `name` with `destination`. */
    async settle(name: string, destination: unknown[] | null) {
      await waitFor(() => expect(lookups.has(name)).toBe(true));
      await act(async () => {
        requireDefined(lookups.get(name))(destination);
        await Promise.resolve();
      });
    },
  };
}

export function renderViewer(props: Partial<PdfViewerProps> = {}, engine = createEngine()) {
  const viewer = (next: Partial<PdfViewerProps>) => (
    <PdfViewer
      aria-label="Report"
      source="/files/Report.pdf"
      loadEngine={engine.loadEngine}
      {...next}
    />
  );
  const view = render(viewer(props));
  return {
    ...view,
    engine,
    root: htmlElement(view.container.firstElementChild),
    /** Renders the viewer again with these props instead. */
    update: (next: Partial<PdfViewerProps>) => view.rerender(viewer(next)),
  };
}

/** Renders the viewer and waits until every page's text layer is built. */
export async function renderReady(props: Partial<PdfViewerProps> = {}, engine = createEngine()) {
  const view = renderViewer(props, engine);
  await waitFor(() =>
    expect(view.container.querySelectorAll('span[role="presentation"]')).toHaveLength(7),
  );
  return view;
}

const isScroller = (element: HTMLElement) => element.classList.contains('ui-pdf-viewer__scroller');

/**
 * Lays the viewer out as a browser would: the scroller shows 600 by 600 pixels and the pages sit
 * 800 pixels apart in the page column after a 12 pixel inset. jsdom lays nothing out.
 */
export function stubLayout(): void {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return isScroller(this) ? 600 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return isScroller(this) ? 600 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (!this.classList.contains('ui-pdf-viewer__page') || !this.parentElement) return 0;
    return 12 + [...this.parentElement.children].indexOf(this) * 800;
  });
}

type ObserverCallback = (entries: Array<Partial<IntersectionObserverEntry>>) => void;

/** Replaces `IntersectionObserver`, so a test decides which pages are near the view. */
export function stubIntersectionObserver() {
  const observers: ObserverCallback[] = [];
  const observed: Element[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(
      class {
        observe = (element: Element) => observed.push(element);
        unobserve = vi.fn();
        disconnect = vi.fn();
        constructor(callback: ObserverCallback) {
          observers.push(callback);
        }
      },
    ),
  );
  return {
    observed,
    /** Reports pages as near the view or not. */
    report(pageIndexes: readonly number[], isIntersecting: boolean) {
      const entries = pageIndexes.map((index) => ({
        target: requireDefined(observed[index]),
        isIntersecting,
      }));
      observers[0]?.(entries);
    },
  };
}

export const searchStatus = () => document.querySelector('.ui-pdf-viewer .ui-find-bar__status');
