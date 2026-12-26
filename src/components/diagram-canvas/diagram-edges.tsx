'use client';

import { memo, type PointerEvent, type RefObject, useCallback, useMemo, useState } from 'react';
import type { Key } from '../../core/props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import {
  type DiagramEdge,
  type DiagramNode,
  findDiagramBounds,
  isToggleEvent,
  resolveNodeRect,
  spreadParallelEdges,
} from './diagram-model.js';
import {
  type DiagramEdgeEnd,
  type DiagramEdgeRouting,
  type DiagramRoute,
  routeDiagramEdge,
} from './edge-route.js';
import type { DiagramConnecting } from './use-diagram-connect.js';
import type { DiagramController } from './use-diagram-controller.js';

interface DiagramEdgesProps {
  nodes: readonly DiagramNode[];
  edges: readonly DiagramEdge[];
  selected: ReadonlySet<Key>;
  connecting: DiagramConnecting | null;
  /** The latest controller, read when the reader presses an edge. */
  controller: RefObject<DiagramController>;
  routing: DiagramEdgeRouting;
}

interface RoutedEdge {
  edge: DiagramEdge;
  route: DiagramRoute;
}

/** An edge's route with what it was routed from, reused while none of that changes. */
interface CachedRoute {
  source: DiagramNode;
  target: DiagramNode;
  routing: DiagramEdgeRouting;
  offset: number;
  route: DiagramRoute;
}

const layerPadding = 96;

function resolveEnd(node: DiagramNode, portId: string | undefined): DiagramEdgeEnd {
  const port = node.ports?.find((item) => item.id === portId);
  return {
    rect: resolveNodeRect(node),
    port: port ? { side: port.side, position: port.position ?? 0.5 } : undefined,
  };
}

/**
 * Every edge with its route. Routes are kept per edge and reused while the edge, its two nodes, the
 * routing and its offset stay the same, so dragging one node re-routes only the edges touching it.
 */
function useRoutedEdges({
  nodes,
  edges,
  routing,
}: Pick<DiagramEdgesProps, 'nodes' | 'edges' | 'routing'>): RoutedEdge[] {
  const [cache] = useState(() => new WeakMap<DiagramEdge, CachedRoute>());
  const offsets = useMemo(() => spreadParallelEdges(edges), [edges]);
  return useMemo(() => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    return edges.flatMap((edge) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return [];
      const offset = offsets.get(edge.id) ?? 0;
      const cached = cache.get(edge);
      if (
        cached?.source === source &&
        cached.target === target &&
        cached.routing === routing &&
        cached.offset === offset
      ) {
        return [{ edge, route: cached.route }];
      }
      const route = routeDiagramEdge({
        source: resolveEnd(source, edge.sourcePort),
        target: resolveEnd(target, edge.targetPort),
        routing,
        offset,
      });
      cache.set(edge, { source, target, routing, offset, route });
      return [{ edge, route }];
    });
  }, [nodes, edges, routing, offsets, cache]);
}

/** The edge from the port a connection starts at to the pointer, while it is dragged. */
function routePreview({
  nodes,
  connecting,
  routing,
}: Pick<DiagramEdgesProps, 'nodes' | 'connecting' | 'routing'>) {
  const node = nodes.find((item) => item.id === connecting?.node);
  if (!connecting?.pointer || !node) return null;
  const { x, y } = connecting.pointer;
  return routeDiagramEdge({
    source: resolveEnd(node, connecting.port),
    target: { rect: { x, y, width: 0, height: 0 } },
    routing,
  });
}

/** Selects an edge from a primary press on it, with Shift, Ctrl or Cmd adding to the selection. */
type EdgeSelect = (id: Key, event: PointerEvent) => void;

interface EdgeProps {
  edge: DiagramEdge;
  route: DiagramRoute;
  isSelected: boolean;
  onSelect: EdgeSelect;
}

/** One edge's hit area, path and arrowhead; it renders again only when its own props change. */
const DiagramEdgeShape = /* @__PURE__ */ memo(function DiagramEdgeShape({
  edge,
  route,
  isSelected,
  onSelect,
}: EdgeProps) {
  return (
    <g {...hooks.slot('edge', { selected: isSelected })}>
      <path
        {...hooks.slot('edge-hit')}
        d={route.path}
        fill="none"
        style={{ pointerEvents: 'stroke' }}
        onPointerDown={(event) => onSelect(edge.id, event)}
      />
      <path {...hooks.slot('edge-path')} d={route.path} fill="none" />
      <path {...hooks.slot('edge-arrow')} d={route.arrow} />
    </g>
  );
});

/** One edge's label, positioned at its route's label point. */
const DiagramEdgeLabel = /* @__PURE__ */ memo(function DiagramEdgeLabel({
  edge,
  route,
  isSelected,
  onSelect,
}: EdgeProps) {
  return (
    <div
      {...hooks.slot('edge-label', { selected: isSelected })}
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: route.label.x,
        top: route.label.y,
        transform: 'translate(-50%, -50%)',
      }}
      onPointerDown={(event) => onSelect(edge.id, event)}
    >
      {edge.label}
    </div>
  );
});

/**
 * The edges as SVG paths with arrowheads, in a layer under the nodes that spans them, and their
 * labels as positioned text above it. Each edge is its own memoized part and the layer's bounds are
 * measured once per change of the nodes or routes, so selecting or moving one node draws again only
 * the edges whose selection or route changed.
 */
function DiagramEdgesLayer(props: DiagramEdgesProps) {
  const { nodes, selected, controller } = props;
  const routed = useRoutedEdges(props);
  const preview = routePreview(props);
  const routeBounds = useMemo(
    () =>
      findDiagramBounds(
        [
          ...nodes.map(resolveNodeRect),
          ...routed.map(({ route }) => ({ ...route.label, width: 0, height: 0 })),
        ],
        layerPadding,
      ),
    [nodes, routed],
  );
  const bounds = preview
    ? findDiagramBounds(
        [
          ...(routeBounds ? [routeBounds] : []),
          {
            x: preview.label.x - layerPadding,
            y: preview.label.y - layerPadding,
            width: layerPadding * 2,
            height: layerPadding * 2,
          },
        ],
        0,
      )
    : routeBounds;
  const onSelect = useCallback<EdgeSelect>(
    (id, event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      controller.current.selection.select(id, isToggleEvent(event));
    },
    [controller],
  );
  if (!bounds) return null;
  return (
    <>
      <svg
        {...hooks.slot('edges')}
        aria-hidden="true"
        width={bounds.width}
        height={bounds.height}
        viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        overflow="visible"
        style={{ position: 'absolute', left: bounds.x, top: bounds.y, pointerEvents: 'none' }}
      >
        {routed.map(({ edge, route }) => (
          <DiagramEdgeShape
            key={toKeyIdentity(edge.id)}
            edge={edge}
            route={route}
            isSelected={selected.has(edge.id)}
            onSelect={onSelect}
          />
        ))}
        {preview ? (
          <path {...hooks.slot('connection-preview')} d={preview.path} fill="none" />
        ) : null}
      </svg>
      {routed.map(({ edge, route }) =>
        edge.label ? (
          <DiagramEdgeLabel
            key={toKeyIdentity(edge.id)}
            edge={edge}
            route={route}
            isSelected={selected.has(edge.id)}
            onSelect={onSelect}
          />
        ) : null,
      )}
    </>
  );
}

/** The edge layer renders again only when the edges, their nodes or their state change, never for a pan. */
export const DiagramEdges = /* @__PURE__ */ memo(DiagramEdgesLayer);
