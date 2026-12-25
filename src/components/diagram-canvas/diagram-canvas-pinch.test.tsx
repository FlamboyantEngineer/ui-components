import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { EditableDiagram } from '../../../test/diagram-fixtures.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { DiagramViewport } from './diagram-canvas.js';

const at = (clientX: number, clientY: number) => ({ clientX, clientY });

function renderDiagram() {
  const onViewportChange = vi.fn<(view: DiagramViewport) => void>();
  const onNodesChange = vi.fn();
  const { container } = render(
    <EditableDiagram onViewportChange={onViewportChange} onNodesChange={onNodesChange} />,
  );
  const viewport = requireDefined(
    container.querySelector<HTMLElement>('.ui-diagram-canvas__viewport'),
  );
  return { viewport, onViewportChange, onNodesChange };
}

it('UIC-DIAGRAM-CANVAS-3.2 zooms and pans with two fingers, and with one left does nothing', async () => {
  const user = userEvent.setup();
  const { viewport: target, onViewportChange } = renderDiagram();
  const fingers: number[] = [];
  target.addEventListener('pointerdown', (event) => fingers.push(event.pointerId));
  await user.pointer([
    { keys: '[TouchA>]', target, coords: at(100, 100) },
    { keys: '[TouchB>]', target, coords: at(200, 100) },
    { pointerName: 'TouchB', target, coords: at(300, 100) },
  ]);
  // Twice as far apart, around the point between them, which moved 50 pixels on.
  expect(onViewportChange).toHaveBeenLastCalledWith({ x: -100, y: -100, zoom: 200 });
  onViewportChange.mockClear();
  // user-event sends no release for a finger lifted while another is down.
  fireEvent(target, new PointerEvent('pointerup', { bubbles: true, pointerId: fingers[1] }));
  await user.pointer({ pointerName: 'TouchA', target, coords: at(160, 160) });
  expect(onViewportChange).not.toHaveBeenCalled();
});

it('UIC-DIAGRAM-CANVAS-3.2 puts a dragged node back as a second finger lands', async () => {
  const user = userEvent.setup();
  const { viewport, onViewportChange, onNodesChange } = renderDiagram();
  const pump = screen.getByRole('group', { name: 'Pump' });
  await user.pointer([
    { keys: '[TouchA>]', target: pump, coords: at(20, 20) },
    { pointerName: 'TouchA', target: pump, coords: at(80, 20) },
  ]);
  expect(pump).toHaveAttribute('data-moving', 'true');
  await user.pointer({ keys: '[TouchB>]', target: viewport, coords: at(180, 20) });
  expect(pump).not.toHaveAttribute('data-moving');
  await user.pointer([
    { pointerName: 'TouchB', target: viewport, coords: at(130, 20) },
    { keys: '[/TouchA][/TouchB]' },
  ]);
  expect(onViewportChange.mock.lastCall?.[0].zoom).toBe(50);
  expect(onNodesChange).not.toHaveBeenCalled();
});
