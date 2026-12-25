import { fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queueFrames } from '../../../test/frames.js';
import { pageSize, pointsToPixels, renderReady } from '../../../test/pdf-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';

/** Pages sit 800 pixels apart after a 12 pixel inset, under a scroller at the top of the window. */
function stubPageBoxes() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const scroller = this.closest<HTMLElement>('.ui-pdf-viewer__scroller');
    if (this.classList.contains('ui-pdf-viewer__scroller'))
      return DOMRect.fromRect({ width: 600, height: 600 });
    if (!this.classList.contains('ui-pdf-viewer__page') || !this.parentElement || !scroller)
      return DOMRect.fromRect();
    const index = [...this.parentElement.children].indexOf(this);
    const height = pageSize.height * pointsToPixels;
    return DOMRect.fromRect({ y: 12 + index * 800 - scroller.scrollTop, width: 560, height });
  });
}

describe('PdfViewer visible position', () => {
  let frames: ReturnType<typeof queueFrames>;

  beforeEach(() => {
    stubPageBoxes();
    frames = queueFrames();
  });

  it('UIC-PDF-VIEWER-11.4 reports the page and offset at the top edge as the reader scrolls', async () => {
    const onVisiblePositionChange = vi.fn();
    const { container } = await renderReady({ defaultZoom: 100, onVisiblePositionChange });
    frames.run();
    expect(onVisiblePositionChange).toHaveBeenLastCalledWith({ pageIndex: 0, top: 0 });

    const scroller = requireDefined(
      container.querySelector<HTMLElement>('.ui-pdf-viewer__scroller'),
    );
    scroller.scrollTop = 1000;
    fireEvent.scroll(scroller);
    fireEvent.scroll(scroller);
    frames.run();
    expect(onVisiblePositionChange).toHaveBeenLastCalledWith({
      pageIndex: 1,
      top: Math.round((188 / pointsToPixels) * 100) / 100,
    });
    const calls = onVisiblePositionChange.mock.calls.length;

    fireEvent.scroll(scroller);
    frames.run();
    expect(onVisiblePositionChange).toHaveBeenCalledTimes(calls);

    // Between two pages, the edge belongs to the next one, at its top.
    scroller.scrollTop = 808;
    fireEvent.scroll(scroller);
    frames.run();
    expect(onVisiblePositionChange).toHaveBeenLastCalledWith({ pageIndex: 1, top: 0 });
  });

  it('UIC-PDF-VIEWER-11.4 reports a new document even where the last one stood', async () => {
    const onVisiblePositionChange = vi.fn();
    const { update } = await renderReady({ onVisiblePositionChange });
    frames.run();
    expect(onVisiblePositionChange).toHaveBeenCalledTimes(1);

    update({ onVisiblePositionChange, source: '/files/Other.pdf' });
    await waitFor(() => {
      frames.run();
      expect(onVisiblePositionChange).toHaveBeenCalledTimes(2);
    });
    expect(onVisiblePositionChange).toHaveBeenLastCalledWith({ pageIndex: 0, top: 0 });
  });
});
