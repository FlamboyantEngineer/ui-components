import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import {
  intersectionEntry,
  IntersectionObserverStub,
  resizeEntry,
  ResizeObserverStub,
} from '../../../test/observers.js';
import {
  createEngine,
  holdDestinations,
  pageSize,
  renderReady,
  renderViewer,
  stubLayout,
} from '../../../test/pdf-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { PdfOutlineNode } from './pdf-engine.js';

const outline: PdfOutlineNode[] = [
  { title: 'Seasonal Report', dest: [{ num: 0, gen: 0 }, { name: 'Fit' }], url: null, items: [] },
  {
    title: 'Varieties',
    dest: null,
    url: null,
    count: 2,
    items: [
      { title: 'Apple', dest: [{ num: 1, gen: 0 }, { name: 'Fit' }], url: null, items: [] },
      { title: 'Orchard guide', dest: null, url: 'https://example.com/', items: [] },
      { title: 'Script', dest: null, url: 'javascript:alert(1)', items: [] },
    ],
  },
  {
    title: 'Markets',
    dest: 'markets',
    url: null,
    items: [{ title: 'Prices', dest: null, url: null, items: [] }],
  },
];

/** Reports each element it observes as in view. */
class InViewObserver extends IntersectionObserverStub {
  override observe(target: Element): void {
    this.callback([intersectionEntry(target)], this);
  }
}

/** Reports each thumbnail it observes as in view, and no page of the document. */
class ThumbnailInViewObserver extends InViewObserver {
  override observe(target: Element): void {
    if (target.matches('.ui-pdf-viewer__thumbnail')) super.observe(target);
  }
}

/** Reports each element it observes as 96 pixels wide. */
class WideObserver extends ResizeObserverStub {
  override observe(target: Element): void {
    this.callback([resizeEntry(target, { width: 96 })], this);
  }
}

/** Reports every observed element in view and its content 96 pixels wide. */
function stubObservers() {
  const intersection = vi.fn(InViewObserver);
  vi.stubGlobal('IntersectionObserver', intersection);
  vi.stubGlobal('ResizeObserver', WideObserver);
  return intersection;
}

