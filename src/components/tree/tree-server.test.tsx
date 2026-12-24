import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { hydrateServerHtml } from '../../../test/hydrate.js';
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
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { host: container, serverHtml } = await hydrateServerHtml(<Places />);
    expect(serverHtml).toContain('Harbor');
    expect(serverHtml).toContain('aria-current');
    expect(serverHtml).toContain('data-indeterminate');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    const current = htmlElement(container.querySelector('[aria-current]'));
    expect(current).toHaveTextContent(/Harbor/);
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
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { host: container, serverHtml } = await hydrateServerHtml(<Many />);
      expect(serverHtml).toContain('Place 4');
      expect(serverHtml).not.toContain('Place 5<');
      expect(serverHtml).not.toContain('data-virtualized');
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
      expect(container.querySelector('[role="treegrid"]')).toHaveAttribute(
        'data-virtualized',
        'true',
      );
    },
  );
});
