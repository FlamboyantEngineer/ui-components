import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autoUpdateOverlay } from './overlay-auto-update.js';
import { requireDefined } from './require-defined.js';

let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;

function runFrame() {
  const pending = [...frames.values()];
  frames = new Map();
  for (const callback of pending) callback(0);
}

class FakeResizeObserver implements ResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly elements: Element[] = [];
  disconnected = false;
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.elements.push(element);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
}

function setup() {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  const overlay = document.createElement('div');
  document.body.append(overlay);
  const scroller = document.createElement('div');
  document.body.append(scroller);
  const update = vi.fn();
  return { anchor, overlay, scroller, update };
}

beforeEach(() => {
  frames = new Map();
  FakeResizeObserver.instances = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** Tells the first resize observer about each element it watches, as a browser does. */
function reportResize() {
  const observer = requireDefined(FakeResizeObserver.instances[0]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the code under test reads only an entry's target
  const entries = observer.elements.map((target) => ({ target }) as ResizeObserverEntry);
  observer.callback(entries, observer);
}

/** Gives `element` a box of `width` by `height`, as layout would. */
function sizeElement(element: Element, width: number, height: number) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, height));
}

describe('autoUpdateOverlay', () => {
  it('UIC-OVERLAY-POSITION-3.5 solves at once, then once per frame after scrolls and resizes', () => {
    const { anchor, overlay, scroller, update } = setup();
    const stop = autoUpdateOverlay({ anchor, overlay, update });
    expect(update).toHaveBeenCalledTimes(1);
    expect(FakeResizeObserver.instances[0]?.elements).toEqual([anchor, overlay]);

    scroller.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    reportResize();
    expect(update).toHaveBeenCalledTimes(1);
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);

    scroller.dispatchEvent(new Event('scroll'));
    stop();
    runFrame();
    window.dispatchEvent(new Event('resize'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    expect(FakeResizeObserver.instances[0]?.disconnected).toBe(true);
  });

  it('UIC-OVERLAY-POSITION-3.5 ignores the first resize report of an element whose size held', () => {
    const { anchor, overlay, update } = setup();
    sizeElement(anchor, 100, 20);
    sizeElement(overlay, 50, 50);
    const stop = autoUpdateOverlay({ anchor, overlay, update });
    reportResize();
    runFrame();
    expect(update).toHaveBeenCalledTimes(1);
    reportResize();
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
  });

  it('UIC-OVERLAY-POSITION-3.5 follows an element that changed size before its first report', () => {
    const { anchor, update } = setup();
    sizeElement(anchor, 100, 20);
    const stop = autoUpdateOverlay({ anchor, update });
    sizeElement(anchor, 300, 20);
    reportResize();
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
  });

  it('UIC-OVERLAY-POSITION-3.5 hears a scroller inside a shadow root around the anchor', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const scroller = document.createElement('div');
    shadow.append(scroller);
    const anchor = document.createElement('button');
    scroller.append(anchor);
    const update = vi.fn();
    const stop = autoUpdateOverlay({ anchor, update });
    expect(update).toHaveBeenCalledTimes(1);
    scroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
    scroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('UIC-OVERLAY-POSITION-3.5 follows scrolling in the shadow tree whose slot holds the anchor', () => {
    const host = document.createElement('div');
    const scroller = document.createElement('div');
    scroller.append(document.createElement('slot'));
    host.attachShadow({ mode: 'open' }).append(scroller);
    const slotted = document.createElement('div');
    const innerScroller = document.createElement('div');
    const anchor = document.createElement('button');
    innerScroller.append(anchor);
    slotted.attachShadow({ mode: 'open' }).append(innerScroller);
    host.append(slotted);
    document.body.append(host);
    const update = vi.fn();
    const stop = autoUpdateOverlay({ anchor, update });
    scroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    innerScroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(3);
    stop();
    scroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(update).toHaveBeenCalledTimes(3);
    host.remove();
  });

  it('UIC-OVERLAY-POSITION-3.5 follows an anchor that moves on its own with everyFrame', () => {
    const { anchor, overlay, update } = setup();
    let top = 10;
    anchor.getBoundingClientRect = () => DOMRect.fromRect({ x: 5, y: top, width: 40, height: 20 });
    const stop = autoUpdateOverlay({ anchor, overlay, update, everyFrame: true });
    expect(update).toHaveBeenCalledTimes(1);
    runFrame();
    expect(update).toHaveBeenCalledTimes(1);
    top = 30;
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
    top = 50;
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    expect(frames.size).toBe(0);
  });

  it('UIC-OVERLAY-POSITION-3.5 combines moving anchors, scrolling and resizing in one frame', () => {
    const { anchor, overlay, scroller, update } = setup();
    let top = 10;
    anchor.getBoundingClientRect = () => DOMRect.fromRect({ y: top, width: 40, height: 20 });
    const stop = autoUpdateOverlay({ anchor, overlay, update, everyFrame: true });
    top = 30;
    scroller.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    reportResize();
    expect(frames.size).toBe(1);
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    expect(frames.size).toBe(1);
    runFrame();
    expect(update).toHaveBeenCalledTimes(2);
    stop();
  });

  it('UIC-OVERLAY-POSITION-3.5 stops permanently when its own update releases the observation', () => {
    const { anchor, overlay, scroller } = setup();
    let calls = 0;
    const stop = autoUpdateOverlay({
      anchor,
      overlay,
      everyFrame: true,
      update: () => {
        calls += 1;
        if (calls > 1) stop();
      },
    });
    scroller.dispatchEvent(new Event('scroll'));
    runFrame();
    expect(calls).toBe(2);
    expect(frames.size).toBe(0);
    reportResize();
    runFrame();
    expect(calls).toBe(2);
    expect(frames.size).toBe(0);
  });
});