describe('PdfViewer sidebar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('UIC-PDF-VIEWER-10.1 shows and hides the sidebar beside the pages', async () => {
    const engine = createEngine();
    const view = renderViewer({ source: null }, engine);
    const toggle = screen.getByRole('button', { name: 'Sidebar' });
    expect(toggle).toBeDisabled();
    view.update({ source: '/files/Report.pdf' });
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(view.container.querySelector('.ui-pdf-viewer__sidebar')).toBeNull();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const sidebar = view.container.querySelector('.ui-pdf-viewer__sidebar');
    expect(sidebar?.parentElement).toHaveClass('ui-pdf-viewer__stage');
    expect(sidebar?.nextElementSibling).toHaveClass('ui-pdf-viewer__sidebar-resizer');
    expect(sidebar?.nextElementSibling?.nextElementSibling).toHaveClass('ui-pdf-viewer__scroller');
    const tabs = within(screen.getByRole('tablist', { name: 'Sidebar' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Pages', 'Outline']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(toggle);
    expect(view.container.querySelector('.ui-pdf-viewer__sidebar')).toBeNull();
  });

  it('UIC-PDF-VIEWER-10.4 resizes the sidebar by keyboard and retains its width when reopened', async () => {
    const user = userEvent.setup();
    await renderReady({ defaultSidebarOpen: true }, createEngine());
    const document = screen.getByRole('document');
    const separator = screen.getByRole('separator', { name: 'Sidebar' });
    const initial = Number(separator.getAttribute('aria-valuenow'));
    const sidebar = document.parentElement?.querySelector('.ui-pdf-viewer__sidebar');
    expect(sidebar).toHaveAttribute('id', separator.getAttribute('aria-controls'));
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    for (let step = 0; step < 20 && document.ownerDocument.activeElement !== separator; step += 1) {
      await user.tab();
    }
    expect(separator).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(Number(separator.getAttribute('aria-valuenow'))).toBeGreaterThan(initial);
    expect(screen.getByLabelText('Page')).toHaveValue('1');
    await user.keyboard('{Home}');
    expect(separator).toHaveAttribute('aria-valuenow', separator.getAttribute('aria-valuemin'));
    await user.keyboard('{End}');
    const remembered = separator.getAttribute('aria-valuenow');
    expect(remembered).toBe(separator.getAttribute('aria-valuemax'));
    await user.click(screen.getByRole('button', { name: 'Sidebar' }));
    expect(screen.queryByRole('separator', { name: 'Sidebar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sidebar' }));
    expect(screen.getByRole('separator', { name: 'Sidebar' })).toHaveAttribute(
      'aria-valuenow',
      remembered,
    );
    expect(screen.getByRole('document')).toBe(document);
  });

  it('UIC-PDF-VIEWER-10.2 lists the pages as thumbnails and goes to the one chosen', async () => {
    stubLayout();
    const intersection = stubObservers();
    const engine = createEngine();
    const { container } = await renderReady({ defaultZoom: 100, defaultSidebarOpen: true }, engine);
    const list = screen.getByRole('listbox', { name: 'Pages' });
    expect(list).toHaveClass('ui-pdf-viewer__thumbnails');
    const sidebarPanel = screen.getByRole('tabpanel', { name: 'Pages' });
    expect(
      intersection.mock.calls.filter(([, options]) => options?.root === sidebarPanel),
    ).toHaveLength(1);
    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.getAttribute('aria-label'))).toEqual([
      'Page 1',
      'Page 2',
      'Page 3',
    ]);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(requireDefined(options[1])).getByText('2')).toHaveClass(
      'ui-pdf-viewer__thumbnail-label',
    );

    const canvas = requireDefined(
      requireDefined(options[1]).querySelector<HTMLCanvasElement>('canvas'),
    );
    expect(canvas).toHaveClass('ui-pdf-viewer__thumbnail-canvas');
    expect(canvas.style.width).toBe('96px');
    expect(Number.parseFloat(canvas.style.height)).toBeCloseTo(
      (96 * pageSize.height) / pageSize.width,
    );
    expect(canvas.width).toBe(96);
    await waitFor(() =>
      expect(engine.render).toHaveBeenCalledWith(
        expect.objectContaining({
          canvas,
          viewport: expect.objectContaining({ scale: 96 / pageSize.width }),
        }),
      ),
    );
    expectHooksMatchSpec(container, 'PDF-VIEWER', {
      slots: ['sidebar', 'thumbnails', 'thumbnail', 'thumbnail-canvas', 'thumbnail-label'],
    });

    await userEvent.click(requireDefined(options[2]));
    expect(screen.getByRole('document').scrollTop).toBe(1600);
    expect(screen.getByLabelText('Page')).toHaveValue('3');
    expect(options[2]).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-PDF-VIEWER-10.2 draws only the thumbnails near the view of a long document', async () => {
    const user = userEvent.setup();
    stubLayout();
    stubElementSize(200, 600);
    // The height of a thumbnail with its label, which the list places it by.
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(170);
    vi.stubGlobal('IntersectionObserver', ThumbnailInViewObserver);
    vi.stubGlobal('ResizeObserver', WideObserver);
    const engine = createEngine({
      lines: Array.from({ length: 250 }, (_, page) => [`Row ${page}`]),
    });
    renderViewer({ defaultZoom: 100, defaultSidebarOpen: true }, engine);
    const list = await screen.findByRole('listbox', { name: 'Pages' });
    expect(list).toHaveAttribute('data-virtualized', 'true');
    const shown = () => within(list).getAllByRole('option');
    expect(shown().length).toBeLessThan(20);
    const first = within(list).getByRole('option', { name: 'Page 1' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    await user.click(first);
    await user.keyboard('{End}');
    const last = await within(list).findByRole('option', { name: 'Page 250' });
    expect(last).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(last).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Page')).toHaveValue('250');
    expect(shown().length).toBeLessThan(20);
    await user.keyboard('{ArrowUp}');
    expect(within(list).getByRole('option', { name: 'Page 249' })).toHaveFocus();
    // The last thumbnail left the list with the focus, so the engine may let its page go.
    expect(within(list).queryByRole('option', { name: 'Page 250' })).not.toBeInTheDocument();
    const page = await engine.pdf.getPage(250);
    expect(page.cleanup).toHaveBeenCalled();
  });

  it('UIC-PDF-VIEWER-10.3 opens on the outline and follows its entries', async () => {
    stubLayout();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const engine = createEngine({
      outline,
      destinations: { markets: [{ num: 2, gen: 0 }, { name: 'Fit' }] },
    });
    const { container } = await renderReady({ defaultZoom: 100, defaultSidebarOpen: true }, engine);
    const tree = screen.getByRole('treegrid', { name: 'Outline' });
    expect(tree).toHaveClass('ui-tree', 'ui-pdf-viewer__outline');
    expect(
      within(tree)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual(['Seasonal Report', 'Varieties', 'Apple', 'Orchard guide', 'Script', 'Markets']);
    expectHooksMatchSpec(container, 'PDF-VIEWER', { slots: ['outline'] });

    const scroller = screen.getByRole('document');
    await userEvent.click(within(tree).getByRole('row', { name: 'Markets' }));
    await waitFor(() => expect(scroller.scrollTop).toBe(1600));
    await userEvent.click(within(tree).getByRole('row', { name: 'Apple' }));
    await waitFor(() => expect(scroller.scrollTop).toBe(800));
    await userEvent.click(within(tree).getByRole('row', { name: 'Orchard guide' }));
    expect(open).toHaveBeenCalledWith('https://example.com/', '_blank', 'noopener,noreferrer');
    await userEvent.click(within(tree).getByRole('row', { name: 'Script' }));
    expect(open).toHaveBeenCalledOnce();
    await userEvent.click(within(tree).getByRole('row', { name: 'Varieties' }));
    expect(scroller.scrollTop).toBe(800);
  });

  it('UIC-PDF-VIEWER-10.3 follows the latest outline entry when an earlier lookup finishes last', async () => {
    stubLayout();
    const engine = createEngine({ outline });
    const lookups = holdDestinations(engine);
    await renderReady({ defaultZoom: 100, defaultSidebarOpen: true }, engine);
    const tree = screen.getByRole('treegrid', { name: 'Outline' });
    const scroller = screen.getByRole('document');

    await userEvent.click(within(tree).getByRole('row', { name: 'Markets' }));
    await userEvent.click(within(tree).getByRole('row', { name: 'Apple' }));
    await waitFor(() => expect(scroller.scrollTop).toBe(800));
    await lookups.settle('markets', [{ num: 2, gen: 0 }, { name: 'Fit' }]);
    expect(scroller.scrollTop).toBe(800);
  });
});
