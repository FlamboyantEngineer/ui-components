'use client';

import { type KeyboardEvent, type ReactNode, useMemo, useRef } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { AriaLabellingProps, SelectionProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  diagramStrings,
  fieldStrings,
} from '../../core/strings/index.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isRemovalKey } from '../../utils/is-free-edit-key.js';
import { mergeProps, mergeRefs } from '../../utils/merge-props.js';
import { useLatest } from '../../utils/use-latest.js';
import { toZoomStep } from '../../utils/zoom-levels.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { DiagramEdges } from './diagram-edges.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import { DiagramMinimap } from './diagram-minimap.js';
import type { DiagramEdge, DiagramNode, DiagramViewport } from './diagram-model.js';
import type { DiagramNodeRenderState } from './diagram-node.js';
import { DiagramNodes } from './diagram-nodes.js';
import { DiagramOutline } from './diagram-outline.js';
import {
  type DiagramPalette,
  DiagramPaletteContext,
  useCanvasPalette,
  usePaletteDrop,
} from './diagram-palette.js';
import { DiagramToolbar, type DiagramView } from './diagram-toolbar.js';
import type { DiagramEdgeRouting } from './edge-route.js';
import { useBackgroundPointer } from './use-background-pointer.js';
import type { DiagramConnection } from './use-diagram-connect.js';
import {
  type DiagramController,
  type DiagramMessage,
  useDiagramController,
} from './use-diagram-controller.js';
import { useNodeFocusRecovery } from './use-node-focus-recovery.js';

export type { DiagramEdge, DiagramNode, DiagramPort, DiagramViewport } from './diagram-model.js';
export type { DiagramNodeRenderState } from './diagram-node.js';
export { DiagramPaletteItem, type DiagramPaletteItemProps } from './diagram-palette.js';
export type { DiagramView } from './diagram-toolbar.js';
export {
  type DiagramEdgeEnd,
  type DiagramEdgeRouting,
  type DiagramPoint,
  type DiagramPortSide,
  type DiagramRect,
  type DiagramRoute,
  type DiagramRouteOptions,
  routeDiagramEdge,
} from './edge-route.js';
export type { DiagramConnection } from './use-diagram-connect.js';

/** A request for a new node from the palette: its type and where, in diagram pixels. */
export interface DiagramNodeAddRequest {
  type: string;
  x: number;
  y: number;
}

export interface DiagramCanvasProps<T = unknown>
  extends
    BaseProps,
    AriaLabellingProps,
    Pick<
      SelectionProps,
      'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
    >,
    RefProps<HTMLDivElement> {
  /** The nodes, in reading and Tab order. */
  nodes: readonly DiagramNode<T>[];
  /** The edges between them. */
  edges: readonly DiagramEdge[];
  /** Draws a node's content. Defaults to its label. */
  renderNode?: ((node: DiagramNode<T>, state: DiagramNodeRenderState) => ReactNode) | undefined;
  /** How edges run between nodes. Defaults to `bezier`. */
  routing?: DiagramEdgeRouting | undefined;
  /** Lets the reader move, connect, add and remove nodes. */
  isEditing?: boolean | undefined;
  /** Moved nodes snap to multiples of it, in diagram pixels; `0` turns snapping off. Defaults to 10. */
  gridSize?: number | undefined;
  /** The pan and zoom, controlled. Without it or `defaultViewport`, the view fits every node at first. */
  viewport?: DiagramViewport | undefined;
  /** The pan and zoom at first, uncontrolled. */
  defaultViewport?: DiagramViewport | undefined;
  /** Called with the pan and zoom after each change. */
  onViewportChange?: ((viewport: DiagramViewport) => void) | undefined;
  /** The view shown, controlled. */
  view?: DiagramView | undefined;
  /** The view shown at first, uncontrolled. Defaults to `canvas`. */
  defaultView?: DiagramView | undefined;
  /** Called when the reader switches between the canvas and the outline. */
  onViewChange?: ((view: DiagramView) => void) | undefined;
  /** Called with every node, moved or without the removed ones, after a move or removal. */
  onNodesChange?: ((nodes: DiagramNode<T>[]) => void) | undefined;
  /** Called with the edges left after a removal. */
  onEdgesChange?: ((edges: DiagramEdge[]) => void) | undefined;
  /** Called when the reader connects a port to a node or a port. */
  onConnect?: ((connection: DiagramConnection) => void) | undefined;
  /** Called when the reader adds a node from the palette. */
  onNodeAdd?: ((request: DiagramNodeAddRequest) => void) | undefined;
  /** The palette: `DiagramPaletteItem`s, shown beside the canvas. */
  palette?: ReactNode;
  /** Shows the overview of the whole diagram. Defaults to true. */
  showMinimap?: boolean | undefined;
  /** Adds a reset button to the toolbar's zoom control, which returns to 100%. */
  showZoomReset?: boolean | undefined;
}

