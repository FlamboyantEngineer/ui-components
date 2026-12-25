'use client';

import type { CSSProperties, RefCallback, RefObject } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, diagramStrings } from '../../core/strings/index.js';
import { usePointerDrag } from '../../utils/use-pointer-drag.js';
import { diagramHooks as hooks } from './diagram-hooks.js';
import { type DiagramNode, type DiagramPort, dragThreshold } from './diagram-model.js';
import type { DiagramController, DiagramTarget } from './use-diagram-controller.js';

interface DiagramPortViewProps {
  node: DiagramNode;
  port: DiagramPort;
  /** The canvas's latest controller, read when the reader acts. */
  controller: RefObject<DiagramController>;
  registerTarget: (target: DiagramTarget) => RefCallback<HTMLElement>;
  isEditing: boolean;
  /** A connection is being drawn from this port. */
  isConnectSource: boolean;
}

/** The port's place on its node, centred on the node's edge. */
function placePort(port: DiagramPort): CSSProperties {
  const along = `${(port.position ?? 0.5) * 100}%`;
  const isVertical = port.side === 'left' || port.side === 'right';
  return {
    position: 'absolute',
    left: isVertical ? (port.side === 'left' ? 0 : '100%') : along,
    top: isVertical ? along : port.side === 'top' ? 0 : '100%',
    transform: 'translate(-50%, -50%)',
  };
}

/**
 * A port: in edit mode a button that starts a connection when pressed or dragged, and ends one
 * that is in progress; otherwise a decorative mark.
 */
export function DiagramPortView({
  node,
  port,
  controller,
  registerTarget,
  isEditing,
  isConnectSource,
}: DiagramPortViewProps) {
  const strings = useText(commonStrings, diagramStrings);
  const connect = () => controller.current.connect;
  const data = { side: port.side, connectSource: isConnectSource };
  const drag = usePointerDrag<HTMLButtonElement, { x: number; y: number; isDragging: boolean }>({
    isDisabled: !isEditing,
    // The connection lives in the canvas: a port removed mid-drag must not leave it in progress.
    cancelsOnUnmount: true,
    cancelsOnEscape: (active) => active.isDragging,
    onCancel: () => connect().cancel(),
    onStart: (event) => {
      event.stopPropagation();
      if (connect().complete(node.id, port.id)) return null;
      connect().start(node.id, port.id);
      return { x: event.clientX, y: event.clientY, isDragging: false };
    },
    onMove: (event, active) => {
      if (
        !active.isDragging &&
        Math.hypot(event.clientX - active.x, event.clientY - active.y) < dragThreshold
      )
        return;
      active.isDragging = true;
      connect().track(controller.current.toDiagram(event.clientX, event.clientY));
    },
    onEnd: (event, active, isCancelled) => {
      if (isCancelled) {
        connect().cancel();
        return;
      }
      if (!active.isDragging) return;
      const target = controller.current.findTarget(event.clientX, event.clientY);
      if (!target || !connect().complete(target.node, target.port)) connect().cancel();
    },
  });
  if (!isEditing) {
    return <span {...hooks.slot('port', data)} aria-hidden="true" style={placePort(port)} />;
  }
  return (
    <button
      {...hooks.slot('port', data)}
      ref={registerTarget({ node: node.id, port: port.id })}
      type="button"
      aria-label={strings.diagramPortLabel(node.label, port.label)}
      style={placePort(port)}
      {...drag}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !connect().connecting) return;
        event.preventDefault();
        connect().cancel();
      }}
      onClick={(event) => {
        // A pointer press acts on pointer down; a click from the keyboard has no pointer detail.
        if (event.detail !== 0) return;
        if (!connect().complete(node.id, port.id)) connect().start(node.id, port.id);
      }}
    />
  );
}
