'use client';

import { memo, type PointerEvent, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { requireDefined } from '../../utils/require-defined.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import { type DiagramNode, findDiagramBounds, resolveNodeRect } from './diagram-model.js';
import type { DiagramPoint, DiagramRect } from './edge-route.js';
import type { DiagramController } from './use-diagram-controller.js';

interface DiagramMinimapProps {
  controller: DiagramController;
}

const minimapPadding = 40;

/** The diagram point under a screen point of an SVG drawn with `viewBox` and centred to fit. */
function toViewBoxPoint(
  element: SVGSVGElement,
  viewBox: DiagramRect,
  client: DiagramPoint,
): DiagramPoint {
  const box = element.getBoundingClientRect();
  const scale = Math.min(box.width / viewBox.width, box.height / viewBox.height) || 1;
  const left = box.left + (box.width - viewBox.width * scale) / 2;
  const top = box.top + (box.height - viewBox.height * scale) / 2;
  return { x: viewBox.x + (client.x - left) / scale, y: viewBox.y + (client.y - top) / scale };
}

/** The overview's nodes, drawn again only when the nodes or the selection change, not on a pan. */
const DiagramMinimapNodes = /* @__PURE__ */ memo(function DiagramMinimapNodes({
  nodes,
  selected,
}: {
  nodes: readonly DiagramNode[];
  selected: ReadonlySet<Key>;
}) {
  return nodes.map((node) => {
    const rect = resolveNodeRect(node);
    return (
      <rect
        key={toKeyIdentity(node.id)}
        {...hooks.slot('minimap-node', { selected: selected.has(node.id) })}
        x={rect.x}
        y={rect.y}
        width={rect.width}
        height={rect.height}
      />
    );
  });
});

/**
 * A small overview of every node and the part of the diagram in view. Pressing or dragging on it
 * centres the view there. It repeats what the canvas shows, so it is hidden from assistive
 * technology.
 */
export function DiagramMinimap({ controller }: DiagramMinimapProps) {
  const { view, nodes, selection } = controller;
  const size = view.size;
  const factor = view.viewport.zoom / 100;
  const visible = {
    x: -view.viewport.x / factor,
    y: -view.viewport.y / factor,
    width: (size?.width ?? 0) / factor,
    height: (size?.height ?? 0) / factor,
  };
  // The nodes' extent is measured again only when they change, not on every pan step.
  const all = useMemo(() => findDiagramBounds(nodes.map(resolveNodeRect)), [nodes]);
  // The box of the press while a drag lasts: the part in view moves with the drag, so a box that
  // followed it would move the point under a resting pointer, and that the view again.
  const [heldBox, setHeldBox] = useState<DiagramRect | null>(null);
  const viewBox =
    heldBox ?? requireDefined(findDiagramBounds(all ? [all, visible] : [visible], minimapPadding));
  const centreAt = (event: PointerEvent<SVGSVGElement>, box: DiagramRect) => {
    const point = toViewBoxPoint(event.currentTarget, box, {
      x: event.clientX,
      y: event.clientY,
    });
    view.setViewport({
      ...view.viewport,
      x: (size?.width ?? 0) / 2 - point.x * factor,
      y: (size?.height ?? 0) / 2 - point.y * factor,
    });
  };
  const drag = usePointerDrag<SVGSVGElement, DiagramRect>({
    onCancel: () => setHeldBox(null),
    onStart: (event) => {
      if (!size || nodes.length === 0) return null;
      event.stopPropagation();
      setHeldBox(viewBox);
      centreAt(event, viewBox);
      return viewBox;
    },
    onMove: (event, box) => {
      event.stopPropagation();
      centreAt(event, box);
    },
    onEnd: (event) => {
      event.stopPropagation();
      setHeldBox(null);
    },
  });
  if (!size || nodes.length === 0) return null;
  return (
    <svg
      {...hooks.slot('minimap')}
      aria-hidden="true"
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      style={{ touchAction: 'none' }}
      {...drag}
    >
      <DiagramMinimapNodes nodes={nodes} selected={selection.selected} />
      <rect {...hooks.slot('minimap-viewport')} {...visible} fill="none" />
    </svg>
  );
}