/** The visually hidden live region; each announcement replaces its text node, so it is read. */
function DiagramStatus({ message }: { message: DiagramMessage }) {
  return (
    <VisuallyHidden>
      <div {...hooks.slot('status')} role="status">
        {message.id > 0 ? <span key={message.id}>{message.text}</span> : null}
      </div>
    </VisuallyHidden>
  );
}

/**
 * The layers under the view's transform. They read the latest controller only when the reader
 * acts, so panning and zooming, which change only the transform, render none of them again.
 */
function DiagramContent<T>({
  controller,
  routing,
  renderNode,
}: Required<Pick<DiagramCanvasProps<T>, 'routing'>> &
  Pick<DiagramCanvasProps<T>, 'renderNode'> & { controller: DiagramController }) {
  const { viewport } = controller.view;
  const latest = useLatest(controller);
  return (
    <div
      {...hooks.slot('content')}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transformOrigin: '0 0',
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom / 100})`,
      }}
    >
      <DiagramEdges
        nodes={controller.nodes}
        edges={controller.edges}
        selected={controller.selection.selected}
        connecting={controller.connect.connecting}
        controller={latest}
        routing={routing}
      />
      <DiagramNodes
        nodes={controller.nodes}
        links={controller.links}
        selected={controller.selection.selected}
        isEditing={controller.isEditing}
        preview={controller.moves.preview}
        connecting={controller.connect.connecting}
        registerTarget={controller.registerTarget}
        controller={latest}
        renderNode={renderNode}
      />
    </div>
  );
}

/** The pannable, zoomable surface: edges, nodes, the marquee and the minimap. */
function DiagramViewportArea<T>({
  controller,
  palette,
  routing,
  renderNode,
  selectionMode,
  showMinimap,
}: Required<Pick<DiagramCanvasProps<T>, 'routing' | 'selectionMode' | 'showMinimap'>> &
  Pick<DiagramCanvasProps<T>, 'renderNode'> & {
    controller: DiagramController;
    palette: DiagramPalette;
  }) {
  const strings = useText(commonStrings, contentStrings, diagramStrings, fieldStrings);
  const ref = useRef<HTMLDivElement>(null);
  useNodeFocusRecovery(ref);
  const viewportRef = useMemo(
    () => mergeRefs(ref, controller.setViewportElement),
    [controller.setViewportElement],
  );
  const { stepZoom } = controller.view;
  const { marquee, pointerProps } = useBackgroundPointer(controller, selectionMode);
  const { dropProps, isDropTarget } = usePaletteDrop({ ref, palette });
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // A control inside that handled the key keeps it.
    if (event.defaultPrevented || isEditableTarget(event.target, '[role="slider"]')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const [selected] = controller.selection.selected;
    // A pressed edge leaves focus on the viewport: its keys remove the selection, edges included.
    const isRemoval =
      controller.isEditing &&
      isRemovalKey(event.nativeEvent) &&
      event.target === event.currentTarget;
    const zoomStep = toZoomStep(event);
    if (zoomStep) stepZoom(zoomStep);
    else if (isRemoval && selected !== undefined) {
      if (!event.repeat) controller.moves.remove(selected);
    } else return;
    event.preventDefault();
  };
  // The viewport takes focus, without joining the Tab order, when the last node is removed.
  return (
    <div
      {...hooks.slot('viewport', { dropTarget: isDropTarget })}
      ref={viewportRef}
      tabIndex={-1}
      style={{ position: 'relative', touchAction: 'none' }}
      {...mergeProps(dropProps, pointerProps, {
        onKeyDown,
        // Focusing a node scrolls its clipped container; the view pans with its transform instead.
        onScroll: (event: { currentTarget: HTMLElement }) => event.currentTarget.scrollTo(0, 0),
      })}
    >
      <DiagramContent controller={controller} routing={routing} renderNode={renderNode} />
      {controller.nodes.length === 0 ? (
        <p {...hooks.slot('empty')}>{strings.diagramEmpty}</p>
      ) : null}
      {marquee ? (
        <div
          {...hooks.slot('marquee')}
          style={{
            position: 'absolute',
            left: marquee.x,
            top: marquee.y,
            width: marquee.width,
            height: marquee.height,
          }}
        />
      ) : null}
      {showMinimap ? <DiagramMinimap controller={controller} /> : null}
    </div>
  );
}

/** The caller's palette of nodes to add, in a named group, when there is one. */
function DiagramPaletteArea({ content }: { content: ReactNode }) {
  const strings = useText(commonStrings, contentStrings, diagramStrings, fieldStrings);
  if (!content) return null;
  return (
    <div {...hooks.slot('palette')} role="group" aria-label={strings.diagramPalette}>
      {content}
    </div>
  );
}

/**
 * A pannable, zoomable diagram of nodes the caller renders, joined by edges drawn as SVG paths
 * between their ports. Nodes are named, focusable groups: the reader selects them by click,
 * Shift-click, marquee or Space, moves between connected nodes with the arrow keys and, in edit
 * mode, moves nodes by drag or arrow keys on a grid, connects ports by drag or by keyboard, adds
 * nodes from a palette and removes them. The data is the caller's: every change arrives through a
 * callback as plain data. An outline view lists the nodes and their links.
 */
export function DiagramCanvas<T = unknown>({
  nodes,
  edges,
  renderNode,
  routing = 'bezier',
  isEditing = false,
  gridSize = 10,
  selectionMode = 'multiple',
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  viewport: viewportProp,
  defaultViewport,
  onViewportChange,
  view: viewProp,
  defaultView = 'canvas',
  onViewChange,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onNodeAdd,
  palette: paletteContent,
  showMinimap = true,
  showZoomReset = false,
  'aria-label': ariaLabel,
  className,
  ...rest
}: DiagramCanvasProps<T>) {
  const strings = useText(commonStrings, contentStrings, diagramStrings, fieldStrings);
  const [view, setView] = useControllableState(viewProp, defaultView, onViewChange);
  const controller = useDiagramController({
    nodes,
    edges,
    isEditing,
    gridSize,
    selectionMode,
    selectedKeys,
    defaultSelectedKeys,
    onSelectionChange,
    viewport: viewportProp,
    defaultViewport,
    onViewportChange,
    onEdgesChange,
    onConnect,
    isCanvasShown: view === 'canvas',
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the controller hands back the nodes it was given, which are DiagramNode<T>
    onNodesChange: onNodesChange as ((nodes: DiagramNode[]) => void) | undefined,
  });
  const palette = useCanvasPalette({ controller, gridSize, onNodeAdd });
  const area = { routing, renderNode, selectionMode, showMinimap };
  return (
    <div
      {...rest}
      {...hooks.root({
        className,
        props: rest,
        data: {
          view,
          routing,
          editing: isEditing,
          connecting: controller.connect.connecting !== null,
        },
      })}
      role="group"
      aria-label={ariaLabel ?? (rest['aria-labelledby'] ? undefined : strings.diagram)}
    >
      <DiagramPaletteContext value={palette}>
        <DiagramToolbar {...{ controller, view, showZoomReset }} onViewChange={setView} />
        <DiagramPaletteArea content={paletteContent} />
        {view === 'canvas' ? (
          <DiagramViewportArea {...area} controller={controller} palette={palette} />
        ) : (
          <DiagramOutline controller={controller} />
        )}
      </DiagramPaletteContext>
      <DiagramStatus message={controller.message} />
    </div>
  );
}
