import type { CanvasViewport } from '../../utils/canvas-viewport.js';
import { toLocalPoint } from '../../utils/element-scale.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import { type DiagramNode, resolveNodeRect } from './diagram-model.js';

/**
 * How much of the viewport element's foot the minimap takes when it would lie over a node of a
 * fitted view, in the element's own pixels; 0 while no node would lie under it.
 */
export function measureMinimapFoot(
  element: HTMLElement | null,
  nodes: readonly DiagramNode[],
  fitted: CanvasViewport,
): number {
  const box = element?.querySelector(`.${hooks.slotClass('minimap')}`)?.getBoundingClientRect();
  if (!element || !box || box.width === 0 || box.height === 0) return 0;
  const start = toLocalPoint(element, { x: box.left, y: box.top });
  const end = toLocalPoint(element, { x: box.right, y: box.bottom });
  const factor = fitted.zoom / 100;
  const isCovered = nodes.some((node) => {
    const rect = resolveNodeRect(node);
    const left = fitted.x + rect.x * factor;
    const top = fitted.y + rect.y * factor;
    return (
      left < end.x &&
      left + rect.width * factor > start.x &&
      top < end.y &&
      top + rect.height * factor > start.y
    );
  });
  return isCovered ? element.clientHeight - start.y : 0;
}
