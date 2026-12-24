import { act, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../../test/element-size.js';
import { ListView, ListViewItem, type ListViewProps, ListViewSection } from './list-view.js';

interface Line {
  id: string;
  name: string;
}

const lines: Line[] = Array.from({ length: 500 }, (_, index) => ({
  id: `line-${String(index)}`,
  name: `Line ${String(index)}`,
}));
const shelves = Array.from({ length: 50 }, (_, index) => ({
  id: `shelf-${String(index)}`,
  lines: lines.slice(index * 10, index * 10 + 8),
}));

const drawLine = (line: Line) => <ListViewItem title={line.name} />;

function Lines(props: Partial<ListViewProps<Line>>) {
  return (
    <ListView aria-label="Lines" items={lines} {...props}>
      {drawLine}
    </ListView>
  );
}

/** How many rows the markup of a server render holds. */
const countRows = (markup: string) => markup.match(/ui-list-view-item"/g)?.length ?? 0;

describe('ListView on the server', () => {
  it('UIC-LIST-ROW-3.6 server-renders the first rows of a list that virtualizes', () => {
    // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
    const markup = renderToString(<Lines />);
    expect(countRows(markup)).toBe(20);
    expect(markup).toContain('Line 19<');
    expect(markup).not.toContain('data-virtualized');
    expect(countRows(renderToString(<Lines virtualized />))).toBe(20);
    expect(countRows(renderToString(<Lines virtualized={false} />))).toBe(500);
    expect(countRows(renderToString(<Lines items={lines.slice(0, 100)} />))).toBe(100);
  });

  it('UIC-LIST-ROW-3.6 server-renders whole sections until 20 rows are drawn', () => {
    // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
    const markup = renderToString(
      <ListView aria-label="Shelves" items={shelves} getSectionItems={(shelf) => shelf.lines}>
        {(shelf) => (
          <ListViewSection id={shelf.id} title={shelf.id} items={shelf.lines}>
            {drawLine}
          </ListViewSection>
        )}
      </ListView>,
    );
    expect(countRows(markup)).toBe(24);
  });

  it('UIC-LIST-ROW-3.6 hydrates the first rows, then virtualizes', async () => {
    stubElementSize(600, 200);
    // The height each drawn row measures.
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(48);
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Lines />);
    document.body.append(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const root = await act(() => hydrateRoot(container, <Lines />));
    expect(errors).not.toHaveBeenCalled();
    const list = await screen.findByRole('grid', { name: 'Lines' });
    expect(list).toHaveAttribute('data-virtualized', 'true');
    expect(screen.getByRole('row', { name: 'Line 0' })).toBeInTheDocument();
    act(() => root.unmount());
    container.remove();
  });
});
