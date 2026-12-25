'use client';

import { memo, type ReactNode, type RefCallback, type RefObject, useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { diagramStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { type DiagramLinks, formatDiagramLink } from './diagram-links.js';
import type { DiagramNode } from './diagram-model.js';
import { type DiagramNodeRenderState, DiagramNodeView } from './diagram-node.js';
import type { DiagramPoint } from './edge-route.js';
import type { DiagramConnecting } from './use-diagram-connect.js';
import type { DiagramController, DiagramTarget } from './use-diagram-controller.js';

interface DiagramNodesProps<T> {
  nodes: readonly DiagramNode[];
  links: ReadonlyMap<Key, DiagramLinks>;
  selected: ReadonlySet<Key>;
  isEditing: boolean;
  /** The dragged positions of a move in progress. */
  preview: ReadonlyMap<Key, DiagramPoint> | null;
  connecting: DiagramConnecting | null;
  registerTarget: (target: DiagramTarget) => RefCallback<HTMLElement>;
  /** The latest controller, which the nodes read only when the reader acts. */
  controller: RefObject<DiagramController>;
  renderNode?: ((node: DiagramNode<T>, state: DiagramNodeRenderState) => ReactNode) | undefined;
}

/** Each node's description: the labels of the nodes it leads to and comes from. */
function describeLinks(
  links: ReadonlyMap<Key, DiagramLinks>,
  strings: TextOfModules<[typeof diagramStrings]>,
): Map<Key, string> {
  const descriptions = new Map<Key, string>();
  for (const [id, { outgoing, incoming }] of links) {
    const parts = [
      outgoing.length > 0 ? strings.diagramOutgoing(outgoing.map(formatDiagramLink)) : '',
      incoming.length > 0 ? strings.diagramIncoming(incoming.map(formatDiagramLink)) : '',
    ];
    descriptions.set(id, parts.filter(Boolean).join(' '));
  }
  return descriptions;
}

/** The nodes, each rendered again only when its own state changes. */
function DiagramNodesLayer<T>({
  nodes,
  links,
  selected,
  isEditing,
  preview,
  connecting,
  registerTarget,
  controller,
  renderNode,
}: DiagramNodesProps<T>) {
  const strings = useText(diagramStrings);
  const descriptions = useMemo(() => describeLinks(links, strings), [links, strings]);
  return (
    <>
      {nodes.map((node) => (
        <DiagramNodeView
          key={toKeyIdentity(node.id)}
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the controller's nodes are the DiagramNode<T> list the caller passed in
          node={node as DiagramNode<T>}
          controller={controller}
          registerTarget={registerTarget}
          isSelected={selected.has(node.id)}
          isEditing={isEditing}
          isMoving={preview?.has(node.id) ?? false}
          connectPort={connecting?.node === node.id ? connecting.port : null}
          description={descriptions.get(node.id) ?? ''}
          renderNode={renderNode}
        />
      ))}
    </>
  );
}

/** The node layer renders again only when the nodes or their state change, never for a pan. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo drops the generic signature; the wrapped component keeps it
export const DiagramNodes = /* @__PURE__ */ memo(DiagramNodesLayer) as typeof DiagramNodesLayer;
