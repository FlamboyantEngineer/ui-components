import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { Tree } from './tree.js';

interface Place {
  id: string;
  name: string;
  children?: Place[];
}

const places: Place[] = [
  {
    id: 'north',
    name: 'North',
    children: [
      { id: 'harbor', name: 'Harbor' },
      { id: 'mill', name: 'Mill' },
    ],
  },
  { id: 'south', name: 'South' },
];

function Places() {
  return (
    <Tree
      aria-label="Places"
      items={places}
      getTextValue={(item) => item.name}
      currentKey="harbor"
      defaultExpandedKeys={['north']}
      selectionMode="multiple"
      checkboxSelection
      selectionPropagation
      defaultSelectedKeys={['harbor']}
    />
  );
}

describe('Tree on the server', () => {
  it('UIC-TREE-4.7 renders rows with a current row and a mixed branch to a string, and hydrates without a mismatch', async () => {
    // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
    const markup = renderToString(<Places />);
    expect(markup).toContain('Harbor');
    expect(markup).toContain('aria-current');
    expect(markup).toContain('data-indeterminate');

    const container = document.createElement('div');
    container.innerHTML = markup;
    document.body.append(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const root = await act(() => hydrateRoot(container, <Places />));
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    const current = htmlElement(container.querySelector('[aria-current]'));
    expect(current).toHaveTextContent(/Harbor/);
    act(() => root.unmount());
    container.remove();
  });

  it(
    'UIC-TREE-4.5 server-renders the first rows of a tree that virtualizes, then virtualizes after hydrating',
    { timeout: 15_000 },
    async () => {
      const many: Place[] = Array.from({ length: 300 }, (_, index) => ({
        id: `place-${String(index)}`,
        name: `Place ${String(index)}`,
      }));
      const Many = () => (
        <Tree
          aria-label="Many"
          items={many}
          getTextValue={(item) => item.name}
          serverRowCount={5}
          // Rows measured in a test DOM measure nothing.
          rowHeight={28}
        />
      );
      // eslint-disable-next-line testing-library/render-result-naming-convention -- renderToString returns an HTML string, not a render result
      const markup = renderToString(<Many />);
      expect(markup).toContain('Place 4');
      expect(markup).not.toContain('Place 5<');
      expect(markup).not.toContain('data-virtualized');

      const container = document.createElement('div');
      container.innerHTML = markup;
      document.body.append(container);
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const root = await act(() => hydrateRoot(container, <Many />));
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
      expect(container.querySelector('[role="treegrid"]')).toHaveAttribute(
        'data-virtualized',
        'true',
      );
      act(() => root.unmount());
      container.remove();
    },
  );
});
