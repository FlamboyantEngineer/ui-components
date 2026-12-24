import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { stubViewportSize } from '../../../test/diagram-fixtures.js';
import { countCommits, expectNotDrawn } from '../../../test/render-counts.js';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import {
  DiagramCanvas,
  type DiagramEdge,
  type DiagramNode,
  type DiagramViewport,
} from './diagram-canvas.js';

/** `count` nodes in a row, each joined to the next. */
function makeDiagram(count: number) {
  const nodes: DiagramNode[] = Array.from({ length: count }, (_, index) => ({
    id: `n${index}`,
    x: (index % 20) * 160,
    y: Math.floor(index / 20) * 100,
    label: `Node ${index}`,
  }));
  const edges: DiagramEdge[] = nodes.slice(1).map((node, index) => ({
    id: `e${index}`,
    source: `n${index}`,
    target: node.id,
  }));
  return { nodes, edges };
}

const diagram = makeDiagram(100);
const selection: ReadonlySet<Key> = new Set(['n3']);

function Host({ isControlled }: { isControlled: boolean }) {
  const [viewport, setViewport] = useState<DiagramViewport>({ x: 0, y: 0, zoom: 100 });
  const [selectedKeys, setSelectedKeys] = useState<Iterable<Key>>(selection);
  return (
    <DiagramCanvas
      aria-label="Plant"
      nodes={diagram.nodes}
      edges={diagram.edges}
      viewport={viewport}
      onViewportChange={setViewport}
      selectionMode="multiple"
      {...(isControlled
        ? { selectedKeys, onSelectionChange: (keys) => setSelectedKeys(keys === 'all' ? [] : keys) }
        : {})}
    />
  );
}

describe('DiagramCanvas render cost', () => {
  it.each([false, true])(
    'UIC-DIAGRAM-CANVAS-3.1 pans without drawing the nodes, edges or minimap again (controlled selection: %s)',
    async (isControlled) => {
      // The minimap is drawn once the canvas has a size.
      stubViewportSize(800, 600);
      const { container } = render(<Host isControlled={isControlled} />);
      const viewport = requireDefined(
        container.querySelector<HTMLElement>('.ui-diagram-canvas__viewport'),
      );
      expect(container.querySelector('.ui-diagram-canvas__minimap')).toBeInTheDocument();
      const counts = await countCommits(() => {
        fireEvent.wheel(viewport, { deltaX: 5, deltaY: 20 });
        fireEvent.wheel(viewport, { deltaX: 5, deltaY: 20 });
      });
      expect(counts.commits).toBeGreaterThan(0);
      // A controlled selection drew every layer again on each step before.
      expectNotDrawn(counts, 'DiagramEdgesLayer', 'DiagramNodesLayer', 'DiagramMinimapNodes');
      const selected = screen.getByRole('group', { name: 'Node 3' }).hasAttribute('data-selected');
      expect(selected).toBe(isControlled);
    },
  );

  it('UIC-DIAGRAM-CANVAS-1.2 draws again only the edges a node selection or a moved node touch', async () => {
    const large = makeDiagram(2000);
    const view = (nodes: readonly DiagramNode[]) => (
      <DiagramCanvas
        aria-label="Plant"
        nodes={nodes}
        edges={large.edges}
        selectionMode="multiple"
      />
    );
    const { rerender } = render(view(large.nodes));
    const user = userEvent.setup();
    const selecting = await countCommits(() =>
      user.click(screen.getByRole('group', { name: 'Node 5' })),
    );
    expect(screen.getByRole('group', { name: 'Node 5' })).toHaveAttribute('data-selected');
    expectNotDrawn(selecting, 'DiagramEdgeShape');
    const moved = large.nodes.map((node) =>
      node.id === 'n5' ? { ...node, y: node.y + 40 } : node,
    );
    const moving = await countCommits(() => rerender(view(moved)));
    // The two edges joined to the node; every edge drew again before.
    expect(moving.drawn.DiagramEdgeShape).toBe(2);
    // Mounting 2,000 nodes takes about 2 s here and over 5 s on a CI runner; the counts are what is held.
  }, 30_000);
});
